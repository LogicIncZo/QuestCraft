import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import {
    applyChanges,
    checkGameOver,
    chooseScenarioOption,
    createTableGame,
    crossedStart,
    finishTurn,
    grantStartBonus,
    makeCardForSpace,
    makeDeckCard,
    makeScenarioCard,
    normalizeTableGame,
    resolveJailTurn,
    startBonusChanges,
    toGameState,
} from '../utils/tableGame';
import { BoardLocationType } from '../types';
import type { ManagedScenario, QuestConfig } from '../types';

const scenario: ManagedScenario = {
    id: 's1',
    title: { en: 'A test dilemma' },
    description: { en: 'Something happens.' },
    choices: [
        {
            text: { en: 'Pay up' },
            outcome: {
                explanation: { en: 'You pay.' },
                resourceChanges: [{ name: 'money', value: -10 }],
            },
        },
        {
            text: { en: 'Hold firm' },
            outcome: {
                explanation: { en: 'You hold.' },
                resourceChanges: [{ name: 'trust', value: -5 }],
            },
        },
    ],
    custom: false,
    enabled: true,
};

const makeQuest = (): QuestConfig => ({
    name: { en: 'Test Quest' },
    description: { en: 'A test.' },
    resources: [
        {
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-amber-500',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 150,
        },
        {
            name: { en: 'Trust' },
            icon: 'InfoIcon',
            barColor: 'bg-rose-500',
            initialValue: 50,
            minimumValue: 0,
        },
        {
            name: { en: 'Time' },
            icon: 'TimeIcon',
            barColor: 'bg-emerald-500',
            initialValue: 40,
            minimumValue: 0,
        },
    ],
    playerColors: ['bg-amber-500', 'bg-sky-500'],
    board: {
        jailPosition: 2,
        locations: [
            {
                name: { en: 'Start' },
                description: { en: 'Begin.' },
                type: BoardLocationType.START,
            },
            {
                name: { en: 'Market' },
                description: { en: 'Buy things.' },
                type: BoardLocationType.PROPERTY,
                color: 'bg-amber-600',
            },
            {
                name: { en: 'Jail' },
                description: { en: 'Held.' },
                type: BoardLocationType.JAIL,
            },
            {
                name: { en: 'Chance' },
                description: { en: 'Fate.' },
                type: BoardLocationType.CHANCE,
            },
            {
                name: { en: 'Tax' },
                description: { en: 'Fees.' },
                type: BoardLocationType.TAX,
            },
        ],
    },
    chanceCards: [
        {
            description: { en: 'A small windfall.' },
            resourceChanges: [{ name: 'money', value: 15 }],
        },
    ],
    footerSections: [],
    pregeneratedScenarios: { Market: [scenario] },
});

const makeGame = (players = 3) =>
    createTableGame(
        makeQuest(),
        'quests/test.json',
        Array.from({ length: players }).map((_, i) => ({ name: `Player ${i + 1}`, isAI: false }))
    );

describe('createTableGame', () => {
    it('seeds players with resource values and places them on Start', () => {
        const data = makeGame(2);
        expect(data.players).toHaveLength(2);
        expect(data.players[0].position).toBe(0);
        expect(data.players[0].resources).toEqual({ money: 100, trust: 50, time: 40 });
        expect(data.phase).toBe('roll');
        expect(data.turn).toBe(1);
    });
});

describe('applyChanges', () => {
    it('applies signed changes, clamps to maximum, and records deltas', () => {
        const data = makeGame();
        const deltas = applyChanges(data.questConfig, data, [
            { name: 'money', value: 100 },
            { name: 'trust', value: -10 },
        ]);
        expect(data.players[0].resources.money).toBe(150);
        expect(data.players[0].resources.trust).toBe(40);
        expect(deltas).toEqual([
            { name: 'money', value: 100, next: 150 },
            { name: 'trust', value: -10, next: 40 },
        ]);
        expect(data.flash?.dirs).toEqual({ money: 'up', trust: 'down' });
    });

    it('marks the active player out when a resource reaches its floor', () => {
        const data = makeGame();
        applyChanges(data.questConfig, data, [{ name: 'money', value: -500 }]);
        expect(data.players[0].resources.money).toBe(-400);
        expect(data.players[0].isBankrupt).toBe(true);
        expect(data.players[0].out).toBe(true);
    });

    it('does not bankrupt a player for a resource that starts at its floor', () => {
        const data = makeGame(2);
        data.questConfig.resources[2].initialValue = 0;
        data.questConfig.resources[2].minimumValue = 0;
        data.players.forEach((p) => {
            p.resources.time = 0;
        });
        applyChanges(data.questConfig, data, [
            { name: 'money', value: 25 },
            { name: 'time', value: 0 },
        ]);
        expect(data.players[0].isBankrupt).toBe(false);
        expect(data.players[0].out).toBe(false);
    });
});

describe('Carbon Crawl first-card regression', () => {
    const carbonCrawl = JSON.parse(
        readFileSync(path.resolve(__dirname, '../public/quests/carbon-crawl-quest.json'), 'utf-8')
    ) as QuestConfig;

    const firstCardGame = () => {
        const data = createTableGame(carbonCrawl, 'quests/carbon-crawl-quest.json', [
            { name: 'Player 1', isAI: false },
            { name: 'Player 2', isAI: false },
        ]);
        data.phase = 'resolve';
        return data;
    };

    it('starts both players alive even though Irreversibility begins at its minimum', () => {
        const data = firstCardGame();
        expect(data.players.every((p) => !p.isBankrupt && !p.out)).toBe(true);
    });

    it('resolves the first pregenerated property scenario without bankruptcy', () => {
        const data = firstCardGame();
        const scenario = carbonCrawl.pregeneratedScenarios?.['Eco Market']?.[0];
        expect(scenario).toBeTruthy();
        data.card = makeScenarioCard(data.questConfig, 'en', data, 1, scenario!, 'pregen');
        expect(chooseScenarioOption(data.questConfig, data, 0)).toBe(true);
        expect(data.players[0].isBankrupt).toBe(false);
        expect(data.players[0].out).toBe(false);
        expect(data.phase).toBe('resolve');
    });

    it('resolves the first chance and community chest cards without bankruptcy', () => {
        for (const locIndex of [3, 7]) {
            const data = firstCardGame();
            makeCardForSpace(data.questConfig, 'en', data, locIndex);
            expect(data.players[0].isBankrupt, `loc ${locIndex}`).toBe(false);
            expect(data.players[0].out, `loc ${locIndex}`).toBe(false);
        }
    });
});

describe('scenario cards and turn flow', () => {
    it('resolves a choice into an outcome and applies the deltas', () => {
        const data = makeGame();
        data.phase = 'resolve';
        data.card = makeScenarioCard(
            data.questConfig,
            'en',
            data,
            1,
            scenario,
            'pregen'
        );
        expect(data.card.stage).toBe('choice');
        expect(chooseScenarioOption(data.questConfig, data, 0)).toBe(true);
        expect(data.card.stage).toBe('outcome');
        expect(data.card.chosenText).toBe('Pay up');
        expect(data.players[0].resources.money).toBe(90);
        expect(data.card.deltas?.[0]).toEqual({ name: 'money', value: -10, next: 90 });
    });

    it('passes the turn clockwise and skips banked-out players', () => {
        const data = makeGame(3);
        data.phase = 'resolve';
        data.players[1].out = true;
        data.players[1].isBankrupt = true;
        finishTurn(data);
        expect(data.current).toBe(2);
        expect(data.turn).toBe(1);
        expect(data.phase).toBe('roll');
        expect(data.card).toBeNull();

        data.phase = 'resolve';
        finishTurn(data);
        expect(data.current).toBe(0);
        expect(data.turn).toBe(2);
    });

    it('ends the game when only one player remains', () => {
        const data = makeGame(2);
        data.players[1].out = true;
        data.players[1].isBankrupt = true;
        expect(checkGameOver(data)).toBe(true);
        expect(data.phase).toBe('over');
        expect(data.winner).toBe(0);
        expect(data.card?.kind).toBe('over');
    });
});

describe('deck and fee cards', () => {
    it('draws a chance card, applies its changes and advances the deck cursor', () => {
        const data = makeGame();
        const card = makeCardForSpace(data.questConfig, 'en', data, 3);
        expect(card?.kind).toBe('chance');
        expect(data.players[0].resources.money).toBe(115);
        expect(data.chanceCursor).toBe(1);
    });

    it('falls back to a deterministic twist when a deck is empty', () => {
        const data = makeGame();
        data.questConfig.chanceCards = [];
        const card = makeDeckCard(data.questConfig, 'en', data, 'chest', 3);
        expect(card.kind).toBe('chest');
        expect(card.deltas?.length).toBeGreaterThan(0);
    });

    it('deducts a fee on tax spaces', () => {
        const data = makeGame();
        const card = makeCardForSpace(data.questConfig, 'en', data, 4);
        expect(card?.kind).toBe('fee');
        expect(data.players[0].resources.money).toBeLessThan(100);
    });
});

describe('START space reward', () => {
    it('grants a bonus to each positive resource when landing on START', () => {
        const data = makeGame(2);
        data.phase = 'resolve';
        const card = makeCardForSpace(data.questConfig, 'en', data, 0);
        expect(card?.kind).toBe('rest');
        expect(card?.outcomeText).not.toMatch(/No resources change/i);
        expect(data.players[0].resources.money).toBe(110);
        expect(data.players[0].resources.trust).toBe(55);
        expect(data.players[0].resources.time).toBe(44);
        expect(card?.deltas?.map((d) => d.name)).toEqual(['money', 'trust', 'time']);
        expect(startBonusChanges(data.questConfig)).toEqual([
            { name: 'money', value: 10 },
            { name: 'trust', value: 5 },
            { name: 'time', value: 4 },
        ]);
    });

    it('detects wrap-around when a move reaches or passes index 0', () => {
        expect(crossedStart(18, 2, 20)).toBe(true);
        expect(crossedStart(18, 3, 20)).toBe(true);
        expect(crossedStart(17, 2, 20)).toBe(false);
        expect(crossedStart(0, 0, 20)).toBe(false);
        expect(crossedStart(0, 20, 20)).toBe(true);
        expect(crossedStart(4, 2, 5)).toBe(true);
    });

    it('applies the start bonus when a roll wraps past START and lands elsewhere', () => {
        const data = makeGame(2);
        data.players[0].position = 4;
        const roll = 2;
        const wrapped = crossedStart(data.players[0].position, roll, 5);
        expect(wrapped).toBe(true);
        if (wrapped) grantStartBonus(data.questConfig, data);
        expect(data.players[0].resources.money).toBe(110);
        expect(data.players[0].resources.trust).toBe(55);
        expect(data.players[0].resources.time).toBe(44);
    });
});

describe('jail rules', () => {
    const questWithJail = (): QuestConfig => {
        const quest = makeQuest();
        quest.board.locations.push({
            name: { en: 'Go to jail' },
            description: { en: 'Off to jail.' },
            type: BoardLocationType.GO_TO_JAIL,
        });
        return quest;
    };

    it('landing on GO_TO_JAIL moves the player to the jail and confines them', () => {
        const data = createTableGame(questWithJail(), 'quests/test.json', [
            { name: 'Player 1', isAI: false },
            { name: 'Player 2', isAI: false },
        ]);
        data.phase = 'resolve';
        const card = makeCardForSpace(data.questConfig, 'en', data, 5);
        expect(card?.kind).toBe('jail');
        expect(data.players[0].position).toBe(2);
        expect(data.players[0].inJail).toBe(true);
        expect(data.players[0].jailTurns).toBe(0);
    });

    it('confines the player for one turn, then releases them deterministically', () => {
        const data = createTableGame(questWithJail(), 'quests/test.json', [
            { name: 'Player 1', isAI: false },
            { name: 'Player 2', isAI: false },
        ]);
        data.players[0].inJail = true;
        data.players[0].position = 2;

        const served = resolveJailTurn(data.questConfig, 'en', data);
        expect(served?.kind).toBe('jail');
        expect(served?.locIndex).toBe(2);
        expect(served?.outcomeText).toMatch(/released before their next roll/i);
        expect(data.players[0].inJail).toBe(true);
        expect(data.players[0].jailTurns).toBe(1);
        expect(data.players[0].position).toBe(2);

        const released = resolveJailTurn(data.questConfig, 'en', data);
        expect(released).toBeNull();
        expect(data.players[0].inJail).toBe(false);
        expect(data.players[0].jailTurns).toBe(0);
    });

    it('landing on the JAIL corner while not confined is just visiting', () => {
        const data = createTableGame(questWithJail(), 'quests/test.json', [
            { name: 'Player 1', isAI: false },
            { name: 'Player 2', isAI: false },
        ]);
        data.phase = 'resolve';
        data.players[0].position = 2;
        const card = makeCardForSpace(data.questConfig, 'en', data, 2);
        expect(card?.title).toBe('Just visiting');
        expect(data.players[0].inJail).toBe(false);
        expect(resolveJailTurn(data.questConfig, 'en', data)).toBeNull();
    });
});

describe('persistence helpers', () => {
    it('normalizes interrupted phases back to roll without losing resources', () => {
        const data = makeGame(2);
        data.phase = 'moving';
        data.card = makeScenarioCard(
            data.questConfig,
            'en',
            data,
            1,
            scenario,
            'pregen'
        );
        data.players[0].resources.money = 77;
        const normalized = normalizeTableGame(data);
        expect(normalized.phase).toBe('roll');
        expect(normalized.card).toBeNull();
        expect(normalized.players[0].resources.money).toBe(77);
    });

    it('packs the full table state into the versioned GameState envelope', () => {
        const data = makeGame(2);
        data.lastRoll = 7;
        const state = toGameState(data);
        expect(state.table).toEqual(data);
        expect(state.questKey).toBe('quests/test.json');
        expect(state.players[0].isBankrupt).toBe(false);
    });
});
