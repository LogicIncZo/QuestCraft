import type { GameState, LocalizedString } from '../types';
import { logger } from './logger';
import { safeGetItem, safeRemoveItem, setVersionedItem, getVersionedItem } from './storageService';
import { mirrorToIndexedDb, removeLargeRecord } from './persistenceAdapter';

const GAME_STATE_KEY = 'questcraft-game-state';
const GAME_SAVES_KEY = 'questcraft-game-saves';
const GAME_HISTORY_KEY = 'questcraft-game-history';
const MAX_HISTORY = 10;

export interface SavedGameRecord {
    questKey: string;
    updatedAt: number;
    state: GameState;
}

export interface FinishedGameRecord {
    id: string;
    questKey: string;
    questName: LocalizedString;
    winnerName: string;
    players: number;
    turns: number;
    completedAt: number;
}

const stateKey = (state: GameState): string => state.questKey || state.table?.questKey || 'default';

const readSaves = (): SavedGameRecord[] => {
    const stored = getVersionedItem<SavedGameRecord[]>(localStorage, GAME_SAVES_KEY);
    if (Array.isArray(stored)) {
        return stored.filter((entry) => entry && typeof entry === 'object' && entry.state);
    }
    return [];
};

const writeSaves = (saves: SavedGameRecord[]): boolean => {
    const persisted = setVersionedItem(localStorage, GAME_SAVES_KEY, saves);
    void mirrorToIndexedDb(GAME_SAVES_KEY, saves);
    return persisted;
};

const writeHistory = (history: FinishedGameRecord[]): boolean => {
    const persisted = setVersionedItem(localStorage, GAME_HISTORY_KEY, history);
    void mirrorToIndexedDb(GAME_HISTORY_KEY, history);
    return persisted;
};

const readHistory = (): FinishedGameRecord[] => {
    const stored = getVersionedItem<FinishedGameRecord[]>(localStorage, GAME_HISTORY_KEY);
    return Array.isArray(stored)
        ? stored.filter((entry) => entry && typeof entry === 'object')
        : [];
};

const syncLegacy = (saves: SavedGameRecord[]): void => {
    if (saves.length) {
        setVersionedItem(localStorage, GAME_STATE_KEY, saves[0].state);
    } else {
        safeRemoveItem(localStorage, GAME_STATE_KEY);
    }
};

/**
 * One-time migration from the original single-slot save key. The legacy key
 * remains a mirror of the most recent active game for backwards compatibility.
 */
const loadAllSaves = (): SavedGameRecord[] => {
    const saves = readSaves();
    if (saves.length) return saves;

    if (getVersionedItem<unknown>(localStorage, GAME_SAVES_KEY) !== null) return saves;

    const legacy = getVersionedItem<GameState>(localStorage, GAME_STATE_KEY);
    if (!legacy || typeof legacy !== 'object') return saves;

    const migrated: SavedGameRecord[] = [
        {
            questKey: stateKey(legacy),
            updatedAt: Date.now(),
            state: legacy,
        },
    ];
    if (writeSaves(migrated)) {
        logger.info('[GameState] Migrated single-slot save into multi-save store.');
    }
    return migrated;
};

export const gameStateService = {
    save(state: GameState): void {
        logger.info('[GameState] Saving game state to localStorage.');
        logger.debug('[GameState] State being saved:', state);
        const saves = loadAllSaves();
        const key = stateKey(state);
        const latestUpdatedAt = saves.reduce((max, entry) => Math.max(max, entry.updatedAt), 0);
        const record: SavedGameRecord = {
            questKey: key,
            updatedAt: Math.max(Date.now(), latestUpdatedAt + 1),
            state,
        };
        const next = [record, ...saves.filter((entry) => entry.questKey !== key)].sort(
            (a, b) => b.updatedAt - a.updatedAt
        );
        const persisted = writeSaves(next);
        const legacyPersisted = setVersionedItem(localStorage, GAME_STATE_KEY, state);
        if (!persisted || !legacyPersisted) {
            logger.error(
                '[GameState] Game state could not be persisted (storage unavailable or full). Progress is kept in memory for this session only.'
            );
        }
    },

    load(): GameState | null {
        const state = getVersionedItem<GameState>(localStorage, GAME_STATE_KEY);
        if (state) {
            logger.info('[GameState] Loaded game state from localStorage.');
            logger.debug('[GameState] Loaded state:', state);
            return state;
        }
        if (safeGetItem(localStorage, GAME_STATE_KEY) === null) {
            logger.info('[GameState] No game state found in localStorage.');
        }
        return null;
    },

    /** Active saves for every quest, most recently updated first. */
    listSaves(): SavedGameRecord[] {
        return loadAllSaves().sort((a, b) => b.updatedAt - a.updatedAt);
    },

    /** Removes the active save for a single quest, keeping other quests. */
    remove(questKey: string): void {
        const saves = loadAllSaves();
        const next = saves.filter((entry) => entry.questKey !== questKey);
        if (next.length === saves.length) return;
        writeSaves(next);
        syncLegacy(next);
        logger.info(`[GameState] Removed saved game for "${questKey}".`);
    },

    /** Ends an active game: removes its save and records it in history. */
    complete(state: GameState): void {
        const key = stateKey(state);
        const saves = loadAllSaves();
        const next = saves.filter((entry) => entry.questKey !== key);
        writeSaves(next);
        syncLegacy(next);

        const table = state.table;
        const players = table?.players?.length || state.players?.length || 0;
        const winnerIndex = table?.winner ?? table?.current ?? state.currentPlayerIndex ?? 0;
        const winnerName =
            table?.players?.[winnerIndex]?.name || state.players?.[winnerIndex]?.name || '';
        const questName: LocalizedString = table?.questConfig?.name || { en: key };
        const history = readHistory();
        const completedAt = Date.now();
        const record: FinishedGameRecord = {
            id: `${key}:${completedAt}:${table?.turn ?? 0}`,
            questKey: key,
            questName,
            winnerName,
            players,
            turns: table?.turn || 0,
            completedAt,
        };
        writeHistory([record, ...history].slice(0, MAX_HISTORY));
        logger.info(`[GameState] Recorded finished game for "${key}".`);
    },

    /** Recent finished games, newest first. */
    listHistory(): FinishedGameRecord[] {
        return readHistory().sort((a, b) => b.completedAt - a.completedAt);
    },

    /** Clears active saves (used by End game and reset flows). Keeps history. */
    clear(): void {
        logger.info('[GameState] Clearing active game saves from localStorage.');
        safeRemoveItem(localStorage, GAME_STATE_KEY);
        safeRemoveItem(localStorage, GAME_SAVES_KEY);
        void removeLargeRecord(GAME_SAVES_KEY);
    },
};
