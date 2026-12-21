import React, { useEffect, useRef } from 'react';
import type { LanguageCode, QuestConfig } from '../types';
import { Icon } from './Icon';
import { buildQuestView, infoSectionFor } from '../utils/questView';
import { questKey } from '../utils/table';
import { useTranslation } from '../services/i18n';
import { useModalFocus } from './useModalFocus';

interface InfoDialogProps {
    quest: QuestConfig | null;
    section: 'Rules' | 'About';
    onClose: () => void;
}

const InfoDialog: React.FC<InfoDialogProps> = ({ quest, section, onClose }) => {
    const { language, t } = useTranslation();
    const closeRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);

    useModalFocus(Boolean(quest), panelRef, closeRef);

    useEffect(() => {
        if (!quest) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [quest, onClose]);

    if (!quest) return null;

    const view = buildQuestView(quest, language as LanguageCode, questKey(quest));
    const info = infoSectionFor(view, section);

    return (
        <div
            className="modal-backdrop"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                ref={panelRef}
                className="paper modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="info-dialog-title"
                tabIndex={-1}
            >
                <div className="paper-band accent-brass" />
                <div className="modal-body">
                    <div className="modal-head">
                        <div>
                            <p className="kicker">
                                {section === 'About'
                                    ? t('infoAboutQuest')
                                    : t('infoHowToPlay')}
                            </p>
                            <h2 id="info-dialog-title">
                                {view.name} · {info.title}
                            </h2>
                        </div>
                        <button
                            ref={closeRef}
                            className="icon-btn"
                            type="button"
                            aria-label={t('infoCloseDialog')}
                            onClick={onClose}
                        >
                            <Icon name="close" />
                        </button>
                    </div>
                    <div className="modal-story">
                        {info.paragraphs.map((paragraph, index) => (
                            <p key={index}>{paragraph}</p>
                        ))}
                    </div>
                    {section === 'About' && view.metadata.learningObjectives.length > 0 ? (
                        <section
                            className="preview-section preview-learning"
                            aria-labelledby="info-objectives-title"
                        >
                            <h3 id="info-objectives-title">{t('learningObjectivesTitle')}</h3>
                            <ul className="preview-learning-list">
                                {view.metadata.learningObjectives.map((objective, index) => (
                                    <li key={`${index}-${objective}`}>{objective}</li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                    {section === 'About' && view.metadata.debriefPrompts.length > 0 ? (
                        <section
                            className="preview-section preview-learning"
                            aria-labelledby="info-debrief-title"
                        >
                            <h3 id="info-debrief-title">{t('debriefPromptsTitle')}</h3>
                            <ul className="preview-learning-list">
                                {view.metadata.debriefPrompts.map((prompt, index) => (
                                    <li key={`${index}-${prompt}`}>{prompt}</li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                    <div className="modal-actions">
                        <button className="btn btn-primary btn-sm" type="button" onClick={onClose}>
                            {t('close')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InfoDialog;
