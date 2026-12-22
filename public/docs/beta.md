# Private Beta Guide

Welcome to the QuestCraft private beta. This page explains what is ready, what is
still limited, and how to get help.

## What to try first

1. Pick a shipped quest from the Play shelf, choose seats, and finish a full turn or two.
2. Leave mid-game, reload, and resume from the saved-session card on the library.
3. Try **Create a quest** (Quest Maker) or **Import a quest file** from the library.
4. Switch the interface language in **Settings → Language** and check your language
   on the library, setup, and game screens.
5. Open the AI drawer from the top bar to see usage, audit log, and the active model.

## How AI works in the beta

- The default **Community** tier uses a shared gateway with a short per-IP rate limit.
  If you hit the limit, wait a minute and try again.
- You can paste your own provider key in **Settings → AI connection**. The key stays in
  sessionStorage for this tab and is cleared when the tab closes.
- When the AI cannot be reached, the table falls back to pre-written or locally
  generated stories so a turn is never blocked.
- AI output can be inaccurate or off-topic. Treat scenarios as prompts for discussion,
  not as authoritative facts. Do not paste sensitive personal information into prompts.

## Data and privacy

QuestCraft keeps quests, settings, stats, audit logs, and saved games in this browser's
localStorage. There are no accounts and no cloud sync in the beta, so clearing browser
data or using another device starts fresh unless you move your data yourself. Use
**Settings → Data & privacy → Backup & restore** to download a versioned JSON backup
(session API keys are never included; AI audit logs are opt-in) and restore it on another
device with merge or replace. Use **Settings → Data & privacy → Reset data**
to clear everything on this device.

See the **Privacy & Data Safety** page for the full storage list.

## Known limitations in the beta

- No accounts, cloud sync, or real-time multiplayer yet; hot-seat players share one device.
- Core help docs (introduction, beta guide, privacy, quest schema, Quest Maker guide,
  and facilitator guide) are translated into Spanish, Hindi, and Tamil. Technical
  architecture and model-evals pages stay in English, with automatic English fallback
  whenever a translation is missing.
- First-run onboarding introduces the table, language, and AI provider; replay it from
  Settings → Data & privacy.
- Analytics and crash reporting are not enabled; please report bugs through the GitHub
  issues link in the repository README.
- Quest Maker output and imported quests should be reviewed before sharing with learners.
- Community gateway limits are best-effort per server instance; heavy or automated use
  may be throttled.

## Feedback and support

Report bugs or request features at the repository's GitHub issues page. Include the
quest name, what you expected, what happened, and your browser/device. For privacy or
safety concerns, avoid posting personal data in a public issue.
