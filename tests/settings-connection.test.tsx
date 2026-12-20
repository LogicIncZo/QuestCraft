import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SettingsScreen from '../components/SettingsScreen';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';
import { settingsService, defaultSettings } from '../services/settingsService';
import { testConnection } from '../services/aiService';

vi.mock('../services/aiService', () => ({
    testConnection: vi.fn(),
}));

const renderSettings = () =>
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

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    settingsService.saveSettings({ ...defaultSettings });
    settingsService.saveSessionApiKey('local-key');
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            return { ok: true, text: async () => '' } as Response;
        })
    );
    (testConnection as ReturnType<typeof vi.fn>).mockReset();
});

describe('connection test wording (issue #17)', () => {
    it('reports reasoning-only replies accurately while staying connected', async () => {
        (testConnection as ReturnType<typeof vi.fn>).mockResolvedValue({
            reasoningOnly: true,
        });
        renderSettings();
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
        await waitFor(() => {
            expect(screen.getByText(/reasoning tokens only/i)).toBeInTheDocument();
        });
        expect(screen.getByText(/Reachable/)).toBeInTheDocument();
    });

    it('reports a normal 1-token reply', async () => {
        (testConnection as ReturnType<typeof vi.fn>).mockResolvedValue({
            reasoningOnly: false,
        });
        renderSettings();
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
        await waitFor(() => {
            expect(screen.getByText(/Connected · 1-token reply/)).toBeInTheDocument();
        });
    });
});
