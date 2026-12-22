import React, { useEffect, useRef, useState } from 'react';
import type { QuestConfig } from '../types';
import { Icon } from './Icon';
import { normalizeQuestConfig, QuestValidationError } from '../utils/questView';
import { useTranslation } from '../services/i18n';
import {
    looksLikeQuestPack,
    QuestPackError,
    questPackErrorKey,
    type QuestPackImportResult,
} from '../services/questPackService';
import { useModalFocus } from './useModalFocus';

interface ImportQuestModalProps {
    open: boolean;
    onClose: () => void;
    onImported: (config: QuestConfig) => void;
    onImportPack?: (raw: unknown) => QuestPackImportResult;
}

const ImportQuestModal: React.FC<ImportQuestModalProps> = ({
    open,
    onClose,
    onImported,
    onImportPack,
}) => {
    const { t } = useTranslation();
    const [url, setUrl] = useState('');
    const [json, setJson] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [packSummary, setPackSummary] = useState<QuestPackImportResult | null>(null);
    const urlRef = useRef<HTMLInputElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);

    useModalFocus(open, panelRef, urlRef);

    useEffect(() => {
        if (!open) return;
        setError('');
        setLoading(false);
        setPackSummary(null);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const importRaw = (raw: unknown) => {
        if (looksLikeQuestPack(raw)) {
            if (!onImportPack) {
                setError(t('questPackErrorShape'));
                return;
            }
            try {
                const result = onImportPack(raw);
                setUrl('');
                setJson('');
                setError('');
                setPackSummary(result);
            } catch (err) {
                setPackSummary(null);
                if (err instanceof QuestPackError) {
                    setError(t(questPackErrorKey(err.code)));
                } else {
                    setError(t('importReadError'));
                }
            }
            return;
        }
        try {
            const config = normalizeQuestConfig(raw);
            setUrl('');
            setJson('');
            setError('');
            onImported(config);
            onClose();
        } catch (err) {
            if (err instanceof QuestValidationError) setError(err.message);
            else setError(t('importReadError'));
        }
    };

    const submit = async (source: 'url' | 'json' | 'either' = 'either') => {
        if (loading) return;
        setPackSummary(null);
        const urlValue = url.trim();
        const jsonValue = json.trim();
        if (!urlValue && !jsonValue) {
            setError(t('importMissingError'));
            return;
        }
        if (source === 'url' && !urlValue) {
            setError(t('importUrlMissingError'));
            return;
        }

        if (jsonValue && source !== 'url') {
            let parsed: unknown;
            try {
                parsed = JSON.parse(jsonValue);
            } catch {
                setError(t('importInvalidJsonError'));
                return;
            }
            importRaw(parsed);
            return;
        }

        if (!urlValue) {
            setError(t('importMissingError'));
            return;
        }

        setLoading(true);
        setError('');
        try {
            const response = await fetch(urlValue);
            if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
            const text = await response.text();
            let parsed: unknown;
            try {
                parsed = JSON.parse(text);
            } catch {
                setError(t('importNotJsonError'));
                return;
            }
            importRaw(parsed);
        } catch (err: any) {
            console.error('Failed to load quest from URL', err);
            setError(t('importUrlError'));
        } finally {
            setLoading(false);
        }
    };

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
                aria-labelledby="import-title"
                tabIndex={-1}
            >
                <div className="paper-band accent-brass" />
                <div className="modal-body">
                    <div className="modal-head">
                        <div>
                            <p className="kicker">{t('importAddToShelf')}</p>
                            <h2 id="import-title">{t('importTitle')}</h2>
                        </div>
                        <button
                            className="icon-btn"
                            type="button"
                            aria-label={t('importCloseDialog')}
                            onClick={onClose}
                        >
                            <Icon name="close" />
                        </button>
                    </div>
                    <p className="settings-desc">{t('importDescription')}</p>
                    <p className="tiny import-pack-hint">{t('importPackHint')}</p>
                    {packSummary ? (
                        <div className="import-pack-summary" role="status" data-import-summary="true">
                            <h3>{t('questPackSummaryTitle')}</h3>
                            <p className="import-pack-name">{packSummary.packName}</p>
                            <ul className="import-pack-counts">
                                <li data-summary="added">
                                    {t('questPackSummaryAdded', { count: packSummary.added })}
                                </li>
                                <li data-summary="skipped">
                                    {t('questPackSummarySkipped', {
                                        count: packSummary.skipped,
                                    })}
                                </li>
                                <li data-summary="failed">
                                    {t('questPackSummaryFailed', { count: packSummary.failed })}
                                </li>
                            </ul>
                            {packSummary.skippedNames.length ? (
                                <p className="tiny">
                                    {t('questPackSummarySkippedNames', {
                                        names: packSummary.skippedNames.join(', '),
                                    })}
                                </p>
                            ) : null}
                            {packSummary.failed > 0 ? (
                                <p className="tiny">
                                    {t('questPackSummaryFailedNote', {
                                        count: packSummary.failed,
                                    })}
                                </p>
                            ) : null}
                            <div className="modal-actions">
                                <button
                                    className="btn btn-primary btn-sm"
                                    type="button"
                                    data-action="import-pack-done"
                                    onClick={onClose}
                                >
                                    {t('importDone')}
                                </button>
                            </div>
                        </div>
                    ) : (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            submit('either');
                        }}
                    >
                        <label className="form-field">
                            <span className="field-label">{t('importQuestUrl')}</span>
                            <div className="input-row">
                                <input
                                    ref={urlRef}
                                    className="text-input"
                                    type="url"
                                    value={url}
                                    onChange={(event) => setUrl(event.target.value)}
                                    placeholder="https://gist.github.com/…"
                                    aria-label={t('importQuestUrl')}
                                />
                                <button
                                    className="btn btn-paper btn-sm"
                                    type="button"
                                    onClick={() => submit('url')}
                                    disabled={loading}
                                >
                                    {loading ? t('importLoading') : t('importLoad')}
                                </button>
                            </div>
                        </label>
                        <div className="or-rule">
                            <span>{t('importOrPasteJson')}</span>
                        </div>
                        <label className="form-field">
                            <span className="field-label">{t('importQuestJson')}</span>
                            <textarea
                                className="text-input mono-input"
                                rows={5}
                                value={json}
                                onChange={(event) => setJson(event.target.value)}
                                placeholder='{ "name": { "en": "My quest" }, … }'
                                aria-label={t('importQuestJson')}
                            />
                        </label>
                        <p className="form-error" role="alert" hidden={!error}>
                            {error}
                        </p>
                        <div className="modal-actions">
                            <button
                                className="btn btn-secondary btn-sm"
                                type="button"
                                onClick={onClose}
                            >
                                {t('importCancel')}
                            </button>
                            <button
                                className="btn btn-primary btn-sm"
                                type="submit"
                                disabled={loading}
                            >
                                {t('importAddToShelf')}
                            </button>
                        </div>
                    </form>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ImportQuestModal;
