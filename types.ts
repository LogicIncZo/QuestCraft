export enum BoardLocationType {
    START = 'START',
    PROPERTY = 'PROPERTY',
    CHANCE = 'CHANCE',
    COMMUNITY_CHEST = 'COMMUNITY_CHEST',
    UTILITY = 'UTILITY',
    TAX = 'TAX',
    JAIL = 'JAIL',
    FREE_PARKING = 'FREE_PARKING',
    GO_TO_JAIL = 'GO_TO_JAIL',
}

export type LocalizedString = Record<string, string>;

export interface ResourceDefinition {
    name: LocalizedString;
    icon: 'MoneyIcon' | 'TimeIcon' | 'InfoIcon';
    barColor: string; // Tailwind CSS class e.g., "bg-green-500"
    initialValue: number;
    minimumValue?: number;
    maximumValue?: number;
}

export interface BoardLocation {
    name: LocalizedString;
    description: LocalizedString;
    type: BoardLocationType;
    color?: string; // Tailwind CSS class e.g., "bg-yellow-600"
}

export interface Board {
    jailPosition: number;
    locations: BoardLocation[];
}

export interface ResourceChange {
    name: string; // This remains a simple string, should be the lowercase 'en' name
    value: number;
}

export interface ChanceCard {
    description: LocalizedString;
    resourceChanges: ResourceChange[];
}

export interface FooterSection {
    title: LocalizedString;
    content: LocalizedString;
}

export interface ChoiceOutcome {
    explanation: LocalizedString;
    resourceChanges: ResourceChange[];
}

export interface Choice {
    text: LocalizedString;
    outcome: ChoiceOutcome;
}

export interface ManagedScenario {
    id: string;
    title: LocalizedString;
    description: LocalizedString;
    choices: [Choice, Choice];
    sourceUrl?: string;
    sourceTitle?: LocalizedString;
    custom: boolean;
    enabled: boolean;
}

export type ScenariosByLocation = Record<string, ManagedScenario[]>;

export type QuestDifficulty = 'introductory' | 'intermediate' | 'advanced';

export interface QuestMetadata {
    category?: LocalizedString;
    difficulty?: QuestDifficulty;
    tags?: string[];
    minPlayers?: number;
    maxPlayers?: number;
    durationMinutes?: number;
    learningObjectives?: LocalizedString[];
    debriefPrompts?: LocalizedString[];
}

export interface QuestConfig {
    name: LocalizedString;
    description: LocalizedString;
    positivity?: number;
    groundingInReality?: boolean;
    supportedLanguages?: LanguageCode[];
    metadata?: QuestMetadata;
    resources: ResourceDefinition[];
    playerColors: string[];
    board: Board;
    chanceCards: ChanceCard[];
    communityChestCards?: ChanceCard[];
    footerSections: FooterSection[];
    pregeneratedScenarios?: ScenariosByLocation;
}

export interface Player {
    id: number;
    name: string;
    color: string;
    position: number;
    resources: Record<string, number>;
    inJail: boolean;
    jailTurns: number;
    isBankrupt: boolean;
    isAI?: boolean;
}

export type GamePhase =
    | 'WELCOME'
    | 'DOCS'
    | 'QUEST_MAKER'
    | 'SETUP'
    | 'TURN_START'
    | 'DICE_ROLL'
    | 'PLAYER_MOVE'
    | 'SCENARIO_SOURCE_SELECTION'
    | 'GENERATING_SCENARIO'
    | 'CHANCE_CARD'
    | 'COMMUNITY_CHEST_CARD'
    | 'SCENARIO_CHOICE'
    | 'SCENARIO_OUTCOME'
    | 'TURN_END'
    | 'GAME_OVER';

export interface AIAuditLog {
    id: string;
    timestamp: string;
    mode:
        | 'Quest Maker'
        | 'Dynamic Scenario (Grounded)'
        | 'Dynamic Scenario (Fictional)'
        | 'Pregenerated Scenarios'
        | 'Enhance Idea'
        | 'Jev Idea Screen'
        | 'AI Player Choice'
        | 'Chat';
    prompt: string;
    systemInstruction?: string;
    response: string;
    error?: string | null;
    requestDetails?: Record<string, any>;
    model?: string;
    inputTokens?: number;
    outputTokens?: number;
}

export interface AppStats {
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCost: number;
    timePlayedInSeconds: number;
    webSearchRequests?: number;
    webSearchResults?: number;
    webSearchFailures?: number;
}

export type AiProviderId =
    'gemini' | 'openai' | 'openrouter' | 'groq' | 'together' | 'custom' | 'community';

export interface AiProviderSettings {
    providerId: AiProviderId;
    model: string;
    baseUrl?: string;
    aiRequestDelayMs?: number;
}

export type LanguageCode = 'en' | 'es' | 'hi' | 'ta';

export interface AppSettings {
    ai: AiProviderSettings;
    language: LanguageCode;
}

export type Page = 'home' | 'welcome' | 'game' | 'setup' | 'maker' | 'docs' | 'settings';

export type TablePhase = 'roll' | 'rolling' | 'moving' | 'resolve' | 'over';

export interface TablePlayer {
    id: number;
    name: string;
    isAI: boolean;
    position: number;
    resources: Record<string, number>;
    color: string;
    inJail: boolean;
    jailTurns: number;
    isBankrupt: boolean;
    out: boolean;
}

export interface TableCardChoice {
    text: string;
    explanation: string;
    changes: ResourceChange[];
}

export interface TableDelta {
    name: string;
    value: number;
    next: number;
}

/** Compact per-turn outcome kept on the table for the end-of-game recap. */
export interface TableTurnRecord {
    turn: number;
    playerId: number;
    playerName: string;
    locIndex?: number;
    space?: string;
    kind: TableCardKind;
    title: string;
    choice?: string;
    outcome?: string;
    deltas: TableDelta[];
}

export const MAX_TURN_HISTORY = 40;

export type TableCardKind =
    'scenario' | 'chance' | 'chest' | 'fee' | 'rest' | 'info' | 'jail' | 'over';

export interface TableCard {
    kind: TableCardKind;
    stage: 'source' | 'generating' | 'choice' | 'outcome';
    kicker: string;
    title: string;
    story: string;
    band: string;
    locIndex?: number;
    choices?: TableCardChoice[];
    chosenText?: string;
    outcomeText?: string;
    deltas?: TableDelta[];
    scenario?: ManagedScenario;
    source?: 'pregen' | 'dynamic' | 'fallback' | 'synth';
    error?: string | null;
}

export interface TableGameData {
    questConfig: QuestConfig;
    questKey: string;
    players: TablePlayer[];
    current: number;
    turn: number;
    phase: TablePhase;
    dice: [number, number];
    lastRoll: number | null;
    card: TableCard | null;
    scenarioCursor: Record<number, number>;
    chanceCursor: number;
    chestCursor: number;
    flash: { player: number; dirs: Record<string, 'up' | 'down' | 'flat'> } | null;
    winner: number | null;
    /** Compact per-turn history, oldest first, capped at MAX_TURN_HISTORY. */
    history?: TableTurnRecord[];
}

export interface GameState {
    players: Player[];
    currentPlayerIndex: number;
    gamePhase: GamePhase;
    diceResult: [number, number] | null;
    activeScenario: ManagedScenario | null;
    activeChoiceOutcome: Choice['outcome'] | null;
    activeCard: ChanceCard | null;
    activeLocation: BoardLocation | null;
    /** Full "Game Table" runtime state (added by the rebuilt table). */
    table?: TableGameData;
    /** Stable key of the active quest (default path or custom name). */
    questKey?: string;
}

export interface LoadedQuest {
    filePath: string;
    config: QuestConfig;
}

export interface ChatMessage {
    id: string;
    role: 'user' | 'model' | 'system';
    content: string;
    updatedQuestJson?: QuestConfig;
}

// Web search related types
export enum SearchEngine {
    EXA = 'exa',
    BRAVE = 'brave',
    DUCKDUCKGO = 'duckduckgo',
}

export interface SearchConfig {
    engine: SearchEngine;
    maxResults?: number;
    freshness?: 'day' | 'week' | 'month' | 'any';
}

export interface SearchResult {
    title: string;
    url: string;
    snippet: string;
    publishedDate?: string;
    source: string;
}
