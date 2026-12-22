import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import App from '../App';
import HomePage from '../components/HomePage';
import SetupScreen from '../components/SetupScreen';
import GamePage from '../components/GamePage';
import ActionPanel from '../components/ActionPanel';
import SettingsScreen from '../components/SettingsScreen';
import DocsPage from '../components/DocsPage';
import QuestMakerWizard from '../components/QuestMakerWizard';
import { ConfirmDialogProvider } from '../components/ConfirmDialog';
import { LanguageProvider, useTranslation } from '../services/i18n';
import { settingsService } from '../services/settingsService';
import { createTableGame } from '../utils/tableGame';
import type { LanguageCode, QuestConfig } from '../types';
import en from '../public/locales/en.json';
import es from '../public/locales/es.json';
import hi from '../public/locales/hi.json';
import ta from '../public/locales/ta.json';

const locales: Record<LanguageCode, Record<string, string>> = {
    en,
    es,
    hi,
    ta,
};

const questFixtureRaw = readFileSync('public/quests/aadhaar-quest.json', 'utf8');
const questFixture = JSON.parse(questFixtureRaw) as QuestConfig;

const format = (template: string, replacements: Record<string, string | number> = {}): string =>
    Object.entries(replacements).reduce(
        (text, [key, value]) => text.replace(`{${key}}`, String(value)),
        template
    );

const stubFetch = () => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            const target = String(url);
            if (target.startsWith('/locales/')) {
                const lang = target.split('/').pop()?.replace('.json', '') as LanguageCode;
                return new Response(JSON.stringify(locales[lang] || locales.en), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }
            if (target.startsWith('/quests/')) {
                return new Response(questFixtureRaw, {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }
            if (target.startsWith('/prompts/')) {
                return new Response('Prompt context', { status: 200 });
            }
            if (target.startsWith('/docs/')) {
                return new Response('# Doc', { status: 200 });
            }
            if (target === '/api/generate') {
                return new Response('unavailable', { status: 503 });
            }
            throw new Error(`Unhandled fetch in test: ${target}`);
        })
    );
};

const renderWithLanguage = (node: React.ReactNode) =>
    render(<LanguageProvider>{node}</LanguageProvider>);

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '#');
    Element.prototype.scrollIntoView = vi.fn();
    settingsService.saveLanguage('en');
    stubFetch();
});

describe('localization (issue #8)', () => {
    it('keeps all four locale files at key parity with translated copy', () => {
        const baseKeys = Object.keys(en).sort();
        for (const lang of ['es', 'hi', 'ta'] as LanguageCode[]) {
            expect(Object.keys(locales[lang]).sort()).toEqual(baseKeys);
        }
        expect(es.homeHeroTitle1).not.toBe(en.homeHeroTitle1);
        expect(hi.setupWhoPlaying).not.toBe(en.setupWhoPlaying);
        expect(ta.boardRollDice).not.toBe(en.boardRollDice);
    });

    it('switches navigation, library, setup, game HUD and saved-session copy to Spanish', async () => {
        renderWithLanguage(<App />);

        await screen.findByRole('heading', { name: /Pick a quest/i });
        fireEvent.click(screen.getAllByRole('button', { name: en.navSettings })[0]);
        await waitFor(() => {
            expect(document.body.dataset.screen).toBe('settings');
        });

        const selector = await waitFor(() => {
            const el = document.getElementById('language-selector');
            expect(el).toBeTruthy();
            return el as HTMLSelectElement;
        });
        fireEvent.change(selector, { target: { value: 'es' } });

        await waitFor(() => {
            expect(screen.getAllByRole('button', { name: es.navSettings }).length).toBeGreaterThan(
                0
            );
        });
        expect(screen.getAllByRole('button', { name: es.navPlay }).length).toBeGreaterThan(0);

        fireEvent.click(screen.getAllByRole('button', { name: es.navPlay })[0]);
        await waitFor(() => {
            expect(document.body.dataset.screen).toBe('library');
        });
        expect(
            await screen.findByRole('heading', { name: /Elige una misión/i })
        ).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: es.shelfTitle })).toBeInTheDocument();
        expect(screen.getAllByText(es.openQuest).length).toBeGreaterThan(0);

        const card = await waitFor(() => {
            const el = document.querySelector('button[data-quest="/quests/aadhaar-quest.json"]');
            expect(el).toBeTruthy();
            return el as HTMLButtonElement;
        });
        fireEvent.click(card);

        expect(await screen.findByText(es.setupBriefKicker)).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: es.setupWhoPlaying })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: new RegExp(es.setupStartGame) }));

        await waitFor(() => {
            expect(document.querySelector('.board')).toBeTruthy();
        });
        const gameScreen = document.getElementById('screen-game');
        expect(gameScreen).toHaveAttribute('aria-label', es.gameTableAria);
        expect(screen.getByText(es.gameAtTable)).toBeInTheDocument();
        expect(screen.getByText(es.idleRollTitle)).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: new RegExp(es.boardRollDice) })
        ).toBeInTheDocument();

        fireEvent.click(screen.getAllByRole('button', { name: es.navSettings })[0]);
        expect(
            await screen.findByRole('heading', { name: es.leaveTableTitle })
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: es.leaveAndSave }));
        await waitFor(() => {
            expect(document.body.dataset.screen).toBe('settings');
        });

        fireEvent.click(screen.getAllByRole('button', { name: es.navPlay })[0]);
        await waitFor(() => {
            expect(document.body.dataset.screen).toBe('library');
        });
        expect(await screen.findByText(es.sessionKicker)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: new RegExp(es.resumeGame) })).toBeInTheDocument();
    });

    it('renders library, setup, game HUD/cards and saved-session copy in Hindi and Tamil', async () => {
        for (const lang of ['hi', 'ta'] as LanguageCode[]) {
            settingsService.saveLanguage(lang);
            const dict = locales[lang];
            const savedGame = createTableGame(questFixture, '/quests/aadhaar-quest.json', [
                { name: 'Asha', isAI: false },
                { name: 'Ravi', isAI: false },
            ]);

            const home = renderWithLanguage(
                <HomePage
                    defaultQuests={[
                        { filePath: '/quests/aadhaar-quest.json', config: questFixture },
                    ]}
                    customQuests={[]}
                    savedGame={savedGame}
                    onOpenQuest={() => {}}
                    onResume={() => {}}
                    onNavigate={() => {}}
                    onImportQuest={() => {}}
                    isMakerModeEnabled={true}
                    onToast={() => {}}
                />
            );
            const hero = await screen.findByRole('heading', { level: 1 });
            expect(hero.textContent).toContain(dict.homeHeroTitle1);
            expect(screen.getByRole('heading', { name: dict.shelfTitle })).toBeInTheDocument();
            expect(screen.getByText(dict.sessionKicker)).toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: new RegExp(dict.resumeGame) })
            ).toBeInTheDocument();
            home.unmount();

            const setup = renderWithLanguage(
                <SetupScreen
                    quest={questFixture}
                    questKey="/quests/aadhaar-quest.json"
                    onBack={() => {}}
                    onStart={() => {}}
                    onOpenInfo={() => {}}
                />
            );
            expect(await screen.findByText(dict.setupBriefKicker)).toBeInTheDocument();
            expect(screen.getByRole('heading', { name: dict.setupWhoPlaying })).toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: new RegExp(dict.setupStartGame) })
            ).toBeInTheDocument();
            setup.unmount();

            const game = renderWithLanguage(<GamePage initialData={savedGame} onExit={() => {}} />);
            await waitFor(() => {
                expect(document.getElementById('screen-game')).toHaveAttribute(
                    'aria-label',
                    dict.gameTableAria
                );
            });
            expect(screen.getByText(dict.gameAtTable)).toBeInTheDocument();
            expect(screen.getByRole('heading', { name: dict.idleRollTitle })).toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: new RegExp(dict.boardRollDice) })
            ).toBeInTheDocument();
            game.unmount();

            const overData = {
                ...savedGame,
                phase: 'over' as const,
                winner: 0,
            };
            const card = renderWithLanguage(
                <ActionPanel
                    data={overData}
                    language={lang}
                    onChoose={() => {}}
                    onContinue={() => {}}
                    onPlayAgain={() => {}}
                    onBackToShelf={() => {}}
                    onRequestPregen={() => {}}
                    onRequestDynamic={() => {}}
                    onCancelGeneration={() => {}}
                    hasPregen={false}
                />
            );
            expect(await screen.findByText(dict.gameOverKicker)).toBeInTheDocument();
            expect(
                screen.getByRole('heading', {
                    name: format(dict.gameOverTitle, { winner: savedGame.players[0].name }),
                })
            ).toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: new RegExp(dict.rematch) })
            ).toBeInTheDocument();
            expect(screen.getByText(dict.rematchNote)).toBeInTheDocument();
            card.unmount();
        }
    });

    it('localizes settings, docs chrome and quest maker shell', async () => {
        settingsService.saveLanguage('es');
        const settings = renderWithLanguage(
            <ConfirmDialogProvider>
                <SettingsScreen
                    customQuests={[]}
                    defaultQuests={[]}
                    onDeleteQuest={() => {}}
                    onEditQuest={() => {}}
                    onNavigateHome={() => {}}
                    onToast={() => {}}
                    isMakerModeEnabled={true}
                />
            </ConfirmDialogProvider>
        );
        await waitFor(() => {
            expect(
                screen.getByRole('heading', { level: 1, name: locales.es.settingsTitle })
            ).toBeInTheDocument();
        });
        expect(
            screen.getByRole('link', { name: locales.es.settingsNavLanguage })
        ).toBeInTheDocument();
        settings.unmount();

        settingsService.saveLanguage('hi');
        const docs = renderWithLanguage(<DocsPage />);
        await waitFor(() => {
            expect(
                screen.getByRole('navigation', { name: locales.hi.docsNavAria })
            ).toBeInTheDocument();
        });
        expect(
            screen.getByRole('button', { name: locales.hi.docTitleIntroduction })
        ).toBeInTheDocument();
        docs.unmount();

        settingsService.saveLanguage('ta');
        const maker = renderWithLanguage(
            <QuestMakerWizard
                draftQuest={questFixture}
                onDraftUpdate={() => {}}
                onLoadQuest={() => {}}
            />
        );
        await waitFor(() => {
            expect(
                screen.getByRole('heading', { level: 1, name: locales.ta.makerTitle })
            ).toBeInTheDocument();
        });
        expect(screen.getByRole('tab', { name: locales.ta.makerTabBoard })).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: new RegExp(locales.ta.makerContinuePlaytest) })
        ).toBeInTheDocument();
        maker.unmount();
    });

    it('translates live when the language changes inside a mounted game screen', async () => {
        let setLang: ((lang: LanguageCode) => void) | null = null;
        const Switcher: React.FC = () => {
            const { language, setLanguage } = useTranslation();
            setLang = setLanguage;
            return <span data-testid="lang">{language}</span>;
        };
        renderWithLanguage(
            <>
                <Switcher />
                <HomePage
                    defaultQuests={[]}
                    customQuests={[]}
                    savedGame={null}
                    onOpenQuest={() => {}}
                    onResume={() => {}}
                    onNavigate={() => {}}
                    onImportQuest={() => {}}
                    isMakerModeEnabled={false}
                    onToast={() => {}}
                />
            </>
        );
        expect(await screen.findByRole('heading', { name: /Pick a quest/i })).toBeInTheDocument();
        await act(async () => {
            setLang?.('ta');
        });
        await waitFor(() => {
            expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
                locales.ta.homeHeroTitle1
            );
        });
        expect(screen.getByRole('heading', { name: locales.ta.shelfTitle })).toBeInTheDocument();
    });
});
