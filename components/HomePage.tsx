import React, { useMemo, useState } from 'react';
import type { LanguageCode, LoadedQuest, QuestConfig, TableGameData } from '../types';
import { useTranslation } from '../services/i18n';
import { buildQuestView } from '../utils/questView';
import { Icon } from './Icon';
import ImportQuestModal from './ImportQuestModal';

interface HomePageProps {
    defaultQuests: LoadedQuest[];
    customQuests: QuestConfig[];
    savedGame: TableGameData | null;
    onOpenQuest: (config: QuestConfig, key: string) => void;
    onResume: () => void;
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
    onOpenQuest,
    onResume,
    onNavigate,
    onImportQuest,
    isMakerModeEnabled,
    onToast,
}) => {
    const { language } = useTranslation();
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
        ? `${matches.length} of ${views.length} quests`
        : `${views.length} quests`;

    let sessionCard: React.ReactNode = null;
    if (savedGame && savedGame.players.length) {
        const current = savedGame.players[savedGame.current] || savedGame.players[0];
        const questName = savedGame.questConfig.name.en || Object.values(savedGame.questConfig.name)[0];
        const locations = savedGame.questConfig.board.locations;
        const space = locations.length ? locations[current.position % locations.length] : null;
        const spaceName = space ? space.name.en || Object.values(space.name)[0] : '';
        const isResolve = savedGame.phase === 'resolve';
        sessionCard = (
            <aside className="session-card paper" aria-label="Continue saved game">
                <div
                    className="paper-band accent-brass"
                    style={{
                        background:
                            'linear-gradient(90deg, #a67a20, var(--brass) 55%, #a67a20)',
                    }}
                />
                <div className="session-body">
                    <div className="session-kicker">Saved at the table</div>
                    <h2>{questName}</h2>
                    <p className="session-meta">
                        Turn {savedGame.turn} · {current.name}'s turn ·{' '}
                        {savedGame.players.length} players
                    </p>
                    <p className="session-copy">
                        {savedGame.card && savedGame.card.title
                            ? `${savedGame.card.title} is on the table.`
                            : `${current.name} is ready to roll from ${spaceName}.`}
                    </p>
                    <button className="btn btn-dark" type="button" onClick={onResume}>
                        {isResolve ? 'Return to the table' : 'Resume game'}
                        <Icon name="arrow" />
                    </button>
                </div>
            </aside>
        );
    }

    return (
        <div className="screen active" id="screen-library" aria-labelledby="library-title">
            <div className="library">
                <section className="hero">
                    <div className="hero-copy-block">
                        <h1 id="library-title">
                            Pick a quest.
                            <br />
                            Pull up a chair.
                        </h1>
                        <p className="hero-lede">
                            QuestCraft turns any subject into a playable board game. Choose a quest
                            below, or bring your own idea to the table.
                        </p>
                        <div className="hero-actions">
                            {isMakerModeEnabled && (
                                <button
                                    className="btn btn-primary"
                                    type="button"
                                    onClick={() => onNavigate('maker')}
                                >
                                    Create a quest
                                </button>
                            )}
                            <button
                                className="btn btn-secondary"
                                type="button"
                                onClick={() => setImportOpen(true)}
                            >
                                <Icon name="import" />
                                Import a quest file
                            </button>
                        </div>
                        <p className="hero-note">
                            No account needed. Quests and progress save in this browser.
                        </p>
                    </div>
                    {sessionCard}
                </section>

                <section className="shelf" aria-labelledby="shelf-title">
                    <div className="shelf-head">
                        <div className="shelf-title-row">
                            <h2 id="shelf-title">Quest shelf</h2>
                            <span className="quest-count">{countLabel}</span>
                        </div>
                        <label className="search-box">
                            <Icon name="search" />
                            <input
                                type="search"
                                id="questSearch"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="Search quests"
                                aria-label="Search quests"
                            />
                        </label>
                    </div>

                    {matches.length === 0 ? (
                        <div className="empty-state">
                            <strong>No quest matches “{query.trim()}”</strong>
                            Try a topic like “climate”, “city”, or “AI”, or clear the search to see
                            the full shelf.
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
                                                {view.locations.length} spaces
                                            </span>
                                            <span className="quest-open">
                                                Open quest <Icon name="arrow" />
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
                        `Added “${config.name.en || Object.values(config.name)[0]}” to the shelf`
                    );
                }}
            />
        </div>
    );
};

export default HomePage;
