import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import GamePage from '../components/GamePage';
import { LanguageProvider } from '../services/i18n';
import { generateDynamicScenario, getAIChoice } from '../services/aiService';
import { normalizeQuestConfig } from '../utils/questView';
import {
    createTableGame,
    makeScenarioCard,
    makeSourceCard,
    makeSynthScenarioCard,
} from '../utils/tableGame';
import type { ManagedScenario, QuestConfig, TableGameData } from '../types';

vi.mock('../services/aiService', () => ({
    generateDynamicScenario: vi.fn(),
    getAIChoice: vi.fn(),
}));

const generateDynamicScenarioMock = generateDynamicScenario as unknown as ReturnType<typeof vi.fn>;
const getAIChoiceMock = getAIChoice as unknown as ReturnType<typeof vi.fn>;

const makeScenario = (id: string): ManagedScenario => ({
    id,
    title: { en: 'Market dilemma' },
    description: { en: 'A vendor offers two paths.' },
    choices: [
        {
            text: { en: 'Buy supplies' },
            outcome: {
                explanation: { en: 'You stocked up.' },
                resourceChanges: [{ name: 'Money', value: -10 }],
            },
        },
        {
            text: { en: 'Walk away' },
            outcome: {
                explanation: { en: 'You kept your money.' },
                resourceChanges: [{ name: 'Money', value: 0 }],
            },
        },
    ],
    custom: false,
    enabled: true,
});

const pregenScenario = makeScenario('pregen-market');

const quest: QuestConfig = normalizeQuestConfig({
    name: { en: 'Table Test Quest' },
    description: { en: 'A quest used to exercise the table.' },
    board: {
        jailPosition: 1,
        locations: [
            { name: { en: 'Start' }, description: { en: 'The beginning.' }, type: 'START' },
            { name: { en: 'Jail' }, description: { en: 'A holding cell.' }, type: 'JAIL' },
            { name: { en: 'Market' }, description: { en: 'A busy market.' }, type: 'PROPERTY' },
            { name: { en: 'Clinic' }, description: { en: 'A small clinic.' }, type: 'PROPERTY' },
            { name: { en: 'Chance' }, description: { en: 'A twist of fate.' }, type: 'CHANCE' },
            { name: { en: 'Tax Office' }, description: { en: 'Fees are due.' }, type: 'TAX' },
            { name: { en: 'Water Works' }, description: { en: 'A utility.' }, type: 'UTILITY' },
            {
                name: { en: 'Community' },
                description: { en: 'Neighbours gather.' },
                type: 'COMMUNITY_CHEST',
            },
            {
                name: { en: 'Park' },
                description: { en: 'A quiet park.' },
                type: 'FREE_PARKING',
            },
            {
                name: { en: 'Go to Jail' },
                description: { en: 'Straight to jail.' },
                type: 'GO_TO_JAIL',
            },
        ],
    },
    resources: [
        {
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-amber-600',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 200,
        },
    ],
    chanceCards: [
        {
            description: { en: 'Chance card' },
            resourceChanges: [{ name: 'Money', value: 10 }],
        },
    ],
    communityChestCards: [
        {
            description: { en: 'Community card' },
            resourceChanges: [{ name: 'Money', value: 5 }],
        },
    ],
    pregeneratedScenarios: {
        Market: [pregenScenario],
    },
    footerSections: [],
});

const reducedMotionMatchMedia = (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
});

const originalMatchMedia = window.matchMedia;
const originalRandom = Math.random;
const originalInnerWidth = window.innerWidth;

const makeGame = (
    players = [
        { name: 'Asha', isAI: false },
        { name: 'Ravi', isAI: false },
    ]
): TableGameData => createTableGame(quest, '/quests/table-test.json', players);

const renderGame = (data: TableGameData, onExit = vi.fn()) =>
    render(
        <LanguageProvider>
            <GamePage initialData={data} onExit={onExit} />
        </LanguageProvider>
    );

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    window.matchMedia = vi.fn().mockImplementation(reducedMotionMatchMedia);
    Math.random = () => 0;
    window.innerWidth = originalInnerWidth;
    generateDynamicScenarioMock.mockImplementation(async () => makeScenario('dynamic'));
    getAIChoiceMock.mockResolvedValue(0);
});

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
    Math.random = originalRandom;
    window.innerWidth = originalInnerWidth;
});

describe('GamePage turn flow', () => {
    it('resolves a pregen source card, applies a choice and passes the dice', async () => {
        const data = makeGame();
        renderGame(data);

        expect(document.getElementById('gameTurnText')).toHaveTextContent('Asha');
        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));

        const sourceButton = await screen.findByRole('button', {
            name: /Ask AI for a fresh event/i,
        });
        expect(document.getElementById('screen-game')).toHaveAttribute('data-phase', 'resolve');
        expect(
            screen.getByRole('button', { name: /Read a pre-written story/i })
        ).toBeInTheDocument();
        fireEvent.click(sourceButton);

        const choices = await screen.findAllByRole('button', { name: /Buy supplies|Walk away/ });
        expect(choices).toHaveLength(2);
        fireEvent.click(choices[0]);

        expect(await screen.findByText(/Buy supplies/)).toBeInTheDocument();
        expect(screen.getByText('You stocked up.')).toBeInTheDocument();
        expect(screen.getByText('Money −10')).toBeInTheDocument();

        fireEvent.click(document.querySelector('[data-action="continue"]') as HTMLButtonElement);
        await waitFor(() =>
            expect(document.getElementById('gameTurnText')).toHaveTextContent('Ravi')
        );
        expect(document.getElementById('screen-game')).toHaveAttribute('data-phase', 'roll');
    });

    it('draws a pre-written story when asked from a property source card', async () => {
        const data = makeGame();
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.card = makeSourceCard(quest, 'en', 2);
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: /Read a pre-written story/i }));
        expect(await screen.findByRole('button', { name: 'Buy supplies' })).toBeInTheDocument();
        expect(screen.getByText('A vendor offers two paths.')).toBeInTheDocument();
    });

    it('exposes an accessible game heading, labelled board group and dice images', () => {
        renderGame(makeGame());

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Table Test Quest');
        expect(screen.getByRole('group', { name: /Table Test Quest/ })).toBeInTheDocument();
        const dice = screen.getAllByRole('img', { name: /Die showing/ });
        expect(dice).toHaveLength(2);
    });

    it('generates a dynamic scenario for an empty property space', async () => {
        const data = makeGame();
        data.players[0].position = 1;
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
        await waitFor(() => expect(generateDynamicScenarioMock).toHaveBeenCalledTimes(1));
        expect(generateDynamicScenarioMock).toHaveBeenCalledWith(
            quest,
            expect.objectContaining({ name: 'Asha' }),
            expect.objectContaining({ name: { en: 'Clinic' } }),
            { signal: expect.any(AbortSignal) }
        );

        const choice = await screen.findByRole('button', { name: 'Buy supplies' });
        fireEvent.click(choice);
        expect(await screen.findByText('You stocked up.')).toBeInTheDocument();
    });

    it('falls back to a synthesized dilemma when dynamic generation fails', async () => {
        generateDynamicScenarioMock.mockRejectedValueOnce(new Error('gateway down'));
        const data = makeGame();
        data.players[0].position = 1;
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
        await waitFor(() =>
            expect(document.querySelectorAll('[data-action="choose"]')).toHaveLength(2)
        );
        expect(screen.queryByRole('alert')).toBeNull();
        expect(document.getElementById('screen-game')).toHaveAttribute('data-phase', 'resolve');
    });

    it('shows the token limit message on the source card when quota is exceeded', async () => {
        generateDynamicScenarioMock.mockRejectedValueOnce(
            Object.assign(new Error('Quota reached for the day'), {
                name: 'TokenLimitExceededError',
            })
        );
        const data = makeGame();
        data.players[0].position = 1;
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Quota reached for the day');
        expect(
            screen.getByRole('button', { name: /Ask AI for a fresh event/i })
        ).toBeInTheDocument();
    });

    it('cancels a pending generation into a quick dilemma or pre-written story', async () => {
        generateDynamicScenarioMock.mockReturnValue(new Promise(() => {}));
        const data = makeGame();
        data.players[0].position = 1;
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
        const cancel = await screen.findByRole('button', {
            name: /Quick dilemma/i,
        });
        fireEvent.click(cancel);
        expect(
            await screen.findByRole('button', { name: /Lean in: commit Money/i })
        ).toBeInTheDocument();

        cleanup();
        const market = makeGame();
        market.phase = 'resolve';
        market.players[0].position = 2;
        market.card = makeSourceCard(quest, 'en', 2);
        renderGame(market);
        fireEvent.click(screen.getByRole('button', { name: /Ask AI for a fresh event/i }));
        const cancelPregen = await screen.findByRole('button', {
            name: /Choose a pre-written story/i,
        });
        fireEvent.click(cancelPregen);
        expect(await screen.findByRole('button', { name: /Buy supplies/i })).toBeInTheDocument();
    });

    it('handles jail turns and release on the next roll', async () => {
        const data = makeGame();
        data.players[0].inJail = true;
        data.players[0].jailTurns = 0;
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: /Serve jail turn/i }));
        expect(await screen.findByText('Serving a turn in jail')).toBeInTheDocument();
        fireEvent.click(document.querySelector('[data-action="continue"]') as HTMLButtonElement);
        await waitFor(() =>
            expect(document.getElementById('gameTurnText')).toHaveTextContent('Ravi')
        );

        cleanup();
        const released = makeGame();
        released.players[0].position = 1;
        released.players[0].inJail = true;
        released.players[0].jailTurns = 1;
        renderGame(released);
        fireEvent.click(screen.getByRole('button', { name: /Roll \(released\)/i }));
        await waitFor(() => expect(generateDynamicScenarioMock).toHaveBeenCalled());
        const saved = JSON.parse(localStorage.getItem('questcraft-game-state') || '{}');
        expect(saved.data.table.players[0].inJail).toBe(false);
    });

    it('resolves special spaces: chance, tax, community chest, rest, jail and start', async () => {
        const cases: Array<{
            index: number;
            title: string;
            action?: string;
        }> = [
            { index: 4, title: 'A turn of fate' },
            { index: 5, title: 'Tax Office' },
            { index: 7, title: 'From the community' },
            { index: 8, title: 'A quiet turn' },
            { index: 9, title: 'Sent to jail' },
            { index: 1, title: 'Just visiting' },
            { index: 0, title: 'Back at the start' },
        ];

        for (const entry of cases) {
            const data = makeGame();
            data.players[0].position = (entry.index - 2 + 10) % 10;
            renderGame(data);

            fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
            await waitFor(() => {
                expect(document.getElementById('cardRail')).toHaveTextContent(entry.title);
                expect(document.getElementById('screen-game')).toHaveAttribute(
                    'data-phase',
                    'resolve'
                );
            });
            cleanup();
        }
    });

    it('moves to jail and marks the player jailed on the go-to-jail space', async () => {
        const data = makeGame();
        data.players[0].position = 7;
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
        expect(await screen.findByText('Sent to jail')).toBeInTheDocument();
        await waitFor(() => {
            const saved = JSON.parse(localStorage.getItem('questcraft-game-state') || '{}');
            expect(saved.data.table.players[0].inJail).toBe(true);
            expect(saved.data.table.players[0].position).toBe(1);
        });
    });
});

describe('GamePage AI seats, game over and lifecycle', () => {
    it('auto-rolls for an AI seat and draws a pregen card', async () => {
        getAIChoiceMock.mockReturnValue(new Promise(() => {}));
        const data = makeGame([
            { name: 'Bot', isAI: true },
            { name: 'Human', isAI: false },
        ]);
        renderGame(data);

        expect(
            await screen.findByRole('button', { name: /Buy supplies/i }, { timeout: 2500 })
        ).toBeDisabled();
        expect(screen.getByText(/Bot is choosing/i)).toBeInTheDocument();
    });

    it('auto-requests a pregen card after an AI lands on a source space', async () => {
        getAIChoiceMock.mockReturnValue(new Promise(() => {}));
        const data = makeGame([
            { name: 'Bot', isAI: true },
            { name: 'Human', isAI: false },
        ]);
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.card = makeSourceCard(quest, 'en', 2);
        renderGame(data);

        expect(
            await screen.findByRole('button', { name: /Buy supplies/i }, { timeout: 1500 })
        ).toBeDisabled();
    });

    it('falls back to the first choice when the AI choice fails', async () => {
        getAIChoiceMock.mockRejectedValueOnce(new Error('model offline'));
        const data = makeGame([
            { name: 'Bot', isAI: true },
            { name: 'Human', isAI: false },
        ]);
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.card = makeScenarioCard(quest, 'en', data, 2, pregenScenario, 'pregen');
        renderGame(data);

        expect(
            await screen.findByText('You stocked up.', {}, { timeout: 1200 })
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Passing the dice/i })).toBeDisabled();
    });

    it('uses the AI choice index when valid', async () => {
        getAIChoiceMock.mockResolvedValueOnce(1);
        const data = makeGame([
            { name: 'Bot', isAI: true },
            { name: 'Human', isAI: false },
        ]);
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.card = makeScenarioCard(quest, 'en', data, 2, pregenScenario, 'pregen');
        renderGame(data);

        expect(
            await screen.findByText('You kept your money.', {}, { timeout: 1200 })
        ).toBeInTheDocument();
        expect(screen.getByText(/Walk away/)).toBeInTheDocument();
    });

    it('auto-picks the first option for a synthesized AI scenario', async () => {
        const data = makeGame([
            { name: 'Bot', isAI: true },
            { name: 'Human', isAI: false },
        ]);
        data.phase = 'resolve';
        data.players[0].position = 3;
        data.card = makeSynthScenarioCard(quest, 'en', data, 3, 'Clinic', 'A small clinic.');
        renderGame(data);

        expect(
            await screen.findByRole('button', { name: /Passing the dice/i }, { timeout: 1800 })
        ).toBeDisabled();
        expect(screen.getByText(/Lean in: commit/i)).toBeInTheDocument();
    });

    it('ends the game when a choice bankrupts the last opponent and can play again', async () => {
        const data = makeGame();
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.players[1].out = true;
        data.players[1].isBankrupt = true;
        data.card = makeScenarioCard(quest, 'en', data, 2, pregenScenario, 'pregen');
        renderGame(data);

        fireEvent.click(screen.getByRole('button', { name: 'Buy supplies' }));
        expect(await screen.findByText('Asha wins the table')).toBeInTheDocument();
        expect(document.getElementById('screen-game')).toHaveAttribute('data-phase', 'over');

        fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
        await waitFor(() =>
            expect(document.getElementById('screen-game')).toHaveAttribute('data-phase', 'roll')
        );
        expect(document.getElementById('gameTurnText')).toHaveTextContent('Asha');
    });

    it('returns to the shelf and clears saved game state from the game over card', async () => {
        const data = makeGame();
        data.phase = 'over';
        data.winner = 0;
        data.card = {
            kind: 'over',
            stage: 'outcome',
            kicker: 'Quest complete',
            title: 'Quest complete',
            story: '',
            band: 'accent-brass',
        };
        const onExit = vi.fn();
        renderGame(data, onExit);

        expect(screen.getByText('Asha wins the table')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Back to the shelf' }));
        expect(onExit).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem('questcraft-game-state')).toBeNull();
    });

    it('scrolls to the card rail on small screens when a card arrives', async () => {
        window.innerWidth = 600;
        const scrollTo = vi.fn();
        HTMLElement.prototype.scrollTo = scrollTo;
        const data = makeGame();
        data.phase = 'resolve';
        data.players[0].position = 2;
        data.card = makeSourceCard(quest, 'en', 2);
        renderGame(data);

        expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
        expect(document.getElementById('screen-game')?.scrollTop).toBe(0);
    });
});
