import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'fs';
import path from 'path';
import { DEFAULT_QUEST_PATHS, DOC_LINKS } from '../constants';
import {
    CORE_LOCALIZED_DOC_IDS,
    docAssetPath,
    fetchDocAsset,
    fetchJsonAsset,
    fetchTextAsset,
    StaticAssetError,
} from '../utils/staticAssets';

const PUBLIC_DIR = path.resolve(__dirname, '../public');

describe('static assets ship in public/', () => {
    it('every default quest path exists under public/ and parses as quest JSON', () => {
        expect(DEFAULT_QUEST_PATHS.length).toBeGreaterThan(0);

        for (const questPath of DEFAULT_QUEST_PATHS) {
            const filePath = path.join(PUBLIC_DIR, questPath);
            expect(existsSync(filePath), `missing bundled quest file: ${questPath}`).toBe(true);

            const parsed = JSON.parse(readFileSync(filePath, 'utf-8'));
            expect(parsed.name?.en, `quest missing name.en: ${questPath}`).toBeTruthy();
            expect(
                Array.isArray(parsed.resources) && parsed.resources.length > 0,
                `quest missing resources: ${questPath}`
            ).toBe(true);
            expect(
                Array.isArray(parsed.board?.locations) && parsed.board.locations.length > 0,
                `quest missing board locations: ${questPath}`
            ).toBe(true);
        }
    });

    it('does not expose the schema validation fixture as a shelf quest', () => {
        expect(DEFAULT_QUEST_PATHS).not.toContain('/quests/validation-quest.json');
        expect(
            existsSync(path.join(PUBLIC_DIR, 'quests', 'validation-quest.json')),
            'validation fixture should remain available for schema/model tests'
        ).toBe(true);
        expect(DEFAULT_QUEST_PATHS.length).toBeGreaterThanOrEqual(8);
    });

    it('does not register quest paths that no longer exist on disk', () => {
        const questsDir = path.join(PUBLIC_DIR, 'quests');
        const onDisk = new Set(
            readdirSync(questsDir)
                .filter((f) => f.endsWith('.json'))
                .map((f) => `/quests/${f}`)
        );

        for (const questPath of DEFAULT_QUEST_PATHS) {
            expect(onDisk.has(questPath), `registered path missing on disk: ${questPath}`).toBe(
                true
            );
        }
    });

    it('every doc link has a markdown file under public/docs', () => {
        for (const link of DOC_LINKS) {
            const filePath = path.join(PUBLIC_DIR, 'docs', `${link.id}.md`);
            expect(existsSync(filePath), `missing doc file: docs/${link.id}.md`).toBe(true);

            const content = readFileSync(filePath, 'utf-8');
            expect(content.trim().length, `empty doc: ${link.id}`).toBeGreaterThan(0);
            expect(content.startsWith('<!doctype'), `doc is HTML fallback: ${link.id}`).toBe(
                false
            );
        }
    });

    it('ships translated markdown for core learner docs in es, hi, and ta', () => {
        const declaredIds = new Set(DOC_LINKS.map((link) => link.id));
        for (const docId of CORE_LOCALIZED_DOC_IDS) {
            expect(declaredIds.has(docId), `core doc is not registered: ${docId}`).toBe(true);
            const english = readFileSync(path.join(PUBLIC_DIR, 'docs', `${docId}.md`), 'utf-8');
            for (const lang of ['es', 'hi', 'ta'] as const) {
                const localizedPath = path.join(PUBLIC_DIR, 'docs', lang, `${docId}.md`);
                expect(
                    existsSync(localizedPath),
                    `missing localized doc: docs/${lang}/${docId}.md`
                ).toBe(true);
                const content = readFileSync(localizedPath, 'utf-8');
                expect(content.trim().length, `empty localized doc: ${lang}/${docId}`).toBeGreaterThan(
                    10
                );
                expect(content.trim(), `untranslated doc: ${lang}/${docId}`).not.toBe(
                    english.trim()
                );
                expect(
                    /^\s*(<!doctype\s+html|<html[\s>])/i.test(content),
                    `localized doc is HTML fallback: ${lang}/${docId}`
                ).toBe(false);
            }
        }
    });
});

describe('facilitator guide docs (issue #111)', () => {
    it('registers the facilitator guide with session setup, offline fallback, and debrief sections', () => {
        const link = DOC_LINKS.find((entry) => entry.id === 'facilitator');
        expect(link).toBeTruthy();
        const content = readFileSync(path.join(PUBLIC_DIR, 'docs', 'facilitator.md'), 'utf-8');
        expect(content).toMatch(/session setup/i);
        expect(content).toMatch(/offline fallback/i);
        expect(content).toMatch(/debrief/i);
        expect(content).toMatch(/accessibility/i);
    });
});

describe('fetchJsonAsset', () => {
    it('rejects HTML responses (SPA fallback) with a clear error', async () => {
        global.fetch = (() =>
            Promise.resolve(
                new Response('<!doctype html><html></html>', {
                    status: 200,
                    headers: { 'Content-Type': 'text/html' },
                })
            )) as typeof fetch;

        await expect(fetchJsonAsset('/quests/nope.json')).rejects.toThrow(/HTML document \(SPA fallback\)/i);
    });

    it('parses and returns JSON when the content type is correct', async () => {
        global.fetch = (() =>
            Promise.resolve(
                new Response(JSON.stringify({ ok: true }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                })
            )) as typeof fetch;

        await expect(fetchJsonAsset('/quests/fine.json')).resolves.toEqual({ ok: true });
    });

    it('still parses JSON served without an explicit content type', async () => {
        global.fetch = (() =>
            Promise.resolve(new Response('{"ok":1}', { status: 200 }))) as typeof fetch;

        await expect(fetchJsonAsset('/quests/plain.json')).resolves.toEqual({ ok: 1 });
    });

    it('throws on HTTP error responses', async () => {
        global.fetch = (() =>
            Promise.resolve(new Response('gone', { status: 404 }))) as typeof fetch;

        await expect(fetchJsonAsset('/quests/gone.json')).rejects.toThrow(/404/);
    });
});

describe('fetchTextAsset', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('returns text content for markdown assets', async () => {
        vi.stubGlobal(
            'fetch',
            (() =>
                Promise.resolve(
                    new Response('# Hello', { status: 200, headers: { 'Content-Type': 'text/markdown' } })
                )) as typeof fetch
        );

        await expect(fetchTextAsset('/docs/introduction.md')).resolves.toBe('# Hello');
    });

    it('rejects HTML responses (SPA fallback) with a clear error', async () => {
        vi.stubGlobal(
            'fetch',
            (() =>
                Promise.resolve(
                    new Response('<!doctype html><html></html>', {
                        status: 200,
                        headers: { 'Content-Type': 'text/html' },
                    })
                )) as typeof fetch
        );

        await expect(fetchTextAsset('/docs/gone.md')).rejects.toThrow(StaticAssetError);
    });
});


describe('fetchDocAsset (issue #113)', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('builds language-specific paths with English at the root', () => {
        expect(docAssetPath('introduction', 'en')).toBe('/docs/introduction.md');
        expect(docAssetPath('introduction', 'es')).toBe('/docs/es/introduction.md');
        expect(docAssetPath('introduction')).toBe('/docs/introduction.md');
    });

    it('loads localized markdown and reports it as non-fallback', async () => {
        const fetchMock = vi.fn(async (url: string) => {
            expect(url).toBe('/docs/es/privacy.md');
            return new Response('# Privacidad', { status: 200 });
        });
        vi.stubGlobal('fetch', fetchMock);

        await expect(fetchDocAsset('privacy', 'es')).resolves.toEqual({
            text: '# Privacidad',
            language: 'es',
            fellBack: false,
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('falls back to English on a missing localized file and on HTML SPA fallback', async () => {
        const fetchMock = vi.fn(async (url: string) => {
            if (url === '/docs/hi/beta.md') {
                return new Response('not found', { status: 404, statusText: 'Not Found' });
            }
            if (url === '/docs/beta.md') {
                return new Response('# Private Beta Guide', { status: 200 });
            }
            throw new Error(`Unexpected fetch: ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);

        await expect(fetchDocAsset('beta', 'hi')).resolves.toEqual({
            text: '# Private Beta Guide',
            language: 'en',
            fellBack: true,
        });
        expect(fetchMock).toHaveBeenNthCalledWith(1, '/docs/hi/beta.md');
        expect(fetchMock).toHaveBeenNthCalledWith(2, '/docs/beta.md');

        const htmlFetch = vi.fn(async (url: string) => {
            if (url === '/docs/ta/beta.md') {
                return new Response('<!doctype html><html><body>app</body></html>', {
                    status: 200,
                });
            }
            if (url === '/docs/beta.md') {
                return new Response('# Private Beta Guide', { status: 200 });
            }
            throw new Error(`Unexpected fetch: ${url}`);
        });
        vi.stubGlobal('fetch', htmlFetch);

        const result = await fetchDocAsset('beta', 'ta');
        expect(result.text).toBe('# Private Beta Guide');
        expect(result.text).not.toContain('<!doctype');
        expect(result.language).toBe('en');
        expect(result.fellBack).toBe(true);
    });

    it('rejects an HTML fallback for English instead of returning it as markdown', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () =>
                new Response('<!doctype html><html></html>', {
                    status: 200,
                })
            )
        );
        await expect(fetchDocAsset('introduction', 'en')).rejects.toThrow(StaticAssetError);
        await expect(fetchDocAsset('introduction', 'es')).rejects.toThrow(StaticAssetError);
    });

    it('fails when both localized and English files are missing', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response('gone', { status: 404, statusText: 'Not Found' }))
        );
        await expect(fetchDocAsset('maker-guide', 'ta')).rejects.toThrow(StaticAssetError);
    });
});
