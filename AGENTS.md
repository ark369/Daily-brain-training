# Daily Thinking Studio — AI Agent Guide

Daily Thinking Studio is a **zero-build, zero-dependency, offline-first static ES-module PWA** for kids ages 5–11+ across 4 cognitive pillars and 16 mini-games.

## Architecture & Constraints

- **No bundler, no transpiler, no `node_modules`**: Browser loads native ES modules starting at `index.html` → `js/main.js`. Keep `package.json` dependency-free (`dependencies` and `devDependencies` must remain empty).
- **100% local & privacy-first**: All persistence lives in browser `localStorage` (`js/storage.js`) and local `#sync=` URL fragments / QR codes (`js/sync.js`, `js/qr.js`). Never introduce external analytics, trackers, or backend calls.
- **Node 22+ native ESM**: `package.json` sets `"type": "module"` so all tests run directly with Node 22 without build steps.

## Repository Map

| Path | Responsibility |
| :--- | :--- |
| `index.html` | App shell, stylesheet links, topbar controls, `#app-main`, `#modal-root`, `#toast-root` |
| `sw.js` | Offline-first network-first Service Worker & explicit `APP_SHELL` precache list |
| `manifest.webmanifest` | PWA metadata and icon manifest |
| `jsconfig.json` & `js/types.js` | Zero-build IDE/LSP config & canonical JSDoc `@typedef` contracts (`GameModule`, `Profile`, `RoundCallbacks`, etc.) |
| `css/tokens.css` | Design tokens (`--bg-canvas`, pillar HSL palettes, radii, spacing, motion) |
| `css/base.css` | App shell, Home screen, calendar/shelf, Parent Corner, Lab View |
| `css/sync.css` | Multi-device QR / `#sync=` modal & merge preview styles |
| `css/games/stage.css` | Shared session stage, strategy drawer, celebration card, parent insights |
| `css/games/{visualize,compute,analyze,wordcraft}.css` | Per-pillar mini-game stylesheets (4 games per file) |
| `js/main.js` | Top-level router (`home` \| `session`), topbar audio/parent-gate, `#sync=` hash listener |
| `js/storage.js` | `localStorage` schema (v2), profile CRUD, migrations, spaced-retrieval history, backup JSON |
| `js/adaptive.js` | Closed-loop skill engine (`1.00–4.95`), `GAME_PROFILES`, `COACHING_PROMPTS`, rescue hysteresis |
| `js/daily.js` | Learner-aware Daily Mix (1/pillar, duration-capped ≤2 Heavy) & Bonus Mix scheduler |
| `js/sync.js` & `js/qr.js` | CRDT-lite multi-device merge, compact gzip+base64url `#sync=` codec, pure-JS QR SVG generator |
| `js/avatars.js` | Animal avatars, `UI_ICONS`, `PILLAR_ICONS`, `GAME_ICONS`, Studio Shelf keepsakes, badges |
| `js/audio.js` | Web Audio marimba chimes + Web Speech read-aloud helper |
| `js/ui/` | `home.js`, `session.js` (round loop, honest scaffolding, learner-paced win pauses, mix handoff & celebration), `parent.js`, `syncModal.js` |
| `js/games/index.js` | Central registry (`PILLARS`, `GAMES`, `getGameById`) — 4 pillars × 4 games = 16 games |
| `js/games/utils.js` | `randInt`, `pickOne`, `shuffle`, `pickMany`, `makeNumericChoices`, `escapeHtml`, `isModalOpen`, `shouldIgnoreKeyEvent`, `createResetConfirm` |
| `js/games/*.js` | 16 self-contained mini-game modules (see contract below) |
| `tests/` | `run_all.mjs` (unified runner), `verify_app_integrity.mjs`, `verify_generators.mjs`, `verify_sync_merge.mjs`, `verify_telemetry.mjs`, `verify_ui_smoke.mjs`, `verify_performance.mjs` |

## Mini-Game Module Contract

Every module in `js/games/*.js` (except `index.js` and `utils.js`) implements [`GameModule`](js/types.js) and exports:

- `meta`: `{ id, title, pillar, pillarLabel, shortDesc, scienceNote, timed }` (`pillar` ∈ `visualize | compute | analyze | wordcraft`).
- `generateSession(tier, profile, skill)`: Returns an array of round objects. Every round MUST have non-empty `prompt` and `strategyTip` strings (never containing `"undefined"` or `"NaN"`), and every standard (non-`fact-studio-flow`) round MUST emit a unique non-empty `signature` string `<= 64` chars (use `compactHashSig()` from `js/storage.js` for large boards so `sanitizeRecentPuzzles()` never drops it on reload and `session.js` `appendIsomorphicFollowUp()` never duplicates active rounds). Use LRU freshness helpers (`pickFreshFromPool` / `getRecentRecencyRank` / `selectSpacedWords(..., recentSigs)`), isolate small sub-banks (e.g. transfers, inference) into dedicated `recentPuzzles` scopes, and apply `subStage`/`isRescue` band filters **before** recency.
- `renderRound(container, round, callbacks)`: Mounts interactive UI into `container`. Available `callbacks`:
  `profile`, `skill`, `playClick`, `playCorrect`, `playRetry`, `playSwitch`, `speakRule`, `registerCleanup`, `setPrompt`, `onCorrect(wasCleanFirstTry, message, meta)`, `onRetry(message)`, `clearFeedback`, `onCustomComplete(result)`.
- `renderWorkedExample(container, round)` *(optional)*: Custom step-by-step walkthrough inside the "Show Me How →" drawer. `session.js` ONLY shows "Show Me How →" when a game implements `renderWorkedExample` or supplies `round.workedSteps` — never fall back to repeating `strategyTip`.
- **Custom-flow exception**: `fact-studio` returns a single round with `kind: 'fact-studio-flow'` and finishes via `callbacks.onCustomComplete({ correct, attempts, masteryNote, teachBack, qualityAvg })`.

## Cross-File Invariants (Do Not Break)

1. **Service Worker & Stylesheet Sync**: Whenever you add, remove, or rename any file under `js/`, `css/`, or `assets/`, update `APP_SHELL` in `sw.js` (and `<link>` tags in `index.html` for CSS). Whenever you modify any cached runtime file, bump `CACHE_NAME` (`dts-shell-v<N>`) in `sw.js`.
2. **4-Way Game Registry Sync**: Every game must exist consistently in:
   - `js/games/index.js` (`GAMES`)
   - `js/adaptive.js` (`GAME_PROFILES` & `COACHING_PROMPTS`)
   - `js/avatars.js` (`GAME_ICONS`)
   - `sw.js` (`APP_SHELL`)
3. **State & Sync Parity**: Whenever you add or change persisted fields on a profile or root state in `js/storage.js`, also update `hydrateState`, `exportStateJson`/`importStateJson`, and `js/sync.js` (compact codec, `mergeProfiles`, `summarizeMergeDelta`).
4. **Composable Cleanup & Keyboard Guards**: Register EVERY `window`/`document` listener, `setTimeout`/`setInterval`, and floating drag ghost via `callbacks.registerCleanup(fn)` (composable array in `js/ui/session.js`). Guard global `keydown` handlers with `shouldIgnoreKeyEvent(e)` from `js/games/utils.js`.
5. **HTML Escaping**: Always wrap dynamic or profile-derived text (e.g., `profile.name`, clues, prompts, user-imported data) with `escapeHtml()` before interpolating into `innerHTML`.
6. **Agent Meta-File Sync (Post-Processing)**: Before concluding or committing substantive work that introduces or changes architecture, module contracts, cross-file invariants, persisted schema, CSS layout maps, or verification suites, check and update `AGENTS.md`, `.agents/skills/*`, and `js/types.js` so future agent sessions inherit the updated rules automatically.

## Pedagogical, UX & Cross-Browser Rules

- **Zero Spoiler Tips**: `strategyTip` must guide strategy without leaking exact numeric answers (`= <answer>`) or Function Machine rules (`ruleLabel`). Verified in CI.
- **Low-Noise Mobile-First Copy & Signal-Only Interstitials**:
  - **Learner-Paced Completion with Visual Answer Flourishes (No Auto-Advance)**: Always pause on puzzle completion with an explicit `Next Puzzle →` / `Finish Round ★` button (plus `Enter` shortcut) and emphasize the correct answer visually (`#round-mount.is-round-solved` spotlight, animated `.win-check-badge` + `.win-sparkle-burst`, and per-game solved-board waves/highlights). Never auto-advance completed rounds on a timer.
  - **Mid-Mix Handoff vs. Final Celebration (No Post-Game Follow-Up Prompts)**: Games 1–3 of a Daily/Bonus Mix render a compact Mix Handoff card (no confetti, no stat grid). Reserve full Celebration for actual Mix completion or standalone Free Play. Do NOT render post-puzzle reflection quizzes (`#reflection-beat`) or post-game `"Teach Someone"` cards (`.teach-back-card`)—kids skip past text follow-ups; use visual answer flourishes instead.
  - **No Fake Scaffolding or Duplicate Hints**: Never show `"Show Me How →"` unless the game defines a real puzzle-specific walkthrough (`renderWorkedExample` or `workedSteps`). Do not add a second lightbulb hint button inside a game when the header `Tip` button already exists; board-level helpers must be visual-only (e.g. `Show Move`).
  - **Kid-First Copy Budgets**: Target ≤8 words for prompts, ≤6 words for visual-win banners, ≤12–15 words of concrete kid language for `onRetry` diagnostics and `strategyTip`. Let on-board highlights speak instead of quoting highlighted clues or repeating header counters in prose, and use visual pulse + cooldown bar (never scolding prose) on rapid retry taps.
  - **Confirm Destructive Resets Inline**: Never wipe multi-step board progress (Cage Math, Clue Grid, Traffic Jam, Shape Composer, Track & Beam Lab, Cube Architect) or saved settings on a single accidental tap. Use `createResetConfirm()` from `js/games/utils.js` (inline two-tap arming with `.is-confirm-armed` + auto-disarm on board interaction or timeout, disabled when empty) in games, and inline `Cancel` + `Confirm` buttons in Parent Corner modals — never `window.confirm()`.
- **IES Rec. 6 Fluency Gate**: Keep all spatial, logic, word, and Tier 1 games untimed. In `factStudio.js`, never unlock the 60s sprint until `>= 10` untimed verified facts exist (and keep untimed when `profile.calmMode` is ON).
- **Non-Punitive Motivation**: No resetting streak counters, harsh error buzzers, or red error-grade dashboards.
- **iPad Safari / WebKit Grid Gotcha**: Avoid `aspect-ratio: 1 / 1` directly on CSS Grid `<button>` cells containing `<svg>` (WebKit stretches row tracks and creates huge vertical gaps). Instead, use a square wrapper (`::before { content: ''; display: block; padding-top: 100%; }`), an absolutely positioned grid board (`inset: 0; width: 100%; height: 100%`), and cells with `min-width: 0; min-height: 0; font-size: 0; line-height: 0;` + absolutely positioned `<svg>` (see `.tbl-stage` / `.tbl-board` / `.tbl-cell` in `css/games/visualize.css`).

## Verification & Workspace Skills

Always run the full verification suite before concluding changes:

```bash
npm test
# equivalent to: node tests/run_all.mjs
```

Individual suites: `npm run test:integrity`, `npm run test:generators`, `npm run test:sync`, `npm run test:ui`. Local preview server: `python3 -m http.server 8000`.

Specialized workspace runbooks live in `.agents/skills/`:
- `edit-game`: Checklist + CSS line-number map (`references/css-map.md`) for editing/adding games.
- `state-and-sync`: Procedure for evolving `localStorage` state and CRDT-lite multi-device sync.
- `verify-app`: End-to-end automated + browser visual verification across desktop, iPad, and mobile viewports.
