import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import InfoDialog from '../components/InfoDialog';
import { LanguageProvider } from '../services/i18n';
import { normalizeQuestConfig } from '../utils/questView';

const quest = normalizeQuestConfig({
    name: { en: 'Info Quest' },
    description: { en: 'About paragraph one.\n\nAbout paragraph two.' },
    board: {
        jailPosition: 0,
        locations: [
            { name: { en: 'Start' }, type: 'START' },
            { name: { en: 'Market' }, type: 'PROPERTY' },
        ],
    },
    resources: [{ name: 'Money' }],
    footerSections: [{ title: { en: 'Rules' }, content: { en: 'Rule one.\nRule two.' } }],
});

const renderDialog = (props: Partial<React.ComponentProps<typeof InfoDialog>> = {}) => {
    const onClose = vi.fn();
    const result = render(
        <LanguageProvider>
            <InfoDialog quest={quest} section="About" onClose={onClose} {...props} />
        </LanguageProvider>
    );
    return { ...result, onClose };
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

describe('InfoDialog', () => {
    it('renders nothing when no quest is selected and does not listen for Escape', () => {
        const onClose = vi.fn();
        render(
            <LanguageProvider>
                <InfoDialog quest={null} section="About" onClose={onClose} />
            </LanguageProvider>
        );
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });

    it('renders About copy, focuses the close button and closes via button/Escape/backdrop', async () => {
        const { onClose } = renderDialog();
        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(screen.getByText('About this quest')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Info Quest · About' })).toBeInTheDocument();
        expect(screen.getByText('About paragraph one.')).toBeInTheDocument();
        expect(screen.getByText('About paragraph two.')).toBeInTheDocument();

        const closeIcon = screen.getByRole('button', { name: 'Close dialog' });
        await waitFor(() => expect(closeIcon).toHaveFocus());
        fireEvent.click(closeIcon);
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.keyDown(window, { key: 'Enter' });
        expect(onClose).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(onClose).toHaveBeenCalledTimes(3);

        // Backdrop click closes; clicking inside the dialog does not.
        fireEvent.click(dialog);
        expect(onClose).toHaveBeenCalledTimes(3);
        fireEvent.click(document.querySelector('.modal-backdrop') as HTMLElement);
        expect(onClose).toHaveBeenCalledTimes(4);
    });

    it('renders the Rules section from footerSections', () => {
        renderDialog({ section: 'Rules' });
        expect(screen.getByText('How to play')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Info Quest · Rules' })).toBeInTheDocument();
        expect(screen.getByText('Rule one.')).toBeInTheDocument();
        expect(screen.getByText('Rule two.')).toBeInTheDocument();
    });

    it('shows learning objectives and debrief prompts in the About section only', () => {
        const learningQuest = normalizeQuestConfig({
            ...quest,
            metadata: {
                learningObjectives: [{ en: 'Explain public choices.' }],
                debriefPrompts: [{ en: 'Which choice helped the most?' }],
            },
        });
        const { unmount } = renderDialog({ quest: learningQuest, section: 'About' });
        expect(screen.getByText('Learning objectives')).toBeInTheDocument();
        expect(screen.getByText('Explain public choices.')).toBeInTheDocument();
        expect(screen.getByText('Debrief & discussion prompts')).toBeInTheDocument();
        expect(screen.getByText('Which choice helped the most?')).toBeInTheDocument();
        unmount();

        renderDialog({ quest: learningQuest, section: 'Rules' });
        expect(screen.queryByText('Learning objectives')).toBeNull();
        expect(screen.queryByText('Which choice helped the most?')).toBeNull();
    });

    it('falls back to generated rules copy when no Rules section exists', () => {
        const noRules = normalizeQuestConfig({
            name: 'Plain Quest',
            board: { locations: [{ name: 'Start', type: 'START' }] },
            resources: [{ name: 'Money' }],
        });
        renderDialog({ quest: noRules, section: 'Rules' });
        expect(screen.getByText(/Roll two dice and move around the board/)).toBeInTheDocument();
    });

    it('traps Tab inside the dialog and returns focus to the opener on unmount', async () => {
        const opener = document.createElement('button');
        opener.textContent = 'Open rules';
        document.body.appendChild(opener);
        opener.focus();
        const { unmount } = renderDialog();
        const closeIcon = screen.getByRole('button', { name: 'Close dialog' });
        const closeButton = screen.getByRole('button', { name: 'Close' });
        await waitFor(() => expect(closeIcon).toHaveFocus());

        closeButton.focus();
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(closeIcon).toHaveFocus();

        closeIcon.focus();
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(closeButton).toHaveFocus();

        unmount();
        expect(opener).toHaveFocus();
        opener.remove();
    });
});
