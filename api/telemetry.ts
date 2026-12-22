import {
    CLIENT_ERROR_EVENT,
    SERVER_RELEASE,
    clientErrorReportSchema,
    createRequestId,
    emitStructuredLog,
    sanitizeLogText,
} from '../shared/observability';

export const config = {
    runtime: 'edge',
};

const RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 30;
const rateBuckets = new Map<string, number[]>();

/** Test hook: clear telemetry rate-limit state between test cases. */
export function __resetTelemetryRateLimiter(): void {
    rateBuckets.clear();
}

const jsonResponse = (status: number, body: Record<string, unknown>, requestId?: string) =>
    new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...(requestId ? { 'X-Request-Id': requestId } : {}),
        },
    });

const isSameOrigin = (req: Request): boolean => {
    const origin = req.headers.get('origin');
    if (!origin) return true; // sendBeacon/curl/server-to-server clients may omit it
    try {
        return new URL(origin).host === new URL(req.url).host;
    } catch {
        return false;
    }
};

const getClientKey = (req: Request): string => {
    const forwarded =
        req.headers.get('x-forwarded-for') ||
        req.headers.get('x-real-ip') ||
        req.headers.get('cf-connecting-ip');
    if (forwarded) {
        const first = forwarded.split(',')[0]?.trim();
        if (first) return first;
    }
    return 'anonymous';
};

const checkRateLimit = (
    req: Request
): { allowed: true } | { allowed: false; retryAfterSeconds: number } => {
    const raw = process.env.TELEMETRY_RATE_LIMIT_PER_MINUTE;
    const parsed = raw === undefined || raw === '' ? undefined : Number(raw);
    const max =
        parsed === 0
            ? 30 // explicit 0 is not a useful disable for the public abuse surface
            : parsed !== undefined && Number.isFinite(parsed) && parsed > 0
              ? Math.floor(parsed)
              : DEFAULT_RATE_LIMIT_PER_MINUTE;
    const now = Date.now();
    if (rateBuckets.size > 2_000) {
        for (const [key, timestamps] of rateBuckets) {
            const fresh = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
            if (fresh.length === 0) rateBuckets.delete(key);
            else rateBuckets.set(key, fresh);
        }
    }
    const key = getClientKey(req);
    const recent = (rateBuckets.get(key) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    if (recent.length >= max) {
        rateBuckets.set(key, recent);
        const oldest = recent[0] ?? now;
        return {
            allowed: false,
            retryAfterSeconds: Math.max(
                1,
                Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000)
            ),
        };
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    return { allowed: true };
};

export default async function handler(req: Request) {
    const requestId = createRequestId('tel');

    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    }
    if (req.method !== 'POST') {
        return jsonResponse(405, { error: { message: 'Method Not Allowed' } }, requestId);
    }
    if (!isSameOrigin(req)) {
        return jsonResponse(403, { error: { message: 'Forbidden' } }, requestId);
    }

    const rateLimit = checkRateLimit(req);
    if (!rateLimit.allowed) {
        return new Response(JSON.stringify({ error: { message: 'Too many requests.' } }), {
            status: 429,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                'Retry-After': String(rateLimit.retryAfterSeconds),
                'X-Request-Id': requestId,
            },
        });
    }

    let body: unknown;
    try {
        body = await req.json();
    } catch {
        return jsonResponse(400, { error: { message: 'Malformed JSON body.' } }, requestId);
    }

    const parsed = clientErrorReportSchema.safeParse(body);
    if (!parsed.success) {
        return jsonResponse(400, { error: { message: 'Invalid telemetry payload.' } }, requestId);
    }
    const report = parsed.data;

    emitStructuredLog('error', CLIENT_ERROR_EVENT, {
        requestId,
        release: report.release ? sanitizeLogText(report.release, 80) : SERVER_RELEASE(),
        name: sanitizeLogText(report.name, 120),
        message: sanitizeLogText(report.message, 300),
        stack: report.stack ? sanitizeLogText(report.stack, 800) : null,
        context: report.context ? sanitizeLogText(report.context, 120) : null,
        route: report.route ? sanitizeLogText(report.route, 120) : null,
        componentStack: report.componentStack ? sanitizeLogText(report.componentStack, 600) : null,
    });

    return new Response(null, {
        status: 204,
        headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId },
    });
}
