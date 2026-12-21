import { safeGetItem, safeSetItem, safeRemoveItem } from './storageService';

export const ONBOARDING_STORAGE_KEY = 'questcraft-onboarding-complete';
export const ONBOARDING_REPLAY_EVENT = 'onboardingreplay';

export const onboardingService = {
    isComplete(): boolean {
        return safeGetItem(localStorage, ONBOARDING_STORAGE_KEY) === 'true';
    },

    complete(): void {
        safeSetItem(localStorage, ONBOARDING_STORAGE_KEY, 'true');
    },

    reset(): void {
        safeRemoveItem(localStorage, ONBOARDING_STORAGE_KEY);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event(ONBOARDING_REPLAY_EVENT));
        }
    },
};
