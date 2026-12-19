# QuestCraft — “The Game Table, Rebuilt”

**Design spec v1 · proposal and static prototype only**

This document is the companion to `design/prototype.html` and the
[design language](./DESIGN-LANGUAGE.md). It records the ground-up UX and visual review
of QuestCraft, the direction chosen for the redesign, the rules the design follows, and
the phased plan to bring it into the production app.

> **Status:** nothing in this folder is shipped. No production component, test, locale
> or build file has been changed. The prototype exists to review direction and flows
> before implementation.

## Open the prototype

```bash
python3 -m http.server 4188 --directory design
# then open http://localhost:4188/  (design hub)
```

- `design/index.html` — hub linking the prototype, living design language and spec.
- `design/prototype.html` — the clickable UX prototype.
- `design/language.html` — the living design language / style guide.
- `design/DESIGN-LANGUAGE.md` — the written design language (tokens, rules, component
  inventory, voice, governance).

Everything is static (no build step) and pulls the three existing fonts from Google
Fonts. The prototype includes all eight shipped quests plus generated scenarios and
card decks. Theme tokens live in `design/tokens.css` (mirrored in `design/tokens.json`)
and are shared by the prototype and the design language page.

**Tested targets:** desktop 1440×900 and 1280×720; tablet 1024×768; phone 390×844
and 360×800. All screens are keyboard-operable and honour `prefers-reduced-motion`.

---

## 1. Why revisit the design

The current app has a strong identity — felt, paper, brass, and a distinctive type
trio — but the layout and flows have grown around it. Reviewed screen by screen
(home, welcome, setup, game, maker, docs, settings), the main problems are:

| Area | What gets in the way today |
| --- | --- |
| **App shell** | A fixed, non-scrolling shell with a global bottom status bar that repeats what the player dashboard already says. Settings, docs, chat, and audit all compete as drawers over the game. |
| **Home** | A marketing hero and quest grid, but no single obvious place to pick up a saved session or import a quest file. |
| **Setup** | Welcome and setup are separate wizard steps. A quest brief and “who is playing” live in different places, so starting a game takes more screens than it needs. |
| **Gameplay** | The board is visually rich but tile names shrink below comfortable reading size. Seat cards, status bar, action panel, chat, and controls all compete for the same edges. On a phone the ring board becomes unreadable. |
| **Card rail** | Scenario, chance, fee, and outcome cards are mixed into the action panel, so the one thing a player must read next does not own its own surface. |
| **Maker** | The editor is JSON-first and wizard-driven. Changing one space means leaving the flow, and there is no live preview of what the table will look like. |
| **Docs** | Documentation is a long single sheet in a drawer-like layer, with navigation and table of contents competing with the text. |
| **Settings** | Providers, keys, language, custom quests, and data reset are stacked in one drawer with no sections or way to jump. |
| **Visual details** | Emoji appear in calls to action; icon strokes are mixed; sentence casing is inconsistent; seal-red is used decoratively; categories use raw Tailwind colours without a fixed palette. |

What is **kept**: the felt / paper / brass metaphor, Bricolage Grotesque + Atkinson
Hyperlegible + Spline Sans Mono, the three-resource contest model, two dice, the
board/tile vocabulary, scenario choices, chance and community decks, offline fallbacks,
and the AI gateway architecture (untouched by this work).

---

## 2. Design thesis — “The Game Table, rebuilt”

> **The table stays the table. Paper is anything you read or act on. Brass marks the
> live moment and the primary move. Everything else gets out of the way.**

Six rules follow from that thesis:

1. **Felt is the room; paper is the play.** The felt background never becomes a content
   card. Every list, form, card, dialog, editor, doc sheet, and drawer sits on paper.
2. **Brass is scarce.** Use it for the primary action, the current turn, the active
   nav marker, the current board tile, and focus. Nowhere else.
3. **Seal red means destruction.** Only “End game”, “Reset data”, and negative deltas
   use red. It is never decoration.
4. **One helper, never a cockpit.** Chat, audit, usage, and AI connection settings live
   behind a single **AI chip** and one panel. In-game chrome is only the current quest,
   the turn, the phase track, players, board, and the card to resolve.
5. **Readable at every width.** Board labels, resource values, and buttons stay legible.
   When the ring cannot hold labels on a phone, the board stops being a ring instead of
   becoming a poster.
6. **Cut rather than add.** The global status bar is gone. The hamburger menu is gone.
   Welcome-as-a-step is gone. Every remaining element has a job.

### Surface grammar

| Surface | Token family | What lives there |
| --- | --- | --- |
| **Felt** | `--felt-950 … --felt-600` + line colours | App background, board, preview stage, docs/settings side rails, mobile nav, subbar. Never content. |
| **Paper** | `--paper`, `--paper-bright`, `--paper-deep`; ink `#1a241f … #6b7972` | Quest cards, brief, setup panel, action cards, dialogs, import modal, editor, docs sheet, AI drawer, toasts. |
| **Brass** | `--brass #c9962e`, `--brass-bright #e0b25a`, `--brass-deep #9a7018` | Primary buttons, active nav, “Turn” badge, current tile ring, focus ring on felt, kickers on paper. |
| **Seal** | `--seal #b24a38`, `--seal-deep #8f3729` | End game / reset / destructive confirm, negative deltas, error text. |
| **Deed bands** | clay `#a85442`, brass `#c9962e`, moss `#5c8362`, tide `#4c7c89`, plum `#75688f`, stone `#7a817a` | Property bands and resource chips only. Quest JSON `bg-*` colours map deterministically to this palette. |
| **Status** | green dot `#7fd1a2` | Live connection / ready state only. |

### Anti-goals

- No emoji in UI chrome or labels.
- No glassmorphism, neon gradients, floating KPI dashboards, or generic purple SaaS.
- No mixed icon sets: one 24px outline sprite, 1.7px stroke, round caps/joins.
- No text below 10px except compact uppercase mono kickers; no sub-10px board labels at
  the widths where the ring is used.
- No colour-only meaning: tokens differ by shape **and** initials; current turn has a
  “Turn” badge; deltas carry signs; status carries a label.

---

## 3. Tokens & type

### Colour (canonical tokens in `design/tokens.css`, mirrored in `tokens.json`)

```
Felt      #081b15  #0e2a22  #123329  #163b30  #1f4e3e  #2a604d
          lines rgba(244,237,221,.12 / .22)
Paper     #f4eddd  bright #fbf7ec  deep #ece3d0  dim #e6dcc8
Ink       #1a241f (strong)  #23302a  #58685f (soft)  #5f6f67 (faint)
          lines rgba(35,48,42,.14 / .24)
Brass     #c9962e  bright #e0b25a  deep #9a7018  ink-on-paper #7a5a18
Seal      #b24a38  deep #8f3729  soft #f2dfd8
On felt   #f4eddd  muted #b9cec2  faint #8fa99b
Deeds     clay #a85442  brass #c9962e  moss #5c8362
          tide #4c7c89  plum #75688f  stone #7a817a
```

`--ink-faint` was darkened from `#6b7972` to `#5f6f67` so small hints on paper reach
4.55:1 AA (was 3.91:1). Full tokens — spacing, radii, shadows, layout, motion, focus and
z-layers — plus the measured contrast table and component inventory are in the
[design language](./DESIGN-LANGUAGE.md) and the [living style guide](./language.html).

Felt gets a soft top-light radial gradient plus a very faint diagonal weave texture;
it reads as cloth without illustration. Paper carries a 1px inset highlight and a deep
soft shadow so cards feel laid on the table.

### Type roles

| Role | Face | Usage |
| --- | --- | --- |
| Display | **Bricolage Grotesque** 700 | Page titles, quest titles, card titles, dialog titles, sheet headings. Tight tracking (−0.02 to −0.03em). |
| Body | **Atkinson Hyperlegible** 400/700 | Everything readable: descriptions, rules, choices, docs, form text, tile names. |
| Data / label | **Spline Sans Mono** 500/600 | Numbers, dice values, resource values, kickers (uppercase, 0.12–0.14em), counts, pills, token initials. |

Base body size is 16px. Card stories 15px; tile names scale with board width and cap at
11.5px; stacked mobile tiles use 11.5px. Kickers are 10–10.5px mono uppercase.

### Shape, depth, motion

- Radii: 4/6px (chips, tiles), 8px (controls), 10px (seats/small cards), 12px
  (sheets/cards), 14px (stages), 16px (board tray), 999px (pills/segments). See
  `tokens.css` for the full token set.
- Paper shadow: `0 26px 52px -30px rgba(0,0,0,.72)` plus inset highlight. Board tray:
  inset vignette + deep drop shadow.
- Motion: 0.15–0.2s ease for hover/press; 0.24–0.28s `cubic-bezier(.2,.8,.2,1)` for
  card/drawer entrance; 0.55s for resource bars; dice tumble 620ms; tile hop 70–120ms
  per space; delta flash 1.5s.
- `prefers-reduced-motion: reduce` collapses every animation/transition to ~0 and makes
  dice/movement resolve immediately without tumbling or stepping.

---

## 4. Information architecture

### Persistent shell

- **Desktop / tablet landscape (>1024px):** top bar = brand · Play · Create · Learn ·
  Settings · AI chip. In game only, contextual actions **Rules**, **About**, and
  **End game** appear before the chip. One screen is active at a time.
- **≤1024px:** primary nav moves to a four-item bottom bar (Play / Create / Learn /
  Settings) with 52px touch targets and safe-area padding; top bar keeps brand, AI chip,
  and in-game actions.
- **AI chip** opens the AI drawer from anywhere: connection status, shared usage, chat,
  audit log, change model (which navigates to Settings).

### Screen map

```
Play (Library) ──▶ Quest brief + Table setup ──▶ Game table
   │ Create a quest ──▶ Maker (Brief → Studio → Playtest & share) ──▶ Setup ──▶ Game
   │ Import a quest file ──▶ Import dialog (adds to shelf)
   ├─ Resume saved game ──▶ Game table
Create (Maker) · Learn (Docs) · Settings
Overlays: AI drawer · Import modal · Rules/About dialog · Confirm dialog · Toast
```

**Removed:** global bottom status bar, separate Welcome step, hamburger menu,
settings-as-drawer, chat-as-drawer/audit-as-drawer split, emoji CTAs.

---

## 5. Screens

### 5.1 Play — Quest library

```
┌──────────────────────────────────────────────────────────────────────┐
│ brand   Play  Create  Learn  Settings            Rules About (AI) End │
├──────────────────────────────────────────────────────────────────────┤
│  Pick a quest.                              ┌──────────────────────┐ │
│  Pull up a chair.                           │ SAVED AT THE TABLE   │ │
│  QuestCraft turns any subject into a        │ Aadhaar Quest        │ │
│  playable board game.                       │ Turn 3 · P1 · 3 play │ │
│  [Create a quest] [Import a quest file]     │ ...on the table.     │ │
│  No account needed.                         │ [Resume game →]      │ │
│                                             └──────────────────────┘ │
│  Quest shelf (8 quests)                          [Search quests]     │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐         │
│  │ CIVICS     │ │ TECHNOLOGY │ │ GOVERNANCE │ │ CLIMATE    │         │
│  │ Aadhaar    │ │ Architects │ │ Chennai    │ │ Carbon     │         │
│  │ Quest      │ │ of AI      │ │ City of... │ │ Crawl      │         │
│  │ desc...    │ │ desc...    │ │ desc...    │ │ desc...    │         │
│  │ ● Money …  │ │ ● Budget … │ │ ● Public…  │ │ ● Cost …   │         │
│  │ 32 spaces  │ │ 24 spaces  │ │ 20 spaces  │ │ 20 spaces  │         │
│  │ Open quest→│ │ Open quest→│ │ Open quest→│ │ Open quest→│         │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘         │
└──────────────────────────────────────────────────────────────────────┘
```

- Hero states the promise in two lines and offers two actions: primary **Create a
  quest**, secondary **Import a quest file**.
- Saved-session card replaces the ambiguous “continue” entry points. It shows quest
  name, turn, current seat, player count, the card or space on the table, and one dark
  **Resume game** button. With no saved session the card is hidden (the prototype seeds
  a demo saved game on first load so the state is always reviewable).
- Shelf cards are buttons: paper band in the quest accent, category kicker, title,
  clamped description, up to three resource chips (deed dot + name), space count, and
  **Open quest →**. Cards clamp long descriptions to two lines and never show more than
  three resource chips.
- Search filters across name, description, resources, and space names; empty state
  suggests topics and how to clear.

### 5.2 Quest brief + Table setup (one merged screen)

Two paper sheets side by side on felt; one column on ≤1024px.

**Left — Quest brief:** quest band, “Quest brief” kicker, title, lede, meta line
(spaces · players · resources · duration), *What you’ll track* (resource icon, name,
starts at, optional range), *How a turn works* (3 numbered steps), and text links for
**Rules** and **About this quest** that open a paper dialog from `footerSections` (with
sensible defaults when a quest ships no footer sections).

**Right — Table setup:** **Who’s playing?** with a segmented Multiplayer / Single player
vs AI control. Single-player hides player count and fixes seat 2 as `Ada (AI)` (disabled
input). Player count 2–4; each name row shows the seat token (colour + shape + initials)
that will appear on the board. Primary **Start game →** and a save note. A back link
returns to the shelf.

### 5.3 Game table

```
┌ topbar ──────────────────────────────────────────────────────────────┐
│ brand  nav ...                     Rules About (AI) End game [only]  │
├ game subbar ─────────────────────────────────────────────────────────┤
│ Aadhaar Quest   Player 1's turn · Turn 3       (1 Roll) 2 Move 3 Res │
├──────────────┬────────────────────────────────────┬──────────────────┤
│ AT THE TABLE │            ● ● ● ● ●               │ ┌──────────────┐ │
│ ┌──────────┐ │         ●                       ●   │ │ SCENARIO …   │ │
│ │P1 Player1│ │    ●                                    │ │ Card title   │ │
│ │Money 1500│ │              AADHAAR QUEST              │ │ story …      │ │
│ │─────     │ │               (P1) Player 1             │ │ [choice 1  →]│ │
│ │Time  200 │ │                 [die][die]              │ │ [choice 2  →]│ │
│ │Information│ │              Rolled 7 · Start           │ │ note         │ │
│ │     50   │ │        Roll two dice, then resolve …    │ └──────────────┘ │
│ └──────────┘ │             [ Roll dice ]               │                  │
│ rail note    │                                         │                  │
└──────────────┴────────────────────────────────────────┴──────────────────┘
```

**Game subbar:** truncated quest name, turn line, and a three-step phase track
`1 Roll · 2 Move · 3 Resolve` (active pill in brass, completed steps checked), sticky on
scrollable layouts.

**Seat rail (left):** “At the table” label, one card per player, and a small rail note on
desktop. Each seat shows token + name + optional `AI` tag, a `Turn` badge when current,
and each resource as name, numeric value, and progress bar coloured by the resource’s
deed tone. Values flash green/red briefly when changed. Eliminated seats dim and show
`Out`.

**Board (centre):**
- **Ring** when `locations.length` is a multiple of 4 and ≥ 8 (20/24/32-space quests):
  `cols = N / 4 + 1`, index 0 at bottom-right, moving clockwise. Corners and specials
  read differently from properties; properties carry a deed band on the outward edge.
- **Track fallback** for legacy non-multiple quests (3- and 7-space quests): a labelled
  3-column tile grid with the centre panel full-width at the top, so old quests remain
  playable without stretching the ring.
- **Tablet ≤1024px:** the ring is capped at 640px and centred so the roll button stays in
  view rather than stretching to a 900px poster.
- **Phone ≤640px:** board reflows to a **stacked tile grid** — centre roll stage first,
  current tile full-width and pulled to the top, all other tiles in a two-column grid.
  Tile names are 11.5px with a 3-line clamp and no icons, so nothing shrinks below
  comfortable reading size.

**Board centre:** quest kicker, current player token + name, two CSS-drawn dice (pips in a
3×3 grid, no emoji/font dice), result line (`Turn 1 · Start` → `Rolled 7 · Data Breach`),
a balanced hint, and one brass primary button. Its state follows the phase:
`Roll dice` → `Rolling…` → `Moving…` → `Choose a response` / `Pass the dice`
(disabled status button on desktop, where the card rail holds the real action).

**Card rail (right):** the single place a player acts. Exactly one paper card at a time:
- **Idle guide** (roll phase, desktop): title, who is rolling, and the five-type legend
  with deed swatches.
- **Scenario choice:** kicker (`Scenario · <space>` or `Property · <space>`), title,
  story, and choice buttons stacked at the bottom of the card so decisions sit at thumb
  reach. Choices show only after reading the story.
- **Outcome:** chosen-choice recap, explanation, signed delta chips (mono), optional
  knockout note, and **Pass the dice →**.
- **Chance / Community chest:** deck card description + immediate applied deltas.
- **Fee / Jail / Rest / Start:** clear description and `No resource change` chip where
  applicable.
- **Game over:** winner title, ranked list with winner/out status, **Play again** and
  **Back to the shelf**.

**Turn state machine (prototype logic):** `roll → rolling → moving → resolve → next roll`.
Dice are random 2d6; tokens hop one space per step (~70–120ms). Resolving applies
`resourceChanges` with case-insensitive name matching. A seat drops out when any resource
reaches its minimum (default 0); the last active seat wins. Helpers:
`finishMove`, `chooseOption`, `continueCard`, `finishTurn`, `scheduleAiIfNeeded`.
Saved game state is written to `localStorage` (`questcraft-prototype-save-v1`) after each
render and cleared on game over or explicit end/reset. AI seats roll, choose first option,
and pass automatically.

**Mobile / tablet play flow (≤1024px):**
- Seat rail becomes a horizontal snap-scrolling row (no wrapping, hidden scrollbar).
- The idle card rail is **hidden during roll/rolling/moving** so it does not sit below a
  32-tile stack; when the phase becomes `resolve`/`over`, the card rail moves to the
  **top of the table**, directly under the subbar, and the screen scrolls to it. This
  makes “land → read → choose → pass” a single screenful on a phone while the board
  stays one swipe below.
- After **Pass the dice**, the view returns to seats + roll stage at the top.

### 5.4 Create — Quest Maker (Studio view)

```
 Quest Maker                                      [Advanced JSON]
 Create a playable table, one step at a time.
 ✓ Brief ──── (2) Studio ──── (3) Playtest & share
 ┌──────────────────────────────────┐  ┌───────────────────────────────┐
│ CHENNAI: CITY OF MAYORS · DRAFT  │  │ LIVE PREVIEW      [Playtest]  │
│ Board locations       [20 spaces]│  │ Your table, as players see it │
│ Overview Resources [Board] Cards…│  │ ┌────mini ring board────────┐ │
│ ⠿ 01 [Chennai Central Station]   │  │ └───────────────────────────┘ │
│ ⠿ 02 [Mylapore Heritage Zone] ▮  │  │ ┌────mini scenario card─────┐ │
│ ⠿ 03 [Mayor's Discretion] CHANCE │  │ │ Water at the Market        │ │
│ ⠿ 04 [T. Nagar Commercial Hub] ▮│  │ │ Open the pumps … / Wait …  │ │
│ …                                │  │ └───────────────────────────┘ │
│ [+ Add 4 spaces] Showing 20 …    │  │ 20 spaces · 3 resources       │
│ [Save draft] [Continue to Play…] │  │                               │
└──────────────────────────────────┘  └───────────────────────────────┘
```

- Step indicator is **Brief → Studio → Playtest & share**. The studio is the working
  state; drafting and playtesting are one click apart.
- **Paper tabs:** Overview, Resources, Board, Cards, Scenarios. Switching tabs swaps the
  editor panel without leaving the screen.
  - *Overview:* quest title (live-updates the kicker and mini-board centre), one-line
    promise, reading level/length summary, tone and players selects.
  - *Resources:* 3 name + starting-value rows and bankruptcy-floor rule.
  - *Board:* visual rows with drag handle (visual affordance), index, inline name input,
    type chip (hidden on phones), and deed swatch. `Add 4 spaces` appends four new
    properties, updates the count pill, footer summary, and regenerates the mini-board.
  - *Cards / Scenarios:* decks and scenario coverage read-outs; spaces without a scenario
    are flagged as using the on-the-spot dilemma.
- **Live preview (felt panel):** miniature board around a centre plate (`Live table`,
  title, space count), miniature scenario card, and footer with space/resource counts
  and **Generate scenarios** (toast in prototype).
- **Advanced JSON** toggle swaps the visual editor for a read-only code view of the quest
  shape, and hides tabs/list/footer while open.
- **Playtest / Continue to Playtest** pushes the draft into the shelf and opens the merged
  brief + setup screen, so playtesting uses the real table.
- **Save draft** confirms in a toast; no destructive action on the maker header.

### 5.5 Learn — Documentation

Three columns on desktop: felt side nav (6 docs, active item marked by a brass left
rule), paper sheet with kicker/lede/headings/callouts/code blocks, and a sticky “On this
page” list generated from `h2` headings. On tablet/smaller the TOC drops and nav becomes
two columns; on phones the nav becomes horizontally scrollable pills and the sheet goes
single column with `minmax(0, 1fr)` so code blocks scroll inside the paper rather than
widening the page. Content covers: Introduction, Quest JSON Schema, Quest Maker Guide,
Architecture & Design, Privacy & Data Safety, AI Model Evals.

### 5.6 Settings

Left felt section nav (sticky) + cards on paper:
1. **AI & connection** — provider select (Community / Gemini / OpenAI-compatible /
   OpenRouter / NIM), read-only model field, status pill, **Test connection** with inline
   result (`Connected · 1-token reply in 0.8s` in prototype), shared token usage bar with
   monthly reset note.
2. **Language & quests** — language select (English/Español/हिन्दी/தமிழ்) and custom
   quest count with **Manage in library**.
3. **Data & privacy** — plain-language storage note and a seal-outlined **Reset data**
   button that opens a confirm dialog; confirming clears saved games and prototype data.

Changing provider updates the model field, the AI chip label, and the drawer status line.
On ≤1024px the nav becomes wrapping pills and the duplicate section heading is hidden.

### 5.7 AI drawer

400px paper panel sliding over a blurred felt backdrop, closed by X, backdrop click, or
Escape. Header: “Assistant · AI at the table”. Body: connection status row (icon, name,
subtitle, Ready pill), usage bar, and three full-width rows with icon/title/description/
arrow: **Open chat**, **View audit log**, **Change model** (navigates to Settings). Rows 1
and 2 expand **inline** inside the drawer rather than opening another layer; only one is
open at a time. Chat is a small thread with form + Send; audit is a mono list of recent
requests with latency/tokens. Recent activity appears at the bottom.

### 5.8 Import, dialogs, toast

- **Import a quest** modal (paper, brass band): URL field + **Load**, or-rule, JSON
  textarea, inline error region, Cancel / **Add to shelf**. Submitting validates that a
  parsed object has `name`, `board.locations[]`, and `resources[]`, adapts
  `pregeneratedScenarios` / `chanceCards` / `communityChestCards` / `footerSections`
  into prototype shape, and adds the quest to the shelf. URL-only loading is explicitly
  mocked in the prototype; Load points the user to the JSON field.
- **Rules / About** dialog: paper sheet, brass band, title joins quest + section,
  Close primary button.
- **Confirm** dialog: kicker, question title, body copy, Cancel + seal-red confirm
  (used for End game and Reset data; the button is `btn-danger` only in dialogs).
- **Toast**: single centred line at bottom over the table, auto-dismiss ~2.8s, hidden
  above the mobile nav.

---

## 6. Copy & tone

- Sentence case for every label, button, title, and dialog.
- Verb-first actions: **Roll dice**, **Pass the dice**, **Start game**, **Resume game**,
  **Open quest**, **Add 4 spaces**, **Test connection**, **Play again**.
- Destructive actions name the consequence: **End game** (confirm: “End this game?”),
  **Reset data** (confirm: “Reset application data?”).
- Kickers are mono uppercase eyebrows; they are allowed to be all caps.
- Numbers and meta use mono and thousands separators. Ranges use en dashes.
- Empty/error copy explains the next move: “Add a quest URL or paste quest JSON first.”,
  “That is not valid JSON yet. Check for a missing quote, comma, or brace.”
- No emoji anywhere in chrome.

---

## 7. Accessibility & responsive rules

- **Landmarks/labels:** main nav, mobile nav, board (`aria-label` with quest + space
  count or “Current space first”), seat articles with current/out labels, phase track
  `aria-label` with `aria-current="step"`, AI chip `aria-controls` + `aria-expanded`,
  dialogs `role="dialog" aria-modal="true"` + labelled title, card rail and result
  `aria-live="polite"`.
- **Keyboard:** native buttons, inputs, and selects; Escape closes dialog → import →
  drawer in that order; focus returns to visible surface; global focus-visible ring uses
  brass-bright on felt and brass-ink on paper.
- **Motion:** reduced-motion query disables tumble/step animations and resolves moves
  immediately; resource bars and card entrances become instant.
- **Colour & shape:** player tokens use four colours and four shapes (circle, square,
  pill, hex) plus initials; current turn uses badge + border + label; deed colours have
  text labels; errors are text, not just red.
- **Touch:** minimum 44px controls on phones; bottom nav cells 52px; drawer rows 58px.
- **Responsive breakpoints:** 1320 (compact desktop rails), 1024 (tablet shell: bottom
  nav, single-column setup/maker, sticky game subbar, table scroll), 720 (phone type and
  spacing, single-column shelf/docs/settings), 600 (compact AI chip), 420 (brand text
  hidden in favour of mark; stacked maker header).

---

## 8. What the prototype actually implements

`design/quests-data.js` is generated from the eight shipped quest JSON files under
`public/quests/`. `design/prototype.js` (~2,700 lines) implements:

- Library rendering, search, empty state, shelf counts, custom quests added in-session.
- Seed demo saved game; localStorage save/resume after every render; resume card copy
  reflects live state; end game clears save.
- Merged setup: mode, player count, live-initialled name inputs, single-player AI seat.
- Full turn loop with dice tumble + pip faces, step-by-step token movement + hop, phase
  track updates, board layout selection (ring / track / stack), responsive re-render on
  breakpoint cross, current tile highlight, resource bars + flash deltas, bankruptcy and
  elimination, game-over ranking, play again / back to shelf.
- Real scenario choices from quest JSON (with cursors per space), chance and community
  decks (with cursors), fee/rest/jail/start resolution, GO_TO_JAIL movement, and a
  deterministic two-choice fallback dilemma for spaces without scenarios.
- AI seat automation (roll → choose → continue), saved state normalisation.
- AI drawer inline chat/audit/close, mocked reply using quest rules or live table state.
- Import modal validation + quest adaptation; URL loading intentionally mocked.
- Rules/About dialog from `footerSections` with defaults; confirm dialogs; toasts.
- Maker tabs (Overview/Resources/Board/Cards/Scenarios), space editing, add-4, live
  mini-board regeneration, Advanced JSON swap, draft save toast, playtest into setup.
- Docs navigation, TOC generation + smooth scroll; Settings nav scroll, provider/language
  simulation, test connection mock, reset confirm.

### Prototype simplifications (intentional, not production behaviour)

- No real AI/network calls; chat, test connection, generate scenarios, and URL import
  are deterministic mocks.
- Language selection does not re-render copy into other locales.
- Drag handle is visual only (reordering is not wired).
- Legacy 3-/7-space quests use the track fallback rather than an invented ring.
- Bankruptcy uses the resource minimum (default 0) and evaluates after each change;
  production rules/game state migration will need a dedicated mapping.
- Focus trap inside dialogs/drawer is basic (initial focus + Escape), not a full trap.
- Saved-game schema is prototype-local; production saved games will need a versioned
  adapter.

---

## 9. Rollout plan (after sign-off)

Each phase is independently shippable behind the existing gates (`typecheck`, `lint`,
`test`, `build`, e2e) and should land as a normal feature-branch PR (main is protected;
promotion stays gated as documented in `AGENTS.md`).

**Phase 0 — Foundations (no visible change)**
- Move the token set from `design/tokens.css` / `design/tokens.json` into the Tailwind
  config / global CSS as semantic names (felt, paper, ink, brass, seal, deed) and add a
  parity test against `tokens.json`. Add focus-visible and reduced-motion utilities.
- Add icon sprite/component with the single stroke set. Remove emoji from UI strings.
- Add a board-layout pure helper (`chooseLayout(n, width)` + `ringPosition`) with unit
  tests for 3, 7, 20, 24, 32 spaces and breakpoints.

**Phase 1 — App shell & navigation**
- Replace `Header` + `HamburgerMenu` + global `StatusBar` with the top bar and mobile
  bottom nav; add screen switching for Play / Create / Learn / Settings.
- Make Settings a full screen with section nav; keep existing services/APIs unchanged.
- Consolidate `ChatDrawer` / audit / usage into the single AI drawer panel.

**Phase 2 — Play: library + briefing/setup**
- Rebuild `HomePage` as the library (hero, saved-session card, shelf, search, empty
  state), move import into its modal, delete the separate welcome step.
- Merge brief + setup into one screen; wire start-game into the existing game state
  initialisation and saved-session service.

**Phase 3 — Game table**
- Replace `GamePage` chrome with subbar + phase track; convert `PlayerDashboard` into
  the seat rail; rebuild `GameBoard` with ring/track/stack behaviours and token/centre
  components; rebuild `ActionPanel` as the card rail (scenario choice / outcome / deck /
  info / game-over states).
- Preserve existing game logic and AI calls; map resource changes into the same state
  transitions. Add component tests for the card state machine, board layout helper,
  bankruptcy, and mobile ordering. Update e2e game flow to the new selectors.

**Phase 4 — Maker**
- Split `QuestMakerWizard` into Brief → Studio → Playtest & share. Build the visual
  studio (tabs, space rows, add-4, resources) on top of the existing quest JSON
  schema; add live preview from the in-progress quest; keep Advanced JSON read-only view.
- Keep existing generation endpoints/gateway untouched; per-space generation and
  fallback behaviour stay as-is.

**Phase 5 — Learn & Settings polish**
- Move docs to the three-column reading layout, keeping `public/docs/*.md` as source.
- Introduce sentence-cased copy keys across en/es/hi/ta; remove emoji keys; add
  screenshot/visual QA captures to the repo or docs for the new flows.

**Phase 6 — QA, cleanup, release**
- Remove superseded components (`StatusBar`, `HamburgerMenu`, old drawers) and dead
  styles. Update `AGENTS.md` where structure changes.
- Run the full gate set, verify a production preview at 1440/1280/1024/768/390/360,
  check contrast and keyboard paths, confirm bundle size, then promote through the gated
  `dev → main` flow.

**Acceptance checks for implementation**
- A new player can pick a quest, start, roll, resolve a scenario, pass the turn, reload
  and resume from the library — on desktop and at 390px.
- All eight shipped quests render correctly (ring for 20/24/32, track for 3/7).
- Every board tile name is legible at its target width; no horizontal overflow at 360px.
- AI drawer is the only entry to chat/audit/usage/model; Settings has four reachable
  sections; no emoji remain in UI copy.
- Reduced-motion resolves turns without animation and without breaking state.
- Existing unit/e2e/security gates pass; AI gateway code is untouched.

### Open questions before implementation

1. Should the saved-session card show **one** latest save or a small list of saved games
   (one per quest)? The prototype shows one slot; the current app stores per-quest saves.
2. Should the maker’s Brief step remain a separate wizard screen (generation) with
   Studio as the editable result, or should the brief live in a collapsible header inside
   Studio? The prototype shows Studio with Brief marked done.
3. Do we keep a compact table-status readout (turn/phase) in the mobile top bar, or is
   the sticky subbar sufficient once players scroll the stacked board? Prototype uses the
   sticky subbar.
4. Which saved-game/localStorage versioning approach do we adopt before Phase 3?
