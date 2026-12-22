import React, { useEffect, useState } from 'react';
import { useTranslation } from '../services/i18n';

const isOffline = (): boolean =>
    typeof navigator !== 'undefined' && navigator.onLine === false;

const OfflineBanner: React.FC = () => {
    const { t } = useTranslation();
    const [offline, setOffline] = useState(isOffline);

    useEffect(() => {
        const goOffline = () => setOffline(true);
        const goOnline = () => setOffline(false);
        window.addEventListener('offline', goOffline);
        window.addEventListener('online', goOnline);
        return () => {
            window.removeEventListener('offline', goOffline);
            window.removeEventListener('online', goOnline);
        };
    }, []);

    if (!offline) return null;

    return (
        <div className="offline-banner" role="status" aria-live="polite">
            {t('offlineBanner')}
        </div>
    );
};

export default OfflineBanner;
