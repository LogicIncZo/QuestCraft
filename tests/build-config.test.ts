// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { buildDefines } from '../vite.config';

describe('build configuration key safety', () => {
    it('never inlines provider secrets into the client bundle', () => {
        const defines = buildDefines(
            {
                GEMINI_API_KEY: 'super-secret-gemini',
                OPENAI_API_KEY: 'super-secret-openai',
                OPENROUTER_API_KEY: 'super-secret-openrouter',
                API_KEY: 'super-secret-generic',
                MAKER_MODE_DISABLED: 'true',
            },
            false
        );

        const serialized = JSON.stringify(defines);
        expect(serialized).not.toContain('super-secret');
        expect(defines['process.env.GEMINI_API_KEY']).toBe('undefined');
        expect(defines['process.env.API_KEY']).toBe('undefined');
        expect(defines['process.env.MAKER_MODE_DISABLED']).toBe('"true"');
    });

    it('inlines release metadata and the public error-report endpoint without secrets', () => {
        const defines = buildDefines(
            {
                GITHUB_SHA: 'sha-abc123',
                VITE_ERROR_REPORT_ENDPOINT: 'https://collector.example/errors',
            },
            false
        );
        expect(defines['process.env.APP_RELEASE']).toBe('"sha-abc123"');
        expect(defines['process.env.ERROR_REPORT_ENDPOINT']).toBe(
            '"https://collector.example/errors"'
        );
        expect(buildDefines({}, false)['process.env.ERROR_REPORT_ENDPOINT']).toBe(
            '"/api/telemetry"'
        );
    });

    it('leaves process.env untouched during tests so dynamic env stubs work', () => {
        expect(buildDefines({ GEMINI_API_KEY: 'x' }, true)).toEqual({});
    });
});
