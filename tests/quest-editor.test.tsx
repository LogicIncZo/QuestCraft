import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { useState } from 'react';
import QuestMakerWizard from '../components/QuestMakerWizard';
import { LanguageProvider } from '../services/i18n';
import { settingsService } from '../services/settingsService';
import { normalizeQuestConfig } from '../utils/questView';
import {
    cleanupRemovedResource,
    renameResourceReferences,
    validateQuestResources,
    validateResourceReferences,
} from '../utils/questEditor';
import esLocale from '../public/locales/es.json';
import type { QuestConfig } from '../types';

const makeQuest = (): QuestConfig => {
    const types = [
        'START',
        'PROPERTY',
        'CHANCE',
        'PROPERTY',
        'TAX',
        'PROPERTY',
        'JAIL',
        'PROPERTY',
        'COMMUNITY_CHEST',
        'PROPERTY',
        'FREE_PARKING',
        'PROPERTY',
    ];
    return normalizeQuestConfig({
        name: { en: 'Editor Quest' },
        description: { en: 'Resource and card editing test.' },
        board: {
            jailPosition: 6,
            locations: Array.from({ length: 12 }, (_, index) => ({
                name: { en: `Space ${index}` },
                description: { en: '' },
                type: types[index % types.length],
                color: index % 2 ? 'bg-amber-600' : undefined,
            })),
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
            {
                name: { en: 'Trust' },
                icon: 'InfoIcon',
                barColor: 'bg-blue-500',
                initialValue: 50,
                minimumValue: 0,
                maximumValue: 100,
            },
        ],
        chanceCards: [
            {
                description: { en: 'A sudden toll.' },
                resourceChanges: [{ name: 'Money', value: -10 }],
            },
        ],
        communityChestCards: [
            {
                description: { en: 'A shared gift.' },
                resourceChanges: [{ name: 'Trust', value: 5 }],
            },
        ],
        pregeneratedScenarios: {
            'Space 2': [
                {
                    id: 'story-2',
                    title: { en: 'Story' },
                    description: { en: 'At the market.' },
                    choices: [
                        {
                            text: { en: 'Pay' },
                            outcome: {
                                explanation: { en: 'Paid.' },
                                resourceChanges: [{ name: 'Money', value: -5 }],
                            },
                        },
                        {
                            text: { en: 'Walk' },
                            outcome: { explanation: { en: 'Walked.' }, resourceChanges: [] },
                        },
                    ],
                },
            ],
        },
    });
};

beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            throw new Error(`Unhandled fetch: ${url}`);
        })
    );
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const Harness = ({
    initialDraft,
    onDraftUpdate,
    onToast,
}: {
    initialDraft: QuestConfig;
    onDraftUpdate?: (config: QuestConfig) => void;
    onToast?: (message: string) => void;
}) => {
    const [draft, setDraft] = useState<QuestConfig | null>(initialDraft);
    return (
        <QuestMakerWizard
            draftQuest={draft}
            onDraftUpdate={(next) => {
                if (next) onDraftUpdate?.(next as QuestConfig);
                setDraft(next);
            }}
            onLoadQuest={() => {}}
            onSaveDraft={() => true}
            onToast={onToast}
        />
    );
};

const renderWizard = (
    initialDraft: QuestConfig,
    onDraftUpdate?: (config: QuestConfig) => void,
    onToast?: (message: string) => void
) =>
    render(
        <LanguageProvider>
            <Harness initialDraft={initialDraft} onDraftUpdate={onDraftUpdate} onToast={onToast} />
        </LanguageProvider>
    );

describe('quest editor resource and card helpers (issue #108)', () => {
    it('validates empty, duplicate, blank, bounds and initial resource issues', () => {
        const empty = { ...makeQuest(), resources: [] };
        expect(validateQuestResources(empty)).toEqual([{ code: 'empty-list' }]);

        const invalid = makeQuest();
        invalid.resources = [
            { ...invalid.resources[0], name: { en: '' } },
            {
                ...invalid.resources[0],
                name: { en: 'Money' },
            },
            {
                ...invalid.resources[0],
                name: { en: 'Money' },
                initialValue: -5,
                minimumValue: 0,
                maximumValue: 10,
            },
            {
                ...invalid.resources[1],
                name: { en: 'Debt' },
                initialValue: 50,
                minimumValue: 10,
                maximumValue: 5,
            },
        ];
        const issues = validateQuestResources(invalid);
        expect(issues).toEqual(
            expect.arrayContaining([
                { code: 'empty-name', index: 0 },
                { code: 'duplicate-name', index: 2, name: 'Money' },
                { code: 'invalid-initial', index: 2 },
                { code: 'invalid-bounds', index: 3 },
            ])
        );
    });

    it('finds unknown references in decks and scenarios', () => {
        const quest = makeQuest();
        quest.pregeneratedScenarios!['Space 2'][0].choices[0].outcome.resourceChanges.push({
            name: 'Legend',
            value: 1,
        });
        const issues = validateResourceReferences(quest);
        expect(issues).toHaveLength(1);
        expect(issues[0]).toMatchObject({
            scope: 'scenario',
            scenarioKey: 'Space 2',
            choiceIndex: 0,
            changeIndex: 1,
            name: 'Legend',
        });

        const deckQuest = makeQuest();
        deckQuest.chanceCards[0].resourceChanges.push({ name: 'Ghost', value: 1 });
        deckQuest.communityChestCards![0].resourceChanges = [{ name: 'Unknown', value: 2 }];
        expect(validateResourceReferences(deckQuest).map((issue) => issue.scope)).toEqual([
            'chance',
            'community',
        ]);
    });

    it('cleans references for removed resources and renames remaining references', () => {
        const source = makeQuest();
        const snapshot = JSON.stringify(source);
        const cleaned = cleanupRemovedResource(source, 0);
        expect(cleaned.removedName).toBe('Money');
        expect(cleaned.cleanedChanges).toBe(2);
        expect(cleaned.quest.resources.map((resource) => resource.name.en)).toEqual(['Trust']);
        expect(cleaned.quest.chanceCards[0].resourceChanges).toEqual([]);
        expect(cleaned.quest.communityChestCards![0].resourceChanges).toEqual([
            { name: 'Trust', value: 5 },
        ]);
        expect(
            cleaned.quest.pregeneratedScenarios!['Space 2'][0].choices[0].outcome.resourceChanges
        ).toEqual([]);
        expect(JSON.stringify(source)).toBe(snapshot);

        const renamed = renameResourceReferences(makeQuest(), 'Money', 'Coins');
        expect(renamed.chanceCards[0].resourceChanges).toEqual([{ name: 'coins', value: -10 }]);
        expect(
            renamed.pregeneratedScenarios!['Space 2'][0].choices[0].outcome.resourceChanges
        ).toEqual([{ name: 'coins', value: -5 }]);
    });
});

describe('quest editor resources tab (issue #108)', () => {
    it('adds, edits and removes resources while reflecting draft JSON', () => {
        const onDraftUpdate = vi.fn();
        renderWizard(makeQuest(), onDraftUpdate);
        fireEvent.click(screen.getByRole('tab', { name: 'Resources' }));

        fireEvent.click(screen.getByRole('button', { name: 'Add resource' }));
        expect(screen.getByLabelText('Resource 3 name')).toHaveValue('Resource 3');
        const afterAdd = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterAdd.resources).toHaveLength(3);
        expect(afterAdd.resources[2]).toMatchObject({
            icon: 'InfoIcon',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 200,
        });

        fireEvent.change(screen.getByLabelText('Resource 1 name'), {
            target: { value: 'Coins' },
        });
        const afterRename = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterRename.chanceCards[0].resourceChanges[0].name).toBe('coins');

        fireEvent.change(screen.getByLabelText('Resource 1 maximum value'), {
            target: { value: '150' },
        });
        fireEvent.change(screen.getByLabelText('Resource 1 icon'), {
            target: { value: 'TimeIcon' },
        });
        fireEvent.change(screen.getByLabelText('Resource 1 color'), {
            target: { value: 'bg-green-500' },
        });
        const afterFields = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterFields.resources[0]).toMatchObject({
            maximumValue: 150,
            icon: 'TimeIcon',
            barColor: 'bg-green-500',
        });

        const onToast = vi.fn();
        cleanup();
        renderWizard(makeQuest(), onDraftUpdate, onToast);
        fireEvent.click(screen.getByRole('tab', { name: 'Resources' }));
        fireEvent.click(screen.getByRole('button', { name: 'Remove resource 1' }));
        const afterRemove = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterRemove.resources.map((resource) => resource.name.en)).toEqual(['Trust']);
        expect(afterRemove.chanceCards[0].resourceChanges).toEqual([]);
        expect(screen.getByRole('status')).toHaveTextContent(/Removed 2 card or scenario/);
        expect(onToast).toHaveBeenCalledWith(expect.stringContaining('referenced Money'));
    });

    it('guards the last resource, duplicate names and invalid bounds', () => {
        const onToast = vi.fn();
        renderWizard(makeQuest(), undefined, onToast);
        fireEvent.click(screen.getByRole('tab', { name: 'Resources' }));

        fireEvent.change(screen.getByLabelText('Resource 2 name'), {
            target: { value: 'Money' },
        });
        expect(screen.getByRole('alert')).toHaveTextContent(/already named/);
        expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
        expect(screen.getByRole('button', { name: /Continue to Playtest/i })).toBeDisabled();

        fireEvent.change(screen.getByLabelText('Resource 2 name'), {
            target: { value: 'Hope' },
        });
        expect(screen.queryByRole('alert')).toBeNull();

        fireEvent.change(screen.getByLabelText('Resource 2 starting value'), {
            target: { value: '-5' },
        });
        expect(screen.getByRole('alert')).toHaveTextContent(/must start at or above its floor/);

        fireEvent.change(screen.getByLabelText('Resource 2 starting value'), {
            target: { value: '50' },
        });
        fireEvent.change(screen.getByLabelText('Resource 2 maximum value'), {
            target: { value: '5' },
        });
        expect(screen.getByRole('alert')).toHaveTextContent(/maximum must be greater/);

        fireEvent.change(screen.getByLabelText('Resource 2 maximum value'), {
            target: { value: '100' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Remove resource 2' }));
        expect(screen.queryByRole('button', { name: 'Remove resource 2' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Remove resource 1' }));
        expect(screen.getByRole('alert')).toHaveTextContent(/at least one resource/);
        expect(onToast).toHaveBeenCalledWith('Keep at least one resource on the board.');
        expect(screen.getByLabelText('Resource 1 name')).toBeInTheDocument();
    });

    it('localizes resource editor labels in Spanish', async () => {
        settingsService.saveLanguage('es');
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string) => {
                if (String(url).startsWith('/locales/')) {
                    return { ok: true, json: async () => esLocale } as Response;
                }
                throw new Error(`Unhandled fetch: ${url}`);
            })
        );
        renderWizard(makeQuest());
        fireEvent.click(await screen.findByRole('tab', { name: 'Recursos' }));
        expect(
            await screen.findByRole('button', { name: 'Añadir recurso' })
        ).toBeInTheDocument();
        expect(screen.getByLabelText('Nombre del recurso 1')).toBeInTheDocument();
        expect(screen.getByLabelText('Eliminar recurso 1')).toBeInTheDocument();
    });
});

describe('quest editor cards tab (issue #108)', () => {
    it('adds, removes and edits cards and resource deltas', () => {
        const onDraftUpdate = vi.fn();
        renderWizard(makeQuest(), onDraftUpdate);
        fireEvent.click(screen.getByRole('tab', { name: 'Cards' }));

        expect(screen.getByText('Chance deck · 1 cards')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Add chance card' }));
        const afterAddCard = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterAddCard.chanceCards).toHaveLength(2);
        expect(afterAddCard.chanceCards[1].description.en).toBe('Describe a new chance twist.');
        expect(afterAddCard.chanceCards[1].resourceChanges).toEqual([]);

        fireEvent.change(screen.getByLabelText('Chance card 2'), {
            target: { value: 'A second twist.' },
        });
        const afterDesc = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterDesc.chanceCards[1].description.en).toBe('A second twist.');

        const addChanges = screen.getAllByRole('button', { name: 'Add resource change' });
        fireEvent.click(addChanges[0]);
        const afterChange = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterChange.chanceCards[0].resourceChanges).toHaveLength(2);
        expect(afterChange.chanceCards[0].resourceChanges[1]).toEqual({
            name: 'money',
            value: 10,
        });

        fireEvent.change(screen.getByLabelText('Chance deck 1, change 2: resource'), {
            target: { value: 'trust' },
        });
        fireEvent.change(screen.getByLabelText('Chance deck 1, change 2: amount'), {
            target: { value: '25' },
        });
        const afterEditChange = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterEditChange.chanceCards[0].resourceChanges[1]).toEqual({
            name: 'trust',
            value: 25,
        });

        fireEvent.click(screen.getByRole('button', { name: 'Remove resource change 2' }));
        expect(
            (onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig).chanceCards[0].resourceChanges
        ).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Remove chance card 2' }));
        const afterRemoveCard = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(afterRemoveCard.chanceCards).toHaveLength(1);
    });

    it('surfaces unknown resource references as validation errors and blocks saving', () => {
        const quest = makeQuest();
        quest.chanceCards[0].resourceChanges.push({ name: 'Legend', value: 5 });
        renderWizard(quest);
        fireEvent.click(screen.getByRole('tab', { name: 'Cards' }));

        expect(screen.getByRole('alert')).toHaveTextContent(/1 resource reference/);
        expect(screen.getByLabelText('Chance deck 1, change 2: resource')).toHaveValue('Legend');
        expect(document.querySelector('.delta-error')).toHaveTextContent(
            /Unknown resource “Legend”/
        );
        expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();

        fireEvent.change(screen.getByLabelText('Chance deck 1, change 2: resource'), {
            target: { value: 'trust' },
        });
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
    });
});
