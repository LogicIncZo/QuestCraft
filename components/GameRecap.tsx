import React from 'react';
import type { LanguageCode, QuestConfig, TableDelta, TableTurnRecord } from '../types';
import { summarizeTurnHistory } from '../utils/tableGame';
import { debriefPromptsFor, resourceDisplayName } from '../utils/questView';
import { getLocalizedString } from '../utils/localization';
import { useTranslation } from '../services/i18n';
import SessionReportActions from './SessionReportActions';
import type { SessionReportInput } from '../services/sessionReportService';

export const DEBRIEF_PROMPT_KEYS = [
    'recapPromptChoice',
    'recapPromptTradeoff',
    'recapPromptRealWorld',
] as const;

interface GameRecapProps {
    turns: number;
    history?: TableTurnRecord[];
    winnerName?: string;
    questName: string;
    category: string;
    language: LanguageCode;
    questConfig?: QuestConfig;
    /** Show only the most recent N moments (e.g. in the compact history list). */
    limit?: number;
    /** When provided, renders export/print actions and a print-friendly report. */
    report?: SessionReportInput;
}

const signed = (value: number): string =>
    `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}`;

const GameRecap: React.FC<GameRecapProps> = ({
    turns,
    history,
    winnerName,
    questName,
    category,
    language,
    questConfig,
    limit,
    report,
}) => {
    const { t } = useTranslation();
    const { moments, largestGain, largestLoss } = summarizeTurnHistory(history);
    const questPrompts = questConfig ? debriefPromptsFor(questConfig, language) : [];
    const debriefPrompts = questPrompts.length
        ? questPrompts
        : DEBRIEF_PROMPT_KEYS.map((key) =>
              t(key, {
                  quest: questName,
                  category: category || questName,
              })
          );
    const shown = limit && moments.length > limit ? moments.slice(-limit) : moments;
    const hiddenCount = moments.length - shown.length;
    const resourceName = (key: string) =>
        questConfig ? resourceDisplayName(questConfig, key, language) : key;
    const spaceName = (record: TableTurnRecord): string => {
        if (questConfig && record.locIndex != null) {
            const loc = questConfig.board.locations[record.locIndex];
            if (loc) return getLocalizedString(loc.name, language);
        }
        return record.space || '';
    };
    const deltaChip = (delta: TableDelta, index: number) => {
        const value = Number(delta.value) || 0;
        const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
        return (
            <span className={`delta ${cls}`} key={`${delta.name}-${index}`}>
                {resourceName(delta.name)} {signed(value)}
            </span>
        );
    };

    return (
        <section className="game-recap" aria-label={t('recapAria')}>
            <div className="recap-head">
                <h3>{t('recapTitle')}</h3>
                {winnerName ? (
                    <span className="recap-winner">
                        {t('recapWinner', { winner: winnerName })}
                    </span>
                ) : null}
            </div>
            <dl className="recap-stats">
                <div>
                    <dt>{t('recapTurnsLabel')}</dt>
                    <dd>{turns}</dd>
                </div>
                <div>
                    <dt>{t('recapMomentsLabel')}</dt>
                    <dd>{moments.length}</dd>
                </div>
            </dl>

            {shown.length ? (
                <div className="recap-block">
                    <h4>{t('recapTimelineTitle')}</h4>
                    {hiddenCount > 0 ? (
                        <p className="recap-more">
                            {t('recapEarlierMoments', { count: hiddenCount })}
                        </p>
                    ) : null}
                    <ol className="recap-timeline" aria-label={t('recapTimelineAria')}>
                        {shown.map((entry, index) => (
                            <li key={`${entry.turn}-${entry.playerId}-${index}`}>
                                <span className="recap-turn">
                                    {t('recapTurnLabel', { turn: entry.turn })}
                                </span>
                                <div className="recap-moment-body">
                                    <div className="recap-moment-head">
                                        <strong>{entry.playerName}</strong>
                                        {spaceName(entry) ? (
                                            <span className="recap-space">{spaceName(entry)}</span>
                                        ) : null}
                                    </div>
                                    <span className="recap-decision">
                                        {entry.choice
                                            ? t('recapChoiceLabel', { choice: entry.choice })
                                            : entry.title}
                                    </span>
                                    {entry.deltas.length ? (
                                        <div className="recap-deltas">
                                            {entry.deltas.map(deltaChip)}
                                        </div>
                                    ) : null}
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            ) : (
                <p className="recap-empty">{t('recapEmpty')}</p>
            )}

            {largestGain || largestLoss ? (
                <div className="recap-block recap-highlights">
                    <h4>{t('recapHighlightsTitle')}</h4>
                    <ul>
                        {largestGain ? (
                            <li>
                                {t('recapLargestGain', {
                                    player: largestGain.record.playerName,
                                    resource: resourceName(largestGain.delta.name),
                                    value: Math.abs(largestGain.delta.value),
                                })}
                            </li>
                        ) : null}
                        {largestLoss ? (
                            <li>
                                {t('recapLargestLoss', {
                                    player: largestLoss.record.playerName,
                                    resource: resourceName(largestLoss.delta.name),
                                    value: Math.abs(largestLoss.delta.value),
                                })}
                            </li>
                        ) : null}
                    </ul>
                </div>
            ) : null}

            <div className="recap-block recap-prompts">
                <h4>{t('recapPromptsTitle')}</h4>
                <ul>
                    {debriefPrompts.map((prompt, index) => (
                        <li key={`${index}-${prompt}`}>{prompt}</li>
                    ))}
                </ul>
            </div>

            {report ? <SessionReportActions input={report} /> : null}
        </section>
    );
};

export default GameRecap;
