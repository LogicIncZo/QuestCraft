import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LanguageCode, ManagedScenario, TableCard, TableGameData } from '../types';
import { BoardLocationType } from '../types';
import { useTranslation } from '../services/i18n';
import { gameStateService } from '../services/gameStateService';
import { generateDynamicScenario, getAIChoice } from '../services/aiService';
import { buildFallbackScenario } from '../services/fallbackScenario';
import { logger } from '../services/logger';
import { getLocalizedString } from '../utils/localization';
import { buildQuestView } from '../utils/questView';
import {
    checkGameOver,
    chooseScenarioOption,
    cloneGame,
    createTableGame,
    crossedStart,
    finishTurn,
    grantStartBonus,
    isReducedMotion,
    makeCardForSpace,
    makeGeneratingCard,
    makeScenarioCard,
    makeSourceCard,
    makeSynthScenarioCard,
    normalizeTableGame,
    resolveJailTurn,
    toGameState,
    toProductionPlayer,
} from '../utils/tableGame';
import GameBoard from './GameBoard';
import PlayerDashboard from './PlayerDashboard';
import ActionPanel from './ActionPanel';
import HelpDialog from './HelpDialog';
import CoachMarks from './CoachMarks';
import { Icon } from './Icon';
import { helpService } from '../services/helpService';
import { tablePresetService } from '../services/tablePresetService';

interface GamePageProps {
    initialData: TableGameData;
    onExit: () => void;
}

const pregenRawList = (
    data: TableGameData,
    language: LanguageCode,
    locIndex: number
): ManagedScenario[] => {
    const view = buildQuestView(data.questConfig, language, data.questKey);
    return view
        .scenarios(locIndex)
        .map((scenario) => scenario.raw)
        .filter((scenario) => scenario.enabled !== false);
};

const drawPregenCard = (
    data: TableGameData,
    language: LanguageCode,
    locIndex: number
): TableCard | null => {
    const pool = pregenRawList(data, language, locIndex);
    if (!pool.length) return null;
    const cursor = data.scenarioCursor[locIndex] || 0;
    const scenario = pool[cursor % pool.length];
    data.scenarioCursor[locIndex] = cursor + 1;
    return makeScenarioCard(data.questConfig, language, data, locIndex, scenario, 'pregen');
};

const GamePage: React.FC<GamePageProps> = ({ initialData, onExit }) => {
    const { language, t } = useTranslation();
    const initial = useMemo(() => normalizeTableGame(initialData), [initialData]);
    const dataRef = useRef<TableGameData>(initial);
    const [data, setData] = useState<TableGameData>(initial);
    const [hop, setHop] = useState<{ player: number; index: number } | null>(null);
    const [tumblingDice, setTumblingDice] = useState<[number, number] | null>(null);
    const [helpOpen, setHelpOpen] = useState(false);
    const [coachDismissed, setCoachDismissed] = useState(() => helpService.isCoachDismissed());
    const screenRef = useRef<HTMLElement>(null);
    const flowTimers = useRef<number[]>([]);
    const tumbleInterval = useRef<number | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const completedRef = useRef<string | null>(null);
    const cardRailRef = useRef<HTMLDivElement>(null);
    const announcedRef = useRef<Set<string>>(new Set());
    const liveSeqRef = useRef(0);
    const focusKeyRef = useRef('');
    const [live, setLive] = useState<{
        polite: { text: string; seq: number };
        assertive: { text: string; seq: number };
    }>({
        polite: { text: '', seq: 0 },
        assertive: { text: '', seq: 0 },
    });

    const commit = useCallback((mutator: (draft: TableGameData) => void) => {
        const next = cloneGame(dataRef.current);
        mutator(next);
        dataRef.current = next;
        setData(next);
    }, []);

    const announce = useCallback(
        (channel: 'polite' | 'assertive', key: string, message: string) => {
            if (!message || announcedRef.current.has(key)) return;
            announcedRef.current.add(key);
            liveSeqRef.current += 1;
            const next = { text: message, seq: liveSeqRef.current };
            setLive((prev) => ({ ...prev, [channel]: next }));
        },
        []
    );

    const clearPoliteAnnouncement = useCallback(() => {
        setLive((prev) =>
            prev.polite.text ? { ...prev, polite: { text: '', seq: prev.polite.seq } } : prev
        );
    }, []);

    const schedule = useCallback((fn: () => void, ms: number) => {
        const id = window.setTimeout(() => {
            flowTimers.current = flowTimers.current.filter((timer) => timer !== id);
            fn();
        }, ms);
        flowTimers.current.push(id);
        return id;
    }, []);

    const clearFlowTimers = useCallback(() => {
        flowTimers.current.forEach((id) => window.clearTimeout(id));
        flowTimers.current = [];
        if (tumbleInterval.current !== null) {
            window.clearInterval(tumbleInterval.current);
            tumbleInterval.current = null;
        }
    }, []);

    // Persist every table change through the versioned game-state service.
    // Finished tables move from active saves into recent history once.
    useEffect(() => {
        if (data.phase === 'over') {
            const finishKey = `${data.questKey}:${data.turn}:${data.winner}`;
            if (completedRef.current !== finishKey) {
                completedRef.current = finishKey;
                gameStateService.complete(toGameState(data));
            }
        } else {
            completedRef.current = null;
            gameStateService.save(toGameState(data));
        }
    }, [data]);

    useEffect(() => {
        return () => {
            clearFlowTimers();
            abortRef.current?.abort();
        };
    }, [clearFlowTimers]);

    // Clear transient resource highlights after 1.5s.
    useEffect(() => {
        if (!data.flash) return;
        const id = window.setTimeout(() => {
            commit((draft) => {
                draft.flash = null;
            });
        }, 1500);
        return () => window.clearTimeout(id);
    }, [data.flash, commit]);

    // On phones/tablets bring the card rail into view when a card arrives.
    useEffect(() => {
        if (data.phase !== 'resolve' && data.phase !== 'over') return;
        if (typeof window !== 'undefined' && window.innerWidth <= 1024) {
            const el = screenRef.current;
            if (el) {
                if (typeof el.scrollTo === 'function') el.scrollTo({ top: 0 });
                el.scrollTop = 0;
            }
        }
    }, [data.phase]);

    const currentLocIndex = (() => {
        const player = data.players[data.current];
        const locations = data.questConfig.board.locations;
        if (!player || !locations.length) return -1;
        return ((player.position % locations.length) + locations.length) % locations.length;
    })();

    const hasPregen =
        currentLocIndex >= 0 &&
        pregenRawList(data, language as LanguageCode, currentLocIndex).length > 0;

    const startDynamic = useCallback(
        (locIndex: number) => {
            abortRef.current?.abort();
            const snapshot = cloneGame(dataRef.current);
            const loc = snapshot.questConfig.board.locations[locIndex];
            const player = snapshot.players[snapshot.current];
            if (!loc || !player) return;
            const controller = new AbortController();
            abortRef.current = controller;
            commit((draft) => {
                draft.phase = 'resolve';
                draft.card = makeGeneratingCard(
                    draft.questConfig,
                    language as LanguageCode,
                    locIndex
                );
            });
            void generateDynamicScenario(snapshot.questConfig, toProductionPlayer(player), loc, {
                signal: controller.signal,
            })
                .then((scenario) => {
                    if (controller.signal.aborted) return;
                    commit((draft) => {
                        if (draft.phase === 'over') return;
                        draft.phase = 'resolve';
                        draft.card = makeScenarioCard(
                            draft.questConfig,
                            language as LanguageCode,
                            draft,
                            locIndex,
                            scenario,
                            'dynamic'
                        );
                    });
                })
                .catch((error: any) => {
                    if (controller.signal.aborted) return;
                    if (error?.name === 'TokenLimitExceededError') {
                        commit((draft) => {
                            draft.phase = 'resolve';
                            draft.card = {
                                ...makeSourceCard(
                                    draft.questConfig,
                                    language as LanguageCode,
                                    locIndex
                                ),
                                error: error.message || 'Token limit reached.',
                            };
                        });
                        return;
                    }
                    logger.warn(
                        'Failed to generate dynamic scenario, checking for fallback.',
                        error
                    );
                    commit((draft) => {
                        const pregen = drawPregenCard(draft, language as LanguageCode, locIndex);
                        if (pregen) {
                            draft.card = pregen;
                        } else {
                            const currentPlayer = draft.players[draft.current];
                            const fallback = buildFallbackScenario(
                                draft.questConfig,
                                toProductionPlayer(currentPlayer),
                                draft.questConfig.board.locations[locIndex]
                            );
                            draft.card = makeScenarioCard(
                                draft.questConfig,
                                language as LanguageCode,
                                draft,
                                locIndex,
                                fallback,
                                'fallback'
                            );
                        }
                        draft.phase = 'resolve';
                    });
                })
                .finally(() => {
                    if (abortRef.current === controller) abortRef.current = null;
                });
        },
        [commit, language]
    );

    const finishMove = useCallback(() => {
        const current = dataRef.current;
        const quest = current.questConfig;
        const locations = quest.board.locations;
        if (!locations.length) return;
        const player = current.players[current.current];
        if (!player) return;
        const locIndex =
            ((player.position % locations.length) + locations.length) % locations.length;
        const loc = locations[locIndex];

        if (loc.type === BoardLocationType.PROPERTY || loc.type === BoardLocationType.UTILITY) {
            const pool = pregenRawList(current, language as LanguageCode, locIndex);
            const needsDynamic = Boolean(quest.groundingInReality) || pool.length === 0;
            if (needsDynamic) {
                startDynamic(locIndex);
                return;
            }
            if (player.isAI) {
                commit((draft) => {
                    draft.phase = 'resolve';
                    draft.card = drawPregenCard(draft, language as LanguageCode, locIndex);
                });
                return;
            }
            commit((draft) => {
                draft.phase = 'resolve';
                draft.card = makeSourceCard(draft.questConfig, language as LanguageCode, locIndex);
            });
            return;
        }

        commit((draft) => {
            draft.phase = 'resolve';
            const card = makeCardForSpace(
                draft.questConfig,
                language as LanguageCode,
                draft,
                locIndex
            );
            draft.card = card;
            if (checkGameOver(draft)) {
                draft.phase = 'over';
            }
        });
    }, [commit, language, startDynamic]);

    const rollDice = useCallback(() => {
        const current = dataRef.current;
        if (!current || current.phase !== 'roll') return;
        const locations = current.questConfig.board.locations;
        if (!locations.length) return;
        const n = locations.length;
        clearFlowTimers();
        setHop(null);
        setTumblingDice(null);
        if (current.players[current.current]?.inJail) {
            let jailCard: TableCard | null = null;
            commit((draft) => {
                jailCard = resolveJailTurn(draft.questConfig, language as LanguageCode, draft);
                if (jailCard) {
                    draft.phase = 'resolve';
                    draft.card = jailCard;
                    draft.lastRoll = null;
                }
            });
            if (jailCard) return;
        }
        const d1 = 1 + Math.floor(Math.random() * 6);
        const d2 = 1 + Math.floor(Math.random() * 6);
        const total = d1 + d2;
        commit((draft) => {
            draft.phase = 'rolling';
            draft.card = null;
            draft.lastRoll = null;
            draft.dice = [d1, d2];
        });

        const reduced = isReducedMotion();
        if (!reduced) {
            let tick = 0;
            tumbleInterval.current = window.setInterval(() => {
                tick += 1;
                const faces: [number, number] = [
                    (1 + Math.floor(Math.random() * 6) + tick) % 6 || 1,
                    (1 + Math.floor(Math.random() * 6) + tick + 1) % 6 || 1,
                ];
                setTumblingDice(faces);
            }, 85);
        }

        const settleDelay = reduced ? 40 : 620;
        schedule(() => {
            if (tumbleInterval.current !== null) {
                window.clearInterval(tumbleInterval.current);
                tumbleInterval.current = null;
            }
            setTumblingDice(null);
            commit((draft) => {
                draft.dice = [d1, d2];
                draft.lastRoll = total;
                draft.phase = 'moving';
                const mover = draft.players[draft.current];
                if (
                    mover &&
                    crossedStart(mover.position, total, n) &&
                    (mover.position + total) % n !== 0
                ) {
                    grantStartBonus(draft.questConfig, draft);
                }
            });
            if (reduced) {
                commit((draft) => {
                    const p = draft.players[draft.current];
                    p.position = (p.position + total) % n;
                });
                schedule(() => finishMove(), 40);
                return;
            }
            let remaining = total;
            const stepMs = Math.max(70, Math.min(160, Math.round(1000 / Math.max(1, total))));
            const step = () => {
                commit((draft) => {
                    const p = draft.players[draft.current];
                    p.position = (p.position + 1) % n;
                });
                const cur = dataRef.current;
                const p = cur.players[cur.current];
                setHop({ player: cur.current, index: p.position });
                remaining -= 1;
                if (remaining > 0) {
                    schedule(step, stepMs);
                } else {
                    schedule(() => {
                        setHop(null);
                        finishMove();
                    }, 170);
                }
            };
            schedule(step, 70);
        }, settleDelay);
    }, [clearFlowTimers, commit, finishMove, language, schedule]);

    const chooseOption = useCallback(
        (index: number) => {
            const current = dataRef.current;
            if (!current || current.phase !== 'resolve') return;
            const card = current.card;
            if (!card || card.kind !== 'scenario' || card.stage !== 'choice') return;
            commit((draft) => {
                const applied = chooseScenarioOption(draft.questConfig, draft, index);
                if (!applied) return;
                if (draft.phase !== 'over' && checkGameOver(draft)) {
                    draft.phase = 'over';
                }
            });
        },
        [commit]
    );

    const continueCard = useCallback(() => {
        const current = dataRef.current;
        if (!current || current.phase !== 'resolve' || !current.card) return;
        if (current.card.stage !== 'outcome') return;
        clearFlowTimers();
        commit((draft) => {
            finishTurn(draft);
        });
    }, [clearFlowTimers, commit]);

    const handleRequestPregen = useCallback(() => {
        const current = dataRef.current;
        const locations = current.questConfig.board.locations;
        const player = current.players[current.current];
        if (!locations.length || !player) return;
        const locIndex =
            ((player.position % locations.length) + locations.length) % locations.length;
        commit((draft) => {
            draft.card = drawPregenCard(draft, language as LanguageCode, locIndex);
            draft.phase = 'resolve';
        });
    }, [commit, language]);

    const handleRequestDynamic = useCallback(() => {
        const current = dataRef.current;
        const locations = current.questConfig.board.locations;
        const player = current.players[current.current];
        if (!locations.length || !player) return;
        const locIndex =
            ((player.position % locations.length) + locations.length) % locations.length;
        startDynamic(locIndex);
    }, [startDynamic]);

    const handleCancelGeneration = useCallback(() => {
        abortRef.current?.abort();
        abortRef.current = null;
        const current = dataRef.current;
        const locations = current.questConfig.board.locations;
        const player = current.players[current.current];
        if (!locations.length || !player) return;
        const locIndex =
            ((player.position % locations.length) + locations.length) % locations.length;
        commit((draft) => {
            const pregen = drawPregenCard(draft, language as LanguageCode, locIndex);
            if (pregen) {
                draft.card = pregen;
            } else {
                const loc = draft.questConfig.board.locations[locIndex];
                const locName = getLocalizedString(loc.name, language as LanguageCode);
                const locDesc = getLocalizedString(loc.description, language as LanguageCode);
                draft.card = makeSynthScenarioCard(
                    draft.questConfig,
                    language as LanguageCode,
                    draft,
                    locIndex,
                    locName,
                    locDesc
                );
            }
            draft.phase = 'resolve';
        });
    }, [commit, language]);

    const playAgain = useCallback(() => {
        clearFlowTimers();
        abortRef.current?.abort();
        abortRef.current = null;
        setHop(null);
        setTumblingDice(null);
        const current = dataRef.current;
        const configs = current.players.map((player) => ({
            name: player.name,
            isAI: player.isAI,
        }));
        const isSingleAi = configs.length === 2 && !!configs[1].isAI;
        tablePresetService.saveLastSetup(current.questKey, {
            mode: isSingleAi ? 'single' : 'multi',
            count: configs.length === 2 || configs.length === 3 || configs.length === 4
                ? configs.length
                : 3,
            names: configs.map((config) => config.name),
        });
        const next = createTableGame(current.questConfig, current.questKey, configs);
        dataRef.current = next;
        setData(next);
    }, [clearFlowTimers]);

    const backToShelf = useCallback(() => {
        clearFlowTimers();
        abortRef.current?.abort();
        abortRef.current = null;
        gameStateService.remove(dataRef.current.questKey);
        onExit();
    }, [clearFlowTimers, onExit]);

    // AI seats: roll, choose (real AI choice when available), and pass automatically.
    useEffect(() => {
        if (data.phase === 'over') return;
        const current = dataRef.current;
        const player = current.players[current.current];
        if (!player?.isAI) return;
        let cancelled = false;
        let timer: number | undefined;

        if (current.phase === 'roll') {
            timer = window.setTimeout(() => {
                if (cancelled) return;
                const live = dataRef.current;
                if (live.phase === 'roll' && live.players[live.current]?.isAI) {
                    rollDice();
                }
            }, 1000);
        } else if (current.phase === 'resolve' && current.card) {
            if (current.card.stage === 'source') {
                timer = window.setTimeout(() => {
                    if (!cancelled) handleRequestPregen();
                }, 700);
            } else if (current.card.stage === 'choice') {
                if (current.card.kind === 'scenario' && current.card.scenario) {
                    const scenario = current.card.scenario;
                    const playerObj = toProductionPlayer(player);
                    const run = async () => {
                        let choiceIndex = 0;
                        try {
                            const result = await getAIChoice(
                                current.questConfig,
                                scenario,
                                playerObj
                            );
                            if (
                                Number.isInteger(result) &&
                                result >= 0 &&
                                result < (scenario.choices?.length || 0)
                            ) {
                                choiceIndex = result;
                            }
                        } catch (error: any) {
                            if (error?.name !== 'TokenLimitExceededError') {
                                logger.warn('AI choice failed, picking first option.', error);
                            }
                            choiceIndex = 0;
                        }
                        if (cancelled) return;
                        timer = window.setTimeout(() => {
                            if (!cancelled) chooseOption(choiceIndex);
                        }, 500);
                    };
                    void run();
                } else {
                    timer = window.setTimeout(() => {
                        if (!cancelled) chooseOption(0);
                    }, 1300);
                }
            } else if (current.card.stage === 'outcome') {
                timer = window.setTimeout(() => {
                    if (!cancelled) continueCard();
                }, 1600);
            }
        }

        return () => {
            cancelled = true;
            if (timer) window.clearTimeout(timer);
        };
        // Deliberately keyed on the turn shape, not full state identity (flash clears
        // happen while an AI seat is thinking and must not restart its timer).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        data.phase,
        data.current,
        data.turn,
        data.card?.stage,
        data.card?.kind,
        data.card?.locIndex,
        data.card?.scenario?.id,
    ]);

    // Dedicated screen-reader announcements: one update per turn event, with
    // the rendered card rail no longer acting as a second live region.
    useEffect(() => {
        const active = data.players[data.current];
        if (!active) return;
        if (data.phase !== 'roll') return;
        const key = `turn:${data.turn}:${data.current}:${active.inJail ? 'jail' : 'free'}:${active.jailTurns || 0}`;
        if (announcedRef.current.has(key)) return;
        let message = t('a11yTurnAnnounce', { turn: data.turn, player: active.name });
        if (active.inJail) {
            message = `${message} ${t('a11yJailStatus', { player: active.name })}`;
        }
        announce('polite', key, message);
    }, [data.phase, data.turn, data.current, data.players, t, announce]);

    useEffect(() => {
        const active = data.players[data.current];
        if (!active) return;
        if (data.phase !== 'rolling' && data.phase !== 'moving') return;
        const [die1, die2] = data.dice;
        const total = die1 + die2;
        const key = `roll:${data.turn}:${data.current}:${die1}:${die2}`;
        announce(
            'polite',
            key,
            t('a11yRollAnnounce', {
                player: active.name,
                die1,
                die2,
                total,
            })
        );
    }, [data.phase, data.turn, data.current, data.dice, data.players, t, announce]);

    useEffect(() => {
        const active = data.players[data.current];
        if (!active) return;
        if (data.phase !== 'resolve' || !data.card) return;
        const card = data.card;
        const locations = data.questConfig.board.locations;
        const locIndex =
            card.locIndex ??
            (locations.length
                ? ((active.position % locations.length) + locations.length) % locations.length
                : -1);
        const loc = locIndex >= 0 ? locations[locIndex] : undefined;
        const location = loc ? getLocalizedString(loc.name, language as LanguageCode) : '';
        if (card.stage === 'outcome') {
            const outcome = card.outcomeText || card.story || '';
            const key = `outcome:${data.turn}:${data.current}:${card.kind}:${card.title}:${outcome}`;
            if (announcedRef.current.has(key)) return;
            let message = t('a11yOutcomeAnnounce', {
                player: active.name,
                title: card.title,
                outcome,
            });
            if (card.kind === 'jail' || active.inJail) {
                message = `${message} ${t('a11yJailStatus', { player: active.name })}`;
            }
            announce('polite', key, message);
            return;
        }
        const key = `card:${data.turn}:${data.current}:${card.kind}:${card.stage}:${card.title}:${card.locIndex ?? ''}`;
        if (announcedRef.current.has(key)) return;
        const title = card.title === location ? card.story : card.title;
        announce(
            'polite',
            key,
            t('a11yCardAnnounce', {
                player: active.name,
                location,
                title,
            })
        );
    }, [
        data.phase,
        data.turn,
        data.current,
        data.card,
        data.players,
        data.questConfig,
        language,
        t,
        announce,
    ]);

    useEffect(() => {
        if (data.phase !== 'over') return;
        const winnerIndex = data.winner ?? data.current;
        const winner = data.players[winnerIndex] || data.players[data.current];
        const key = `over:${data.turn}:${winnerIndex}`;
        if (announcedRef.current.has(key)) return;
        announce(
            'assertive',
            key,
            t('a11yGameOverAnnounce', {
                winner: winner?.name || '',
                turns: data.turn,
            })
        );
        clearPoliteAnnouncement();
    }, [data.phase, data.turn, data.current, data.winner, data.players, t, announce, clearPoliteAnnouncement]);

    // Keyboard focus follows the active control: Roll on a human turn, then
    // the action card as choices or outcomes arrive, and the game-over card.
    useEffect(() => {
        const rail = cardRailRef.current;
        if (!rail) return;
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        const active = data.players[data.current];
        let key = '';
        let target: HTMLElement | null = null;
        if (data.phase === 'roll' && active && !active.isAI) {
            key = `turn:${data.turn}:${data.current}`;
            target = document.getElementById('rollBtn');
        } else if (data.phase === 'resolve' && data.card && active && !active.isAI) {
            key = `card:${data.turn}:${data.current}:${data.card.kind}:${data.card.stage}:${data.card.locIndex ?? ''}:${data.card.title}`;
            target = rail.querySelector<HTMLElement>('.action-card');
        } else if (data.phase === 'over') {
            key = `over:${data.turn}:${data.winner ?? data.current}`;
            target = rail.querySelector<HTMLElement>('.action-card');
        }
        if (!key || !target || focusKeyRef.current === key) return;
        focusKeyRef.current = key;
        target.focus({ preventScroll: true });
    }, [
        data.phase,
        data.turn,
        data.current,
        data.card,
        data.winner,
        data.players,
    ]);

    const player = data.players[data.current];
    const phase = data.phase;
    const dismissCoach = () => {
        helpService.dismissCoach();
        setCoachDismissed(true);
    };
    const showCoach = !coachDismissed && data.turn <= 1 && phase !== 'over';
    let activePhase: 'roll' | 'move' | 'resolve' | null = 'roll';
    let doneCount = 0;
    if (phase === 'roll' || phase === 'rolling') {
        activePhase = 'roll';
        doneCount = 0;
    } else if (phase === 'moving') {
        activePhase = 'move';
        doneCount = 1;
    } else if (phase === 'resolve') {
        activePhase = 'resolve';
        doneCount = 2;
    } else {
        activePhase = null;
        doneCount = 3;
    }
    const phaseOrder = ['roll', 'move', 'resolve'] as const;
    const questName = getLocalizedString(data.questConfig.name, language as LanguageCode);
    const turnText =
        phase === 'over'
            ? t('gameQuestCompleteTurn', { turns: data.turn })
            : player
              ? t('gamePlayerTurn', {
                    player: player.name,
                    turn: data.turn,
                })
              : '';

    return (
        <section
            className="screen active"
            id="screen-game"
            aria-label={t('gameTableAria')}
            data-phase={phase}
            ref={screenRef}
        >
            <h1 className="sr-only">{questName}</h1>
            <div
                className="sr-only"
                id="gamePoliteAnnouncer"
                role="status"
                aria-live="polite"
                aria-atomic="true"
                data-announcer="polite"
            >
                {live.polite.text ? (
                    <span key={live.polite.seq}>{live.polite.text}</span>
                ) : null}
            </div>
            <div
                className="sr-only"
                id="gameAlertAnnouncer"
                aria-live="assertive"
                aria-atomic="true"
                data-announcer="assertive"
            >
                {live.assertive.text ? (
                    <span key={live.assertive.seq}>{live.assertive.text}</span>
                ) : null}
            </div>
            <div className="game-subbar">
                <div className="subbar-left">
                    <span className="quest-tag" id="gameQuestName">
                        {questName}
                    </span>
                    <span className="subbar-turn" id="gameTurnText">
                        {turnText}
                    </span>
                </div>
                <ol className="phase-track" id="phaseTrack" aria-label={t('gamePhaseTrackAria')}>
                    {phaseOrder.map((step, idx) => {
                        const isActive = activePhase === step;
                        const isDone = idx < doneCount;
                        return (
                            <li
                                key={step}
                                data-phase={step}
                                className={`${isActive ? 'active' : ''}${isDone ? ' done' : ''}`.trim()}
                                aria-current={isActive ? 'step' : undefined}
                            >
                                <span>{step === 'roll' ? 1 : step === 'move' ? 2 : 3}</span>
                                {step === 'roll'
                                    ? t('phaseRoll')
                                    : step === 'move'
                                      ? t('phaseMove')
                                      : t('phaseResolve')}
                            </li>
                        );
                    })}
                </ol>
                <button
                    className="btn btn-secondary btn-sm game-help-btn"
                    id="gameHelpBtn"
                    type="button"
                    data-action="help"
                    aria-haspopup="dialog"
                    aria-label={t('helpButton')}
                    onClick={() => setHelpOpen(true)}
                >
                    <Icon name="info" />
                    <span className="help-label">{t('helpButton')}</span>
                </button>
            </div>
            {showCoach ? <CoachMarks onDismiss={dismissCoach} /> : null}
            <div className="table-layout">
                <section className="seat-rail" aria-label={t('gamePlayersAtTableAria')}>
                    <div className="rail-label">{t('gameAtTable')}</div>
                    <div id="seatList" tabIndex={0}>
                        <PlayerDashboard data={data} language={language as LanguageCode} />
                    </div>
                    <div className="rail-note">{t('gameRailNote')}</div>
                </section>

                <section className="board-stage">
                    <div className="mobile-caption" />
                    <GameBoard
                        data={data}
                        language={language as LanguageCode}
                        hop={hop}
                        tumblingDice={tumblingDice}
                        onRoll={rollDice}
                    />
                </section>

                <div className="card-rail" id="cardRail" ref={cardRailRef}>
                    <ActionPanel
                        data={data}
                        language={language as LanguageCode}
                        onChoose={chooseOption}
                        onContinue={continueCard}
                        onPlayAgain={playAgain}
                        onBackToShelf={backToShelf}
                        onRequestPregen={handleRequestPregen}
                        onRequestDynamic={handleRequestDynamic}
                        onCancelGeneration={handleCancelGeneration}
                        hasPregen={hasPregen}
                    />
                </div>
            </div>
            <HelpDialog open={helpOpen} data={data} onClose={() => setHelpOpen(false)} />
        </section>
    );
};

export default GamePage;
