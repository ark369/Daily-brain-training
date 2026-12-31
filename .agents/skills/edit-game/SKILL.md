---
name: edit-game
description: >-
  Use this skill when modifying an existing mini-game, tuning puzzle generators
  or difficulty calibration, updating game styles in css/games/*.css, or adding a
  new mini-game to Daily Thinking Studio.
---

# Edit or Add a Mini-Game

Follow this workflow whenever modifying any file under `js/games/` or game styles in `css/games/`.

## 1. Locate Code and Styles Fast

- Game modules live in `js/games/<gameName>.js` and are registered in `js/games/index.js`.
- Game styles are modularized by pillar under `css/games/`:
  - `css/games/stage.css` (shared session shell, prompt bar, strategy drawer, celebration)
  - `css/games/visualize.css` (`cubeArchitect`, `shapeShifter`, `shapeComposer`, `trackBeamLab`)
  - `css/games/compute.css` (`numberLine`, `factStudio`, `targetForge`, `cageMath`)
  - `css/games/analyze.css` (`balanceLab`, `clueGrid`, `trafficJam`, `codeCracker`)
  - `css/games/wordcraft.css` (`wordBuilder`, `wordConnections`, `storyDetective`, `wordGroups`)
- Consult [references/css-map.md](./references/css-map.md) for section details in `css/base.css`, `css/sync.css`, and `css/games/*.css`.

## 2. Preserve the Game Module Contract

- Implement `GameModule` (see `js/types.js`): export `meta`, `generateSession(tier, profile, skill)`, `renderRound(container, round, callbacks)`, and optionally `renderWorkedExample(container, round)`.
- Handle `skill` gracefully when `null` (tests call `generateSession(tier, null)` as well as with `skill` objects containing `{ rating, tier, subStage, isRescue, dueSubtypes }`).
- Support all 4 tiers (`1` Sprout, `2` Explorer, `3` Challenger, `4` Trailblazer) and `skill?.isRescue === true`.
- Never allow `prompt` or `strategyTip` to contain `"undefined"`, `"NaN"`, or exact-answer spoilers (`= <answer>` or exact Function Machine `ruleLabel`).
- Use `escapeHtml` from `./utils.js` for any dynamic strings placed into `innerHTML`.

## 2b. Low-Noise Mobile-First Copy & Signal-Only Interstitials

- **Learner-Paced Completion (No Auto-Advance)**: `session.js` always pauses on puzzle completion with a `Next Puzzle →` / `Finish Round ★` button (plus `Enter` shortcut) so kids can absorb the solution and advance when ready. Never add auto-advance timers on puzzle wins.
- **Kid-First Copy Budgets**: Keep `prompt` ≤8 words, visual-win `onCorrect` messages ≤6 words, and `onRetry` / `strategyTip` cues ≤12–15 words of concrete kid speech. Avoid adult jargon (e.g., "whole-number trap", "partial products") and never quote an already-highlighted board clue or restate a visible counter in prose.
- **Honest Scaffolding & No Duplicate Hints**: Only provide `renderWorkedExample` or `round.workedSteps` when they give a genuine puzzle-specific walkthrough (never duplicate `strategyTip`). Do not add a second lightbulb hint button inside a game—board helpers should highlight directly on the board without competing prose banners.
- **Visual Answer Flourishes (No Post-Game Text Follow-Ups)**: `session.js` marks `#round-mount.is-round-solved` and bursts sparkles on win; pair this with on-board answer-emphasis animations (staggered `--win-delay` waves, emerald-gold halos, fading distractors) under `prefers-reduced-motion` guards. Do not add post-puzzle reflection quizzes or `"Teach Someone"` follow-up cards.
- **Destructive Board Resets**: Always guard whole-board `Reset` / `Clear All` buttons with `createResetConfirm({ registerCleanup: callbacks.registerCleanup, onChange })` from `./utils.js` (inline two-tap arming with `.is-confirm-armed`, disabled when board is empty, disarmed on board interaction). Never use `window.confirm()`.

## 2c. Repetition Guards & LRU Freshness

- **Reload-Safe Signatures**: Every non-custom-flow round MUST emit a unique non-empty `signature` string `<= 64` chars (use `compactHashSig()` from `js/storage.js` for large boards/silhouettes so `sanitizeRecentPuzzles()` never drops it on reload and `session.js` `appendIsomorphicFollowUp()` never duplicates active rounds).
- **LRU Freshness Over Binary Resets**: Use `pickFreshFromPool()`, `getRecentRecencyRank()`, or `selectSpacedWords(..., recentSigs)` from `js/storage.js` so saturated sub-pools cycle strictly oldest-first instead of repeating back-to-back or wiping `recentList`.
- **Dedicated Sub-Bank Scopes & Band-First Filtering**: Isolate smaller sub-banks (such as transfers or inference cases) into their own `recentPuzzles` scope so larger round bursts don't evict them. Always filter by `subStage` / `isRescue` difficulty bands **before** applying recency so a saturated buffer never pushes rescue learners into harder puzzles.
- **Intra-Session Near-Duplicate Guards**: Guard against perceptually identical rounds within one session (same numeric target/value, mirror `:n`/`:m` pairs, commutative twins, shared cube net or rotate base shape, duplicate answer words).

## 3. Lifecycle & Global Listener Hygiene

- Register **every** `window` / `document` event listener, `setTimeout` / `setInterval`, and floating drag ghost appended to `document.body` via `callbacks.registerCleanup(fn)`.
- `session.js` supports multiple `registerCleanup` calls per round (composable array), so register cleanups right next to the resource they allocate.
- Guard global `keydown` handlers with `shouldIgnoreKeyEvent(e)` from `./utils.js` so shortcuts yield to inputs and open modals.

## 4. Touch & iPad Safari Layout Safety

- Keep interactive tap targets ≥ `44×44px` and include `touch-action: manipulation` on rapid-tap tiles.
- For square CSS Grid game boards containing `<button>` + `<svg>` cells, **never** put `aspect-ratio: 1 / 1` directly on the `<button>` cell (WebKit/iPad Safari stretches grid row tracks). Use a wrapper with `::before { content: ''; display: block; padding-top: 100%; }`, an `inset: 0` grid board, and cells with `min-width: 0; min-height: 0; font-size: 0; line-height: 0;` (see `.tbl-stage` / `.tbl-board` / `.tbl-cell` in `css/games/visualize.css`).

## 5. Adding a Brand-New Game (4-Way Sync Checklist)

If adding a new game module:
1. Create `js/games/<camelCase>.js` implementing the contract above.
2. Import and add it to `GAMES` in `js/games/index.js` (check `PILLARS` balance; update `tests/verify_generators.mjs` if game count changes from 16).
3. Add its entry (`pillar`, `weight`, `mins`) to `GAME_PROFILES` and its dinner-table prompt to `COACHING_PROMPTS` in `js/adaptive.js`.
4. Add a custom SVG icon to `GAME_ICONS` in `js/avatars.js`.
5. Add its CSS to the corresponding `css/games/<pillar>.css` file and add `./js/games/<camelCase>.js` to `APP_SHELL` in `sw.js`.

## 6. Cache Bust, Meta Sync & Verification

1. Bump `CACHE_NAME` (`dts-shell-v<N>`) in `sw.js` whenever runtime JS/CSS changed.
2. Run the full test suite:
   ```bash
   npm test
   ```
3. Confirm `verify_app_integrity.mjs`, `verify_generators.mjs`, `verify_ui_smoke.mjs`, and `verify_performance.mjs` all pass.
4. For visual/layout changes, also run the `verify-app` skill to inspect desktop, iPad, and mobile layouts in a live browser.
5. **Post-Processing Meta-File Sync**: If this edit changed a shared game contract, reusable invariant, CSS section layout, or test coverage, update `AGENTS.md`, `.agents/skills/*` (including `references/css-map.md` if CSS sections moved), and `js/types.js` before finishing.
