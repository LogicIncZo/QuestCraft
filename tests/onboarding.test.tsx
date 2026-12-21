import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import App from '../App';
import { LanguageProvider } from '../services/i18n';
import { settingsService, defaultSettings } from '../services/settingsService';
import { onboardingService } from '../services/onboardingService';
import { readFileSync } from 'node:fs';

const questFixture = readFileSync('public/quests/aadhaar-quest.json', 'utf8');

const stubFetch = () => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            const target = String(url);
            if (target.startsWith('/locales/')) {
                return new Response('{}', { status: 200 });
            }
            if (target.startsWith('/quests/')) {
                return new Response(questFixture, { status: 200 });
            }
            if (target === '/api/generate') {
                return new Response('unavailable', { status: 503 });
            }
            throw new Error(`Unhandled fetch in test: ${target}`);
        })
    );
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '#');
    settingsService.saveSettings({ ...defaultSettings });
    stubFetch();
});

describe('first-run onboarding (issue #22)', () => {
    it('walks a new player through language and AI provider, then saves choices', async () => {
        render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );

        const dialog = await screen.findByRole('dialog', { name: 'Welcome to QuestCraft' });
        expect(dialog).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Get started' }));

        expect(screen.getByText('Set up your table')).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'es' } });
        fireEvent.change(screen.getByLabelText('AI provider'), { target: { value: 'gemini' } });
        fireEvent.click(screen.getByRole('button', { name: 'Start exploring' }));

        await waitFor(() => {
            expect(screen.queryByRole('dialog', { name: /Welcome to QuestCraft/i })).toBeNull();
        });
        expect(onboardingService.isComplete()).toBe(true);
        expect(settingsService.getLanguage()).toBe('es');
        expect(settingsService.getAiSettings().providerId).toBe('gemini');
        expect(settingsService.getAiSettings().model).toBe('gemini-2.5-flash');
    });

    it('can be skipped without changing settings and is not shown again', async () => {
        const { unmount } = render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );

        await screen.findByRole('dialog', { name: 'Welcome to QuestCraft' });
        fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));

        await waitFor(() => {
            expect(screen.queryByRole('dialog', { name: /Welcome to QuestCraft/i })).toBeNull();
        });
        expect(onboardingService.isComplete()).toBe(true);
        expect(settingsService.getLanguage()).toBe('en');
        expect(settingsService.getAiSettings().providerId).toBe('community');
        unmount();

        render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );
        expect(screen.queryByRole('dialog', { name: /Welcome to QuestCraft/i })).toBeNull();
    });

    it('can be replayed from a contextual help event', async () => {
        onboardingService.complete();
        render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );
        expect(screen.queryByRole('dialog', { name: /Welcome to QuestCraft/i })).toBeNull();

        act(() => {
            onboardingService.reset();
        });
        expect(
            await screen.findByRole('dialog', { name: 'Welcome to QuestCraft' })
        ).toBeInTheDocument();
    });
});
