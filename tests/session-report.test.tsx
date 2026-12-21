import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import esLocale from '../public/locales/es.json';
import SessionReportActions from '../components/SessionReportActions';
import { LanguageProvider } from '../services/i18n';
import { settingsService } from '../services/settingsService';
import {
    buildSessionReport,
    renderSessionReportCsv,
    renderSessionReportMarkdown,
    sanitizeReportText,
    sessionReportFilename,
    type SessionReportInput,
} from '../services/sessionReportService';
import { normalizeQuestConfig } from '../utils/questView';
import type { TableTurnRecord } from '../types';

const quest = normalizeQuestConfig({
    name: { en: 'Trade-offs Quest', es: 'Misión de compensaciones' },
    description: { en: 'A quest about choices.' },
    metadata: {
        category: { en: 'Civics · Trade-offs' },
        debriefPrompts: [
            { en: 'Which choice protected trust best?' },
            { en: 'What would you try differently?' },
        ],
    },
    resources: [
        {
            name: { en: 'Money', es: 'Dinero' },
            icon: 'MoneyIcon',
            barColor: 'bg-amber-500',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 200,
        },
    ],
    board: {
        jailPosition: 1,
        locations: [
            { name: { en: 'Start' }, description: { en: 'Begin.' }, type: 'START' },
            { name: { en: 'Jail' }, description: { en: 'Held.' }, type: 'JAIL' },
            { name: { en: 'Market', es: 'Mercado' }, description: { en: 'Trade.' }, type: 'PROPERTY' },
            { name: { en: 'Chance' }, description: { en: 'Fate.' }, type: 'CHANCE' },
        ],
    },
    chanceCards: [
        { description: { en: 'Windfall.' }, resourceChanges: [{ name: 'Money', value: 15 }] },
    ],
    footerSections: [],
    pregeneratedScenarios: {},
});

const history: TableTurnRecord[] = [
    {
        turn: 1,
        playerId: 0,
        playerName: 'Asha',
        locIndex: 2,
        space: 'Market',
        kind: 'scenario',
        title: 'Market day',
        choice: 'Buy spare parts',
        outcome: 'The stall rewards the gamble.',
        deltas: [{ name: 'money', value: 20, next: 120 }],
    },
    {
        turn: 2,
        playerId: 1,
        playerName: 'Ravi',
        locIndex: 0,
        space: 'Start',
        kind: 'fee',
        title: 'Fee',
        outcome: 'A fee was deducted.',
        deltas: [{ name: 'money', value: -5, next: 95 }],
    },
];

const completedAt = Date.UTC(2026, 4, 12, 14, 30);

const baseInput = (overrides: Partial<SessionReportInput> = {}): SessionReportInput => ({
    language: 'en',
    questName: 'Trade-offs Quest',
    category: 'Civics · Trade-offs',
    completedAt,
    winnerName: 'Asha',
    players: ['Asha', 'Ravi'],
    playerCount: 2,
    turns: 12,
    history,
    questConfig: quest,
    ...overrides,
});

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    cleanup();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('session report builder (issue #114)', () => {
    it('builds a report with quest, date, players, winner, turns, decisions and prompts', () => {
        const report = buildSessionReport(baseInput());
        expect(report.questName).toBe('Trade-offs Quest');
        expect(report.winner).toBe('Asha');
        expect(report.players).toBe('Asha, Ravi');
        expect(report.turns).toBe(12);
        expect(report.turnsText).toBe('12');
        expect(report.date).toBe(
            new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(
                new Date(completedAt)
            )
        );
        expect(report.decisions).toHaveLength(2);
        expect(report.decisions[0]).toMatchObject({
            turnText: '1',
            player: 'Asha',
            space: 'Market',
            decision: 'Buy spare parts',
            outcome: 'The stall rewards the gamble.',
            changes: 'Money +20',
        });
        expect(report.decisions[1].changes).toBe('Money -5');
        expect(report.prompts).toEqual([
            'Which choice protected trust best?',
            'What would you try differently?',
        ]);
        expect(report.highlights).toHaveLength(2);
        expect(report.highlights[0]).toContain('Asha');
        expect(report.highlights[0]).toContain('Money +20');
        expect(report.highlights[1]).toContain('Ravi');
        expect(report.highlights[1]).toContain('Money −5');
    });

    it('localizes headings, dates, numbers and resource names', () => {
        const report = buildSessionReport(
            baseInput({
                language: 'es',
                questName: 'Misión de compensaciones',
                winnerName: 'Asha',
                turns: 1200,
            })
        );
        const markdown = renderSessionReportMarkdown(report);
        const csv = renderSessionReportCsv(report);
        expect(markdown).toContain('# Informe de sesión: Misión de compensaciones');
        expect(markdown).toContain('**Ganador:** Asha');
        expect(markdown).toContain('**Turnos:** 1200');
        expect(markdown).toContain('Decisiones clave');
        expect(markdown).toContain('Preguntas de debate');
        expect(markdown).toContain('Mercado');
        expect(markdown).toContain('Dinero +20');
        expect(report.date).toBe(
            new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(
                new Date(completedAt)
            )
        );
        expect(csv).toContain('Sección');
        expect(csv).toContain('Pregunta de debate');
        expect(csv).toContain('Dinero +20');
    });

    it('renders markdown and CSV with decisions, prompts and no history fallback', () => {
        const report = buildSessionReport(baseInput());
        const markdown = renderSessionReportMarkdown(report);
        expect(markdown).toContain('# Session report: Trade-offs Quest');
        expect(markdown).toContain('- **Quest:** Trade-offs Quest');
        expect(markdown).toContain('- **Players:** Asha, Ravi');
        expect(markdown).toContain('- **Winner:** Asha');
        expect(markdown).toContain('1. **Turn 1 — Asha (Market):**');
        expect(markdown).toContain('Choice: Buy spare parts');
        expect(markdown).toContain('Outcome: The stall rewards the gamble.');
        expect(markdown).toContain('Resource changes: Money +20');
        expect(markdown).toContain('Which choice protected trust best?');
        expect(markdown).toContain('Generated locally by QuestCraft.');

        const csv = renderSessionReportCsv(report);
        const lines = csv.trim().split('\n');
        expect(lines[0]).toContain('Section,Quest,Date,Players,Winner,Turns');
        expect(lines.some((line) => line.startsWith('Decision,') && line.includes('Buy spare parts'))).toBe(true);
        expect(lines.some((line) => line.startsWith('Prompt,') && line.includes('Which choice protected trust best?'))).toBe(true);

        const empty = buildSessionReport(baseInput({ history: [] }));
        expect(renderSessionReportMarkdown(empty)).toContain(
            'No turn history was recorded for this table.'
        );
        expect(renderSessionReportCsv(empty)).toContain('No turn history was recorded for this table.');
    });

    it('sanitizes HTML/control characters, guards CSV formulas and excludes sensitive fields', () => {
        const hostile = baseInput({
            questName: '  <b>Quest</b>\u0000 Name  ',
            winnerName: '<script>alert(1)</script>Asha',
            players: ['=CMD("calc")', 'Ravi'],
            history: [
                {
                    ...history[0],
                    choice: '<img src=x onerror=alert(1)>Buy',
                    outcome: 'Line\nbreak',
                },
            ],
        }) as SessionReportInput & Record<string, unknown>;
        hostile.apiKey = 'sk-secret-session-key';
        hostile.prompt = 'hidden prompt payload';
        hostile.audit = { request: 'hidden audit payload' };

        const report = buildSessionReport(hostile);
        const markdown = renderSessionReportMarkdown(report);
        const csv = renderSessionReportCsv(report);
        const combined = `${markdown}\n${csv}`;
        expect(combined).not.toContain('sk-secret-session-key');
        expect(combined).not.toContain('hidden prompt payload');
        expect(combined).not.toContain('hidden audit payload');
        expect(combined).not.toContain('<b>');
        expect(combined).not.toContain('<script>');
        expect(combined).not.toContain('<img');
        expect(combined).toContain('Quest Name');
        expect(combined).toContain('alert(1) Asha');
        expect(sanitizeReportText('  <b>Hello</b>\n world  ')).toBe('Hello world');
        expect(csv).toContain("'=CMD(\"\"calc\"\")");
        expect(report.decisions[0].outcome).toBe('Line break');
    });

    it('builds stable filenames and handles missing optional data', () => {
        const report = buildSessionReport(
            baseInput({
                winnerName: undefined,
                players: undefined,
                playerCount: 0,
                history: undefined,
                questConfig: undefined,
                prompts: undefined,
                questName: '   ',
            })
        );
        expect(report.questName).toBe('Quest');
        expect(report.winner).toBe('No winner recorded');
        expect(report.players).toBe('No players recorded');
        expect(report.prompts.length).toBeGreaterThan(0);
        expect(report.hasHistory).toBe(false);
        expect(sessionReportFilename(report, 'md')).toBe('session-report-quest-20260512.md');
        expect(sessionReportFilename(report, 'csv')).toBe('session-report-quest-20260512.csv');
    });
});

describe('session report actions (issue #114)', () => {
    it('renders export and print actions and a print-only report', async () => {
        render(
            <LanguageProvider>
                <SessionReportActions input={baseInput()} />
            </LanguageProvider>
        );
        await act(async () => {
            await Promise.resolve();
        });
        expect(screen.getByRole('group', { name: 'Session report' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Export Markdown' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
        expect(document.querySelector('[data-session-report="print"]')).toBeNull();

        const originalPrint = window.print;
        let printReportText = '';
        let printReportHidden = '';
        window.print = vi.fn(() => {
            const report = document.querySelector('[data-session-report="print"]') as HTMLElement;
            printReportText = report?.textContent || '';
            printReportHidden = report?.getAttribute('aria-hidden') || '';
        });
        fireEvent.click(screen.getByRole('button', { name: 'Print' }));
        expect(window.print).toHaveBeenCalledTimes(1);
        expect(printReportText).toContain('Session report: Trade-offs Quest');
        expect(printReportText).toContain('Which choice protected trust best?');
        expect(printReportHidden).toBe('true');
        expect(document.querySelector('[data-session-report="print"]')).toBeNull();
        window.print = originalPrint;
    });

    it('downloads markdown and CSV via Blob and invokes print', async () => {
        const blobs: Blob[] = [];
        const createObjectURL = vi.fn((blob: Blob) => {
            blobs.push(blob);
            return `blob:report-${blobs.length}`;
        });
        const revokeObjectURL = vi.fn();
        const originalCreateObjectURL = URL.createObjectURL;
        const originalRevokeObjectURL = URL.revokeObjectURL;
        const originalPrint = window.print;
        URL.createObjectURL = createObjectURL;
        URL.revokeObjectURL = revokeObjectURL;
        const clickSpy = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {});
        let printedReportText = '';
        const printSpy = vi.fn(() => {
            printedReportText =
                document.querySelector('[data-session-report="print"]')?.textContent || '';
        });
        window.print = printSpy;

        render(
            <LanguageProvider>
                <SessionReportActions input={baseInput()} />
            </LanguageProvider>
        );
        await act(async () => {
            await Promise.resolve();
        });

        fireEvent.click(screen.getByRole('button', { name: 'Export Markdown' }));
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(blobs[0].type).toContain('text/markdown');
        const markdown = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsText(blobs[0]);
        });
        expect(markdown).toContain('# Session report: Trade-offs Quest');
        expect(markdown).toContain('Buy spare parts');

        fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
        expect(createObjectURL).toHaveBeenCalledTimes(2);
        expect(blobs[1].type).toContain('text/csv');
        const csv = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsText(blobs[1]);
        });
        expect(csv).toContain('Section,Quest,Date,Players,Winner,Turns');
        expect(csv).toContain('Buy spare parts');

        fireEvent.click(screen.getByRole('button', { name: 'Print' }));
        expect(printSpy).toHaveBeenCalledTimes(1);
        expect(printedReportText).toContain('Trade-offs Quest');
        expect(revokeObjectURL).toHaveBeenCalledTimes(2);
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
        window.print = originalPrint;
    });

    it('localizes action labels and printed headings for Spanish', async () => {
        settingsService.saveLanguage('es');
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
            const url = String(input);
            if (url.startsWith('/locales/')) {
                return { ok: true, json: async () => esLocale } as Response;
            }
            throw new Error(`Unexpected fetch: ${url}`);
        });
        const { container } = render(
            <LanguageProvider>
                <SessionReportActions input={baseInput({ language: 'es' })} />
            </LanguageProvider>
        );
        expect(
            await screen.findByRole('button', { name: 'Exportar Markdown' })
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Exportar CSV' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Imprimir' })).toBeInTheDocument();
        const originalPrint = window.print;
        let printReportText = '';
        window.print = vi.fn(() => {
            printReportText =
                container.ownerDocument.querySelector('[data-session-report="print"]')
                    ?.textContent || '';
        });
        fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }));
        expect(window.print).toHaveBeenCalledTimes(1);
        expect(printReportText).toContain('Informe de sesión: Trade-offs Quest');
        expect(printReportText).toContain('Preguntas de debate');
        window.print = originalPrint;
    });
});


describe('print stylesheet (issue #114)', () => {
    it('hides app chrome and shows only the print report with A4/Letter-safe rules', () => {
        const css = readFileSync(join(process.cwd(), 'styles', 'table.css'), 'utf-8');
        expect(css).toContain('@media print');
        expect(css).toContain('@page');
        expect(css).toContain("body > *:not(.session-report-print)");
        expect(css).toContain('display: none !important');
        expect(css).toContain('.session-report-print {');
        expect(css).toContain('display: block !important');
        expect(css).toContain('break-inside: avoid');
        expect(css).toContain('page-break-after: avoid');
        expect(css).toContain('.session-report-print {\n    display: none;');
    });
});
