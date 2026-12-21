import React, { useMemo, useState } from 'react';
import type {
    LanguageCode,
    LoadedQuest,
    QuestConfig,
    QuestDifficulty,
    TableGameData,
} from '../types';
import { useTranslation } from '../services/i18n';
import { buildQuestView } from '../utils/questView';
import { getLocalizedString } from '../utils/localization';
import { Icon } from './Icon';
import ImportQuestModal from './ImportQuestModal';
import QuestPreviewDialog from './QuestPreviewDialog';
import GameRecap from './GameRecap';
import type { FinishedGameRecord, SavedGameRecord } from '../services/gameStateService';
import { toGameState } from '../utils/tableGame';
import type { QuestPackImportResult } from '../services/questPackService';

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
    onImportPack?: (raw: unknown) => QuestPackImportResult;
    onDeleteCustomQuest?: (questName: string) => void;
    onEditCustomQuest?: (config: QuestConfig) => void;
    onRemixQuest?: (config: QuestConfig) => void;
    isMakerModeEnabled: boolean;
    onToast: (message: string) => void;
}

interface QuestEntry {
    key: string;
    config: QuestConfig;
    isCustom: boolean;
}

const DIFFICULTY_KEYS: Record<QuestDifficulty, string> = {
    introductory: 'difficultyIntroductory',
    intermediate: 'difficultyIntermediate',
    advanced: 'difficultyAdvanced',
};

const PLAYER_FILTER_OPTIONS = [2, 3, 4, 5, 6];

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
    onImportPack,
    onRemixQuest,
    isMakerModeEnabled,
    onToast,
}) => {
    const { language, t } = useTranslation();
    const [query, setQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [difficultyFilter, setDifficultyFilter] = useState('');
    const [playersFilter, setPlayersFilter] = useState('');
    const [tagFilter, setTagFilter] = useState('');
    const [importOpen, setImportOpen] = useState(false);
    const [expandedRecentId, setExpandedRecentId] = useState<string | null>(null);
    const [previewKey, setPreviewKey] = useState<string | null>(null);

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

    const categories = useMemo(
        () =>
            Array.from(new Set(views.map(({ view }) => view.metadata.category))).sort((a, b) =>
                a.localeCompare(b)
            ),
        [views]
    );

    const tags = useMemo(() => {
        const all = views.flatMap(({ view }) => view.metadata.tags);
        return Array.from(new Set(all)).sort((a, b) => a.localeCompare(b));
    }, [views]);

    const needle = query.trim().toLowerCase();
    const hasFilters = Boolean(
        needle || categoryFilter || difficultyFilter || playersFilter || tagFilter
    );
    const matches = views.filter(({ view }) => {
        const metadata = view.metadata;
        if (categoryFilter && metadata.category !== categoryFilter) return false;
        if (difficultyFilter && metadata.difficulty !== difficultyFilter) return false;
        if (playersFilter) {
            const count = Number(playersFilter);
            if (count < metadata.minPlayers || count > metadata.maxPlayers) return false;
        }
        if (
            tagFilter &&
            !metadata.tags.some((tag) => tag.toLowerCase() === tagFilter.toLowerCase())
        ) {
            return false;
        }
        if (!needle) return true;
        const haystack = [
            view.name,
            view.description,
            view.category,
            ...metadata.tags,
            ...view.resources.map((r) => r.name),
            ...view.locations.map((l) => l.name),
        ]
            .join(' ')
            .toLowerCase();
        return haystack.includes(needle);
    });

    const previewItem = previewKey
        ? views.find(({ entry }) => entry.key === previewKey) || null
        : null;

    const countLabel = hasFilters
        ? t('shelfCountFiltered', { count: matches.length, total: views.length })
        : t('shelfCount', { count: views.length });

    const clearFilters = () => {
        setQuery('');
        setCategoryFilter('');
        setDifficultyFilter('');
        setPlayersFilter('');
        setTagFilter('');
    };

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
                {recentGames.slice(0, 10).map((game, index) => {
                    const expanded = expandedRecentId === game.id;
                    const recapId = `recent-recap-${index}`;
                    const gameQuestName = getLocalizedString(
                        game.questName,
                        language as LanguageCode
                    );
                    const gameCategory = game.category
                        ? getLocalizedString(game.category, language as LanguageCode)
                        : '';
                    return (
                        <li className="recent-game paper" key={game.id}>
                            <div className="recent-game-row">
                                <span className="recent-game-quest">{gameQuestName}</span>
                                <span className="recent-game-meta">
                                    {game.winnerName
                                        ? t('recentGameMeta', {
                                              winner: game.winnerName,
                                              players: game.players,
                                              turns: game.turns,
                                          })
                                        : t('recentGameUnknownWinner')}
                                </span>
                                <button
                                    className="btn btn-secondary btn-sm recent-recap-toggle"
                                    type="button"
                                    aria-expanded={expanded}
                                    aria-controls={recapId}
                                    data-action="recent-recap"
                                    onClick={() =>
                                        setExpandedRecentId(expanded ? null : game.id)
                                    }
                                >
                                    {expanded ? t('recapHideDetail') : t('recapShowDetail')}
                                </button>
                            </div>
                            {expanded ? (
                                <div className="recent-recap" id={recapId}>
                                    <GameRecap
                                        turns={game.turns}
                                        history={game.history}
                                        winnerName={game.winnerName}
                                        questName={gameQuestName}
                                        category={gameCategory}
                                        language={language as LanguageCode}
                                        limit={6}
                                        report={{
                                            language: language as LanguageCode,
                                            questName: gameQuestName,
                                            category: gameCategory,
                                            completedAt: game.completedAt,
                                            winnerName: game.winnerName,
                                            players: game.playerNames,
                                            playerCount: game.players,
                                            turns: game.turns,
                                            history: game.history,
                                        }}
                                    />
                                </div>
                            ) : null}
                        </li>
                    );
                })}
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

                    <div className="shelf-filters">
                        <label className="filter-field" htmlFor="questCategoryFilter">
                            <span>{t('filterCategoryLabel')}</span>
                            <select
                                id="questCategoryFilter"
                                value={categoryFilter}
                                onChange={(event) => setCategoryFilter(event.target.value)}
                            >
                                <option value="">{t('filterAllCategories')}</option>
                                {categories.map((category) => (
                                    <option key={category} value={category}>
                                        {category}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="filter-field" htmlFor="questDifficultyFilter">
                            <span>{t('filterDifficultyLabel')}</span>
                            <select
                                id="questDifficultyFilter"
                                value={difficultyFilter}
                                onChange={(event) => setDifficultyFilter(event.target.value)}
                            >
                                <option value="">{t('filterAllDifficulties')}</option>
                                {(Object.keys(DIFFICULTY_KEYS) as QuestDifficulty[]).map(
                                    (difficulty) => (
                                        <option key={difficulty} value={difficulty}>
                                            {t(DIFFICULTY_KEYS[difficulty])}
                                        </option>
                                    )
                                )}
                            </select>
                        </label>
                        <label className="filter-field" htmlFor="questPlayersFilter">
                            <span>{t('filterPlayersLabel')}</span>
                            <select
                                id="questPlayersFilter"
                                value={playersFilter}
                                onChange={(event) => setPlayersFilter(event.target.value)}
                            >
                                <option value="">{t('filterAllPlayers')}</option>
                                {PLAYER_FILTER_OPTIONS.map((count) => (
                                    <option key={count} value={String(count)}>
                                        {t('filterPlayersOption', { count })}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="filter-field" htmlFor="questTagFilter">
                            <span>{t('filterTagLabel')}</span>
                            <select
                                id="questTagFilter"
                                value={tagFilter}
                                onChange={(event) => setTagFilter(event.target.value)}
                            >
                                <option value="">{t('filterAllTags')}</option>
                                {tags.map((tag) => (
                                    <option key={tag} value={tag}>
                                        {tag}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {hasFilters && (
                            <button
                                className="btn btn-secondary btn-sm filter-clear"
                                type="button"
                                onClick={clearFilters}
                            >
                                {t('filterClear')}
                            </button>
                        )}
                    </div>

                    {matches.length === 0 ? (
                        <div className="empty-state">
                            {needle ? (
                                <>
                                    <strong>
                                        {t('emptyNoMatchTitle', { query: query.trim() })}
                                    </strong>
                                    {t('emptyNoMatchBody')}
                                </>
                            ) : (
                                <strong>{t('emptyFilterTitle')}</strong>
                            )}
                        </div>
                    ) : (
                        <div className="quest-grid" id="questGrid">
                            {matches.map(({ entry, view }) => (
                                <div className="quest-card-shell" key={entry.key}>
                                <button
                                    className="quest-card paper"
                                    type="button"
                                    data-quest={entry.key}
                                    onClick={() => onOpenQuest(entry.config, entry.key)}
                                >
                                    <span
                                        className="quest-band"
                                        style={{ background: view.accent }}
                                    />
                                    <span className="quest-body">
                                        <span className="quest-kicker">
                                            {view.category}
                                            <span className="quest-difficulty">
                                                {t(DIFFICULTY_KEYS[view.metadata.difficulty])}
                                            </span>
                                        </span>
                                        <span className="quest-title">{view.name}</span>
                                        <span className="quest-desc">{view.description}</span>
                                        <span className="quest-tags">
                                            {view.metadata.tags.slice(0, 3).map((tag) => (
                                                <span className="quest-tag" key={tag}>
                                                    {tag}
                                                </span>
                                            ))}
                                        </span>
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
                                                })}{' '}
                                                ·{' '}
                                                {t('questPlayersRange', {
                                                    min: view.metadata.minPlayers,
                                                    max: view.metadata.maxPlayers,
                                                })}
                                            </span>
                                            <span className="quest-open">
                                                {t('openQuest')} <Icon name="arrow" />
                                            </span>
                                        </span>
                                    </span>
                                </button>
                                <div className="quest-card-actions">
                                    <button
                                        className="quest-preview-btn"
                                        type="button"
                                        data-preview-quest={entry.key}
                                        aria-label={t('previewAria', { quest: view.name })}
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            setPreviewKey(entry.key);
                                        }}
                                    >
                                        <Icon name="info" />
                                        {t('previewAction')}
                                    </button>
                                    {isMakerModeEnabled && onRemixQuest ? (
                                        <button
                                            className="quest-remix-btn"
                                            type="button"
                                            data-remix-quest={entry.key}
                                            aria-label={t('remixAria', { quest: view.name })}
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                onRemixQuest(entry.config);
                                            }}
                                        >
                                            <Icon name="edit" />
                                            {t('remixAction')}
                                        </button>
                                    ) : null}
                                </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            {previewItem ? (
                <QuestPreviewDialog
                    quest={previewItem.entry.config}
                    questKey={previewItem.entry.key}
                    onClose={() => setPreviewKey(null)}
                    onStart={(config, key) => {
                        setPreviewKey(null);
                        onOpenQuest(config, key);
                    }}
                />
            ) : null}

            <ImportQuestModal
                open={importOpen}
                onClose={() => setImportOpen(false)}
                onImportPack={onImportPack}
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
