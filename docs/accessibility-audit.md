# Accessibility audit (issue #117)

This note records the automated and manual accessibility checks for QuestCraft's
screens and the contrast decisions behind the production tokens.

## Automated coverage

- `tests/accessibility.test.tsx` runs `axe-core` in jsdom against the home shelf,
  setup, game states (idle, choice, outcome, game over), maker brief and studio,
  docs, settings, onboarding, info, help, import and quest preview dialogs. The
  `color-contrast` rule is disabled only in jsdom because it has no layout engine;
  contrast is enforced numerically by `tests/contrast-audit.test.ts`.
- The same suite verifies live-region announcements, board arrow/Home/End focus
  movement, action-card focus, maker tab arrow-key navigation, and dialog focus
  trapping/restoration.
- `node scripts/loop.mjs verify --e2e 117` re-runs the production preview flow at
  320px, 390px and 1440px.

## Contrast audit

Measured with the WCAG 2.1 relative-luminance formula against the production
tokens in `styles/tokens.css` (mirrored in `design/tokens.json`).

| Pair                                                | Ratio   | Result |
| --------------------------------------------------- | ------- | ------ |
| `--ink` `#23302a` on `--paper` `#f4eddd`            | 11.79:1 | AAA    |
| `--ink-strong` `#1a241f` on `--paper`               | 13.68:1 | AAA    |
| `--ink-soft` `#52615a` on `--paper`                 | 5.60:1  | AA     |
| `--ink-faint` `#55645d` on `--paper`                | 5.35:1  | AA     |
| `--ink-faint` `#55645d` on `--paper-dim` `#e6dcc8`  | 4.58:1  | AA     |
| `--ink-faint` `#55645d` on `--paper-deep` `#ece3d0` | 4.89:1  | AA     |
| `--brass-ink` `#7a5a18` on `--paper`                | 5.45:1  | AA     |
| `--seal-deep` `#8f3729` on `--paper`                | 6.56:1  | AA     |
| `--paper` `#f4eddd` on `--felt-900` `#0e2a22`       | 13.11:1 | AAA    |
| `--felt-muted` `#b9cec2` on `--felt-900`            | 9.23:1  | AAA    |
| `--felt-faint` `#8fa99b` on `--felt-900`            | 6.06:1  | AA     |
| `--brass-bright` `#e0b25a` on `--felt-900`          | 7.78:1  | AAA    |
| `#15231d` on `--brass` `#c9962e`                    | 6.11:1  | AA     |
| `#fff7f0` on `--seal` `#b24a38`                     | 5.04:1  | AA     |
| `#fff7f0` on danger hover `#9f3d2d`                 | 6.23:1  | AA     |

### Fixes made during the audit

- Darkened `--ink-faint` from `#5f6f67` to `#55645d` and `--ink-soft` from
  `#58685f` to `#52615a` in `styles/tokens.css`, `design/tokens.css` and
  `design/tokens.json` so hints and secondary copy pass AA on `--paper-dim` and
  `--paper-deep` as well as the base paper.
- Changed destructive text (preflight count/severity errors and the space remove
  hover) to `--seal-deep` instead of `--seal`.
- Darkened `.btn-danger:hover` from `#c05844` to `#9f3d2d` to keep white label text
  above 4.5:1.
- Replaced the one-off `#5e6d66` usage hint colour with `--ink-faint`.

### Intentional exceptions

- `--seal` `#b24a38` on felt is 2.86:1 and is used only for destructive fills,
  borders and icons, never body copy. Destructive text uses `--seal-deep` on paper
  (6.56:1) or light `#f3c3b9` on felt (9.70:1).
- `--brass-deep` `#9a7018` on `--paper` is 3.83:1; it is restricted to decorative
  markers, borders, focus-adjacent accents and icons, which need 3:1 for non-text
  contrast. Body text uses `--brass-ink` (5.45:1).
- `--paper` on `--brass` is 2.28:1 and is never used. Brass primary buttons pair
  brass with `#15231d` ink (6.11:1).
- The tile deed bands (`--deed-*`) are decorative colour bands; space names are
  rendered in `--felt-ink`/`#f1eadb` on dark felt tiles (above 9:1), and every
  colour is backed by a text label and icon.
- Small status dots and focus rings are non-text indicators; they are paired with
  text labels or a 3px brass focus outline.
