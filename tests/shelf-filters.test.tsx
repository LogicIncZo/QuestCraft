import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import HomePage from '../components/HomePage';
import { LanguageProvider } from '../services/i18n';
import { buildQuestView, normalizeQuestConfig } from '../utils/questView';
import type { QuestConfig } from '../types';

const makeRaw = (overrides: Record<string, unknown> = {}) => ({
    name: 'Meta Quest',
    description: 'A quest with metadata.',
    board: {
        locations: [
            { name: 'Start', type: 'START' },
            { name: 'Market', type: 'PROPERTY' },
            { name: 'Jail', type: 'JAIL' },
        ],
    },
    resources: [{ name: 'Money', initialValue: 100 }],
    ...overrides,
});

const makeQuest = (name: string, metadata: Record<string, unknown>): QuestConfig =>
    normalizeQuestConfig(
        makeRaw({
            name,
            metadata,
        })
    );

beforeEach(() => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
            if (String(url).startsWith('/locales/')) {
                return new Response('{}', { status: 200 });
            }
            return new Response('{}', { status: 200 });
        })
    );
});

describe('quest discovery metadata (issue #21)', () => {
    it('normalizes metadata fields and clamps player counts', () => {
        const quest = normalizeQuestConfig(
            makeRaw({
                metadata: {
                    category: { en: 'Science', es: 'Ciencia' },
                    difficulty: 'hard',
                    tags: [' Climate ', 'climate', 'Water', ''],
                    minPlayers: 3,
                    maxPlayers: 2,
                },
            })
        );
        expect(quest.metadata).toMatchObject({
            category: { en: 'Science', es: 'Ciencia' },
            difficulty: 'advanced',
            tags: ['Climate', 'Water'],
            minPlayers: 2,
            maxPlayers: 3,
        });

        const view = buildQuestView(quest, 'es', 'meta');
        expect(view.metadata.category).toBe('Ciencia');
        expect(view.metadata.difficulty).toBe('advanced');
        expect(view.metadata.tags).toEqual(['Climate', 'Water']);
        expect(view.category).toBe('Ciencia');
    });

    it('derives sensible metadata defaults for quests without metadata', () => {
        const quest = normalizeQuestConfig(makeRaw({ name: 'Plain Quest' }));
        const view = buildQuestView(quest, 'en', 'plain');
        expect(view.metadata.minPlayers).toBe(2);
        expect(view.metadata.maxPlayers).toBe(4);
        expect(view.metadata.tags.length).toBeGreaterThan(0);
        expect(['introductory', 'intermediate', 'advanced']).toContain(view.metadata.difficulty);
    });

    it('filters the shelf by difficulty, category, players and tag', () => {
        const climate = makeQuest('Water Quest', {
            category: { en: 'Climate · Sustainability' },
            difficulty: 'introductory',
            tags: ['Water'],
            minPlayers: 2,
            maxPlayers: 4,
        });
        const robots = makeQuest('Robot Quest', {
            category: { en: 'Technology · AI' },
            difficulty: 'advanced',
            tags: ['Robots'],
            minPlayers: 3,
            maxPlayers: 4,
        });

        render(
            <LanguageProvider>
                <HomePage
                    defaultQuests={[
                        { filePath: '/quests/climate.json', config: climate },
                        { filePath: '/quests/robots.json', config: robots },
                    ]}
                    customQuests={[]}
                    savedGame={null}
                    onOpenQuest={() => {}}
                    onResume={() => {}}
                    onNavigate={() => {}}
                    onImportQuest={() => {}}
                    isMakerModeEnabled={true}
                    onToast={() => {}}
                />
            </LanguageProvider>
        );

        expect(document.querySelectorAll('.quest-card')).toHaveLength(2);
        const robotCard = Array.from(document.querySelectorAll('.quest-card')).find((card) =>
            card.textContent?.includes('Robot Quest')
        ) as HTMLElement;
        expect(within(robotCard).getByText('Advanced')).toBeInTheDocument();
        expect(within(robotCard).getByText(/3–4 players/)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: 'advanced' } });
        expect(document.querySelectorAll('.quest-card')).toHaveLength(1);
        expect(document.querySelector('.quest-title')?.textContent).toBe('Robot Quest');

        fireEvent.change(screen.getByLabelText('Players'), { target: { value: '2' } });
        expect(document.querySelectorAll('.quest-card')).toHaveLength(0);
        expect(screen.getByText('No quests match these filters')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
        expect(document.querySelectorAll('.quest-card')).toHaveLength(2);

        fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'Water' } });
        expect(document.querySelector('.quest-title')?.textContent).toBe('Water Quest');

        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
        fireEvent.change(screen.getByLabelText('Category'), {
            target: { value: 'Technology · AI' },
        });
        expect(document.querySelector('.quest-title')?.textContent).toBe('Robot Quest');

        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
        fireEvent.change(screen.getByLabelText('Search quests'), { target: { value: 'Robots' } });
        expect(document.querySelector('.quest-title')?.textContent).toBe('Robot Quest');
    });
});
