import React, { useMemo, useState } from 'react';
import type { LanguageCode, LoadedQuest, QuestConfig, TableGameData } from '../types';
import { useTranslation } from '../services/i18n';
import { buildQuestView } from '../utils/questView';
import { getLocalizedString } from '../utils/localization';
import { Icon } from './Icon';
import ImportQuestModal from './ImportQuestModal';
import type { FinishedGameRecord, SavedGameRecord } from '../services/gameStateService';
import { toGameState } from '../utils/tableGame';

interface HomePageProps {
    defaultQuests: LoadedQuest[];
    customQuests: QuestConfig[];
    savedGame: TableGameData | null;
    savedGames?: SavedGameRecord[];
    recentGames?: FinishedGameRecord[];
    onOpenQuest: (config: QuestConfig, key: string) => void;
    onResume: (questKey?: string) => void;
    onNavigate: (page: 'maker' | 'docs' | 'settings' | 'home') => void;
    onImportQuest: (config: QuestConfig) => void;
    onDeleteCustomQuest?: (questName: string) => void;
    onEditCustomQuest?: (config: QuestConfig) => void;
    isMakerModeEnabled: boolean;
    onToast: (message: string) => void;
}

interface QuestEntry {
    key: string;
    config: QuestConfig;
    isCustom: boolean;
}

const HomePage: React.FC<HomePageProps> = ({
    defaultQuests,
    customQuests,
    savedGame,
    savedGames,
    recentGames = [],
    onOpenQuest,
    onResume,
    onNavigate,
    onImportQuest,
    isMakerModeEnabled,
    onToast,
}) => {
    const { language, t } = useTranslation();
    const [query, setQuery] = useState('');
    const [importOpen, setImportOpen] = useState(false);

    const entries = useMemo<QuestEntry[]>(() => {
        const defaults: QuestEntry[] = defaultQuests.map((quest) => ({
            key: quest.filePath,
            config: quest.config,
            isCustom: false,
        }));
        const customs: QuestEntry[] = customQuests.map((config) => ({
            key: `custom:${config.name.en || Object.values(config.name)[0] || 'quest'}`,
            config,
            isCustom: true,
        }));
        return [...defaults, ...customs];
    }, [defaultQuests, customQuests]);

    const views = useMemo(
        () =>
            entries.map((entry) => ({
                entry,
                view: buildQuestView(entry.config, language as LanguageCode, entry.key),
            })),
        [entries, language]
    );

    const needle = query.trim().toLowerCase();
    const matches = views.filter(({ view }) => {
        if (!needle) return true;
        const haystack = [
            view.name,
            view.description,
            ...view.resources.map((r) => r.name),
            ...view.locations.map((l) => l.name),
        ]
            .join(' ')
            .toLowerCase();
        return haystack.includes(needle);
    });

    const countLabel = needle
        ? t('shelfCountFiltered', { count: matches.length, total: views.length })
        : t('shelfCount', { count: views.length });

    const activeSaves = useMemo<SavedGameRecord[]>(() => {
        if (savedGames) {
            return savedGames.filter((record) => {
                const table = record.state?.table;
                return Boolean(table && Array.isArray(table.players) && table.players.length);
            });
        }
        if (!savedGame || !savedGame.players.length) return [];
        return [
            {
                questKey: savedGame.questKey || 'saved',
                updatedAt: 0,
                state: toGameState(savedGame),
            },
        ];
    }, [savedGames, savedGame]);

    const sessionCards = activeSaves.map((record) => {
        const table = record.state.table as TableGameData;
        const current = table.players[table.current] || table.players[0];
        const questName = getLocalizedString(table.questConfig.name, language as LanguageCode);
        const locations = table.questConfig.board.locations;
        const space = locations.length ? locations[current.position % locations.length] : null;
        const spaceName = space ? getLocalizedString(space.name, language as LanguageCode) : '';
        const isResolve = table.phase === 'resolve';
        return (
            <section
                className="session-card paper"
                aria-label={t('sessionAria')}
                data-quest-key={record.questKey}
                key={record.questKey}
            >
                <div
                    className="paper-band accent-brass"
                    style={{
                        background: 'linear-gradient(90deg, #a67a20, var(--brass) 55%, #a67a20)',
                    }}
                />
                <div className="session-body">
                    <div className="session-kicker">{t('sessionKicker')}</div>
                    <h2>{questName}</h2>
                    <p className="session-meta">
                        {t('sessionMeta', {
                            turn: table.turn,
                            player: current.name,
                            players: table.players.length,
                        })}
                    </p>
                    <p className="session-copy">
                        {table.card && table.card.title
                            ? t('sessionCardOnTable', { title: table.card.title })
                            : t('sessionReadyToRoll', {
                                  player: current.name,
                                  space: spaceName,
                              })}
                    </p>
                    <button
                        className="btn btn-dark"
                        type="button"
                        onClick={() => onResume(record.questKey)}
                    >
                        {isResolve ? t('returnToTable') : t('resumeGame')}
                        <Icon name="arrow" />
                    </button>
                </div>
            </section>
        );
    });

    const sessionCard: React.ReactNode = sessionCards.length ? (
        <div className="session-stack">{sessionCards}</div>
    ) : null;

    const recentList = recentGames.length ? (
        <section className="recent-games" aria-labelledby="recent-games-title">
            <h2 id="recent-games-title">{t('recentGamesTitle')}</h2>
            <ul className="recent-games-list" aria-label={t('recentGamesAria')}>
                {recentGames.map((game) => (
                    <li className="recent-game paper" key={game.id}>
                        <span className="recent-game-quest">
                            {getLocalizedString(game.questName, language as LanguageCode)}
                        </span>
                        <span className="recent-game-meta">
                            {game.winnerName
                                ? t('recentGameMeta', {
                                      winner: game.winnerName,
                                      players: game.players,
                                      turns: game.turns,
                                  })
                                : t('recentGameUnknownWinner')}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    ) : null;

    return (
        <section className="screen active" id="screen-library" aria-labelledby="library-title">
            <div className="library">
                <section className="hero">
                    <div className="hero-copy-block">
                        <h1 id="library-title">
                            {t('homeHeroTitle1')}
                            <br />
                            {t('homeHeroTitle2')}
                        </h1>
                        <p className="hero-lede">{t('homeHeroLede')}</p>
                        <div className="hero-actions">
                            {isMakerModeEnabled && (
                                <button
                                    className="btn btn-primary"
                                    type="button"
                                    onClick={() => onNavigate('maker')}
                                >
                                    {t('homeCreateQuest')}
                                </button>
                            )}
                            <button
                                className="btn btn-secondary"
                                type="button"
                                onClick={() => setImportOpen(true)}
                            >
                                <Icon name="import" />
                                {t('homeImportQuest')}
                            </button>
                        </div>
                        <p className="hero-note">{t('homeHeroNote')}</p>
                    </div>
                    {sessionCard}
                </section>

                {recentList}

                <section className="shelf" aria-labelledby="shelf-title">
                    <div className="shelf-head">
                        <div className="shelf-title-row">
                            <h2 id="shelf-title">{t('shelfTitle')}</h2>
                            <span className="quest-count">{countLabel}</span>
                        </div>
                        <label className="search-box">
                            <Icon name="search" />
                            <input
                                type="search"
                                id="questSearch"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder={t('searchQuestsPlaceholder')}
                                aria-label={t('searchQuestsPlaceholder')}
                            />
                        </label>
                    </div>

                    {matches.length === 0 ? (
                        <div className="empty-state">
                            <strong>{t('emptyNoMatchTitle', { query: query.trim() })}</strong>
                            {t('emptyNoMatchBody')}
                        </div>
                    ) : (
                        <div className="quest-grid" id="questGrid">
                            {matches.map(({ entry, view }) => (
                                <button
                                    className="quest-card paper"
                                    type="button"
                                    key={entry.key}
                                    data-quest={entry.key}
                                    onClick={() => onOpenQuest(entry.config, entry.key)}
                                >
                                    <span
                                        className="quest-band"
                                        style={{ background: view.accent }}
                                    />
                                    <span className="quest-body">
                                        <span className="quest-kicker">{view.category}</span>
                                        <span className="quest-title">{view.name}</span>
                                        <span className="quest-desc">{view.description}</span>
                                        <span className="quest-resources">
                                            {view.resources.slice(0, 3).map((resource) => (
                                                <span className="res-chip" key={resource.key}>
                                                    <span
                                                        className="res-dot"
                                                        style={{
                                                            ['--res' as any]: resource.deed,
                                                        }}
                                                    />
                                                    {resource.name}
                                                </span>
                                            ))}
                                        </span>
                                        <span className="quest-foot">
                                            <span className="quest-foot-meta">
                                                {t('spacesCount', {
                                                    count: view.locations.length,
                                                })}
                                            </span>
                                            <span className="quest-open">
                                                {t('openQuest')} <Icon name="arrow" />
                                            </span>
                                        </span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            <ImportQuestModal
                open={importOpen}
                onClose={() => setImportOpen(false)}
                onImported={(config) => {
                    onImportQuest(config);
                    onToast(
                        t('addedToShelfToast', {
                            questName: config.name.en || Object.values(config.name)[0] || '',
                        })
                    );
                }}
            />
        </section>
    );
};

export default HomePage;
