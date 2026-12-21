import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    clearLargeRecords,
    isIndexedDbAvailable,
    LARGE_RECORD_KEYS,
    migrateLargeRecords,
    MIGRATION_MARKER_KEY,
    readLargeRecord,
    removeLargeRecord,
    writeLargeRecord,
} from '../services/persistenceAdapter';

const makeRequest = () => {
    const req: any = {
        result: undefined,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
    };
    req.succeed = (result: any) => {
        req.result = result;
        req.onsuccess?.({ target: req });
    };
    req.fail = (error: any) => {
        req.error = error;
        req.onerror?.({ target: req });
    };
    return req;
};

class FakeObjectStore {
    constructor(
        private data: Map<string, any>,
        private counter: { puts: number }
    ) {}
    put(value: any, key: string) {
        const req = makeRequest();
        queueMicrotask(() => {
            this.counter.puts++;
            this.data.set(key, value);
            req.succeed(key);
        });
        return req;
    }
    get(key: string) {
        const req = makeRequest();
        queueMicrotask(() => req.succeed(this.data.get(key)));
        return req;
    }
    delete(key: string) {
        const req = makeRequest();
        queueMicrotask(() => {
            this.data.delete(key);
            req.succeed(undefined);
        });
        return req;
    }
    clear() {
        const req = makeRequest();
        queueMicrotask(() => {
            this.data.clear();
            req.succeed(undefined);
        });
        return req;
    }
}

class FakeDatabase {
    stores = new Map<string, Map<string, any>>();
    counter = { puts: 0 };
    objectStoreNames = {
        contains: (name: string) => this.stores.has(name),
    };
    createObjectStore(name: string) {
        const data = new Map<string, any>();
        this.stores.set(name, data);
        return {};
    }
    transaction() {
        return {
            objectStore: (name: string) =>
                new FakeObjectStore(this.stores.get(name) ?? new Map(), this.counter),
            oncomplete: null,
            onerror: null,
        };
    }
    close() {}
}

class FakeIndexedDbFactory {
    db: FakeDatabase | null = null;
    open() {
        if (!this.db) this.db = new FakeDatabase();
        const db = this.db;
        const req = makeRequest();
        queueMicrotask(() => {
            req.result = db;
            req.onupgradeneeded?.({ target: req });
            req.onsuccess?.({ target: req });
        });
        return req;
    }
}

const originalIndexedDb = (globalThis as any).indexedDB;

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
});

afterEach(() => {
    if (originalIndexedDb === undefined) {
        delete (globalThis as any).indexedDB;
    } else {
        (globalThis as any).indexedDB = originalIndexedDb;
    }
});

describe('IndexedDB persistence adapter (issue #23)', () => {
    it('falls back to localStorage when IndexedDB is unavailable', async () => {
        delete (globalThis as any).indexedDB;
        expect(isIndexedDbAvailable()).toBe(false);

        const wrote = await writeLargeRecord('questcraft-custom-quests', [
            { name: { en: 'Offline quest' } },
        ]);
        expect(wrote).toBe(true);
        expect(localStorage.getItem('questcraft-custom-quests')).toContain('Offline quest');

        const record = await readLargeRecord<{ name: { en: string } }[]>(
            'questcraft-custom-quests'
        );
        expect(record.source).toBe('localstorage');
        expect(record.value?.[0].name.en).toBe('Offline quest');

        expect(await migrateLargeRecords()).toBe('unavailable');
        expect(localStorage.getItem(MIGRATION_MARKER_KEY)).toBeNull();

        await removeLargeRecord('questcraft-custom-quests');
        expect((await readLargeRecord('questcraft-custom-quests')).source).toBe('none');
    });

    it('falls back to localStorage when IndexedDB operations fail', async () => {
        const failing = {
            open() {
                const req = makeRequest();
                queueMicrotask(() => req.fail(new Error('IndexedDB blocked')));
                return req;
            },
        };
        (globalThis as any).indexedDB = failing;
        expect(isIndexedDbAvailable()).toBe(true);

        localStorage.setItem('questcraft-game-saves', JSON.stringify([{ questKey: 'a' }]));
        const record = await readLargeRecord('questcraft-game-saves');
        expect(record.source).toBe('localstorage');
        expect(record.value).toEqual([{ questKey: 'a' }]);

        expect(await writeLargeRecord('questcraft-game-saves', [{ questKey: 'b' }])).toBe(true);
        expect(localStorage.getItem('questcraft-game-saves')).toContain('"questKey":"b"');
        expect(await migrateLargeRecords()).toBe('unavailable');
    });

    it('migrates existing localStorage records into IndexedDB exactly once', async () => {
        const fake = new FakeIndexedDbFactory();
        (globalThis as any).indexedDB = fake;
        expect(isIndexedDbAvailable()).toBe(true);

        localStorage.setItem(
            'questcraft-custom-quests',
            JSON.stringify([{ name: { en: 'Migrated quest' } }])
        );
        localStorage.setItem(
            'questcraft-game-saves',
            JSON.stringify([
                { questKey: '/quests/a', updatedAt: 10, state: { questKey: '/quests/a' } },
            ])
        );
        localStorage.setItem('questcraft-ai-audit-log', JSON.stringify([{ id: 'log-1' }]));

        expect(await migrateLargeRecords()).toBe('migrated');
        expect(localStorage.getItem(MIGRATION_MARKER_KEY)).toBe('true');
        expect(LARGE_RECORD_KEYS).toEqual(
            expect.arrayContaining(['questcraft-custom-quests', 'questcraft-game-saves'])
        );

        const putsAfterMigration = fake.db!.counter.puts;
        const quests = await readLargeRecord<{ name: { en: string } }[]>(
            'questcraft-custom-quests'
        );
        expect(quests.source).toBe('indexeddb');
        expect(quests.value?.[0].name.en).toBe('Migrated quest');
        const saves = await readLargeRecord<{ questKey: string }[]>('questcraft-game-saves');
        expect(saves.value?.[0].questKey).toBe('/quests/a');

        expect(await migrateLargeRecords()).toBe('already-migrated');
        expect(fake.db!.counter.puts).toBe(putsAfterMigration);
    });

    it('mirrors new writes to IndexedDB and keeps localStorage synchronized', async () => {
        const fake = new FakeIndexedDbFactory();
        (globalThis as any).indexedDB = fake;

        expect(
            await writeLargeRecord('questcraft-game-saves', [
                { questKey: '/quests/a', updatedAt: 1 },
            ])
        ).toBe(true);
        expect(localStorage.getItem('questcraft-game-saves')).toContain('/quests/a');

        localStorage.removeItem('questcraft-game-saves');
        const record = await readLargeRecord<{ questKey: string }[]>('questcraft-game-saves');
        expect(record.source).toBe('indexeddb');
        expect(record.value?.[0].questKey).toBe('/quests/a');

        await removeLargeRecord('questcraft-game-saves');
        expect(localStorage.getItem('questcraft-game-saves')).toBeNull();
        expect((await readLargeRecord('questcraft-game-saves')).source).toBe('none');

        await writeLargeRecord('questcraft-game-saves', [{ questKey: '/quests/b' }]);
        await clearLargeRecords();
        expect((await readLargeRecord('questcraft-game-saves')).source).toBe('none');
    });

    it('recovers the IndexedDB migration marker if localStorage was cleared', async () => {
        const fake = new FakeIndexedDbFactory();
        (globalThis as any).indexedDB = fake;

        localStorage.setItem('questcraft-custom-quests', JSON.stringify([]));
        expect(await migrateLargeRecords()).toBe('migrated');
        localStorage.removeItem(MIGRATION_MARKER_KEY);

        const putsBefore = fake.db!.counter.puts;
        expect(await migrateLargeRecords()).toBe('already-migrated');
        expect(fake.db!.counter.puts).toBe(putsBefore);
        expect(localStorage.getItem(MIGRATION_MARKER_KEY)).toBe('true');
    });
});
