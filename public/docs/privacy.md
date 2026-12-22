# Privacy & Data Safety

At QuestCraft, we are deeply committed to your privacy and the security of your data. This page explains what data the application handles, where it's stored, and how you can control it.

## Client-Side Architecture

The most important thing to understand about QuestCraft is that it is primarily a **client-side application**. This means:

- **No Servers for Core Gameplay:** We do not operate any backend servers to run the game or store your data when you use your own API key. The application runs directly in your web browser.
- **No Analytics or Tracking:** We do not run analytics, ad trackers, or third-party monitoring scripts. What happens in your browser stays in your browser.

## QuestCraft Community Gateway

To provide a zero-setup experience, QuestCraft offers a "Community Gateway" AI provider. This is the only time the application communicates with a backend service operated by us.

- **What it is:** The Community Gateway is a backend service that acts as a **stateless proxy**. Its only job is to receive your AI request, securely add a shared API key, and forward it to our third-party AI providers ([OpenRouter](https://openrouter.ai) and NVIDIA NIM).
- **Data Handling:** When you use the Community Tier, your prompts (e.g., game ideas, chat messages, scenario generation requests) are sent to our backend.
- **Our Privacy Promise:** Our backend does **not log, store, or monitor** the content of your prompts or the AI's responses. The data passes through our service and is not retained in any way. Short-lived request timing is kept in server memory only for rate limiting.
- **Operational metadata:** To keep the service healthy, we record metadata-only logs for each Community Gateway request: a random request ID, action name, model/provider, attempt/fallback counts, HTTP status, duration, error class, token counts when reported by the provider, and the deployment release. These logs never contain prompt text, AI responses, or API keys. We may also receive metadata-only crash reports from the browser (error name, scrubbed error message/stack, route, release, and context) via our first-party `/api/telemetry` endpoint; we do not use analytics or ad trackers.
- For details on how OpenRouter and NVIDIA handle the data they receive, please refer to their respective privacy policies.
- **For Maximum Privacy:** If you prefer that your data is never sent through our backend, you can switch to any other provider in the **Settings** menu and provide your own personal API key. When you use your own key, all AI requests are sent **directly from your browser to the AI provider** (e.g., Google, OpenAI), completely bypassing our Community Gateway.

## Data Stored in Your Browser

To provide a seamless experience, QuestCraft uses your browser's `localStorage` (large records are mirrored to IndexedDB) and `sessionStorage`. These are standard web features that store data on your own computer. Here is a complete list of what we store:

1.  **Application Settings (`questcraft-app-settings`):**
    - **What it is:** Your selected AI provider, model name, base URL, and preferred language. Your API key is **not** stored here.
    - **How it's used:** This configures the AI service and sets the display language for the application.

2.  **Game State (`questcraft-game-state`):**
    - **What it is:** A complete snapshot of your current game in progress, including the quest configuration, player data, positions, resources, and the current game phase.
    - **How it's used:** This allows you to close or refresh your browser and seamlessly resume your game exactly where you left off.

3.  **Custom Quests (`questcraft-custom-quests`):**
    - **What it is:** The full JSON configuration for any quests you create with the Quest Maker or load manually.
    - **How it's used:** This allows you to save your creations and play them later without needing to generate them again or paste the JSON every time.

4.  **AI Audit Log (`questcraft-ai-audit-log`):**
    - **What it is:** A log of recent requests sent to the AI provider, including prompts, responses, and errors.
    - **How it's used:** This provides transparency and helps you debug the AI's behavior.

5.  **Usage Statistics (`questcraft-usage-stats`):**
    - **What it is:** An aggregated count of token usage, estimated cost, and time played.
    - **How it's used:** This helps you keep track of your API usage.

6.  **Session API Key (`questcraft-session-api-key`, sessionStorage):**
    - **What it is:** A provider key you explicitly paste into **Settings → AI connection**.
    - **How it's used:** It stays in this browser tab only and is cleared when the tab or browser closes. It is never written to `localStorage`.

7.  **Builder & UI Preferences (`questcraft-current-page`, `questcraft-ai-connectivity-status`):**
    - **What it is:** The last screen you visited and whether the last AI connection probe succeeded.
    - **How it's used:** Restores your place after refresh and colors the AI status chip.

8.  **Pre-generated Scenario Cache (`questcraft-pregen-*`):**
    - **What it is:** Scenarios generated for a quest so they can be reused without another AI call.
    - **How it's used:** Keeps turns fast and lets offline play use existing stories.

## How to Control Your Data

You have complete control over the data stored in your browser.

- **Viewing & Clearing Logs:** You can view the AI Audit Log from the **Settings** menu and clear all logs from there.
- **Deleting Custom Quests:** You can manage and delete your saved custom quests from **Settings → Quests** or the library.
- **Backup & restore:** **Settings → Data & privacy → Backup & restore** lets you download a versioned JSON backup of settings, custom quests, saved games, finished history, stats, and preferences, then restore it on this or another device. AI audit logs (which contain prompts and responses) are excluded unless you opt in. Session API keys are never exported or imported. Restoring validates the file before changing anything, lets you choose merge or replace with confirmation, reports restored and skipped counts, and rolls back if browser storage is full or unavailable.
- **Complete Reset:** The **Reset data** button in **Settings → Data & privacy** clears all `questcraft-*` entries from `localStorage`, `sessionStorage`, and the IndexedDB mirror, returning the app to its default state.

Your privacy is paramount. By offering both a convenient Community Gateway and a direct-to-provider API key option, we aim to give you both a powerful tool and complete control over your information.
