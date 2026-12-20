import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import telemetryHandler, { __resetTelemetryRateLimiter } from '../../api/telemetry';

const ORIGIN = 'https://questcraft-srikanthlogics-projects.vercel.app';

const validReport = {
    event: 'client_error',
    name: 'TypeError',
    message: 'Failed for user billing@example.com with Bearer abc.def.ghi',
    stack: 'TypeError: boom\n    at file.js:1:1',
    context: 'logger.error',
    route: '#/game',
    release: 'abc1234',
};

function post(body: unknown, headers: Record<string, string> = {}, raw = false) {
    return new Request(`${ORIGIN}/api/telemetry`, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            origin: ORIGIN,
            ...headers,
        },
        body: raw ? String(body) : JSON.stringify(body),
    });
}

const jsonLogs = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls
        .map((call) => call[0])
        .filter((arg): arg is string => typeof arg === 'string' && arg.startsWith('{'))
        .map((line) => JSON.parse(line));

beforeEach(() => {
    __resetTelemetryRateLimiter();
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
});

describe('api/telemetry', () => {
    it('accepts a metadata-only client error report and logs one scrubbed JSON line', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await telemetryHandler(post(validReport));
        expect(res.status).toBe(204);
        expect(res.headers.get('x-request-id')).toMatch(/^tel_/);

        const logs = jsonLogs(errorSpy);
        expect(logs).toHaveLength(1);
        expect(logs[0]).toMatchObject({
            event: 'client_error',
            level: 'error',
            name: 'TypeError',
            context: 'logger.error',
            route: '#/game',
            release: 'abc1234',
        });
        expect(logs[0].requestId).toBe(res.headers.get('x-request-id'));
        expect(logs[0].message).not.toContain('billing@example.com');
        expect(logs[0].message).not.toContain('abc.def.ghi');
        expect(JSON.stringify(logs[0])).not.toContain('billing@example.com');
        expect(JSON.stringify(logs[0])).not.toContain('abc.def.ghi');
    });

    it('rejects unknown fields so prompt/response content cannot be smuggled in', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await telemetryHandler(
            post({ ...validReport, prompt: 'secret prompt content' })
        );
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
            error: { message: 'Invalid telemetry payload.' },
        });
        expect(jsonLogs(errorSpy)).toHaveLength(0);
    });

    it('rejects malformed JSON, wrong methods and cross-origin callers', async () => {
        expect((await telemetryHandler(post('{not-json', {}, true))).status).toBe(400);

        const wrongMethod = new Request(`${ORIGIN}/api/telemetry`, {
            method: 'GET',
            headers: { origin: ORIGIN },
        });
        expect((await telemetryHandler(wrongMethod)).status).toBe(405);

        const crossOrigin = await telemetryHandler(
            post(validReport, { origin: 'https://evil.example' })
        );
        expect(crossOrigin.status).toBe(403);
    });

    it('rate limits repeated reports per IP with Retry-After', async () => {
        vi.stubEnv('TELEMETRY_RATE_LIMIT_PER_MINUTE', '2');
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const headers = { 'x-forwarded-for': '203.0.113.5' };
        expect((await telemetryHandler(post(validReport, headers))).status).toBe(204);
        expect((await telemetryHandler(post(validReport, headers))).status).toBe(204);
        const limited = await telemetryHandler(post(validReport, headers));
        expect(limited.status).toBe(429);
        expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
        expect(jsonLogs(errorSpy)).toHaveLength(2);
    });
});
