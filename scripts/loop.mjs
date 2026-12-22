#!/usr/bin/env node
import { spawnSync, spawn } from 'node:child_process';
import { existsSync, appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATE_PATH = resolve(ROOT, 'loop/state.json');
const EVIDENCE_PATH = resolve(ROOT, 'loop/evidence.jsonl');

const loadState = () => JSON.parse(readFileSync(STATE_PATH, 'utf8'));
const saveState = (state) => writeFileSync(STATE_PATH, JSON.stringify(state, null, 4) + '\n');

const git = (args) => {
    const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
    return { ok: r.status === 0, out: (r.stdout || '').trim() };
};

const run = (name, command, args, options = {}) => {
    const started = Date.now();
    const result = spawnSync(command, args, {
        cwd: ROOT,
        encoding: 'utf8',
        shell: process.platform === 'win32',
        env: { ...process.env, ...(options.env || {}) },
        maxBuffer: 32 * 1024 * 1024,
    });
    const durationMs = Date.now() - started;
    const output = `${result.stdout || ''}${result.stderr || ''}`;
    const ok = result.status === 0;
    const status = ok ? 'PASS' : 'FAIL';
    console.log(`${status} ${name} (${(durationMs / 1000).toFixed(1)}s)`);
    if (!ok) {
        console.log(output.split('\n').slice(-60).join('\n'));
    } else {
        const summary = output
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(-3);
        if (summary.length) console.log(`  ${summary.join('\n  ')}`);
    }
    return { name, ok, durationMs, exitCode: result.status, tail: output.split('\n').slice(-12) };
};

const waitForPreview = async (url, timeoutMs = 15000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok || res.status === 200) return true;
        } catch {}
        await new Promise((r) => setTimeout(r, 400));
    }
    return false;
};

const runE2E = async () => {
    const base = 'http://localhost:4173/';
    let preview = null;
    const reachable = await waitForPreview(base, 1200);
    if (!reachable) {
        preview = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], {
            cwd: ROOT,
            stdio: 'ignore',
        });
        if (!(await waitForPreview(base))) {
            preview.kill();
            return {
                name: 'e2e',
                ok: false,
                durationMs: 0,
                tail: ['preview server did not start'],
            };
        }
    }
    const result = run('e2e', 'node', ['e2e/e2e.mjs']);
    if (preview) preview.kill();
    return result;
};

const runGates = async ({ e2e }) => {
    const gates = [];
    gates.push(run('typecheck', 'npm', ['run', 'typecheck']));
    gates.push(run('lint', 'npm', ['run', 'lint']));
    gates.push(
        run('vitest', 'npx', ['vitest', 'run'], {
            env: { NODE_OPTIONS: '--no-experimental-webstorage' },
        })
    );
    gates.push(run('build', 'npm', ['run', 'build']));
    gates.push(run('budget', 'npm', ['run', 'budget']));
    if (e2e) {
        gates.push(await runE2E());
        gates.push(run('perf:smoke', 'npm', ['run', 'perf:smoke']));
    }
    return gates;
};

const cmdStatus = () => {
    const state = loadState();
    console.log(`repo: ${state.repo}  branch: ${state.branch}`);
    for (const issue of state.issues) {
        const mark = issue.status === 'done' ? 'x' : issue.status === 'blocked' ? '!' : ' ';
        console.log(
            `[${mark}] #${issue.id} ${issue.kind.padEnd(11)} ${issue.status.padEnd(11)} ${issue.title}`
        );
    }
};

const cmdNext = () => {
    const state = loadState();
    const next = state.issues.find((i) => i.status === 'pending' || i.status === 'in_progress');
    if (!next) {
        console.log('no pending issues');
        return;
    }
    console.log(JSON.stringify(next, null, 2));
};

const cmdVerify = async (idArg, { e2e }) => {
    const state = loadState();
    const id = idArg ? Number(idArg) : null;
    if (idArg && !Number.isFinite(id)) {
        console.error(`invalid issue id: ${idArg}`);
        process.exit(1);
    }
    const issue = id ? state.issues.find((i) => i.id === id) : null;
    if (id && !issue) {
        console.error(`issue #${id} is not in loop/state.json`);
        process.exit(1);
    }
    if (issue) {
        issue.status = 'in_progress';
        saveState(state);
    }
    const head = git(['rev-parse', '--short', 'HEAD']).out || 'unknown';
    const dirty = git(['status', '--porcelain']).out.length > 0;
    const gates = await runGates({ e2e });
    const ok = gates.every((g) => g.ok);
    const record = {
        timestamp: new Date().toISOString(),
        issue: id,
        repo: state.repo,
        branch: git(['branch', '--show-current']).out,
        head,
        dirty,
        e2e: !!e2e,
        ok,
        gates: gates.map((g) => ({
            name: g.name,
            ok: g.ok,
            durationMs: g.durationMs,
            exitCode: g.exitCode,
        })),
    };
    if (existsSync(EVIDENCE_PATH)) appendFileSync(EVIDENCE_PATH, JSON.stringify(record) + '\n');
    else writeFileSync(EVIDENCE_PATH, JSON.stringify(record) + '\n');
    if (issue) {
        issue.tests = issue.tests || [];
        if (ok) {
            issue.status = 'done';
            issue.verifiedAt = record.timestamp;
            issue.verifiedHead = head;
            issue.verifiedDirty = dirty;
        } else {
            issue.status = 'in_progress';
        }
        saveState(state);
    }
    if (!ok) {
        console.error(`GATE FAILED${id ? ` for issue #${id}` : ''}`);
        process.exit(1);
    }
    console.log(
        `GATE PASSED${id ? ` for issue #${id}` : ''}${issue ? ` (status: ${issue.status})` : ''}`
    );
    if (issue && !e2e) {
        console.log(`Commit the fix, tests and loop state together (one issue per commit).`);
    }
};

const [cmd, ...rest] = process.argv.slice(2);
const e2e = rest.includes('--e2e');
const positional = rest.filter((a) => !a.startsWith('--'));

if (cmd === 'status') cmdStatus();
else if (cmd === 'next') cmdNext();
else if (cmd === 'verify') await cmdVerify(positional[0], { e2e });
else {
    console.log(`Usage: node scripts/loop.mjs <status|next|verify [issue] [--e2e]>`);
    process.exit(cmd ? 1 : 0);
}
