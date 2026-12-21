import { getVersionedItem, setVersionedItem } from './storageService';

export type SetupMode = 'multi' | 'single';

export interface TableSetup {
    mode: SetupMode;
    count: 2 | 3 | 4;
    names: string[];
}

export interface TablePreset extends TableSetup {
    id: string;
    name: string;
    updatedAt: number;
}

export const TABLE_PRESETS_STORAGE_KEY = 'questcraft-table-presets';
export const LAST_TABLE_SETUPS_STORAGE_KEY = 'questcraft-last-table-setups';
export const MAX_TABLE_PRESETS = 12;
export const MAX_SEATS = 4;
export const DEFAULT_SEAT_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];

const normalizeMode = (value: unknown): SetupMode => (value === 'single' ? 'single' : 'multi');

const normalizeCount = (value: unknown): 2 | 3 | 4 => {
    const numeric = Number(value);
    return numeric === 2 || numeric === 3 || numeric === 4 ? numeric : 3;
};

const normalizeNames = (value: unknown): string[] => {
    const source = Array.isArray(value) ? value : [];
    return DEFAULT_SEAT_NAMES.map((fallback, index) => {
        const raw = source[index];
        const trimmed = typeof raw === 'string' ? raw.trim().slice(0, 24) : '';
        return trimmed || fallback;
    });
};

/** Keeps only the safe seat-shape fields; no API keys or extra data are stored. */
export const sanitizeTableSetup = (value: unknown): TableSetup => {
    const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
    return {
        mode: normalizeMode(raw.mode),
        count: normalizeCount(raw.count),
        names: normalizeNames(raw.names),
    };
};

const normalizePreset = (value: unknown): TablePreset | null => {
    if (!value || typeof value !== 'object') return null;
    const raw = value as Record<string, unknown>;
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 40) : '';
    if (!name) return null;
    const id =
        typeof raw.id === 'string' && raw.id.trim()
            ? raw.id.trim()
            : `preset-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    return {
        id,
        name,
        ...sanitizeTableSetup(raw),
        updatedAt: Number(raw.updatedAt) || 0,
    };
};

const readPresets = (): TablePreset[] => {
    const stored = getVersionedItem<TablePreset[]>(localStorage, TABLE_PRESETS_STORAGE_KEY);
    if (!Array.isArray(stored)) return [];
    return stored
        .map(normalizePreset)
        .filter((preset): preset is TablePreset => preset !== null)
        .slice(0, MAX_TABLE_PRESETS);
};

const writePresets = (presets: TablePreset[]): boolean =>
    setVersionedItem(localStorage, TABLE_PRESETS_STORAGE_KEY, presets.slice(0, MAX_TABLE_PRESETS));

const readLastSetups = (): Record<string, TableSetup> => {
    const stored = getVersionedItem<Record<string, unknown>>(
        localStorage,
        LAST_TABLE_SETUPS_STORAGE_KEY
    );
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    const result: Record<string, TableSetup> = {};
    for (const [key, value] of Object.entries(stored)) {
        if (!key || !value || typeof value !== 'object') continue;
        result[key] = sanitizeTableSetup(value);
    }
    return result;
};

const writeLastSetups = (setups: Record<string, TableSetup>): boolean =>
    setVersionedItem(localStorage, LAST_TABLE_SETUPS_STORAGE_KEY, setups);

export const tablePresetService = {
    listPresets(): TablePreset[] {
        return readPresets();
    },

    savePreset(input: { id?: string; name: string } & Partial<TableSetup>): TablePreset | null {
        const name = (input.name || '').trim().slice(0, 40);
        if (!name) return null;
        const setup = sanitizeTableSetup(input);
        const presets = readPresets();
        const id = input.id?.trim() || `preset-${Date.now().toString(36)}`;
        const byId = presets.findIndex((preset) => preset.id === id);
        const byName = presets.findIndex(
            (preset) => preset.name.toLowerCase() === name.toLowerCase()
        );
        const targetIndex = byId >= 0 ? byId : byName;
        const preset: TablePreset = {
            id: targetIndex >= 0 ? presets[targetIndex].id : id,
            name,
            ...setup,
            updatedAt: Date.now(),
        };
        if (targetIndex >= 0) {
            presets[targetIndex] = preset;
        } else {
            presets.unshift(preset);
        }
        if (!writePresets(presets)) return null;
        return preset;
    },

    removePreset(id: string): boolean {
        const presets = readPresets();
        const next = presets.filter((preset) => preset.id !== id);
        if (next.length === presets.length) return false;
        return writePresets(next);
    },

    getLastSetup(questKey: string): TableSetup | null {
        if (!questKey) return null;
        const setup = readLastSetups()[questKey];
        return setup ? sanitizeTableSetup(setup) : null;
    },

    saveLastSetup(questKey: string, setup: Partial<TableSetup>): boolean {
        if (!questKey) return false;
        const setups = readLastSetups();
        setups[questKey] = sanitizeTableSetup(setup);
        return writeLastSetups(setups);
    },

    clearLastSetup(questKey: string): boolean {
        if (!questKey) return false;
        const setups = readLastSetups();
        if (!(questKey in setups)) return true;
        delete setups[questKey];
        return writeLastSetups(setups);
    },
};
