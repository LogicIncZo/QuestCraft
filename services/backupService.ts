import type { AIAuditLog, AppSettings, AppStats, LanguageCode, QuestConfig } from '../types';
import { getLocalizedString } from '../utils/localization';
import { normalizeQuestConfig } from '../utils/questView';
import { AUDIT_LOG_STORAGE_KEY, AUDIT_LOG_UPDATED_EVENT, auditLogService } from './auditLogService';
import { loadCustomQuests, CUSTOM_QUESTS_STORAGE_KEY } from './customQuestStorage';
import {
    GAME_HISTORY_KEY,
    GAME_SAVES_KEY,
    GAME_STATE_KEY,
    MAX_FINISHED_HISTORY,
    gameStateService,
    type FinishedGameRecord,
    type SavedGameRecord,
} from './gameStateService';
import { COACH_MARKS_STORAGE_KEY, helpService } from './helpService';
import { ONBOARDING_STORAGE_KEY, onboardingService } from './onboardingService';
import {
    deleteIndexedDbRecord,
    isIndexedDbAvailable,
    mirrorToIndexedDb,
    readLargeRecord,
} from './persistenceAdapter';
import {
    APP_SETTINGS_STORAGE_KEY,
    PROVIDER_CONFIGS,
    SETTINGS_UPDATED_EVENT,
    SETTINGS_VERSION,
    defaultSettings,
    settingsService,
} from './settingsService';
import { STATS_STORAGE_KEY, STATS_UPDATED_EVENT, statsService } from './statsService';
import {
    CURRENT_SCHEMA_VERSION,
    safeGetItem,
    safeRemoveItem,
    safeSetItem,
    setVersionedItem,
} from './storageService';
import { logger } from './logger';

export const BACKUP_FORMAT = 'questcraft-backup';
export const BACKUP_VERSION = 1;

const SUPPORTED_LANGUAGES: LanguageCode[] = ['en', 'es', 'hi', 'ta'];
const SUPPORTED_PROVIDERS = new Set(Object.keys(PROVIDER_CONFIGS));

const LARGE_BACKUP_KEYS = [
    CUSTOM_QUESTS_STORAGE_KEY,
    GAME_SAVES_KEY,
    GAME_HISTORY_KEY,
    AUDIT_LOG_STORAGE_KEY,
];

const TRACKED_STORAGE_KEYS = [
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

export type BackupErrorCode =
    | 'invalidJson'
    | 'invalidFormat'
    | 'unsupportedVersion'
    | 'invalidData'
    | 'emptyBackup'
    | 'storageFailed';

export class BackupError extends Error {
    code: BackupErrorCode;

    constructor(code: BackupErrorCode, message?: string) {
        super(message || code);
        this.name = 'BackupError';
        this.code = code;
    }
}

export const backupErrorKey = (code: BackupErrorCode): string => {
    switch (code) {
        case 'invalidJson':
            return 'backupErrorJson';
        case 'unsupportedVersion':
            return 'backupErrorVersion';
        case 'invalidData':
            return 'backupErrorData';
        case 'emptyBackup':
            return 'backupErrorEmpty';
        case 'storageFailed':
            return 'backupErrorStorage';
        case 'invalidFormat':
        default:
            return 'backupErrorFormat';
    }
};

export interface BackupPreferences {
    onboardingComplete?: boolean;
    coachMarksDismissed?: boolean;
}

export interface BackupData {
    settings?: AppSettings;
    customQuests?: QuestConfig[];
    activeSaves?: SavedGameRecord[];
    finishedHistory?: FinishedGameRecord[];
    stats?: AppStats;
    preferences?: BackupPreferences;
    auditLogs?: AIAuditLog[];
}

export interface BackupFile {
    format: typeof BACKUP_FORMAT;
    schemaVersion: number;
    exportedAt: string;
    data: BackupData;
}

export interface ParsedBackup extends BackupFile {
    /** Invalid entries skipped while validating the file. */
    skippedEntries: number;
    /** Number of records present in the file before merge/replace planning. */
    available: {
        customQuests: number;
        activeSaves: number;
        finishedHistory: number;
        auditLogs: number;
    };
}

export type BackupRestoreMode = 'merge' | 'replace';

export interface BackupRestoreCounts {
    settings: number;
    customQuests: number;
    activeSaves: number;
    finishedHistory: number;
    stats: number;
    preferences: number;
    auditLogs: number;
}

export interface BackupRestoreSummary {
    mode: BackupRestoreMode;
    restored: BackupRestoreCounts;
    totalRestored: number;
    skipped: number;
    warnings: string[];
}

export interface BackupExportOptions {
    includeAuditLogs?: boolean;
}

export interface BackupRestoreOptions {
    mode: BackupRestoreMode;
    includeAuditLogs?: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value);

const SECRET_KEY_PATTERN =
    /(api[-_]?key|secret|password|authorization|access[-_]?token|refresh[-_]?token)/i;

/**
 * Deeply removes secret-looking fields from untrusted backup content. The
 * backup schema itself never includes API keys, but a hand-edited file could
 * try to smuggle them in; they must never reach storage.
 */
const stripSecrets = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(stripSecrets);
    if (!isRecord(value)) return value;
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (SECRET_KEY_PATTERN.test(key)) continue;
        result[key] = stripSecrets(entry);
    }
    return result;
};

const toNonNegativeNumber = (value: unknown): number => {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
};

const sanitizeSettings = (raw: unknown): AppSettings => {
    if (!isRecord(raw)) throw new BackupError('invalidData');
    const aiRaw = isRecord(raw.ai) ? raw.ai : {};
    if (raw.ai !== undefined && !isRecord(raw.ai)) throw new BackupError('invalidData');
    const providerId =
        typeof aiRaw.providerId === 'string' && SUPPORTED_PROVIDERS.has(aiRaw.providerId)
            ? (aiRaw.providerId as AppSettings['ai']['providerId'])
            : defaultSettings.ai.providerId;
    const provider = PROVIDER_CONFIGS[providerId];
    const language =
        typeof raw.language === 'string' &&
        SUPPORTED_LANGUAGES.includes(raw.language as LanguageCode)
            ? (raw.language as LanguageCode)
            : defaultSettings.language;
    const delay = Number(aiRaw.aiRequestDelayMs);
    return {
        ai: {
            providerId,
            model:
                typeof aiRaw.model === 'string' && aiRaw.model.trim()
                    ? aiRaw.model.trim()
                    : provider.defaultModel,
            ...(typeof aiRaw.baseUrl === 'string'
                ? { baseUrl: aiRaw.baseUrl.trim() }
                : provider.baseUrl
                  ? { baseUrl: provider.baseUrl }
                  : {}),
            ...(Number.isFinite(delay) && delay >= 0
                ? { aiRequestDelayMs: Math.round(delay) }
                : {}),
        },
        language,
    };
};

const sanitizeStats = (raw: unknown): AppStats => {
    if (!isRecord(raw)) throw new BackupError('invalidData');
    return {
        totalInputTokens: toNonNegativeNumber(raw.totalInputTokens),
        totalOutputTokens: toNonNegativeNumber(raw.totalOutputTokens),
        totalCost: toNonNegativeNumber(raw.totalCost),
        timePlayedInSeconds: toNonNegativeNumber(raw.timePlayedInSeconds),
        webSearchRequests: toNonNegativeNumber(raw.webSearchRequests),
        webSearchResults: toNonNegativeNumber(raw.webSearchResults),
        webSearchFailures: toNonNegativeNumber(raw.webSearchFailures),
    };
};

const sanitizeCustomQuests = (raw: unknown): { quests: QuestConfig[]; skipped: number } => {
    if (!Array.isArray(raw)) throw new BackupError('invalidData');
    const quests: QuestConfig[] = [];
    let skipped = 0;
    for (const entry of raw) {
        try {
            quests.push(normalizeQuestConfig(stripSecrets(entry)));
        } catch (error) {
            skipped += 1;
            logger.warn('[Backup] Skipping invalid custom quest entry.', error);
        }
    }
    return { quests, skipped };
};

const sanitizeLocalized = (value: unknown, fallback: string): Record<string, string> => {
    if (isRecord(value)) {
        const entries = Object.entries(value).filter(
            ([, entry]) => typeof entry === 'string' && entry.trim()
        ) as [string, string][];
        if (entries.length) return Object.fromEntries(entries);
    }
    return { en: fallback };
};

const sanitizeActiveSaves = (raw: unknown): { saves: SavedGameRecord[]; skipped: number } => {
    if (!Array.isArray(raw)) throw new BackupError('invalidData');
    const saves: SavedGameRecord[] = [];
    let skipped = 0;
    for (const entry of raw) {
        if (!isRecord(entry)) {
            skipped += 1;
            continue;
        }
        const state = isRecord(entry.state)
            ? (stripSecrets(entry.state) as Record<string, unknown>)
            : null;
        const questKey =
            typeof entry.questKey === 'string' && entry.questKey.trim()
                ? entry.questKey.trim()
                : state && typeof state.questKey === 'string'
                  ? state.questKey
                  : '';
        const validState =
            state &&
            (isRecord(state.table) ||
                Array.isArray(state.players) ||
                typeof state.questKey === 'string');
        if (!questKey || !validState) {
            skipped += 1;
            continue;
        }
        const updatedAt = Number(entry.updatedAt);
        saves.push({
            questKey,
            updatedAt: Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : Date.now(),
            state: state as unknown as SavedGameRecord['state'],
        });
    }
    return { saves, skipped };
};

const sanitizeFinishedHistory = (
    raw: unknown
): { history: FinishedGameRecord[]; skipped: number } => {
    if (!Array.isArray(raw)) throw new BackupError('invalidData');
    const history: FinishedGameRecord[] = [];
    let skipped = 0;
    for (const entry of raw) {
        if (!isRecord(entry)) {
            skipped += 1;
            continue;
        }
        const questKey =
            typeof entry.questKey === 'string' && entry.questKey.trim()
                ? entry.questKey.trim()
                : '';
        const completedAt = Number(entry.completedAt);
        if (!questKey && !Number.isFinite(completedAt)) {
            skipped += 1;
            continue;
        }
        const turns = Math.round(toNonNegativeNumber(entry.turns));
        const id =
            typeof entry.id === 'string' && entry.id.trim()
                ? entry.id.trim()
                : `${questKey || 'default'}:${Number.isFinite(completedAt) ? completedAt : 0}:${turns}`;
        const historyEntries = Array.isArray(entry.history)
            ? (stripSecrets(entry.history) as FinishedGameRecord['history'])
            : undefined;
        const playerNames = Array.isArray(entry.playerNames)
            ? entry.playerNames.filter((name): name is string => typeof name === 'string' && !!name)
            : undefined;
        history.push({
            id,
            questKey: questKey || 'default',
            questName: sanitizeLocalized(entry.questName, questKey || 'default'),
            winnerName: typeof entry.winnerName === 'string' ? entry.winnerName : '',
            players: Math.round(toNonNegativeNumber(entry.players)),
            turns,
            completedAt: Number.isFinite(completedAt) ? completedAt : 0,
            ...(historyEntries && historyEntries.length ? { history: historyEntries } : {}),
            ...(isRecord(entry.category)
                ? { category: sanitizeLocalized(entry.category, '') }
                : {}),
            ...(playerNames && playerNames.length ? { playerNames } : {}),
        });
    }
    return { history, skipped };
};

const sanitizePreferences = (raw: unknown): BackupPreferences => {
    if (!isRecord(raw)) throw new BackupError('invalidData');
    const result: BackupPreferences = {};
    if (raw.onboardingComplete !== undefined) {
        if (typeof raw.onboardingComplete !== 'boolean') throw new BackupError('invalidData');
        result.onboardingComplete = raw.onboardingComplete;
    }
    if (raw.coachMarksDismissed !== undefined) {
        if (typeof raw.coachMarksDismissed !== 'boolean') throw new BackupError('invalidData');
        result.coachMarksDismissed = raw.coachMarksDismissed;
    }
    return result;
};

const sanitizeAuditLogs = (raw: unknown): { logs: AIAuditLog[]; skipped: number } => {
    if (!Array.isArray(raw)) throw new BackupError('invalidData');
    const logs: AIAuditLog[] = [];
    let skipped = 0;
    for (const entry of raw) {
        if (!isRecord(entry)) {
            skipped += 1;
            continue;
        }
        const cleaned = stripSecrets(entry) as Record<string, unknown>;
        if (typeof cleaned.id !== 'string' || typeof cleaned.timestamp !== 'string') {
            skipped += 1;
            continue;
        }
        logs.push({
            ...(cleaned as unknown as AIAuditLog),
            prompt: typeof cleaned.prompt === 'string' ? cleaned.prompt : '',
            response: typeof cleaned.response === 'string' ? cleaned.response : '',
            mode: (typeof cleaned.mode === 'string' ? cleaned.mode : 'Chat') as AIAuditLog['mode'],
        });
    }
    return { logs, skipped };
};

const currentPreferences = (): Required<BackupPreferences> => ({
    onboardingComplete: onboardingService.isComplete(),
    coachMarksDismissed: helpService.isCoachDismissed(),
});

export const createBackup = (options: BackupExportOptions = {}): BackupFile => {
    const data: BackupData = {
        settings: sanitizeSettings(settingsService.getSettings()),
        customQuests: sanitizeCustomQuests(loadCustomQuests()).quests,
        activeSaves: gameStateService.listSaves(),
        finishedHistory: gameStateService.listHistory(),
        stats: sanitizeStats(statsService.getStats()),
        preferences: currentPreferences(),
    };
    if (options.includeAuditLogs) {
        data.auditLogs = auditLogService.getLogs().map((log) => stripSecrets(log) as AIAuditLog);
    }
    return {
        format: BACKUP_FORMAT,
        schemaVersion: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data,
    };
};

export const serializeBackup = (backup: BackupFile): string => JSON.stringify(backup, null, 2);

export const backupFilename = (date: Date = new Date()): string => {
    const iso = Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
    return `questcraft-backup-${iso.slice(0, 10)}.json`;
};

export const downloadBackup = (backup: BackupFile): void => {
    if (typeof document === 'undefined') return;
    const content = serializeBackup(backup);
    const filename = backupFilename();
    const link = document.createElement('a');
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';

    const canBlob =
        typeof Blob !== 'undefined' &&
        typeof URL !== 'undefined' &&
        typeof URL.createObjectURL === 'function';
    let objectUrl: string | null = null;
    if (canBlob) {
        const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
        objectUrl = URL.createObjectURL(blob);
        link.href = objectUrl;
    } else {
        link.href = `data:application/json;charset=utf-8,${encodeURIComponent(content)}`;
    }

    document.body.appendChild(link);
    link.click();
    link.remove();
    if (objectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(objectUrl);
};

export const parseBackup = (raw: unknown): ParsedBackup => {
    if (!isRecord(raw)) throw new BackupError('invalidFormat');
    if (raw.format !== BACKUP_FORMAT) throw new BackupError('invalidFormat');
    if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion)) {
        throw new BackupError('invalidFormat');
    }
    if (raw.schemaVersion !== BACKUP_VERSION) throw new BackupError('unsupportedVersion');
    if (!isRecord(raw.data)) throw new BackupError('invalidData');

    const source = raw.data;
    const recognizedKeys = [
        'settings',
        'customQuests',
        'activeSaves',
        'finishedHistory',
        'stats',
        'preferences',
        'auditLogs',
    ].filter((key) => source[key] !== undefined);
    if (!recognizedKeys.length) throw new BackupError('emptyBackup');

    const data: BackupData = {};
    let skippedEntries = 0;
    const available = {
        customQuests: 0,
        activeSaves: 0,
        finishedHistory: 0,
        auditLogs: 0,
    };

    if (source.settings !== undefined) data.settings = sanitizeSettings(source.settings);
    if (source.customQuests !== undefined) {
        const sanitized = sanitizeCustomQuests(source.customQuests);
        data.customQuests = sanitized.quests;
        skippedEntries += sanitized.skipped;
        available.customQuests = sanitized.quests.length;
    }
    if (source.activeSaves !== undefined) {
        const sanitized = sanitizeActiveSaves(source.activeSaves);
        data.activeSaves = sanitized.saves;
        skippedEntries += sanitized.skipped;
        available.activeSaves = sanitized.saves.length;
    }
    if (source.finishedHistory !== undefined) {
        const sanitized = sanitizeFinishedHistory(source.finishedHistory);
        data.finishedHistory = sanitized.history;
        skippedEntries += sanitized.skipped;
        available.finishedHistory = sanitized.history.length;
    }
    if (source.stats !== undefined) data.stats = sanitizeStats(source.stats);
    if (source.preferences !== undefined)
        data.preferences = sanitizePreferences(source.preferences);
    if (source.auditLogs !== undefined) {
        const sanitized = sanitizeAuditLogs(source.auditLogs);
        data.auditLogs = sanitized.logs;
        skippedEntries += sanitized.skipped;
        available.auditLogs = sanitized.logs.length;
    }

    return {
        format: BACKUP_FORMAT,
        schemaVersion: BACKUP_VERSION,
        exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
        data,
        skippedEntries,
        available,
    };
};

export const parseBackupText = (text: string): ParsedBackup => {
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        throw new BackupError('invalidJson');
    }
    return parseBackup(raw);
};

const mergeStats = (existing: AppStats, incoming: AppStats): AppStats => ({
    totalInputTokens: Math.max(existing.totalInputTokens || 0, incoming.totalInputTokens || 0),
    totalOutputTokens: Math.max(existing.totalOutputTokens || 0, incoming.totalOutputTokens || 0),
    totalCost: Math.max(existing.totalCost || 0, incoming.totalCost || 0),
    timePlayedInSeconds: Math.max(
        existing.timePlayedInSeconds || 0,
        incoming.timePlayedInSeconds || 0
    ),
    webSearchRequests: Math.max(existing.webSearchRequests || 0, incoming.webSearchRequests || 0),
    webSearchResults: Math.max(existing.webSearchResults || 0, incoming.webSearchResults || 0),
    webSearchFailures: Math.max(existing.webSearchFailures || 0, incoming.webSearchFailures || 0),
});

const historyKey = (record: FinishedGameRecord): string =>
    record.id || `${record.questKey}:${record.completedAt}:${record.turns}`;

interface RestorePlan {
    summary: Omit<BackupRestoreSummary, 'warnings'>;
    settings?: AppSettings;
    customQuests?: { value: QuestConfig[]; write: boolean };
    activeSaves?: { value: SavedGameRecord[]; write: boolean };
    finishedHistory?: { value: FinishedGameRecord[]; write: boolean };
    stats?: AppStats;
    preferences?: { values: BackupPreferences; mode: BackupRestoreMode };
    auditLogs?: { value: AIAuditLog[]; write: boolean };
}

const planRestore = (
    parsed: ParsedBackup,
    mode: BackupRestoreMode,
    includeAuditLogs: boolean
): RestorePlan => {
    const restored: BackupRestoreCounts = {
        settings: 0,
        customQuests: 0,
        activeSaves: 0,
        finishedHistory: 0,
        stats: 0,
        preferences: 0,
        auditLogs: 0,
    };
    let skipped = parsed.skippedEntries;
    const plan: RestorePlan = {
        summary: { mode, restored, totalRestored: 0, skipped: 0 },
    };

    if (parsed.data.settings) {
        plan.settings = parsed.data.settings;
        restored.settings = 1;
    }

    if (parsed.data.customQuests) {
        if (mode === 'replace') {
            const value = parsed.data.customQuests;
            // De-duplicate by English name inside the backup as well.
            const seen = new Set<string>();
            const unique: QuestConfig[] = [];
            for (const quest of value) {
                const name = getLocalizedString(quest.name, 'en').trim();
                if (seen.has(name)) {
                    skipped += 1;
                    continue;
                }
                seen.add(name);
                unique.push(quest);
            }
            plan.customQuests = { value: unique, write: true };
            restored.customQuests = unique.length;
        } else {
            const existing = loadCustomQuests();
            const seen = new Set(
                existing.map((quest) => getLocalizedString(quest.name, 'en').trim())
            );
            const added: QuestConfig[] = [];
            for (const quest of parsed.data.customQuests) {
                const name = getLocalizedString(quest.name, 'en').trim();
                if (seen.has(name)) {
                    skipped += 1;
                    continue;
                }
                seen.add(name);
                added.push(quest);
            }
            plan.customQuests = { value: [...existing, ...added], write: added.length > 0 };
            restored.customQuests = added.length;
        }
    }

    if (parsed.data.activeSaves) {
        const existing = gameStateService.listSaves();
        if (mode === 'replace') {
            const sorted = [...parsed.data.activeSaves].sort((a, b) => b.updatedAt - a.updatedAt);
            plan.activeSaves = { value: sorted, write: true };
            restored.activeSaves = sorted.length;
        } else {
            const byKey = new Map(existing.map((record) => [record.questKey, record]));
            let changed = false;
            for (const record of parsed.data.activeSaves) {
                const current = byKey.get(record.questKey);
                if (!current || record.updatedAt > current.updatedAt) {
                    byKey.set(record.questKey, record);
                    restored.activeSaves += 1;
                    changed = true;
                } else {
                    skipped += 1;
                }
            }
            const merged = Array.from(byKey.values()).sort((a, b) => b.updatedAt - a.updatedAt);
            plan.activeSaves = { value: merged, write: changed };
        }
    }

    if (parsed.data.finishedHistory) {
        const existing = gameStateService.listHistory();
        if (mode === 'replace') {
            const sorted = [...parsed.data.finishedHistory]
                .sort((a, b) => b.completedAt - a.completedAt)
                .slice(0, MAX_FINISHED_HISTORY);
            skipped += Math.max(0, parsed.data.finishedHistory.length - sorted.length);
            plan.finishedHistory = { value: sorted, write: true };
            restored.finishedHistory = sorted.length;
        } else {
            const seen = new Set(existing.map(historyKey));
            const added: FinishedGameRecord[] = [];
            for (const record of parsed.data.finishedHistory) {
                const key = historyKey(record);
                if (seen.has(key)) {
                    skipped += 1;
                    continue;
                }
                seen.add(key);
                added.push(record);
            }
            const merged = [...existing, ...added]
                .sort((a, b) => b.completedAt - a.completedAt)
                .slice(0, MAX_FINISHED_HISTORY);
            const mergedKeys = new Set(merged.map(historyKey));
            const retainedAdded = added.filter((record) => mergedKeys.has(historyKey(record)));
            skipped += added.length - retainedAdded.length;
            plan.finishedHistory = { value: merged, write: retainedAdded.length > 0 };
            restored.finishedHistory = retainedAdded.length;
        }
    }

    if (parsed.data.stats) {
        const existing = statsService.getStats();
        const next =
            mode === 'replace' ? parsed.data.stats : mergeStats(existing, parsed.data.stats);
        plan.stats = next;
        restored.stats = 1;
    }

    if (parsed.data.preferences) {
        const prefs = parsed.data.preferences;
        if (prefs.onboardingComplete !== undefined || prefs.coachMarksDismissed !== undefined) {
            plan.preferences = { values: prefs, mode };
            restored.preferences = 1;
        }
    }

    if (parsed.data.auditLogs) {
        if (!includeAuditLogs) {
            skipped += parsed.data.auditLogs.length;
        } else if (mode === 'replace') {
            plan.auditLogs = { value: parsed.data.auditLogs, write: true };
            restored.auditLogs = parsed.data.auditLogs.length;
        } else {
            const existing = auditLogService.getLogs();
            const seen = new Set(existing.map((log) => log.id));
            const added: AIAuditLog[] = [];
            for (const log of parsed.data.auditLogs) {
                if (seen.has(log.id)) {
                    skipped += 1;
                    continue;
                }
                seen.add(log.id);
                added.push(log);
            }
            plan.auditLogs = { value: [...added, ...existing], write: added.length > 0 };
            restored.auditLogs = added.length;
        }
    }

    plan.summary.totalRestored = Object.values(restored).reduce((sum, count) => sum + count, 0);
    plan.summary.skipped = skipped;
    return plan;
};

interface StorageSnapshot {
    rawLocal: Map<string, string | null>;
    idb: Map<string, { value: unknown } | null>;
}

const snapshotStorage = async (keys: string[]): Promise<StorageSnapshot> => {
    const rawLocal = new Map<string, string | null>();
    const idb = new Map<string, { value: unknown } | null>();
    for (const key of keys) {
        rawLocal.set(key, safeGetItem(localStorage, key));
        if (LARGE_BACKUP_KEYS.includes(key) && isIndexedDbAvailable()) {
            const record = await readLargeRecord<unknown>(key);
            idb.set(key, record.source === 'indexeddb' ? { value: record.value } : null);
        }
    }
    return { rawLocal, idb };
};

const restoreSnapshot = async (snapshot: StorageSnapshot): Promise<void> => {
    for (const [key, raw] of snapshot.rawLocal.entries()) {
        if (raw === null) safeRemoveItem(localStorage, key);
        else safeSetItem(localStorage, key, raw);
    }
    for (const key of LARGE_BACKUP_KEYS) {
        if (!snapshot.idb.has(key)) continue;
        const old = snapshot.idb.get(key);
        if (old) {
            await mirrorToIndexedDb(key, old.value);
        } else {
            await deleteIndexedDbRecord(key);
        }
    }
};

/**
 * Applies a validated backup to localStorage and the IndexedDB mirror. All
 * writes are snapshotted first; any quota/storage failure rolls every touched
 * key back so existing data is never left partially overwritten.
 */
export const restoreBackup = async (
    parsedInput: ParsedBackup | unknown,
    options: BackupRestoreOptions
): Promise<BackupRestoreSummary> => {
    const parsed =
        isRecord(parsedInput) &&
        'format' in parsedInput &&
        'schemaVersion' in parsedInput &&
        'available' in parsedInput
            ? (parsedInput as unknown as ParsedBackup)
            : parseBackup(parsedInput);
    const includeAuditLogs = options.includeAuditLogs === true;
    const plan = planRestore(parsed, options.mode, includeAuditLogs);
    const snapshot = await snapshotStorage(TRACKED_STORAGE_KEYS);
    const warnings = new Set<string>();

    const writeLocal = (key: string, value: unknown) => {
        const serialized = JSON.stringify(value);
        if (!safeSetItem(localStorage, key, serialized)) {
            throw new BackupError('storageFailed');
        }
    };

    const writeLarge = async (key: string, localValue: unknown, idbValue: unknown) => {
        writeLocal(key, localValue);
        const mirrored = await mirrorToIndexedDb(key, idbValue);
        if (!mirrored) warnings.add('localOnly');
    };

    try {
        if (plan.customQuests?.write) {
            await writeLarge(
                CUSTOM_QUESTS_STORAGE_KEY,
                plan.customQuests.value,
                plan.customQuests.value
            );
        }
        if (plan.activeSaves?.write) {
            const saves = plan.activeSaves.value;
            await writeLarge(
                GAME_SAVES_KEY,
                { schemaVersion: CURRENT_SCHEMA_VERSION, data: saves },
                saves
            );
            if (saves.length) {
                if (!setVersionedItem(localStorage, GAME_STATE_KEY, saves[0].state)) {
                    throw new BackupError('storageFailed');
                }
            } else {
                safeRemoveItem(localStorage, GAME_STATE_KEY);
            }
        }
        if (plan.finishedHistory?.write) {
            await writeLarge(
                GAME_HISTORY_KEY,
                { schemaVersion: CURRENT_SCHEMA_VERSION, data: plan.finishedHistory.value },
                plan.finishedHistory.value
            );
        }
        if (plan.auditLogs?.write) {
            await writeLarge(AUDIT_LOG_STORAGE_KEY, plan.auditLogs.value, plan.auditLogs.value);
        }
        if (plan.stats) {
            writeLocal(STATS_STORAGE_KEY, plan.stats);
        }
        if (plan.preferences) {
            const values = plan.preferences.values;
            const applyPreference = (key: string, incoming: boolean | undefined) => {
                if (incoming === undefined) return;
                const existing = safeGetItem(localStorage, key) === 'true';
                const next = plan.preferences!.mode === 'replace' ? incoming : existing || incoming;
                if (next) {
                    if (!safeSetItem(localStorage, key, 'true')) {
                        throw new BackupError('storageFailed');
                    }
                } else {
                    safeRemoveItem(localStorage, key);
                }
            };
            applyPreference(ONBOARDING_STORAGE_KEY, values.onboardingComplete);
            applyPreference(COACH_MARKS_STORAGE_KEY, values.coachMarksDismissed);
        }
        if (plan.settings) {
            const settingsToSave = {
                ...plan.settings,
                settingsVersion: SETTINGS_VERSION,
            };
            writeLocal(APP_SETTINGS_STORAGE_KEY, settingsToSave);
        }
    } catch (error) {
        await restoreSnapshot(snapshot);
        if (error instanceof BackupError) throw error;
        logger.error('[Backup] Restore failed unexpectedly; rolled back.', error);
        throw new BackupError('storageFailed');
    }

    if (typeof window !== 'undefined') {
        if (plan.settings) window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
        if (plan.stats) window.dispatchEvent(new Event(STATS_UPDATED_EVENT));
        if (plan.auditLogs?.write) window.dispatchEvent(new Event(AUDIT_LOG_UPDATED_EVENT));
    }

    return {
        ...plan.summary,
        warnings: Array.from(warnings),
    };
};
