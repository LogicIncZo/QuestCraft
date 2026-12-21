import { describe, it, expect, vi, afterEach } from 'vitest';
import { normalizeQuestConfig } from '../utils/questView';
import {
    applyQuestPackImport,
    createQuestPack,
    downloadQuestPack,
    importQuestPack,
    looksLikeQuestPack,
    parseQuestPack,
    QUEST_PACK_FORMAT,
    QUEST_PACK_VERSION,
    questPackErrorKey,
    questPackFilename,
    QuestPackError,
    serializeQuestPack,
    toImportResult,
} from '../services/questPackService';
import type { QuestConfig } from '../types';

const makeQuest = (name: string): QuestConfig =>
    normalizeQuestConfig({
        name: { en: name },
        description: { en: `${name} description` },
        resources: [{ name: { en: 'Money' }, icon: 'MoneyIcon', initialValue: 100 }],
        board: {
            locations: [
                { name: { en: 'Start' }, description: { en: 'Begin' }, type: 'START' },
                { name: { en: 'Market' }, description: { en: 'Trade' }, type: 'PROPERTY' },
                { name: { en: 'Chance' }, description: { en: 'Fate' }, type: 'CHANCE' },
                { name: { en: 'Jail' }, description: { en: 'Held' }, type: 'JAIL' },
            ],
        },
    });

const expectPackError = (fn: () => unknown, code: string) => {
    try {
        fn();
        throw new Error('expected QuestPackError');
    } catch (error) {
        expect(error).toBeInstanceOf(QuestPackError);
        expect((error as QuestPackError).code).toBe(code);
    }
};

const validPack = (overrides: Record<string, unknown> = {}) => ({
    format: QUEST_PACK_FORMAT,
    version: QUEST_PACK_VERSION,
    metadata: {
        name: 'Classroom Unit',
        description: 'Three lessons',
        language: 'en',
    },
    exportedAt: '2026-05-12T14:30:00.000Z',
    quests: [makeQuest('Alpha Quest'), makeQuest('Beta Quest')],
    ...overrides,
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('quest pack format (issue #115)', () => {
    it('creates a versioned pack with metadata and normalized quests', () => {
        const pack = createQuestPack([makeQuest('Alpha Quest')], {
            name: '  Classroom Unit  ',
            description: '  Three lessons  ',
            language: 'es',
        });
        expect(pack.format).toBe('questcraft-quest-pack');
        expect(pack.version).toBe(1);
        expect(pack.metadata).toEqual({
            name: 'Classroom Unit',
            description: 'Three lessons',
            language: 'es',
        });
        expect(pack.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(pack.quests).toHaveLength(1);
        expect(pack.quests[0].name).toEqual({ en: 'Alpha Quest' });
        expect(pack.quests[0].resources).toHaveLength(1);
    });

    it('serializes and parses round-trip packs and detects pack shapes', () => {
        const pack = createQuestPack([makeQuest('Alpha Quest')], {
            name: 'Classroom Unit',
            language: 'en',
        });
        const json = serializeQuestPack(pack);
        const parsed = parseQuestPack(JSON.parse(json));
        expect(parsed.metadata).toEqual({
            name: 'Classroom Unit',
            description: '',
            language: 'en',
        });
        expect(parsed.quests).toHaveLength(1);
        expect(looksLikeQuestPack(JSON.parse(json))).toBe(true);
        expect(looksLikeQuestPack(makeQuest('Single'))).toBe(false);
        expect(looksLikeQuestPack({ format: QUEST_PACK_FORMAT })).toBe(true);
        expect(looksLikeQuestPack(null)).toBe(false);
        expect(looksLikeQuestPack([])).toBe(false);
    });

    it('builds safe pack filenames', () => {
        expect(questPackFilename({ name: 'Classroom Unit A' })).toBe(
            'classroom-unit-a.questpack.json'
        );
        expect(questPackFilename({ name: '   ' })).toBe('quest-pack.questpack.json');
        expect(questPackFilename({ name: 'Civics: Trade & Trust' })).toBe(
            'civics-trade-trust.questpack.json'
        );
    });

    it('rejects wrong formats, versions, metadata and empty packs with clear codes', () => {
        expectPackError(() => parseQuestPack(null), 'invalidShape');
        expectPackError(() => parseQuestPack([]), 'invalidShape');
        expectPackError(() => parseQuestPack({ format: 'other', version: 1 }), 'invalidShape');
        expectPackError(() => parseQuestPack(validPack({ version: '1' })), 'invalidShape');
        expectPackError(() => parseQuestPack(validPack({ version: 2 })), 'unsupportedVersion');
        expectPackError(() => parseQuestPack(validPack({ version: 0 })), 'unsupportedVersion');
        expectPackError(() => parseQuestPack(validPack({ metadata: null })), 'invalidMetadata');
        expectPackError(
            () => parseQuestPack(validPack({ metadata: { name: '', language: 'en' } })),
            'invalidMetadata'
        );
        expectPackError(
            () => parseQuestPack(validPack({ metadata: { name: 'Pack', language: 'fr' } })),
            'invalidMetadata'
        );
        expectPackError(
            () =>
                parseQuestPack(
                    validPack({
                        metadata: { name: 'Pack', language: 'en', description: 42 },
                    })
                ),
            'invalidMetadata'
        );
        expectPackError(() => parseQuestPack(validPack({ quests: [] })), 'emptyPack');
        expectPackError(() => parseQuestPack(validPack({ quests: 'none' })), 'invalidShape');
        expectPackError(() => createQuestPack([], { name: 'Empty', language: 'en' }), 'emptyPack');
        expect(questPackErrorKey('unsupportedVersion')).toBe('questPackErrorVersion');
        expect(questPackErrorKey('storageFailed')).toBe('questPackErrorStorage');
        expect(questPackErrorKey('emptyPack')).toBe('questPackErrorEmpty');
        expect(questPackErrorKey('invalidMetadata')).toBe('questPackErrorMetadata');
        expect(questPackErrorKey('invalidShape')).toBe('questPackErrorShape');
    });

    it('plans an import with duplicate skipping, normalization and failure counting', () => {
        const existing = [makeQuest('Alpha Quest')];
        const raw = validPack({
            quests: [
                makeQuest('Alpha Quest'),
                makeQuest('Beta Quest'),
                makeQuest('Beta Quest'),
                { name: { en: 'Broken Quest' } },
                'not a quest',
                { ...makeQuest('Gamma Quest'), extra: 'ignored' },
            ],
        });
        const plan = importQuestPack(raw, existing);
        expect(plan.metadata.name).toBe('Classroom Unit');
        expect(plan.addedQuests.map((q) => q.name.en)).toEqual(['Beta Quest', 'Gamma Quest']);
        expect(plan.skippedNames).toEqual(['Alpha Quest', 'Beta Quest']);
        expect(plan.failed).toHaveLength(2);
        expect(plan.failed.map((entry) => entry.index)).toEqual([3, 4]);
        // Imported quests are normalized and extra fields are dropped.
        expect((plan.addedQuests[1] as unknown as Record<string, unknown>).extra).toBeUndefined();
        expect(plan.addedQuests[1].board.locations).toHaveLength(4);
        // Existing input is not mutated.
        expect(existing).toHaveLength(1);
        const result = toImportResult(plan);
        expect(result).toMatchObject({
            packName: 'Classroom Unit',
            added: 2,
            skipped: 2,
            failed: 2,
            addedNames: ['Beta Quest', 'Gamma Quest'],
            skippedNames: ['Alpha Quest', 'Beta Quest'],
        });
    });

    it('applies imports atomically and surfaces storage failures without corrupting state', () => {
        const existing = [makeQuest('Alpha Quest')];
        const raw = validPack({
            quests: [makeQuest('Alpha Quest'), makeQuest('Beta Quest')],
        });
        const save = vi.fn(() => true);
        const applied = applyQuestPackImport(raw, existing, save);
        expect(save).toHaveBeenCalledTimes(1);
        expect(applied.result).toMatchObject({ added: 1, skipped: 1, failed: 0 });
        expect(applied.updatedQuests?.map((q) => q.name.en)).toEqual(['Alpha Quest', 'Beta Quest']);
        expect(existing).toHaveLength(1);

        const failingSave = vi.fn(() => false);
        expectPackError(() => applyQuestPackImport(raw, existing, failingSave), 'storageFailed');
        expect(failingSave).toHaveBeenCalledTimes(1);
        expect(existing).toHaveLength(1);

        // No new quests means no write at all (e.g. duplicate-only pack).
        const noWrite = vi.fn(() => true);
        const skipped = applyQuestPackImport(
            validPack({ quests: [makeQuest('Alpha Quest')] }),
            existing,
            noWrite
        );
        expect(noWrite).not.toHaveBeenCalled();
        expect(skipped.result).toMatchObject({ added: 0, skipped: 1 });
        expect(skipped.updatedQuests).toBeUndefined();

        expectPackError(
            () => applyQuestPackImport(validPack({ version: 9 }), existing, save),
            'unsupportedVersion'
        );
    });

    it('downloads pack JSON through a Blob with the expected filename', async () => {
        const pack = createQuestPack([makeQuest('Alpha Quest')], {
            name: 'Classroom Unit',
            description: 'Share with another class',
            language: 'en',
        });
        const blobs: Blob[] = [];
        const createObjectURL = vi.fn((blob: Blob) => {
            blobs.push(blob);
            return 'blob:quest-pack';
        });
        const revokeObjectURL = vi.fn();
        const origCreate = URL.createObjectURL;
        const origRevoke = URL.revokeObjectURL;
        URL.createObjectURL = createObjectURL;
        URL.revokeObjectURL = revokeObjectURL;
        let downloaded: { filename: string; href: string } | null = null;
        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(function (this: HTMLAnchorElement) {
                downloaded = { filename: this.download, href: this.href };
            });
        try {
            downloadQuestPack(pack);
            expect(createObjectURL).toHaveBeenCalledTimes(1);
            expect(blobs[0].type).toContain('application/json');
            expect(downloaded).toEqual({
                filename: 'classroom-unit.questpack.json',
                href: 'blob:quest-pack',
            });
            expect(revokeObjectURL).toHaveBeenCalledWith('blob:quest-pack');
            const content = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.readAsText(blobs[0]);
            });
            const parsed = JSON.parse(content);
            expect(parsed.format).toBe(QUEST_PACK_FORMAT);
            expect(parsed.version).toBe(QUEST_PACK_VERSION);
            expect(parsed.metadata.name).toBe('Classroom Unit');
            expect(parsed.quests[0].name.en).toBe('Alpha Quest');
        } finally {
            clickSpy.mockRestore();
            URL.createObjectURL = origCreate;
            URL.revokeObjectURL = origRevoke;
        }
    });
});
