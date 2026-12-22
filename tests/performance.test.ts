// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(__dirname, '..');
const scriptUrl = (name: string) => pathToFileURL(path.join(ROOT, 'scripts', name)).href;

const loadScript = async (name: string) => {
    const module = await import(/* @vite-ignore */ scriptUrl(name));
    return module as Record<string, any>;
};

describe('performance budget script (issue #119)', () => {
    it('categorizes built assets by extension', async () => {
        const { categorizeAsset, CATEGORY_ORDER } = await loadScript('performance-budget.mjs');
        expect(CATEGORY_ORDER).toEqual(['js', 'css', 'fonts', 'images', 'html', 'other']);
        expect(categorizeAsset('assets/index-abc.js')).toBe('js');
        expect(categorizeAsset('assets/index-abc.css')).toBe('css');
        expect(categorizeAsset('fonts/body.woff2')).toBe('fonts');
        expect(categorizeAsset('icons/icon-192.png')).toBe('images');
        expect(categorizeAsset('og-image.svg')).toBe('images');
        expect(categorizeAsset('index.html')).toBe('html');
        expect(categorizeAsset('locales/en.json')).toBe('other');
        expect(categorizeAsset('sw.js')).toBe('js');
    });

    it('measures raw, gzip, and brotli sizes deterministically per category', async () => {
        const { collectAssetReport } = await loadScript('performance-budget.mjs');
        const dir = mkdtempSync(path.join(os.tmpdir(), 'questcraft-budget-'));
        try {
            mkdirSync(path.join(dir, 'assets'), { recursive: true });
            mkdirSync(path.join(dir, 'fonts'), { recursive: true });
            mkdirSync(path.join(dir, 'quests'), { recursive: true });
            writeFileSync(path.join(dir, 'assets', 'app.js'), 'a'.repeat(4096));
            writeFileSync(path.join(dir, 'assets', 'app.css'), 'body { color: red; }'.repeat(50));
            writeFileSync(path.join(dir, 'fonts', 'body.woff2'), Buffer.alloc(512, 7));
            writeFileSync(path.join(dir, 'quests', 'sample.json'), '{"name":"Sample"}');
            writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html></html>');

            const first = collectAssetReport(dir);
            const second = collectAssetReport(dir);
            expect(first).toEqual(second);
            expect(first.fileCount).toBe(5);
            expect(first.files.map((file: any) => file.path)).toEqual([
                'assets/app.css',
                'assets/app.js',
                'fonts/body.woff2',
                'index.html',
                'quests/sample.json',
            ]);
            expect(first.categories.js.files).toBe(1);
            expect(first.categories.js.rawBytes).toBe(4096);
            expect(first.categories.js.gzipBytes).toBeGreaterThan(0);
            expect(first.categories.js.gzipBytes).toBeLessThan(4096);
            expect(first.categories.js.brotliBytes).toBeLessThanOrEqual(
                first.categories.js.gzipBytes
            );
            expect(first.categories.css.rawBytes).toBe('body { color: red; }'.repeat(50).length);
            expect(first.categories.fonts.rawBytes).toBe(512);
            expect(first.categories.images.files).toBe(0);
            expect(first.categories.other.rawBytes).toBe('{"name":"Sample"}'.length);
            expect(first.total.rawBytes).toBe(
                Object.values(first.categories).reduce(
                    (sum: number, bucket: any) => sum + bucket.rawBytes,
                    0
                )
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it('reports every category, largest-file, and total violation', async () => {
        const { evaluateBudgets, formatReport } = await loadScript('performance-budget.mjs');
        const report = {
            distDir: 'dist',
            fileCount: 2,
            files: [
                {
                    path: 'assets/big.js',
                    category: 'js',
                    rawBytes: 1000,
                    gzipBytes: 500,
                    brotliBytes: 400,
                },
                {
                    path: 'index.html',
                    category: 'html',
                    rawBytes: 100,
                    gzipBytes: 80,
                    brotliBytes: 70,
                },
            ],
            categories: {
                js: { files: 1, rawBytes: 1000, gzipBytes: 500, brotliBytes: 400 },
                css: { files: 0, rawBytes: 0, gzipBytes: 0, brotliBytes: 0 },
                fonts: { files: 0, rawBytes: 0, gzipBytes: 0, brotliBytes: 0 },
                images: { files: 0, rawBytes: 0, gzipBytes: 0, brotliBytes: 0 },
                html: { files: 1, rawBytes: 100, gzipBytes: 80, brotliBytes: 70 },
                other: { files: 0, rawBytes: 0, gzipBytes: 0, brotliBytes: 0 },
            },
            total: { files: 2, rawBytes: 1100, gzipBytes: 580, brotliBytes: 470 },
        };

        const failed = evaluateBudgets(report, {
            limits: {
                total: { rawBytes: 1000 },
                categories: { js: { rawBytes: 900, gzipBytes: 1000 } },
                largestFile: { rawBytes: 950 },
            },
        });
        expect(failed.ok).toBe(false);
        expect(failed.checks).toHaveLength(4);
        expect(failed.violations.map((check: any) => `${check.scope}.${check.metric}`)).toEqual([
            'total.rawBytes',
            'categories.js.rawBytes',
            'largestFile.rawBytes',
        ]);
        const text = formatReport(report, failed);
        expect(text).toContain('FAIL categories.js.raw');
        expect(text).toContain('FAIL: 3 of 4 budget checks failed');

        const passed = evaluateBudgets(report, {
            limits: {
                total: { rawBytes: 2000, gzipBytes: 1000, brotliBytes: 1000 },
                categories: { js: { rawBytes: 2000, gzipBytes: 1000, brotliBytes: 1000 } },
                largestFile: { rawBytes: 2000, gzipBytes: 1000, brotliBytes: 1000 },
            },
        });
        expect(passed.ok).toBe(true);
        expect(passed.violations).toEqual([]);
        expect(formatReport(report, passed)).toContain('PASS: 9 budget checks passed');
    });

    it('CLI exits non-zero on violations and emits machine-readable JSON', async () => {
        const dir = mkdtempSync(path.join(os.tmpdir(), 'questcraft-budget-cli-'));
        try {
            writeFileSync(path.join(dir, 'app.js'), 'console.log("hello");'.repeat(100));
            const configPath = path.join(dir, 'budgets.json');
            writeFileSync(
                configPath,
                JSON.stringify({
                    limits: {
                        total: { rawBytes: 100 },
                        categories: { js: { gzipBytes: 10000 } },
                    },
                })
            );
            const failed = spawnSync(
                process.execPath,
                [
                    path.join(ROOT, 'scripts/performance-budget.mjs'),
                    '--dist',
                    dir,
                    '--config',
                    configPath,
                    '--json',
                ],
                { encoding: 'utf8' }
            );
            expect(failed.status).toBe(1);
            const payload = JSON.parse(failed.stdout);
            expect(payload.ok).toBe(false);
            expect(payload.evaluation.violations.length).toBeGreaterThan(0);
            expect(payload.report.categories.js.rawBytes).toBe(
                'console.log("hello");'.repeat(100).length
            );

            writeFileSync(
                configPath,
                JSON.stringify({
                    limits: {
                        total: { rawBytes: 100000 },
                        categories: { js: { rawBytes: 100000 } },
                    },
                })
            );
            const passed = spawnSync(
                process.execPath,
                [
                    path.join(ROOT, 'scripts/performance-budget.mjs'),
                    '--dist',
                    dir,
                    '--config',
                    configPath,
                    '--json',
                ],
                { encoding: 'utf8' }
            );
            expect(passed.status).toBe(0);
            expect(JSON.parse(passed.stdout).ok).toBe(true);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it('ships budgets for every category, totals, and largest file', () => {
        const config = JSON.parse(
            readFileSync(path.join(ROOT, 'scripts', 'performance-budgets.json'), 'utf8')
        );
        expect(config.schemaVersion).toBe(1);
        for (const scope of ['total', 'largestFile']) {
            for (const metric of ['rawBytes', 'gzipBytes', 'brotliBytes']) {
                expect(config.limits[scope][metric]).toBeGreaterThan(0);
            }
        }
        for (const category of ['js', 'css', 'fonts', 'images', 'html', 'other']) {
            for (const metric of ['rawBytes', 'gzipBytes', 'brotliBytes']) {
                expect(config.limits.categories[category][metric]).toBeGreaterThan(0);
            }
        }
        expect(config.limits.largestFile.rawBytes).toBeLessThanOrEqual(500_000);
    });
});

describe('performance smoke metrics (issue #119)', () => {
    it('scores metrics with piecewise-linear Lighthouse-style anchors', async () => {
        const { scoreMetric, computePerformanceScore, SCORE_ANCHORS } =
            await loadScript('perf-smoke.mjs');
        expect(scoreMetric(2000, SCORE_ANCHORS.lcpMs)).toBe(1);
        expect(scoreMetric(4000, SCORE_ANCHORS.lcpMs)).toBe(0);
        expect(scoreMetric(3250, SCORE_ANCHORS.lcpMs)).toBeCloseTo(0.5);
        expect(scoreMetric(Number.NaN, SCORE_ANCHORS.lcpMs)).toBe(0);

        expect(computePerformanceScore({ fcpMs: 1000, lcpMs: 2000, tbtMs: 100, cls: 0.05 })).toBe(
            100
        );
        expect(computePerformanceScore({ fcpMs: 4000, lcpMs: 5000, tbtMs: 900, cls: 0.4 })).toBe(0);
        const mid = computePerformanceScore({ fcpMs: 2400, lcpMs: 3250, tbtMs: 400, cls: 0 });
        expect(mid).toBeGreaterThan(40);
        expect(mid).toBeLessThan(70);
    });

    it('computes TBT and session-window CLS', async () => {
        const { computeTbt, computeCls } = await loadScript('perf-smoke.mjs');
        expect(computeTbt([])).toBe(0);
        expect(computeTbt([{ duration: 30 }, { duration: 80 }, { duration: 120 }])).toBe(100);

        const cls = computeCls([
            { startTime: 0, value: 0.05, hadRecentInput: false },
            { startTime: 500, value: 0.06, hadRecentInput: false },
            { startTime: 700, value: 0.5, hadRecentInput: true },
            { startTime: 2000, value: 0.2, hadRecentInput: false },
            { startTime: 2500, value: 0.1, hadRecentInput: false },
        ]);
        expect(cls).toBeCloseTo(0.3);
    });

    it('gates LCP, TBT, CLS, and mobile score targets', async () => {
        const { evaluateTargets, PERF_TARGETS } = await loadScript('perf-smoke.mjs');
        expect(PERF_TARGETS).toEqual({
            lcpMs: 2500,
            tbtMs: 200,
            cls: 0.1,
            mobileScore: 90,
        });
        expect(evaluateTargets({ lcpMs: 400, tbtMs: 20, cls: 0.01, mobileScore: 99 }).ok).toBe(
            true
        );
        const failed = evaluateTargets({ lcpMs: 3000, tbtMs: 350, cls: 0.2, mobileScore: 72 });
        expect(failed.ok).toBe(false);
        expect(failed.checks.every((check: any) => check.ok === false)).toBe(true);
    });
});

describe('performance architecture contracts (issue #119)', () => {
    it('self-hosts fonts and removes third-party font requests', () => {
        const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
        expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
        expect(html).toMatch(/rel="preload"/);
        expect(html).toMatch(/\/fonts\/atkinson-hyperlegible-latin-400-normal\.woff2/);
        expect(html).toMatch(/\/fonts\/bricolage-grotesque-latin-var\.woff2/);

        const css = readFileSync(path.join(ROOT, 'styles', 'fonts.css'), 'utf8');
        const fontUrls = [...css.matchAll(/url\('(\/fonts\/[^']+)'\)/g)].map((match) => match[1]);
        expect(fontUrls.length).toBeGreaterThanOrEqual(5);
        expect(css).not.toMatch(/https?:\/\//);
        for (const url of fontUrls) {
            expect(
                existsSync(path.join(ROOT, 'public', url.replace(/^\//, ''))),
                `missing self-hosted font ${url}`
            ).toBe(true);
        }
        const entry = readFileSync(path.join(ROOT, 'index.tsx'), 'utf8');
        expect(entry).toMatch(/import '\.\/styles\/fonts\.css';/);
    });

    it('lazy-loads heavy screens/overlays and the Gemini SDK on demand', () => {
        const app = readFileSync(path.join(ROOT, 'App.tsx'), 'utf8');
        expect(app).not.toMatch(/^import SettingsScreen from/m);
        expect(app).not.toMatch(/^import AiDrawer from/m);
        expect(app).toMatch(
            /const SettingsScreen = lazy\(\(\) => import\('\.\/components\/SettingsScreen'\)\)/
        );
        expect(app).toMatch(
            /const AiDrawer = lazy\(\(\) => import\('\.\/components\/AiDrawer'\)\)/
        );
        expect(app).toMatch(/\{aiDrawerMounted && \(/);
        expect(app).toMatch(/if \(aiDrawerOpen\) setAiDrawerMounted\(true\)/);
        expect(app).toMatch(/await import\('\.\/services\/aiService'\)/);

        const aiService = readFileSync(path.join(ROOT, 'services', 'aiService.ts'), 'utf8');
        expect(aiService).toMatch(/import type \{ Chat \} from '@google\/genai'/);
        expect(aiService).not.toMatch(/import \{ GoogleGenAI/);
        expect(aiService).toMatch(/import\('@google\/genai'\)/);

        const schemas = readFileSync(path.join(ROOT, 'services', 'schemas.ts'), 'utf8');
        expect(schemas).not.toMatch(/from '@google\/genai'/);
        expect(schemas).toMatch(/STRING: 'STRING'/);
    });

    it('splits vendor chunks and keeps zod out of the browser error reporter', () => {
        const viteConfig = readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
        for (const chunk of [
            'vendor-react',
            'vendor-zod',
            'vendor-markdown',
            'vendor-sanitize',
            'vendor-genai',
        ]) {
            expect(viteConfig).toContain(chunk);
        }
        expect(viteConfig).toMatch(/manualChunks/);

        const reporter = readFileSync(
            path.join(ROOT, 'services', 'clientErrorReporter.ts'),
            'utf8'
        );
        expect(reporter).toContain("from '../shared/observabilityCore'");
        expect(reporter).not.toContain("from '../shared/observability'");
    });

    it('wires budget and perf smoke checks into scripts, CI, and documentation', () => {
        const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
        expect(pkg.scripts.budget).toBe('node scripts/performance-budget.mjs');
        expect(pkg.scripts['perf:smoke']).toBe('node scripts/perf-smoke.mjs');

        const ci = readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
        expect(ci).toMatch(/npm run budget/);
        expect(ci).toMatch(/npm run perf:smoke/);

        const perfDoc = readFileSync(path.join(ROOT, 'PERFORMANCE.md'), 'utf8');
        expect(perfDoc).toMatch(/npm run budget/);
        expect(perfDoc).toMatch(/npm run perf:smoke/);
        expect(perfDoc).toMatch(/LCP/);
        expect(perfDoc).toMatch(/TBT/);
        expect(perfDoc).toMatch(/CLS/);
        expect(perfDoc).toMatch(/2,500|2500/);
        expect(perfDoc).toMatch(/200/);
        expect(perfDoc).toMatch(/0\.1/);
        expect(perfDoc).toMatch(/baseline/i);

        const architecture = readFileSync(
            path.join(ROOT, 'public', 'docs', 'architecture.md'),
            'utf8'
        );
        expect(architecture).toMatch(/npm run budget/);
        expect(architecture).toMatch(/npm run perf:smoke/);
        expect(architecture).toMatch(/PERFORMANCE\.md/);

        const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
        expect(readme).toMatch(/PERFORMANCE\.md/);
    });
});
