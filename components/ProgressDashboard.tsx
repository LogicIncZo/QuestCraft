import React, { useEffect, useState } from 'react';
import { useTranslation } from '../services/i18n';
import { useConfirmDialog } from './ConfirmDialog';
import { gameStateService } from '../services/gameStateService';
import { STATS_UPDATED_EVENT } from '../services/statsService';
import {
    formatProgressDate,
    formatProgressDuration,
    formatProgressNumber,
    loadProgressSummary,
    type ProgressSummary,
} from '../services/progressService';
import { getLocalizedString } from '../utils/localization';
import type { LanguageCode } from '../types';

interface ProgressDashboardProps {
    onToast?: (message: string) => void;
}

const ProgressDashboard: React.FC<ProgressDashboardProps> = ({ onToast }) => {
    const { t, language } = useTranslation();
    const confirm = useConfirmDialog();
    const [summary, setSummary] = useState<ProgressSummary>(() => loadProgressSummary());

    useEffect(() => {
        const refresh = () => setSummary(loadProgressSummary());
        window.addEventListener(STATS_UPDATED_EVENT, refresh);
        return () => window.removeEventListener(STATS_UPDATED_EVENT, refresh);
    }, []);

    const refresh = () => setSummary(loadProgressSummary());

    const handleClearHistory = async () => {
        const confirmed = await confirm({
            title: t('progressClearConfirmTitle'),
            message: t('progressClearConfirmMessage'),
            confirmLabel: t('progressClearButton'),
        });
        if (!confirmed) return;
        gameStateService.clearHistory();
        refresh();
        onToast?.(t('progressClearedToast'));
    };

    const duration = formatProgressDuration(summary.totalTimeSeconds, language as LanguageCode);
    const durationLabel = duration.hours
        ? t('progressDurationHours', {
              hours: formatProgressNumber(duration.hours, language as LanguageCode),
              minutes: formatProgressNumber(duration.minutes, language as LanguageCode),
          })
        : t('progressDurationMinutes', {
              minutes: formatProgressNumber(duration.totalMinutes, language as LanguageCode),
          });

    return (
        <section
            className="paper settings-card"
            id="settings-progress"
            aria-labelledby="settings-progress-title"
        >
            <div className="paper-band accent-felt" />
            <div className="settings-card-body">
                <div className="settings-card-head">
                    <div>
                        <h2 id="settings-progress-title">{t('progressTitle')}</h2>
                        <p className="settings-desc">{t('progressDesc')}</p>
                    </div>
                    {summary.totalGames > 0 ? (
                        <button
                            className="btn btn-secondary btn-sm"
                            type="button"
                            data-action="clear-history"
                            onClick={handleClearHistory}
                        >
                            {t('progressClearButton')}
                        </button>
                    ) : null}
                </div>

                {summary.totalGames === 0 ? (
                    <div className="progress-empty">
                        <strong>{t('progressEmptyTitle')}</strong>
                        <p className="tiny">{t('progressEmptyBody')}</p>
                    </div>
                ) : (
                    <>
                        <dl className="progress-summary">
                            <div>
                                <dt>{t('progressCompletedLabel')}</dt>
                                <dd>
                                    {formatProgressNumber(
                                        summary.totalGames,
                                        language as LanguageCode
                                    )}
                                </dd>
                            </div>
                            <div>
                                <dt>{t('progressTurnsLabel')}</dt>
                                <dd>
                                    {formatProgressNumber(
                                        summary.totalTurns,
                                        language as LanguageCode
                                    )}
                                </dd>
                            </div>
                            <div>
                                <dt>{t('progressAverageTurnsLabel')}</dt>
                                <dd>
                                    {formatProgressNumber(
                                        summary.averageTurns,
                                        language as LanguageCode
                                    )}
                                </dd>
                            </div>
                            <div>
                                <dt>{t('progressTimeLabel')}</dt>
                                <dd>{durationLabel}</dd>
                            </div>
                        </dl>

                        <div className="progress-section">
                            <h3>{t('progressByQuestTitle')}</h3>
                            <ul className="progress-quest-list">
                                {summary.quests.map((quest) => {
                                    const name =
                                        getLocalizedString(quest.questName, language as LanguageCode) ||
                                        quest.questKey;
                                    const date = formatProgressDate(
                                        quest.lastPlayedAt,
                                        language as LanguageCode
                                    );
                                    return (
                                        <li className="progress-quest-row" key={quest.questKey}>
                                            <div>
                                                <strong>{name}</strong>
                                                <span className="tiny">
                                                    {t('progressQuestMeta', {
                                                        plays: formatProgressNumber(
                                                            quest.plays,
                                                            language as LanguageCode
                                                        ),
                                                        average: formatProgressNumber(
                                                            quest.averageTurns,
                                                            language as LanguageCode
                                                        ),
                                                        turns: formatProgressNumber(
                                                            quest.totalTurns,
                                                            language as LanguageCode
                                                        ),
                                                    })}
                                                </span>
                                            </div>
                                            <div className="progress-quest-side">
                                                {quest.lastWinner ? (
                                                    <span className="tiny">
                                                        {t('progressQuestWinner', {
                                                            winner: quest.lastWinner,
                                                        })}
                                                    </span>
                                                ) : null}
                                                {date ? (
                                                    <span className="tiny">
                                                        {t('progressQuestLast', { date })}
                                                    </span>
                                                ) : null}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>

                        <div className="progress-section">
                            <h3>{t('progressRecentTitle')}</h3>
                            <ul className="progress-recent-list">
                                {summary.recent.slice(0, 5).map((game, index) => {
                                    const name =
                                        getLocalizedString(
                                            game.questName,
                                            language as LanguageCode
                                        ) ||
                                        game.questKey ||
                                        t('progressUnknownQuest');
                                    const date = formatProgressDate(game.completedAt, language as LanguageCode);
                                    const turns = formatProgressNumber(
                                        Number(game.turns) || 0,
                                        language as LanguageCode
                                    );
                                    return (
                                        <li key={`${game.id || 'game'}-${index}`}>
                                            <strong>{name}</strong>
                                            <span className="tiny">
                                                {game.winnerName
                                                    ? t('progressRecentMeta', {
                                                          winner: game.winnerName,
                                                          turns,
                                                          date,
                                                      })
                                                    : t('progressRecentUnknownWinner', {
                                                          turns,
                                                          date,
                                                      })}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </>
                )}
            </div>
        </section>
    );
};

export default ProgressDashboard;
