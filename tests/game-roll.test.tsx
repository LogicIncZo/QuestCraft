import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import GamePage from '../components/GamePage';
import { LanguageProvider } from '../services/i18n';
import { createTableGame } from '../utils/tableGame';
import type { QuestConfig } from '../types';

const quest = JSON.parse(
    readFileSync('public/quests/paws-&-progress_-city-strays-quest.json', 'utf8')
) as QuestConfig;

const originalMatchMedia = window.matchMedia;
const originalRandom = Math.random;

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }));
    const sequence = [0.05, 0.25];
    let index = 0;
    Math.random = () => sequence[index++ % sequence.length];
});

afterEach(() => {
    window.matchMedia = originalMatchMedia;
    Math.random = originalRandom;
});

describe('GamePage roll resolution regression (issue #7)', () => {
    it('rolls, moves and reaches a card without a board-length error', async () => {
        const data = createTableGame(quest, '/quests/paws.json', [
            { name: 'Asha', isAI: false },
            { name: 'Ravi', isAI: false },
        ]);

        render(
            <LanguageProvider>
                <GamePage initialData={data} onExit={() => {}} />
            </LanguageProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
        await waitFor(
            () => {
                expect(document.querySelector('[data-action]')).toBeTruthy();
            },
            { timeout: 1500 }
        );
    });
});
