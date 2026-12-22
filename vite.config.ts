import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { pwaPlugin } from './pwa/pwaPlugin';

/**
 * Provider keys must never reach the browser bundle. Only non-secret build
 * flags are exposed; anything that could grant access to a provider is
 * replaced with `undefined` in client code. Shared provider keys belong in
 * the edge function's server-side environment (Vercel project settings).
 *
 * Exported for the build-config regression test.
 */
export const buildDefines = (
    env: Record<string, string>,
    isTest = false,
    enablePwa = false
): Record<string, string> => {
    if (isTest) return {};

    const serverOnlyKeys = [
        'API_KEY',
        'GEMINI_API_KEY',
        'OPENAI_API_KEY',
        'OPENROUTER_API_KEY',
        'GROQ_API_KEY',
        'TOGETHER_API_KEY',
        'EXA_API_KEY',
        'BRAVE_API_KEY',
    ];

    const defines: Record<string, string> = {
        'process.env.MAKER_MODE_DISABLED': JSON.stringify(env.MAKER_MODE_DISABLED ?? ''),
        'process.env.DEV_MODE': JSON.stringify(env.DEV_MODE ?? ''),
        'process.env.DEBUG_LEVEL': JSON.stringify(env.DEBUG_LEVEL ?? ''),
        'process.env.TOKEN_LIMIT': JSON.stringify(env.TOKEN_LIMIT ?? ''),
        'process.env.APP_RELEASE': JSON.stringify(
            env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA || env.APP_RELEASE || ''
        ),
        'process.env.ERROR_REPORT_ENDPOINT': JSON.stringify(
            env.VITE_ERROR_REPORT_ENDPOINT || '/api/telemetry'
        ),
        'process.env.PWA_ENABLED': JSON.stringify(
            enablePwa && env.PWA_DISABLED !== 'true' ? 'true' : ''
        ),
    };

    for (const key of serverOnlyKeys) {
        defines[`process.env.${key}`] = 'undefined';
    }

    return defines;
};

/**
 * Keep large third-party libraries in cacheable chunks and out of the initial
 * shell. `@google/genai` is also dynamically imported by services/aiService.ts
 * so it only downloads when a Gemini provider is selected (issue #119).
 */
export const manualChunks = (id: string): string | undefined => {
    const normalized = id.replace(/\\/g, '/');
    if (!normalized.includes('node_modules')) return undefined;
    if (/node_modules\/(react|react-dom|scheduler)\//.test(normalized)) return 'vendor-react';
    if (normalized.includes('node_modules/@google/genai/')) return 'vendor-genai';
    if (normalized.includes('node_modules/showdown/')) return 'vendor-markdown';
    if (normalized.includes('node_modules/dompurify/')) return 'vendor-sanitize';
    if (normalized.includes('node_modules/zod/')) return 'vendor-zod';
    return undefined;
};

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const isTest = Boolean(process.env.VITEST);
    return {
        plugins: [react(), pwaPlugin()],
        define: buildDefines(env, isTest, mode === 'production' && !isTest),
        resolve: {
            alias: {
                '@': path.resolve(__dirname, '.'),
            },
        },
        build: {
            rollupOptions: {
                output: {
                    manualChunks,
                },
            },
        },
    };
});
