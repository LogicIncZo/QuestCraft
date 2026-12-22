import React, { useEffect, useMemo, useState } from 'react';
import type { LanguageCode, QuestConfig } from '../types';
import { useTranslation } from '../services/i18n';
import { buildQuestView } from '../utils/questView';
import { formatNumber, initials, PLAYER_COLORS, PLAYER_SHAPES } from '../utils/table';
import { Icon } from './Icon';
import type { PlayerConfig } from '../utils/tableGame';
import {
    DEFAULT_SEAT_NAMES,
    type SetupMode,
    type TablePreset,
    type TableSetup,
    tablePresetService,
} from '../services/tablePresetService';

interface SetupScreenProps {
    quest: QuestConfig;
    questKey: string;
    onBack: () => void;
    onStart: (configs: PlayerConfig[]) => void;
    onOpenInfo: (section: 'Rules' | 'About') => void;
}

const defaultSetup = (): TableSetup => ({
    mode: 'multi',
    count: 3,
    names: [...DEFAULT_SEAT_NAMES],
});

const loadSetupFor = (key: string): TableSetup =>
    tablePresetService.getLastSetup(key) || defaultSetup();

const SetupScreen: React.FC<SetupScreenProps> = ({
    quest,
    questKey,
    onBack,
    onStart,
    onOpenInfo,
}) => {
    const { language, t } = useTranslation();
    const view = useMemo(
        () => buildQuestView(quest, language as LanguageCode, questKey),
        [quest, language, questKey]
    );
    const initialSetup = loadSetupFor(questKey);
    const [mode, setMode] = useState<SetupMode>(initialSetup.mode);
    const [count, setCount] = useState<2 | 3 | 4>(initialSetup.count);
    const [names, setNames] = useState<string[]>(initialSetup.names);
    const [presets, setPresets] = useState<TablePreset[]>(() =>
        tablePresetService.listPresets()
    );
    const [presetName, setPresetName] = useState('');
    const [presetNotice, setPresetNotice] = useState('');

    useEffect(() => {
        const saved = loadSetupFor(questKey);
        setMode(saved.mode);
        setCount(saved.count);
        setNames(saved.names);
        setPresets(tablePresetService.listPresets());
        setPresetName('');
        setPresetNotice('');
    }, [questKey]);

    const single = mode === 'single';
    const visibleCount = single ? 2 : count;

    const handleMode = (next: SetupMode) => {
        // Keep the multiplayer count and seat names intact; single-player
        // display overrides seat 2 with Ada (AI) without mutating state.
        setMode(next);
    };

    const handleNameChange = (index: number, value: string) => {
        setNames((prev) => {
            const next = [...prev];
            next[index] = value;
            return next;
        });
    };

    const handleResetSetup = () => {
        const defaults = defaultSetup();
        setMode(defaults.mode);
        setCount(defaults.count);
        setNames(defaults.names);
        tablePresetService.clearLastSetup(questKey);
        setPresetNotice(t('setupResetDone'));
    };

    const handleSavePreset = () => {
        const trimmed = presetName.trim();
        if (!trimmed) {
            setPresetNotice(t('setupPresetNameRequired'));
            return;
        }
        const saved = tablePresetService.savePreset({ name: trimmed, mode, count, names });
        if (!saved) {
            setPresetNotice(t('setupPresetSaveFailed'));
            return;
        }
        setPresets(tablePresetService.listPresets());
        setPresetName('');
        setPresetNotice(t('setupPresetSaved', { name: saved.name }));
    };

    const handleApplyPreset = (preset: TablePreset) => {
        setMode(preset.mode);
        setCount(preset.count);
        setNames([...preset.names]);
        setPresetNotice(t('setupPresetApplied', { name: preset.name }));
    };

    const handleDeletePreset = (preset: TablePreset) => {
        if (!tablePresetService.removePreset(preset.id)) {
            setPresetNotice(t('setupPresetSaveFailed'));
            return;
        }
        setPresets(tablePresetService.listPresets());
        setPresetNotice(t('setupPresetDeleted', { name: preset.name }));
    };

    const handleStart = () => {
        tablePresetService.saveLastSetup(questKey, { mode, count, names });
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
        <section className="screen active" id="screen-setup" aria-labelledby="setup-title">
            <div className="setup">
                <button className="back-link" type="button" onClick={onBack}>
                    <Icon name="back" />
                    {t('setupBackToShelf')}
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
                            <p className="kicker">{t('setupBriefKicker')}</p>
                            <h1 id="setup-title">{view.name}</h1>
                            <p className="brief-lede">{view.description}</p>
                            <div className="brief-meta">
                                {t('setupBriefMeta', {
                                    spaces: view.locations.length,
                                    resources: view.resources.length,
                                })}
                            </div>
                            <hr className="rule" />
                            <h2 className="section-title">{t('setupTrackTitle')}</h2>
                            <div className="resource-list">
                                {view.resources.map((resource) => (
                                    <div className="resource-item" key={resource.key}>
                                        <span className="resource-icon">
                                            <Icon name={resource.iconName} />
                                        </span>
                                        <div>
                                            <strong>{resource.name}</strong>
                                            <span>
                                                {t('setupStartsAt', {
                                                    value: formatNumber(resource.initial),
                                                })}
                                                {resource.raw.maximumValue != null
                                                    ? ` ${t('setupRange', {
                                                          min: formatNumber(resource.min),
                                                          max: formatNumber(resource.max),
                                                      })}`
                                                    : ''}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <hr className="rule" />
                            <h2 className="section-title">{t('setupTurnTitle')}</h2>
                            <ol className="turn-steps">
                                <li>
                                    <span className="step-no">1</span>
                                    <div>
                                        <strong>{t('setupStep1Title')}</strong>
                                        <p>{t('setupStep1Body')}</p>
                                    </div>
                                </li>
                                <li>
                                    <span className="step-no">2</span>
                                    <div>
                                        <strong>{t('setupStep2Title')}</strong>
                                        <p>{t('setupStep2Body')}</p>
                                    </div>
                                </li>
                                <li>
                                    <span className="step-no">3</span>
                                    <div>
                                        <strong>{t('setupStep3Title')}</strong>
                                        <p>{t('setupStep3Body')}</p>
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
                                    {t('setupRulesLink')}
                                </button>
                                <button
                                    className="text-link"
                                    type="button"
                                    onClick={() => onOpenInfo('About')}
                                >
                                    {t('setupAboutQuestLink')}
                                </button>
                            </div>
                        </div>
                    </article>

                    <section className="paper setup-panel" aria-labelledby="setup-panel-title">
                        <div className="paper-band accent-felt" />
                        <div className="setup-body">
                            <p className="kicker">{t('setupPanelKicker')}</p>
                            <h2 id="setup-panel-title">{t('setupWhoPlaying')}</h2>
                            <p className="setup-sub">{t('setupSub')}</p>

                            <div className="field">
                                <span className="field-label" id="mode-label">
                                    {t('setupGameMode')}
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
                                        {t('setupMultiplayer')}
                                    </button>
                                    <button
                                        className={`segment${mode === 'single' ? ' active' : ''}`}
                                        type="button"
                                        aria-pressed={mode === 'single'}
                                        onClick={() => handleMode('single')}
                                    >
                                        {t('setupSinglePlayer')}
                                    </button>
                                </div>
                            </div>

                            <div className="field" hidden={single}>
                                <span className="field-label" id="count-label">
                                    {t('setupPlayersLabel')}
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
                                            onClick={() => setCount(value as 2 | 3 | 4)}
                                        >
                                            {value}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="field">
                                <div className="field-head">
                                    <span className="field-label">
                                        {t('setupPlayerNames')}
                                    </span>
                                    <button
                                        className="text-link setup-reset-link"
                                        id="resetSetupBtn"
                                        type="button"
                                        onClick={handleResetSetup}
                                    >
                                        {t('setupResetSetup')}
                                    </button>
                                </div>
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
                                                    aria-label={t('setupSeatAria', {
                                                        number: index + 1,
                                                    })}
                                                    onChange={(event) =>
                                                        handleNameChange(index, event.target.value)
                                                    }
                                                />
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="field setup-presets">
                                <span className="field-label">{t('setupPresetsLabel')}</span>
                                <div className="preset-form">
                                    <input
                                        className="name-input"
                                        id="presetNameInput"
                                        type="text"
                                        maxLength={40}
                                        placeholder={t('setupPresetNamePlaceholder')}
                                        aria-label={t('setupPresetNameAria')}
                                        value={presetName}
                                        onChange={(event) => setPresetName(event.target.value)}
                                    />
                                    <button
                                        className="btn btn-secondary btn-sm"
                                        id="savePresetBtn"
                                        type="button"
                                        onClick={handleSavePreset}
                                    >
                                        {t('setupSavePreset')}
                                    </button>
                                </div>
                                {presets.length ? (
                                    <ul
                                        className="preset-list"
                                        aria-label={t('setupSavedPresetsAria')}
                                    >
                                        {presets.map((preset) => (
                                            <li className="preset-row" key={preset.id}>
                                                <span className="preset-meta">
                                                    <strong>{preset.name}</strong>
                                                    <span>
                                                        {t('setupPresetMeta', {
                                                            count:
                                                                preset.mode === 'single'
                                                                    ? 2
                                                                    : preset.count,
                                                            mode:
                                                                preset.mode === 'single'
                                                                    ? t('setupPresetModeSingle')
                                                                    : t('setupPresetModeMulti'),
                                                        })}
                                                    </span>
                                                </span>
                                                <span className="preset-actions">
                                                    <button
                                                        className="btn btn-secondary btn-sm"
                                                        type="button"
                                                        data-action="apply-preset"
                                                        aria-label={t('setupApplyPresetAria', {
                                                            name: preset.name,
                                                        })}
                                                        onClick={() => handleApplyPreset(preset)}
                                                    >
                                                        {t('setupApplyPreset')}
                                                    </button>
                                                    <button
                                                        className="btn btn-paper btn-sm"
                                                        type="button"
                                                        data-action="delete-preset"
                                                        aria-label={t('setupDeletePresetAria', {
                                                            name: preset.name,
                                                        })}
                                                        onClick={() => handleDeletePreset(preset)}
                                                    >
                                                        {t('setupDeletePreset')}
                                                    </button>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="tiny preset-empty">{t('setupNoPresets')}</p>
                                )}
                                {presetNotice ? (
                                    <p className="tiny preset-notice" role="status">
                                        {presetNotice}
                                    </p>
                                ) : null}
                            </div>

                            <button
                                className="btn btn-primary btn-wide"
                                id="startGameBtn"
                                type="button"
                                onClick={handleStart}
                            >
                                {t('setupStartGame')}
                                <Icon name="arrow" />
                            </button>
                            <p className="save-note">{t('setupSaveNote')}</p>
                        </div>
                    </section>
                </div>
            </div>
        </section>
    );
};

export default SetupScreen;
