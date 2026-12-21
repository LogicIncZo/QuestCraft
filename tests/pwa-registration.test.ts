import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    registerServiceWorker,
    setupServiceWorker,
    PWA_SERVICE_WORKER_URL,
} from '../services/pwaService';
import { logger } from '../services/logger';

afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.PWA_ENABLED;
});

describe('PWA service worker registration (issue #116)', () => {
    it('does not register in dev or test when PWA is disabled', async () => {
        const register = vi.fn();
        const addControllerChangeListener = vi.fn();
        const reload = vi.fn();
        const result = await setupServiceWorker({
            enabled: false,
            hasController: true,
            register,
            addControllerChangeListener,
            reload,
        });
        expect(result).toBeNull();
        expect(register).not.toHaveBeenCalled();
        expect(addControllerChangeListener).not.toHaveBeenCalled();
        expect(reload).not.toHaveBeenCalled();
    });

    it('registers /sw.js at root scope and does not reload on first install', async () => {
        const registration = { scope: '/' } as unknown as ServiceWorkerRegistration;
        const register = vi.fn(async () => registration);
        let listener: (() => void) | null = null;
        const reload = vi.fn();
        const result = await setupServiceWorker({
            enabled: true,
            hasController: false,
            register,
            addControllerChangeListener: (cb) => {
                listener = cb;
            },
            reload,
        });
        expect(result).toBe(registration);
        expect(register).toHaveBeenCalledWith(PWA_SERVICE_WORKER_URL, { scope: '/' });
        expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
        expect(listener).toBeTypeOf('function');
        listener!();
        listener!();
        expect(reload).not.toHaveBeenCalled();
    });

    it('reloads once when an existing controller receives a replacement worker', async () => {
        let listener: (() => void) | null = null;
        const reload = vi.fn();
        const register = vi.fn(async () => ({ scope: '/' }) as ServiceWorkerRegistration);
        await setupServiceWorker({
            enabled: true,
            hasController: true,
            register,
            addControllerChangeListener: (cb) => {
                listener = cb;
            },
            reload,
        });
        expect(listener).toBeTypeOf('function');
        listener!();
        listener!();
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it('swallows registration failures so offline setup never breaks the app', async () => {
        const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
        const result = await setupServiceWorker({
            enabled: true,
            hasController: false,
            register: vi.fn(async () => {
                throw new Error('registration blocked');
            }),
            addControllerChangeListener: vi.fn(),
            reload: vi.fn(),
        });
        expect(result).toBeNull();
        expect(errorSpy).toHaveBeenCalled();
    });

    it('reads the PWA_ENABLED production flag and browser service worker container', async () => {
        const original = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
        const register = vi.fn(async () => ({ scope: '/' }) as ServiceWorkerRegistration);
        const addEventListener = vi.fn();
        Object.defineProperty(navigator, 'serviceWorker', {
            configurable: true,
            value: {
                controller: null,
                register,
                addEventListener,
            },
        });
        try {
            process.env.PWA_ENABLED = '';
            expect(await registerServiceWorker()).toBeNull();
            expect(register).not.toHaveBeenCalled();

            process.env.PWA_ENABLED = 'true';
            await registerServiceWorker();
            expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
            expect(addEventListener).toHaveBeenCalledWith('controllerchange', expect.any(Function));
        } finally {
            if (original) Object.defineProperty(navigator, 'serviceWorker', original);
            else delete (navigator as unknown as Record<string, unknown>).serviceWorker;
        }
    });
});
