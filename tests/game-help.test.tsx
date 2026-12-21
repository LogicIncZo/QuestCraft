import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import GamePage from '../components/GamePage';
import HelpDialog from '../components/HelpDialog';
import SettingsScreen from '../components/SettingsScreen';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';
import { helpService, COACH_MARKS_STORAGE_KEY } from '../services/helpService';
import { normalizeQuestConfig } from '../utils/questView';
import { createTableGame } from '../utils/tableGame';
import type { QuestConfig, TableGameData } from '../types';

vi.mock('../services/aiService', () => ({
    generateDynamicScenario: vi.fn(),
    getAIChoice: vi.fn(),
    testConnection: vi.fn(),
}));

const quest: QuestConfig = normalizeQuestConfig({
    name: { en: 'Help Test Quest' },
    description: { en: 'A quest about asking for help.' },
    board: {
        jailPosition: 1,
        locations: [
            { name: { en: 'Start' }, description: { en: 'Begin.' }, type: 'START' },
            { name: { en: 'Jail' }, description: { en: 'Held.' }, type: 'JAIL' },
            { name: { en: 'Market' }, description: { en: 'Trade.' }, type: 'PROPERTY' },
        ],
    },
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
    footerSections: [],
});

const makeGame = (): TableGameData =>
    createTableGame(quest, '/quests/help-test.json', [
        { name: 'Asha', isAI: false },
        { name: 'Ravi', isAI: false },
    ]);

const renderGame = () =>
    render(
        <LanguageProvider>
            <GamePage initialData={makeGame()} onExit={vi.fn()} />
        </LanguageProvider>
    );

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }));
});

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('coach marks persistence (issue #103)', () => {
    it('shows first-turn coach marks, dismisses them persistently and can be reset', () => {
        expect(helpService.isCoachDismissed()).toBe(false);

        const first = renderGame();
        const coach = screen.getByRole('note', { name: 'First-turn coach marks' });
        expect(coach).toHaveTextContent('First turn at this table');
        expect(coach).toHaveTextContent('1. Roll');
        expect(coach).toHaveTextContent('2. Move');
        expect(coach).toHaveTextContent('3. Resolve');
        expect(coach).toHaveTextContent('4. Pass');

        fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
        expect(screen.queryByRole('note', { name: 'First-turn coach marks' })).toBeNull();
        expect(helpService.isCoachDismissed()).toBe(true);
        expect(localStorage.getItem(COACH_MARKS_STORAGE_KEY)).toBe('true');

        first.unmount();
        renderGame();
        expect(screen.queryByRole('note', { name: 'First-turn coach marks' })).toBeNull();

        helpService.resetCoach();
        expect(helpService.isCoachDismissed()).toBe(false);
        cleanup();
        renderGame();
        expect(screen.getByRole('note', { name: 'First-turn coach marks' })).toBeInTheDocument();
    });

    it('resets coach marks from Settings and shows a toast', async () => {
        helpService.dismissCoach();
        const onToast = vi.fn();
        render(
            <LanguageProvider>
                <ConfirmDialogProvider>
                    <SettingsScreen
                        customQuests={[]}
                        defaultQuests={[]}
                        onDeleteQuest={vi.fn()}
                        onEditQuest={vi.fn()}
                        onNavigateHome={vi.fn()}
                        onToast={onToast}
                        isMakerModeEnabled={false}
                    />
                </ConfirmDialogProvider>
            </LanguageProvider>
        );
        const reset = screen.getByRole('button', { name: 'Reset coach marks' });
        await waitFor(() => expect(reset).toBeInTheDocument());
        fireEvent.click(reset);
        expect(helpService.isCoachDismissed()).toBe(false);
        expect(onToast).toHaveBeenCalledWith('Coach marks will show again on your next table');
    });
});

describe('in-game help dialog', () => {
    it('opens from the table, explains dice/resources/jail/scenarios/phases and closes with Escape', async () => {
        renderGame();
        const trigger = screen.getByRole('button', { name: 'Table help' });
        trigger.focus();
        fireEvent.click(trigger);

        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(screen.getByRole('heading', { name: 'How the table works' })).toBeInTheDocument();
        expect(screen.getByText(/Roll two dice, move clockwise/)).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Dice and movement' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Resources and bankruptcy' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Jail turns' })).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: 'Pre-written or fresh AI story' })
        ).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Turn phases' })).toBeInTheDocument();
        expect(screen.getByText(/A pre-written story is part of the quest/)).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Close help' })).toHaveFocus();
        });
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(trigger).toHaveFocus());
    });

    it.each([
        ['source', { phase: 'resolve' as const, card: { stage: 'source' as const } }, /Choose a pre-written story/],
        ['choice', { phase: 'resolve' as const, card: { stage: 'choice' as const } }, /Read both options/],
        ['outcome', { phase: 'resolve' as const, card: { stage: 'outcome' as const } }, /Review the resource changes/],
        ['jail', { phase: 'resolve' as const, card: { stage: 'outcome' as const, kind: 'jail' as const } }, /serves one turn in jail/],
        ['move', { phase: 'moving' as const }, /moving to the landing space/],
        ['over', { phase: 'over' as const }, /The table is complete/],
    ])('shows context help for %s', (_, patch, pattern) => {
        const data = makeGame();
        if (patch.phase) data.phase = patch.phase;
        if ('card' in patch && patch.card) {
            data.card = {
                kind: (patch.card as { kind?: 'jail' }).kind || 'scenario',
                stage: patch.card.stage,
                kicker: '',
                title: '',
                story: '',
                band: 'band-stone',
                deltas: [],
            };
        }
        render(
            <LanguageProvider>
                <HelpDialog open data={data} onClose={vi.fn()} />
            </LanguageProvider>
        );
        expect(screen.getByText(pattern)).toBeInTheDocument();
    });

    it('closes from the Close button and backdrop but not inside clicks', () => {
        const onClose = vi.fn();
        render(
            <LanguageProvider>
                <HelpDialog open data={makeGame()} onClose={onClose} />
            </LanguageProvider>
        );
        const dialog = screen.getByRole('dialog');
        fireEvent.click(dialog);
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(onClose).toHaveBeenCalledTimes(1);
        fireEvent.click(document.querySelector('.modal-backdrop') as HTMLElement);
        expect(onClose).toHaveBeenCalledTimes(2);
    });
});
