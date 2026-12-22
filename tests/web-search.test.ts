import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { webSearchService } from '../services/webSearchService';
import { SearchEngine } from '../types';

const originalFetch = globalThis.fetch;
const originalExaKey = webSearchService.EXA_API_KEY;
const hadSettingsService = Object.prototype.hasOwnProperty.call(globalThis, 'settingsService');
const originalSettingsService = (globalThis as any).settingsService;

const setProvider = (providerId?: string) => {
    (globalThis as any).settingsService = {
        getAiSettings: () => (providerId ? { providerId } : {}),
    };
};

beforeEach(() => {
    vi.restoreAllMocks();
});

afterEach(() => {
    (globalThis as any).fetch = originalFetch;
    (webSearchService as any).EXA_API_KEY = originalExaKey;
    if (hadSettingsService) {
        (globalThis as any).settingsService = originalSettingsService;
    } else {
        delete (globalThis as any).settingsService;
    }
});

describe('webSearchService', () => {
    it('reports search availability for BYOLLM providers and not community', () => {
        delete (globalThis as any).settingsService;
        expect(webSearchService.isSearchAvailable()).toBe(true);
        setProvider('community');
        expect(webSearchService.isSearchAvailable()).toBe(false);
        setProvider('openai');
        expect(webSearchService.isSearchAvailable()).toBe(true);
    });

    it('returns [] for unsupported engines in BYOLLM mode', async () => {
        setProvider('openai');
        (webSearchService as any).EXA_API_KEY = 'key';
        const results = await webSearchService.search('q', {
            engine: 'UNKNOWN' as SearchEngine,
            maxResults: 5,
        });
        expect(results).toEqual([]);
    });

    it('searchExa returns [] without a key and maps results with defaults', async () => {
        (webSearchService as any).EXA_API_KEY = undefined;
        expect(
            await webSearchService.searchExa('q', { engine: SearchEngine.EXA, maxResults: 5 })
        ).toEqual([]);

        (webSearchService as any).EXA_API_KEY = 'exa-key';
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({
                results: [{ title: 'T', url: 'https://x', text: 'snippet' }],
            }),
        }));
        (globalThis as any).fetch = fetchMock;
        const results = await webSearchService.searchExa('test query', {
            engine: SearchEngine.EXA,
            maxResults: 0,
        });
        expect(results).toEqual([
            {
                title: 'T',
                url: 'https://x',
                snippet: 'snippet',
                publishedDate: undefined,
                source: undefined,
            },
        ]);
        const [url, init] = fetchMock.mock.calls[0] as any[];
        expect(url).toBe('https://api.exa.ai/search');
        expect(init.headers['x-api-key']).toBe('exa-key');
        expect(JSON.parse(init.body)).toMatchObject({ query: 'test query', numResults: 5 });
    });

    it('searchExa surfaces non-ok responses through search() as []', async () => {
        setProvider('openai');
        (webSearchService as any).EXA_API_KEY = 'exa-key';
        (globalThis as any).fetch = vi.fn(async () => ({ ok: false, status: 429 }) as Response);

        const results = await webSearchService.search('q');
        expect(results).toEqual([]);
    });

    it('searchDuckDuckGo throws on non-ok responses', async () => {
        (globalThis as any).fetch = vi.fn(async () => ({ ok: false, status: 500 }) as Response);
        await expect(
            webSearchService.searchDuckDuckGo('q', {
                engine: SearchEngine.DUCKDUCKGO,
                maxResults: 5,
            })
        ).rejects.toThrow('DuckDuckGo error: 500');
    });

    it('searchDuckDuckGo limits results and tolerates empty HTML', async () => {
        (globalThis as any).fetch = vi.fn(async () => ({
            ok: true,
            text: async () =>
                '<a class="result__a" href="https://a.example">T1</a><a class="result__snippet">S1</a><a class="result__a" href="https://b.example">T2</a><a class="result__snippet">S2</a>',
        }));
        const results = await webSearchService.searchDuckDuckGo('q', {
            engine: SearchEngine.DUCKDUCKGO,
            maxResults: 1,
        });
        expect(results).toHaveLength(1);
        expect(results[0].title).toBe('T1');

        (globalThis as any).fetch = vi.fn(async () => ({
            ok: true,
            text: async () => '<html>no results</html>',
        }));
        expect(
            await webSearchService.searchDuckDuckGo('q', {
                engine: SearchEngine.DUCKDUCKGO,
                maxResults: 5,
            })
        ).toEqual([]);
    });

    it('searchBrave returns [] without a key and maps successful results', async () => {
        const previous = process.env.BRAVE_API_KEY;
        delete process.env.BRAVE_API_KEY;
        try {
            expect(
                await webSearchService.searchBrave('q', {
                    engine: SearchEngine.BRAVE,
                    maxResults: 5,
                })
            ).toEqual([]);

            process.env.BRAVE_API_KEY = 'brave-key';
            (globalThis as any).fetch = vi.fn(async () => ({
                ok: true,
                json: async () => ({
                    web: {
                        results: [
                            {
                                title: { value: 'Title' },
                                url: { value: 'https://brave.example' },
                                description: { value: 'Desc' },
                            },
                        ],
                    },
                }),
            }));
            const results = await webSearchService.searchBrave('q', {
                engine: SearchEngine.BRAVE,
                maxResults: 3,
            });
            expect(results).toEqual([
                {
                    title: 'Title',
                    url: 'https://brave.example',
                    snippet: 'Desc',
                    source: 'Brave',
                },
            ]);

            (globalThis as any).fetch = vi.fn(async () => ({
                ok: true,
                json: async () => ({}),
            }));
            expect(
                await webSearchService.searchBrave('q', {
                    engine: SearchEngine.BRAVE,
                    maxResults: 3,
                })
            ).toEqual([]);
        } finally {
            if (previous === undefined) delete process.env.BRAVE_API_KEY;
            else process.env.BRAVE_API_KEY = previous;
        }
    });

    it('searchBrave errors are swallowed by search()', async () => {
        const previous = process.env.BRAVE_API_KEY;
        process.env.BRAVE_API_KEY = 'brave-key';
        setProvider('openai');
        (webSearchService as any).EXA_API_KEY = 'exa-key';
        try {
            (globalThis as any).fetch = vi.fn(async () => ({ ok: false, status: 503 }) as Response);
            const results = await webSearchService.search('q', {
                engine: SearchEngine.BRAVE,
                maxResults: 5,
            });
            expect(results).toEqual([]);
        } finally {
            if (previous === undefined) delete process.env.BRAVE_API_KEY;
            else process.env.BRAVE_API_KEY = previous;
        }
    });

    it('generateGroundedPrompt returns the base prompt without results', () => {
        expect(webSearchService.generateGroundedPrompt('base', [])).toBe('base');
    });

    it('generateGroundedPrompt formats top three results and warns on long context', () => {
        const results = [1, 2, 3, 4].map((n) => ({
            title: `Title ${n}`,
            snippet: `Snippet ${n}`,
            url: `https://${n}.example`,
            source: `Source ${n}`,
        }));
        const prompt = webSearchService.generateGroundedPrompt('Base prompt', results, 5);
        expect(prompt).toContain('Base prompt');
        expect(prompt).toContain('[1] Title 1');
        expect(prompt).toContain('[3] Title 3');
        expect(prompt).not.toContain('Title 4');
        expect(prompt).toContain('# Search Results');
    });
});
