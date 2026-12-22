import { logger } from './logger';
import { safeGetItem, safeSetItem, safeRemoveItem } from './storageService';

export const IDB_NAME = 'questcraft-db';
export const IDB_STORE = 'records';
export const IDB_VERSION = 1;
export const MIGRATION_MARKER_KEY = 'questcraft-idb-migrated-v1';
const IDB_MIGRATION_MARKER = '__migration_v1__';

export const LARGE_RECORD_KEYS = [
    'questcraft-custom-quests',
    'questcraft-maker-draft',
    'questcraft-game-saves',
    'questcraft-game-history',
    'questcraft-ai-audit-log',
];

export type MigrationStatus = 'migrated' | 'already-migrated' | 'unavailable';

export interface LargeRecordRead<T> {
    value: T | null;
    source: 'indexeddb' | 'localstorage' | 'none';
}

export const isIndexedDbAvailable = (): boolean =>
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as any).indexedDB !== 'undefined' &&
    (globalThis as any).indexedDB !== null;

const requestToPromise = <T>(request: IDBRequest<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
    });

const openDatabase = (): Promise<IDBDatabase> => {
    if (!isIndexedDbAvailable()) {
        return Promise.reject(new Error('IndexedDB is not available'));
    }
    return new Promise((resolve, reject) => {
        let request: IDBOpenDBRequest;
        try {
            request = (globalThis as any).indexedDB.open(IDB_NAME, IDB_VERSION);
        } catch (error) {
            reject(error);
            return;
        }
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
                db.createObjectStore(IDB_STORE);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Could not open IndexedDB'));
        request.onblocked = () => reject(new Error('IndexedDB open blocked'));
    });
};

const idbGet = async <T>(key: string): Promise<T | null> => {
    const db = await openDatabase();
    try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const request = tx.objectStore(IDB_STORE).get(key);
        const result = await requestToPromise(request);
        return result === undefined || result === null ? null : (result as T);
    } finally {
        db.close?.();
    }
};

const idbPut = async (key: string, value: unknown): Promise<void> => {
    const db = await openDatabase();
    try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const request = tx.objectStore(IDB_STORE).put(value, key);
        await requestToPromise(request);
    } finally {
        db.close?.();
    }
};

const idbDelete = async (keys: string[]): Promise<void> => {
    const db = await openDatabase();
    try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        for (const key of keys) {
            await requestToPromise(store.delete(key));
        }
    } finally {
        db.close?.();
    }
};

/**
 * Best-effort mirror of a large record into IndexedDB. Returns false when
 * IndexedDB is unavailable or fails; callers keep the localStorage copy.
 */
export const mirrorToIndexedDb = async (key: string, value: unknown): Promise<boolean> => {
    if (!isIndexedDbAvailable()) return false;
    try {
        await idbPut(key, value);
        return true;
    } catch (error) {
        logger.warn(`[Persistence] Could not mirror "${key}" to IndexedDB.`, error);
        return false;
    }
};

/** Writes to localStorage and mirrors to IndexedDB; succeeds if either store works. */
export const writeLargeRecord = async (key: string, value: unknown): Promise<boolean> => {
    const serialized = JSON.stringify(value);
    const localOk = safeSetItem(localStorage, key, serialized);
    const idbOk = await mirrorToIndexedDb(key, value);
    return localOk || idbOk;
};

/** Reads from IndexedDB first, falling back to the localStorage copy. */
export const readLargeRecord = async <T>(key: string): Promise<LargeRecordRead<T>> => {
    if (isIndexedDbAvailable()) {
        try {
            const value = await idbGet<T>(key);
            if (value !== null) return { value, source: 'indexeddb' };
        } catch (error) {
            logger.warn(`[Persistence] Could not read "${key}" from IndexedDB.`, error);
        }
    }
    const raw = safeGetItem(localStorage, key);
    if (raw === null) return { value: null, source: 'none' };
    try {
        return { value: JSON.parse(raw) as T, source: 'localstorage' };
    } catch (error) {
        logger.error(`[Persistence] Failed to parse "${key}" from localStorage`, error);
        return { value: null, source: 'none' };
    }
};

/** Removes one record from the IndexedDB mirror without touching localStorage. */
export const deleteIndexedDbRecord = async (key: string): Promise<void> => {
    if (!isIndexedDbAvailable()) return;
    try {
        await idbDelete([key]);
    } catch (error) {
        logger.warn(`[Persistence] Could not delete "${key}" from IndexedDB.`, error);
    }
};

export const removeLargeRecord = async (key: string): Promise<void> => {
    safeRemoveItem(localStorage, key);
    if (!isIndexedDbAvailable()) return;
    try {
        await idbDelete([key]);
    } catch (error) {
        logger.warn(`[Persistence] Could not remove "${key}" from IndexedDB.`, error);
    }
};

/** Copies existing localStorage records into IndexedDB once. */
export const migrateLargeRecords = async (
    keys: string[] = LARGE_RECORD_KEYS
): Promise<MigrationStatus> => {
    if (!isIndexedDbAvailable()) return 'unavailable';
    try {
        if (safeGetItem(localStorage, MIGRATION_MARKER_KEY) === 'true') {
            return 'already-migrated';
        }
        const existingMarker = await idbGet<boolean>(IDB_MIGRATION_MARKER);
        if (existingMarker === true) {
            safeSetItem(localStorage, MIGRATION_MARKER_KEY, 'true');
            return 'already-migrated';
        }
        for (const key of keys) {
            const raw = safeGetItem(localStorage, key);
            if (!raw) continue;
            try {
                await idbPut(key, JSON.parse(raw));
            } catch (error) {
                logger.warn(
                    `[Persistence] Skipping malformed record "${key}" during migration.`,
                    error
                );
            }
        }
        await idbPut(IDB_MIGRATION_MARKER, true);
        safeSetItem(localStorage, MIGRATION_MARKER_KEY, 'true');
        logger.info('[Persistence] Migrated local records into IndexedDB.');
        return 'migrated';
    } catch (error) {
        logger.warn('[Persistence] IndexedDB migration unavailable; keeping localStorage.', error);
        return 'unavailable';
    }
};

/** Clears both IndexedDB records and localStorage copies (used by reset flows). */
export const clearLargeRecords = async (keys: string[] = LARGE_RECORD_KEYS): Promise<void> => {
    for (const key of [...keys, MIGRATION_MARKER_KEY]) {
        safeRemoveItem(localStorage, key);
    }
    if (!isIndexedDbAvailable()) return;
    try {
        await idbDelete(keys);
        await idbDelete([IDB_MIGRATION_MARKER]);
    } catch (error) {
        logger.warn('[Persistence] Could not clear IndexedDB records.', error);
    }
};
