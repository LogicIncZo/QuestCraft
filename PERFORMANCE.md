# Performance Budgets & Smoke Checks

QuestCraft tracks production bundle size and home-screen load performance as
CI gates. This document records the budgets, measured baselines, targets, and
how to reproduce them locally.

## Why the app was heavy before #119

| Cause                                                                                                                          | Fix                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@google/genai` (≈289 KB raw / 58 KB gzip) was statically imported by `services/aiService.ts` and pulled into the entry chunk. | The SDK is now dynamically imported (`loadGenAI` / `createGeminiClient`) only when a Gemini provider is actually used. `services/schemas.ts` uses local OpenAPI type string literals instead of the SDK `Type` enum. |
| `SettingsScreen` and `AiDrawer` (with markdown/sanitizer deps) were statically imported by `App.tsx`.                          | Both are `React.lazy` routes/overlays; `AiDrawer` only renders when opened. `GamePage`, `QuestMakerWizard`, and `DocsPage` were already lazy.                                                                        |
| `shared/observability.ts` pulled `zod` into the browser through `clientErrorReporter.ts`.                                      | Dependency-free helpers moved to `shared/observabilityCore.ts`; the zod schema stays server-side/tests.                                                                                                              |
| `index.html` loaded Google Fonts over three cross-origin connections, blocking first paint.                                    | Fonts are self-hosted latin WOFF2 files in `public/fonts/` with `@font-face` declarations in `styles/fonts.css` and preloads for the critical body/display faces. Hindi/Tamil fall back to the system stack.         |
| One large JS chunk triggered Vite's 500 KB chunk warning.                                                                      | `manualChunks` keeps `vendor-react`, `vendor-zod`, `vendor-markdown`, `vendor-sanitize`, and `vendor-genai` cacheable and out of the entry shell. All chunks stay under 500 KB raw.                                  |

## Asset size budgets

`scripts/performance-budgets.json` holds limits for every file in `dist/`:
raw bytes, gzip level 9, and brotli quality 11. The check walks the whole
build, groups files into `js`, `css`, `fonts`, `images`, `html`, and `other`
(quotas, locales, docs, prompts, manifest, service worker), and exits non-zero
when any category, total, or largest-file limit is exceeded.

```bash
npm run build
npm run budget
node scripts/performance-budget.mjs --dist dist --config scripts/performance-budgets.json --json
```

CI runs `npm run budget` in the `build` job right after `npm run build`.

### Budgets (bytes)

| Scope        |       Raw |      Gzip |    Brotli |
| ------------ | --------: | --------: | --------: |
| **Total**    | 3,500,000 | 1,200,000 | 1,050,000 |
| JS           | 1,575,000 |   420,000 |   340,000 |
| CSS          |   140,000 |    26,000 |    23,000 |
| Fonts        |   190,000 |   190,000 |   190,000 |
| Images       |   235,000 |   230,000 |   230,000 |
| HTML         |     4,000 |     1,200 |     1,000 |
| Other        | 1,400,000 |   340,000 |   280,000 |
| Largest file |   500,000 |   145,000 |   110,000 |

### Measured baseline (2026-12-22, #119)

| Category  |  Files |           Raw |          Gzip |      Brotli |
| --------- | -----: | ------------: | ------------: | ----------: |
| JS        |     15 |     1,332,010 |       366,589 |     294,855 |
| CSS       |      1 |       115,638 |        21,365 |      18,569 |
| Fonts     |      5 |       167,336 |       167,484 |     167,339 |
| Images    |      6 |       206,600 |       202,070 |     201,878 |
| HTML      |      1 |         2,375 |           830 |         628 |
| Other     |     58 |     1,216,253 |       296,220 |     243,772 |
| **Total** | **86** | **3,040,212** | **1,054,558** | **927,041** |

Largest single file: entry shell ≈471 KB raw / 133 KB gzip / 96 KB brotli,
under Vite's 500 KB warning threshold. `@google/genai` (≈289 KB raw / 58 KB
gzip) is a separate `vendor-genai` chunk fetched only when a Gemini call
needs it. There are no accepted chunk-size warnings. Re-measure and tighten
the JSON limits whenever a change meaningfully shrinks the build.

## Performance smoke check

`scripts/perf-smoke.mjs` measures the production build served by
`vite preview` (it starts preview on `:4173` when needed). It drives
`agent-browser` Chromium through the Chrome DevTools Protocol on a mobile
profile:

- viewport 390 × 844, DPR 3, mobile UA + touch emulation
- 4× CPU throttling
- cache disabled between runs
- one warmup navigation discarded, then 3 cold runs; medians are gated

```bash
npm run build
npm run perf:smoke
node scripts/perf-smoke.mjs --url http://localhost:4173/ --runs 3 --json
```

CI runs `npm run perf:smoke` in the `e2e` job after installing `agent-browser`
and building, so the same Chromium setup as the E2E suite is reused.

### Targets and baseline

| Metric           | Baseline (local, median) |     Target | Lighthouse "good" reference |
| ---------------- | -----------------------: | ---------: | --------------------------- |
| LCP              |                   236 ms | ≤ 2,500 ms | ≤ 2.5 s                     |
| TBT              |                     0 ms |   ≤ 200 ms | ≤ 200 ms                    |
| CLS              |                    0.000 |      ≤ 0.1 | ≤ 0.1                       |
| Mobile lab score |                      100 |       ≥ 90 | ≥ 90                        |

TBT is the sum of long tasks over 50 ms. CLS uses the standard session-window
algorithm (1 s gap, 5 s cap). The mobile lab score is a Lighthouse-style proxy
using Lighthouse mobile metric weights without Speed Index: FCP 15% + LCP 30% +
TBT 30% + CLS 25%, each scored piecewise-linearly between Lighthouse's "good"
and "poor" anchors (FCP 1.8 s/3.0 s, LCP 2.5 s/4.0 s, TBT 200/600 ms, CLS
0.1/0.25). Local preview timings are much faster than throttled production
networks; the CI gate is intentionally generous to catch regressions rather
than absolute field performance.

## Visual regression guard

UI changes are still checked at 320 px, 390 px, and 1440 px (no horizontal
overflow) by the E2E/format guidance in `AGENTS.md`; fonts and lazy chunks must
keep the existing Game Table layouts intact across these widths.
