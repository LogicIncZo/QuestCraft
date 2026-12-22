import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SetupScreen from '../components/SetupScreen';
import { LanguageProvider } from '../services/i18n';
import type { QuestConfig } from '../types';

const quest: QuestConfig = {
    name: { en: 'Test Quest' },
    description: { en: 'A test quest.' },
    resources: [
        {
            name: { en: 'Money' },
            icon: 'MoneyIcon',
            barColor: 'bg-amber-500',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 200,
        },
    ],
    playerColors: ['bg-amber-500', 'bg-sky-500'],
    board: {
        jailPosition: 1,
        locations: [
            {
                name: { en: 'Start' },
                description: { en: 'Begin.' },
                type: 'START' as never,
            },
            {
                name: { en: 'Jail' },
                description: { en: 'Held.' },
                type: 'JAIL' as never,
            },
        ],
    },
    chanceCards: [],
    footerSections: [],
};

const renderSetup = () =>
    render(
        <LanguageProvider>
            <SetupScreen
                quest={quest}
                questKey="/quests/test.json"
                onBack={() => {}}
                onStart={() => {}}
                onOpenInfo={() => {}}
            />
        </LanguageProvider>
    );

describe('SetupScreen mode toggle (issue #11)', () => {
    it('restores the multiplayer count and custom seat 2 name after visiting single-player', () => {
        renderSetup();
        const count4 = screen.getByRole('button', { name: '4' });
        fireEvent.click(count4);
        expect(count4).toHaveAttribute('aria-pressed', 'true');

        const seat2 = screen.getByLabelText('Seat 2 name') as HTMLInputElement;
        fireEvent.change(seat2, { target: { value: 'Meera' } });
        expect(seat2.value).toBe('Meera');

        fireEvent.click(screen.getByRole('button', { name: 'Single player vs AI' }));
        expect((screen.getByLabelText('Seat 2 name') as HTMLInputElement).value).toBe('Ada (AI)');
        expect((screen.getByLabelText('Seat 2 name') as HTMLInputElement).disabled).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: 'Multiplayer' }));
        expect((screen.getByLabelText('Seat 2 name') as HTMLInputElement).value).toBe('Meera');
        expect(screen.getByRole('button', { name: '4' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        expect(screen.getByLabelText('Seat 4 name')).toBeInTheDocument();
    });

    it('starts a single-player game with two seats and Ada as the AI opponent', () => {
        let started: { name: string; isAI: boolean }[] = [];
        render(
            <LanguageProvider>
                <SetupScreen
                    quest={quest}
                    questKey="/quests/test.json"
                    onBack={() => {}}
                    onStart={(configs) => {
                        started = configs;
                    }}
                    onOpenInfo={() => {}}
                />
            </LanguageProvider>
        );
        fireEvent.click(screen.getByRole('button', { name: 'Single player vs AI' }));
        fireEvent.click(screen.getByRole('button', { name: /Start game/ }));
        expect(started).toEqual([
            { name: 'Player 1', isAI: false },
            { name: 'Ada (AI)', isAI: true },
        ]);
    });
});
