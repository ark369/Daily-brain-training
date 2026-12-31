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

  // Exercise tucked-away Experimental Themes picker inside Kids & Settings tab
  const themeDetails = modalRoot.querySelector('#theme-lab-details');
  assert.ok(themeDetails, 'Experimental Themes disclosure missing in Parent Corner');
  const editorialBtn = modalRoot.querySelector('[data-theme-pick="editorial"]');
  assert.ok(editorialBtn, 'Open Paper theme option missing');
  editorialBtn.click();
  assert.equal(state.theme, 'editorial', 'Clicking theme option should update state.theme');
  assert.equal(document.documentElement.getAttribute('data-theme'), 'editorial', 'Theme should apply to documentElement');
  const studioBtn = modalRoot.querySelector('[data-theme-pick="studio"]');
  assert.ok(studioBtn, 'Default studio theme option missing');
  studioBtn.click();
  assert.equal(state.theme, 'studio', 'Clicking default theme should restore studio');
  assert.equal(document.documentElement.getAttribute('data-theme'), null, 'Default studio theme should clear data-theme attribute');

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

// 7. Regression: Session retry cooldown blocks rapid click-spamming & queues 1 isomorphic follow-up after 2 misses
await check('Session retry cooldown blocks rapid clicks during reflection pause and queues 1 isomorphic follow-up on elimination', () => {
  const state = loadState();
  const profile = state.profiles[0];
  let wrongClicksProcessed = 0;

  const probeGame = {
    meta: {
      id: 'cube-architect',
      title: 'Cooldown Probe',
      pillar: 'visualize',
      pillarLabel: 'Visualize',
      shortDesc: 'Test',
      scienceNote: 'Test',
      timed: false,
    },
    generateSession: () => [
      { kind: 'probe', subkind: 'probe-a', signature: 'sig-1', prompt: 'Pick the answer', strategyTip: 'Think carefully!' },
      { kind: 'probe', subkind: 'probe-a', signature: 'sig-2', prompt: 'Fresh isomorphic round', strategyTip: 'Think carefully!' },
    ],
    renderRound: (container, round, callbacks) => {
      const btnWrong = document.createElement('button');
      btnWrong.type = 'button';
      btnWrong.id = 'btn-wrong';
      btnWrong.className = 'choice-btn';
      btnWrong.textContent = 'Wrong';
      btnWrong.addEventListener('click', () => {
        wrongClicksProcessed += 1;
        callbacks.onRetry('Pause and double-check your reasoning!');
      });

      const btnSkip = document.createElement('button');
      btnSkip.type = 'button';
      btnSkip.id = 'btn-skip-cooldown';
      btnSkip.textContent = 'Remind';
      btnSkip.addEventListener('click', () => {
        callbacks.onRetry('Fill every square first!', { skipCooldown: true });
      });

      const btnForce = document.createElement('button');
      btnForce.type = 'button';
      btnForce.id = 'btn-force-followup';
      btnForce.textContent = 'Binary Miss';
      btnForce.addEventListener('click', () => {
        callbacks.onRetry('Fold it mentally first!', { forceFollowUp: true });
      });

      container.appendChild(btnWrong);
      container.appendChild(btnSkip);
      container.appendChild(btnForce);
    },
  };

  const cleanup = runGameSession(
    mainEl,
    state,
    profile,
    probeGame,
    {},
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );

  const mountEl = mainEl.querySelector('#round-mount');
  const dotsBefore = mainEl.querySelectorAll('#session-progress-dots .progress-dot').length;
  assert.equal(dotsBefore, 2, 'Should start with 2 progress dots');

  // Non-miss validation reminder (skipCooldown: true) must NOT lock mount
  mainEl.querySelector('#btn-skip-cooldown').click();
  assert.equal(mountEl.classList.contains('is-retry-cooling'), false, 'skipCooldown reminder must not activate retry cooldown');

  // First real wrong click activates cooldown
  mainEl.querySelector('#btn-wrong').click();
  assert.equal(wrongClicksProcessed, 1);
  assert.equal(mountEl.classList.contains('is-retry-cooling'), true, 'Real wrong click must activate .is-retry-cooling');
  assert.ok(mainEl.querySelector('.retry-cooldown-bar'), 'Cooldown progress bar should render inside retry banner');

  // Immediate spam click while cooling MUST be intercepted by capture guard on #round-mount
  mainEl.querySelector('#btn-wrong').click();
  assert.equal(wrongClicksProcessed, 1, 'Spam click during cooldown must be blocked before reaching choice button');
  const retryBanner = mainEl.querySelector('.feedback-banner.retry');
  assert.ok(
    retryBanner && retryBanner.classList.contains('is-pace-pulsed') && retryBanner.getAttribute('data-pace-guarded') === 'true',
    'Blocked spam click should trigger visual pace pulse without extra scolding text'
  );

  // Keyboard 1 shortcut must also be blocked while cooling
  window.dispatchEvent({ type: 'keydown', key: '1', target: document.body });
  assert.equal(wrongClicksProcessed, 1, 'Keyboard shortcut during cooldown must also be blocked');

  // Exit mid-cooldown: must clean up timers and global listeners cleanly
  cleanup();
  assertZeroGlobalListeners('session retry cooldown mid-exit');

  // Verify forceFollowUp queues 1 isomorphic follow-up round and updates progress dots
  const cleanup2 = runGameSession(
    mainEl,
    state,
    profile,
    probeGame,
    {},
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );
  mainEl.querySelector('#btn-force-followup').click();
  const dotsAfter = mainEl.querySelectorAll('#session-progress-dots .progress-dot').length;
  assert.equal(dotsAfter, 3, 'forceFollowUp must append 1 fresh isomorphic follow-up round to session dots');
  cleanup2();
  assertZeroGlobalListeners('session forceFollowUp');
});

// 8. Regression: Shape Shifter Predict Rotate retry feedback is strictly neutral (never leaks flipped vs rotated)
await check('Shape Shifter Predict Rotate wrong-answer message never leaks whether the card is a flipped impostor', () => {
  const ssMod = GAMES.find((g) => g.meta.id === 'shape-shifter');
  const state = loadState();
  const profile = state.profiles[0];

  let flippedRound = null;
  let rotatedRound = null;
  for (let i = 0; i < 60 && (!flippedRound || !rotatedRound); i++) {
    for (const r of ssMod.generateSession(3, profile)) {
      if (r.kind === 'rotate' && r.predictFirst && r.canBeFlipped) {
        if (r.isFlippedImpostor && !flippedRound) flippedRound = r;
        if (!r.isFlippedImpostor && !rotatedRound) rotatedRound = r;
      }
    }
  }
  assert.ok(flippedRound && rotatedRound, 'Should generate both flipped and rotated predict-rotate rounds on Tier 3');

  const runWrongSpin = (round) => {
    const msgs = [];
    const mount = document.createElement('div');
    mainEl.innerHTML = '';
    mainEl.appendChild(mount);
    const cleanups = [];
    ssMod.renderRound(mount, round, {
      profile,
      skill: { tier: 3, subStage: 2, rating: 3.3, isRescue: false, dueSubtypes: [] },
      playClick: () => {},
      playCorrect: () => {},
      playRetry: () => {},
      playSwitch: () => {},
      speakRule: () => {},
      registerCleanup: (fn) => cleanups.push(fn),
      setPrompt: () => {},
      onCorrect: () => {},
      onRetry: (msg) => msgs.push(msg),
      clearFeedback: () => {},
    });
    // Click a guaranteed-wrong spin option (not 'flip' and not the expected rotation)
    const btns = mount.querySelectorAll('.choice-btn');
    assert.ok(btns.length === 4, 'Predict Rotate with flip option should render 4 choice buttons');
    // Option order is [90° CW (idx 0), 180° (idx 1), 90° CCW (idx 2), Flipped (idx 3)]
    const wrongSpinIdx = round.isFlippedImpostor
      ? 0
      : round.turnsNeededCW === 1
        ? 1
        : 0;
    btns[wrongSpinIdx].click();
    cleanups.forEach((fn) => fn());
    return msgs[0] || '';
  };

  const msgFlipped = runWrongSpin(flippedRound);
  const msgRotated = runWrongSpin(rotatedRound);
  assert.ok(msgFlipped.length > 0 && msgRotated.length > 0, 'Both wrong spin answers should produce coaching feedback');
  assert.equal(
    msgFlipped,
    msgRotated,
    `Predict Rotate wrong-spin message must be identical whether flipped or rotated: flipped="${msgFlipped}" vs rotated="${msgRotated}"`
  );
  assertZeroGlobalListeners('shape-shifter predict-rotate neutrality');
});

// 9. Regression: Fact Studio Untimed Mastery Miss #1 coaches strategy without revealing exact answer or falsely verifying the fact
await check('Fact Studio Untimed Mastery Miss #1 does not spoil exact answer and keeps missed fact unverified', () => {
  const fsMod = GAMES.find((g) => g.meta.id === 'fact-studio');
  const kid = {
    id: 'fs-probe-kid',
    tier: 2,
    calmMode: true,
    factHistory: {},
    wordHistory: {},
    gameStats: {},
    recentPuzzles: {},
  };
  const round = fsMod.generateSession(2, kid)[0];
  assert.equal(round.useTimedSprint, false, 'Must run untimed mastery mode');

  const mount = document.createElement('div');
  mainEl.innerHTML = '';
  mainEl.appendChild(mount);
  const cleanups = [];

  fsMod.renderRound(mount, round, {
    profile: kid,
    skill: { tier: 2, subStage: 2, rating: 2.3, isRescue: false, dueSubtypes: [] },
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
    onCustomComplete: () => {},
  });

  const tapNumber = (keypadSel, num) => {
    for (const ch of String(num)) {
      const kBtn = mount.querySelector(`${keypadSel} [data-key="${ch}"]`);
      assert.ok(kBtn, `Expected digit key ${ch} in ${keypadSel}`);
      kBtn.click();
    }
    const goBtn = mount.querySelector(`${keypadSel} [data-key="Go"]`);
    assert.ok(goBtn, `Expected Go key in ${keypadSel}`);
    goBtn.click();
  };

  // Complete the 3 warmups cleanly
  for (let w = 0; w < 3; w++) {
    tapNumber('#warmup-keypad', round.warmups[w].answer);
    const nextWarmup = mount.querySelector('#btn-warmup-next');
    assert.ok(nextWarmup, `Warmup ${w} should render #btn-warmup-next after correct answer`);
    nextWarmup.click();
  }

  // Click Start Practice button
  const startBtn = mount.querySelector('#btn-start-fluency');
  assert.ok(startBtn, 'Fact Studio transition should render #btn-start-fluency');
  startBtn.click();

  const firstFact = round.fluencyQueue[0];
  const wrongGuess = firstFact.answer + 3;

  // Submit Miss #1 via untimed keypad
  tapNumber('#fact-keypad', wrongGuess);

  const fbEl = mount.querySelector('#fluency-feedback');
  const fbText = fbEl ? fbEl.textContent : '';
  assert.ok(fbText.length > 0, 'Miss #1 should render coaching feedback in #fluency-feedback');
  assert.equal(
    new RegExp(`=\\s*${firstFact.answer}\\b`).test(fbText),
    false,
    `Fact Studio Miss #1 must NOT reveal exact answer (${firstFact.answer}): "${fbText}"`
  );
  assert.equal(
    Boolean(kid.factHistory[firstFact.factKey]?.verifiedUntimed),
    false,
    'Missed fact must NOT be marked verifiedUntimed'
  );

  cleanups.forEach((fn) => fn());
  assertZeroGlobalListeners('fact-studio miss #1 non-spoiler');
});

// 10. Regression: Low-noise mobile-first session invariants (honest scaffolding, learner-paced advance, win flourishes, zero post-game text follow-ups)
await check('Session hides fake worked examples, pauses on win with visual flourishes, omits reflection/teach-back follow-ups, and uses compact mid-mix handoff', () => {
  const state = loadState();
  const profile = state.profiles[1]; // Explorer (Tier 2, rating >= 2.0)
  profile.tier = 2;
  setGameSkillOverride(profile, 'cube-architect', 2.4, 'visualize');

  let emitWin = null;
  const miniGameA = {
    meta: {
      id: 'cube-architect',
      title: 'Visual Probe',
      pillar: 'visualize',
      pillarLabel: 'Visualize',
      shortDesc: 'Test',
      scienceNote: 'Test',
      timed: false,
    },
    // No workedSteps and no renderWorkedExample -> Show Me How MUST stay hidden!
    generateSession: () => [
      { kind: 'visual', signature: 'v1', prompt: 'Round 1', strategyTip: 'Short tip.' },
      { kind: 'concept', signature: 'v2', prompt: 'Round 2', strategyTip: 'Short tip.' },
    ],
    renderRound: (container, round, callbacks) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btn-solve';
      btn.textContent = 'Solve';
      btn.addEventListener('click', () => {
        callbacks.onCorrect(true, round.kind === 'concept' ? 'Rule: × 2' : 'Exact match!');
      });
      emitWin = () => btn.click();
      container.appendChild(btn);
    },
  };
  const miniGameB = {
    meta: {
      id: 'number-line',
      title: 'Next Mix Game',
      pillar: 'compute',
      pillarLabel: 'Compute',
      shortDesc: 'Test',
      scienceNote: 'Test',
      timed: false,
    },
    generateSession: () => [{ prompt: 'Next', strategyTip: 'Tip' }],
    renderRound: (c) => { c.appendChild(document.createElement('div')); },
  };

  const cleanup = runGameSession(
    mainEl,
    state,
    profile,
    miniGameA,
    { isDailyMix: true, dailyGames: [miniGameA, miniGameB] },
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );

  // 1) No fake Show Me How button when game has no workedSteps / renderWorkedExample
  const workedBtn = mainEl.querySelector('#btn-worked-example');
  assert.ok(workedBtn && workedBtn.hidden, 'Show Me How must stay hidden when game has no walkthrough');

  // 2) Visual win: pauses manually with win flourishes, schedules zero auto-advance timers, and renders NO reflection card
  let timersScheduledOnWin = 0;
  const origSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (...args) => {
    timersScheduledOnWin += 1;
    return origSetTimeout(...args);
  };
  try {
    emitWin();
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
  assert.equal(timersScheduledOnWin, 0, 'Puzzle completion must NOT schedule an auto-advance timer');
  assert.ok(mainEl.querySelector('#round-mount.is-round-solved'), 'Solved round must mark #round-mount.is-round-solved');
  assert.ok(mainEl.querySelector('.feedback-banner.correct .win-check-badge'), 'Solved banner must show animated win check badge');
  assert.ok(mainEl.querySelector('.feedback-banner.correct .win-sparkle-burst'), 'Solved banner must include sparkle burst');
  const nextBtn1 = mainEl.querySelector('#btn-next-round');
  assert.ok(nextBtn1 && !nextBtn1.classList.contains('is-auto-advance'), 'Visual win must render manual Next button without auto-advance');
  assert.ok(nextBtn1.textContent.includes('Next Puzzle'), 'Non-final win button should read Next Puzzle');
  assert.equal(mainEl.querySelector('#reflection-beat'), null, 'Must never render post-puzzle reflection card');

  // Click Next Puzzle to advance to Round 2
  nextBtn1.click();

  // 3) Final round win: pauses with explicit Finish Round button (NOT auto-advance)
  emitWin();
  const finishBtn = mainEl.querySelector('#btn-next-round');
  assert.ok(finishBtn && !finishBtn.classList.contains('is-auto-advance'), 'Final round must pause manually without auto-advance');
  assert.ok(finishBtn.textContent.includes('Finish Round'), 'Final round win button should read Finish Round');
  assert.equal(mainEl.querySelector('#reflection-beat'), null, 'Must never render post-puzzle reflection card');

  // Finish Game 1 of a 2-game Daily Mix -> MUST render compact Mix Handoff (no Teach-Back, no confetti, no stat grid)
  finishBtn.click();
  assert.ok(mainEl.querySelector('.celebration-card.is-mix-handoff'), 'Mid-mix finish should render compact .is-mix-handoff');
  assert.equal(mainEl.querySelector('.teach-back-card'), null, 'Mid-mix handoff must NOT render Teach Someone card');
  assert.equal(mainEl.querySelector('.confetti-burst'), null, 'Mid-mix handoff must NOT burst confetti');
  assert.ok(mainEl.querySelector('#btn-next-daily'), 'Mid-mix handoff must offer Next game CTA');

  cleanup();

  // 4) Standalone finish -> Full Celebration card must ALSO omit Teach Someone follow-up card
  const soloCleanup = runGameSession(
    mainEl,
    state,
    profile,
    miniGameA,
    {},
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );
  emitWin();
  mainEl.querySelector('#btn-next-round').click();
  emitWin();
  mainEl.querySelector('#btn-next-round').click();
  assert.ok(mainEl.querySelector('.celebration-card:not(.is-mix-handoff)'), 'Standalone finish should render full celebration card');
  assert.equal(mainEl.querySelector('.teach-back-card'), null, 'Celebration card must NOT render Teach Someone follow-up card');
  soloCleanup();
  assertZeroGlobalListeners('low-noise session invariants');
});

// 10. Regression: Shape Composer tile-fit rotates in place without DOM reload and cleans up mid-drag state
await check('Shape Composer tile-fit rotates in place (no board rebuild) and cleans up mid-drag ghost/listeners', () => {
  const scMod = GAMES.find((g) => g.meta.id === 'shape-composer');
  const state = loadState();
  const profile = state.profiles[0];
  profile.tier = 2;
  setGameSkillOverride(profile, 'shape-composer', 2.2, 'visualize');

  const cleanup = runGameSession(
    mainEl,
    state,
    profile,
    scMod,
    {},
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );

  const boardBefore = mainEl.querySelector('#comp-board');
  const firstCellBefore = mainEl.querySelector('.comp-cell.socket');
  const firstPieceBtn = mainEl.querySelector('.comp-piece-btn');
  const firstRotator = firstPieceBtn?.querySelector('.comp-piece-rotator');
  const rotBtn = mainEl.querySelector('#btn-comp-rot');
  assert.ok(boardBefore && firstCellBefore && firstPieceBtn && firstRotator && rotBtn, 'Expected Shape Composer T2 tile-fit controls');
  assert.equal(firstRotator.style.transform, 'rotate(0deg)');

  // Rotate via button -> persistent DOM nodes, cumulative 90deg CSS transform
  rotBtn.click();
  assert.strictEqual(mainEl.querySelector('#comp-board'), boardBefore, 'Rotate must NOT recreate #comp-board');
  assert.strictEqual(mainEl.querySelector('.comp-cell.socket'), firstCellBefore, 'Rotate must NOT recreate board cells');
  assert.strictEqual(mainEl.querySelector('.comp-piece-btn'), firstPieceBtn, 'Rotate must NOT recreate tray piece button');
  assert.equal(firstRotator.style.transform, 'rotate(90deg)');

  // Tap already-selected tray piece -> spins another 90deg in place
  firstPieceBtn.click();
  assert.equal(firstRotator.style.transform, 'rotate(180deg)');

  // Begin pointer drag far enough (>7px) to spawn .comp-drag-ghost on document.body
  firstPieceBtn.dispatchEvent({ type: 'pointerdown', pointerId: 1, pointerType: 'mouse', button: 0, clientX: 20, clientY: 20 });
  window.dispatchEvent({ type: 'pointermove', pointerId: 1, clientX: 60, clientY: 60 });
  const ghost = document.body.querySelector('.comp-drag-ghost');
  const ghostRot = ghost?.querySelector('.comp-ghost-rotator');
  assert.ok(ghost && ghostRot, 'Drag ghost and rotator should exist while dragging');
  assert.equal(ghostRot.style.transform, 'rotate(180deg)');

  // Press R mid-drag -> spins BOTH tray rotator and floating drag ghost smoothly
  window.dispatchEvent({ type: 'keydown', key: 'r' });
  assert.equal(firstRotator.style.transform, 'rotate(270deg)');
  assert.equal(ghostRot.style.transform, 'rotate(270deg)');

  // Exit session mid-drag -> removes drag ghost and leaks zero global listeners
  cleanup();
  assert.equal(document.body.querySelector('.comp-drag-ghost'), null, 'Drag ghost must be removed on cleanup');
  assertZeroGlobalListeners('shape-composer mid-drag exit');
});

// 11. Regression: Shape Shifter Mirror Wave lights up twin pairs & outward beams on correct, never spoils missing cells on Miss #1
await check('Shape Shifter Mirror Painter plays Outward Mirror Wave on solve and non-spoiling miss pulse on Miss #1', () => {
  const ssMod = GAMES.find((g) => g.meta.id === 'shape-shifter');
  const testRounds = [
    {
      kind: 'mirror',
      axis: 'vertical',
      signature: 'mir:test-vert',
      rows: 3,
      cols: 3,
      leftGrid: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      expectedRight: [
        [0, 0, 1],
        [0, 1, 0],
        [1, 0, 0],
      ],
      prompt: 'Paint the mirror on the right!',
      strategyTip: 'Count steps from the mirror line!',
    },
    {
      kind: 'mirror',
      axis: 'diagonal',
      signature: 'mir:test-diag',
      rows: 4,
      cols: 4,
      leftGrid: [
        [0, 1, 0, 1],
        [0, 0, 1, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
      expectedRight: [
        [0, 0, 0, 0],
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [1, 0, 0, 0],
      ],
      prompt: 'Paint the diagonal reflection!',
      strategyTip: 'Rows and columns trade places!',
    },
  ];

  for (const round of testRounds) {
    const cleanups = [];
    let solvedCount = 0;
    const mount = document.createElement('div');
    mainEl.innerHTML = '';
    mainEl.appendChild(mount);

    ssMod.renderRound(mount, round, {
      profile: null,
      skill: null,
      playClick: () => {},
      playCorrect: () => {},
      playRetry: () => {},
      playSwitch: () => {},
      speakRule: () => {},
      registerCleanup: (fn) => { if (typeof fn === 'function') cleanups.push(fn); },
      setPrompt: () => {},
      onCorrect: () => { solvedCount += 1; },
      onRetry: () => {},
      clearFeedback: () => {},
      onCustomComplete: () => {},
    });

    const interactiveBtns = mount.querySelectorAll('.mirror-cell.interactive');
    const checkBtn = mount.querySelector('.btn.btn-primary');
    assert.ok(interactiveBtns.length > 0 && checkBtn, `Expected mirror cells and Check button for ${round.axis}`);

    // Paint one WRONG extra square (expected === 0) and check -> bumps extra, does NOT reveal missing or draw beams
    const wrongBtn = interactiveBtns.find((b) => {
      const m = /Row (\d+), Column (\d+)/.exec(b.getAttribute('aria-label') || '');
      return m && round.expectedRight[Number(m[1]) - 1][Number(m[2]) - 1] === 0;
    });
    assert.ok(wrongBtn, 'Expected at least one empty target cell');
    wrongBtn.click();
    checkBtn.click();
    assert.equal(solvedCount, 0, 'Wrong board must not solve');
    assert.equal(mount.querySelector('.mirror-verify-svg'), null, 'Wrong board must NOT render mirror beams');
    assert.ok(wrongBtn.classList.contains('is-mirror-bump'), 'Extra wrong square should bump');
    assert.equal(mount.querySelectorAll('.mirror-cell.hint-pulse').length, 1, 'Miss #1 must only pulse the extra square, never missing cells');

    // Clear the wrong square and paint the exact mirror solution
    wrongBtn.click();
    let expectedOnes = 0;
    for (const b of interactiveBtns) {
      const m = /Row (\d+), Column (\d+)/.exec(b.getAttribute('aria-label') || '');
      if (m && round.expectedRight[Number(m[1]) - 1][Number(m[2]) - 1] === 1) {
        expectedOnes += 1;
        b.click();
      }
    }
    checkBtn.click();

    assert.equal(solvedCount, 1, `Correct ${round.axis} mirror must invoke onCorrect`);
    assert.ok(mount.querySelector('.is-mirror-solved'), `Expected .is-mirror-solved for ${round.axis}`);
    assert.ok(mount.querySelector('.is-verified'), `Expected glowing verified mirror axis for ${round.axis}`);
    assert.equal(
      mount.querySelectorAll('.mirror-cell.is-mirror-verified').length,
      expectedOnes * 2,
      `Expected both given and user twin cells (${expectedOnes * 2}) to verify for ${round.axis}`
    );
    const svg = mount.querySelector('.mirror-verify-svg');
    assert.ok(svg, `Expected .mirror-verify-svg overlay for ${round.axis}`);
    assert.equal(svg.querySelectorAll('.mirror-beam').length, expectedOnes * 2, 'Expected 2 outward half-beams per matched pair');
    assert.equal(svg.querySelectorAll('.mirror-beam-dot').length, expectedOnes, 'Expected 1 crease dot per matched pair');

    for (const fn of cleanups) fn();
    assertZeroGlobalListeners(`shape-shifter mirror wave (${round.axis})`);
  }
});

// 13. Regression: Destructive board & skill resets require two-step inline confirmation
await check('Destructive resets in Cage Math, Clue Grid, and Parent Corner require two-step confirmation', () => {
  const state = loadState();
  const profile = state.profiles[1];
  profile.tier = 2;

  // A) Cage Math: disabled when empty -> 1st click arms without clearing -> board interaction disarms -> 2nd click clears
  const cmMod = GAMES.find((g) => g.meta.id === 'cage-math');
  const cmCleanup = runGameSession(
    mainEl,
    state,
    profile,
    cmMod,
    {},
    { onExitHome: () => {}, onStartGame: () => {}, onToggleSound: () => true }
  );
  const cmClearBtn = mainEl.querySelector('#cm-clear-btn');
  const cmTileBtn = mainEl.querySelector('.cm-key[data-digit="1"]');
  const cmCells = mainEl.querySelectorAll('.cm-cell');
  assert.ok(cmClearBtn && cmTileBtn && cmCells.length >= 9, 'Expected Cage Math grid, tile pad, and Clear All button');
  assert.equal(cmClearBtn.disabled, true, 'Cage Math Clear All should start disabled on empty grid');

  cmTileBtn.click();
  assert.equal(cmClearBtn.disabled, false, 'Cage Math Clear All should enable after placing a tile');
  assert.equal(mainEl.querySelectorAll('.cm-cell.has-tile').length, 1, 'One cell should display placed tile');

  // First click arms confirmation without wiping placed digit
  cmClearBtn.click();
  assert.ok(cmClearBtn.classList.contains('is-confirm-armed'), 'First click must arm Clear All');
  assert.equal(cmClearBtn.textContent, 'Sure? Clear');
  assert.equal(mainEl.querySelectorAll('.cm-cell.has-tile').length, 1, 'First click must NOT wipe placed digit');

  // Tapping a board cell disarms without wiping
  cmCells[1].click();
  assert.equal(cmClearBtn.classList.contains('is-confirm-armed'), false, 'Interacting with board must disarm Clear All');
  assert.equal(cmClearBtn.textContent, 'Clear All');
  assert.equal(mainEl.querySelectorAll('.cm-cell.has-tile').length, 1, 'Board interaction must preserve placed digit');

  // Arm + confirm second tap wipes grid and disables Clear All
  cmClearBtn.click();
  assert.ok(cmClearBtn.classList.contains('is-confirm-armed'));
  cmClearBtn.click();
  assert.equal(cmClearBtn.classList.contains('is-confirm-armed'), false, 'Confirmed clear must disarm button');
  assert.equal(cmClearBtn.disabled, true, 'Empty grid after clear must disable Clear All');
  assert.equal(mainEl.querySelectorAll('.cm-cell.has-tile').length, 0, 'Confirmed clear must wipe placed digits');
  cmCleanup();

  // B) Clue Grid (Tier 2 logic grid): disabled when empty -> 1st click arms -> 2nd click clears marks
  const cgMod = GAMES.find((g) => g.meta.id === 'clue-grid');
  const cgRounds = cgMod.generateSession(2, null);
  const lgRound = cgRounds.find((r) => r.mode === 'logic-grid') || cgRounds[0];
  const cgCleanups = [];
  mainEl.innerHTML = '';
  cgMod.renderRound(mainEl, lgRound, {
    profile,
    skill: null,
    playClick: () => {},
    playCorrect: () => {},
    playRetry: () => {},
    playSwitch: () => {},
    speakRule: () => {},
    registerCleanup: (fn) => { if (typeof fn === 'function') cgCleanups.push(fn); },
    setPrompt: () => {},
    onCorrect: () => {},
    onRetry: () => {},
    clearFeedback: () => {},
    onCustomComplete: () => {},
  });
  let lgClear = mainEl.querySelector('#btn-lg-clear');
  assert.ok(lgClear && lgClear.disabled, 'Clue Grid Clear should start disabled when grid is empty');
  mainEl.querySelector('.lg-cell').click();
  lgClear = mainEl.querySelector('#btn-lg-clear');
  assert.equal(lgClear.disabled, false, 'Clue Grid Clear should enable after marking a cell');
  lgClear.click();
  lgClear = mainEl.querySelector('#btn-lg-clear');
  assert.ok(lgClear.classList.contains('is-confirm-armed'), 'First click must arm Clue Grid Clear');
  assert.equal(mainEl.querySelectorAll('.lg-cell.is-no').length, 1, 'First click must preserve grid marks');
  lgClear.click();
  lgClear = mainEl.querySelector('#btn-lg-clear');
  assert.equal(mainEl.querySelectorAll('.lg-cell.is-no').length, 0, 'Second click must clear grid marks');
  assert.equal(lgClear.disabled, true, 'Empty grid after clear must disable Clue Grid Clear');
  for (const fn of cgCleanups) fn();

  // C) Parent Corner: Reset All to Starting Tier requires Cancel / Confirm Reset All
  setGameSkillOverride(profile, 'cage-math', 3.8, 'compute');
  state.activeProfileId = profile.id;
  modalRoot.innerHTML = '';
  openParentModal(modalRoot, state, { onStateUpdated: () => {}, onToast: () => {} });
  const progressTab = modalRoot.querySelector('[data-ptab="progress"]');
  assert.ok(progressTab, 'Expected Progress tab in Parent Corner');
  progressTab.click();

  const firstResetBtn = modalRoot.querySelector('#btn-reset-all-skills');
  assert.ok(firstResetBtn, 'Expected Reset All to Starting Tier button');
  firstResetBtn.click();
  assert.ok(modalRoot.querySelector('#btn-cancel-reset-skills'), 'First click must show Cancel button');
  assert.equal(profile.gameSkills['cage-math'].rating, 3.8, 'First click must NOT reset skills yet');

  modalRoot.querySelector('#btn-cancel-reset-skills').click();
  assert.equal(modalRoot.querySelector('#btn-cancel-reset-skills'), null, 'Cancel must disarm reset confirmation');
  assert.equal(profile.gameSkills['cage-math'].rating, 3.8, 'Cancel must preserve skill override');

  modalRoot.querySelector('#btn-reset-all-skills').click();
  modalRoot.querySelector('#btn-reset-all-skills').click();
  assert.notEqual(profile.gameSkills['cage-math'].rating, 3.8, 'Confirmed reset must reset skills to starting tier');

  modalRoot.querySelector('#btn-close-parent').click();
  assertZeroGlobalListeners('destructive reset confirmations');
});

console.log(`ALL ${passed} UI SMOKE & LIFECYCLE VERIFICATION CHECKS PASSED!`);
