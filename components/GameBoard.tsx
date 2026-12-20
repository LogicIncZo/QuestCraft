import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LanguageCode, QuestConfig, TableGameData } from '../types';
import { BoardLocationType } from '../types';
import { getLocalizedString } from '../utils/localization';
import {
    PLAYER_COLORS,
    PLAYER_SHAPES,
    SPACE_META,
    TABLET_BREAKPOINT,
    bandSideFor,
    chooseLayout,
    deedColor,
    initials,
    ringPosition,
} from '../utils/table';
import { Icon } from './Icon';

interface GameBoardProps {
    data: TableGameData;
    language: LanguageCode;
    hop: { player: number; index: number } | null;
    tumblingDice: [number, number] | null;
    onRoll: () => void;
}

const PIP_MAP: Record<number, [number, number][]> = {
    1: [[2, 2]],
    2: [
        [1, 1],
        [3, 3],
    ],
    3: [
        [1, 1],
        [2, 2],
        [3, 3],
    ],
    4: [
        [1, 1],
        [1, 3],
        [3, 1],
        [3, 3],
    ],
    5: [
        [1, 1],
        [1, 3],
        [2, 2],
        [3, 1],
        [3, 3],
    ],
    6: [
        [1, 1],
        [1, 3],
        [2, 1],
        [2, 3],
        [3, 1],
        [3, 3],
    ],
};

const Pips: React.FC<{ face: number }> = ({ face }) => (
    <>
        {(PIP_MAP[face] || PIP_MAP[1]).map(([r, c], i) => (
            <span
                className="pip"
                key={i}
                style={{ gridRow: r, gridColumn: c }}
            />
        ))}
    </>
);

const Die: React.FC<{ face: number; rolling?: boolean; landed?: boolean }> = ({
    face,
    rolling,
    landed,
}) => (
    <div
        className={`die${rolling ? ' rolling' : ''}${landed ? ' landed' : ''}`}
        data-face={face}
        aria-label={`Die showing ${face}`}
    >
        <Pips face={face} />
    </div>
);

const GameBoard: React.FC<GameBoardProps> = ({
    data,
    language,
    hop,
    tumblingDice,
    onRoll,
}) => {
    const quest: QuestConfig = data.questConfig;
    const locations = quest.board.locations || [];
    const n = locations.length;
    const boardRef = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(() =>
        typeof window === 'undefined' ? 1280 : window.innerWidth
    );

    useEffect(() => {
        const onResize = () => setWidth(window.innerWidth);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    const layout = chooseLayout(n, width);
    const cols = layout === 'ring' ? n / 4 + 1 : null;
    const ratio = cols ? (cols >= 8 ? 1.22 : 1.18) : 1.2;

    const fitBoard = useCallback(() => {
        const board = boardRef.current;
        if (!board) return;
        const stage = board.parentElement;
        if (!stage) return;
        if (
            layout !== 'ring' ||
            window.innerWidth <= TABLET_BREAKPOINT
        ) {
            board.style.width = '';
            board.style.height = '';
            return;
        }
        const availW = stage.clientWidth;
        const availH = stage.clientHeight;
        if (availW < 20 || availH < 20) return;
        let nextWidth = Math.min(availW, availH * ratio);
        nextWidth = Math.max(260, Math.floor(nextWidth));
        board.style.width = `${nextWidth}px`;
        board.style.height = `${Math.floor(nextWidth / ratio)}px`;
    }, [layout, ratio]);

    useEffect(() => {
        const frame = window.requestAnimationFrame(fitBoard);
        const board = boardRef.current;
        const stage = board?.parentElement;
        let observer: ResizeObserver | null = null;
        if (stage && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => fitBoard());
            observer.observe(stage);
        }
        window.addEventListener('resize', fitBoard);
        return () => {
            window.cancelAnimationFrame(frame);
            observer?.disconnect();
            window.removeEventListener('resize', fitBoard);
        };
    }, [fitBoard, data.players.length, data.phase]);

    const boardClass =
        layout === 'ring' ? 'board' : `board board--${layout}`;
    const boardLabel =
        layout === 'stack'
            ? `${getLocalizedString(quest.name, language)} spaces. Current space first.`
            : layout === 'track'
              ? `${getLocalizedString(quest.name, language)}, ${n} spaces.`
              : `${getLocalizedString(quest.name, language)} board, ${n} spaces.`;

    const currentPlayer = data.players[data.current];
    const currentLoc = currentPlayer
        ? ((currentPlayer.position % n) + n) % n
        : -1;

    const tokensByTile = useMemo(() => {
        const map: Record<number, number[]> = {};
        data.players.forEach((player, index) => {
            if (!n) return;
            const tileIndex = ((player.position % n) + n) % n;
            if (!map[tileIndex]) map[tileIndex] = [];
            map[tileIndex].push(index);
        });
        return map;
    }, [data.players, n]);

    const renderCenter = () => {
        if (!currentPlayer || !n) return null;
        const playerLoc = locations[currentLoc];
        const playerLocalized = playerLoc
            ? getLocalizedString(playerLoc.name, language)
            : '';
        if (data.phase === 'over') {
            const winnerIdx = data.winner ?? data.current;
            const winner = data.players[winnerIdx] || currentPlayer;
            return (
                <>
                    <div className="center-kicker">Quest complete</div>
                    <div className="center-turn">
                        <span
                            className="token"
                            data-shape={PLAYER_SHAPES[winnerIdx % PLAYER_SHAPES.length]}
                            style={{
                                ['--pc' as never]:
                                    PLAYER_COLORS[winnerIdx % PLAYER_COLORS.length],
                            }}
                            aria-hidden="true"
                        >
                            {initials(winner.name)}
                        </span>
                        <span>{winner.name} wins</span>
                    </div>
                    <div className="center-result">{data.turn} turns played</div>
                    <p className="center-hint">
                        The last seat with positive resources takes the quest.
                    </p>
                </>
            );
        }
        const dice = tumblingDice || data.dice || [1, 1];
        const rolling = data.phase === 'rolling' && !!tumblingDice;
        const landed = data.phase === 'moving';
        let result = '';
        let hint = '';
        let buttonLabel = 'Roll dice';
        let buttonIcon: 'play' | 'arrow' = 'play';
        let disabled = false;
        if (data.phase === 'roll') {
            result = `Turn ${data.turn} · ${playerLocalized}`;
            if (currentPlayer.inJail) {
                buttonLabel =
                    currentPlayer.jailTurns >= 1 ? 'Roll (released)' : 'Serve jail turn';
                hint = currentPlayer.isAI
                    ? `${currentPlayer.name} is serving a jail turn…`
                    : currentPlayer.jailTurns >= 1
                      ? `${currentPlayer.name} is released and can roll.`
                      : `${currentPlayer.name} serves one turn in jail, then is released.`;
            } else {
                hint = currentPlayer.isAI
                    ? `${currentPlayer.name} is rolling…`
                    : 'Roll two dice, then resolve the space you land on.';
            }
            disabled = currentPlayer.isAI;
        } else if (data.phase === 'rolling') {
            result = 'Rolling…';
            hint = 'Dice are in the air.';
            buttonLabel = 'Rolling…';
            disabled = true;
        } else if (data.phase === 'moving') {
            result = `Rolled ${data.lastRoll ?? ''}`;
            hint = `Moving to ${playerLocalized}…`;
            buttonLabel = 'Moving…';
            disabled = true;
        } else if (data.phase === 'resolve') {
            result =
                data.lastRoll != null
                    ? `Rolled ${data.lastRoll} · ${playerLocalized}`
                    : `Turn ${data.turn} · ${playerLocalized}`;
            const choiceOpen =
                data.card &&
                data.card.kind === 'scenario' &&
                data.card.stage === 'choice';
            hint = choiceOpen
                ? 'Choose a response in the card.'
                : 'Read the card and continue.';
            buttonLabel = choiceOpen ? 'Choose a response' : 'Pass the dice';
            buttonIcon = 'arrow';
            disabled = true;
        }
        return (
            <>
                <div className="center-kicker">{getLocalizedString(quest.name, language)}</div>
                <div className="center-turn">
                    <span
                        className="token"
                        data-shape={PLAYER_SHAPES[data.current % PLAYER_SHAPES.length]}
                        style={{
                            ['--pc' as never]:
                                PLAYER_COLORS[data.current % PLAYER_COLORS.length],
                        }}
                        aria-hidden="true"
                    >
                        {initials(currentPlayer.name)}
                    </span>
                    <span>
                        {currentPlayer.name}
                        {currentPlayer.isAI ? ' · AI' : ''}
                    </span>
                </div>
                <div className="dice-row">
                    <Die face={dice[0]} rolling={rolling} landed={landed} />
                    <Die face={dice[1]} rolling={rolling} landed={landed} />
                </div>
                <div className="center-result" id="centerResult" aria-live="polite">
                    {result}
                </div>
                <p className="center-hint">{hint}</p>
                <button
                    className="btn btn-primary"
                    id="rollBtn"
                    type="button"
                    disabled={disabled}
                    onClick={onRoll}
                >
                    <Icon name={buttonIcon} />
                    {buttonLabel}
                </button>
            </>
        );
    };

    return (
        <div
            className={boardClass}
            ref={boardRef}
            aria-label={boardLabel}
            style={
                cols
                    ? ({
                          ['--cols' as never]: String(cols),
                          ['--ratio' as never]: String(ratio),
                      } as React.CSSProperties)
                    : undefined
            }
        >
            <div className="board-center" id="boardCenter">
                {renderCenter()}
            </div>
            {locations.map((loc, index) => {
                const meta = SPACE_META[loc.type] || SPACE_META.PROPERTY;
                const isProperty =
                    loc.type === BoardLocationType.PROPERTY ||
                    loc.type === BoardLocationType.UTILITY;
                const isCorner =
                    loc.type === BoardLocationType.START ||
                    loc.type === BoardLocationType.JAIL ||
                    loc.type === BoardLocationType.FREE_PARKING ||
                    loc.type === BoardLocationType.GO_TO_JAIL ||
                    index === 0;
                const tone = isProperty
                    ? deedColor(
                          loc.type === BoardLocationType.UTILITY
                              ? 'bg-blue-500'
                              : loc.color
                      )
                    : null;
                const hasBand = isProperty && loc.type === BoardLocationType.PROPERTY;
                const pos = cols ? ringPosition(index, cols) : null;
                const side =
                    layout === 'ring' && pos ? bandSideFor(pos.side) : 'top';
                const name = getLocalizedString(loc.name, language);
                const classes = [
                    'tile',
                    isProperty ? 'tile--property' : 'tile--special',
                    isCorner ? 'tile--corner' : '',
                    isProperty ? `band-${side}` : '',
                ]
                    .filter(Boolean)
                    .join(' ');
                const tileTokens = tokensByTile[index] || [];
                return (
                    <div
                        key={index}
                        className={classes}
                        data-index={index}
                        role="group"
                        aria-label={`Space ${index + 1}: ${name}. ${meta.label}.`}
                        title={`${name} · ${meta.label}`}
                        style={
                            pos
                                ? {
                                      gridColumn: String(pos.col),
                                      gridRow: String(pos.row),
                                  }
                                : undefined
                        }
                    >
                        {hasBand && (
                            <span
                                className={`tile-band band-${side}`}
                                style={{ ['--deed' as never]: tone || undefined }}
                            />
                        )}
                        {meta.icon && (
                            <Icon name={meta.icon as never} className="tile-icon" />
                        )}
                        <span className="tile-name">{name}</span>
                        <span className="tile-tokens">
                            {tileTokens.map((playerIdx) => {
                                const player = data.players[playerIdx];
                                const hopNow =
                                    hop &&
                                    hop.player === playerIdx &&
                                    hop.index === player.position;
                                return (
                                    <span
                                        key={playerIdx}
                                        className={`tile-token${hopNow ? ' hop' : ''}`}
                                        data-shape={
                                            PLAYER_SHAPES[playerIdx % PLAYER_SHAPES.length]
                                        }
                                        style={{
                                            ['--pc' as never]:
                                                PLAYER_COLORS[
                                                    playerIdx % PLAYER_COLORS.length
                                                ],
                                        }}
                                        title={player.name}
                                    >
                                        {initials(player.name)}
                                    </span>
                                );
                            })}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

export default GameBoard;
