import './styles/fonts.css';
import './styles/index.css';
import './styles/tokens.css';
import './styles/table.css';
import './styles/app.css';

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './services/i18n';
import ErrorBoundary from './components/ErrorBoundary';
import { installGlobalErrorReporting } from './services/clientErrorReporter';
import { registerServiceWorker } from './services/pwaService';

installGlobalErrorReporting();
void registerServiceWorker();

const rootElement = document.getElementById('root');
if (!rootElement) {
    throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
    <React.StrictMode>
        <LanguageProvider>
            <ErrorBoundary>
                <App />
            </ErrorBoundary>
        </LanguageProvider>
    </React.StrictMode>
);
