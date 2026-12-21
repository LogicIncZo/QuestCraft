import type { Choice, ManagedScenario, QuestConfig, ResourceDefinition } from '../types';
import { getLocalizedString } from './localization';
import { resourceKey } from './questView';

export type ResourceValidationIssue =
    | { code: 'empty-list' }
    | { code: 'empty-name'; index: number }
    | { code: 'duplicate-name'; index: number; name: string }
    | { code: 'invalid-bounds'; index: number }
    | { code: 'invalid-initial'; index: number };

export interface ResourceReferenceIssue {
    scope: 'chance' | 'community' | 'scenario';
    cardIndex?: number;
    scenarioKey?: string;
    scenarioIndex?: number;
    choiceIndex?: number;
    changeIndex: number;
    name: string;
}

export const resourceKeysFor = (resource: ResourceDefinition): string[] => {
    const keys = new Set<string>();
    for (const value of Object.values(resource.name || {})) {
        if (typeof value === 'string' && value.trim()) {
            keys.add(value.trim().toLowerCase());
        }
    }
    const canonical = resourceKey(resource);
    if (canonical) keys.add(canonical);
    return Array.from(keys);
};

const allResourceKeys = (config: QuestConfig): Set<string> => {
    const allowed = new Set<string>();
    for (const resource of config.resources || []) {
        for (const key of resourceKeysFor(resource)) allowed.add(key);
    }
    return allowed;
};

export const isKnownResourceName = (config: QuestConfig, name: unknown): boolean => {
    const key = String(name ?? '')
        .trim()
        .toLowerCase();
    if (!key) return false;
    return allResourceKeys(config).has(key);
};

export const validateQuestResources = (config: QuestConfig): ResourceValidationIssue[] => {
    const resources = config.resources || [];
    const issues: ResourceValidationIssue[] = [];
    if (!resources.length) {
        issues.push({ code: 'empty-list' });
        return issues;
    }
    const seen = new Map<string, number>();
    resources.forEach((resource, index) => {
        const displayName = getLocalizedString(resource.name, 'en').trim();
        const nameKey = displayName.toLowerCase();
        if (!nameKey) {
            issues.push({ code: 'empty-name', index });
        } else if (seen.has(nameKey)) {
            issues.push({ code: 'duplicate-name', index, name: displayName });
        } else {
            seen.set(nameKey, index);
        }
        const minimum = Number.isFinite(Number(resource.minimumValue))
            ? Number(resource.minimumValue)
            : 0;
        const initial = Number(resource.initialValue);
        const hasMaximum =
            resource.maximumValue !== undefined &&
            resource.maximumValue !== null &&
            `${resource.maximumValue}` !== '';
        const maximum = hasMaximum ? Number(resource.maximumValue) : undefined;
        if (!Number.isFinite(initial) || initial < minimum) {
            issues.push({ code: 'invalid-initial', index });
        }
        if (
            maximum !== undefined &&
            (!Number.isFinite(maximum) || maximum <= minimum || initial > maximum)
        ) {
            issues.push({ code: 'invalid-bounds', index });
        }
    });
    return issues;
};

export const validateResourceReferences = (config: QuestConfig): ResourceReferenceIssue[] => {
    const allowed = allResourceKeys(config);
    const known = (name: unknown) => {
        const key = String(name ?? '')
            .trim()
            .toLowerCase();
        return Boolean(key) && allowed.has(key);
    };
    const issues: ResourceReferenceIssue[] = [];
    const checkDeck = (
        deck: QuestConfig['chanceCards'],
        scope: 'chance' | 'community'
    ) => {
        (deck || []).forEach((card, cardIndex) => {
            (card.resourceChanges || []).forEach((change, changeIndex) => {
                if (!known(change.name)) {
                    issues.push({ scope, cardIndex, changeIndex, name: String(change.name ?? '') });
                }
            });
        });
    };
    checkDeck(config.chanceCards, 'chance');
    checkDeck(config.communityChestCards || [], 'community');
    Object.entries(config.pregeneratedScenarios || {}).forEach(([scenarioKey, list]) => {
        (list || []).forEach((scenario, scenarioIndex) => {
            (scenario.choices || []).forEach((choice, choiceIndex) => {
                (choice.outcome?.resourceChanges || []).forEach((change, changeIndex) => {
                    if (!known(change.name)) {
                        issues.push({
                            scope: 'scenario',
                            scenarioKey,
                            scenarioIndex,
                            choiceIndex,
                            changeIndex,
                            name: String(change.name ?? ''),
                        });
                    }
                });
            });
        });
    });
    return issues;
};

const mapCardDecks = (
    config: QuestConfig,
    mapChanges: (changes: QuestConfig['chanceCards'][number]['resourceChanges']) => QuestConfig['chanceCards'][number]['resourceChanges']
): Pick<QuestConfig, 'chanceCards' | 'communityChestCards'> => ({
    chanceCards: (config.chanceCards || []).map((card) => ({
        ...card,
        resourceChanges: mapChanges(card.resourceChanges || []),
    })),
    communityChestCards: (config.communityChestCards || []).map((card) => ({
        ...card,
        resourceChanges: mapChanges(card.resourceChanges || []),
    })),
});

const mapScenarioChoices = (
    scenarios: QuestConfig['pregeneratedScenarios'],
    mapChoice: (choice: Choice) => Choice
): QuestConfig['pregeneratedScenarios'] => {
    if (!scenarios) return scenarios;
    const next: Record<string, ManagedScenario[]> = {};
    for (const [key, list] of Object.entries(scenarios)) {
        next[key] = (list || []).map((scenario) => ({
            ...scenario,
            choices: [mapChoice(scenario.choices[0]), mapChoice(scenario.choices[1])] as [
                Choice,
                Choice,
            ],
        }));
    }
    return next;
};

export interface ResourceCleanupResult {
    quest: QuestConfig;
    removedName: string;
    cleanedChanges: number;
}

export const cleanupRemovedResource = (
    config: QuestConfig,
    removedIndex: number
): ResourceCleanupResult => {
    const resources = config.resources || [];
    const removed = resources[removedIndex];
    if (!removed) {
        return { quest: config, removedName: '', cleanedChanges: 0 };
    }
    const removedKeys = new Set(resourceKeysFor(removed));
    let cleanedChanges = 0;
    const filterChanges = (
        changes: QuestConfig['chanceCards'][number]['resourceChanges']
    ) => {
        const next = (changes || []).filter((change) => {
            const key = String(change.name ?? '')
                .trim()
                .toLowerCase();
            return !removedKeys.has(key);
        });
        cleanedChanges += (changes || []).length - next.length;
        return next;
    };

    const decks = mapCardDecks({ ...config, resources: [] }, filterChanges);
    const scenarioChoices = mapScenarioChoices(config.pregeneratedScenarios, (choice) => ({
        ...choice,
        outcome: {
            ...choice.outcome,
            resourceChanges: filterChanges(choice.outcome?.resourceChanges || []),
        },
    }));

    return {
        quest: {
            ...config,
            resources: resources.filter((_, index) => index !== removedIndex),
            chanceCards: decks.chanceCards,
            communityChestCards: decks.communityChestCards,
            ...(scenarioChoices ? { pregeneratedScenarios: scenarioChoices } : {}),
        },
        removedName: getLocalizedString(removed.name, 'en'),
        cleanedChanges,
    };
};

export const renameResourceReferences = (
    config: QuestConfig,
    oldName: string,
    newName: string
): QuestConfig => {
    const from = oldName.trim().toLowerCase();
    const to = newName.trim().toLowerCase();
    if (!from || !to || from === to) return config;
    const renameChanges = (
        changes: QuestConfig['chanceCards'][number]['resourceChanges']
    ) =>
        (changes || []).map((change) =>
            String(change.name ?? '')
                .trim()
                .toLowerCase() === from
                ? { ...change, name: to }
                : change
        );
    const decks = mapCardDecks(config, renameChanges);
    const scenarioChoices = mapScenarioChoices(config.pregeneratedScenarios, (choice) => ({
        ...choice,
        outcome: {
            ...choice.outcome,
            resourceChanges: renameChanges(choice.outcome?.resourceChanges || []),
        },
    }));
    return {
        ...config,
        ...decks,
        ...(scenarioChoices ? { pregeneratedScenarios: scenarioChoices } : {}),
    };
};
