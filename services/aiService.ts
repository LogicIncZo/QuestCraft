import type { Chat } from '@google/genai';
import type {
    QuestConfig,
    Player,
    BoardLocation,
    ManagedScenario,
    AiProviderSettings,
    LanguageCode,
    AiProviderId,
} from '../types';
import { auditLogService } from './auditLogService';
import { statsService } from './statsService';
import { settingsService, PROVIDER_CONFIGS } from './settingsService';
import {
    questConfigSchema,
    dynamicScenarioSchema,
    scenarioArraySchema,
    aiChoiceSchema,
} from './schemas';
import { getLocalizedString } from '../utils/localization';
import { apiRequestBody } from '../shared/actions';
import { logger } from './logger';

type GenAIModule = typeof import('@google/genai');
let genAIModulePromise: Promise<GenAIModule> | null = null;
const loadGenAI = (): Promise<GenAIModule> => {
    if (!genAIModulePromise) {
        genAIModulePromise = import('@google/genai');
    }
    return genAIModulePromise;
};
const createGeminiClient = async (apiKey: string) => {
    const { GoogleGenAI } = await loadGenAI();
    return new GoogleGenAI({ apiKey });
};

export class TokenLimitExceededError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TokenLimitExceededError';
    }
}

const LANGUAGE_MAP: Record<LanguageCode, string> = {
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
        case 'young-adults':
            return 'Young Adults (18-25)';
        case 'adults':
            return 'Adults (26-64)';
        case 'seniors':
            return 'Seniors (65+)';
        default:
            return 'Any Age';
    }
};

const getApiKey = (providerId: AiProviderId): string => {
    // 1. User-provided session key takes highest priority
    const sessionApiKey = settingsService.getSessionApiKey();
    if (sessionApiKey) {
        return sessionApiKey;
    }

    // 2. No shared environment key is available in the browser bundle. Provider
    // keys are supplied per-tab via Settings (sessionStorage) or through the
    // Community gateway; shared secrets stay server-side in the edge function.
    const providerName = PROVIDER_CONFIGS[providerId]?.name || providerId;
    throw new Error(
        `${providerName} API key is not configured. Enter one in Settings (kept for this tab only) or use the Community tier.`
    );
};

const preflightCheck = () => {
    // Only check the limit if the user is NOT using their own override key or the community gateway
    const providerId = settingsService.getAiSettings().providerId;
    const isUsingOverrideKey = !!settingsService.getSessionApiKey();
    if (!isUsingOverrideKey && providerId !== 'community') {
        if (statsService.isTokenLimitExceeded()) {
            const { limit } = statsService.getTokenUsage();
            throw new TokenLimitExceededError(
                `You have used the shared API key's quota of ${limit.toLocaleString()} tokens. To continue, please go to Settings and provide your own personal API key.`
            );
        }
    }
};

/**
 * Helper function to process streaming text responses from the Community Gateway.
 * @param response The fetch Response object.
 * @returns A promise that resolves to the full text content of the stream.
 */
const STREAM_IDLE_TIMEOUT_MS = 60_000;

/**
 * Wraps reader.read() with an idle timeout: if no bytes arrive within
 * timeoutMs, the stream is cancelled and an error is thrown instead of
 * hanging the UI forever on a stalled connection. (issue #55)
 */
async function readWithIdleTimeout(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    timeoutMs: number
): Promise<ReadableStreamReadResult<Uint8Array>> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            reader.cancel('Idle timeout').catch(() => {});
            reject(
                new Error(`Stream idle for over ${timeoutMs / 1000}s. Connection appears stalled.`)
            );
        }, timeoutMs);
    });
    try {
        return await Promise.race([reader.read(), timeout]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function processCommunityGatewayStream(response: Response): Promise<string> {
    if (!response.ok) {
        const detail = (await response.text().catch(() => '')).trim();
        throw new Error(
            detail
                ? `Community Gateway Error: ${detail}`
                : `Community Gateway Error: HTTP ${response.status}`
        );
    }
    if (!response.body) {
        throw new Error('Community Gateway stream response has no body.');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponseText = '';

    try {
        // eslint-disable-next-line no-constant-condition
        while (true) {
            const { done, value } = await readWithIdleTimeout(reader, STREAM_IDLE_TIMEOUT_MS);
            if (done) break;
            fullResponseText += decoder.decode(value, { stream: true });
        }
    } finally {
        reader.releaseLock();
    }
    return fullResponseText;
}

// --- Helper to mask API keys for logging ---
const maskApiKey = (key: string): string => {
    if (!key || key.length < 8) return 'Invalid or Not Set';
    return `${key.substring(0, 4)}...${key.substring(key.length - 4)}`;
};

// --- Prompt Loading ---
const promptCache = new Map<string, string>();
const warnedPromptPaths = new Set<string>();
export const loadPrompt = async (
    path: string,
    replacements: Record<string, string | number | string[]> = {}
): Promise<string> => {
    let template = promptCache.get(path);
    if (!template) {
        try {
            const response = await fetch(path);
            if (!response.ok) throw new Error(`Failed to fetch prompt: ${path}`);
            template = await response.text();
            promptCache.set(path, template);
        } catch (error) {
            if (!warnedPromptPaths.has(path)) {
                warnedPromptPaths.add(path);
                logger.error(
                    `[PromptManager] Prompt file "${path}" is missing or unreadable — falling back to a generic prompt. Quest quality will be degraded.`,
                    error
                );
            }
            return `Generate content based on the user's request.`;
        }
    }
    return Object.entries(replacements).reduce((prompt, [key, value]) => {
        return prompt.replace(new RegExp(`{${key}}`, 'g'), String(value));
    }, template);
};

/**
 * Fetch wrapper that aborts the request after `timeoutMs` and converts the
 * abort into a GatewayTimeoutError. The Community Gateway proxies to upstream
 * model providers that can stall indefinitely (serverless function timeouts,
 * provider outages); without an explicit timeout the caller waits forever and
 * the game deadlocks in GENERATING_SCENARIO.
 */
export class GatewayTimeoutError extends Error {
    constructor(timeoutMs: number) {
        super(
            `Community Gateway request timed out after ${timeoutMs / 1000}s (upstream may be overloaded).`
        );
        this.name = 'GatewayTimeoutError';
    }
}

export const GATEWAY_TIMEOUT_MS = 45_000;

const fetchWithTimeout = async (
    url: string,
    init: RequestInit,
    timeoutMs: number = GATEWAY_TIMEOUT_MS
): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const external = init.signal;
    const onExternalAbort = () => controller.abort();
    external?.addEventListener('abort', onExternalAbort);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } catch (error: any) {
        if (error?.name === 'AbortError') {
            // Caller-initiated cancel propagates as AbortError; our own timeout
            // is converted to GatewayTimeoutError so callers can tell them apart.
            if (external?.aborted) throw error;
            throw new GatewayTimeoutError(timeoutMs);
        }
        throw error;
    } finally {
        clearTimeout(timer);
        external?.removeEventListener('abort', onExternalAbort);
    }
};

// --- Retry Logic ---
export const withRetry = async <T>(
    apiCall: () => Promise<T>,
    maxRetries = 3,
    initialDelay = 1000
): Promise<T> => {
    let retries = 0;
    let delay = initialDelay;

    // eslint-disable-next-line no-constant-condition
    while (true) {
        try {
            return await apiCall();
        } catch (e: any) {
            if (e instanceof TokenLimitExceededError) {
                throw e; // Do not retry on token limit errors
            }
            const status = e?.response?.status || e?.status;
            const isRateLimitError = status === 429;
            const isServerError = status >= 500 && status <= 599;
            const isNetworkError = e.message?.includes('Failed to fetch');
            const isTimeoutError = e instanceof GatewayTimeoutError;
            const isClientError =
                typeof status === 'number' && status >= 400 && status < 500 && !isRateLimitError;

            if (isClientError) {
                // 401/403/404 etc: retrying will not fix a bad key or bad request. Fail fast.
                logger.error(
                    `API call failed with client error ${status}. Not retrying.`,
                    e.message
                );
                throw e;
            }

            if (
                (isRateLimitError || isServerError || isNetworkError || isTimeoutError) &&
                retries < maxRetries
            ) {
                retries++;
                logger.warn(
                    `API call failed with retryable error. Retrying in ${delay}ms... (Attempt ${retries}/${maxRetries})`,
                    e.message
                );
                await new Promise((resolve) => setTimeout(resolve, delay));
                delay *= 2;
            } else {
                logger.error(
                    'API call failed after multiple retries or with a non-retryable error.',
                    e
                );
                throw e;
            }
        }
    }
};

// Some OpenAI-compatible backends (notably proxied Claude models) reject a
// system-only conversation. Always pair the system prompt with a short user
// turn asking for the JSON object.
const openAIJsonMessages = (systemInstruction: string) => [
    { role: 'system', content: systemInstruction },
    { role: 'user', content: 'Return only the JSON object described above.' },
];

// --- OpenAI-compatible API Helper ---
const fetchOpenAICompatible = async (settings: AiProviderSettings, body: object): Promise<any> => {
    const apiKey = getApiKey(settings.providerId);
    if (!settings.baseUrl || !settings.model) {
        throw new Error('Base URL or Model Name is missing for OpenAI-compatible provider.');
    }

    logger.debug(`[AI] Making OpenAI-compatible request to ${settings.baseUrl}/chat/completions`);
    logger.finest('[AI] OpenAI-compatible request body:', body);

    const response = await fetch(`${settings.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
    });

    const responseText = await response.text();
    logger.finest('[AI] OpenAI-compatible response text:', responseText);

    if (!response.ok) {
        let errorMessage = `API request failed with status ${response.status}.`;
        if (responseText) {
            try {
                const errorJson = JSON.parse(responseText);
                errorMessage += ` Message: ${errorJson.error?.message || responseText}`;
            } catch (e) {
                errorMessage += ` Response: ${responseText}`;
            }
        }
        logger.error(
            `[AI] OpenAI-compatible request failed with status ${response.status}`,
            responseText
        );
        const error = new Error(errorMessage);
        (error as any).status = response.status;
        throw error;
    }

    if (!responseText) {
        throw new Error('The API returned a successful but empty response.');
    }

    try {
        return JSON.parse(responseText);
    } catch (e) {
        const snippet =
            responseText.length > 100 ? responseText.substring(0, 100) + '...' : responseText;
        throw new Error(
            `Failed to parse valid JSON from API response. Response text begins with: "${snippet}"`
        );
    }
};

// --- Service Functions ---

export interface ConnectionTestResult {
    /** True when the backend answered with reasoning tokens but no visible content. */
    reasoningOnly: boolean;
}

const extractContentText = (value: unknown): string => {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) {
        return value
            .map((part) => {
                if (typeof part === 'string') return part;
                if (part && typeof part === 'object' && 'text' in part) {
                    return String((part as { text?: unknown }).text ?? '');
                }
                return '';
            })
            .join('');
    }
    return '';
};

const extractMessageText = (value: unknown): string => extractContentText(value).trim();

export const testConnection = async (
    settings: AiProviderSettings
): Promise<ConnectionTestResult> => {
    logger.info(`[AI] Testing connection for provider: ${settings.providerId}`);

    if (settings.providerId === 'community') {
        const response = await fetchWithTimeout('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(apiRequestBody('testConnection', undefined)),
        });
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Community Gateway connection failed: ${errorText}`);
        }
        return { reasoningOnly: false };
    }

    const apiKey = getApiKey(settings.providerId);
    const isGemini = settings.providerId === 'gemini';
    const apiCall = async (): Promise<ConnectionTestResult> => {
        if (isGemini) {
            if (!settings.model) throw new Error('Model Name is missing.');
            const ai = await createGeminiClient(apiKey);
            await ai.models.generateContent({
                model: settings.model,
                contents: 'test',
                config: { thinkingConfig: { thinkingBudget: 0 } },
            });
            return { reasoningOnly: false };
        }

        // OpenAI-compatible: verify the probe actually produced a message.
        const data = await fetchOpenAICompatible(settings, {
            model: settings.model,
            messages: [{ role: 'user', content: 'test' }],
            max_tokens: 1,
        });
        const message = data?.choices?.[0]?.message;
        const content = extractMessageText(message?.content);
        const reasoning = extractMessageText(message?.reasoning_content ?? message?.reasoning);
        if (!content && !reasoning) {
            throw new Error('API returned a successful response with no content or reasoning.');
        }
        return { reasoningOnly: !content && reasoning.length > 0 };
    };
    // Don't retry tests aggressively
    return withRetry(apiCall, 1, 0);
};

// --- Jev decision layer (community gateway) ---
export interface QuestIdeaScreenResult {
    suitableProbability: number;
    improvementHint: string | null;
}

// Pre-screen a quest idea with the Jev decision model (System One). Runs on the
// community tier only and is strictly best-effort: any failure resolves to null
// and the caller proceeds without screening.
export const evaluateQuestIdea = async (
    idea: string,
    ageGroup: string
): Promise<QuestIdeaScreenResult | null> => {
    const settings = settingsService.getAiSettings();
    const logDetails = {
        mode: 'Jev Idea Screen' as const,
        prompt: idea,
        requestDetails: {
            ageGroup,
            provider: settings.providerId,
        },
        model: 'typesafe/jev-1.13 (decisions)',
    };
    try {
        const response = await fetchWithTimeout('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(
                apiRequestBody('jevEvaluate', {
                    state: `A creator is designing an educational board game quest for ${getAgeGroupText(
                        ageGroup
                    )}. They submitted this quest idea: """${idea}"""`,
                    questions: {
                        educational_suitability: {
                            type: 'noul',
                            instructions:
                                'Does this idea work well as an educational board game quest for this age group? Consider clarity, scope, and age-appropriateness.',
                        },
                        improvement_hint: {
                            type: 'choice',
                            instructions:
                                'Which single improvement would most help this idea as a quest?',
                            options: [
                                'Anchor it in a real-world place or system',
                                'Narrow the scope to one concrete topic',
                                'Add stakes appropriate for the age group',
                                'The idea is already well-scoped',
                            ],
                        },
                    },
                })
            ),
        });
        if (!response.ok) return null;
        const data: any = await response.json();
        const answers = data?.answers ?? {};
        const probability = answers.educational_suitability?.noul;
        if (typeof probability !== 'number') {
            auditLogService.addLog({
                ...logDetails,
                response: JSON.stringify(data),
                error: 'missing educational_suitability.noul',
            });
            return null;
        }
        auditLogService.addLog({
            ...logDetails,
            response: JSON.stringify({
                probability,
                hint: answers.improvement_hint?.choice ?? null,
            }),
            error: null,
        });
        return {
            suitableProbability: probability,
            improvementHint: answers.improvement_hint?.choice ?? null,
        };
    } catch (e: any) {
        logger.warn('[AI] Jev idea screening unavailable, proceeding without it.', e);
        auditLogService.addLog({ ...logDetails, response: '', error: e?.message || String(e) });
        return null;
    }
};

export const enhanceQuestIdea = async (idea: string, ageGroup: string): Promise<string> => {
    logger.info('[AI] Starting enhanceQuestIdea call...');
    const settings = settingsService.getAiSettings();
    preflightCheck();

    const isCommunity = settings.providerId === 'community';
    const apiKey = isCommunity ? 'N/A' : getApiKey(settings.providerId);
    const maskedSettings = { ...settings, apiKey: isCommunity ? 'N/A' : maskApiKey(apiKey) };
    const isGemini = settings.providerId === 'gemini';

    const prompt = await loadPrompt('prompts/enhance-idea.txt', {
        idea,
        ageGroup: getAgeGroupText(ageGroup),
    });
    logger.debug('[AI] Enhance idea prompt:', prompt);

    const logDetails = {
        mode: 'Enhance Idea' as const,
        prompt: prompt,
        requestDetails: { action: 'enhance_idea', idea: idea, ageGroup, settings: maskedSettings },
        model: settings.model,
        inputTokens: undefined as number | undefined,
        outputTokens: undefined as number | undefined,
    };

    try {
        const apiCall = async (): Promise<string> => {
            if (isCommunity) {
                logger.info('[AI] Calling Community Gateway for enhance idea...');
                const response = await fetchWithTimeout('/api/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(apiRequestBody('enhanceQuestIdea', { idea, ageGroup })),
                });
                const text = await processCommunityGatewayStream(response);
                // Token usage from community tier is not available due to streaming
                logDetails.inputTokens = undefined;
                logDetails.outputTokens = undefined;
                return text;
            } else if (!isGemini) {
                logger.info(
                    `[AI] Calling OpenAI-compatible model for enhance idea: ${settings.model}`
                );
                const jsonResponse = await fetchOpenAICompatible(settings, {
                    model: settings.model,
                    messages: [{ role: 'user', content: prompt }],
                });

                if (jsonResponse.usage) {
                    logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                    logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                    statsService.updateTokens({
                        inputTokens: logDetails.inputTokens,
                        outputTokens: logDetails.outputTokens,
                    });
                }
                return jsonResponse.choices[0].message.content;
            } else {
                logger.info(`[AI] Calling Gemini model for enhance idea: ${settings.model}`);
                const ai = await createGeminiClient(apiKey);
                const response = await ai.models.generateContent({
                    model: settings.model,
                    contents: prompt,
                });
                if (response.usageMetadata) {
                    const inputTokens = response.usageMetadata.promptTokenCount || 0;
                    const totalTokens = response.usageMetadata.totalTokenCount || 0;
                    const outputTokens = Math.max(0, totalTokens - inputTokens);
                    logDetails.inputTokens = inputTokens;
                    logDetails.outputTokens = outputTokens;
                    statsService.updateTokens({ inputTokens, outputTokens });
                }
                return response.text ?? '';
            }
        };

        const text = await withRetry(apiCall);
        if (!text) throw new Error('The API returned an empty response.');

        logger.info('[AI] enhanceQuestIdea call successful.');
        logger.finest('[AI] Enhanced idea response:', text);
        auditLogService.addLog({ ...logDetails, response: text, error: null });
        return text.trim();
    } catch (e: any) {
        auditLogService.addLog({ ...logDetails, response: '', error: e.message });
        throw e;
    }
};

export const generateRandomQuestIdea = async (ageGroup: string): Promise<string> => {
    logger.info('[AI] Starting generateRandomQuestIdea call...');
    const settings = settingsService.getAiSettings();
    preflightCheck();

    const isCommunity = settings.providerId === 'community';
    const apiKey = isCommunity ? 'N/A' : getApiKey(settings.providerId);
    const maskedSettings = { ...settings, apiKey: isCommunity ? 'N/A' : maskApiKey(apiKey) };
    const isGemini = settings.providerId === 'gemini';

    const prompt = await loadPrompt('prompts/random-idea.txt', {
        ageGroup: getAgeGroupText(ageGroup),
    });
    logger.debug('[AI] Random idea prompt:', prompt);

    const logDetails = {
        mode: 'Enhance Idea' as const, // Re-using this mode is fine for logging
        prompt: prompt,
        requestDetails: { action: 'generate_random_idea', ageGroup, settings: maskedSettings },
        model: settings.model,
        inputTokens: undefined as number | undefined,
        outputTokens: undefined as number | undefined,
    };

    try {
        const apiCall = async (): Promise<string> => {
            if (isCommunity) {
                logger.info('[AI] Calling Community Gateway for random idea...');
                const response = await fetchWithTimeout('/api/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(apiRequestBody('generateRandomQuestIdea', { ageGroup })),
                });
                const text = await processCommunityGatewayStream(response);
                return text;
            } else if (!isGemini) {
                logger.info(
                    `[AI] Calling OpenAI-compatible model for random idea: ${settings.model}`
                );
                const jsonResponse = await fetchOpenAICompatible(settings, {
                    model: settings.model,
                    messages: [{ role: 'user', content: prompt }],
                });

                if (jsonResponse.usage) {
                    logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                    logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                    statsService.updateTokens({
                        inputTokens: logDetails.inputTokens,
                        outputTokens: logDetails.outputTokens,
                    });
                }
                return jsonResponse.choices[0].message.content;
            } else {
                logger.info(`[AI] Calling Gemini model for random idea: ${settings.model}`);
                const ai = await createGeminiClient(apiKey);
                const response = await ai.models.generateContent({
                    model: settings.model,
                    contents: prompt,
                });
                if (response.usageMetadata) {
                    const inputTokens = response.usageMetadata.promptTokenCount || 0;
                    const totalTokens = response.usageMetadata.totalTokenCount || 0;
                    const outputTokens = Math.max(0, totalTokens - inputTokens);
                    logDetails.inputTokens = inputTokens;
                    logDetails.outputTokens = outputTokens;
                    statsService.updateTokens({ inputTokens, outputTokens });
                }
                return response.text ?? '';
            }
        };

        const text = await withRetry(apiCall);
        if (!text) throw new Error('The API returned an empty response.');

        logger.info('[AI] generateRandomQuestIdea call successful.');
        logger.finest('[AI] Random idea response:', text);
        auditLogService.addLog({ ...logDetails, response: text, error: null });
        return text.trim();
    } catch (e: any) {
        auditLogService.addLog({ ...logDetails, response: '', error: e.message });
        throw e;
    }
};

export const generateQuestOutline = async (
    idea: string,
    numLocations: number,
    positivity: number,
    groundingInReality: boolean,
    supportedLanguages: LanguageCode[]
): Promise<QuestConfig> => {
    logger.info('[AI] Starting generateQuestOutline call...');
    const settings = settingsService.getAiSettings();
    preflightCheck();

    const isCommunity = settings.providerId === 'community';
    const apiKey = isCommunity ? 'N/A' : getApiKey(settings.providerId);
    const maskedSettings = { ...settings, apiKey: isCommunity ? 'N/A' : maskApiKey(apiKey) };
    const isGemini = settings.providerId === 'gemini';

    const languageCode = settingsService.getLanguage();
    const languageName = LANGUAGE_MAP[languageCode];
    const languageList = (
        supportedLanguages.length > 0 ? supportedLanguages : (['en'] as LanguageCode[])
    )
        .map((code) => `${LANGUAGE_MAP[code]} ('${code}')`)
        .join(', ');

    const promptReplacements = {
        numLocations,
        positivity,
        groundingInReality: String(groundingInReality),
        languageCode,
        languageName,
        languageList,
    };
    const userPrompt = `Generate a quest based on this idea: "${idea}"`;

    const logDetails = {
        mode: 'Quest Maker' as const,
        prompt: userPrompt,
        systemInstruction: '',
        requestDetails: {
            action: 'generate_outline',
            idea,
            numLocations,
            positivity,
            groundingInReality,
            supportedLanguages,
            settings: maskedSettings,
        },
        model: settings.model,
        inputTokens: undefined as number | undefined,
        outputTokens: undefined as number | undefined,
    };

    try {
        const apiCall = async (): Promise<string> => {
            if (isCommunity) {
                logger.info('[AI] Calling Community Gateway for quest outline...');
                const response = await fetchWithTimeout('/api/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(
                        apiRequestBody('generateQuestOutline', {
                            idea,
                            numLocations,
                            positivity,
                            groundingInReality,
                            supportedLanguages,
                            languageCode,
                        })
                    ),
                });
                const jsonText = await processCommunityGatewayStream(response);
                logDetails.inputTokens = undefined;
                logDetails.outputTokens = undefined;
                return jsonText;
            } else if (!isGemini) {
                const schemaString = JSON.stringify(questConfigSchema, null, 2).replace(/"/g, '"');
                const systemInstruction = await loadPrompt(
                    'prompts/quest-outline-system-openai.txt',
                    { ...promptReplacements, schema: schemaString }
                );
                logDetails.systemInstruction = systemInstruction;
                logger.info(
                    `[AI] Calling OpenAI-compatible model for quest outline: ${settings.model}`
                );

                const jsonResponse = await fetchOpenAICompatible(settings, {
                    model: settings.model,
                    messages: [
                        { role: 'system', content: systemInstruction },
                        { role: 'user', content: userPrompt },
                    ],
                    response_format: { type: 'json_object' },
                });

                if (jsonResponse.usage) {
                    logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                    logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                    statsService.updateTokens({
                        inputTokens: logDetails.inputTokens,
                        outputTokens: logDetails.outputTokens,
                    });
                }
                return jsonResponse.choices[0].message.content;
            } else {
                const systemInstruction = await loadPrompt(
                    'prompts/quest-outline-system.txt',
                    promptReplacements
                );
                logDetails.systemInstruction = systemInstruction;
                logger.info(`[AI] Calling Gemini model for quest outline: ${settings.model}`);

                const ai = await createGeminiClient(apiKey);
                const response = await ai.models.generateContent({
                    model: settings.model,
                    contents: userPrompt,
                    config: {
                        systemInstruction,
                        responseMimeType: 'application/json',
                        responseSchema: questConfigSchema,
                    },
                });
                if (response.usageMetadata) {
                    const inputTokens = response.usageMetadata.promptTokenCount || 0;
                    const totalTokens = response.usageMetadata.totalTokenCount || 0;
                    const outputTokens = Math.max(0, totalTokens - inputTokens);
                    logDetails.inputTokens = inputTokens;
                    logDetails.outputTokens = outputTokens;
                    statsService.updateTokens({ inputTokens, outputTokens });
                }
                return response.text ?? '';
            }
        };

        const text = await withRetry(apiCall);
        if (!text) throw new Error('The API returned an empty response.');

        logger.info('[AI] generateQuestOutline call successful.');
        logger.finest('[AI] Quest outline response:', text);
        auditLogService.addLog({ ...logDetails, response: text, error: null });
        const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/);
        const jsonText = jsonMatch ? jsonMatch[1] : text;
        const json = JSON.parse(jsonText);

        json.positivity = positivity;
        json.groundingInReality = groundingInReality;
        json.supportedLanguages = supportedLanguages;
        if (json.board && Array.isArray(json.board.locations)) {
            const jailIndex = json.board.locations.findIndex((loc: any) => loc.type === 'JAIL');
            json.board.jailPosition =
                jailIndex !== -1 ? jailIndex : Math.floor(json.board.locations.length / 2);
        }
        return json as QuestConfig;
    } catch (e: any) {
        auditLogService.addLog({ ...logDetails, response: '', error: e.message });
        throw e;
    }
};

export const generatePregeneratedScenarios = async ({
    questConfig,
    location,
    numScenarios,
}: {
    questConfig: Omit<QuestConfig, 'pregeneratedScenarios'>;
    location: BoardLocation;
    numScenarios: number;
    language?: unknown;
    useGrounding?: boolean;
}): Promise<ManagedScenario[]> => {
    if (numScenarios <= 0) return [];

    logger.info(
        `[AI] Starting generatePregeneratedScenarios for location "${getLocalizedString(location.name, 'en')}"...`
    );
    const settings = settingsService.getAiSettings();
    preflightCheck();

    const isCommunity = settings.providerId === 'community';
    const apiKey = isCommunity ? 'N/A' : getApiKey(settings.providerId);
    const maskedSettings = { ...settings, apiKey: isCommunity ? 'N/A' : maskApiKey(apiKey) };
    const isGemini = settings.providerId === 'gemini';

    const languageCode = settingsService.getLanguage();
    const isGrounded = !!questConfig.groundingInReality;
    const resourceNames = questConfig.resources
        .map((r) => getLocalizedString(r.name, 'en').toLowerCase())
        .join(', ');
    const supportedLanguages =
        questConfig.supportedLanguages || (['en', 'es', 'hi', 'ta'] as LanguageCode[]);

    const logDetails = {
        mode: 'Pregenerated Scenarios' as const,
        prompt: '',
        requestDetails: {
            questName: getLocalizedString(questConfig.name, 'en'),
            location: getLocalizedString(location.name, 'en'),
            numScenarios,
            grounded: isGrounded,
            language: languageCode,
            settings: maskedSettings,
        },
        model: settings.model,
        inputTokens: undefined as number | undefined,
        outputTokens: undefined as number | undefined,
    };

    try {
        const apiCall = async (): Promise<string> => {
            if (isCommunity) {
                logger.info('[AI] Calling Community Gateway for pre-gen scenarios...');
                const response = await fetchWithTimeout('/api/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(
                        apiRequestBody('generatePregeneratedScenarios', {
                            questConfig,
                            location,
                            numScenarios,
                            languageCode,
                        })
                    ),
                });
                const jsonText = await processCommunityGatewayStream(response);
                logDetails.inputTokens = undefined;
                logDetails.outputTokens = undefined;
                return jsonText;
            }

            // This part remains unchanged as it handles non-community providers
            const languageName = LANGUAGE_MAP[languageCode];
            const languageList = supportedLanguages
                .map((code) => `${LANGUAGE_MAP[code]} ('${code}')`)
                .join(', ');
            const promptReplacements = {
                questDescription: getLocalizedString(questConfig.description, 'en'),
                locationName: getLocalizedString(location.name, 'en'),
                locationDescription: getLocalizedString(location.description, 'en'),
                resourceNames,
                numScenarios,
                languageCode,
                languageName,
                languageList,
            };

            if (isGrounded) {
                if (isGemini) {
                    const ai = await createGeminiClient(apiKey);
                    const prompt = await loadPrompt(
                        'prompts/pregenerated-scenarios-grounded.txt',
                        promptReplacements
                    );
                    logDetails.prompt = prompt;
                    logger.info(
                        `[AI] Calling Gemini (grounded) for pre-gen scenarios: ${settings.model}`
                    );
                    const response = await ai.models.generateContent({
                        model: settings.model,
                        contents: prompt,
                        config: { tools: [{ googleSearch: {} }] },
                    });
                    if (response.usageMetadata) {
                        const inputTokens = response.usageMetadata.promptTokenCount || 0;
                        const totalTokens = response.usageMetadata.totalTokenCount || 0;
                        const outputTokens = Math.max(0, totalTokens - inputTokens);
                        logDetails.inputTokens = inputTokens;
                        logDetails.outputTokens = outputTokens;
                        statsService.updateTokens({ inputTokens, outputTokens });
                    }
                    return response.text ?? '';
                } else {
                    const schemaString = JSON.stringify(scenarioArraySchema, null, 2).replace(
                        /"/g,
                        '"'
                    );
                    const systemInstruction = await loadPrompt(
                        'prompts/pregenerated-scenarios-grounded-openai.txt',
                        { ...promptReplacements, schema: schemaString }
                    );
                    logDetails.prompt = systemInstruction;
                    logger.info(
                        `[AI] Calling OpenAI-compatible (grounded) for pre-gen scenarios: ${settings.model}`
                    );
                    const jsonResponse = await fetchOpenAICompatible(settings, {
                        model: settings.model,
                        messages: openAIJsonMessages(systemInstruction),
                        response_format: { type: 'json_object' },
                    });
                    if (jsonResponse.usage) {
                        logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                        logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                        statsService.updateTokens({
                            inputTokens: logDetails.inputTokens,
                            outputTokens: logDetails.outputTokens,
                        });
                    }
                    return jsonResponse.choices[0].message.content;
                }
            } else {
                // Fictional flow
                if (!isGemini) {
                    const schemaString = JSON.stringify(scenarioArraySchema, null, 2).replace(
                        /"/g,
                        '"'
                    );
                    const systemInstruction = await loadPrompt(
                        'prompts/pregenerated-scenarios-fictional-openai.txt',
                        { ...promptReplacements, schema: schemaString }
                    );
                    logDetails.prompt = systemInstruction;
                    logger.info(
                        `[AI] Calling OpenAI-compatible (fictional) for pre-gen scenarios: ${settings.model}`
                    );
                    const jsonResponse = await fetchOpenAICompatible(settings, {
                        model: settings.model,
                        messages: openAIJsonMessages(systemInstruction),
                        response_format: { type: 'json_object' },
                    });
                    if (jsonResponse.usage) {
                        logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                        logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                        statsService.updateTokens({
                            inputTokens: logDetails.inputTokens,
                            outputTokens: logDetails.outputTokens,
                        });
                    }
                    return jsonResponse.choices[0].message.content;
                } else {
                    const prompt = await loadPrompt(
                        'prompts/pregenerated-scenarios-fictional.txt',
                        promptReplacements
                    );
                    logDetails.prompt = prompt;
                    const ai = await createGeminiClient(apiKey);
                    logger.info(
                        `[AI] Calling Gemini (fictional) for pre-gen scenarios: ${settings.model}`
                    );
                    const response = await ai.models.generateContent({
                        model: settings.model,
                        contents: prompt,
                        config: {
                            responseMimeType: 'application/json',
                            responseSchema: scenarioArraySchema,
                        },
                    });
                    if (response.usageMetadata) {
                        const inputTokens = response.usageMetadata.promptTokenCount || 0;
                        const totalTokens = response.usageMetadata.totalTokenCount || 0;
                        const outputTokens = Math.max(0, totalTokens - inputTokens);
                        logDetails.inputTokens = inputTokens;
                        logDetails.outputTokens = outputTokens;
                        statsService.updateTokens({ inputTokens, outputTokens });
                    }
                    return response.text ?? '';
                }
            }
        };

        const text = await withRetry(apiCall);
        if (!text) throw new Error('The API returned an empty response.');
        logger.info('[AI] generatePregeneratedScenarios call successful.');
        logger.finest('[AI] Pre-gen scenarios response:', text);
        auditLogService.addLog({ ...logDetails, response: text, error: null });

        const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/);
        const jsonText = jsonMatch ? jsonMatch[1] : text;

        const parsed = JSON.parse(jsonText);
        const scenarios: Omit<ManagedScenario, 'id' | 'custom' | 'enabled'>[] =
            parsed.scenarios || [];

        return scenarios.map((s, i) => ({
            ...s,
            id: `${getLocalizedString(location.name, 'en').toLowerCase().replace(/\s+/g, '-')}-${i}`,
            custom: false,
            enabled: true,
        }));
    } catch (e: any) {
        auditLogService.addLog({ ...logDetails, response: '', error: e.message });
        throw e;
    }
};

export const generateDynamicScenario = async (
    questConfig: QuestConfig,
    player: Player,
    location: BoardLocation,
    options?: { signal?: AbortSignal }
): Promise<ManagedScenario> => {
    logger.info(
        `[AI] Starting generateDynamicScenario for location "${getLocalizedString(location.name, 'en')}"...`
    );
    const settings = settingsService.getAiSettings();
    preflightCheck();

    const isCommunity = settings.providerId === 'community';
    const apiKey = isCommunity ? 'N/A' : getApiKey(settings.providerId);
    const maskedSettings = { ...settings, apiKey: isCommunity ? 'N/A' : maskApiKey(apiKey) };
    const isGemini = settings.providerId === 'gemini';
    const isGrounded = !!questConfig.groundingInReality;
    const languageCode = settingsService.getLanguage();

    const logDetails = {
        mode: (isGrounded ? 'Dynamic Scenario (Grounded)' : 'Dynamic Scenario (Fictional)') as any,
        prompt: '',
        requestDetails: {
            questName: getLocalizedString(questConfig.name, 'en'),
            location: getLocalizedString(location.name, 'en'),
            grounded: isGrounded,
            language: languageCode,
            settings: maskedSettings,
        },
        model: settings.model,
        inputTokens: undefined as number | undefined,
        outputTokens: undefined as number | undefined,
    };

    try {
        let source: any = null;

        const apiCall = async (): Promise<string> => {
            if (isCommunity) {
                logger.info('[AI] Calling Community Gateway for dynamic scenario...');
                const response = await fetchWithTimeout('/api/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: options?.signal,
                    body: JSON.stringify(
                        apiRequestBody('generateDynamicScenario', {
                            questConfig,
                            player,
                            location,
                            languageCode,
                        })
                    ),
                });
                const jsonText = await processCommunityGatewayStream(response);
                logDetails.inputTokens = undefined;
                logDetails.outputTokens = undefined;
                return jsonText;
            }

            // This part remains unchanged for non-community providers
            const languageName = LANGUAGE_MAP[languageCode];
            const resourceNames = questConfig.resources
                .map((r) => getLocalizedString(r.name, 'en').toLowerCase())
                .join(', ');
            const supportedLanguages =
                questConfig.supportedLanguages || (['en', 'es', 'hi', 'ta'] as LanguageCode[]);
            const languageList = supportedLanguages
                .map((code) => `${LANGUAGE_MAP[code]} ('${code}')`)
                .join(', ');
            const promptReplacements = {
                questDescription: getLocalizedString(questConfig.description, 'en'),
                locationName: getLocalizedString(location.name, 'en'),
                locationDescription: getLocalizedString(location.description, 'en'),
                resourceNames,
                languageCode,
                languageName,
                languageList,
            };

            if (isGrounded) {
                if (isGemini) {
                    const ai = await createGeminiClient(apiKey);
                    const prompt = await loadPrompt(
                        'prompts/dynamic-scenario-grounded.txt',
                        promptReplacements
                    );
                    logDetails.prompt = prompt;
                    logger.info(
                        `[AI] Calling Gemini (grounded) for dynamic scenario: ${settings.model}`
                    );
                    const response = await ai.models.generateContent({
                        model: settings.model,
                        contents: prompt,
                        config: { tools: [{ googleSearch: {} }] },
                    });
                    if (response.usageMetadata) {
                        const inputTokens = response.usageMetadata.promptTokenCount || 0;
                        const totalTokens = response.usageMetadata.totalTokenCount || 0;
                        const outputTokens = Math.max(0, totalTokens - inputTokens);
                        logDetails.inputTokens = inputTokens;
                        logDetails.outputTokens = outputTokens;
                        statsService.updateTokens({ inputTokens, outputTokens });
                    }
                    source = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.[0]?.web;
                    return response.text ?? '';
                } else {
                    // Grounded, OpenAI-compatible
                    const schemaString = JSON.stringify(dynamicScenarioSchema, null, 2).replace(
                        /"/g,
                        '"'
                    );
                    const systemInstruction = await loadPrompt(
                        'prompts/dynamic-scenario-grounded-openai.txt',
                        { ...promptReplacements, schema: schemaString }
                    );
                    logDetails.prompt = systemInstruction;
                    logger.info(
                        `[AI] Calling OpenAI-compatible (grounded) for dynamic scenario: ${settings.model}`
                    );
                    const jsonResponse = await fetchOpenAICompatible(settings, {
                        model: settings.model,
                        messages: openAIJsonMessages(systemInstruction),
                        response_format: { type: 'json_object' },
                    });
                    if (jsonResponse.usage) {
                        logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                        logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                        statsService.updateTokens({
                            inputTokens: logDetails.inputTokens,
                            outputTokens: logDetails.outputTokens,
                        });
                    }
                    return jsonResponse.choices[0].message.content;
                }
            } else {
                // Fictional flow
                if (!isGemini) {
                    const schemaString = JSON.stringify(dynamicScenarioSchema, null, 2).replace(
                        /"/g,
                        '"'
                    );
                    const systemInstruction = await loadPrompt(
                        'prompts/dynamic-scenario-fictional-openai.txt',
                        { ...promptReplacements, schema: schemaString }
                    );
                    logDetails.prompt = systemInstruction;
                    logger.info(
                        `[AI] Calling OpenAI-compatible (fictional) for dynamic scenario: ${settings.model}`
                    );
                    const jsonResponse = await fetchOpenAICompatible(settings, {
                        model: settings.model,
                        messages: openAIJsonMessages(systemInstruction),
                        response_format: { type: 'json_object' },
                    });
                    if (jsonResponse.usage) {
                        logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                        logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                        statsService.updateTokens({
                            inputTokens: logDetails.inputTokens,
                            outputTokens: logDetails.outputTokens,
                        });
                    }
                    return jsonResponse.choices[0].message.content;
                } else {
                    const prompt = await loadPrompt(
                        'prompts/dynamic-scenario-fictional.txt',
                        promptReplacements
                    );
                    logDetails.prompt = prompt;
                    const ai = await createGeminiClient(apiKey);
                    logger.info(
                        `[AI] Calling Gemini (fictional) for dynamic scenario: ${settings.model}`
                    );
                    const response = await ai.models.generateContent({
                        model: settings.model,
                        contents: prompt,
                        config: {
                            responseMimeType: 'application/json',
                            responseSchema: dynamicScenarioSchema,
                        },
                    });
                    if (response.usageMetadata) {
                        const inputTokens = response.usageMetadata.promptTokenCount || 0;
                        const totalTokens = response.usageMetadata.totalTokenCount || 0;
                        const outputTokens = Math.max(0, totalTokens - inputTokens);
                        logDetails.inputTokens = inputTokens;
                        logDetails.outputTokens = outputTokens;
                        statsService.updateTokens({ inputTokens, outputTokens });
                    }
                    return response.text ?? '';
                }
            }
        };

        const text = await withRetry(apiCall);
        if (!text) throw new Error('API returned empty response.');

        logger.info('[AI] generateDynamicScenario call successful.');
        logger.finest('[AI] Dynamic scenario response:', text);
        auditLogService.addLog({ ...logDetails, response: text, error: null });
        const jsonMatch = text.match(/```json\n([\s\S]*?)\n```/);
        const jsonText = jsonMatch ? jsonMatch[1] : text;
        const scenarioData = JSON.parse(jsonText) as any;

        if (isGrounded && !isGemini && scenarioData.sourceUrl) {
            source = { uri: scenarioData.sourceUrl, title: scenarioData.sourceTitle };
        }

        return {
            ...scenarioData,
            id: `dynamic-${Date.now()}`,
            sourceUrl: source?.uri,
            sourceTitle: source?.title,
            custom: true,
            enabled: true,
        };
    } catch (e: any) {
        auditLogService.addLog({ ...logDetails, response: '', error: e.message });
        throw e;
    }
};

const resourceChangeScore = (scenario: ManagedScenario, choiceIndex: number): number => {
    const choice = scenario.choices?.[choiceIndex];
    const changes = choice?.outcome?.resourceChanges ?? [];
    return changes.reduce((sum, change) => {
        const value = Number((change as { value?: unknown })?.value ?? 0);
        return sum + (Number.isFinite(value) ? value : 0);
    }, 0);
};

/**
 * Deterministic fallback when the model cannot produce a valid choice: pick
 * the option with the higher total resource delta, breaking ties toward 0.
 */
export const deterministicAIChoice = (scenario: ManagedScenario): number => {
    const choiceCount = scenario.choices?.length ?? 0;
    if (choiceCount <= 1) return 0;
    return resourceChangeScore(scenario, 1) > resourceChangeScore(scenario, 0) ? 1 : 0;
};

const parseAIChoiceResponse = (text: string): { index: number; reasoning?: string } | null => {
    const fenced = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/i);
    const candidates = [fenced?.[1], text];
    for (const raw of candidates) {
        if (!raw) continue;
        let jsonText = raw.trim();
        if (!jsonText) continue;
        try {
            const json = JSON.parse(jsonText);
            if (json?.choiceIndex === 0 || json?.choiceIndex === 1) {
                return { index: json.choiceIndex, reasoning: json.reasoning };
            }
            continue;
        } catch {
            // Try the outermost object if prose wraps the JSON.
        }
        const start = jsonText.indexOf('{');
        const end = jsonText.lastIndexOf('}');
        if (start !== -1 && end > start) {
            jsonText = jsonText.slice(start, end + 1);
            try {
                const json = JSON.parse(jsonText);
                if (json?.choiceIndex === 0 || json?.choiceIndex === 1) {
                    return { index: json.choiceIndex, reasoning: json.reasoning };
                }
            } catch {
                // Not valid JSON; try next candidate.
            }
        }
    }
    return null;
};

export const getAIChoice = async (
    questConfig: QuestConfig,
    scenario: ManagedScenario,
    aiPlayer: Player
): Promise<number> => {
    logger.info(`[AI] Starting getAIChoice for player "${aiPlayer.name}"...`);
    const settings = settingsService.getAiSettings();
    preflightCheck();

    const fallbackIndex = deterministicAIChoice(scenario);
    if (!scenario.choices || scenario.choices.length < 2) {
        logger.warn('AI player choice requires two scenario options; using fallback.');
        return fallbackIndex;
    }
    const maskedSettings: AiProviderSettings & { apiKey?: string } = {
        ...settings,
        apiKey: settings.providerId === 'community' ? 'N/A' : 'Not Set',
    };

    const promptReplacements = {
        questDescription: getLocalizedString(questConfig.description, 'en'),
        aiPlayerResources: JSON.stringify(aiPlayer.resources),
        scenarioTitle: getLocalizedString(scenario.title, 'en'),
        scenarioDescription: getLocalizedString(scenario.description, 'en'),
        choice0_text: getLocalizedString(scenario.choices[0].text, 'en'),
        choice0_outcome_explanation: getLocalizedString(
            scenario.choices[0].outcome.explanation,
            'en'
        ),
        choice0_resource_changes: JSON.stringify(scenario.choices[0].outcome.resourceChanges),
        choice1_text: getLocalizedString(scenario.choices[1].text, 'en'),
        choice1_outcome_explanation: getLocalizedString(
            scenario.choices[1].outcome.explanation,
            'en'
        ),
        choice1_resource_changes: JSON.stringify(scenario.choices[1].outcome.resourceChanges),
    };

    const prompt = await loadPrompt('prompts/ai-player-choice.txt', promptReplacements);

    const logDetails = {
        mode: 'AI Player Choice' as const,
        prompt: prompt,
        requestDetails: {
            questName: getLocalizedString(questConfig.name, 'en'),
            scenarioTitle: getLocalizedString(scenario.title, 'en'),
            aiPlayer: { id: aiPlayer.id, name: aiPlayer.name, resources: aiPlayer.resources },
            settings: maskedSettings,
        },
        model: settings.model,
        inputTokens: undefined as number | undefined,
        outputTokens: undefined as number | undefined,
    };

    try {
        let apiKey = 'N/A';
        if (settings.providerId !== 'community') {
            apiKey = getApiKey(settings.providerId);
            maskedSettings.apiKey = maskApiKey(apiKey);
        }

        let text: string;
        if (settings.providerId === 'community') {
            logger.info('[AI] Calling Community Gateway for AI player choice...');
            const response = await fetchWithTimeout('/api/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    apiRequestBody('chat', {
                        message:
                            'Choose option 0 or 1 and return only the JSON object described in the system prompt.',
                        history: [],
                        systemInstruction: prompt,
                    })
                ),
            });
            text = await processCommunityGatewayStream(response);
        } else if (settings.providerId === 'gemini') {
            const apiCall = async (): Promise<string> => {
                const ai = await createGeminiClient(apiKey);
                logger.info(`[AI] Calling Gemini for AI player choice: ${settings.model}`);
                const response = await ai.models.generateContent({
                    model: settings.model,
                    contents: prompt,
                    config: {
                        responseMimeType: 'application/json',
                        responseSchema: aiChoiceSchema,
                    },
                });
                if (response.usageMetadata) {
                    const inputTokens = response.usageMetadata.promptTokenCount || 0;
                    const totalTokens = response.usageMetadata.totalTokenCount || 0;
                    const outputTokens = Math.max(0, totalTokens - inputTokens);
                    logDetails.inputTokens = inputTokens;
                    logDetails.outputTokens = outputTokens;
                    statsService.updateTokens({ inputTokens, outputTokens });
                }
                return response.text ?? '';
            };
            text = await withRetry(apiCall);
        } else {
            logger.info(`[AI] Calling OpenAI-compatible for AI player choice: ${settings.model}`);
            const jsonResponse = await fetchOpenAICompatible(settings, {
                model: settings.model,
                messages: openAIJsonMessages(prompt),
                response_format: { type: 'json_object' },
            });
            if (jsonResponse.usage) {
                logDetails.inputTokens = jsonResponse.usage.prompt_tokens || 0;
                logDetails.outputTokens = jsonResponse.usage.completion_tokens || 0;
                statsService.updateTokens({
                    inputTokens: logDetails.inputTokens,
                    outputTokens: logDetails.outputTokens,
                });
            }
            text = extractMessageText(jsonResponse?.choices?.[0]?.message?.content);
        }

        if (!text) throw new Error('API returned empty response for AI choice.');

        const parsed = parseAIChoiceResponse(text);
        if (!parsed) {
            logger.warn('AI returned invalid choice response, using deterministic fallback.', text);
            auditLogService.addLog({
                ...logDetails,
                response: text,
                error: 'Invalid AI choice response',
            });
            return fallbackIndex;
        }

        logger.info('[AI] getAIChoice call successful.');
        logger.finest('[AI] AI choice response:', text);
        auditLogService.addLog({ ...logDetails, response: text, error: null });
        logger.debug(
            `[AI] Player "${aiPlayer.name}" chose option ${parsed.index}. Reasoning: ${parsed.reasoning}`
        );
        return parsed.index;
    } catch (e: any) {
        logger.warn('AI player choice failed; using deterministic fallback.', e);
        auditLogService.addLog({ ...logDetails, response: '', error: e.message });
        return fallbackIndex;
    }
};

let chatInstance: Chat | null = null;
let currentSystemInstruction: string | undefined = undefined;
let chatInitPromise: Promise<void> | null = null;
let chatInitGeneration = 0;

const initializeGeminiChat = async (systemInstruction: string, generation: number) => {
    const settings = settingsService.getAiSettings();
    try {
        logger.info('[AI Chat] Initializing new chat instance.');
        logger.finest('[AI Chat] System Instruction:', systemInstruction);
        const apiKey = getApiKey(settings.providerId);
        const ai = await createGeminiClient(apiKey);
        if (generation !== chatInitGeneration) return;
        chatInstance = ai.chats.create({
            model: settings.model || 'gemini-2.5-flash',
            config: { systemInstruction },
        });
        currentSystemInstruction = systemInstruction;
    } catch (e) {
        logger.error('Failed to initialize chat:', e);
        if (generation === chatInitGeneration) {
            chatInstance = null;
        }
    }
};

export const chatManager = {
    initialize: (systemInstruction: string) => {
        const settings = settingsService.getAiSettings();
        if (settings.providerId !== 'gemini') {
            // Community and OpenAI-compatible providers build messages
            // statelessly per request, so only retain the system prompt.
            chatInstance = null;
            chatInitPromise = null;
            chatInitGeneration += 1;
            currentSystemInstruction = systemInstruction;
            return;
        }

        if (chatInstance && systemInstruction === currentSystemInstruction) {
            return;
        }
        if (chatInitPromise && systemInstruction === currentSystemInstruction) {
            return;
        }

        currentSystemInstruction = systemInstruction;
        chatInstance = null;
        const generation = ++chatInitGeneration;
        const promise = initializeGeminiChat(systemInstruction, generation);
        chatInitPromise = promise;
        void promise.finally(() => {
            if (chatInitPromise === promise) chatInitPromise = null;
        });
    },

    sendMessageStream: async function* (
        message: string,
        history: { role: 'user' | 'model'; content: string }[]
    ): AsyncGenerator<string, void, unknown> {
        const settings = settingsService.getAiSettings();
        const isGemini = settings.providerId === 'gemini';
        const isCommunity = settings.providerId === 'community';

        logger.info('[AI Chat] Sending chat message.');
        const logDetails = {
            mode: 'Chat' as const,
            prompt: message,
            systemInstruction: currentSystemInstruction,
            requestDetails: { action: 'chat_message' },
            model: settings.model,
        };

        try {
            preflightCheck();
            let fullResponse = '';
            let tokenUsage: { inputTokens: number; outputTokens: number } | null = null;

            if (isCommunity) {
                const response = await fetchWithTimeout('/api/generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(
                        apiRequestBody('chat', {
                            message,
                            history,
                            systemInstruction: currentSystemInstruction,
                        })
                    ),
                });
                if (!response.ok || !response.body) {
                    const detail = (await response.text().catch(() => '')).trim();
                    throw new Error(
                        detail
                            ? `Community Gateway Error: ${detail}`
                            : `Community Gateway Error: HTTP ${response.status}`
                    );
                }
                const reader = response.body.getReader();
                const decoder = new TextDecoder();

                while (true) {
                    const { done, value } = await readWithIdleTimeout(
                        reader,
                        STREAM_IDLE_TIMEOUT_MS
                    );
                    if (done) break;

                    const chunkText = decoder.decode(value, { stream: true });
                    fullResponse += chunkText;
                    yield chunkText;
                }
            } else if (isGemini) {
                if (chatInitPromise) await chatInitPromise;
                if (!chatInstance) throw new Error('Chat not initialized.');
                const streamResult = await chatInstance.sendMessageStream({ message });
                for await (const chunk of streamResult) {
                    const chunkText = chunk.text;
                    if (chunkText) {
                        fullResponse += chunkText;
                        yield chunkText;
                    }
                }
            } else {
                const apiKey = getApiKey(settings.providerId);
                if (!settings.baseUrl || !settings.model) {
                    throw new Error(
                        'Base URL or Model Name is missing for OpenAI-compatible provider.'
                    );
                }
                const messages: { role: string; content: string }[] = [];
                if (currentSystemInstruction) {
                    messages.push({ role: 'system', content: currentSystemInstruction });
                }
                for (const entry of history || []) {
                    if (!entry?.content) continue;
                    messages.push({
                        role: entry.role === 'model' ? 'assistant' : 'user',
                        content: entry.content,
                    });
                }
                messages.push({ role: 'user', content: message });

                const response = await fetchWithTimeout(`${settings.baseUrl}/chat/completions`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${apiKey}`,
                    },
                    body: JSON.stringify({
                        model: settings.model,
                        messages,
                        stream: true,
                    }),
                });
                if (!response.ok) {
                    const detail = (await response.text().catch(() => '')).trim();
                    throw new Error(
                        detail
                            ? `API request failed with status ${response.status}: ${detail}`
                            : `API request failed with status ${response.status}.`
                    );
                }
                if (!response.body) {
                    throw new Error('The API returned a successful but empty response.');
                }

                let usageSeen = false;
                const recordUsage = (usage: any) => {
                    if (!usage) return;
                    tokenUsage = {
                        inputTokens: usage.prompt_tokens || 0,
                        outputTokens: usage.completion_tokens || 0,
                    };
                    usageSeen = true;
                };
                const applyUsage = () => {
                    if (usageSeen && tokenUsage) statsService.updateTokens(tokenUsage);
                };

                const contentType = response.headers?.get?.('content-type') || '';
                const isEventStream =
                    contentType.includes('text/event-stream') || contentType.includes('ndjson');

                // Shared SSE line parser for both incremental and whole-body paths.
                let sawDone = false;
                const parseSseLine = (line: string): string => {
                    const trimmed = line.trim();
                    if (!trimmed || trimmed.startsWith(':')) return '';
                    if (!trimmed.startsWith('data:')) return '';
                    const data = trimmed.slice(5).trim();
                    if (!data) return '';
                    if (data === '[DONE]') {
                        sawDone = true;
                        return '';
                    }
                    let parsed: any;
                    try {
                        parsed = JSON.parse(data);
                    } catch {
                        return '';
                    }
                    if (parsed?.error) {
                        throw new Error(
                            parsed.error?.message ||
                                (typeof parsed.error === 'string'
                                    ? parsed.error
                                    : 'Streaming error from provider.')
                        );
                    }
                    recordUsage(parsed?.usage);
                    const choice = parsed?.choices?.[0];
                    return extractContentText((choice?.delta ?? choice?.message)?.content);
                };

                const contentStartedAsSse = async (text: string): Promise<string[]> => {
                    const chunks: string[] = [];
                    for (const line of text.split(/\r?\n/)) {
                        const chunk = parseSseLine(line);
                        if (chunk) chunks.push(chunk);
                    }
                    return chunks;
                };

                if (!isEventStream) {
                    const bodyText = await response.text();
                    if (!bodyText) {
                        throw new Error('The API returned a successful but empty response.');
                    }
                    if (bodyText.trimStart().startsWith('data:')) {
                        for (const chunk of await contentStartedAsSse(bodyText)) {
                            fullResponse += chunk;
                            yield chunk;
                        }
                    } else {
                        let data: any;
                        try {
                            data = JSON.parse(bodyText);
                        } catch {
                            const snippet =
                                bodyText.length > 100
                                    ? bodyText.substring(0, 100) + '...'
                                    : bodyText;
                            throw new Error(
                                `Failed to parse valid JSON from API response. Response text begins with: "${snippet}"`
                            );
                        }
                        if (data?.error) {
                            throw new Error(
                                data.error?.message ||
                                    (typeof data.error === 'string'
                                        ? data.error
                                        : 'API error from provider.')
                            );
                        }
                        recordUsage(data?.usage);
                        const content = extractContentText(data?.choices?.[0]?.message?.content);
                        if (!content) {
                            throw new Error('The API returned no visible chat content.');
                        }
                        fullResponse += content;
                        yield content;
                    }
                    applyUsage();
                } else {
                    const reader = response.body.getReader();
                    const decoder = new TextDecoder();
                    let buffer = '';
                    while (true) {
                        const { done, value } = await readWithIdleTimeout(
                            reader,
                            STREAM_IDLE_TIMEOUT_MS
                        );
                        if (value) buffer += decoder.decode(value, { stream: true });
                        let newlineIndex = buffer.indexOf('\n');
                        while (newlineIndex !== -1) {
                            const line = buffer.slice(0, newlineIndex);
                            buffer = buffer.slice(newlineIndex + 1);
                            const chunk = parseSseLine(line);
                            if (chunk) {
                                fullResponse += chunk;
                                yield chunk;
                            }
                            newlineIndex = buffer.indexOf('\n');
                        }
                        if (done || sawDone) break;
                    }
                    buffer += decoder.decode();
                    if (buffer.trim()) {
                        const chunk = parseSseLine(buffer);
                        if (chunk) {
                            fullResponse += chunk;
                            yield chunk;
                        }
                    }
                    if (sawDone) {
                        await reader.cancel().catch(() => {});
                    }
                    applyUsage();
                }
            }

            logger.info('[AI Chat] Stream finished.');
            logger.finest('[AI Chat] Full response:', fullResponse);
            auditLogService.addLog({
                ...logDetails,
                ...(tokenUsage ?? {}),
                response: fullResponse,
                error: null,
            });
        } catch (e: any) {
            logger.error('[AI Chat] Error during sendMessageStream', e);
            auditLogService.addLog({ ...logDetails, response: '', error: e.message });
            if (e instanceof TokenLimitExceededError) {
                yield e.message;
            } else {
                yield `An error occurred: ${e?.message || 'Unknown error'}`;
            }
        }
    },
};
