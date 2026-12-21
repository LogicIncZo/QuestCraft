import React, { useEffect, useRef } from 'react';
import type { TableGameData } from '../types';
import { Icon } from './Icon';
import { useTranslation } from '../services/i18n';
import { useModalFocus } from './useModalFocus';

interface HelpDialogProps {
    open: boolean;
    data: TableGameData;
    onClose: () => void;
}

const contextKeyFor = (data: TableGameData): string => {
    if (data.phase === 'over') return 'helpContextOver';
    if (data.card?.kind === 'jail') return 'helpContextJail';
    if (data.card?.stage === 'source') return 'helpContextSource';
    if (data.card?.stage === 'choice') return 'helpContextChoice';
    if (data.card?.stage === 'outcome') return 'helpContextOutcome';
    if (data.phase === 'moving') return 'helpContextMove';
    return 'helpContextRoll';
};

const HelpDialog: React.FC<HelpDialogProps> = ({ open, data, onClose }) => {
    const { t } = useTranslation();
    const panelRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    useModalFocus(open, panelRef, closeRef);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            className="modal-backdrop"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                ref={panelRef}
                className="paper modal help-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="help-dialog-title"
                tabIndex={-1}
            >
                <div className="paper-band accent-felt" />
                <div className="modal-body">
                    <div className="modal-head">
                        <div>
                            <p className="kicker">{t('helpKicker')}</p>
                            <h2 id="help-dialog-title">{t('helpDialogTitle')}</h2>
                        </div>
                        <button
                            ref={closeRef}
                            className="icon-btn"
                            type="button"
                            aria-label={t('helpClose')}
                            onClick={onClose}
                        >
                            <Icon name="close" />
                        </button>
                    </div>

                    <section className="help-context" aria-labelledby="help-context-title">
                        <h3 id="help-context-title">{t('helpContextLabel')}</h3>
                        <p>{t(contextKeyFor(data))}</p>
                    </section>

                    <div className="help-sections">
                        <section>
                            <h3>{t('helpDiceTitle')}</h3>
                            <p>{t('helpDiceBody')}</p>
                        </section>
                        <section>
                            <h3>{t('helpResourcesTitle')}</h3>
                            <p>{t('helpResourcesBody')}</p>
                        </section>
                        <section>
                            <h3>{t('helpJailTitle')}</h3>
                            <p>{t('helpJailBody')}</p>
                        </section>
                        <section>
                            <h3>{t('helpScenariosTitle')}</h3>
                            <p>{t('helpScenariosBody')}</p>
                        </section>
                    </div>

                    <section className="help-phases" aria-labelledby="help-phases-title">
                        <h3 id="help-phases-title">{t('helpPhasesTitle')}</h3>
                        <ol className="help-phase-list">
                            <li>
                                <strong>{t('helpPhaseRollTitle')}</strong>
                                <span>{t('helpPhaseRollBody')}</span>
                            </li>
                            <li>
                                <strong>{t('helpPhaseMoveTitle')}</strong>
                                <span>{t('helpPhaseMoveBody')}</span>
                            </li>
                            <li>
                                <strong>{t('helpPhaseResolveTitle')}</strong>
                                <span>{t('helpPhaseResolveBody')}</span>
                            </li>
                            <li>
                                <strong>{t('helpPhasePassTitle')}</strong>
                                <span>{t('helpPhasePassBody')}</span>
                            </li>
                        </ol>
                    </section>

                    <div className="modal-actions">
                        <button
                            className="btn btn-primary btn-sm"
                            type="button"
                            onClick={onClose}
                        >
                            {t('close')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default HelpDialog;
