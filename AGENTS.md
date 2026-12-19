# AGENTS.md

This file contains guidelines for agentic coding agents working on the QuestCraft repository.

## Build & Development Commands

```bash
# Start development server
npm run dev

# Production build
npm run build

# Preview production build (serves dist/; used by the e2e suite)
npm run preview

# Type check
npm run typecheck

# Lint / format
npm run lint
npm run format

# Unit + component tests (Vitest, jsdom)
npm test              # single run
npm run test:coverage

# E2E tests (agent-browser against a production build)
npm run build
npx vite preview --port 4173 &
npm run test:e2e      # drives http://localhost:4173
```

**Testing:** Vitest unit/component tests live in `tests/` (the count moves —
run `npm test`, don't trust a fixed number). On Node 25+ the built-in
experimental web storage shadows jsdom's `localStorage`; run tests with
`NODE_OPTIONS="--no-experimental-webstorage" npm test` locally (CI uses Node 22,
where this is not needed). The e2e suite in `e2e/e2e.mjs` drives the key flows
(library, static asset content-types, all shipped quest boards, full seeded
game flow/reload/resume, AI drawer, settings/i18n, docs, 390px phone flow,
360px overflow sweep, console/page error scan) via agent-browser against
`localhost:4173` and runs in CI as the `e2e` job in `.github/workflows/ci.yml`.
The suite needs a fresh production build and the preview server running first;
it exits non-zero on any failure.

**Gates & promotion:** `.github/workflows/ci.yml` runs on pushes to `dev` and
`main` plus PRs to `main`; its `verification-gate` job aggregates
`build` (typecheck/lint/test/build), `e2e`, and `security-audit`. Every push to
`dev` also triggers `.github/workflows/promote-to-main.yml`, which re-runs the
gates, then advances `main` via a `dev` → `main` PR with auto-merge.
The LogicIncZo org forbids `GITHUB_TOKEN` from creating pull requests, so the
workflow needs a `PROMOTE_TOKEN` repository secret (a PAT with `repo` scope)
to open the promotion PR automatically. Without it, the job stops with an
actionable error (main is protected, so the direct-push fallback cannot
satisfy required checks) and a maintainer opens the `dev` → `main` PR
manually. `main` must never be advanced outside this gated flow. Branch
protection on `main` enforces all four checks (no force-push/delete); PRs from
feature branches are the standard path — the four checks gate the merge.

**Deploy & release:** push to `main` auto-deploys to Vercel
(https://questcraft-srikanthlogics-projects.vercel.app, public — SSO
protection removed 2026-09-23; deploy runs `.github/workflows/deploy.yml`).
Releases: tag `vX.Y.Z` + `gh release create` with notes summarizing the
delta. Current: v1.0.0 (2026-09-23, stable), v1.0.1 (gateway resilience).
Verify a deploy end-to-end: `gatewayStatus` (chain health) + `testConnection`
(1-token live generation) against the prod URL.

## Tech Stack & Setup

- **Framework:** React 19.1.1 with TypeScript 5.8.2
- **Build Tool:** Vite 7.1.2
- **Path Alias:** `@/*` maps to root directory
- **Type Checking:** TypeScript compiler with ES2022 target
- **Styling:** The Game Table design system — `styles/tokens.css` (canonical tokens, mirrored in `design/tokens.json`), `styles/table.css`, and `styles/app.css`, imported after Tailwind utilities in `index.tsx`. Tailwind utilities remain available.

## Code Style Guidelines

### Imports

```typescript
// Type imports first
import type { QuestConfig, Player, GamePhase } from './types';

// React imports next
import React, { useState, useCallback, useEffect } from 'react';

// External dependencies
import { GoogleGenAI } from '@google/genai';

// Local imports (group by directory)
import { statsService } from './services/statsService';
import { getLocalizedString } from '../utils/localization';
```

- Use `import type {...}` for type-only imports
- Group imports: types → React → external → local
- Use relative paths for local imports (`./services/`, `../utils/`)

### Formatting

- **Indentation:** 4 spaces (no tabs)
- **Semicolons:** Not used consistently
- **Trailing commas:** Required on multiline arrays/objects
- **Line length:** Target ~100 characters, but flexibility is acceptable

```typescript
const Component: React.FC<Props> = ({ prop1, prop2, prop3 }) => {
    const [state, setState] = useState<Type>(defaultValue);

    return (
        <div className="flex flex-col space-y-4">
            {/* JSX content */}
        </div>
    );
};
```

### Types

- **All types centralized** in `types.ts` (179 lines of interfaces/enums)
- **Use `interface`** for object shapes and class types
- **Use `type`** for unions, primitives, and computed types
- **Always import types** with `import type {...}` syntax

```typescript
// ✅ Correct
interface Player {
    id: number;
    name: string;
    resources: Record<string, number>;
}

type GamePhase = 'SETUP' | 'TURN_START' | 'SCENARIO_CHOICE' | 'GAME_OVER';

// ✅ Type-only import
import type { Player, GamePhase } from './types';
```

### Naming Conventions

- **Components:** PascalCase (`GamePage`, `StatusBar`, `Header`)
- **Hooks:** camelCase with `use` prefix (`useTranslation`, `useGameState`)
- **Services:** camelCase with descriptive names (`settingsService`, `statsService`)
- **Constants:** UPPER_SNAKE_CASE (`APP_SETTINGS_STORAGE_KEY`, `STATS_UPDATED_EVENT`)
- **Event Names:** lowercase with descriptive purpose (`'statsupdated'`, `'settingsupdated'`)
- **Variables/Functions:** camelCase (`getCurrentPlayer`, `handleExitGame`)
- **Enums:** PascalCase with UPPER_SNAKE_CASE values (`BoardLocationType.PROPERTY`)

### Error Handling

**Critical patterns for localStorage/sessionStorage operations:**

```typescript
const saveToStorage = (key: string, data: any) => {
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
        console.error(`Failed to save ${key} to localStorage`, e);
        // Continue gracefully - don't crash the app
    }
};

const loadFromStorage = <T>(key: string, defaultValue: T): T => {
    try {
        const stored = localStorage.getItem(key);
        return stored ? JSON.parse(stored) : defaultValue;
    } catch (e) {
        console.error(`Failed to parse ${key} from localStorage`, e);
        return defaultValue; // Always provide fallback
    }
};
```

- **Always wrap** storage operations in try-catch
- **Provide meaningful error messages** with context
- **Return sensible defaults** when operations fail
- **Use custom error classes** for domain-specific errors (see `TokenLimitExceededError`)

### State Management Patterns

**React State:**

- Use `useState` for component-local state
- Use `useCallback` for event handlers to prevent unnecessary re-renders
- Use `useEffect` for side effects with proper cleanup

**Persistent State:**

```typescript
// Service pattern - singletons exported as objects
export const settingsService = {
    getSettings: (): AppSettings => {
        /* ... */
    },
    saveSettings: (settings: AppSettings): void => {
        /* ... */
    },
};

// Event-driven updates
const dispatchUpdateEvent = () => {
    window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
};
```

**Best Practices:**

- **Never store API keys** in localStorage - use sessionStorage or environment variables
- **Dispatch events** when service state changes (see `STATS_UPDATED_EVENT`, `SETTINGS_UPDATED_EVENT`)
- **Use TypeScript interfaces** for all state objects
- **Provide defaults** when loading from storage

### Localization

**Two-part localization system:**

```typescript
// For UI strings - use translation hook
const { t } = useTranslation();
const title = t('questCraftTitle'); // Looks up in locales/en.json

// For localized data - use utility function
const questName = getLocalizedString(config.name, language); // Fallbacks to 'en' if needed
```

**Key Points:**

- **Supported languages:** en, es, hi, ta (defined in types.ts:149)
- **Translation files:** JSON files in `locales/` directory
- **Fallback strategy:** Always fall back to English ('en') if current language lacks translation
- **Pluralization:** Not implemented - use separate keys if needed
- **Variable substitution:** Use `{placeholder}` syntax in translation strings

### React Component Patterns

```typescript
interface ComponentProps {
    requiredProp: string;
    optionalProp?: number;
    onAction: (data: SomeType) => void;
}

const Component: React.FC<ComponentProps> = ({ requiredProp, optionalProp, onAction }) => {
    const [localState, setLocalState] = useState<Type>(initialValue);

    const handleAction = useCallback((data: SomeType) => {
        // Handler logic
        onAction(data);
    }, [onAction]);

    useEffect(() => {
        // Side effect logic
        return () => {
            // Cleanup
        };
    }, [dependencies]);

    return (
        <div className="tailwind-classes">
            {/* JSX content */}
        </div>
    );
};
```

**Requirements:**

- Use `React.FC` type annotation for functional components
- Define props interfaces at the top of component files
- Use `useCallback` for event handlers passed to children
- Use `useEffect` with dependency arrays
- Provide proper TypeScript types for all props and state

## Project Structure

```
/
├── design/             # Design system reference (SPEC.md, DESIGN-LANGUAGE.md, tokens, prototype)
├── styles/             # Production styles: tokens.css, table.css, app.css
├── components/         # React UI components
│   ├── HomePage.tsx    # Library shelf, search, saved-session card, import
│   ├── SetupScreen.tsx # Table setup (mode, seats, names, brief)
│   ├── GamePage.tsx    # Game runtime; GameBoard/PlayerDashboard/ActionPanel render the table
│   ├── QuestMakerWizard.tsx # Brief -> Studio -> Playtest & share
│   ├── DocsPage.tsx / DocContent.tsx # Learn documentation
│   ├── SettingsScreen.tsx # AI & connection, Language, Quests, Data & privacy
│   ├── AiDrawer.tsx    # Single AI entry: chat, audit log, usage, model
│   ├── Icon.tsx        # Single-stroke SVG icon set
│   └── InfoDialog.tsx / ConfirmDialog.tsx / ImportQuestModal.tsx
├── services/           # Singleton services
│   ├── aiService.ts    # AI integration (Gemini, OpenAI, etc.)
│   ├── settingsService.ts # App settings management
│   ├── statsService.ts  # Usage statistics
│   └── i18n.ts        # Internationalization
├── utils/              # Utility functions and pure table helpers
│   ├── localization.ts # String localization helpers
│   ├── staticAssets.ts # SPA-fallback-safe fetchers for /quests + /docs assets
│   ├── questView.ts    # Quest normalization and view models
│   ├── table.ts        # Layout, tokens, formatting helpers
│   └── tableGame.ts    # Pure game rules/state helpers (create, move, scenario, save)
├── types.ts           # Central TypeScript type definitions (incl. Table types)
├── constants.tsx      # Quest paths, docs links, and shared constants
├── tests/             # Vitest unit/component tests
├── e2e/e2e.mjs        # agent-browser e2e suite (key flows)
├── public/            # Static assets served verbatim in production builds
│   ├── quests/        # Quest configuration JSON files (DEFAULT_QUEST_PATHS)
│   ├── docs/          # Documentation markdown shown on the Docs page
│   ├── locales/       # Translation JSON
│   └── prompts/       # AI prompt templates
├── App.tsx            # App shell, routing/hashes, top bar/bottom nav, dialogs, AI drawer
└── index.tsx          # Application entry point (imports Tailwind + design layers)
```

### Design System (The Game Table)

Authoritative behaviour lives in `design/SPEC.md` and the design language rules
in `design/DESIGN-LANGUAGE.md`. Keep changes consistent with them:

- **Palette roles:** felt is the room/canvas; paper is content and actions;
  brass is primary action, current turn, and focus; seal red is destructive
  only.
- **Type & icons:** sentence case everywhere, mono only for numbers, dice and
  small labels; no emoji in UI or docs; one icon stroke weight via
  `components/Icon.tsx`.
- **Tokens:** `styles/tokens.css` is canonical and must stay at parity with
  `design/tokens.json` (`tests/theme-tokens.test.ts` enforces it). Don't
  hardcode token values in components unless a rule explicitly calls for it.
- **Board layouts:** `chooseLayout` renders rings for 20/24/32-space quests and
  a track for 3/7; tests in `tests/board-layout.test.ts` cover the mapping.
- **Accessibility/responsive:** no horizontal overflow at 360px, reduced motion
  respected, desktop three-column table collapses to stacked board + card rail
  on phones, single AI entry is `AiDrawer`.

## Important Notes

### Testing

- Unit/component tests: Vitest + jsdom in `tests/` — run with `npm test`.
  Every PR must keep the suite green (`npm run typecheck && npm test`).
- Static-asset rule: anything the app fetches at runtime (`/quests/*.json`,
  `/docs/*.md`, `/locales/*`, `/prompts/*`) must live under `public/`. A
  repository-root copy will NOT be served by production builds (Vite SPA
  fallback returns index.html instead — the root cause of issues #59/#77).
  `tests/static-assets.test.ts` verifies every registered quest/doc file
  exists under `public/` and parses.
- E2E: `npm run test:e2e` (agent-browser + production preview). Run the build
  and `npx vite preview --port 4173` first. CI runs it in the `e2e` job.
- When adding a shipped quest, add its path to `DEFAULT_QUEST_PATHS` in
  `constants.tsx` AND place the JSON in `public/quests/`.

### Linting/Formatting

- ESLint (`npm run lint`) and Prettier (`npm run format`) are configured.
  `design/` is ignored by ESLint (reference prototype assets).
- Keep `npx tsc --noEmit` clean; CI enforces all three.
- Never introduce emoji in UI strings, locale files, or docs.

### Community Gateway Architecture (api/generate.ts, edge fn)

The free-tier community gateway is a resilience-first chain, not a static list.
Conventions any change must preserve:

- **Chain = quality order + outage insurance.** Entry 2 is deliberately
  non-NVIDIA (nex-n2.5-pro): every nemotron entry ultimately depends on NVIDIA
  capacity, and the 2026-09-23 full-chain outage proved the concentration.
  Adding a model: live-probe it first (1-token, `response_format: json_object`),
  record the probe date/result in the chain comment, add a capability entry in
  `services/modelCapabilityDetector.ts` (registry-integrity tests enforce this),
  and never ship an entry that was not verified live.
- **Health ledger** (`healthLedger`, per edge isolate): failures earn
  exponential cooldown (30s → 10m cap), success resets. `orderedChain()` skips
  cooling entries; when all are cooling it retries best-effort by earliest
  recovery. Tests must call `__resetGatewayHealth()` in beforeEach.
- **Soft-fail guard**: OpenRouter can return HTTP 200 with `{error: ...}` —
  the SDK does not throw. Non-stream bodies and the peeked first chunk are
  inspected for an error object and treated as failures.
- **Budgets**: SDK `maxRetries: 0` (our failover, not double latency), 8s
  headers timeout, 10s first-chunk race, 40s total chain deadline — a walk
  must end in a clean 500 before the edge runtime kills the function.
  Every handler consumes streams; `testConnection` must drain its stream.
- **`gatewayStatus` action**: free ops surface (providers + per-model chain
  state). It must answer with zero provider keys — it runs before
  `getCommunityClients()`. Probe prod with:
  `curl -X POST <prod>/api/generate -H 'content-type: application/json'
  -H "origin: <prod>" -d '{"action":"gatewayStatus"}'`.
- **Jev decision layer** (`jevEvaluate` action, issue #84): TypeSafe's System
  One decision model (`typesafe/jev-1.13`) via the OpenRouter Decisions API
  (`/api/alpha/decisions`) — same `OPENROUTER_API_KEY`, output tokens free.
  It is NOT a generation model: never add it to `COMMUNITY_MODELS` or use it
  for scenario/chat text. First consumer: `evaluateQuestIdea` pre-screens
  quest ideas (community tier only, best-effort — any failure must return
  null and never block creation).

### API Security

- **Never commit API keys** to the repository
- **Use environment variables** for development keys
- **Use sessionStorage** for user-provided API keys
- **Mask API keys in logs** using the `maskApiKey` utility function

### Logger Usage

- Import from `services/logger.ts`
- Respects `DEV_MODE` and `DEBUG_LEVEL` environment variables
- Use appropriate log levels: `logger.info()`, `logger.warn()`, `logger.error()`

### Event System

Services dispatch custom events for state changes:

- `STATS_UPDATED_EVENT` - When usage statistics change
- `SETTINGS_UPDATED_EVENT` - When app settings change
- `CONNECTIVITY_UPDATED_EVENT` - When AI connectivity status changes

### Performance Considerations

- React components use `useCallback` and `useMemo` where appropriate
- Event listeners are properly cleaned up in useEffect returns
- localStorage operations are minimized and cached when possible
