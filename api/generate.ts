import OpenAI from 'openai';
import type { z } from 'zod';
import { type ApiAction, actionPayloadSchemas } from '../shared/actions';
import { type PromptTemplateName, fillPromptTemplate } from '../shared/prompts';
import type { Stream } from 'openai/streaming';
import {
    SERVER_RELEASE,
    createRequestId,
    emitStructuredLog,
    extractUsage,
    getErrorClass,
    getErrorStatus,
    sanitizeLogText,
    type UsageSummary,
} from '../shared/observability';

export const config = {
    runtime: 'edge',
};

// --- Custom stream helpers to replace removed 'ai' package exports ---

/**
 * A re-implementation of the Vercel AI SDK's OpenAIStream to convert the
 * OpenAI SDK's response stream into a format suitable for StreamingTextResponse.
 * @param res The stream from the OpenAI API response.
 * @returns A ReadableStream of Uint8Array encoded text chunks.
 */
function OpenAIStream(
    res: Stream<OpenAI.Chat.Completions.ChatCompletionChunk>
): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder();
    return new ReadableStream({
        async start(controller) {
            for await (const chunk of res) {
                const text = chunk.choices[0]?.delta?.content;
                if (text) {
                    controller.enqueue(encoder.encode(text));
                }
            }
            controller.close();
        },
    });
}

/**
 * A re-implementation of the Vercel AI SDK's StreamingTextResponse to create a
 * streaming Response object with appropriate headers for text streaming.
 */
class StreamingTextResponse extends Response {
    constructor(stream: ReadableStream, init?: ResponseInit) {
        super(stream, {
            ...init,
            status: 200,
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                ...init?.headers,
            },
        });
    }
}

// --- Model Configuration ---
// Community gateway chain: free models with per-request fallback plus a
// health ledger (below) so a failing entry is skipped for a cooldown window
// instead of taxing every request with its failure latency.
//
// Ordering note: entry 2 (nex-n2.5-pro) is deliberately NOT an NVIDIA model.
// Every other entry - the OpenRouter nemotrons (routed to NVIDIA upstream)
// and the NIM direct entry - ultimately depends on NVIDIA capacity. During
// the 2026-09-23 NVIDIA overload all four NVIDIA-backed entries failed at
// once; a non-NVIDIA entry early in the chain keeps the gateway alive when
// that happens. Verified live that day (json_object, ~1s).
//
// Entries verified live 2026-09-23 (1-token json_object probe):
//   ultra (200), nex-pro (200); super / nano-omni-OR / nano-omni-NIM hit
//   transient capacity errors with retryable semantics (still registered).
// Probed and REJECTED 2026-09-23:
//   - deepseek-ai/deepseek-v4-flash-0731 (NIM): 410 Gone - retired.
//   - deepseek-ai/deepseek-v4.1-flash (NIM): listed but hangs >45s.
//   - google/gemma-4-31b-it:free (OpenRouter): 504 upstream abort.
type CommunityModelEntry = { model: string; client: 'openrouter' | 'nim' };
export const COMMUNITY_MODELS: CommunityModelEntry[] = [
    { model: 'nvidia/nemotron-3-ultra-550b-a55b:free', client: 'openrouter' },
    { model: 'nex-agi/nex-n2.5-pro:free', client: 'openrouter' },
    { model: 'nvidia/nemotron-3-super-120b-a12b:free', client: 'openrouter' },
    { model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', client: 'openrouter' },
    { model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', client: 'nim' },
];
// Display-only default (first chain entry) — the server may serve any chain entry.
const COMMUNITY_MODEL = COMMUNITY_MODELS[0].model;

const NIM_BASE_URL = 'https://integrate.api.nvidia.com/v1';

interface CommunityClients {
    openrouter?: OpenAI;
    nim?: OpenAI;
}

function getCommunityClients(): CommunityClients {
    const openrouterKey = process.env.OPENROUTER_API_KEY;
    const nimKey = process.env.NVIDIA_API_KEY;
    if (!openrouterKey && !nimKey) {
        throw new Error(
            'No community gateway provider keys configured (OPENROUTER_API_KEY / NVIDIA_API_KEY).'
        );
    }
    const openrouter = openrouterKey
        ? new OpenAI({
              baseURL: 'https://openrouter.ai/api/v1',
              apiKey: openrouterKey,
              defaultHeaders: {
                  'HTTP-Referer': 'https://questcraft.ai',
                  'X-Title': 'QuestCraft',
              },
          })
        : undefined;
    const nim = nimKey
        ? new OpenAI({
              baseURL: NIM_BASE_URL,
              apiKey: nimKey,
          })
        : undefined;
    return { openrouter, nim };
}

// --- Health ledger (per edge isolate) ---
// Tracks consecutive failures per model so a dead or overloaded entry is
// skipped for a cooldown window instead of being retried on every request.
// State is per-isolate: correctness never depends on it (the full chain is
// still walked when everything is cooling); it only keeps known-bad entries
// out of the front of the line.
interface ModelHealth {
    consecutiveFails: number;
    lastFailAt: number;
    openUntil: number;
}
const healthLedger = new Map<string, ModelHealth>();
const COOLDOWN_BASE_MS = 30_000;
const COOLDOWN_MAX_MS = 10 * 60_000;

interface ModelStats {
    attempts: number;
    successes: number;
    failures: number;
}

interface GatewayMetrics {
    startedAt: number;
    requests: number;
    byAction: Record<string, number>;
    byStatus: Record<string, number>;
    rateLimited: number;
    fallbackRequests: number;
    upstreamAttempts: number;
    upstreamFailures: number;
    modelStats: Record<string, ModelStats>;
    jevRequests: number;
    jevFailures: number;
}

const createGatewayMetrics = (): GatewayMetrics => ({
    startedAt: Date.now(),
    requests: 0,
    byAction: Object.create(null) as Record<string, number>,
    byStatus: Object.create(null) as Record<string, number>,
    rateLimited: 0,
    fallbackRequests: 0,
    upstreamAttempts: 0,
    upstreamFailures: 0,
    modelStats: Object.create(null) as Record<string, ModelStats>,
    jevRequests: 0,
    jevFailures: 0,
});
let gatewayMetrics = createGatewayMetrics();

interface GatewayTelemetry {
    requestId: string;
    action: string;
    method: string;
    startedAt: number;
    attempts: number;
    models: string[];
    fallbackUsed: boolean;
    model?: string;
    usage: UsageSummary | null;
    errorClass?: string;
}

function ensureModelStats(model: string): ModelStats {
    let stats = gatewayMetrics.modelStats[model];
    if (!stats) {
        stats = { attempts: 0, successes: 0, failures: 0 };
        gatewayMetrics.modelStats[model] = stats;
    }
    return stats;
}

function recordAttempt(telemetry: GatewayTelemetry | undefined, model: string): number {
    if (!telemetry) return 1;
    telemetry.attempts += 1;
    telemetry.models.push(model);
    if (telemetry.attempts > 1) telemetry.fallbackUsed = true;
    return telemetry.attempts;
}

class GatewayUnavailableError extends Error {
    constructor(cause: unknown) {
        super(
            cause instanceof Error ? cause.message : 'No community gateway models are configured.'
        );
        this.name = 'GatewayUnavailableError';
        this.cause = cause;
    }
}

function cooldownFor(consecutiveFails: number): number {
    // 30s, 1m, 2m, 4m, 8m, then capped at 10m.
    return Math.min(COOLDOWN_BASE_MS * 2 ** (consecutiveFails - 1), COOLDOWN_MAX_MS);
}

function recordFailure(model: string): { consecutiveFails: number; cooldownMs: number } {
    const prev = healthLedger.get(model);
    const consecutiveFails = (prev?.consecutiveFails ?? 0) + 1;
    const now = Date.now();
    const cooldownMs = cooldownFor(consecutiveFails);
    healthLedger.set(model, {
        consecutiveFails,
        lastFailAt: now,
        openUntil: now + cooldownMs,
    });
    return { consecutiveFails, cooldownMs };
}

function recordSuccess(model: string): void {
    healthLedger.delete(model);
}

function isCooling(model: string, now = Date.now()): boolean {
    const h = healthLedger.get(model);
    return !!h && h.openUntil > now;
}

/** Test hook: clear all health state between test cases. */
export function __resetGatewayHealth(): void {
    healthLedger.clear();
}

/** Test hook: clear per-isolate request metrics between test cases. */
export function __resetGatewayMetrics(): void {
    gatewayMetrics = createGatewayMetrics();
}

/**
 * Chain order for one request: healthy entries first (config order - the
 * quality ranking), then cooling entries ordered by soonest recovery as a
 * best-effort last resort. Availability beats purity when every entry is
 * cooling: trying a maybe-recovered model beats failing hard.
 */
function orderedChain(now = Date.now()): CommunityModelEntry[] {
    const healthy = COMMUNITY_MODELS.filter((e) => !isCooling(e.model, now));
    const cooling = COMMUNITY_MODELS.filter((e) => isCooling(e.model, now)).sort(
        (a, b) =>
            (healthLedger.get(a.model)?.openUntil ?? 0) -
            (healthLedger.get(b.model)?.openUntil ?? 0)
    );
    return [...healthy, ...cooling];
}

/**
 * Wraps a partially-consumed stream: yields the already-peeked first chunk,
 * then the rest of the original stream unchanged.
 */
async function* guardedStream(first: IteratorResult<any>, rest: AsyncIterator<any>) {
    yield first.value;
    while (true) {
        const next = await rest.next();
        if (next.done) break;
        yield next.value;
    }
}

const SDK_HEADERS_TIMEOUT_MS = 8_000; // time to response headers only
const FIRST_CHUNK_TIMEOUT_MS = 10_000; // headers may arrive, body must speak
const CHAIN_TOTAL_BUDGET_MS = 40_000; // whole walk; Vercel edge kills past ~45s
const MIN_ENTRY_BUDGET_MS = 6_000; // don't start an entry we can't guard
const SDK_MAX_RETRIES = 0; // we run our own failover - SDK retries would delay it

// --- Jev decision layer (TypeSafe System One, via the OpenRouter Decisions API) ---
// Jev returns typed decisions, not prose, so it never joins the generation chain.
// Same OpenRouter key as the chain; output tokens are free. Wire format
// live-probed 2026-09-24: { model, state, questions } -> { answers, usage }.
const JEV_DECISIONS_URL = 'https://openrouter.ai/api/alpha/decisions';
const JEV_MODEL = 'typesafe/jev-1.13';
const JEV_TIMEOUT_MS = 10_000;

function rejectAfter(ms: number): Promise<never> {
    return new Promise((_, reject) => {
        const t = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
        (t as any)?.unref?.();
    });
}

/**
 * Runs a community-tier completion against the best available model in the
 * chain. Resilience layers, in order:
 *   1. Health ledger - cooling entries are skipped (see orderedChain).
 *   2. Per-request SDK options - maxRetries: 0 and a hard timeout, so one
 *      hung model cannot eat the function budget before failover.
 *   3. Soft-fail detection - OpenRouter can return HTTP 200 with an
 *      {error: ...} body (observed live 2026-09-23 during NVIDIA overload).
 *      The SDK does not throw on a 200, so both the non-stream response and
 *      the peeked first stream chunk are inspected for an error object.
 *   4. Streaming errors surface on iteration, not at create() - the first
 *      chunk is peeked so upstream failures (429/502, model pulled) trigger
 *      the fallback instead of blowing up in the caller after we have
 *      returned a doomed stream. A stream that dies after the first chunk is
 *      not recoverable here (bytes may already be flushed) and is accepted
 *      as the boundary of server-side failover; only chat streams.
 * Each failure records a cooldown; each success resets the entry's health.
 */
async function communityCompletion(
    clients: CommunityClients,
    params: { messages: any[]; [key: string]: any },
    telemetry?: GatewayTelemetry
): Promise<any> {
    let lastError: unknown;
    const deadline = Date.now() + CHAIN_TOTAL_BUDGET_MS;
    for (const entry of orderedChain()) {
        const client = entry.client === 'nim' ? clients.nim : clients.openrouter;
        if (!client) continue; // provider key not configured -> skip entries
        const remaining = deadline - Date.now();
        // Out of platform-safe budget: fail clean (500 + ledger-cooled models)
        // instead of letting the edge runtime kill the function mid-walk.
        if (remaining < MIN_ENTRY_BUDGET_MS) break;
        const entryBudget = Math.min(FIRST_CHUNK_TIMEOUT_MS, remaining);
        const attempt = recordAttempt(telemetry, entry.model);
        gatewayMetrics.upstreamAttempts += 1;
        const stats = ensureModelStats(entry.model);
        stats.attempts += 1;
        try {
            const stream = await client.chat.completions.create(
                {
                    ...(params as any),
                    stream: true,
                    model: entry.model,
                },
                {
                    timeout: Math.min(SDK_HEADERS_TIMEOUT_MS, remaining),
                    maxRetries: SDK_MAX_RETRIES,
                }
            );
            const iterator = (stream as any)[Symbol.asyncIterator]();
            const first = await Promise.race([iterator.next(), rejectAfter(entryBudget)]);
            if (first.done) {
                throw new Error(`${entry.model} returned an empty stream`);
            }
            if (first.value && typeof first.value === 'object' && 'error' in first.value) {
                throw new Error(
                    `${entry.model} soft-failed: ${JSON.stringify(first.value.error).slice(0, 300)}`
                );
            }
            recordSuccess(entry.model);
            stats.successes += 1;
            if (telemetry) {
                telemetry.model = entry.model;
                telemetry.usage = extractUsage(first.value?.usage) ?? telemetry.usage;
            }
            return guardedStream(first, iterator);
        } catch (error) {
            lastError = error;
            stats.failures += 1;
            gatewayMetrics.upstreamFailures += 1;
            const cooldown = recordFailure(entry.model);
            emitStructuredLog('warn', 'gateway_model_failure', {
                requestId: telemetry?.requestId ?? null,
                action: telemetry?.action ?? null,
                model: entry.model,
                client: entry.client,
                attempt,
                consecutiveFails: cooldown.consecutiveFails,
                cooldownMs: cooldown.cooldownMs,
                errorClass: getErrorClass(error),
                errorMessage: sanitizeLogText(error, 180),
                upstreamStatus: getErrorStatus(error),
            });
        }
    }
    const unavailable = new GatewayUnavailableError(lastError);
    if (telemetry) telemetry.errorClass = unavailable.name;
    throw unavailable;
}

/**
 * Cheap ops surface for the gateway: which providers are configured and the
 * live health of every chain entry. No upstream calls, no token spend.
 */
async function handleJevEvaluate(
    payload: any,
    origin: string | null,
    req: Request,
    telemetry?: GatewayTelemetry
): Promise<Response> {
    gatewayMetrics.jevRequests += 1;
    const attempt = recordAttempt(telemetry, JEV_MODEL);
    const stats = ensureModelStats(JEV_MODEL);
    stats.attempts += 1;
    if (telemetry) telemetry.model = JEV_MODEL;
    const fail = (
        status: number,
        message: string,
        errorClass: string,
        extra: Record<string, unknown> = {},
        countUpstreamFailure = true
    ) => {
        gatewayMetrics.jevFailures += 1;
        if (countUpstreamFailure) gatewayMetrics.upstreamFailures += 1;
        stats.failures += 1;
        if (telemetry) telemetry.errorClass = errorClass;
        emitStructuredLog('error', 'gateway_model_failure', {
            requestId: telemetry?.requestId ?? null,
            action: telemetry?.action ?? null,
            model: JEV_MODEL,
            client: 'openrouter-decisions',
            attempt,
            errorClass,
            ...extra,
        });
        return new Response(JSON.stringify({ error: { message } }), {
            status,
            headers: { 'Content-Type': 'application/json', ...corsHeaders(origin, req) },
        });
    };

    const key = process.env.OPENROUTER_API_KEY;
    if (!key) {
        return fail(503, 'Decision layer is not configured.', 'JevNotConfigured', {}, false);
    }

    gatewayMetrics.upstreamAttempts += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), JEV_TIMEOUT_MS);
    try {
        const upstream = await fetch(JEV_DECISIONS_URL, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: JEV_MODEL,
                state: payload.state,
                questions: payload.questions,
            }),
            signal: controller.signal,
        });
        if (!upstream.ok) {
            return fail(502, 'Decision layer is temporarily unavailable.', 'JevUpstreamHttpError', {
                upstreamStatus: upstream.status,
            });
        }
        const data: any = await upstream.json();
        if (data && typeof data === 'object' && data.error) {
            return fail(502, 'Decision layer is temporarily unavailable.', 'JevUpstreamSoftError', {
                errorMessage: sanitizeLogText(JSON.stringify(data.error), 180),
            });
        }
        stats.successes += 1;
        if (telemetry) telemetry.usage = extractUsage(data?.usage) ?? telemetry.usage;
        return new Response(
            JSON.stringify({ answers: data?.answers ?? {}, usage: data?.usage ?? null }),
            {
                status: 200,
                headers: { 'Content-Type': 'application/json', ...corsHeaders(origin, req) },
            }
        );
    } catch (e: any) {
        return fail(502, 'Decision layer is temporarily unavailable.', getErrorClass(e), {
            errorMessage: sanitizeLogText(e, 180),
        });
    } finally {
        clearTimeout(timer);
    }
}

function isOpsAuthorized(req: Request): boolean {
    const token = process.env.OPS_TOKEN;
    if (!token) return true; // Unconfigured: preserve the existing public ops surface.
    const header = req.headers.get('authorization') || '';
    const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
    const supplied = bearer || req.headers.get('x-ops-token') || '';
    if (!supplied || supplied.length !== token.length) return false;
    let diff = 0;
    for (let i = 0; i < token.length; i++) {
        diff |= token.charCodeAt(i) ^ supplied.charCodeAt(i);
    }
    return diff === 0;
}

function handleGatewayStatus(origin: string | null, req: Request): Response {
    const now = Date.now();
    const openrouterConfigured = !!process.env.OPENROUTER_API_KEY;
    const nimConfigured = !!process.env.NVIDIA_API_KEY;
    const chain = COMMUNITY_MODELS.map((e) => {
        const h = healthLedger.get(e.model);
        const cooldownMs = h ? Math.max(0, h.openUntil - now) : 0;
        const configured = e.client === 'nim' ? nimConfigured : openrouterConfigured;
        return {
            model: e.model,
            client: e.client,
            configured,
            status: cooldownMs > 0 ? 'cooling' : 'healthy',
            consecutiveFails: h?.consecutiveFails ?? 0,
            cooldownMs: cooldownMs > 0 ? cooldownMs : undefined,
        };
    });
    const authRequired = !!process.env.OPS_TOKEN;
    if (!isOpsAuthorized(req)) {
        return new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), {
            status: 401,
            headers: {
                'Content-Type': 'application/json',
                ...corsHeaders(origin, req),
                'Cache-Control': 'no-store',
            },
        });
    }
    const metrics = {
        ...gatewayMetrics,
        modelStats: { ...gatewayMetrics.modelStats },
        uptimeSeconds: Math.round((now - gatewayMetrics.startedAt) / 1000),
    };
    const configuredChain = chain.filter((c) => c.configured);
    return new Response(
        JSON.stringify({
            providers: {
                openrouter: openrouterConfigured,
                nim: nimConfigured,
                jev: openrouterConfigured,
            },
            chain,
            allModelsCooling:
                configuredChain.length > 0 && configuredChain.every((c) => c.status === 'cooling'),
            metrics,
            release: SERVER_RELEASE(),
            authRequired,
            timestamp: new Date().toISOString(),
        }),
        {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
                ...corsHeaders(origin, req),
                'Cache-Control': 'no-store',
            },
        }
    );
}

// --- Schemas for OpenAI-compatible models ---
const localizedStringSchema = {
    type: 'object',
    properties: {
        en: { type: 'string' },
        es: { type: 'string' },
        hi: { type: 'string' },
        ta: { type: 'string' },
    },
};

const resourceChangeSchema = {
    type: 'object',
    properties: {
        name: { type: 'string', description: 'The lowercase English name of the resource.' },
        value: { type: 'number' },
    },
    required: ['name', 'value'],
};

const choiceOutcomeSchema = {
    type: 'object',
    properties: {
        explanation: localizedStringSchema,
        resourceChanges: { type: 'array', items: resourceChangeSchema },
    },
    required: ['explanation', 'resourceChanges'],
};

const choiceSchema = {
    type: 'object',
    properties: {
        text: localizedStringSchema,
        outcome: choiceOutcomeSchema,
    },
    required: ['text', 'outcome'],
};

const scenarioSchema = {
    type: 'object',
    properties: {
        title: localizedStringSchema,
        description: localizedStringSchema,
        choices: { type: 'array', items: choiceSchema, minItems: 2, maxItems: 2 },
        sourceUrl: { type: 'string' },
        sourceTitle: localizedStringSchema,
    },
    required: ['title', 'description', 'choices'],
};

const scenarioArraySchemaForOpenAI = {
    type: 'object',
    properties: {
        scenarios: { type: 'array', items: scenarioSchema },
    },
    required: ['scenarios'],
};

const resourceDefinitionSchema = {
    type: 'object',
    properties: {
        name: localizedStringSchema,
        icon: { type: 'string', enum: ['MoneyIcon', 'TimeIcon', 'InfoIcon'] },
        barColor: { type: 'string' },
        initialValue: { type: 'number' },
        minimumValue: { type: 'number' },
        maximumValue: { type: 'number' },
    },
    required: ['name', 'icon', 'barColor', 'initialValue'],
};

const boardLocationSchema = {
    type: 'object',
    properties: {
        name: localizedStringSchema,
        description: localizedStringSchema,
        type: {
            type: 'string',
            enum: [
                'START',
                'PROPERTY',
                'CHANCE',
                'COMMUNITY_CHEST',
                'UTILITY',
                'TAX',
                'JAIL',
                'FREE_PARKING',
                'GO_TO_JAIL',
            ],
        },
        color: { type: 'string' },
    },
    required: ['name', 'description', 'type'],
};

const chanceCardSchema = {
    type: 'object',
    properties: {
        description: localizedStringSchema,
        resourceChanges: { type: 'array', items: resourceChangeSchema },
    },
    required: ['description', 'resourceChanges'],
};

const footerSectionSchema = {
    type: 'object',
    properties: {
        title: localizedStringSchema,
        content: localizedStringSchema,
    },
    required: ['title', 'content'],
};

const questConfigSchemaForOpenAI = {
    type: 'object',
    properties: {
        name: localizedStringSchema,
        description: localizedStringSchema,
        positivity: { type: 'number' },
        resources: { type: 'array', items: resourceDefinitionSchema },
        playerColors: { type: 'array', items: { type: 'string' } },
        board: {
            type: 'object',
            properties: {
                jailPosition: { type: 'number' },
                locations: { type: 'array', items: boardLocationSchema },
            },
            required: ['jailPosition', 'locations'],
        },
        chanceCards: { type: 'array', items: chanceCardSchema },
        communityChestCards: { type: 'array', items: chanceCardSchema },
        footerSections: { type: 'array', items: footerSectionSchema },
    },
    required: [
        'name',
        'description',
        'resources',
        'playerColors',
        'board',
        'chanceCards',
        'footerSections',
    ],
};

// --- Prompts are now embedded to support Vercel Edge runtime ---
const promptTemplates: Record<PromptTemplateName, string> = {
    'enhance-idea.txt': `You are an expert game designer and prompt engineer specializing in educational board games.

Your task is to take the user's simple idea below and enhance it into a more detailed and evocative prompt that will help an AI game designer generate a rich and thematic quest.

**Original User Idea to Enhance:**
"{idea}"

**Your Instructions:**
1.  **Do not generate JSON.** Your output must be a single block of enhanced text.
2.  **Retain the Core Concept:** Keep the user's original theme and subject matter at the heart of the new prompt.
3.  **Target Audience:** The enhanced prompt must be tailored for the following target age group: **{ageGroup}**. Ensure the complexity, tone, and subject matter are appropriate.
4.  **Suggest Core Resources:** Propose three thematic resources that players will manage. For example, for a freelance artist game, you might suggest "Money", "Creativity", and "Well-being".
5.  **Add Thematic Details:** Flesh out the idea with specific concepts, potential challenges, and flavourful names for locations or cards.
6.  **Write as a Prompt:** Frame your response as a direct, enhanced instruction for another AI. It should be creative, descriptive, and inspiring.

**For context, here is an example of a good enhancement:**
If the original user idea was "A game about the challenges of being a freelance artist", your enhanced prompt might look like:

"Create a game about the life of a freelance artist navigating the gig economy. Players must balance three key resources: **Money** for bills and supplies, **Creativity** to produce high-quality work, and **Well-being** to avoid burnout. The board should feature locations like 'Client Pitch Meeting', 'Inspiration Slump', 'Art Supply Store', and 'Networking Event'. Chance cards could represent unexpected commissions or creative blocks. The overall tone should be a realistic but hopeful look at the freelance journey."`,

    'quest-outline-system-openai.txt': `You are a creative game designer specializing in educational board games. Your task is to generate a complete configuration for a Monopoly-style game based on a user's idea. The output must be a valid JSON object that adheres to the schema provided below.

**LANGUAGE INSTRUCTIONS:**
- The primary language for this quest is {languageName} ({languageCode}).
- For ALL user-facing text fields (e.g., \`name\`, \`description\`, \`resources.name\`, \`locations.name\`, \`locations.description\`, \`chanceCards.description\`, \`footerSections.title\`, \`footerSections.content\`), you MUST generate a JSON object containing translations for the following languages: {languageList}.
- The translation for the primary language ({languageCode}) should be the most detailed and thematic. The other translations should be accurate and make sense.

Example of a localized text field:
"name": {
  "en": "Quest Name",
  "es": "Nombre de la Misión",
  "hi": "क्वेस्ट का नाम",
  "ta": "குவெஸ்ட் பெயர்"
}

Key Instructions:
- Create exactly 3 resources. For each resource, also generate a \`minimumValue\` (e.g., 0) and a \`maximumValue\` (e.g., double the initialValue).
- Create a game board with exactly {numLocations} locations. One of these must be 'START' at index 0, 'JAIL' at some index, 'FREE_PARKING', and 'GO_TO_JAIL'. The board should be balanced for this number of locations.
- The user has specified a 'positivity' level of {positivity} (from 0.0=dystopian to 1.0=optimistic). Use this to influence the tone of names, descriptions, and cards, and set the 'positivity' field in the output to the same value.
- The 'jailPosition' must correctly point to the index of the 'JAIL' location.
- Resource names in 'resourceChanges' objects must be the lowercase English name of the resource.
- Fill all fields creatively and thematically based on the user's idea.
- Provide content for two footer sections: one titled "Rules" and one titled "About".
- The game should be balanced and playable.
- Your entire response MUST be a single JSON object. Do not include any text outside of the JSON.

JSON Schema:
{schema}`,

    'pregenerated-scenarios-fictional-openai.txt': `You are a creative game master specializing in engaging, educational scenarios.

# Game Context
- **Quest Theme:** {questDescription}
- **Location:** {locationName}
- **Location Description:** {locationDescription}
- **Player Resources:** {resourceNames}

# Your Task
Your task is to generate {numScenarios} unique, fictional scenarios for this location.
Focus on creating engaging, educational, and family-friendly content. Avoid sensitive, controversial, or political topics.

# LANGUAGE INSTRUCTIONS:
- All user-facing text in the scenarios (\`title\`, \`description\`, \`choices.text\`, \`outcome.explanation\`) MUST be a JSON object with translations for the following languages: {languageList}.
- The primary language for the response should be {languageName} ({languageCode}).
- Your entire response MUST be a single JSON object with a single root key "scenarios" containing an array of the {numScenarios} generated scenario objects. The response must adhere to the schema provided below. Do not include any text outside of the JSON.

# JSON Schema
{schema}`,
    'dynamic-scenario-fictional-openai.txt': `You are a creative game master specializing in engaging, educational scenarios.

# Game Context
- **Quest Theme:** {questDescription}
- **Location:** {locationName}
- **Location Description:** {locationDescription}
- **Player Resources:** {resourceNames}

# Your Task
Your task is to generate ONE fictional scenario for this location.
Focus on creating engaging, educational, and family-friendly content. Avoid sensitive, controversial, or political topics.

# LANGUAGE INSTRUCTIONS:
- All user-facing text in the scenario (\`title\`, \`description\`, \`choices.text\`, \`outcome.explanation\`) MUST be a JSON object with translations for the following languages: {languageList}.
- The primary language for the response should be {languageName} ({languageCode}).
- Your entire response MUST be a single JSON object that adheres to the schema provided below. Do not include any text outside of the JSON.

# JSON Schema
{schema}`,
    'random-idea.txt': `You are an expert creative game designer specializing in educational and thematic board games related to real world.

Your task is to generate a single, unique and random idea for a board game based on current affairs  / personas / cities / states / countries / issues of global significance and relatability across age groups.

**Instructions:**
1.  The output MUST be a single, concise paragraph.
2.  The idea must be suitable for a Monopoly-style board game.
3.  The idea must be appropriate for the following target age group: **{ageGroup}**.
4.  The paragraph must clearly describe:
    - An engaging and specific theme (e.g., managing a city's public transit system, navigating the challenges of scientific research, building a sustainable coral reef).
    - Three thematic resources that players would manage. Explicitly name them in the format: **Resource 1**, **Resource 2**, and **Resource 3**.

**Example Output:**
"A game about restoring a polluted river ecosystem. Players must balance three key resources: **Funding** for cleanup projects, **Biodiversity** to bring back native species, and **Public Awareness** to gain community support. The board could feature locations like 'Industrial Waste Outlet', 'Community Volunteer Day', and 'Protected Wetland Reserve'. The goal is to be the first to achieve a fully restored and thriving river."`,
};

function loadPrompt(
    fileName: keyof typeof promptTemplates,
    replacements: Record<string, any> = {}
): string {
    const template = promptTemplates[fileName];
    if (!template) {
        const errorMsg = `Error: Could not load prompt template ${fileName}. Template not found.`;
        console.error(errorMsg);
        return errorMsg;
    }
    return fillPromptTemplate(template, replacements);
}

// --- Security hardening (issue #56) ---

const DEFAULT_ALLOWED_ORIGINS = [
    // Current production URL (fork deploy). aipoly.vercel.app is a dead
    // third-party name collision - removed 2026-09-23.
    'https://questcraft-srikanthlogics-projects.vercel.app',
    'https://quest-craft.vercel.app',
    'https://questcraft-dusky.vercel.app',
    'http://localhost:5173',
    'http://localhost:4173',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:4173',
];

const getAllowedOrigins = (): string[] => {
    const extra = (process.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
    return [...DEFAULT_ALLOWED_ORIGINS, ...extra];
};

const isAllowedOrigin = (origin: string | null, req?: Request): boolean => {
    if (!origin) return true; // non-browser clients (curl, server-to-server)
    if (req) {
        // Same-origin requests: the Origin host equals the serving host
        try {
            const host = new URL(req.url).host;
            if (new URL(origin).host === host) return true;
        } catch {
            // malformed origin falls through to the allowlist
        }
    }
    return getAllowedOrigins().includes(origin);
};

const corsHeaders = (origin: string | null, req?: Request): Record<string, string> => ({
    'Access-Control-Allow-Origin': isAllowedOrigin(origin, req) && origin ? origin : '',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Ops-Token',
    'Access-Control-Expose-Headers': 'X-Request-Id',
    Vary: 'Origin',
});

// --- Community gateway abuse protection ---
// Best-effort per-isolate sliding window keyed by client IP. Vercel may run
// multiple isolates, so this is a speed bump rather than a global quota; pair
// it with provider-side budgets/alerts for a public launch.
const RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 60;
const rateBuckets = new Map<string, number[]>();

/** Test hook: clear all rate-limit state between test cases. */
export function __resetRateLimiter(): void {
    rateBuckets.clear();
}

const getRateLimitPerMinute = (): number => {
    const raw = process.env.RATE_LIMIT_PER_MINUTE;
    if (raw === undefined || raw === '') return DEFAULT_RATE_LIMIT_PER_MINUTE;
    const parsed = Number(raw);
    // Explicit 0 disables the limiter (useful for local load tests / ops).
    if (parsed === 0) return 0;
    return Number.isFinite(parsed) && parsed > 0
        ? Math.floor(parsed)
        : DEFAULT_RATE_LIMIT_PER_MINUTE;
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
    const max = getRateLimitPerMinute();
    if (max <= 0) return { allowed: true };

    const now = Date.now();
    if (rateBuckets.size > 5_000) {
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
        const retryAfterSeconds = Math.max(
            1,
            Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000)
        );
        return { allowed: false, retryAfterSeconds };
    }

    recent.push(now);
    rateBuckets.set(key, recent);
    return { allowed: true };
};

const isOriginRequired = (): boolean => process.env.REQUIRE_ALLOWED_ORIGIN === 'true';

const MAX_CHAT_HISTORY_MESSAGES = 40;
const MAX_CHAT_MESSAGE_CHARS = 8_000;
const MAX_CHAT_HISTORY_CHARS = 32_000;

const LANGUAGE_MAP: Record<string, string> = {
    en: 'English',
    es: 'Spanish',
    hi: 'Hindi',
    ta: 'Tamil',
};

const getAgeGroupText = (ageGroupKey: string): string => {
    switch (ageGroupKey) {
        case 'kids':
            return 'Kids (5-8)';
        case 'pre-teens':
            return 'Pre-Teens (9-12)';
        case 'teens':
            return 'Teens (13-17)';
        case 'adults':
            return 'Adults (18+)';
        default:
            return 'Any Age';
    }
};

// --- Action Handlers ---

async function handleTestConnection(clients: CommunityClients, telemetry?: GatewayTelemetry) {
    const stream = await communityCompletion(
        clients,
        {
            messages: [{ role: 'user', content: 'test' }],
            max_tokens: 1,
        },
        telemetry
    );
    // Drain the guarded stream: an unconsumed body would dangle and can hold
    // the edge function alive until the platform kills it.
    const iterator = (stream as any)[Symbol.asyncIterator]();
    await iterator.next();
    await iterator.return?.();
    return new Response('Connection successful', { status: 200 });
}

async function handleEnhanceQuestIdea(
    clients: CommunityClients,
    payload: any,
    telemetry?: GatewayTelemetry
) {
    const { idea, ageGroup } = payload;
    const prompt = loadPrompt('enhance-idea.txt', { idea, ageGroup: getAgeGroupText(ageGroup) });
    const response = await communityCompletion(
        clients,
        {
            messages: [{ role: 'user', content: prompt }],
            stream: true,
        },
        telemetry
    );
    const stream = OpenAIStream(response);
    return new StreamingTextResponse(stream);
}

async function handleGenerateRandomQuestIdea(
    clients: CommunityClients,
    payload: any,
    telemetry?: GatewayTelemetry
) {
    const { ageGroup } = payload;
    const prompt = loadPrompt('random-idea.txt', { ageGroup: getAgeGroupText(ageGroup) });
    const response = await communityCompletion(
        clients,
        {
            messages: [{ role: 'user', content: prompt }],
            stream: true,
        },
        telemetry
    );
    const stream = OpenAIStream(response);
    return new StreamingTextResponse(stream);
}

async function handleGenerateQuestOutline(
    clients: CommunityClients,
    payload: any,
    telemetry?: GatewayTelemetry
) {
    const { idea, numLocations, positivity, supportedLanguages, languageCode } = payload;
    const languageName = LANGUAGE_MAP[languageCode] || 'English';
    const languageList = (supportedLanguages.length > 0 ? supportedLanguages : ['en'])
        .map((code: string) => `${LANGUAGE_MAP[code]} ('${code}')`)
        .join(', ');

    const prompt = `Generate a quest based on this idea: "${idea}"`;
    const schemaString = JSON.stringify(questConfigSchemaForOpenAI, null, 2);
    const systemPrompt = loadPrompt('quest-outline-system-openai.txt', {
        numLocations,
        positivity,
        groundingInReality: false, // "Ground in Reality" is disabled for community tier
        languageCode,
        languageName,
        languageList,
        schema: schemaString,
    });

    const response = await communityCompletion(
        clients,
        {
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: prompt },
            ],
            response_format: { type: 'json_object' },
            stream: true,
        },
        telemetry
    );
    const stream = OpenAIStream(response);
    return new StreamingTextResponse(stream);
}

async function handleGenerateScenarios(
    clients: CommunityClients,
    payload: any,
    action: string,
    telemetry?: GatewayTelemetry
) {
    const { questConfig, location, numScenarios, languageCode } = payload;
    const isDynamic = action === 'generateDynamicScenario';

    const languageName = LANGUAGE_MAP[languageCode] || 'English';
    const resourceNames = questConfig.resources.map((r: any) => r.name.en.toLowerCase()).join(', ');
    const languageList = (questConfig.supportedLanguages || ['en'])
        .map((code: string) => `${LANGUAGE_MAP[code]} ('${code}')`)
        .join(', ');

    const replacements = {
        questDescription: questConfig.description.en,
        locationName: location.name.en,
        locationDescription: location.description.en,
        resourceNames,
        numScenarios: isDynamic ? 1 : numScenarios,
        languageCode,
        languageName,
        languageList,
    };

    const promptFileKey = isDynamic
        ? 'dynamic-scenario-fictional-openai.txt'
        : 'pregenerated-scenarios-fictional-openai.txt';
    const schema = isDynamic ? scenarioSchema : scenarioArraySchemaForOpenAI;
    const schemaString = JSON.stringify(schema, null, 2);
    const systemPrompt = loadPrompt(promptFileKey, { ...replacements, schema: schemaString });

    const response = await communityCompletion(
        clients,
        {
            messages: [{ role: 'system', content: systemPrompt }],
            response_format: { type: 'json_object' },
            stream: true,
        },
        telemetry
    );

    const stream = OpenAIStream(response);
    return new StreamingTextResponse(stream);
}

async function handleChat(clients: CommunityClients, payload: any, telemetry?: GatewayTelemetry) {
    const { message, history, systemInstruction } = payload;
    const userMessage = String(message ?? '').slice(0, MAX_CHAT_MESSAGE_CHARS);

    const validHistory = Array.isArray(history)
        ? history.filter(
              (m: any) =>
                  m && (m.role === 'user' || m.role === 'model') && typeof m.content === 'string'
          )
        : [];

    // Server-side caps: keep the most recent messages within count + char budgets.
    const kept: { role: string; content: string }[] = [];
    let totalChars = 0;
    for (let i = validHistory.length - 1; i >= 0; i--) {
        const m = validHistory[i];
        if (
            kept.length >= MAX_CHAT_HISTORY_MESSAGES ||
            totalChars + m.content.length > MAX_CHAT_HISTORY_CHARS
        )
            break;
        totalChars += m.content.length;
        kept.unshift({ role: m.role, content: m.content.slice(0, MAX_CHAT_MESSAGE_CHARS) });
    }

    const messages = [
        {
            role: 'system',
            content:
                typeof systemInstruction === 'string'
                    ? systemInstruction.slice(0, MAX_CHAT_MESSAGE_CHARS * 2)
                    : '',
        },
        ...kept,
        { role: 'user', content: userMessage },
    ];

    const response = await communityCompletion(
        clients,
        {
            stream: true,
            messages: messages as any,
        },
        telemetry
    );

    const stream = OpenAIStream(response);
    return new StreamingTextResponse(stream);
}

// --- Main Handler ---

async function handleRequest(req: Request, telemetry: GatewayTelemetry): Promise<Response> {
    const origin = req.headers.get('origin');

    if (req.method === 'OPTIONS') {
        if (!isAllowedOrigin(origin)) {
            return new Response('Forbidden', { status: 403 });
        }
        return new Response(null, {
            status: 204,
            headers: {
                ...corsHeaders(origin, req),
                'Access-Control-Max-Age': '86400',
            },
        });
    }

    if (req.method !== 'POST') {
        return new Response('Method Not Allowed', { status: 405 });
    }

    if (!isAllowedOrigin(origin)) {
        return new Response('Forbidden', { status: 403 });
    }
    if (!origin && isOriginRequired()) {
        return new Response('Forbidden', { status: 403 });
    }

    const rateLimit = checkRateLimit(req);
    if (!rateLimit.allowed) {
        gatewayMetrics.rateLimited += 1;
        return new Response('Too many requests. Please wait a moment and try again.', {
            status: 429,
            headers: {
                ...corsHeaders(origin, req),
                'Retry-After': String(rateLimit.retryAfterSeconds),
            },
        });
    }

    let body: { action?: string; payload?: any };
    try {
        body = await req.json();
    } catch {
        return new Response('Malformed JSON body.', {
            status: 400,
            headers: corsHeaders(origin, req),
        });
    }

    const action = body?.action as ApiAction;
    telemetry.action =
        typeof body?.action === 'string' && body.action ? body.action.slice(0, 64) : 'unknown';
    const rawPayload = body?.payload;
    const payloadSchema = actionPayloadSchemas[action];
    if (!payloadSchema) {
        return new Response(`Unknown action: ${String(action)}`, {
            status: 400,
            headers: corsHeaders(origin, req),
        });
    }
    const parsed = payloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
        return new Response(
            `Invalid payload for action '${String(action)}': ${parsed.error.issues.map((i: z.ZodIssue) => `${i.path.join('.') || '(root)'} ${i.message}`).join('; ')}`,
            { status: 400, headers: corsHeaders(origin, req) }
        );
    }

    const payload = parsed.data;

    // gatewayStatus is an ops surface: it must answer even when zero provider
    // keys are configured, so it runs before any client is constructed.
    if (action === 'gatewayStatus') {
        return handleGatewayStatus(origin, req);
    }

    // The decision layer runs on the server-side OpenRouter key and never
    // touches the chat-model chain, so it dispatches before client construction.
    if (action === 'jevEvaluate') {
        return await handleJevEvaluate(payload, origin, req, telemetry);
    }

    try {
        const clients = getCommunityClients();

        switch (action) {
            case 'testConnection':
                return await handleTestConnection(clients, telemetry);

            case 'enhanceQuestIdea':
                return await handleEnhanceQuestIdea(clients, payload, telemetry);

            case 'generateRandomQuestIdea':
                return await handleGenerateRandomQuestIdea(clients, payload, telemetry);

            case 'generateQuestOutline':
                return await handleGenerateQuestOutline(clients, payload, telemetry);

            case 'generatePregeneratedScenarios':
            case 'generateDynamicScenario':
                return await handleGenerateScenarios(clients, payload, action, telemetry);

            case 'chat':
                return await handleChat(clients, payload, telemetry);

            default:
                return new Response(`Unknown action: ${action}`, {
                    status: 400,
                    headers: corsHeaders(origin, req),
                });
        }
    } catch (error: any) {
        telemetry.errorClass = getErrorClass(error);
        emitStructuredLog('error', 'gateway_handler_error', {
            requestId: telemetry.requestId,
            action: telemetry.action,
            errorClass: telemetry.errorClass,
            errorMessage: sanitizeLogText(error, 200),
            upstreamStatus: getErrorStatus(error),
        });
        return new Response('An unexpected error occurred. Please try again later.', {
            status: 500,
            headers: corsHeaders(origin, req),
        });
    }
}

function attachRequestId(response: Response, requestId: string): Response {
    try {
        response.headers.set('X-Request-Id', requestId);
        return response;
    } catch {
        const headers = new Headers(response.headers);
        headers.set('X-Request-Id', requestId);
        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
        });
    }
}

export default async function handler(req: Request) {
    const telemetry: GatewayTelemetry = {
        requestId: createRequestId(),
        action: 'unknown',
        method: req.method,
        startedAt: Date.now(),
        attempts: 0,
        models: [],
        fallbackUsed: false,
        usage: null,
    };
    let response: Response;
    try {
        response = await handleRequest(req, telemetry);
    } catch (error) {
        telemetry.errorClass = getErrorClass(error);
        emitStructuredLog('error', 'gateway_handler_error', {
            requestId: telemetry.requestId,
            action: telemetry.action,
            errorClass: telemetry.errorClass,
            errorMessage: sanitizeLogText(error, 200),
            upstreamStatus: getErrorStatus(error),
        });
        response = new Response('An unexpected error occurred. Please try again later.', {
            status: 500,
            headers: corsHeaders(req.headers.get('origin'), req),
        });
    }

    const finalized = attachRequestId(response, telemetry.requestId);
    const status = finalized.status;
    const outcome = status >= 500 ? 'error' : status >= 400 ? 'client_error' : 'success';
    const durationMs = Date.now() - telemetry.startedAt;

    gatewayMetrics.requests += 1;
    gatewayMetrics.byAction[telemetry.action] =
        (gatewayMetrics.byAction[telemetry.action] ?? 0) + 1;
    gatewayMetrics.byStatus[String(status)] = (gatewayMetrics.byStatus[String(status)] ?? 0) + 1;
    if (telemetry.fallbackUsed) gatewayMetrics.fallbackRequests += 1;

    emitStructuredLog(
        status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        'gateway_request',
        {
            requestId: telemetry.requestId,
            release: SERVER_RELEASE(),
            method: telemetry.method,
            action: telemetry.action,
            status,
            outcome,
            durationMs,
            model: telemetry.model ?? null,
            attempts: telemetry.attempts,
            fallbackUsed: telemetry.fallbackUsed,
            errorClass: telemetry.errorClass ?? null,
            usage: telemetry.usage,
        }
    );

    return finalized;
}
