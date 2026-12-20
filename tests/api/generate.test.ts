import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('openai', () => {
    const create = vi.fn(async function* () {
        yield { choices: [{ delta: { content: 'ok' } }] };
    });
    class MockOpenAI {
        chat = { completions: { create } };
    }
    return { default: MockOpenAI, __create: create };
});

import handler, {
    COMMUNITY_MODELS,
    __resetGatewayHealth,
    __resetGatewayMetrics,
    __resetRateLimiter,
} from '../../api/generate';
import * as openaiModule from 'openai';

const typedMockCreate = (openaiModule as unknown as { __create: ReturnType<typeof vi.fn> })
    .__create;

const ALLOWED_ORIGIN = 'https://questcraft-srikanthlogics-projects.vercel.app';

// Env stubs must not leak between tests — NVIDIA_API_KEY set in one suite
// would otherwise make the 'NIM skipped' test see a configured key.
afterEach(() => {
    vi.unstubAllEnvs();
});

// The gateway health ledger persists across requests within a process;
// reset it so cooldowns earned in one test never leak into the next.
beforeEach(() => {
    __resetGatewayHealth();
    __resetGatewayMetrics();
    __resetRateLimiter();
});

function postRequest(body: string | object, origin: string | null = ALLOWED_ORIGIN) {
    return new Request('https://questcraft-srikanthlogics-projects.vercel.app/api/generate', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            ...(origin ? { origin } : {}),
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
}

describe('api/generate security hardening (issue #56)', () => {
    beforeEach(() => {
        vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
        typedMockCreate.mockClear();
    });

    it('allows requests from an allowlisted origin', async () => {
        const res = await handler(
            postRequest({
                action: 'chat',
                payload: {
                    message: 'hi',
                    history: [],
                    systemInstruction: 'You are a helpful game master.',
                },
            })
        );
        expect(res.status).toBe(200);
        expect(typedMockCreate).toHaveBeenCalled();
    });

    it('allows requests without an Origin header (non-browser clients)', async () => {
        const res = await handler(
            postRequest(
                {
                    action: 'chat',
                    payload: {
                        message: 'hi',
                        history: [],
                        systemInstruction: 'You are a helpful game master.',
                    },
                },
                null
            )
        );
        expect(res.status).toBe(200);
    });

    it('blocks requests from a non-allowlisted origin with 403', async () => {
        const res = await handler(
            postRequest(
                {
                    action: 'chat',
                    payload: {
                        message: 'hi',
                        history: [],
                        systemInstruction: 'You are a helpful game master.',
                    },
                },
                'https://evil.example'
            )
        );
        expect(res.status).toBe(403);
        expect(typedMockCreate).not.toHaveBeenCalled();
    });

    it('answers OPTIONS preflight with 204 and CORS headers for allowed origins', async () => {
        const req = new Request(
            'https://questcraft-srikanthlogics-projects.vercel.app/api/generate',
            {
                method: 'OPTIONS',
                headers: { origin: ALLOWED_ORIGIN },
            }
        );
        const res = await handler(req);
        expect(res.status).toBe(204);
        expect(res.headers.get('access-control-allow-origin')).toBe(ALLOWED_ORIGIN);
    });

    it('returns 400 (not 500) on malformed JSON body', async () => {
        const res = await handler(postRequest('{not json'));
        expect(res.status).toBe(400);
    });

    it('caps oversized chat history server-side', async () => {
        const history = Array.from({ length: 100 }, (_, i) => ({
            role: 'user',
            content: `msg-${i}-${'x'.repeat(2000)}`,
        }));
        const res = await handler(
            postRequest({
                action: 'chat',
                payload: {
                    message: 'hi',
                    history,
                    systemInstruction: 'You are a helpful game master.',
                },
            })
        );
        expect(res.status).toBe(200);

        expect(typedMockCreate).toHaveBeenCalled();
        const messages = typedMockCreate.mock.calls[0][0].messages;
        expect(messages.length).toBeLessThanOrEqual(42); // system + 40 history + user message
        const totalHistoryChars = messages
            .slice(1, -1)
            .reduce((n: number, m: any) => n + m.content.length, 0);
        expect(totalHistoryChars).toBeLessThanOrEqual(32_000 + 40 * 8_000);
        // keeps the most recent messages, not the oldest
        expect(messages[messages.length - 2].content).toContain('msg-99-');
    });

    it('falls back to the next community model when the primary fails', async () => {
        typedMockCreate.mockImplementationOnce(() => {
            throw new Error('OpenRouter quota exceeded for account billing@example.com');
        });

        const res = await handler(
            postRequest({
                action: 'chat',
                payload: {
                    message: 'hi',
                    history: [],
                    systemInstruction: 'You are a helpful game master.',
                },
            })
        );
        expect(res.status).toBe(200);
        expect(typedMockCreate.mock.calls.length).toBeGreaterThanOrEqual(2);
        expect(typedMockCreate.mock.calls[0][0].model).toBe(
            'nvidia/nemotron-3-ultra-550b-a55b:free'
        );
        expect(typedMockCreate.mock.calls[1][0].model).toBe(COMMUNITY_MODELS[1].model);
        const text = await res.text();
        expect(text).not.toContain('quota');
        expect(text).not.toContain('billing@example.com');
        expect(text).not.toContain('OpenRouter');
    });

    it('returns a generic error message when the whole chain fails (no provider error leakage)', async () => {
        typedMockCreate.mockImplementation(() => {
            throw new Error('OpenRouter quota exceeded for account billing@example.com');
        });

        const res = await handler(
            postRequest({
                action: 'chat',
                payload: {
                    message: 'hi',
                    history: [],
                    systemInstruction: 'You are a helpful game master.',
                },
            })
        );
        const text = await res.text();
        expect(text).not.toContain('quota');
        expect(text).not.toContain('billing@example.com');
        expect(text).not.toContain('OpenRouter');
        expect(text).toContain('unexpected error');
        typedMockCreate.mockImplementation(async function* () {
            yield { choices: [{ delta: { content: 'ok' } }] };
        } as any);
    });

    it('falls back to the next model when the primary stream errors before the first chunk', async () => {
        vi.stubEnv('NVIDIA_API_KEY', 'nim-key');
        // First call (ultra via OpenRouter): create() resolves lazily and the
        // upstream 502 only surfaces when the stream is first iterated. The
        // guard peeks chunk #1 inside the try, so this triggers fallback.
        // Note: failures AFTER a chunk has been delivered to the client are
        // not recoverable (streaming already began) — by design.
        typedMockCreate.mockImplementationOnce(() => {
            const bad = async function* () {
                throw new Error('Upstream error from Nvidia: Service temporarily overloaded');
                yield 0; // unreachable; satisfies require-yield
            };
            return bad();
        });

        const res = await handler(
            postRequest({
                action: 'chat',
                payload: { message: 'hi', history: [], systemInstruction: 'sys' },
            })
        );
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(text).not.toContain('Overloaded');
        // Second call must have gone to the next chain entry (super), not the failed model
        expect(typedMockCreate).toHaveBeenCalledTimes(2);
        const secondCallModel = typedMockCreate.mock.calls[1][0].model;
        expect(secondCallModel).not.toBe(COMMUNITY_MODELS[0].model);
    });
});

describe('api/generate beta abuse controls', () => {
    const chatPayload = {
        message: 'hi',
        history: [],
        systemInstruction: 'You are a helpful game master.',
    };

    beforeEach(() => {
        vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
        typedMockCreate.mockReset();
        typedMockCreate.mockImplementation(async function* () {
            yield { choices: [{ delta: { content: 'ok' } }] };
        } as any);
    });

    const requestFromIp = (ip: string, origin: string | null = ALLOWED_ORIGIN) =>
        new Request('https://questcraft-srikanthlogics-projects.vercel.app/api/generate', {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                ...(origin ? { origin } : {}),
                'x-forwarded-for': ip,
            },
            body: JSON.stringify({ action: 'chat', payload: chatPayload }),
        });

    it('rate limits a client IP with 429 and Retry-After while leaving other IPs alone', async () => {
        vi.stubEnv('RATE_LIMIT_PER_MINUTE', '2');

        expect((await handler(requestFromIp('203.0.113.10'))).status).toBe(200);
        expect((await handler(requestFromIp('203.0.113.10'))).status).toBe(200);

        const limited = await handler(requestFromIp('203.0.113.10'));
        expect(limited.status).toBe(429);
        expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
        expect(await limited.text()).toContain('Too many requests');

        expect((await handler(requestFromIp('203.0.113.11'))).status).toBe(200);
    });

    it('can require an allowed Origin for browser-only beta access', async () => {
        vi.stubEnv('REQUIRE_ALLOWED_ORIGIN', 'true');

        const noOrigin = await handler(requestFromIp('203.0.113.20', null));
        expect(noOrigin.status).toBe(403);

        const allowed = await handler(requestFromIp('203.0.113.20', ALLOWED_ORIGIN));
        expect(allowed.status).toBe(200);
    });
});

describe('api/generate gateway robustness (hardening pass 2026-09-09)', () => {
    const chatPayload = {
        message: 'hi',
        history: [],
        systemInstruction: 'sys',
    };

    beforeEach(() => {
        vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
        typedMockCreate.mockReset();
        typedMockCreate.mockImplementation(async function* () {
            yield { choices: [{ delta: { content: 'ok' } }] };
        } as any);
    });

    it('rejects an unknown action with 400 and never touches the AI chain', async () => {
        const res = await handler(postRequest({ action: 'deleteAllUsers', payload: {} }));
        expect(res.status).toBe(400);
        expect(await res.text()).toContain('Unknown action');
        expect(typedMockCreate).not.toHaveBeenCalled();
    });

    it('rejects a chat payload with an empty message via the zod contract', async () => {
        const res = await handler(
            postRequest({ action: 'chat', payload: { ...chatPayload, message: '' } })
        );
        expect(res.status).toBe(400);
        expect(await res.text()).toContain('Invalid payload');
        expect(typedMockCreate).not.toHaveBeenCalled();
    });

    it('rejects an oversized enhanceQuestIdea payload (>8k chars) with 400', async () => {
        const res = await handler(
            postRequest({
                action: 'enhanceQuestIdea',
                payload: { idea: 'x'.repeat(8_001), ageGroup: 'teens' },
            })
        );
        expect(res.status).toBe(400);
        expect(typedMockCreate).not.toHaveBeenCalled();
    });

    it('enforces the generateQuestOutline numeric bounds', async () => {
        for (const numLocations of [1, 41]) {
            const res = await handler(
                postRequest({
                    action: 'generateQuestOutline',
                    payload: {
                        idea: 'A day at the market',
                        numLocations,
                        positivity: 50,
                        groundingInReality: false,
                        supportedLanguages: ['en'],
                        languageCode: 'en',
                    },
                })
            );
            expect(res.status).toBe(400);
        }
        expect(typedMockCreate).not.toHaveBeenCalled();
    });

    it('returns 405 for non-POST/non-OPTIONS methods', async () => {
        const res = await handler(
            new Request('https://questcraft-srikanthlogics-projects.vercel.app/api/generate', {
                method: 'GET',
                headers: { origin: ALLOWED_ORIGIN },
            })
        );
        expect(res.status).toBe(405);
    });

    it('blocks OPTIONS preflight from disallowed origins with 403', async () => {
        const res = await handler(
            new Request('https://questcraft-srikanthlogics-projects.vercel.app/api/generate', {
                method: 'OPTIONS',
                headers: { origin: 'https://evil.example' },
            })
        );
        expect(res.status).toBe(403);
    });

    it('fails closed with a generic 500 when no provider key is configured', async () => {
        vi.stubEnv('OPENROUTER_API_KEY', '');
        vi.stubEnv('NVIDIA_API_KEY', '');
        const res = await handler(postRequest({ action: 'chat', payload: chatPayload }));
        expect(res.status).toBe(500);
        const text = await res.text();
        expect(text).toContain('unexpected error');
        expect(text).not.toContain('OPENROUTER_API_KEY');
    });

    it('falls all the way through the OpenRouter chain to the NIM entry', async () => {
        vi.stubEnv('NVIDIA_API_KEY', 'nim-key');
        // All four OpenRouter entries fail; the fifth call is the NIM
        // nemotron nano entry and succeeds.
        typedMockCreate
            .mockImplementationOnce(() => {
                throw new Error('OpenRouter: model pulled');
            })
            .mockImplementationOnce(() => {
                throw new Error('OpenRouter: rate limited (429)');
            })
            .mockImplementationOnce(() => {
                throw new Error('OpenRouter: upstream overloaded');
            })
            .mockImplementationOnce(() => {
                throw new Error('OpenRouter: upstream overloaded');
            });

        const res = await handler(postRequest({ action: 'chat', payload: chatPayload }));
        expect(res.status).toBe(200);
        expect(typedMockCreate).toHaveBeenCalledTimes(5);
        const fifthCall = typedMockCreate.mock.calls[4][0];
        expect(fifthCall.model).toBe(COMMUNITY_MODELS[COMMUNITY_MODELS.length - 1].model);
        expect(fifthCall.model.endsWith(':free')).toBe(false);
        const text = await res.text();
        expect(text).toContain('ok');
        expect(text).not.toContain('429');
        expect(text).not.toContain('OpenRouter');
    });

    it('skips NIM entries entirely when NVIDIA_API_KEY is not configured', async () => {
        vi.stubEnv('NVIDIA_API_KEY', '');
        typedMockCreate.mockImplementation(() => {
            throw new Error('OpenRouter: everything is down');
        });

        const res = await handler(postRequest({ action: 'chat', payload: chatPayload }));
        expect(res.status).toBe(500);
        // Only the OpenRouter entries were attempted; no NIM models called.
        expect(typedMockCreate).toHaveBeenCalledTimes(
            COMMUNITY_MODELS.filter((m) => m.client === 'openrouter').length
        );
        const calledModels = typedMockCreate.mock.calls.map((c: any[]) => c[0].model);
        expect(calledModels).toEqual(
            COMMUNITY_MODELS.filter((m) => m.client === 'openrouter').map((m) => m.model)
        );
    });

    it('treats an empty stream as a failure and moves to the next entry', async () => {
        typedMockCreate.mockImplementationOnce(async function* () {
            // yields nothing — empty stream
        } as any);

        const res = await handler(postRequest({ action: 'chat', payload: chatPayload }));
        expect(res.status).toBe(200);
        expect(typedMockCreate).toHaveBeenCalledTimes(2);
        const secondCall = typedMockCreate.mock.calls[1][0];
        expect(secondCall.model).toBe(COMMUNITY_MODELS[1].model);
    });

    it('answers testConnection with 200 on a healthy chain', async () => {
        const res = await handler(postRequest({ action: 'testConnection', payload: undefined }));
        expect(res.status).toBe(200);
        expect(await res.text()).toContain('Connection successful');
        const firstCall = typedMockCreate.mock.calls[0][0];
        expect(firstCall.model).toBe(COMMUNITY_MODELS[0].model);
        expect(firstCall.max_tokens).toBe(1);
    });
});

describe('jevEvaluate decision layer (issue #84)', () => {
    const jevPayload = {
        action: 'jevEvaluate',
        payload: {
            state: 'A creator submitted an Aadhaar quest idea for teens.',
            questions: {
                educational_suitability: {
                    type: 'noul',
                    instructions: 'Does this idea work well as an educational quest?',
                },
            },
        },
    };

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('rejects malformed question types with 400', async () => {
        const res = await handler(
            postRequest({
                action: 'jevEvaluate',
                payload: {
                    state: 'x',
                    questions: { s: { type: 'telepathy', instructions: 'x' } },
                },
            })
        );
        expect(res.status).toBe(400);
    });

    it('caps questions at 6 entries with 400', async () => {
        const questions: Record<string, unknown> = {};
        for (let i = 0; i < 7; i++) {
            questions[`q${i}`] = { type: 'noul', instructions: 'x' };
        }
        const res = await handler(
            postRequest({ action: 'jevEvaluate', payload: { state: 'x', questions } })
        );
        expect(res.status).toBe(400);
    });

    it('proxies to the Decisions API and returns typed answers', async () => {
        vi.stubEnv('OPENROUTER_API_KEY', 'test-or-key');
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(
                JSON.stringify({
                    answers: { educational_suitability: { type: 'noul', noul: 0.9 } },
                    usage: { input_tokens: 100, output_tokens: 20, cost: 0.00001 },
                }),
                { status: 200 }
            )
        );
        const res = await handler(postRequest(jevPayload));
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(data.answers.educational_suitability.noul).toBe(0.9);
        expect(data.usage.cost).toBe(0.00001);
        const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
        const sent = JSON.parse(init.body as string);
        expect(sent.model).toBe('typesafe/jev-1.13');
        expect(sent.state).toContain('Aadhaar quest idea');
    });

    it('returns 502 with no upstream error leakage on upstream failure', async () => {
        vi.stubEnv('OPENROUTER_API_KEY', 'test-or-key');
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(JSON.stringify({ error: { message: 'secret upstream detail' } }), {
                status: 400,
            })
        );
        const res = await handler(postRequest(jevPayload));
        expect(res.status).toBe(502);
        const text = await res.text();
        expect(text).not.toContain('secret upstream detail');
    });

    it('surfaces the jev provider flag in gatewayStatus', async () => {
        const res = await handler(postRequest({ action: 'gatewayStatus' }));
        expect(res.status).toBe(200);
        const data = await res.json();
        expect(typeof data.providers.jev).toBe('boolean');
    });
});
