import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import SettingsScreen from '../components/SettingsScreen';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';
import {
    defaultSettings,
    settingsService,
    SESSION_API_KEY_STORAGE_KEY,
} from '../services/settingsService';
import { CUSTOM_QUESTS_STORAGE_KEY, loadCustomQuests } from '../services/customQuestStorage';
import { GAME_SAVES_KEY } from '../services/gameStateService';
import { AUDIT_LOG_STORAGE_KEY, auditLogService } from '../services/auditLogService';
import { BACKUP_FORMAT, BACKUP_VERSION } from '../services/backupService';
import { normalizeQuestConfig } from '../utils/questView';
import type { QuestConfig } from '../types';

vi.mock('../services/aiService', () => ({
    testConnection: vi.fn(async () => ({ reasoningOnly: false })),
}));

const makeQuest = (name: string): QuestConfig =>
    normalizeQuestConfig({
        name: { en: name },
        description: { en: `${name} description` },
        resources: [{ name: { en: 'Trust' }, icon: 'MoneyIcon', initialValue: 5 }],
        board: {
            locations: [
                { name: { en: 'Start' }, description: { en: 'Begin' }, type: 'START' },
                { name: { en: 'Finish' }, description: { en: 'End' }, type: 'PROPERTY' },
            ],
        },
    });

const makeBackup = (data: Record<string, unknown>) => ({
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_VERSION,
    exportedAt: '2026-12-20T12:00:00.000Z',
    data,
});

const jsonFile = (content: unknown, name = 'questcraft-backup.json') =>
    new File([typeof content === 'string' ? content : JSON.stringify(content)], name, {
        type: 'application/json',
    });

const baseProps = {
    customQuests: [] as QuestConfig[],
    defaultQuests: [] as any[],
    onDeleteQuest: vi.fn(),
    onEditQuest: vi.fn(),
    onNavigateHome: vi.fn(),
    onToast: vi.fn(),
    isMakerModeEnabled: false,
    onDataRestored: vi.fn(),
};

const renderSettings = (overrides: Partial<typeof baseProps> = {}) =>
    render(
        <LanguageProvider>
            <ConfirmDialogProvider>
                <SettingsScreen {...baseProps} {...overrides} />
            </ConfirmDialogProvider>
        </LanguageProvider>
    );

const chooseBackupFile = (file: File) => {
    const input = document.getElementById('backup-file-input') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    window.history.replaceState(null, '', '#');
    Element.prototype.scrollIntoView = vi.fn();
    settingsService.saveSettings(defaultSettings);
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            throw new Error(`Unhandled fetch in test: ${url}`);
        })
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('SettingsScreen backup and restore (issue #118)', () => {
    it('exports a versioned backup without session keys and includes audit logs only when opted in', () => {
        const onToast = vi.fn();
        settingsService.saveSettings({ ...defaultSettings, language: 'es' });
        sessionStorage.setItem(SESSION_API_KEY_STORAGE_KEY, 'session-secret-key');
        localStorage.setItem(
            CUSTOM_QUESTS_STORAGE_KEY,
            JSON.stringify([makeQuest('Exported Quest')])
        );
        localStorage.setItem(
            AUDIT_LOG_STORAGE_KEY,
            JSON.stringify([
                {
                    id: 'audit-1',
                    timestamp: '2026-12-20T10:00:00.000Z',
                    mode: 'Chat',
                    prompt: 'Prompt text',
                    response: 'Response text',
                },
            ])
        );

        const originalCreate = (URL as any).createObjectURL;
        const originalRevoke = (URL as any).revokeObjectURL;
        Object.defineProperty(URL, 'createObjectURL', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        Object.defineProperty(URL, 'revokeObjectURL', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        const downloads: { name: string; href: string }[] = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
            this: HTMLAnchorElement
        ) {
            downloads.push({ name: this.download, href: this.href });
        });

        try {
            renderSettings({ onToast });

            fireEvent.click(screen.getByRole('button', { name: 'Export backup' }));
            expect(downloads).toHaveLength(1);
            expect(downloads[0].name).toMatch(/^questcraft-backup-\d{4}-\d{2}-\d{2}\.json$/);
            expect(downloads[0].href).toContain('application/json');
            const firstContent = decodeURIComponent(downloads[0].href.split(',')[1]);
            expect(firstContent).not.toContain('session-secret-key');
            expect(firstContent).not.toContain('"auditLogs"');
            const firstBackup = JSON.parse(firstContent);
            expect(firstBackup.format).toBe(BACKUP_FORMAT);
            expect(firstBackup.schemaVersion).toBe(BACKUP_VERSION);
            expect(firstBackup.data.settings.language).toBe('es');
            expect(firstBackup.data.customQuests).toHaveLength(1);
            expect(firstBackup.data.auditLogs).toBeUndefined();
            expect(onToast).toHaveBeenLastCalledWith('Backup downloaded');

            fireEvent.click(
                screen.getByRole('checkbox', {
                    name: 'Include AI audit logs (contains prompts and responses)',
                })
            );
            fireEvent.click(screen.getByRole('button', { name: 'Export backup' }));
            expect(downloads).toHaveLength(2);
            const secondContent = decodeURIComponent(downloads[1].href.split(',')[1]);
            const secondBackup = JSON.parse(secondContent);
            expect(secondBackup.data.auditLogs).toHaveLength(1);
            expect(secondBackup.data.auditLogs[0].id).toBe('audit-1');
            expect(secondContent).not.toContain('session-secret-key');
        } finally {
            Object.defineProperty(URL, 'createObjectURL', {
                value: originalCreate,
                configurable: true,
                writable: true,
            });
            Object.defineProperty(URL, 'revokeObjectURL', {
                value: originalRevoke,
                configurable: true,
                writable: true,
            });
        }
    });

    it('rejects invalid and unsupported backup files without mutating data', async () => {
        const onToast = vi.fn();
        localStorage.setItem(
            CUSTOM_QUESTS_STORAGE_KEY,
            JSON.stringify([makeQuest('Existing Quest')])
        );
        const before = localStorage.getItem(CUSTOM_QUESTS_STORAGE_KEY);

        renderSettings({ onToast });

        chooseBackupFile(jsonFile('{ broken json'));
        await waitFor(() =>
            expect(document.getElementById('backup-error')).toHaveTextContent(
                'That file is not valid JSON.'
            )
        );
        expect(localStorage.getItem(CUSTOM_QUESTS_STORAGE_KEY)).toBe(before);
        expect(document.getElementById('backup-restore-pending')).toBeNull();

        chooseBackupFile(jsonFile({ ...makeBackup({ settings: {} }), schemaVersion: 2 }));
        await waitFor(() =>
            expect(document.getElementById('backup-error')).toHaveTextContent(
                'This backup version is not supported. Only version 1 backups can be restored.'
            )
        );
        expect(localStorage.getItem(CUSTOM_QUESTS_STORAGE_KEY)).toBe(before);

        chooseBackupFile(jsonFile({ format: 'not-questcraft', schemaVersion: 1, data: {} }));
        await waitFor(() =>
            expect(document.getElementById('backup-error')).toHaveTextContent(
                'That file is not a QuestCraft backup. Choose a backup exported from Settings.'
            )
        );
        expect(localStorage.getItem(CUSTOM_QUESTS_STORAGE_KEY)).toBe(before);
        expect(onToast).not.toHaveBeenCalled();
    });

    it('previews a backup and restores it in merge mode with a summary and audit opt-in note', async () => {
        const onToast = vi.fn();
        const onDataRestored = vi.fn();
        localStorage.setItem(
            CUSTOM_QUESTS_STORAGE_KEY,
            JSON.stringify([makeQuest('Existing Quest'), makeQuest('Duplicate Quest')])
        );
        localStorage.setItem(AUDIT_LOG_STORAGE_KEY, JSON.stringify([]));

        renderSettings({ onToast, onDataRestored });

        const backup = makeBackup({
            settings: {
                ai: { providerId: 'gemini', model: 'gemini-2.5-flash' },
                language: 'es',
            },
            customQuests: [makeQuest('Duplicate Quest'), makeQuest('Restored Quest')],
            activeSaves: [
                {
                    questKey: 'restored',
                    updatedAt: 123456,
                    state: { questKey: 'restored', players: [], table: { questKey: 'restored' } },
                },
            ],
            finishedHistory: [
                {
                    id: 'history-1',
                    questKey: 'restored',
                    questName: { en: 'Restored Quest' },
                    winnerName: 'Asha',
                    players: 2,
                    turns: 4,
                    completedAt: 500,
                },
            ],
            stats: {
                totalInputTokens: 10,
                totalOutputTokens: 5,
                totalCost: 0.1,
                timePlayedInSeconds: 12,
            },
            preferences: { onboardingComplete: true, coachMarksDismissed: true },
            auditLogs: [
                {
                    id: 'audit-1',
                    timestamp: '2026-12-20T10:00:00.000Z',
                    mode: 'Chat',
                    prompt: 'Prompt',
                    response: 'Response',
                },
            ],
        });

        chooseBackupFile(jsonFile(backup));
        await waitFor(() =>
            expect(
                screen.getByText(/Backup ready: 2 custom quests, 1 saved games/)
            ).toBeInTheDocument()
        );
        expect(
            screen.getByText(
                /Audit logs in this file will be skipped because "Include AI audit logs" is off./
            )
        ).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: /Merge with existing data/ })).toBeChecked();

        fireEvent.click(document.getElementById('restore-backup-btn') as HTMLButtonElement);
        const dialog = await screen.findByRole('alertdialog');
        expect(
            within(dialog).getByText(/Existing data is kept and backup records are merged/)
        ).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Restore backup' }));

        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Backup restored'));
        await waitFor(() =>
            expect(document.getElementById('backup-restore-summary')).not.toBeNull()
        );
        const summary = document.getElementById('backup-restore-summary') as HTMLElement;
        expect(summary).toHaveTextContent('Restore complete');
        expect(summary).toHaveTextContent('Restored 6 records, skipped 2.');
        expect(summary).toHaveTextContent(/Custom quests 1/);
        expect(summary).toHaveTextContent(/Audit logs 0/);
        expect(onDataRestored).toHaveBeenCalledTimes(1);

        expect(loadCustomQuests().map((quest) => quest.name.en)).toEqual([
            'Existing Quest',
            'Duplicate Quest',
            'Restored Quest',
        ]);
        expect(localStorage.getItem(GAME_SAVES_KEY)).toContain('restored');
        expect(auditLogService.getLogs()).toEqual([]);
        expect(settingsService.getSettings().language).toBe('es');
        expect(localStorage.getItem('questcraft-onboarding-complete')).toBe('true');
        expect(document.getElementById('backup-restore-pending')).toBeNull();
    });

    it('requires confirmation for replace mode and replaces existing sections', async () => {
        const onToast = vi.fn();
        localStorage.setItem(CUSTOM_QUESTS_STORAGE_KEY, JSON.stringify([makeQuest('Old Quest')]));

        renderSettings({ onToast });

        chooseBackupFile(
            jsonFile(
                makeBackup({
                    customQuests: [makeQuest('Replacement Quest')],
                    stats: {
                        totalInputTokens: 55,
                        totalOutputTokens: 11,
                        totalCost: 0.2,
                        timePlayedInSeconds: 9,
                    },
                })
            )
        );
        await waitFor(() =>
            expect(document.getElementById('backup-restore-pending')).not.toBeNull()
        );
        fireEvent.click(screen.getByRole('radio', { name: /Replace existing data/ }));
        fireEvent.click(document.getElementById('restore-backup-btn') as HTMLButtonElement);

        const firstDialog = await screen.findByRole('alertdialog');
        expect(within(firstDialog).getByText(/cannot be undone/i)).toBeInTheDocument();
        fireEvent.click(within(firstDialog).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        expect(loadCustomQuests().map((quest) => quest.name.en)).toEqual(['Old Quest']);

        fireEvent.click(document.getElementById('restore-backup-btn') as HTMLButtonElement);
        const secondDialog = await screen.findByRole('alertdialog');
        fireEvent.click(within(secondDialog).getByRole('button', { name: 'Restore backup' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Backup restored'));
        expect(loadCustomQuests().map((quest) => quest.name.en)).toEqual(['Replacement Quest']);
    });

    it('surfaces quota failures safely and keeps existing data intact', async () => {
        const onToast = vi.fn();
        localStorage.setItem(
            CUSTOM_QUESTS_STORAGE_KEY,
            JSON.stringify([makeQuest('Keep Existing')])
        );
        const before = localStorage.getItem(CUSTOM_QUESTS_STORAGE_KEY);

        renderSettings({ onToast });

        chooseBackupFile(jsonFile(makeBackup({ customQuests: [makeQuest('Would Replace')] })));
        await waitFor(() =>
            expect(document.getElementById('backup-restore-pending')).not.toBeNull()
        );
        fireEvent.click(screen.getByRole('radio', { name: /Replace existing data/ }));

        const originalSetItem = Storage.prototype.setItem;
        let thrown = false;
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
            this: Storage,
            key: string,
            value: string
        ) {
            if (!thrown && key === CUSTOM_QUESTS_STORAGE_KEY) {
                thrown = true;
                const error: any = new Error('quota');
                error.name = 'QuotaExceededError';
                error.code = 22;
                throw error;
            }
            return originalSetItem.call(this, key, value);
        });

        fireEvent.click(document.getElementById('restore-backup-btn') as HTMLButtonElement);
        const dialog = await screen.findByRole('alertdialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Restore backup' }));

        await waitFor(() =>
            expect(
                screen.getByText(
                    'Browser storage is full or unavailable. Your existing data was kept.'
                )
            ).toBeInTheDocument()
        );
        expect(localStorage.getItem(CUSTOM_QUESTS_STORAGE_KEY)).toBe(before);
        expect(onToast).toHaveBeenCalledWith(
            'Browser storage is full or unavailable. Your existing data was kept.'
        );
        expect(document.getElementById('backup-restore-summary')).toBeNull();
        expect(document.getElementById('backup-restore-pending')).not.toBeNull();
    });
});
