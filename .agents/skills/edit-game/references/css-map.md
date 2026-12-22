# CSS Section Line Map

`css/base.css` and `css/games.css` grew across multiple design passes, so several components and games have **both** a primary section and later override/enhancement sections near the bottom of each file. Check every listed range before editing a rule.

## `css/tokens.css` (~96 lines)
- Design tokens: surfaces, inks, 4 pillar HSL palettes (`--visualize*`, `--compute*`, `--analyze*`, `--wordcraft*`), semantic feedback, typography (`--font-display`, `--font-body`), spacing, radii, shadows, motion, `--max-width`, `--stage-width`.

## `css/base.css` (~2,912 lines)
- **L1–62**: Global reset, body background gradients, typography defaults
- **L63–137**: App Shell & Top Navigation Bar
- **L138–285**: Tactile Buttons & Surface Cards
- **L286–358**: Profile Bar on Home *(streamlined overrides at L2043)*
- **L359–500**: Daily Mix Hero & 4-Step Lineup *(streamlined overrides at L2063, L2120)*
- **L501–582**: Monthly Sticker Calendar Card
- **L583–742**: Free Play Lab / All Games Grid *(streamlined overrides at L2277)*
- **L743–960**: Parent Corner Modal *(live skill & coaching additions at L1875)*
- **L961–1069**: Toast Notification, Animations, Mastery Badge Shelf, Footer
- **L1070–1293**: Collapsible Stars/Calendar Drawer & Studio Shelf Keepsakes *(slim bar overrides at L2235)*
- **L1294–1601**: Base Responsive Breakpoints
- **L1602–1973**: Closed-Loop Adaptive Additions:
  - L1618: Lab View (Older-Kid Mastery Dashboard)
  - L1692: Graduated 2-Step Scaffolding & Worked Example Drawer
  - L1759: Feedback Banner Par Badge & Inline Walkthrough
  - L1786: Metacognitive Reflection Beat
  - L1848: Concrete Teach-Back Celebration Card
  - L1875: Parent Corner Coaching & Live Skill Controls
- **L1974–2550**: Streamlined Icon-First Montessori Home & Chrome Overrides
- **L2551–2912**: Multi-Device Sync Modal (`.sync-*`, QR frame, delta chips, mobile layout)

## `css/games.css` (~5,960 lines)
- **Shared Stage & Chrome**:
  - L1–119: Session wrapper & topbar
  - L120–205: Main Focused Game Stage
  - L206–253: Inline Strategy Tip Pill & Collapsible Drawer
  - L254–281: Feedback Banner
  - L282–351: Reusable Choice Buttons (`.choice-grid`, `.choice-btn`)
  - L1981–2359: Round / Daily Summary Celebration & early responsive breakpoints
  - L2364–2431: Parent Corner Local Difficulty Insights
  - L4772–5211: Early-Reader Tap-to-Hear Choice Pair & later mobile/tablet overrides
- **Per-Game Sections (check ALL ranges for a game!)**:
  - **Cube Architect**: L352–397 (base isometric), L2482–2616 (Reverse Architect Build Mode)
  - **Shape Shifter**: L398–538 (Mirror Painter & Rotate-and-Fit)
  - **Shape Composer**: L1241–1329 (2D Mosaic & 3D Cube Nets), L2432–2481 (Fold badge & hover ghost), L5434–5458 (3-Step Fold Sequence)
  - **Track & Beam Lab**: L2691–3015 (`.tbl-stage`, `.tbl-board`, `.tbl-cell` iPad-safe layout, Track & Beam modes), L5427–5433 (Predict & Fire pill)
  - **Number Line Jumper**: L539–641
  - **Fact Studio**: L642–811 (base), L5216–5426 (centered flow, 10-frame bridge, array slice, decomposition chips)
  - **Target Forge**: L1330–1768 (1-line equation, subtotal, operator tile deck), L5459–5484 ("Forge a 2nd Way!")
  - **Cage Math**: L3016–3659 (board, crosshair, wooden tiles, Place/Maybe tray, drag ghost), L4762–4771 (Tier 1 anchor pulse)
  - **Balance Lab**: L812–851 (scales), L852–975 (Function Machine `.fm-*`), L2646–2690 (Function Machine Probe Bar), L5485–5607 (Numeric Keypad & Pan Simplification Toolbar)
  - **Clue Grid Detective**: L1769–1955 (grid & clues), L5633–5655 (violated-clue highlight)
  - **Traffic Jam**: L3660–3986 (courtyard board, exit driveway, pill lane guides, persistent toy vehicles)
  - **Code Cracker**: L3987–4516 (full-visibility guess board, symbol picker, 2-column studio layout), L5608–5632 (Consistency Coach)
  - **Word Builder & Word Connections**: L976–1240 (shared WordCraft stage), L2617–2645 (Word Family Cousins), L5656–5851 (Word Builder wooden tiles & audio)
  - **Story Detective**: L1956–1980 (base), L5852–end (multi-sentence case file & evidence highlight)
  - **Word Groups**: L4517–4761 (Kid Connections board, match/shuffle transitions)
