// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { verifyProduction, DEFAULT_PRODUCTION_URL } from '../scripts/smoke-production.mjs';

const okStatus = {
    providers: { openrouter: true, nim: false, jev: true },
    chain: [
        { model: 'a', status: 'healthy' },
        { model: 'b', status: 'cooling' },
    ],
    allModelsCooling: false,
    release: 'sha-abc',
    metrics: { requests: 3 },
};

function response(body: string, status = 200, headers: Record<string, string> = {}) {
    return new Response(body, { status, headers });
}

describe('scripts/smoke-production', () => {
    it('checks gatewayStatus and testConnection against production with Origin and optional token', async () => {
        const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
            const body = JSON.parse(String(init?.body));
            if (body.action === 'gatewayStatus') {
                return response(JSON.stringify(okStatus), 200, { 'x-request-id': 'req_status' });
            }
            if (body.action === 'testConnection') {
                return response('Connection successful', 200, {
                    'x-request-id': 'req_conn',
                });
            }
            return response('unknown', 404);
        });

        const result = await verifyProduction({
            baseUrl: 'https://example.test/',
            token: 'ops-token',
            fetchImpl: fetchImpl as any,
        });

        expect(fetchImpl).toHaveBeenCalledTimes(2);
        const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('https://example.test/api/generate');
        expect(init.method).toBe('POST');
        expect((init.headers as Record<string, string>).Origin).toBe('https://example.test');
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer ops-token');
        expect(JSON.parse(String(init.body))).toEqual({
            action: 'gatewayStatus',
            payload: undefined,
        });
        expect(result).toEqual({
            baseUrl: 'https://example.test',
            providers: okStatus.providers,
            chainHealthy: 1,
            chainTotal: 2,
            allModelsCooling: false,
            release: 'sha-abc',
            requestId: 'req_status',
        });
    });

    it('uses the documented default production URL and omits Authorization without a token', async () => {
        const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
            const body = JSON.parse(String(init?.body));
            if (body.action === 'gatewayStatus') return response(JSON.stringify(okStatus));
            return response('Connection successful');
        });
        const result = await verifyProduction({ fetchImpl: fetchImpl as any });
        expect(result.baseUrl).toBe(DEFAULT_PRODUCTION_URL);
        const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
        expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    });

    it('fails fast when HTTP is non-2xx, providers are missing, JSON is invalid or testConnection fails', async () => {
        const failFetch = (handler: (action: string) => Response) =>
            vi.fn(async (_url: string, init?: RequestInit) => {
                const body = JSON.parse(String(init?.body));
                return handler(body.action);
            }) as any;

        await expect(
            verifyProduction({
                fetchImpl: failFetch(() => response('Unauthorized', 401)),
            })
        ).rejects.toThrow(/gatewayStatus returned HTTP 401/);

        await expect(
            verifyProduction({
                fetchImpl: failFetch(() =>
                    response(
                        JSON.stringify({
                            providers: { openrouter: false, nim: false },
                            chain: [],
                        })
                    )
                ),
            })
        ).rejects.toThrow(/no community gateway provider key configured/);

        await expect(
            verifyProduction({ fetchImpl: failFetch(() => response('not-json')) })
        ).rejects.toThrow(/non-JSON/);

        await expect(
            verifyProduction({
                fetchImpl: failFetch((action) =>
                    action === 'gatewayStatus'
                        ? response(JSON.stringify(okStatus))
                        : response('bad gateway', 200)
                ),
            })
        ).rejects.toThrow(/testConnection unexpected body/);
    });
});
