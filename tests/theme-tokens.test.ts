import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const tokensCss = readFileSync(path.resolve(__dirname, '../styles/tokens.css'), 'utf-8');
const manifest = JSON.parse(
    readFileSync(path.resolve(__dirname, '../design/tokens.json'), 'utf-8')
) as Record<string, any>;

const squash = (value: unknown) => String(value).replace(/\s+/g, ' ').trim();

const cssVars = new Map<string, string>();
for (const match of tokensCss.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    cssVars.set(match[1], squash(match[2]));
}

const expected: Record<string, string> = {
    '--felt-950': manifest.color.felt['950'],
    '--felt-900': manifest.color.felt['900'],
    '--felt-850': manifest.color.felt['850'],
    '--felt-800': manifest.color.felt['800'],
    '--felt-700': manifest.color.felt['700'],
    '--felt-600': manifest.color.felt['600'],
    '--felt-line': manifest.color.felt.line,
    '--felt-line-strong': manifest.color.felt['line-strong'],
    '--paper': manifest.color.paper.default,
    '--paper-bright': manifest.color.paper.bright,
    '--paper-dim': manifest.color.paper.dim,
    '--paper-deep': manifest.color.paper.deep,
    '--paper-line': manifest.color.paper.line,
    '--paper-line-strong': manifest.color.paper['line-strong'],
    '--ink': manifest.color.ink.default,
    '--ink-strong': manifest.color.ink.strong,
    '--ink-soft': manifest.color.ink.soft,
    '--ink-faint': manifest.color.ink.faint,
    '--brass': manifest.color.brass.default,
    '--brass-bright': manifest.color.brass.bright,
    '--brass-deep': manifest.color.brass.deep,
    '--brass-ink': manifest.color.brass.ink,
    '--seal': manifest.color.seal.default,
    '--seal-deep': manifest.color.seal.deep,
    '--seal-soft': manifest.color.seal.soft,
    '--felt-ink': manifest.color['on-felt'].ink,
    '--felt-muted': manifest.color['on-felt'].muted,
    '--felt-faint': manifest.color['on-felt'].faint,
    '--deed-clay': manifest.color.deed.clay,
    '--deed-brass': manifest.color.deed.brass,
    '--deed-moss': manifest.color.deed.moss,
    '--deed-tide': manifest.color.deed.tide,
    '--deed-plum': manifest.color.deed.plum,
    '--deed-stone': manifest.color.deed.stone,
    '--status-live': manifest.color.status.live,
    '--status-live-soft': manifest.color.status['live-soft'],
    '--status-good-text': manifest.color.status['good-text'],
    '--status-good-bg': manifest.color.status['good-bg'],
    '--status-good-line': manifest.color.status['good-line'],
    '--status-bad-text': manifest.color.status['bad-text'],
    '--font-display': manifest.font.display,
    '--font-body': manifest.font.body,
    '--font-mono': manifest.font.mono,
    '--r-xs': manifest.radius.xs,
    '--r-sm': manifest.radius.sm,
    '--r-control': manifest.radius.control,
    '--r-md': manifest.radius.md,
    '--r-sheet': manifest.radius.sheet,
    '--r-lg': manifest.radius.lg,
    '--r-tray': manifest.radius.tray,
    '--r-pill': manifest.radius.pill,
    '--shadow-paper': manifest.shadow.paper,
    '--shadow-board': manifest.shadow.board,
    '--shadow-card-hover': manifest.shadow['card-hover'],
    '--space-1': manifest.spacing['1'],
    '--space-2': manifest.spacing['2'],
    '--space-3': manifest.spacing['3'],
    '--space-4': manifest.spacing['4'],
    '--space-5': manifest.spacing['5'],
    '--space-6': manifest.spacing['6'],
    '--space-8': manifest.spacing['8'],
    '--space-10': manifest.spacing['10'],
    '--space-12': manifest.spacing['12'],
    '--space-16': manifest.spacing['16'],
    '--topbar-h': manifest.layout.topbar,
    '--topbar-h-phone': manifest.layout['topbar-phone'],
    '--content-wide': manifest.layout['content-wide'],
    '--content': manifest.layout.content,
    '--measure': manifest.layout.measure,
    '--rail-seat': manifest.layout['rail-seat'],
    '--rail-card': manifest.layout['rail-card'],
    '--rail-seat-compact': manifest.layout['rail-seat-compact'],
    '--rail-card-compact': manifest.layout['rail-card-compact'],
    '--board-max-tablet': manifest.layout['board-max-tablet'],
    '--target-touch': manifest.layout['target-touch'],
    '--target-nav': manifest.layout['target-nav'],
    '--target-drawer-row': manifest.layout['target-drawer-row'],
    '--bp-compact': manifest.breakpoint.compact,
    '--bp-tablet': manifest.breakpoint.tablet,
    '--bp-phone': manifest.breakpoint.phone,
    '--bp-phone-sm': manifest.breakpoint['phone-sm'],
    '--bp-phone-xs': manifest.breakpoint['phone-xs'],
    '--dur-fast': manifest.motion.duration.fast,
    '--dur-base': manifest.motion.duration.base,
    '--dur-drawer': manifest.motion.duration.drawer,
    '--dur-card': manifest.motion.duration.card,
    '--dur-bar': manifest.motion.duration.bar,
    '--dur-dice': manifest.motion.duration.dice,
    '--dur-hop': manifest.motion.duration.hop,
    '--dur-flash': manifest.motion.duration.flash,
    '--ease-standard': manifest.motion.easing.standard,
    '--ease-out': manifest.motion.easing.out,
    '--ease-land': manifest.motion.easing.land,
    '--focus-width': manifest.focus.width,
    '--focus-offset': manifest.focus.offset,
    '--z-subbar': String(manifest.layers.subbar),
    '--z-topbar': String(manifest.layers.topbar),
    '--z-drawer-backdrop': String(manifest.layers['drawer-backdrop']),
    '--z-drawer': String(manifest.layers.drawer),
    '--z-modal': String(manifest.layers.modal),
    '--z-toast': String(manifest.layers.toast),
};

describe('production theme tokens parity', () => {
    it('every manifest token exists in production tokens.css with the same value', () => {
        for (const [name, value] of Object.entries(expected)) {
            expect(cssVars.get(name), `missing or mismatched ${name}`).toBe(squash(value));
        }
    });

    it('has no extra production variables beyond the manifest', () => {
        for (const name of cssVars.keys()) {
            expect(expected[name], `unexpected token ${name}`).toBeDefined();
        }
    });
});
