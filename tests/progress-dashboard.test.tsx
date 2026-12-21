import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import SettingsScreen from '../components/SettingsScreen';
import ProgressDashboard from '../components/ProgressDashboard';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';
import { gameStateService, MAX_FINISHED_HISTORY } from '../services/gameStateService';
import { summarizeProgress } from '../services/progressService';
import { createTableGame, toGameState } from '../utils/tableGame';
import { normalizeQuestConfig } from '../utils/questView';
import type { FinishedGameRecord } from '../services/gameStateService';
import type { QuestConfig } from '../types';

const quest: QuestConfig = normalizeQuestConfig({
    name: { en: 'Progress Quest' },
    description: { en: 'A quest for progress tests.' },
    metadata: { category: { en: 'Civics' } },
    board: {
        jailPosition: 1,
        locations: [
            { name: { en: 'Start' }, type: 'START' },
            { name: { en: 'Jail' }, type: 'JAIL' },
            { name: { en: 'Market' }, type: 'PROPERTY' },
        ],
    },
    resources: [{ name: { en: 'Money' }, initialValue: 100 }],
});

const record = (overrides: Partial<FinishedGameRecord> = {}): FinishedGameRecord => ({
    id: 'game-1',
    questKey: '/quests/one.json',
    questName: { en: 'Quest One' },
    winnerName: 'Asha',
    players: 2,
    turns: 4,
    completedAt: 1000,
    playerNames: ['Asha', 'Ravi'],
    ...overrides,
});

const seedHistory = (records: FinishedGameRecord[]) => {
    localStorage.setItem(
        'questcraft-game-history',
        JSON.stringify({ schemaVersion: 1, data: records })
    );
};

const renderDashboard = (onToast = vi.fn()) =>
    render(
        <LanguageProvider>
            <ConfirmDialogProvider>
                <ProgressDashboard onToast={onToast} />
            </ConfirmDialogProvider>
        </LanguageProvider>
    );

const renderSettings = () =>
    render(
        <LanguageProvider>
            <ConfirmDialogProvider>
                <SettingsScreen
                    customQuests={[]}
                    defaultQuests={[]}
                    onDeleteQuest={() => {}}
                    onEditQuest={() => {}}
                    onNavigateHome={() => {}}
                    onToast={() => {}}
                    isMakerModeEnabled={false}
                />
            </ConfirmDialogProvider>
        </LanguageProvider>
    );

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            throw new Error(`Unhandled fetch in test: ${url}`);
        })
    );
});

describe('progress aggregation (issue #112)', () => {
    it('summarizes completions per quest, recent results, turns and time', () => {
        const history = [
            record(),
            record({
                id: 'game-2',
                questKey: '/quests/two.json',
                questName: { en: 'Quest Two' },
                winnerName: 'Meera',
                turns: 6,
                completedAt: 2000,
                playerNames: ['Meera', 'Dev'],
            }),
            record({
                id: 'game-3',
                questKey: '/quests/one.json',
                questName: { en: 'Quest One' },
                winnerName: 'Ravi',
                turns: 8,
                completedAt: 3000,
            }),
        ];
        const summary = summarizeProgress(history, 125);
        expect(summary.totalGames).toBe(3);
        expect(summary.totalTurns).toBe(18);
        expect(summary.averageTurns).toBe(6);
        expect(summary.totalTimeSeconds).toBe(125);
        expect(summary.recent.map((entry) => entry.id)).toEqual([
            'game-3',
            'game-2',
            'game-1',
        ]);

        expect(summary.quests).toHaveLength(2);
        const one = summary.quests[0];
        expect(one).toMatchObject({
            questKey: '/quests/one.json',
            plays: 2,
            totalTurns: 12,
            averageTurns: 6,
            lastPlayedAt: 3000,
            lastWinner: 'Ravi',
        });
        expect(one.seats.find((seat) => seat.name === 'Asha')).toMatchObject({
            games: 2,
            wins: 1,
        });
        expect(summary.quests[1]).toMatchObject({
            questKey: '/quests/two.json',
            plays: 1,
            totalTurns: 6,
            lastWinner: 'Meera',
        });
    });

    it('handles malformed, empty and legacy history records safely', () => {
        const empty = summarizeProgress([], 0);
        expect(empty).toMatchObject({
            totalGames: 0,
            totalTurns: 0,
            averageTurns: 0,
            totalTimeSeconds: 0,
            quests: [],
            recent: [],
        });
        expect(summarizeProgress(undefined as any, Number.NaN).totalGames).toBe(0);

        const legacy = summarizeProgress([
            null as any,
            { broken: true } as any,
            { questKey: '/quests/old.json', turns: '5', completedAt: '40' } as any,
            { questKey: 'bad-turns', turns: 'nope', completedAt: 10 } as any,
        ], -20);
        expect(legacy.totalGames).toBe(2);
        expect(legacy.totalTurns).toBe(5);
        expect(legacy.totalTimeSeconds).toBe(0);
        expect(legacy.quests.find((entry) => entry.questKey === '/quests/old.json')).toMatchObject({
            plays: 1,
            totalTurns: 5,
            averageTurns: 5,
            lastPlayedAt: 40,
        });
        expect(
            legacy.quests.find((entry) => entry.questKey === '/quests/old.json')?.questName
        ).toEqual({ en: '/quests/old.json' });
    });
});

describe('history retention and clearing (issue #112)', () => {
    it('retains a longer finished-game history and clears only history', () => {
        const table = createTableGame(quest, '/quests/progress.json', [
            { name: 'Asha', isAI: false },
            { name: 'Ravi', isAI: false },
        ]);
        const otherTable = createTableGame(quest, '/quests/active.json', [
            { name: 'Meera', isAI: false },
            { name: 'Dev', isAI: false },
        ]);
        gameStateService.save(toGameState(otherTable));
        localStorage.setItem('questcraft-custom-quests', JSON.stringify({ schemaVersion: 1, data: [] }));

        let now = 1000;
        const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => (now += 10));
        try {
            for (let i = 1; i <= MAX_FINISHED_HISTORY + 5; i += 1) {
                const nextTable = { ...table, turn: i };
                gameStateService.complete(toGameState(nextTable));
            }
        } finally {
            nowSpy.mockRestore();
        }

        const history = gameStateService.listHistory();
        expect(history).toHaveLength(MAX_FINISHED_HISTORY);
        expect(history[0].turns).toBe(MAX_FINISHED_HISTORY + 5);
        expect(history[history.length - 1].turns).toBe(6);
        expect(history[0].playerNames).toEqual(['Asha', 'Ravi']);

        gameStateService.clearHistory();
        expect(gameStateService.listHistory()).toEqual([]);
        expect(localStorage.getItem('questcraft-game-history')).toBeNull();
        expect(gameStateService.listSaves().map((entry) => entry.questKey)).toEqual([
            '/quests/active.json',
        ]);
        expect(localStorage.getItem('questcraft-custom-quests')).toContain('schemaVersion');
    });
});

describe('progress dashboard UI (issue #112)', () => {
    it('shows an informative empty state in Settings for new users', () => {
        renderSettings();
        const nav = screen.getByRole('navigation', { name: 'Settings sections' });
        expect(within(nav).getByRole('link', { name: 'Progress' })).toBeInTheDocument();
        const section = document.getElementById('settings-progress') as HTMLElement;
        expect(section).toBeTruthy();
        expect(within(section).getByText('Your progress')).toBeInTheDocument();
        expect(within(section).getByText('No finished games yet')).toBeInTheDocument();
        expect(within(section).getByText(/Finish a quest from the shelf/)).toBeInTheDocument();
        expect(within(section).queryByRole('button', { name: 'Clear history' })).toBeNull();
    });

    it('renders aggregated stats, per-quest summaries and recent results', () => {
        seedHistory([
            record(),
            record({
                id: 'game-2',
                questKey: '/quests/two.json',
                questName: { en: 'Quest Two' },
                winnerName: 'Meera',
                turns: 6,
                completedAt: 2000,
            }),
        ]);
        localStorage.setItem(
            'questcraft-usage-stats',
            JSON.stringify({ totalInputTokens: 0, totalOutputTokens: 0, totalCost: 0, timePlayedInSeconds: 125 })
        );
        renderDashboard();

        expect(screen.getByText('Quests completed')).toBeInTheDocument();
        expect(screen.getByText('Total turns')).toBeInTheDocument();
        expect(screen.getByText('Time played')).toBeInTheDocument();
        expect(screen.getByText('2 min')).toBeInTheDocument();
        expect(screen.getAllByText('Quest One').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Quest Two').length).toBeGreaterThan(0);
        expect(screen.getByText('Last winner: Asha')).toBeInTheDocument();
        expect(screen.getByText('Last winner: Meera')).toBeInTheDocument();
        expect(screen.getAllByText(/Asha won · 4 turns/).length).toBeGreaterThan(0);
        expect(screen.getByRole('button', { name: 'Clear history' })).toBeInTheDocument();
    });

    it('clears history after confirmation without touching active saves or quests', async () => {
        const onToast = vi.fn();
        seedHistory([record()]);
        localStorage.setItem('questcraft-game-saves', JSON.stringify({ schemaVersion: 1, data: [] }));
        localStorage.setItem('questcraft-custom-quests', JSON.stringify({ schemaVersion: 1, data: [] }));
        renderDashboard(onToast);

        fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
        const dialog = await screen.findByRole('alertdialog');
        expect(within(dialog).getByText('Clear finished-game history?')).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        expect(localStorage.getItem('questcraft-game-history')).not.toBeNull();
        expect(screen.getAllByText('Quest One').length).toBeGreaterThan(0);

        fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
        const confirmDialog = await screen.findByRole('alertdialog');
        fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Clear history' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Game history cleared'));
        expect(screen.getByText('No finished games yet')).toBeInTheDocument();
        expect(localStorage.getItem('questcraft-game-history')).toBeNull();
        expect(localStorage.getItem('questcraft-game-saves')).not.toBeNull();
        expect(localStorage.getItem('questcraft-custom-quests')).not.toBeNull();
    });
});
