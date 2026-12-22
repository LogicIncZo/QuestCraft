import type { LocalizedString, QuestConfig, ResourceDefinition } from '../types';

export type BoardLayout = 'ring' | 'track' | 'stack';

export interface RingSlot {
    col: number;
    row: number;
    side: 'corner' | 'bottom' | 'left' | 'top' | 'right';
}

export const PLAYER_COLORS = ['#d9a441', '#5e9aa8', '#c97b63', '#9a8fc0'];
export const PLAYER_SHAPES = ['circle', 'square', 'pill', 'hex'] as const;

export const BOARD_SIZE_MIN = 12;
export const BOARD_SIZE_MAX = 40;

export type BoardSizeIssue = 'min' | 'max' | 'group-of-four' | null;

export function boardSizeIssueFor(count: number): BoardSizeIssue {
    if (!Number.isFinite(count) || count < BOARD_SIZE_MIN) return 'min';
    if (count > BOARD_SIZE_MAX) return 'max';
    if (count % 4 !== 0) return 'group-of-four';
    return null;
}

export function isValidBoardSize(count: number): boolean {
    return boardSizeIssueFor(count) === null;
}

export function newSpaceName(number: number): LocalizedString {
    return {
        en: `New space ${number}`,
        es: `Nueva casilla ${number}`,
        hi: `नया खाना ${number}`,
        ta: `புதிய இடம் ${number}`,
    };
}

export const STACK_BREAKPOINT = 640;
export const TABLET_BREAKPOINT = 1024;

export function chooseLayout(count: number, width: number): BoardLayout {
    if (width <= STACK_BREAKPOINT) return 'stack';
    if (count < 8 || count % 4 !== 0) return 'track';
    return 'ring';
}

export function ringPosition(index: number, cols: number): RingSlot {
    const N = cols;
    if (index === 0) return { col: N, row: N, side: 'corner' };
    if (index <= N - 2) return { col: N - index, row: N, side: 'bottom' };
    if (index === N - 1) return { col: 1, row: N, side: 'corner' };
    if (index <= 2 * N - 3) return { col: 1, row: 2 * N - 1 - index, side: 'left' };
    if (index === 2 * N - 2) return { col: 1, row: 1, side: 'corner' };
    if (index <= 3 * N - 4) return { col: index - 2 * N + 3, row: 1, side: 'top' };
    if (index === 3 * N - 3) return { col: N, row: 1, side: 'corner' };
    return { col: N, row: index - 3 * N + 4, side: 'right' };
}

export function bandSideFor(side: RingSlot['side']): 'top' | 'bottom' | 'left' | 'right' {
    if (side === 'bottom') return 'top';
    if (side === 'top') return 'bottom';
    if (side === 'left') return 'right';
    if (side === 'right') return 'left';
    return 'top';
}

export function deedColor(token?: string | null): string {
    const value = String(token || '');
    if (/amber|yellow|orange/.test(value)) return 'var(--deed-brass)';
    if (/red|rose/.test(value)) return 'var(--deed-clay)';
    if (/green|emerald|lime|teal/.test(value)) return 'var(--deed-moss)';
    if (/blue|sky|cyan/.test(value)) return 'var(--deed-tide)';
    if (/indigo|purple|pink|violet|fuchsia/.test(value)) return 'var(--deed-plum)';
    return 'var(--deed-stone)';
}

export function initials(name: string): string {
    const cleaned = String(name || '?')
        .replace(/\(.*?\)/g, ' ')
        .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
}

export const SPACE_META: Record<
    string,
    { label: string; icon: string | null; tone: string }
> = {
    START: { label: 'Start', icon: 'flag', tone: 'moss' },
    PROPERTY: { label: 'Property', icon: null, tone: 'brass' },
    CHANCE: { label: 'Chance', icon: 'spark', tone: 'plum' },
    TAX: { label: 'Fee', icon: 'receipt', tone: 'clay' },
    UTILITY: { label: 'Utility', icon: 'bolt', tone: 'tide' },
    JAIL: { label: 'Jail', icon: 'shield', tone: 'stone' },
    COMMUNITY_CHEST: { label: 'Community', icon: 'chest', tone: 'tide' },
    FREE_PARKING: { label: 'Parking', icon: 'parking', tone: 'stone' },
    GO_TO_JAIL: { label: 'Go to jail', icon: 'alert', tone: 'clay' },
};

export function spaceMeta(type: string) {
    return SPACE_META[type] || SPACE_META.PROPERTY;
}

export function formatNumber(value: number): string {
    return Number.isFinite(value) ? Number(value).toLocaleString('en-US') : '0';
}

export function barPct(value: number, resource: ResourceDefinition): number {
    const initial = Number(resource.initialValue) || 100;
    const min = resource.minimumValue ?? 0;
    const max = resource.maximumValue ?? initial * 2;
    if (max <= min) return 0;
    return Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
}

export function resourceKey(resource: ResourceDefinition): string {
    return (resource.name.en || Object.values(resource.name)[0] || '').toLowerCase();
}

export function findResource(
    quest: QuestConfig,
    rawName: string
): ResourceDefinition | null {
    const needle = String(rawName ?? '')
        .toLowerCase()
        .trim();
    if (!needle) return null;
    const resources = quest.resources || [];
    const key = (r: ResourceDefinition) =>
        (r.name.en || Object.values(r.name)[0] || '').toLowerCase();
    return (
        resources.find((r) => key(r) === needle) ||
        resources.find((r) => needle.includes(key(r))) ||
        resources.find((r) => key(r).includes(needle)) ||
        null
    );
}

export function categoryForQuest(quest: QuestConfig): string {
    const name = (quest.name.en || '').toLowerCase();
    if (name.includes('aadhaar')) return 'Civics · Identity';
    if (name.includes('architects of ai')) return 'Technology · AI';
    if (name.includes('chennai')) return 'Governance · City';
    if (name.includes('carbon crawl')) return 'Climate · Sustainability';
    if (name.includes('paws')) return 'Community · Animal welfare';
    if (name.includes('equity') || name.includes('vishaka')) return 'Workplace · Rights';
    if (name.includes('foodie')) return 'Health · Nutrition';
    if (name.includes('metro master')) return 'Transit · Cities';
    if (name.includes('validation')) return 'Reference · Sample';
    return 'Custom quest';
}

export function accentForQuest(quest: QuestConfig): string {
    const category = categoryForQuest(quest);
    if (category.startsWith('Technology')) return '#4c7c89';
    if (category.startsWith('Governance')) return '#a85442';
    if (category.startsWith('Climate')) return '#5c8362';
    if (category.startsWith('Community')) return '#75688f';
    if (category.startsWith('Workplace')) return '#7a5a18';
    if (category.startsWith('Health')) return '#5c8362';
    if (category.startsWith('Transit')) return '#4c7c89';
    if (category.startsWith('Reference')) return '#7a817a';
    if (category.startsWith('Custom')) return '#75688f';
    return '#c9962e';
}

export function questKey(quest: QuestConfig): string {
    return quest.name.en || Object.values(quest.name)[0] || 'quest';
}

export function localizedText(
    value: Record<string, string> | string | null | undefined,
    language: string
): string {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return value[language] || value.en || Object.values(value)[0] || '';
}
