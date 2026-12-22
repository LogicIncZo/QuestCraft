import React, { useEffect, useRef, useState } from 'react';
import type { AiProviderId, LanguageCode } from '../types';
import { useTranslation } from '../services/i18n';
import { PROVIDER_CONFIGS, settingsService } from '../services/settingsService';
import { useModalFocus } from './useModalFocus';

interface OnboardingModalProps {
    open: boolean;
    onFinish: () => void;
    onSkip: () => void;
}

const LANGUAGES: { code: LanguageCode; label: string }[] = [
    { code: 'en', label: 'English' },
    { code: 'es', label: 'Español' },
    { code: 'hi', label: 'हिन्दी' },
    { code: 'ta', label: 'தமிழ்' },
];

const PROVIDER_ORDER: AiProviderId[] = [
    'community',
    'gemini',
    'openai',
    'openrouter',
    'groq',
    'together',
    'custom',
];

const OnboardingModal: React.FC<OnboardingModalProps> = ({ open, onFinish, onSkip }) => {
    const { t, setLanguage } = useTranslation();
    const [step, setStep] = useState<'welcome' | 'setup'>('welcome');
    const [language, setLanguageChoice] = useState<LanguageCode>(() =>
        settingsService.getLanguage()
    );
    const [providerId, setProviderId] = useState<AiProviderId>(
        () => settingsService.getAiSettings().providerId
    );
    const panelRef = useRef<HTMLDivElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);

    useModalFocus(open, panelRef, headingRef);

    useEffect(() => {
        if (!open) return;
        setStep('welcome');
        setLanguageChoice(settingsService.getLanguage());
        setProviderId(settingsService.getAiSettings().providerId);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onSkip();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onSkip]);

    if (!open) return null;

    const handleFinish = () => {
        setLanguage(language);
        const config = PROVIDER_CONFIGS[providerId];
        const current = settingsService.getAiSettings();
        settingsService.saveAiSettings({
            ...current,
            providerId,
            model: config.defaultModel,
            baseUrl: config.baseUrl || '',
        });
        onFinish();
    };

    return (
        <div className="modal-backdrop" id="onboardingDialog">
            <div
                ref={panelRef}
                className="paper modal onboarding-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="onboarding-title"
                aria-describedby="onboarding-lede"
            >
                <div className="paper-band accent-brass" />
                <div className="modal-body onboarding-body">
                    <button
                        className="btn btn-paper btn-sm onboarding-skip"
                        id="onboardingSkip"
                        type="button"
                        onClick={onSkip}
                    >
                        {t('onboardingSkip')}
                    </button>

                    {step === 'welcome' ? (
                        <>
                            <p className="kicker">QuestCraft</p>
                            <h2 id="onboarding-title" ref={headingRef} tabIndex={-1}>
                                {t('onboardingTitle')}
                            </h2>
                            <p id="onboarding-lede" className="settings-desc">
                                {t('onboardingLede')}
                            </p>
                            <ul className="onboarding-tips" aria-label={t('onboardingTipsAria')}>
                                <li>{t('onboardingTipPick')}</li>
                                <li>{t('onboardingTipPlay')}</li>
                                <li>{t('onboardingTipSave')}</li>
                            </ul>
                            <div className="modal-actions">
                                <button
                                    className="btn btn-primary"
                                    id="onboardingNext"
                                    type="button"
                                    onClick={() => setStep('setup')}
                                >
                                    {t('onboardingStart')}
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            <p className="kicker">QuestCraft</p>
                            <h2 id="onboarding-title" ref={headingRef} tabIndex={-1}>
                                {t('onboardingSetupTitle')}
                            </h2>
                            <p className="settings-desc">{t('onboardingSetupLede')}</p>
                            <div className="onboarding-fields">
                                <div className="field">
                                    <label className="field-label" htmlFor="onboarding-language">
                                        {t('onboardingLanguageLabel')}
                                    </label>
                                    <select
                                        id="onboarding-language"
                                        value={language}
                                        onChange={(event) =>
                                            setLanguageChoice(event.target.value as LanguageCode)
                                        }
                                    >
                                        {LANGUAGES.map((entry) => (
                                            <option key={entry.code} value={entry.code}>
                                                {entry.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="field">
                                    <label className="field-label" htmlFor="onboarding-provider">
                                        {t('onboardingProviderLabel')}
                                    </label>
                                    <select
                                        id="onboarding-provider"
                                        value={providerId}
                                        onChange={(event) =>
                                            setProviderId(event.target.value as AiProviderId)
                                        }
                                    >
                                        {PROVIDER_ORDER.map((id) => (
                                            <option key={id} value={id}>
                                                {PROVIDER_CONFIGS[id].name}
                                            </option>
                                        ))}
                                    </select>
                                    <p className="maker-hint">{t('onboardingProviderHint')}</p>
                                </div>
                            </div>
                            <div className="modal-actions">
                                <button
                                    className="btn btn-paper"
                                    type="button"
                                    onClick={() => setStep('welcome')}
                                >
                                    {t('onboardingBack')}
                                </button>
                                <button
                                    className="btn btn-primary"
                                    id="onboardingFinish"
                                    type="button"
                                    onClick={handleFinish}
                                >
                                    {t('onboardingFinish')}
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default OnboardingModal;
