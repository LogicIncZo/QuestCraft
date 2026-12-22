import type { LanguageCode, LocalizedString, QuestConfig } from '../types';
import { BoardLocationType } from '../types';
import { getLocalizedString } from './localization';
import {
    BOARD_SIZE_MAX,
    BOARD_SIZE_MIN,
    boardSizeIssueFor,
} from './table';
import { validateQuestResources, validateResourceReferences } from './questEditor';

export type PreflightSeverity = 'error' | 'warning';
export type PreflightSection = 'Overview' | 'Board' | 'Resources' | 'Cards' | 'Scenarios';

export interface PreflightIssue {
    id: string;
    severity: PreflightSeverity;
    section: PreflightSection;
    code: string;
    messageKey: string;
    params?: Record<string, string | number>;
}

export interface PreflightResult {
    errors: PreflightIssue[];
    warnings: PreflightIssue[];
    valid: boolean;
}

const SUPPORTED_LANGUAGES: LanguageCode[] = ['en', 'es', 'hi', 'ta'];
const DIFFICULTIES = ['introductory', 'intermediate', 'advanced'];

const hasText = (value: LocalizedString | string | undefined, language: LanguageCode): boolean => {
    if (typeof value === 'string') return Boolean(value.trim());
    if (!value || typeof value !== 'object') return false;
    return Boolean(String(value[language] ?? '').trim());
};

const englishText = (value: LocalizedString | string | undefined): string => {
    if (typeof value === 'string') return value.trim();
    if (!value || typeof value !== 'object') return '';
    return String(value.en ?? '').trim();
};

export function validateQuestPreflight(config: QuestConfig): PreflightResult {
    const errors: PreflightIssue[] = [];
    const warnings: PreflightIssue[] = [];
    let counter = 0;
    const add = (
        severity: PreflightSeverity,
        section: PreflightSection,
        code: string,
        messageKey: string,
        params?: Record<string, string | number>
    ) => {
        counter += 1;
        const issue: PreflightIssue = {
            id: `${severity}-${code}-${counter}`,
            severity,
            section,
            code,
            messageKey,
            ...(params ? { params } : {}),
        };
        if (severity === 'error') errors.push(issue);
        else warnings.push(issue);
    };

    /* ------------------------------ Overview ------------------------------ */
    if (!englishText(config.name)) {
        add('error', 'Overview', 'quest-name-required', 'preflightQuestNameRequired');
    }
    if (!englishText(config.description)) {
        add(
            'warning',
            'Overview',
            'quest-description-missing',
            'preflightQuestDescriptionWarning'
        );
    }

    const metadata = config.metadata;
    if (
        !metadata ||
        metadata.minPlayers === undefined ||
        metadata.maxPlayers === undefined
    ) {
        add('warning', 'Overview', 'metadata-players-missing', 'preflightPlayersMissing');
    } else {
        const min = Number(metadata.minPlayers);
        const max = Number(metadata.maxPlayers);
        if (
            !Number.isFinite(min) ||
            !Number.isFinite(max) ||
            min < 1 ||
            max > 8 ||
            min > max
        ) {
            add('error', 'Overview', 'metadata-players-invalid', 'preflightPlayersInvalid');
        }
    }

    if (!metadata?.difficulty) {
        add('warning', 'Overview', 'metadata-difficulty-missing', 'preflightDifficultyMissing');
    } else if (!DIFFICULTIES.includes(metadata.difficulty)) {
        add('error', 'Overview', 'metadata-difficulty-invalid', 'preflightDifficultyInvalid');
    }

    if (!metadata?.tags || !Array.isArray(metadata.tags) || metadata.tags.length === 0) {
        add('warning', 'Overview', 'metadata-tags-missing', 'preflightTagsMissing');
    } else if (metadata.tags.some((tag) => !String(tag ?? '').trim())) {
        add('error', 'Overview', 'metadata-tags-invalid', 'preflightTagsInvalid');
    }

    if (metadata?.durationMinutes !== undefined) {
        const duration = Number(metadata.durationMinutes);
        if (!Number.isFinite(duration) || duration <= 0) {
            add('error', 'Overview', 'metadata-duration-invalid', 'preflightDurationInvalid');
        }
    }

    /* ------------------------------- Board -------------------------------- */
    const locations = Array.isArray(config.board?.locations) ? config.board.locations : [];
    const count = locations.length;
    const sizeIssue = boardSizeIssueFor(count);
    if (sizeIssue === 'min') {
        add('error', 'Board', 'board-size-min', 'makerBoardMinError', { min: BOARD_SIZE_MIN });
    } else if (sizeIssue === 'max') {
        add('error', 'Board', 'board-size-max', 'makerBoardMaxError', { max: BOARD_SIZE_MAX });
    } else if (sizeIssue === 'group-of-four') {
        add('error', 'Board', 'board-size-group', 'makerBoardGroupError', { count });
    }

    if (!locations.some((location) => location.type === BoardLocationType.START)) {
        add('error', 'Board', 'board-start-missing', 'preflightMissingStart');
    }
    const hasJail = locations.some((location) => location.type === BoardLocationType.JAIL);
    if (!hasJail) {
        add('error', 'Board', 'board-jail-missing', 'preflightMissingJail');
    } else {
        const jailPosition = Number(config.board?.jailPosition);
        if (
            !Number.isInteger(jailPosition) ||
            jailPosition < 0 ||
            jailPosition >= count ||
            locations[jailPosition]?.type !== BoardLocationType.JAIL
        ) {
            add('error', 'Board', 'board-jail-invalid', 'preflightInvalidJail');
        }
    }

    const seenNames = new Map<string, number>();
    locations.forEach((location, index) => {
        const name = englishText(location.name);
        if (!name) {
            add('error', 'Board', 'board-space-empty-name', 'preflightEmptySpace', {
                number: index + 1,
            });
            return;
        }
        const key = name.toLowerCase();
        if (seenNames.has(key)) {
            add('error', 'Board', 'board-space-duplicate', 'preflightDuplicateSpace', {
                name,
            });
        } else {
            seenNames.set(key, index);
        }
        if (
            (location.type === BoardLocationType.PROPERTY ||
                location.type === BoardLocationType.UTILITY) &&
            !englishText(location.description)
        ) {
            add('warning', 'Board', 'board-space-description-missing', 'preflightSpaceDescriptionWarning', {
                number: index + 1,
                name,
            });
        }
    });

    /* ----------------------------- Resources ------------------------------ */
    for (const issue of validateQuestResources(config)) {
        if (issue.code === 'empty-list') {
            add('error', 'Resources', 'resource-empty-list', 'makerResourceMinError');
        } else if (issue.code === 'empty-name') {
            add('error', 'Resources', 'resource-empty-name', 'makerResourceEmptyNameError', {
                number: (issue.index ?? 0) + 1,
            });
        } else if (issue.code === 'duplicate-name') {
            add('error', 'Resources', 'resource-duplicate-name', 'makerResourceDuplicateError', {
                name: issue.name || '',
            });
        } else if (issue.code === 'invalid-initial') {
            add('error', 'Resources', 'resource-invalid-initial', 'makerResourceInitialError', {
                number: (issue.index ?? 0) + 1,
            });
        } else if (issue.code === 'invalid-bounds') {
            add('error', 'Resources', 'resource-invalid-bounds', 'makerResourceBoundsError', {
                number: (issue.index ?? 0) + 1,
            });
        }
    }

    /* ------------------------------- Cards -------------------------------- */
    const checkDeck = (
        cards: QuestConfig['chanceCards'],
        deckKey: 'chance' | 'community'
    ) => {
        const list = Array.isArray(cards) ? cards : [];
        list.forEach((card, cardIndex) => {
            const number = cardIndex + 1;
            if (!englishText(card.description)) {
                add('warning', 'Cards', 'card-description-empty', 'preflightCardDescriptionWarning', {
                    deck: deckKey,
                    number,
                });
            }
            if (!Array.isArray(card.resourceChanges)) {
                add('error', 'Cards', 'card-change-invalid', 'preflightCardChangeInvalid', {
                    deck: deckKey,
                    number,
                });
                return;
            }
            card.resourceChanges.forEach((change) => {
                if (!change || !Number.isFinite(Number(change.value))) {
                    add('error', 'Cards', 'card-change-invalid', 'preflightCardChangeInvalid', {
                        deck: deckKey,
                        number,
                    });
                }
            });
        });
    };
    checkDeck(config.chanceCards || [], 'chance');
    checkDeck(config.communityChestCards || [], 'community');

    const referenceIssues = validateResourceReferences(config);
    referenceIssues.forEach((issue) => {
        if (issue.scope === 'scenario') {
            add('error', 'Scenarios', 'scenario-resource-unknown', 'makerUnknownResourceRef', {
                name: issue.name,
            });
        } else {
            add('error', 'Cards', 'card-resource-unknown', 'makerUnknownResourceRef', {
                name: issue.name,
            });
        }
    });

    /* ----------------------------- Scenarios ------------------------------ */
    const spaceNames = new Set(
        locations
            .map((location) => getLocalizedString(location.name, 'en').trim())
            .filter(Boolean)
    );
    const scenarioMap = config.pregeneratedScenarios || {};
    Object.entries(scenarioMap).forEach(([spaceKey, scenarios]) => {
        if (!spaceNames.has(spaceKey.trim())) {
            add('error', 'Scenarios', 'scenario-target-missing', 'preflightScenarioMissingSpace', {
                space: spaceKey,
            });
        }
        const list = Array.isArray(scenarios) ? scenarios : [];
        if (list.length === 0) {
            add('warning', 'Scenarios', 'scenario-list-empty', 'preflightScenarioEmptyList', {
                space: spaceKey,
            });
            return;
        }
        list.forEach((scenario, scenarioIndex) => {
            if (!scenario || typeof scenario !== 'object') {
                add('error', 'Scenarios', 'scenario-invalid', 'preflightScenarioInvalid', {
                    space: spaceKey,
                    number: scenarioIndex + 1,
                });
                return;
            }
            const title = englishText(scenario.title) || spaceKey;
            if (!englishText(scenario.title)) {
                add('error', 'Scenarios', 'scenario-title-missing', 'preflightScenarioTitleMissing', {
                    number: scenarioIndex + 1,
                    space: spaceKey,
                });
            }
            if (!englishText(scenario.description)) {
                add(
                    'warning',
                    'Scenarios',
                    'scenario-description-missing',
                    'preflightScenarioDescriptionMissing',
                    { title }
                );
            }
            const choices = Array.isArray(scenario.choices) ? scenario.choices : [];
            if (choices.length < 2) {
                add('error', 'Scenarios', 'scenario-choices-missing', 'preflightScenarioChoices', {
                    title,
                });
            }
            choices.forEach((choice, choiceIndex) => {
                const number = choiceIndex + 1;
                if (!choice || !englishText(choice.text)) {
                    add(
                        'error',
                        'Scenarios',
                        'scenario-choice-text-missing',
                        'preflightChoiceTextMissing',
                        { title, number }
                    );
                }
                const outcome = choice?.outcome;
                if (
                    !outcome ||
                    typeof outcome !== 'object' ||
                    !Array.isArray(outcome.resourceChanges) ||
                    outcome.resourceChanges.some(
                        (change) => !change || !Number.isFinite(Number(change.value))
                    )
                ) {
                    add(
                        'error',
                        'Scenarios',
                        'scenario-effect-invalid',
                        'preflightScenarioEffectInvalid',
                        { title, number }
                    );
                    return;
                }
                if (!englishText(outcome.explanation)) {
                    add(
                        'warning',
                        'Scenarios',
                        'scenario-outcome-missing',
                        'preflightChoiceOutcomeMissing',
                        { title, number }
                    );
                }
            });
        });
    });

    /* --------------------------- Localization ----------------------------- */
    const declared = Array.isArray(config.supportedLanguages) && config.supportedLanguages.length
        ? config.supportedLanguages.filter((lang) => SUPPORTED_LANGUAGES.includes(lang))
        : (['en'] as LanguageCode[]);

    const checkTranslations = (
        value: LocalizedString | string | undefined,
        language: LanguageCode,
        section: PreflightSection,
        field: string,
        extra: Record<string, string | number> = {}
    ) => {
        if (hasText(value, language)) return;
        add('warning', section, 'localization-missing', 'preflightLocalizationMissing', {
            field,
            language: language.toUpperCase(),
            ...extra,
        });
    };

    declared
        .filter((language) => language !== 'en')
        .forEach((language) => {
            checkTranslations(config.name, language, 'Overview', 'quest-name');
            checkTranslations(config.description, language, 'Overview', 'quest-description');
            locations.forEach((location, index) => {
                const extra = { number: index + 1 };
                checkTranslations(location.name, language, 'Board', 'space-name', extra);
                checkTranslations(
                    location.description,
                    language,
                    'Board',
                    'space-description',
                    extra
                );
            });
            (config.resources || []).forEach((resource, index) => {
                checkTranslations(resource.name, language, 'Resources', 'resource-name', {
                    number: index + 1,
                });
            });
            [...(config.chanceCards || []), ...(config.communityChestCards || [])].forEach(
                (card, index) => {
                    checkTranslations(
                        card.description,
                        language,
                        'Cards',
                        'card-description',
                        { number: index + 1 }
                    );
                }
            );
        });

    return { errors, warnings, valid: errors.length === 0 };
}
