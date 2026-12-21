import type { LanguageCode, QuestConfig, TableTurnRecord } from '../types';
import en from '../public/locales/en.json';
import es from '../public/locales/es.json';
import hi from '../public/locales/hi.json';
import ta from '../public/locales/ta.json';
import { getLocalizedString } from '../utils/localization';
import { debriefPromptsFor, resourceDisplayName } from '../utils/questView';
import { summarizeTurnHistory } from '../utils/tableGame';

const DICTIONARIES: Record<LanguageCode, Record<string, string>> = {
    en: en as Record<string, string>,
    es: es as Record<string, string>,
    hi: hi as Record<string, string>,
    ta: ta as Record<string, string>,
};

const LANGUAGE_LOCALES: Record<LanguageCode, string> = {
    en: 'en-US',
    es: 'es-ES',
    hi: 'hi-IN',
    ta: 'ta-IN',
};

const FALLBACK_DEBRIEF_KEYS = [
    'recapPromptChoice',
    'recapPromptTradeoff',
    'recapPromptRealWorld',
] as const;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const translate = (
    language: LanguageCode,
    key: string,
    replacements: Record<string, string | number> = {}
): string => {
    const dict = DICTIONARIES[language] || DICTIONARIES.en;
    let text = dict[key] || DICTIONARIES.en[key] || key;
    for (const [name, value] of Object.entries(replacements)) {
        text = text.replace(new RegExp(`\\{${escapeRegExp(name)}\\}`, 'g'), String(value));
    }
    return text;
};

/** Plain-text sanitizer for exported session fields (strips HTML and control chars). */
export const sanitizeReportText = (value: unknown): string =>
    Array.from(String(value ?? ''))
        .map((char) => {
            const code = char.charCodeAt(0);
            return code < 32 || code === 127 ? ' ' : char;
        })
        .join('')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

export const reportLocale = (language: LanguageCode): string =>
    LANGUAGE_LOCALES[language] || LANGUAGE_LOCALES.en;

const formatReportNumber = (value: number, language: LanguageCode): string => {
    const number = Number.isFinite(value) ? value : 0;
    try {
        return new Intl.NumberFormat(reportLocale(language)).format(number);
    } catch {
        return String(number);
    }
};

const formatSignedNumber = (value: number, language: LanguageCode): string => {
    const number = Number.isFinite(value) ? value : 0;
    const sign = number > 0 ? '+' : number < 0 ? '-' : '';
    return `${sign}${formatReportNumber(Math.abs(number), language)}`;
};

const formatReportDate = (timestamp: number | undefined, language: LanguageCode): string => {
    const value = Number(timestamp);
    if (!Number.isFinite(value) || value <= 0) return '—';
    try {
        return new Intl.DateTimeFormat(reportLocale(language), {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(value));
    } catch {
        try {
            return new Date(value).toLocaleString();
        } catch {
            return '—';
        }
    }
};

export interface SessionReportInput {
    language: LanguageCode;
    questName: string;
    category?: string;
    completedAt?: number;
    winnerName?: string;
    players?: string[];
    playerCount?: number;
    turns: number;
    history?: TableTurnRecord[];
    questConfig?: QuestConfig;
    /** Optional ready-made prompts; otherwise quest metadata or category defaults are used. */
    prompts?: string[];
}

export interface SessionReportTurn {
    turn: number;
    player: string;
    space: string;
    decision: string;
    outcome: string;
    changes: string;
    turnText: string;
}

export interface SessionReport {
    language: LanguageCode;
    generatedAt: number;
    questName: string;
    date: string;
    players: string;
    winner: string;
    turns: number;
    turnsText: string;
    decisions: SessionReportTurn[];
    prompts: string[];
    highlights: string[];
    hasHistory: boolean;
}

const fallbackPrompts = (
    language: LanguageCode,
    questName: string,
    category: string
): string[] =>
    FALLBACK_DEBRIEF_KEYS.map((key) =>
        translate(language, key, {
            quest: questName,
            category: category || questName,
        })
    );

export const buildSessionReport = (input: SessionReportInput): SessionReport => {
    const language = input.language || 'en';
    const questName = sanitizeReportText(input.questName) || translate(language, 'reportQuestLabel');
    const category = sanitizeReportText(input.category);
    const generatedAt = Number.isFinite(Number(input.completedAt))
        ? Number(input.completedAt)
        : Date.now();

    const playerNames = (Array.isArray(input.players) ? input.players : [])
        .map((name) => sanitizeReportText(name))
        .filter(Boolean);
    const uniquePlayers = Array.from(new Set(playerNames));
    const count = Number.isFinite(Number(input.playerCount))
        ? Math.max(0, Number(input.playerCount))
        : uniquePlayers.length;
    const players = uniquePlayers.length
        ? uniquePlayers.join(', ')
        : count > 0
          ? translate(language, 'reportPlayersCount', {
                count: formatReportNumber(count, language),
            })
          : translate(language, 'reportNoPlayers');

    const winnerName = sanitizeReportText(input.winnerName);
    const winner = winnerName || translate(language, 'reportNoWinner');
    const turns = Number.isFinite(Number(input.turns)) ? Math.max(0, Number(input.turns)) : 0;

    const rawHistory = Array.isArray(input.history) ? input.history : [];
    const validHistory = rawHistory.filter(
        (entry): entry is TableTurnRecord =>
            Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry)
    );

    const decisions: SessionReportTurn[] = validHistory.map((record, index) => {
        const turnNumber = Number.isFinite(Number(record.turn))
            ? Math.max(0, Number(record.turn))
            : index + 1;
        const player = sanitizeReportText(record.playerName) || translate(language, 'reportNoPlayers');
        let space = sanitizeReportText(record.space);
        if (input.questConfig && record.locIndex != null) {
            const loc = input.questConfig.board.locations[record.locIndex];
            if (loc) space = sanitizeReportText(getLocalizedString(loc.name, language));
        }
        const decisionSource = record.choice ? record.choice : record.title;
        const decision = sanitizeReportText(decisionSource);
        const outcome = sanitizeReportText(record.outcome);
        const deltas = Array.isArray(record.deltas) ? record.deltas : [];
        const changes = deltas
            .filter((delta) => delta && typeof delta === 'object')
            .map((delta) => {
                const rawName = sanitizeReportText(delta.name);
                const resource = input.questConfig
                    ? sanitizeReportText(resourceDisplayName(input.questConfig, delta.name, language))
                    : rawName;
                const value = Number.isFinite(Number(delta.value)) ? Number(delta.value) : 0;
                return `${resource} ${formatSignedNumber(value, language)}`.trim();
            })
            .filter(Boolean)
            .join(', ');
        return {
            turn: turnNumber,
            turnText: formatReportNumber(turnNumber, language),
            player,
            space,
            decision,
            outcome,
            changes: changes || translate(language, 'reportNoChanges'),
        };
    });

    let prompts: string[];
    if (Array.isArray(input.prompts)) {
        prompts = input.prompts.map((prompt) => sanitizeReportText(prompt)).filter(Boolean);
    } else if (input.questConfig) {
        const questPrompts = debriefPromptsFor(input.questConfig, language)
            .map((prompt) => sanitizeReportText(prompt))
            .filter(Boolean);
        prompts = questPrompts.length
            ? questPrompts
            : fallbackPrompts(language, questName, category);
    } else {
        prompts = fallbackPrompts(language, questName, category);
    }

    const highlights: string[] = [];
    const { largestGain, largestLoss } = summarizeTurnHistory(validHistory);
    if (largestGain) {
        highlights.push(
            translate(language, 'reportLargestGain', {
                player: sanitizeReportText(largestGain.record.playerName),
                resource: input.questConfig
                    ? sanitizeReportText(
                          resourceDisplayName(input.questConfig, largestGain.delta.name, language)
                      )
                    : sanitizeReportText(largestGain.delta.name),
                value: formatReportNumber(Math.abs(Number(largestGain.delta.value) || 0), language),
            })
        );
    }
    if (largestLoss) {
        highlights.push(
            translate(language, 'reportLargestLoss', {
                player: sanitizeReportText(largestLoss.record.playerName),
                resource: input.questConfig
                    ? sanitizeReportText(
                          resourceDisplayName(input.questConfig, largestLoss.delta.name, language)
                      )
                    : sanitizeReportText(largestLoss.delta.name),
                value: formatReportNumber(Math.abs(Number(largestLoss.delta.value) || 0), language),
            })
        );
    }

    return {
        language,
        generatedAt,
        questName,
        date: formatReportDate(generatedAt, language),
        players,
        winner,
        turns,
        turnsText: formatReportNumber(turns, language),
        decisions,
        prompts,
        highlights,
        hasHistory: decisions.length > 0,
    };
};

export const renderSessionReportMarkdown = (report: SessionReport): string => {
    const { language } = report;
    const lines: string[] = [
        `# ${translate(language, 'reportTitle')}: ${report.questName}`,
        '',
        `- **${translate(language, 'reportQuestLabel')}:** ${report.questName}`,
        `- **${translate(language, 'reportDateLabel')}:** ${report.date}`,
        `- **${translate(language, 'reportPlayersLabel')}:** ${report.players}`,
        `- **${translate(language, 'reportWinnerLabel')}:** ${report.winner}`,
        `- **${translate(language, 'reportTurnsLabel')}:** ${report.turnsText}`,
        '',
        `## ${translate(language, 'reportDecisionsTitle')}`,
        '',
    ];

    if (!report.decisions.length) {
        lines.push(report.hasHistory ? '' : translate(language, 'reportNoHistory'));
    } else {
        report.decisions.forEach((entry, index) => {
            const heading = translate(language, 'reportTurnHeading', {
                turn: entry.turnText,
                player: entry.player,
            });
            const space = entry.space ? ` (${entry.space})` : '';
            const parts = [
                entry.decision
                    ? translate(language, 'reportChoiceLabel', { choice: entry.decision })
                    : '',
                entry.outcome
                    ? translate(language, 'reportOutcomeLabel', { outcome: entry.outcome })
                    : '',
                translate(language, 'reportResourceChangesLabel', { changes: entry.changes }),
            ].filter(Boolean);
            lines.push(`${index + 1}. **${heading}${space}:** ${parts.join(' — ')}`);
        });
    }

    if (report.highlights.length) {
        lines.push('', `## ${translate(language, 'reportHighlightsTitle')}`, '');
        report.highlights.forEach((highlight) => lines.push(`- ${highlight}`));
    }

    lines.push('', `## ${translate(language, 'reportPromptsTitle')}`, '');
    report.prompts.forEach((prompt) => lines.push(`- ${prompt}`));
    lines.push('', `_${translate(language, 'reportGeneratedLocally')}_`, '');
    return lines.join('\n');
};

const csvCell = (value: unknown): string => {
    const text = sanitizeReportText(value);
    const numeric = /^-?\d+(\.\d+)?$/.test(text);
    const safe = /^[=+\-@\t\r]/.test(text) && !numeric ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const renderSessionReportCsv = (report: SessionReport): string => {
    const { language } = report;
    const headers = [
        translate(language, 'reportCsvSection'),
        translate(language, 'reportQuestLabel'),
        translate(language, 'reportDateLabel'),
        translate(language, 'reportPlayersLabel'),
        translate(language, 'reportWinnerLabel'),
        translate(language, 'reportTurnsLabel'),
        translate(language, 'reportCsvTurn'),
        translate(language, 'reportCsvPlayer'),
        translate(language, 'reportCsvSpace'),
        translate(language, 'reportCsvDecisionField'),
        translate(language, 'reportCsvOutcome'),
        translate(language, 'reportCsvResourceChanges'),
        translate(language, 'reportCsvDiscussionPrompt'),
    ];
    const base = [
        report.questName,
        report.date,
        report.players,
        report.winner,
        report.turnsText,
    ];
    const rows: string[][] = [
        headers,
        [translate(language, 'reportCsvSession'), ...base, ...Array(7).fill('')],
    ];
    if (!report.decisions.length) {
        rows.push([
            translate(language, 'reportCsvNote'),
            ...base,
            '',
            '',
            '',
            translate(language, 'reportNoHistory'),
            '',
            '',
        ]);
    } else {
        report.decisions.forEach((entry) => {
            rows.push([
                translate(language, 'reportCsvDecision'),
                ...base,
                entry.turnText,
                entry.player,
                entry.space,
                entry.decision,
                entry.outcome,
                entry.changes,
                '',
            ]);
        });
    }
    report.prompts.forEach((prompt) => {
        rows.push([
            translate(language, 'reportCsvPrompt'),
            ...base,
            '',
            '',
            '',
            '',
            '',
            '',
            prompt,
        ]);
    });
    return rows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
};

const slugify = (value: string): string => {
    const slug = sanitizeReportText(value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || 'quest';
};

export const sessionReportFilename = (
    report: SessionReport,
    extension: 'md' | 'csv'
): string => {
    const timestamp = Number.isFinite(report.generatedAt) ? report.generatedAt : Date.now();
    const stamp = new Date(timestamp).toISOString().slice(0, 10).replace(/-/g, '');
    return `session-report-${slugify(report.questName)}-${stamp}.${extension}`;
};

export const downloadTextFile = (
    filename: string,
    content: string,
    mimeType: string
): void => {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const createUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
            ? URL.createObjectURL.bind(URL)
            : null;
    if (!createUrl) return;
    const url = createUrl(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
};

export const exportSessionReportMarkdown = (input: SessionReportInput): SessionReport => {
    const report = buildSessionReport(input);
    downloadTextFile(
        sessionReportFilename(report, 'md'),
        renderSessionReportMarkdown(report),
        'text/markdown'
    );
    return report;
};

export const exportSessionReportCsv = (input: SessionReportInput): SessionReport => {
    const report = buildSessionReport(input);
    downloadTextFile(
        sessionReportFilename(report, 'csv'),
        renderSessionReportCsv(report),
        'text/csv'
    );
    return report;
};

export const printSessionReport = (): void => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
    }
};
