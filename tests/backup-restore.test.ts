import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    BACKUP_FORMAT,
    BACKUP_VERSION,
    BackupError,
    backupErrorKey,
    backupFilename,
    createBackup,
    parseBackup,
    parseBackupText,
    restoreBackup,
    serializeBackup,
    type BackupFile,
} from '../services/backupService';
import { CUSTOM_QUESTS_STORAGE_KEY, loadCustomQuests } from '../services/customQuestStorage';
import {
    GAME_HISTORY_KEY,
    GAME_SAVES_KEY,
    GAME_STATE_KEY,
    gameStateService,
    type FinishedGameRecord,
    type SavedGameRecord,
} from '../services/gameStateService';
import {
    APP_SETTINGS_STORAGE_KEY,
    SESSION_API_KEY_STORAGE_KEY,
    defaultSettings,
    settingsService,
} from '../services/settingsService';
import { STATS_STORAGE_KEY, statsService } from '../services/statsService';
import { AUDIT_LOG_STORAGE_KEY, auditLogService } from '../services/auditLogService';
import { ONBOARDING_STORAGE_KEY } from '../services/onboardingService';
import { COACH_MARKS_STORAGE_KEY } from '../services/helpService';
import { normalizeQuestConfig } from '../utils/questView';
import type { AIAuditLog, AppStats, GameState, QuestConfig } from '../types';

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

const makeSave = (questKey: string, updatedAt: number): SavedGameRecord => ({
    questKey,
    updatedAt,
    state: {
        questKey,
        players: [],
        currentPlayerIndex: 0,
        gamePhase: 'ROLL',
    } as unknown as GameState,
});

const makeHistory = (
    id: string,
    questKey: string,
    completedAt: number,
    turns = 3
): FinishedGameRecord => ({
    id,
    questKey,
    questName: { en: questKey },
    winnerName: 'Asha',
    players: 2,
    turns,
    completedAt,
});

const makeLog = (id: string, extra: Record<string, unknown> = {}): AIAuditLog =>
    ({
        id,
        timestamp: '2026-12-20T10:00:00.000Z',
        mode: 'Chat',
        prompt: `prompt for ${id}`,
        response: `response for ${id}`,
        ...extra,
    }) as AIAuditLog;

const makeStats = (overrides: Partial<AppStats> = {}): AppStats => ({
    totalInputTokens: 100,
    totalOutputTokens: 20,
    totalCost: 0.5,
    timePlayedInSeconds: 30,
    webSearchRequests: 1,
    webSearchResults: 2,
    webSearchFailures: 0,
    ...overrides,
});

const seedStorage = (options: {
    quests?: QuestConfig[];
    saves?: SavedGameRecord[];
    history?: FinishedGameRecord[];
    stats?: AppStats;
    auditLogs?: AIAuditLog[];
    onboarding?: boolean;
    coach?: boolean;
}) => {
    localStorage.setItem(CUSTOM_QUESTS_STORAGE_KEY, JSON.stringify(options.quests || []));
    localStorage.setItem(
        GAME_SAVES_KEY,
        JSON.stringify({ schemaVersion: 1, data: options.saves || [] })
    );
    if (options.saves?.length) {
        localStorage.setItem(
            GAME_STATE_KEY,
            JSON.stringify({ schemaVersion: 1, data: options.saves[0].state })
        );
    } else {
        localStorage.removeItem(GAME_STATE_KEY);
    }
    localStorage.setItem(
        GAME_HISTORY_KEY,
        JSON.stringify({ schemaVersion: 1, data: options.history || [] })
    );
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(options.stats || makeStats()));
    if (options.auditLogs) {
        localStorage.setItem(AUDIT_LOG_STORAGE_KEY, JSON.stringify(options.auditLogs));
    } else {
        localStorage.removeItem(AUDIT_LOG_STORAGE_KEY);
    }
    if (options.onboarding) localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    else localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    if (options.coach) localStorage.setItem(COACH_MARKS_STORAGE_KEY, 'true');
    else localStorage.removeItem(COACH_MARKS_STORAGE_KEY);
};

const makeBackup = (data: BackupFile['data'], overrides: Partial<BackupFile> = {}): BackupFile => ({
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_VERSION,
    exportedAt: '2026-12-20T12:00:00.000Z',
    data,
    ...overrides,
});

const expectBackupError = (fn: () => unknown, code: string) => {
    try {
        fn();
        throw new Error('expected BackupError');
    } catch (error) {
        expect(error).toBeInstanceOf(BackupError);
        expect((error as BackupError).code).toBe(code);
    }
};

const trackedKeys = [
    APP_SETTINGS_STORAGE_KEY,
    CUSTOM_QUESTS_STORAGE_KEY,
    GAME_STATE_KEY,
    GAME_SAVES_KEY,
    GAME_HISTORY_KEY,
    STATS_STORAGE_KEY,
    ONBOARDING_STORAGE_KEY,
    COACH_MARKS_STORAGE_KEY,
    AUDIT_LOG_STORAGE_KEY,
];

const snapshotLocal = () =>
    Object.fromEntries(trackedKeys.map((key) => [key, localStorage.getItem(key)]));

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    settingsService.saveSettings(defaultSettings);
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('backup export (issue #118)', () => {
    it('creates a versioned backup with core data and excludes session keys and audit logs by default', () => {
        settingsService.saveSettings({
            ai: {
                providerId: 'openai',
                model: 'gpt-4o',
                baseUrl: 'https://api.openai.com/v1',
                aiRequestDelayMs: 250,
            },
            language: 'es',
        });
        sessionStorage.setItem(SESSION_API_KEY_STORAGE_KEY, 'super-secret-session-key');
        seedStorage({
            quests: [makeQuest('Backup Quest')],
            saves: [makeSave('backup-quest', 123456)],
            history: [makeHistory('h1', 'backup-quest', 555)],
            stats: makeStats(),
            auditLogs: [makeLog('log-1', { apiKey: 'leak-me' })],
            onboarding: true,
            coach: true,
        });

        const backup = createBackup();
        expect(backup.format).toBe('questcraft-backup');
        expect(backup.schemaVersion).toBe(1);
        expect(backup.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(backup.data.settings).toMatchObject({
            language: 'es',
            ai: { providerId: 'openai', model: 'gpt-4o', aiRequestDelayMs: 250 },
        });
        expect((backup.data.settings?.ai as unknown as Record<string, unknown>).apiKey).toBeUndefined();
        expect(backup.data.customQuests?.map((q) => q.name.en)).toEqual(['Backup Quest']);
        expect(backup.data.activeSaves).toHaveLength(1);
        expect(backup.data.finishedHistory).toHaveLength(1);
        expect(backup.data.stats).toEqual(makeStats());
        expect(backup.data.preferences).toEqual({
            onboardingComplete: true,
            coachMarksDismissed: true,
        });
        expect(backup.data.auditLogs).toBeUndefined();

        const serialized = serializeBackup(backup);
        expect(serialized).not.toContain('super-secret-session-key');
        expect(serialized).not.toContain('apiKey');
        expect(serialized).not.toContain('leak-me');
        expect(backupFilename(new Date('2026-12-21T09:00:00.000Z'))).toBe(
            'questcraft-backup-2026-12-21.json'
        );
    });

    it('includes sanitized audit logs only when explicitly opted in', () => {
        seedStorage({
            quests: [],
            saves: [],
            history: [],
            auditLogs: [
                makeLog('log-1', {
                    apiKey: 'nested-secret',
                    requestDetails: { authorization: 'Bearer nope', model: 'gpt-4o' },
                }),
            ],
        });

        const backup = createBackup({ includeAuditLogs: true });
        expect(backup.data.auditLogs).toHaveLength(1);
        expect(backup.data.auditLogs?.[0].id).toBe('log-1');
        const serialized = serializeBackup(backup);
        expect(serialized).not.toContain('nested-secret');
        expect(serialized).not.toContain('Bearer nope');
        expect(serialized).not.toContain('apiKey');
    });
});

describe('backup validation (issue #118)', () => {
    it('rejects malformed, wrong-format, future-version, empty and invalid-data files without mutation', () => {
        seedStorage({
            quests: [makeQuest('Keep Me')],
            saves: [makeSave('keep', 10)],
            history: [],
            stats: makeStats(),
            onboarding: true,
        });
        const before = snapshotLocal();

        expectBackupError(() => parseBackupText('{not json'), 'invalidJson');
        expectBackupError(() => parseBackupText('[]'), 'invalidFormat');
        expectBackupError(() => parseBackup({}), 'invalidFormat');
        expectBackupError(
            () => parseBackup({ format: 'other', schemaVersion: 1, data: {} }),
            'invalidFormat'
        );
        expectBackupError(
            () => parseBackup({ format: BACKUP_FORMAT, schemaVersion: '1', data: {} }),
            'invalidFormat'
        );
        expectBackupError(
            () => parseBackup({ format: BACKUP_FORMAT, schemaVersion: 2, data: { settings: {} } }),
            'unsupportedVersion'
        );
        expectBackupError(
            () => parseBackup({ format: BACKUP_FORMAT, schemaVersion: 1, data: {} }),
            'emptyBackup'
        );
        expectBackupError(
            () =>
                parseBackup({
                    format: BACKUP_FORMAT,
                    schemaVersion: 1,
                    data: { customQuests: 'not-an-array' },
                }),
            'invalidData'
        );
        expectBackupError(
            () =>
                parseBackup({
                    format: BACKUP_FORMAT,
                    schemaVersion: 1,
                    data: { settings: { ai: null, language: 'en' } },
                }),
            'invalidData'
        );
        expect(backupErrorKey('unsupportedVersion')).toBe('backupErrorVersion');

        expect(snapshotLocal()).toEqual(before);
        expect(sessionStorage.getItem(SESSION_API_KEY_STORAGE_KEY)).toBeNull();
    });

    it('rejects a malformed restore without changing existing data', async () => {
        seedStorage({
            quests: [makeQuest('Existing')],
            saves: [makeSave('existing', 42)],
            history: [makeHistory('h1', 'existing', 100)],
            stats: makeStats(),
            onboarding: true,
        });
        const before = snapshotLocal();

        await expect(
            restoreBackup(
                { format: BACKUP_FORMAT, schemaVersion: 2, data: { customQuests: [] } },
                { mode: 'replace' }
            )
        ).rejects.toMatchObject({ code: 'unsupportedVersion' });

        expect(snapshotLocal()).toEqual(before);
    });
});

describe('backup restore merge and replace (issue #118)', () => {
    it('merges records, skips duplicates and older saves, and reports restored and skipped counts', async () => {
        settingsService.saveSettings({ ...defaultSettings, language: 'en' });
        seedStorage({
            quests: [makeQuest('Existing Quest'), makeQuest('Duplicate Quest')],
            saves: [makeSave('q1', 500)],
            history: [makeHistory('h1', 'q1', 100)],
            stats: makeStats({
                totalInputTokens: 100,
                totalOutputTokens: 20,
                timePlayedInSeconds: 30,
                webSearchRequests: 1,
            }),
            auditLogs: [makeLog('log-1')],
            onboarding: false,
            coach: false,
        });
        sessionStorage.setItem(SESSION_API_KEY_STORAGE_KEY, 'tab-only-key');

        const backup = makeBackup({
            settings: {
                ai: { providerId: 'gemini', model: 'gemini-2.5-flash' },
                language: 'hi',
            },
            customQuests: [makeQuest('Duplicate Quest'), makeQuest('New Quest')],
            activeSaves: [makeSave('q1', 400), makeSave('q2', 600)],
            finishedHistory: [makeHistory('h1', 'q1', 100), makeHistory('h2', 'q2', 200)],
            stats: makeStats({
                totalInputTokens: 80,
                totalOutputTokens: 25,
                timePlayedInSeconds: 10,
                webSearchRequests: 0,
                webSearchResults: 3,
            }),
            preferences: { onboardingComplete: true, coachMarksDismissed: false },
            auditLogs: [makeLog('log-1'), makeLog('log-2'), makeLog('log-3')],
        });

        const summary = await restoreBackup(backup, { mode: 'merge', includeAuditLogs: true });

        expect(summary).toMatchObject({
            mode: 'merge',
            totalRestored: 8,
            skipped: 4,
            restored: {
                settings: 1,
                customQuests: 1,
                activeSaves: 1,
                finishedHistory: 1,
                stats: 1,
                preferences: 1,
                auditLogs: 2,
            },
        });
        expect(summary.warnings).toContain('localOnly');

        expect(loadCustomQuests().map((q) => q.name.en)).toEqual([
            'Existing Quest',
            'Duplicate Quest',
            'New Quest',
        ]);
        expect(gameStateService.listSaves().map((s) => s.questKey)).toEqual(['q2', 'q1']);
        expect(gameStateService.listHistory().map((h) => h.id)).toEqual(['h2', 'h1']);
        expect(statsService.getStats()).toMatchObject({
            totalInputTokens: 100,
            totalOutputTokens: 25,
            timePlayedInSeconds: 30,
            webSearchRequests: 1,
            webSearchResults: 3,
        });
        expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe('true');
        expect(localStorage.getItem(COACH_MARKS_STORAGE_KEY)).toBeNull();
        expect(settingsService.getSettings()).toMatchObject({
            language: 'hi',
            ai: { providerId: 'gemini', model: 'gemini-2.5-flash' },
        });
        expect(auditLogService.getLogs().map((log) => log.id)).toEqual(['log-2', 'log-3', 'log-1']);
        expect(sessionStorage.getItem(SESSION_API_KEY_STORAGE_KEY)).toBe('tab-only-key');
    });

    it('replaces sections present in the backup and restores preferences exactly', async () => {
        settingsService.saveSettings({ ...defaultSettings, language: 'en' });
        seedStorage({
            quests: [makeQuest('Old Quest')],
            saves: [makeSave('old', 900)],
            history: Array.from({ length: 55 }, (_, index) =>
                makeHistory(`old-${index}`, 'old', 1000 + index)
            ),
            stats: makeStats({ totalInputTokens: 999 }),
            auditLogs: [makeLog('old-log')],
            onboarding: true,
            coach: true,
        });

        const backup = makeBackup({
            settings: {
                ai: {
                    providerId: 'custom',
                    model: 'local-model',
                    baseUrl: 'https://example.test/v1',
                },
                language: 'ta',
            },
            customQuests: [makeQuest('Backup Only')],
            activeSaves: [makeSave('backup', 50)],
            finishedHistory: [
                makeHistory('new-1', 'backup', 500),
                makeHistory('new-2', 'backup', 400),
            ],
            stats: makeStats({ totalInputTokens: 42, timePlayedInSeconds: 7 }),
            preferences: { onboardingComplete: false, coachMarksDismissed: false },
            auditLogs: [makeLog('new-log')],
        });

        const summary = await restoreBackup(backup, { mode: 'replace', includeAuditLogs: true });

        expect(summary).toMatchObject({
            mode: 'replace',
            restored: {
                settings: 1,
                customQuests: 1,
                activeSaves: 1,
                finishedHistory: 2,
                stats: 1,
                preferences: 1,
                auditLogs: 1,
            },
            skipped: 0,
        });
        expect(loadCustomQuests().map((q) => q.name.en)).toEqual(['Backup Only']);
        expect(gameStateService.listSaves().map((s) => s.questKey)).toEqual(['backup']);
        expect(gameStateService.listHistory().map((h) => h.id)).toEqual(['new-1', 'new-2']);
        expect(statsService.getStats().totalInputTokens).toBe(42);
        expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBeNull();
        expect(localStorage.getItem(COACH_MARKS_STORAGE_KEY)).toBeNull();
        expect(settingsService.getSettings()).toMatchObject({
            language: 'ta',
            ai: {
                providerId: 'custom',
                model: 'local-model',
                baseUrl: 'https://example.test/v1',
            },
        });
        expect(auditLogService.getLogs().map((log) => log.id)).toEqual(['new-log']);
    });

    it('caps restored history at MAX_FINISHED_HISTORY and reports skipped overflow in replace mode', async () => {
        seedStorage({ quests: [], saves: [], history: [] });
        const backup = makeBackup({
            finishedHistory: Array.from({ length: 55 }, (_, index) =>
                makeHistory(`h-${index}`, 'q', 1000 + index)
            ),
        });

        const summary = await restoreBackup(backup, { mode: 'replace' });
        expect(summary.restored.finishedHistory).toBe(50);
        expect(summary.skipped).toBe(5);
        expect(gameStateService.listHistory()).toHaveLength(50);
        expect(gameStateService.listHistory()[0].id).toBe('h-54');
    });

    it('skips audit logs during restore unless explicitly included', async () => {
        seedStorage({
            quests: [],
            saves: [],
            history: [],
            auditLogs: [makeLog('existing-log')],
        });
        const backup = makeBackup({ auditLogs: [makeLog('imported-log')] });

        const summary = await restoreBackup(backup, { mode: 'merge' });
        expect(summary.restored.auditLogs).toBe(0);
        expect(summary.skipped).toBe(1);
        expect(auditLogService.getLogs().map((log) => log.id)).toEqual(['existing-log']);
    });

    it('never imports secret-looking fields into settings, quests, saves, logs or session storage', async () => {
        sessionStorage.setItem(SESSION_API_KEY_STORAGE_KEY, 'original-tab-key');
        const backup = makeBackup({
            settings: {
                ai: {
                    providerId: 'openai',
                    model: 'gpt-4o',
                    apiKey: 'injected-key',
                    secret: 'injected-secret',
                } as any,
                language: 'en',
            },
            customQuests: [
                {
                    ...makeQuest('Sanitized Quest'),
                    apiKey: 'quest-secret',
                } as any,
            ],
            activeSaves: [
                {
                    ...makeSave('q', 10),
                    state: {
                        ...makeSave('q', 10).state,
                        apiKey: 'state-secret',
                        table: { questKey: 'q', authorization: 'Bearer nested' },
                    },
                } as any,
            ],
            auditLogs: [
                makeLog('log-1', {
                    apiKey: 'log-secret',
                    requestDetails: { accessToken: 'token-secret' },
                }),
            ],
            sessionApiKey: 'smuggled-session-key',
        } as any);

        await restoreBackup(backup, { mode: 'replace', includeAuditLogs: true });

        const allLocal = trackedKeys.map((key) => localStorage.getItem(key) || '').join('\n');
        for (const secret of [
            'injected-key',
            'injected-secret',
            'quest-secret',
            'state-secret',
            'Bearer nested',
            'log-secret',
            'token-secret',
            'smuggled-session-key',
        ]) {
            expect(allLocal).not.toContain(secret);
        }
        expect(localStorage.getItem('questcraft-session-api-key')).toBeNull();
        expect(sessionStorage.getItem(SESSION_API_KEY_STORAGE_KEY)).toBe('original-tab-key');
        expect(
            JSON.parse(localStorage.getItem(APP_SETTINGS_STORAGE_KEY) || '{}').ai.apiKey
        ).toBeUndefined();
        expect(auditLogService.getLogs()[0].requestDetails?.accessToken).toBeUndefined();
    });
});

describe('backup restore failure safety (issue #118)', () => {
    it('rolls back all touched storage keys when localStorage quota fails mid-restore', async () => {
        settingsService.saveSettings({ ...defaultSettings, language: 'en' });
        seedStorage({
            quests: [makeQuest('Existing Quest')],
            saves: [makeSave('existing', 500)],
            history: [makeHistory('h-old', 'existing', 100)],
            stats: makeStats({ totalInputTokens: 10 }),
            onboarding: true,
            coach: true,
        });
        const before = snapshotLocal();

        const backup = makeBackup({
            settings: { ai: { providerId: 'gemini', model: 'gemini-2.5-flash' }, language: 'es' },
            customQuests: [makeQuest('New Quest')],
            activeSaves: [makeSave('new', 600)],
            finishedHistory: [makeHistory('h-new', 'new', 200)],
            stats: makeStats({ totalInputTokens: 99 }),
            preferences: { onboardingComplete: false, coachMarksDismissed: false },
        });

        const originalSetItem = Storage.prototype.setItem;
        let quotaThrown = false;
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
            this: Storage,
            key: string,
            value: string
        ) {
            if (!quotaThrown && key === GAME_STATE_KEY) {
                quotaThrown = true;
                const error: any = new Error('quota exceeded');
                error.name = 'QuotaExceededError';
                error.code = 22;
                throw error;
            }
            return originalSetItem.call(this, key, value);
        });

        await expect(restoreBackup(backup, { mode: 'replace' })).rejects.toMatchObject({
            code: 'storageFailed',
        });

        expect(quotaThrown).toBe(true);
        expect(snapshotLocal()).toEqual(before);
    });

    it('keeps local data and surfaces a warning when IndexedDB mirroring fails', async () => {
        seedStorage({
            quests: [makeQuest('Existing')],
            saves: [],
            history: [],
        });
        vi.stubGlobal('indexedDB', {
            open() {
                throw new Error('IndexedDB unavailable');
            },
        });

        const backup = makeBackup({
            customQuests: [makeQuest('Fresh Quest')],
            activeSaves: [makeSave('fresh', 700)],
        });
        const summary = await restoreBackup(backup, { mode: 'replace' });

        expect(summary.warnings).toContain('localOnly');
        expect(loadCustomQuests().map((q) => q.name.en)).toEqual(['Fresh Quest']);
        expect(gameStateService.listSaves().map((s) => s.questKey)).toEqual(['fresh']);
    });
});
