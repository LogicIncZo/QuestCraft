import React from 'react';
import { useTranslation } from '../services/i18n';

const COACH_STEPS = [
    { id: 'roll', titleKey: 'coachRollTitle', bodyKey: 'coachRollBody' },
    { id: 'move', titleKey: 'coachMoveTitle', bodyKey: 'coachMoveBody' },
    { id: 'resolve', titleKey: 'coachResolveTitle', bodyKey: 'coachResolveBody' },
    { id: 'pass', titleKey: 'coachPassTitle', bodyKey: 'coachPassBody' },
] as const;

interface CoachMarksProps {
    onDismiss: () => void;
}

const CoachMarks: React.FC<CoachMarksProps> = ({ onDismiss }) => {
    const { t } = useTranslation();
    return (
        <aside className="coach-marks" role="note" aria-label={t('coachAria')}>
            <div className="coach-head">
                <strong>{t('coachTitle')}</strong>
                <button
                    className="btn btn-secondary btn-sm"
                    type="button"
                    data-action="coach-dismiss"
                    onClick={onDismiss}
                >
                    {t('coachDismiss')}
                </button>
            </div>
            <ol className="coach-list">
                {COACH_STEPS.map((step, index) => (
                    <li key={step.id} data-coach-step={step.id}>
                        <span className="coach-no" aria-hidden="true">
                            {index + 1}
                        </span>
                        <div>
                            <strong>{t(step.titleKey)}</strong>
                            <span>{t(step.bodyKey)}</span>
                        </div>
                    </li>
                ))}
            </ol>
        </aside>
    );
};

export default CoachMarks;
