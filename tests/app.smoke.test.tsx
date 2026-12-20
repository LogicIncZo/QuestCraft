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

    it('marks the AI chip offline when disconnected', () => {
        localStorage.removeItem('questcraft-ai-connectivity-status');
        render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );
        const chip = document.getElementById('aiToggle');
        expect(chip).toHaveClass('offline');
        expect(chip).toHaveAttribute('aria-label', 'Open AI panel (offline)');
        expect(chip?.querySelector('.status-dot')).toHaveClass('offline');
    });

    it('exposes a single main landmark and a skip link to it', () => {
        render(
            <LanguageProvider>
                <App />
            </LanguageProvider>
        );
        const main = screen.getByRole('main');
        expect(main).toHaveAttribute('id', 'main-content');
        expect(document.querySelectorAll('main')).toHaveLength(1);
        const skip = screen.getByRole('link', { name: 'Skip to main content' });
        expect(skip).toHaveAttribute('href', '#main-content');
    });
});
