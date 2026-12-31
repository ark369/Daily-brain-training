---
name: verify-app
description: >-
  Use this skill when verifying changes end-to-end in Daily Thinking Studio,
  running automated checks, checking for runtime/console errors, or visually
  auditing responsive layouts across desktop, iPad tablet, and mobile viewports.
---

# Verify Daily Thinking Studio End-to-End

## 1. Automated Verification (Always Run First)

Run the unified zero-dependency test suite from the repository root:

```bash
npm test
```

This runs:
1. `node --check` syntax check on all `.js` and `.mjs` files.
2. `tests/verify_app_integrity.mjs` — `sw.js` `APP_SHELL` 1:1 file parity, `manifest.webmanifest`, `index.html` asset links, 16-game registry/adaptive/icon parity, relative ES imports, zero dependencies.
3. `tests/verify_generators.mjs` — 89+ checks across all 16 games × 4 tiers, solvers, uniqueness, zero-spoiler tips, IES Rec. 6 sprint gate, cross-game root transfer, 128-day Daily Mix uniformity, universal `<= 64`-char signatures, back-to-back freshness, LRU small-pool cycling, and expanded longevity banks.
4. `tests/verify_sync_merge.mjs` — CRDT-lite merge, compact codec, prototype-pollution guards, QR SVG generation.
5. `tests/verify_telemetry.mjs` — Local-only telemetry aggregation, privacy boundaries, and feedback snapshot checks.
6. `tests/verify_ui_smoke.mjs` — Headless DOM rendering of Home (all 4 tiers + Lab View), Parent Corner (all 3 tabs), Sync modals, and all 16 games × 4 tiers + round sub-modes + worked examples + zero leaked `window`/`document` listeners.
7. `tests/verify_performance.mjs` — BFS solver speed across all 56 deep 6×6 Traffic Jam boards, heavy-profile generator latency, and storage cap stress checks.

## 2. Service Worker Cache Check

If any cached runtime file (`index.html`, `manifest.webmanifest`, `css/*`, `js/**/*`, `assets/*`) was edited:
- Confirm `CACHE_NAME` in `sw.js` was incremented (`dts-shell-v<N>`).
- Confirm `tests/verify_app_integrity.mjs` passes with zero missing/stale `APP_SHELL` entries.

## 3. Live Browser Visual & Console Check (For UI / CSS / Interaction Changes)

When changes touch CSS, SVG rendering, touch/drag interactions, or modal/session layouts:
1. Start a local static server on port `8000` (use `IsDaemon: true` if running via agent `run_command`):
   ```bash
   python3 -m http.server 8000
   ```
2. Open `http://localhost:8000/` in the browser subagent and verify:
   - Zero console errors and zero uncaught page errors.
   - Zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
   - Test across key viewports when layout changed:
     - **Desktop** (`1280×800`)
     - **iPad Tablet** (`768×1024` and `1024×768`) — pay special attention to square grid boards (`track-beam-lab`, `cage-math`, `traffic-jam`, `shape-composer`, `shape-shifter`).
     - **Phone** (`390×844`) — confirm topbar, choice grids, picker docks, and sticky retry/correct feedback stay visible without scrolling or clipping.
   - Exercise the specific modified game(s) through at least 1 interactive move + Strategy Tip (confirm "Show Me How →" appears ONLY on games with real walkthroughs) + win transition (stays paused on solution with explicit Next/Finish button, no auto-advance) + Back to Home.
3. Stop any temporary local server if no longer needed (or keep running if the user asked for a preview).

## 4. Agent Meta-File Sync (Post-Processing Check)

Before concluding or committing substantive work:
- Review whether new invariants, module contracts, persisted fields, files, CSS sections, or test suites should be reflected in `AGENTS.md`, `.agents/skills/*/SKILL.md` (or `references/css-map.md`), or `js/types.js`.
- If `js/types.js` is modified, remember it is precached in `sw.js` `APP_SHELL` (bump `CACHE_NAME` and re-run `npm test`).
