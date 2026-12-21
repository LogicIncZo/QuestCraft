import { describe, it, expect } from 'vitest';
import { validateQuestPreflight } from '../utils/questValidation';
import {
    createQuestFromTemplate,
    remixQuestConfig,
} from '../utils/questTemplates';
import { normalizeQuestConfig } from '../utils/questView';
import { BoardLocationType, type ManagedScenario, type QuestConfig } from '../types';
import aadhaarRaw from '../public/quests/aadhaar-quest.json';

const validQuest = (): QuestConfig => createQuestFromTemplate('blank-12', 'en');

const validScenario = (title = 'Market moment'): ManagedScenario => ({
    id: 'scenario-1',
    title: { en: title },
    description: { en: 'Something happens at the market.' },
    choices: [
        {
            text: { en: 'Help out' },
            outcome: {
                explanation: { en: 'You helped.' },
                resourceChanges: [{ name: 'money', value: 5 }],
            },
        },
        {
            text: { en: 'Walk on' },
            outcome: { explanation: { en: 'You walked on.' }, resourceChanges: [] },
        },
    ],
    custom: false,
    enabled: true,
});

const codes = (issues: { code: string }[]) => issues.map((issue) => issue.code);

describe('quest preflight validation (issue #109)', () => {
    it('accepts valid templates and template remixes with zero blocking errors', () => {
        for (const id of ['blank-12', 'blank-20', 'educational-starter'] as const) {
            const quest = createQuestFromTemplate(id, 'en');
            const result = validateQuestPreflight(quest);
            expect(result.valid).toBe(true);
            expect(result.errors).toEqual([]);
        }
        const remixed = remixQuestConfig(createQuestFromTemplate('blank-12', 'en'), 'en');
        expect(validateQuestPreflight(remixed).errors).toEqual([]);
        const remixedAadhaar = remixQuestConfig(
            normalizeQuestConfig(aadhaarRaw),
            'en'
        );
        // Shipped Aadhaar uses duplicate "Chance" spaces, which the unique-name rule flags.
        expect(codes(validateQuestPreflight(remixedAadhaar).errors)).toContain(
            'board-space-duplicate'
        );
    });

    it('flags blocking board size, structure and naming problems', () => {
        const small = validQuest();
        small.board.locations = small.board.locations.slice(0, 11);
        small.board.jailPosition = 0;
        expect(codes(validateQuestPreflight(small).errors)).toEqual(
            expect.arrayContaining(['board-size-min', 'board-jail-invalid'])
        );

        const grouped = validQuest();
        grouped.board.locations.push({
            name: { en: 'Extra' },
            description: { en: '' },
            type: BoardLocationType.PROPERTY,
        });
        expect(codes(validateQuestPreflight(grouped).errors)).toContain('board-size-group');

        const maxed = validQuest();
        maxed.board.locations = Array.from({ length: 41 }, (_, index) => ({
            name: { en: `Space ${index}` },
            description: { en: 'A space.' },
            type:
                index === 0
                    ? BoardLocationType.START
                    : index === 1
                      ? BoardLocationType.JAIL
                      : BoardLocationType.PROPERTY,
        }));
        maxed.board.jailPosition = 1;
        expect(codes(validateQuestPreflight(maxed).errors)).toContain('board-size-max');

        const noStart = validQuest();
        noStart.board.locations[0].type = BoardLocationType.PROPERTY;
        expect(codes(validateQuestPreflight(noStart).errors)).toContain('board-start-missing');

        const noJail = validQuest();
        noJail.board.locations = noJail.board.locations.map((loc) =>
            loc.type === BoardLocationType.JAIL ? { ...loc, type: BoardLocationType.PROPERTY } : loc
        );
        expect(codes(validateQuestPreflight(noJail).errors)).toContain('board-jail-missing');

        const duplicate = validQuest();
        duplicate.board.locations[2] = {
            ...duplicate.board.locations[2],
            name: { ...duplicate.board.locations[1].name },
        };
        duplicate.board.locations[3] = {
            ...duplicate.board.locations[3],
            name: { en: '' },
        };
        const duplicateResult = validateQuestPreflight(duplicate);
        expect(codes(duplicateResult.errors)).toEqual(
            expect.arrayContaining(['board-space-duplicate', 'board-space-empty-name'])
        );
        expect(
            duplicateResult.errors.find((issue) => issue.code === 'board-space-duplicate')
                ?.params
        ).toEqual({ name: duplicate.board.locations[1].name.en });
    });

    it('warns about missing content and metadata without blocking', () => {
        const quest = validQuest();
        delete quest.metadata;
        quest.description = { en: '' };
        quest.board.locations[1].description = { en: '' };
        const result = validateQuestPreflight(quest);
        expect(result.errors).toEqual([]);
        expect(codes(result.warnings)).toEqual(
            expect.arrayContaining([
                'quest-description-missing',
                'metadata-players-missing',
                'metadata-difficulty-missing',
                'metadata-tags-missing',
                'board-space-description-missing',
            ])
        );
    });

    it('maps resource validation issues to blocking preflight errors', () => {
        const empty = validQuest();
        empty.resources = [];
        expect(codes(validateQuestPreflight(empty).errors)).toContain('resource-empty-list');

        const invalid = validQuest();
        invalid.resources = [
            { ...invalid.resources[0], name: { en: '' } },
            { ...invalid.resources[0], name: { en: 'Money' } },
            { ...invalid.resources[0], name: { en: 'Money' } },
            {
                ...invalid.resources[0],
                name: { en: 'Debt' },
                initialValue: 5,
                minimumValue: 10,
                maximumValue: 5,
            },
        ];
        const codesFound = codes(validateQuestPreflight(invalid).errors);
        expect(codesFound).toEqual(
            expect.arrayContaining([
                'resource-empty-name',
                'resource-duplicate-name',
                'resource-invalid-initial',
                'resource-invalid-bounds',
            ])
        );
    });

    it('flags unknown card references, malformed deltas and empty descriptions', () => {
        const quest = validQuest();
        quest.chanceCards[0].resourceChanges.push({ name: 'Ghost', value: 1 });
        quest.communityChestCards![0].resourceChanges = [{ name: 'Unknown', value: 2 }];
        quest.chanceCards[0].description = { en: '' };
        const result = validateQuestPreflight(quest);
        expect(codes(result.errors)).toEqual(
            expect.arrayContaining(['card-resource-unknown'])
        );
        expect(result.errors.filter((issue) => issue.code === 'card-resource-unknown')).toHaveLength(
            2
        );
        expect(codes(result.warnings)).toContain('card-description-empty');

        const malformed = validQuest();
        malformed.chanceCards[0].resourceChanges = [
            { name: 'money', value: Number.NaN },
        ];
        expect(codes(validateQuestPreflight(malformed).errors)).toContain('card-change-invalid');
    });

    it('validates scenario targets, structure, effects and references', () => {
        const quest = validQuest();
        const spaceName = quest.board.locations[1].name.en as string;
        quest.pregeneratedScenarios = {
            [spaceName]: [validScenario()],
            'Missing space': [validScenario('Orphan')],
            'Empty space': [],
        };
        const missingTarget = validateQuestPreflight(quest);
        expect(codes(missingTarget.errors)).toEqual(
            expect.arrayContaining(['scenario-target-missing'])
        );
        expect(codes(missingTarget.warnings)).toContain('scenario-list-empty');

        const broken = validQuest();
        const key = broken.board.locations[1].name.en as string;
        const scenario = validScenario('Broken story');
        scenario.title = { en: '' };
        scenario.description = { en: '' };
        scenario.choices = [
            {
                text: { en: '' },
                outcome: {
                    explanation: { en: '' },
                    resourceChanges: [{ name: 'money', value: Number.NaN }],
                },
            },
            {
                text: { en: 'Go' },
                outcome: {
                    explanation: { en: '' },
                    resourceChanges: [{ name: 'Ghost', value: 1 }],
                },
            },
        ] as unknown as ManagedScenario['choices'];
        broken.pregeneratedScenarios = { [key]: [scenario] };
        const brokenResult = validateQuestPreflight(broken);
        expect(codes(brokenResult.errors)).toEqual(
            expect.arrayContaining([
                'scenario-title-missing',
                'scenario-choice-text-missing',
                'scenario-effect-invalid',
                'scenario-resource-unknown',
            ])
        );
        expect(codes(brokenResult.warnings)).toEqual(
            expect.arrayContaining([
                'scenario-description-missing',
                'scenario-outcome-missing',
            ])
        );

        const tooFew = validQuest();
        const shortScenario = validScenario('Short');
        (shortScenario as unknown as { choices: unknown }).choices = [shortScenario.choices[0]];
        tooFew.pregeneratedScenarios = { [key]: [shortScenario] };
        expect(codes(validateQuestPreflight(tooFew).errors)).toContain(
            'scenario-choices-missing'
        );
    });

    it('flags invalid metadata values', () => {
        const quest = validQuest();
        quest.metadata = {
            difficulty: 'impossible' as never,
            tags: [''],
            minPlayers: 5,
            maxPlayers: 2,
            durationMinutes: 0,
        };
        const codesFound = codes(validateQuestPreflight(quest).errors);
        expect(codesFound).toEqual(
            expect.arrayContaining([
                'metadata-players-invalid',
                'metadata-difficulty-invalid',
                'metadata-tags-invalid',
                'metadata-duration-invalid',
            ])
        );
    });

    it('warns when declared languages are missing translations', () => {
        const quest = validQuest();
        quest.supportedLanguages = ['en', 'es'];
        delete quest.name.es;
        delete quest.board.locations[1].name.es;
        delete quest.resources[0].name.es;
        delete quest.chanceCards[0].description.es;
        const result = validateQuestPreflight(quest);
        expect(result.errors).toEqual([]);
        const localizationWarnings = result.warnings.filter(
            (issue) => issue.code === 'localization-missing'
        );
        expect(localizationWarnings.map((issue) => issue.params?.field)).toEqual(
            expect.arrayContaining([
                'quest-name',
                'space-name',
                'resource-name',
                'card-description',
            ])
        );
        expect(localizationWarnings.every((issue) => issue.params?.language === 'ES')).toBe(true);
    });
});
