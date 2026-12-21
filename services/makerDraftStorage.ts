import type { LanguageCode, QuestConfig } from '../types';
import { normalizeQuestConfig } from '../utils/questView';
import { mirrorToIndexedDb, removeLargeRecord } from './persistenceAdapter';
import { safeGetItem, safeSetItem } from './storageService';
import { logger } from './logger';

export const MAKER_DRAFT_STORAGE_KEY = 'questcraft-maker-draft';
export const MAKER_DRAFT_VERSION = 1;

export const MAKER_DRAFT_TABS = [
    'Overview',
    'Resources',
    'Board',
    'Cards',
    'Scenarios',
] as const;

export type MakerDraftTab = (typeof MAKER_DRAFT_TABS)[number];
export type MakerDraftStep = 'brief' | 'studio';

const SUPPORTED_LANGUAGES: LanguageCode[] = ['en', 'es', 'hi', 'ta'];

export interface MakerBriefState {
    idea: string;
    ageGroup: string;
    numLocations: number;
    numScenarios: number;
    positivity: number;
    groundingInReality: boolean;
    supportedLanguages: LanguageCode[];
}

export interface MakerDraftRecord {
    version: typeof MAKER_DRAFT_VERSION;
    savedAt: number;
    draft: QuestConfig;
    tab: MakerDraftTab;
    step: MakerDraftStep;
    brief: MakerBriefState;
}

export interface MakerDraftInput {
    draft: QuestConfig;
    tab: MakerDraftTab;
    step: MakerDraftStep;
    brief?: Partial<MakerBriefState>;
    savedAt?: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const clampNumber = (
    value: unknown,
    fallback: number,
    min: number,
    max: number
): number => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
};

const parseBrief = (raw: unknown): MakerBriefState => {
    const source = isRecord(raw) ? raw : {};
    const languages = Array.isArray(source.supportedLanguages)
        ? source.supportedLanguages.filter(
              (lang): lang is LanguageCode =>
                  typeof lang === 'string' && SUPPORTED_LANGUAGES.includes(lang as LanguageCode)
          )
        : [];
    const uniqueLanguages = Array.from(new Set(languages));
    return {
        idea: typeof source.idea === 'string' ? source.idea : '',
        ageGroup:
            typeof source.ageGroup === 'string' && source.ageGroup.trim()
                ? source.ageGroup
                : 'any',
        numLocations: Math.round(clampNumber(source.numLocations, 20, 12, 40)),
        numScenarios: Math.round(clampNumber(source.numScenarios, 1, 0, 3)),
        positivity: clampNumber(source.positivity, 0.5, 0, 1),
        groundingInReality: Boolean(source.groundingInReality),
        supportedLanguages: uniqueLanguages.length ? uniqueLanguages : ['en'],
    };
};

/**
 * Reads the autosaved Quest Maker draft. Legacy or malformed records are
 * ignored so opening Quest Maker never fails because of stale browser data.
 */
export function loadMakerDraft(): MakerDraftRecord | null {
    const raw = safeGetItem(localStorage, MAKER_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) return null;
        if (parsed.version !== MAKER_DRAFT_VERSION) return null;
        if (parsed.step !== 'brief' && parsed.step !== 'studio') return null;
        if (
            typeof parsed.tab !== 'string' ||
            !(MAKER_DRAFT_TABS as readonly string[]).includes(parsed.tab)
        ) {
            return null;
        }
        if (!isRecord(parsed.draft)) return null;
        const board = parsed.draft.board;
        if (!isRecord(board) || !Array.isArray(board.locations) || board.locations.length === 0) {
            return null;
        }
        const draft = normalizeQuestConfig(parsed.draft);
        const savedAt = Number(parsed.savedAt);
        return {
            version: MAKER_DRAFT_VERSION,
            savedAt: Number.isFinite(savedAt) && savedAt > 0 ? savedAt : Date.now(),
            draft,
            tab: parsed.tab as MakerDraftTab,
            step: parsed.step,
            brief: parseBrief(parsed.brief),
        };
    } catch (error) {
        logger.warn('[MakerDraft] Ignoring malformed saved draft.', error);
        return null;
    }
}

/** Persists the active draft, its studio tab/step and brief metadata. */
export function saveMakerDraft(input: MakerDraftInput): boolean {
    const record: MakerDraftRecord = {
        version: MAKER_DRAFT_VERSION,
        savedAt: input.savedAt ?? Date.now(),
        draft: input.draft,
        tab: input.tab,
        step: input.step,
        brief: parseBrief(input.brief),
    };
    const persisted = safeSetItem(localStorage, MAKER_DRAFT_STORAGE_KEY, JSON.stringify(record));
    void mirrorToIndexedDb(MAKER_DRAFT_STORAGE_KEY, record);
    return persisted;
}

/** Clears the draft marker from localStorage and the IndexedDB mirror. */
export function clearMakerDraft(): void {
    void removeLargeRecord(MAKER_DRAFT_STORAGE_KEY);
}

export function hasMakerDraft(): boolean {
    return Boolean(safeGetItem(localStorage, MAKER_DRAFT_STORAGE_KEY));
}
