# QuestCraft: Architecture & Design

This document outlines the architectural decisions, design patterns, and core principles behind the QuestCraft application.

## 1. Core Philosophy

- **Configuration Over Code:** The entire game experience should be defined in a declarative JSON file (`quest.json`). This separates the game _content_ from the game _engine_, making it easy for non-developers to create quests.
- **AI-Powered Creation:** Radically simplify the content creation process by leveraging the power of generative AI models like Google's Gemini and those compatible with the OpenAI API. This lowers the barrier to entry for creating rich, educational games.
- **Zero-Setup & Serverless:** The application must run entirely in the browser and be hostable on any static file server. This ensures maximum portability and ease of use.

## 2. High-Level Architecture

QuestCraft is a **client-side Single-Page Application (SPA)** built with modern web technologies.

- **Framework:** **React 19** with **TypeScript**, built with **Vite**. React is bundled from npm; the `@google/genai` SDK is loaded on demand only when a Gemini provider is used. OpenAI-compatible API calls use the native `fetch` API.
- **Styling:** The interface is built on **The Game Table** design system: CSS custom properties in `styles/tokens.css`, shared table styles in `styles/table.css`, and app shell styles in `styles/app.css`, with Tailwind CSS available for utility classes. All three stylesheets are imported after Tailwind in `index.tsx`. Self-hosted latin WOFF2 faces live in `public/fonts/` and are declared in `styles/fonts.css`; no third-party font requests are made. Hindi and Tamil fall back to the system font stack.

### Configuration

The application is configured through two primary mechanisms:

- **Environment Variables:** Public build flags such as `MAKER_MODE_DISABLED`, `DEV_MODE`, `DEBUG_LEVEL`, and `TOKEN_LIMIT` are managed through Vite `.env` files. Provider API keys are never bundled into client code: browser sessions use keys pasted into Settings (sessionStorage) or the Community gateway, while shared server keys (`OPENROUTER_API_KEY`, `NVIDIA_API_KEY`) stay in the edge function's server environment.
- **`localStorage` / `sessionStorage`:** User-specific settings, such as the chosen AI provider and model, are stored in `localStorage` via the `settingsService`. User-provided API keys are kept in `sessionStorage` for the current tab only.

### Data Flow

The application follows a simple, unidirectional data flow:

**Creation Flow:**
`User Idea` -> `QuestMakerWizard.tsx` -> `aiService.ts` -> **Generative AI API (Gemini, OpenRouter, etc.)** -> `quest.json` (as state)

**Gameplay Flow:**
`quest.json` (loaded into `App.tsx`) -> `SetupScreen.tsx` -> `GamePage.tsx` -> pure helpers in `utils/tableGame.ts` / `utils/table.ts` -> `gameStateService.ts` -> `localStorage`

## 3. Key Components & Services

- **`App.tsx`**: The root component that acts as the application's **main router and layout manager**. It controls which screen (`home`, `setup`, `game`, `maker`, `docs`, `settings`) is displayed, mirrors `home` / `docs` / `maker` / `settings` in the URL hash, and persists custom quests, the last visited page, and global UI elements such as the top bar, mobile bottom navigation, AI drawer, info dialogs, confirm dialogs, and toasts.

- **`GamePage.tsx`**: Manages the lifecycle of an active game: rolling dice, moving tokens, resolving scenario cards, AI seat turns, bankruptcy and game over. Game rules live in pure helpers (`utils/tableGame.ts`, `utils/table.ts`, `utils/questView.ts`) while the React components (`GameBoard.tsx`, `PlayerDashboard.tsx`, `ActionPanel.tsx`) render the table. It persists progress through `gameStateService` and switches from a three-column desktop table to stacked tiles and a card rail on phones and tablets.

- **`services/aiService.ts`**: This service is the central hub for all AI interactions. It is responsible for:
    - Reading the user's provider settings (Gemini, OpenRouter, etc.) from `settingsService`.
    - Selecting the correct API implementation (the native `@google/genai` SDK for Gemini, loaded via dynamic `import()` on first Gemini use, or a `fetch`-based client for OpenAI-compatible APIs).
    - Preparing the prompts and request bodies appropriate for the selected provider.
    - Normalizing the response from different APIs into a consistent format for the application.
    - Implementing robust retry logic with exponential backoff to handle rate limits and transient network errors.
    - Integrating with the `auditLogService` to log every request and response.
    - **Grounding in Reality:** This feature is now provider-agnostic. The service checks if the quest is "grounded" and selects the appropriate prompt.
        - For **Gemini**, it uses a prompt that invokes the **built-in Google Search tool**.
        - For **OpenAI-compatible providers (like OpenRouter)**, it sends a prompt instructing the model to use its **own web search capabilities**. This relies on the user having selected a search-enabled model (e.g., `perplexity/llama-3-sonar-large-32k-online`) in the settings.

- **`services/gameStateService.ts`**: A dedicated service for persisting the active game state to `localStorage`. This allows players to refresh the page or navigate away and resume their game exactly where they left off. It handles saving, loading, and clearing the game state.

- **`services/i18n.ts`**: Manages internationalization for the application. It loads translation files (`.json`) for different languages and provides a `useTranslation` hook for components to access localized strings.

- **`services/settingsService.ts`**: A service to manage application settings, primarily the user's selected AI provider and model. Provider settings use `localStorage`; user-provided API keys use session storage for the current tab only.

- **`services/auditLogService.ts`**: A simple service that handles reading from and writing to `localStorage`. It provides a centralized way to manage the AI interaction logs, including adding new entries and clearing the log.

- **`prompts/`**: This directory contains plain text files for all the major prompts sent to the AI providers.
    - **Why?** Externalizing prompts from the code allows developers to easily customize and tune the AI's behavior, tone, and instructions without needing to modify the application's logic. This is a key part of making the engine adaptable.
    - The `aiService` loads these files at runtime and injects dynamic values (like quest themes or location names) before sending them to the API.
    - Separate files exist for different providers and features (e.g., `...-grounded-openai.txt`) to account for differences in how APIs handle instructions and tool use.

- **`components/`**: The directory contains all the React components.
    - **Screens**: `HomePage.tsx` (quest shelf and saved session), `SetupScreen.tsx` (players and brief), `GamePage.tsx`, `QuestMakerWizard.tsx` (Brief, Studio, Playtest & share), `DocsPage.tsx` (with `DocContent.tsx`), and `SettingsScreen.tsx` (AI connection, language, quests, data & privacy).
    - **Game Components**: `GameBoard.tsx`, `PlayerDashboard.tsx`, and `ActionPanel.tsx` are the core UI elements within `GamePage.tsx`.
    - **Overlays**: `AiDrawer.tsx` is the single AI entry point (chat, audit log, usage, model), while `InfoDialog.tsx`, `ConfirmDialog.tsx`, and `ImportQuestModal.tsx` handle rules/about, destructive confirmations, and quest imports.
    - **Shared**: `Icon.tsx` provides the single-stroke icon set, and `utils/table.ts` / `utils/questView.ts` / `utils/tableGame.ts` hold layout, view-model, and game rules helpers.

## 4. State Management & Persistence

The application uses a mix of local component state (via `React.useState`) and `localStorage` for persistence.

- **Component State:** UI state (like open menus or form inputs) and active game state are managed within their respective components (`App.tsx`, `GamePage.tsx`).
- **State Persistence:** To ensure a seamless user experience, key data is saved to the browser's `localStorage`:
    - **Game State:** The `gameStateService` saves the entire state of an active game (players, positions, resources, current phase) to `localStorage`. This allows for game resumption.
    - **Quest & App State:** The `App.tsx` component saves custom quests and the last visited page. A saved game is offered on the home screen as a resume card instead of auto-resuming into a match.
    - **Settings & Logs:** Services like `settingsService` and `auditLogService` use `localStorage` to persist user settings and AI interaction logs across sessions.

## 5. Performance & Build Budgets

- **Lazy routes and overlays:** `GamePage`, `QuestMakerWizard`, `DocsPage`, and `SettingsScreen` are `React.lazy` chunks; `AiDrawer` is lazy and only mounted when opened. The AI service module is dynamically imported for connectivity checks, and the `@google/genai` SDK chunk loads only when a Gemini request runs.
- **Vendor splitting:** `vite.config.ts` `manualChunks` keeps React, zod, showdown, DOMPurify, and `@google/genai` in separate cacheable chunks so none pushes the entry shell past Vite's 500 KB warning threshold.
- **Self-hosted fonts:** latin WOFF2 files in `public/fonts/` with `font-display: swap` and preloads for the critical body/display faces; no Google Fonts stylesheet or cross-origin font connections.
- **Budgets and smoke checks:** `npm run budget` checks raw/gzip/brotli asset budgets from `scripts/performance-budgets.json` and runs in CI after the build. `npm run perf:smoke` measures LCP, TBT, CLS, and a Lighthouse-style mobile lab score on a throttled 390×844 profile via `agent-browser`/CDP and runs in CI's E2E job. Baselines, targets, and thresholds are documented in `PERFORMANCE.md` at the repository root.

## 6. Debugging & Logging

QuestCraft includes a built-in debugging and logging system controlled by environment variables. This is particularly useful for developers who want to trace the application's flow, inspect AI API calls, or diagnose issues.

### Enabling Developer Mode

To activate the logging system, you must set the `DEV_MODE` environment variable to `true` in your `.env` file.

```
# .env file
DEV_MODE="true"
```

When `DEV_MODE` is disabled or not set, the application will only log critical warnings and errors to the console to maintain a clean experience for regular users.

### Setting the Log Level

When `DEV_MODE` is enabled, you can control the verbosity of the logs using the `DEBUG_LEVEL` environment variable.

```
# .env file
DEV_MODE="true"
DEBUG_LEVEL="FINEST"
```

The available log levels are, in order of increasing verbosity:

- **`ERROR`**: Logs only critical errors that have been caught.
- **`WARN`**: Logs warnings for non-critical issues or potential problems. (Default level in non-DEV_MODE).
- **`INFO`**: (Default level in `DEV_MODE`) Logs major application events, such as page navigation, game state changes, and the start of AI operations.
- **`DEBUG`**: Logs more detailed information useful for debugging, such as the data being saved to `localStorage` or the specific parameters for an AI call.
- **`FINEST`**: Logs highly detailed, verbose information, including the full request and response bodies for all AI API calls. This is extremely useful for prompt engineering and debugging complex AI interactions.
- **`OFF`**: Disables all logging.
