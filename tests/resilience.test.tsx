import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import ErrorBoundary from '../components/ErrorBoundary';
import OfflineBanner from '../components/OfflineBanner';
import { LanguageProvider } from '../services/i18n';
import { loadCustomQuests, saveCustomQuests } from '../services/customQuestStorage';
import { settingsService, defaultSettings } from '../services/settingsService';

const originalLocation = window.location;
const originalFetch = globalThis.fetch;
const originalOnLine = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    settingsService.saveSettings({ ...defaultSettings });
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            throw new Error(`Unhandled fetch in test: ${url}`);
        })
    );
    Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...originalLocation, reload: vi.fn() },
    });
});

afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    if (originalOnLine) {
        Object.defineProperty(Navigator.prototype, 'onLine', originalOnLine);
    }
    vi.stubGlobal('fetch', originalFetch);
    vi.restoreAllMocks();
});

describe('ErrorBoundary', () => {
    it('shows a recoverable fallback instead of a blank screen', () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const Boom = () => {
            throw new Error('boom');
        };
        render(
            <LanguageProvider>
                <ErrorBoundary>
                    <Boom />
                </ErrorBoundary>
            </LanguageProvider>
        );
        expect(screen.getByRole('alert')).toHaveTextContent(/Something went wrong at the table/i);
        expect(screen.getByRole('button', { name: /Reload app/i })).toBeInTheDocument();
        consoleSpy.mockRestore();
    });

    it('clears local app data from the fallback and reloads', () => {
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.setItem('questcraft-custom-quests', '[]');
        localStorage.setItem('unrelated-key', 'keep');
        const Boom = () => {
            throw new Error('boom');
        };
        render(
            <LanguageProvider>
                <ErrorBoundary>
                    <Boom />
                </ErrorBoundary>
            </LanguageProvider>
        );
        fireEvent.click(screen.getByRole('button', { name: /Clear local data/i }));
        expect(localStorage.getItem('questcraft-custom-quests')).toBeNull();
        expect(localStorage.getItem('unrelated-key')).toBe('keep');
        expect((window.location.reload as ReturnType<typeof vi.fn>)).toHaveBeenCalled();
        consoleSpy.mockRestore();
    });
});

describe('OfflineBanner', () => {
    it('appears while offline and dismisses when connectivity returns', () => {
        Object.defineProperty(Navigator.prototype, 'onLine', {
            configurable: true,
            get: () => false,
        });
        render(
            <LanguageProvider>
                <OfflineBanner />
            </LanguageProvider>
        );
        expect(screen.getByRole('status')).toHaveTextContent(/You're offline/i);

        Object.defineProperty(Navigator.prototype, 'onLine', {
            configurable: true,
            get: () => true,
        });
        act(() => {
            window.dispatchEvent(new Event('online'));
        });
        expect(screen.queryByRole('status')).toBeNull();

        act(() => {
            window.dispatchEvent(new Event('offline'));
        });
        expect(screen.getByRole('status')).toHaveTextContent(/You're offline/i);
    });
});

describe('customQuestStorage', () => {
    it('round-trips saved quests and degrades to false when storage rejects writes', () => {
        const quest = { name: { en: 'Test Quest' } } as any;
        expect(saveCustomQuests([quest])).toBe(true);
        expect(loadCustomQuests()).toEqual([quest]);

        const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            const error = new Error('quota');
            error.name = 'QuotaExceededError';
            throw error;
        });
        expect(saveCustomQuests([quest])).toBe(false);
        spy.mockRestore();
    });

    it('returns an empty list for corrupt stored JSON instead of throwing', () => {
        localStorage.setItem('questcraft-custom-quests', '{broken');
        expect(loadCustomQuests()).toEqual([]);
    });
});
