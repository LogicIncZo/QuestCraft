import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ImportQuestModal from '../components/ImportQuestModal';
import { LanguageProvider } from '../services/i18n';
import type { QuestConfig } from '../types';
import { QuestPackError } from '../services/questPackService';

const validQuestRaw = {
    name: { en: 'Imported Quest' },
    board: { locations: [{ name: { en: 'Start' }, type: 'START' }] },
    resources: [{ name: { en: 'Money' } }],
};

const renderModal = (props: Partial<React.ComponentProps<typeof ImportQuestModal>> = {}) => {
    const onClose = vi.fn();
    const onImported = vi.fn();
    const result = render(
        <LanguageProvider>
            <ImportQuestModal open={true} onClose={onClose} onImported={onImported} {...props} />
        </LanguageProvider>
    );
    return { ...result, onClose, onImported };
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

describe('ImportQuestModal', () => {
    it('renders nothing when closed', () => {
        renderModal({ open: false });
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('opens with focused URL input and closes via Escape, backdrop, close and cancel', async () => {
        const { onClose } = renderModal();
        expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
        const urlInput = screen.getByLabelText('Quest URL');
        await waitFor(() => expect(urlInput).toHaveFocus());

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        const dialog = screen.getByRole('dialog');
        fireEvent.click(dialog);
        expect(onClose).toHaveBeenCalledTimes(1);
        fireEvent.click(document.querySelector('.modal-backdrop') as HTMLElement);
        expect(onClose).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByRole('button', { name: 'Close import dialog' }));
        expect(onClose).toHaveBeenCalledTimes(3);
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onClose).toHaveBeenCalledTimes(4);
    });

    it('reports missing input and missing URL errors', () => {
        renderModal();
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        expect(screen.getByRole('alert')).toHaveTextContent(
            'Add a quest URL or paste quest JSON first.'
        );

        fireEvent.change(screen.getByLabelText('Quest JSON'), {
            target: { value: JSON.stringify(validQuestRaw) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Load' }));
        expect(screen.getByRole('alert')).toHaveTextContent(
            'Paste a quest URL first, or use the JSON box below.'
        );
    });

    it('validates pasted JSON and imports a valid quest', async () => {
        const { onImported, onClose } = renderModal();
        fireEvent.change(screen.getByLabelText('Quest JSON'), { target: { value: '{bad' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        expect(screen.getByRole('alert')).toHaveTextContent(
            'That is not valid JSON yet. Check for a missing quote, comma, or brace.'
        );

        fireEvent.change(screen.getByLabelText('Quest JSON'), { target: { value: '{}' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        expect(screen.getByRole('alert')).toHaveTextContent(
            'A quest needs a name, a board with locations, and at least one resource.'
        );

        fireEvent.change(screen.getByLabelText('Quest JSON'), {
            target: { value: JSON.stringify(validQuestRaw) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
        const imported = onImported.mock.calls[0][0] as QuestConfig;
        expect(imported.name).toEqual({ en: 'Imported Quest' });
        expect(imported.board.locations).toHaveLength(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('prefers pasted JSON when both URL and JSON are provided', async () => {
        const { onImported } = renderModal();
        fireEvent.change(screen.getByLabelText('Quest URL'), {
            target: { value: 'https://example.com/quest.json' },
        });
        fireEvent.change(screen.getByLabelText('Quest JSON'), {
            target: { value: JSON.stringify(validQuestRaw) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        await waitFor(() => expect(onImported).toHaveBeenCalled());
        expect(globalThis.fetch).not.toHaveBeenCalledWith(
            'https://example.com/quest.json',
            expect.anything()
        );
    });

    it('loads a quest from a URL and shows loading state', async () => {
        let resolveFetch: (value: any) => void = () => {};
        const pending = new Promise((resolve) => {
            resolveFetch = resolve;
        });
        const fetchMock = vi.fn((url: string) => {
            if (url.startsWith('/locales/')) {
                return Promise.resolve({ ok: true, json: async () => ({}) });
            }
            return pending;
        });
        vi.stubGlobal('fetch', fetchMock);
        const { onImported } = renderModal();

        fireEvent.change(screen.getByLabelText('Quest URL'), {
            target: { value: 'https://example.com/quest.json' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Load' }));
        expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();

        resolveFetch({
            ok: true,
            status: 200,
            text: async () => JSON.stringify(validQuestRaw),
        });
        await waitFor(() => expect(onImported).toHaveBeenCalled());
        expect(fetchMock).toHaveBeenCalledWith('https://example.com/quest.json');
    });

    it('reports URL HTTP, non-JSON and network errors', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const fetchMock = vi.fn(async (url: string) => {
            if (url.startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) };
            }
            if (url.includes('http-error')) {
                return { ok: false, status: 404, text: async () => '' };
            }
            if (url.includes('not-json')) {
                return { ok: true, status: 200, text: async () => '<html>nope</html>' };
            }
            throw new Error('network down');
        });
        vi.stubGlobal('fetch', fetchMock);
        renderModal();
        const urlInput = screen.getByLabelText('Quest URL');

        fireEvent.change(urlInput, { target: { value: 'https://x/http-error' } });
        fireEvent.click(screen.getByRole('button', { name: 'Load' }));
        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent(
                'Could not load that URL. Check the link or paste the quest JSON below.'
            )
        );

        fireEvent.change(urlInput, { target: { value: 'https://x/not-json' } });
        fireEvent.click(screen.getByRole('button', { name: 'Load' }));
        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent(
                'That link did not return quest JSON.'
            )
        );

        fireEvent.change(urlInput, { target: { value: 'https://x/network' } });
        fireEvent.click(screen.getByRole('button', { name: 'Load' }));
        await waitFor(() =>
            expect(screen.getByRole('alert')).toHaveTextContent(
                'Could not load that URL. Check the link or paste the quest JSON below.'
            )
        );
        error.mockRestore();
    });

    it('traps focus inside the modal and returns focus to the opener on unmount', async () => {
        const opener = document.createElement('button');
        opener.textContent = 'Import';
        document.body.appendChild(opener);
        opener.focus();
        const { unmount } = renderModal();
        const urlInput = screen.getByLabelText('Quest URL');
        const closeIcon = screen.getByRole('button', { name: 'Close import dialog' });
        const submit = screen.getByRole('button', { name: 'Add to shelf' });
        await waitFor(() => expect(urlInput).toHaveFocus());

        submit.focus();
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(closeIcon).toHaveFocus();

        closeIcon.focus();
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(submit).toHaveFocus();

        unmount();
        expect(opener).toHaveFocus();
        opener.remove();
    });
});

describe('ImportQuestModal quest packs (issue #115)', () => {
    const packRaw = {
        format: 'questcraft-quest-pack',
        version: 1,
        metadata: { name: 'Classroom Unit', description: 'Three lessons', language: 'en' },
        quests: [validQuestRaw],
    };

    it('imports a quest pack and shows the added/skipped/failed summary', async () => {
        const onImportPack = vi.fn(() => ({
            packName: 'Classroom Unit',
            added: 2,
            skipped: 1,
            failed: 1,
            addedNames: ['Imported Quest', 'Second Quest'],
            skippedNames: ['Duplicate Quest'],
        }));
        const { onClose, onImported, rerender } = renderModal({ onImportPack });
        fireEvent.change(screen.getByLabelText('Quest JSON'), {
            target: { value: JSON.stringify(packRaw) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));

        expect(onImportPack).toHaveBeenCalledTimes(1);
        expect(onImportPack).toHaveBeenCalledWith(packRaw);
        expect(onImported).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        const summary = await screen.findByRole('status');
        expect(summary).toHaveAttribute('data-import-summary', 'true');
        expect(summary).toHaveTextContent('Pack import summary');
        expect(summary).toHaveTextContent('Classroom Unit');
        expect(summary).toHaveTextContent('2 added');
        expect(summary).toHaveTextContent('1 skipped (duplicate)');
        expect(summary).toHaveTextContent('1 failed');
        expect(summary).toHaveTextContent('Skipped duplicates: Duplicate Quest');
        expect(summary).toHaveTextContent('1 invalid quest entries were skipped.');
        expect(screen.queryByLabelText('Quest JSON')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('shows a localized error for unsupported pack versions', () => {
        const onImportPack = vi.fn(() => {
            throw new QuestPackError('unsupportedVersion');
        });
        renderModal({ onImportPack });
        fireEvent.change(screen.getByLabelText('Quest JSON'), {
            target: { value: JSON.stringify({ ...packRaw, version: 2 }) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        expect(screen.getByRole('alert')).toHaveTextContent(
            'This quest pack version is not supported. Only version 1 packs can be imported.'
        );
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.getByLabelText('Quest JSON')).toBeInTheDocument();
    });

    it('keeps the pack summary visible when the parent re-renders with a new onClose', async () => {
        const onImportPack = vi.fn(() => ({
            packName: 'Classroom Unit',
            added: 1,
            skipped: 0,
            failed: 0,
            addedNames: ['Imported Quest'],
            skippedNames: [],
        }));
        const { onClose, onImported, rerender } = renderModal({ onImportPack });
        fireEvent.change(screen.getByLabelText('Quest JSON'), {
            target: { value: JSON.stringify(packRaw) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        expect(await screen.findByRole('status')).toHaveTextContent('Classroom Unit');

        rerender(
            <LanguageProvider>
                <ImportQuestModal
                    open={true}
                    onClose={() => {}}
                    onImported={onImported}
                    onImportPack={onImportPack}
                />
            </LanguageProvider>
        );
        expect(screen.getByRole('status')).toHaveTextContent('Classroom Unit');
        expect(onClose).not.toHaveBeenCalled();
    });

    it('rejects pack-shaped JSON when pack import is unavailable', () => {
        renderModal();
        fireEvent.change(screen.getByLabelText('Quest JSON'), {
            target: { value: JSON.stringify(packRaw) },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }));
        expect(screen.getByRole('alert')).toHaveTextContent(
            'That file is not a valid QuestCraft quest pack.'
        );
    });
});
