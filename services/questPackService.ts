import type { LanguageCode, QuestConfig } from '../types';
import { getLocalizedString } from '../utils/localization';
import { normalizeQuestConfig } from '../utils/questView';

export const QUEST_PACK_FORMAT = 'questcraft-quest-pack';
export const QUEST_PACK_VERSION = 1;

const SUPPORTED_LANGUAGES: LanguageCode[] = ['en', 'es', 'hi', 'ta'];

export type QuestPackErrorCode =
    'invalidShape' | 'unsupportedVersion' | 'invalidMetadata' | 'emptyPack' | 'storageFailed';

export class QuestPackError extends Error {
    code: QuestPackErrorCode;

    constructor(code: QuestPackErrorCode, message?: string) {
        super(message || code);
        this.name = 'QuestPackError';
        this.code = code;
    }
}

export const questPackErrorKey = (code: QuestPackErrorCode): string => {
    switch (code) {
        case 'unsupportedVersion':
            return 'questPackErrorVersion';
        case 'invalidMetadata':
            return 'questPackErrorMetadata';
        case 'emptyPack':
            return 'questPackErrorEmpty';
        case 'storageFailed':
            return 'questPackErrorStorage';
        case 'invalidShape':
        default:
            return 'questPackErrorShape';
    }
};

export interface QuestPackMetadata {
    name: string;
    description: string;
    language: LanguageCode;
}

export interface QuestPack {
    format: typeof QUEST_PACK_FORMAT;
    version: typeof QUEST_PACK_VERSION;
    metadata: QuestPackMetadata;
    exportedAt: string;
    quests: QuestConfig[];
}

export interface ParsedQuestPack {
    format: typeof QUEST_PACK_FORMAT;
    version: typeof QUEST_PACK_VERSION;
    metadata: QuestPackMetadata;
    exportedAt?: string;
    quests: unknown[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value);

const normalizeLanguage = (value: unknown): LanguageCode => {
    if (typeof value === 'string' && SUPPORTED_LANGUAGES.includes(value as LanguageCode)) {
        return value as LanguageCode;
    }
    throw new QuestPackError('invalidMetadata');
};

const normalizeMetadata = (value: unknown): QuestPackMetadata => {
    if (!isRecord(value)) throw new QuestPackError('invalidMetadata');
    const name = typeof value.name === 'string' ? value.name.trim() : '';
    if (!name) throw new QuestPackError('invalidMetadata');
    if (value.description !== undefined && typeof value.description !== 'string') {
        throw new QuestPackError('invalidMetadata');
    }
    return {
        name,
        description: typeof value.description === 'string' ? value.description.trim() : '',
        language: normalizeLanguage(value.language),
    };
};

/** Detect JSON that is meant to be a quest pack rather than a single quest. */
export const looksLikeQuestPack = (raw: unknown): boolean =>
    isRecord(raw) && ('format' in raw || 'quests' in raw);

export const parseQuestPack = (raw: unknown): ParsedQuestPack => {
    if (!isRecord(raw)) throw new QuestPackError('invalidShape');
    if (raw.format !== QUEST_PACK_FORMAT) throw new QuestPackError('invalidShape');
    if (typeof raw.version !== 'number' || !Number.isInteger(raw.version)) {
        throw new QuestPackError('invalidShape');
    }
    if (raw.version !== QUEST_PACK_VERSION) throw new QuestPackError('unsupportedVersion');
    const metadata = normalizeMetadata(raw.metadata);
    if (!Array.isArray(raw.quests)) throw new QuestPackError('invalidShape');
    if (!raw.quests.length) throw new QuestPackError('emptyPack');
    return {
        format: QUEST_PACK_FORMAT,
        version: QUEST_PACK_VERSION,
        metadata,
        ...(typeof raw.exportedAt === 'string' ? { exportedAt: raw.exportedAt } : {}),
        quests: raw.quests,
    };
};

export interface QuestPackInputMetadata {
    name: string;
    description?: string;
    language: LanguageCode;
}

export const createQuestPack = (
    quests: QuestConfig[],
    metadata: QuestPackInputMetadata
): QuestPack => {
    if (!Array.isArray(quests) || !quests.length) throw new QuestPackError('emptyPack');
    const normalizedMetadata = normalizeMetadata(metadata);
    const normalizedQuests = quests.map((quest) => normalizeQuestConfig(quest));
    return {
        format: QUEST_PACK_FORMAT,
        version: QUEST_PACK_VERSION,
        metadata: normalizedMetadata,
        exportedAt: new Date().toISOString(),
        quests: normalizedQuests,
    };
};

export const serializeQuestPack = (pack: QuestPack): string => JSON.stringify(pack, null, 2);

const slugify = (value: string): string => {
    const slug = value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || 'quest-pack';
};

export const questPackFilename = (metadata: Pick<QuestPackMetadata, 'name'>): string =>
    `${slugify(metadata.name)}.questpack.json`;

export const downloadQuestPack = (pack: QuestPack): void => {
    if (typeof document === 'undefined') return;
    const content = serializeQuestPack(pack);
    const filename = questPackFilename(pack.metadata);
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

export interface QuestPackPlan {
    metadata: QuestPackMetadata;
    addedQuests: QuestConfig[];
    skippedNames: string[];
    failed: { index: number; message: string }[];
}

/**
 * Plan a pack import without touching storage. Duplicate names (existing or
 * repeated inside the pack) are skipped; malformed entries are counted as
 * failed; every valid quest is normalized with normalizeQuestConfig.
 */
export const importQuestPack = (
    raw: unknown,
    existingQuests: QuestConfig[] = []
): QuestPackPlan => {
    const parsed = parseQuestPack(raw);
    const existingNames = new Set(
        (Array.isArray(existingQuests) ? existingQuests : [])
            .map((quest) => getLocalizedString(quest?.name, 'en').trim())
            .filter(Boolean)
    );
    const seen = new Set(existingNames);
    const addedQuests: QuestConfig[] = [];
    const skippedNames: string[] = [];
    const failed: { index: number; message: string }[] = [];

    parsed.quests.forEach((entry, index) => {
        try {
            const config = normalizeQuestConfig(entry);
            const name = getLocalizedString(config.name, 'en').trim();
            if (seen.has(name)) {
                skippedNames.push(name);
                return;
            }
            seen.add(name);
            addedQuests.push(config);
        } catch (error) {
            failed.push({
                index,
                message: error instanceof Error ? error.message : 'Invalid quest entry',
            });
        }
    });

    return { metadata: parsed.metadata, addedQuests, skippedNames, failed };
};

export interface QuestPackImportResult {
    packName: string;
    added: number;
    skipped: number;
    failed: number;
    addedNames: string[];
    skippedNames: string[];
}

export const toImportResult = (
    plan: QuestPackPlan,
    addedCount: number = plan.addedQuests.length
): QuestPackImportResult => ({
    packName: plan.metadata.name,
    added: addedCount,
    skipped: plan.skippedNames.length,
    failed: plan.failed.length,
    addedNames: plan.addedQuests.map((quest) => getLocalizedString(quest.name, 'en')),
    skippedNames: plan.skippedNames,
});

/**
 * Apply a pack import atomically: build the combined list once and persist it
 * through the provided saver. If persistence fails, storage is untouched and a
 * storageFailed QuestPackError is thrown.
 */
export const applyQuestPackImport = (
    raw: unknown,
    currentQuests: QuestConfig[],
    save: (quests: QuestConfig[]) => boolean
): { result: QuestPackImportResult; updatedQuests?: QuestConfig[] } => {
    const current = Array.isArray(currentQuests) ? currentQuests : [];
    const plan = importQuestPack(raw, current);
    if (!plan.addedQuests.length) {
        return { result: toImportResult(plan) };
    }
    const combined = [...current, ...plan.addedQuests];
    if (!save(combined)) {
        throw new QuestPackError('storageFailed');
    }
    return { result: toImportResult(plan), updatedQuests: combined };
};
