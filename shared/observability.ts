// Shared observability contract. Browser-safe helpers live in
// observabilityCore.ts (no runtime dependencies); the zod schema stays here
// for the telemetry edge function and tests.
import { z } from 'zod';
import {
    CLIENT_ERROR_EVENT,
    buildLogRecord,
    createRequestId,
    emitStructuredLog,
    extractUsage,
    formatLogLine,
    getErrorClass,
    getErrorStatus,
    sanitizeLogText,
    SERVER_RELEASE,
    type ClientErrorReport,
    type LogLevel,
    type UsageSummary,
} from './observabilityCore';

export {
    CLIENT_ERROR_EVENT,
    buildLogRecord,
    createRequestId,
    emitStructuredLog,
    extractUsage,
    formatLogLine,
    getErrorClass,
    getErrorStatus,
    sanitizeLogText,
    SERVER_RELEASE,
};
export type { ClientErrorReport, LogLevel, UsageSummary };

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
