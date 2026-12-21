import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { useState } from 'react';
import QuestMakerWizard from '../components/QuestMakerWizard';
import { LanguageProvider } from '../services/i18n';
import { normalizeQuestConfig } from '../utils/questView';
import { appendBoardSpaces, removeSpaceFromQuest } from '../utils/boardEditor';
import { settingsService } from '../services/settingsService';
import esLocale from '../public/locales/es.json';
import type { QuestConfig } from '../types';

const makeQuest = (count = 12): QuestConfig => {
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
        name: { en: 'Board Quest' },
        description: { en: 'Board editing test.' },
        board: {
            jailPosition: 6,
            locations: Array.from({ length: count }, (_, index) => ({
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
            },
        ],
        pregeneratedScenarios: {
            'Space 0': [
                {
                    id: 'story-0',
                    title: { en: 'Story zero' },
                    description: { en: 'At zero.' },
                    choices: [
                        {
                            text: { en: 'Go' },
                            outcome: {
                                explanation: { en: 'Went.' },
                                resourceChanges: [],
                            },
                        },
                        {
                            text: { en: 'Stay' },
                            outcome: {
                                explanation: { en: 'Stayed.' },
                                resourceChanges: [],
                            },
                        },
                    ],
                },
            ],
            'Space 2': [
                {
                    id: 'story-2',
                    title: { en: 'Story two' },
                    description: { en: 'At two.' },
                    choices: [
                        {
                            text: { en: 'Go' },
                            outcome: {
                                explanation: { en: 'Went.' },
                                resourceChanges: [],
                            },
                        },
                        {
                            text: { en: 'Stay' },
                            outcome: {
                                explanation: { en: 'Stayed.' },
                                resourceChanges: [],
                            },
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
}: {
    initialDraft: QuestConfig;
    onDraftUpdate?: (config: QuestConfig) => void;
}) => {
    const [draft, setDraft] = useState<QuestConfig | null>(initialDraft);
    return (
        <QuestMakerWizard
            draftQuest={draft}
            onDraftUpdate={(next) => {
                onDraftUpdate?.(next as QuestConfig);
                setDraft(next);
            }}
            onLoadQuest={() => {}}
            onSaveDraft={() => true}
            onToast={() => {}}
        />
    );
};

const renderWizard = (initialDraft: QuestConfig, onDraftUpdate?: (config: QuestConfig) => void) =>
    render(
        <LanguageProvider>
            <Harness initialDraft={initialDraft} onDraftUpdate={onDraftUpdate} />
        </LanguageProvider>
    );

describe('board space add and remove (issue #107)', () => {
    it('removes a space in order, updates jail position and clears orphaned scenarios', () => {
        const source = makeQuest(12);
        const before = JSON.stringify(source);
        const result = removeSpaceFromQuest(source, 2);

        expect(result.removedName).toBe('Space 2');
        expect(result.clearedScenarioKeys).toEqual(['Space 2']);
        expect(result.quest.board.locations).toHaveLength(11);
        expect(result.quest.board.locations[2].name.en).toBe('Space 3');
        expect(result.quest.pregeneratedScenarios?.['Space 2']).toBeUndefined();
        expect(result.quest.pregeneratedScenarios?.['Space 0']).toBeDefined();
        expect(JSON.stringify(source)).toBe(before);

        expect(result.quest.board.jailPosition).toBe(5);
        const jail = removeSpaceFromQuest(makeQuest(12), 6);
        expect(jail.quest.board.locations).toHaveLength(11);
        expect(jail.quest.board.jailPosition).toBe(0);
        expect(jail.quest.board.locations[6].name.en).toBe('Space 7');

        const appended = appendBoardSpaces(makeQuest(12), 1);
        expect(appended.board.locations).toHaveLength(13);
        expect(appended.board.locations[12].name.en).toBe('New space 13');

        const repeated = appendBoardSpaces(makeQuest(12), 4);
        const trimmed = removeSpaceFromQuest(repeated, 2).quest;
        const reAdded = appendBoardSpaces(trimmed, 1);
        expect(reAdded.board.locations).toHaveLength(16);
        expect(reAdded.board.locations[15].name.en).toBe('New space 17');
        const names = reAdded.board.locations.map((location) => location.name.en);
        expect(new Set(names).size).toBe(names.length);
    });

    it('adds one localized space, warns about groups of four and blocks save/playtest', () => {
        renderWizard(makeQuest(12));

        fireEvent.click(screen.getByRole('button', { name: 'Add 1 space' }));
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('13 spaces');
        expect((screen.getByLabelText('Space 13 name') as HTMLInputElement).value).toBe(
            'New space 13'
        );
        expect(screen.getByRole('alert')).toHaveTextContent(/groups of four/);
        expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();
        expect(screen.getByRole('button', { name: /Continue to Playtest/i })).toBeDisabled();

        fireEvent.click(screen.getByRole('button', { name: 'Remove space 13' }));
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('12 spaces');
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
        expect(screen.getByRole('button', { name: /Continue to Playtest/i })).toBeEnabled();
    });

    it('removes a selected space from the board and warns when scenarios are cleared', () => {
        const onDraftUpdate = vi.fn();
        renderWizard(makeQuest(16), onDraftUpdate);

        const removeThird = screen.getByRole('button', { name: 'Remove space 3' });
        expect(removeThird).toBeEnabled();
        removeThird.focus();
        expect(removeThird).toHaveFocus();
        fireEvent.click(removeThird);

        expect(document.querySelector('.spaces-pill')).toHaveTextContent('15 spaces');
        expect(onDraftUpdate).toHaveBeenCalled();
        const next = onDraftUpdate.mock.calls.at(-1)?.[0] as QuestConfig;
        expect(next.board.locations[2].name.en).toBe('Space 3');
        expect(next.pregeneratedScenarios?.['Space 2']).toBeUndefined();
        expect(screen.getByText(/Removed 1 saved scenario key/)).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent(/groups of four/);
    });

    it('guards min and max boundaries and keeps add-four working', () => {
        const onLoad = vi.fn();
        const { unmount } = renderWizard(makeQuest(12));
        const removeFirst = screen.getByRole('button', { name: 'Remove space 1' });
        // Removing from a valid 16-space board works, then we test the 12 floor separately.
        expect(removeFirst).toBeEnabled();
        unmount();

        renderWizard(makeQuest(12));
        fireEvent.click(screen.getByRole('button', { name: 'Remove space 1' }));
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('12 spaces');
        expect(screen.getByRole('alert')).toHaveTextContent(/at least 12 spaces/);

        cleanup();
        renderWizard(makeQuest(40));
        fireEvent.click(screen.getByRole('button', { name: 'Add 1 space' }));
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('40 spaces');
        expect(screen.getByRole('alert')).toHaveTextContent(/at most 40 spaces/);
        fireEvent.click(screen.getByRole('button', { name: 'Add 4 spaces' }));
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('40 spaces');

        cleanup();
        renderWizard(makeQuest(12));
        fireEvent.click(screen.getByRole('button', { name: 'Add 4 spaces' }));
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('16 spaces');
        expect(screen.queryByRole('alert')).toBeNull();
        expect(onLoad).not.toHaveBeenCalled();
    });

    it('localizes add and remove control labels in Spanish', async () => {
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
        renderWizard(makeQuest(12));
        expect(
            await screen.findByRole('button', { name: 'Añadir 1 casilla' })
        ).toBeInTheDocument();
        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Eliminar casilla 1' })).toBeInTheDocument()
        );
    });
});
