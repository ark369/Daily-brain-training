/**
 * Performance, Scalability & Stress Regression Verification Suite (Zero Dependencies)
 * Guards against:
 * - CPU latency spikes in procedural puzzle generators / BFS solvers across all 16 games x 4 tiers
 * - Multi-year family state (6 kids, 365-730 days) hydration, date validation, and CRDT merge regressions
 * - Redundant localStorage.setItem writes on Home re-renders & pillar filter clicks
 * - Lazy progress-drawer hydration & persistent DOM reuse in high-interaction board games
 * - Telemetry cache consistency under rapid writes & external storage clears
 * - High-density Version 1..30 QR rendering latency & multi-session marathon stability
 */

import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { installMiniDom } from './helpers/mini_dom.mjs';

const { window, document, mainEl } = installMiniDom();

const { GAMES } = await import('../js/games/index.js');
const { solveTrafficJam, DEEP_RUSH_BANKS } = await import('../js/games/trafficJam.js');
const {
  isValidDateKey,
  hydrateState,
  loadState,
  recordRoundTelemetry,
  recordGameResult,
} = await import('../js/storage.js');
const { getEffectiveSkill, getDueReviewCount } = await import('../js/adaptive.js');
const { getDailyMix } = await import('../js/daily.js');
const { encodeSyncPayload, decodeSyncPayload, mergeStates } = await import('../js/sync.js');
const { renderQrSvg } = await import('../js/qr.js');
const {
  clearTelemetry,
  loadTelemetry,
  recordAppBoot,
  recordSessionStart,
  recordSessionComplete,
  recordGameScaffold,
  TELEMETRY_STORAGE_KEY,
} = await import('../js/telemetry.js');
const { renderHome } = await import('../js/ui/home.js');
const { runGameSession } = await import('../js/ui/session.js');

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

function makeHeavyProfile(id, tier, days = 365) {
  const completedDates = [];
  const dailyProgress = {};
  const baseDate = new Date(Date.UTC(2025, 0, 1));
  for (let i = 0; i < days; i++) {
    const key = new Date(baseDate.getTime() + i * 86400000).toISOString().slice(0, 10);
    completedDates.push(key);
    dailyProgress[key] = {
      doneGameIds: ['cube-architect', 'number-line', 'balance-lab', 'word-builder'],
      completed: true,
      mixIds: ['cube-architect', 'number-line', 'balance-lab', 'word-builder'],
      bonusDoneIds: i % 4 === 0 ? ['shape-shifter', 'cage-math'] : [],
    };
  }
  const factHistory = {};
  for (let a = 1; a <= 12; a++) {
    for (let b = 1; b <= 12; b++) {
      factHistory[`${a}x${b}`] = {
        box: ((a + b) % 5) + 1,
        attempts: 10,
        misses: a % 3,
        lastMs: 1800,
        avgMs: 2000,
        verifiedUntimed: true,
        dueDay: '2026-12-20',
        lastSeenDay: '2026-12-15',
        lastSeenAt: 1766000000000 + a * 100 + b,
      };
    }
  }
  const wordHistory = {};
  for (let i = 0; i < 400; i++) {
    wordHistory[`wb:t${tier}:word_${i}`] = {
      box: (i % 5) + 1,
      attempts: 5,
      misses: i % 2,
      dueDay: i % 4 === 0 ? '2026-12-20' : '2027-01-10',
      lastSeenDay: '2026-12-15',
      lastSeenAt: 1766000000000 + i,
    };
  }
  const gameSkills = {};
  const recentPuzzles = {};
  for (const g of GAMES) {
    gameSkills[g.meta.id] = {
      rating: tier + 0.82,
      seedRating: tier + 0.22,
      recentQualities: [0.9, 1, 0.85, 1, 0.95, 1, 0.8, 1],
      streakClean: 3,
      streakMiss: 0,
      highEdgeStreak: 0,
      lowEdgeStreak: 0,
      isRescue: false,
      roundsLogged: 120,
      lastPlayedDay: '2026-12-22',
      subtypeMastery: {
        subA: { box: 1, attempts: 4, misses: 2, dueDay: '2026-12-20', lastSeenDay: '2026-12-19' },
        subB: { box: 3, attempts: 8, misses: 1, dueDay: '2026-12-29', lastSeenDay: '2026-12-22' },
      },
      updatedAt: 1766400000000,
    };
    recentPuzzles[`${g.meta.id}:${tier}`] = Array.from({ length: 30 }, (_, k) => `sig:${k}:dummy`);
  }
  const roundHistory = Array.from({ length: 300 }, (_, i) => ({
    g: GAMES[i % GAMES.length].meta.id,
    t: tier,
    s: 'subA',
    ok: i % 5 !== 0,
    ms: 3500 + (i % 10) * 400,
    tip: i % 7 === 0,
    d: '2026-12-22',
  }));
  return {
    id,
    name: `Kid ${id}`,
    avatar: 'fox',
    tier,
    pillarTiers: {},
    readAloud: tier === 1,
    calmMode: tier === 1,
    labMode: tier === 4,
    completedDates,
    dailyProgress,
    gameStats: {},
    gameMastery: {},
    gameSkills,
    factHistory,
    wordHistory,
    rootHistory: {},
    recentPuzzles,
    roundHistory,
    unlockedBadges: ['daily-star', 'five-stars', 'fifteen-stars'],
    settingsUpdatedAt: 1766400000000,
    updatedAt: 1766400000000,
  };
}

// 1. Date validation fast-path exact equivalence (leap years, bounds, malformed strings)
await check('isValidDateKey fast integer parser matches calendar edge cases exactly', () => {
  const valid = ['2000-02-29', '2024-02-29', '2026-01-01', '2026-12-31', '2099-06-30', '2100-12-31'];
  const invalid = [
    '', null, undefined, 20260101, '2026-1-1', '2026/01/01', '1999-12-31', '2101-01-01',
    '2023-02-29', '2100-02-29', '2026-00-10', '2026-13-01', '2026-04-31', '2026-06-31',
    '2026-02-30', '2026-12-00', '2026-12-32', 'abcd-ef-gh', '2026-01-01 ', ' 2026-01-01',
  ];
  for (const d of valid) assert.equal(isValidDateKey(d), true, `Expected valid date: ${d}`);
  for (const d of invalid) assert.equal(isValidDateKey(d), false, `Expected invalid date: ${String(d)}`);
});

// 2. Traffic Jam BFS solver exactness & speed across all 56 deep 6x6 boards
await check('Traffic Jam flat-typed BFS solver matches all 56 deep bank boards rapidly', () => {
  const t0 = performance.now();
  let solvedCount = 0;
  for (const tier of [3, 4]) {
    for (const entry of DEEP_RUSH_BANKS[tier]) {
      const vehicles = entry.cars.map(([dir, len, fixed], id) => ({ id, dir, len, fixed }));
      const startPos = entry.cars.map(([, , , p]) => p);
      const res = solveTrafficJam(6, vehicles, startPos, 10000);
      assert.equal(res.solvable, true, `Board ${entry.id} must be solvable`);
      assert.equal(res.minMoves, entry.minMoves, `Board ${entry.id} minMoves mismatch`);
      assert.ok(res.firstMove && typeof res.firstMove.idx === 'number', `Board ${entry.id} missing firstMove`);
      // Verify maxDepth cutoff respects exact boundary
      if (entry.minMoves > 1) {
        const cut = solveTrafficJam(6, vehicles, startPos, 10000, entry.minMoves - 1);
        assert.equal(cut.solvable, false, `Board ${entry.id} must respect maxDepth cutoff`);
      }
      solvedCount += 1;
    }
  }
  const dt = performance.now() - t0;
  assert.equal(solvedCount, 56);
  assert.ok(dt < 1000, `56 deep 6x6 BFS solves took too long: ${dt.toFixed(1)}ms`);
});

// 3. All 16 games x 4 tiers (including hardest sub-stages) generator latency stress under heavy profile
await check('All 16 games x 4 tiers generate sessions within strict CPU latency budgets on heavy profiles', () => {
  const profilesByTier = {
    1: makeHeavyProfile('perf-t1', 1, 365),
    2: makeHeavyProfile('perf-t2', 2, 365),
    3: makeHeavyProfile('perf-t3', 3, 365),
    4: makeHeavyProfile('perf-t4', 4, 365),
  };

  for (const game of GAMES) {
    for (let tier = 1; tier <= 4; tier++) {
      const profile = profilesByTier[tier];
      const skill = getEffectiveSkill(profile, game.meta.id, game.meta.pillar, '2026-12-24');
      const runs = game.meta.id === 'traffic-jam' && tier === 2 ? 12 : 8;
      let totalMs = 0;
      let maxMs = 0;
      for (let i = 0; i < runs; i++) {
        const t0 = performance.now();
        const rounds = game.generateSession(tier, profile, skill);
        const dt = performance.now() - t0;
        totalMs += dt;
        if (dt > maxMs) maxMs = dt;
        assert.ok(Array.isArray(rounds) && rounds.length > 0, `${game.meta.id} T${tier} returned empty rounds`);
      }
      const avgMs = totalMs / runs;
      assert.ok(avgMs < 50, `${game.meta.id} T${tier} avg generation too slow: ${avgMs.toFixed(2)}ms`);
      assert.ok(maxMs < 200, `${game.meta.id} T${tier} max generation spike too slow: ${maxMs.toFixed(2)}ms`);
    }
  }
});

// 4. Multi-year 6-kid family state hydration, merge, daily scheduler & sync codec stress
await check('6-kid multi-year state hydrates, merges, schedules daily mixes, and encodes sync payloads within budget', async () => {
  const heavyState = {
    version: 2,
    activeProfileId: 'kid-1',
    soundEnabled: true,
    theme: 'studio',
    profiles: [
      makeHeavyProfile('kid-1', 1, 365),
      makeHeavyProfile('kid-2', 2, 365),
      makeHeavyProfile('kid-3', 3, 365),
      makeHeavyProfile('kid-4', 4, 365),
      makeHeavyProfile('kid-5', 2, 730),
      makeHeavyProfile('kid-6', 3, 730),
    ],
  };

  const json = JSON.stringify(heavyState);
  const tHyd0 = performance.now();
  const hA = hydrateState(JSON.parse(json));
  const hydMs = performance.now() - tHyd0;
  assert.ok(hA && hA.profiles.length === 6);
  assert.ok(hydMs < 200, `hydrateState(6-kid heavy) took ${hydMs.toFixed(1)}ms`);

  const hB = hydrateState(JSON.parse(json));
  hB.profiles[0].completedDates.push('2026-12-24');

  const tMerge0 = performance.now();
  const merged = mergeStates(hA, hB);
  const mergeMs = performance.now() - tMerge0;
  assert.equal(merged.summary.totals.addedStars, 1);
  assert.ok(mergeMs < 250, `mergeStates(6-kid heavy) took ${mergeMs.toFixed(1)}ms`);

  // Idempotency check under heavy state
  const again = mergeStates(merged.state, merged.state);
  assert.equal(again.summary.hasChanges, false, 'Heavy state merge must remain idempotent');

  // Single-profile sync stays fast even with 5 heavy sibling profiles
  const tSync0 = performance.now();
  const token = await encodeSyncPayload(hA, { scope: 'profile', profileId: 'kid-5' });
  const dec = await decodeSyncPayload(token);
  const syncMs = performance.now() - tSync0;
  assert.equal(dec.profiles.length, 1);
  assert.equal(dec.profiles[0].id, 'kid-5');
  assert.ok(syncMs < 250, `Single-profile sync encode+decode took ${syncMs.toFixed(1)}ms`);

  // Daily mix + due review scanning stays sub-millisecond per call
  const tMix0 = performance.now();
  for (let i = 0; i < 40; i++) {
    delete hA.profiles[4].dailyProgress['2026-12-24'];
    getDailyMix('2026-12-24', hA.profiles[4]);
    for (const g of GAMES) getDueReviewCount(hA.profiles[4], g.meta.id, '2026-12-24');
  }
  const mixAvg = (performance.now() - tMix0) / 40;
  assert.ok(mixAvg < 10, `Daily mix + 16 due scans avg too slow: ${mixAvg.toFixed(2)}ms`);
});

// 5. Home render eliminates redundant localStorage writes, lazily mounts closed drawer, and filters in-place
await check('Home avoids redundant localStorage writes, lazily mounts closed drawer, and filters grid in-place', () => {
  window.localStorage.clear();
  const state = loadState();
  const profile = state.profiles[0];

  let setItemCount = 0;
  const origSetItem = window.localStorage.setItem.bind(window.localStorage);
  window.localStorage.setItem = (k, v) => {
    setItemCount += 1;
    return origSetItem(k, v);
  };

  try {
    // First Home render locks today's daily mix (1 save expected)
    renderHome(mainEl, state, profile, 'all', {
      onSelectProfile: () => {},
      onFilterChange: () => {},
      onStartGame: () => {},
      onOpenSync: () => {},
    });
    assert.equal(setItemCount, 1, 'Initial Home render should persist newly locked daily mix once');

    // Closed progress drawer starts empty until opened (no wasted hidden keepsake SVGs)
    const drawerBody = mainEl.querySelector('#progress-drawer-body');
    assert.ok(drawerBody && drawerBody.hidden === true);
    assert.equal(drawerBody.children.length, 0, 'Closed progress drawer should lazily defer SVG/calendar markup');

    // Opening drawer populates it immediately
    mainEl.querySelector('#btn-toggle-progress').click();
    assert.equal(drawerBody.hidden, false);
    assert.ok(drawerBody.children.length > 0, 'Opening drawer must populate calendar & shelf');
    // Close drawer back to default state for subsequent tests
    mainEl.querySelector('#btn-toggle-progress').click();
    assert.equal(drawerBody.hidden, true);

    // Subsequent Home re-render & all 5 filter clicks must perform ZERO redundant localStorage writes
    setItemCount = 0;
    renderHome(mainEl, state, profile, 'all', {
      onSelectProfile: () => {},
      onFilterChange: () => {},
      onStartGame: () => {},
      onOpenSync: () => {},
    });
    assert.equal(setItemCount, 0, 'Re-rendering Home when daily mix is already locked must not rewrite localStorage');

    const dailyHeroBefore = mainEl.querySelector('.daily-hero');
    for (const f of ['visualize', 'compute', 'analyze', 'wordcraft', 'all']) {
      mainEl.querySelector(`[data-filter="${f}"]`).click();
      const expectedCount = f === 'all' ? 16 : 4;
      assert.equal(mainEl.querySelectorAll('[data-free-game]').length, expectedCount, `Filter ${f} count mismatch`);
    }
    assert.equal(mainEl.querySelector('.daily-hero'), dailyHeroBefore, 'Filter clicks must update grid in-place without rebuilding Home');
    assert.equal(setItemCount, 0, 'Filter clicks must not trigger localStorage writes');
  } finally {
    window.localStorage.setItem = origSetItem;
  }
});

// 6. Telemetry cache stays fast under burst events and invalidates on external localStorage changes
await check('Telemetry cache accelerates event bursts and invalidates cleanly on external storage changes', () => {
  window.localStorage.clear();
  clearTelemetry();

  const t0 = performance.now();
  recordAppBoot();
  for (let i = 0; i < 60; i++) {
    recordSessionStart('cage-math', { isDailyMix: true });
    recordGameScaffold('cage-math', 'tip');
    recordGameScaffold('cage-math', 'retry');
    recordSessionComplete('cage-math', {});
  }
  const dt = performance.now() - t0;
  assert.ok(dt < 300, `241 telemetry events took too long: ${dt.toFixed(1)}ms`);

  const tel = loadTelemetry();
  assert.equal(tel.games['cage-math'].st, 60);
  assert.equal(tel.games['cage-math'].co, 60);
  assert.equal(tel.games['cage-math'].ti, 60);

  // External clear must immediately invalidate cache
  window.localStorage.removeItem(TELEMETRY_STORAGE_KEY);
  const afterClear = loadTelemetry();
  assert.equal(afterClear.feat.opens, 0, 'External localStorage removal must invalidate telemetry cache');
  assert.equal(Object.keys(afterClear.games).length, 0);
});

// 7. Persistent DOM cell reuse in Cage Math & Track/Beam Lab (zero full-board teardown on clicks)
await check('Cage Math and Track/Beam Lab reuse persistent grid cell buttons across moves', () => {
  const state = loadState();
  const profile = state.profiles[0];

  // Cage Math
  const cageGame = GAMES.find((g) => g.meta.id === 'cage-math');
  const cageRounds = cageGame.generateSession(2, profile);
  const cageMount = document.createElement('div');
  mainEl.innerHTML = '';
  mainEl.appendChild(cageMount);
  const cleanups = [];
  cageGame.renderRound(cageMount, cageRounds[0], {
    profile,
    skill: { rating: 2.5, tier: 2, subStage: 2 },
    playClick: () => {},
    playCorrect: () => {},
    playRetry: () => {},
    playSwitch: () => {},
    speakRule: () => {},
    registerCleanup: (fn) => cleanups.push(fn),
    setPrompt: () => {},
    onCorrect: () => {},
    onRetry: () => {},
    clearFeedback: () => {},
  });
  const cellsBefore = Array.from(cageMount.querySelectorAll('.cm-cell'));
  assert.ok(cellsBefore.length >= 9);
  for (let i = 0; i < Math.min(6, cellsBefore.length); i++) {
    cellsBefore[i].click();
  }
  const cellsAfter = Array.from(cageMount.querySelectorAll('.cm-cell'));
  assert.equal(cellsAfter.length, cellsBefore.length);
  for (let i = 0; i < cellsBefore.length; i++) {
    assert.equal(cellsAfter[i], cellsBefore[i], 'Cage Math must reuse persistent cell button DOM nodes');
  }
  cleanups.forEach((fn) => fn());
  cleanups.length = 0;

  // Track & Beam Lab (test both Track and Beam modes)
  const tblGame = GAMES.find((g) => g.meta.id === 'track-beam-lab');
  for (const tier of [1, 3]) {
    const tblRounds = tblGame.generateSession(tier, profile);
    const tblMount = document.createElement('div');
    mainEl.innerHTML = '';
    mainEl.appendChild(tblMount);
    tblGame.renderRound(tblMount, tblRounds[0], {
      profile,
      skill: { rating: tier + 0.5, tier, subStage: 2 },
      playClick: () => {},
      playCorrect: () => {},
      playRetry: () => {},
      playSwitch: () => {},
      speakRule: () => {},
      registerCleanup: (fn) => cleanups.push(fn),
      setPrompt: () => {},
      onCorrect: () => {},
      onRetry: () => {},
      clearFeedback: () => {},
    });
    const tblBefore = Array.from(tblMount.querySelectorAll('.tbl-cell'));
    assert.ok(tblBefore.length >= 9);
    const rotatable = tblBefore.find((b) => !b.disabled);
    if (rotatable) rotatable.click();
    const tblAfter = Array.from(tblMount.querySelectorAll('.tbl-cell'));
    assert.equal(tblAfter.length, tblBefore.length);
    for (let i = 0; i < tblBefore.length; i++) {
      assert.equal(tblAfter[i], tblBefore[i], `Track/Beam T${tier} must reuse persistent cell button DOM nodes`);
    }
    cleanups.forEach((fn) => fn());
    cleanups.length = 0;
  }
});

// 8. High-density QR encoder stress (Versions 1..30)
await check('QR encoder renders compact valid SVGs rapidly up to Version 30 capacity', () => {
  for (const len of [64, 400, 1000, 1650]) {
    const payload = 'https://ark369.github.io/Daily-brain-training/#sync=' + 'X'.repeat(len);
    const t0 = performance.now();
    const res = renderQrSvg(payload);
    const dt = performance.now() - t0;
    assert.ok(res.svg.startsWith('<svg') && res.svg.endsWith('</svg>'));
    assert.ok(res.version >= 1 && res.version <= 30);
    assert.ok(dt < 120, `QR render for ${payload.length} bytes (V${res.version}) took ${dt.toFixed(1)}ms`);
  }
});

// 9. Multi-session marathon stability: 32 game sessions, bounded telemetry buffers & zero global listener leaks
await check('32-session marathon leaks zero global listeners and enforces bounded storage buffers', () => {
  window.localStorage.clear();
  const state = loadState();
  const profile = state.profiles[1];

  for (let cycle = 0; cycle < 2; cycle++) {
    for (const game of GAMES) {
      const cleanup = runGameSession(
        mainEl,
        state,
        profile,
        game,
        { isDailyMix: false, dailyGames: [] },
        {
          onExitHome: () => {},
          onStartGame: () => {},
          onToggleSound: () => true,
        }
      );
      cleanup();
      assert.equal(window.listenerCount(), 0, `Window listener leak after ${game.meta.id}`);
      assert.equal(document.listenerCount(), 0, `Document listener leak after ${game.meta.id}`);

      // Simulate logged rounds & results to stress caps
      for (let r = 0; r < 12; r++) {
        recordRoundTelemetry(state, profile.id, {
          gameId: game.meta.id,
          tier: profile.tier,
          subtype: 'stress',
          firstTry: r % 2 === 0,
          timeMs: 3200,
          usedTip: false,
          todayKey: '2026-12-24',
        });
      }
      recordGameResult(state, profile.id, {
        gameId: game.meta.id,
        correct: 4,
        attempts: 5,
        todayKey: '2026-12-24',
      });
    }
  }

  assert.ok(profile.roundHistory.length <= 300, `roundHistory exceeded 300 cap: ${profile.roundHistory.length}`);
  for (const [scope, list] of Object.entries(profile.recentPuzzles || {})) {
    assert.ok(list.length <= 30, `recentPuzzles[${scope}] exceeded 30 cap: ${list.length}`);
  }
});

console.log(`ALL ${passed} PERFORMANCE & STRESS VERIFICATION CHECKS PASSED!`);
