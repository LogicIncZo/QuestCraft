import React, { useEffect, useRef, useState } from 'react';
import type { QuestConfig } from '../types';
import { Icon } from './Icon';
import { normalizeQuestConfig, QuestValidationError } from '../utils/questView';

interface ImportQuestModalProps {
    open: boolean;
    onClose: () => void;
    onImported: (config: QuestConfig) => void;
}

const ImportQuestModal: React.FC<ImportQuestModalProps> = ({ open, onClose, onImported }) => {
    const [url, setUrl] = useState('');
    const [json, setJson] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const urlRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!open) return;
        setError('');
        setLoading(false);
        urlRef.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const importRaw = (raw: unknown) => {
        try {
            const config = normalizeQuestConfig(raw);
            setUrl('');
            setJson('');
            setError('');
            onImported(config);
            onClose();
        } catch (err) {
            if (err instanceof QuestValidationError) setError(err.message);
            else setError('Could not read that quest file. Check its JSON structure.');
        }
    };

    const submit = async (source: 'url' | 'json' | 'either' = 'either') => {
        if (loading) return;
        const urlValue = url.trim();
        const jsonValue = json.trim();
        if (!urlValue && !jsonValue) {
            setError('Add a quest URL or paste quest JSON first.');
            return;
        }
        if (source === 'url' && !urlValue) {
            setError('Paste a quest URL first, or use the JSON box below.');
            return;
        }

        if (jsonValue && source !== 'url') {
            let parsed: unknown;
            try {
                parsed = JSON.parse(jsonValue);
            } catch {
                setError('That is not valid JSON yet. Check for a missing quote, comma, or brace.');
                return;
            }
            importRaw(parsed);
            return;
        }

        if (!urlValue) {
            setError('Add a quest URL or paste quest JSON first.');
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
                setError('That link did not return quest JSON.');
                return;
            }
            importRaw(parsed);
        } catch (err: any) {
            console.error('Failed to load quest from URL', err);
            setError('Could not load that URL. Check the link or paste the quest JSON below.');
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
                className="paper modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="import-title"
            >
                <div className="paper-band accent-brass" />
                <div className="modal-body">
                    <div className="modal-head">
                        <div>
                            <p className="kicker">Add to shelf</p>
                            <h2 id="import-title">Import a quest</h2>
                        </div>
                        <button
                            className="icon-btn"
                            type="button"
                            aria-label="Close import dialog"
                            onClick={onClose}
                        >
                            <Icon name="close" />
                        </button>
                    </div>
                    <p className="settings-desc">
                        Paste a Gist or raw JSON URL, or drop the quest file contents below.
                    </p>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            submit('either');
                        }}
                    >
                        <label className="form-field">
                            <span className="field-label">Quest URL</span>
                            <div className="input-row">
                                <input
                                    ref={urlRef}
                                    className="text-input"
                                    type="url"
                                    value={url}
                                    onChange={(event) => setUrl(event.target.value)}
                                    placeholder="https://gist.github.com/…"
                                    aria-label="Quest URL"
                                />
                                <button
                                    className="btn btn-paper btn-sm"
                                    type="button"
                                    onClick={() => submit('url')}
                                    disabled={loading}
                                >
                                    {loading ? 'Loading…' : 'Load'}
                                </button>
                            </div>
                        </label>
                        <div className="or-rule">
                            <span>or paste JSON</span>
                        </div>
                        <label className="form-field">
                            <span className="field-label">Quest JSON</span>
                            <textarea
                                className="text-input mono-input"
                                rows={5}
                                value={json}
                                onChange={(event) => setJson(event.target.value)}
                                placeholder='{ "name": { "en": "My quest" }, … }'
                                aria-label="Quest JSON"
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
                                Cancel
                            </button>
                            <button
                                className="btn btn-primary btn-sm"
                                type="submit"
                                disabled={loading}
                            >
                                Add to shelf
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default ImportQuestModal;
