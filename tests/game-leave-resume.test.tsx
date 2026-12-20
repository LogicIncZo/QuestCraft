import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import App from '../App';
import { LanguageProvider } from '../services/i18n';

const questFixture = readFileSync('public/quests/aadhaar-quest.json', 'utf8');

const startGame = async () => {
    render(
        <LanguageProvider>
            <App />
        </LanguageProvider>
    );
    const card = await waitFor(() => {
        const el = document.querySelector('button[data-quest="/quests/aadhaar-quest.json"]');
        expect(el).toBeTruthy();
        return el as HTMLButtonElement;
    });
    fireEvent.click(card);
    fireEvent.click(await screen.findByRole('button', { name: /Start game/i }));
    await waitFor(() => {
        expect(document.querySelector('.board')).toBeTruthy();
    });
    await waitFor(() => {
        expect(localStorage.getItem('questcraft-game-state')).toContain('"table"');
    });
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '#');
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            const target = String(url);
            if (target.startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            if (target.startsWith('/quests/')) {
                return { ok: true, text: async () => questFixture } as Response;
            }
            if (target.startsWith('/prompts/')) {
                return { ok: true, text: async () => 'Prompt context' } as Response;
            }
            if (target === '/api/generate') {
                return new Response('unavailable', { status: 503 });
            }
            throw new Error(`Unhandled fetch in test: ${target}`);
        })
    );
});

describe('leaving a game preserves progress (issue #12)', () => {
    it('saves on navigation and resumes from the Play shelf', async () => {
        await startGame();
        const savedBefore = localStorage.getItem('questcraft-game-state');
        expect(savedBefore).not.toBeNull();

        fireEvent.click(screen.getAllByRole('button', { name: 'Settings' })[0]);
        expect(await screen.findByText('Leave the table?')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Leave & save' }));

        await waitFor(() => {
            expect(document.body.dataset.screen).toBe('settings');
        });
        expect(localStorage.getItem('questcraft-game-state')).toBe(savedBefore);

        fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[0]);
        await waitFor(() => {
            expect(document.body.dataset.screen).toBe('library');
        });
        const resume = await screen.findByRole('button', {
            name: /Resume game|Return to the table/i,
        });
        fireEvent.click(resume);
        await waitFor(() => {
            expect(document.querySelector('.board')).toBeTruthy();
        });
    });

    it('Change model opens settings without clearing the saved game', async () => {
        await startGame();
        const savedBefore = localStorage.getItem('questcraft-game-state');

        fireEvent.click(document.getElementById('aiToggle') as HTMLButtonElement);
        fireEvent.click(await screen.findByRole('button', { name: /Change model/i }));
        expect(await screen.findByText('Leave the table?')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Leave & save' }));

        await waitFor(() => {
            expect(document.body.dataset.screen).toBe('settings');
        });
        expect(localStorage.getItem('questcraft-game-state')).toBe(savedBefore);
    });
});
