import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
    AiProviderId,
    AiProviderSettings,
    LanguageCode,
    LoadedQuest,
    QuestConfig,
} from '../types';
import { Icon } from './Icon';
import { useConfirmDialog } from './ConfirmDialog';
import { useTranslation } from '../services/i18n';
import {
    settingsService,
    PROVIDER_CONFIGS,
    getProviderApiKeyFromEnv,
} from '../services/settingsService';
import { aiConnectivityService, CONNECTIVITY_UPDATED_EVENT } from '../services/aiConnectivityService';
import { statsService, STATS_UPDATED_EVENT } from '../services/statsService';
import { testConnection } from '../services/aiService';
import { getLocalizedString } from '../utils/localization';
import { formatNumber } from '../utils/table';
import { logger } from '../services/logger';

interface SettingsScreenProps {
    customQuests: QuestConfig[];
    defaultQuests: LoadedQuest[];
    onDeleteQuest: (questName: string) => void;
    onEditQuest: (quest: QuestConfig) => void;
    onNavigateHome: () => void;
    onToast: (message: string) => void;
    isMakerModeEnabled: boolean;
}

type SectionId = 'ai' | 'language' | 'quests' | 'data';

const SettingsScreen: React.FC<SettingsScreenProps> = ({
    customQuests,
    defaultQuests,
    onDeleteQuest,
    onEditQuest,
    onNavigateHome,
    onToast,
    isMakerModeEnabled,
}) => {
    const { t, language, setLanguage } = useTranslation();
    const confirm = useConfirmDialog();
    const [aiSettings, setAiSettings] = useState<AiProviderSettings>(
        settingsService.getAiSettings()
    );
    const [connected, setConnected] = useState(aiConnectivityService.isConnected());
    const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
    const [testMessage, setTestMessage] = useState('');
    const [sessionApiKeyInput, setSessionApiKeyInput] = useState(
        settingsService.getSessionApiKey() || ''
    );
    const [riskAcknowledged, setRiskAcknowledged] = useState(false);
    const [usage, setUsage] = useState(statsService.getTokenUsage());
    const [activeSection, setActiveSection] = useState<SectionId>('ai');
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onStats = () => setUsage(statsService.getTokenUsage());
        const onConnectivity = () => setConnected(aiConnectivityService.isConnected());
        window.addEventListener(STATS_UPDATED_EVENT, onStats);
        window.addEventListener(CONNECTIVITY_UPDATED_EVENT, onConnectivity);
        return () => {
            window.removeEventListener(STATS_UPDATED_EVENT, onStats);
            window.removeEventListener(CONNECTIVITY_UPDATED_EVENT, onConnectivity);
        };
    }, []);

    useEffect(() => {
        setTestStatus('idle');
        setTestMessage('');
    }, [aiSettings.providerId, aiSettings.model, aiSettings.baseUrl]);

    const isEnvVarSet = !!getProviderApiKeyFromEnv(aiSettings.providerId);
    const usagePct = usage.limit > 0 ? Math.min(100, (usage.used / usage.limit) * 100) : 0;
    const usageClass = usagePct > 90 ? ' danger' : usagePct > 75 ? ' warn' : '';

    const handleProviderChange = (providerId: AiProviderId) => {
        const config = PROVIDER_CONFIGS[providerId];
        const next: AiProviderSettings = {
            ...aiSettings,
            providerId,
            model: config.defaultModel,
            baseUrl: config.baseUrl || '',
        };
        setAiSettings(next);
        settingsService.saveAiSettings(next);
        aiConnectivityService.setConnected(false);
        setConnected(false);
    };

    const handleFieldChange = <K extends keyof AiProviderSettings>(
        key: K,
        value: AiProviderSettings[K]
    ) => {
        setAiSettings((prev) => ({ ...prev, [key]: value }));
    };

    const handleSaveAi = () => {
        settingsService.saveAiSettings(aiSettings);
        onToast('AI settings saved');
    };

    const handleTestConnection = async () => {
        setTestStatus('testing');
        setTestMessage('Sending a 1-token probe…');
        const started = performance.now();
        try {
            const result = await testConnection(aiSettings);
            const elapsed = ((performance.now() - started) / 1000).toFixed(1);
            setTestStatus('success');
            setTestMessage(
                result.reasoningOnly
                    ? `Reachable · model returned reasoning tokens only (no visible content) in ${elapsed}s`
                    : `Connected · 1-token reply in ${elapsed}s`
            );
            aiConnectivityService.setConnected(true);
            setConnected(true);
        } catch (error: any) {
            const message = error?.message || 'Unknown error';
            setTestStatus('error');
            setTestMessage(`Connection failed: ${message}`);
            aiConnectivityService.setConnected(false);
            setConnected(false);
            logger.error('Connection test failed', error);
        }
    };

    const handleSaveSessionKey = () => {
        if (!riskAcknowledged) {
            onToast('Confirm the session-key notice first');
            return;
        }
        if (!sessionApiKeyInput.trim()) {
            onToast('Enter an API key first');
            return;
        }
        settingsService.saveSessionApiKey(sessionApiKeyInput.trim());
        onToast('API key saved for this session');
        handleTestConnection();
    };

    const handleClearSessionKey = () => {
        settingsService.clearSessionApiKey();
        setSessionApiKeyInput('');
        onToast('Session API key cleared');
    };

    const handleResetApp = async () => {
        const confirmed = await confirm({
            title: 'Reset application data?',
            message:
                'This clears custom quests, AI logs, stats, saved games, and preferences on this device. It cannot be undone.',
            confirmLabel: 'Reset data',
        });
        if (!confirmed) return;
        try {
            Object.keys(localStorage)
                .filter((key) => key.startsWith('questcraft-'))
                .forEach((key) => localStorage.removeItem(key));
            Object.keys(sessionStorage)
                .filter((key) => key.startsWith('questcraft-'))
                .forEach((key) => sessionStorage.removeItem(key));
        } catch (error) {
            console.error('Failed to clear application data', error);
        }
        onToast('Application data cleared');
        window.setTimeout(() => window.location.reload(), 250);
    };

    const downloadQuestJson = (quest: QuestConfig) => {
        const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
            JSON.stringify(quest, null, 2)
        )}`;
        const link = document.createElement('a');
        link.href = jsonString;
        link.download = `${getLocalizedString(quest.name, 'en')
            .toLowerCase()
            .replace(/\s/g, '-')}-quest.json`;
        link.click();
    };

    const copyQuestJson = (quest: QuestConfig) => {
        const jsonString = JSON.stringify(quest, null, 2);
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(jsonString).then(
                () => onToast('Quest JSON copied'),
                (err) => {
                    console.error('Failed to copy JSON', err);
                    onToast('Could not copy JSON');
                }
            );
        } else {
            onToast('Clipboard is not available in this browser');
        }
    };

    const handleSectionClick = useCallback((id: SectionId) => {
        setActiveSection(id);
        const target = document.getElementById(`settings-${id}`);
        if (!target) return;
        const reduced =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }, []);

    const navItems = useMemo(
        () => [
            { id: 'ai' as SectionId, label: 'AI & connection' },
            { id: 'language' as SectionId, label: 'Language' },
            { id: 'quests' as SectionId, label: 'Quests' },
            { id: 'data' as SectionId, label: 'Data & privacy' },
        ],
        []
    );

    const isCommunity = aiSettings.providerId === 'community';
    const isCustomProvider = aiSettings.providerId === 'custom';
    const isBaseUrlEditable =
        aiSettings.providerId !== 'gemini' && aiSettings.providerId !== 'openai';

    return (
        <div className="settings" ref={containerRef}>
            <aside className="settings-nav" aria-label="Settings sections">
                <div className="settings-nav-head">Settings</div>
                <nav>
                    {navItems.map((item) => (
                        <a
                            key={item.id}
                            href={`#settings-${item.id}`}
                            className={activeSection === item.id ? 'active' : undefined}
                            aria-current={activeSection === item.id ? 'true' : undefined}
                            onClick={(event) => {
                                event.preventDefault();
                                handleSectionClick(item.id);
                            }}
                        >
                            {item.label}
                        </a>
                    ))}
                </nav>
            </aside>

            <div className="settings-main">
                <h1 id="settings-title">Settings</h1>
                <p className="page-lede">
                    Choose how QuestCraft connects to AI, and what stays in this browser.
                </p>

                <section className="paper settings-card" id="settings-ai">
                    <div className="paper-band accent-felt" />
                    <div className="settings-card-body">
                        <div className="settings-card-head">
                            <div>
                                <h2>AI connection</h2>
                                <p className="settings-desc">
                                    Used for story generation, quest creation, and chat.
                                </p>
                            </div>
                            <span className={`status-pill${connected ? '' : ' offline'}`}>
                                <span className={`status-dot${connected ? '' : ' offline'}`} />
                                {connected ? 'Connected' : 'Offline'}
                            </span>
                        </div>

                        <div className="form-grid">
                            <label className="form-field">
                                <span className="field-label">Provider</span>
                                <span className="select-wrap">
                                    <select
                                        id="ai-provider"
                                        value={aiSettings.providerId}
                                        onChange={(event) =>
                                            handleProviderChange(
                                                event.target.value as AiProviderId
                                            )
                                        }
                                    >
                                        {Object.values(PROVIDER_CONFIGS).map((provider) => (
                                            <option key={provider.id} value={provider.id}>
                                                {provider.name}
                                            </option>
                                        ))}
                                    </select>
                                    <Icon name="chevron" />
                                </span>
                            </label>

                            <label className="form-field">
                                <span className="field-label">Model</span>
                                {isCommunity ? (
                                    <span className="readonly-field">
                                        Automatic (resilient chain)
                                    </span>
                                ) : (
                                    <input
                                        id="model-name"
                                        className="text-input"
                                        type="text"
                                        value={aiSettings.model}
                                        onChange={(event) =>
                                            handleFieldChange('model', event.target.value)
                                        }
                                        placeholder="e.g., gemini-2.5-flash or gpt-4o"
                                    />
                                )}
                            </label>
                        </div>

                        {isCommunity ? (
                            <p className="settings-desc" style={{ marginTop: 12 }}>
                                {t('communityProviderDescription')}
                            </p>
                        ) : (
                            <div className="settings-extra">
                                <div className="form-grid">
                                    <label className="form-field">
                                        <span className="field-label">Session API key</span>
                                        <input
                                            id="api-key-input"
                                            type="password"
                                            className="text-input"
                                            value={sessionApiKeyInput}
                                            onChange={(event) =>
                                                setSessionApiKeyInput(event.target.value)
                                            }
                                            placeholder={
                                                isEnvVarSet
                                                    ? 'Environment key set · override for this tab'
                                                    : 'Paste your provider key'
                                            }
                                        />
                                    </label>
                                    <label className="form-field">
                                        <span className="field-label">Base URL</span>
                                        <input
                                            id="base-url"
                                            type="text"
                                            className="text-input"
                                            value={aiSettings.baseUrl || ''}
                                            onChange={(event) =>
                                                handleFieldChange('baseUrl', event.target.value)
                                            }
                                            placeholder="https://api.groq.com/openai/v1"
                                            readOnly={!isBaseUrlEditable}
                                        />
                                    </label>
                                    {isCustomProvider && (
                                        <label className="form-field">
                                            <span className="field-label">Request delay (ms)</span>
                                            <input
                                                id="ai-request-delay"
                                                type="number"
                                                className="text-input"
                                                value={aiSettings.aiRequestDelayMs || 0}
                                                onChange={(event) =>
                                                    handleFieldChange(
                                                        'aiRequestDelayMs',
                                                        parseInt(event.target.value, 10) || 0
                                                    )
                                                }
                                                placeholder="1100"
                                            />
                                        </label>
                                    )}
                                </div>
                                <label className="settings-checkbox-row">
                                    <input
                                        id="risk-ack"
                                        type="checkbox"
                                        checked={riskAcknowledged}
                                        onChange={(event) =>
                                            setRiskAcknowledged(event.target.checked)
                                        }
                                    />
                                    <span>
                                        <strong>{t('securityWarningTitle')}</strong>{' '}
                                        {t('apiKeyAck')} Your key is kept in session storage for
                                        this tab only.
                                    </span>
                                </label>
                                <div className="settings-save-row">
                                    <button
                                        className="btn btn-paper btn-sm"
                                        type="button"
                                        onClick={handleSaveSessionKey}
                                        disabled={
                                            !riskAcknowledged || !sessionApiKeyInput.trim()
                                        }
                                    >
                                        {t('apiKeySaveButton')}
                                    </button>
                                    {settingsService.getSessionApiKey() && (
                                        <button
                                            className="btn btn-secondary btn-sm"
                                            type="button"
                                            onClick={handleClearSessionKey}
                                        >
                                            Clear session key
                                        </button>
                                    )}
                                    <span className="tiny">
                                        {isEnvVarSet
                                            ? t('apiKeyOverrideDescription')
                                            : t('apiKeyEnterDescription')}
                                    </span>
                                </div>
                            </div>
                        )}

                        <div className="settings-actions">
                            <button
                                className="btn btn-paper btn-sm"
                                id="testConnBtn"
                                type="button"
                                onClick={handleTestConnection}
                                disabled={testStatus === 'testing'}
                            >
                                {testStatus === 'testing' ? 'Testing…' : 'Test connection'}
                            </button>
                            {!isCommunity && (
                                <button
                                    className="btn btn-primary btn-sm"
                                    type="button"
                                    onClick={handleSaveAi}
                                >
                                    Save AI settings
                                </button>
                            )}
                            <span
                                className={`test-result${testStatus === 'error' ? ' error' : ''}`}
                                id="testResult"
                                aria-live="polite"
                            >
                                {testStatus === 'success' && <Icon name="check" />}
                                {testMessage}
                            </span>
                        </div>

                        <hr className="rule" />
                        <div className="usage-block">
                            <div className="usage-head">
                                <span className="field-label">Shared token usage</span>
                                <span className="mono">
                                    {formatNumber(usage.used)} / {formatNumber(usage.limit)}
                                </span>
                            </div>
                            <div className={`usage-bar${usageClass}`}>
                                <span style={{ width: `${usagePct}%` }} />
                            </div>
                            <p className="tiny">
                                Free community tier resets monthly. Add your own key for heavier
                                use.
                            </p>
                        </div>
                    </div>
                </section>

                <section className="paper settings-card" id="settings-language">
                    <div className="settings-card-body">
                        <h2>Language</h2>
                        <p className="settings-desc">
                            Interface copy and newly generated quests use this language.
                        </p>
                        <div className="form-grid" style={{ marginTop: 14 }}>
                            <label className="form-field">
                                <span className="field-label">Interface language</span>
                                <span className="select-wrap">
                                    <select
                                        id="language-selector"
                                        value={language}
                                        onChange={(event) =>
                                            setLanguage(event.target.value as LanguageCode)
                                        }
                                    >
                                        <option value="en">English</option>
                                        <option value="es">Español</option>
                                        <option value="hi">हिन्दी</option>
                                        <option value="ta">தமிழ்</option>
                                    </select>
                                    <Icon name="chevron" />
                                </span>
                            </label>
                        </div>
                    </div>
                </section>

                <section className="paper settings-card" id="settings-quests">
                    <div className="settings-card-body">
                        <div className="settings-card-head">
                            <div>
                                <h2>Quests</h2>
                                <p className="settings-desc">
                                    {customQuests.length === 1
                                        ? '1 custom quest on your shelf'
                                        : `${customQuests.length} custom quests on your shelf`}{' '}
                                    · {defaultQuests.length} shipped quests
                                </p>
                            </div>
                            <button
                                className="text-link"
                                type="button"
                                onClick={onNavigateHome}
                            >
                                Manage in library
                            </button>
                        </div>

                        {customQuests.length === 0 ? (
                            <p className="tiny" style={{ marginTop: 12 }}>
                                Create a quest in the Quest Maker or import a quest file from the
                                library. Custom quests stay in this browser.
                            </p>
                        ) : (
                            <div className="quest-manage-list">
                                {customQuests.map((quest) => {
                                    const name = getLocalizedString(quest.name, language);
                                    const enName = getLocalizedString(quest.name, 'en');
                                    return (
                                        <div
                                            className="quest-manage-row"
                                            key={enName}
                                        >
                                            <div>
                                                <strong>{name}</strong>
                                                <span className="tiny">
                                                    {quest.board?.locations?.length || 0} spaces ·
                                                    custom quest
                                                </span>
                                            </div>
                                            <div className="settings-save-row" style={{ marginTop: 0 }}>
                                                {isMakerModeEnabled && (
                                                    <button
                                                        className="icon-btn"
                                                        type="button"
                                                        aria-label={`Edit ${name}`}
                                                        onClick={() => onEditQuest(quest)}
                                                    >
                                                        <Icon name="edit" />
                                                    </button>
                                                )}
                                                <button
                                                    className="icon-btn"
                                                    type="button"
                                                    aria-label={`Copy JSON for ${name}`}
                                                    onClick={() => copyQuestJson(quest)}
                                                >
                                                    <Icon name="audit" />
                                                </button>
                                                <button
                                                    className="icon-btn"
                                                    type="button"
                                                    aria-label={`Download ${name}`}
                                                    onClick={() => downloadQuestJson(quest)}
                                                >
                                                    <Icon name="import" />
                                                </button>
                                                <button
                                                    className="icon-btn"
                                                    type="button"
                                                    aria-label={`Delete ${name}`}
                                                    onClick={() => onDeleteQuest(enName)}
                                                >
                                                    <Icon name="trash" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>

                <section className="paper settings-card danger-card" id="settings-data">
                    <div className="settings-card-body">
                        <h2>Data & privacy</h2>
                        <p className="settings-desc">
                            Quests, stats, and game progress live in this browser only.
                        </p>
                        <div className="danger-row">
                            <div>
                                <strong>Reset application data</strong>
                                <p className="tiny">
                                    Deletes custom quests, AI logs, stats, and saved games on this
                                    device.
                                </p>
                            </div>
                            <button
                                className="btn btn-danger-ghost"
                                id="resetBtn"
                                type="button"
                                onClick={handleResetApp}
                            >
                                Reset data
                            </button>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default SettingsScreen;
