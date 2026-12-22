import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from '../services/i18n';

export interface ConfirmOptions {
    title?: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    /** Visual treatment of the confirm action. Destructive is the safe default. */
    tone?: 'danger' | 'primary';
}

const EXIT_ANIMATION_MS = 300;
const TITLE_ID = 'confirm-dialog-title';
const MESSAGE_ID = 'confirm-dialog-message';

const getFocusable = (): HTMLElement[] =>
    Array.from<HTMLElement>(
        document.querySelector<HTMLElement>('[data-confirm-panel]')?.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        ) ?? []
    ).filter((el: HTMLElement) => !el.hasAttribute('disabled'));

const ConfirmDialog: React.FC<{
    options: ConfirmOptions;
    visible: boolean;
    panelRef: React.RefObject<HTMLDivElement | null>;
    onSettle: (result: boolean) => void;
}> = ({ options, visible, panelRef, onSettle }) => {
    const { t } = useTranslation();

    return (
        <div
            className="modal-backdrop"
            style={{
                opacity: visible ? 1 : 0,
                transition: 'opacity 0.2s ease',
            }}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={options.title ? TITLE_ID : MESSAGE_ID}
            aria-describedby={MESSAGE_ID}
        >
            <div
                className="absolute inset-0"
                onClick={() => {
                    if (options.tone === 'primary') onSettle(false);
                }}
                aria-hidden="true"
            />

            <div
                ref={panelRef}
                data-confirm-panel
                className="paper modal"
                style={{
                    position: 'relative',
                    transform: visible ? 'scale(1)' : 'scale(0.97)',
                    transition: 'transform 0.2s ease',
                }}
            >
                <div className="paper-band accent-brass" />
                <div className="modal-body">
                    <div className="modal-head">
                        <div>
                            <p className="kicker">Please confirm</p>
                            <h2 id={TITLE_ID}>{options.title ?? 'Are you sure?'}</h2>
                        </div>
                    </div>
                    <p id={MESSAGE_ID} className="settings-desc">
                        {options.message}
                    </p>
                    <div className="modal-actions">
                        <button
                            type="button"
                            onClick={() => onSettle(false)}
                            className="btn btn-paper btn-sm"
                        >
                            {options.cancelLabel ?? t('close')}
                        </button>
                        <button
                            type="button"
                            onClick={() => onSettle(true)}
                            className={`btn ${options.tone === 'primary' ? 'btn-primary' : 'btn-danger'} btn-sm`}
                        >
                            {options.confirmLabel ?? t('continue')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

interface ConfirmDialogContextValue {
    confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmDialogContext = React.createContext<ConfirmDialogContextValue | undefined>(undefined);

export const useConfirmDialog = (): ConfirmDialogContextValue['confirm'] => {
    const context = useContext(ConfirmDialogContext);
    if (!context) {
        throw new Error('useConfirmDialog must be used within a ConfirmDialogProvider');
    }
    return context.confirm;
};

export const ConfirmDialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [options, setOptions] = useState<ConfirmOptions | null>(null);
    const [visible, setVisible] = useState(false);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const resolverRef = useRef<((result: boolean) => void) | null>(null);
    const hideTimerRef = useRef<number | null>(null);

    const confirm = useCallback((nextOptions: ConfirmOptions) => {
        return new Promise<boolean>((resolve) => {
            resolverRef.current?.(false);
            resolverRef.current = resolve;
            if (hideTimerRef.current !== null) {
                window.clearTimeout(hideTimerRef.current);
                hideTimerRef.current = null;
            }
            setOptions(nextOptions);
            window.requestAnimationFrame(() => setVisible(true));
        });
    }, []);

    const settle = useCallback((result: boolean) => {
        const resolver = resolverRef.current;
        resolverRef.current = null;
        resolver?.(result);
        setVisible(false);
        if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
        }
        hideTimerRef.current = window.setTimeout(() => setOptions(null), EXIT_ANIMATION_MS);
    }, []);

    useEffect(() => {
        if (!visible) return;
        const previouslyFocused = document.activeElement as HTMLElement | null;
        const first = getFocusable()[0];
        if (first) {
            first.focus();
        }
        return () => {
            previouslyFocused?.focus();
        };
    }, [visible]);

    useEffect(() => {
        if (!visible) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                // Capture phase + stopImmediatePropagation: this dialog sits above
                // drawers that also listen for Escape on document. Settle only the
                // topmost layer so the drawer beneath stays open (issue #95).
                e.stopImmediatePropagation();
                settle(false);
                return;
            }
            if (e.key !== 'Tab') return;
            const focusable = getFocusable();
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement as HTMLElement | null;
            if (e.shiftKey && (active === first || !panelRef.current?.contains(active))) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (active === last || !panelRef.current?.contains(active))) {
                e.preventDefault();
                first.focus();
            }
        };
        // Window capture, not document: for keydown dispatched at document,
        // same-node listeners run in registration order, so drawer handlers
        // registered earlier would still fire before this one. Capture on
        // window always precedes document listeners (issue #95).
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [visible, settle]);

    useEffect(() => {
        return () => {
            if (hideTimerRef.current !== null) {
                window.clearTimeout(hideTimerRef.current);
            }
            resolverRef.current?.(false);
        };
    }, []);

    return (
        <ConfirmDialogContext.Provider value={{ confirm }}>
            {children}
            {options && <ConfirmDialog options={options} visible={visible} panelRef={panelRef} onSettle={settle} />}
        </ConfirmDialogContext.Provider>
    );
};
