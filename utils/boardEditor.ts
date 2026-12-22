import type { BoardLocation, QuestConfig } from '../types';
import { BoardLocationType } from '../types';
import { getLocalizedString } from './localization';
import { newSpaceName } from './table';

export interface RemoveSpaceResult {
    quest: QuestConfig;
    removedName: string;
    clearedScenarioKeys: string[];
}

const locationScenarioKey = (location: BoardLocation): string =>
    getLocalizedString(location.name, 'en').trim();

export function appendBoardSpaces(config: QuestConfig, count: number): QuestConfig {
    const current = config.board.locations;
    const usedNames = new Set(
        current.map((location) =>
            getLocalizedString(location.name, 'en')
                .trim()
                .toLowerCase()
        )
    );
    let nextNumber = current.length + 1;
    const added: BoardLocation[] = Array.from({ length: count }, () => {
        let name = newSpaceName(nextNumber);
        while (usedNames.has(getLocalizedString(name, 'en').toLowerCase())) {
            nextNumber += 1;
            name = newSpaceName(nextNumber);
        }
        usedNames.add(getLocalizedString(name, 'en').toLowerCase());
        nextNumber += 1;
        return {
            name,
            description: { en: '' },
            type: BoardLocationType.PROPERTY,
            color: 'bg-amber-600',
        };
    });
    return {
        ...config,
        board: {
            ...config.board,
            locations: [...current, ...added],
        },
    };
}

export function removeSpaceFromQuest(config: QuestConfig, index: number): RemoveSpaceResult {
    const locations = config.board.locations;
    if (index < 0 || index >= locations.length) {
        return { quest: config, removedName: '', clearedScenarioKeys: [] };
    }
    const removed = locations[index];
    const remaining = [...locations.slice(0, index), ...locations.slice(index + 1)];
    const removedName = locationScenarioKey(removed);

    let jailPosition = config.board.jailPosition;
    const removedWasJail = index === jailPosition || removed.type === BoardLocationType.JAIL;
    if (index < jailPosition) jailPosition -= 1;
    if (removedWasJail || jailPosition < 0 || jailPosition >= remaining.length) {
        const nextJail = remaining.findIndex(
            (location) => location.type === BoardLocationType.JAIL
        );
        jailPosition = nextJail >= 0 ? nextJail : 0;
    }

    const clearedScenarioKeys: string[] = [];
    let pregeneratedScenarios = config.pregeneratedScenarios;
    if (pregeneratedScenarios) {
        const remainingKeys = new Set(remaining.map(locationScenarioKey));
        const nextScenarios = { ...pregeneratedScenarios };
        for (const key of Object.keys(nextScenarios)) {
            if (!remainingKeys.has(key)) {
                delete nextScenarios[key];
                clearedScenarioKeys.push(key);
            }
        }
        pregeneratedScenarios = nextScenarios;
    }

    return {
        quest: {
            ...config,
            ...(pregeneratedScenarios ? { pregeneratedScenarios } : {}),
            board: {
                ...config.board,
                jailPosition,
                locations: remaining,
            },
        },
        removedName,
        clearedScenarioKeys,
    };
}
