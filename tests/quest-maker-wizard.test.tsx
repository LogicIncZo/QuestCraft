import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { useState } from 'react';
import QuestMakerWizard from '../components/QuestMakerWizard';
import { LanguageProvider } from '../services/i18n';
import { settingsService } from '../services/settingsService';
import { normalizeQuestConfig } from '../utils/questView';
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

const enhanceMock = enhanceQuestIdea as unknown as ReturnType<typeof vi.fn>;
const evaluateMock = evaluateQuestIdea as unknown as ReturnType<typeof vi.fn>;
const scenariosMock = generatePregeneratedScenarios as unknown as ReturnType<typeof vi.fn>;
const outlineMock = generateQuestOutline as unknown as ReturnType<typeof vi.fn>;
const randomMock = generateRandomQuestIdea as unknown as ReturnType<typeof vi.fn>;

const locationTypes = [
    'START',
    'JAIL',
    'PROPERTY',
    'UTILITY',
    'CHANCE',
    'COMMUNITY_CHEST',
    'TAX',
    'PROPERTY',
];

const makeRawQuest = (count = 8) => ({
    name: { en: 'Wizard Quest' },
    description: { en: 'A quest built in the wizard.' },
    board: {
        jailPosition: 1,
        locations: Array.from({ length: count }, (_, index) => ({
            name: { en: index < 8 ? `Space ${index}` : `Extra ${index}` },
            description: { en: index === 2 ? 'A market stall.' : '' },
            type: locationTypes[index % locationTypes.length],
            color: 'bg-amber-600',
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
            description: { en: 'Chance card' },
            resourceChanges: [
                { name: 'Money', value: 10 },
                { name: 'Trust', value: -5 },
            ],
        },
    ],
    communityChestCards: [
        {
            description: { en: 'Chest card' },
            resourceChanges: [{ name: 'Money', value: 0 }],
        },
    ],
    footerSections: [],
    pregeneratedScenarios: {
        'Space 2': [
            {
                id: 'existing',
                title: { en: 'Existing story' },
                description: { en: 'Existing description' },
                choices: [
                    {
                        text: { en: 'Option A' },
                        outcome: {
                            explanation: { en: 'Outcome A' },
                            resourceChanges: [{ name: 'Money', value: 5 }],
                        },
                    },
                    {
                        text: { en: 'Option B' },
                        outcome: { explanation: { en: 'Outcome B' }, resourceChanges: [] },
                    },
                ],
                custom: false,
                enabled: true,
            },
        ],
    },
});

const makeQuest = (count = 8): QuestConfig => normalizeQuestConfig(makeRawQuest(count));

const generatedScenario = (locationName: string) => ({
    id: `gen-${locationName}`,
    title: { en: `Story for ${locationName}` },
    description: { en: `Something happens at ${locationName}.` },
    choices: [
        {
            text: { en: 'Act' },
            outcome: {
                explanation: { en: 'You acted.' },
                resourceChanges: [{ name: 'Money', value: 5 }],
            },
        },
        {
            text: { en: 'Wait' },
            outcome: { explanation: { en: 'You waited.' }, resourceChanges: [] },
        },
    ],
    custom: false,
    enabled: true,
});

interface HarnessProps {
    initialDraft?: QuestConfig | null;
    onSaveDraft?: (config: QuestConfig) => void;
    onToast?: (message: string) => void;
    onLoadQuest?: (config: QuestConfig) => void;
}

const Harness = ({
    initialDraft = null,
    onSaveDraft,
    onToast = vi.fn(),
    onLoadQuest = vi.fn(),
}: HarnessProps) => {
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

const renderWizard = (props: HarnessProps = {}) =>
    render(
        <LanguageProvider>
            <Harness {...props} />
        </LanguageProvider>
    );

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    settingsService.saveAiSettings({
        providerId: 'community',
        model: 'test-model',
        aiRequestDelayMs: 0,
    });
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            throw new Error(`Unhandled fetch in test: ${url}`);
        })
    );
    outlineMock.mockResolvedValue(makeQuest());
    enhanceMock.mockResolvedValue('Enhanced idea');
    randomMock.mockResolvedValue('Generated random idea');
    evaluateMock.mockResolvedValue({ suitableProbability: 0.9 });
    scenariosMock.mockImplementation(async ({ location }: any) => [
        generatedScenario(location.name.en || 'space'),
    ]);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('QuestMakerWizard brief step', () => {
    it('clamps brief controls and passes their values to generateQuestOutline', async () => {
        const onToast = vi.fn();
        renderWizard({ onToast });

        const generate = screen.getByRole('button', { name: /Generate outline/i });
        expect(generate).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Enhance idea' })).toBeDisabled();

        fireEvent.change(screen.getByLabelText('Quest idea'), {
            target: { value: 'A city prepares for monsoon floods' },
        });

        const locations = document.getElementById('num-locations') as HTMLInputElement;
        fireEvent.change(locations, { target: { value: '4' } });
        expect(locations.value).toBe('12');
        fireEvent.change(locations, { target: { value: '80' } });
        expect(locations.value).toBe('40');
        fireEvent.change(locations, { target: { value: 'invalid' } });
        expect(locations.value).toBe('20');

        const scenarios = document.getElementById('num-scenarios') as HTMLInputElement;
        fireEvent.change(scenarios, { target: { value: '9' } });
        expect(scenarios.value).toBe('3');
        fireEvent.change(scenarios, { target: { value: '-1' } });
        expect(scenarios.value).toBe('0');
        fireEvent.change(scenarios, { target: { value: '1' } });

        fireEvent.change(screen.getByLabelText('Target age group'), {
            target: { value: 'teens' },
        });

        const slider = document.querySelector('input[type="range"]') as HTMLInputElement;
        fireEvent.change(slider, { target: { value: '0.1' } });
        expect(screen.getByText(/Gritty · 10% optimistic/)).toBeInTheDocument();
        fireEvent.change(slider, { target: { value: '0.9' } });
        expect(screen.getByText(/Optimistic · 90% optimistic/)).toBeInTheDocument();

        // The last enabled language cannot be unchecked.
        const english = screen.getByRole('checkbox', { name: 'English' }) as HTMLInputElement;
        expect(english.checked).toBe(true);
        fireEvent.click(english);
        expect(english.checked).toBe(true);

        fireEvent.click(screen.getByRole('checkbox', { name: 'Spanish' }));
        fireEvent.click(english);
        expect(english.checked).toBe(false);
        expect(
            (screen.getByRole('checkbox', { name: 'Spanish' }) as HTMLInputElement).checked
        ).toBe(true);

        fireEvent.click(
            screen.getByRole('checkbox', { name: /Ground the quest in current events/i })
        );

        fireEvent.click(generate);
        expect(screen.getByRole('status')).toHaveTextContent(
            'Writing the quest outline. This takes a few seconds…'
        );
        await waitFor(() => expect(outlineMock).toHaveBeenCalledTimes(1));
        expect(outlineMock).toHaveBeenCalledWith(
            'A city prepares for monsoon floods',
            20,
            0.9,
            true,
            ['es']
        );
        expect(await screen.findByRole('heading', { name: 'Board' })).toBeInTheDocument();
        expect(screen.getByText(/Wizard Quest · draft/)).toBeInTheDocument();
        expect(onToast).not.toHaveBeenCalled();
    });

    it('surprise-me and enhance-idea update the idea and show screening notes', async () => {
        renderWizard();
        fireEvent.click(screen.getByRole('button', { name: /Surprise me/i }));
        await waitFor(() =>
            expect((screen.getByLabelText('Quest idea') as HTMLTextAreaElement).value).toBe(
                'Generated random idea'
            )
        );

        evaluateMock.mockResolvedValue({
            suitableProbability: 0.2,
            improvementHint: 'Focus the topic',
        });
        enhanceMock.mockResolvedValue('Sharper idea');
        fireEvent.click(screen.getByRole('button', { name: 'Enhance idea' }));
        expect(await screen.findByText(/Heads up: Focus the topic/)).toBeInTheDocument();
        await waitFor(() =>
            expect((screen.getByLabelText('Quest idea') as HTMLTextAreaElement).value).toBe(
                'Sharper idea'
            )
        );

        evaluateMock.mockResolvedValue({ suitableProbability: 0.1 });
        fireEvent.click(screen.getByRole('button', { name: 'Enhance idea' }));
        expect(
            await screen.findByText('Heads up: this idea may need sharpening. Enhancing anyway.')
        ).toBeInTheDocument();
    });

    it('skips idea screening for a non-community provider', async () => {
        settingsService.saveAiSettings({
            providerId: 'openai',
            model: 'gpt-test',
            aiRequestDelayMs: 0,
        });
        renderWizard();
        fireEvent.change(screen.getByLabelText('Quest idea'), { target: { value: 'Idea' } });
        fireEvent.click(screen.getByRole('button', { name: 'Enhance idea' }));
        await waitFor(() => expect(enhanceMock).toHaveBeenCalledWith('Idea', 'any'));
        expect(evaluateMock).not.toHaveBeenCalled();
    });

    it('shows brief errors for failed idea and outline requests', async () => {
        renderWizard();

        randomMock.mockRejectedValueOnce(new Error('random broke'));
        fireEvent.click(screen.getByRole('button', { name: /Surprise me/i }));
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Could not generate an idea: random broke'
        );

        randomMock.mockRejectedValueOnce(
            Object.assign(new Error('Quota hit'), { name: 'TokenLimitExceededError' })
        );
        fireEvent.click(screen.getByRole('button', { name: /Surprise me/i }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Quota hit');

        fireEvent.change(screen.getByLabelText('Quest idea'), { target: { value: 'Idea' } });
        enhanceMock.mockRejectedValueOnce(new Error('enhance broke'));
        fireEvent.click(screen.getByRole('button', { name: 'Enhance idea' }));
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Could not enhance the idea: enhance broke'
        );

        enhanceMock.mockRejectedValueOnce(
            Object.assign(new Error('Enhance limit'), { name: 'TokenLimitExceededError' })
        );
        fireEvent.click(screen.getByRole('button', { name: 'Enhance idea' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Enhance limit');

        outlineMock.mockRejectedValueOnce(new Error('outline broke'));
        fireEvent.click(screen.getByRole('button', { name: /Generate outline/i }));
        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Could not generate the quest outline: outline broke'
        );

        outlineMock.mockRejectedValueOnce(
            Object.assign(new Error('Outline limit'), { name: 'TokenLimitExceededError' })
        );
        fireEvent.click(screen.getByRole('button', { name: /Generate outline/i }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Outline limit');
    });

    it('warns when generating scenarios is disabled with zero per location', async () => {
        const onToast = vi.fn();
        renderWizard({ onToast });
        fireEvent.change(screen.getByLabelText('Quest idea'), { target: { value: 'Idea' } });
        fireEvent.change(document.getElementById('num-scenarios') as HTMLInputElement, {
            target: { value: '0' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Generate outline/i }));
        await screen.findByRole('heading', { name: 'Board' });

        fireEvent.click(screen.getAllByRole('button', { name: 'Generate scenarios' })[0]);
        expect(onToast).toHaveBeenCalledWith(
            'Scenarios per location is zero; spaces use on-the-spot dilemmas'
        );
        expect(scenariosMock).not.toHaveBeenCalled();
    });
});

describe('QuestMakerWizard studio step', () => {
    it('edits board spaces, cycles deed colour and adds spaces up to the cap', async () => {
        const onToast = vi.fn();
        renderWizard({ initialDraft: makeQuest(), onToast });

        expect(screen.getByRole('heading', { name: 'Board' })).toBeInTheDocument();
        expect(screen.getByLabelText('Live preview')).toBeInTheDocument();
        expect(document.querySelector('.mini-center')).toBeTruthy();

        const nameInput = screen.getByLabelText('Space 3 name') as HTMLInputElement;
        expect(nameInput.value).toBe('Space 2');
        fireEvent.change(nameInput, { target: { value: 'Night Market' } });
        expect((screen.getByLabelText('Space 3 name') as HTMLInputElement).value).toBe(
            'Night Market'
        );

        const deedButton = screen.getByRole('button', { name: 'Space 3 deed colour' });
        fireEvent.click(deedButton);
        expect(screen.getByRole('button', { name: 'Space 3 deed colour' })).toBeInTheDocument();

        const typeSelect = screen.getByLabelText('Space 3 type') as HTMLSelectElement;
        fireEvent.change(typeSelect, { target: { value: 'CHANCE' } });
        expect((screen.getByLabelText('Space 3 type') as HTMLSelectElement).value).toBe('CHANCE');
        expect(screen.queryByRole('button', { name: 'Space 3 deed colour' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /Add 4 spaces/i }));
        expect(document.querySelector('.spaces-pill')).toHaveTextContent('12 spaces');
        expect(onToast).toHaveBeenCalledWith('Added 4 spaces · board is now 12 spaces');

        fireEvent.change(screen.getByLabelText('Space 1 type'), {
            target: { value: 'PROPERTY' },
        });
        expect(screen.getByRole('button', { name: 'Space 1 deed colour' })).toBeInTheDocument();
    });

    it('caps board size at 40 spaces', () => {
        const onToast = vi.fn();
        renderWizard({ initialDraft: makeQuest(40), onToast });

        fireEvent.click(screen.getByRole('button', { name: /Add 4 spaces/i }));
        expect(onToast).toHaveBeenCalledWith('The board caps at 40 spaces');
        expect(screen.queryByText('44 spaces')).toBeNull();
    });

    it('edits overview metadata and resource fields', () => {
        renderWizard({ initialDraft: makeQuest() });

        fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
        const title = screen.getByLabelText('Quest title') as HTMLInputElement;
        fireEvent.change(title, { target: { value: 'Renamed Quest' } });
        expect((screen.getByLabelText('Quest title') as HTMLInputElement).value).toBe(
            'Renamed Quest'
        );

        fireEvent.change(screen.getByLabelText('One-line promise'), {
            target: { value: 'A new promise.' },
        });
        expect((screen.getByLabelText('One-line promise') as HTMLTextAreaElement).value).toBe(
            'A new promise.'
        );

        const selects = document.querySelectorAll('.editor-panel select');
        fireEvent.change(selects[0], { target: { value: 'Gritty' } });
        fireEvent.change(selects[1], { target: { value: '2 only' } });
        expect(screen.getByText(/General audience · Standard game/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('tab', { name: 'Resources' }));
        fireEvent.change(screen.getByLabelText('Resource 1 name'), {
            target: { value: 'Coins' },
        });
        fireEvent.change(screen.getByLabelText('Resource 1 starting value'), {
            target: { value: '75' },
        });
        fireEvent.change(screen.getByLabelText('Resource 1 bankruptcy floor'), {
            target: { value: '10' },
        });
        expect((screen.getByLabelText('Resource 1 name') as HTMLInputElement).value).toBe('Coins');
        expect((screen.getByLabelText('Resource 1 starting value') as HTMLInputElement).value).toBe(
            '75'
        );
        expect(
            (screen.getByLabelText('Resource 1 bankruptcy floor') as HTMLInputElement).value
        ).toBe('10');
    });

    it('edits chance and community cards', () => {
        renderWizard({ initialDraft: makeQuest() });
        fireEvent.click(screen.getByRole('tab', { name: 'Cards' }));

        expect(screen.getByText(/Chance deck · 1 cards/)).toBeInTheDocument();
        expect(screen.getByText('Money +10 · Trust −5')).toBeInTheDocument();
        expect(screen.getByText('Money 0')).toBeInTheDocument();

        const chance = screen.getByLabelText(/Chance card 1/) as HTMLTextAreaElement;
        fireEvent.change(chance, { target: { value: 'Updated chance' } });
        expect((screen.getByLabelText(/Chance card 1/) as HTMLTextAreaElement).value).toBe(
            'Updated chance'
        );

        const chest = screen.getByLabelText(/Community card 1/) as HTMLTextAreaElement;
        fireEvent.change(chest, { target: { value: 'Updated chest' } });
        expect((screen.getByLabelText(/Community card 1/) as HTMLTextAreaElement).value).toBe(
            'Updated chest'
        );
    });

    it('edits existing scenarios in the scenarios tab', () => {
        renderWizard({ initialDraft: makeQuest() });
        fireEvent.click(screen.getByRole('tab', { name: 'Scenarios' }));

        expect(screen.getByText('1 spaces have story scenarios · 1 total')).toBeInTheDocument();
        expect(screen.getByText(/spaces use an on-the-spot dilemma/)).toBeInTheDocument();

        const details = document.querySelector('details.editor-card') as HTMLElement;
        const titleInput = within(details).getByDisplayValue('Existing story');
        fireEvent.change(titleInput, { target: { value: 'Edited story' } });
        expect(within(details).getByDisplayValue('Edited story')).toBeInTheDocument();

        fireEvent.change(within(details).getByDisplayValue('Existing description'), {
            target: { value: 'Edited description' },
        });
        fireEvent.change(within(details).getByDisplayValue('Option A'), {
            target: { value: 'Take action' },
        });
        fireEvent.change(within(details).getByDisplayValue('Outcome A'), {
            target: { value: 'It worked' },
        });
        expect(within(details).getByDisplayValue('Take action')).toBeInTheDocument();
        expect(within(details).getByDisplayValue('It worked')).toBeInTheDocument();
    });

    it('generates scenarios with progress, supports retry and token-limit stop', async () => {
        const onToast = vi.fn();
        renderWizard({ initialDraft: makeQuest(), onToast });
        fireEvent.click(screen.getByRole('tab', { name: 'Scenarios' }));

        scenariosMock.mockClear();
        scenariosMock.mockImplementation(async ({ location }: any) => [
            generatedScenario(location.name.en || 'space'),
        ]);
        fireEvent.click(screen.getAllByRole('button', { name: 'Generate scenarios' })[0]);

        await waitFor(() => expect(screen.getByText(/Scenario run/)).toBeInTheDocument());
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Scenario generation finished'));
        expect(scenariosMock).toHaveBeenCalled();
        expect(await screen.findByText(/Story for Space 2/)).toBeInTheDocument();

        scenariosMock.mockRejectedValueOnce(new Error('scenario failed'));
        scenariosMock.mockResolvedValueOnce([generatedScenario('Space 2')]);
        fireEvent.click(screen.getAllByRole('button', { name: 'Generate scenarios' })[0]);
        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
        );

        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull());

        scenariosMock.mockRejectedValueOnce(
            Object.assign(new Error('Scenario quota'), { name: 'TokenLimitExceededError' })
        );
        fireEvent.click(screen.getAllByRole('button', { name: 'Generate scenarios' })[0]);
        expect(await screen.findByText('Scenario quota')).toBeInTheDocument();
    });

    it('reorders board spaces with move buttons and drag/drop', () => {
        renderWizard({ initialDraft: makeQuest() });

        expect((screen.getByLabelText('Space 1 name') as HTMLInputElement).value).toBe('Space 0');
        expect(screen.getByRole('button', { name: 'Move space 1 up' })).toBeDisabled();

        fireEvent.click(screen.getByRole('button', { name: 'Move space 1 down' }));
        expect((screen.getByLabelText('Space 1 name') as HTMLInputElement).value).toBe('Space 1');
        expect((screen.getByLabelText('Space 2 name') as HTMLInputElement).value).toBe('Space 0');

        fireEvent.click(screen.getByRole('button', { name: 'Move space 2 up' }));
        expect((screen.getByLabelText('Space 1 name') as HTMLInputElement).value).toBe('Space 0');

        const rows = Array.from(document.querySelectorAll('.space-row'));
        const dataTransfer = {
            data: {} as Record<string, string>,
            setData(key: string, value: string) {
                this.data[key] = value;
            },
            getData(key: string) {
                return this.data[key] || '';
            },
            effectAllowed: 'move',
            dropEffect: 'move',
        };
        fireEvent.dragStart(rows[0], { dataTransfer });
        fireEvent.dragOver(rows[2], { dataTransfer });
        fireEvent.drop(rows[2], { dataTransfer });
        expect((screen.getByLabelText('Space 3 name') as HTMLInputElement).value).toBe('Space 0');
        expect((screen.getByLabelText('Space 1 name') as HTMLInputElement).value).toBe('Space 1');
    });

    it('exposes share actions in the studio footer without opening Advanced JSON', async () => {
        const onToast = vi.fn();
        renderWizard({ initialDraft: makeQuest(12), onToast });

        expect(document.querySelector('.maker-share-group')).toBeTruthy();
        expect(screen.getAllByText('Playtest & share').length).toBeGreaterThan(0);
        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Quest JSON copied'));
        expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"Wizard Quest"'));

        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: 'Download JSON' }));
        expect(clickSpy).toHaveBeenCalled();

        fireEvent.click(document.getElementById('jsonToggle') as HTMLButtonElement);
        expect(screen.getAllByRole('button', { name: 'Copy JSON' })).toHaveLength(1);
    });

    it('toggles the JSON panel, copies and downloads the draft', async () => {
        const onToast = vi.fn();
        renderWizard({ initialDraft: makeQuest(12), onToast });

        fireEvent.click(document.getElementById('jsonToggle') as HTMLButtonElement);
        expect(document.getElementById('jsonPanel')).toHaveTextContent('"Wizard Quest"');

        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Quest JSON copied'));
        expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"Wizard Quest"'));

        writeText.mockRejectedValueOnce(new Error('denied'));
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Could not copy JSON'));

        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: 'Download JSON' }));
        expect(clickSpy).toHaveBeenCalled();

        // Without clipboard support, show the unavailable message.
        Object.defineProperty(navigator, 'clipboard', {
            value: undefined,
            configurable: true,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));
        expect(onToast).toHaveBeenCalledWith('Clipboard is not available in this browser');

        fireEvent.click(document.getElementById('jsonToggle') as HTMLButtonElement);
        expect(document.getElementById('jsonPanel')).toBeNull();
    });

    it('saves drafts with or without a save callback and loads playtest', () => {
        const onSaveDraft = vi.fn();
        const onToast = vi.fn();
        const onLoadQuest = vi.fn();
        renderWizard({ initialDraft: makeQuest(12), onSaveDraft, onToast, onLoadQuest });

        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
        expect(onSaveDraft).toHaveBeenCalledTimes(1);
        expect(onToast).toHaveBeenCalledWith('Draft saved to your shelf');

        fireEvent.click(screen.getByRole('button', { name: 'Playtest' }));
        fireEvent.click(screen.getByRole('button', { name: /Continue to Playtest/i }));
        expect(onLoadQuest).toHaveBeenCalledTimes(2);
        expect(onLoadQuest.mock.calls[0][0].name).toEqual({ en: 'Wizard Quest' });

        // Without onSaveDraft, the wizard reports a browser-only save.
        cleanup();
        const second = renderWizard({ initialDraft: makeQuest(12), onToast });
        fireEvent.click(second.getByRole('button', { name: 'Save draft' }));
        expect(onToast).toHaveBeenCalledWith('Draft saved in this browser');
    });

    it('starts a new brief and handles a missing draft in studio', () => {
        renderWizard({ initialDraft: makeQuest() });
        fireEvent.click(screen.getByRole('button', { name: 'Start new brief' }));
        expect(
            screen.getByRole('heading', { name: 'What should the table teach?' })
        ).toBeInTheDocument();
        expect(screen.getByLabelText('Quest idea')).toHaveValue('');
        cleanup();

        const { rerender } = render(
            <LanguageProvider>
                <QuestMakerWizard
                    draftQuest={makeQuest()}
                    onDraftUpdate={() => {}}
                    onLoadQuest={() => {}}
                />
            </LanguageProvider>
        );
        expect(screen.getAllByRole('heading', { name: 'Board' }).length).toBeGreaterThan(0);
        rerender(
            <LanguageProvider>
                <QuestMakerWizard
                    draftQuest={null}
                    onDraftUpdate={() => {}}
                    onLoadQuest={() => {}}
                />
            </LanguageProvider>
        );
        expect(screen.getByText('No draft yet')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Back to brief' }));
        expect(
            screen.getByRole('heading', { name: 'What should the table teach?' })
        ).toBeInTheDocument();
    });

    it('renders the non-ring preview fallback for a legacy board size', () => {
        renderWizard({ initialDraft: makeQuest(6) });
        expect(document.querySelector('.mini-center')).toBeNull();
        expect(screen.getByLabelText('Live preview')).toBeInTheDocument();
        expect(screen.getByText(/6 spaces · 2 resources/)).toBeInTheDocument();
    });
});
