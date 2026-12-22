# Stylesheet Architecture & Section Map

All stylesheets are linked in `index.html` in cascade order and precached in `sw.js` `APP_SHELL`.

## Core Stylesheets
- **`css/tokens.css`** (~96 lines): Surface/ink colors, 4 pillar HSL palettes (`--visualize*`, `--compute*`, `--analyze*`, `--wordcraft*`), typography (`--font-display`, `--font-body`), spacing, radii, shadows, motion, `--max-width`, `--stage-width`.
- **`css/base.css`** (~2,550 lines):
  - L1–137: Global reset, App Shell, Top Navigation Bar
  - L138–285: Tactile Buttons & Surface Cards
  - L286–582: Profile Bar, Daily Mix Hero, 4-Step Lineup, Monthly Sticker Calendar *(streamlined Montessori overrides at L1974–2550)*
  - L583–742: Free Play Lab / All Games Grid *(icon-first launcher overrides at L2277)*
  - L743–960: Parent Corner Modal *(live skill & coaching additions at L1875)*
  - L961–1293: Toast, Animations, Mastery Badge Shelf, Footer, Collapsible Stars Drawer & Studio Shelf
  - L1294–1601: Base Responsive Breakpoints
  - L1602–1973: Closed-Loop Adaptive UI (Lab View L1618, Worked Example Drawer L1692, Par Badge L1759, Reflection Beat L1786, Teach-Back L1848, Parent Coaching L1875)
- **`css/sync.css`** (~363 lines): Profile sync button, QR frame, scope tabs, merge delta cards/chips, import/paste drawer, mobile sync layout.

## Modular Game Stylesheets (`css/games/`)
Each file keeps every game's base styles, later enhancements, and responsive `@media` overrides together:

- **`css/games/stage.css`** (~670 lines):
  - Session topbar & `.game-stage`, inline Strategy Tip pill/drawer, feedback banner, `.choice-grid` / `.choice-btn`, Celebration card & confetti, Parent Corner local difficulty insights, early-reader tap-to-hear choice pair, shared mobile breakpoints.
- **`css/games/visualize.css`** (~906 lines):
  - Cube Architect (isometric + Reverse Architect Build Mode)
  - Shape Shifter (Mirror Painter & Rotate-and-Fit)
  - Shape Composer (2D Mosaic, 3D Cube Nets, Fold Badge, 3-Step Fold Sequence)
  - Track & Beam Lab (`.tbl-stage`/`.tbl-board`/`.tbl-cell` iPad-safe grid, Track & Beam modes, Predict & Fire pill)
- **`css/games/compute.css`** (~1,865 lines):
  - Number Line Jumper
  - Fact Studio (centered flow, 10-frame bridge, array slice, decomposition chips, keypad)
  - Target Forge (1-line equation, subtotal pill, operator stacked deck, "Forge a 2nd Way!")
  - Cage Math (board, crosshair, wooden tiles, Place/Maybe mode, drag ghost, Tier 1 freebie glow)
- **`css/games/analyze.css`** (~1,654 lines):
  - Balance Lab (scales, Function Machine `.fm-*`, Probe Bar, Numeric Keypad & Pan Simplification Toolbar)
  - Clue Grid Detective (logic grid, matcher rows, violated-clue highlight)
  - Traffic Jam (courtyard board, exit driveway, pill lane guides, toy vehicles)
  - Code Cracker (full-visibility guess board, symbol picker, 2-column desktop layout, Consistency Coach)
- **`css/games/wordcraft.css`** (~925 lines):
  - Shared WordCraft stage, Word Builder (Word Family Cousins, wooden tiles & Tier 1 audio), Word Connections (analogies & shades ladders)
  - Story Detective (base story page + multi-sentence case file & evidence highlight)
  - Word Groups (Kid Connections board, match/shuffle transitions)
