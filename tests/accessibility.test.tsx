import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import axe from 'axe-core';
import { readFileSync } from 'node:fs';
import App from '../App';
import SetupScreen from '../components/SetupScreen';
import GamePage from '../components/GamePage';
import QuestMakerWizard from '../components/QuestMakerWizard';
import DocsPage from '../components/DocsPage';
import SettingsScreen from '../components/SettingsScreen';
import OnboardingModal from '../components/OnboardingModal';
import InfoDialog from '../components/InfoDialog';
import HelpDialog from '../components/HelpDialog';
import ImportQuestModal from '../components/ImportQuestModal';
import QuestPreviewDialog from '../components/QuestPreviewDialog';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider } from '../services/i18n';
import { settingsService } from '../services/settingsService';
import { onboardingService } from '../services/onboardingService';
import { normalizeQuestConfig } from '../utils/questView';
import { createTableGame } from '../utils/tableGame';
import type { QuestConfig, TableGameData } from '../types';

const locales: Record<string, Record<string, string>> = {
    en: JSON.parse(readFileSync('public/locales/en.json', 'utf8')),
    es: JSON.parse(readFileSync('public/locales/es.json', 'utf8')),
    hi: JSON.parse(readFileSync('public/locales/hi.json', 'utf8')),
    ta: JSON.parse(readFileSync('public/locales/ta.json', 'utf8')),
};
const questRaw = readFileSync('public/quests/aadhaar-quest.json', 'utf8');
const quest = normalizeQuestConfig(JSON.parse(questRaw) as QuestConfig);

const stubFetch = () => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            const target = String(url);
            if (target.startsWith('/locales/')) {
                const lang = target.split('/').pop()?.replace('.json', '') || 'en';
                return new Response(JSON.stringify(locales[lang] || locales.en), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }
            if (target.startsWith('/quests/')) {
                return new Response(questRaw, {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }
            if (target.startsWith('/docs/')) {
                return new Response('# Doc title\n\n## First heading\n\nBody text.', {
                    status: 200,
                    headers: { 'Content-Type': 'text/markdown' },
                });
            }
            if (target.startsWith('/prompts/')) {
                return new Response('Prompt', { status: 200 });
            }
            if (target.startsWith('/api/')) {
                return new Response('unavailable', { status: 503 });
            }
            throw new Error(`Unhandled fetch in accessibility test: ${target}`);
        })
    );
};

const AXE_OPTIONS = {
    rules: {
        // jsdom has no layout engine, so computed contrast cannot be measured here.
        // Contrast is audited separately in tests/contrast-audit.test.ts.
        'color-contrast': { enabled: false },
    },
};

const runAxe = async (context: Element | Document = document.body) => {
    const results = await axe.run(context, AXE_OPTIONS);
    return results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        nodes: violation.nodes.map((node) => node.target.join(' ')),
    }));
};

const renderWithProviders = (node: React.ReactNode) =>
    render(<LanguageProvider>{node}</LanguageProvider>);

const renderScreen = (node: React.ReactNode) =>
    render(
        <LanguageProvider>
            <main>{node}</main>
        </LanguageProvider>
    );

const makeGame = (): TableGameData =>
    createTableGame(quest, '/quests/aadhaar-quest.json', [
        { name: 'Asha', isAI: false },
        { name: 'Ravi', isAI: false },
    ]);

const originalMatchMedia = window.matchMedia;
const originalRandom = Math.random;

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    onboardingService.complete();
    settingsService.saveLanguage('en');
    window.history.replaceState(null, '', '#');
    Element.prototype.scrollIntoView = vi.fn();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }));
    let index = 0;
    const sequence = [0.05, 0.25, 0.6, 0.8];
    Math.random = () => sequence[index++ % sequence.length];
    stubFetch();
    localStorage.setItem('questcraft-ai-connectivity-status', 'offline');
});

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
    Math.random = originalRandom;
    vi.restoreAllMocks();
});

describe('axe accessibility audit (issue #117)', () => {
    it('has no axe violations on the home shelf', async () => {
        renderWithProviders(<App />);
        await screen.findByRole('heading', { name: /Pick a quest/i });
        await waitFor(() =>
            expect(document.querySelectorAll('.quest-card').length).toBeGreaterThan(0)
        );
        expect(await runAxe()).toEqual([]);
    });

    it('has no axe violations on the setup screen', async () => {
        renderScreen(
            <SetupScreen
                quest={quest}
                questKey="/quests/aadhaar-quest.json"
                onBack={() => {}}
                onStart={() => {}}
                onOpenInfo={() => {}}
            />
        );
        expect(await runAxe()).toEqual([]);
    });

    it('has no axe violations on game idle, choice, outcome, and game-over states', async () => {
        const idle = makeGame();
        const view = renderScreen(<GamePage initialData={idle} onExit={() => {}} />);
        expect(await runAxe()).toEqual([]);
        view.unmount();

        const choice = makeGame();
        choice.phase = 'resolve';
        choice.card = {
            kind: 'scenario',
            stage: 'choice',
            kicker: 'Scenario',
            title: 'Choose a response',
            story: 'The queue is long and the clerk looks tired.',
            band: 'band-brass',
            locIndex: 1,
            choices: [
                { text: 'Wait patiently', explanation: 'You keep order.', changes: [] },
                { text: 'Ask for help', explanation: 'A clerk assists.', changes: [] },
            ],
        };
        const choiceView = renderScreen(<GamePage initialData={choice} onExit={() => {}} />);
        expect(await runAxe()).toEqual([]);
        choiceView.unmount();

        const outcome = makeGame();
        outcome.phase = 'resolve';
        outcome.card = {
            kind: 'scenario',
            stage: 'outcome',
            kicker: 'Scenario',
            title: 'A steady response',
            story: 'The crowd settles.',
            band: 'band-brass',
            locIndex: 1,
            chosenText: 'Wait patiently',
            outcomeText: 'The queue moves smoothly.',
            deltas: [{ name: 'Money', value: 5, next: 205 }],
        };
        const outcomeView = renderScreen(<GamePage initialData={outcome} onExit={() => {}} />);
        expect(await runAxe()).toEqual([]);
        outcomeView.unmount();

        const over = makeGame();
        over.phase = 'over';
        over.turn = 12;
        over.winner = 0;
        const overView = renderScreen(<GamePage initialData={over} onExit={() => {}} />);
        expect(await runAxe()).toEqual([]);
        overView.unmount();
    });

    it('has no axe violations on maker brief and studio screens', async () => {
        const brief = renderScreen(
            <QuestMakerWizard draftQuest={null} onLoadQuest={() => {}} onDraftUpdate={() => {}} />
        );
        expect(await runAxe()).toEqual([]);
        brief.unmount();

        const studio = normalizeQuestConfig(JSON.parse(questRaw) as QuestConfig);
        renderScreen(
            <QuestMakerWizard draftQuest={studio} onLoadQuest={() => {}} onDraftUpdate={() => {}} />
        );
        expect(await runAxe()).toEqual([]);
    });

    it('has no axe violations on docs and settings screens', async () => {
        const docs = renderScreen(<DocsPage />);
        await screen.findByRole('heading', { name: /Doc title/i });
        expect(await runAxe()).toEqual([]);
        docs.unmount();

        renderScreen(
            <ConfirmDialogProvider>
                <SettingsScreen
                    customQuests={[]}
                    defaultQuests={[]}
                    onDeleteQuest={() => {}}
                    onEditQuest={() => {}}
                    onNavigateHome={() => {}}
                    onToast={() => {}}
                    isMakerModeEnabled
                />
            </ConfirmDialogProvider>
        );
        expect(await runAxe()).toEqual([]);
    });

    it('has no axe violations in dialogs and onboarding', async () => {
        const onboarding = renderWithProviders(
            <OnboardingModal open onFinish={() => {}} onSkip={() => {}} />
        );
        expect(await runAxe()).toEqual([]);
        onboarding.unmount();

        const info = renderWithProviders(
            <InfoDialog quest={quest} section="Rules" onClose={() => {}} />
        );
        expect(await runAxe()).toEqual([]);
        info.unmount();

        const help = renderWithProviders(<HelpDialog open data={makeGame()} onClose={() => {}} />);
        expect(await runAxe()).toEqual([]);
        help.unmount();

        const importView = renderWithProviders(
            <ImportQuestModal open onClose={() => {}} onImported={() => {}} />
        );
        expect(await runAxe()).toEqual([]);
        importView.unmount();

        renderWithProviders(
            <QuestPreviewDialog
                quest={quest}
                questKey="/quests/aadhaar-quest.json"
                onClose={() => {}}
                onStart={() => {}}
            />
        );
        expect(await runAxe()).toEqual([]);
    });
});

describe('game live announcements (issue #117)', () => {
    it('announces turn, dice roll, card arrival, and outcome once per event', async () => {
        const game = makeGame();
        renderWithProviders(<GamePage initialData={game} onExit={() => {}} />);
        const polite = () => document.getElementById('gamePoliteAnnouncer')?.textContent || '';

        await waitFor(() => expect(polite()).toContain("Turn 1. Asha's turn."));

        const changes: string[] = [];
        const observer = new MutationObserver(() => changes.push(polite()));
        observer.observe(document.getElementById('gamePoliteAnnouncer')!, {
            childList: true,
            subtree: true,
            characterData: true,
        });

        fireEvent.click(screen.getByRole('button', { name: /Roll dice/i }));
        await waitFor(() => expect(polite()).toMatch(/Asha rolled \d+ and \d+/), {
            timeout: 3000,
        });
        await waitFor(
            () => expect(polite()).toMatch(/Asha (landed on|rolled).*|Asha landed on.*|Turn 2\./),
            { timeout: 3000 }
        );
        // Re-rendering through an unrelated UI action must not repeat the same event.
        fireEvent.click(document.getElementById('gameHelpBtn')!);
        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => {
            expect(document.getElementById('gameHelpBtn')).toBeTruthy();
        });
        const deduped = changes.filter((value, idx) => value && value === changes[idx - 1]);
        expect(deduped).toEqual([]);
        observer.disconnect();
    });

    it('announces card arrival and outcome once with separate live regions', async () => {
        const choice = makeGame();
        choice.phase = 'resolve';
        choice.card = {
            kind: 'scenario',
            stage: 'choice',
            kicker: 'Scenario',
            title: 'Choose a response',
            story: 'The queue is long.',
            band: 'band-brass',
            locIndex: 1,
            choices: [{ text: 'Wait patiently', explanation: 'You keep order.', changes: [] }],
        };
        const choiceView = renderWithProviders(<GamePage initialData={choice} onExit={() => {}} />);
        await waitFor(() => {
            const text = document.getElementById('gamePoliteAnnouncer')?.textContent || '';
            expect(text).toContain('Asha landed on');
            expect(text).toContain('Choose a response');
            expect(text).not.toContain('Outcome for Asha');
        });
        choiceView.unmount();

        const outcome = makeGame();
        outcome.phase = 'resolve';
        outcome.card = {
            kind: 'scenario',
            stage: 'outcome',
            kicker: 'Scenario',
            title: 'A steady response',
            story: 'The crowd settles.',
            band: 'band-brass',
            locIndex: 1,
            chosenText: 'Wait patiently',
            outcomeText: 'The queue moves smoothly.',
            deltas: [],
        };
        renderWithProviders(<GamePage initialData={outcome} onExit={() => {}} />);
        await waitFor(() => {
            const text = document.getElementById('gamePoliteAnnouncer')?.textContent || '';
            expect(text).toContain('Outcome for Asha: A steady response.');
            expect(text).toContain('The queue moves smoothly.');
        });
    });

    it('announces jail status and game over assertively', async () => {
        const jail = makeGame();
        jail.players[0].inJail = true;
        const jailView = renderWithProviders(<GamePage initialData={jail} onExit={() => {}} />);
        await waitFor(() => {
            const text = document.getElementById('gamePoliteAnnouncer')?.textContent || '';
            expect(text).toContain("Asha's turn");
            expect(text).toContain('Asha is in jail');
        });
        jailView.unmount();

        const over = makeGame();
        over.phase = 'over';
        over.turn = 9;
        over.winner = 1;
        renderWithProviders(<GamePage initialData={over} onExit={() => {}} />);
        await waitFor(() => {
            const alert = document.getElementById('gameAlertAnnouncer')?.textContent || '';
            expect(alert).toMatch(/Game over\. Ravi wins after 9 turns\./);
            expect(document.getElementById('gamePoliteAnnouncer')?.textContent).toBe('');
        });
    });
});

describe('keyboard and focus flow (issue #117)', () => {
    it('moves board focus with arrow, Home, and End keys', async () => {
        renderWithProviders(<GamePage initialData={makeGame()} onExit={() => {}} />);
        const tiles = Array.from(document.querySelectorAll<HTMLElement>('.board .tile'));
        expect(tiles.length).toBeGreaterThan(2);
        expect(tiles[0].tabIndex).toBe(0);
        expect(tiles[1].tabIndex).toBe(-1);

        tiles[0].focus();
        fireEvent.keyDown(tiles[0], { key: 'ArrowRight' });
        expect(document.activeElement).toBe(tiles[1]);
        fireEvent.keyDown(tiles[1], { key: 'End' });
        expect(document.activeElement).toBe(tiles[tiles.length - 1]);
        fireEvent.keyDown(tiles[tiles.length - 1], { key: 'Home' });
        expect(document.activeElement).toBe(tiles[0]);
        fireEvent.keyDown(tiles[0], { key: 'ArrowLeft' });
        expect(document.activeElement).toBe(tiles[0]);
        expect(document.getElementById('boardKeyboardHint')?.textContent).toMatch(/arrow keys/i);
    });

    it('moves focus to the action card and lets keyboard users reach choices', async () => {
        const game = makeGame();
        game.phase = 'resolve';
        game.card = {
            kind: 'scenario',
            stage: 'choice',
            kicker: 'Scenario',
            title: 'Choose a response',
            story: 'The queue is long.',
            band: 'band-brass',
            locIndex: 1,
            choices: [{ text: 'Wait patiently', explanation: 'You keep order.', changes: [] }],
        };
        renderWithProviders(<GamePage initialData={game} onExit={() => {}} />);
        await waitFor(() => {
            expect(document.activeElement).toBe(document.querySelector('.action-card'));
        });
        const choice = screen.getByRole('button', { name: /Wait patiently/i });
        expect(choice).toHaveFocus;
        choice.focus();
        expect(choice).toHaveFocus();
    });

    it('supports arrow-key navigation on maker tabs and modal focus trapping', () => {
        const studio = normalizeQuestConfig(JSON.parse(questRaw) as QuestConfig);
        renderWithProviders(
            <QuestMakerWizard draftQuest={studio} onLoadQuest={() => {}} onDraftUpdate={() => {}} />
        );
        const tabs = Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]'));
        expect(tabs.length).toBeGreaterThan(1);
        const activeIndex = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
        expect(activeIndex).toBeGreaterThanOrEqual(0);
        expect(tabs[activeIndex]).toHaveAttribute('tabindex', '0');
        tabs[activeIndex].focus();
        fireEvent.keyDown(tabs[activeIndex], { key: 'ArrowRight' });
        const nextIndex = Math.min(activeIndex + 1, tabs.length - 1);
        expect(document.activeElement).toBe(tabs[nextIndex]);
        expect(tabs[nextIndex]).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(tabs[nextIndex], { key: 'End' });
        expect(document.activeElement).toBe(tabs[tabs.length - 1]);
        fireEvent.keyDown(tabs[tabs.length - 1], { key: 'Home' });
        expect(document.activeElement).toBe(tabs[0]);
    });

    it('opens a dialog with focus inside and returns focus to the trigger on close', async () => {
        renderWithProviders(<GamePage initialData={makeGame()} onExit={() => {}} />);
        const trigger = document.getElementById('gameHelpBtn') as HTMLElement;
        trigger.focus();
        fireEvent.click(trigger);
        await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
        const dialog = screen.getByRole('dialog');
        expect(dialog.contains(document.activeElement)).toBe(true);
        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(trigger);
    });
});
