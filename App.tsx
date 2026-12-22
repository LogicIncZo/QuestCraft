import React, { Suspense, lazy, useState, useCallback, useEffect, useRef } from 'react';
import type { QuestConfig, Page, LoadedQuest, TableGameData, LanguageCode } from './types';
import { statsService } from './services/statsService';
import {
    aiConnectivityService,
    CONNECTIVITY_UPDATED_EVENT,
} from './services/aiConnectivityService';
import {
    settingsService,
    SETTINGS_UPDATED_EVENT,
    PROVIDER_CONFIGS,
} from './services/settingsService';
import { gameStateService } from './services/gameStateService';
import type { SavedGameRecord } from './services/gameStateService';
import { onboardingService, ONBOARDING_REPLAY_EVENT } from './services/onboardingService';
import OnboardingModal from './components/OnboardingModal';
import { DEFAULT_QUEST_PATHS } from './constants';
import HomePage from './components/HomePage';
import SetupScreen from './components/SetupScreen';
import InfoDialog from './components/InfoDialog';
import { Icon, IconSprite } from './components/Icon';
import { getLocalizedString } from './utils/localization';
import { fetchJsonAsset } from './utils/staticAssets';
import { useTranslation } from './services/i18n';
import { logger } from './services/logger';
import { createTableGame } from './utils/tableGame';
import type { PlayerConfig } from './utils/tableGame';
import { questKey as questKeyFor } from './utils/table';
import { ConfirmDialogProvider, useConfirmDialog } from './components/ConfirmDialog';
import OfflineBanner from './components/OfflineBanner';
import { loadCustomQuests, saveCustomQuests } from './services/customQuestStorage';
import { applyQuestPackImport, type QuestPackImportResult } from './services/questPackService';
import {
    clearMakerDraft,
    loadMakerDraft,
    type MakerDraftRecord,
} from './services/makerDraftStorage';
import { remixQuestConfig } from './utils/questTemplates';
import { safeGetItem, safeSetItem } from './services/storageService';
import { migrateLargeRecords } from './services/persistenceAdapter';

const GamePage = lazy(() => import('./components/GamePage'));
const QuestMakerPage = lazy(() => import('./components/QuestMakerWizard'));
const DocsPage = lazy(() => import('./components/DocsPage'));
const SettingsScreen = lazy(() => import('./components/SettingsScreen'));
const AiDrawer = lazy(() => import('./components/AiDrawer'));

const CURRENT_PAGE_KEY = 'questcraft-current-page';

type AppScreen = 'home' | 'setup' | 'game' | 'maker' | 'docs' | 'settings';

// Hash routing (issue #94): page is mirrored in the URL so refresh/deep-link
// lands on the same screen and the browser back button works.
const HASH_PAGES = ['home', 'docs', 'maker', 'settings'] as const;
type HashPage = (typeof HASH_PAGES)[number];

const pageFromHash = (): HashPage | null => {
    const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    const candidate = raw as HashPage;
    return candidate && (HASH_PAGES as readonly string[]).includes(candidate) ? candidate : null;
};

const hashForPage = (target: HashPage): string => (target === 'home' ? '#' : `#/${target}`);

// Check environment variable to disable maker mode
const isMakerModeEnabled = process.env.MAKER_MODE_DISABLED !== 'true';

const loadSavedGames = (): SavedGameRecord[] => {
    try {
        return gameStateService.listSaves().filter((record) => {
            const table = record.state?.table;
            if (!table || !Array.isArray(table.players) || !table.questConfig) return false;
            return table.phase !== 'over';
        });
    } catch (error) {
        console.warn('Could not read saved games', error);
        return [];
    }
};

const AppShell: React.FC = () => {
    const { language, t, setLanguage } = useTranslation();
    const confirm = useConfirmDialog();
    const [page, setPage] = useState<AppScreen>('home');
    const [activeQuest, setActiveQuest] = useState<{ config: QuestConfig; key: string } | null>(
        null
    );
    const [gameData, setGameData] = useState<TableGameData | null>(null);
    const [onboardingOpen, setOnboardingOpen] = useState(() => !onboardingService.isComplete());
    const [savedGames, setSavedGames] = useState<SavedGameRecord[]>([]);
    const [recentGames, setRecentGames] = useState(() => gameStateService.listHistory());
    const savedGame = savedGames[0]?.state.table ?? null;
    const [initialMakerRestore] = useState<MakerDraftRecord | null>(() => loadMakerDraft());
    const [draftQuestForChat, setDraftQuestForChat] = useState<QuestConfig | null>(
        () => initialMakerRestore?.draft ?? null
    );
    const [makerRestore, setMakerRestore] = useState<MakerDraftRecord | null>(
        () => initialMakerRestore
    );
    const [customQuests, setCustomQuests] = useState<QuestConfig[]>([]);
    const [defaultQuests, setDefaultQuests] = useState<LoadedQuest[]>([]);
    const [aiSettings, setAiSettings] = useState(() => settingsService.getAiSettings());
    const [aiConnected, setAiConnected] = useState(() => aiConnectivityService.isConnected());
    const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
    const [aiDrawerMounted, setAiDrawerMounted] = useState(false);
    const [infoDialog, setInfoDialog] = useState<'Rules' | 'About' | null>(null);
    const [toast, setToast] = useState<string | null>(null);
    const toastTimer = useRef<number | null>(null);
    const pageRef = useRef<AppScreen>(page);
    pageRef.current = page;

    const showToast = useCallback((message: string) => {
        setToast(message);
        if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => {
            setToast(null);
            toastTimer.current = null;
        }, 2800);
    }, []);

    useEffect(() => {
        return () => {
            if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
        };
    }, []);

    useEffect(() => {
        // Lazy-load the drawer chunk only after it is first opened, then keep it
        // mounted so Escape/close still toggles its hidden state (#119).
        if (aiDrawerOpen) setAiDrawerMounted(true);
    }, [aiDrawerOpen]);

    useEffect(() => {
        document.body.dataset.screen = page === 'home' ? 'library' : page;
    }, [page]);

    useEffect(() => {
        // Load state from localStorage on initial mount
        const savedPage = safeGetItem(localStorage, CURRENT_PAGE_KEY);

        setCustomQuests(loadCustomQuests());
        setSavedGames(loadSavedGames());
        setRecentGames(gameStateService.listHistory());
        void migrateLargeRecords();

        const loadDefaultQuests = async () => {
            try {
                const questsResults = await Promise.allSettled(
                    DEFAULT_QUEST_PATHS.map(async (filePath) => {
                        const config: QuestConfig = await fetchJsonAsset<QuestConfig>(filePath);
                        return { filePath, config };
                    })
                );

                const loadedQuests = questsResults
                    .map((result) => {
                        if (result.status === 'fulfilled') return result.value;
                        console.error(
                            `Skipping default quest that failed to load:`,
                            result.reason instanceof Error ? result.reason.message : result.reason
                        );
                        return null;
                    })
                    .filter((q): q is LoadedQuest => q !== null);
                setDefaultQuests(loadedQuests);
            } catch (error) {
                console.error('Error loading default quests:', error);
            }
        };

        loadDefaultQuests();

        const hashPage = pageFromHash();

        const testInitialConnection = async () => {
            try {
                const currentSettings = settingsService.getAiSettings();
                const { testConnection } = await import('./services/aiService');
                await testConnection(currentSettings);
                aiConnectivityService.setConnected(true);
            } catch (error) {
                console.warn('Initial AI connection test failed:', error);
                aiConnectivityService.setConnected(false);
            }
        };
        testInitialConnection();

        if (hashPage) {
            setPage(hashPage === 'maker' && !isMakerModeEnabled ? 'home' : hashPage);
        } else if (
            savedPage &&
            (savedPage === 'docs' ||
                savedPage === 'settings' ||
                savedPage === 'home' ||
                (savedPage === 'maker' && isMakerModeEnabled))
        ) {
            setPage(savedPage as AppScreen);
        } else {
            setPage('home');
        }

        const handleSettingsUpdate = () => setAiSettings(settingsService.getAiSettings());
        const handleConnectivityUpdate = () => setAiConnected(aiConnectivityService.isConnected());

        const handleOnboardingReplay = () => setOnboardingOpen(true);
        window.addEventListener(SETTINGS_UPDATED_EVENT, handleSettingsUpdate);
        window.addEventListener(CONNECTIVITY_UPDATED_EVENT, handleConnectivityUpdate);
        window.addEventListener(ONBOARDING_REPLAY_EVENT, handleOnboardingReplay);
        const handleHashChange = () => {
            const p = pageFromHash();
            if (!p) return;
            if (pageRef.current === 'game' || pageRef.current === 'setup') return;
            if (p === 'maker' && !isMakerModeEnabled) return;
            setPage(p);
        };
        window.addEventListener('hashchange', handleHashChange);
        return () => {
            window.removeEventListener(SETTINGS_UPDATED_EVENT, handleSettingsUpdate);
            window.removeEventListener(CONNECTIVITY_UPDATED_EVENT, handleConnectivityUpdate);
            window.removeEventListener(ONBOARDING_REPLAY_EVENT, handleOnboardingReplay);
            window.removeEventListener('hashchange', handleHashChange);
        };
    }, []);

    useEffect(() => {
        if (page !== 'game' && page !== 'setup') {
            safeSetItem(localStorage, CURRENT_PAGE_KEY, page);
        }
    }, [page]);

    useEffect(() => {
        let timerId: number | undefined;
        if (page === 'game') {
            timerId = window.setInterval(() => {
                statsService.incrementTimePlayed();
            }, 1000);
        }
        return () => clearInterval(timerId);
    }, [page]);

    const finishOnboarding = useCallback(() => {
        onboardingService.complete();
        setOnboardingOpen(false);
    }, []);

    const clearGameSession = useCallback((questKey?: string) => {
        if (questKey) {
            gameStateService.remove(questKey);
        } else {
            gameStateService.clear();
        }
        setGameData(null);
        setActiveQuest(null);
        setSavedGames(loadSavedGames());
        setRecentGames(gameStateService.listHistory());
    }, []);

    const handleExitGameWithConfirm = useCallback(async () => {
        const confirmed = await confirm({
            title: t('endGameConfirmTitle'),
            message: t('confirmEndGame'),
            confirmLabel: t('endGame'),
        });
        if (confirmed) {
            clearGameSession(activeQuest?.key);
            setPage('home');
            window.history.pushState(null, '', '#');
        }
    }, [confirm, t, clearGameSession, activeQuest]);

    const handleExitGameImmediate = useCallback(() => {
        setGameData(null);
        setActiveQuest(null);
        setSavedGames(loadSavedGames());
        setRecentGames(gameStateService.listHistory());
        setPage('home');
        window.history.pushState(null, '', '#');
    }, []);

    const handleNavigate = useCallback(
        async (target: AppScreen | Page) => {
            const next = target === 'welcome' ? 'home' : (target as AppScreen);
            if (next === 'maker' && !isMakerModeEnabled) return;

            if (page === 'game') {
                if (next === 'game') return;
                const confirmed = await confirm({
                    title: t('leaveTableTitle'),
                    message: t('leaveTableMessage'),
                    confirmLabel: t('leaveAndSave'),
                    cancelLabel: t('stayOnPage'),
                    tone: 'primary',
                });
                if (!confirmed) return;
                // GamePage persists every turn; keep the saved session resumable
                // instead of clearing progress when leaving for another screen.
                setSavedGames(loadSavedGames());
                setRecentGames(gameStateService.listHistory());
                setGameData(null);
                setActiveQuest(null);
            }
            if (page === 'setup' && next !== 'setup' && next !== 'game') {
                setActiveQuest(null);
            }
            if (page === 'maker' && next !== 'maker') {
                const confirmed =
                    !draftQuestForChat ||
                    (await confirm({
                        title: t('leaveMakerTitle'),
                        message: t('leaveMakerMessage'),
                        confirmLabel: t('leaveMaker'),
                    }));
                if (!confirmed) return;
                setDraftQuestForChat(null);
                setMakerRestore(null);
                clearMakerDraft();
            }
            logger.info(`[App] Navigating from page "${page}" to "${next}"`);
            if (next === 'home' || next === 'docs' || next === 'maker' || next === 'settings') {
                setSavedGames(loadSavedGames());
                setRecentGames(gameStateService.listHistory());
                window.history.pushState(null, '', hashForPage(next));
                setPage(next);
            }
        },
        [page, draftQuestForChat, confirm, t]
    );

    const handleOpenQuest = useCallback((config: QuestConfig, key: string) => {
        setActiveQuest({ config, key });
        setSavedGames(loadSavedGames());
        setRecentGames(gameStateService.listHistory());
        setDraftQuestForChat(null);
        setMakerRestore(null);
        clearMakerDraft();
        setPage('setup');
        window.history.pushState(null, '', '#');
    }, []);

    const handleStartGame = useCallback(
        (configs: PlayerConfig[]) => {
            if (!activeQuest) return;
            const next = createTableGame(activeQuest.config, activeQuest.key, configs);
            setGameData(next);
            setPage('game');
            window.history.pushState(null, '', '#');
        },
        [activeQuest]
    );

    const handleResume = useCallback(
        (questKey?: string) => {
            const records = loadSavedGames();
            const chosen = questKey
                ? records.find((record) => record.questKey === questKey)
                : records[0];
            const table = chosen?.state.table;
            if (!table) {
                setSavedGames(records);
                showToast(t('noSavedGameToast'));
                return;
            }
            setSavedGames(records);
            setActiveQuest({
                config: table.questConfig,
                key: table.questKey || questKeyFor(table.questConfig),
            });
            setGameData(table);
            setPage('game');
            window.history.pushState(null, '', '#');
        },
        [showToast, t]
    );

    const saveCustom = useCallback(
        (config: QuestConfig): boolean => {
            const newQuests = loadCustomQuests();
            const questName = getLocalizedString(config.name, 'en');
            const existingIndex = newQuests.findIndex(
                (q) => getLocalizedString(q.name, 'en') === questName
            );
            if (existingIndex > -1) {
                newQuests[existingIndex] = config;
            } else {
                newQuests.push(config);
            }
            const persisted = saveCustomQuests(newQuests);
            setCustomQuests(newQuests);
            if (!persisted) {
                showToast(t('storageSaveFailed'));
            }
            return persisted;
        },
        [showToast, t]
    );

    const handleImportPack = useCallback((raw: unknown): QuestPackImportResult => {
        const current = loadCustomQuests();
        const { result, updatedQuests } = applyQuestPackImport(raw, current, saveCustomQuests);
        if (updatedQuests) setCustomQuests(updatedQuests);
        return result;
    }, []);

    const handleLoadQuest = useCallback(
        (config: QuestConfig, fromUserAction: boolean = false) => {
            logger.info(`[App] Loading quest: "${getLocalizedString(config.name, 'en')}"`);
            if (fromUserAction && isMakerModeEnabled) {
                saveCustom(config);
                clearMakerDraft();
            }
            setDraftQuestForChat(null);
            setMakerRestore(null);
            setSavedGames(loadSavedGames());
            setActiveQuest({
                config,
                key:
                    isMakerModeEnabled && fromUserAction
                        ? `custom:${config.name.en || Object.values(config.name)[0] || 'quest'}`
                        : questKeyFor(config),
            });
            setPage('setup');
            window.history.pushState(null, '', '#');
        },
        [saveCustom]
    );

    const handleDataRestored = useCallback(() => {
        setCustomQuests(loadCustomQuests());
        setSavedGames(loadSavedGames());
        setRecentGames(gameStateService.listHistory());
        setAiSettings(settingsService.getAiSettings());
        setLanguage(settingsService.getLanguage());
        setOnboardingOpen(!onboardingService.isComplete());
    }, [setLanguage]);

    const handleDeleteQuest = useCallback(
        async (questName: string) => {
            if (!isMakerModeEnabled) return;
            const confirmed = await confirm({
                title: t('deleteQuestTitle'),
                message: t('deleteQuestMessage', { questName }),
                confirmLabel: t('deleteQuestConfirm'),
            });
            if (confirmed) {
                const newQuests = customQuests.filter(
                    (q) => getLocalizedString(q.name, 'en') !== questName
                );
                const persisted = saveCustomQuests(newQuests);
                setCustomQuests(newQuests);
                if (!persisted) {
                    showToast(t('storageSaveFailed'));
                    return;
                }
                showToast(t('deletedToast', { questName }));
            }
        },
        [confirm, customQuests, showToast, t]
    );

    const handleSaveMakerDraft = useCallback(
        (config: QuestConfig): boolean => {
            const persisted = saveCustom(config);
            if (persisted) {
                clearMakerDraft();
                setMakerRestore(null);
            }
            return persisted;
        },
        [saveCustom]
    );

    const handleEditQuest = useCallback((config: QuestConfig) => {
        logger.info(`[App] Editing quest: "${getLocalizedString(config.name, 'en')}"`);
        clearMakerDraft();
        setMakerRestore(null);
        setDraftQuestForChat(config);
        window.history.pushState(null, '', hashForPage('maker'));
        setPage('maker');
    }, []);

    const handleRemixQuest = useCallback(
        (config: QuestConfig) => {
            if (!isMakerModeEnabled) return;
            const remix = remixQuestConfig(config, language as LanguageCode);
            clearMakerDraft();
            setMakerRestore(null);
            setDraftQuestForChat(remix);
            window.history.pushState(null, '', hashForPage('maker'));
            setPage('maker');
            showToast(t('remixReadyToast'));
        },
        [isMakerModeEnabled, language, showToast, t]
    );

    const handleApplyQuestUpdate = useCallback((updatedConfig: QuestConfig) => {
        setDraftQuestForChat(updatedConfig);
    }, []);

    const modelDisplayName =
        aiSettings.providerId === 'community'
            ? 'Community'
            : aiSettings.model || PROVIDER_CONFIGS[aiSettings.providerId]?.name || 'AI';

    const navKey: HashPage = page === 'home' || page === 'setup' || page === 'game' ? 'home' : page;

    const NavButtons: React.FC<{ className: string; withIcons?: boolean }> = ({
        className,
        withIcons,
    }) => (
        <nav className={className} aria-label={withIcons ? t('navPrimaryMobile') : t('navPrimary')}>
            <button
                type="button"
                className={navKey === 'home' ? 'active' : undefined}
                aria-current={navKey === 'home' ? 'page' : undefined}
                onClick={() => handleNavigate('home')}
            >
                {withIcons && <Icon name="play" />}
                <span>{t('navPlay')}</span>
            </button>
            {isMakerModeEnabled && (
                <button
                    type="button"
                    className={navKey === 'maker' ? 'active' : undefined}
                    aria-current={navKey === 'maker' ? 'page' : undefined}
                    onClick={() => handleNavigate('maker')}
                >
                    {withIcons && <Icon name="edit" />}
                    <span>{t('navCreate')}</span>
                </button>
            )}
            <button
                type="button"
                className={navKey === 'docs' ? 'active' : undefined}
                aria-current={navKey === 'docs' ? 'page' : undefined}
                onClick={() => handleNavigate('docs')}
            >
                {withIcons && <Icon name="book" />}
                <span>{t('navLearn')}</span>
            </button>
            <button
                type="button"
                className={navKey === 'settings' ? 'active' : undefined}
                aria-current={navKey === 'settings' ? 'page' : undefined}
                onClick={() => handleNavigate('settings')}
            >
                {withIcons && <Icon name="gear" />}
                <span>{t('navSettings')}</span>
            </button>
        </nav>
    );

    const PageLoadingFallback = () => (
        <div className="flex h-full w-full items-center justify-center">
            <div
                className="h-10 w-10 animate-spin rounded-full border-4 border-felt-600 border-t-brass"
                role="status"
                aria-label={t('ariaLoading')}
            />
        </div>
    );

    const renderScreen = () => {
        switch (page) {
            case 'setup':
                if (!activeQuest) {
                    return (
                        <HomePage
                            defaultQuests={defaultQuests}
                            customQuests={customQuests}
                            savedGame={savedGame}
                            savedGames={savedGames}
                            recentGames={recentGames}
                            onOpenQuest={handleOpenQuest}
                            onResume={handleResume}
                            onNavigate={handleNavigate}
                            onImportQuest={saveCustom}
                            onImportPack={handleImportPack}
                            onRemixQuest={handleRemixQuest}
                            isMakerModeEnabled={isMakerModeEnabled}
                            onToast={showToast}
                        />
                    );
                }
                return (
                    <SetupScreen
                        quest={activeQuest.config}
                        questKey={activeQuest.key}
                        onBack={handleExitGameImmediate}
                        onStart={handleStartGame}
                        onOpenInfo={(section) => setInfoDialog(section)}
                    />
                );
            case 'game':
                if (!gameData || !activeQuest) {
                    return (
                        <HomePage
                            defaultQuests={defaultQuests}
                            customQuests={customQuests}
                            savedGame={savedGame}
                            savedGames={savedGames}
                            recentGames={recentGames}
                            onOpenQuest={handleOpenQuest}
                            onResume={handleResume}
                            onNavigate={handleNavigate}
                            onImportQuest={saveCustom}
                            onImportPack={handleImportPack}
                            onRemixQuest={handleRemixQuest}
                            isMakerModeEnabled={isMakerModeEnabled}
                            onToast={showToast}
                        />
                    );
                }
                return (
                    <Suspense fallback={<PageLoadingFallback />}>
                        <GamePage initialData={gameData} onExit={handleExitGameImmediate} />
                    </Suspense>
                );
            case 'maker':
                if (!isMakerModeEnabled) {
                    return (
                        <HomePage
                            defaultQuests={defaultQuests}
                            customQuests={customQuests}
                            savedGame={savedGame}
                            savedGames={savedGames}
                            recentGames={recentGames}
                            onOpenQuest={handleOpenQuest}
                            onResume={handleResume}
                            onNavigate={handleNavigate}
                            onImportQuest={saveCustom}
                            onImportPack={handleImportPack}
                            onRemixQuest={handleRemixQuest}
                            isMakerModeEnabled={isMakerModeEnabled}
                            onToast={showToast}
                        />
                    );
                }
                return (
                    <section
                        className="screen active"
                        id="screen-maker"
                        aria-labelledby="maker-title"
                    >
                        <Suspense fallback={<PageLoadingFallback />}>
                            <QuestMakerPage
                                draftQuest={draftQuestForChat}
                                initialRestore={makerRestore}
                                onLoadQuest={(config) => handleLoadQuest(config, true)}
                                onDraftUpdate={setDraftQuestForChat}
                                onSaveDraft={handleSaveMakerDraft}
                                onToast={showToast}
                            />
                        </Suspense>
                    </section>
                );
            case 'docs':
                return (
                    <section className="screen active" id="screen-docs" aria-label={t('navLearn')}>
                        <Suspense fallback={<PageLoadingFallback />}>
                            <DocsPage />
                        </Suspense>
                    </section>
                );
            case 'settings':
                return (
                    <section
                        className="screen active"
                        id="screen-settings"
                        aria-labelledby="settings-title"
                    >
                        <Suspense fallback={<PageLoadingFallback />}>
                            <SettingsScreen
                                customQuests={customQuests}
                                defaultQuests={defaultQuests}
                                onDeleteQuest={handleDeleteQuest}
                                onEditQuest={handleEditQuest}
                                onNavigateHome={() => handleNavigate('home')}
                                onToast={showToast}
                                isMakerModeEnabled={isMakerModeEnabled}
                                onDataRestored={handleDataRestored}
                            />
                        </Suspense>
                    </section>
                );
            case 'home':
            default:
                return (
                    <HomePage
                        defaultQuests={defaultQuests}
                        customQuests={customQuests}
                        savedGame={savedGame}
                        savedGames={savedGames}
                        recentGames={recentGames}
                        onOpenQuest={handleOpenQuest}
                        onResume={handleResume}
                        onNavigate={handleNavigate}
                        onImportQuest={saveCustom}
                        onImportPack={handleImportPack}
                        onRemixQuest={handleRemixQuest}
                        isMakerModeEnabled={isMakerModeEnabled}
                        onToast={showToast}
                    />
                );
        }
    };

    return (
        <>
            <IconSprite />
            <div className="app">
                <a className="skip-link" href="#main-content">
                    {t('skipToMain')}
                </a>
                <OfflineBanner />
                <header className="topbar">
                    <button
                        className="brand"
                        type="button"
                        aria-label={t('ariaQuestCraftHome')}
                        onClick={() => handleNavigate('home')}
                    >
                        <span className="brand-mark" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                            <span />
                        </span>
                        <span>QuestCraft</span>
                    </button>
                    {isMakerModeEnabled ? (
                        <NavButtons className="mainnav" />
                    ) : (
                        <nav className="mainnav" aria-label={t('navPrimary')}>
                            <button
                                type="button"
                                className={navKey === 'home' ? 'active' : undefined}
                                aria-current={navKey === 'home' ? 'page' : undefined}
                                onClick={() => handleNavigate('home')}
                            >
                                {t('navPlay')}
                            </button>
                            <button
                                type="button"
                                className={navKey === 'docs' ? 'active' : undefined}
                                aria-current={navKey === 'docs' ? 'page' : undefined}
                                onClick={() => handleNavigate('docs')}
                            >
                                {t('navLearn')}
                            </button>
                            <button
                                type="button"
                                className={navKey === 'settings' ? 'active' : undefined}
                                aria-current={navKey === 'settings' ? 'page' : undefined}
                                onClick={() => handleNavigate('settings')}
                            >
                                {t('navSettings')}
                            </button>
                        </nav>
                    )}
                    <div className="topbar-right">
                        {page === 'game' && (
                            <div className="game-actions">
                                <button
                                    className="top-text-btn"
                                    type="button"
                                    onClick={() => setInfoDialog('Rules')}
                                >
                                    {t('rulesLabel')}
                                </button>
                                <button
                                    className="top-text-btn"
                                    type="button"
                                    onClick={() => setInfoDialog('About')}
                                >
                                    {t('aboutLabel')}
                                </button>
                            </div>
                        )}
                        <button
                            className={`ai-chip${aiConnected ? '' : ' offline'}`}
                            id="aiToggle"
                            type="button"
                            aria-label={t('aiPanelLabel', {
                                status: aiConnected ? t('statusConnected') : t('statusOffline'),
                            })}
                            aria-controls="aiDrawer"
                            aria-expanded={aiDrawerOpen}
                            title={aiConnected ? t('aiConnectedTitle') : t('aiOfflineTitle')}
                            onClick={() => setAiDrawerOpen((open) => !open)}
                        >
                            <span
                                className={`status-dot${aiConnected ? '' : ' offline'}`}
                                aria-hidden="true"
                            />
                            <span className="ai-chip-label">AI</span>
                            <span className="ai-chip-model">{modelDisplayName}</span>
                        </button>
                        {page === 'game' && (
                            <button
                                className="btn-endgame"
                                id="endGameBtn"
                                type="button"
                                onClick={handleExitGameWithConfirm}
                            >
                                {t('endGameAction')}
                            </button>
                        )}
                    </div>
                </header>

                <main className="screen-host" id="main-content" tabIndex={-1}>
                    {renderScreen()}
                </main>

                {isMakerModeEnabled ? (
                    <NavButtons className="mobile-nav" withIcons />
                ) : (
                    <nav className="mobile-nav" aria-label={t('navPrimaryMobile')}>
                        <button
                            type="button"
                            className={navKey === 'home' ? 'active' : undefined}
                            aria-current={navKey === 'home' ? 'page' : undefined}
                            onClick={() => handleNavigate('home')}
                        >
                            <Icon name="play" />
                            <span>{t('navPlay')}</span>
                        </button>
                        <button
                            type="button"
                            className={navKey === 'docs' ? 'active' : undefined}
                            aria-current={navKey === 'docs' ? 'page' : undefined}
                            onClick={() => handleNavigate('docs')}
                        >
                            <Icon name="book" />
                            <span>{t('navLearn')}</span>
                        </button>
                        <button
                            type="button"
                            className={navKey === 'settings' ? 'active' : undefined}
                            aria-current={navKey === 'settings' ? 'page' : undefined}
                            onClick={() => handleNavigate('settings')}
                        >
                            <Icon name="gear" />
                            <span>{t('navSettings')}</span>
                        </button>
                    </nav>
                )}
            </div>

            {aiDrawerMounted && (
                <Suspense fallback={null}>
                    <AiDrawer
                        open={aiDrawerOpen}
                        onClose={() => setAiDrawerOpen(false)}
                        page={page as Page}
                        questConfig={activeQuest?.config || null}
                        draftQuest={draftQuestForChat}
                        onApplyQuestUpdate={handleApplyQuestUpdate}
                        onOpenSettings={() => handleNavigate('settings')}
                    />
                </Suspense>
            )}

            {infoDialog && (
                <InfoDialog
                    quest={activeQuest?.config || gameData?.questConfig || null}
                    section={infoDialog}
                    onClose={() => setInfoDialog(null)}
                />
            )}

            <OnboardingModal
                open={onboardingOpen}
                onFinish={finishOnboarding}
                onSkip={finishOnboarding}
            />

            <div className="toast" id="toast" role="status" aria-live="polite" hidden={!toast}>
                {toast || ''}
            </div>
        </>
    );
};

const App: React.FC = () => (
    <ConfirmDialogProvider>
        <AppShell />
    </ConfirmDialogProvider>
);

export default App;
