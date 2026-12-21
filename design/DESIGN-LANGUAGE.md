# QuestCraft — The Game Table design language

**Version 1.0 · 2026 · Status: design proposal, not shipped**

This document is the written half of QuestCraft’s design language. The theme sets the
room — felt, paper, brass, seal. The design language sets how everything in that room
behaves: what gets which surface, how type and space are used, how components are
assembled, how the product speaks, and the quality floor every screen must clear.

The living reference is [`language.html`](./language.html). The canonical token source is
[`tokens.css`](./tokens.css), mirrored in [`tokens.json`](./tokens.json). The full UX
critique, IA and rollout plan live in [`SPEC.md`](./SPEC.md). The clickable prototype is
[`prototype.html`](./prototype.html).

> **Rule zero:** change the token layer first, then the reference page and this document,
> then production. Never the other way round.

---

## Contents

1. [The idea](#1-the-idea)
2. [Theme tokens](#2-theme-tokens)
3. [Typography](#3-typography)
4. [Space, shape and depth](#4-space-shape-and-depth)
5. [Layout and breakpoints](#5-layout-and-breakpoints)
6. [Iconography and brand](#6-iconography-and-brand)
7. [Motion](#7-motion)
8. [Components](#8-components)
9. [Voice and tone](#9-voice-and-tone)
10. [Accessibility](#10-accessibility)
11. [Patterns](#11-patterns)
12. [Production mapping](#12-production-mapping)
13. [Governance](#13-governance)

---

## 1. The idea

### Thesis

**The table stays the table. Paper is anything you read or act on. Brass marks the live
moment and the primary move. Everything else gets out of the way.**

QuestCraft should feel like sitting down at a well-kept game table: dark felt, warm paper,
a little brass, and one clear next move. It should not feel like a dashboard, a chatbot
wrapper, or a generic AI app with a green background.

### The six rules

| # | Rule | What it means in practice |
|---|------|---------------------------|
| 1 | **Felt is the room; paper is the play.** | The felt background never becomes a content card. Lists, forms, dialogs, docs, editors and drawers sit on paper. |
| 2 | **Brass is scarce.** | Primary action, current turn, active nav marker, current tile and focus. If everything is brass, nothing is. |
| 3 | **Seal red means destruction.** | Only End game, Reset data and negative deltas use red. It is never decoration. |
| 4 | **One helper, never a cockpit.** | Chat, audit, usage and AI connection live behind one AI chip and one drawer. The game shows only what the next move needs. |
| 5 | **Readable at every width.** | Board labels, resource values and buttons stay legible. On phones the ring becomes a readable stack instead of a poster. |
| 6 | **Cut rather than add.** | No global status bar, no hamburger menu, no welcome step, no second helper. Every remaining element has a job. |

### Surface grammar

Every visual element gets exactly one of four surfaces. If something needs a fifth
surface, question the design before inventing one.

| Surface | Role | Where it appears | Tokens |
|---------|------|------------------|--------|
| **Felt** | The room and the canvas | App background, subbar, board tray, preview stage, side rails, mobile nav, motion stage | `--felt-950 … --felt-600`, `--felt-line*` |
| **Paper** | Everything read or acted on | Cards, sheets, forms, dialogs, docs, editor, AI drawer, toasts | `--paper*`, `--ink*`, `--paper-line*` |
| **Brass** | The live moment | Primary button, current turn badge/ring, active nav marker, current tile, focus ring, kickers on felt | `--brass`, `--brass-bright`, `--brass-ink` |
| **Seal** | Destruction only | End game, Reset data, destructive confirm, negative deltas, error text | `--seal`, `--seal-deep`, `--seal-soft` |

**Text on felt** uses `--felt-ink` (paper), `--felt-muted` for ledes, `--felt-faint` for
meta and rail labels. **Text on paper** uses `--ink-strong` for titles, `--ink` for body,
`--ink-soft` for supporting copy and `--ink-faint` for small hints.

**Deed tones** (`--deed-clay/brass/moss/tide/plum/stone`) label board properties, resource
dots and bars. They are mapped deterministically from quest JSON colors — never used for
chrome or decoration. **Status green** (`--status-live`, `--status-good-*`) only marks
live connection or successful state.

Frosted blur is reserved for overlays (drawer and modal backdrops) and the sticky top
bar, never for content cards.

### Never on this table

- Emoji in chrome, buttons, labels or headings.
- Glassmorphism, neon gradients or floating KPI dashboards.
- Mixed icon sets or mixed stroke weights.
- Text below 10px outside compact mono kickers.
- Colour as the only carrier of meaning.
- A second helper, a global status bar, a hamburger menu or a welcome step.

---

## 2. Theme tokens

### Files and precedence

| File | Role | Rule |
|------|------|------|
| `tokens.css` | **Canonical theme source** — CSS custom properties on `:root` | Edit here first. Loaded before `prototype.css` and `language.css`. |
| `tokens.json` | Machine-readable mirror for Phase 0 Tailwind mapping and parity tests | Mirror every token family and value from `tokens.css` in the same change. |
| `prototype.css` | Component recipes; consumes tokens, never redefines them | Contains no `:root` token block. |
| `language.css` | Scoped `.dl-*` layout for the living style guide only | Not production vocabulary. |

Token naming: `--<family>-<shade|role>` for colours, `--font-<role>`, `--r-<size>`,
`--space-<n>`, `--dur-<role>`, `--ease-<role>`, `--z-<layer>`.

### Colour

#### Felt — the room

| Token | Value | Use |
|-------|-------|-----|
| `--felt-950` | `#081b15` | Deep table well, shadows, overlay tint |
| `--felt-900` | `#0e2a22` | App background base |
| `--felt-850` | `#123329` | Inset felt panels, lockup specimens |
| `--felt-800` | `#163b30` | Felt card/item fills |
| `--felt-700` | `#1f4e3e` | Raised felt accents |
| `--felt-600` | `#2a604d` | Felt highlight edge |
| `--felt-line` | `rgba(244, 237, 221, 0.12)` | Hairlines on felt |
| `--felt-line-strong` | `rgba(244, 237, 221, 0.22)` | Emphasised borders on felt |
| `--felt-ink` | `#f4eddd` | Primary text on felt |
| `--felt-muted` | `#b9cec2` | Ledes and secondary text on felt |
| `--felt-faint` | `#8fa99b` | Meta, rail labels, disabled text on felt |

#### Paper and ink — content

| Token | Value | Use |
|-------|-------|-----|
| `--paper` | `#f4eddd` | Default sheet, card and dialog surface |
| `--paper-bright` | `#fbf7ec` | Inputs, raised controls, hover fills on paper |
| `--paper-deep` | `#ece3d0` | Pressed controls, inset chips |
| `--paper-dim` | `#e6dcc8` | Ghost paper stack, secondary sheet |
| `--ink-strong` | `#1a241f` | Titles and key figures on paper |
| `--ink` | `#23302a` | Default body text on paper |
| `--ink-soft` | `#58685f` | Supporting copy and descriptions |
| `--ink-faint` | `#5f6f67` | Small meta, hints, field labels |
| `--paper-line` | `rgba(35, 48, 42, 0.14)` | Hairlines on paper |
| `--paper-line-strong` | `rgba(35, 48, 42, 0.24)` | Emphasised borders on paper |

> **AA correction:** `--ink-faint` was darkened from `#6b7972` to `#5f6f67`. At the old
> value, small hints on `--paper` measured 3.91:1 (below WCAG AA); the new value measures
> **4.55:1**. Keep the token, not the old swatch.

#### Brass — the live moment

| Token | Value | Use |
|-------|-------|-----|
| `--brass` | `#c9962e` | Primary button fill, active nav underline, current-turn marker, focus on felt |
| `--brass-bright` | `#e0b25a` | Kickers on felt, icons on felt, focus ring on felt |
| `--brass-deep` | `#9a7018` | Brass borders and bullets on paper |
| `--brass-ink` | `#7a5a18` | Brass text on paper, focus ring on paper |

#### Seal — destruction only

| Token | Value | Use |
|-------|-------|-----|
| `--seal` | `#b24a38` | Destructive confirm fill, danger accents, negative delta text/border |
| `--seal-deep` | `#8f3729` | Destructive text on paper, hover fill |
| `--seal-soft` | `#f2dfd8` | Destructive card tint, negative delta background |

#### Deed bands — quest data

| Token | Value | Mapped from |
|-------|-------|-------------|
| `--deed-clay` | `#a85442` | `bg-red-*` / `bg-rose-*` / `bg-orange-*` |
| `--deed-brass` | `#c9962e` | `bg-yellow-*` / `bg-amber-*` |
| `--deed-moss` | `#5c8362` | `bg-green-*` / `bg-lime-*` |
| `--deed-tide` | `#4c7c89` | `bg-blue-*` / `bg-cyan-*` / `bg-sky-*` |
| `--deed-plum` | `#75688f` | `bg-purple-*` / `bg-indigo-*` / `bg-violet-*` / `bg-fuchsia-*` / `bg-pink-*` |
| `--deed-stone` | `#7a817a` | `bg-slate-*` / `bg-gray-*` / unknown |

Deed tones appear only as tile bands, resource dots, seat/resource bars and the guide
swatch. They are never button fills or page backgrounds.

#### Status

| Token | Value | Use |
|-------|-------|-----|
| `--status-live` | `#7fd1a2` | Live dot on felt, connected indicator |
| `--status-live-soft` | `rgba(127, 209, 162, 0.16)` | Live pill background on felt |
| `--status-good-text` | `#24583a` | “Ready” text on paper |
| `--status-good-bg` | `rgba(63, 125, 88, 0.13)` | “Ready” pill background |
| `--status-good-line` | `rgba(63, 125, 88, 0.28)` | “Ready” pill border |
| `--status-bad-text` | `#8a3324` | Error text on paper |

#### Contrast pairs, measured

| Pair | Ratio | Level |
|------|-------|-------|
| `--ink` `#23302a` on `--paper` `#f4eddd` | 11.79:1 | AAA |
| `--ink-strong` `#1a241f` on `--paper` | 13.68:1 | AAA |
| `--ink-soft` `#52615a` on `--paper` | 5.60:1 | AA |
| `--ink-soft` `#52615a` on `--paper-dim` | 4.80:1 | AA |
| `--ink-faint` `#55645d` on `--paper` | 5.35:1 | AA |
| `--ink-faint` `#55645d` on `--paper-dim` | 4.58:1 | AA |
| `--brass-ink` `#7a5a18` on `--paper` | 5.45:1 | AA |
| `--seal-deep` `#8f3729` on `--paper` | 6.56:1 | AA |
| `--paper` `#f4eddd` on `--felt-900` `#0e2a22` | 13.11:1 | AAA |
| `--felt-muted` `#b9cec2` on `--felt-900` | 9.23:1 | AAA |
| `--felt-faint` `#8fa99b` on `--felt-900` | 6.06:1 | AA |
| `--brass-bright` `#e0b25a` on `--felt-900` | 7.78:1 | AAA |
| `#15231d` on `--brass` `#c9962e` | 6.11:1 | AA |
| `#fff7f0` on `--seal` `#b24a38` | 5.04:1 | AA |

**Rules of the palette**

1. Brass never decorates; it marks action or live state.
2. Seal never decorates; it marks destruction or a negative outcome.
3. Status green only marks live or successful state.
4. Any new pair must be measured against its actual surface and reach 4.5:1 for normal
   text (3:1 for large text and UI boundaries) before it is added to `tokens.css`.

---

## 3. Typography

Three faces, three jobs. All are loaded from Google Fonts in the prototype; production
self-hosts or subsets them with the same fallback stacks.

| Face | Token | Job | Weights |
|------|-------|-----|---------|
| **Bricolage Grotesque** | `--font-display` | Page titles, quest titles, card and dialog titles, section headings | 700 |
| **Atkinson Hyperlegible** | `--font-body` | Descriptions, choices, rules, forms, docs, tile names | 400 / 700 |
| **Spline Sans Mono** | `--font-mono` | Numbers, dice results, resource values, counts, kickers, pills, token initials, JSON | 500 / 600 |

Fallbacks: Bricolage → `'Trebuchet MS', system-ui, sans-serif`; Atkinson →
`'Segoe UI', system-ui, sans-serif`; Spline Sans Mono → `ui-monospace, 'SFMono-Regular',
Menlo, monospace`.

### Scale

| Role | Face & weight | Size / line / tracking | Notes |
|------|---------------|------------------------|-------|
| Hero | Bricolage 700 | `clamp(42px, 4.6vw, 64px)` / 0.96 / −0.035em | Library headline only; `text-wrap: balance` |
| Page title | Bricolage 700 | `clamp(32px, 3.4vw, 44px)` / 1.0 / −0.03em | Screens with one primary page heading |
| Card title | Bricolage 700 | `clamp(22px, 2.2vw, 27px)` / 1.07 / −0.022em | Scenario cards, saved-session card |
| Section | Bricolage 700 | 22–28px / 1.08 / −0.02em | Drawer sections, settings cards, docs h2 |
| Lede | Atkinson 400 | 16–18px / 1.52 | Max 58ch |
| Body | Atkinson 400 | 15–16px / 1.52 | Default reading size |
| Small | Atkinson 400 | 13–14px / 1.45 | Hints, footnotes, descriptions |
| Mono data | Spline Sans Mono 500–600 | 10.5–12px / +0.03em | Dice, values, counts, time |
| Kicker | Spline Sans Mono 600 | 10.5px / 0.13em / uppercase | Section and card kickers only |

### Rules

- **Sentence case** for every heading, button, label and dialog title. Only kickers and
  mono labels are uppercase.
- **Verb-first actions:** Roll dice, Pass the dice, Start game, Resume game, Add 4 spaces,
  Test connection.
- **Measure:** body copy never runs wider than 58 characters (`--measure`). Long titles
  use `text-wrap: balance`.
- **Numbers:** dice, resource values, counts and ranges always use Spline Sans Mono.
  Values ≥ 1,000 use `toLocaleString('en-US')`. Ranges use an en dash: `2–4 players`,
  `25–35 min`.
- **Never** set paragraphs in Bricolage or Spline Sans Mono. Never go below 10px in UI;
  10–10.5px is reserved for mono kickers and labels.
- **Board tiles** use Atkinson bold and scale with the board container; stacked phone
  tiles stay at 11.5px with a 3-line clamp and no icons.

---

## 4. Space, shape and depth

### Spacing rhythm

Base unit 4px. Tokens: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16,
`--space-5` 20, `--space-6` 24, `--space-8` 32, `--space-10` 40, `--space-12` 48,
`--space-16` 64.

- Related controls sit within one step of each other.
- Sheet padding: 20–28px desktop, 16–20px phone.
- Section rhythm: 48–72px between major sections.
- Tighter spacing encodes ownership: a label sits closer to its input than to the next
  field.

### Radii

| Token | Value | Use |
|-------|-------|-----|
| `--r-xs` | 4px | Inline tags, code chips, mini bars |
| `--r-sm` | 6px | Board tiles, small swatches |
| `--r-control` | 8px | Buttons, inputs, selects, choice buttons |
| `--r-md` | 10px | Seat cards, small cards, drawer rows |
| `--r-sheet` | 12px | Paper sheets, action cards, dialogs’ cards |
| `--r-lg` | 14px | Preview stages, board trays, screens |
| `--r-tray` | 16px | Outer trays and large felt wells |
| `--r-pill` | 999px | Chips, pills, badges, progress bars |

### Depth and texture

| Token | Recipe | Use |
|-------|--------|-----|
| `--shadow-paper` | `0 26px 52px -30px rgba(0,0,0,.72), inset 0 1px 0 rgba(255,255,255,.5)` | Every paper sheet and card: soft-deep, with a top light edge |
| `--shadow-board` | inset well + `0 30px 60px -30px rgba(0,0,0,.85)` | Board tray cut into the felt |
| `--shadow-card-hover` | deeper lift + brighter top edge | Quest card, session card and paper button hover |

- Paper lifts 2–3px on hover; presses settle 1px. Never animate a shadow without a small
  translate.
- Felt texture is the body background (radial glow + subtle cross-hatch). Do not add
  texture images to content.
- The paper band (`.paper-band`, 10px tall, full width, top corners clipped) identifies
  the thing: brass for a saved or primary sheet, felt for neutral sheets, deed tone for
  property cards, seal for destructive cards.

---

## 5. Layout and breakpoints

| Width | What changes |
|-------|--------------|
| `≤ 1320px` (`--bp-compact`) | Game rails tighten: seat rail 212 → 190px, card rail 336 → 296px, gap 20 → 14px. |
| `≤ 1024px` (`--bp-tablet`) | Primary nav becomes the four-item bottom bar (52px targets). Setup, maker and settings go single column. Game scrolls; ring board caps at 640px; card rail moves to the top during resolve. |
| `≤ 720px` (`--bp-phone`) | Phone spacing and type. Shelf, docs and settings go single column; settings nav becomes wrapping pills; docs nav becomes scrolling pills. |
| `≤ 600px` (`--bp-phone-sm`) | AI chip drops its model label and keeps “AI”. |
| `≤ 420px` (`--bp-phone-xs`) | Brand text hides in favour of the mark; maker header stacks. |

Breakpoint tokens exist in `tokens.css` for reference only; CSS media queries repeat
literal values (custom properties cannot be used in media queries). Keep them in sync.

### Layout rules

- **Content widths:** `--content-wide` 1320px for docs; `--content` 1240px for shelf and
  maker; body measure caps at `--measure` 58ch.
- **Top bar:** 64px desktop, 58px phone (`--topbar-h`, `--topbar-h-phone`). Sticky on
  long screens; flat felt with a hairline, not a card.
- **Game table columns:** `--rail-seat` 212px seats / flexible board / `--rail-card`
  336px card rail. The card rail is the only place a turn is resolved.
- **Board decision:** a ring needs spaces divisible by 4 and at least 8. Anything else
  uses the labelled track (`.board--track`); phones use the stacked tile board
  (`.board--stack`).
- **Touch floor:** `--target-touch` 44px for controls, `--target-nav` 52px for the
  mobile bottom nav, `--target-drawer-row` 58px for drawer rows. Never rely on hover for
  an action.
- **Z-layers:** `--z-subbar` 10, `--z-topbar` 30, `--z-drawer-backdrop` 55, `--z-drawer`
  60, `--z-modal` 70, `--z-toast` 90. Do not invent intermediate layers.

---

## 6. Iconography and brand

### Icons

One custom outline sprite (`<symbol>` set embedded in `prototype.html` and
`language.html`), 24×24 viewBox, 1.7px stroke, round caps and joins, `currentColor`.
Rendered through `.icon` at 15–20px inside controls and 23px in pickers.

| Name | Symbol | Common use |
|------|--------|------------|
| Coin | `#i-coin` | Resources, money |
| Clock | `#i-clock` | Time, elapsed, turn time |
| Info | `#i-info` | Hints, about |
| Search | `#i-search` | Library search |
| Import | `#i-import` | Import quest JSON |
| Plus | `#i-plus` | Add space/player |
| Close | `#i-close` | Dismiss dialog/drawer |
| Chevron | `#i-chevron` | Selects, disclosure, next |
| Spark | `#i-spark` | Scenario/chance, AI accent |
| Chat | `#i-chat` | AI chat row |
| Audit | `#i-audit` | Audit log row |
| Gear | `#i-gear` | Settings |
| Play | `#i-play` | Start/resume |
| Edit | `#i-edit` | Maker |
| Book | `#i-book` | Docs |
| Flag | `#i-flag` | Start/finish corner |
| Chest | `#i-chest` | Reward/treasure |
| Receipt | `#i-receipt` | Fee/penalty |
| Bolt | `#i-bolt` | Event |
| Bars | `#i-bars` | Usage/stats |
| Parking | `#i-parking` | Jail/parking corner |
| Arrow | `#i-arrow` | Forward action, “Open quest” |
| Back | `#i-back` | Previous/back |
| Check | `#i-check` | Done phase, confirmation |
| Trash | `#i-trash` | Delete/reset |
| Drag | `#i-drag` | Reorder handle |
| Shield | `#i-shield` | Safety/parking variant |
| Alert | `#i-alert` | Warning |

Rules:

- Icons clarify; they never replace a label that matters.
- Icons are decorative (`aria-hidden="true"`) unless they are the only content of a
  control; then the control needs an accessible name (`aria-label`).
- On felt, icons are `--felt-muted`, `--paper` or `--brass-bright` — never seal.
- No emoji in UI. Dice are CSS pips in a 3×3 grid, not font glyphs.
- Do not mix icon sets or stroke weights.

### Brand mark

Four rounded tiles in a 2×2 grid (`.brand-mark`): brass, paper, felt ghost, brass bright.
It reads as a tiny board. Keep it square; never rotate, outline or recolour outside the
token set. With the wordmark (`.brand`), the name is Bricolage bold, sentence case. Below
420px the wordmark hides and the mark carries the brand.

---

## 7. Motion

Motion explains a state change, then gets out of the way. One focal motion at a time,
never blocking input, always resolved instantly under reduced motion.

| Token | Value | Use |
|-------|-------|-----|
| `--dur-fast` | 150ms | Hover/press: small translate, background, border |
| `--dur-base` | 200ms | Toasts: 8px rise, fade, no bounce |
| `--dur-drawer` | 240ms | Drawer: slide 24px from right, fade |
| `--dur-card` | 280ms | Card entrance: translateY 10px, 0.4° settle, fade |
| `--dur-bar` | 550ms | Resource bar width change |
| `--dur-dice` | 620ms | Dice: tumble then land |
| `--dur-hop` | 95ms | Token hop per space (70–120ms; 7px hop) |
| `--dur-flash` | 1500ms | Value flash up/down after a change |
| `--ease-standard` | `ease` | Hover and colour changes |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Cards, drawer, bars |
| `--ease-land` | `cubic-bezier(0.2, 1.6, 0.3, 1)` | Dice landing pop |

Rules:

- No looping decorative motion, no parallax, no motion that delays state. The turn
  resolves even if animation is skipped.
- Under `prefers-reduced-motion: reduce`, dice and tokens snap to place, cards and bars
  appear instantly, toasts do not animate and smooth scrolling is off.
- Animate transforms, opacity, colour and width. Avoid animating layout boxes and never
  animate focus rings.
- Play the full sequence in the living reference: `language.html#motion` → **Replay
  motion**.

---

## 8. Components

Reuse these recipes before inventing a new component. Class names below are the ones
used in `prototype.css`; the living reference renders each one live. `prototype.css` is
the recipe reference, not a mandated DOM — production may re-implement in React/Tailwind
while preserving anatomy, states and tokens.

### 8.1 Actions and labels

| Class | Anatomy | Use & rules |
|-------|---------|-------------|
| `.btn` | Base: 44px min-height, 8px radius, body bold, 15px, inline icon 18px | One brass primary per view/section of decision. |
| `.btn-primary` | Brass fill, dark `#15231d` text, top highlight, primary shadow | The live move: Roll dice, Start game, Pass the dice, Resume. |
| `.btn-secondary` | Transparent on felt / paper-deep on paper, hairline border | Quiet alternatives beside a primary. |
| `.btn-paper` | `--paper-bright` fill, ink text, paper border | Actions on paper sheets. |
| `.btn-dark` | Felt-900 fill, paper text | Resume game on the saved-session card; dark primary on paper. |
| `.btn-danger` | Seal fill, `#fff7f0` text | Only the confirm step of a destructive flow. |
| `.btn-danger-ghost` | Transparent, seal text, soft seal border | End game in the game subbar; secondary destructive entry. |
| `.btn-sm` | 38px height, 13.5px text | Dense desktop toolbars only; never the primary path on phones. |
| `.btn-wide` | Full width, centred | Inside the card rail. |
| `.btn[aria-disabled='true']` | Reduced opacity, no pointer | Busy/disabled state; keep text readable. |
| `.icon-btn` | 38–40px square icon-only button | Must carry `aria-label`. |
| `.text-link`, `.text-link-light` | Underlined inline action | Rules, About this quest, Build a quest. |

Button labels are verb-first, sentence case, no punctuation or emoji. Never place two
brass primaries side by side.

**Labels and chips**

| Class | Use & rules |
|-------|-------------|
| `.kicker` / `.kicker-light` | Mono uppercase section/card kicker. On paper uses `--brass-ink`; on felt uses `--brass-bright`. |
| `.tiny` / `.tiny-light` | Small supporting meta on paper/felt. |
| `.res-chip` + `.res-dot` | Resource chip with a deed-tone dot. Dot alone never carries meaning — the name is always present. |
| `.spaces-pill` | Mono count pill (e.g. `20 spaces`) on paper. |
| `.status-pill` (+ `.small`) | Text + dot; “Ready”, “Connected”, “Needs a key”. |
| `.delta` (`up` / `down` / `flat`) | Signed resource change with resource name. Uses green, seal and neutral respectively, always paired with `+`, `−`/`0` and the name. |
| `.seat-badge` | Brass “Turn” badge on the current seat; paper “Out” on an eliminated seat. |
| `.ai-chip` | One top-bar helper entry: status dot, “AI”, model label (hidden ≤600px). |

### 8.2 Fields and controls

| Class | Anatomy | Rules |
|-------|---------|-------|
| `.field` / `.field-label` | Label + control group | Mono uppercase label above control. Every input has a visible label; placeholders are hints only. |
| `.name-row` + `.name-token` + `.name-input` | Seat colour/shape swatch + name input | Used in setup; AI-fixed names are italic and locked. |
| `.segmented` + `.segment.active` | Two-or-more exclusive pills on a paper-deep track | Shows the chosen mode in one glance; `aria-pressed` or radio semantics. |
| `.select-wrap` | Custom native select with chevron | 42px tall, 8px radius; focus moves border to brass with 3px glow. |
| `.text-input` + `.mono-input` | Textarea/input; mono for JSON | JSON areas are mono, spellcheck off, 3 rows minimum. |
| `.search-box` | Felt-side search with icon | 42px tall, light-on-felt; focus border brass. |
| `.editor-input`, `.space-input`, `.space-row`, `.type-chip`, `.drag` | Maker studio inline rows | Dense 46px rows; type chips carry icon + word. |
| `.paper-tabs button` | Underline tabs inside a paper sheet | Active tab gets brass underline, never a filled button. |

Inputs are 42px tall with 8px radius. Focus uses a brass border plus a 3px soft glow;
keyboard focus uses the global ring (3px `--brass-ink` on paper, `--brass-bright` on
felt, 2px offset). Disabled values stay readable — dim the fill, never drop below AA.

### 8.3 Cards and surfaces

| Class | Anatomy | Rules |
|-------|---------|-------|
| `.paper` | Base sheet: `--paper`, 12px radius, hairline, `--shadow-paper` | Every content surface. |
| `.paper-band` + `.accent-*` / `.band-*` | 10px top band, deed/brass/felt tone | Identifies the card type. Never put two bands on one card. |
| `.quest-card` | Band (quest accent) → kicker → title → 2-line desc → resource chips → footer meta + “Open quest →” | Whole card is one button. Max three resource chips. |
| `.session-card` | Brass band → “Saved at the table” → quest title → turn meta → current card summary → dark Resume button | Shown only when a save exists. Always names what is on the table now. |
| `.action-card` | Band → kicker (scenario/outcome/chance · space) → title → story or recap → choices or deltas → actions → foot note | One decision per card. Choices pinned to the bottom; outcome recap repeats the chosen label. |
| `.choice-btn` | Paper-bright row, 8px radius, label + arrow | Native buttons; disabled while resolving. |
| `.card-actions`, `.card-foot-note` | Action stack and explanatory note | Foot note explains what happens next in one line. |
| `.idle-guide` | Numbered 3-step guide with deed swatches | Desktop only while waiting to roll; hidden on phones during play. |
| `.settings-card`, `.danger-card` | Paper sheet sections in settings | Danger card uses seal accents and only contains destructive actions. |
| `.doc-body`, `.doc-callout`, `.docs-toc` | Documentation prose on paper | Max 58ch; callouts use brass border; code in mono. |
| `.empty-state` | Felt-side explanation + next action | Never a dead end or shrug face. |

Hover lifts paper 2–3px and deepens the shadow; press settles 1px. Focus uses the brass
ring, never a different shadow. The band identifies the thing: brass for a saved or
primary sheet, felt for neutral sheets, deed tone for property cards, seal for
destructive cards.

### 8.4 The game table

| Class | Anatomy | Rules |
|-------|---------|-------|
| `.game-subbar` | Left: quest tag + turn line; centre: phase track; right: Rules, About, End game | Sticky inside game on tablet/phone; felt with hairline. |
| `.phase-track` | 3 numbered steps: Roll, Move, Resolve | Active step brass, done step check mark, `aria-current="step"`. |
| `.table-layout` | Seat rail / board stage / card rail | 212 / flex / 336 on desktop. |
| `.seat`, `.seat.current`, `.seat.out` | Token + name + badge/AI, then resource rows with value and bar | Current seat gets brass border/glow and “Turn” badge; out seats dim. |
| `.token` (`data-shape=circle/square/pill/hex`) | Colour + shape + 2-letter initials | Identity never relies on colour alone. Four player colours: `#d9a441`, `#5e9aa8`, `#c97b63`, `#9a8fc0`. |
| `.seat-bar` | 5px progress bar with deed-tone fill | Width = clamped ratio; never the only readout — value is printed in mono. |
| `.board` (`.board--track`, `.board--stack`) | Ring of tiles around centre dice/roll stage | Ring needs spaces % 4 === 0 and ≥ 8; otherwise track; phones use stacked tiles. |
| `.board-center` | Kicker, turn line, dice row, result, primary Roll button | Shows rolled total, moving/current space hint, then the roll action. |
| `.die` + `.pip` | 3×3 CSS grid pips; `.rolling` tumble, `.landed` pop | `role="img"` with `aria-label="Die showing N"`. |
| `.tile` (`.tile--property`, `--special`, `--corner`, `.is-current`) | Band, icon (non-property), name, token tray | Tile names Atkinson bold; current tile brass border/glow + warm text; tokens stacked at bottom. |
| `.card-rail` | One `.action-card` or idle guide | The only place a turn is resolved. On tablet/phone moves to the top during resolve. |
| `.toast` | Single paper line at bottom centre | `role="status"`, auto-dismiss ~2.8s, never the sole confirmation of destruction. |

### 8.5 Overlays and feedback

| Class | Anatomy | Rules |
|-------|---------|-------|
| `.modal-backdrop` + `.modal` | Blurred felt backdrop + centred paper sheet with band | `role="dialog"`, `aria-modal="true"`, labelled title, Escape closes, focus returns to trigger. Destructive confirms never close on backdrop click alone. |
| `.ai-drawer` + `.drawer-backdrop` | Right sheet (380px) over blurred felt | Status, usage, rows (Chat, Audit, Rules, Settings), inline panels. One helper only. |
| `.drawer-row` | 58px row: icon tile, title + one-line description, chevron | Inline panels open inside the drawer, never as another layer. |
| `.chat-log`, `.chat-msg`, `.chat-form` | Inline chat inside the drawer | User/assistant bubbles on paper-deep vs paper-bright. |
| `.audit-row` | Time, action, latency/tokens in mono | Newest first, compact. |
| `.settings-nav` | Sticky left rail on desktop; wrapping pills ≤720px | Active item gets brass marker. |
| `.test-result`, `.test-result.error` | Inline connection test result | Success green vs seal text; always a full sentence. |

---

## 9. Voice and tone

Calm, direct, a little playful at the table. Plain words, sentence case, verbs first.
Errors explain the next move; destructive actions name the consequence.

### How we write

- Sentence case for headings, buttons, labels and titles. Proper nouns keep their
  spelling: Aadhaar, Chennai, Bricolage.
- Verbs lead actions: Roll dice, Pass the dice, Start game, Resume game, Add 4 spaces,
  Test connection.
- Explain the state in one line, then the next move. “That is not valid JSON yet. Check
  for a missing quote, comma, or brace.”
- Destructive actions say what will happen: “End this game? Progress in this session will
  be cleared from this browser.”
- No emoji. Numbers and ranges use mono and en dashes (`2–4 players`, `25–35 min`).
- Call things what they are on the table: a quest, a seat, a space, a card, a resource,
  a deed, a turn, a roll.

### Say this, not that

| Say | Not |
|-----|-----|
| Roll dice | Let’s roll! 🎲 |
| Saved at the table | Continue your journey |
| No quest matches “zzzz” | No results found. |
| That is not valid JSON yet. | Invalid input. |
| End game | Abort session |
| AI at the table | AI Assistant Dashboard |
| Pick a quest. Pull up a chair. | Welcome to QuestCraft! Start your adventure! |

### Tone by context

| Context | Tone | Example |
|---------|------|---------|
| Library | Inviting, brief | “Pick a quest. Pull up a chair.” |
| Setup | Practical | “Who’s at the table?” |
| In-game | Focused, present tense | “Asha rolls two dice — the table is watching.” |
| Outcome | Factual, a little warm | “The pumps run through the night. Stallholders reopen before the first shower.” |
| Errors | Helpful, never scolding | “That is not valid JSON yet. Check for a missing quote, comma, or brace.” |
| Destructive | Clear, consequence first | “Reset application data? This clears your settings, saved games and stats from this browser.” |

---

## 10. Accessibility

Quality floor, not a checklist afterthought.

| Area | Requirement |
|------|-------------|
| **Contrast** | All body pairs meet WCAG AA (4.5:1); primary pairs reach AAA. See measured table in §2. |
| **Keyboard** | Native buttons, inputs and selects. Escape closes dialog → import → drawer in that order; focus returns to the trigger. Production adds a full focus trap inside dialogs and drawer. |
| **Focus** | 3px outline, 2px offset. `--brass-bright` on felt, `--brass-ink` inside `.paper`. Never remove outlines; never animate focus rings. |
| **Motion** | `prefers-reduced-motion: reduce` snaps dice and tokens, removes card and bar transitions, resolves the turn immediately, and turns off smooth scrolling. |
| **Not colour alone** | Tokens differ by shape and initials. Turn has a badge and brass ring. Deltas carry signs and resource names. Connection has a text pill, not just a green dot. |
| **Targets** | 44px controls, 52px mobile nav, 58px drawer rows. |
| **Text** | Body 16px baseline. UI text never below 10px outside mono kickers; stacked tiles stay 11.5px. |
| **Structure** | Landmarks for nav and main; labelled board and seats; `aria-current` on the phase track; polite live regions for the card rail, result and toast. |
| **Zoom / reflow** | Layouts reflow at 320–360px with no horizontal page scroll; tables scroll inside their own wrapper. |

### Theme note

`--ink-faint` was darkened from `#6b7972` to `#5f6f67` and then to `#55645d` so small
hints reach AA on every paper surface, including `--paper-dim` (4.58:1) and
`--paper-deep` (4.89:1), not just the base paper. Keep the token, not the old swatch.
Any future palette
change must re-measure and update the table in `language.html` and this document.

---

## 11. Patterns

Recurring compositions that keep new screens feeling native to the table.

### Screen recipe

A screen is a room of felt with a max-width content column. The primary content sits on
paper sheets. One brass action anchors the screen; secondary actions are quiet.

### Game loop

**Roll → Move → Resolve.** The subbar shows the phase. The board shows where you are.
The card rail holds exactly one decision: story, choices pinned to the bottom, then
outcome and Pass the dice.

### Maker loop

**Brief → Studio → Playtest.** The editor is a paper sheet with tabs and inline rows; the
live preview sits beside it on felt. Playtest pushes the draft into the real table and
setup screen.

### AI pattern

**One chip, one drawer.** Status, usage, chat, audit and model choice live behind the
top-bar AI chip. Chat and audit expand inline. Settings mirrors connection controls as a
full screen, not a second drawer.

### Saved session

One saved table per browser. If a save exists, the library shows the brass-banded
session card naming the quest, turn, player and current card with a dark Resume button.
With no save, the card is absent — no placeholder card.

### Empty and error states

Empty and error states are explanations plus a next action, never a dead end or a shrug
face. On phones, keep the next required action within the first screenful: card rail on
top while resolving, roll stage first while rolling.

### Navigation

Persistent navigation names the four jobs: **Play, Create, Learn, Settings**. In-game
adds only Rules, About and End game. On tablet/phone it becomes a four-item bottom bar
with 52px targets; there is no hamburger menu.

### Docs

Docs use a three-part layout: scrolling section nav on the left, paper article in the
middle at 58ch measure, sticky table of contents on the right. On phone the section nav
becomes scrolling pills and the TOC collapses.

---

## 12. Production mapping

Phase 0 ports these tokens into the production Tailwind/CSS layer before any screen is
rebuilt. `prototype.css` is the component recipe reference, not a mandated DOM.

| Design token | Production name |
|--------------|-----------------|
| `--felt-950 … --felt-600` | `colors.felt.950 … 600` |
| `--paper*` / `--ink*` | `colors.paper.*` / `colors.ink.*` |
| `--brass*` / `--seal*` | `colors.brass.*` / `colors.seal.*` |
| `--deed-*` | `colors.deed.*` |
| `--status-*` | `colors.status.*` |
| `--font-display/body/mono` | `fontFamily.display/body/mono` |
| `--r-*` | `borderRadius.*` |
| `--shadow-*` | `boxShadow.paper/board` |
| `--space-*` | `spacing.*` |
| `--dur-*` / `--ease-*` | `transitionDuration` / `transitionEasing` |
| `--bp-*` | Tailwind `screens` (literal values) |
| `--focus-width/offset`, `--z-*` | `outline*`, `zIndex.*` |

### Migration notes

1. Add tokens to production CSS/Tailwind config and a parity test asserting values match
   `tokens.json`.
2. Keep the existing app functional; migrate surface by surface per `SPEC.md §9`
   (Phase 0 tokens → Phase 1 shell/library → Phase 2 game table → Phase 3 maker/docs/
   settings → Phase 4 AI drawer and cleanup).
3. Replace raw Tailwind colour names in quest JSON (`bg-blue-500`, etc.) at a single
   boundary using the deed mapping in §2 — never inline raw colours into new chrome.
4. Keep `--ink-faint: #5f6f67`; do not regress to the old value.
5. Font loading: self-host or subset Bricolage Grotesque, Atkinson Hyperlegible and
   Spline Sans Mono; keep the fallback stacks.
6. Icons: port the 28-symbol sprite as one React icon component; keep single stroke
   weight and never mix sets.
7. The prototype is static HTML/CSS/JS with no build step. Production work happens in
   `components/`, `services/` and `App.tsx` via gated `dev → main` PRs, not by copying
   prototype markup.

---

## 13. Governance

The language lives in files, not memory. Change the token layer first, then the reference
page and this document, then production — never the other way round.

### Source-of-truth files

| File | Authority |
|------|-----------|
| `design/tokens.css` | **Theme source of truth.** Every colour, font, radius, spacing, motion, layout and z token. |
| `design/tokens.json` | Machine mirror for parity tests and Phase 0 mapping. |
| `design/DESIGN-LANGUAGE.md` | This document: written rules, component inventory, voice, a11y, governance. |
| `design/language.html` + `language.css` + `language.js` | Living style guide — live specimens rendered from the same tokens and classes. |
| `design/prototype.css` | Component recipes for the prototype. Keep class names stable. |
| `design/prototype.html` + `prototype.js` + `quests-data.js` | Clickable flows. |
| `design/SPEC.md` | Problem framing, IA, screen specs, phased rollout, open questions. |

### Before adding something new

1. **Start with the task.** What does the player need to do next? Remove anything that
   does not help that.
2. **Pick the surface from the grammar.** Felt for room, paper for content, brass for the
   live move, seal for destruction. If it needs a new surface, question the design first.
3. **Reuse a component.** Buttons, paper sheets, bands, pills, seat cards, tiles, deltas
   and the card rail already cover most needs.
4. **State the copy.** Sentence case, verb-first label, empty/error next move, destructive
   consequence.
5. **Check the floor.** Contrast 4.5:1, visible focus, 44px touch targets, keyboard path,
   reduced-motion path, no colour-only meaning, no emoji.
6. **Update all three.** Token or component changes touch `tokens.css`, `tokens.json`,
   `language.html` and `DESIGN-LANGUAGE.md` in the same change.

### Review checklist (PRs touching design)

- [ ] Token changed? Updated `tokens.css` **and** `tokens.json` (all families, values match).
- [ ] Specimen added or updated in `language.html` with a prose rule.
- [ ] Written rule updated in this document.
- [ ] Contrast measured against the actual background (AA minimum; primary pairs AAA).
- [ ] Focus ring visible on both felt and paper; hover-only actions absent.
- [ ] Reduced-motion path verified; turn still resolves.
- [ ] No emoji; sentence case; verb-first actions.
- [ ] No mixed icon sets; no raw Tailwind colour names in new chrome.
- [ ] Prototype still works at 1440×900, 1024px, 390×844 and 360px with no horizontal
      scroll and zero console errors.
- [ ] `design/` remains unshipped until sign-off; production changes go through the gated
      `dev → main` flow.

### Definition of done for a component

A component is part of the language only when it has:

1. a surface assignment from the grammar and the tokens it consumes;
2. a live specimen in `language.html` (or a documented prototype flow);
3. a named recipe in this document with anatomy, states, and do/don’t rules;
4. an accessibility note (name, role, keyboard, focus, contrast, motion);
5. copy for empty/loading/error states where relevant.

### Versioning

Version the design language in step with `tokens.json` (`"version": "1.0"`) and the
prototype footer. Breaking token changes bump the minor version and note the change in
`SPEC.md` and the prototype’s migration notes. Additive tokens bump the patch. Until
sign-off, all of `design/` is a proposal and stays untracked/unshipped.

### Pending decisions

Open product/design questions before implementation are tracked in
[`SPEC.md §9 Open questions`](./SPEC.md#open-questions-before-implementation): saved-session
slot count, maker Brief placement, mobile status readout and saved-game versioning. They
do not block the design language.
