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
import { useTranslation } from '../services/i18n';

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
}) => {
    const { t } = useTranslation();
    return (
        <div
            className={`die${rolling ? ' rolling' : ''}${landed ? ' landed' : ''}`}
            data-face={face}
            role="img"
            aria-label={t('dieShowing', { face })}
        >
            <Pips face={face} />
        </div>
    );
};

const GameBoard: React.FC<GameBoardProps> = ({
    data,
    language,
    hop,
    tumblingDice,
    onRoll,
}) => {
    const { t } = useTranslation();
    const quest: QuestConfig = data.questConfig;
    const locations = quest.board.locations || [];
    const n = locations.length;
    const boardRef = useRef<HTMLDivElement>(null);
    const tileRefs = useRef<Array<HTMLDivElement | null>>([]);
    const [focusedTile, setFocusedTile] = useState(0);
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
    const localizedQuestName = getLocalizedString(quest.name, language);
    const boardLabel =
        layout === 'stack'
            ? t('boardLabelStack', { quest: localizedQuestName })
            : layout === 'track'
              ? t('boardLabelTrack', {
                    quest: localizedQuestName,
                    spaces: n,
                })
              : t('boardLabelRing', {
                    quest: localizedQuestName,
                    spaces: n,
                });

    const spaceTypeLabel = (type: string): string => {
        switch (type) {
            case 'START':
                return t('spaceStart');
            case 'PROPERTY':
                return t('spaceProperty');
            case 'CHANCE':
                return t('spaceChance');
            case 'TAX':
                return t('spaceFee');
            case 'UTILITY':
                return t('spaceUtility');
            case 'JAIL':
                return t('spaceJail');
            case 'COMMUNITY_CHEST':
                return t('spaceCommunity');
            case 'FREE_PARKING':
                return t('spaceParking');
            case 'GO_TO_JAIL':
                return t('spaceGoToJail');
            default:
                return t('spaceProperty');
        }
    };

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
                    <div className="center-kicker">{t('boardQuestComplete')}</div>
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
                        <span>{t('boardWinnerWins', { winner: winner.name })}</span>
                    </div>
                    <div className="center-result">
                        {t('boardTurnsPlayed', { turns: data.turn })}
                    </div>
                    <p className="center-hint">{t('boardWinnerHint')}</p>
                </>
            );
        }
        const dice = tumblingDice || data.dice || [1, 1];
        const rolling = data.phase === 'rolling' && !!tumblingDice;
        const landed = data.phase === 'moving';
        let result = '';
        let hint = '';
        let buttonLabel = t('boardRollDice');
        let buttonIcon: 'play' | 'arrow' = 'play';
        let disabled = false;
        if (data.phase === 'roll') {
            result = t('boardTurnLocation', {
                turn: data.turn,
                location: playerLocalized,
            });
            if (currentPlayer.inJail) {
                buttonLabel =
                    currentPlayer.jailTurns >= 1
                        ? t('boardRollReleased')
                        : t('boardServeJailTurn');
                hint = currentPlayer.isAI
                    ? t('boardAiServingJail', { player: currentPlayer.name })
                    : currentPlayer.jailTurns >= 1
                      ? t('boardReleasedCanRoll', { player: currentPlayer.name })
                      : t('boardServesJail', { player: currentPlayer.name });
            } else {
                hint = currentPlayer.isAI
                    ? t('boardAiRolling', { player: currentPlayer.name })
                    : t('boardRollHint');
            }
            disabled = currentPlayer.isAI;
        } else if (data.phase === 'rolling') {
            result = t('boardRolling');
            hint = t('boardDiceInAir');
            buttonLabel = t('boardRolling');
            disabled = true;
        } else if (data.phase === 'moving') {
            result = t('boardRolled', { roll: data.lastRoll ?? '' });
            hint = t('boardMovingTo', { location: playerLocalized });
            buttonLabel = t('boardMoving');
            disabled = true;
        } else if (data.phase === 'resolve') {
            result =
                data.lastRoll != null
                    ? t('boardRolledAt', {
                          roll: data.lastRoll,
                          location: playerLocalized,
                      })
                    : t('boardTurnLocation', {
                          turn: data.turn,
                          location: playerLocalized,
                      });
            const choiceOpen =
                data.card &&
                data.card.kind === 'scenario' &&
                data.card.stage === 'choice';
            hint = choiceOpen
                ? t('boardChooseResponseHint')
                : t('boardReadCardHint');
            buttonLabel = choiceOpen
                ? t('boardChooseResponse')
                : t('boardPassDice');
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

    const focusTile = (nextIndex: number) => {
        if (!locations.length) return;
        const clamped = Math.max(0, Math.min(locations.length - 1, nextIndex));
        setFocusedTile(clamped);
        const target = tileRefs.current[clamped];
        if (target) {
            target.focus({ preventScroll: false });
        }
    };

    const handleTileKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, index: number) => {
        let nextIndex: number | null = null;
        switch (event.key) {
            case 'ArrowRight':
            case 'ArrowDown':
                nextIndex = index + 1;
                break;
            case 'ArrowLeft':
            case 'ArrowUp':
                nextIndex = index - 1;
                break;
            case 'Home':
                nextIndex = 0;
                break;
            case 'End':
                nextIndex = locations.length - 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        focusTile(nextIndex);
    };

    return (
        <div
            className={boardClass}
            ref={boardRef}
            role="group"
            aria-label={boardLabel}
            aria-describedby="boardKeyboardHint"
            style={
                cols
                    ? ({
                          ['--cols' as never]: String(cols),
                          ['--ratio' as never]: String(ratio),
                      } as React.CSSProperties)
                    : undefined
            }
        >
            <span className="sr-only" id="boardKeyboardHint">
                {t('boardKeyboardHint')}
            </span>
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
                const typeLabel = spaceTypeLabel(loc.type);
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
                        aria-label={t('boardSpaceAria', {
                            number: index + 1,
                            name,
                            type: typeLabel,
                        })}
                        title={`${name} · ${typeLabel}`}
                        ref={(node) => {
                            tileRefs.current[index] = node;
                        }}
                        tabIndex={index === Math.min(focusedTile, Math.max(0, n - 1)) ? 0 : -1}
                        onFocus={() => setFocusedTile(index)}
                        onKeyDown={(event) => handleTileKeyDown(event, index)}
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
