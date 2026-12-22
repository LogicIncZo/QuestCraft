import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import SetupScreen from '../components/SetupScreen';
import GamePage from '../components/GamePage';
import { LanguageProvider } from '../services/i18n';
import {
    LAST_TABLE_SETUPS_STORAGE_KEY,
    TABLE_PRESETS_STORAGE_KEY,
    tablePresetService,
} from '../services/tablePresetService';
import { gameStateService } from '../services/gameStateService';
import { normalizeQuestConfig } from '../utils/questView';
import { createTableGame } from '../utils/tableGame';
import type { QuestConfig, TableGameData } from '../types';

vi.mock('../services/aiService', () => ({
    generateDynamicScenario: vi.fn(),
    getAIChoice: vi.fn(),
    testConnection: vi.fn(),
}));

const quest: QuestConfig = normalizeQuestConfig({
    name: { en: 'Preset Quest' },
    description: { en: 'A quest about seats.' },
    board: {
        jailPosition: 1,
        locations: [
            { name: { en: 'Start' }, description: { en: 'Begin.' }, type: 'START' },
            { name: { en: 'Jail' }, description: { en: 'Held.' }, type: 'JAIL' },
            { name: { en: 'Market' }, description: { en: 'Trade.' }, type: 'PROPERTY' },
        ],
    },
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
    footerSections: [],
});

const renderSetup = (props: Partial<React.ComponentProps<typeof SetupScreen>> = {}) =>
    render(
        <LanguageProvider>
            <SetupScreen
                quest={quest}
                questKey="/quests/preset.json"
                onBack={vi.fn()}
                onStart={vi.fn()}
                onOpenInfo={vi.fn()}
                {...props}
            />
        </LanguageProvider>
    );

const seatInputs = () =>
    Array.from(document.querySelectorAll<HTMLInputElement>('.name-list .name-input')).map(
        (input) => input.value
    );

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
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
});

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('table preset service (issue #104)', () => {
    it('persists versioned presets with sanitized seat fields only', () => {
        const saved = tablePresetService.savePreset({
            name: '  Period 3  ',
            mode: 'multi',
            count: 2,
            names: ['  Asha ', 'Ravi', '  ', 'A very long name that should be truncated'],
            apiKey: 'sk-secret',
            providerKey: 'secret',
        } as any);
        expect(saved).not.toBeNull();
        expect(saved?.name).toBe('Period 3');
        expect(saved?.names).toEqual([
            'Asha',
            'Ravi',
            'Player 3',
            'A very long name that sh',
        ]);
        const raw = localStorage.getItem(TABLE_PRESETS_STORAGE_KEY) || '';
        expect(raw).toContain('"schemaVersion":1');
        expect(raw).not.toContain('sk-secret');
        expect(raw).not.toContain('apiKey');
        expect(raw).not.toContain('providerKey');
        expect(tablePresetService.listPresets()).toHaveLength(1);
    });

    it('updates a preset by name instead of duplicating and can delete it', () => {
        const first = tablePresetService.savePreset({
            name: 'Family',
            mode: 'multi',
            count: 4,
            names: ['A', 'B', 'C', 'D'],
        });
        const second = tablePresetService.savePreset({
            name: 'family',
            mode: 'single',
            count: 2,
            names: ['Meera', 'Ada (AI)'],
        });
        expect(second?.id).toBe(first?.id);
        expect(tablePresetService.listPresets()).toHaveLength(1);
        expect(tablePresetService.listPresets()[0]).toMatchObject({
            mode: 'single',
            count: 2,
            name: 'family',
        });
        expect(tablePresetService.removePreset(second!.id)).toBe(true);
        expect(tablePresetService.listPresets()).toEqual([]);
        expect(tablePresetService.removePreset('missing')).toBe(false);
        expect(tablePresetService.savePreset({ name: '   ' })).toBeNull();
    });

    it('ignores malformed stored presets and tracks last setup per quest', () => {
        localStorage.setItem(
            TABLE_PRESETS_STORAGE_KEY,
            JSON.stringify({
                schemaVersion: 1,
                data: [
                    null,
                    { name: '' },
                    {
                        id: 'ok',
                        name: 'Robots',
                        mode: 'single',
                        count: 9,
                        names: ['Asha', null, 'Ada'],
                    },
                ],
            })
        );
        expect(tablePresetService.listPresets()).toEqual([
            {
                id: 'ok',
                name: 'Robots',
                mode: 'single',
                count: 3,
                names: ['Asha', 'Player 2', 'Ada', 'Player 4'],
                updatedAt: 0,
            },
        ]);

        expect(tablePresetService.saveLastSetup('/quests/a.json', {
            mode: 'single',
            count: 2,
            names: ['Asha', 'Ada (AI)'],
        })).toBe(true);
        expect(tablePresetService.getLastSetup('/quests/a.json')).toEqual({
            mode: 'single',
            count: 2,
            names: ['Asha', 'Ada (AI)', 'Player 3', 'Player 4'],
        });
        expect(tablePresetService.getLastSetup('/quests/b.json')).toBeNull();
        expect(localStorage.getItem(LAST_TABLE_SETUPS_STORAGE_KEY)).toContain(
            '"schemaVersion":1'
        );
        expect(tablePresetService.clearLastSetup('/quests/a.json')).toBe(true);
        expect(tablePresetService.getLastSetup('/quests/a.json')).toBeNull();
    });
});

describe('setup prefill, reset and presets', () => {
    it('prefills last-used seats/mode for that quest and can reset to defaults', async () => {
        tablePresetService.saveLastSetup('/quests/preset.json', {
            mode: 'single',
            count: 2,
            names: ['Meera', 'Ada (AI)'],
        });
        renderSetup();
        await waitFor(() =>
            expect(seatInputs()).toEqual(['Meera', 'Ada (AI)'])
        );
        expect(screen.getByRole('button', { name: 'Single player vs AI' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );

        fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
        expect(seatInputs()).toEqual(['Player 1', 'Player 2', 'Player 3']);
        expect(screen.getByRole('button', { name: 'Multiplayer' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        expect(screen.getByText('Seats reset to defaults.')).toBeInTheDocument();
        expect(tablePresetService.getLastSetup('/quests/preset.json')).toBeNull();
    });

    it('saves the last-used setup when the table starts', () => {
        const onStart = vi.fn();
        renderSetup({ onStart });
        const inputs = document.querySelectorAll<HTMLInputElement>('.name-list .name-input');
        fireEvent.change(inputs[0], { target: { value: 'Asha' } });
        fireEvent.change(inputs[1], { target: { value: 'Ravi' } });
        fireEvent.click(screen.getByRole('button', { name: '4' }));
        fireEvent.click(screen.getByRole('button', { name: /Start game/i }));
        expect(onStart).toHaveBeenCalledWith([
            { name: 'Asha', isAI: false },
            { name: 'Ravi', isAI: false },
            { name: 'Player 3', isAI: false },
            { name: 'Player 4', isAI: false },
        ]);
        expect(tablePresetService.getLastSetup('/quests/preset.json')).toMatchObject({
            mode: 'multi',
            count: 4,
            names: ['Asha', 'Ravi', 'Player 3', 'Player 4'],
        });
    });

    it('saves, applies and deletes named table presets', () => {
        renderSetup();
        fireEvent.change(screen.getByLabelText('Saved table preset name'), {
            target: { value: 'Robotics club' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save current seats' }));
        expect(screen.getByText('Saved table “Robotics club”')).toBeInTheDocument();
        expect(screen.getByText('Robotics club')).toBeInTheDocument();
        expect(screen.getByText('3 players · Multiplayer')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Seat 1 name'), { target: { value: 'Meera' } });
        fireEvent.click(screen.getByRole('button', { name: 'Single player vs AI' }));
        fireEvent.change(screen.getByLabelText('Saved table preset name'), {
            target: { value: 'Solo' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save current seats' }));
        expect(tablePresetService.listPresets()).toHaveLength(2);

        fireEvent.click(screen.getByRole('button', { name: 'Apply preset Robotics club' }));
        expect(screen.getByRole('button', { name: 'Multiplayer' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        expect(seatInputs()).toEqual(['Player 1', 'Player 2', 'Player 3']);
        expect(screen.getByText('Applied “Robotics club”')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Delete preset Robotics club' }));
        expect(screen.queryByText('Robotics club')).toBeNull();
        expect(tablePresetService.listPresets().map((preset) => preset.name)).toEqual(['Solo']);
        expect(screen.getByText('Deleted preset “Robotics club”')).toBeInTheDocument();
    });

    it('requires a preset name and survives storage failures', () => {
        renderSetup();
        fireEvent.click(screen.getByRole('button', { name: 'Save current seats' }));
        expect(screen.getByText('Enter a name for this table first.')).toBeInTheDocument();

        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('quota');
        });
        fireEvent.change(screen.getByLabelText('Saved table preset name'), {
            target: { value: 'No room' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save current seats' }));
        expect(screen.getByText('Could not save the preset in this browser.')).toBeInTheDocument();
        setItem.mockRestore();
    });
});

describe('rematch from game over', () => {
    it('starts the same quest with the same seats and AI mode without losing history', async () => {
        const data: TableGameData = createTableGame(quest, '/quests/preset.json', [
            { name: 'Asha', isAI: false },
            { name: 'Ada (AI)', isAI: true },
        ]);
        data.phase = 'over';
        data.winner = 0;
        data.turn = 4;
        data.history = [
            {
                turn: 1,
                playerId: 0,
                playerName: 'Asha',
                kind: 'scenario',
                title: 'Market',
                choice: 'Buy supplies',
                deltas: [{ name: 'money', value: 5, next: 105 }],
            },
        ];
        render(
            <LanguageProvider>
                <GamePage initialData={data} onExit={vi.fn()} />
            </LanguageProvider>
        );
        await waitFor(() => expect(gameStateService.listHistory()).toHaveLength(1));
        expect(gameStateService.listHistory()[0].history).toHaveLength(1);

        fireEvent.click(screen.getByRole('button', { name: 'Rematch' }));
        await waitFor(() =>
            expect(document.getElementById('screen-game')).toHaveAttribute('data-phase', 'roll')
        );
        expect(document.getElementById('gameTurnText')).toHaveTextContent('Asha');
        expect(screen.getAllByText('Asha').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Ada (AI)').length).toBeGreaterThan(0);

        const save = gameStateService.listSaves()[0];
        expect(save.questKey).toBe('/quests/preset.json');
        expect(save.state.table!.players.map((player) => [player.name, player.isAI])).toEqual([
            ['Asha', false],
            ['Ada (AI)', true],
        ]);
        expect(save.state.table!.history).toEqual([]);
        expect(gameStateService.listHistory()).toHaveLength(1);
        expect(gameStateService.listHistory()[0].history).toHaveLength(1);
        expect(tablePresetService.getLastSetup('/quests/preset.json')).toMatchObject({
            mode: 'single',
            count: 2,
            names: ['Asha', 'Ada (AI)', 'Player 3', 'Player 4'],
        });
    });
});
