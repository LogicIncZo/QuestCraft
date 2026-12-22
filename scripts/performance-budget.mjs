#!/usr/bin/env node
/**
 * Deterministic asset-size budget check for QuestCraft's production build.
 *
 * Reads every file under `dist/`, computes raw, gzip (level 9) and brotli
 * (quality 11) sizes, groups them by category, and fails when any configured
 * category, total, or largest-file budget is exceeded.
 *
 * Usage:
 *   npm run build && npm run budget
 *   node scripts/performance-budget.mjs --dist dist --config scripts/performance-budgets.json --json
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_DIST_DIR = path.join(ROOT, 'dist');
export const DEFAULT_BUDGETS_PATH = path.join(ROOT, 'scripts', 'performance-budgets.json');
export const CATEGORY_ORDER = ['js', 'css', 'fonts', 'images', 'html', 'other'];
export const METRICS = ['rawBytes', 'gzipBytes', 'brotliBytes'];

const EXTENSION_CATEGORIES = {
    '.js': 'js',
    '.mjs': 'js',
    '.cjs': 'js',
    '.css': 'css',
    '.woff2': 'fonts',
    '.woff': 'fonts',
    '.ttf': 'fonts',
    '.otf': 'fonts',
    '.png': 'images',
    '.jpg': 'images',
    '.jpeg': 'images',
    '.gif': 'images',
    '.webp': 'images',
    '.avif': 'images',
    '.svg': 'images',
    '.ico': 'images',
    '.html': 'html',
};

export const categorizeAsset = (filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    return EXTENSION_CATEGORIES[ext] || 'other';
};

const toPosix = (filePath) => filePath.replace(/\\/g, '/');

const walkFiles = (dir, prefix = '') => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name)
    );
    const files = [];
    for (const entry of entries) {
        const absolute = path.join(dir, entry.name);
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            files.push(...walkFiles(absolute, relative));
        } else if (entry.isFile()) {
            files.push({ absolute, relative: toPosix(relative) });
        }
    }
    return files;
};

const emptyBucket = () => ({ files: 0, rawBytes: 0, gzipBytes: 0, brotliBytes: 0 });

const addToBucket = (bucket, size) => {
    bucket.files += 1;
    bucket.rawBytes += size.rawBytes;
    bucket.gzipBytes += size.gzipBytes;
    bucket.brotliBytes += size.brotliBytes;
};

/**
 * Measure every built asset. Files are sorted by relative POSIX path and
 * compressed deterministically so repeated runs produce identical reports.
 */
export const collectAssetReport = (distDir = DEFAULT_DIST_DIR) => {
    if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
        throw new Error(`Build output directory not found: ${distDir}. Run "npm run build" first.`);
    }

    const categories = Object.fromEntries(CATEGORY_ORDER.map((key) => [key, emptyBucket()]));
    const total = emptyBucket();
    const files = [];

    for (const { absolute, relative } of walkFiles(distDir)) {
        const buffer = readFileSync(absolute);
        const category = categorizeAsset(relative);
        const size = {
            rawBytes: buffer.length,
            gzipBytes: gzipSync(buffer, { level: 9 }).length,
            brotliBytes: brotliCompressSync(buffer, {
                params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
            }).length,
        };
        files.push({ path: relative, category, ...size });
        addToBucket(categories[category], size);
        addToBucket(total, size);
    }

    return {
        distDir: toPosix(path.relative(ROOT, distDir) || path.basename(distDir)),
        fileCount: files.length,
        files,
        categories,
        total,
    };
};

const metricLabel = (metric) => {
    switch (metric) {
        case 'rawBytes':
            return 'raw';
        case 'gzipBytes':
            return 'gzip';
        case 'brotliBytes':
            return 'brotli';
        default:
            return metric;
    }
};

const largestFileMetrics = (report) => {
    const largest = { rawBytes: 0, gzipBytes: 0, brotliBytes: 0 };
    for (const file of report.files) {
        for (const metric of METRICS) {
            largest[metric] = Math.max(largest[metric], file[metric]);
        }
    }
    return largest;
};

/**
 * Compare a report against budget limits. Returns every check plus violations.
 * A limit is only enforced when its numeric value is present.
 */
export const evaluateBudgets = (report, budgetConfig) => {
    if (!budgetConfig || typeof budgetConfig !== 'object' || !budgetConfig.limits) {
        throw new Error('Invalid budget config: missing "limits" object.');
    }

    const checks = [];
    const violations = [];
    const recordCheck = (scope, metric, actual, limit) => {
        if (typeof limit !== 'number' || !Number.isFinite(limit)) return;
        const ok = actual <= limit;
        const check = { scope, metric, actual, limit, ok };
        checks.push(check);
        if (!ok) violations.push(check);
    };

    const limits = budgetConfig.limits;

    if (limits.total) {
        for (const metric of METRICS) {
            recordCheck('total', metric, report.total[metric], limits.total[metric]);
        }
    }

    if (limits.categories) {
        for (const category of CATEGORY_ORDER) {
            const categoryLimits = limits.categories[category];
            if (!categoryLimits) continue;
            for (const metric of METRICS) {
                recordCheck(
                    `categories.${category}`,
                    metric,
                    report.categories[category]?.[metric] ?? 0,
                    categoryLimits[metric]
                );
            }
        }
    }

    if (limits.largestFile) {
        const largest = largestFileMetrics(report);
        for (const metric of METRICS) {
            recordCheck('largestFile', metric, largest[metric], limits.largestFile[metric]);
        }
    }

    return { ok: violations.length === 0, checks, violations };
};

export const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const padCell = (value, width) => String(value).padStart(width);

export const formatReport = (report, evaluation) => {
    const lines = [];
    lines.push(`QuestCraft performance budget — ${report.distDir} (${report.fileCount} files)`);
    lines.push('');
    lines.push(
        `${'Category'.padEnd(10)} ${'Files'.padStart(5)} ${'Raw'.padStart(11)} ${'Gzip'.padStart(11)} ${'Brotli'.padStart(11)}`
    );
    for (const category of CATEGORY_ORDER) {
        const bucket = report.categories[category];
        lines.push(
            `${category.padEnd(10)} ${padCell(bucket.files, 5)} ${padCell(
                formatBytes(bucket.rawBytes),
                11
            )} ${padCell(formatBytes(bucket.gzipBytes), 11)} ${padCell(
                formatBytes(bucket.brotliBytes),
                11
            )}`
        );
    }
    lines.push(
        `${'Total'.padEnd(10)} ${padCell(report.total.files, 5)} ${padCell(
            formatBytes(report.total.rawBytes),
            11
        )} ${padCell(formatBytes(report.total.gzipBytes), 11)} ${padCell(
            formatBytes(report.total.brotliBytes),
            11
        )}`
    );

    const largestFile = [...report.files].sort(
        (a, b) => b.rawBytes - a.rawBytes || a.path.localeCompare(b.path)
    )[0];
    if (largestFile) {
        lines.push('');
        lines.push(
            `Largest file: ${largestFile.path} (${formatBytes(
                largestFile.rawBytes
            )} raw, ${formatBytes(largestFile.gzipBytes)} gzip, ${formatBytes(
                largestFile.brotliBytes
            )} brotli)`
        );
    }

    if (evaluation) {
        lines.push('');
        if (evaluation.ok) {
            lines.push(
                `PASS: ${evaluation.checks.length} budget checks passed (${report.total.files} files).`
            );
        } else {
            for (const violation of evaluation.violations) {
                lines.push(
                    `FAIL ${violation.scope}.${metricLabel(violation.metric)}: ${formatBytes(
                        violation.actual
                    )} > budget ${formatBytes(violation.limit)}`
                );
            }
            lines.push(
                `FAIL: ${evaluation.violations.length} of ${evaluation.checks.length} budget checks failed.`
            );
        }
    }

    return lines.join('\n');
};

export const loadBudgetConfig = (configPath = DEFAULT_BUDGETS_PATH) => {
    if (!existsSync(configPath)) {
        throw new Error(`Budget config not found: ${configPath}`);
    }
    return JSON.parse(readFileSync(configPath, 'utf8'));
};

const parseArgs = (argv) => {
    const options = {
        distDir: DEFAULT_DIST_DIR,
        configPath: DEFAULT_BUDGETS_PATH,
        json: false,
        help: false,
    };
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];
        if (arg === '--dist') {
            options.distDir = path.resolve(argv[++index] || DEFAULT_DIST_DIR);
        } else if (arg === '--config') {
            options.configPath = path.resolve(argv[++index] || DEFAULT_BUDGETS_PATH);
        } else if (arg === '--json') {
            options.json = true;
        } else if (arg === '--help' || arg === '-h') {
            options.help = true;
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }
    return options;
};

const HELP = `Usage: node scripts/performance-budget.mjs [options]

Options:
  --dist <dir>      Build output directory (default: dist)
  --config <file>   Budget config JSON (default: scripts/performance-budgets.json)
  --json            Emit machine-readable JSON (report + evaluation)
  --help, -h        Show this help

Exit code 0 when all budgets pass, 1 when a budget fails or the build is missing.`;

export const run = (argv = process.argv.slice(2)) => {
    const options = parseArgs(argv);
    if (options.help) {
        console.log(HELP);
        return 0;
    }
    const report = collectAssetReport(options.distDir);
    const budgetConfig = loadBudgetConfig(options.configPath);
    const evaluation = evaluateBudgets(report, budgetConfig);
    if (options.json) {
        console.log(
            JSON.stringify(
                {
                    ok: evaluation.ok,
                    report,
                    evaluation,
                },
                null,
                2
            )
        );
    } else {
        console.log(formatReport(report, evaluation));
    }
    return evaluation.ok ? 0 : 1;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        process.exitCode = run();
    } catch (error) {
        console.error(`Performance budget check failed: ${error?.message || error}`);
        process.exitCode = 1;
    }
}
