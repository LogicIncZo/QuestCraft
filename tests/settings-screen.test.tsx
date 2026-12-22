import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import SettingsScreen from '../components/SettingsScreen';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';
import { settingsService, defaultSettings } from '../services/settingsService';
import { statsService } from '../services/statsService';
import { aiConnectivityService } from '../services/aiConnectivityService';
import { normalizeQuestConfig } from '../utils/questView';
import { testConnection } from '../services/aiService';

vi.mock('../services/aiService', () => ({
    testConnection: vi.fn(),
}));

const testConnectionMock = testConnection as unknown as ReturnType<typeof vi.fn>;

const customQuest = normalizeQuestConfig({
    name: { en: 'My Custom Quest' },
    board: {
        locations: [
            { name: { en: 'Start' }, type: 'START' },
            { name: { en: 'Market' }, type: 'PROPERTY' },
            { name: { en: 'End' }, type: 'PROPERTY' },
        ],
    },
    resources: [{ name: 'Money' }],
});

const baseProps = {
    customQuests: [] as any[],
    defaultQuests: [] as any[],
    onDeleteQuest: vi.fn(),
    onEditQuest: vi.fn(),
    onNavigateHome: vi.fn(),
    onToast: vi.fn(),
    isMakerModeEnabled: false,
};

const renderSettings = (overrides: Partial<typeof baseProps> = {}) =>
    render(
        <LanguageProvider>
            <ConfirmDialogProvider>
                <SettingsScreen {...baseProps} {...overrides} />
            </ConfirmDialogProvider>
        </LanguageProvider>
    );

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    window.history.replaceState(null, '', '#');
    Element.prototype.scrollIntoView = vi.fn();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }));
    settingsService.saveSettings({
        ...defaultSettings,
        ai: { ...defaultSettings.ai, aiRequestDelayMs: 1100 },
    });
    aiConnectivityService.setConnected(false);
    testConnectionMock.mockReset();
    testConnectionMock.mockResolvedValue({ reasoningOnly: false });
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return { ok: true, json: async () => ({}) } as Response;
            }
            throw new Error(`Unhandled fetch in test: ${url}`);
        })
    );
});

afterEach(() => {
    window.matchMedia = originalMatchMedia;
    delete process.env.TOKEN_LIMIT;
});

describe('SettingsScreen AI configuration', () => {
    it('switches providers, updates fields and saves AI settings', () => {
        const onToast = vi.fn();
        renderSettings({ onToast });

        expect(screen.getByText('Automatic (resilient chain)')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Save AI settings' })).toBeNull();

        const provider = document.getElementById('ai-provider') as HTMLSelectElement;
        fireEvent.change(provider, { target: { value: 'custom' } });
        expect(provider.value).toBe('custom');
        expect(document.getElementById('model-name')).toBeInTheDocument();
        expect(document.getElementById('base-url')).not.toHaveAttribute('readonly');
        expect(document.getElementById('ai-request-delay')).toHaveValue(1100);
        expect(screen.getByRole('button', { name: 'Save AI settings' })).toBeInTheDocument();

        const baseUrl = document.getElementById('base-url') as HTMLInputElement;
        fireEvent.change(baseUrl, { target: { value: 'https://custom.test/v1' } });
        expect(baseUrl).not.toHaveAttribute('readonly');
        fireEvent.change(document.getElementById('model-name') as HTMLInputElement, {
            target: { value: 'my-model' },
        });
        fireEvent.change(document.getElementById('ai-request-delay') as HTMLInputElement, {
            target: { value: '250' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save AI settings' }));
        expect(onToast).toHaveBeenCalledWith('AI settings saved');
        expect(settingsService.getAiSettings()).toMatchObject({
            providerId: 'custom',
            model: 'my-model',
            baseUrl: 'https://custom.test/v1',
            aiRequestDelayMs: 250,
        });

        fireEvent.change(provider, { target: { value: 'openai' } });
        expect(document.getElementById('base-url')).toHaveAttribute('readonly');
        expect(document.getElementById('ai-request-delay')).toBeNull();
        expect(document.getElementById('base-url')).toHaveValue('https://api.openai.com/v1');

        fireEvent.change(provider, { target: { value: 'gemini' } });
        expect(document.getElementById('base-url')).toHaveAttribute('readonly');

        fireEvent.change(provider, { target: { value: 'groq' } });
        expect(document.getElementById('base-url')).not.toHaveAttribute('readonly');
    });

    it('validates the session key, saves it, tests the connection and clears it', async () => {
        const onToast = vi.fn();
        renderSettings({ onToast });
        fireEvent.change(document.getElementById('ai-provider') as HTMLSelectElement, {
            target: { value: 'custom' },
        });

        const saveKey = screen.getByRole('button', { name: 'Save Key for Session' });
        expect(saveKey).toBeDisabled();

        fireEvent.change(document.getElementById('api-key-input') as HTMLInputElement, {
            target: { value: '  secret-key  ' },
        });
        expect(saveKey).toBeDisabled();

        fireEvent.click(document.getElementById('risk-ack') as HTMLInputElement);
        expect(saveKey).not.toBeDisabled();
        fireEvent.click(saveKey);
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('API key saved for this session'));
        expect(settingsService.getSessionApiKey()).toBe('secret-key');
        await waitFor(() => expect(testConnectionMock).toHaveBeenCalledTimes(1));
        expect(screen.getByText(/Connected · 1-token reply/)).toBeInTheDocument();
        expect(document.querySelector('#settings-ai .status-pill')).not.toHaveClass('offline');

        const clear = screen.getByRole('button', { name: 'Clear session key' });
        fireEvent.click(clear);
        expect(onToast).toHaveBeenCalledWith('Session API key cleared');
        expect(settingsService.getSessionApiKey()).toBeNull();
        expect(document.getElementById('api-key-input')).toHaveValue('');
    });

    it('reports failed connection tests and keeps the pill offline', async () => {
        testConnectionMock.mockRejectedValue(new Error('bad key'));
        renderSettings();
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
        await waitFor(() =>
            expect(screen.getByText('Connection failed: bad key')).toBeInTheDocument()
        );
        expect(screen.getByText(/Connection failed/).closest('.test-result')).toHaveClass('error');
        expect(document.querySelector('#settings-ai .status-pill')).toHaveClass('offline');
    });

    it('handles a rejected connection test without a message', async () => {
        testConnectionMock.mockRejectedValue({});
        renderSettings();
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
        await waitFor(() =>
            expect(screen.getByText('Connection failed: Unknown error')).toBeInTheDocument()
        );
    });

    it('updates the usage bar from stats and connectivity events', async () => {
        process.env.TOKEN_LIMIT = '100';
        statsService.resetStats();
        renderSettings();
        expect(document.querySelector('.usage-bar')).not.toHaveClass('warn');

        statsService.updateTokens({ inputTokens: 80, outputTokens: 0 });
        await waitFor(() => expect(document.querySelector('.usage-bar')).toHaveClass('warn'));
        expect(screen.getByText('80 / 100')).toBeInTheDocument();

        statsService.updateTokens({ inputTokens: 15, outputTokens: 0 });
        await waitFor(() => expect(document.querySelector('.usage-bar')).toHaveClass('danger'));

        aiConnectivityService.setConnected(true);
        await waitFor(() =>
            expect(document.querySelector('#settings-ai .status-pill')).toHaveTextContent(
                'Connected'
            )
        );
    });
});

describe('SettingsScreen navigation, language and quests', () => {
    it('scrolls to settings sections and respects reduced motion', () => {
        renderSettings();
        const nav = screen.getByRole('navigation', { name: 'Settings sections' });
        const languageLink = within(nav).getByRole('link', { name: 'Language' });
        fireEvent.click(languageLink);
        expect(languageLink).toHaveClass('active');
        expect(languageLink).toHaveAttribute('aria-current', 'true');
        expect(document.getElementById('settings-language')?.scrollIntoView).toHaveBeenCalledWith({
            behavior: 'smooth',
            block: 'start',
        });

        (window.matchMedia as any).mockImplementation((query: string) => ({
            matches: query.includes('prefers-reduced-motion'),
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
        }));
        fireEvent.click(within(nav).getByRole('link', { name: 'Quests' }));
        expect(document.getElementById('settings-quests')?.scrollIntoView).toHaveBeenCalledWith({
            behavior: 'auto',
            block: 'start',
        });
    });

    it('switches interface language', async () => {
        renderSettings();
        const selector = document.getElementById('language-selector') as HTMLSelectElement;
        fireEvent.change(selector, { target: { value: 'es' } });
        await waitFor(() => expect(settingsService.getLanguage()).toBe('es'));
        expect(selector.value).toBe('es');
    });

    it('shows the empty custom quest state and navigates to the library', () => {
        renderSettings();
        expect(
            screen.getByText(/Create a quest in the Quest Maker or import a quest file/)
        ).toBeInTheDocument();
        expect(screen.getByText(/0 custom quests on your shelf/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Manage in library' }));
        expect(baseProps.onNavigateHome).toHaveBeenCalledTimes(1);
    });

    it('lists custom quests with edit, copy, download and delete actions', async () => {
        const onToast = vi.fn();
        const onEditQuest = vi.fn();
        const onDeleteQuest = vi.fn();
        const onNavigateHome = vi.fn();
        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });

        renderSettings({
            customQuests: [customQuest],
            onToast,
            onEditQuest,
            onDeleteQuest,
            onNavigateHome,
            isMakerModeEnabled: true,
        });
        expect(screen.getByText('My Custom Quest')).toBeInTheDocument();
        expect(screen.getByText(/3 spaces · custom quest/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Manage in library' }));
        expect(onNavigateHome).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Edit My Custom Quest' }));
        expect(onEditQuest).toHaveBeenCalledWith(customQuest);

        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON for My Custom Quest' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Quest JSON copied'));
        expect(writeText).toHaveBeenCalledWith(expect.stringContaining('My Custom Quest'));

        writeText.mockRejectedValueOnce(new Error('nope'));
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON for My Custom Quest' }));
        await waitFor(() => expect(onToast).toHaveBeenCalledWith('Could not copy JSON'));

        Object.defineProperty(navigator, 'clipboard', {
            value: undefined,
            configurable: true,
        });
        fireEvent.click(screen.getByRole('button', { name: 'Copy JSON for My Custom Quest' }));
        expect(onToast).toHaveBeenCalledWith('Clipboard is not available in this browser');

        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {});
        fireEvent.click(screen.getByRole('button', { name: 'Download My Custom Quest' }));
        expect(clickSpy).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Delete My Custom Quest' }));
        expect(onDeleteQuest).toHaveBeenCalledWith('My Custom Quest');
        clickSpy.mockRestore();
    });

    it('hides the edit action when maker mode is disabled', () => {
        renderSettings({ customQuests: [customQuest], isMakerModeEnabled: false });
        expect(screen.queryByRole('button', { name: 'Edit My Custom Quest' })).toBeNull();
    });

    it('resets application data after confirmation and reloads', async () => {
        const onToast = vi.fn();
        const reload = vi.fn();
        const originalLocation = window.location;
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { ...originalLocation, reload },
        });
        localStorage.setItem('questcraft-custom-quests', '[]');
        localStorage.setItem('questcraft-maker-draft', '{"version":1}');
        localStorage.setItem('other-key', 'keep');
        sessionStorage.setItem('questcraft-session-api-key', 'key');
        sessionStorage.setItem('other-session-key', 'keep');

        try {
            renderSettings({ onToast });
            const resetButtons = screen.getAllByRole('button', { name: 'Reset data' });
            fireEvent.click(resetButtons[0]);
            const dialog = await screen.findByRole('alertdialog');
            expect(within(dialog).getByText('Reset application data?')).toBeInTheDocument();

            // Cancelling leaves data untouched.
            fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
            await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
            expect(localStorage.getItem('questcraft-custom-quests')).toBe('[]');

            fireEvent.click(screen.getAllByRole('button', { name: 'Reset data' })[0]);
            const secondDialog = await screen.findByRole('alertdialog');
            fireEvent.click(within(secondDialog).getByRole('button', { name: 'Reset data' }));
            await waitFor(() => expect(onToast).toHaveBeenCalledWith('Application data cleared'));
            expect(localStorage.getItem('questcraft-custom-quests')).toBeNull();
            expect(localStorage.getItem('questcraft-maker-draft')).toBeNull();
            expect(localStorage.getItem('other-key')).toBe('keep');
            expect(sessionStorage.getItem('questcraft-session-api-key')).toBeNull();
            expect(sessionStorage.getItem('other-session-key')).toBe('keep');
            await waitFor(() => expect(reload).toHaveBeenCalled(), { timeout: 600 });
        } finally {
            Object.defineProperty(window, 'location', {
                configurable: true,
                value: originalLocation,
            });
        }
    });
});

describe('SettingsScreen quest packs (issue #115)', () => {
    const questA = normalizeQuestConfig({
        name: { en: 'Pack Quest A' },
        board: {
            locations: [{ name: { en: 'Start' }, type: 'START' }],
        },
        resources: [{ name: 'Money' }],
    });
    const questB = normalizeQuestConfig({
        name: { en: 'Pack Quest B' },
        board: {
            locations: [{ name: { en: 'Start' }, type: 'START' }],
        },
        resources: [{ name: 'Money' }],
    });

    it('selects custom quests and exports a versioned JSON pack', async () => {
        const onToast = vi.fn();
        renderSettings({ customQuests: [questA, questB], onToast });
        const exportButton = document.getElementById('export-quest-pack') as HTMLButtonElement;
        expect(exportButton).toBeDisabled();
        expect(screen.getByText('0 selected')).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole('checkbox', { name: 'Select Pack Quest A for pack export' })
        );
        expect(
            screen.getByRole('checkbox', { name: 'Select Pack Quest A for pack export' })
        ).toBeChecked();
        expect(
            screen.getByRole('checkbox', { name: 'Select Pack Quest B for pack export' })
        ).not.toBeChecked();
        expect(exportButton).not.toBeDisabled();
        expect(screen.getByText('1 selected')).toBeInTheDocument();

        fireEvent.change(document.getElementById('quest-pack-name') as HTMLInputElement, {
            target: { value: 'Unit A Pack' },
        });
        fireEvent.change(document.getElementById('quest-pack-description') as HTMLInputElement, {
            target: { value: 'For period 2' },
        });

        const blobs: Blob[] = [];
        const createObjectURL = vi.fn((blob: Blob) => {
            blobs.push(blob);
            return 'blob:pack-export';
        });
        const revokeObjectURL = vi.fn();
        const originalCreate = URL.createObjectURL;
        const originalRevoke = URL.revokeObjectURL;
        URL.createObjectURL = createObjectURL;
        URL.revokeObjectURL = revokeObjectURL;
        let downloaded: { filename: string; href: string } | null = null;
        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(function (this: HTMLAnchorElement) {
                downloaded = { filename: this.download, href: this.href };
            });
        try {
            fireEvent.click(exportButton);
            expect(onToast).toHaveBeenCalledWith('Quest pack exported');
            expect(createObjectURL).toHaveBeenCalledTimes(1);
            expect(revokeObjectURL).toHaveBeenCalledWith('blob:pack-export');
            expect(downloaded).toEqual({
                filename: 'unit-a-pack.questpack.json',
                href: 'blob:pack-export',
            });
            expect(blobs[0].type).toContain('application/json');
            const content = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.readAsText(blobs[0]);
            });
            const pack = JSON.parse(content);
            expect(pack).toMatchObject({
                format: 'questcraft-quest-pack',
                version: 1,
                metadata: {
                    name: 'Unit A Pack',
                    description: 'For period 2',
                    language: 'en',
                },
            });
            expect(pack.quests).toHaveLength(1);
            expect(pack.quests[0].name).toEqual({ en: 'Pack Quest A' });
            expect(pack.quests[0].board.locations).toHaveLength(1);
        } finally {
            clickSpy.mockRestore();
            URL.createObjectURL = originalCreate;
            URL.revokeObjectURL = originalRevoke;
        }
    });

    it('uses the default pack name when the name field is empty', async () => {
        const onToast = vi.fn();
        renderSettings({ customQuests: [questA], onToast });
        fireEvent.click(
            screen.getByRole('checkbox', { name: 'Select Pack Quest A for pack export' })
        );
        const blobs: Blob[] = [];
        const originalCreate = URL.createObjectURL;
        URL.createObjectURL = vi.fn((blob: Blob) => {
            blobs.push(blob);
            return 'blob:default-pack';
        });
        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {});
        try {
            fireEvent.click(document.getElementById('export-quest-pack') as HTMLButtonElement);
            const content = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.readAsText(blobs[0]);
            });
            expect(JSON.parse(content).metadata).toEqual({
                name: 'Classroom quest pack',
                description: '',
                language: 'en',
            });
        } finally {
            clickSpy.mockRestore();
            URL.createObjectURL = originalCreate;
        }
    });

    it('shows a localized error when a stored quest cannot be packed', () => {
        const onToast = vi.fn();
        renderSettings({
            customQuests: [{ name: {} } as any],
            onToast,
        });
        fireEvent.click(document.querySelector('.quest-pack-check') as HTMLInputElement);
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        const logSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
        fireEvent.click(document.getElementById('export-quest-pack') as HTMLButtonElement);
        expect(onToast).toHaveBeenCalledWith(
            'Could not export that quest pack. Check the selected quests and try again.'
        );
        logSpy.mockRestore();
        errorSpy.mockRestore();
    });
});
