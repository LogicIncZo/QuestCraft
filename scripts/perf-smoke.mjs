#!/usr/bin/env node
/**
 * Repeatable mobile lab performance smoke check (issue #119).
 *
 * Uses the already-installed `agent-browser` Chromium session and Chrome
 * DevTools Protocol to measure the home screen on a mobile profile:
 *   - viewport 390x844, DPR 3, mobile UA/touch emulation
 *   - 4x CPU throttling ("mobile mid-tier laptop-equivalent slowdown")
 *   - cache disabled between runs
 *
 * Captured metrics: FCP, LCP, TBT (long tasks > 50ms), CLS (session-window
 * algorithm), TTFB, and a Lighthouse-style lab performance score computed from
 * FCP 15% + LCP 30% + TBT 30% + CLS 25% (Speed Index is not measured). Targets
 * are the Lighthouse "good" thresholds plus a score floor of 90.
 *
 * Usage:
 *   npm run build && npm run preview   # or let the script start preview
 *   npm run perf:smoke
 *   node scripts/perf-smoke.mjs --url http://localhost:4173/ --runs 3 --json
 */
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_URL = 'http://localhost:4173/';

/** Lighthouse mobile "good" thresholds used as CI gates. */
export const PERF_TARGETS = {
    lcpMs: 2500,
    tbtMs: 200,
    cls: 0.1,
    mobileScore: 90,
};

/** Scoring anchors (Lighthouse mobile p10 "good" / median "poor"). */
export const SCORE_ANCHORS = {
    fcpMs: { good: 1800, poor: 3000 },
    lcpMs: { good: 2500, poor: 4000 },
    tbtMs: { good: 200, poor: 600 },
    cls: { good: 0.1, poor: 0.25 },
};

export const SCORE_WEIGHTS = {
    fcpMs: 0.15,
    lcpMs: 0.3,
    tbtMs: 0.3,
    cls: 0.25,
};

/** Piecewise-linear 0..1 metric score; 1 at/below good, 0 at/above poor. */
export const scoreMetric = (value, { good, poor }) => {
    if (!Number.isFinite(value)) return 0;
    if (value <= good) return 1;
    if (value >= poor) return 0;
    return (poor - value) / (poor - good);
};

/** Lighthouse-style 0..100 lab score for the metrics we can measure locally. */
export const computePerformanceScore = (metrics) => {
    const weighted = Object.entries(SCORE_WEIGHTS).reduce((sum, [key, weight]) => {
        const anchors = SCORE_ANCHORS[key];
        return sum + scoreMetric(metrics[key], anchors) * weight;
    }, 0);
    return Math.round(weighted * 100);
};

/** Standard CLS session-window calculation (1s gap, max 5s window). */
export const computeCls = (shifts = []) => {
    let max = 0;
    let sessionValue = 0;
    let sessionStart = 0;
    let sessionLast = 0;
    for (const entry of shifts) {
        if (entry.hadRecentInput) continue;
        const start = Number(entry.startTime) || 0;
        const value = Number(entry.value) || 0;
        if (sessionValue && (start - sessionLast > 1000 || start - sessionStart > 5000)) {
            sessionValue = 0;
        }
        if (!sessionValue) sessionStart = start;
        sessionValue += value;
        sessionLast = start;
        max = Math.max(max, sessionValue);
    }
    return max;
};

/** Total Blocking Time from long-task entries (>50ms each). */
export const computeTbt = (longTasks = []) =>
    longTasks.reduce((sum, task) => {
        const duration = Number(task.duration) || 0;
        return sum + Math.max(0, duration - 50);
    }, 0);

export const summarizeRun = (raw) => {
    const lcpMs = Number(raw.lcpMs) || 0;
    const fcpMs = Number(raw.fcpMs) || 0;
    const tbtMs = Number(raw.tbtMs) || computeTbt(raw.longTasks);
    const cls = Number.isFinite(raw.cls) ? raw.cls : computeCls(raw.shifts);
    const metrics = { fcpMs, lcpMs, tbtMs, cls };
    return {
        ...metrics,
        ttfbMs: Number(raw.ttfbMs) || 0,
        domContentLoadedMs: Number(raw.domContentLoadedMs) || 0,
        loadMs: Number(raw.loadMs) || 0,
        mobileScore: computePerformanceScore(metrics),
    };
};

const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (!sorted.length) return 0;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export const summarizeRuns = (runs) => ({
    fcpMs: median(runs.map((run) => run.fcpMs)),
    lcpMs: median(runs.map((run) => run.lcpMs)),
    tbtMs: median(runs.map((run) => run.tbtMs)),
    cls: median(runs.map((run) => run.cls)),
    ttfbMs: median(runs.map((run) => run.ttfbMs)),
    loadMs: median(runs.map((run) => run.loadMs)),
    mobileScore: median(runs.map((run) => run.mobileScore)),
});

export const evaluateTargets = (summary, targets = PERF_TARGETS) => {
    const checks = [
        {
            metric: 'lcpMs',
            actual: summary.lcpMs,
            limit: targets.lcpMs,
            ok: summary.lcpMs <= targets.lcpMs,
            unit: 'ms',
        },
        {
            metric: 'tbtMs',
            actual: summary.tbtMs,
            limit: targets.tbtMs,
            ok: summary.tbtMs <= targets.tbtMs,
            unit: 'ms',
        },
        {
            metric: 'cls',
            actual: summary.cls,
            limit: targets.cls,
            ok: summary.cls <= targets.cls,
            unit: '',
        },
        {
            metric: 'mobileScore',
            actual: summary.mobileScore,
            limit: targets.mobileScore,
            ok: summary.mobileScore >= targets.mobileScore,
            unit: 'score',
        },
    ];
    return { ok: checks.every((check) => check.ok), checks };
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForUrl = async (url, timeoutMs = 20000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const response = await fetch(url);
            if (response.ok) return true;
        } catch {
            // preview still starting
        }
        await sleep(300);
    }
    return false;
};

const runAgentBrowser = (session, args) => {
    const result = spawnSync('agent-browser', ['--session', session, ...args], {
        cwd: ROOT,
        encoding: 'utf8',
    });
    if (result.status !== 0) {
        throw new Error(
            `agent-browser ${args.join(' ')} failed: ${(result.stderr || result.stdout || '').trim()}`
        );
    }
    return (result.stdout || '').trim();
};

class CdpClient {
    constructor(wsUrl) {
        this.ws = new WebSocket(wsUrl);
        this.nextId = 1;
        this.pending = new Map();
        this.listeners = new Map();
        this.ready = new Promise((resolve, reject) => {
            this.ws.addEventListener('open', () => resolve());
            this.ws.addEventListener('error', (event) =>
                reject(new Error(String(event?.message || 'CDP socket error')))
            );
        });
        this.ws.addEventListener('message', (event) => {
            const message = JSON.parse(String(event.data));
            if (message.id) {
                const pending = this.pending.get(message.id);
                if (!pending) return;
                this.pending.delete(message.id);
                if (message.error) pending.reject(new Error(message.error.message || 'CDP error'));
                else pending.resolve(message.result);
                return;
            }
            const handlers = this.listeners.get(message.method);
            if (handlers) handlers.forEach((handler) => handler(message.params));
        });
    }

    async send(method, params = {}) {
        await this.ready;
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    on(method, handler) {
        if (!this.listeners.has(method)) this.listeners.set(method, new Set());
        this.listeners.get(method).add(handler);
        return () => this.listeners.get(method)?.delete(handler);
    }

    async waitForEvent(method, timeoutMs = 20000) {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                off();
                reject(new Error(`Timed out waiting for ${method}`));
            }, timeoutMs);
            const off = this.on(method, (params) => {
                clearTimeout(timeout);
                off();
                resolve(params);
            });
        });
    }

    close() {
        try {
            this.ws.close();
        } catch {
            // ignore
        }
    }
}

const INJECTED_INSTRUMENTATION = `(() => {
    window.__questcraftPerf = { longTasks: [], shifts: [], lcp: 0, fcp: 0 };
    const buffered = { buffered: true };
    try {
        new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                window.__questcraftPerf.shifts.push({
                    startTime: entry.startTime,
                    value: entry.value,
                    hadRecentInput: entry.hadRecentInput,
                });
            }
        }).observe({ type: 'layout-shift', ...buffered });
    } catch {}
    try {
        new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                window.__questcraftPerf.longTasks.push({
                    startTime: entry.startTime,
                    duration: entry.duration,
                });
            }
        }).observe({ type: 'longtask', ...buffered });
    } catch {}
    try {
        new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                window.__questcraftPerf.lcp = Math.max(
                    window.__questcraftPerf.lcp,
                    entry.startTime
                );
            }
        }).observe({ type: 'largest-contentful-paint', ...buffered });
    } catch {}
    try {
        new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                if (entry.name === 'first-contentful-paint') {
                    window.__questcraftPerf.fcp = entry.startTime;
                }
            }
        }).observe({ type: 'paint', ...buffered });
    } catch {}
})();`;

export const collectRun = async (cdp, url, { cpuRate = 4, settleMs = 1800 } = {}) => {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 3,
        mobile: true,
    });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Emulation.setUserAgentOverride', {
        userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: INJECTED_INSTRUMENTATION });

    const loaded = cdp.waitForEvent('Page.loadEventFired');
    await cdp.send('Page.navigate', { url });
    await loaded;
    await sleep(settleMs);

    const evaluated = await cdp.send('Runtime.evaluate', {
        expression: `(() => {
            const nav = performance.getEntriesByType('navigation')[0];
            const perf = window.__questcraftPerf || { longTasks: [], shifts: [], lcp: 0, fcp: 0 };
            return JSON.stringify({
                fcpMs: perf.fcp,
                lcpMs: perf.lcp,
                shifts: perf.shifts,
                longTasks: perf.longTasks,
                ttfbMs: nav ? Math.max(0, nav.responseStart - nav.startTime) : 0,
                domContentLoadedMs: nav ? nav.domContentLoadedEventEnd : 0,
                loadMs: nav ? nav.loadEventEnd : 0,
            });
        })()`,
        returnByValue: true,
    });
    if (evaluated.exceptionDetails) {
        throw new Error(evaluated.exceptionDetails.text || 'Failed to collect performance metrics');
    }
    const raw = JSON.parse(evaluated.result.value);
    return summarizeRun({
        ...raw,
        cls: computeCls(raw.shifts),
        tbtMs: computeTbt(raw.longTasks),
    });
};

const parseArgs = (argv) => {
    const options = {
        url: DEFAULT_URL,
        explicitUrl: false,
        runs: 3,
        cpuRate: 4,
        json: false,
        help: false,
    };
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];
        if (arg === '--url') {
            options.url = argv[++index] || DEFAULT_URL;
            options.explicitUrl = true;
        } else if (arg === '--runs') {
            options.runs = Math.max(1, Number(argv[++index]) || 1);
        } else if (arg === '--cpu-rate') {
            options.cpuRate = Math.max(1, Number(argv[++index]) || 1);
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

const HELP = `Usage: node scripts/perf-smoke.mjs [options]

Measures the built app on a 390x844 mobile profile with 4x CPU throttling and
checks LCP, TBT, CLS, and a Lighthouse-style lab score against targets. One
warmup navigation is discarded before the measured cold runs (cache disabled).

Options:
  --url <url>       App URL to measure (default: starts/uses ${DEFAULT_URL})
  --runs <n>        Number of cold runs; median is gated (default: 3)
  --cpu-rate <n>    CPU throttling multiplier (default: 4)
  --json            Emit machine-readable JSON
  --help, -h        Show this help

Requires a production build served by preview (the script starts one on :4173
if the default URL is not reachable) and the agent-browser CLI on PATH.`;

const formatNumber = (value, digits = 0) => Number(value).toFixed(digits);
const formatCheck = (check) => {
    const actual =
        check.metric === 'cls' ? formatNumber(check.actual, 3) : formatNumber(check.actual);
    const limit = check.metric === 'cls' ? formatNumber(check.limit, 3) : formatNumber(check.limit);
    const comparison = check.metric === 'mobileScore' ? '>=' : '<=';
    return `${check.ok ? 'PASS' : 'FAIL'} ${check.metric}: ${actual} ${comparison} ${limit}`;
};

export const run = async (argv = process.argv.slice(2)) => {
    const options = parseArgs(argv);
    if (options.help) {
        console.log(HELP);
        return 0;
    }

    let preview = null;
    if (!options.explicitUrl && !(await waitForUrl(options.url, 1200))) {
        preview = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], {
            cwd: ROOT,
            stdio: 'ignore',
        });
        if (!(await waitForUrl(options.url))) {
            preview.kill();
            throw new Error(`Preview server did not start at ${options.url}`);
        }
    } else if (!(await waitForUrl(options.url, 1200))) {
        throw new Error(`Target URL is not reachable: ${options.url}`);
    }

    const session = `questcraft-perf-${process.pid}-${Date.now()}`;
    let cdp = null;
    try {
        runAgentBrowser(session, ['open', 'about:blank']);
        const browserWs = runAgentBrowser(session, ['get', 'cdp-url']);
        const port = new URL(browserWs).port;
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        const page = targets.find((target) => target.type === 'page');
        if (!page?.webSocketDebuggerUrl) throw new Error('No CDP page target found');
        cdp = new CdpClient(page.webSocketDebuggerUrl);

        // One discarded warmup navigation stabilizes Chromium startup/JIT noise
        // before the measured cold runs (cache stays disabled).
        await collectRun(cdp, options.url, { cpuRate: options.cpuRate, settleMs: 1200 });

        const runs = [];
        for (let index = 0; index < options.runs; index += 1) {
            runs.push(
                await collectRun(cdp, options.url, {
                    cpuRate: options.cpuRate,
                    settleMs: 1800,
                })
            );
        }
        const summary = summarizeRuns(runs);
        const evaluation = evaluateTargets(summary);
        const payload = {
            ok: evaluation.ok,
            url: options.url,
            profile: {
                viewport: '390x844',
                deviceScaleFactor: 3,
                mobile: true,
                cpuRate: options.cpuRate,
                runs: options.runs,
            },
            targets: PERF_TARGETS,
            summary,
            runs,
            checks: evaluation.checks,
        };

        if (options.json) {
            console.log(JSON.stringify(payload, null, 2));
        } else {
            console.log(`QuestCraft performance smoke — ${options.url}`);
            console.log(
                `Profile: 390x844 mobile, DPR 3, CPU ${options.cpuRate}x, ${options.runs} cold run(s) after warmup, median gated`
            );
            console.log('');
            for (const [index, run] of runs.entries()) {
                console.log(
                    `Run ${index + 1}: LCP ${formatNumber(run.lcpMs)}ms  TBT ${formatNumber(
                        run.tbtMs
                    )}ms  CLS ${formatNumber(run.cls, 3)}  FCP ${formatNumber(
                        run.fcpMs
                    )}ms  score ${formatNumber(run.mobileScore)}`
                );
            }
            console.log('');
            console.log(
                `Median: LCP ${formatNumber(summary.lcpMs)}ms  TBT ${formatNumber(
                    summary.tbtMs
                )}ms  CLS ${formatNumber(summary.cls, 3)}  FCP ${formatNumber(
                    summary.fcpMs
                )}ms  score ${formatNumber(summary.mobileScore)}`
            );
            console.log('');
            for (const check of evaluation.checks) console.log(formatCheck(check));
            console.log(
                evaluation.ok
                    ? '\nPASS: performance smoke within targets.'
                    : '\nFAIL: performance smoke exceeded targets.'
            );
        }
        return evaluation.ok ? 0 : 1;
    } finally {
        cdp?.close();
        try {
            runAgentBrowser(session, ['close']);
        } catch {
            // ignore cleanup errors
        }
        if (preview) preview.kill();
    }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    run().then(
        (code) => {
            process.exitCode = code;
        },
        (error) => {
            console.error(`Performance smoke check failed: ${error?.message || error}`);
            process.exitCode = 1;
        }
    );
}
