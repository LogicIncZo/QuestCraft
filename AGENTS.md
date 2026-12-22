# AGENTS.md

QuestCraft is a React 19 + Vite 7 + TypeScript SPA with a Vercel edge function at
`api/generate.ts`. Production UI follows The Game Table design system.

## Commands and verification

```bash
npm run dev
npm run typecheck
npm run lint
npm run format:check
NODE_OPTIONS="--no-experimental-webstorage" npm test   # needed on Node 25+; CI uses Node 22/24
NODE_OPTIONS="--no-experimental-webstorage" npx vitest run tests/api/generate.test.ts  # focused file
npm run build
npm run budget     # raw/gzip/brotli asset budgets (scripts/performance-budgets.json)
npm run perf:smoke # mobile lab performance smoke via agent-browser/CDP (scripts/perf-smoke.mjs)
npm run test:e2e   # requires fresh build, preview on :4173, and agent-browser on PATH
```

- Use the gate runner for tracked work: `node scripts/loop.mjs verify <issue>` runs
  typecheck -> lint -> Vitest -> build -> budget, appends `loop/evidence.jsonl`, and marks the
  issue `done` on green. `node scripts/loop.mjs verify --e2e` adds the production
  preview + `e2e/e2e.mjs` + `perf:smoke`. `npm run verify` and `npm run verify:e2e` are aliases.
- On Node 25+ plain `npm test` can fail because built-in webstorage shadows jsdom's
  `localStorage`; `scripts/loop.mjs` injects the flag above.
- `tests/setup.ts` stubs global `fetch`: `/locales/*` returns `{}` and all other URLs
  throw. Override `fetch` in tests that load quests, docs, or `/api/generate`, and
  restore globals afterward. Default Vitest env is jsdom; Node-only tests import
  `// @vitest-environment node` (e.g. `tests/build-config.test.ts`).
- E2E asserts English UI copy and stable hooks (`#rollBtn`,
  `button[data-quest="..."]`, `[data-action="..."]`). If you change those contracts,
  update `e2e/e2e.mjs`; UI changes require `verify --e2e`.
- `npm run test:prompts` / `test:prompts:all` are legacy and broken (`services/promptTester.js`
  is absent and `test:prompts:all` recurses); do not use them for verification.
- `npm run format:check` currently fails on many pre-existing files; format only files
  you touch (`.prettierrc`: 4 spaces, single quotes, print width 100, es5 trailing commas).

## Loop workflow

- `LOOP.md` is the issue-loop contract; `loop/state.json` tracks issues and
  `loop/evidence.jsonl` is append-only gate evidence.
- One tracked issue per loop and commit: failing test first, smallest coherent fix,
  `node scripts/loop.mjs verify <issue>`, then commit fix + tests + loop state/evidence.
  Never mark an issue `done` without a green matching evidence entry. Blocked issues
  need a reason plus a deterministic contract test. Run `verify --e2e` for UI batches.

## Architecture

- `index.tsx` -> `App.tsx`: app shell, hash routes (`#` library/home, `#/docs`,
  `#/maker`, `#/settings`), lazy `GamePage`/`QuestMakerWizard`/`DocsPage`, dialogs,
  toasts, AI drawer, page persistence, and save-and-exit confirmation.
- `components/GamePage.tsx` owns the live game loop, timers, animations, and draft
  commits; pure rules, card resolution, and save mapping live in `utils/tableGame.ts`.
  Change game rules there and cover them in `tests/table-game.test.ts`; component
  flows in `tests/game-*.test.tsx`.
- `GamePage` composes `GameBoard`, `PlayerDashboard`, and `ActionPanel`; layout, labels,
  and visual helpers live in `utils/table.ts`. Board layouts are rings for 20/24/32
  spaces and a track for 3/7 (`tests/board-layout.test.ts`).
- Quest JSON is normalized/validated by `normalizeQuestConfig` in `utils/questView.ts`.
  Shared types live in `types.ts`; `@/*` resolves to the repository root.
- Runtime-fetched assets (`/quests`, `/docs`, `/locales`, `/prompts`) MUST live in
  `public/`. Vercel rewrites non-API paths to `index.html`, and
  `utils/staticAssets.ts` rejects HTML SPA fallbacks.
    - Shipped shelf quests: add JSON under `public/quests/` and its path to
      `DEFAULT_QUEST_PATHS` in `constants.tsx`. `validation-quest.json` is a fixture
      intentionally excluded from the shelf.
    - Docs: add an entry to `DOC_LINKS` (`constants.tsx`) and `public/docs/{id}.md`.
    - Prompt templates: client code fetches them from `public/prompts/`. The community
      edge gateway embeds its prompt strings in `api/generate.ts` (`promptTemplates`) for
      the edge runtime; `shared/prompts.ts` owns `PROMPT_TEMPLATE_NAMES` and
      `tests/sharedContracts.test.ts` checks each declared name exists under
      `public/prompts/`. Keep the embedded template, shared name list, and public file in
      sync when editing gateway prompts.
    - `tests/static-assets.test.ts` enforces these invariants.
- Storage: prefer `services/storageService.ts` helpers (`safeGetItem/safeSetItem`,
  versioned helpers) for new code; older services still use raw `localStorage` in
  places, so don't assume complete migration. Game state is versioned in
  `services/gameStateService.ts`. Settings migrations live in
  `services/settingsService.ts`; append migrations and bump `SETTINGS_VERSION`.
- Security and logging: never log or commit API keys; user-provided keys live only in
  sessionStorage (`settingsService.getSessionApiKey/saveSessionApiKey`). Client build
  config uses `process.env.*` identifiers replaced by `buildDefines()` in
  `vite.config.ts` (not `import.meta.env`): add new public flags there (and cover them
  in `tests/build-config.test.ts`), and never define a provider key in client code.
  Sanitize rendered markdown/HTML with `utils/sanitizeHtml.ts` (DOMPurify).
  `services/logger.ts` gates console output on `DEV_MODE`/`DEBUG_LEVEL` and reports
  `logger.error` calls in production via `services/clientErrorReporter.ts`.
  `shared/observability.ts` owns metadata-only structured logs; never log prompt or
  response content. Triage schemas, alerts, and runbook are in `OPERATIONS.md`.

## Design and localization

- Follow `design/DESIGN-LANGUAGE.md` and `design/SPEC.md`; `design/` is reference and
  prototype material. Production styles are imported in `index.tsx` as
  `styles/index.css` (Tailwind), `styles/tokens.css`, `styles/table.css`,
  `styles/app.css`. `styles/tokens.css` must stay at parity with `design/tokens.json`
  (`tests/theme-tokens.test.ts`).
- Palette roles: felt is the room/canvas, paper is content/actions, brass is primary
  action/current turn/focus, seal red is destructive only. Use sentence case, mono only
  for numbers/dice/small labels, and no emoji in UI, locales, or docs. Use the single
  icon set in `components/Icon.tsx` and the single AI entry `components/AiDrawer.tsx`.
  Keep no horizontal overflow at 360px and respect reduced motion.
- UI strings: `const { t } = useTranslation()` with keys in
  `public/locales/{en,es,hi,ta}.json`; quest data strings use
  `getLocalizedString(value, language)`. Add new keys to all four locale files;
  `tests/localization.test.tsx` enforces key parity and translated values.
  `services/i18n.ts` imports `public/locales/en.json` synchronously as fallback, so
  tests stubbing `/locales/` still render English. Placeholders use `{name}` syntax.
- Supported languages are `en`, `es`, `hi`, `ta`; the selector is `#language-selector`
  in Settings. Localize new or changed UI strings rather than leaving English defaults.

## AI and API contract

- `shared/actions.ts` is the single API contract (`API_ACTIONS`, zod
  `actionPayloadSchemas`, `apiRequestBody`); `shared/prompts.ts` owns prompt template
  names and placeholder filling. Both `services/aiService.ts` and `api/generate.ts`
  must use these. `tests/sharedContracts.test.ts` enforces action/schema parity and
  prompt files.
- `api/generate.ts` is a Vercel edge function (`runtime: 'edge'`). Vite dev/preview
  does NOT serve `/api/generate`; community-tier calls need a Vercel environment or
  test mocks. The handler validates payloads with zod before dispatch and enforces an
  origin allowlist (same-origin plus `DEFAULT_ALLOWED_ORIGINS` / `ALLOWED_ORIGINS`;
  requests without `Origin` are allowed unless `REQUIRE_ALLOWED_ORIGIN=true`).
- Provider routing in `services/aiService.ts`: `community` -> `/api/generate`;
  `gemini` -> `@google/genai`; `openai`, `openrouter`, `groq`, `together`, and
  `custom` -> direct OpenAI-compatible `${baseUrl}/chat/completions`. OpenAI-compatible
  scenario JSON requests pair a system prompt with a user turn via
  `openAIJsonMessages()`; custom chat supports SSE streaming and non-stream JSON
  responses, records usage, and surfaces provider error details. `testConnection`
  reports reasoning-only responses.
- Community gateway (`api/generate.ts`): `COMMUNITY_MODELS` order is outage insurance
  (entry 2 is deliberately non-NVIDIA; do not reorder without evidence). Adding a model
  requires a live 1-token `response_format: json_object` probe, a dated result in the
  chain comment, and a matching capability entry in
  `services/modelCapabilityDetector.ts` (registry-integrity tests enforce this).
- Preserve gateway resilience invariants: per-isolate `healthLedger` cooldown
  30s -> 10m (tests call `__resetGatewayHealth()` in `beforeEach`); `orderedChain()`
  skips cooling entries and falls back to earliest recovery. OpenRouter HTTP-200
  `{error: ...}` soft-fails are failures for both non-stream bodies and the peeked
  first stream chunk. SDK `maxRetries: 0`, 8s headers timeout, 10s first-chunk race,
  and 40s chain deadline must end in a clean 500; every handler consumes/drains its
  stream (including `testConnection`).
- In-memory gateway state (health ledger, metrics, rate buckets) persists across tests
  in one process: reset with `__resetGatewayHealth()`, `__resetGatewayMetrics()`,
  `__resetRateLimiter()`, and `__resetTelemetryRateLimiter()` in `beforeEach`.
- `api/generate.ts` emits structured JSON log lines (`gateway_request`,
  `gateway_model_failure`, `gateway_handler_error`) and an `X-Request-Id` header; keep
  new logs metadata-only via `shared/observability.ts`. `api/telemetry.ts` is the
  separate edge endpoint for browser `client_error` reports (strict metadata schema,
  same-origin, rate-limited); never add prompt/response fields to it.
- `gatewayStatus` must answer with zero provider keys configured (it runs before
  client construction). With `OPS_TOKEN` set it requires `Authorization: Bearer` or
  `X-Ops-Token`; response includes per-isolate `metrics`, `allModelsCooling`, `release`.
  `jevEvaluate` is TypeSafe `jev-1.13` via the OpenRouter Decisions API (same
  `OPENROUTER_API_KEY`, free output tokens): it is a decision layer only, never add it
  to `COMMUNITY_MODELS` or use it for scenario/chat text. `evaluateQuestIdea` is
  community-tier, best-effort, and must return null on failure.

## Branch, CI, and deploy

- Feature work lands on `dev`; `main` only advances through the promotion flow.
  Never direct-push `main`. Pushes to `dev` run `.github/workflows/ci.yml` and trigger
  `.github/workflows/promote-to-main.yml`, which re-runs gates and opens/merges a
  `dev` -> `main` PR. It needs Actions PR permission or a `PROMOTE_TOKEN` secret; if it
  cannot create the PR it falls back to a gated direct push only when `main` is
  unprotected. Otherwise enable Actions PR creation, set `PROMOTE_TOKEN`, or open the
  `dev` -> `main` PR manually.
- The aggregate required check is `CI / verification-gate`; `security-audit` is
  advisory in CI (`npm audit ... || warning`). `build` runs on Node 22, `e2e` on Node 24.
- Pushing to `main` auto-deploys via `.github/workflows/deploy.yml` to
  `https://questcraft-srikanthlogics-projects.vercel.app`, then smoke-checks
  `gatewayStatus` and `testConnection` with `scripts/smoke-production.mjs` (5 retries,
  optional `OPS_TOKEN` GitHub secret). Reproduce locally with
  `PRODUCTION_URL=... OPS_TOKEN=... npm run smoke:production`. Releases are tags
  `vX.Y.Z` created with `gh release create`.
