import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

export const PWA_CACHE_PREFIX = 'questcraft-';
export const PWA_CACHE_SCHEMA = 'v1';
export const PWA_SERVICE_WORKER_FILE = 'sw.js';

const PRECACHE_SKIP = new Set([PWA_SERVICE_WORKER_FILE, 'index.html']);

const normalizeRelative = (filePath: string): string =>
    filePath.replace(/\\/g, '/').replace(/^\/+/, '');

/** Build the list of same-origin URLs precached by the service worker. */
export const toPrecacheUrls = (filePaths: string[]): string[] => {
    const urls = new Set<string>(['/']);
    for (const rawPath of filePaths) {
        const relative = normalizeRelative(rawPath);
        if (!relative || PRECACHE_SKIP.has(relative)) continue;
        urls.add(`/${relative}`);
    }
    return Array.from(urls).sort((a, b) => {
        if (a === '/') return -1;
        if (b === '/') return 1;
        return a.localeCompare(b);
    });
};

export interface PrecacheEntry {
    path: string;
    content: string | Uint8Array;
}

/** Version the cache from the exact built bytes so every deploy gets a fresh name. */
export const computeCacheName = (entries: PrecacheEntry[]): string => {
    const hash = createHash('sha256');
    for (const entry of [...entries].sort((a, b) => a.path.localeCompare(b.path))) {
        hash.update(normalizeRelative(entry.path));
        hash.update('\0');
        hash.update(entry.content);
        hash.update('\0');
    }
    return `${PWA_CACHE_PREFIX}${PWA_CACHE_SCHEMA}-${hash.digest('hex').slice(0, 12)}`;
};

export interface ServiceWorkerBuildOptions {
    cacheName: string;
    precacheUrls: string[];
}

/**
 * Generate the production service worker. The app shell and all public
 * classroom assets are precached during install; GET navigation requests are
 * network-first with an offline shell fallback; static/runtime assets use
 * stale-while-revalidate; API POSTs and other non-GET traffic are never cached.
 */
export const buildServiceWorkerSource = ({
    cacheName,
    precacheUrls,
}: ServiceWorkerBuildOptions): string => `/* QuestCraft service worker — generated at build time. */
const CACHE_PREFIX = ${JSON.stringify(PWA_CACHE_PREFIX)};
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 4)};

const OFFLINE_HTML =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>QuestCraft — Offline</title></head><body><main><h1>QuestCraft is offline</h1><p>Open the app once while online so the shelf and quests can be saved for offline play.</p></main></body></html>';

const RUNTIME_PREFIXES = ['/quests/', '/locales/', '/docs/', '/prompts/', '/assets/', '/icons/'];
const RUNTIME_EXACT = new Set([
    '/favicon.svg',
    '/manifest.webmanifest',
    '/og-image.png',
    '/og-image.svg',
]);
const RUNTIME_EXTENSIONS =
    /\\.(json|md|txt|js|mjs|css|woff|woff2|ttf|otf|png|jpe?g|gif|webp|svg|ico)$/i;

const isRuntimeAsset = (pathname) =>
    !pathname.startsWith('/api/') &&
    pathname !== '/${PWA_SERVICE_WORKER_FILE}' &&
    (RUNTIME_EXACT.has(pathname) ||
        RUNTIME_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
        RUNTIME_EXTENSIONS.test(pathname));

const isCacheableResponse = (response) => {
    if (!response || !response.ok) return false;
    const contentType = response.headers.get('content-type') || '';
    // Never cache the SPA HTML fallback under an asset URL.
    return !/text\\/html/i.test(contentType);
};

const cachePrecacheEntries = async (cache, urls) => {
    await Promise.all(
        urls.map(async (url) => {
            try {
                const response = await fetch(url, { cache: 'reload' });
                if (response && response.ok) {
                    await cache.put(url, response);
                }
            } catch (error) {
                // A missing optional asset must not abort installation of the shell.
            }
        })
    );
};

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then((cache) => cachePrecacheEntries(cache, PRECACHE_URLS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

const cacheNavigation = async (request) => {
    const cache = await caches.open(CACHE_NAME);
    try {
        const response = await fetch(request);
        if (response && response.ok) {
            const copy = response.clone();
            cache.put('/', copy).catch(() => {});
        }
        return response;
    } catch (error) {
        const cached = (await cache.match('/')) || (await cache.match('/index.html'));
        if (cached) return cached;
        return new Response(OFFLINE_HTML, {
            status: 503,
            statusText: 'Offline',
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
    }
};

const staleWhileRevalidate = async (event, request) => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    const network = fetch(request)
        .then((response) => {
            if (isCacheableResponse(response)) {
                cache.put(request, response.clone()).catch(() => {});
            }
            return response;
        })
        .catch(() => null);

    if (cached) {
        event.waitUntil(network.then(() => undefined));
        return cached;
    }
    const fresh = await network;
    if (fresh) return fresh;
    return new Response('Offline', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
};

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api/')) return;

    if (request.mode === 'navigate') {
        event.respondWith(cacheNavigation(request));
        return;
    }

    if (isRuntimeAsset(url.pathname)) {
        event.respondWith(staleWhileRevalidate(event, request));
    }
});
`;

const collectFiles = (dir: string, prefix = ''): string[] => {
    const files: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            files.push(...collectFiles(path.join(dir, entry.name), relative));
        } else if (entry.isFile()) {
            files.push(relative);
        }
    }
    return files.sort();
};

export interface GeneratedPwaResult {
    cacheName: string;
    precacheUrls: string[];
}

/** Write dist/sw.js from the files already emitted into the output directory. */
export const generatePwaServiceWorker = (outDir: string): GeneratedPwaResult | null => {
    const resolvedOutDir = path.resolve(outDir);
    if (!existsSync(resolvedOutDir)) return null;
    const relativeFiles = collectFiles(resolvedOutDir).filter(
        (file) => normalizeRelative(file) !== PWA_SERVICE_WORKER_FILE
    );
    const entries: PrecacheEntry[] = relativeFiles.map((relative) => ({
        path: relative,
        content: readFileSync(path.join(resolvedOutDir, relative)),
    }));
    const precacheUrls = toPrecacheUrls(relativeFiles);
    const cacheName = computeCacheName(entries);
    const source = buildServiceWorkerSource({ cacheName, precacheUrls });
    mkdirSync(resolvedOutDir, { recursive: true });
    writeFileSync(path.join(resolvedOutDir, PWA_SERVICE_WORKER_FILE), source, 'utf8');
    return { cacheName, precacheUrls };
};

export const pwaPlugin = (): Plugin => {
    let outDir = 'dist';
    let root = process.cwd();
    return {
        name: 'questcraft-pwa',
        apply: 'build',
        configResolved(config) {
            root = config.root;
            outDir = config.build.outDir;
        },
        closeBundle() {
            const target = path.isAbsolute(outDir) ? outDir : path.join(root, outDir);
            generatePwaServiceWorker(target);
        },
    };
};
