import React, { useEffect, useMemo, useState } from 'react';
import type { LanguageCode, QuestConfig } from '../types';
import { useTranslation } from '../services/i18n';
import { buildQuestView } from '../utils/questView';
import { formatNumber, initials, PLAYER_COLORS, PLAYER_SHAPES } from '../utils/table';
import { Icon } from './Icon';
import type { PlayerConfig } from '../utils/tableGame';

interface SetupScreenProps {
    quest: QuestConfig;
    questKey: string;
    onBack: () => void;
    onStart: (configs: PlayerConfig[]) => void;
    onOpenInfo: (section: 'Rules' | 'About') => void;
}

type SetupMode = 'multi' | 'single';

const SetupScreen: React.FC<SetupScreenProps> = ({
    quest,
    questKey,
    onBack,
    onStart,
    onOpenInfo,
}) => {
    const { language } = useTranslation();
    const view = useMemo(
        () => buildQuestView(quest, language as LanguageCode, questKey),
        [quest, language, questKey]
    );
    const [mode, setMode] = useState<SetupMode>('multi');
    const [count, setCount] = useState(3);
    const [names, setNames] = useState(['Player 1', 'Player 2', 'Player 3', 'Player 4']);

    useEffect(() => {
        setMode('multi');
        setCount(3);
        setNames(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
    }, [questKey]);

    const single = mode === 'single';
    const visibleCount = single ? 2 : count;

    const handleMode = (next: SetupMode) => {
        setMode(next);
        if (next === 'single') {
            setCount(2);
            setNames((prev) => {
                const nextNames = [...prev];
                nextNames[1] = 'Ada (AI)';
                return nextNames;
            });
        } else {
            setNames((prev) => {
                if (prev[1] === 'Ada (AI)') {
                    const nextNames = [...prev];
                    nextNames[1] = 'Player 2';
                    return nextNames;
                }
                return prev;
            });
        }
    };

    const handleNameChange = (index: number, value: string) => {
        setNames((prev) => {
            const next = [...prev];
            next[index] = value;
            return next;
        });
    };

    const handleStart = () => {
        const configs: PlayerConfig[] = [];
        for (let i = 0; i < visibleCount; i += 1) {
            const fallback = single && i === 1 ? 'Ada (AI)' : `Player ${i + 1}`;
            const raw = single && i === 1 ? 'Ada (AI)' : names[i];
            configs.push({
                name: (raw || '').trim() || fallback,
                isAI: single && i === 1,
            });
        }
        onStart(configs);
    };

    return (
        <div className="screen active" id="screen-setup" aria-labelledby="setup-title">
            <div className="setup">
                <button className="back-link" type="button" onClick={onBack}>
                    <Icon name="back" />
                    Quest shelf
                </button>
                <div className="setup-grid">
                    <article className="paper brief-sheet">
                        <div
                            className="paper-band accent-brass"
                            style={{
                                background: `linear-gradient(90deg, #a67a20, ${view.accent} 55%, #a67a20)`,
                            }}
                        />
                        <div className="brief-body">
                            <p className="kicker">Quest brief</p>
                            <h1 id="setup-title">{view.name}</h1>
                            <p className="brief-lede">{view.description}</p>
                            <div className="brief-meta">
                                {view.locations.length} spaces · 2–4 players ·{' '}
                                {view.resources.length} resources · about 25–35 min
                            </div>
                            <hr className="rule" />
                            <h2 className="section-title">What you'll track</h2>
                            <div className="resource-list">
                                {view.resources.map((resource) => (
                                    <div className="resource-item" key={resource.key}>
                                        <span className="resource-icon">
                                            <Icon name={resource.iconName} />
                                        </span>
                                        <div>
                                            <strong>{resource.name}</strong>
                                            <span>
                                                Starts at {formatNumber(resource.initial)}
                                                {resource.raw.maximumValue != null
                                                    ? ` · range ${formatNumber(
                                                          resource.min
                                                      )}–${formatNumber(resource.max)}`
                                                    : ''}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <hr className="rule" />
                            <h2 className="section-title">How a turn works</h2>
                            <ol className="turn-steps">
                                <li>
                                    <span className="step-no">1</span>
                                    <div>
                                        <strong>Roll and move</strong>
                                        <p>Roll two dice and move around the board in order.</p>
                                    </div>
                                </li>
                                <li>
                                    <span className="step-no">2</span>
                                    <div>
                                        <strong>Resolve the space</strong>
                                        <p>
                                            Read a story scenario, or ask the AI for a fresh
                                            event.
                                        </p>
                                    </div>
                                </li>
                                <li>
                                    <span className="step-no">3</span>
                                    <div>
                                        <strong>Apply the outcome</strong>
                                        <p>
                                            Your choice shifts your resources, then the dice pass
                                            on.
                                        </p>
                                    </div>
                                </li>
                            </ol>
                            <hr className="rule" />
                            <div className="brief-links">
                                <button
                                    className="text-link"
                                    type="button"
                                    onClick={() => onOpenInfo('Rules')}
                                >
                                    Rules
                                </button>
                                <button
                                    className="text-link"
                                    type="button"
                                    onClick={() => onOpenInfo('About')}
                                >
                                    About this quest
                                </button>
                            </div>
                        </div>
                    </article>

                    <section className="paper setup-panel" aria-labelledby="setup-panel-title">
                        <div className="paper-band accent-felt" />
                        <div className="setup-body">
                            <p className="kicker">Table setup</p>
                            <h2 id="setup-panel-title">Who's playing?</h2>
                            <p className="setup-sub">
                                Pick a mode and name your seats. You can start playing in one
                                click.
                            </p>

                            <div className="field">
                                <span className="field-label" id="mode-label">
                                    Game mode
                                </span>
                                <div
                                    className="segmented"
                                    role="group"
                                    aria-labelledby="mode-label"
                                >
                                    <button
                                        className={`segment${mode === 'multi' ? ' active' : ''}`}
                                        type="button"
                                        aria-pressed={mode === 'multi'}
                                        onClick={() => handleMode('multi')}
                                    >
                                        Multiplayer
                                    </button>
                                    <button
                                        className={`segment${mode === 'single' ? ' active' : ''}`}
                                        type="button"
                                        aria-pressed={mode === 'single'}
                                        onClick={() => handleMode('single')}
                                    >
                                        Single player vs AI
                                    </button>
                                </div>
                            </div>

                            <div className="field" hidden={single}>
                                <span className="field-label" id="count-label">
                                    Players
                                </span>
                                <div
                                    className="segmented segmented-short"
                                    role="group"
                                    aria-labelledby="count-label"
                                >
                                    {[2, 3, 4].map((value) => (
                                        <button
                                            key={value}
                                            className={`segment${count === value ? ' active' : ''}`}
                                            type="button"
                                            aria-pressed={count === value}
                                            disabled={single}
                                            onClick={() => setCount(value)}
                                        >
                                            {value}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="field">
                                <span className="field-label">Player names</span>
                                <div className="name-list">
                                    {Array.from({ length: visibleCount }).map((_, index) => {
                                        const value =
                                            single && index === 1
                                                ? 'Ada (AI)'
                                                : names[index] ?? `Player ${index + 1}`;
                                        const color =
                                            PLAYER_COLORS[index % PLAYER_COLORS.length];
                                        const shape =
                                            PLAYER_SHAPES[index % PLAYER_SHAPES.length];
                                        return (
                                            <label className="name-row" key={index}>
                                                <span
                                                    className="name-token"
                                                    data-shape={shape}
                                                    style={{ ['--pc' as any]: color }}
                                                    aria-hidden="true"
                                                >
                                                    {initials(value || `Player ${index + 1}`)}
                                                </span>
                                                <input
                                                    className="name-input"
                                                    type="text"
                                                    maxLength={24}
                                                    value={value}
                                                    disabled={single && index === 1}
                                                    aria-label={`Seat ${index + 1} name`}
                                                    onChange={(event) =>
                                                        handleNameChange(index, event.target.value)
                                                    }
                                                />
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <button
                                className="btn btn-primary btn-wide"
                                id="startGameBtn"
                                type="button"
                                onClick={handleStart}
                            >
                                Start game
                                <Icon name="arrow" />
                            </button>
                            <p className="save-note">
                                Progress saves automatically. Leave anytime and pick it up from the
                                shelf.
                            </p>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
};

export default SetupScreen;
