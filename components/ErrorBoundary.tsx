import React from 'react';
import { useTranslation } from '../services/i18n';
import { logger } from '../services/logger';
import { clearLargeRecords } from '../services/persistenceAdapter';

interface ErrorBoundaryProps {
    children: React.ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
}

const ErrorFallback: React.FC<{ onReset: () => void }> = ({ onReset }) => {
    const { t } = useTranslation();
    return (
        <main className="error-fallback" role="alert">
            <div className="paper error-fallback-card">
                <div className="paper-band accent-brass" />
                <div className="error-fallback-body">
                    <p className="kicker">{t('errorBoundaryKicker')}</p>
                    <h1>{t('errorBoundaryTitle')}</h1>
                    <p>{t('errorBoundaryBody')}</p>
                    <div className="error-fallback-actions">
                        <button
                            className="btn btn-primary"
                            type="button"
                            onClick={() => window.location.reload()}
                        >
                            {t('errorBoundaryReload')}
                        </button>
                        <button className="btn btn-secondary" type="button" onClick={onReset}>
                            {t('errorBoundaryReset')}
                        </button>
                    </div>
                </div>
            </div>
        </main>
    );
};

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    override state: ErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    override componentDidCatch(error: Error, info: React.ErrorInfo): void {
        logger.error('[ErrorBoundary] Unhandled render error', error, info.componentStack);
    }

    handleReset = (): void => {
        try {
            for (const storage of [localStorage, sessionStorage]) {
                Object.keys(storage)
                    .filter((key) => key.startsWith('questcraft-'))
                    .forEach((key) => storage.removeItem(key));
            }
        } catch (error) {
            logger.error('[ErrorBoundary] Failed to clear local data', error);
        }
        void clearLargeRecords();
        window.location.reload();
    };

    override render(): React.ReactNode {
        if (this.state.hasError) {
            return <ErrorFallback onReset={this.handleReset} />;
        }
        return this.props.children;
    }
}

export default ErrorBoundary;
