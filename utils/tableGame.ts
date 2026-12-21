import type {
    GameState,
    LanguageCode,
    ManagedScenario,
    QuestConfig,
    ResourceChange,
    TableCard,
    TableDelta,
    TableGameData,
    TablePlayer,
    TableTurnRecord,
} from '../types';
import { BoardLocationType, MAX_TURN_HISTORY } from '../types';
import { getLocalizedString } from './localization';
import { findResourceForChange, resourceKey } from './questView';
import { SPACE_META } from './table';

export interface PlayerConfig {
    name: string;
    isAI: boolean;
}

export const cloneGame = (data: TableGameData): TableGameData =>
    JSON.parse(JSON.stringify(data)) as TableGameData;

export const resolveKey = (config: QuestConfig, rawName: string): string | null => {
    const resource = findResourceForChange(config, rawName);
    return resource ? resourceKey(resource) : null;
};

export const normalizeChanges = (
    config: QuestConfig,
    changes: ResourceChange[] | undefined
): ResourceChange[] => {
    const out: ResourceChange[] = [];
    for (const change of changes || []) {
        const key = resolveKey(config, change.name);
        if (!key || !Number.isFinite(Number(change.value))) continue;
        out.push({ name: key, value: Number(change.value) });
    }
    return out;
};

export const createTableGame = (
    config: QuestConfig,
    questKey: string,
    configs: PlayerConfig[]
): TableGameData => {
    const players: TablePlayer[] = configs.map((cfg, index) => {
        const resources: Record<string, number> = {};
        for (const resource of config.resources) {
            resources[resourceKey(resource)] = Number(resource.initialValue) || 0;
        }
        return {
            id: index,
            name: cfg.name,
            isAI: cfg.isAI,
            position: 0,
            resources,
            color: config.playerColors[index % config.playerColors.length] || '',
            inJail: false,
            jailTurns: 0,
            isBankrupt: false,
            out: false,
        };
    });
    return {
        questConfig: config,
        questKey,
        players,
        current: 0,
        turn: 1,
        phase: 'roll',
        dice: [1, 1],
        lastRoll: null,
        card: null,
        scenarioCursor: {},
        chanceCursor: 0,
        chestCursor: 0,
        flash: null,
        winner: null,
        history: [],
    };
};

export const appendTurnRecord = (
    data: TableGameData,
    record: TableTurnRecord
): TableTurnRecord[] => {
    const history = Array.isArray(data.history) ? data.history : [];
    history.push(record);
    data.history = history.slice(-MAX_TURN_HISTORY);
    return data.history;
};

/** Records the resolved outcome of the active card on the compact turn history. */
export const recordCardOutcome = (
    data: TableGameData,
    card: TableCard,
    overrides: Partial<TableTurnRecord> = {}
): TableTurnRecord | null => {
    const player = data.players[data.current];
    if (!player) return null;
    const locIndex = overrides.locIndex ?? card.locIndex;
    const loc =
        locIndex != null && locIndex >= 0
            ? data.questConfig.board.locations[locIndex]
            : undefined;
    const record: TableTurnRecord = {
        turn: data.turn,
        playerId: player.id,
        playerName: player.name,
        locIndex,
        space: loc ? getLocalizedString(loc.name, 'en') : undefined,
        kind: card.kind,
        title: card.title,
        choice: card.chosenText,
        outcome: card.outcomeText || card.story || '',
        deltas: (card.deltas || []).map((delta) => ({ ...delta })),
        ...overrides,
    };
    appendTurnRecord(data, record);
    return record;
};

export interface RecapHighlights {
    moments: TableTurnRecord[];
    largestGain: { record: TableTurnRecord; delta: TableDelta } | null;
    largestLoss: { record: TableTurnRecord; delta: TableDelta } | null;
}

/** Summarises a turn history for the debrief without mutating it. */
export const summarizeTurnHistory = (
    history: TableTurnRecord[] | undefined
): RecapHighlights => {
    const moments = Array.isArray(history) ? history : [];
    let largestGain: RecapHighlights['largestGain'] = null;
    let largestLoss: RecapHighlights['largestLoss'] = null;
    for (const record of moments) {
        for (const delta of record.deltas || []) {
            const value = Number(delta.value) || 0;
            if (value > 0 && (!largestGain || value > largestGain.delta.value)) {
                largestGain = { record, delta };
            } else if (value < 0 && (!largestLoss || value < largestLoss.delta.value)) {
                largestLoss = { record, delta };
            }
        }
    }
    return { moments, largestGain, largestLoss };
};

export const normalizeTableGame = (input: TableGameData): TableGameData => {
    const data = cloneGame(input);
    data.players = (data.players || []).map((p, index) => ({
        ...p,
        id: Number.isFinite(p.id) ? p.id : index,
        resources: { ...(p.resources || {}) },
        isAI: Boolean(p.isAI),
        inJail: Boolean(p.inJail),
        jailTurns: Number(p.jailTurns) || 0,
        isBankrupt: Boolean(p.isBankrupt || p.out),
        out: Boolean(p.out || p.isBankrupt),
    }));
    for (const resource of data.questConfig.resources || []) {
        const key = resourceKey(resource);
        for (const player of data.players) {
            if (!Number.isFinite(player.resources[key])) {
                player.resources[key] = Number(resource.initialValue) || 0;
            }
        }
    }
    data.scenarioCursor = data.scenarioCursor || {};
    data.chanceCursor = Number(data.chanceCursor) || 0;
    data.chestCursor = Number(data.chestCursor) || 0;
    const rawHistory = Array.isArray(data.history) ? data.history : [];
    data.history = rawHistory
        .filter(
            (entry): entry is TableTurnRecord =>
                !!entry &&
                typeof entry === 'object' &&
                typeof entry.playerName === 'string' &&
                typeof entry.title === 'string' &&
                Number.isFinite(Number(entry.turn))
        )
        .map((entry) => ({
            turn: Number(entry.turn) || 1,
            playerId: Number.isFinite(Number(entry.playerId)) ? Number(entry.playerId) : 0,
            playerName: entry.playerName,
            locIndex: Number.isFinite(Number(entry.locIndex))
                ? Number(entry.locIndex)
                : undefined,
            space: typeof entry.space === 'string' ? entry.space : undefined,
            kind: entry.kind || 'info',
            title: entry.title,
            choice: typeof entry.choice === 'string' ? entry.choice : undefined,
            outcome: typeof entry.outcome === 'string' ? entry.outcome : undefined,
            deltas: Array.isArray(entry.deltas)
                ? entry.deltas
                      .filter(
                          (delta) =>
                              delta &&
                              typeof delta === 'object' &&
                              typeof delta.name === 'string' &&
                              Number.isFinite(Number(delta.value))
                      )
                      .map((delta) => ({
                          name: delta.name,
                          value: Number(delta.value) || 0,
                          next: Number(delta.next) || 0,
                      }))
                : [],
        }))
        .slice(-MAX_TURN_HISTORY);
    data.dice =
        Array.isArray(data.dice) && data.dice.length === 2 ? data.dice : ([1, 1] as [number, number]);
    data.flash = null;
    if (data.phase === 'rolling' || data.phase === 'moving') {
        data.phase = 'roll';
        data.card = null;
        data.lastRoll = null;
    }
    if (typeof data.turn !== 'number' || data.turn < 1) data.turn = 1;
    if (!data.players[data.current]) data.current = 0;
    return data;
};

export const toProductionPlayer = (player: TablePlayer) => ({
    id: player.id,
    name: player.name,
    color: player.color,
    position: player.position,
    resources: { ...player.resources },
    inJail: player.inJail,
    jailTurns: player.jailTurns,
    isBankrupt: player.out || player.isBankrupt,
    isAI: player.isAI,
});

/**
 * Builds the legacy GameState envelope for saved games. The full rebuilt
 * table state travels in `table`, keeping the versioned gameStateService save
 * path intact.
 */
export const toGameState = (data: TableGameData): GameState => {
    const phaseMap: GameState['gamePhase'] =
        data.phase === 'over'
            ? 'GAME_OVER'
            : data.phase === 'resolve'
              ? data.card?.kind === 'scenario' && data.card.stage === 'choice'
                  ? 'SCENARIO_CHOICE'
                  : data.phase === 'resolve'
                    ? 'SCENARIO_OUTCOME'
                    : 'TURN_START'
              : data.phase === 'moving'
                ? 'PLAYER_MOVE'
                : data.phase === 'rolling'
                  ? 'DICE_ROLL'
                  : 'TURN_START';
    return {
        players: data.players.map(toProductionPlayer),
        currentPlayerIndex: data.current,
        gamePhase: phaseMap,
        diceResult: data.lastRoll ? data.dice : null,
        activeScenario: data.card?.scenario || null,
        activeChoiceOutcome: null,
        activeCard: null,
        activeLocation: data.card?.locIndex != null
            ? data.questConfig.board.locations[data.card.locIndex] || null
            : null,
        table: data,
        questKey: data.questKey,
    };
};

export const isReducedMotion = (): boolean => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

export const playerScore = (config: QuestConfig, player: TablePlayer): number =>
    config.resources.reduce((sum, resource) => {
        const key = resourceKey(resource);
        const initial = Number(resource.initialValue) || 1;
        const value = Number(player.resources[key]);
        return sum + Math.max(0, (Number.isFinite(value) ? value : initial) / initial);
    }, 0);

export const activePlayerIndexes = (data: TableGameData): number[] =>
    data.players.map((p, i) => (p.out || p.isBankrupt ? -1 : i)).filter((i) => i >= 0);

export const checkGameOver = (data: TableGameData): boolean => {
    const active = activePlayerIndexes(data);
    if (active.length <= 1) {
        data.phase = 'over';
        data.winner = active.length ? active[0] : data.current;
        data.card = {
            kind: 'over',
            stage: 'outcome',
            kicker: 'Quest complete',
            title: 'Quest complete',
            story: '',
            band: 'accent-brass',
        };
        return true;
    }
    return false;
};

export const applyChanges = (
    config: QuestConfig,
    data: TableGameData,
    changes: ResourceChange[]
): TableDelta[] => {
    const player = data.players[data.current];
    if (!player) return [];
    const applied: TableDelta[] = [];
    const dirs: Record<string, 'up' | 'down' | 'flat'> = {};
    for (const change of changes || []) {
        const key = resolveKey(config, change.name);
        if (!key) continue;
        const resource = config.resources.find((r) => resourceKey(r) === key);
        if (!resource) continue;
        const value = Number(change.value) || 0;
        const currentRaw = player.resources[key];
        const current = Number.isFinite(currentRaw) ? currentRaw : Number(resource.initialValue) || 0;
        let next = current + value;
        if (typeof resource.maximumValue === 'number') {
            next = Math.min(next, resource.maximumValue);
        }
        player.resources[key] = next;
        applied.push({ name: key, value, next });
        dirs[key] = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
    }
    data.flash = { player: data.current, dirs };
    const bankrupt = config.resources.some((resource) => {
        const key = resourceKey(resource);
        const value = player.resources[key];
        const minimum = resource.minimumValue ?? 0;
        const initial = Number(resource.initialValue) || 0;
        // Resources that begin at or below their floor (e.g. a zero-based
        // pressure meter like Carbon Crawl's Irreversibility) are not
        // survival resources; counting them would bankrupt every player on
        // the first card.
        if (initial <= minimum) return false;
        return Number.isFinite(value) && value <= minimum;
    });
    if (bankrupt) {
        player.isBankrupt = true;
        player.out = true;
    }
    return applied;
};

const scenarioCardFromView = (
    config: QuestConfig,
    language: LanguageCode,
    data: TableGameData,
    locIndex: number,
    scenario: ManagedScenario | null,
    source: TableCard['source'],
    fallbackTitle?: string,
    fallbackStory?: string
): TableCard => {
    const loc = config.board.locations[locIndex];
    const locName = loc ? getLocalizedString(loc.name, language) : '';
    const meta = SPACE_META[loc?.type || 'PROPERTY'] || SPACE_META.PROPERTY;
    const band = loc?.type === BoardLocationType.UTILITY ? 'band-tide' : 'band-brass';
    if (!scenario) {
        return makeSynthScenarioCard(config, language, data, locIndex, locName, fallbackStory || '');
    }
    return {
        kind: 'scenario',
        stage: 'choice',
        kicker: `Scenario · ${locName}`,
        title: getLocalizedString(scenario.title, language) || fallbackTitle || locName,
        story:
            getLocalizedString(scenario.description, language) ||
            fallbackStory ||
            `You land on ${locName}. Something needs a decision before the dice can pass.`,
        band,
        locIndex,
        choices: scenario.choices.map((choice) => ({
            text: getLocalizedString(choice.text, language) || 'Choose',
            changes: normalizeChanges(config, choice.outcome?.resourceChanges || []),
            explanation:
                getLocalizedString(choice.outcome?.explanation, language) ||
                `Your choice shifts the resources on your seat. (${meta.label})`,
        })),
        scenario,
        source,
    };
};

export const makeScenarioCard = (
    config: QuestConfig,
    language: LanguageCode,
    data: TableGameData,
    locIndex: number,
    scenario: ManagedScenario,
    source: TableCard['source']
): TableCard => scenarioCardFromView(config, language, data, locIndex, scenario, source);

export const makeGeneratingCard = (
    config: QuestConfig,
    language: LanguageCode,
    locIndex: number
): TableCard => {
    const loc = config.board.locations[locIndex];
    const locName = loc ? getLocalizedString(loc.name, language) : '';
    return {
        kind: 'scenario',
        stage: 'generating',
        kicker: `Scenario · ${locName}`,
        title: 'Writing a fresh scenario',
        story: `The AI is imagining what happens at ${locName}. You can cancel to choose a pre-written story instead.`,
        band: loc?.type === BoardLocationType.UTILITY ? 'band-tide' : 'band-brass',
        locIndex,
    };
};

export const makeSourceCard = (
    config: QuestConfig,
    language: LanguageCode,
    locIndex: number
): TableCard => {
    const loc = config.board.locations[locIndex];
    const locName = loc ? getLocalizedString(loc.name, language) : '';
    const locDesc = loc ? getLocalizedString(loc.description, language) : '';
    const meta = SPACE_META[loc?.type || 'PROPERTY'] || SPACE_META.PROPERTY;
    return {
        kind: 'scenario',
        stage: 'source',
        kicker: `${meta.label} · ${locName}`,
        title: locName,
        story:
            locDesc ||
            `You land on ${locName}. Choose a pre-written story, or ask the AI for a fresh event.`,
        band: loc?.type === BoardLocationType.UTILITY ? 'band-tide' : 'band-brass',
        locIndex,
    };
};

export const makeSynthScenarioCard = (
    config: QuestConfig,
    language: LanguageCode,
    data: TableGameData,
    locIndex: number,
    locName: string,
    locDesc: string
): TableCard => {
    const resources = config.resources;
    const r0 = resources[0];
    const r1 = resources[1];
    const r2 = resources[2] || resources[0];
    const k0 = r0 ? resourceKey(r0) : null;
    const k1 = r1 ? resourceKey(r1) : null;
    const k2 = r2 ? resourceKey(r2) : null;
    const n0 = r0 ? getLocalizedString(r0.name, language) : 'resources';
    const n1 = r1 ? getLocalizedString(r1.name, language) : 'time';
    const n2 = r2 ? getLocalizedString(r2.name, language) : 'progress';
    const amount = (r: typeof r0 | undefined, frac: number, min: number) =>
        Math.max(min, Math.round((Number(r?.initialValue) || 100) * frac));
    const choiceA: ResourceChange[] = [];
    const choiceB: ResourceChange[] = [];
    if (r0 && k0) {
        choiceA.push({ name: k0, value: -amount(r0, 0.05, 5) });
        choiceB.push({ name: k0, value: -amount(r0, 0.02, 3) });
    }
    if (r1 && k1) {
        choiceA.push({ name: k1, value: -Math.max(5, Math.round((Number(r1.initialValue) || 100) * 0.04)) });
    }
    if (r2 && k2) {
        choiceA.push({ name: k2, value: 6 });
        choiceB.push({ name: k2, value: -3 });
    }
    if (!choiceA.length) {
        const key = k0 || 'score';
        choiceA.push({ name: key, value: -5 });
        choiceB.push({ name: key, value: -2 });
    }
    const loc = config.board.locations[locIndex];
    const meta = SPACE_META[loc?.type || 'PROPERTY'] || SPACE_META.PROPERTY;
    return {
        kind: 'scenario',
        stage: 'choice',
        kicker: `${meta.label} · ${locName}`,
        title: locName,
        story:
            locDesc ||
            `You land on ${locName}. Something needs a decision before the dice can pass.`,
        band: 'band-brass',
        locIndex,
        choices: [
            {
                text: `Lean in: commit ${n0} and ${n1} to do it properly`,
                changes: choiceA,
                explanation: `You commit ${n0} and ${n1} to handle ${locName}. It costs a little more, but ${n2} improves.`,
            },
            {
                text: 'Take the cautious route and move on',
                changes: choiceB,
                explanation: `You keep most of your ${n0}, but ${n2} slips a little while the problem waits.`,
            },
        ],
        source: 'synth',
    };
};

export const makeDeckCard = (
    config: QuestConfig,
    language: LanguageCode,
    data: TableGameData,
    deckKind: 'chance' | 'chest',
    locIndex: number
): TableCard => {
    const loc = config.board.locations[locIndex];
    const locName = loc ? getLocalizedString(loc.name, language) : '';
    const isChance = deckKind === 'chance';
    const deck = isChance ? config.chanceCards : config.communityChestCards || [];
    let raw: { description: ReturnType<typeof getLocalizedString>; resourceChanges: ResourceChange[] } | null =
        null;
    if (deck.length) {
        const cursorKey = isChance ? 'chanceCursor' : 'chestCursor';
        const cursor = data[cursorKey] || 0;
        const card = deck[cursor % deck.length];
        raw = {
            description: getLocalizedString(card.description, language),
            resourceChanges: card.resourceChanges || [],
        };
        data[cursorKey] = cursor + 1;
    }
    let changes = normalizeChanges(config, raw?.resourceChanges);
    let description = raw?.description || '';
    if (!changes.length) {
        const r0 = config.resources[0];
        const r2 = config.resources[2] || config.resources[0];
        if (r0) {
            changes = [
                {
                    name: resourceKey(r0),
                    value: -Math.max(5, Math.round((Number(r0.initialValue) || 100) * 0.03)),
                },
            ];
        }
        if (r2) changes.push({ name: resourceKey(r2), value: 4 });
        description =
            description ||
            (loc ? getLocalizedString(loc.description, language) : '') ||
            (isChance
                ? `A twist at ${locName} shifts your resources.`
                : `The community at ${locName} rallies around you.`);
    }
    const applied = applyChanges(config, data, changes);
    return {
        kind: isChance ? 'chance' : 'chest',
        stage: 'outcome',
        kicker: `${isChance ? 'Chance' : 'Community chest'} · ${locName}`,
        title: isChance ? 'A turn of fate' : 'From the community',
        story: description,
        outcomeText: description,
        band: isChance ? 'band-plum' : 'band-tide',
        locIndex,
        deltas: applied,
    };
};

export const makeFeeCard = (
    config: QuestConfig,
    language: LanguageCode,
    data: TableGameData,
    locIndex: number
): TableCard => {
    const loc = config.board.locations[locIndex];
    const locName = loc ? getLocalizedString(loc.name, language) : '';
    const locDesc = loc ? getLocalizedString(loc.description, language) : '';
    const r0 = config.resources[0];
    const r1 = config.resources[1];
    const changes: ResourceChange[] = [];
    if (r0) {
        changes.push({
            name: resourceKey(r0),
            value: -Math.max(10, Math.round((Number(r0.initialValue) || 100) * 0.05)),
        });
    }
    if (r1) {
        changes.push({
            name: resourceKey(r1),
            value: -Math.max(5, Math.round((Number(r1.initialValue) || 100) * 0.03)),
        });
    }
    const applied = applyChanges(config, data, changes);
    return {
        kind: 'fee',
        stage: 'outcome',
        kicker: `Fee · ${locName}`,
        title: locName,
        story: locDesc || 'A mandatory fee comes due. The cost is taken from your seat at once.',
        outcomeText: locDesc
            ? `${locDesc} The fee is deducted from your seat at once.`
            : 'A mandatory fee comes due. The cost is deducted from your seat at once.',
        band: 'band-clay',
        locIndex,
        deltas: applied,
    };
};

/** Resolves non-property spaces. Property/utility cards are routed by GamePage. */
export const makeCardForSpace = (
    config: QuestConfig,
    language: LanguageCode,
    data: TableGameData,
    locIndex: number
): TableCard | null => {
    const loc = config.board.locations[locIndex];
    if (!loc) return null;
    const locName = getLocalizedString(loc.name, language);
    const locDesc = getLocalizedString(loc.description, language);
    const player = data.players[data.current];
    let card: TableCard | null = null;
    switch (loc.type) {
        case BoardLocationType.CHANCE:
            card = makeDeckCard(config, language, data, 'chance', locIndex);
            break;
        case BoardLocationType.COMMUNITY_CHEST:
            card = makeDeckCard(config, language, data, 'chest', locIndex);
            break;
        case BoardLocationType.TAX:
            card = makeFeeCard(config, language, data, locIndex);
            break;
        case BoardLocationType.FREE_PARKING:
            card = {
                kind: 'rest',
                stage: 'outcome',
                kicker: `Rest space · ${locName}`,
                title: 'A quiet turn',
                story:
                    locDesc || 'Nothing to resolve here. Take a breath and pass the dice.',
                outcomeText: locDesc
                    ? `${locDesc} No resources change on this space.`
                    : 'Nothing to resolve here. No resources change on this space.',
                band: 'band-stone',
                locIndex,
                deltas: [],
            };
            break;
        case BoardLocationType.JAIL:
            card = {
                kind: 'info',
                stage: 'outcome',
                kicker: `Corner · ${locName}`,
                title: 'Just visiting',
                story: locDesc || 'You are only passing through the jail corner.',
                outcomeText: 'You are only visiting. No resources change this turn.',
                band: 'band-stone',
                locIndex,
                deltas: [],
            };
            break;
        case BoardLocationType.GO_TO_JAIL: {
            const jailIdx =
                config.board.jailPosition != null && config.board.jailPosition >= 0
                    ? config.board.jailPosition
                    : config.board.locations.findIndex((l) => l.type === BoardLocationType.JAIL);
            const movedTo = jailIdx >= 0 ? jailIdx : locIndex;
            if (player) {
                player.position = movedTo;
                player.inJail = true;
                player.jailTurns = 0;
            }
            const jailName = config.board.locations[movedTo]
                ? getLocalizedString(config.board.locations[movedTo].name, language)
                : 'Jail';
            card = {
                kind: 'jail',
                stage: 'outcome',
                kicker: `Corner · ${locName}`,
                title: 'Sent to jail',
                story: locDesc || 'Move straight to the jail space.',
                outcomeText: `${player?.name || 'The player'} moves directly to ${jailName} and will serve one turn in jail. No resources change this turn.`,
                band: 'band-clay',
                locIndex,
                deltas: [],
            };
            break;
        }
        case BoardLocationType.START: {
            const deltas = grantStartBonus(config, data);
            card = {
                kind: 'rest',
                stage: 'outcome',
                kicker: `Corner · ${locName}`,
                title: 'Back at the start',
                story: locDesc || 'A fresh lap begins from here.',
                outcomeText: `${locDesc ? `${locDesc} ` : ''}You collect the start bonus for passing the start space.`,
                band: 'band-moss',
                locIndex,
                deltas,
            };
            break;
        }
        default:
            return null;
    }
    if (card) recordCardOutcome(data, card);
    return card;
};

export const START_BONUS_FRACTION = 0.1;

/** True when a move of `steps` from `fromPosition` reaches or wraps past index 0. */
export const crossedStart = (
    fromPosition: number,
    steps: number,
    boardLength: number
): boolean => {
    if (!Number.isFinite(fromPosition) || !Number.isFinite(steps) || boardLength <= 0) {
        return false;
    }
    if (steps <= 0) return false;
    const from = ((fromPosition % boardLength) + boardLength) % boardLength;
    return from + steps >= boardLength;
};

export const startBonusChanges = (config: QuestConfig): ResourceChange[] => {
    const changes: ResourceChange[] = [];
    for (const resource of config.resources || []) {
        const initial = Number(resource.initialValue) || 0;
        if (initial <= 0) continue;
        const bonus = Math.max(1, Math.round(initial * START_BONUS_FRACTION));
        changes.push({ name: resourceKey(resource), value: bonus });
    }
    return changes;
};

export const grantStartBonus = (config: QuestConfig, data: TableGameData): TableDelta[] =>
    applyChanges(config, data, startBonusChanges(config));

/**
 * Resolves a jailed player's roll step.
 * - First jailed turn: returns a jail card and consumes one turn (jailTurns += 1).
 * - Next turn (jailTurns >= 1): releases the player and returns null so they roll normally.
 * - Non-jailed players: returns null (landing on the JAIL corner is just visiting).
 */
export const resolveJailTurn = (
    config: QuestConfig,
    language: LanguageCode,
    data: TableGameData
): TableCard | null => {
    const player = data.players[data.current];
    if (!player || !player.inJail) return null;
    if (player.jailTurns >= 1) {
        player.inJail = false;
        player.jailTurns = 0;
        return null;
    }
    const jailIdx =
        config.board.jailPosition != null && config.board.jailPosition >= 0
            ? config.board.jailPosition
            : config.board.locations.findIndex((l) => l.type === BoardLocationType.JAIL);
    const locIndex = jailIdx >= 0 ? jailIdx : player.position;
    const jailLoc = config.board.locations[locIndex];
    const jailName = jailLoc ? getLocalizedString(jailLoc.name, language) : 'Jail';
    const jailDesc = jailLoc ? getLocalizedString(jailLoc.description, language) : '';
    player.jailTurns += 1;
    const card: TableCard = {
        kind: 'jail',
        stage: 'outcome',
        kicker: `Jail · ${jailName}`,
        title: 'Serving a turn in jail',
        story: jailDesc || `${player.name} stays in ${jailName} for this turn.`,
        outcomeText: `${player.name} spends this turn in ${jailName} and is released before their next roll. No resources change.`,
        band: 'band-clay',
        locIndex,
        deltas: [],
    };
    recordCardOutcome(data, card);
    return card;
};

export const chooseScenarioOption = (
    config: QuestConfig,
    data: TableGameData,
    index: number
): boolean => {
    if (data.phase !== 'resolve') return false;
    const card = data.card;
    if (!card || card.kind !== 'scenario' || card.stage !== 'choice') return false;
    const choice = card.choices?.[index];
    if (!choice) return false;
    card.stage = 'outcome';
    card.chosenText = choice.text;
    card.outcomeText = choice.explanation;
    card.deltas = applyChanges(config, data, choice.changes || []);
    recordCardOutcome(data, card);
    checkGameOver(data);
    return true;
};

export const finishTurn = (data: TableGameData): void => {
    if (data.phase !== 'resolve') return;
    const n = data.players.length;
    const previous = data.current;
    let next = previous;
    let wrapped = false;
    for (let step = 1; step <= n; step += 1) {
        const idx = (previous + step) % n;
        if (!data.players[idx].out && !data.players[idx].isBankrupt) {
            next = idx;
            wrapped = idx <= previous;
            break;
        }
    }
    data.card = null;
    data.lastRoll = null;
    data.flash = null;
    data.phase = 'roll';
    if (wrapped) data.turn += 1;
    data.current = next;
};
