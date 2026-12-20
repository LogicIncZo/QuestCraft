import React from 'react';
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
import { resourceDisplayName } from '../utils/questView';
import { Icon } from './Icon';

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
    let title = 'Roll the dice';
    let story = `${player.name} rolls two dice, moves clockwise, and resolves the space they land on.`;
    if (player.inJail) {
        title = 'In jail';
        story =
            player.jailTurns >= 1
                ? `${player.name} has served their turn and is released on the next roll.`
                : `${player.name} must serve one turn in jail before moving again.`;
    } else if (rolling) {
        title = 'Dice in the air';
        story = `${player.name} rolls two dice — the table is watching.`;
    } else if (moving) {
        title = 'On the move';
        story = `${player.name} is counting spaces from ${locName}.`;
    } else if (player.isAI) {
        title = `${player.name} is up`;
        story = `${player.name} is an AI seat. It rolls and chooses on its own, then passes the dice.`;
    }
    return (
        <article className="paper action-card">
            <div className="paper-band accent-felt" />
            <div className="card-body">
                <p className="card-kicker">
                    Turn {data.turn} · {player.name}
                </p>
                <h2 className="card-title">{title}</h2>
                <p className="card-story">{story}</p>
                <ul className="idle-guide" aria-label="What each space means">
                    <li>
                        <span className="guide-swatch" />
                        <span>
                            <strong>Property</strong> — a story scenario with a choice that
                            shifts resources.
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch plum" />
                        <span>
                            <strong>Chance</strong> — draw from the chance deck for an immediate
                            twist.
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch tide" />
                        <span>
                            <strong>Community</strong> — a shared event from the community
                            chest deck.
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch clay" />
                        <span>
                            <strong>Fee</strong> — a mandatory cost; the card shows exactly what
                            changes.
                        </span>
                    </li>
                    <li>
                        <span className="guide-swatch stone" />
                        <span>
                            <strong>Corners</strong> — start, jail, and parking resolve at no
                            cost.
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
    <article className={`paper action-card${className ? ` ${className}` : ''}`}>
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
    return (
        <CardFrame band="accent-brass">
            <p className="card-kicker">Quest complete</p>
            <h2 className="card-title">{winner.name} wins the table</h2>
            <p className="card-story">
                The last seat with positive resources takes {questName}.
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
                            ? 'Winner'
                            : player.out
                              ? 'Out of resources'
                              : `On ${loc ? getLocalizedString(loc.name, language) : ''}`;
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
            <div className="card-actions">
                <button
                    className="btn btn-primary btn-wide"
                    type="button"
                    data-action="again"
                    onClick={onPlayAgain}
                >
                    <Icon name="play" />
                    Play again
                </button>
                <button
                    className="btn btn-paper btn-wide"
                    type="button"
                    data-action="shelf"
                    onClick={onBackToShelf}
                >
                    Back to the shelf
                </button>
            </div>
            <p className="card-foot-note">A rematch keeps the same quest and seats.</p>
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
                            <span>Read a pre-written story</span>
                            <Icon name="arrow" />
                        </button>
                    )}
                    <button
                        className="choice-btn"
                        type="button"
                        data-action="dynamic"
                        onClick={onRequestDynamic}
                    >
                        <span>Ask AI for a fresh event</span>
                        <Icon name="arrow" />
                    </button>
                </div>
                <p className="card-foot-note">
                    Fresh events use the AI connection; offline, the table uses a safe
                    fallback story.
                </p>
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
                        {hasPregen ? 'Choose a pre-written story' : 'Use a quick dilemma'}
                    </button>
                </div>
                <p className="card-foot-note">The table waits for the AI to finish.</p>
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
                        ? `${player.name} is choosing…`
                        : `${player.name} chooses — the outcome applies immediately.`}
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
            {player.name} has run out of a resource and leaves the table.
        </p>
    ) : null;
    return (
        <CardFrame band={band}>
            <p className="card-kicker">{card.kicker}</p>
            <h2 className="card-title">{card.title}</h2>
            {card.chosenText && (
                <div className="choice-recap">You chose: {card.chosenText}</div>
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
                    <span className="delta flat">No resource change</span>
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
                    {isAI ? 'Passing the dice…' : 'Pass the dice'}
                    <Icon name="arrow" />
                </button>
            </div>
            <p className="card-foot-note">
                {isAI
                    ? `${player.name} is wrapping up the turn…`
                    : 'The dice pass clockwise when you continue.'}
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
