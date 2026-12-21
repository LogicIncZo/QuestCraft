# Facilitator Guide

This guide helps teachers, workshop hosts, librarians, and self-guided learners run a QuestCraft session with confidence. A table usually takes 20–40 minutes, including setup and debrief.

## Before the session

1.  **Pick the quest.** Open **Play** and use the shelf filters to choose a topic, age range, and session length. Preview a quest to read its description, resources, rules summary, learning objectives, and debrief prompts.
2.  **Read the learning goals.** If the quest includes learning objectives (in its metadata), write one on the board so the group knows what they are practicing. Quests without custom objectives still work—use the category-based prompts shown in the recap.
3.  **Decide on devices.** QuestCraft runs on one shared screen or on individual devices. For a shared screen, rotate who clicks the dice and choices. For individual devices, players can each keep their own table.
4.  **Test the room setup.** Check volume, projector contrast, and charging. If you plan to use QuestCraft Community online, confirm the network once before learners arrive.

## Session setup

- **Players:** Choose 2–4 players (up to 8 in custom quests) and enter readable names. For younger groups, pair learners into teams.
- **Language:** Set the interface language in **Settings** before the table starts so every learner can read the cards in English, Spanish, Hindi, or Tamil.
- **AI connection:** The **QuestCraft Community** tier works without an API key when the network is available. A personal provider key is optional and stays in the browser tab only.
- **Accessibility:** QuestCraft supports keyboard navigation, visible focus, reduced-motion preferences, and 320px mobile layouts. Zoom the browser to 125–150% for shared classrooms. Read card text aloud for learners who need it, and let players choose whether to roll or have a facilitator click.

## Turn pacing

A steady rhythm keeps a table moving:

1.  **Roll and move.** Read the landed space aloud.
2.  **Read the card.** Pause for 10–15 seconds so players can weigh the two choices.
3.  **Take a vote or let the active player choose.** Ask for a quick reason before revealing the outcome.
4.  **Read the outcome and resource changes.** Highlight the trade-off rather than only the score.
5.  **Move on.** Keep turns short; the recap at the end holds the deeper reflection.

For a 45-minute class, plan roughly 25 minutes of play, 5 minutes for the final turns, and 15 minutes for the debrief. Stop after a fixed number of rounds if time runs short—learning continues in the debrief.

## AI-offline fallback

QuestCraft is designed to keep working when AI is unavailable:

- If dynamic scenario generation fails, QuestCraft uses a safe offline story for the space so the turn can continue.
- Pre-generated scenarios shipped with the quest never need a network connection.
- If the app says it is offline, keep playing with the fallback stories, or pause and note the spaces where a custom story was skipped.
- When the network returns, simply continue the table; nothing needs to be reinstalled.

## Debrief facilitation

The game-over screen opens with a **Learning recap**: winner, turns played, decision timeline, biggest gains and drops, and discussion prompts. Quest-specific debrief prompts appear when the quest provides them; otherwise QuestCraft offers category-based prompts.

Use these steps for an 8–15 minute debrief:

1.  **Ask the active player to retell one decision.** What did they weigh, and what did they expect?
2.  **Use the timeline.** Pick one high-impact moment from the recap and ask the group whether a different choice would have changed the result.
3.  **Connect to the learning objective.** Ask learners to name one real-world situation that works like the choices on the table.
4.  **Give everyone a voice.** Use a quick round-robin: one takeaway or question per player, starting with quiet players first.
5.  **Close with one transfer action.** Ask each player to write or say one small action they could try outside the game.

If a quest has no custom debrief prompts, the category prompts ask what changed resources most, which trade-offs mattered, and what one action transfers to real life. You can also add `learningObjectives` and `debriefPrompts` to a custom quest's `metadata` in its quest JSON—see the [Quest JSON Schema Guide](./quest-schema) for the shape.

## Facilitation tips for mixed groups

- **Quiet learners:** Let pairs confer before a choice, then have a spokesperson share one reason.
- **Competitive groups:** Emphasize trade-offs and resource management over winning; ask what the winner sacrificed.
- **Short sessions:** Use a 12-space quest or stop after 30 minutes and move straight to the recap.
- **Remote sessions:** Share one screen and nominate a clicker per turn, or have each learner open the same quest locally.

## Offline classroom mode

QuestCraft is installable as a progressive web app on production deployments. Open the app once while online and the browser caches the app shell, shipped quests, locales, docs, and prompts. After that, the shelf and quest setup still open with the network disabled, and the offline-safe story fallback keeps turns moving without AI. Online AI features return automatically when the connection is restored. Local development and test runs never register the service worker.

## Privacy reminder

Quests, custom creations, saves, and game history stay in the browser on this device. AI requests only send the prompt and quest context needed to generate story content; session API keys never leave the tab. See [Privacy & Data Safety](./privacy) for the full data map.
