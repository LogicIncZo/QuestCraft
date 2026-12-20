import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import showdown from 'showdown';
import type { ChatMessage, Page, QuestConfig } from '../types';
import { Icon } from './Icon';
import { aiConnectivityService, CONNECTIVITY_UPDATED_EVENT } from '../services/aiConnectivityService';
import { settingsService, SETTINGS_UPDATED_EVENT, PROVIDER_CONFIGS } from '../services/settingsService';
import { statsService, STATS_UPDATED_EVENT } from '../services/statsService';
import { auditLogService, AUDIT_LOG_UPDATED_EVENT } from '../services/auditLogService';
import { chatManager, loadPrompt } from '../services/aiService';
import { DOC_LINKS } from '../constants';
import { fetchTextAsset } from '../utils/staticAssets';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { getLocalizedString } from '../utils/localization';
import { formatNumber } from '../utils/table';
import { useTranslation } from '../services/i18n';

const converter = new showdown.Converter({
    ghCompatibleHeaderId: true,
    simpleLineBreaks: true,
    tables: true,
});

interface AiDrawerProps {
    open: boolean;
    onClose: () => void;
    page: Page;
    questConfig: QuestConfig | null;
    draftQuest: QuestConfig | null;
    onApplyQuestUpdate: (config: QuestConfig) => void;
    onOpenSettings: () => void;
}

const providerStatus = (providerId: string, connected: boolean) => {
    const config = PROVIDER_CONFIGS[providerId as keyof typeof PROVIDER_CONFIGS];
    const name = providerId === 'community' ? 'Community Gateway' : config?.name || 'AI provider';
    if (providerId === 'community') {
        return {
            name,
            subtitle: connected
                ? 'Free tier · connected · resilient chain'
                : 'Free tier · offline · cannot reach the gateway',
        };
    }
    return {
        name,
        subtitle: connected
            ? 'Connected · key kept in this tab only'
            : 'Offline · check your key and connection in Settings',
    };
};

const relativeTime = (iso: string): string => {
    const diff = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diff) || diff < 0) return 'just now';
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    return `${Math.floor(hours / 24)} d ago`;
};

const AiDrawer: React.FC<AiDrawerProps> = ({
    open,
    onClose,
    page,
    questConfig,
    draftQuest,
    onApplyQuestUpdate,
    onOpenSettings,
}) => {
    const { t } = useTranslation();
    const closeRef = useRef<HTMLButtonElement>(null);
    const chatInputRef = useRef<HTMLInputElement>(null);
    const chatEndRef = useRef<HTMLDivElement>(null);

    const [connected, setConnected] = useState(aiConnectivityService.isConnected());
    const [aiSettings, setAiSettings] = useState(settingsService.getAiSettings());
    const [usage, setUsage] = useState(statsService.getTokenUsage());
    const [logs, setLogs] = useState(auditLogService.getLogs());
    const [inline, setInline] = useState<'chat' | 'audit' | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [systemInstruction, setSystemInstruction] = useState('');
    const [welcomeMessage, setWelcomeMessage] = useState('');
    const [appliedUpdates, setAppliedUpdates] = useState<Set<string>>(new Set());

    const isChatEnabled =
        aiSettings.providerId === 'gemini' || aiSettings.providerId === 'community';
    const status = providerStatus(aiSettings.providerId, connected);
    const usagePct = usage.limit > 0 ? Math.min(100, (usage.used / usage.limit) * 100) : 0;

    useEffect(() => {
        const onConnectivity = () => setConnected(aiConnectivityService.isConnected());
        const onSettings = () => setAiSettings(settingsService.getAiSettings());
        const onStats = () => setUsage(statsService.getTokenUsage());
        const onAudit = () => setLogs(auditLogService.getLogs());
        window.addEventListener(CONNECTIVITY_UPDATED_EVENT, onConnectivity);
        window.addEventListener(SETTINGS_UPDATED_EVENT, onSettings);
        window.addEventListener(STATS_UPDATED_EVENT, onStats);
        window.addEventListener(AUDIT_LOG_UPDATED_EVENT, onAudit);
        return () => {
            window.removeEventListener(CONNECTIVITY_UPDATED_EVENT, onConnectivity);
            window.removeEventListener(SETTINGS_UPDATED_EVENT, onSettings);
            window.removeEventListener(STATS_UPDATED_EVENT, onStats);
            window.removeEventListener(AUDIT_LOG_UPDATED_EVENT, onAudit);
        };
    }, []);

    useEffect(() => {
        if (!open) return;
        setConnected(aiConnectivityService.isConnected());
        setAiSettings(settingsService.getAiSettings());
        setUsage(statsService.getTokenUsage());
        setLogs(auditLogService.getLogs());
        closeRef.current?.focus();
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    // Build the chat context from the current screen, matching the old chat drawer.
    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        const updateContext = async () => {
            try {
                if (page === 'maker' && draftQuest) {
                    const draftQuestJson = JSON.stringify(draftQuest, null, 2);
                    const instruction = await loadPrompt('prompts/chat-maker.txt', {
                        draftQuestJson,
                    });
                    if (cancelled) return;
                    setSystemInstruction(instruction);
                    setWelcomeMessage(t('chatWelcomeMaker'));
                } else if (page === 'game' && questConfig) {
                    const questConfigJson = JSON.stringify(questConfig, null, 2);
                    const instruction = await loadPrompt('prompts/chat-game.txt', {
                        questName: getLocalizedString(questConfig.name, 'en'),
                        questDescription: getLocalizedString(questConfig.description, 'en'),
                        questConfigJson,
                    });
                    if (cancelled) return;
                    setSystemInstruction(instruction);
                    setWelcomeMessage(t('chatWelcomeGame'));
                } else {
                    const docContents = await Promise.all(
                        DOC_LINKS.map((link) =>
                            fetchTextAsset(`/docs/${link.id}.md`).catch(() => '')
                        )
                    );
                    const instruction = await loadPrompt('prompts/chat-general.txt', {
                        docsContext: docContents.join('\n\n---\n\n'),
                    });
                    if (cancelled) return;
                    setSystemInstruction(instruction);
                    setWelcomeMessage(t('chatWelcomeGeneral'));
                }
            } catch (error) {
                console.error('Failed to build chat context', error);
                if (!cancelled) {
                    setSystemInstruction('');
                    setWelcomeMessage(t('chatWelcomeGeneral'));
                }
            }
        };
        updateContext();
        return () => {
            cancelled = true;
        };
    }, [open, page, questConfig, draftQuest, t]);

    useEffect(() => {
        if (open && systemInstruction) {
            chatManager.initialize(systemInstruction);
            setMessages([
                { id: 'system-welcome', role: 'system', content: welcomeMessage },
            ]);
            setAppliedUpdates(new Set());
        }
    }, [systemInstruction, welcomeMessage, open]);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView?.({ block: 'end' });
    }, [messages, inline]);

    const toggleInline = useCallback((panel: 'chat' | 'audit') => {
        setInline((prev) => {
            const next = prev === panel ? null : panel;
            if (next === 'chat') {
                window.setTimeout(() => chatInputRef.current?.focus(), 0);
            }
            return next;
        });
    }, []);

    const handleSend = useCallback(
        async (event: React.FormEvent) => {
            event.preventDefault();
            if (!input.trim() || isLoading || !isChatEnabled) return;

            const chatHistory: { role: 'user' | 'model'; content: string }[] = messages
                .filter((m) => m.role === 'user' || m.role === 'model')
                .map((m) => ({ role: m.role as 'user' | 'model', content: m.content }));

            const userInput: ChatMessage = {
                id: `user-${Date.now()}`,
                role: 'user',
                content: input,
            };
            const prompt = input;
            setMessages((prev) => [...prev, userInput]);
            setInput('');
            setIsLoading(true);

            const modelResponseId = `model-${Date.now()}`;
            setMessages((prev) => [...prev, { id: modelResponseId, role: 'model', content: '' }]);

            try {
                const stream = chatManager.sendMessageStream(prompt, chatHistory);
                let fullResponseText = '';
                for await (const chunk of stream) {
                    fullResponseText += chunk;
                    setMessages((prev) =>
                        prev.map((msg) =>
                            msg.id === modelResponseId
                                ? { ...msg, content: fullResponseText }
                                : msg
                        )
                    );
                }

                const startMarker = '[JSON_UPDATE_START]';
                const endMarker = '[JSON_UPDATE_END]';
                const startIndex = fullResponseText.indexOf(startMarker);
                const endIndex = fullResponseText.indexOf(endMarker);
                let finalContent = fullResponseText;
                let questUpdateJson: QuestConfig | undefined;

                if (
                    page === 'maker' &&
                    startIndex !== -1 &&
                    endIndex !== -1 &&
                    endIndex > startIndex
                ) {
                    const jsonString = fullResponseText
                        .substring(startIndex + startMarker.length, endIndex)
                        .trim();
                    const textBefore = fullResponseText.substring(0, startIndex).trim();
                    const textAfter = fullResponseText
                        .substring(endIndex + endMarker.length)
                        .trim();
                    finalContent = `${textBefore}\n${textAfter}`.trim();
                    try {
                        questUpdateJson = JSON.parse(jsonString);
                    } catch (err) {
                        console.error('Failed to parse JSON from chat response:', err);
                        finalContent = fullResponseText;
                    }
                }

                setMessages((prev) =>
                    prev.map((msg) =>
                        msg.id === modelResponseId
                            ? { ...msg, content: finalContent, updatedQuestJson: questUpdateJson }
                            : msg
                    )
                );
            } catch (error: any) {
                console.error(error);
                const detail = error?.message ? `: ${error.message}` : '';
                setMessages((prev) =>
                    prev.map((msg) =>
                        msg.id === modelResponseId
                            ? { ...msg, content: `${t('error')}${detail}` }
                            : msg
                    )
                );
            } finally {
                setIsLoading(false);
            }
        },
        [input, isLoading, isChatEnabled, messages, page, t]
    );

    const handleOpenSettings = useCallback(() => {
        onClose();
        onOpenSettings();
    }, [onClose, onOpenSettings]);

    const recentLogs = useMemo(() => logs.slice(0, 2), [logs]);

    return (
        <>
            <div
                className="drawer-backdrop"
                hidden={!open}
                onClick={onClose}
                aria-hidden="true"
            />
            <aside
                className="ai-drawer"
                id="aiDrawer"
                aria-label="AI panel"
                hidden={!open}
                role="dialog"
                aria-modal="true"
            >
                <header className="drawer-head">
                    <div>
                        <p className="kicker">Assistant</p>
                        <h2>AI at the table</h2>
                    </div>
                    <button
                        ref={closeRef}
                        className="icon-btn"
                        type="button"
                        aria-label="Close AI panel"
                        onClick={onClose}
                    >
                        <Icon name="close" />
                    </button>
                </header>
                <div className="drawer-body">
                    <div className="drawer-status">
                        <div className="drawer-status-icon">
                            <Icon name="spark" />
                        </div>
                        <div>
                            <strong>{status.name}</strong>
                            <p className="tiny">{status.subtitle}</p>
                        </div>
                        <span className={`status-pill small${connected ? '' : ' offline'}`}>
                            <span className={`status-dot${connected ? '' : ' offline'}`} />
                            {connected ? 'Ready' : 'Offline'}
                        </span>
                    </div>

                    <div className="drawer-usage">
                        <div className="usage-head">
                            <span className="field-label">Shared token usage</span>
                            <span className="mono">
                                {formatNumber(usage.used)} / {formatNumber(usage.limit)}
                            </span>
                        </div>
                        <div className="usage-bar">
                            <span style={{ width: `${usagePct}%` }} />
                        </div>
                    </div>

                    <div className="drawer-actions">
                        <button
                            className="drawer-row"
                            type="button"
                            aria-expanded={inline === 'chat'}
                            onClick={() => toggleInline('chat')}
                        >
                            <span className="drawer-row-icon">
                                <Icon name="chat" />
                            </span>
                            <span>
                                <strong>Open chat</strong>
                                <small>Ask about rules, the story, or your quest draft</small>
                            </span>
                            <Icon name="chevron" className="icon arrow" />
                        </button>
                        <button
                            className="drawer-row"
                            type="button"
                            aria-expanded={inline === 'audit'}
                            onClick={() => toggleInline('audit')}
                        >
                            <span className="drawer-row-icon">
                                <Icon name="audit" />
                            </span>
                            <span>
                                <strong>View audit log</strong>
                                <small>Every prompt and response sent to the provider</small>
                            </span>
                            <Icon name="chevron" className="icon arrow" />
                        </button>
                        <button className="drawer-row" type="button" onClick={handleOpenSettings}>
                            <span className="drawer-row-icon">
                                <Icon name="gear" />
                            </span>
                            <span>
                                <strong>Change model</strong>
                                <small>Community, Gemini, OpenAI-compatible, OpenRouter, NIM</small>
                            </span>
                            <Icon name="arrow" className="icon arrow" />
                        </button>
                    </div>

                    {inline === 'chat' && (
                        <section className="drawer-inline" aria-label="Chat with QuestCraft">
                            <div className="drawer-inline-head">
                                <span>Chat with QuestCraft</span>
                                <button
                                    className="drawer-inline-close"
                                    type="button"
                                    aria-label="Close chat"
                                    onClick={() => setInline(null)}
                                >
                                    <Icon name="close" />
                                </button>
                            </div>
                            {!isChatEnabled && (
                                <p className="tiny" style={{ marginBottom: 8 }}>
                                    {t('chatUnavailable')}
                                </p>
                            )}
                            <div className="chat-log" aria-live="polite">
                                {messages.map((msg) => (
                                    <React.Fragment key={msg.id}>
                                        {msg.role === 'system' ? (
                                            <div className="chat-msg system">{msg.content}</div>
                                        ) : (
                                            <div className={`chat-msg ${msg.role === 'user' ? 'user' : 'ai'}`}>
                                                <div
                                                    className="prose"
                                                    dangerouslySetInnerHTML={{
                                                        __html:
                                                            sanitizeHtml(
                                                                converter.makeHtml(msg.content)
                                                            ) ||
                                                            (isLoading && msg.role === 'model'
                                                                ? '…'
                                                                : ''),
                                                    }}
                                                />
                                                {msg.updatedQuestJson && page === 'maker' && (
                                                    <div style={{ marginTop: 8 }}>
                                                        <button
                                                            className="btn btn-dark btn-sm"
                                                            type="button"
                                                            disabled={appliedUpdates.has(msg.id)}
                                                            onClick={() => {
                                                                onApplyQuestUpdate(
                                                                    msg.updatedQuestJson as QuestConfig
                                                                );
                                                                setAppliedUpdates((prev) =>
                                                                    new Set(prev).add(msg.id)
                                                                );
                                                            }}
                                                        >
                                                            {appliedUpdates.has(msg.id)
                                                                ? t('changesApplied')
                                                                : t('applyChanges')}
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </React.Fragment>
                                ))}
                                <div ref={chatEndRef} />
                            </div>
                            <form className="chat-form" autoComplete="off" onSubmit={handleSend}>
                                <input
                                    ref={chatInputRef}
                                    type="text"
                                    value={input}
                                    onChange={(event) => setInput(event.target.value)}
                                    placeholder={t('chatPlaceholder')}
                                    aria-label="Message the assistant"
                                    disabled={isLoading || !isChatEnabled}
                                />
                                <button
                                    className="btn btn-dark btn-sm"
                                    type="submit"
                                    disabled={isLoading || !input.trim() || !isChatEnabled}
                                >
                                    {isLoading ? 'Sending…' : 'Send'}
                                </button>
                            </form>
                        </section>
                    )}

                    {inline === 'audit' && (
                        <section className="drawer-inline" aria-label="AI audit log">
                            <div className="drawer-inline-head">
                                <span>Audit log · this browser</span>
                                <button
                                    className="drawer-inline-close"
                                    type="button"
                                    aria-label="Close audit log"
                                    onClick={() => setInline(null)}
                                >
                                    <Icon name="close" />
                                </button>
                            </div>
                            {logs.length === 0 ? (
                                <p className="tiny">
                                    No AI requests yet. Prompts and responses appear here after you
                                    use the table, maker, or chat.
                                </p>
                            ) : (
                                logs.slice(0, 12).map((log) => (
                                    <div className="audit-row" key={log.id}>
                                        <span>
                                            {log.mode}
                                            {log.error ? ' · failed' : ''}
                                        </span>
                                        <span>
                                            {relativeTime(log.timestamp)}
                                            {log.inputTokens || log.outputTokens
                                                ? ` · ${formatNumber(
                                                      (log.inputTokens || 0) + (log.outputTokens || 0)
                                                  )} tok`
                                                : ''}
                                        </span>
                                    </div>
                                ))
                            )}
                            <p className="tiny">Every prompt and response is kept on this device only.</p>
                        </section>
                    )}

                    <div className="drawer-section">
                        <div className="drawer-section-head">Recent activity</div>
                        {recentLogs.length === 0 ? (
                            <div className="activity-row">
                                <span
                                    className={`activity-dot${connected ? ' ok' : ' offline'}`}
                                />
                                <div>
                                    <strong>{connected ? 'Ready at the table' : 'AI offline'}</strong>
                                    <p className="tiny">
                                        {status.name} · {connected ? 'connected' : 'offline'}
                                    </p>
                                </div>
                            </div>
                        ) : (
                            recentLogs.map((log) => (
                                <div className="activity-row" key={log.id}>
                                    <span
                                        className={`activity-dot${log.error ? ' error' : ' ok'}`}
                                    />
                                    <div>
                                        <strong>{log.mode}{log.error ? ' · failed' : ''}</strong>
                                        <p className="tiny">
                                            {relativeTime(log.timestamp)}
                                            {log.error
                                                ? ` · ${log.error}`
                                                : log.model
                                                  ? ` · ${log.model}`
                                                  : ''}
                                        </p>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </aside>
        </>
    );
};

export default AiDrawer;
