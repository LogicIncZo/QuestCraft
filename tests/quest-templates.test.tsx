import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { useState } from 'react';
import HomePage from '../components/HomePage';
import QuestMakerWizard from '../components/QuestMakerWizard';
import { LanguageProvider } from '../services/i18n';
import { normalizeQuestConfig } from '../utils/questView';
import {
    QUEST_TEMPLATES,
    REMIX_SUFFIXES,
    createQuestFromTemplate,
    remixQuestConfig,
} from '../utils/questTemplates';
import type { QuestConfig } from '../types';
import {
    enhanceQuestIdea,
    evaluateQuestIdea,
    generatePregeneratedScenarios,
    generateQuestOutline,
    generateRandomQuestIdea,
} from '../services/aiService';

vi.mock('../services/aiService', () => ({
    enhanceQuestIdea: vi.fn(),
    evaluateQuestIdea: vi.fn(),
    generatePregeneratedScenarios: vi.fn(),
    generateQuestOutline: vi.fn(),
    generateRandomQuestIdea: vi.fn(),
}));

const outlineMock = generateQuestOutline as unknown as ReturnType<typeof vi.fn>;
const enhanceMock = enhanceQuestIdea as unknown as ReturnType<typeof vi.fn>;
const evaluateMock = evaluateQuestIdea as unknown as ReturnType<typeof vi.fn>;
const randomMock = generateRandomQuestIdea as unknown as ReturnType<typeof vi.fn>;
const scenariosMock = generatePregeneratedScenarios as unknown as ReturnType<typeof vi.fn>;

const makeSourceQuest = (): QuestConfig =>
    normalizeQuestConfig({
        name: { en: 'Paws & Progress', es: 'Patas y Progreso' },
        description: { en: 'A community quest.' },
        metadata: { category: { en: 'Community' }, difficulty: 'intermediate' },
        board: {
            jailPosition: 1,
            locations: [
                { name: { en: 'Start' }, type: 'START' },
                { name: { en: 'Jail' }, type: 'JAIL' },
                {
                    name: { en: 'Market' },
                    type: 'PROPERTY',
                    description: { en: 'Trade here.' },
                    color: 'bg-amber-600',
                },
            ],
        },
        resources: [
            { name: { en: 'Money' }, icon: 'MoneyIcon', barColor: 'bg-green-500', initialValue: 100 },
        ],
        chanceCards: [
            {
                description: { en: 'A chance card' },
                resourceChanges: [{ name: 'money', value: 10 }],
            },
        ],
        footerSections: [{ title: { en: 'Rules' }, content: { en: 'Roll and move.' } }],
    });

const Harness = ({
    initialDraft = null,
    onSaveDraft = vi.fn(),
    onLoadQuest = vi.fn(),
    onToast = vi.fn(),
}: {
    initialDraft?: QuestConfig | null;
    onSaveDraft?: (config: QuestConfig) => void;
    onLoadQuest?: (config: QuestConfig) => void;
    onToast?: (message: string) => void;
}) => {
    const [draft, setDraft] = useState<QuestConfig | null>(initialDraft);
    return (
        <QuestMakerWizard
            draftQuest={draft}
            onDraftUpdate={setDraft}
            onLoadQuest={onLoadQuest}
            onSaveDraft={onSaveDraft}
            onToast={onToast}
        />
    );
};

const renderWizard = (props: Parameters<typeof Harness>[0] = {}) =>
    render(
        <LanguageProvider>
            <Harness {...props} />
        </LanguageProvider>
    );

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            throw new Error(`Unhandled fetch in test: ${url}`);
        })
    );
    outlineMock.mockResolvedValue(makeSourceQuest());
    enhanceMock.mockResolvedValue('Idea');
    randomMock.mockResolvedValue('Idea');
    evaluateMock.mockResolvedValue({ suitableProbability: 0.9 });
    scenariosMock.mockResolvedValue([]);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('quest templates and remix (issue #106)', () => {
    it('creates valid editable drafts from every template with no AI call', () => {
        expect(QUEST_TEMPLATES.length).toBeGreaterThanOrEqual(2);
        const twelve = createQuestFromTemplate('blank-12');
        const twenty = createQuestFromTemplate('blank-20');
        const starter = createQuestFromTemplate('educational-starter');

        expect(twelve.board.locations).toHaveLength(12);
        expect(twenty.board.locations).toHaveLength(20);
        expect(starter.board.locations).toHaveLength(12);
        expect(twelve.resources.length).toBeGreaterThanOrEqual(1);
        expect(twenty.resources.length).toBeGreaterThanOrEqual(1);
        expect(starter.resources.map((r) => r.name.en)).toEqual(['Knowledge', 'Focus']);
        expect(starter.chanceCards.length).toBeGreaterThanOrEqual(1);
        expect(starter.communityChestCards?.length).toBeGreaterThanOrEqual(1);
        expect(starter.footerSections.length).toBeGreaterThanOrEqual(1);
        for (const id of QUEST_TEMPLATES.map((t) => t.id)) {
            const localizedEs = createQuestFromTemplate(id, 'es');
            expect(localizedEs.name.es).toBeTruthy();
            expect(localizedEs.name.en).toBeTruthy();
        }
        expect(outlineMock).not.toHaveBeenCalled();
    });

    it('opens the studio from a template without AI and supports save and playtest', () => {
        const onSaveDraft = vi.fn();
        const onLoadQuest = vi.fn();
        const onToast = vi.fn();
        renderWizard({ onSaveDraft, onLoadQuest, onToast });

        const templateButton = document.querySelector(
            'button[data-template="educational-starter"]'
        ) as HTMLButtonElement;
        expect(templateButton).toBeTruthy();
        fireEvent.click(templateButton);

        expect(outlineMock).not.toHaveBeenCalled();
        expect(onToast).toHaveBeenCalledWith('Template loaded in the studio');
        expect(screen.getByRole('heading', { name: 'Board' })).toBeInTheDocument();
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('12 spaces');
        expect(screen.getByText(/Classroom starter · draft/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
        expect(onSaveDraft).toHaveBeenCalledTimes(1);
        const saved = onSaveDraft.mock.calls[0][0] as QuestConfig;
        expect(saved.board.locations).toHaveLength(12);
        expect(onToast).toHaveBeenCalledWith('Draft saved to your shelf');

        fireEvent.click(screen.getByRole('button', { name: /Continue to Playtest/i }));
        expect(onLoadQuest).toHaveBeenCalledTimes(1);
        expect(onLoadQuest.mock.calls[0][0].name.en).toBe('Classroom starter');
    });

    it('creates a blank 20-space draft from the chooser', () => {
        renderWizard();
        const button = document.querySelector(
            'button[data-template="blank-20"]'
        ) as HTMLButtonElement;
        fireEvent.click(button);
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('20 spaces');
        expect(outlineMock).not.toHaveBeenCalled();
    });

    it('deep-copies a quest on remix with a localized suffix and leaves the source untouched', () => {
        const source = makeSourceQuest();
        const before = JSON.stringify(source);

        const remixedEn = remixQuestConfig(source, 'en');
        expect(remixedEn.name.en).toBe(`Paws & Progress${REMIX_SUFFIXES.en}`);
        expect(remixedEn.name.es).toBe(`Patas y Progreso${REMIX_SUFFIXES.es}`);
        expect(remixedEn).not.toBe(source);
        expect(remixedEn.board).not.toBe(source.board);
        expect(remixedEn.board.locations[2]).not.toBe(source.board.locations[2]);
        expect(remixedEn.resources[0]).not.toBe(source.resources[0]);

        remixedEn.name.en = 'Changed';
        remixedEn.board.locations[2].name.en = 'Changed space';
        remixedEn.resources[0].initialValue = 1;
        remixedEn.chanceCards[0].resourceChanges[0].value = 999;
        expect(JSON.stringify(source)).toBe(before);

        const remixedEs = remixQuestConfig(source, 'es');
        expect(remixedEs.name.es).toBe(`Patas y Progreso${REMIX_SUFFIXES.es}`);
    });

    it('adds a remixed draft from the shelf without opening setup', () => {
        const onOpenQuest = vi.fn();
        const onRemixQuest = vi.fn();
        const source = makeSourceQuest();
        render(
            <LanguageProvider>
                <HomePage
                    defaultQuests={[{ filePath: '/quests/source.json', config: source }]}
                    customQuests={[]}
                    savedGame={null}
                    onOpenQuest={onOpenQuest}
                    onResume={() => {}}
                    onNavigate={() => {}}
                    onImportQuest={() => {}}
                    onRemixQuest={onRemixQuest}
                    isMakerModeEnabled={true}
                    onToast={() => {}}
                />
            </LanguageProvider>
        );

        const remixButton = screen.getByRole('button', { name: 'Remix Paws & Progress' });
        fireEvent.click(remixButton);
        expect(onOpenQuest).not.toHaveBeenCalled();
        expect(onRemixQuest).toHaveBeenCalledTimes(1);
        expect(onRemixQuest.mock.calls[0][0]).toBe(source);

        const updated = remixQuestConfig(onRemixQuest.mock.calls[0][0], 'en');
        expect(updated.name.en).toBe(`Paws & Progress${REMIX_SUFFIXES.en}`);
    });
});
