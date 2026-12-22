import type { AppStats } from '../types';

export const STATS_STORAGE_KEY = 'questcraft-usage-stats';
export const STATS_UPDATED_EVENT = 'statsupdated';

const GEMINI_FLASH_INPUT_COST_PER_MILLION = 0.35;
const GEMINI_FLASH_OUTPUT_COST_PER_MILLION = 0.7;

const getTokenLimit = (): number => {
    const limitStr = process.env.TOKEN_LIMIT;
    if (limitStr) {
        const limit = parseInt(limitStr, 10);
        return isNaN(limit) || limit <= 0 ? 1_000_000 : limit;
    }
    return 1_000_000;
};

const dispatchUpdateEvent = () => {
    window.dispatchEvent(new Event(STATS_UPDATED_EVENT));
};

export const statsService = {
    getStats: (): AppStats => {
        const defaultStats: AppStats = {
            totalInputTokens: 0,
            totalOutputTokens: 0,
            totalCost: 0,
            timePlayedInSeconds: 0,
            webSearchRequests: 0,
            webSearchResults: 0,
            webSearchFailures: 0,
        };
        try {
            const statsJson = localStorage.getItem(STATS_STORAGE_KEY);
            return statsJson ? JSON.parse(statsJson) : { ...defaultStats };
        } catch (e) {
            console.error('Failed to parse usage stats from localStorage', e);
            return { ...defaultStats };
        }
    },
    updateTokens: (usage?: { inputTokens?: number; outputTokens?: number }) => {
        if (!usage || (usage.inputTokens === 0 && usage.outputTokens === 0)) return;

        const stats = statsService.getStats();

        stats.totalInputTokens += usage.inputTokens || 0;
        stats.totalOutputTokens += usage.outputTokens || 0;

        const inputCost =
            (stats.totalInputTokens / 1_000_000) * GEMINI_FLASH_INPUT_COST_PER_MILLION;
        const outputCost =
            (stats.totalOutputTokens / 1_000_000) * GEMINI_FLASH_OUTPUT_COST_PER_MILLION;
        stats.totalCost = inputCost + outputCost;

        try {
            localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
            dispatchUpdateEvent();
        } catch (e) {
            console.error('Failed to save usage stats to localStorage', e);
        }
    },
    incrementTimePlayed: () => {
        const stats = statsService.getStats();
        stats.timePlayedInSeconds += 1;
        try {
            localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
            dispatchUpdateEvent();
        } catch (e) {
            console.error('Failed to save usage stats to localStorage', e);
        }
    },
    isTokenLimitExceeded: (): boolean => {
        const stats = statsService.getStats();
        const totalTokens = (stats.totalInputTokens || 0) + (stats.totalOutputTokens || 0);
        const limit = getTokenLimit();
        return totalTokens >= limit;
    },

    // Track web search usage
    trackWebSearch: (resultsCount: number, failed: boolean): void => {
        try {
            const stats = statsService.getStats();
            stats.webSearchRequests = (stats.webSearchRequests || 0) + 1;
            if (failed) {
                stats.webSearchFailures = (stats.webSearchFailures || 0) + 1;
            } else {
                stats.webSearchResults = (stats.webSearchResults || 0) + resultsCount;
            }

            localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
            dispatchUpdateEvent();
        } catch (e) {
            console.error('Failed to update web search stats', e);
        }
    },

    getWebSearchStats: (): { requests: number; results: number; failures: number } => {
        const stats = statsService.getStats();
        return {
            requests: stats.webSearchRequests || 0,
            results: stats.webSearchResults || 0,
            failures: stats.webSearchFailures || 0,
        };
    },

    getTokenUsage: (): { used: number; limit: number } => {
        const stats = statsService.getStats();
        const used = (stats.totalInputTokens || 0) + (stats.totalOutputTokens || 0);
        const limit = getTokenLimit();
        return { used, limit };
    },
    resetStats: () => {
        try {
            const defaultStats: AppStats = {
                totalInputTokens: 0,
                totalOutputTokens: 0,
                totalCost: 0,
                timePlayedInSeconds: 0,
                webSearchRequests: 0,
                webSearchResults: 0,
                webSearchFailures: 0,
            };
            localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(defaultStats));
            dispatchUpdateEvent();
        } catch (e) {
            console.error('Failed to reset usage stats in localStorage', e);
        }
    },
};
