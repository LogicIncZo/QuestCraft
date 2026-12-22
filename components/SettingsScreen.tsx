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
import { settingsService, PROVIDER_CONFIGS } from '../services/settingsService';
import { onboardingService } from '../services/onboardingService';
import { helpService } from '../services/helpService';
import { clearLargeRecords } from '../services/persistenceAdapter';
import {
    aiConnectivityService,
    CONNECTIVITY_UPDATED_EVENT,
} from '../services/aiConnectivityService';
import { statsService, STATS_UPDATED_EVENT } from '../services/statsService';
import { testConnection } from '../services/aiService';
import { getLocalizedString } from '../utils/localization';
import { formatNumber } from '../utils/table';
import { logger } from '../services/logger';
import ProgressDashboard from './ProgressDashboard';
import { createQuestPack, downloadQuestPack } from '../services/questPackService';
import {
    BackupError,
    backupErrorKey,
    createBackup,
    downloadBackup,
    parseBackupText,
    restoreBackup,
    type BackupRestoreMode,
    type BackupRestoreSummary,
    type ParsedBackup,
} from '../services/backupService';

interface SettingsScreenProps {
    customQuests: QuestConfig[];
    defaultQuests: LoadedQuest[];
    onDeleteQuest: (questName: string) => void;
    onEditQuest: (quest: QuestConfig) => void;
    onNavigateHome: () => void;
    onToast: (message: string) => void;
    isMakerModeEnabled: boolean;
    onDataRestored?: () => void;
}

type SectionId = 'ai' | 'language' | 'progress' | 'quests' | 'data';

const readBackupFileText = async (file: File): Promise<string> => {
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error || new Error('Could not read backup file'));
        reader.readAsText(file);
    });
};

const SettingsScreen: React.FC<SettingsScreenProps> = ({
    customQuests,
    defaultQuests,
    onDeleteQuest,
    onEditQuest,
    onNavigateHome,
    onToast,
    isMakerModeEnabled,
    onDataRestored,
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
    const [selectedQuestNames, setSelectedQuestNames] = useState<string[]>([]);
    const [packName, setPackName] = useState('');
    const [packDescription, setPackDescription] = useState('');
    const [includeAuditLogs, setIncludeAuditLogs] = useState(false);
    const [pendingBackup, setPendingBackup] = useState<ParsedBackup | null>(null);
    const [restoreMode, setRestoreMode] = useState<BackupRestoreMode>('merge');
    const [restoreSummary, setRestoreSummary] = useState<BackupRestoreSummary | null>(null);
    const [backupError, setBackupError] = useState<string | null>(null);
    const [restoreBusy, setRestoreBusy] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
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

    useEffect(() => {
        const names = new Set(customQuests.map((quest) => getLocalizedString(quest.name, 'en')));
        setSelectedQuestNames((prev) => prev.filter((name) => names.has(name)));
    }, [customQuests]);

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
        onToast(t('settingsSavedToast'));
    };

    const handleTestConnection = async () => {
        setTestStatus('testing');
        setTestMessage(t('settingsTestProbe'));
        const started = performance.now();
        try {
            const result = await testConnection(aiSettings);
            const elapsed = ((performance.now() - started) / 1000).toFixed(1);
            setTestStatus('success');
            setTestMessage(
                result.reasoningOnly
                    ? t('settingsTestReasoning', { seconds: elapsed })
                    : t('settingsTestConnected', { seconds: elapsed })
            );
            aiConnectivityService.setConnected(true);
            setConnected(true);
        } catch (error: any) {
            const message = error?.message || t('settingsUnknownError');
            setTestStatus('error');
            setTestMessage(t('settingsTestFailed', { message }));
            aiConnectivityService.setConnected(false);
            setConnected(false);
            logger.error('Connection test failed', error);
        }
    };

    const handleSaveSessionKey = () => {
        if (!riskAcknowledged) {
            onToast(t('settingsConfirmNoticeFirst'));
            return;
        }
        if (!sessionApiKeyInput.trim()) {
            onToast(t('settingsEnterKeyFirst'));
            return;
        }
        settingsService.saveSessionApiKey(sessionApiKeyInput.trim());
        onToast(t('settingsKeySavedToast'));
        handleTestConnection();
    };

    const handleClearSessionKey = () => {
        settingsService.clearSessionApiKey();
        setSessionApiKeyInput('');
        onToast(t('settingsKeyClearedToast'));
    };

    const handleResetApp = async () => {
        const confirmed = await confirm({
            title: t('settingsResetConfirmTitle'),
            message: t('settingsResetConfirmMessage'),
            confirmLabel: t('settingsResetButton'),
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
        void clearLargeRecords();
        onToast(t('settingsDataClearedToast'));
        window.setTimeout(() => window.location.reload(), 250);
    };

    const handleExportBackup = () => {
        try {
            const backup = createBackup({ includeAuditLogs });
            downloadBackup(backup);
            onToast(t('backupExportSuccess'));
        } catch (error) {
            logger.error('Failed to export backup', error);
            onToast(t('backupExportError'));
        }
    };

    const handleBackupFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setBackupError(null);
        setRestoreSummary(null);
        setPendingBackup(null);
        try {
            const text = await readBackupFileText(file);
            const parsed = parseBackupText(text);
            setPendingBackup(parsed);
            setRestoreMode('merge');
        } catch (error) {
            const key =
                error instanceof BackupError ? backupErrorKey(error.code) : 'backupErrorRead';
            setBackupError(t(key));
        }
    };

    const clearPendingBackup = () => {
        setPendingBackup(null);
        setRestoreMode('merge');
        setBackupError(null);
    };

    const handleRestoreBackup = async () => {
        if (!pendingBackup || restoreBusy) return;
        const confirmed = await confirm({
            title: t('backupRestoreConfirmTitle'),
            message:
                restoreMode === 'replace'
                    ? t('backupRestoreConfirmReplace')
                    : t('backupRestoreConfirmMerge'),
            confirmLabel: t('backupRestoreConfirmButton'),
            cancelLabel: t('backupRestoreCancel'),
            tone: restoreMode === 'replace' ? 'danger' : 'primary',
        });
        if (!confirmed) return;
        setRestoreBusy(true);
        setBackupError(null);
        try {
            const summary = await restoreBackup(pendingBackup, {
                mode: restoreMode,
                includeAuditLogs,
            });
            setRestoreSummary(summary);
            setPendingBackup(null);
            setRestoreMode('merge');
            onDataRestored?.();
            onToast(t('backupRestoreSuccess'));
        } catch (error) {
            const key =
                error instanceof BackupError ? backupErrorKey(error.code) : 'backupErrorStorage';
            const message = t(key);
            setBackupError(message);
            onToast(message);
        } finally {
            setRestoreBusy(false);
        }
    };

    const toggleQuestSelection = (enName: string, checked: boolean) => {
        setSelectedQuestNames((prev) =>
            checked
                ? Array.from(new Set([...prev, enName]))
                : prev.filter((name) => name !== enName)
        );
    };

    const handleExportPack = () => {
        const selected = customQuests.filter((quest) =>
            selectedQuestNames.includes(getLocalizedString(quest.name, 'en'))
        );
        if (!selected.length) return;
        try {
            const pack = createQuestPack(selected, {
                name: packName.trim() || t('questPackDefaultName'),
                description: packDescription.trim(),
                language,
            });
            downloadQuestPack(pack);
            onToast(t('questPackExportSuccess'));
        } catch (error) {
            logger.error('Failed to export quest pack', error);
            onToast(t('questPackExportError'));
        }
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
                () => onToast(t('settingsQuestJsonCopied')),
                (err) => {
                    console.error('Failed to copy JSON', err);
                    onToast(t('settingsQuestJsonCopyFailed'));
                }
            );
        } else {
            onToast(t('settingsClipboardUnavailable'));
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
            { id: 'ai' as SectionId, label: t('settingsNavAi') },
            { id: 'language' as SectionId, label: t('settingsNavLanguage') },
            { id: 'progress' as SectionId, label: t('settingsNavProgress') },
            { id: 'quests' as SectionId, label: t('settingsNavQuests') },
            { id: 'data' as SectionId, label: t('settingsNavData') },
        ],
        [t]
    );

    const isCommunity = aiSettings.providerId === 'community';
    const isCustomProvider = aiSettings.providerId === 'custom';
    const isBaseUrlEditable =
        aiSettings.providerId !== 'gemini' && aiSettings.providerId !== 'openai';

    return (
        <div className="settings" ref={containerRef}>
            <div className="settings-nav">
                <div className="settings-nav-head">{t('settingsNavHead')}</div>
                <nav aria-label={t('settingsNavAria')}>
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
            </div>

            <div className="settings-main">
                <h1 id="settings-title">{t('settingsTitle')}</h1>
                <p className="page-lede">{t('settingsLede')}</p>

                <section className="paper settings-card" id="settings-ai">
                    <div className="paper-band accent-felt" />
                    <div className="settings-card-body">
                        <div className="settings-card-head">
                            <div>
                                <h2>{t('settingsAiTitle')}</h2>
                                <p className="settings-desc">{t('settingsAiDesc')}</p>
                            </div>
                            <span className={`status-pill${connected ? '' : ' offline'}`}>
                                <span className={`status-dot${connected ? '' : ' offline'}`} />
                                {connected
                                    ? t('settingsStatusConnected')
                                    : t('settingsStatusOffline')}
                            </span>
                        </div>

                        <div className="form-grid">
                            <label className="form-field">
                                <span className="field-label">{t('settingsProvider')}</span>
                                <span className="select-wrap">
                                    <select
                                        id="ai-provider"
                                        value={aiSettings.providerId}
                                        onChange={(event) =>
                                            handleProviderChange(event.target.value as AiProviderId)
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
                                <span className="field-label">{t('settingsModel')}</span>
                                {isCommunity ? (
                                    <span className="readonly-field">{t('settingsModelAuto')}</span>
                                ) : (
                                    <input
                                        id="model-name"
                                        className="text-input"
                                        type="text"
                                        value={aiSettings.model}
                                        onChange={(event) =>
                                            handleFieldChange('model', event.target.value)
                                        }
                                        placeholder={t('settingsModelPlaceholder')}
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
                                        <span className="field-label">
                                            {t('settingsApiKeyLabel')}
                                        </span>
                                        <input
                                            id="api-key-input"
                                            type="password"
                                            className="text-input"
                                            value={sessionApiKeyInput}
                                            onChange={(event) =>
                                                setSessionApiKeyInput(event.target.value)
                                            }
                                            placeholder={t('settingsApiKeyPlaceholder')}
                                        />
                                    </label>
                                    <label className="form-field">
                                        <span className="field-label">
                                            {t('settingsBaseUrlLabel')}
                                        </span>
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
                                            <span className="field-label">
                                                {t('settingsDelayLabel')}
                                            </span>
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
                                        {t('apiKeyAck')} {t('settingsKeyStorageNote')}
                                    </span>
                                </label>
                                <div className="settings-save-row">
                                    <button
                                        className="btn btn-paper btn-sm"
                                        type="button"
                                        onClick={handleSaveSessionKey}
                                        disabled={!riskAcknowledged || !sessionApiKeyInput.trim()}
                                    >
                                        {t('apiKeySaveButton')}
                                    </button>
                                    {settingsService.getSessionApiKey() && (
                                        <button
                                            className="btn btn-secondary btn-sm"
                                            type="button"
                                            onClick={handleClearSessionKey}
                                        >
                                            {t('settingsClearKey')}
                                        </button>
                                    )}
                                    <span className="tiny">{t('apiKeyEnterDescription')}</span>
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
                                {testStatus === 'testing'
                                    ? t('settingsTesting')
                                    : t('settingsTestConnection')}
                            </button>
                            {!isCommunity && (
                                <button
                                    className="btn btn-primary btn-sm"
                                    type="button"
                                    onClick={handleSaveAi}
                                >
                                    {t('settingsSaveAi')}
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
                                <span className="field-label">{t('settingsUsageTitle')}</span>
                                <span className="mono">
                                    {formatNumber(usage.used)} / {formatNumber(usage.limit)}
                                </span>
                            </div>
                            <div className={`usage-bar${usageClass}`}>
                                <span style={{ width: `${usagePct}%` }} />
                            </div>
                            <p className="tiny">{t('settingsUsageNote')}</p>
                        </div>
                    </div>
                </section>

                <section className="paper settings-card" id="settings-language">
                    <div className="settings-card-body">
                        <h2>{t('settingsNavLanguage')}</h2>
                        <p className="settings-desc">{t('settingsLanguageDesc')}</p>
                        <div className="form-grid" style={{ marginTop: 14 }}>
                            <label className="form-field">
                                <span className="field-label">
                                    {t('settingsInterfaceLanguage')}
                                </span>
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

                <ProgressDashboard onToast={onToast} />

                <section className="paper settings-card" id="settings-quests">
                    <div className="settings-card-body">
                        <div className="settings-card-head">
                            <div>
                                <h2>{t('settingsNavQuests')}</h2>
                                <p className="settings-desc">
                                    {customQuests.length === 1
                                        ? t('settingsQuestsDescOne', { count: customQuests.length })
                                        : t('settingsQuestsDescOther', {
                                              count: customQuests.length,
                                          })}{' '}
                                    · {t('settingsShippedQuests', { count: defaultQuests.length })}
                                </p>
                            </div>
                            <button className="text-link" type="button" onClick={onNavigateHome}>
                                {t('settingsManageLibrary')}
                            </button>
                        </div>

                        {customQuests.length === 0 ? (
                            <p className="tiny" style={{ marginTop: 12 }}>
                                {t('settingsQuestEmpty')}
                            </p>
                        ) : (
                            <div className="quest-manage-list">
                                {customQuests.map((quest) => {
                                    const name = getLocalizedString(quest.name, language);
                                    const enName = getLocalizedString(quest.name, 'en');
                                    return (
                                        <div className="quest-manage-row" key={enName}>
                                            <div className="quest-manage-main">
                                                <input
                                                    className="quest-pack-check"
                                                    type="checkbox"
                                                    data-pack-quest={enName}
                                                    checked={selectedQuestNames.includes(enName)}
                                                    onChange={(event) =>
                                                        toggleQuestSelection(
                                                            enName,
                                                            event.target.checked
                                                        )
                                                    }
                                                    aria-label={t('questPackSelectQuestAria', {
                                                        name,
                                                    })}
                                                />
                                                <div>
                                                    <strong>{name}</strong>
                                                    <span className="tiny">
                                                        {t('settingsSpaceCustom', {
                                                            count:
                                                                quest.board?.locations?.length || 0,
                                                        })}
                                                    </span>
                                                </div>
                                            </div>
                                            <div
                                                className="settings-save-row"
                                                style={{ marginTop: 0 }}
                                            >
                                                {isMakerModeEnabled && (
                                                    <button
                                                        className="icon-btn"
                                                        type="button"
                                                        aria-label={t('settingsEditQuest', {
                                                            name,
                                                        })}
                                                        onClick={() => onEditQuest(quest)}
                                                    >
                                                        <Icon name="edit" />
                                                    </button>
                                                )}
                                                <button
                                                    className="icon-btn"
                                                    type="button"
                                                    aria-label={t('settingsCopyJsonFor', { name })}
                                                    onClick={() => copyQuestJson(quest)}
                                                >
                                                    <Icon name="audit" />
                                                </button>
                                                <button
                                                    className="icon-btn"
                                                    type="button"
                                                    aria-label={t('settingsDownloadQuest', {
                                                        name,
                                                    })}
                                                    onClick={() => downloadQuestJson(quest)}
                                                >
                                                    <Icon name="import" />
                                                </button>
                                                <button
                                                    className="icon-btn"
                                                    type="button"
                                                    aria-label={t('settingsDeleteQuestAria', {
                                                        name,
                                                    })}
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

                        {customQuests.length > 0 ? (
                            <div className="quest-pack-builder">
                                <h3>{t('questPackTitle')}</h3>
                                <p className="settings-desc">{t('questPackDesc')}</p>
                                <div className="form-grid">
                                    <label className="form-field">
                                        <span className="field-label">
                                            {t('questPackNameLabel')}
                                        </span>
                                        <input
                                            id="quest-pack-name"
                                            className="text-input"
                                            type="text"
                                            value={packName}
                                            onChange={(event) => setPackName(event.target.value)}
                                            placeholder={t('questPackNamePlaceholder')}
                                        />
                                    </label>
                                    <label className="form-field">
                                        <span className="field-label">
                                            {t('questPackDescriptionLabel')}
                                        </span>
                                        <input
                                            id="quest-pack-description"
                                            className="text-input"
                                            type="text"
                                            value={packDescription}
                                            onChange={(event) =>
                                                setPackDescription(event.target.value)
                                            }
                                            placeholder={t('questPackDescriptionPlaceholder')}
                                        />
                                    </label>
                                </div>
                                <div className="quest-pack-actions">
                                    <span className="tiny" id="quest-pack-selected">
                                        {t('questPackSelected', {
                                            count: selectedQuestNames.length,
                                        })}
                                    </span>
                                    <button
                                        className="btn btn-paper btn-sm"
                                        id="export-quest-pack"
                                        data-action="export-quest-pack"
                                        type="button"
                                        onClick={handleExportPack}
                                        disabled={selectedQuestNames.length === 0}
                                    >
                                        <Icon name="import" />
                                        {t('questPackExport')}
                                    </button>
                                </div>
                            </div>
                        ) : null}
                    </div>
                </section>

                <section className="paper settings-card" id="settings-data">
                    <div className="settings-card-body">
                        <h2>{t('settingsDataTitle')}</h2>
                        <p className="settings-desc">{t('settingsDataDesc')}</p>
                        <div className="backup-panel" id="backup-panel">
                            <h3>{t('backupTitle')}</h3>
                            <p className="tiny">{t('backupDesc')}</p>
                            <label className="settings-checkbox-row" htmlFor="backup-include-audit">
                                <input
                                    id="backup-include-audit"
                                    type="checkbox"
                                    checked={includeAuditLogs}
                                    onChange={(event) => setIncludeAuditLogs(event.target.checked)}
                                />
                                <span>{t('backupIncludeAudit')}</span>
                            </label>
                            <div className="backup-actions">
                                <button
                                    className="btn btn-paper btn-sm"
                                    id="export-backup-btn"
                                    data-action="export-backup"
                                    type="button"
                                    onClick={handleExportBackup}
                                >
                                    <Icon name="import" />
                                    {t('backupExportButton')}
                                </button>
                                <div className="backup-restore-pick">
                                    <input
                                        ref={fileInputRef}
                                        id="backup-file-input"
                                        className="sr-only"
                                        type="file"
                                        accept=".json,application/json"
                                        aria-label={t('backupRestoreLabel')}
                                        onChange={handleBackupFileChange}
                                    />
                                    <button
                                        className="btn btn-secondary btn-sm"
                                        id="choose-backup-btn"
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <Icon name="import" />
                                        {t('backupRestoreChooseFile')}
                                    </button>
                                </div>
                            </div>
                            {backupError ? (
                                <p className="backup-error" id="backup-error" role="status">
                                    {backupError}
                                </p>
                            ) : null}
                            {pendingBackup ? (
                                <div className="backup-pending" id="backup-restore-pending">
                                    <p className="backup-ready" id="backup-restore-ready">
                                        {t('backupRestoreReady', {
                                            quests: pendingBackup.available.customQuests,
                                            saves: pendingBackup.available.activeSaves,
                                            history: pendingBackup.available.finishedHistory,
                                            logs: pendingBackup.available.auditLogs,
                                        })}
                                    </p>
                                    {pendingBackup.available.auditLogs > 0 && !includeAuditLogs ? (
                                        <p className="tiny backup-note">
                                            {t('backupAuditSkippedNote')}
                                        </p>
                                    ) : null}
                                    <fieldset className="backup-mode-group">
                                        <legend>{t('backupRestoreModeLegend')}</legend>
                                        <label className="backup-mode-option">
                                            <input
                                                type="radio"
                                                name="backup-restore-mode"
                                                value="merge"
                                                id="backup-mode-merge"
                                                checked={restoreMode === 'merge'}
                                                onChange={() => setRestoreMode('merge')}
                                            />
                                            <span>
                                                <strong>{t('backupRestoreModeMerge')}</strong>
                                                <span className="tiny">
                                                    {t('backupRestoreModeMergeDesc')}
                                                </span>
                                            </span>
                                        </label>
                                        <label className="backup-mode-option">
                                            <input
                                                type="radio"
                                                name="backup-restore-mode"
                                                value="replace"
                                                id="backup-mode-replace"
                                                checked={restoreMode === 'replace'}
                                                onChange={() => setRestoreMode('replace')}
                                            />
                                            <span>
                                                <strong>{t('backupRestoreModeReplace')}</strong>
                                                <span className="tiny">
                                                    {t('backupRestoreModeReplaceDesc')}
                                                </span>
                                            </span>
                                        </label>
                                    </fieldset>
                                    <div className="backup-actions">
                                        <button
                                            className="btn btn-primary btn-sm"
                                            id="restore-backup-btn"
                                            data-action="restore-backup"
                                            type="button"
                                            disabled={restoreBusy}
                                            onClick={handleRestoreBackup}
                                        >
                                            {t('backupRestoreButton')}
                                        </button>
                                        <button
                                            className="btn btn-paper btn-sm"
                                            id="cancel-backup-btn"
                                            type="button"
                                            disabled={restoreBusy}
                                            onClick={clearPendingBackup}
                                        >
                                            {t('backupRestoreCancel')}
                                        </button>
                                    </div>
                                </div>
                            ) : null}
                            {restoreSummary ? (
                                <div
                                    className="backup-summary"
                                    id="backup-restore-summary"
                                    role="status"
                                >
                                    <strong>{t('backupSummaryTitle')}</strong>
                                    <p className="tiny">
                                        {t('backupSummaryTotals', {
                                            restored: restoreSummary.totalRestored,
                                            skipped: restoreSummary.skipped,
                                        })}
                                    </p>
                                    <p className="tiny">
                                        {t('backupSummaryBreakdown', {
                                            settings: restoreSummary.restored.settings,
                                            quests: restoreSummary.restored.customQuests,
                                            saves: restoreSummary.restored.activeSaves,
                                            history: restoreSummary.restored.finishedHistory,
                                            stats: restoreSummary.restored.stats,
                                            prefs: restoreSummary.restored.preferences,
                                            logs: restoreSummary.restored.auditLogs,
                                        })}
                                    </p>
                                    {restoreSummary.warnings.includes('localOnly') ? (
                                        <p className="tiny backup-note">
                                            {t('backupWarningLocalOnly')}
                                        </p>
                                    ) : null}
                                </div>
                            ) : null}
                        </div>
                        <div className="backup-danger-zone">
                            <div className="danger-row">
                                <div>
                                    <strong>{t('settingsReplayTour')}</strong>
                                    <p className="tiny">{t('settingsReplayTourDesc')}</p>
                                </div>
                                <button
                                    className="btn btn-secondary"
                                    id="replayTourBtn"
                                    type="button"
                                    onClick={() => onboardingService.reset()}
                                >
                                    {t('settingsReplayTour')}
                                </button>
                            </div>
                            <div className="danger-row">
                                <div>
                                    <strong>{t('settingsResetCoach')}</strong>
                                    <p className="tiny">{t('settingsResetCoachDesc')}</p>
                                </div>
                                <button
                                    className="btn btn-secondary"
                                    id="resetCoachBtn"
                                    type="button"
                                    onClick={() => {
                                        helpService.resetCoach();
                                        onToast(t('settingsCoachResetToast'));
                                    }}
                                >
                                    {t('settingsResetCoachButton')}
                                </button>
                            </div>
                            <div className="danger-row">
                                <div>
                                    <strong>{t('settingsResetTitle')}</strong>
                                    <p className="tiny">{t('settingsResetBody')}</p>
                                </div>
                                <button
                                    className="btn btn-danger-ghost"
                                    id="resetBtn"
                                    type="button"
                                    onClick={handleResetApp}
                                >
                                    {t('settingsResetButton')}
                                </button>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default SettingsScreen;
