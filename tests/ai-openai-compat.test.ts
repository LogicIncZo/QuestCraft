import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateDynamicScenario, generatePregeneratedScenarios } from '../services/aiService';
import { settingsService, defaultSettings } from '../services/settingsService';
import type { BoardLocation, Player, QuestConfig } from '../types';

const fetchMock = global.fetch as ReturnType<typeof vi.fn>;

const location: BoardLocation = {
    name: { en: 'Eco Market' },
    description: { en: 'A market.' },
    type: 'PROPERTY' as never,
};

const scenario = {
    title: { en: 'A test scenario' },
    description: { en: 'Something happens.' },
    choices: [
        {
            text: { en: 'Act' },
            outcome: {
                explanation: { en: 'It worked.' },
                resourceChanges: [{ name: 'cost', value: -10 }],
            },
        },
        {
            text: { en: 'Wait' },
            outcome: {
                explanation: { en: 'It waited.' },
                resourceChanges: [{ name: 'cost', value: 0 }],
            },
        },
    ],
};

const quest: QuestConfig = {
    name: { en: 'Test Quest' },
    description: { en: 'A test.' },
    positivity: 0.5,
    groundingInReality: false,
    resources: [
        {
            name: { en: 'Cost' },
            icon: 'MoneyIcon',
            barColor: 'bg-blue-500',
            initialValue: 100,
        },
    ],
    playerColors: ['bg-amber-500'],
    board: {
        jailPosition: 0,
        locations: [location],
    },
    chanceCards: [],
    footerSections: [],
};

const player: Player = {
    id: 0,
    name: 'Player 1',
    color: 'bg-amber-500',
    position: 0,
    resources: { cost: 100 },
    inJail: false,
    jailTurns: 0,
    isBankrupt: false,
};

const okCompletion = (content: string): Response =>
    new Response(
        JSON.stringify({
            choices: [{ message: { role: 'assistant', content } }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

let completionCalls: any[] = [];

const setupFetch = (content: string) => {
    completionCalls = [];
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
        const target = String(url);
        if (target.startsWith('/prompts/')) {
            return { ok: true, text: async () => 'Prompt template {schema}' } as unknown as Response;
        }
        if (target.endsWith('/chat/completions')) {
            completionCalls.push(JSON.parse(String(init?.body)));
            return okCompletion(content);
        }
        throw new Error(`unhandled fetch ${target}`);
    });
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    fetchMock.mockReset();
    settingsService.saveSettings({
        ...defaultSettings,
        ai: {
            providerId: 'custom',
            model: 'claude-sonnet-5-5',
            baseUrl: 'http://127.0.0.1:7779/v1',
            aiRequestDelayMs: 0,
        },
    });
    settingsService.saveSessionApiKey('bitllm-local');
});

describe('OpenAI-compatible scenario requests (issue #10)', () => {
    it('dynamic grounded scenarios send system + user messages', async () => {
        setupFetch(JSON.stringify({ ...scenario, sourceUrl: 'https://example.com' }));
        const result = await generateDynamicScenario(
            { ...quest, groundingInReality: true },
            player,
            location
        );
        expect(result.title.en).toBe('A test scenario');
        expect(completionCalls).toHaveLength(1);
        const body = completionCalls[0];
        expect(body.messages).toHaveLength(2);
        expect(body.messages[0].role).toBe('system');
        expect(body.messages[0].content.length).toBeGreaterThan(0);
        expect(body.messages[1].role).toBe('user');
        expect(body.messages[1].content.length).toBeGreaterThan(0);
        expect(body.response_format).toEqual({ type: 'json_object' });
    });

    it('dynamic fictional scenarios send system + user messages', async () => {
        setupFetch(JSON.stringify(scenario));
        await generateDynamicScenario(quest, player, location);
        expect(completionCalls).toHaveLength(1);
        const body = completionCalls[0];
        expect(body.messages.map((m: any) => m.role)).toEqual(['system', 'user']);
        expect(body.messages.every((m: any) => m.content.length > 0)).toBe(true);
    });

    it('pregenerated grounded and fictional scenarios send system + user messages', async () => {
        for (const grounded of [true, false]) {
            setupFetch(JSON.stringify({ scenarios: [scenario] }));
            const result = await generatePregeneratedScenarios({
                questConfig: { ...quest, groundingInReality: grounded },
                location,
                numScenarios: 1,
            });
            expect(result).toHaveLength(1);
            expect(completionCalls).toHaveLength(1);
            const body = completionCalls[0];
            expect(body.messages.map((m: any) => m.role)).toEqual(['system', 'user']);
            expect(body.messages.every((m: any) => m.content.length > 0)).toBe(true);
            expect(body.response_format).toEqual({ type: 'json_object' });
        }
    });
});
