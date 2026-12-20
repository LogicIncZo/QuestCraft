import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../App';
import { LanguageProvider } from '../services/i18n';

describe('App smoke', () => {
    it('renders the Play library with primary navigation', () => {
        render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );
        expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(
            /Pick a quest\.\s*Pull up a chair\./
        );
        expect(screen.getAllByRole('navigation', { name: /Primary/ }).length).toBeGreaterThan(0);
        expect(screen.getByRole('button', { name: 'Create a quest' })).toBeInTheDocument();
    });
});
