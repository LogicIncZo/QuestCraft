import {
    CLIENT_ERROR_EVENT,
    sanitizeLogText,
    type ClientErrorReport,
} from '../shared/observabilityCore';

const OPTIONAL_REPORT_STRING_LIMITS: Array<
    ['stack' | 'context' | 'route' | 'release' | 'componentStack', number]
> = [
    ['stack', 2_000],
    ['context', 120],
    ['route', 200],
    ['release', 80],
    ['componentStack', 1_200],
];
const REQUIRED_REPORT_KEYS = new Set(['event', 'name', 'message']);
const ALLOWED_REPORT_KEYS = new Set([
    ...REQUIRED_REPORT_KEYS,
    ...OPTIONAL_REPORT_STRING_LIMITS.map(([key]) => key),
]);

/** Browser-side counterpart to shared/observability.ts's strict zod schema. */
const normalizeClientErrorReport = (report: ClientErrorReport): ClientErrorReport | null => {
    if (report.event !== CLIENT_ERROR_EVENT) return null;
    if (typeof report.name !== 'string' || report.name.length < 1 || report.name.length > 120) {
        return null;
    }
    if (typeof report.message !== 'string' || report.message.length > 400) return null;
    for (const key of Object.keys(report)) {
        if (!ALLOWED_REPORT_KEYS.has(key)) return null;
    }
    for (const [key, maxLength] of OPTIONAL_REPORT_STRING_LIMITS) {
        const value = report[key];
        if (value === undefined) continue;
        if (typeof value !== 'string' || value.length > maxLength) return null;
    }
    return report;
};

export interface ClientErrorContext {
    context?: string;
    componentStack?: string;
    route?: string;
    release?: string;
}

export interface ErrorReporterOptions {
    enabled?: boolean;
    endpoint?: string;
    release?: string;
    dedupeWindowMs?: number;
    now?: () => number;
    route?: () => string | undefined;
    transport?: (body: string, endpoint: string) => void | Promise<void>;
}

// Direct process.env references so Vite's `define` replacement works in the
// browser bundle (dynamic env[key] lookups are not statically replaced).
const defaultEnabled = (): boolean => {
    try {
        return process.env.NODE_ENV === 'production';
    } catch {
        return false;
    }
};
const defaultEndpoint = (): string => {
    try {
        return process.env.ERROR_REPORT_ENDPOINT || '/api/telemetry';
    } catch {
        return '/api/telemetry';
    }
};
const defaultRelease = (): string => {
    try {
        return process.env.APP_RELEASE || 'unknown';
    } catch {
        return 'unknown';
    }
};

const defaultRoute = (): string | undefined => {
    if (typeof window === 'undefined' || !window.location) return undefined;
    const hash = window.location.hash || '';
    const path = window.location.pathname || '';
    return hash || path || undefined;
};

export const defaultClientErrorTransport = async (
    body: string,
    endpoint: string
): Promise<void> => {
    try {
        if (
            typeof navigator !== 'undefined' &&
            typeof navigator.sendBeacon === 'function' &&
            typeof Blob !== 'undefined'
        ) {
            const blob = new Blob([body], { type: 'application/json' });
            if (navigator.sendBeacon(endpoint, blob)) return;
        }
        if (typeof fetch === 'function') {
            await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                keepalive: true,
            });
        }
    } catch {
        // Error reporting must never break the app or throw recursively.
    }
};

const toReport = (
    error: unknown,
    context: ClientErrorContext,
    resolved: {
        release: string;
        route: () => string | undefined;
    }
): ClientErrorReport => {
    const err =
        error instanceof Error
            ? error
            : new Error(typeof error === 'string' && error ? error : 'Unknown client error');
    const report: ClientErrorReport = {
        event: CLIENT_ERROR_EVENT,
        name: sanitizeLogText(err.name || 'Error', 120) || 'Error',
        message: sanitizeLogText(err.message || 'Unknown client error', 380),
        release: sanitizeLogText(context.release || resolved.release, 80),
    };
    if (err.stack) {
        const stack = sanitizeLogText(err.stack, 1_900);
        if (stack) report.stack = stack;
    }
    if (context.context) {
        const value = sanitizeLogText(context.context, 120);
        if (value) report.context = value;
    }
    const route = context.route || resolved.route();
    if (route) {
        const value = sanitizeLogText(route, 190);
        if (value) report.route = value;
    }
    if (context.componentStack) {
        const value = sanitizeLogText(context.componentStack, 1_150);
        if (value) report.componentStack = value;
    }
    return report;
};

export function createErrorReporter(options: ErrorReporterOptions = {}) {
    const enabled = options.enabled ?? defaultEnabled();
    const endpoint = options.endpoint ?? defaultEndpoint();
    const release = options.release ?? defaultRelease();
    const dedupeWindowMs = options.dedupeWindowMs ?? 10_000;
    const now = options.now ?? (() => Date.now());
    const route = options.route ?? defaultRoute;
    const transport = options.transport ?? defaultClientErrorTransport;
    const recent = new Map<string, number>();

    return {
        enabled,
        reset() {
            recent.clear();
        },
        report(error: unknown, context: ClientErrorContext = {}): ClientErrorReport | null {
            if (!enabled || !endpoint) return null;
            let report: ClientErrorReport;
            try {
                report = toReport(error, context, { release, route });
                const normalized = normalizeClientErrorReport(report);
                if (!normalized) return null;
                report = normalized;
            } catch {
                return null;
            }
            const key = `${report.name}:${report.message}:${report.context ?? ''}:${report.route ?? ''}`;
            const timestamp = now();
            const last = recent.get(key);
            if (last !== undefined && timestamp - last < dedupeWindowMs) return null;
            if (recent.size > 100) {
                for (const [k, seenAt] of recent) {
                    if (timestamp - seenAt >= dedupeWindowMs) recent.delete(k);
                }
            }
            recent.set(key, timestamp);
            try {
                const body = JSON.stringify(report);
                const result = transport(body, endpoint);
                if (result && typeof (result as Promise<void>).catch === 'function') {
                    (result as Promise<void>).catch(() => {});
                }
            } catch {
                // Best-effort only.
            }
            return report;
        },
    };
}

let defaultReporter: ReturnType<typeof createErrorReporter> | null = null;

/** Test hook: rebuild the default reporter after stubbing env vars. */
export function resetDefaultErrorReporter(): void {
    defaultReporter = null;
}

export function reportClientError(
    error: unknown,
    context: ClientErrorContext = {}
): ClientErrorReport | null {
    if (!defaultReporter) defaultReporter = createErrorReporter();
    return defaultReporter.report(error, context);
}

/**
 * Captures uncaught errors and unhandled promise rejections. Returns a cleanup
 * function (useful in tests/HMR).
 */
export function installGlobalErrorReporting(): () => void {
    if (typeof window === 'undefined') return () => {};

    const onError = (event: ErrorEvent) => {
        const error =
            event.error instanceof Error
                ? event.error
                : new Error(event.message || 'Uncaught window error');
        reportClientError(error, { context: 'window.onerror' });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
        const reason = event.reason;
        const error =
            reason instanceof Error
                ? reason
                : new Error(
                      typeof reason === 'string' && reason ? reason : 'Unhandled promise rejection'
                  );
        reportClientError(error, { context: 'unhandledrejection' });
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
        window.removeEventListener('error', onError);
        window.removeEventListener('unhandledrejection', onRejection);
    };
}
