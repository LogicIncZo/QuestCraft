import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { useState } from 'react';
import QuestMakerWizard from '../components/QuestMakerWizard';
import { LanguageProvider } from '../services/i18n';
import { settingsService } from '../services/settingsService';
import { createQuestFromTemplate } from '../utils/questTemplates';
import esLocale from '../public/locales/es.json';
import type { QuestConfig } from '../types';

const validQuest = () => createQuestFromTemplate('educational-starter', 'en');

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
    onLoadQuest,
    onToast,
}: {
    initialDraft: QuestConfig;
    onDraftUpdate?: (config: QuestConfig) => void;
    onLoadQuest?: (config: QuestConfig) => void;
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
            onLoadQuest={onLoadQuest || (() => {})}
            onSaveDraft={() => true}
            onToast={onToast}
        />
    );
};

const renderWizard = (
    initialDraft: QuestConfig,
    callbacks: {
        onDraftUpdate?: (config: QuestConfig) => void;
        onLoadQuest?: (config: QuestConfig) => void;
        onToast?: (message: string) => void;
    } = {}
) =>
    render(
        <LanguageProvider>
            <Harness initialDraft={initialDraft} {...callbacks} />
        </LanguageProvider>
    );

const makeInvalidQuest = (): QuestConfig => {
    const quest = validQuest();
    quest.board.locations[2] = {
        ...quest.board.locations[2],
        name: { ...quest.board.locations[1].name },
    };
    quest.resources.push({
        ...quest.resources[0],
        name: { ...quest.resources[0].name },
    });
    quest.chanceCards[0].resourceChanges.push({ name: 'Ghost', value: 1 });
    return quest;
};

describe('Quest Maker preflight panel (issue #109)', () => {
    it('renders blocking errors, counts, per-item messages and jump links', () => {
        const onLoadQuest = vi.fn();
        const onToast = vi.fn();
        renderWizard(makeInvalidQuest(), { onLoadQuest, onToast });

        const panel = screen.getByRole('region', { name: 'Preflight' });
        expect(panel).toHaveAttribute('data-preflight-status', 'blocked');
        expect(panel.querySelector('[data-preflight-error-count]')).toHaveTextContent('3 errors');
        expect(panel.querySelector('[data-preflight-warning-count]')).toHaveTextContent(
            '0 warnings'
        );
        expect(screen.getByText(/3 blocking error\(s\) must be fixed/)).toBeInTheDocument();
        expect(screen.getByText(/Two spaces are named/)).toBeInTheDocument();
        expect(screen.getByText(/Another resource is already named/)).toBeInTheDocument();
        expect(screen.getByText(/Unknown resource “Ghost”/)).toBeInTheDocument();

        const playtest = screen.getByRole('button', { name: 'Playtest' });
        const continuePlaytest = screen.getByRole('button', { name: /Continue to Playtest/i });
        const copy = screen.getByRole('button', { name: 'Copy JSON' });
        const download = screen.getByRole('button', { name: 'Download JSON' });
        expect(playtest).toBeDisabled();
        expect(continuePlaytest).toBeDisabled();
        expect(copy).toBeDisabled();
        expect(download).toBeDisabled();
        expect(
            screen.getByText('Resolve 3 blocking error(s) before playtesting or sharing.')
        ).toBeInTheDocument();

        fireEvent.click(playtest);
        fireEvent.click(copy);
        fireEvent.click(download);
        expect(onLoadQuest).not.toHaveBeenCalled();
        expect(onToast).not.toHaveBeenCalled();

        const jumpToResources = panel.querySelector(
            '[data-jump-to="Resources"]'
        ) as HTMLButtonElement;
        fireEvent.click(jumpToResources);
        expect(screen.getByRole('tab', { name: 'Resources' })).toHaveAttribute(
            'aria-selected',
            'true'
        );
        expect(screen.getByRole('heading', { name: 'Resources' })).toBeInTheDocument();
    });

    it('blocks JSON view copy and download while errors exist', () => {
        renderWizard(makeInvalidQuest());
        fireEvent.click(document.getElementById('jsonToggle') as HTMLButtonElement);
        expect(document.getElementById('jsonPanel')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Copy JSON' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Download JSON' })).toBeDisabled();
    });

    it('keeps warnings shareable and allows playtest and share actions', async () => {
        const quest = validQuest();
        delete quest.metadata;
        quest.board.locations[1].description = { en: '' };
        const onToast = vi.fn();
        const onLoadQuest = vi.fn();
        renderWizard(quest, { onToast, onLoadQuest });

        const panel = screen.getByRole('region', { name: 'Preflight' });
        expect(panel).toHaveAttribute('data-preflight-status', 'warnings');
        expect(panel.querySelector('[data-preflight-error-count]')).toHaveTextContent('0 errors');
        expect(panel.querySelector('[data-preflight-warning-count]')).toHaveTextContent(
            '4 warnings'
        );
        expect(screen.getByText(/Space 2 .* has no description yet/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Playtest' })).toBeEnabled();
        expect(screen.getByRole('button', { name: /Continue to Playtest/i })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Copy JSON' })).toBeEnabled();

        fireEvent.click(screen.getByRole('button', { name: 'Playtest' }));
        fireEvent.click(screen.getByRole('button', { name: /Continue to Playtest/i }));
        expect(onLoadQuest).toHaveBeenCalledTimes(2);

        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Quest JSON copied'));
        expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Classroom starter'));

        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: 'Download JSON' }));
        expect(clickSpy).toHaveBeenCalled();
    });

    it('shows a clean preflight for a valid template and keeps share actions working', async () => {
        const onToast = vi.fn();
        const onLoadQuest = vi.fn();
        renderWizard(validQuest(), { onToast, onLoadQuest });

        const panel = screen.getByRole('region', { name: 'Preflight' });
        expect(panel).toHaveAttribute('data-preflight-status', 'clean');
        expect(panel.querySelector('[data-preflight-error-count]')).toHaveTextContent('0 errors');
        expect(panel.querySelector('[data-preflight-warning-count]')).toHaveTextContent(
            '0 warnings'
        );
        expect(panel.querySelectorAll('.preflight-item')).toHaveLength(0);
        expect(screen.getByText(/Ready to playtest and share/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Continue to Playtest/i })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Copy JSON' })).toBeEnabled();

        fireEvent.click(screen.getByRole('button', { name: /Continue to Playtest/i }));
        expect(onLoadQuest).toHaveBeenCalledTimes(1);
        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Quest JSON copied'));
    });

    it('updates preflight live as the draft changes', () => {
        renderWizard(validQuest());
        const playtest = () => screen.getByRole('button', { name: 'Playtest' });
        expect(playtest()).toBeEnabled();
        const original = (screen.getByLabelText('Space 2 name') as HTMLInputElement).value;
        fireEvent.change(screen.getByLabelText('Space 3 name'), {
            target: { value: original },
        });
        expect(screen.getByRole('region', { name: 'Preflight' })).toHaveAttribute(
            'data-preflight-status',
            'blocked'
        );
        expect(playtest()).toBeDisabled();

        fireEvent.change(screen.getByLabelText('Space 3 name'), {
            target: { value: 'Quiz Time' },
        });
        expect(screen.getByRole('region', { name: 'Preflight' })).toHaveAttribute(
            'data-preflight-status',
            'clean'
        );
        expect(playtest()).toBeEnabled();
    });

    it('localizes preflight headings and messages in Spanish', async () => {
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
        renderWizard(makeInvalidQuest());
        const region = await screen.findByRole('region', { name: 'Comprobación previa' });
        expect(region).toBeInTheDocument();
        expect(region).toHaveTextContent(/3 error\(es\) bloqueante\(s\)/);
        expect(screen.getByText(/Dos casillas se llaman/)).toBeInTheDocument();
        expect(
            within(region).getByRole('button', { name: 'Ir a la sección Tablero' })
        ).toBeInTheDocument();
    });
});
