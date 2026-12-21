// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    buildServiceWorkerSource,
    computeCacheName,
    generatePwaServiceWorker,
    PWA_CACHE_PREFIX,
    PWA_CACHE_SCHEMA,
    toPrecacheUrls,
} from '../pwa/pwaPlugin';

const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

const pngDimensions = (filePath: string) => {
    const buffer = readFileSync(filePath);
    expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
};

describe('PWA manifest and icons (issue #116)', () => {
    it('ships a standalone manifest with valid colors and icon sizes', () => {
        const manifest = JSON.parse(
            readFileSync(path.join(PUBLIC_DIR, 'manifest.webmanifest'), 'utf-8')
        );
        expect(manifest.name).toMatch(/QuestCraft/);
        expect(manifest.short_name).toBe('QuestCraft');
        expect(manifest.start_url).toBe('/');
        expect(manifest.scope).toBe('/');
        expect(manifest.display).toBe('standalone');
        expect(manifest.theme_color).toBe('#0e2a22');
        expect(manifest.background_color).toBe('#081b15');
        expect(Array.isArray(manifest.icons)).toBe(true);
        expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

        for (const expected of [
            { src: '/icons/icon-192.png', sizes: '192x192' },
            { src: '/icons/icon-512.png', sizes: '512x512' },
        ]) {
            const icon = manifest.icons.find(
                (entry: any) => entry.src === expected.src && entry.sizes === expected.sizes
            );
            expect(icon, `missing manifest icon ${expected.src}`).toBeTruthy();
            expect(icon.type).toBe('image/png');
            expect(['any', 'maskable']).toContain(icon.purpose);
            const filePath = path.join(PUBLIC_DIR, icon.src.replace(/^\//, ''));
            expect(existsSync(filePath)).toBe(true);
            const dimensions = pngDimensions(filePath);
            const [w, h] = expected.sizes.split('x').map(Number);
            expect(dimensions).toEqual({ width: w, height: h });
        }
        expect(manifest.icons.some((entry: any) => entry.purpose === 'maskable')).toBe(true);
    });

    it('links the manifest, theme color, and icons from index.html', () => {
        const html = readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
        expect(html).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest"/);
        expect(html).toMatch(/<meta name="theme-color" content="#0e2a22"/);
        expect(html).toMatch(/<link rel="apple-touch-icon" href="\/icons\/icon-192\.png"/);
    });
});

describe('PWA service worker build (issue #116)', () => {
    it('precaches the app shell and school assets without the worker or duplicate index', () => {
        const urls = toPrecacheUrls([
            'index.html',
            'sw.js',
            'assets/index-abc123.js',
            'assets/index-def456.css',
            'locales/en.json',
            'docs/introduction.md',
            'quests/aadhaar-quest.json',
            'prompts/chat-general.txt',
            'manifest.webmanifest',
            'icons/icon-192.png',
            'assets\\index-abc123.js',
        ]);
        expect(urls[0]).toBe('/');
        expect(urls).toContain('/assets/index-abc123.js');
        expect(urls).toContain('/assets/index-def456.css');
        expect(urls).toContain('/locales/en.json');
        expect(urls).toContain('/docs/introduction.md');
        expect(urls).toContain('/quests/aadhaar-quest.json');
        expect(urls).toContain('/prompts/chat-general.txt');
        expect(urls).toContain('/manifest.webmanifest');
        expect(urls).toContain('/icons/icon-192.png');
        expect(urls).not.toContain('/index.html');
        expect(urls).not.toContain('/sw.js');
        expect(new Set(urls).size).toBe(urls.length);
    });

    it('versions caches deterministically from built content', () => {
        const a = computeCacheName([
            { path: 'assets/app.js', content: 'alpha' },
            { path: 'index.html', content: '<html>one</html>' },
        ]);
        const b = computeCacheName([
            { path: 'index.html', content: '<html>one</html>' },
            { path: 'assets/app.js', content: 'alpha' },
        ]);
        const changed = computeCacheName([
            { path: 'assets/app.js', content: 'alpha' },
            { path: 'index.html', content: '<html>two</html>' },
        ]);
        expect(a).toBe(b);
        expect(a).not.toBe(changed);
        expect(a.startsWith(`${PWA_CACHE_PREFIX}${PWA_CACHE_SCHEMA}-`)).toBe(true);
    });

    it('generates a resilience-focused worker with cleanup, offline shell, and GET-only caching', () => {
        const source = buildServiceWorkerSource({
            cacheName: 'questcraft-v1-abc123',
            precacheUrls: ['/', '/assets/index-abc.js', '/quests/aadhaar-quest.json'],
        });
        expect(source).toContain('const CACHE_NAME = "questcraft-v1-abc123"');
        expect(source).toContain('"/quests/aadhaar-quest.json"');
        expect(source).toContain("self.addEventListener('install'");
        expect(source).toContain('self.skipWaiting()');
        expect(source).toContain("self.addEventListener('activate'");
        expect(source).toContain('caches.delete(key)');
        expect(source).toContain('self.clients.claim()');
        expect(source).toContain("self.addEventListener('fetch'");
        expect(source).toContain("if (request.method !== 'GET') return;");
        expect(source).toContain("if (url.pathname.startsWith('/api/')) return;");
        expect(source).toContain("cache.match('/')");
        expect(source).toContain("'/quests/'");
        expect(source).toContain("'/locales/'");
        expect(source).toContain("'/docs/'");
        expect(source).toContain("'/prompts/'");
        expect(source).toContain('/text\\/html/i.test(contentType)');
        expect(source).toContain('const RUNTIME_PREFIXES');
        expect(source).toContain('const RUNTIME_EXTENSIONS');
    });

    it('emits sw.js from a built output directory and updates the cache version on changes', () => {
        const outDir = mkdtempSync(path.join(os.tmpdir(), 'questcraft-pwa-'));
        try {
            mkdirSync(path.join(outDir, 'assets'), { recursive: true });
            mkdirSync(path.join(outDir, 'quests'), { recursive: true });
            writeFileSync(path.join(outDir, 'index.html'), '<!doctype html><html></html>');
            writeFileSync(path.join(outDir, 'assets', 'index-abc.js'), 'console.log("one")');
            writeFileSync(path.join(outDir, 'quests', 'sample.json'), '{"name":"Sample"}');
            const first = generatePwaServiceWorker(outDir);
            expect(first).toBeTruthy();
            const swPath = path.join(outDir, 'sw.js');
            expect(existsSync(swPath)).toBe(true);
            const sw = readFileSync(swPath, 'utf-8');
            expect(sw).toContain(`const CACHE_NAME = "${first!.cacheName}"`);
            expect(sw).toContain('"/"');
            expect(sw).toContain('"/assets/index-abc.js"');
            expect(sw).toContain('"/quests/sample.json"');
            expect(sw).not.toContain('"/sw.js"');
            expect(sw).not.toContain('"/index.html"');

            // A second run must not quietly precache the previous sw.js into itself.
            const second = generatePwaServiceWorker(outDir);
            expect(second!.precacheUrls).not.toContain('/sw.js');

            writeFileSync(path.join(outDir, 'assets', 'index-abc.js'), 'console.log("two")');
            const third = generatePwaServiceWorker(outDir);
            expect(third!.cacheName).not.toBe(first!.cacheName);
            expect(readFileSync(swPath, 'utf-8')).toContain(third!.cacheName);
        } finally {
            rmSync(outDir, { recursive: true, force: true });
        }
    });

    it('documents offline app shell behavior for facilitators', () => {
        const content = readFileSync(path.join(PUBLIC_DIR, 'docs', 'facilitator.md'), 'utf-8');
        expect(content).toMatch(/progressive web app/i);
        expect(content).toMatch(/offline classroom mode/i);
        expect(content).toMatch(/service worker/i);
    });
});
