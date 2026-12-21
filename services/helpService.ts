import { safeGetItem, safeRemoveItem, safeSetItem } from './storageService';

export const COACH_MARKS_STORAGE_KEY = 'questcraft-coach-marks-dismissed';

/**
 * Remembers whether the first-turn coach marks have been dismissed.
 * Uses the safe storage helpers so private browsing or full storage never throws.
 */
export const helpService = {
    isCoachDismissed(): boolean {
        return safeGetItem(localStorage, COACH_MARKS_STORAGE_KEY) === 'true';
    },

    dismissCoach(): void {
        safeSetItem(localStorage, COACH_MARKS_STORAGE_KEY, 'true');
    },

    resetCoach(): void {
        safeRemoveItem(localStorage, COACH_MARKS_STORAGE_KEY);
    },
};
