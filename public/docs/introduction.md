# Welcome to QuestCraft!

QuestCraft is an interactive board game engine powered by generative AI. It transforms educational topics, training materials, or any creative idea into a playable, Monopoly-style board game that runs entirely in your browser. Our goal is to make learning and content creation more engaging and hands-on through the power of play and generative AI.

The application is structured into logical pages for a seamless user experience, including a home screen, a game area, a dedicated Quest Maker, and settings. It features a fully responsive design that adapts to desktop and mobile devices, with the board and action cards stacking vertically and bottom navigation on smaller screens. Best of all, your game progress is automatically saved to your browser, so you can leave and come back to your quest at any time.

## The Problem We Solve

Traditional learning methods often fall short when teaching complex, decision-driven skills.

- **Static Content:** Slideshows and documents are passive and can't simulate real-world consequences.
- **High Barrier to Entry:** Creating interactive tutorials usually requires custom code, backend servers, and significant development time.
- **Lack of Engagement:** Learners can quickly become disengaged with non-interactive content.

QuestCraft tackles these challenges by providing a zero-setup, highly engaging platform for scenario-based learning.

## Key Features

- **Zero-Friction Start:** Jump right in with the **QuestCraft Community Tier**. It's a free, built-in AI provider that works out of the box with no API key required, powered by leading open-source models.
- **Create with AI:** Use the Quest Maker wizard to generate entire, playable board games from a simple text description of your idea.
- **Generate Dynamic Scenarios:** Use Google Search grounding (with Gemini) or search-enabled models (via OpenRouter) to create challenges based on real-world, up-to-the-minute events.
- **Play and Customize:** Load pre-made quests, play your AI-generated creations, or load any custom `quest.json` file from a URL or by pasting its content.
- **Run Anywhere:** The app is completely serverless and runs in your browser. No backend, no databases, no complex setup.
- **Stay in Control:** Your game state is saved locally, and an AI Audit Log provides full transparency into all AI interactions.
- **Multi-language Support:** Generate and play quests in multiple languages, including English, Spanish, Hindi, and Tamil.

## Getting Started & Configuration

QuestCraft is designed for ease of use. By default, it uses the **QuestCraft Community Tier**, which requires no setup.

### Build-time and Server Configuration

Provider keys are never compiled into the browser bundle. Public build flags live in `.env.example` (for example `MAKER_MODE_DISABLED`, `TOKEN_LIMIT`, `DEV_MODE`, `DEBUG_LEVEL`). Shared gateway secrets (`OPENROUTER_API_KEY`, `NVIDIA_API_KEY`), extra CORS origins (`ALLOWED_ORIGINS`), and beta abuse controls (`RATE_LIMIT_PER_MINUTE`, `REQUIRE_ALLOWED_ORIGIN`) belong in the server-side Vercel project environment for `/api/generate`.

### Bring Your Own Key

To use your own private models, open **Settings → AI connection**, choose a provider, and paste a key. Session keys are kept in this tab's `sessionStorage` only and are never written to `localStorage`. You can also paste a custom OpenAI-compatible base URL and model.

### AI Provider Setup

By default, the app uses the **QuestCraft Community Tier**. If you have entered your own API key, you can select a different AI service from the **Settings** menu. For detailed instructions, please see the [Quest Maker Guide](./maker-guide).
