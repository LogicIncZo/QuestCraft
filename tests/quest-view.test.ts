import { describe, it, expect } from 'vitest';
import {
    QuestValidationError,
    normalizeQuestConfig,
    buildQuestView,
    debriefPromptsFor,
    findResourceForChange,
    resourceKey,
    resourceDisplayName,
    infoSectionFor,
} from '../utils/questView';
import { BoardLocationType, type QuestConfig } from '../types';

const rawMinimal = {
    name: 'Minimal Quest',
    board: {
        locations: [
            { name: 'Start', type: 'START' },
            { name: 'Jail', type: 'JAIL' },
        ],
    },
    resources: [{ name: 'Money' }],
};

const rawFull = {
    name: { en: 'Full Quest', es: 'Misión completa', fr: 42 },
    description: { en: 'A full quest' },
    positivity: 0.7,
    groundingInReality: true,
    supportedLanguages: ['en', 'es'],
    playerColors: ['bg-red-500'],
    board: {
        jailPosition: 3,
        locations: [
            { name: { en: 'Start' }, description: { en: 'Begin' }, type: 'START' },
            {
                name: { en: 'Market' },
                description: { en: 'Buy things' },
                type: 'PROPERTY',
                color: 'bg-amber-500',
            },
            { name: { en: 'Mystery' }, type: 'NOT_A_TYPE', color: '' },
            { name: { en: 'Jail' }, type: 'JAIL' },
        ],
    },
    resources: [
        {
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-green-500',
            initialValue: 50,
            minimumValue: 5,
            maximumValue: 150,
        },
        { name: { en: 'Time' }, icon: 'NotAnIcon', initialValue: 'nope' },
    ],
    chanceCards: [{ description: 'Win', resourceChanges: [{ name: 'Money', value: 10 }] }],
    communityChestCards: [{ description: { en: 'Lose' } }],
    footerSections: [{ title: 'Rules', content: 'Line one\n\nLine two' }],
    pregeneratedScenarios: {
        Market: [
            {
                id: 'market-1',
                title: { en: 'Market day', es: 'Día de mercado' },
                description: { en: 'A crowd gathers' },
                choices: [
                    {
                        text: { en: 'Buy' },
                        outcome: {
                            explanation: { en: 'You bought it' },
                            resourceChanges: [
                                { name: 'Money', value: '-10' },
                                { name: 'Bad', value: 'NaN' },
                                null,
                            ],
                        },
                    },
                    { text: { en: 'Wait' } },
                ],
                sourceUrl: 'https://example.com',
                sourceTitle: { en: 'Example' },
                custom: true,
                enabled: true,
            },
            {
                id: 'disabled',
                title: 'Hidden',
                enabled: false,
            },
            {
                choices: [],
            },
        ],
        Broken: 'not a list',
    },
};

describe('normalizeQuestConfig', () => {
    it.each([
        [null, /needs a name/],
        [{}, /needs a name/],
        [{ name: '  ' }, /needs a name/],
        [{ name: { en: '' } }, /needs a name/],
        [{ name: 'Quest', board: {} }, /at least one location/],
        [{ name: 'Quest', board: { locations: [] } }, /at least one location/],
        [{ name: 'Quest', board: { locations: [{ name: 'A' }] } }, /at least one resource/],
        [
            { name: 'Quest', board: { locations: [{ name: 'A' }] }, resources: [] },
            /at least one resource/,
        ],
    ])('rejects invalid raw quest %#', (raw, message) => {
        expect(() => normalizeQuestConfig(raw)).toThrow(QuestValidationError);
        expect(() => normalizeQuestConfig(raw)).toThrow(message);
    });

    it('normalizes a minimal quest and fills safe defaults', () => {
        const config = normalizeQuestConfig(rawMinimal);
        expect(config.name).toEqual({ en: 'Minimal Quest' });
        expect(config.description).toEqual({ en: '' });
        expect(config.playerColors).toHaveLength(4);
        expect(config.resources).toEqual([
            {
                name: { en: 'Money' },
                icon: 'MoneyIcon',
                barColor: 'bg-green-500',
                initialValue: 100,
            },
        ]);
        expect(config.board.jailPosition).toBe(1);
        expect(config.board.locations[0]).toMatchObject({
            name: { en: 'Start' },
            description: { en: '' },
            type: BoardLocationType.START,
        });
        expect(config.chanceCards).toEqual([]);
        expect(config.communityChestCards).toEqual([]);
        expect(config.footerSections).toEqual([]);
        expect(config.pregeneratedScenarios).toEqual({});
        expect(config.positivity).toBeUndefined();
        expect(config.groundingInReality).toBeUndefined();
        expect(config.supportedLanguages).toBeUndefined();
    });

    it('uses -1 jail position when no JAIL space exists and none is provided', () => {
        const config = normalizeQuestConfig({
            name: 'No jail',
            board: { locations: [{ name: 'Only' }] },
            resources: [{ name: 'Money' }],
        });
        expect(config.board.jailPosition).toBe(-1);
        expect(config.board.locations[0].type).toBe(BoardLocationType.PROPERTY);
    });

    it('normalizes the full shape, including localized values and fallbacks', () => {
        const config = normalizeQuestConfig(rawFull);
        expect(config.name).toEqual({ en: 'Full Quest', es: 'Misión completa' });
        expect(config.description).toEqual({ en: 'A full quest' });
        expect(config.positivity).toBe(0.7);
        expect(config.groundingInReality).toBe(true);
        expect(config.supportedLanguages).toEqual(['en', 'es']);
        expect(config.playerColors).toEqual(['bg-red-500']);
        expect(config.board.jailPosition).toBe(3);
        expect(config.board.locations[2]).toEqual({
            name: { en: 'Mystery' },
            description: { en: '' },
            type: BoardLocationType.PROPERTY,
        });
        expect(config.board.locations[1].color).toBe('bg-amber-500');
        expect(config.resources[0]).toEqual({
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-green-500',
            initialValue: 50,
            minimumValue: 5,
            maximumValue: 150,
        });
        expect(config.resources[1]).toMatchObject({
            name: { en: 'Time' },
            icon: 'TimeIcon',
            barColor: 'bg-blue-500',
            initialValue: 100,
        });
        expect(config.chanceCards).toEqual([
            {
                description: { en: 'Win' },
                resourceChanges: [{ name: 'Money', value: 10 }],
            },
        ]);
        expect(config.communityChestCards).toEqual([
            { description: { en: 'Lose' }, resourceChanges: [] },
        ]);
        expect(config.footerSections).toEqual([
            { title: { en: 'Rules' }, content: { en: 'Line one\n\nLine two' } },
        ]);

        const scenarios = config.pregeneratedScenarios?.Market || [];
        expect(scenarios).toHaveLength(3);
        expect(scenarios[0]).toMatchObject({
            id: 'market-1',
            title: { en: 'Market day', es: 'Día de mercado' },
            sourceUrl: 'https://example.com',
            sourceTitle: { en: 'Example' },
            custom: true,
            enabled: true,
        });
        expect(scenarios[0].choices[0].outcome.resourceChanges).toEqual([
            { name: 'Money', value: -10 },
        ]);
        expect(scenarios[0].choices[1].outcome).toEqual({
            explanation: { en: '' },
            resourceChanges: [],
        });
        expect(scenarios[1]).toMatchObject({
            id: 'disabled',
            title: { en: 'Hidden' },
            enabled: false,
        });
        expect(scenarios[2].id).toBe('Market-2');
        // Empty choices get the two default dilemmas.
        expect(scenarios[2].choices.map((c) => c.text.en)).toEqual(['Lean in', 'Hold back']);
        expect(config.pregeneratedScenarios).not.toHaveProperty('Broken');
    });

    it('normalizes localized learning objectives and debrief prompts safely', () => {
        const config = normalizeQuestConfig({
            ...rawMinimal,
            metadata: {
                learningObjectives: [
                    '  Explain the trade-off.  ',
                    { en: 'Compare costs', es: 'Comparar costos', fr: 'Comparer' },
                    { en: '   ', es: '' },
                    { fr: 'Seulement en français' },
                    42,
                    null,
                    'Explain the trade-off.',
                ],
                debriefPrompts: { en: 'What changed your mind?' },
            },
        });
        expect(config.metadata?.learningObjectives).toEqual([
            { en: 'Explain the trade-off.' },
            { en: 'Compare costs', es: 'Comparar costos' },
        ]);
        expect(config.metadata?.debriefPrompts).toEqual([{ en: 'What changed your mind?' }]);

        const minimal = normalizeQuestConfig(rawMinimal);
        expect(minimal.metadata).toBeUndefined();
        const view = buildQuestView(minimal, 'en', 'minimal');
        expect(view.metadata.learningObjectives).toEqual([]);
        expect(view.metadata.debriefPrompts).toEqual([]);

        const localized = normalizeQuestConfig({
            ...rawMinimal,
            metadata: {
                learningObjectives: [{ en: 'Explain', es: 'Explicar' }],
                debriefPrompts: [{ en: 'Reflect on the choice', hi: 'चुनाव पर विचार करें' }],
            },
        });
        const esView = buildQuestView(localized, 'es', 'localized');
        expect(esView.metadata.learningObjectives).toEqual(['Explicar']);
        expect(esView.metadata.debriefPrompts).toEqual(['Reflect on the choice']);
        expect(buildQuestView(localized, 'hi', 'localized').metadata.debriefPrompts).toEqual([
            'चुनाव पर विचार करें',
        ]);
        expect(debriefPromptsFor(localized, 'ta')).toEqual(['Reflect on the choice']);
    });

    it('duplicates a single choice to satisfy the two-choice tuple', () => {
        const config = normalizeQuestConfig({
            name: 'One choice',
            board: { locations: [{ name: 'A' }] },
            resources: [{ name: 'Money' }],
            pregeneratedScenarios: {
                A: [{ choices: [{ text: 'Only option' }] }],
            },
        });
        const choices = config.pregeneratedScenarios?.A[0].choices;
        expect(choices).toHaveLength(2);
        expect(choices?.[0].text).toEqual({ en: 'Only option' });
        expect(choices?.[1].text).toEqual({ en: 'Only option' });
    });
});

describe('buildQuestView', () => {
    const config = normalizeQuestConfig(rawFull);

    it('maps resources, locations, cards, footer and scenarios for a language', () => {
        const view = buildQuestView(config, 'es', 'full-key');
        expect(view.key).toBe('full-key');
        expect(view.name).toBe('Misión completa');
        expect(view.category).toBe('Custom quest');
        expect(view.accent).toBeTruthy();
        expect(view.resources[0]).toMatchObject({
            key: 'money',
            name: 'Money',
            initial: 50,
            min: 5,
            max: 150,
            color: 'bg-green-500',
            iconName: 'coin',
        });
        expect(view.resources[1]).toMatchObject({
            key: 'time',
            initial: 100,
            min: 0,
            max: 200,
            iconName: 'clock',
        });
        expect(view.locations[1]).toMatchObject({
            name: 'Market',
            description: 'Buy things',
            type: BoardLocationType.PROPERTY,
            color: 'bg-amber-500',
        });
        expect(view.locations[0].color).toBeNull();
        expect(view.chanceCards).toEqual([
            { description: 'Win', resourceChanges: [{ name: 'Money', value: 10 }] },
        ]);
        expect(view.communityChestCards).toEqual([{ description: 'Lose', resourceChanges: [] }]);
        expect(view.footerSections).toEqual([{ title: 'Rules', content: 'Line one\n\nLine two' }]);
        expect(view.jailPosition).toBe(3);

        const scenarios = view.scenarios(1);
        expect(scenarios).toHaveLength(2);
        expect(scenarios[0].title).toBe('Día de mercado');
        expect(scenarios[0].choices[0].text).toBe('Buy');
        expect(scenarios[0].choices[0].resourceChanges).toEqual([{ name: 'Money', value: -10 }]);
        expect(scenarios[0].sourceTitle).toBe('Example');
        expect(scenarios[0].raw.id).toBe('market-1');
    });

    it('returns an empty list for an unknown location and hides disabled scenarios', () => {
        const view = buildQuestView(config, 'en', 'full-key');
        expect(view.scenarios(99)).toEqual([]);
        // The second scenario in Market is disabled.
        expect(view.scenarios(1).map((s) => s.raw.id)).toEqual(['market-1', 'Market-2']);
    });

    it('falls back to localized location keys when the English key is absent', () => {
        const localizedConfig = normalizeQuestConfig({
            name: 'Localized',
            board: {
                locations: [{ name: { en: 'Market', es: 'Mercado' } }],
                jailPosition: 0,
            },
            resources: [{ name: 'Money', barColor: 'bg-purple-500' }],
            pregeneratedScenarios: {
                Mercado: [{ title: 'Solo en español', choices: [] }],
            },
        });
        const view = buildQuestView(localizedConfig, 'es', 'loc');
        expect(view.scenarios(0)[0].title).toBe('Solo en español');
    });

    it('falls back to the first text choice when language keys differ', () => {
        const configWithFrench = normalizeQuestConfig({
            name: 'Question',
            board: { locations: [{ name: { en: 'A' } }] },
            resources: [{ name: 'Money' }],
            pregeneratedScenarios: {
                A: [
                    {
                        title: { fr: 'Bonjour' },
                        description: { fr: 'Description' },
                        choices: [
                            {
                                text: { fr: 'Oui' },
                                outcome: { explanation: { fr: 'Bien' } },
                            },
                        ],
                    },
                ],
            },
        });
        const view = buildQuestView(configWithFrench, 'en', 'q');
        expect(view.scenarios(0)[0].title).toBe('Bonjour');
        // Missing localized explanation falls back to the first available language.
        expect(view.scenarios(0)[0].choices[0].explanation).toBe('Bien');
    });

    it('derives jail position from JAIL space when config value is invalid', () => {
        const noJail = normalizeQuestConfig({
            name: 'No jail',
            board: { jailPosition: -1, locations: [{ name: 'One' }, { name: 'Two' }] },
            resources: [{ name: 'Money' }],
        });
        expect(buildQuestView(noJail, 'en', 'x').jailPosition).toBeNull();

        const withJail = normalizeQuestConfig({
            name: 'Has jail',
            board: {
                jailPosition: 1.5,
                locations: [{ name: 'One' }, { name: 'Jail', type: 'JAIL' }],
            },
            resources: [{ name: 'Money' }],
        });
        expect(buildQuestView(withJail, 'en', 'x').jailPosition).toBe(1);
    });
});

describe('resource helpers', () => {
    const config = normalizeQuestConfig(rawFull) as QuestConfig;

    it('builds trimmed lowercase resource keys', () => {
        expect(resourceKey({ name: { en: '  Money  ' } } as any)).toBe('money');
    });

    it('matches resource changes by exact, contained, and containing names', () => {
        expect(findResourceForChange(config, '')).toBeNull();
        expect(findResourceForChange(config, '  money ')).toBe(config.resources[0]);
        expect(findResourceForChange(config, 'extra money')).toBe(config.resources[0]);
        expect(findResourceForChange(config, 'mo')).toBe(config.resources[0]);
        expect(findResourceForChange(config, 'unknown')).toBeNull();
    });

    it('returns localized display names or the raw key when missing', () => {
        expect(resourceDisplayName(config, 'MONEY', 'en')).toBe('Money');
        expect(resourceDisplayName(config, 'missing', 'en')).toBe('missing');
    });
});

describe('infoSectionFor', () => {
    const config = normalizeQuestConfig(rawFull);
    const view = buildQuestView(config, 'en', 'full-key');

    it('finds footer sections by case-insensitive prefix and splits paragraphs', () => {
        expect(infoSectionFor(view, 'rules')).toEqual({
            title: 'Rules',
            content: 'Line one\n\nLine two',
            paragraphs: ['Line one', 'Line two'],
        });
    });

    it('falls back to the quest description for About', () => {
        const fallback = infoSectionFor(view, 'About');
        expect(fallback.title).toBe('About');
        expect(fallback.content).toBe('A full quest');
        expect(fallback.paragraphs).toEqual(['A full quest']);
    });

    it('falls back to gameplay instructions for Rules when no section exists', () => {
        const minimalView = buildQuestView(normalizeQuestConfig(rawMinimal), 'en', 'min');
        const fallback = infoSectionFor(minimalView, 'Rules');
        expect(fallback.title).toBe('Rules');
        expect(fallback.content).toContain('Roll two dice');
        expect(fallback.paragraphs).toHaveLength(1);
    });

    it('uses an empty description when About content is missing', () => {
        const empty = normalizeQuestConfig(rawMinimal);
        const emptyView = buildQuestView(empty, 'en', 'min');
        const about = infoSectionFor(emptyView, 'About');
        expect(about.content).toBe('');
        expect(about.paragraphs).toEqual([]);
    });
});
