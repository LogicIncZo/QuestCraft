// Shared, dependency-light observability helpers used by both the Vercel edge
// functions and the browser. Keep this module free of Node-only APIs.
import { z } from 'zod';

export type LogLevel = 'info' | 'warn' | 'error';

export interface UsageSummary {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    cost?: number;
}

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const KEY_ASSIGNMENT_PATTERN = /\b(api[_-]?key|authorization|token|secret)\s*[:=]\s*[^\s,;]+/gi;
const LONG_TOKEN_PATTERN = /\b(?:sk|pk|or|nvapi|AIza)[-_A-Za-z0-9]{12,}\b/g;

/**
 * Removes common secret/PII shapes from text that may be written to logs.
 * This is defence in depth: callers must still send only metadata fields and
 * never prompt or response content.
 */
export function sanitizeLogText(value: unknown, maxLength = 300): string {
    let text = value instanceof Error ? `${value.name}: ${value.message}` : String(value ?? '');
    text = text
        .replace(EMAIL_PATTERN, '[redacted-email]')
        .replace(BEARER_PATTERN, 'Bearer [redacted]')
        .replace(KEY_ASSIGNMENT_PATTERN, '$1=[redacted]')
        .replace(LONG_TOKEN_PATTERN, '[redacted-token]');
    text = Array.from(text)
        .map((char) => {
            const code = char.charCodeAt(0);
            return code < 32 || code === 127 ? ' ' : char;
        })
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
    if (text.length > maxLength) {
        text = `${text.slice(0, Math.max(0, maxLength - 1))}…`;
    }
    return text;
}

export function getErrorClass(error: unknown): string {
    if (error instanceof Error && error.name) return error.name;
    if (error && typeof error === 'object') {
        const name = (error as { name?: unknown }).name;
        if (typeof name === 'string' && name) return name;
    }
    return 'Error';
}

export function getErrorStatus(error: unknown): number | undefined {
    if (!error || typeof error !== 'object') return undefined;
    const status = (error as { status?: unknown; response?: { status?: unknown } }).status;
    if (typeof status === 'number') return status;
    const nested = (error as { response?: { status?: unknown } }).response?.status;
    return typeof nested === 'number' ? nested : undefined;
}

export function createRequestId(prefix = 'req'): string {
    let id: string;
    try {
        const cryptoObj = (globalThis as { crypto?: Crypto }).crypto;
        if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
            id = cryptoObj.randomUUID();
        } else {
            id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        }
    } catch {
        id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
    return `${prefix}_${id.replace(/-/g, '').slice(0, 24)}`;
}

function toNumber(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Normalizes OpenAI/OpenRouter/Jev usage objects into one small shape. Returns
 * null when the provider did not report usage (common for streaming).
 */
export function extractUsage(usage: unknown): UsageSummary | null {
    if (!usage || typeof usage !== 'object') return null;
    const u = usage as Record<string, unknown>;
    const input =
        toNumber(u.inputTokens) ?? toNumber(u.input_tokens) ?? toNumber(u.prompt_tokens) ?? 0;
    const output =
        toNumber(u.outputTokens) ?? toNumber(u.output_tokens) ?? toNumber(u.completion_tokens) ?? 0;
    const total = toNumber(u.totalTokens) ?? toNumber(u.total_tokens) ?? input + output;
    if (input === 0 && output === 0 && total === 0) return null;
    const summary: UsageSummary = { inputTokens: input, outputTokens: output, totalTokens: total };
    const cost = toNumber(u.cost);
    if (cost !== undefined) summary.cost = cost;
    return summary;
}

export const SERVER_RELEASE = (): string => {
    const env = typeof process !== 'undefined' ? process.env : undefined;
    return env?.VERCEL_GIT_COMMIT_SHA || env?.GITHUB_SHA || env?.APP_RELEASE || 'unknown';
};

export function buildLogRecord(
    level: LogLevel,
    event: string,
    fields: Record<string, unknown> = {}
): Record<string, unknown> {
    return {
        timestamp: new Date().toISOString(),
        level,
        event,
        ...fields,
    };
}

export function formatLogLine(
    level: LogLevel,
    event: string,
    fields: Record<string, unknown> = {}
): string {
    return JSON.stringify(buildLogRecord(level, event, fields));
}

/**
 * Writes one JSON object per line to the platform console so Vercel log
 * drains/aggregators can parse it without custom regexes.
 */
export function emitStructuredLog(
    level: LogLevel,
    event: string,
    fields: Record<string, unknown> = {},
    sink: Pick<Console, 'log' | 'warn' | 'error'> = console
): string {
    const line = formatLogLine(level, event, fields);
    if (level === 'error') sink.error(line);
    else if (level === 'warn') sink.warn(line);
    else sink.log(line);
    return line;
}

export const CLIENT_ERROR_EVENT = 'client_error';

// Strict metadata-only contract: unknown fields are rejected so prompt or
// response content can never be added accidentally. The browser scrubs text
// before sending; the edge function scrubs again before logging.
export const clientErrorReportSchema = z
    .object({
        event: z.literal(CLIENT_ERROR_EVENT),
        name: z.string().min(1).max(120),
        message: z.string().max(400),
        stack: z.string().max(2_000).optional(),
        context: z.string().max(120).optional(),
        route: z.string().max(200).optional(),
        release: z.string().max(80).optional(),
        componentStack: z.string().max(1_200).optional(),
    })
    .strict();

export type ClientErrorReport = z.infer<typeof clientErrorReportSchema>;
