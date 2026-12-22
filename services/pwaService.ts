import { logger } from './logger';

export const PWA_SERVICE_WORKER_URL = '/sw.js';

const pwaEnabled = (): boolean => {
    try {
        // Direct process.env reference so Vite's define replacement works.
        return process.env.PWA_ENABLED === 'true';
    } catch {
        return false;
    }
};

export interface PwaSetupEnvironment {
    enabled: boolean;
    hasController: boolean;
    register: (
        scriptURL: string,
        options?: RegistrationOptions
    ) => Promise<ServiceWorkerRegistration>;
    addControllerChangeListener: (listener: () => void) => void;
    reload: () => void;
}

/**
 * Shared service-worker setup used by the app and tests. Only production builds
 * enable it (via process.env.PWA_ENABLED). When an existing controller is
 * replaced by a newly deployed worker, reload once so users are not trapped on
 * stale HTML/JS; the very first install claims clients without a reload.
 */
export const setupServiceWorker = async (
    env: PwaSetupEnvironment
): Promise<ServiceWorkerRegistration | null> => {
    if (!env.enabled) return null;
    let reloadedForUpdate = false;
    env.addControllerChangeListener(() => {
        if (!env.hasController || reloadedForUpdate) return;
        reloadedForUpdate = true;
        env.reload();
    });
    try {
        return await env.register(PWA_SERVICE_WORKER_URL, { scope: '/' });
    } catch (error) {
        logger.error('[PWA] Service worker registration failed', error);
        return null;
    }
};

/** Register the production service worker when the build enables it. */
export const registerServiceWorker = (): Promise<ServiceWorkerRegistration | null> => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return Promise.resolve(null);
    }
    if (typeof navigator.serviceWorker === 'undefined') return Promise.resolve(null);
    const container = navigator.serviceWorker;
    return setupServiceWorker({
        enabled: pwaEnabled(),
        hasController: Boolean(container.controller),
        register: (scriptURL, options) => container.register(scriptURL, options),
        addControllerChangeListener: (listener) =>
            container.addEventListener('controllerchange', listener),
        reload: () => window.location.reload(),
    });
};
