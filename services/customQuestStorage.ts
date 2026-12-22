import type { QuestConfig } from '../types';
import { safeGetItem, safeSetItem } from './storageService';
import { logger } from './logger';
import { mirrorToIndexedDb } from './persistenceAdapter';

export const CUSTOM_QUESTS_STORAGE_KEY = 'questcraft-custom-quests';

export function loadCustomQuests(): QuestConfig[] {
    const raw = safeGetItem(localStorage, CUSTOM_QUESTS_STORAGE_KEY);
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as QuestConfig[]) : [];
    } catch (error) {
        logger.error('[CustomQuests] Failed to parse saved custom quests', error);
        return [];
    }
}

export function saveCustomQuests(quests: QuestConfig[]): boolean {
    const persisted = safeSetItem(localStorage, CUSTOM_QUESTS_STORAGE_KEY, JSON.stringify(quests));
    if (!persisted) return false;
    void mirrorToIndexedDb(CUSTOM_QUESTS_STORAGE_KEY, quests);
    return true;
}
