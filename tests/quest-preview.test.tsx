import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import HomePage from '../components/HomePage';
import { LanguageProvider } from '../services/i18n';
import { normalizeQuestConfig } from '../utils/questView';
import type { QuestConfig } from '../types';

const fullQuest: QuestConfig = normalizeQuestConfig({
    name: { en: 'Preview Quest' },
    description: {
        en: 'First paragraph of the preview.\n\nSecond paragraph with more detail.',
    },
    metadata: {
        category: { en: 'Civics · Trade-offs' },
        difficulty: 'advanced',
        tags: ['Climate', 'Trade', 'Civics'],
        minPlayers: 2,
        maxPlayers: 4,
        durationMinutes: 40,
        learningObjectives: [{ en: 'Explain public choices.' }],
        debriefPrompts: [{ en: 'Which choice helped the most?' }],
    },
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
    footerSections: [
        {
            title: { en: 'Rules' },
            content: { en: 'Roll dice and resolve the space.\nKeep resources above zero.' },
        },
        { title: { en: 'About' }, content: { en: 'A quest about public choices.' } },
    ],
});

const defaultQuest: QuestConfig = normalizeQuestConfig({
    name: { en: 'Plain Quest' },
    description: { en: '' },
    board: {
        locations: [
            { name: { en: 'Start' }, type: 'START' },
            { name: { en: 'Market' }, type: 'PROPERTY' },
            { name: { en: 'Park' }, type: 'FREE_PARKING' },
        ],
    },
    resources: [{ name: { en: 'Points' }, initialValue: 10 }],
});

const renderHome = (onOpenQuest = vi.fn()) => {
    const result = render(
        <LanguageProvider>
            <HomePage
                defaultQuests={[
                    { filePath: '/quests/full.json', config: fullQuest },
                    { filePath: '/quests/plain.json', config: defaultQuest },
                ]}
                customQuests={[]}
                savedGame={null}
                onOpenQuest={onOpenQuest}
                onResume={() => {}}
                onNavigate={() => {}}
                onImportQuest={() => {}}
                isMakerModeEnabled={true}
                onToast={() => {}}
            />
        </LanguageProvider>
    );
    return { ...result, onOpenQuest };
};

beforeEach(() => {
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
});

describe('shelf quest preview dialog (issue #105)', () => {
    it('opens from a shelf card with full description, metadata, resources and rules summary', async () => {
        const { onOpenQuest } = renderHome();
        const previewButton = screen.getByRole('button', { name: 'Preview Preview Quest' });
        previewButton.focus();
        fireEvent.click(previewButton);

        const dialog = screen.getByRole('dialog', { name: 'Preview Quest' });
        const inDialog = within(dialog);
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(inDialog.getByText('Quest preview')).toBeInTheDocument();
        expect(inDialog.getByText('First paragraph of the preview.')).toBeInTheDocument();
        expect(inDialog.getByText('Second paragraph with more detail.')).toBeInTheDocument();
        expect(inDialog.getByText('Civics · Trade-offs')).toBeInTheDocument();
        expect(inDialog.getByText('Advanced')).toBeInTheDocument();
        expect(inDialog.getByText('2–4 players')).toBeInTheDocument();
        expect(inDialog.getByText('40 min')).toBeInTheDocument();
        expect(inDialog.getByText('Climate')).toBeInTheDocument();
        expect(inDialog.getByText('Trade')).toBeInTheDocument();
        expect(inDialog.getByText('Starting resources')).toBeInTheDocument();
        expect(inDialog.getByText('Money')).toBeInTheDocument();
        expect(inDialog.getByText(/Starts at 100/)).toBeInTheDocument();
        expect(inDialog.getByText(/Range 0–200/)).toBeInTheDocument();
        expect(inDialog.getByText('Learning objectives')).toBeInTheDocument();
        expect(inDialog.getByText('Explain public choices.')).toBeInTheDocument();
        expect(inDialog.getByText('Debrief & discussion prompts')).toBeInTheDocument();
        expect(inDialog.getByText('Which choice helped the most?')).toBeInTheDocument();
        expect(inDialog.getByText('Rules summary')).toBeInTheDocument();
        expect(inDialog.getByText('Roll dice and resolve the space.')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus());
        expect(onOpenQuest).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Read full rules' }));
        expect(screen.getByText('Keep resources above zero.')).toBeInTheDocument();
        expect(screen.queryByText('Starting resources')).toBeNull();
        expect(screen.queryByText('Explain public choices.')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Back to preview' }));
        expect(screen.getByText('Starting resources')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'About this quest' }));
        expect(screen.getByText('A quest about public choices.')).toBeInTheDocument();
        expect(screen.getByText('Learning objectives')).toBeInTheDocument();
        expect(screen.getByText('Explain public choices.')).toBeInTheDocument();
        expect(screen.getByText('Which choice helped the most?')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Back to preview' }));

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(previewButton).toHaveFocus());
    });

    it('uses fallback metadata and empty description copy on minimal quests', () => {
        renderHome();
        fireEvent.click(screen.getByRole('button', { name: 'Preview Plain Quest' }));
        const dialog = screen.getByRole('dialog', { name: 'Plain Quest' });
        const inDialog = within(dialog);
        expect(
            inDialog.getByText(
                'No description yet. Open the table to see how this quest plays.'
            )
        ).toBeInTheDocument();
        expect(inDialog.getAllByText('Custom quest').length).toBeGreaterThan(0);
        expect(inDialog.getByText('Introductory')).toBeInTheDocument();
        expect(inDialog.getByText('2–4 players')).toBeInTheDocument();
        expect(inDialog.getByText('About 25–35 min')).toBeInTheDocument();
        expect(inDialog.getByText('3 spaces')).toBeInTheDocument();
    });

    it('starts the quest from the preview and still allows direct card clicks', () => {
        const { onOpenQuest } = renderHome();
        fireEvent.click(screen.getByRole('button', { name: 'Preview Preview Quest' }));
        fireEvent.click(screen.getByRole('button', { name: 'Start table' }));
        expect(onOpenQuest).toHaveBeenCalledWith(fullQuest, '/quests/full.json');
        expect(screen.queryByRole('dialog')).toBeNull();

        fireEvent.click(document.querySelector('button[data-quest="/quests/plain.json"]')!);
        expect(onOpenQuest).toHaveBeenCalledWith(defaultQuest, '/quests/plain.json');
    });

    it('closes with Escape, traps Tab focus and ignores inside/backdrop clicks correctly', async () => {
        renderHome();
        const previewButton = screen.getByRole('button', { name: 'Preview Preview Quest' });
        previewButton.focus();
        fireEvent.click(previewButton);
        const closeIcon = screen.getByRole('button', { name: 'Close dialog' });
        const closeButton = screen.getByRole('button', { name: 'Close' });
        await waitFor(() => expect(closeIcon).toHaveFocus());

        closeButton.focus();
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(closeIcon).toHaveFocus();
        closeIcon.focus();
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(closeButton).toHaveFocus();

        const dialog = screen.getByRole('dialog');
        fireEvent.click(dialog);
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).toBeNull();
        await waitFor(() => expect(previewButton).toHaveFocus());

        fireEvent.click(previewButton);
        fireEvent.click(document.querySelector('.modal-backdrop') as HTMLElement);
        expect(screen.queryByRole('dialog')).toBeNull();
    });
});
