import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { chatManager } from '../services/aiService';
import { settingsService, defaultSettings } from '../services/settingsService';
import { statsService } from '../services/statsService';
import AiDrawer from '../components/AiDrawer';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';

const fetchMock = global.fetch as ReturnType<typeof vi.fn>;

const configureCustom = () => {
    settingsService.saveSettings({
        ...defaultSettings,
        ai: {
            providerId: 'custom',
            model: 'local-chat-model',
            baseUrl: 'http://127.0.0.1:7779/v1',
            aiRequestDelayMs: 0,
        },
    });
    settingsService.saveSessionApiKey('local-key');
};

const sseResponse = (events: string[]): Response => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
        start(controller) {
            for (const event of events) controller.enqueue(encoder.encode(event));
            controller.close();
        },
    });
    return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
    });
};

const collect = async (message: string, history: { role: 'user' | 'model'; content: string }[]) => {
    const gen = chatManager.sendMessageStream(message, history);
    let full = '';
    for await (const chunk of gen) full += chunk;
    return full;
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    fetchMock.mockReset();
});

describe('custom OpenAI-compatible chat (issue #16)', () => {
    it('streams a text/event-stream /chat/completions reply', async () => {
        configureCustom();
        let requestUrl = '';
        let requestBody: any;
        fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
            requestUrl = String(url);
            requestBody = JSON.parse(String(init?.body));
            return sseResponse([
                'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n',
                'data: {"choices":[{"delta":{"content":"from SSE"}}]}\n\n',
                'data: [DONE]\n\n',
            ]);
        });

        chatManager.initialize('You are a game assistant.');
        const full = await collect('What is a rule?', [
            { role: 'user', content: 'Earlier question' },
            { role: 'model', content: 'Earlier answer' },
        ]);

        expect(full).toBe('Hello from SSE');
        expect(requestUrl).toBe('http://127.0.0.1:7779/v1/chat/completions');
        expect(requestBody.model).toBe('local-chat-model');
        expect(requestBody.stream).toBe(true);
        expect(requestBody.messages).toEqual([
            { role: 'system', content: 'You are a game assistant.' },
            { role: 'user', content: 'Earlier question' },
            { role: 'assistant', content: 'Earlier answer' },
            { role: 'user', content: 'What is a rule?' },
        ]);
    });

    it('handles a non-streaming JSON /chat/completions reply', async () => {
        configureCustom();
        const before = statsService.getTokenUsage().used;
        fetchMock.mockImplementation(async () => {
            return new Response(
                JSON.stringify({
                    choices: [{ message: { content: 'Hello from JSON' } }],
                    usage: { prompt_tokens: 20, completion_tokens: 5 },
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
        });

        chatManager.initialize('System prompt');
        const full = await collect('Hi', []);
        expect(full).toBe('Hello from JSON');
        expect(statsService.getTokenUsage().used).toBe(before + 25);
    });

    it('surfaces provider error details', async () => {
        configureCustom();
        fetchMock.mockResolvedValue(
            new Response('model not loaded', { status: 404 })
        );
        chatManager.initialize('System prompt');
        const full = await collect('Hi', []);
        expect(full).toContain('API request failed with status 404: model not loaded');
    });

    it('enables chat input in the AI drawer for the custom provider', async () => {
        configureCustom();
        Element.prototype.scrollIntoView = vi.fn();
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string) => {
                if (String(url).startsWith('/locales/')) {
                    return { ok: true, json: async () => ({}) } as Response;
                }
                return { ok: true, text: async () => '' } as Response;
            })
        );
        render(
            <LanguageProvider>
                <ConfirmDialogProvider>
                    <AiDrawer
                        open={true}
                        onClose={() => {}}
                        page="docs"
                        questConfig={null}
                        draftQuest={null}
                        onApplyQuestUpdate={() => {}}
                        onOpenSettings={() => {}}
                    />
                </ConfirmDialogProvider>
            </LanguageProvider>
        );

        fireEvent.click(screen.getByRole('button', { name: /Open chat/i }));
        const input = screen.getByRole('textbox', { name: /Message the assistant/i });
        expect(input).not.toBeDisabled();
        expect(screen.queryByText(/Chat is available with/i)).not.toBeInTheDocument();
    });
});
