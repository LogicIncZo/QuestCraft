import type { LanguageCode, LocalizedString } from '../types';
import type { FinishedGameRecord } from './gameStateService';
import { gameStateService } from './gameStateService';
import { statsService } from './statsService';

export interface PlayerProgress {
    name: string;
    games: number;
    wins: number;
}

export interface QuestProgress {
    questKey: string;
    questName: LocalizedString;
    plays: number;
    totalTurns: number;
    averageTurns: number;
    lastPlayedAt: number;
    lastWinner: string;
    seats: PlayerProgress[];
}

export interface ProgressSummary {
    totalGames: number;
    totalTurns: number;
    averageTurns: number;
    totalTimeSeconds: number;
    quests: QuestProgress[];
    recent: FinishedGameRecord[];
}

const LANGUAGE_LOCALES: Record<LanguageCode, string> = {
    en: 'en-US',
    es: 'es-ES',
    hi: 'hi-IN',
    ta: 'ta-IN',
};

const toFiniteNonNegative = (value: unknown): number => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
};

const normalizeQuestName = (value: unknown, fallbackKey: string): LocalizedString => {
    if (value && typeof value === 'object') {
        const entries = Object.entries(value as Record<string, unknown>).filter(
            ([, entry]) => typeof entry === 'string' && entry.trim()
        ) as [string, string][];
        if (entries.length) return Object.fromEntries(entries);
    }
    return { en: fallbackKey };
};

/**
 * Aggregates finished-game history into local progress summaries. Accepts raw
 * or legacy records defensively so malformed storage never crashes the view.
 */
export const summarizeProgress = (
    history: FinishedGameRecord[] | undefined | null,
    timePlayedSeconds = 0
): ProgressSummary => {
    const records = (Array.isArray(history) ? history : []).filter(
        (entry): entry is FinishedGameRecord => {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
            const raw = entry as unknown as Record<string, unknown>;
            return Boolean(
                (typeof raw.questKey === 'string' && raw.questKey.trim()) ||
                    (raw.questName && typeof raw.questName === 'object') ||
                    Number.isFinite(Number(raw.completedAt)) ||
                    Number.isFinite(Number(raw.turns))
            );
        }
    );

    const questMap = new Map<string, QuestProgress>();
    let totalTurns = 0;

    for (const record of records) {
        const raw = record as unknown as Record<string, unknown>;
        const questKey =
            typeof raw.questKey === 'string' && raw.questKey.trim()
                ? raw.questKey
                : 'default';
        const questName = normalizeQuestName(raw.questName, questKey);
        const turns = toFiniteNonNegative(raw.turns);
        const completedAt = toFiniteNonNegative(raw.completedAt);
        const winnerName = typeof raw.winnerName === 'string' ? raw.winnerName : '';
        totalTurns += turns;

        const existing = questMap.get(questKey);
        if (!existing) {
            questMap.set(questKey, {
                questKey,
                questName,
                plays: 1,
                totalTurns: turns,
                averageTurns: turns,
                lastPlayedAt: completedAt,
                lastWinner: winnerName,
                seats: [],
            });
        } else {
            existing.plays += 1;
            existing.totalTurns += turns;
            existing.averageTurns =
                Math.round((existing.totalTurns / existing.plays) * 10) / 10;
            if (completedAt >= existing.lastPlayedAt) {
                existing.lastPlayedAt = completedAt;
                existing.questName = questName;
                existing.lastWinner = winnerName;
            }
        }

        const seatNames = Array.isArray(raw.playerNames)
            ? raw.playerNames.filter((name): name is string => typeof name === 'string' && !!name)
            : winnerName
              ? [winnerName]
              : [];
        const questProgress = questMap.get(questKey)!;
        for (const seatName of new Set(seatNames)) {
            const seat = questProgress.seats.find((entry) => entry.name === seatName);
            if (seat) {
                seat.games += 1;
                if (winnerName === seatName) seat.wins += 1;
            } else {
                questProgress.seats.push({
                    name: seatName,
                    games: 1,
                    wins: winnerName === seatName ? 1 : 0,
                });
            }
        }
    }

    const quests = Array.from(questMap.values())
        .map((quest) => ({
            ...quest,
            averageTurns: Math.round((quest.totalTurns / quest.plays) * 10) / 10,
            seats: [...quest.seats].sort(
                (a, b) => b.wins - a.wins || b.games - a.games || a.name.localeCompare(b.name)
            ),
        }))
        .sort(
            (a, b) =>
                b.lastPlayedAt - a.lastPlayedAt ||
                b.plays - a.plays ||
                a.questKey.localeCompare(b.questKey)
        );

    const recent = [...records]
        .sort(
            (a, b) =>
                toFiniteNonNegative((b as unknown as Record<string, unknown>).completedAt) -
                toFiniteNonNegative((a as unknown as Record<string, unknown>).completedAt)
        )
        .slice(0, 10);

    const totalGames = records.length;
    return {
        totalGames,
        totalTurns,
        averageTurns: totalGames ? Math.round((totalTurns / totalGames) * 10) / 10 : 0,
        totalTimeSeconds: toFiniteNonNegative(timePlayedSeconds),
        quests,
        recent,
    };
};

export const loadProgressSummary = (): ProgressSummary => {
    const stats = statsService.getStats();
    return summarizeProgress(gameStateService.listHistory(), stats?.timePlayedInSeconds || 0);
};

export const localeForLanguage = (language: LanguageCode): string =>
    LANGUAGE_LOCALES[language] || LANGUAGE_LOCALES.en;

export const formatProgressDate = (timestamp: number, language: LanguageCode): string => {
    const value = toFiniteNonNegative(timestamp);
    if (!value) return '';
    try {
        return new Intl.DateTimeFormat(localeForLanguage(language), {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }).format(new Date(value));
    } catch {
        return new Date(value).toLocaleDateString();
    }
};

export const formatProgressDuration = (
    seconds: number,
    language: LanguageCode
): { hours: number; minutes: number; totalMinutes: number } => {
    const totalSeconds = toFiniteNonNegative(seconds);
    const totalMinutes = Math.floor(totalSeconds / 60);
    return {
        hours: Math.floor(totalMinutes / 60),
        minutes: totalMinutes % 60,
        totalMinutes,
    };
};

export const formatProgressNumber = (value: number, language: LanguageCode): string => {
    try {
        return new Intl.NumberFormat(localeForLanguage(language)).format(
            Number.isFinite(value) ? value : 0
        );
    } catch {
        return String(value);
    }
};
