import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LanguageCode, QuestConfig } from '../types';
import { Icon } from './Icon';
import { buildQuestView, infoSectionFor } from '../utils/questView';
import { formatNumber } from '../utils/table';
import { useTranslation } from '../services/i18n';
import { useModalFocus } from './useModalFocus';

interface QuestPreviewDialogProps {
    quest: QuestConfig;
    questKey: string;
    onClose: () => void;
    onStart: (config: QuestConfig, key: string) => void;
}

const DIFFICULTY_KEYS = {
    introductory: 'difficultyIntroductory',
    intermediate: 'difficultyIntermediate',
    advanced: 'difficultyAdvanced',
} as const;

const QuestPreviewDialog: React.FC<QuestPreviewDialogProps> = ({
    quest,
    questKey,
    onClose,
    onStart,
}) => {
    const { language, t } = useTranslation();
    const [panel, setPanel] = useState<'summary' | 'Rules' | 'About'>('summary');
    const panelRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    useModalFocus(true, panelRef, closeRef);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const view = useMemo(
        () => buildQuestView(quest, language as LanguageCode, questKey),
        [quest, questKey, language]
    );
    const rulesInfo = useMemo(() => infoSectionFor(view, 'Rules'), [view]);
    const aboutInfo = useMemo(() => infoSectionFor(view, 'About'), [view]);
    const descriptionParagraphs = (view.description || '').split(/\n+/).filter(Boolean);
    const activeInfo = panel === 'Rules' ? rulesInfo : panel === 'About' ? aboutInfo : null;

    return (
        <div
            className="modal-backdrop"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                ref={panelRef}
                className="paper modal quest-preview-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="quest-preview-title"
                tabIndex={-1}
            >
                <div
                    className="paper-band"
                    style={{ background: view.accent }}
                />
                <div className="modal-body">
                    <div className="modal-head">
                        <div>
                            <p className="kicker">{t('previewKicker')}</p>
                            <h2 id="quest-preview-title">{view.name}</h2>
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

                    {activeInfo ? (
                        <div className="preview-panel">
                            <button
                                className="text-link"
                                type="button"
                                data-action="preview-back"
                                onClick={() => setPanel('summary')}
                            >
                                {t('previewBack')}
                            </button>
                            <h3>{activeInfo.title}</h3>
                            <div className="modal-story">
                                {activeInfo.paragraphs.map((paragraph, index) => (
                                    <p key={index}>{paragraph}</p>
                                ))}
                            </div>
                            {panel === 'About' &&
                            view.metadata.learningObjectives.length > 0 ? (
                                <section
                                    className="preview-section preview-learning"
                                    aria-labelledby="preview-objectives-title"
                                >
                                    <h3 id="preview-objectives-title">
                                        {t('learningObjectivesTitle')}
                                    </h3>
                                    <ul className="preview-learning-list">
                                        {view.metadata.learningObjectives.map(
                                            (objective, index) => (
                                                <li key={`${index}-${objective}`}>{objective}</li>
                                            )
                                        )}
                                    </ul>
                                </section>
                            ) : null}
                            {panel === 'About' && view.metadata.debriefPrompts.length > 0 ? (
                                <section
                                    className="preview-section preview-learning"
                                    aria-labelledby="preview-debrief-title"
                                >
                                    <h3 id="preview-debrief-title">{t('debriefPromptsTitle')}</h3>
                                    <ul className="preview-learning-list">
                                        {view.metadata.debriefPrompts.map((prompt, index) => (
                                            <li key={`${index}-${prompt}`}>{prompt}</li>
                                        ))}
                                    </ul>
                                </section>
                            ) : null}
                        </div>
                    ) : (
                        <>
                            <div className="preview-description modal-story">
                                {descriptionParagraphs.length ? (
                                    descriptionParagraphs.map((paragraph, index) => (
                                        <p key={index}>{paragraph}</p>
                                    ))
                                ) : (
                                    <p>{t('previewNoDescription')}</p>
                                )}
                            </div>

                            <dl className="preview-meta">
                                <div>
                                    <dt>{t('previewCategoryLabel')}</dt>
                                    <dd>{view.category}</dd>
                                </div>
                                <div>
                                    <dt>{t('previewDifficultyLabel')}</dt>
                                    <dd>{t(DIFFICULTY_KEYS[view.metadata.difficulty])}</dd>
                                </div>
                                <div>
                                    <dt>{t('previewPlayersLabel')}</dt>
                                    <dd>
                                        {t('previewPlayersValue', {
                                            min: view.metadata.minPlayers,
                                            max: view.metadata.maxPlayers,
                                        })}
                                    </dd>
                                </div>
                                <div>
                                    <dt>{t('previewDurationLabel')}</dt>
                                    <dd>
                                        {view.metadata.durationMinutes
                                            ? t('previewDurationValue', {
                                                  minutes: view.metadata.durationMinutes,
                                              })
                                            : t('previewDurationDefault')}
                                    </dd>
                                </div>
                                <div>
                                    <dt>{t('previewSpacesLabel')}</dt>
                                    <dd>{t('spacesCount', { count: view.locations.length })}</dd>
                                </div>
                                <div>
                                    <dt>{t('previewTagsLabel')}</dt>
                                    <dd className="preview-tag-list">
                                        {view.metadata.tags.map((tag) => (
                                            <span className="preview-tag" key={tag}>
                                                {tag}
                                            </span>
                                        ))}
                                    </dd>
                                </div>
                            </dl>

                            <section className="preview-section" aria-labelledby="preview-resources-title">
                                <h3 id="preview-resources-title">{t('previewResourcesLabel')}</h3>
                                <ul className="preview-resources">
                                    {view.resources.map((resource) => (
                                        <li key={resource.key}>
                                            <span
                                                className="res-dot"
                                                style={{ ['--res' as never]: resource.deed }}
                                            />
                                            <span className="preview-resource-name">
                                                {resource.name}
                                            </span>
                                            <span className="preview-resource-meta">
                                                {t('previewResourceStart', {
                                                    value: formatNumber(resource.initial),
                                                })}
                                                {' · '}
                                                {t('previewResourceRange', {
                                                    min: formatNumber(resource.min),
                                                    max: formatNumber(resource.max),
                                                })}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </section>

                            {view.metadata.learningObjectives.length > 0 ? (
                                <section
                                    className="preview-section preview-learning"
                                    aria-labelledby="preview-objectives-title"
                                >
                                    <h3 id="preview-objectives-title">
                                        {t('learningObjectivesTitle')}
                                    </h3>
                                    <ul className="preview-learning-list">
                                        {view.metadata.learningObjectives.map(
                                            (objective, index) => (
                                                <li key={`${index}-${objective}`}>{objective}</li>
                                            )
                                        )}
                                    </ul>
                                </section>
                            ) : null}

                            {view.metadata.debriefPrompts.length > 0 ? (
                                <section
                                    className="preview-section preview-learning"
                                    aria-labelledby="preview-debrief-title"
                                >
                                    <h3 id="preview-debrief-title">{t('debriefPromptsTitle')}</h3>
                                    <ul className="preview-learning-list">
                                        {view.metadata.debriefPrompts.map((prompt, index) => (
                                            <li key={`${index}-${prompt}`}>{prompt}</li>
                                        ))}
                                    </ul>
                                </section>
                            ) : null}

                            <section className="preview-section" aria-labelledby="preview-rules-title">
                                <h3 id="preview-rules-title">{t('previewRulesSummaryLabel')}</h3>
                                <p className="preview-rules-copy">
                                    {rulesInfo.paragraphs[0] || t('previewNoDescription')}
                                </p>
                                <div className="preview-links">
                                    <button
                                        className="text-link"
                                        type="button"
                                        data-action="preview-rules"
                                        onClick={() => setPanel('Rules')}
                                    >
                                        {t('previewOpenRules')}
                                    </button>
                                    <button
                                        className="text-link"
                                        type="button"
                                        data-action="preview-about"
                                        onClick={() => setPanel('About')}
                                    >
                                        {t('previewOpenAbout')}
                                    </button>
                                </div>
                            </section>
                        </>
                    )}

                    <div className="modal-actions">
                        {activeInfo ? null : (
                            <button
                                className="btn btn-primary btn-sm"
                                type="button"
                                data-action="preview-start"
                                onClick={() => onStart(quest, questKey)}
                            >
                                {t('previewStart')}
                                <Icon name="arrow" />
                            </button>
                        )}
                        <button
                            className="btn btn-secondary btn-sm"
                            type="button"
                            data-action="preview-close"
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

export default QuestPreviewDialog;
