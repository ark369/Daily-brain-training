/**
 * Headless UI Smoke, Worked-Example & Global Listener-Leak Verification Suite
 * Exercises real DOM rendering & teardown paths across:
 * - Home screen (Sprout, Explorer, Challenger, Trailblazer Lab View)
 * - Parent Corner modal (all 3 tabs + Escape teardown)
 * - Sync Device & Incoming Merge modals (including async-close race guard)
 * - Full Session Shell + all 16 mini-games across all 4 tiers (64 mounts),
 *   including Strategy Tip, Show Me How worked examples, and zero leaked listeners
 * - Regression checks for composable registerCleanup and Word Builder drag cleanup
 */

import assert from 'node:assert/strict';
import { installMiniDom } from './helpers/mini_dom.mjs';

const { window, document, mainEl, modalRoot } = installMiniDom();

const { GAMES } = await import('../js/games/index.js');
const { loadState, addProfile } = await import('../js/storage.js');
const { renderHome } = await import('../js/ui/home.js');
const { runGameSession } = await import('../js/ui/session.js');
const { openParentModal } = await import('../js/ui/parent.js');
const { openSyncModal, openIncomingSyncModal } = await import('../js/ui/syncModal.js');
const { openFeedbackModal } = await import('../js/ui/feedbackModal.js');
const { encodeSyncPayload, decodeSyncPayload } = await import('../js/sync.js');
const { buildFeedbackSnapshot, encodeFeedbackSnapshot } = await import('../js/telemetry.js');
const { setGameSkillOverride, seedRatingForTier } = await import('../js/adaptive.js');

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

function assertZeroGlobalListeners(context) {
  assert.equal(
    window.listenerCount(),
    0,
    `${context}: leaked window listeners: ${JSON.stringify(window.listenerSummary())}`
  );
  assert.equal(
    document.listenerCount(),
    0,
    `${context}: leaked document listeners: ${JSON.stringify(document.listenerSummary())}`
  );
}

// 1. Home screen renders cleanly across standard & Lab View profiles and interactive controls work
await check('Home screen renders cleanly across all 4 tiers (including Lab View) with zero leaked listeners', () => {
  const state = loadState();
  const t4 = addProfile(state, { name: 'Trailblazer <Test>', avatar: 'wolf', tier: 4 });
  assert.equal(t4.labMode, true);

  let startedGame = null;
  let selectedFilter = null;
  for (const profile of state.profiles) {
    renderHome(mainEl, state, profile, 'all', {
      onSelectProfile: () => {},
      onFilterChange: (f) => { selectedFilter = f; },
      onStartGame: (id) => { startedGame = id; },
      onOpenSync: () => {},
    });
    assert.ok(mainEl.children.length > 0, `Home rendered empty for ${profile.id}`);
    // Verify profile name is HTML-escaped (no raw <Test> tag injected)
    if (profile.id === t4.id) {
      assert.equal(mainEl.querySelector('test'), null, 'Profile name must be escaped in Home HTML');
    }
    const toggleBtn = mainEl.querySelector('#btn-toggle-progress');
    if (toggleBtn) toggleBtn.click();
    const startBtn = mainEl.querySelector('#btn-start-daily');
    if (startBtn) startBtn.click();
    const filterBtn = mainEl.querySelector('[data-filter="visualize"]');
    if (filterBtn) filterBtn.click();
  }
  assert.ok(startedGame, 'Clicking Start Mix should trigger onStartGame');
  assert.equal(selectedFilter, 'visualize', 'Clicking filter pill should trigger onFilterChange');
  assertZeroGlobalListeners('renderHome');
});

// 2. Parent Corner modal mounts all 3 tabs and cleans up Escape listener
await check('Parent Corner modal renders all 3 tabs and tears down cleanly with zero leaked listeners', () => {
  const state = loadState();
  let updated = 0;
  openParentModal(modalRoot, state, {
    onToast: () => {},
    onStateUpdated: () => { updated += 1; },
  });
  assert.ok(modalRoot.querySelector('#parent-backdrop'), 'Parent modal backdrop missing');

  // Switch through all tabs
  for (const tab of ['progress', 'science', 'profiles']) {
    const btn = modalRoot.querySelector(`[data-ptab="${tab}"]`);
    assert.ok(btn, `Parent tab button "${tab}" missing`);
    btn.click();
    assert.ok(modalRoot.querySelector('.parent-section'), `Tab "${tab}" rendered empty`);
  }

  // Close via Escape
  window.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(modalRoot.innerHTML, '', 'Escape should clear modalRoot');
  assert.equal(updated, 1, 'Closing Parent modal should notify onStateUpdated');
  assertZeroGlobalListeners('openParentModal');
});

// 3. Sync modal async-close race guard & Incoming Merge modal lifecycle
await check('Sync modals render cleanly, guard against async-close race, and leak zero listeners', async () => {
  const state = loadState();
  const profile = state.profiles[0];

  // Open sync modal and IMMEDIATELY close before async encodeSyncPayload resolves
  openSyncModal(modalRoot, state, profile, { onToast: () => {}, onStateUpdated: () => {} });
  assert.ok(modalRoot.querySelector('#sync-backdrop'), 'Sync modal should render immediately');
  modalRoot.querySelector('#btn-close-sync').click();
  assert.equal(modalRoot.innerHTML, '', 'Closing sync modal should clear modalRoot');

  // Wait for background encodeSyncPayload promise to settle
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(
    modalRoot.innerHTML,
    '',
    'Async refreshSyncArtifact must NOT resurrect a closed sync modal'
  );
  assertZeroGlobalListeners('openSyncModal early close');

  // Now open Incoming Sync Modal with a real decoded payload and close cleanly
  const token = await encodeSyncPayload(state, { scope: 'profile', profileId: profile.id });
  const incoming = await decodeSyncPayload(token);
  openIncomingSyncModal(modalRoot, state, incoming, { onToast: () => {}, onStateUpdated: () => {} });
  assert.ok(modalRoot.querySelector('#sync-in-backdrop'), 'Incoming sync modal should render');
  assert.ok(modalRoot.querySelector('#btn-confirm-merge'), 'Merge CTA should render');
  window.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(modalRoot.innerHTML, '');
  assertZeroGlobalListeners('openIncomingSyncModal');
});

// 3b. Usage Feedback modal lifecycle, async-close guard, Analyze tab & XSS escaping
await check('Usage Feedback modal renders Share & Analyze tabs, escapes notes, guards async close, and leaks zero listeners', async () => {
  const state = loadState();
  openFeedbackModal(modalRoot, state, { onToast: () => {}, onClose: () => {} });
  assert.ok(modalRoot.querySelector('#fb-backdrop'), 'Feedback modal backdrop missing');
  modalRoot.querySelector('#btn-close-fb').click();
  assert.equal(modalRoot.innerHTML, '', 'Closing feedback modal should clear modalRoot');
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(modalRoot.innerHTML, '', 'Async snapshot encode must not resurrect closed modal');
  assertZeroGlobalListeners('openFeedbackModal early close');

  // Reopen, wait for snapshot generation, switch to Analyze tab, analyze a token containing HTML tags in note
  const packed = buildFeedbackSnapshot(state, { note: 'Hello <img src=x> friend!' });
  const tok = await encodeFeedbackSnapshot(packed);

  openFeedbackModal(modalRoot, state, { onToast: () => {}, onClose: () => {} });
  await new Promise((r) => setTimeout(r, 30));
  const preview = modalRoot.querySelector('#fb-message-preview');
  assert.ok(preview && preview.value.includes('DTS-FB1:'), 'Share preview should contain DTS-FB1 token');

  modalRoot.querySelector('[data-fbtab="analyze"]').click();
  const pasteInput = modalRoot.querySelector('#fb-paste-input');
  assert.ok(pasteInput, 'Paste input missing on Analyze tab');
  pasteInput.value = `WhatsApp msg: ${tok}`;
  pasteInput.dispatchEvent({ type: 'input' });
  modalRoot.querySelector('#btn-fb-analyze').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(modalRoot.querySelector('.fb-report'), 'Aggregated report should render after analyzing token');
  assert.equal(modalRoot.querySelector('img'), null, 'Note HTML must be escaped in rendered report');

  window.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(modalRoot.innerHTML, '');
  assertZeroGlobalListeners('openFeedbackModal analyze close');
});

// 4. All 16 games × all 4 tiers mount inside runGameSession, show Tip & Worked Example, and clean up with zero leaks
for (const game of GAMES) {
  await check(`${game.meta.id}: renders & cleans up cleanly across all 4 tiers (including Tip & Worked Example)`, () => {
    const state = loadState();
    const profile = state.profiles[0];

    for (let tier = 1; tier <= 4; tier++) {
      profile.tier = tier;
      profile.labMode = tier === 4;
      setGameSkillOverride(profile, game.meta.id, seedRatingForTier(tier, 2), game.meta.pillar);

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

      const mountEl = mainEl.querySelector('#round-mount');
      assert.ok(mountEl && mountEl.children.length > 0, `${game.meta.id} T${tier}: #round-mount rendered empty`);

      // Exercise Strategy Tip & Worked Example drawer when present
      const tipBtn = mainEl.querySelector('#btn-strategy-tip');
      if (tipBtn && !tipBtn.hidden) {
        tipBtn.click();
        const workedBtn = mainEl.querySelector('#btn-worked-example');
        if (workedBtn && !workedBtn.hidden) {
          workedBtn.click();
          const workedBox = mainEl.querySelector('#worked-example-box');
          assert.ok(workedBox && !workedBox.hidden && workedBox.children.length > 0, `${game.meta.id} T${tier}: worked example box empty`);
        }
      }

      // Tear down session and verify ZERO leaked listeners on window or document
      cleanup();
      assertZeroGlobalListeners(`${game.meta.id} tier ${tier}`);

      // Also mount every individual round variant produced in a session (e.g. Round 5 Function Machine, Reverse Build, Cube Nets)
      const allRounds = game.generateSession(tier, profile);
      for (let rIdx = 0; rIdx < allRounds.length; rIdx++) {
        const round = allRounds[rIdx];
        const cleanups = [];
        const mount = document.createElement('div');
        mainEl.innerHTML = '';
        mainEl.appendChild(mount);
        game.renderRound(mount, round, {
          profile,
          skill: { tier, subStage: 2, rating: seedRatingForTier(tier, 2), isRescue: false, dueSubtypes: [] },
          playClick: () => {},
          playCorrect: () => {},
          playRetry: () => {},
          playSwitch: () => {},
          speakRule: () => {},
          registerCleanup: (fn) => { if (typeof fn === 'function') cleanups.push(fn); },
          setPrompt: () => {},
          onCorrect: () => {},
          onRetry: () => {},
          clearFeedback: () => {},
          onCustomComplete: () => {},
        });
        assert.ok(mount.children.length > 0, `${game.meta.id} T${tier} round[${rIdx}] rendered empty`);
        if (typeof game.renderWorkedExample === 'function') {
          const exBox = document.createElement('div');
          game.renderWorkedExample(exBox, round);
          assert.ok(exBox.children.length > 0 || exBox.textContent.trim().length > 0, `${game.meta.id} T${tier} round[${rIdx}] worked example empty`);
        }
        for (const fn of cleanups) fn();
        assertZeroGlobalListeners(`${game.meta.id} T${tier} round[${rIdx}]`);
      }
    }
  });
}

// 5. Regression: session.js registerCleanup is composable (never drops earlier cleanups)
await check('Session registerCleanup runs all registered callbacks even when multiple are registered', () => {
  const state = loadState();
  const profile = state.profiles[0];
  const ran = [];
  const dummyGame = {
    meta: {
      id: 'cube-architect',
      title: 'Cleanup Probe',
      pillar: 'visualize',
      pillarLabel: 'Visualize',
      shortDesc: 'Test',
      scienceNote: 'Test',
      timed: false,
    },
    generateSession: () => [{ prompt: 'Test prompt', strategyTip: 'Test tip' }],
    renderRound: (container, _round, callbacks) => {
      const div = document.createElement('div');
      container.appendChild(div);
      callbacks.registerCleanup(() => {
        ran.push('first');
        throw new Error('simulated failure');
      });
      callbacks.registerCleanup(() => {
        ran.push('second');
      });
    },
  };

  const cleanup = runGameSession(
    mainEl,
    state,
    profile,
    dummyGame,
    {},
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );
  cleanup();
  assert.deepEqual(ran, ['first', 'second'], 'All registered cleanups must execute in order');
  assertZeroGlobalListeners('composable registerCleanup');
});

// 6. Regression: Word Builder mid-drag teardown cleans up window pointer listeners & drag ghost
await check('Word Builder cleans up pointer drag listeners and drag ghost if exited mid-drag', () => {
  const wbMod = GAMES.find((g) => g.meta.id === 'word-builder');
  const state = loadState();
  const profile = state.profiles[0];
  profile.tier = 2;
  setGameSkillOverride(profile, 'word-builder', 2.4, 'wordcraft');

  const cleanup = runGameSession(
    mainEl,
    state,
    profile,
    wbMod,
    {},
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );

  const woodTile = mainEl.querySelector('.wb-wood-tile');
  assert.ok(woodTile, 'Expected .wb-wood-tile in Tier 2 Word Builder');

  // Begin pointer drag far enough (>8px) to spawn .wb-drag-ghost on document.body
  woodTile.dispatchEvent({ type: 'pointerdown', pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
  window.dispatchEvent({ type: 'pointermove', clientX: 60, clientY: 60 });
  assert.ok(document.body.querySelector('.wb-drag-ghost'), 'Drag ghost should exist while dragging');

  // Exit session mid-drag without releasing pointer
  cleanup();
  assert.equal(document.body.querySelector('.wb-drag-ghost'), null, 'Drag ghost must be removed on cleanup');
  assertZeroGlobalListeners('word-builder mid-drag exit');
});

console.log(`ALL ${passed} UI SMOKE & LIFECYCLE VERIFICATION CHECKS PASSED!`);
