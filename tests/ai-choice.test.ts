import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getAIChoice, deterministicAIChoice } from '../services/aiService';
import { settingsService, defaultSettings } from '../services/settingsService';
import type { ManagedScenario, Player, QuestConfig } from '../types';

const fetchMock = global.fetch as ReturnType<typeof vi.fn>;

const quest = {
    name: { en: 'Budget Quest' },
    description: { en: 'Learn budgeting' },
    resources: [
        {
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-amber-500',
            initialValue: 100,
        },
    ],
    board: { jailPosition: 0, locations: [] },
    chanceCards: [],
    footerSections: [],
} as unknown as QuestConfig;

const player = {
    id: 0,
    name: 'Ada',
    color: 'bg-amber-500',
    position: 0,
    resources: { money: 100 },
    inJail: false,
    jailTurns: 0,
    isBankrupt: false,
} as unknown as Player;

const scenario = {
    id: 's1',
    title: { en: 'Market day' },
    description: { en: 'A stall offers two deals.' },
    choices: [
        {
            text: { en: 'Buy the cheap basket' },
            outcome: {
                explanation: { en: 'Small gain.' },
                resourceChanges: [{ name: 'money', value: 10 }],
            },
        },
        {
            text: { en: 'Invest in the stall' },
            outcome: {
                explanation: { en: 'Bigger gain.' },
                resourceChanges: [{ name: 'money', value: 100 }],
            },
        },
    ],
} as unknown as ManagedScenario;

let gatewayCalls: { url: string; body: any }[] = [];
let completionCalls: any[] = [];

const mockPrompt = async (url: string) => {
    if (String(url).includes('ai-player-choice.txt')) {
        return {
            ok: true,
            text: async () =>
                'Quest: {questDescription} | Scenario: {scenarioTitle} | 0: {choice0_text} | 1: {choice1_text}',
        } as Response;
    }
    return null;
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    gatewayCalls = [];
    completionCalls = [];
    fetchMock.mockReset();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AI seat choices (issue #9)', () => {
    it('uses the custom OpenAI-compatible provider and parses the choice', async () => {
        settingsService.saveSettings({
            ...defaultSettings,
            ai: {
                providerId: 'custom',
                model: 'claude-sonnet-5-5',
                baseUrl: 'http://127.0.0.1:7779/v1',
                aiRequestDelayMs: 0,
            },
        });
        settingsService.saveSessionApiKey('local-key');
        fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
            const prompt = await mockPrompt(url);
            if (prompt) return prompt;
            if (String(url).endsWith('/chat/completions')) {
                completionCalls.push(JSON.parse(String(init?.body)));
                return new Response(
                    JSON.stringify({
                        choices: [
                            {
                                message: {
                                    content:
                                        '```json\n{"choiceIndex": 1, "reasoning": "Higher return."}\n```',
                                },
                            },
                        ],
                        usage: { prompt_tokens: 12, completion_tokens: 8 },
                    }),
                    { status: 200, headers: { 'Content-Type': 'application/json' } }
                );
            }
            throw new Error(`unhandled fetch ${url}`);
        });

        const choice = await getAIChoice(quest, scenario, player);
        expect(choice).toBe(1);
        expect(completionCalls).toHaveLength(1);
        const body = completionCalls[0];
        expect(body.model).toBe('claude-sonnet-5-5');
        expect(body.messages).toHaveLength(2);
        expect(body.messages[0].role).toBe('system');
        expect(body.messages[0].content).toContain('Market day');
        expect(body.messages[0].content).toContain('Invest in the stall');
        expect(body.messages[1].role).toBe('user');
        expect(body.response_format).toEqual({ type: 'json_object' });
    });

    it('uses the community gateway via the chat action and parses fenced JSON', async () => {
        settingsService.saveSettings({ ...defaultSettings });
        fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
            const prompt = await mockPrompt(url);
            if (prompt) return prompt;
            if (String(url) === '/api/generate') {
                gatewayCalls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
                return new Response(
                    '```json\n{"choiceIndex": 0, "reasoning": "Keep funds liquid."}\n```',
                    { status: 200 }
                );
            }
            throw new Error(`unhandled fetch ${url}`);
        });

        const choice = await getAIChoice(quest, scenario, player);
        expect(choice).toBe(0);
        expect(gatewayCalls).toHaveLength(1);
        const body = gatewayCalls[0].body;
        expect(body.action).toBe('chat');
        expect(body.payload.systemInstruction).toContain('Market day');
        expect(body.payload.systemInstruction).toContain('Buy the cheap basket');
        expect(body.payload.message).toMatch(/JSON/i);
        expect(body.payload.history).toEqual([]);
    });

    it('falls back deterministically when the provider fails', async () => {
        settingsService.saveSettings({
            ...defaultSettings,
            ai: {
                providerId: 'custom',
                model: 'broken-model',
                baseUrl: 'http://127.0.0.1:9/v1',
                aiRequestDelayMs: 0,
            },
        });
        settingsService.saveSessionApiKey('local-key');
        fetchMock.mockImplementation(async (url: string) => {
            const prompt = await mockPrompt(url);
            if (prompt) return prompt;
            if (String(url).endsWith('/chat/completions')) {
                return new Response('upstream down', { status: 502 });
            }
            throw new Error(`unhandled fetch ${url}`);
        });
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);

        // Math.random() === 0 would pick option 0; the deterministic fallback
        // sees option 1's larger resource gain and picks 1 every time.
        await expect(getAIChoice(quest, scenario, player)).resolves.toBe(1);
        await expect(getAIChoice(quest, scenario, player)).resolves.toBe(1);
        randomSpy.mockRestore();
    });

    it('falls back deterministically for an invalid choice payload', async () => {
        settingsService.saveSettings({
            ...defaultSettings,
            ai: {
                providerId: 'custom',
                model: 'odd-model',
                baseUrl: 'http://127.0.0.1:9/v1',
                aiRequestDelayMs: 0,
            },
        });
        settingsService.saveSessionApiKey('local-key');
        fetchMock.mockImplementation(async (url: string) => {
            const prompt = await mockPrompt(url);
            if (prompt) return prompt;
            if (String(url).endsWith('/chat/completions')) {
                return new Response(
                    JSON.stringify({
                        choices: [{ message: { content: '{"choiceIndex": 7}' } }],
                    }),
                    { status: 200 }
                );
            }
            throw new Error(`unhandled fetch ${url}`);
        });

        await expect(getAIChoice(quest, scenario, player)).resolves.toBe(1);
    });

    it('breaks equal resource deltas toward option 0', () => {
        const tied = {
            ...scenario,
            choices: [
                { ...scenario.choices[0], outcome: { ...scenario.choices[0].outcome, resourceChanges: [{ name: 'money', value: 5 }] } },
                { ...scenario.choices[1], outcome: { ...scenario.choices[1].outcome, resourceChanges: [{ name: 'money', value: 5 }] } },
            ],
        } as unknown as ManagedScenario;
        expect(deterministicAIChoice(tied)).toBe(0);
    });
});
