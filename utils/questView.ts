import type {
    BoardLocation,
    Choice,
    FooterSection,
    LanguageCode,
    LocalizedString,
    ManagedScenario,
    QuestConfig,
    QuestDifficulty,
    QuestMetadata,
    ResourceChange,
    ResourceDefinition,
} from '../types';
import { BoardLocationType } from '../types';
import { getLocalizedString } from './localization';
import { accentForQuest, categoryForQuest, deedColor } from './table';

export class QuestValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'QuestValidationError';
    }
}

const toLocalized = (value: unknown, fallback = ''): LocalizedString => {
    if (typeof value === 'string') return { en: value };
    if (value && typeof value === 'object') {
        const entries = Object.entries(value as Record<string, unknown>).filter(
            ([, v]) => typeof v === 'string'
        ) as [string, string][];
        if (entries.length) return Object.fromEntries(entries);
    }
    return { en: fallback };
};

const normalizeChanges = (list: unknown): ResourceChange[] => {
    if (!Array.isArray(list)) return [];
    return list
        .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
        .filter((c) => c.name != null && Number.isFinite(Number(c.value)))
        .map((c) => ({ name: String(c.name), value: Number(c.value) }));
};

const normalizeChoice = (choice: unknown): Choice => {
    const c = (choice && typeof choice === 'object' ? choice : {}) as Record<string, unknown>;
    const outcome = (c.outcome && typeof c.outcome === 'object' ? c.outcome : {}) as Record<
        string,
        unknown
    >;
    return {
        text: toLocalized(c.text, 'Choose'),
        outcome: {
            explanation: toLocalized(outcome.explanation, ''),
            resourceChanges: normalizeChanges(outcome.resourceChanges),
        },
    };
};

const normalizeScenario = (raw: unknown, key: string, index: number): ManagedScenario => {
    const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const rawChoices = Array.isArray(s.choices) ? s.choices.map(normalizeChoice) : [];
    const choices = [rawChoices[0], rawChoices[1]].filter(Boolean) as Choice[];
    if (!choices.length) {
        choices.push(
            {
                text: { en: 'Lean in' },
                outcome: { explanation: { en: 'You commit to the moment.' }, resourceChanges: [] },
            },
            {
                text: { en: 'Hold back' },
                outcome: { explanation: { en: 'You keep your distance.' }, resourceChanges: [] },
            }
        );
    }
    while (choices.length < 2) choices.push(choices[0]);
    return {
        id: typeof s.id === 'string' && s.id ? s.id : `${key}-${index}`,
        title: toLocalized(s.title, key),
        description: toLocalized(s.description, ''),
        choices: [choices[0], choices[1]] as [Choice, Choice],
        sourceUrl: typeof s.sourceUrl === 'string' ? s.sourceUrl : undefined,
        sourceTitle: s.sourceTitle ? toLocalized(s.sourceTitle) : undefined,
        custom: Boolean(s.custom),
        enabled: s.enabled !== false,
    };
};

const normalizeChanceCard = (raw: unknown) => {
    const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return {
        description: toLocalized(c.description, ''),
        resourceChanges: normalizeChanges(c.resourceChanges),
    };
};

const normalizeFooter = (raw: unknown): FooterSection => {
    const f = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return {
        title: toLocalized(f.title, ''),
        content: toLocalized(f.content, ''),
    };
};

const RESOURCE_ICONS: ResourceDefinition['icon'][] = ['MoneyIcon', 'TimeIcon', 'InfoIcon'];
const RESOURCE_COLORS = ['bg-green-500', 'bg-blue-500', 'bg-purple-500', 'bg-amber-600'];
const PLAYER_COLORS = ['text-orange-500', 'text-cyan-500', 'text-lime-500', 'text-fuchsia-500'];

const DIFFICULTY_ALIASES: Record<string, QuestDifficulty> = {
    introductory: 'introductory',
    beginner: 'introductory',
    easy: 'introductory',
    intermediate: 'intermediate',
    medium: 'intermediate',
    moderate: 'intermediate',
    advanced: 'advanced',
    hard: 'advanced',
    expert: 'advanced',
};

const normalizeDifficulty = (value: unknown): QuestDifficulty | undefined => {
    if (typeof value !== 'string') return undefined;
    return DIFFICULTY_ALIASES[value.trim().toLowerCase()];
};

const clampPlayers = (value: unknown): number | undefined => {
    const number = Number(value);
    if (!Number.isFinite(number)) return undefined;
    return Math.min(8, Math.max(1, Math.round(number)));
};

const LOCALIZED_LIST_LANGUAGES: LanguageCode[] = ['en', 'es', 'hi', 'ta'];

const normalizeLocalizedList = (value: unknown): LocalizedString[] => {
    const items = Array.isArray(value) ? value : value == null ? [] : [value];
    const seen = new Set<string>();
    const result: LocalizedString[] = [];
    for (const item of items) {
        const raw =
            typeof item === 'string'
                ? { en: item }
                : item && typeof item === 'object'
                  ? (item as Record<string, unknown>)
                  : null;
        if (!raw) continue;
        const localized: LocalizedString = {};
        for (const code of LOCALIZED_LIST_LANGUAGES) {
            const candidate = raw[code];
            if (typeof candidate === 'string' && candidate.trim()) {
                localized[code] = candidate.trim();
            }
        }
        if (!Object.keys(localized).length) continue;
        const key = JSON.stringify(localized);
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(localized);
    }
    return result;
};

export const localizedList = (
    list: LocalizedString[] | undefined,
    language: LanguageCode
): string[] =>
    (list || [])
        .map((item) => getLocalizedString(item, language).trim())
        .filter((entry) => entry.length > 0);

export const debriefPromptsFor = (config: QuestConfig, language: LanguageCode): string[] =>
    localizedList(config.metadata?.debriefPrompts, language);

const normalizeMetadata = (input: Record<string, any>): QuestMetadata | undefined => {
    const raw =
        input.metadata && typeof input.metadata === 'object'
            ? (input.metadata as Record<string, unknown>)
            : input;
    const metadata: QuestMetadata = {};

    const rawCategory = raw.category ?? input.category;
    if (rawCategory !== undefined && rawCategory !== null) {
        const category = toLocalized(rawCategory);
        if (getLocalizedString(category, 'en').trim()) metadata.category = category;
    }

    const difficulty = normalizeDifficulty(raw.difficulty ?? input.difficulty);
    if (difficulty) metadata.difficulty = difficulty;

    const rawTags = raw.tags ?? input.tags;
    if (Array.isArray(rawTags)) {
        const seen = new Set<string>();
        const tags: string[] = [];
        for (const entry of rawTags) {
            if (typeof entry !== 'string') continue;
            const tag = entry.trim();
            if (!tag) continue;
            const key = tag.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            tags.push(tag);
        }
        if (tags.length) metadata.tags = tags;
    }

    const minPlayers = clampPlayers(raw.minPlayers);
    const maxPlayers = clampPlayers(raw.maxPlayers);
    if (minPlayers !== undefined || maxPlayers !== undefined) {
        const low = minPlayers ?? maxPlayers ?? 2;
        const high = maxPlayers ?? minPlayers ?? 4;
        metadata.minPlayers = Math.min(low, high);
        metadata.maxPlayers = Math.max(low, high);
    }

    const duration = Number(raw.durationMinutes);
    if (Number.isFinite(duration) && duration > 0) {
        metadata.durationMinutes = Math.round(duration);
    }

    const learningObjectives = normalizeLocalizedList(raw.learningObjectives);
    if (learningObjectives.length) metadata.learningObjectives = learningObjectives;

    const debriefPrompts = normalizeLocalizedList(raw.debriefPrompts);
    if (debriefPrompts.length) metadata.debriefPrompts = debriefPrompts;

    return Object.keys(metadata).length ? metadata : undefined;
};

/**
 * Validates and normalises a raw quest JSON document (import, custom storage,
 * maker output) into the production QuestConfig shape. Throws
 * QuestValidationError with a sentence-case message when required pieces are
 * missing.
 */
export const normalizeQuestConfig = (raw: unknown): QuestConfig => {
    if (!raw || typeof raw !== 'object') {
        throw new QuestValidationError(
            'A quest needs a name, a board with locations, and at least one resource.'
        );
    }
    const input = raw as Record<string, any>;
    const name = toLocalized(input.name);
    if (!getLocalizedString(name, 'en').trim()) {
        throw new QuestValidationError(
            'A quest needs a name, a board with locations, and at least one resource.'
        );
    }
    if (!input.board || !Array.isArray(input.board.locations) || !input.board.locations.length) {
        throw new QuestValidationError(
            'A quest needs a board with at least one location. Check board.locations.'
        );
    }
    if (!Array.isArray(input.resources) || !input.resources.length) {
        throw new QuestValidationError('A quest needs at least one resource.');
    }

    const resources: ResourceDefinition[] = input.resources.map((r: any, i: number) => {
        const initial = Number(r?.initialValue);
        const safeInitial = Number.isFinite(initial) ? initial : 100;
        const minimum = Number(r?.minimumValue);
        const maximum = Number(r?.maximumValue);
        return {
            name: toLocalized(r?.name, `Resource ${i + 1}`),
            icon: RESOURCE_ICONS.includes(r?.icon) ? r.icon : RESOURCE_ICONS[i % 3],
            barColor:
                typeof r?.barColor === 'string' && r.barColor
                    ? r.barColor
                    : RESOURCE_COLORS[i % RESOURCE_COLORS.length],
            initialValue: safeInitial,
            ...(Number.isFinite(minimum) ? { minimumValue: minimum } : {}),
            ...(Number.isFinite(maximum) ? { maximumValue: maximum } : {}),
        };
    });

    const locations: BoardLocation[] = input.board.locations.map((l: any, i: number) => {
        const type = Object.values(BoardLocationType).includes(l?.type)
            ? (l.type as BoardLocationType)
            : BoardLocationType.PROPERTY;
        return {
            name: toLocalized(l?.name, `Space ${i + 1}`),
            description: toLocalized(l?.description, ''),
            type,
            ...(typeof l?.color === 'string' && l.color ? { color: l.color } : {}),
        };
    });

    let jailPosition = Number(input.board.jailPosition);
    if (!Number.isFinite(jailPosition)) {
        jailPosition = locations.findIndex((l) => l.type === BoardLocationType.JAIL);
    }

    const pregeneratedScenarios: Record<string, ManagedScenario[]> = {};
    if (input.pregeneratedScenarios && typeof input.pregeneratedScenarios === 'object') {
        for (const [locationKey, list] of Object.entries(input.pregeneratedScenarios)) {
            if (!Array.isArray(list)) continue;
            pregeneratedScenarios[locationKey] = list.map((s, i) =>
                normalizeScenario(s, locationKey, i)
            );
        }
    }

    return {
        name,
        description: toLocalized(input.description, ''),
        positivity: typeof input.positivity === 'number' ? input.positivity : undefined,
        groundingInReality:
            typeof input.groundingInReality === 'boolean' ? input.groundingInReality : undefined,
        supportedLanguages: Array.isArray(input.supportedLanguages)
            ? (input.supportedLanguages as LanguageCode[])
            : undefined,
        metadata: normalizeMetadata(input),
        resources,
        playerColors:
            Array.isArray(input.playerColors) && input.playerColors.length
                ? input.playerColors.map(String)
                : PLAYER_COLORS,
        board: { jailPosition, locations },
        chanceCards: Array.isArray(input.chanceCards)
            ? input.chanceCards.map(normalizeChanceCard)
            : [],
        communityChestCards: Array.isArray(input.communityChestCards)
            ? input.communityChestCards.map(normalizeChanceCard)
            : [],
        footerSections: Array.isArray(input.footerSections)
            ? input.footerSections.map(normalizeFooter)
            : [],
        pregeneratedScenarios,
    };
};

export interface QuestResourceView {
    key: string;
    name: string;
    initial: number;
    min: number;
    max: number;
    color: string;
    deed: string;
    iconName: 'coin' | 'clock' | 'info';
    raw: ResourceDefinition;
}

export interface QuestLocationView {
    name: string;
    description: string;
    type: string;
    color: string | null;
    raw: BoardLocation;
}

export interface QuestChoiceView {
    text: string;
    explanation: string;
    resourceChanges: ResourceChange[];
    raw: Choice;
}

export interface QuestScenarioView {
    raw: ManagedScenario;
    title: string;
    description: string;
    choices: QuestChoiceView[];
    sourceUrl?: string;
    sourceTitle?: string;
}

export interface QuestMetadataView {
    category: string;
    difficulty: QuestDifficulty;
    tags: string[];
    minPlayers: number;
    maxPlayers: number;
    durationMinutes?: number;
    learningObjectives: string[];
    debriefPrompts: string[];
}

export interface QuestView {
    key: string;
    raw: QuestConfig;
    name: string;
    description: string;
    category: string;
    metadata: QuestMetadataView;
    accent: string;
    resources: QuestResourceView[];
    locations: QuestLocationView[];
    scenarios: (locIndex: number) => QuestScenarioView[];
    chanceCards: { description: string; resourceChanges: ResourceChange[] }[];
    communityChestCards: { description: string; resourceChanges: ResourceChange[] }[];
    footerSections: { title: string; content: string }[];
    jailPosition: number | null;
}

export const resourceKey = (resource: ResourceDefinition): string =>
    getLocalizedString(resource.name, 'en').trim().toLowerCase();

export const findResourceForChange = (
    config: QuestConfig,
    rawName: string
): ResourceDefinition | null => {
    const needle = String(rawName ?? '')
        .toLowerCase()
        .trim();
    if (!needle) return null;
    const resources = config.resources || [];
    return (
        resources.find((r) => resourceKey(r) === needle) ||
        resources.find((r) => needle.includes(resourceKey(r))) ||
        resources.find((r) => resourceKey(r).includes(needle)) ||
        null
    );
};

export const buildQuestView = (
    config: QuestConfig,
    language: LanguageCode,
    key: string
): QuestView => {
    const resources: QuestResourceView[] = config.resources.map((r, i) => {
        const initial = Number(r.initialValue) || 0;
        return {
            key: resourceKey(r),
            name: getLocalizedString(r.name, language),
            initial,
            min: r.minimumValue ?? 0,
            max: r.maximumValue ?? initial * 2,
            color: r.barColor || RESOURCE_COLORS[i % RESOURCE_COLORS.length],
            deed: deedColor(r.barColor),
            iconName: (['coin', 'clock', 'info'] as const)[i % 3],
            raw: r,
        };
    });

    const locations: QuestLocationView[] = config.board.locations.map((loc) => ({
        name: getLocalizedString(loc.name, language),
        description: getLocalizedString(loc.description, language),
        type: loc.type,
        color: loc.color || null,
        raw: loc,
    }));

    const scenarios = (locIndex: number): QuestScenarioView[] => {
        const rawLoc = config.board.locations[locIndex];
        if (!rawLoc) return [];
        const locView = locations[locIndex];
        const map = config.pregeneratedScenarios || {};
        const list =
            map[getLocalizedString(rawLoc.name, 'en')] ||
            map[getLocalizedString(rawLoc.name, language)] ||
            map[locView?.name] ||
            [];
        return list
            .filter((s) => s.enabled !== false)
            .map((s) => ({
                raw: s,
                title: getLocalizedString(s.title, language),
                description: getLocalizedString(s.description, language),
                choices: s.choices.map((choice) => ({
                    text: getLocalizedString(choice.text, language),
                    explanation: getLocalizedString(choice.outcome.explanation, language),
                    resourceChanges: choice.outcome.resourceChanges || [],
                    raw: choice,
                })),
                sourceUrl: s.sourceUrl,
                sourceTitle: s.sourceTitle
                    ? getLocalizedString(s.sourceTitle, language)
                    : undefined,
            }));
    };

    const fallbackCategory = categoryForQuest(config);
    const category = config.metadata?.category
        ? getLocalizedString(config.metadata.category, language) || fallbackCategory
        : fallbackCategory;
    const boardSize = config.board.locations.length;
    const difficulty: QuestDifficulty =
        config.metadata?.difficulty ||
        (boardSize <= 16 ? 'introductory' : boardSize <= 24 ? 'intermediate' : 'advanced');
    const tags = config.metadata?.tags?.length
        ? [...config.metadata.tags]
        : category
              .split('·')
              .map((part) => part.trim())
              .filter(Boolean);
    const minPlayers = config.metadata?.minPlayers ?? 2;
    const maxPlayers = config.metadata?.maxPlayers ?? 4;

    return {
        key,
        raw: config,
        name: getLocalizedString(config.name, language),
        description: getLocalizedString(config.description, language),
        category,
        metadata: {
            category,
            difficulty,
            tags,
            minPlayers,
            maxPlayers,
            durationMinutes: config.metadata?.durationMinutes,
            learningObjectives: localizedList(
                config.metadata?.learningObjectives,
                language
            ),
            debriefPrompts: localizedList(config.metadata?.debriefPrompts, language),
        },
        accent: accentForQuest(config),
        resources,
        locations,
        scenarios,
        chanceCards: (config.chanceCards || []).map((card) => ({
            description: getLocalizedString(card.description, language),
            resourceChanges: card.resourceChanges || [],
        })),
        communityChestCards: (config.communityChestCards || []).map((card) => ({
            description: getLocalizedString(card.description, language),
            resourceChanges: card.resourceChanges || [],
        })),
        footerSections: (config.footerSections || []).map((section) => ({
            title: getLocalizedString(section.title, language),
            content: getLocalizedString(section.content, language),
        })),
        jailPosition:
            Number.isInteger(config.board.jailPosition) && config.board.jailPosition >= 0
                ? config.board.jailPosition
                : locations.findIndex((l) => l.type === BoardLocationType.JAIL) >= 0
                  ? locations.findIndex((l) => l.type === BoardLocationType.JAIL)
                  : null,
    };
};

export const resourceDisplayName = (
    config: QuestConfig,
    key: string,
    language: LanguageCode
): string => {
    const found = config.resources.find((r) => resourceKey(r) === key.toLowerCase());
    return found ? getLocalizedString(found.name, language) : key;
};

export const infoSectionFor = (view: QuestView, sectionName: string) => {
    const section = view.footerSections.find((s) =>
        s.title.toLowerCase().startsWith(sectionName.toLowerCase())
    );
    const title = section?.title || sectionName;
    let content = section?.content || '';
    if (!content) {
        content =
            sectionName === 'About'
                ? view.description
                : 'Roll two dice and move around the board. Resolve the space you land on, follow the card, and keep every resource above zero. The last player still in the game wins.';
    }
    return { title, content, paragraphs: content.split(/\n+/).filter(Boolean) };
};
