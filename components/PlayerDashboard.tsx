import React from 'react';
import type { LanguageCode, TableGameData } from '../types';
import { getLocalizedString } from '../utils/localization';
import { useTranslation } from '../services/i18n';
import {
    PLAYER_COLORS,
    PLAYER_SHAPES,
    barPct,
    deedColor,
    formatNumber,
    initials,
    resourceKey,
} from '../utils/table';

interface PlayerDashboardProps {
    data: TableGameData;
    language: LanguageCode;
}

const PlayerDashboard: React.FC<PlayerDashboardProps> = ({ data, language }) => {
    const { t } = useTranslation();
    const quest = data.questConfig;
    const resources = (quest.resources || []).map((resource) => ({
        resource,
        key: resourceKey(resource),
        name: getLocalizedString(resource.name, language),
    }));

    return (
        <>
            {data.players.map((player, index) => {
                const isCurrent =
                    index === data.current && data.phase !== 'over' && !player.out;
                const color = PLAYER_COLORS[index % PLAYER_COLORS.length];
                const shape = PLAYER_SHAPES[index % PLAYER_SHAPES.length];
                return (
                    <article
                        className={`seat${isCurrent ? ' current' : ''}${player.out ? ' out' : ''}${
                            index === data.current ? ' is-active-seat' : ''
                        }`}
                        key={index}
                        aria-label={
                            isCurrent
                                ? t('dashboardAriaCurrent', { player: player.name })
                                : player.out
                                  ? t('dashboardAriaOut', { player: player.name })
                                  : player.name
                        }
                    >
                        <div className="seat-head">
                            <span
                                className="token"
                                data-shape={shape}
                                style={{ ['--pc' as never]: color }}
                                aria-hidden="true"
                            >
                                {initials(player.name)}
                            </span>
                            <span className="seat-name">{player.name}</span>
                            {player.isAI && <span className="seat-ai">AI</span>}
                            {player.out ? (
                                <span className="seat-badge">{t('seatOut')}</span>
                            ) : player.inJail ? (
                                <span className="seat-badge">{t('seatJailed')}</span>
                            ) : isCurrent ? (
                                <span className="seat-badge">{t('seatTurn')}</span>
                            ) : null}
                        </div>
                        <div className="seat-res">
                            {resources.map(({ resource, key, name }) => {
                                const raw = player.resources[key];
                                const value = Number.isFinite(raw)
                                    ? raw
                                    : Number(resource.initialValue) || 0;
                                const dir =
                                    data.flash && data.flash.player === index
                                        ? data.flash.dirs[key]
                                        : undefined;
                                const flashClass =
                                    dir === 'up'
                                        ? ' flash-up'
                                        : dir === 'down'
                                          ? ' flash-down'
                                          : '';
                                return (
                                    <div className="seat-res-row" key={key}>
                                        <span className="seat-res-name">{name}</span>
                                        <span className={`seat-res-val${flashClass}`}>
                                            {formatNumber(value)}
                                        </span>
                                        <span className="seat-bar">
                                            <span
                                                style={{
                                                    ['--pct' as never]: `${barPct(value, resource)}%`,
                                                    ['--res' as never]: deedColor(resource.barColor),
                                                }}
                                            />
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </article>
                );
            })}
        </>
    );
};

export default PlayerDashboard;
