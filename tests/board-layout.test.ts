import { describe, it, expect } from 'vitest';
import {
    BOARD_SIZE_MAX,
    BOARD_SIZE_MIN,
    boardSizeIssueFor,
    chooseLayout,
    isValidBoardSize,
    newSpaceName,
    ringPosition,
    bandSideFor,
    initials,
    deedColor,
    barPct,
    categoryForQuest,
    accentForQuest,
} from '../utils/table';
import type { QuestConfig, ResourceDefinition } from '../types';

describe('chooseLayout', () => {
    it('uses the ring for shipped multiple-of-four boards (20/24/32) on desktop', () => {
        for (const count of [20, 24, 32]) {
            expect(chooseLayout(count, 1440)).toBe('ring');
            expect(chooseLayout(count, 1025)).toBe('ring');
        }
    });

    it('uses the track fallback for legacy 3- and 7-space boards above phone width', () => {
        expect(chooseLayout(3, 1440)).toBe('track');
        expect(chooseLayout(7, 1440)).toBe('track');
        expect(chooseLayout(3, 641)).toBe('track');
        expect(chooseLayout(7, 641)).toBe('track');
    });

    it('uses the stacked grid at phone widths (<=640px)', () => {
        for (const count of [3, 7, 20, 24, 32]) {
            expect(chooseLayout(count, 640)).toBe('stack');
            expect(chooseLayout(count, 360)).toBe('stack');
        }
    });

    it('treats non-multiple-of-four and small boards as track on desktop', () => {
        expect(chooseLayout(5, 1200)).toBe('track');
        expect(chooseLayout(4, 1200)).toBe('track');
        expect(chooseLayout(8, 1200)).toBe('ring');
    });

    it('enforces editor board size range and groups of four', () => {
        expect(BOARD_SIZE_MIN).toBe(12);
        expect(BOARD_SIZE_MAX).toBe(40);
        for (const count of [12, 16, 20, 24, 28, 32, 36, 40]) {
            expect(boardSizeIssueFor(count)).toBeNull();
            expect(isValidBoardSize(count)).toBe(true);
        }
        expect(boardSizeIssueFor(11)).toBe('min');
        expect(boardSizeIssueFor(41)).toBe('max');
        expect(boardSizeIssueFor(13)).toBe('group-of-four');
        expect(boardSizeIssueFor(19)).toBe('group-of-four');
    });
});

describe('ringPosition', () => {
    it('places index 0 at bottom-right and moves clockwise around the perimeter', () => {
        const cols = 6; // 20-space board: N/4 + 1
        expect(ringPosition(0, cols)).toEqual({ col: 6, row: 6, side: 'corner' });
        expect(ringPosition(1, cols)).toEqual({ col: 5, row: 6, side: 'bottom' });
        expect(ringPosition(4, cols)).toEqual({ col: 2, row: 6, side: 'bottom' });
        expect(ringPosition(5, cols)).toEqual({ col: 1, row: 6, side: 'corner' });
        expect(ringPosition(6, cols)).toEqual({ col: 1, row: 5, side: 'left' });
        expect(ringPosition(10, cols)).toEqual({ col: 1, row: 1, side: 'corner' });
        expect(ringPosition(11, cols)).toEqual({ col: 2, row: 1, side: 'top' });
        expect(ringPosition(15, cols)).toEqual({ col: 6, row: 1, side: 'corner' });
        expect(ringPosition(16, cols)).toEqual({ col: 6, row: 2, side: 'right' });
        expect(ringPosition(19, cols)).toEqual({ col: 6, row: 5, side: 'right' });
    });

    it('produces unique cells for every shipped ring size', () => {
        for (const count of [20, 24, 32]) {
            const cols = count / 4 + 1;
            const seen = new Set<string>();
            for (let i = 0; i < count; i += 1) {
                const pos = ringPosition(i, cols);
                expect(pos.col).toBeGreaterThanOrEqual(1);
                expect(pos.col).toBeLessThanOrEqual(cols);
                expect(pos.row).toBeGreaterThanOrEqual(1);
                expect(pos.row).toBeLessThanOrEqual(cols);
                seen.add(`${pos.col},${pos.row}`);
            }
            expect(seen.size).toBe(count);
        }
    });

    it('maps band sides inward', () => {
        expect(bandSideFor('bottom')).toBe('top');
        expect(bandSideFor('top')).toBe('bottom');
        expect(bandSideFor('left')).toBe('right');
        expect(bandSideFor('right')).toBe('left');
        expect(bandSideFor('corner')).toBe('top');
    });
});

describe('table helpers', () => {
    it('localizes new board space names', () => {
        expect(newSpaceName(4)).toEqual({
            en: 'New space 4',
            es: 'Nueva casilla 4',
            hi: 'नया खाना 4',
            ta: 'புதிய இடம் 4',
        });
    });

    it('derives initials from one or two-word names and strips parentheticals', () => {
        expect(initials('Player 1')).toBe('P1');
        expect(initials('Ada (AI)')).toBe('AD');
        expect(initials('  ')).toBe('?');
    });

    it('maps tailwind colour names to deed tokens deterministically', () => {
        expect(deedColor('bg-green-500')).toBe('var(--deed-moss)');
        expect(deedColor('bg-blue-500')).toBe('var(--deed-tide)');
        expect(deedColor('bg-amber-600')).toBe('var(--deed-brass)');
        expect(deedColor('bg-red-500')).toBe('var(--deed-clay)');
        expect(deedColor('bg-purple-500')).toBe('var(--deed-plum)');
        expect(deedColor('bg-gray-500')).toBe('var(--deed-stone)');
    });

    it('computes resource bar percentage from min/max', () => {
        const resource: ResourceDefinition = {
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-green-500',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 200,
        };
        expect(barPct(100, resource)).toBe(50);
        expect(barPct(-20, resource)).toBe(0);
        expect(barPct(500, resource)).toBe(100);
    });

    it('assigns category and accent to shipped quests', () => {
        const quest = {
            name: { en: 'Aadhaar Quest' },
        } as unknown as QuestConfig;
        expect(categoryForQuest(quest)).toBe('Civics · Identity');
        expect(accentForQuest(quest)).toBe('#c9962e');
        expect(categoryForQuest({ name: { en: 'My custom game' } } as unknown as QuestConfig)).toBe(
            'Custom quest'
        );
    });
});
