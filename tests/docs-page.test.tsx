import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import DocsPage from '../components/DocsPage';
import DocContent from '../components/DocContent';
import { LanguageProvider, useTranslation } from '../services/i18n';
import { settingsService } from '../services/settingsService';

const markdownFor = (docId: string) =>
    [
        `# ${docId} title`,
        '',
        'Intro paragraph.',
        '',
        `## ${docId} first heading`,
        '',
        'Body text.',
        '',
        `### ${docId} sub heading`,
        '',
        `## ${docId} second heading`,
        '',
        'More body text.',
    ].join('\n');

const originalMatchMedia = window.matchMedia;
const originalIntersectionObserver = globalThis.IntersectionObserver;
const originalRaf = window.requestAnimationFrame;

let observers: { callback: IntersectionObserverCallback; observe: ReturnType<typeof vi.fn> }[] = [];

class FakeIntersectionObserver {
    callback: IntersectionObserverCallback;
    observe = vi.fn();
    disconnect = vi.fn();
    unobserve = vi.fn();
    root = null;
    rootMargin = '';
    thresholds = [];

    constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
        observers.push({ callback, observe: this.observe });
    }

    takeRecords() {
        return [];
    }
}

beforeEach(() => {
    observers = [];
    Element.prototype.scrollIntoView = vi.fn();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }));
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            const match = String(url).match(/^\/docs\/(?:(es|hi|ta)\/)?([^/]+)\.md$/);
            if (!match) throw new Error(`Unhandled fetch in docs test: ${url}`);
            const [, lang, docId] = match;
            return { ok: true, text: async () => markdownFor(lang ? `${lang}-${docId}` : docId) } as Response;
        })
    );
});

afterEach(() => {
    settingsService.saveLanguage('en');
    window.matchMedia = originalMatchMedia;
    globalThis.IntersectionObserver = originalIntersectionObserver;
    window.requestAnimationFrame = originalRaf;
});

const renderDocs = async () => {
    render(
        <LanguageProvider>
            <DocsPage />
        </LanguageProvider>
    );
    await screen.findByRole('heading', { level: 1, name: /introduction title/i });
};

describe('DocsPage', () => {
    it('loads the first doc, renders navigation and a table of contents from H2 headings', async () => {
        await renderDocs();

        const nav = screen.getByRole('navigation', { name: 'Documentation' });
        expect(nav.querySelectorAll('button.docs-nav-item').length).toBeGreaterThan(1);
        expect(nav.querySelector('button[aria-current="page"]')?.textContent).toBe(
            'Introduction to QuestCraft'
        );
        expect(screen.getByText('Intro paragraph.')).toBeInTheDocument();

        const toc = screen.getByRole('navigation', { name: 'On this page' });
        expect(toc).toHaveTextContent('introduction first heading');
        expect(toc).toHaveTextContent('introduction second heading');
        expect(toc).not.toHaveTextContent('introduction sub heading');
        expect(toc.querySelector('a.active')?.textContent).toBe('introduction first heading');
    });

    it('scrolls to a heading from the TOC with smooth or reduced-motion behavior', async () => {
        await renderDocs();
        const toc = screen.getByRole('navigation', { name: 'On this page' });
        const firstLink = within(toc).getByRole('link', { name: /first heading/i });
        fireEvent.click(firstLink);
        expect(
            document.getElementById('introduction-first-heading')?.scrollIntoView
        ).toHaveBeenCalledWith({
            behavior: 'smooth',
            block: 'start',
        });

        (window.matchMedia as any).mockImplementation((query: string) => ({
            matches: query.includes('prefers-reduced-motion'),
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
        }));
        fireEvent.click(within(toc).getByRole('link', { name: /second heading/i }));
        expect(
            document.getElementById('introduction-second-heading')?.scrollIntoView
        ).toHaveBeenCalledWith({
            behavior: 'auto',
            block: 'start',
        });
    });

    it('switches documents and resets headings and scroll position', async () => {
        const scrollTo = vi.fn();
        const raf = vi.fn((cb: FrameRequestCallback) => {
            cb(0);
            return 1;
        });
        window.requestAnimationFrame = raf;

        render(
            <LanguageProvider>
                <div className="screen">
                    <DocsPage />
                </div>
            </LanguageProvider>
        );
        const screenEl = document.querySelector('.screen') as HTMLElement;
        screenEl.scrollTo = scrollTo as any;
        await screen.findByRole('heading', { level: 1, name: /introduction title/i });

        const nav = screen.getByRole('navigation', { name: 'Documentation' });
        fireEvent.click(within(nav).getByRole('button', { name: 'Quest JSON Schema' }));

        await screen.findByRole('heading', { level: 1, name: /quest-schema title/i });
        expect(within(nav).getByRole('button', { name: 'Quest JSON Schema' })).toHaveAttribute(
            'aria-current',
            'page'
        );
        expect(raf).toHaveBeenCalled();
        expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
        expect(
            await screen.findByRole('heading', { level: 2, name: 'quest-schema first heading' })
        ).toBeInTheDocument();
    });

    it('opens the Facilitator Guide from the docs navigation', async () => {
        await renderDocs();
        const nav = screen.getByRole('navigation', { name: 'Documentation' });
        fireEvent.click(within(nav).getByRole('button', { name: 'Facilitator Guide' }));
        expect(
            await screen.findByRole('heading', { level: 1, name: /facilitator title/i })
        ).toBeInTheDocument();
        expect(within(nav).getByRole('button', { name: 'Facilitator Guide' })).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('tracks the active heading through IntersectionObserver entries', async () => {
        await renderDocs();
        expect(observers.length).toBeGreaterThan(0);
        const observer = observers[observers.length - 1];
        expect(observer.observe).toHaveBeenCalled();

        const target = document.getElementById('introduction-second-heading')!;
        act(() => {
            observer.callback(
                [{ isIntersecting: true, target } as unknown as IntersectionObserverEntry],
                {} as IntersectionObserver
            );
        });
        const toc = screen.getByRole('navigation', { name: 'On this page' });
        expect(within(toc).getByRole('link', { name: /second heading/i })).toHaveClass('active');
    });

    it('shows an error state when a doc fails to load', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string) => {
                if (String(url).startsWith('/locales/')) {
                    return { ok: true, json: async () => ({}) } as Response;
                }
                throw new Error('offline');
            })
        );
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        render(
            <LanguageProvider>
                <DocsPage />
            </LanguageProvider>
        );
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Could not load this documentation page.'
        );
        expect(error).toHaveBeenCalled();
        error.mockRestore();
    });
});

describe('DocContent', () => {
    it('ignores late responses after unmount and reports errors', async () => {
        let resolveFetch: (value: any) => void = () => {};
        vi.stubGlobal(
            'fetch',
            vi.fn(
                () =>
                    new Promise((resolve) => {
                        resolveFetch = resolve;
                    })
            )
        );
        const onHeadings = vi.fn();
        const { unmount } = render(<DocContent docId="late" onHeadingsExtracted={onHeadings} />);
        unmount();
        await act(async () => {
            resolveFetch({ ok: true, status: 200, text: async () => '# Late' });
            await Promise.resolve();
        });
        expect(onHeadings).not.toHaveBeenCalled();

        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: false, status: 500, statusText: 'Server Error' }))
        );
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        render(<DocContent docId="broken" onHeadingsExtracted={vi.fn()} />);
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not load');
        error.mockRestore();
    });
});

// Local helper to keep queries scoped to TOC/nav regions.
function within(element: HTMLElement) {
    return {
        getByRole: (role: string, options?: { name?: RegExp | string }) =>
            Array.from(element.querySelectorAll(role === 'link' ? 'a' : 'button')).find((el) => {
                const name = el.textContent || '';
                const expected = options?.name;
                return expected instanceof RegExp ? expected.test(name) : name === expected;
            }) as HTMLElement,
        getByText: (pattern: RegExp | string) =>
            Array.from(element.querySelectorAll('*')).find((el) => {
                const text = el.textContent || '';
                return pattern instanceof RegExp ? pattern.test(text) : text === pattern;
            }) as HTMLElement,
    };
}


describe('localized docs (issue #113)', () => {
    it('loads translated markdown and sets document language metadata for Spanish', async () => {
        settingsService.saveLanguage('es');
        const fetchMock = vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            if (url === '/docs/es/introduction.md') {
                return { ok: true, text: async () => markdownFor('es-introduction') } as Response;
            }
            throw new Error(`Unexpected fetch: ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);
        render(
            <LanguageProvider>
                <DocsPage />
            </LanguageProvider>
        );

        expect(
            await screen.findByRole('heading', { level: 1, name: /es-introduction title/i })
        ).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledWith('/docs/es/introduction.md');
        expect(fetchMock).not.toHaveBeenCalledWith('/docs/introduction.md');
        const body = document.querySelector('.doc-body') as HTMLElement;
        expect(body).toHaveAttribute('lang', 'es');
        expect(body).toHaveAttribute('data-doc-lang', 'es');
        expect(body).toHaveAttribute('data-doc-fallback', 'false');
    });

    it('falls back to English when a localized doc is missing', async () => {
        settingsService.saveLanguage('hi');
        const fetchMock = vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            if (url === '/docs/hi/introduction.md') {
                return { ok: false, status: 404, statusText: 'Not Found' } as Response;
            }
            if (url === '/docs/introduction.md') {
                return { ok: true, text: async () => markdownFor('introduction') } as Response;
            }
            throw new Error(`Unexpected fetch: ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);
        render(
            <LanguageProvider>
                <DocsPage />
            </LanguageProvider>
        );

        expect(
            await screen.findByRole('heading', { level: 1, name: /^introduction title$/i })
        ).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledWith('/docs/hi/introduction.md');
        expect(fetchMock).toHaveBeenCalledWith('/docs/introduction.md');
        const body = document.querySelector('.doc-body') as HTMLElement;
        expect(body).toHaveAttribute('lang', 'en');
        expect(body).toHaveAttribute('data-doc-lang', 'en');
        expect(body).toHaveAttribute('data-doc-fallback', 'true');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('does not accept an HTML SPA fallback as markdown and retries English', async () => {
        settingsService.saveLanguage('ta');
        const fetchMock = vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            if (url === '/docs/ta/introduction.md') {
                return {
                    ok: true,
                    text: async () => '<!doctype html><html><body>SPA fallback</body></html>',
                } as Response;
            }
            if (url === '/docs/introduction.md') {
                return { ok: true, text: async () => markdownFor('introduction') } as Response;
            }
            throw new Error(`Unexpected fetch: ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);
        render(
            <LanguageProvider>
                <DocsPage />
            </LanguageProvider>
        );

        expect(
            await screen.findByRole('heading', { level: 1, name: /^introduction title$/i })
        ).toBeInTheDocument();
        expect(document.querySelector('.doc-body')?.innerHTML).not.toContain('SPA fallback');
        expect(document.querySelector('.doc-body')).toHaveAttribute('data-doc-lang', 'en');
        expect(document.querySelector('.doc-body')).toHaveAttribute('data-doc-fallback', 'true');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('shows the error state when both localized and English docs are missing or HTML', async () => {
        settingsService.saveLanguage('es');
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string) => {
                if (String(url).startsWith('/locales/')) {
                    return { ok: true, json: async () => ({}) } as Response;
                }
                if (String(url).startsWith('/docs/')) {
                    return {
                        ok: true,
                        text: async () => '<html><body>not markdown</body></html>',
                    } as Response;
                }
                throw new Error(`Unexpected fetch: ${url}`);
            })
        );
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        render(
            <LanguageProvider>
                <DocsPage />
            </LanguageProvider>
        );
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Could not load this documentation page.'
        );
        error.mockRestore();
    });

    it('reloads translated content when the language changes on a mounted docs page', async () => {
        let setLang: ((lang: 'en' | 'es' | 'hi' | 'ta') => void) | null = null;
        const Switcher: React.FC = () => {
            const { setLanguage } = useTranslation();
            setLang = setLanguage;
            return null;
        };
        const fetchMock = vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            const match = String(url).match(/^\/docs\/(?:(es|hi|ta)\/)?([^/]+)\.md$/);
            if (!match) throw new Error(`Unexpected fetch: ${url}`);
            const [, lang, docId] = match;
            return {
                ok: true,
                text: async () => markdownFor(lang ? `${lang}-${docId}` : docId),
            } as Response;
        });
        vi.stubGlobal('fetch', fetchMock);
        render(
            <LanguageProvider>
                <Switcher />
                <DocsPage />
            </LanguageProvider>
        );
        await screen.findByRole('heading', { level: 1, name: /introduction title/i });
        expect(document.querySelector('.doc-body')).toHaveAttribute('data-doc-lang', 'en');

        act(() => {
            setLang?.('ta');
        });

        expect(
            await screen.findByRole('heading', { level: 1, name: /ta-introduction title/i })
        ).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledWith('/docs/ta/introduction.md');
        const body = document.querySelector('.doc-body') as HTMLElement;
        expect(body).toHaveAttribute('lang', 'ta');
        expect(body).toHaveAttribute('data-doc-lang', 'ta');
        expect(body).toHaveAttribute('data-doc-fallback', 'false');
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
