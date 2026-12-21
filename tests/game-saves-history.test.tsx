import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import App from '../App';
import HomePage from '../components/HomePage';
import { LanguageProvider } from '../services/i18n';
import { gameStateService } from '../services/gameStateService';
import { createTableGame, toGameState } from '../utils/tableGame';
import type { QuestConfig } from '../types';

const aadhaarRaw = readFileSync('public/quests/aadhaar-quest.json', 'utf8');
const pawsRaw = readFileSync('public/quests/paws-&-progress_-city-strays-quest.json', 'utf8');
const aadhaar = JSON.parse(aadhaarRaw) as QuestConfig;
const paws = JSON.parse(pawsRaw) as QuestConfig;

const makeTable = (config: QuestConfig, questKey: string, names: string[]) =>
    createTableGame(
        config,
        questKey,
        names.map((name) => ({ name, isAI: false }))
    );

const save = (config: QuestConfig, questKey: string, names: string[]) => {
    const table = makeTable(config, questKey, names);
    gameStateService.save(toGameState(table));
    return table;
};

const stubFetch = () => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            const target = String(url);
            if (target.startsWith('/locales/')) {
                return new Response('{}', { status: 200 });
            }
            if (target.startsWith('/quests/')) {
                return new Response(target.includes('paws') ? pawsRaw : aadhaarRaw, {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }
            if (target.startsWith('/prompts/')) {
                return new Response('Prompt context', { status: 200 });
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
    Element.prototype.scrollIntoView = vi.fn();
    stubFetch();
});

describe('multiple saved games and finished-game history (issue #20)', () => {
    it('migrates a legacy single-slot save into the multi-save list', () => {
        const table = makeTable(aadhaar, '/quests/aadhaar-quest.json', ['Asha', 'Ravi']);
        localStorage.setItem(
            'questcraft-game-state',
            JSON.stringify({ schemaVersion: 1, data: toGameState(table) })
        );

        const saves = gameStateService.listSaves();
        expect(saves).toHaveLength(1);
        expect(saves[0].questKey).toBe('/quests/aadhaar-quest.json');
        expect(saves[0].state.table?.questConfig.name.en).toBeTruthy();
    });

    it('keeps a separate save per quest and removes only the finished one', () => {
        save(aadhaar, '/quests/aadhaar-quest.json', ['Asha', 'Ravi']);
        const pawsTable = save(paws, '/quests/paws-quest.json', ['Meera', 'Dev']);

        let saves = gameStateService.listSaves();
        expect(saves.map((entry) => entry.questKey)).toEqual([
            '/quests/paws-quest.json',
            '/quests/aadhaar-quest.json',
        ]);
        expect(localStorage.getItem('questcraft-game-state')).toContain('paws');

        gameStateService.complete(toGameState(pawsTable));

        saves = gameStateService.listSaves();
        expect(saves.map((entry) => entry.questKey)).toEqual(['/quests/aadhaar-quest.json']);
        expect(localStorage.getItem('questcraft-game-state')).toContain('aadhaar');

        const history = gameStateService.listHistory();
        expect(history).toHaveLength(1);
        expect(history[0]).toMatchObject({
            questKey: '/quests/paws-quest.json',
            winnerName: 'Meera',
            players: 2,
        });
    });

    it('renders all saved games and recent history on the Play shelf', () => {
        save(aadhaar, '/quests/aadhaar-quest.json', ['Asha', 'Ravi']);
        const pawsTable = save(paws, '/quests/paws-quest.json', ['Meera', 'Dev']);
        gameStateService.complete(toGameState(pawsTable));
        save(paws, '/quests/paws-quest.json', ['Meera', 'Dev']);
        save(aadhaar, '/quests/aadhaar-quest.json', ['Asha', 'Ravi']);

        const onResume = vi.fn();
        render(
            <LanguageProvider>
                <HomePage
                    defaultQuests={[]}
                    customQuests={[]}
                    savedGame={null}
                    savedGames={gameStateService.listSaves()}
                    recentGames={gameStateService.listHistory()}
                    onOpenQuest={() => {}}
                    onResume={onResume}
                    onNavigate={() => {}}
                    onImportQuest={() => {}}
                    isMakerModeEnabled={true}
                    onToast={() => {}}
                />
            </LanguageProvider>
        );

        const cards = document.querySelectorAll('.session-card');
        expect(cards).toHaveLength(2);
        expect(screen.getByText('Recently finished')).toBeInTheDocument();
        expect(screen.getByText(/Meera won/)).toBeInTheDocument();

        fireEvent.click(cards[0].querySelector('button') as HTMLButtonElement);
        expect(onResume).toHaveBeenCalledWith('/quests/aadhaar-quest.json');
    });

    it('resumes the selected saved quest from the library', async () => {
        save(aadhaar, '/quests/aadhaar-quest.json', ['Asha', 'Ravi']);
        save(paws, '/quests/paws-quest.json', ['Meera', 'Dev']);

        render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );

        await waitFor(() => {
            expect(document.querySelectorAll('.session-card')).toHaveLength(2);
        });
        const aadhaarCard = document.querySelector(
            '.session-card[data-quest-key="/quests/aadhaar-quest.json"]'
        );
        expect(aadhaarCard).toBeTruthy();
        fireEvent.click(aadhaarCard!.querySelector('button') as HTMLButtonElement);
        await waitFor(() => {
            expect(document.getElementById('gameQuestName')?.textContent).toBe('Aadhaar Quest');
        });
    });
});
