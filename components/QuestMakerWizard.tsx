import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
    BoardLocation,
    LanguageCode,
    QuestConfig,
    ResourceChange,
    ResourceDefinition,
} from '../types';
import { BoardLocationType } from '../types';
import {
    enhanceQuestIdea,
    evaluateQuestIdea,
    generatePregeneratedScenarios,
    generateQuestOutline,
    generateRandomQuestIdea,
} from '../services/aiService';
import { settingsService } from '../services/settingsService';
import { useTranslation } from '../services/i18n';
import { logger } from '../services/logger';
import { getLocalizedString } from '../utils/localization';
import {
    BOARD_SIZE_MAX,
    BOARD_SIZE_MIN,
    SPACE_META,
    accentForQuest,
    boardSizeIssueFor,
    deedColor,
    ringPosition,
} from '../utils/table';
import { appendBoardSpaces, removeSpaceFromQuest } from '../utils/boardEditor';
import { resourceKey } from '../utils/questView';
import {
    cleanupRemovedResource,
    isKnownResourceName,
    renameResourceReferences,
    validateQuestResources,
    validateResourceReferences,
} from '../utils/questEditor';
import {
    QUEST_TEMPLATES,
    createQuestFromTemplate,
    type QuestTemplateId,
} from '../utils/questTemplates';
import {
    validateQuestPreflight,
    type PreflightIssue,
    type PreflightResult,
    type PreflightSection,
} from '../utils/questValidation';
import {
    clearMakerDraft,
    saveMakerDraft,
    type MakerDraftRecord,
    type MakerDraftStep,
    type MakerDraftTab,
} from '../services/makerDraftStorage';
import { Icon } from './Icon';

interface QuestMakerPageProps {
    onLoadQuest: (questConfig: QuestConfig) => void;
    onDraftUpdate: (draft: QuestConfig | null) => void;
    draftQuest: QuestConfig | null;
    onSaveDraft?: (config: QuestConfig) => void | boolean;
    onToast?: (message: string) => void;
    initialRestore?: MakerDraftRecord | null;
}

type MakerStep = MakerDraftStep;
type StudioTab = MakerDraftTab;
type GenerationStatus = 'pending' | 'generating' | 'done' | 'error';

interface ScenarioGenerationProgress {
    locationName: string;
    location: BoardLocation;
    status: GenerationStatus;
    error?: string;
}

const LANGUAGES: { code: LanguageCode; name: string }[] = [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
    { code: 'hi', name: 'Hindi' },
    { code: 'ta', name: 'Tamil' },
];

const STUDIO_TABS: StudioTab[] = ['Overview', 'Resources', 'Board', 'Cards', 'Scenarios'];
const AUTOSAVE_DEBOUNCE_MS = 400;

const PREFLIGHT_FIELD_KEYS: Record<string, string> = {
    'quest-name': 'preflightFieldQuestName',
    'quest-description': 'preflightFieldQuestDescription',
    'space-name': 'preflightFieldSpaceName',
    'space-description': 'preflightFieldSpaceDescription',
    'resource-name': 'preflightFieldResourceName',
    'card-description': 'preflightFieldCardDescription',
};

const RESOURCE_ICON_OPTIONS: ResourceDefinition['icon'][] = [
    'MoneyIcon',
    'TimeIcon',
    'InfoIcon',
];

const RESOURCE_COLOR_OPTIONS = [
    'bg-amber-600',
    'bg-green-500',
    'bg-blue-500',
    'bg-purple-500',
];

const RESOURCE_ICON_KEYS: Record<ResourceDefinition['icon'], string> = {
    MoneyIcon: 'makerIconMoney',
    TimeIcon: 'makerIconTime',
    InfoIcon: 'makerIconInfo',
};

const RESOURCE_COLOR_KEYS: Record<string, string> = {
    'bg-amber-600': 'makerColorAmber',
    'bg-green-500': 'makerColorGreen',
    'bg-blue-500': 'makerColorBlue',
    'bg-purple-500': 'makerColorPurple',
};

const DEED_CYCLE = [
    'bg-amber-600',
    'bg-rose-600',
    'bg-emerald-600',
    'bg-blue-500',
    'bg-purple-500',
    'bg-stone-500',
];

const typeLabel = (type: BoardLocationType): string =>
    (SPACE_META[type] || SPACE_META.PROPERTY).label;

const chipClassFor = (type: BoardLocationType): string => {
    if (
        type === BoardLocationType.START ||
        type === BoardLocationType.JAIL ||
        type === BoardLocationType.FREE_PARKING ||
        type === BoardLocationType.GO_TO_JAIL
    ) {
        return 'type-special';
    }
    if (type === BoardLocationType.CHANCE || type === BoardLocationType.COMMUNITY_CHEST) {
        return 'type-event';
    }
    return '';
};

const formatDelta = (change: ResourceChange): string => {
    const value = Number(change.value) || 0;
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return `${change.name.replace(/(^|\s)\S/g, (m) => m.toUpperCase())} ${sign}${Math.abs(value)}`;
};

const QuestMakerPage: React.FC<QuestMakerPageProps> = ({
    onLoadQuest,
    onDraftUpdate,
    draftQuest,
    onSaveDraft,
    onToast,
    initialRestore = null,
}) => {
    const { language, t } = useTranslation();
    const tabLabel = (name: StudioTab) => t(`makerTab${name}`);
    const restoredBrief = initialRestore?.brief;
    const [step, setStep] = useState<MakerStep>(
        initialRestore?.step === 'brief' ? 'brief' : draftQuest ? 'studio' : 'brief'
    );
    const [tab, setTab] = useState<StudioTab>(initialRestore?.tab ?? 'Board');
    const [jsonOpen, setJsonOpen] = useState(false);
    const [dragIndex, setDragIndex] = useState<number | null>(null);
    const [restoreNotice, setRestoreNotice] = useState(Boolean(initialRestore));

    // Brief fields
    const [idea, setIdea] = useState(restoredBrief?.idea ?? '');
    const [ideaNote, setIdeaNote] = useState<string | null>(null);
    const [ageGroup, setAgeGroup] = useState(restoredBrief?.ageGroup ?? 'any');
    const [numLocations, setNumLocations] = useState(restoredBrief?.numLocations ?? 20);
    const [numScenarios, setNumScenarios] = useState(restoredBrief?.numScenarios ?? 1);
    const [positivity, setPositivity] = useState(restoredBrief?.positivity ?? 0.5);
    const [groundingInReality, setGroundingInReality] = useState(
        restoredBrief?.groundingInReality ?? false
    );
    const [supportedLanguages, setSupportedLanguages] = useState<LanguageCode[]>(
        restoredBrief?.supportedLanguages?.length ? restoredBrief.supportedLanguages : ['en']
    );
    const [isLoading, setIsLoading] = useState(false);
    const [isSubmittingIdea, setIsSubmittingIdea] = useState(false);
    const [briefError, setBriefError] = useState('');

    // Studio helpers
    const [tone, setTone] = useState('Balanced');
    const [players, setPlayers] = useState('2–4');
    const [scenarioProgress, setScenarioProgress] = useState<ScenarioGenerationProgress[]>([]);
    const [isGenerating, setIsGenerating] = useState(false);
    const [genMessage, setGenMessage] = useState('');
    const [boardNotice, setBoardNotice] = useState<
        'min' | 'max' | 'scenarios' | null
    >(null);
    const [clearedScenarioCount, setClearedScenarioCount] = useState(0);
    const [resourceNotice, setResourceNotice] = useState<'min' | 'cleaned' | null>(null);
    const [cleanedResourceRefs, setCleanedResourceRefs] = useState(0);
    const [cleanedResourceName, setCleanedResourceName] = useState('');

    const draftRef = useRef(draftQuest);
    draftRef.current = draftQuest;

    const hasDraft = Boolean(draftQuest);
    const hasDraftRef = useRef(hasDraft);
    useEffect(() => {
        if (hasDraft && !hasDraftRef.current) setStep('studio');
        hasDraftRef.current = hasDraft;
    }, [hasDraft]);

    // Debounced autosave of the active draft plus studio/brief metadata (issue #110).
    const autosaveTimerRef = useRef<number | null>(null);
    const cancelAutosave = useCallback(() => {
        if (autosaveTimerRef.current !== null) {
            window.clearTimeout(autosaveTimerRef.current);
            autosaveTimerRef.current = null;
        }
    }, []);
    useEffect(() => {
        if (!draftQuest) return;
        cancelAutosave();
        autosaveTimerRef.current = window.setTimeout(() => {
            autosaveTimerRef.current = null;
            saveMakerDraft({
                draft: draftQuest,
                tab,
                step,
                brief: {
                    idea,
                    ageGroup,
                    numLocations,
                    numScenarios,
                    positivity,
                    groundingInReality,
                    supportedLanguages,
                },
            });
        }, AUTOSAVE_DEBOUNCE_MS);
        return cancelAutosave;
    }, [
        draftQuest,
        tab,
        step,
        idea,
        ageGroup,
        numLocations,
        numScenarios,
        positivity,
        groundingInReality,
        supportedLanguages,
        cancelAutosave,
    ]);

    const locations = useMemo(() => draftQuest?.board?.locations || [], [draftQuest]);
    const scenariosByLocation = useMemo(
        () => draftQuest?.pregeneratedScenarios || {},
        [draftQuest]
    );
    const scenarioCount = useMemo(
        () =>
            Object.values(scenariosByLocation).reduce(
                (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
                0
            ),
        [scenariosByLocation]
    );

    const preflight = useMemo<PreflightResult>(
        () =>
            draftQuest
                ? validateQuestPreflight(draftQuest)
                : { errors: [], warnings: [], valid: true },
        [draftQuest]
    );
    const resourceIssues = useMemo(
        () => (draftQuest ? validateQuestResources(draftQuest) : []),
        [draftQuest]
    );
    const referenceIssues = useMemo(
        () => (draftQuest ? validateResourceReferences(draftQuest) : []),
        [draftQuest]
    );
    const resourceIssueText = (issue: (typeof resourceIssues)[number]): string => {
        switch (issue.code) {
            case 'empty-list':
                return t('makerResourceMinError');
            case 'empty-name':
                return t('makerResourceEmptyNameError', { number: (issue.index ?? 0) + 1 });
            case 'duplicate-name':
                return t('makerResourceDuplicateError', { name: issue.name || '' });
            case 'invalid-bounds':
                return t('makerResourceBoundsError', { number: (issue.index ?? 0) + 1 });
            case 'invalid-initial':
                return t('makerResourceInitialError', { number: (issue.index ?? 0) + 1 });
            default:
                return '';
        }
    };

    const updateDraft = useCallback(
        (next: QuestConfig) => {
            onDraftUpdate(next);
        },
        [onDraftUpdate]
    );

    const handleDraftChange = <K extends keyof QuestConfig>(key: K, value: QuestConfig[K]) => {
        if (!draftQuest) return;
        updateDraft({ ...draftQuest, [key]: value });
    };

    const handleEnhanceIdea = async () => {
        if (!idea.trim()) return;
        logger.info('[QuestMaker] User clicked Enhance Idea.');
        setIsSubmittingIdea(true);
        setBriefError('');
        try {
            if (settingsService.getAiSettings().providerId === 'community') {
                const screen = await evaluateQuestIdea(idea, ageGroup);
                if (screen && screen.suitableProbability < 0.5) {
                    setIdeaNote(
                        screen.improvementHint
                            ? `Heads up: ${screen.improvementHint}. Enhancing anyway.`
                            : 'Heads up: this idea may need sharpening. Enhancing anyway.'
                    );
                } else {
                    setIdeaNote(null);
                }
            }
            const enhancedIdea = await enhanceQuestIdea(idea, ageGroup);
            setIdea(enhancedIdea);
        } catch (error: any) {
            setBriefError(
                error?.name === 'TokenLimitExceededError'
                    ? error.message
                    : `Could not enhance the idea: ${
                          error instanceof Error ? error.message : String(error)
                      }`
            );
        } finally {
            setIsSubmittingIdea(false);
        }
    };

    const handleSurpriseMe = async () => {
        logger.info('[QuestMaker] User clicked Surprise Me.');
        setIsSubmittingIdea(true);
        setBriefError('');
        try {
            const randomIdea = await generateRandomQuestIdea(ageGroup);
            setIdea(randomIdea);
        } catch (error: any) {
            setBriefError(
                error?.name === 'TokenLimitExceededError'
                    ? error.message
                    : `Could not generate an idea: ${
                          error instanceof Error ? error.message : String(error)
                      }`
            );
        } finally {
            setIsSubmittingIdea(false);
        }
    };

    const handleGenerateOutline = async () => {
        if (!idea.trim()) {
            setBriefError('Describe your idea first, or use Surprise me.');
            return;
        }
        logger.info('[QuestMaker] User clicked Generate Outline.');
        setIsLoading(true);
        setBriefError('');
        onDraftUpdate(null);
        try {
            const generatedQuest = await generateQuestOutline(
                idea,
                numLocations,
                positivity,
                groundingInReality,
                supportedLanguages
            );
            onDraftUpdate(generatedQuest);
            setStep('studio');
            setTab('Board');
        } catch (error: any) {
            setBriefError(
                error?.name === 'TokenLimitExceededError'
                    ? error.message
                    : `Could not generate the quest outline: ${
                          error instanceof Error ? error.message : String(error)
                      }`
            );
        } finally {
            setIsLoading(false);
        }
    };

    const handleUseTemplate = (templateId: QuestTemplateId) => {
        logger.info(`[QuestMaker] Starting from template: ${templateId}`);
        const templateDraft = createQuestFromTemplate(templateId, language as LanguageCode);
        onDraftUpdate(templateDraft);
        setTab('Board');
        setJsonOpen(false);
        setBriefError('');
        setStep('studio');
        onToast?.(t('makerTemplateStartedToast'));
    };

    const handleLanguageToggle = (code: LanguageCode) => {
        setSupportedLanguages((prev) => {
            const next = prev.includes(code)
                ? prev.filter((lang) => lang !== code)
                : [...prev, code];
            return next.length > 0 ? next : prev;
        });
    };

    const runScenarioGeneration = useCallback(
        async (locationsToGenerate: BoardLocation[]) => {
            const base = draftRef.current;
            if (!base) return;
            setIsGenerating(true);
            setGenMessage('');
            let latest = base;
            const { aiRequestDelayMs = 1100 } = settingsService.getAiSettings();
            const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));
            let stopped = false;

            for (const location of locationsToGenerate) {
                const locationName = getLocalizedString(location.name, 'en');
                setScenarioProgress((prev) =>
                    prev.map((p) =>
                        p.locationName === locationName
                            ? { ...p, status: 'generating', error: undefined }
                            : p
                    )
                );
                try {
                    const scenarios = await generatePregeneratedScenarios({
                        questConfig: latest,
                        location,
                        numScenarios,
                        language,
                        useGrounding: false,
                    });
                    if (scenarios.length > 0) {
                        latest = {
                            ...latest,
                            pregeneratedScenarios: {
                                ...(latest.pregeneratedScenarios || {}),
                                [locationName]: scenarios,
                            },
                        };
                        updateDraft(latest);
                    }
                    setScenarioProgress((prev) =>
                        prev.map((p) =>
                            p.locationName === locationName ? { ...p, status: 'done' } : p
                        )
                    );
                } catch (error: any) {
                    const errorMessage = error instanceof Error ? error.message : String(error);
                    if (error?.name === 'TokenLimitExceededError') {
                        setGenMessage(errorMessage);
                        stopped = true;
                        break;
                    }
                    console.error(`Failed to generate scenarios for ${locationName}:`, error);
                    setScenarioProgress((prev) =>
                        prev.map((p) =>
                            p.locationName === locationName
                                ? { ...p, status: 'error', error: errorMessage }
                                : p
                        )
                    );
                }
                if (locationsToGenerate.indexOf(location) < locationsToGenerate.length - 1) {
                    await delay(aiRequestDelayMs);
                }
            }
            setIsGenerating(false);
            if (!stopped) {
                onToast?.('Scenario generation finished');
            }
        },
        [language, numScenarios, onToast, updateDraft]
    );

    const handleGenerateScenarios = async () => {
        if (!draftQuest || numScenarios === 0) {
            onToast?.('Scenarios per location is zero; spaces use on-the-spot dilemmas');
            return;
        }
        const scenarioLocations = draftQuest.board.locations.filter(
            (loc) =>
                loc.type === BoardLocationType.PROPERTY || loc.type === BoardLocationType.UTILITY
        );
        const initialProgress = scenarioLocations.map((location) => ({
            locationName: getLocalizedString(location.name, 'en'),
            location,
            status: 'pending' as GenerationStatus,
        }));
        setScenarioProgress(initialProgress);
        setTab('Scenarios');
        void runScenarioGeneration(scenarioLocations);
    };

    const handleRetryScenario = (location: BoardLocation) => {
        setScenarioProgress((prev) =>
            prev.map((p) =>
                p.locationName === getLocalizedString(location.name, 'en')
                    ? { ...p, status: 'pending', error: undefined }
                    : p
            )
        );
        void runScenarioGeneration([location]);
    };

    const boardSizeIssue = boardSizeIssueFor(locations.length);
    const boardSizeError =
        boardSizeIssue === 'min'
            ? t('makerBoardMinError', { min: BOARD_SIZE_MIN })
            : boardSizeIssue === 'max'
              ? t('makerBoardMaxError', { max: BOARD_SIZE_MAX })
              : boardSizeIssue === 'group-of-four'
                ? t('makerBoardGroupError', { count: locations.length })
                : null;
    const preflightBlocked = preflight.errors.length > 0;
    const preflightBlockedReason = t('makerPreflightBlockedHint', {
        count: preflight.errors.length,
    });
    const draftValid = preflight.valid;
    const boardInlineError =
        boardNotice === 'min'
            ? t('makerBoardMinError', { min: BOARD_SIZE_MIN })
            : boardNotice === 'max'
              ? t('makerBoardMaxError', { max: BOARD_SIZE_MAX })
              : boardSizeError;

    const moveSpace = (from: number, to: number) => {
        if (!draftQuest) return;
        const current = draftQuest.board.locations;
        if (from === to || to < 0 || to >= current.length || from < 0 || from >= current.length) {
            return;
        }
        const next = [...current];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        handleDraftChange('board', { ...draftQuest.board, locations: next });
    };

    const handleAddOneSpace = () => {
        if (!draftQuest) return;
        const current = draftQuest.board.locations;
        if (current.length >= BOARD_SIZE_MAX) {
            setBoardNotice('max');
            onToast?.(t('makerBoardMaxError', { max: BOARD_SIZE_MAX }));
            return;
        }
        setBoardNotice(null);
        updateDraft(appendBoardSpaces(draftQuest, 1));
        const nextCount = current.length + 1;
        if (nextCount % 4 !== 0) {
            onToast?.(t('makerBoardGroupHint', { count: nextCount }));
        }
    };

    const handleAddFourSpaces = () => {
        if (!draftQuest) return;
        const current = draftQuest.board.locations;
        if (current.length + 4 > BOARD_SIZE_MAX) {
            setBoardNotice('max');
            onToast?.('The board caps at 40 spaces');
            return;
        }
        setBoardNotice(null);
        updateDraft(appendBoardSpaces(draftQuest, 4));
        onToast?.(`Added 4 spaces · board is now ${current.length + 4} spaces`);
    };

    const handleRemoveSpace = (index: number) => {
        if (!draftQuest) return;
        const current = draftQuest.board.locations;
        if (current.length <= BOARD_SIZE_MIN) {
            setBoardNotice('min');
            onToast?.(t('makerBoardMinError', { min: BOARD_SIZE_MIN }));
            return;
        }
        const result = removeSpaceFromQuest(draftQuest, index);
        if (
            result.quest.board.locations.length === draftQuest.board.locations.length
        ) {
            return;
        }
        updateDraft(result.quest);
        setScenarioProgress((prev) =>
            prev.filter((p) => p.locationName !== result.removedName)
        );
        if (result.clearedScenarioKeys.length) {
            setBoardNotice('scenarios');
            setClearedScenarioCount(result.clearedScenarioKeys.length);
            onToast?.(
                t('makerScenariosCleared', {
                    count: result.clearedScenarioKeys.length,
                })
            );
        } else {
            setBoardNotice(null);
            setClearedScenarioCount(0);
        }
    };

    const handleAddResource = () => {
        if (!draftQuest) return;
        const resources = draftQuest.resources || [];
        const used = new Set(
            resources.map((res) => getLocalizedString(res.name, language).trim().toLowerCase())
        );
        let number = resources.length + 1;
        let name = t('makerResourceDefaultName', { number });
        while (used.has(name.trim().toLowerCase())) {
            number += 1;
            name = t('makerResourceDefaultName', { number });
        }
        const nextResource: ResourceDefinition = {
            name: { [language]: name },
            icon: RESOURCE_ICON_OPTIONS[resources.length % RESOURCE_ICON_OPTIONS.length],
            barColor: RESOURCE_COLOR_OPTIONS[resources.length % RESOURCE_COLOR_OPTIONS.length],
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 200,
        };
        setResourceNotice(null);
        updateDraft({ ...draftQuest, resources: [...resources, nextResource] });
    };

    const handleRemoveResource = (index: number) => {
        if (!draftQuest) return;
        if ((draftQuest.resources || []).length <= 1) {
            setResourceNotice('min');
            onToast?.(t('makerResourceMinError'));
            return;
        }
        const result = cleanupRemovedResource(draftQuest, index);
        updateDraft(result.quest);
        if (result.cleanedChanges > 0) {
            setResourceNotice('cleaned');
            setCleanedResourceRefs(result.cleanedChanges);
            setCleanedResourceName(result.removedName);
            onToast?.(
                t('makerResourceRefsCleaned', {
                    count: result.cleanedChanges,
                    name: result.removedName,
                })
            );
        } else {
            setResourceNotice(null);
        }
    };

    const handleResourceNameChange = (index: number, value: string) => {
        if (!draftQuest) return;
        const current = draftQuest.resources[index];
        const oldKey = resourceKey(current);
        const nextResources = [...draftQuest.resources];
        nextResources[index] = {
            ...current,
            name: { ...current.name, [language]: value },
        };
        let next: QuestConfig = { ...draftQuest, resources: nextResources };
        const newKey = resourceKey(nextResources[index]);
        if (oldKey && newKey && oldKey !== newKey) {
            next = renameResourceReferences(next, oldKey, newKey);
        }
        setResourceNotice(null);
        updateDraft(next);
    };

    const handleResourceFieldChange = (
        index: number,
        patch: Partial<ResourceDefinition>
    ) => {
        if (!draftQuest) return;
        const next = [...draftQuest.resources];
        next[index] = { ...next[index], ...patch };
        setResourceNotice(null);
        updateDraft({ ...draftQuest, resources: next });
    };

    const handleAddCard = (deck: 'chanceCards' | 'communityChestCards') => {
        if (!draftQuest) return;
        const description =
            deck === 'chanceCards' ? t('makerNewChanceCard') : t('makerNewCommunityCard');
        const list = [
            ...(draftQuest[deck] || []),
            { description: { [language]: description }, resourceChanges: [] },
        ];
        updateDraft({ ...draftQuest, [deck]: list });
    };

    const handleRemoveCard = (deck: 'chanceCards' | 'communityChestCards', index: number) => {
        if (!draftQuest) return;
        const list = (draftQuest[deck] || []).filter((_, cardIndex) => cardIndex !== index);
        updateDraft({ ...draftQuest, [deck]: list });
    };

    const handleCardChange = (
        deck: 'chanceCards' | 'communityChestCards',
        cardIndex: number,
        changeIndex: number,
        patch: { name?: string; value?: number }
    ) => {
        if (!draftQuest) return;
        const list = [...(draftQuest[deck] || [])];
        const card = list[cardIndex];
        if (!card) return;
        const changes = [...(card.resourceChanges || [])];
        changes[changeIndex] = { ...changes[changeIndex], ...patch };
        list[cardIndex] = { ...card, resourceChanges: changes };
        updateDraft({ ...draftQuest, [deck]: list });
    };

    const handleAddCardChange = (
        deck: 'chanceCards' | 'communityChestCards',
        cardIndex: number
    ) => {
        if (!draftQuest) return;
        const firstResource = draftQuest.resources?.[0];
        const defaultName = firstResource ? resourceKey(firstResource) : '';
        const list = [...(draftQuest[deck] || [])];
        const card = list[cardIndex];
        if (!card) return;
        list[cardIndex] = {
            ...card,
            resourceChanges: [
                ...(card.resourceChanges || []),
                { name: defaultName, value: 10 },
            ],
        };
        updateDraft({ ...draftQuest, [deck]: list });
    };

    const handleRemoveCardChange = (
        deck: 'chanceCards' | 'communityChestCards',
        cardIndex: number,
        changeIndex: number
    ) => {
        if (!draftQuest) return;
        const list = [...(draftQuest[deck] || [])];
        const card = list[cardIndex];
        if (!card) return;
        list[cardIndex] = {
            ...card,
            resourceChanges: (card.resourceChanges || []).filter(
                (_, index) => index !== changeIndex
            ),
        };
        updateDraft({ ...draftQuest, [deck]: list });
    };

    const handlePlaytest = () => {
        if (!draftQuest) return;
        if (preflightBlocked) {
            onToast?.(preflightBlockedReason);
            return;
        }
        cancelAutosave();
        clearMakerDraft();
        setRestoreNotice(false);
        onLoadQuest(draftQuest);
    };

    const handleDownloadJson = () => {
        if (!draftQuest) return;
        if (preflightBlocked) {
            onToast?.(preflightBlockedReason);
            return;
        }
        const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
            JSON.stringify(draftQuest, null, 2)
        )}`;
        const link = document.createElement('a');
        link.href = jsonString;
        const questName =
            getLocalizedString(draftQuest.name, 'en').toLowerCase().replace(/\s/g, '-') || 'quest';
        link.download = `${questName}.json`;
        link.click();
    };

    const handleCopyJson = () => {
        if (!draftQuest) return;
        if (preflightBlocked) {
            onToast?.(preflightBlockedReason);
            return;
        }
        const json = JSON.stringify(draftQuest, null, 2);
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(json).then(
                () => onToast?.('Quest JSON copied'),
                () => onToast?.('Could not copy JSON')
            );
        } else {
            onToast?.('Clipboard is not available in this browser');
        }
    };

    const handleSaveDraft = () => {
        if (!draftQuest) return;
        if (onSaveDraft) {
            const persisted = onSaveDraft(draftQuest);
            if (persisted === false) return;
            cancelAutosave();
            clearMakerDraft();
            setRestoreNotice(false);
            onToast?.('Draft saved to your shelf');
        } else {
            cancelAutosave();
            clearMakerDraft();
            setRestoreNotice(false);
            onToast?.('Draft saved in this browser');
        }
    };

    const resetStudioState = () => {
        cancelAutosave();
        clearMakerDraft();
        setRestoreNotice(false);
        onDraftUpdate(null);
        setIdeaNote(null);
        setBriefError('');
        setScenarioProgress([]);
        setJsonOpen(false);
        setTab('Board');
        setStep('brief');
    };

    const handleDiscardDraft = () => {
        resetStudioState();
    };

    const handleStartOver = () => {
        resetStudioState();
        setIdea('');
    };

    const updateScenario = (
        locationName: string,
        scenarioIndex: number,
        path: (string | number)[],
        value: string,
        isLocalized: boolean
    ) => {
        if (!draftQuest) return;
        const next = JSON.parse(JSON.stringify(draftQuest)) as QuestConfig;
        const list = next.pregeneratedScenarios?.[locationName];
        if (!list || !list[scenarioIndex]) return;
        let target: any = list[scenarioIndex];
        for (let i = 0; i < path.length; i += 1) {
            const key = path[i];
            if (i === path.length - 1) {
                if (isLocalized) {
                    target[key] = { ...target[key], [language]: value };
                } else {
                    target[key] = value;
                }
            } else {
                target = target[key];
            }
        }
        updateDraft(next);
    };

    /* ----------------------------------------------------------------------
       Brief step
       ---------------------------------------------------------------------- */

    const renderBrief = () => (
        <div className="maker-brief-wrap">
            <article className="paper studio-paper">
                <div className="paper-band accent-brass" />
                <div className="studio-body">
                    <p className="kicker">{t('makerBriefKicker')}</p>
                    <h2>{t('makerBriefTitle')}</h2>
                    <p className="settings-desc">{t('makerBriefDesc')}</p>

                    <section
                        className="template-chooser"
                        aria-labelledby="template-chooser-title"
                    >
                        <h3 id="template-chooser-title">{t('makerTemplatesTitle')}</h3>
                        <p className="settings-desc">{t('makerTemplatesDesc')}</p>
                        <div className="template-grid">
                            {QUEST_TEMPLATES.map((template) => (
                                <button
                                    key={template.id}
                                    className="template-card paper"
                                    type="button"
                                    data-template={template.id}
                                    onClick={() => handleUseTemplate(template.id)}
                                >
                                    <span className="template-card-top">
                                        <strong>{t(template.nameKey)}</strong>
                                        <span className="template-spaces">
                                            {t('makerTemplateSpaces', {
                                                count: template.spaces,
                                            })}
                                        </span>
                                    </span>
                                    <span className="template-desc">
                                        {t(template.descriptionKey)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>

                    <hr className="rule" />

                    <div className="field">
                        <label className="field-label" htmlFor="maker-idea">
                            {t('makerIdeaLabel')}
                        </label>
                        <textarea
                            id="maker-idea"
                            className="maker-textarea"
                            value={idea}
                            onChange={(event) => setIdea(event.target.value)}
                            placeholder={t('makerIdeaPlaceholder')}
                        />
                        {ideaNote && <p className="maker-brief-note">{ideaNote}</p>}
                    </div>

                    <div className="maker-brief-actions">
                        <button
                            className="btn btn-secondary btn-sm"
                            type="button"
                            onClick={handleSurpriseMe}
                            disabled={isLoading || isSubmittingIdea}
                        >
                            <Icon name="spark" />
                            {t('makerSurpriseMe')}
                        </button>
                        <button
                            className="btn btn-secondary btn-sm"
                            type="button"
                            onClick={handleEnhanceIdea}
                            disabled={!idea.trim() || isLoading || isSubmittingIdea}
                        >
                            {t('makerEnhanceIdea')}
                        </button>
                    </div>

                    <hr className="rule" />

                    <div className="maker-brief-grid">
                        <label className="field">
                            <span className="field-label">{t('makerBoardLocations')}</span>
                            <input
                                id="num-locations"
                                className="text-input"
                                type="number"
                                value={numLocations}
                                onChange={(event) =>
                                    setNumLocations(
                                        Math.max(
                                            12,
                                            Math.min(40, parseInt(event.target.value, 10) || 20)
                                        )
                                    )
                                }
                                step={4}
                                min={12}
                                max={40}
                            />
                            <span className="maker-hint">{t('makerBoardLocationsHint')}</span>
                        </label>

                        <label className="field">
                            <span className="field-label">{t('makerAgeGroup')}</span>
                            <span className="select-wrap">
                                <select
                                    id="age-group"
                                    value={ageGroup}
                                    onChange={(event) => setAgeGroup(event.target.value)}
                                >
                                    <option value="any">Any age</option>
                                    <option value="kids">Kids</option>
                                    <option value="pre-teens">Pre-teens</option>
                                    <option value="teens">Teens</option>
                                    <option value="young-adults">Young adults</option>
                                    <option value="adults">Adults</option>
                                    <option value="seniors">Seniors</option>
                                </select>
                                <Icon name="chevron" />
                            </span>
                        </label>

                        <label className="field">
                            <span className="field-label">{t('makerScenariosPerSpace')}</span>
                            <input
                                id="num-scenarios"
                                className="text-input"
                                type="number"
                                value={numScenarios}
                                onChange={(event) =>
                                    setNumScenarios(
                                        Math.max(
                                            0,
                                            Math.min(3, parseInt(event.target.value, 10) || 0)
                                        )
                                    )
                                }
                                min={0}
                                max={3}
                            />
                            <span className="maker-hint">{t('makerScenariosPerSpaceHint')}</span>
                        </label>

                        <label className="field">
                            <span className="field-label">{t('makerTone')}</span>
                            <input
                                type="range"
                                value={positivity}
                                onChange={(event) => {
                                    const next = parseFloat(event.target.value);
                                    setPositivity(next);
                                    setTone(
                                        next < 0.34
                                            ? 'Gritty'
                                            : next > 0.66
                                              ? 'Optimistic'
                                              : 'Balanced'
                                    );
                                }}
                                min={0}
                                max={1}
                                step={0.1}
                                className="w-full"
                            />
                            <span className="maker-hint">
                                {tone} · {Math.round(positivity * 100)}% optimistic
                            </span>
                        </label>

                        <div className="field span-2">
                            <span className="field-label">{t('makerSupportedLanguages')}</span>
                            <div
                                className="maker-brief-grid"
                                style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
                            >
                                {LANGUAGES.map((lang) => (
                                    <label className="settings-checkbox-row" key={lang.code}>
                                        <input
                                            type="checkbox"
                                            checked={supportedLanguages.includes(lang.code)}
                                            onChange={() => handleLanguageToggle(lang.code)}
                                        />
                                        <span>{lang.name}</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <label className="settings-checkbox-row span-2">
                            <input
                                type="checkbox"
                                checked={groundingInReality}
                                onChange={(event) => setGroundingInReality(event.target.checked)}
                            />
                            <span>{t('makerGroundingLabel')}</span>
                        </label>
                    </div>

                    {isLoading && (
                        <p className="maker-brief-note" role="status">
                            Writing the quest outline. This takes a few seconds…
                        </p>
                    )}
                    {briefError && (
                        <p className="maker-error" role="alert">
                            {briefError}
                        </p>
                    )}

                    <div className="maker-brief-actions">
                        <button
                            className="btn btn-primary"
                            type="button"
                            onClick={handleGenerateOutline}
                            disabled={isLoading || isSubmittingIdea || !idea.trim()}
                        >
                            {isLoading ? t('makerGeneratingOutline') : t('makerGenerateOutline')}
                            {!isLoading && <Icon name="arrow" />}
                        </button>
                    </div>
                    <p className="maker-hint">
                        {draftQuest
                            ? t('makerGeneratingAgainHint')
                            : t('makerNothingGeneratedHint')}
                    </p>
                </div>
            </article>
        </div>
    );

    /* ----------------------------------------------------------------------
       Studio tabs
       ---------------------------------------------------------------------- */

    const renderOverviewTab = () => {
        if (!draftQuest) return null;
        return (
            <>
                <label className="field">
                    <span className="field-label">Quest title</span>
                    <input
                        className="editor-input"
                        type="text"
                        value={getLocalizedString(draftQuest.name, language)}
                        onChange={(event) =>
                            handleDraftChange('name', {
                                ...draftQuest.name,
                                [language]: event.target.value,
                            })
                        }
                    />
                </label>
                <label className="field">
                    <span className="field-label">One-line promise</span>
                    <textarea
                        className="maker-textarea"
                        rows={3}
                        value={getLocalizedString(draftQuest.description, language)}
                        onChange={(event) =>
                            handleDraftChange('description', {
                                ...draftQuest.description,
                                [language]: event.target.value,
                            })
                        }
                    />
                </label>
                <div className="editor-card">
                    <strong>Reading level &amp; length</strong>
                    <span>
                        General audience · {locations.length <= 20 ? 'Standard' : 'Long'} game (
                        {locations.length} spaces) · about{' '}
                        {locations.length <= 20 ? '20–30' : '25–35'} minutes.
                    </span>
                </div>
                <div className="editor-row">
                    <label className="field">
                        <span className="field-label">Tone</span>
                        <span className="select-wrap">
                            <select
                                className="editor-input"
                                value={tone}
                                onChange={(event) => setTone(event.target.value)}
                            >
                                <option>Balanced</option>
                                <option>Optimistic</option>
                                <option>Gritty</option>
                            </select>
                            <Icon name="chevron" />
                        </span>
                    </label>
                    <label className="field">
                        <span className="field-label">Players</span>
                        <span className="select-wrap">
                            <select
                                className="editor-input"
                                value={players}
                                onChange={(event) => setPlayers(event.target.value)}
                            >
                                <option>2–4</option>
                                <option>2–3</option>
                                <option>2 only</option>
                            </select>
                            <Icon name="chevron" />
                        </span>
                    </label>
                </div>
            </>
        );
    };

    const renderResourcesTab = () => {
        if (!draftQuest) return null;
        const resources = draftQuest.resources || [];
        return (
            <>
                <p>{t('makerResourceIntro')}</p>
                {resources.map((res: ResourceDefinition, index: number) => (
                    <div className="editor-card resource-editor" key={index}>
                        <div
                            className="editor-row resource-row"
                            style={{ gridTemplateColumns: 'minmax(0, 1fr) 84px 84px 84px' }}
                        >
                            <label className="field">
                                <span className="field-label">
                                    {t('makerResourceNameLabel', { number: index + 1 })}
                                </span>
                                <input
                                    className="editor-input"
                                    type="text"
                                    value={getLocalizedString(res.name, language)}
                                    aria-label={t('makerResourceNameAria', { number: index + 1 })}
                                    onChange={(event) =>
                                        handleResourceNameChange(index, event.target.value)
                                    }
                                />
                            </label>
                            <label className="field">
                                <span className="field-label">{t('makerResourceStartLabel')}</span>
                                <input
                                    className="editor-input"
                                    type="number"
                                    value={res.initialValue}
                                    aria-label={t('makerResourceStartAria', {
                                        number: index + 1,
                                    })}
                                    onChange={(event) =>
                                        handleResourceFieldChange(index, {
                                            initialValue: parseInt(event.target.value, 10) || 0,
                                        })
                                    }
                                />
                            </label>
                            <label className="field">
                                <span className="field-label">{t('makerResourceFloorLabel')}</span>
                                <input
                                    className="editor-input"
                                    type="number"
                                    value={res.minimumValue ?? 0}
                                    aria-label={t('makerResourceFloorAria', {
                                        number: index + 1,
                                    })}
                                    onChange={(event) =>
                                        handleResourceFieldChange(index, {
                                            minimumValue: parseInt(event.target.value, 10) || 0,
                                        })
                                    }
                                />
                            </label>
                            <label className="field">
                                <span className="field-label">{t('makerResourceMaxLabel')}</span>
                                <input
                                    className="editor-input"
                                    type="number"
                                    value={res.maximumValue ?? ''}
                                    placeholder={t('makerResourceMaxPlaceholder')}
                                    aria-label={t('makerResourceMaxAria', {
                                        number: index + 1,
                                    })}
                                    onChange={(event) => {
                                        const raw = event.target.value;
                                        if (raw === '') {
                                            const next = [...resources];
                                            const copy = { ...next[index] };
                                            delete copy.maximumValue;
                                            next[index] = copy;
                                            setResourceNotice(null);
                                            updateDraft({ ...draftQuest, resources: next });
                                            return;
                                        }
                                        handleResourceFieldChange(index, {
                                            maximumValue: parseInt(raw, 10) || 0,
                                        });
                                    }}
                                />
                            </label>
                        </div>
                        <div className="resource-options-row">
                            <label className="field">
                                <span className="field-label">
                                    {t('makerResourceIconLabel')}
                                </span>
                                <span className="select-wrap">
                                    <select
                                        className="editor-input"
                                        value={res.icon}
                                        aria-label={t('makerResourceIconAria', {
                                            number: index + 1,
                                        })}
                                        onChange={(event) =>
                                            handleResourceFieldChange(index, {
                                                icon: event.target
                                                    .value as ResourceDefinition['icon'],
                                            })
                                        }
                                    >
                                        {RESOURCE_ICON_OPTIONS.map((icon) => (
                                            <option key={icon} value={icon}>
                                                {t(RESOURCE_ICON_KEYS[icon])}
                                            </option>
                                        ))}
                                    </select>
                                    <Icon name="chevron" />
                                </span>
                            </label>
                            <label className="field">
                                <span className="field-label">
                                    {t('makerResourceColorLabel')}
                                </span>
                                <span className="select-wrap">
                                    <select
                                        className="editor-input"
                                        value={res.barColor}
                                        aria-label={t('makerResourceColorAria', {
                                            number: index + 1,
                                        })}
                                        onChange={(event) =>
                                            handleResourceFieldChange(index, {
                                                barColor: event.target.value,
                                            })
                                        }
                                    >
                                        {!RESOURCE_COLOR_OPTIONS.includes(res.barColor) && (
                                            <option value={res.barColor}>{res.barColor}</option>
                                        )}
                                        {RESOURCE_COLOR_OPTIONS.map((color) => (
                                            <option key={color} value={color}>
                                                {RESOURCE_COLOR_KEYS[color]
                                                    ? t(RESOURCE_COLOR_KEYS[color])
                                                    : color}
                                            </option>
                                        ))}
                                    </select>
                                    <Icon name="chevron" />
                                </span>
                            </label>
                            <button
                                className="btn btn-paper btn-sm resource-remove-btn"
                                type="button"
                                aria-label={t('makerRemoveResource', {
                                    number: index + 1,
                                })}
                                onClick={() => handleRemoveResource(index)}
                            >
                                <Icon name="close" />
                                {t('makerRemove')}
                            </button>
                        </div>
                    </div>
                ))}
                <div className="maker-brief-actions">
                    <button
                        className="btn btn-paper btn-sm"
                        type="button"
                        data-action="add-resource"
                        onClick={handleAddResource}
                    >
                        <Icon name="plus" />
                        {t('makerAddResource')}
                    </button>
                </div>
                {resourceNotice === 'min' && (
                    <p className="maker-error" role="alert">
                        {t('makerResourceMinError')}
                    </p>
                )}
                {resourceIssues.map((issue, index) => (
                    <p className="maker-error" role="alert" key={`${issue.code}-${index}`}>
                        {resourceIssueText(issue)}
                    </p>
                ))}
                {resourceNotice === 'cleaned' && (
                    <p className="maker-brief-note" role="status">
                        {t('makerResourceRefsCleaned', {
                            count: cleanedResourceRefs,
                            name: cleanedResourceName,
                        })}
                    </p>
                )}
                <div className="editor-card">
                    <strong>{t('makerResourceFloorHelpTitle')}</strong>
                    <span>{t('makerResourceFloorHelpBody')}</span>
                </div>
            </>
        );
    };

    const renderCardsTab = () => {
        if (!draftQuest) return null;
        const updateCardDescription = (
            deck: 'chanceCards' | 'communityChestCards',
            index: number,
            value: string
        ) => {
            const list = [...(draftQuest[deck] || [])];
            list[index] = {
                ...list[index],
                description: { ...list[index].description, [language]: value },
            };
            updateDraft({ ...draftQuest, [deck]: list });
        };

        const renderDeck = (deck: 'chanceCards' | 'communityChestCards') => {
            const isChance = deck === 'chanceCards';
            const cards = draftQuest[deck] || [];
            const deckLabel = isChance
                ? t('makerChanceDeckAriaLabel')
                : t('makerChestDeckAriaLabel');
            const cardLabel = (number: number) =>
                t(isChance ? 'makerChanceCardLabel' : 'makerCommunityCardLabel', { number });
            return (
                <>
                    <div className="editor-card">
                        <strong>
                            {isChance
                                ? t('makerChanceDeckSummary', { count: cards.length })
                                : t('makerChestDeckSummary', { count: cards.length })}
                        </strong>
                        <span>
                            {isChance ? t('makerChanceDeckHint') : t('makerChestDeckHint')}
                        </span>
                    </div>
                    {cards.map((card, index) => {
                        const changes = card.resourceChanges || [];
                        return (
                            <div className="editor-card card-editor" key={`${deck}-${index}`}>
                                <label className="field">
                                    <span className="field-label">{cardLabel(index + 1)}</span>
                                    <textarea
                                        className="maker-textarea"
                                        rows={2}
                                        value={getLocalizedString(card.description, language)}
                                        onChange={(event) =>
                                            updateCardDescription(
                                                deck,
                                                index,
                                                event.target.value
                                            )
                                        }
                                    />
                                </label>
                                {changes.length > 0 && (
                                    <span className="maker-hint">
                                        {changes.map(formatDelta).join(' · ')}
                                    </span>
                                )}
                                <div className="delta-editor">
                                    <span className="field-label">
                                        {t('makerResourceChangesLabel')}
                                    </span>
                                    {changes.length === 0 && (
                                        <span className="maker-hint">
                                            {t('makerNoResourceChanges')}
                                        </span>
                                    )}
                                    {changes.map((change, changeIndex) => {
                                        const rawName = String(change.name ?? '');
                                        const matchingResource = draftQuest.resources.find((res) =>
                                            resourceKey(res)
                                                .toLowerCase()
                                                .trim() === rawName.toLowerCase().trim()
                                        );
                                        const known = isKnownResourceName(draftQuest, rawName);
                                        const selectValue = matchingResource
                                            ? resourceKey(matchingResource)
                                            : rawName;
                                        return (
                                            <div className="delta-row" key={changeIndex}>
                                                <select
                                                    className="editor-input"
                                                    aria-label={t('makerChangeResourceAria', {
                                                        deck: deckLabel,
                                                        card: index + 1,
                                                        change: changeIndex + 1,
                                                    })}
                                                    value={selectValue}
                                                    onChange={(event) =>
                                                        handleCardChange(deck, index, changeIndex, {
                                                            name: event.target.value,
                                                        })
                                                    }
                                                >
                                                    {!matchingResource && (
                                                        <option value={rawName}>
                                                            {t('makerUnknownResourceOption', {
                                                                name: rawName,
                                                            })}
                                                        </option>
                                                    )}
                                                    {draftQuest.resources.map((res) => (
                                                        <option
                                                            key={resourceKey(res)}
                                                            value={resourceKey(res)}
                                                        >
                                                            {getLocalizedString(res.name, language)}
                                                        </option>
                                                    ))}
                                                </select>
                                                <input
                                                    className="editor-input delta-amount"
                                                    type="number"
                                                    value={change.value}
                                                    aria-label={t('makerChangeAmountAria', {
                                                        deck: deckLabel,
                                                        card: index + 1,
                                                        change: changeIndex + 1,
                                                    })}
                                                    onChange={(event) =>
                                                        handleCardChange(deck, index, changeIndex, {
                                                            value: parseInt(event.target.value, 10) || 0,
                                                        })
                                                    }
                                                />
                                                <button
                                                    className="btn btn-paper btn-sm"
                                                    type="button"
                                                    aria-label={t('makerRemoveResourceChange', {
                                                        number: changeIndex + 1,
                                                    })}
                                                    onClick={() =>
                                                        handleRemoveCardChange(
                                                            deck,
                                                            index,
                                                            changeIndex
                                                        )
                                                    }
                                                >
                                                    <Icon name="close" />
                                                </button>
                                                {!known && (
                                                    <span className="maker-error delta-error">
                                                        {t('makerUnknownResourceRef', {
                                                            name: rawName,
                                                        })}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
                                    <div className="delta-actions">
                                        <button
                                            className="btn btn-paper btn-sm"
                                            type="button"
                                            data-action="add-resource-change"
                                            onClick={() => handleAddCardChange(deck, index)}
                                        >
                                            <Icon name="plus" />
                                            {t('makerAddResourceChange')}
                                        </button>
                                        <button
                                            className="btn btn-paper btn-sm"
                                            type="button"
                                            data-action="remove-card"
                                            aria-label={
                                                isChance
                                                    ? t('makerRemoveChanceCard', {
                                                          number: index + 1,
                                                      })
                                                    : t('makerRemoveCommunityCard', {
                                                          number: index + 1,
                                                      })
                                            }
                                            onClick={() => handleRemoveCard(deck, index)}
                                        >
                                            <Icon name="close" />
                                            {t('makerRemoveCard')}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    <div className="maker-brief-actions">
                        <button
                            className="btn btn-paper btn-sm"
                            type="button"
                            data-action={isChance ? 'add-chance-card' : 'add-community-card'}
                            onClick={() => handleAddCard(deck)}
                        >
                            <Icon name="plus" />
                            {isChance ? t('makerAddChanceCard') : t('makerAddCommunityCard')}
                        </button>
                    </div>
                </>
            );
        };

        return (
            <>
                <p>{t('makerCardsIntro')}</p>
                {referenceIssues.length > 0 && (
                    <p className="maker-error" role="alert">
                        {t('makerReferenceErrorSummary', { count: referenceIssues.length })}
                    </p>
                )}
                {renderDeck('chanceCards')}
                {renderDeck('communityChestCards')}
            </>
        );
    };

    const renderScenariosTab = () => {
        if (!draftQuest) return null;
        const withScenarios = locations.filter(
            (loc) => (scenariosByLocation[getLocalizedString(loc.name, 'en')] || []).length > 0
        );
        const withoutScenarios = locations.filter(
            (loc) =>
                (loc.type === BoardLocationType.PROPERTY ||
                    loc.type === BoardLocationType.UTILITY) &&
                !(scenariosByLocation[getLocalizedString(loc.name, 'en')] || []).length
        );
        return (
            <>
                <p>
                    Story scenarios attach to the spaces players land on. Spaces without one use a
                    quick on-the-spot dilemma at play time.
                </p>
                {referenceIssues.length > 0 && (
                    <p className="maker-error" role="alert">
                        {t('makerReferenceErrorSummary', { count: referenceIssues.length })}
                    </p>
                )}

                {scenarioProgress.length > 0 && (
                    <div className="editor-card">
                        <strong>
                            {isGenerating
                                ? 'Writing scenarios…'
                                : `Scenario run · ${scenarioCount} stories on the draft`}
                        </strong>
                        <div className="maker-progress" aria-live="polite" tabIndex={0}>
                            {scenarioProgress.map((row) => (
                                <div className="maker-progress-row" key={row.locationName}>
                                    <span>{row.locationName}</span>
                                    <span className={`status-${row.status}`}>
                                        {row.status === 'pending'
                                            ? 'Waiting…'
                                            : row.status === 'generating'
                                              ? 'Generating…'
                                              : row.status === 'done'
                                                ? 'Done'
                                                : 'Failed'}
                                    </span>
                                    {row.status === 'error' && (
                                        <button
                                            className="btn btn-paper btn-sm"
                                            type="button"
                                            onClick={() => handleRetryScenario(row.location)}
                                        >
                                            Retry
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                {genMessage && (
                    <p className="maker-error" role="alert">
                        {genMessage}
                    </p>
                )}

                <div className="editor-card">
                    <strong>
                        {withScenarios.length} spaces have story scenarios · {scenarioCount} total
                    </strong>
                    <span>{withoutScenarios.length} spaces use an on-the-spot dilemma.</span>
                </div>

                {withScenarios.map((loc) => {
                    const locName = getLocalizedString(loc.name, 'en');
                    const list = scenariosByLocation[locName] || [];
                    return (
                        <details className="editor-card" key={locName}>
                            <summary style={{ cursor: 'pointer' }}>
                                <strong>
                                    {getLocalizedString(loc.name, language)} · {list.length}{' '}
                                    {list.length === 1 ? 'scenario' : 'scenarios'}
                                </strong>
                            </summary>
                            {list.map((scenario, sIndex) => (
                                <div
                                    key={scenario.id || sIndex}
                                    style={{ display: 'grid', gap: 8, marginTop: 10 }}
                                >
                                    <label className="field">
                                        <span className="field-label">Scenario title</span>
                                        <input
                                            className="editor-input"
                                            type="text"
                                            value={getLocalizedString(scenario.title, language)}
                                            onChange={(event) =>
                                                updateScenario(
                                                    locName,
                                                    sIndex,
                                                    ['title'],
                                                    event.target.value,
                                                    true
                                                )
                                            }
                                        />
                                    </label>
                                    <label className="field">
                                        <span className="field-label">Story</span>
                                        <textarea
                                            className="maker-textarea"
                                            rows={2}
                                            value={getLocalizedString(
                                                scenario.description,
                                                language
                                            )}
                                            onChange={(event) =>
                                                updateScenario(
                                                    locName,
                                                    sIndex,
                                                    ['description'],
                                                    event.target.value,
                                                    true
                                                )
                                            }
                                        />
                                    </label>
                                    {(scenario.choices || []).map((choice, cIndex) => (
                                        <div key={cIndex} style={{ display: 'grid', gap: 6 }}>
                                            <label className="field">
                                                <span className="field-label">
                                                    Choice {cIndex + 1}
                                                </span>
                                                <input
                                                    className="editor-input"
                                                    type="text"
                                                    value={getLocalizedString(
                                                        choice.text,
                                                        language
                                                    )}
                                                    onChange={(event) =>
                                                        updateScenario(
                                                            locName,
                                                            sIndex,
                                                            ['choices', cIndex, 'text'],
                                                            event.target.value,
                                                            true
                                                        )
                                                    }
                                                />
                                            </label>
                                            <label className="field">
                                                <span className="field-label">Outcome</span>
                                                <textarea
                                                    className="maker-textarea"
                                                    rows={2}
                                                    value={getLocalizedString(
                                                        choice.outcome?.explanation,
                                                        language
                                                    )}
                                                    onChange={(event) =>
                                                        updateScenario(
                                                            locName,
                                                            sIndex,
                                                            [
                                                                'choices',
                                                                cIndex,
                                                                'outcome',
                                                                'explanation',
                                                            ],
                                                            event.target.value,
                                                            true
                                                        )
                                                    }
                                                />
                                            </label>
                                            {choice.outcome?.resourceChanges?.length > 0 && (
                                                <span className="maker-hint">
                                                    {choice.outcome.resourceChanges
                                                        .map(formatDelta)
                                                        .join(' · ')}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </details>
                    );
                })}
            </>
        );
    };

    /* ----------------------------------------------------------------------
       Live preview
       ---------------------------------------------------------------------- */

    const previewData = useMemo(() => {
        if (!draftQuest) return null;
        const n = locations.length;
        const ring = n >= 8 && n % 4 === 0;
        const cols = ring ? n / 4 + 1 : 4;
        const title = getLocalizedString(draftQuest.name, language) || 'Untitled quest';

        const propertyLocs = locations.filter(
            (loc) =>
                loc.type === BoardLocationType.PROPERTY || loc.type === BoardLocationType.UTILITY
        );
        const withScenarios = propertyLocs.find(
            (loc) => (scenariosByLocation[getLocalizedString(loc.name, 'en')] || []).length > 0
        );
        const previewLoc = withScenarios || propertyLocs[1] || propertyLocs[0] || locations[0];
        const locName = previewLoc ? getLocalizedString(previewLoc.name, language) : '';
        const scenario = withScenarios
            ? scenariosByLocation[getLocalizedString(withScenarios.name, 'en')]?.[0]
            : null;

        let cardTitle = locName || 'Your first space';
        let cardStory = previewLoc
            ? getLocalizedString(previewLoc.description, language) ||
              `You land on ${locName}. Something needs a decision before the dice can pass.`
            : 'Add spaces to see a scenario preview.';
        let choices: { text: string; delta: string }[] = [];
        if (scenario) {
            cardTitle = getLocalizedString(scenario.title, language) || locName;
            cardStory = getLocalizedString(scenario.description, language) || cardStory;
            choices = (scenario.choices || []).map((choice) => ({
                text: getLocalizedString(choice.text, language) || 'Choose',
                delta: (choice.outcome?.resourceChanges || []).map(formatDelta).join(' · '),
            }));
        } else if (previewLoc) {
            choices = [
                {
                    text: 'Lean in and handle it properly',
                    delta: 'Costs a little more; improves the third resource',
                },
                {
                    text: 'Take the cautious route and move on',
                    delta: 'Keeps most resources; progress slips a little',
                },
            ];
        }

        return { n, ring, cols, title, locName, cardTitle, cardStory, choices };
    }, [draftQuest, language, locations, scenariosByLocation]);

    const renderLivePreview = () => {
        if (!draftQuest || !previewData) return null;
        const { n, ring, cols, title, cardTitle, cardStory, choices } = previewData;
        const accent = accentForQuest(draftQuest);
        return (
            <section className="preview-felt" aria-label={t('makerLivePreview')}>
                <div className="preview-head">
                    <div>
                        <p className="kicker kicker-light">{t('makerLivePreview')}</p>
                        <h2>{t('makerPreviewTitle')}</h2>
                    </div>
                    <button
                        className="btn btn-primary btn-sm"
                        type="button"
                        disabled={preflightBlocked}
                        title={preflightBlocked ? preflightBlockedReason : undefined}
                        onClick={handlePlaytest}
                    >
                        {t('makerPlaytest')}
                    </button>
                </div>

                <div
                    className="mini-board"
                    id="miniBoard"
                    aria-hidden="true"
                    style={
                        ring
                            ? ({ ['--cols' as never]: String(cols) } as React.CSSProperties)
                            : {
                                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                                  gridTemplateRows: 'auto',
                                  aspectRatio: 'auto',
                              }
                    }
                >
                    {locations.map((loc, index) => {
                        const pos = ring ? ringPosition(index, cols) : null;
                        const isProperty =
                            loc.type === BoardLocationType.PROPERTY ||
                            loc.type === BoardLocationType.UTILITY;
                        const isCorner =
                            loc.type === BoardLocationType.START ||
                            loc.type === BoardLocationType.JAIL ||
                            loc.type === BoardLocationType.FREE_PARKING ||
                            loc.type === BoardLocationType.GO_TO_JAIL ||
                            index === 0;
                        const classes = [
                            'mini-tile',
                            isProperty ? 'has-band' : '',
                            isCorner ? 'is-corner' : '',
                        ]
                            .filter(Boolean)
                            .join(' ');
                        const deed = isProperty
                            ? deedColor(
                                  loc.type === BoardLocationType.UTILITY ? 'bg-blue-500' : loc.color
                              )
                            : undefined;
                        return (
                            <div
                                key={index}
                                className={classes}
                                data-index={index}
                                style={
                                    {
                                        ...(pos
                                            ? {
                                                  gridColumn: String(pos.col),
                                                  gridRow: String(pos.row),
                                              }
                                            : {}),
                                        ...(deed ? { ['--deed' as never]: deed } : {}),
                                    } as React.CSSProperties
                                }
                                title={`${getLocalizedString(loc.name, language)} · ${typeLabel(
                                    loc.type
                                )}`}
                            >
                                <span>{getLocalizedString(loc.name, language) || 'Space'}</span>
                            </div>
                        );
                    })}
                    {ring && (
                        <div className="mini-center">
                            <small>Live table</small>
                            <span className="mini-title">{title}</span>
                            <small>{n} spaces</small>
                        </div>
                    )}
                </div>

                <article className="mini-card paper">
                    <div className="paper-band" style={{ background: accent }} />
                    <div className="mini-card-body">
                        <p className="card-kicker">Scenario · {previewData.locName || 'Preview'}</p>
                        <h3>{cardTitle}</h3>
                        <p className="mini-story">{cardStory}</p>
                        <div className="mini-choice-grid">
                            {choices.map((choice, index) => (
                                <div className="mini-choice" key={index}>
                                    {choice.text}
                                    {choice.delta && <span>{choice.delta}</span>}
                                </div>
                            ))}
                        </div>
                    </div>
                </article>

                <div className="preview-foot">
                    <span className="tiny-light">
                        {n} spaces · {(draftQuest.resources || []).length} resources
                    </span>
                    <button
                        className="text-link-light"
                        type="button"
                        onClick={handleGenerateScenarios}
                        disabled={isGenerating}
                    >
                        {isGenerating ? 'Generating…' : 'Generate scenarios'}
                    </button>
                </div>
            </section>
        );
    };

    const renderRestoreNotice = () => {
        if (!restoreNotice) return null;
        return (
            <section
                className="maker-restore-notice"
                aria-label={t('makerDraftRestoredTitle')}
                data-restore-notice="true"
            >
                <div className="maker-restore-copy">
                    <strong>{t('makerDraftRestoredTitle')}</strong>
                    <span className="tiny">{t('makerDraftRestoredBody')}</span>
                </div>
                <div className="maker-restore-actions">
                    <button
                        className="btn btn-paper btn-sm"
                        type="button"
                        data-action="keep-restored-draft"
                        onClick={() => setRestoreNotice(false)}
                    >
                        {t('makerDraftKeepEditing')}
                    </button>
                    <button
                        className="btn btn-secondary btn-sm"
                        type="button"
                        data-action="discard-restored-draft"
                        onClick={handleDiscardDraft}
                    >
                        {t('makerDraftDiscard')}
                    </button>
                    <button
                        className="btn btn-secondary btn-sm"
                        type="button"
                        data-action="start-new-brief"
                        onClick={handleStartOver}
                    >
                        {t('makerStartNewBrief')}
                    </button>
                </div>
            </section>
        );
    };

    const preflightMessage = (issue: PreflightIssue) => {
        const params: Record<string, string | number> = { ...(issue.params || {}) };
        if (issue.code === 'localization-missing' && typeof params.field === 'string') {
            const fieldKey = PREFLIGHT_FIELD_KEYS[params.field];
            if (fieldKey) {
                params.field = t(fieldKey, {
                    number: params.number ?? '',
                });
            }
        }
        if (params.deck === 'chance') params.deck = t('preflightDeckChance');
        if (params.deck === 'community') params.deck = t('preflightDeckCommunity');
        return t(issue.messageKey, params);
    };

    const jumpToPreflightSection = (section: PreflightSection) => {
        setJsonOpen(false);
        setTab(section);
    };

    const renderPreflight = () => {
        if (!draftQuest) return null;
        const issues = [...preflight.errors, ...preflight.warnings];
        const status =
            preflight.errors.length > 0
                ? 'blocked'
                : preflight.warnings.length > 0
                  ? 'warnings'
                  : 'clean';
        const summary =
            status === 'blocked'
                ? t('makerPreflightBlocked', { count: preflight.errors.length })
                : status === 'warnings'
                  ? t('makerPreflightWarnings', { count: preflight.warnings.length })
                  : t('makerPreflightClean');
        return (
            <section
                className={`preflight-panel preflight-${status}`}
                aria-label={t('makerPreflightTitle')}
                data-preflight-status={status}
            >
                <div className="preflight-head">
                    <div>
                        <p className="kicker">{t('makerPreflightTitle')}</p>
                        <strong>{summary}</strong>
                    </div>
                    <div className="preflight-counts">
                        <span
                            className="preflight-count preflight-count-error"
                            data-preflight-error-count={preflight.errors.length}
                        >
                            {t('makerPreflightErrorCount', { count: preflight.errors.length })}
                        </span>
                        <span
                            className="preflight-count preflight-count-warning"
                            data-preflight-warning-count={preflight.warnings.length}
                        >
                            {t('makerPreflightWarningCount', {
                                count: preflight.warnings.length,
                            })}
                        </span>
                    </div>
                </div>
                {issues.length > 0 && (
                    <ul className="preflight-list">
                        {issues.map((issue) => (
                            <li
                                className={`preflight-item preflight-${issue.severity}`}
                                key={issue.id}
                                data-preflight-code={issue.code}
                            >
                                <span className="preflight-severity">
                                    {issue.severity === 'error'
                                        ? t('makerPreflightErrorLabel')
                                        : t('makerPreflightWarningLabel')}
                                </span>
                                <span className="preflight-message">
                                    {preflightMessage(issue)}
                                </span>
                                <button
                                    className="preflight-jump"
                                    type="button"
                                    data-jump-to={issue.section}
                                    aria-label={t('makerPreflightJumpAria', {
                                        section: tabLabel(issue.section),
                                    })}
                                    onClick={() => jumpToPreflightSection(issue.section)}
                                >
                                    {t('makerPreflightJump', {
                                        section: tabLabel(issue.section),
                                    })}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        );
    };

    /* ----------------------------------------------------------------------
       Studio shell
       ---------------------------------------------------------------------- */

    const renderStudio = () => {
        if (!draftQuest) {
            return (
                <div className="empty-state">
                    <strong>{t('makerEmptyTitle')}</strong>
                    {t('makerEmptyBody')}
                    <div style={{ marginTop: 12 }}>
                        <button
                            className="btn btn-primary"
                            type="button"
                            onClick={() => setStep('brief')}
                        >
                            {t('makerBackToBrief')}
                        </button>
                    </div>
                </div>
            );
        }
        const title = getLocalizedString(draftQuest.name, language) || 'Untitled quest';
        return (
            <>
                <div className="maker-grid">
                    <section className="paper studio-paper" aria-label={t('makerEditorAria')}>
                        <div className="paper-band accent-felt" />
                        <div className="studio-body">
                            <div className="studio-title-row">
                                <div>
                                    <p className="kicker">{title} · draft</p>
                                    <h2>{tabLabel(tab)}</h2>
                                </div>
                                <span className="spaces-pill">
                                    {t('makerSpacesPill', { count: locations.length })}
                                </span>
                            </div>

                            {renderPreflight()}

                            {jsonOpen ? (
                                <>
                                    <pre className="json-panel" id="jsonPanel">
                                        <code>{JSON.stringify(draftQuest, null, 2)}</code>
                                    </pre>
                                    <div className="maker-brief-actions">
                                        <button
                                            className="btn btn-paper btn-sm"
                                            type="button"
                                            disabled={preflightBlocked}
                                            title={
                                                preflightBlocked
                                                    ? preflightBlockedReason
                                                    : undefined
                                            }
                                            onClick={handleCopyJson}
                                        >
                                            Copy JSON
                                        </button>
                                        <button
                                            className="btn btn-paper btn-sm"
                                            type="button"
                                            disabled={preflightBlocked}
                                            title={
                                                preflightBlocked
                                                    ? preflightBlockedReason
                                                    : undefined
                                            }
                                            onClick={handleDownloadJson}
                                        >
                                            Download JSON
                                        </button>
                                    </div>
                                    <p className="maker-hint">{t('makerJsonReadOnlyHint')}</p>
                                </>
                            ) : (
                                <>
                                    <div
                                        className="paper-tabs"
                                        role="tablist"
                                        aria-label={t('makerQuestSectionsAria')}
                                        onKeyDown={(event) => {
                                            const tabs =
                                                event.currentTarget.querySelectorAll<HTMLElement>(
                                                    '[role="tab"]'
                                                );
                                            const focusedIndex = Array.from(tabs).indexOf(
                                                event.target as HTMLElement
                                            );
                                            const currentIndex =
                                                focusedIndex >= 0
                                                    ? focusedIndex
                                                    : STUDIO_TABS.indexOf(tab);
                                            let nextIndex: number | null = null;
                                            if (event.key === 'ArrowRight') {
                                                nextIndex =
                                                    (currentIndex + 1) % STUDIO_TABS.length;
                                            } else if (event.key === 'ArrowLeft') {
                                                nextIndex =
                                                    (currentIndex - 1 + STUDIO_TABS.length) %
                                                    STUDIO_TABS.length;
                                            } else if (event.key === 'Home') {
                                                nextIndex = 0;
                                            } else if (event.key === 'End') {
                                                nextIndex = STUDIO_TABS.length - 1;
                                            }
                                            if (nextIndex === null) return;
                                            event.preventDefault();
                                            setTab(STUDIO_TABS[nextIndex]);
                                            tabs[nextIndex]?.focus();
                                        }}
                                    >
                                        {STUDIO_TABS.map((tabName) => (
                                            <button
                                                key={tabName}
                                                type="button"
                                                role="tab"
                                                aria-selected={tab === tabName}
                                                tabIndex={tab === tabName ? 0 : -1}
                                                className={tab === tabName ? 'active' : undefined}
                                                onClick={() => setTab(tabName)}
                                            >
                                                {tabLabel(tabName)}
                                            </button>
                                        ))}
                                    </div>

                                    {tab === 'Board' && (
                                        <div className="space-list" id="spaceList">
                                            {locations.map((loc, index) => {
                                                const isProperty =
                                                    loc.type === BoardLocationType.PROPERTY ||
                                                    loc.type === BoardLocationType.UTILITY;
                                                return (
                                                    <div
                                                        className="space-row"
                                                        key={index}
                                                        draggable
                                                        onDragStart={(event) => {
                                                            setDragIndex(index);
                                                            event.dataTransfer?.setData(
                                                                'text/plain',
                                                                String(index)
                                                            );
                                                        }}
                                                        onDragOver={(event) =>
                                                            event.preventDefault()
                                                        }
                                                        onDragEnd={() => setDragIndex(null)}
                                                        onDrop={(event) => {
                                                            event.preventDefault();
                                                            const from =
                                                                dragIndex ??
                                                                Number(
                                                                    event.dataTransfer?.getData(
                                                                        'text/plain'
                                                                    )
                                                                );
                                                            if (Number.isInteger(from)) {
                                                                moveSpace(from, index);
                                                            }
                                                            setDragIndex(null);
                                                        }}
                                                    >
                                                        <span className="drag" aria-hidden="true">
                                                            <Icon name="drag" />
                                                        </span>
                                                        <span className="space-move-group">
                                                            <button
                                                                className="space-move"
                                                                type="button"
                                                                aria-label={t('makerMoveUp', {
                                                                    number: index + 1,
                                                                })}
                                                                disabled={index === 0}
                                                                onClick={() =>
                                                                    moveSpace(index, index - 1)
                                                                }
                                                            >
                                                                <Icon name="chevron" />
                                                            </button>
                                                            <button
                                                                className="space-move space-move-down"
                                                                type="button"
                                                                aria-label={t('makerMoveDown', {
                                                                    number: index + 1,
                                                                })}
                                                                disabled={
                                                                    index === locations.length - 1
                                                                }
                                                                onClick={() =>
                                                                    moveSpace(index, index + 1)
                                                                }
                                                            >
                                                                <Icon name="chevron" />
                                                            </button>
                                                        </span>
                                                        <span className="space-no">
                                                            {String(index + 1).padStart(2, '0')}
                                                        </span>
                                                        <input
                                                            className="space-input"
                                                            type="text"
                                                            value={getLocalizedString(
                                                                loc.name,
                                                                language
                                                            )}
                                                            aria-label={`Space ${index + 1} name`}
                                                            onChange={(event) => {
                                                                const next = [...locations];
                                                                next[index] = {
                                                                    ...next[index],
                                                                    name: {
                                                                        ...next[index].name,
                                                                        [language]:
                                                                            event.target.value,
                                                                    },
                                                                };
                                                                handleDraftChange('board', {
                                                                    ...draftQuest.board,
                                                                    locations: next,
                                                                });
                                                            }}
                                                        />
                                                        <select
                                                            className={`type-chip ${chipClassFor(
                                                                loc.type
                                                            )}`}
                                                            aria-label={`Space ${index + 1} type`}
                                                            value={loc.type}
                                                            onChange={(event) => {
                                                                const next = [...locations];
                                                                next[index] = {
                                                                    ...next[index],
                                                                    type: event.target
                                                                        .value as BoardLocationType,
                                                                };
                                                                handleDraftChange('board', {
                                                                    ...draftQuest.board,
                                                                    locations: next,
                                                                });
                                                            }}
                                                        >
                                                            {Object.values(BoardLocationType).map(
                                                                (type) => (
                                                                    <option key={type} value={type}>
                                                                        {typeLabel(type)}
                                                                    </option>
                                                                )
                                                            )}
                                                        </select>
                                                        {isProperty && (
                                                            <button
                                                                className="space-band"
                                                                type="button"
                                                                aria-label={`Space ${
                                                                    index + 1
                                                                } deed colour`}
                                                                title="Click to change deed colour"
                                                                style={{
                                                                    background: deedColor(
                                                                        loc.type ===
                                                                            BoardLocationType.UTILITY
                                                                            ? 'bg-blue-500'
                                                                            : loc.color
                                                                    ),
                                                                    border: 0,
                                                                    cursor: 'pointer',
                                                                    padding: 0,
                                                                }}
                                                                onClick={() => {
                                                                    const currentDeed =
                                                                        loc.type ===
                                                                        BoardLocationType.UTILITY
                                                                            ? 'bg-blue-500'
                                                                            : loc.color ||
                                                                              DEED_CYCLE[0];
                                                                    const currentIndex =
                                                                        DEED_CYCLE.indexOf(
                                                                            currentDeed
                                                                        );
                                                                    const nextColor =
                                                                        DEED_CYCLE[
                                                                            (currentIndex + 1) %
                                                                                DEED_CYCLE.length
                                                                        ];
                                                                    const next = [...locations];
                                                                    next[index] = {
                                                                        ...next[index],
                                                                        color: nextColor,
                                                                    };
                                                                    handleDraftChange('board', {
                                                                        ...draftQuest.board,
                                                                        locations: next,
                                                                    });
                                                                }}
                                                            />
                                                        )}
                                                        <button
                                                            className="space-remove"
                                                            type="button"
                                                            data-action="remove-space"
                                                            aria-label={t('makerRemoveSpace', {
                                                                number: index + 1,
                                                            })}
                                                            onClick={() => handleRemoveSpace(index)}
                                                        >
                                                            <Icon name="close" />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {tab !== 'Board' && (
                                        <div className="editor-panel">
                                            {tab === 'Overview' && renderOverviewTab()}
                                            {tab === 'Resources' && renderResourcesTab()}
                                            {tab === 'Cards' && renderCardsTab()}
                                            {tab === 'Scenarios' && renderScenariosTab()}
                                        </div>
                                    )}

                                    {tab === 'Board' && (
                                        <div className="space-footer">
                                            <button
                                                className="btn btn-paper btn-sm"
                                                type="button"
                                                data-action="add-space"
                                                onClick={handleAddOneSpace}
                                            >
                                                <Icon name="plus" />
                                                {t('makerAddSpace')}
                                            </button>
                                            <button
                                                className="btn btn-paper btn-sm"
                                                type="button"
                                                data-action="add-space-four"
                                                onClick={handleAddFourSpaces}
                                            >
                                                <Icon name="plus" />
                                                {t('makerAddFourSpaces')}
                                            </button>
                                            <span className="tiny">
                                                Showing {locations.length} of {locations.length} ·
                                                Board size:{' '}
                                                {locations.length <= 20 ? 'Standard' : 'Long'}
                                            </span>
                                        </div>
                                    )}
                                    {tab === 'Board' && boardInlineError && (
                                        <p
                                            className="maker-error maker-board-error"
                                            role="alert"
                                            data-board-error={boardNotice || boardSizeIssue}
                                        >
                                            {boardInlineError}
                                        </p>
                                    )}
                                    {tab === 'Board' && boardNotice === 'scenarios' && (
                                        <p className="maker-brief-note" role="status">
                                            {t('makerScenariosCleared', {
                                                count: clearedScenarioCount,
                                            })}
                                        </p>
                                    )}

                                    {tab === 'Scenarios' && (
                                        <div
                                            className="space-footer"
                                            style={{ justifyContent: 'flex-start' }}
                                        >
                                            <button
                                                className="btn btn-paper btn-sm"
                                                type="button"
                                                onClick={handleGenerateScenarios}
                                                disabled={isGenerating}
                                            >
                                                <Icon name="spark" />
                                                {isGenerating
                                                    ? 'Generating scenarios…'
                                                    : 'Generate scenarios'}
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </section>

                    {renderLivePreview()}
                </div>

                <div className="maker-footer">
                    {!jsonOpen && (
                        <div className="maker-share-group" aria-label={t('makerShareTitle')}>
                            <div className="maker-share-copy">
                                <strong>{t('makerShareTitle')}</strong>
                                <span className="tiny">{t('makerShareHint')}</span>
                            </div>
                            <button
                                className="btn btn-secondary btn-sm"
                                type="button"
                                disabled={preflightBlocked}
                                title={preflightBlocked ? preflightBlockedReason : undefined}
                                onClick={handleCopyJson}
                            >
                                {t('makerCopyJson')}
                            </button>
                            <button
                                className="btn btn-secondary btn-sm"
                                type="button"
                                disabled={preflightBlocked}
                                title={preflightBlocked ? preflightBlockedReason : undefined}
                                onClick={handleDownloadJson}
                            >
                                {t('makerDownloadJson')}
                            </button>
                        </div>
                    )}
                    {preflightBlocked && (
                        <p className="maker-error preflight-block-note">
                            {preflightBlockedReason}
                        </p>
                    )}
                    <button
                        className="btn btn-secondary"
                        type="button"
                        disabled={!draftValid}
                        onClick={handleSaveDraft}
                    >
                        {t('makerSaveDraft')}
                    </button>
                    <button className="btn btn-secondary" type="button" onClick={handleStartOver}>
                        {t('makerStartNewBrief')}
                    </button>
                    <button
                        className="btn btn-primary"
                        type="button"
                        disabled={!draftValid}
                        title={preflightBlocked ? preflightBlockedReason : undefined}
                        onClick={handlePlaytest}
                    >
                        {t('makerContinuePlaytest')}
                        <Icon name="arrow" />
                    </button>
                </div>
            </>
        );
    };

    const renderMakerSteps = () => (
        <ol className="maker-steps" aria-label={t('makerStepsAria')}>
            <li
                className={step === 'studio' ? 'done' : 'active'}
                aria-current={step === 'brief' ? 'step' : undefined}
            >
                <span className="step-dot">{step === 'studio' ? <Icon name="check" /> : '1'}</span>
                {t('makerStepBrief')}
            </li>
            <li
                className={step === 'studio' ? 'active' : undefined}
                aria-current={step === 'studio' ? 'step' : undefined}
            >
                <span className="step-dot">{step === 'studio' ? '2' : '2'}</span>
                {t('makerStepStudio')}
            </li>
            <li>
                <span className="step-dot">3</span>
                {t('makerStepPlaytest')}
            </li>
        </ol>
    );

    return (
        <div className="maker">
            <div className="maker-head">
                <div>
                    <h1 id="maker-title">{t('makerTitle')}</h1>
                    <p className="page-lede">{t('makerLede')}</p>
                </div>
                {step === 'studio' && draftQuest && (
                    <button
                        className="btn btn-secondary btn-sm"
                        type="button"
                        id="jsonToggle"
                        aria-expanded={jsonOpen}
                        onClick={() => setJsonOpen((open) => !open)}
                    >
                        {jsonOpen ? t('makerBackToVisual') : t('makerAdvancedJson')}
                    </button>
                )}
            </div>

            {renderMakerSteps()}

            {renderRestoreNotice()}

            {step === 'brief' ? renderBrief() : renderStudio()}
        </div>
    );
};

export default QuestMakerPage;
