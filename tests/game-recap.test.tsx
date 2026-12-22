import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import ActionPanel from '../components/ActionPanel';
import HomePage from '../components/HomePage';
import { LanguageProvider } from '../services/i18n';
import { gameStateService } from '../services/gameStateService';
import { normalizeQuestConfig } from '../utils/questView';
import {
    chooseScenarioOption,
    createTableGame,
    makeCardForSpace,
    makeScenarioCard,
    normalizeTableGame,
    resolveJailTurn,
    summarizeTurnHistory,
    toGameState,
} from '../utils/tableGame';
import type { ManagedScenario, QuestConfig, TableGameData, TableTurnRecord } from '../types';
import { MAX_TURN_HISTORY } from '../types';

const scenario: ManagedScenario = {
    id: 'recap-market',
    title: { en: 'Market day' },
    description: { en: 'A stall offers a risky bargain.' },
    choices: [
        {
            text: { en: 'Buy the spare parts' },
            outcome: {
                explanation: { en: 'The stall rewards your gamble.' },
                resourceChanges: [{ name: 'Money', value: 20 }],
            },
        },
        {
            text: { en: 'Walk away' },
            outcome: {
                explanation: { en: 'You keep your savings.' },
                resourceChanges: [{ name: 'Money', value: -5 }],
            },
        },
    ],
    custom: false,
    enabled: true,
};

const quest: QuestConfig = normalizeQuestConfig({
    name: { en: 'Recap Quest' },
    description: { en: 'A quest about trade-offs.' },
    metadata: { category: { en: 'Civics · Trade-offs' } },
    resources: [
        {
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-amber-500',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 200,
        },
    ],
    board: {
        jailPosition: 1,
        locations: [
            { name: { en: 'Start' }, description: { en: 'Begin.' }, type: 'START' },
            { name: { en: 'Jail' }, description: { en: 'Held.' }, type: 'JAIL' },
            { name: { en: 'Market' }, description: { en: 'Trading.' }, type: 'PROPERTY' },
            { name: { en: 'Chance' }, description: { en: 'Fate.' }, type: 'CHANCE' },
        ],
    },
    chanceCards: [
        {
            description: { en: 'A small windfall.' },
            resourceChanges: [{ name: 'Money', value: 15 }],
        },
    ],
    footerSections: [],
    pregeneratedScenarios: { Market: [scenario] },
});

const makeGame = (): TableGameData =>
    createTableGame(quest, '/quests/recap.json', [
        { name: 'Asha', isAI: false },
        { name: 'Ravi', isAI: false },
    ]);

const makeRecord = (overrides: Partial<TableTurnRecord> = {}): TableTurnRecord => ({
    turn: 1,
    playerId: 0,
    playerName: 'Asha',
    locIndex: 2,
    space: 'Market',
    kind: 'scenario',
    title: 'Market day',
    choice: 'Buy the spare parts',
    outcome: 'The stall rewards your gamble.',
    deltas: [{ name: 'money', value: 20, next: 120 }],
    ...overrides,
});

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    cleanup();
});

describe('turn history recording and normalization (issue #102)', () => {
    it('records a scenario choice with player, space, choice and deltas', () => {
        const data = makeGame();
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.card = makeScenarioCard(quest, 'en', data, 2, scenario, 'pregen');
        expect(chooseScenarioOption(quest, data, 0)).toBe(true);
        expect(data.history).toHaveLength(1);
        expect(data.history?.[0]).toMatchObject({
            turn: 1,
            playerName: 'Asha',
            locIndex: 2,
            space: 'Market',
            choice: 'Buy the spare parts',
            deltas: [{ name: 'money', value: 20, next: 120 }],
        });
    });

    it('records non-property cards and jail turns', () => {
        const data = makeGame();
        data.phase = 'resolve';
        makeCardForSpace(quest, 'en', data, 3);
        expect(data.history?.[0]).toMatchObject({
            playerName: 'Asha',
            kind: 'chance',
            space: 'Chance',
        });
        data.players[1].inJail = true;
        data.players[1].position = 1;
        data.current = 1;
        resolveJailTurn(quest, 'en', data);
        expect(data.history?.[1]).toMatchObject({ playerName: 'Ravi', kind: 'jail' });
    });

    it('caps history and normalizes older saves without history', () => {
        const older = makeGame() as Partial<TableGameData>;
        delete older.history;
        const normalized = normalizeTableGame(older as TableGameData);
        expect(normalized.history).toEqual([]);

        const data = makeGame();
        data.history = Array.from({ length: MAX_TURN_HISTORY + 10 }, (_, index) =>
            makeRecord({ turn: index + 1 })
        );
        const capped = normalizeTableGame(data);
        expect(capped.history).toHaveLength(MAX_TURN_HISTORY);
        expect(capped.history?.[0].turn).toBe(11);

        const malformed = makeGame() as TableGameData;
        (malformed as any).history = [
            null,
            { turn: 'x' },
            { turn: 2, playerName: 'Asha', title: 'Ok', deltas: [{ bad: true }] },
        ];
        const cleaned = normalizeTableGame(malformed);
        expect(cleaned.history).toHaveLength(1);
        expect(cleaned.history?.[0]).toMatchObject({
            playerName: 'Asha',
            title: 'Ok',
            deltas: [],
        });
    });

    it('summarizes largest gain and loss from history', () => {
        const highlights = summarizeTurnHistory([
            makeRecord({ deltas: [{ name: 'money', value: 20, next: 120 }] }),
            makeRecord({
                turn: 2,
                playerName: 'Ravi',
                deltas: [
                    { name: 'money', value: -35, next: 65 },
                    { name: 'trust', value: 8, next: 58 },
                ],
            }),
        ]);
        expect(highlights.moments).toHaveLength(2);
        expect(highlights.largestGain?.delta.value).toBe(20);
        expect(highlights.largestLoss?.record.playerName).toBe('Ravi');
        expect(highlights.largestLoss?.delta.value).toBe(-35);
    });
});

describe('game-over learning recap rendering', () => {
    const renderOver = (history?: TableTurnRecord[]) => {
        const data = makeGame();
        data.phase = 'over';
        data.winner = 0;
        data.turn = 4;
        if (history) data.history = history;
        else delete data.history;
        return render(
            <LanguageProvider>
                <ActionPanel
                    data={data}
                    language="en"
                    onChoose={() => {}}
                    onContinue={() => {}}
                    onPlayAgain={() => {}}
                    onBackToShelf={() => {}}
                    onRequestPregen={() => {}}
                    onRequestDynamic={() => {}}
                    onCancelGeneration={() => {}}
                    hasPregen={false}
                />
            </LanguageProvider>
        );
    };

    it('shows winner, turn count, decision timeline, highlights and discussion prompts', () => {
        renderOver([
            makeRecord(),
            makeRecord({
                turn: 2,
                playerId: 1,
                playerName: 'Ravi',
                choice: 'Walk away',
                deltas: [{ name: 'money', value: -30, next: 70 }],
            }),
        ]);
        expect(screen.getByText('Asha wins the table')).toBeInTheDocument();
        expect(screen.getByText('Learning recap')).toBeInTheDocument();
        expect(screen.getByText('Winner: Asha')).toBeInTheDocument();
        expect(screen.getByText('Turns played')).toBeInTheDocument();
        expect(screen.getByText('Decision timeline')).toBeInTheDocument();
        expect(screen.getByText('Choice: Buy the spare parts')).toBeInTheDocument();
        expect(screen.getByText('Choice: Walk away')).toBeInTheDocument();
        expect(screen.getByText('Biggest swings')).toBeInTheDocument();
        expect(screen.getByText(/Asha — largest gain: Money \+20/)).toBeInTheDocument();
        expect(screen.getByText(/Ravi — largest drop: Money −30/)).toBeInTheDocument();
        expect(screen.getByText('Discuss together')).toBeInTheDocument();
        expect(
            screen.getByText(/Which choice in Recap Quest changed your resources the most/)
        ).toBeInTheDocument();
        expect(screen.getByText(/What trade-offs did you make in Civics · Trade-offs/)).toBeInTheDocument();
    });

    it('prefers quest-specific debrief prompts over the category fallback', () => {
        const debriefQuest = normalizeQuestConfig({
            ...quest,
            name: { en: 'Debrief Quest' },
            metadata: {
                category: { en: 'Civics · Trade-offs' },
                debriefPrompts: [
                    { en: 'Which trade-off mattered most for your table?' },
                    { en: 'What would you change before the next round?' },
                ],
                learningObjectives: [{ en: 'Explain public choices.' }],
            },
        });
        const data = createTableGame(debriefQuest, '/quests/debrief.json', [
            { name: 'Asha', isAI: false },
            { name: 'Ravi', isAI: false },
        ]);
        data.phase = 'over';
        data.winner = 0;
        data.turn = 3;
        render(
            <LanguageProvider>
                <ActionPanel
                    data={data}
                    language="en"
                    onChoose={() => {}}
                    onContinue={() => {}}
                    onPlayAgain={() => {}}
                    onBackToShelf={() => {}}
                    onRequestPregen={() => {}}
                    onRequestDynamic={() => {}}
                    onCancelGeneration={() => {}}
                    hasPregen={false}
                />
            </LanguageProvider>
        );
        expect(
            screen.getByText('Which trade-off mattered most for your table?')
        ).toBeInTheDocument();
        expect(
            screen.getByText('What would you change before the next round?')
        ).toBeInTheDocument();
        expect(screen.queryByText(/Which choice in Debrief Quest/)).toBeNull();
    });

    it('handles older finished saves without history and keeps rematch/back actions', () => {
        renderOver();
        expect(screen.getByText('Asha wins the table')).toBeInTheDocument();
        expect(screen.getByText(/No turn history was recorded for this table/)).toBeInTheDocument();
        expect(screen.getByText('Discuss together')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Rematch' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Back to the shelf' })).toBeInTheDocument();
    });
});

describe('finished-game history recap', () => {
    it('stores compact history on completion and expands it in recent games', () => {
        const data = makeGame();
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.card = makeScenarioCard(quest, 'en', data, 2, scenario, 'pregen');
        chooseScenarioOption(quest, data, 0);
        data.phase = 'over';
        data.winner = 0;
        data.turn = 3;
        gameStateService.complete(toGameState(data));

        const history = gameStateService.listHistory();
        expect(history).toHaveLength(1);
        expect(history[0].history).toHaveLength(1);
        expect(history[0].history?.[0].choice).toBe('Buy the spare parts');
        expect(history[0].category?.en).toBe('Civics · Trade-offs');

        render(
            <LanguageProvider>
                <HomePage
                    defaultQuests={[]}
                    customQuests={[]}
                    savedGame={null}
                    recentGames={history}
                    onOpenQuest={() => {}}
                    onResume={() => {}}
                    onNavigate={() => {}}
                    onImportQuest={() => {}}
                    isMakerModeEnabled={true}
                    onToast={() => {}}
                />
            </LanguageProvider>
        );
        const toggle = screen.getByRole('button', { name: 'View recap' });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Choice: Buy the spare parts')).toBeInTheDocument();
        expect(screen.getByText('Discuss together')).toBeInTheDocument();
    });

    it('reads legacy history records without recap fields safely', () => {
        localStorage.setItem(
            'questcraft-game-history',
            JSON.stringify({
                schemaVersion: 1,
                data: [
                    {
                        id: 'legacy:1',
                        questKey: '/quests/old.json',
                        questName: { en: 'Old Quest' },
                        winnerName: 'Meera',
                        players: 2,
                        turns: 5,
                        completedAt: 1000,
                    },
                    { broken: true },
                ],
            })
        );
        const history = gameStateService.listHistory();
        expect(history).toHaveLength(2);
        expect(history[0].history).toBeUndefined();

        render(
            <LanguageProvider>
                <HomePage
                    defaultQuests={[]}
                    customQuests={[]}
                    savedGame={null}
                    recentGames={history}
                    onOpenQuest={() => {}}
                    onResume={() => {}}
                    onNavigate={() => {}}
                    onImportQuest={() => {}}
                    isMakerModeEnabled={true}
                    onToast={() => {}}
                />
            </LanguageProvider>
        );
        const toggles = screen.getAllByRole('button', { name: 'View recap' });
        fireEvent.click(toggles[toggles.length - 1]);
        expect(
            screen.getByText(/No turn history was recorded for this table/)
        ).toBeInTheDocument();
    });
});
