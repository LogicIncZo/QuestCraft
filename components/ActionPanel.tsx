import React, { useMemo } from 'react';
import type {
    LanguageCode,
    TableCard,
    TableDelta,
    TableGameData,
    TablePlayer,
} from '../types';
import { getLocalizedString } from '../utils/localization';
import {
    PLAYER_COLORS,
    PLAYER_SHAPES,
    formatNumber,
    initials,
} from '../utils/table';
import { playerScore } from '../utils/tableGame';
import { buildQuestView, resourceDisplayName } from '../utils/questView';
import { Icon } from './Icon';
import GameRecap from './GameRecap';
import { useTranslation } from '../services/i18n';

interface ActionPanelProps {
    data: TableGameData;
    language: LanguageCode;
    onChoose: (index: number) => void;
    onContinue: () => void;
    onPlayAgain: () => void;
    onBackToShelf: () => void;
    onRequestPregen: () => void;
    onRequestDynamic: () => void;
    onCancelGeneration: () => void;
    hasPregen: boolean;
}

const deltaSign = (value: number) => (value < 0 ? '−' : value > 0 ? '+' : '');

const DeltaChip: React.FC<{
    delta: TableDelta;
    config: TableGameData['questConfig'];
    language: LanguageCode;
}> = ({ delta, config, language }) => {
    const value = Number(delta.value) || 0;
    const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
    const shown = Math.abs(value) >= 1000 ? formatNumber(Math.abs(value)) : Math.abs(value);
    const name = resourceDisplayName(config, delta.name, language);
    return (
        <span className={`delta ${cls}`}>
            {name} {deltaSign(value)}
            {shown}
        </span>
    );
};

const IdleCard: React.FC<{ data: TableGameData; language: LanguageCode }> = ({
    data,
    language,
}) => {
    const { t } = useTranslation();
    const quest = data.questConfig;
    const player = data.players[data.current];
    if (!player) return null;
    const locations = quest.board.locations;
    const loc =
        locations.length > 0
            ? locations[((player.position % locations.length) + locations.length) % locations.length]
            : null;
    const locName = loc ? getLocalizedString(loc.name, language) : '';
    const rolling = data.phase === 'rolling';
    const moving = data.phase === 'moving';
    let title = t('idleRollTitle');
    let story = t('idleRollStory', { player: player.name });
    if (player.inJail) {
        title = t('idleJailTitle');
        story =
            player.jailTurns >= 1
                ? t('idleJailServed', { player: player.name })
                : t('idleJailMustServe', { player: player.name });
    } else if (rolling) {
        title = t('idleRollingTitle');
        story = t('idleRollingStory', { player: player.name });
    } else if (moving) {
        title = t('idleMovingTitle');
        story = t('idleMovingStory', {
            player: player.name,
            location: locName,
        });
    } else if (player.isAI) {
        title = t('idleAiTitle', { player: player.name });
        story = t('idleAiStory', { player: player.name });
    }
    return (
        <article className="paper action-card" tabIndex={-1}>
            <div className="paper-band accent-felt" />
            <div className="card-body">
                <p className="card-kicker">
                    {t('turnKicker', { turn: data.turn, player: player.name })}
                </p>
                <h2 className="card-title">{title}</h2>
                <p className="card-story">{story}</p>
                <ul className="idle-guide" aria-label={t('idleGuideAria')}>
                    <li>
                        <span className="guide-swatch" />
                        <span>
                            <strong>{t('guidePropertyLabel')}</strong> —{' '}
                            {t('guidePropertyText')}
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch plum" />
                        <span>
                            <strong>{t('guideChanceLabel')}</strong> —{' '}
                            {t('guideChanceText')}
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch tide" />
                        <span>
                            <strong>{t('guideCommunityLabel')}</strong> —{' '}
                            {t('guideCommunityText')}
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch clay" />
                        <span>
                            <strong>{t('guideFeeLabel')}</strong> — {t('guideFeeText')}
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch stone" />
                        <span>
                            <strong>{t('guideCornersLabel')}</strong> —{' '}
                            {t('guideCornersText')}
                        </span>
                    </li>
                </ul>
            </div>
        </article>
    );
};

const CardFrame: React.FC<{
    band: string;
    children: React.ReactNode;
    className?: string;
}> = ({ band, children, className }) => (
    <article
        className={`paper action-card${className ? ` ${className}` : ''}`}
        tabIndex={-1}
    >
        <div className={`paper-band ${band}`} />
        <div className="card-body">{children}</div>
    </article>
);

const GameOverCard: React.FC<{
    data: TableGameData;
    language: LanguageCode;
    onPlayAgain: () => void;
    onBackToShelf: () => void;
}> = ({ data, language, onPlayAgain, onBackToShelf }) => {
    const { t } = useTranslation();
    const completedAt = useMemo(() => Date.now(), [data.phase]);
    const quest = data.questConfig;
    const locations = quest.board.locations;
    const ranked = data.players
        .map((player, index) => ({ player, index }))
        .sort(
            (a, b) =>
                Number(a.player.out) - Number(b.player.out) ||
                playerScore(quest, b.player) - playerScore(quest, a.player)
        );
    const winnerIdx = data.winner ?? ranked[0]?.index ?? data.current;
    const winner = data.players[winnerIdx] || data.players[data.current];
    if (!winner) return null;
    const questName = getLocalizedString(quest.name, language);
    const view = buildQuestView(quest, language, data.questKey || '');
    return (
        <CardFrame band="accent-brass">
            <p className="card-kicker">{t('gameOverKicker')}</p>
            <h2 className="card-title">
                {t('gameOverTitle', { winner: winner.name })}
            </h2>
            <p className="card-story">
                {t('gameOverStory', { quest: questName })}
            </p>
            <ol className="ranking">
                {ranked.map(({ player, index }) => {
                    const loc =
                        locations.length > 0
                            ? locations[
                                  ((player.position % locations.length) + locations.length) %
                                      locations.length
                              ]
                            : null;
                    const status =
                        index === winnerIdx
                            ? t('gameOverWinner')
                            : player.out
                              ? t('gameOverOut')
                              : t('gameOverOn', {
                                    location: loc
                                        ? getLocalizedString(loc.name, language)
                                        : '',
                                });
                    return (
                        <li key={index}>
                            <span
                                className="token"
                                data-shape={PLAYER_SHAPES[index % PLAYER_SHAPES.length]}
                                style={{
                                    ['--pc' as never]:
                                        PLAYER_COLORS[index % PLAYER_COLORS.length],
                                }}
                                aria-hidden="true"
                            >
                                {initials(player.name)}
                            </span>
                            <span>{player.name}</span>
                            <span>{status}</span>
                        </li>
                    );
                })}
            </ol>
            <GameRecap
                turns={data.turn}
                history={data.history}
                winnerName={winner.name}
                questName={questName}
                category={view.category}
                language={language}
                questConfig={quest}
                report={{
                    language,
                    questName,
                    category: view.category,
                    completedAt,
                    winnerName: winner.name,
                    players: data.players.map((player) => player.name),
                    playerCount: data.players.length,
                    turns: data.turn,
                    history: data.history,
                    questConfig: quest,
                }}
            />
            <div className="card-actions">
                <button
                    className="btn btn-primary btn-wide"
                    type="button"
                    data-action="again"
                    onClick={onPlayAgain}
                >
                    <Icon name="play" />
                    {t('rematch')}
                </button>
                <button
                    className="btn btn-paper btn-wide"
                    type="button"
                    data-action="shelf"
                    onClick={onBackToShelf}
                >
                    {t('backToShelf')}
                </button>
            </div>
            <p className="card-foot-note">{t('rematchNote')}</p>
        </CardFrame>
    );
};

const ActionCard: React.FC<{
    data: TableGameData;
    card: TableCard;
    player: TablePlayer;
    language: LanguageCode;
    onChoose: (index: number) => void;
    onContinue: () => void;
    onRequestPregen: () => void;
    onRequestDynamic: () => void;
    onCancelGeneration: () => void;
    hasPregen: boolean;
}> = ({
    data,
    card,
    player,
    language,
    onChoose,
    onContinue,
    onRequestPregen,
    onRequestDynamic,
    onCancelGeneration,
    hasPregen,
}) => {
    const { t } = useTranslation();
    const isAI = player.isAI;
    const band = card.band || 'band-brass';

    if (card.stage === 'source') {
        return (
            <CardFrame band={band}>
                <p className="card-kicker">{card.kicker}</p>
                <h2 className="card-title">{card.title}</h2>
                <p className="card-story">{card.story}</p>
                {card.error && (
                    <p className="form-error" role="alert">
                        {card.error}
                    </p>
                )}
                <div className="choice-list">
                    {hasPregen && (
                        <button
                            className="choice-btn"
                            type="button"
                            data-action="pregen"
                            onClick={onRequestPregen}
                        >
                            <span>{t('sourceReadPregen')}</span>
                            <Icon name="arrow" />
                        </button>
                    )}
                    <button
                        className="choice-btn"
                        type="button"
                        data-action="dynamic"
                        onClick={onRequestDynamic}
                    >
                        <span>{t('sourceAskAI')}</span>
                        <Icon name="arrow" />
                    </button>
                </div>
                <p className="card-foot-note">{t('sourceFootNote')}</p>
            </CardFrame>
        );
    }

    if (card.stage === 'generating') {
        return (
            <CardFrame band={band}>
                <p className="card-kicker">{card.kicker}</p>
                <h2 className="card-title">{card.title}</h2>
                <p className="card-story">{card.story}</p>
                <div className="card-actions">
                    <button
                        className="btn btn-secondary btn-wide"
                        type="button"
                        data-action="cancel-generation"
                        onClick={onCancelGeneration}
                    >
                        {hasPregen
                            ? t('generatingChoosePregen')
                            : t('generatingQuickDilemma')}
                    </button>
                </div>
                <p className="card-foot-note">{t('generatingFootNote')}</p>
            </CardFrame>
        );
    }

    if (card.stage === 'choice') {
        return (
            <CardFrame band={band} className="action-card--choice">
                <p className="card-kicker">{card.kicker}</p>
                <h2 className="card-title">{card.title}</h2>
                <p className="card-story">{card.story}</p>
                <div className="choice-list">
                    {(card.choices || []).map((choice, index) => (
                        <button
                            className="choice-btn"
                            type="button"
                            key={index}
                            data-action="choose"
                            data-index={index}
                            disabled={isAI}
                            onClick={() => onChoose(index)}
                        >
                            <span>{choice.text}</span>
                            <Icon name="arrow" />
                        </button>
                    ))}
                </div>
                <p className="card-foot-note">
                    {isAI
                        ? t('choiceAiChoosing', { player: player.name })
                        : t('choicePlayerChooses', { player: player.name })}
                </p>
            </CardFrame>
        );
    }

    const deltas = card.deltas || [];
    const outNote = player.out ? (
        <p
            className="card-foot-note"
            style={{ color: '#8a3324', fontWeight: 700 }}
        >
            {t('playerOutNote', { player: player.name })}
        </p>
    ) : null;
    return (
        <CardFrame band={band}>
            <p className="card-kicker">{card.kicker}</p>
            <h2 className="card-title">{card.title}</h2>
            {card.chosenText && (
                <div className="choice-recap">
                    {t('chosenRecap', { choice: card.chosenText })}
                </div>
            )}
            <p className="outcome-text">{card.outcomeText || card.story || ''}</p>
            <div className="delta-list">
                {deltas.length ? (
                    deltas.map((delta, index) => (
                        <DeltaChip
                            key={`${delta.name}-${index}`}
                            delta={delta}
                            config={data.questConfig}
                            language={language}
                        />
                    ))
                ) : (
                    <span className="delta flat">{t('noResourceChange')}</span>
                )}
            </div>
            {outNote}
            <div className="card-actions">
                <button
                    className="btn btn-primary btn-wide"
                    type="button"
                    data-action="continue"
                    disabled={isAI}
                    onClick={onContinue}
                >
                    {isAI ? t('passingDice') : t('passDice')}
                    <Icon name="arrow" />
                </button>
            </div>
            <p className="card-foot-note">
                {isAI
                    ? t('aiWrappingUp', { player: player.name })
                    : t('dicePassClockwise')}
            </p>
        </CardFrame>
    );
};

const ActionPanel: React.FC<ActionPanelProps> = ({
    data,
    language,
    onChoose,
    onContinue,
    onPlayAgain,
    onBackToShelf,
    onRequestPregen,
    onRequestDynamic,
    onCancelGeneration,
    hasPregen,
}) => {
    if (data.phase === 'over') {
        return (
            <GameOverCard
                data={data}
                language={language}
                onPlayAgain={onPlayAgain}
                onBackToShelf={onBackToShelf}
            />
        );
    }
    const player = data.players[data.current];
    if (player && data.card) {
        return (
            <ActionCard
                data={data}
                card={data.card}
                player={player}
                language={language}
                onChoose={onChoose}
                onContinue={onContinue}
                onRequestPregen={onRequestPregen}
                onRequestDynamic={onRequestDynamic}
                onCancelGeneration={onCancelGeneration}
                hasPregen={hasPregen}
            />
        );
    }
    return <IdleCard data={data} language={language} />;
};

export default ActionPanel;
