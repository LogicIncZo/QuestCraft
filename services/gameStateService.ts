import type { GameState, LocalizedString, TableTurnRecord } from '../types';
import { MAX_TURN_HISTORY } from '../types';
import { logger } from './logger';
import { safeGetItem, safeRemoveItem, setVersionedItem, getVersionedItem } from './storageService';
import { mirrorToIndexedDb, removeLargeRecord } from './persistenceAdapter';
import { categoryForQuest } from '../utils/table';

const GAME_STATE_KEY = 'questcraft-game-state';
const GAME_SAVES_KEY = 'questcraft-game-saves';
const GAME_HISTORY_KEY = 'questcraft-game-history';
export const MAX_FINISHED_HISTORY = 50;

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
    /** Compact per-turn recap, absent on records saved before issue #102. */
    history?: TableTurnRecord[];
    /** Optional localized quest category used to derive debrief prompts. */
    category?: LocalizedString;
    /** Optional seat names from the finished table for per-player summaries. */
    playerNames?: string[];
}

const normalizeHistoryEntry = (entry: unknown): TableTurnRecord | null => {
    if (!entry || typeof entry !== 'object') return null;
    const raw = entry as Record<string, unknown>;
    if (typeof raw.playerName !== 'string' || typeof raw.title !== 'string') return null;
    return {
        turn: Number(raw.turn) || 1,
        playerId: Number(raw.playerId) || 0,
        playerName: raw.playerName,
        locIndex: Number.isFinite(Number(raw.locIndex)) ? Number(raw.locIndex) : undefined,
        space: typeof raw.space === 'string' ? raw.space : undefined,
        kind: (raw.kind as TableTurnRecord['kind']) || 'info',
        title: raw.title,
        choice: typeof raw.choice === 'string' ? raw.choice : undefined,
        outcome: typeof raw.outcome === 'string' ? raw.outcome : undefined,
        deltas: Array.isArray(raw.deltas)
            ? raw.deltas
                  .filter(
                      (delta): delta is Record<string, unknown> =>
                          !!delta && typeof delta === 'object'
                  )
                  .filter(
                      (delta) =>
                          typeof delta.name === 'string' && Number.isFinite(Number(delta.value))
                  )
                  .map((delta) => ({
                      name: String(delta.name),
                      value: Number(delta.value) || 0,
                      next: Number(delta.next) || 0,
                  }))
            : [],
    };
};

const normalizeHistoryRecord = (entry: unknown): FinishedGameRecord | null => {
    if (!entry || typeof entry !== 'object') return null;
    const raw = entry as Record<string, unknown>;
    const questKey = typeof raw.questKey === 'string' && raw.questKey ? raw.questKey : 'default';
    const completedAt = Number(raw.completedAt) || 0;
    const turns = Number(raw.turns) || 0;
    const questName =
        raw.questName && typeof raw.questName === 'object'
            ? (raw.questName as LocalizedString)
            : { en: questKey };
    const history = Array.isArray(raw.history)
        ? raw.history
              .map(normalizeHistoryEntry)
              .filter((record): record is TableTurnRecord => record !== null)
              .slice(-MAX_TURN_HISTORY)
        : undefined;
    return {
        id:
            typeof raw.id === 'string' && raw.id
                ? raw.id
                : `${questKey}:${completedAt}:${turns}`,
        questKey,
        questName,
        winnerName: typeof raw.winnerName === 'string' ? raw.winnerName : '',
        players: Number(raw.players) || 0,
        turns,
        completedAt,
        ...(history && history.length ? { history } : {}),
        ...(raw.category && typeof raw.category === 'object'
            ? { category: raw.category as LocalizedString }
            : {}),
        ...(Array.isArray(raw.playerNames) && raw.playerNames.length
            ? { playerNames: raw.playerNames.filter((n): n is string => typeof n === 'string') }
            : {}),
    };
};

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
    if (!Array.isArray(stored)) return [];
    return stored
        .map(normalizeHistoryRecord)
        .filter((entry): entry is FinishedGameRecord => entry !== null);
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
        const config = table?.questConfig;
        const category: LocalizedString | undefined = config
            ? config.metadata?.category || { en: categoryForQuest(config) }
            : undefined;
        const playerNames = Array.isArray(table?.players)
            ? table.players.map((player) => player.name).filter(Boolean)
            : [];
        const tableHistory = Array.isArray(table?.history)
            ? (table.history as TableTurnRecord[]).slice(-MAX_TURN_HISTORY)
            : [];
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
            ...(tableHistory.length ? { history: tableHistory } : {}),
            ...(category ? { category } : {}),
            ...(playerNames.length ? { playerNames } : {}),
        };
        writeHistory([record, ...history].slice(0, MAX_FINISHED_HISTORY));
        logger.info(`[GameState] Recorded finished game for "${key}".`);
    },

    /** Recent finished games, newest first. */
    listHistory(): FinishedGameRecord[] {
        return readHistory().sort((a, b) => b.completedAt - a.completedAt);
    },

    /** Clears finished-game history only; active saves and quests are untouched. */
    clearHistory(): void {
        safeRemoveItem(localStorage, GAME_HISTORY_KEY);
        void removeLargeRecord(GAME_HISTORY_KEY);
        logger.info('[GameState] Cleared finished-game history.');
    },

    /** Clears active saves (used by End game and reset flows). Keeps history. */
    clear(): void {
        logger.info('[GameState] Clearing active game saves from localStorage.');
        safeRemoveItem(localStorage, GAME_STATE_KEY);
        safeRemoveItem(localStorage, GAME_SAVES_KEY);
        void removeLargeRecord(GAME_SAVES_KEY);
    },
};
