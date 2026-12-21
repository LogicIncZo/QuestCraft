import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { useTranslation } from '../services/i18n';
import {
    buildSessionReport,
    exportSessionReportCsv,
    exportSessionReportMarkdown,
    printSessionReport,
    type SessionReportInput,
} from '../services/sessionReportService';

interface SessionReportActionsProps {
    input: SessionReportInput;
    compact?: boolean;
}

const SessionReportActions: React.FC<SessionReportActionsProps> = ({ input, compact }) => {
    const { t, language } = useTranslation();
    const [printing, setPrinting] = useState(false);
    const reportInput = useMemo<SessionReportInput>(
        () => ({ ...input, language }),
        [input, language]
    );
    const report = useMemo(() => buildSessionReport(reportInput), [reportInput]);
    const sizeClass = compact ? ' btn-sm' : '';

    useEffect(() => {
        if (!printing) return;
        printSessionReport();
        setPrinting(false);
    }, [printing]);

    const printable =
        printing && typeof document !== 'undefined'
            ? createPortal(
                  <article
                      className="session-report-print"
                      data-session-report="print"
                      aria-hidden="true"
                  >
                      <h1>
                          {t('reportTitle')}: {report.questName}
                      </h1>
                      <dl className="session-report-print-meta">
                          <div>
                              <dt>{t('reportQuestLabel')}</dt>
                              <dd>{report.questName}</dd>
                          </div>
                          <div>
                              <dt>{t('reportDateLabel')}</dt>
                              <dd>{report.date}</dd>
                          </div>
                          <div>
                              <dt>{t('reportPlayersLabel')}</dt>
                              <dd>{report.players}</dd>
                          </div>
                          <div>
                              <dt>{t('reportWinnerLabel')}</dt>
                              <dd>{report.winner}</dd>
                          </div>
                          <div>
                              <dt>{t('reportTurnsLabel')}</dt>
                              <dd>{report.turnsText}</dd>
                          </div>
                      </dl>

                      <h2>{t('reportDecisionsTitle')}</h2>
                      {report.decisions.length ? (
                          <ol className="session-report-print-decisions">
                              {report.decisions.map((entry, index) => (
                                  <li key={`${entry.turn}-${entry.player}-${index}`}>
                                      <strong>
                                          {t('reportTurnHeading', {
                                              turn: entry.turnText,
                                              player: entry.player,
                                          })}
                                          {entry.space ? ` (${entry.space})` : ''}
                                      </strong>
                                      <div>
                                          {entry.decision
                                              ? t('reportChoiceLabel', { choice: entry.decision })
                                              : ''}
                                      </div>
                                      {entry.outcome ? (
                                          <div>
                                              {t('reportOutcomeLabel', { outcome: entry.outcome })}
                                          </div>
                                      ) : null}
                                      <div>
                                          {t('reportResourceChangesLabel', {
                                              changes: entry.changes,
                                          })}
                                      </div>
                                  </li>
                              ))}
                          </ol>
                      ) : (
                          <p>{t('reportNoHistory')}</p>
                      )}

                      {report.highlights.length ? (
                          <>
                              <h2>{t('reportHighlightsTitle')}</h2>
                              <ul>
                                  {report.highlights.map((highlight, index) => (
                                      <li key={`${index}-${highlight}`}>{highlight}</li>
                                  ))}
                              </ul>
                          </>
                      ) : null}

                      <h2>{t('reportPromptsTitle')}</h2>
                      <ul>
                          {report.prompts.map((prompt, index) => (
                              <li key={`${index}-${prompt}`}>{prompt}</li>
                          ))}
                      </ul>
                      <p className="session-report-print-footer">{t('reportGeneratedLocally')}</p>
                  </article>,
                  document.body
              )
            : null;

    return (
        <>
            <div
                className={`session-report-actions${compact ? ' compact' : ''}`}
                role="group"
                aria-label={t('reportActionsAria')}
            >
                <button
                    className={`btn btn-secondary${sizeClass}`}
                    type="button"
                    data-action="export-markdown"
                    onClick={() => exportSessionReportMarkdown(reportInput)}
                >
                    <Icon name="receipt" />
                    {t('reportExportMarkdown')}
                </button>
                <button
                    className={`btn btn-secondary${sizeClass}`}
                    type="button"
                    data-action="export-csv"
                    onClick={() => exportSessionReportCsv(reportInput)}
                >
                    <Icon name="audit" />
                    {t('reportExportCsv')}
                </button>
                <button
                    className={`btn btn-paper${sizeClass}`}
                    type="button"
                    data-action="print-recap"
                    onClick={() => setPrinting(true)}
                >
                    {t('reportPrint')}
                </button>
            </div>
            {printable}
        </>
    );
};

export default SessionReportActions;
