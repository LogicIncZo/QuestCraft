import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const tokensCss = readFileSync(path.join(root, 'styles/tokens.css'), 'utf-8');
const tableCss = readFileSync(path.join(root, 'styles/table.css'), 'utf-8');

const vars = new Map<string, string>();
for (const match of tokensCss.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/gi)) {
    vars.set(match[1], match[2]);
}

const rgb = (hex: string) => {
    const value = hex.replace('#', '');
    return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16));
};

const luminance = (hex: string) => {
    const [r, g, b] = rgb(hex).map((channel) => {
        const c = channel / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (foreground: string, background: string) => {
    const a = luminance(foreground);
    const b = luminance(background);
    const lighter = Math.max(a, b);
    const darker = Math.min(a, b);
    return (lighter + 0.05) / (darker + 0.05);
};

const token = (name: string) => {
    const value = vars.get(name);
    if (!value) throw new Error(`Missing token ${name}`);
    return value;
};

const expectAA = (foreground: string, background: string, minimum = 4.5) => {
    const ratio = contrast(foreground, background);
    expect(ratio, `${foreground} on ${background} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        minimum
    );
};

describe('contrast audit (issue #117)', () => {
    it('keeps body ink pairs at WCAG AA on every paper surface', () => {
        for (const paper of ['--paper', '--paper-bright', '--paper-dim', '--paper-deep']) {
            for (const ink of ['--ink', '--ink-strong', '--ink-soft', '--ink-faint']) {
                expectAA(token(ink), token(paper));
            }
        }
        for (const ink of ['--ink', '--ink-strong', '--ink-soft', '--ink-faint']) {
            expectAA(token(ink), token('--paper-bright'));
        }
    });

    it('keeps felt copy, focus, and status indicators readable', () => {
        for (const felt of ['--felt-950', '--felt-900', '--felt-850', '--felt-800']) {
            expectAA(token('--felt-ink'), token(felt));
            expectAA(token('--felt-muted'), token(felt));
            expectAA(token('--felt-faint'), token(felt));
            expectAA(token('--brass-bright'), token(felt));
        }
        expectAA(token('--brass-ink'), token('--paper'));
        expectAA(token('--brass-ink'), token('--paper-bright'));
        expectAA(token('--seal-deep'), token('--paper'));
        expectAA(token('--status-good-text'), token('--paper'));
        expectAA(token('--status-bad-text'), token('--paper'));
        expectAA(token('--ink-soft'), token('--paper-dim'));
    });

    it('keeps primary and destructive button pairs at AA', () => {
        expectAA('#15231d', token('--brass'));
        expectAA('#15231d', token('--brass-bright'));
        expectAA('#fff7f0', token('--seal'));
        expectAA('#fff7f0', '#9f3d2d');
        expectAA(token('--paper'), token('--ink'));
        expectAA(token('--paper'), token('--ink-strong'));
    });

    it('uses seal-deep for destructive text instead of the low-contrast fill token', () => {
        expect(tableCss).not.toMatch(
            /\.(?:space-remove:hover|preflight-count-error)[^{]*\{[^}]*color:\s*var\(--seal\)/s
        );
        expect(tableCss).toMatch(
            /\.preflight-error \.preflight-severity\s*\{[^}]*color:\s*var\(--seal-deep\)/s
        );
    });

    it('documents intentional palette exceptions', () => {
        const audit = readFileSync(path.join(root, 'docs/accessibility-audit.md'), 'utf-8');
        for (const needle of [
            'Intentional exceptions',
            '--seal',
            '--brass-deep',
            '--paper` on `--brass',
            '--ink-faint',
            '#55645d',
        ]) {
            expect(audit).toContain(needle);
        }
    });
});
