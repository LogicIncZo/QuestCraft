import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { useState } from 'react';
import QuestMakerWizard from '../components/QuestMakerWizard';
import { LanguageProvider } from '../services/i18n';
import {
    MAKER_DRAFT_STORAGE_KEY,
    MAKER_DRAFT_VERSION,
    clearMakerDraft,
    hasMakerDraft,
    loadMakerDraft,
    saveMakerDraft,
} from '../services/makerDraftStorage';
import { LARGE_RECORD_KEYS } from '../services/persistenceAdapter';
import { createQuestFromTemplate } from '../utils/questTemplates';
import type { QuestConfig } from '../types';

const makeDraft = (): QuestConfig => createQuestFromTemplate('educational-starter', 'en');

const makeRecord = () => {
    const draft = makeDraft();
    return {
        draft,
        tab: 'Resources' as const,
        step: 'studio' as const,
        brief: {
            idea: 'Teach students about sharing sources',
            ageGroup: '11-13',
            numLocations: 16,
            numScenarios: 2,
            positivity: 0.65,
            groundingInReality: true,
            supportedLanguages: ['en', 'es'] as ('en' | 'es')[],
        },
    };
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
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

interface HarnessProps {
    initialDraft?: QuestConfig | null;
    initialRestore?: ReturnType<typeof loadMakerDraft>;
    onDraftUpdate?: (draft: QuestConfig | null) => void;
    onLoadQuest?: (config: QuestConfig) => void;
    onSaveDraft?: (config: QuestConfig) => boolean;
    onToast?: (message: string) => void;
}

const Harness = ({
    initialDraft = null,
    initialRestore = null,
    onDraftUpdate,
    onLoadQuest = () => {},
    onSaveDraft,
    onToast = () => {},
}: HarnessProps) => {
    const [draft, setDraft] = useState<QuestConfig | null>(initialDraft);
    return (
        <QuestMakerWizard
            draftQuest={draft}
            initialRestore={initialRestore}
            onDraftUpdate={(next) => {
                onDraftUpdate?.(next);
                setDraft(next);
            }}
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

describe('maker draft storage (issue #110)', () => {
    it('round-trips a versioned draft record with tab, step and brief metadata', () => {
        const input = makeRecord();
        expect(saveMakerDraft(input)).toBe(true);
        const raw = JSON.parse(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY) || '{}');
        expect(raw.version).toBe(MAKER_DRAFT_VERSION);
        expect(raw.tab).toBe('Resources');
        expect(typeof raw.savedAt).toBe('number');

        const loaded = loadMakerDraft();
        expect(loaded).toMatchObject({
            version: MAKER_DRAFT_VERSION,
            tab: 'Resources',
            step: 'studio',
            brief: input.brief,
        });
        expect(loaded?.draft.name.en).toBe('Classroom starter');
        expect(hasMakerDraft()).toBe(true);

        clearMakerDraft();
        expect(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY)).toBeNull();
        expect(loadMakerDraft()).toBeNull();
        expect(hasMakerDraft()).toBe(false);
    });

    it('ignores malformed and legacy draft records without throwing', () => {
        localStorage.setItem(MAKER_DRAFT_STORAGE_KEY, '{broken json');
        expect(loadMakerDraft()).toBeNull();

        localStorage.setItem(
            MAKER_DRAFT_STORAGE_KEY,
            JSON.stringify(makeDraft())
        );
        expect(loadMakerDraft()).toBeNull();

        localStorage.setItem(
            MAKER_DRAFT_STORAGE_KEY,
            JSON.stringify({ ...makeRecord(), version: 99 })
        );
        expect(loadMakerDraft()).toBeNull();

        localStorage.setItem(
            MAKER_DRAFT_STORAGE_KEY,
            JSON.stringify({ ...makeRecord(), tab: 'Unknown' })
        );
        expect(loadMakerDraft()).toBeNull();

        localStorage.setItem(
            MAKER_DRAFT_STORAGE_KEY,
            JSON.stringify({ ...makeRecord(), draft: { name: { en: 'Broken' } } })
        );
        expect(loadMakerDraft()).toBeNull();

        localStorage.setItem(MAKER_DRAFT_STORAGE_KEY, 'null');
        expect(loadMakerDraft()).toBeNull();
    });

    it('includes the draft key in large-record reset cleanup', () => {
        expect(LARGE_RECORD_KEYS).toContain(MAKER_DRAFT_STORAGE_KEY);
    });

    it('autosaves edits after a debounce with the active tab and step', async () => {
        const onToast = vi.fn();
        renderWizard({ initialDraft: makeDraft(), onToast });

        await new Promise((resolve) => setTimeout(resolve, 120));
        expect(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY)).toBeNull();

        fireEvent.click(screen.getByRole('tab', { name: 'Resources' }));
        const nameInput = screen.getByLabelText('Resource 1 name');
        fireEvent.change(nameInput, { target: { value: 'Insight' } });

        await waitFor(() => expect(loadMakerDraft()).not.toBeNull(), { timeout: 1500 });
        const saved = loadMakerDraft()!;
        expect(saved.tab).toBe('Resources');
        expect(saved.step).toBe('studio');
        expect(saved.draft.resources[0].name.en).toBe('Insight');

        const firstSavedAt = saved.savedAt;
        fireEvent.change(nameInput, { target: { value: 'Wisdom' } });
        expect(loadMakerDraft()!.draft.resources[0].name.en).toBe('Insight');
        await waitFor(
            () => expect(loadMakerDraft()!.draft.resources[0].name.en).toBe('Wisdom'),
            { timeout: 1500 }
        );
        expect(loadMakerDraft()!.savedAt).toBeGreaterThanOrEqual(firstSavedAt);
    });

    it('restores a saved draft in the same tab with a notice and keep-editing action', async () => {
        saveMakerDraft(makeRecord());
        const record = loadMakerDraft();
        renderWizard({ initialDraft: record!.draft, initialRestore: record });

        const notice = screen.getByRole('region', { name: 'Draft restored' });
        expect(notice).toHaveTextContent('Draft restored');
        expect(screen.getByRole('button', { name: 'Discard draft' })).toBeInTheDocument();
        expect(notice.querySelector('[data-action="start-new-brief"]')).toBeTruthy();
        expect(screen.getByRole('tab', { name: 'Resources' })).toHaveAttribute(
            'aria-selected',
            'true'
        );
        expect(screen.getByRole('heading', { name: 'Resources' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
        expect(screen.queryByRole('region', { name: 'Draft restored' })).toBeNull();
        expect(screen.getByRole('tab', { name: 'Resources' })).toHaveAttribute(
            'aria-selected',
            'true'
        );
    });

    it('restores the brief step and its fields, and Discard draft clears the autosave', async () => {
        saveMakerDraft({ ...makeRecord(), step: 'brief' });
        const record = loadMakerDraft();
        const onDraftUpdate = vi.fn();
        renderWizard({ initialDraft: record!.draft, initialRestore: record, onDraftUpdate });

        expect(screen.getByRole('heading', { name: 'What should the table teach?' })).toBeInTheDocument();
        expect(screen.getByLabelText('Quest idea')).toHaveValue(
            'Teach students about sharing sources'
        );
        expect(screen.getByRole('region', { name: 'Draft restored' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }));
        expect(onDraftUpdate).toHaveBeenCalledWith(null);
        expect(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY)).toBeNull();
        expect(screen.queryByRole('region', { name: 'Draft restored' })).toBeNull();
        expect(screen.getByRole('heading', { name: 'What should the table teach?' })).toBeInTheDocument();
        expect(screen.getByLabelText('Quest idea')).toHaveValue(
            'Teach students about sharing sources'
        );
    });

    it('clears autosave and brief fields when starting a new brief from a restored draft', async () => {
        saveMakerDraft(makeRecord());
        const record = loadMakerDraft();
        const onDraftUpdate = vi.fn();
        renderWizard({ initialDraft: record!.draft, initialRestore: record, onDraftUpdate });

        fireEvent.click(
            document.querySelector('[data-action="start-new-brief"]') as HTMLButtonElement
        );
        expect(onDraftUpdate).toHaveBeenCalledWith(null);
        expect(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY)).toBeNull();
        expect(screen.getByLabelText('Quest idea')).toHaveValue('');
    });

    it('clears the draft marker after an explicit save', async () => {
        const onSaveDraft = vi.fn(() => true);
        const onToast = vi.fn();
        renderWizard({ initialDraft: makeDraft(), onSaveDraft, onToast });

        await waitFor(() => expect(loadMakerDraft()).not.toBeNull(), { timeout: 1500 });
        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
        expect(onSaveDraft).toHaveBeenCalledTimes(1);
        expect(onToast).toHaveBeenCalledWith('Draft saved to your shelf');
        expect(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY)).toBeNull();

        // A failed save keeps the draft recoverable in autosave.
        cleanup();
        localStorage.clear();
        const failingSave = vi.fn(() => false);
        renderWizard({ initialDraft: makeDraft(), onSaveDraft: failingSave, onToast });
        await waitFor(() => expect(loadMakerDraft()).not.toBeNull(), { timeout: 1500 });
        fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
        expect(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY)).not.toBeNull();
    });

    it('clears the draft marker after a playtest handoff', async () => {
        const onLoadQuest = vi.fn();
        renderWizard({ initialDraft: makeDraft(), onLoadQuest });

        await waitFor(() => expect(loadMakerDraft()).not.toBeNull(), { timeout: 1500 });
        fireEvent.click(screen.getByRole('button', { name: 'Playtest' }));
        expect(onLoadQuest).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem(MAKER_DRAFT_STORAGE_KEY)).toBeNull();
    });

    it('does not block opening Quest Maker when only a malformed record exists', () => {
        localStorage.setItem(MAKER_DRAFT_STORAGE_KEY, '{"version":1,"draft":"oops"}');
        const record = loadMakerDraft();
        expect(record).toBeNull();
        renderWizard({ initialDraft: record?.draft ?? null, initialRestore: record });
        expect(
            screen.getByRole('heading', { name: 'What should the table teach?' })
        ).toBeInTheDocument();
        expect(screen.queryByRole('region', { name: 'Draft restored' })).toBeNull();
    });
});
