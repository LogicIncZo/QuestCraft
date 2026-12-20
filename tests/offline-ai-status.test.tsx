import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AiDrawer from '../components/AiDrawer';
import SettingsScreen from '../components/SettingsScreen';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';
import { aiConnectivityService } from '../services/aiConnectivityService';
import { settingsService, defaultSettings } from '../services/settingsService';
import type { QuestConfig } from '../types';

vi.mock('../services/aiService', () => ({
    chatManager: {
        initialize: vi.fn(),
        sendMessageStream: vi.fn(async function* () {}),
    },
    loadPrompt: vi.fn(async () => 'system instruction'),
    testConnection: vi.fn(async () => {}),
}));

const baseQuest = {
    id: 'q1',
    name: { en: 'Test Quest' },
    description: { en: 'A quest' },
    board: { size: 8, locations: [] },
    resources: [],
} as unknown as QuestConfig;

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    settingsService.saveSettings({ ...defaultSettings });
    aiConnectivityService.setConnected(false);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            return { ok: true, text: async () => '' } as Response;
        })
    );
});

describe('offline AI status (issue #13)', () => {
    it('drawer uses offline copy, pill and activity styling', () => {
        render(
            <LanguageProvider>
                <AiDrawer
                    open={true}
                    onClose={() => {}}
                    page="game"
                    questConfig={baseQuest}
                    draftQuest={null}
                    onApplyQuestUpdate={() => {}}
                    onOpenSettings={() => {}}
                />
            </LanguageProvider>
        );

        expect(
            screen.getAllByText('Free tier · offline · cannot reach the gateway').length
        ).toBeGreaterThan(0);
        const offlinePill = document.querySelector('.ai-drawer .status-pill');
        expect(offlinePill).toHaveClass('offline');
        expect(offlinePill).toHaveTextContent('Offline');
        expect(offlinePill?.querySelector('.status-dot')).toHaveClass('offline');
        expect(screen.getByText('AI offline')).toBeInTheDocument();
        expect(document.querySelector('.ai-drawer .activity-dot')).toHaveClass('offline');
    });

    it('settings uses offline pill styling when disconnected', () => {
        render(
            <LanguageProvider>
                <ConfirmDialogProvider>
                    <SettingsScreen
                        customQuests={[]}
                        defaultQuests={[]}
                        onDeleteQuest={() => {}}
                        onEditQuest={() => {}}
                        onNavigateHome={() => {}}
                        onToast={() => {}}
                        isMakerModeEnabled={false}
                    />
                </ConfirmDialogProvider>
            </LanguageProvider>
        );

        const pill = document.querySelector('#settings-ai .status-pill');
        expect(pill).toHaveClass('offline');
        expect(pill).toHaveTextContent('Offline');
        expect(pill?.querySelector('.status-dot')).toHaveClass('offline');
    });

    it('drawer is a modal dialog that traps focus and restores it to the trigger', async () => {
        const Harness: React.FC = () => {
            const [open, setOpen] = React.useState(false);
            return (
                <>
                    <button type="button" onClick={() => setOpen(true)}>
                        Open AI
                    </button>
                    <AiDrawer
                        open={open}
                        onClose={() => setOpen(false)}
                        page="game"
                        questConfig={baseQuest}
                        draftQuest={null}
                        onApplyQuestUpdate={() => {}}
                        onOpenSettings={() => {}}
                    />
                </>
            );
        };
        render(
            <LanguageProvider>
                <Harness />
            </LanguageProvider>
        );
        const trigger = screen.getByRole('button', { name: 'Open AI' });
        trigger.focus();
        fireEvent.click(trigger);

        const dialog = screen.getByRole('dialog', { name: 'AI at the table' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        const close = screen.getByRole('button', { name: 'Close AI panel' });
        const last = screen.getByRole('button', { name: /Change model/i });
        await waitFor(() => expect(close).toHaveFocus());

        last.focus();
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(close).toHaveFocus();
        close.focus();
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(last).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(trigger).toHaveFocus());
    });
});
