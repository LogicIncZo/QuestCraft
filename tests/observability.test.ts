import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    CLIENT_ERROR_EVENT,
    clientErrorReportSchema,
    createRequestId,
    emitStructuredLog,
    extractUsage,
    formatLogLine,
    getErrorClass,
    getErrorStatus,
    sanitizeLogText,
} from '../shared/observability';
import {
    createErrorReporter,
    resetDefaultErrorReporter,
    installGlobalErrorReporting,
} from '../services/clientErrorReporter';

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    resetDefaultErrorReporter();
});

describe('shared/observability helpers', () => {
    it('scrubs emails, bearer tokens, key assignments and long tokens then truncates', () => {
        const text = sanitizeLogText(
            'failed for billing@example.com Bearer abc.def.ghi api_key=supersecret sk-1234567890abcdef',
            80
        );
        expect(text).not.toContain('billing@example.com');
        expect(text).not.toContain('abc.def.ghi');
        expect(text).not.toContain('supersecret');
        expect(text).not.toContain('sk-1234567890abcdef');
        expect(text).toContain('[redacted-email]');
        expect(text.length).toBeLessThanOrEqual(80);

        expect(sanitizeLogText('x'.repeat(50), 10)).toHaveLength(10);
    });

    it('normalizes OpenAI, OpenRouter and Jev usage shapes', () => {
        expect(extractUsage({ prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 })).toEqual(
            {
                inputTokens: 10,
                outputTokens: 4,
                totalTokens: 14,
            }
        );
        expect(extractUsage({ input_tokens: 7, output_tokens: 3, cost: 0.001 })).toEqual({
            inputTokens: 7,
            outputTokens: 3,
            totalTokens: 10,
            cost: 0.001,
        });
        expect(extractUsage({ inputTokens: 2, outputTokens: 2 })).toEqual({
            inputTokens: 2,
            outputTokens: 2,
            totalTokens: 4,
        });
        expect(extractUsage({})).toBeNull();
        expect(extractUsage(null)).toBeNull();
        expect(extractUsage('nope')).toBeNull();
    });

    it('classifies errors and creates safe request IDs', () => {
        const error = Object.assign(new Error('down'), { status: 503 });
        expect(getErrorClass(error)).toBe('Error');
        expect(getErrorStatus(error)).toBe(503);
        expect(getErrorClass('nope')).toBe('Error');
        expect(getErrorStatus({ response: { status: 429 } })).toBe(429);

        const id = createRequestId('req');
        expect(id).toMatch(/^req_[a-z0-9]+$/);
        expect(createRequestId('tel')).not.toBe(id);
    });

    it('emits one JSON line per event at the matching severity', () => {
        const sink = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
        const fields = { requestId: 'req_1', action: 'chat' };
        const line = emitStructuredLog('warn', 'gateway_request', fields, sink);
        expect(sink.warn).toHaveBeenCalledWith(line);
        const parsed = JSON.parse(line);
        expect(parsed).toMatchObject({
            level: 'warn',
            event: 'gateway_request',
            requestId: 'req_1',
            action: 'chat',
        });
        expect(parsed.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
        expect(JSON.parse(formatLogLine('info', 'x'))).toMatchObject({ level: 'info', event: 'x' });
    });
});

describe('clientErrorReporter', () => {
    it('is a no-op when disabled', () => {
        const transport = vi.fn();
        const reporter = createErrorReporter({ enabled: false, transport });
        expect(reporter.report(new Error('boom'))).toBeNull();
        expect(transport).not.toHaveBeenCalled();
    });

    it('builds a scrubbed strict payload and deduplicates repeated errors', () => {
        let now = 10_000;
        const transport = vi.fn();
        const reporter = createErrorReporter({
            enabled: true,
            endpoint: '/api/telemetry',
            release: 'sha-1',
            now: () => now,
            route: () => '#/maker',
            transport,
        });
        const error = new Error('failed for billing@example.com Bearer secret.token');
        error.name = 'TypeError';
        error.stack = 'TypeError: failed for billing@example.com\n at app.js:1:1';

        const report = reporter.report(error, { context: 'unit-test' });
        expect(report).not.toBeNull();
        expect(report).toMatchObject({
            event: CLIENT_ERROR_EVENT,
            name: 'TypeError',
            context: 'unit-test',
            route: '#/maker',
            release: 'sha-1',
        });
        expect(report?.message).not.toContain('billing@example.com');
        expect(report?.message).not.toContain('secret.token');
        expect(report?.stack).not.toContain('billing@example.com');
        expect(clientErrorReportSchema.safeParse(report).success).toBe(true);
        expect(transport).toHaveBeenCalledTimes(1);
        const [body, endpoint] = transport.mock.calls[0];
        expect(endpoint).toBe('/api/telemetry');
        expect(JSON.parse(body)).toEqual(report);
        expect(JSON.stringify(report)).not.toContain('billing@example.com');

        // Identical error inside the dedupe window is dropped.
        expect(reporter.report(error, { context: 'unit-test' })).toBeNull();
        expect(transport).toHaveBeenCalledTimes(1);

        now += 10_001;
        expect(reporter.report(error, { context: 'unit-test' })).not.toBeNull();
        expect(transport).toHaveBeenCalledTimes(2);
    });

    it('handles non-Error values, long text and optional context fields', () => {
        const transport = vi.fn();
        const reporter = createErrorReporter({
            enabled: true,
            release: 'r'.repeat(200),
            route: () => '#' + 'a'.repeat(400),
            transport,
        });
        const report = reporter.report('plain failure', {
            context: 'c'.repeat(300),
            componentStack: 'stack '.repeat(500),
        });
        expect(report).not.toBeNull();
        expect(clientErrorReportSchema.safeParse(report).success).toBe(true);
        expect(report!.context!.length).toBeLessThanOrEqual(120);
        expect(report!.componentStack!.length).toBeLessThanOrEqual(1_150);
        expect(report!.release!.length).toBeLessThanOrEqual(80);
        expect(report!.route!.length).toBeLessThanOrEqual(190);

        const bad = createErrorReporter({ enabled: true, endpoint: '', transport });
        expect(bad.report(new Error('x'))).toBeNull();
    });

    it('installs and removes global error/rejection listeners', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const remove = vi.spyOn(window, 'removeEventListener');
        const cleanup = installGlobalErrorReporting();
        expect(add).toHaveBeenCalledWith('error', expect.any(Function));
        expect(add).toHaveBeenCalledWith('unhandledrejection', expect.any(Function));
        cleanup();
        expect(remove).toHaveBeenCalledWith('error', expect.any(Function));
        expect(remove).toHaveBeenCalledWith('unhandledrejection', expect.any(Function));
    });
});
