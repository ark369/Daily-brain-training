/**
 * Exhaustive Multi-Device Sync, CRDT-Lite Merge & QR Verification Suite
 * Tests purity, idempotence, absorption, 2- and 3-device convergence,
 * split daily mixes, conflicting mixIds, cross-device badge unlocks,
 * SRS regression vs advancement, root-transfer anti-spam, parent overrides,
 * sibling isolation, legacy v1 migration, compact deflate codec, decompression
 * bomb & prototype-pollution security, QR matrix / zbarimg decode, and
 * 200-trial randomized property-based fuzz testing!
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import {
  loadState,
  addProfile,
  recordGameResult,
  recordFactAttempt,
  recordWordAttempt,
  recordPracticedRoot,
  markRootTransferred,
  getDueTransferRoots,
  touchProfileSettings,
  hydrateProfile,
  hydrateState,
  evaluateThresholdBadges,
  isValidDateKey,
} from '../js/storage.js';
import { updateGameSkill, setGameSkillOverride } from '../js/adaptive.js';
import {
  mergeProfiles,
  mergeStates,
  summarizeMergeDelta,
  encodeSyncPayload,
  decodeSyncPayload,
  buildSyncUrl,
  extractSyncTokenFromHash,
  MAX_QR_URL_CHARS,
} from '../js/sync.js';
import { encodeQrMatrix, renderQrSvg, MAX_QR_BYTES_L } from '../js/qr.js';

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

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// 1. Purity & Non-Mutation
await check('mergeProfiles and mergeStates are strictly pure and never mutate input snapshots', () => {
  const sA = loadState();
  const sB = loadState();
  recordGameResult(sA, 'kid-sprout', {
    gameId: 'cube-architect',
    correct: 5,
    attempts: 5,
    isDailyMix: true,
    dailyGameIds: ['cube-architect', 'number-line', 'balance-lab', 'word-builder'],
    todayKey: '2026-12-01',
  });
  recordGameResult(sB, 'kid-sprout', {
    gameId: 'word-builder',
    correct: 4,
    attempts: 5,
    isDailyMix: true,
    dailyGameIds: ['cube-architect', 'number-line', 'balance-lab', 'word-builder'],
    todayKey: '2026-12-02',
  });
  const snapA = JSON.stringify(sA);
  const snapB = JSON.stringify(sB);

  const res = mergeStates(sA, sB);
  assert.equal(JSON.stringify(sA), snapA, 'localState was mutated!');
  assert.equal(JSON.stringify(sB), snapB, 'incomingPayload was mutated!');
  assert.ok(res.state.profiles[0].gameStats['cube-architect']);
  assert.ok(res.state.profiles[0].gameStats['word-builder']);
});

// 2. Strict Idempotence (re-syncing identical snapshot 5x produces zero drift)
await check('Merging the same state repeatedly (5x) is strictly idempotent with zero double-counting', () => {
  const st = loadState();
  const kid = st.profiles[1];
  recordFactAttempt(kid, '7x8', true, 2200, '2026-12-01', { isUntimed: true });
  recordWordAttempt(kid, 'wb:t2-preheat', true, '2026-12-01', { constructed: true, rootFamily: 'pre-' });
  updateGameSkill(kid, 'target-forge', { quality: 1.0, firstTry: true, subtype: 'three-card' }, '2026-12-01');
  recordGameResult(st, kid.id, {
    gameId: 'target-forge',
    correct: 5,
    attempts: 5,
    isDailyMix: true,
    dailyGameIds: ['target-forge'],
    todayKey: '2026-12-01',
  });
  kid.roundHistory.push({ g: 'target-forge', t: 2, s: 'three-card', ok: true, ms: 3400, tip: false, d: '2026-12-01' });

  const baseline = clone(st);
  let cur = clone(st);
  for (let i = 0; i < 5; i++) {
    const { state: next, summary } = mergeStates(cur, baseline);
    assert.equal(summary.hasChanges, false, `Iteration ${i + 1} falsely reported changes`);
    assert.deepEqual(next.profiles[1], cur.profiles[1], `Profile drifted on idempotent merge #${i + 1}`);
    cur = next;
  }
  assert.equal(cur.profiles[1].gameStats['target-forge'].plays, 1);
  assert.equal(cur.profiles[1].gameMastery['target-forge'].cleanPlays, 1);
  assert.equal(cur.profiles[1].factHistory['7x8'].attempts, 1);
  assert.equal(cur.profiles[1].wordHistory['wb:t2-preheat'].attempts, 1);
  assert.equal(cur.profiles[1].rootHistory['pre-'].count, 1);
  assert.equal(cur.profiles[1].roundHistory.length, 1);
});

// 3. Bi-Directional 2-Device Convergence (A->B then B->A)
await check('Two devices playing offline on different days/games converge identically after A->B then B->A', () => {
  const devA = loadState();
  const devB = loadState();

  // Device A plays Mon & Wed
  const pA = devA.profiles[1];
  pA.completedDates = ['2026-12-01', '2026-12-03'];
  recordFactAttempt(pA, '8x7', true, 1900, '2026-12-01', { isUntimed: true });
  recordWordAttempt(pA, 'wb:t2-unhappy', true, '2026-12-03', { constructed: true, rootFamily: 'un-' });
  updateGameSkill(pA, 'fact-studio', { quality: 1, firstTry: true, subtype: 'mul' }, '2026-12-01');
  recordGameResult(devA, pA.id, { gameId: 'fact-studio', correct: 12, attempts: 12, todayKey: '2026-12-01' });

  // Device B plays Tue & Thu
  const pB = devB.profiles[1];
  pB.completedDates = ['2026-12-02', '2026-12-04'];
  recordFactAttempt(pB, '9x6', true, 2100, '2026-12-02', { isUntimed: true });
  recordWordAttempt(pB, 'wb:t2-reread', true, '2026-12-04', { constructed: true, rootFamily: 're-' });
  updateGameSkill(pB, 'cube-architect', { quality: 1, firstTry: true, subtype: 'build' }, '2026-12-04');
  recordGameResult(devB, pB.id, { gameId: 'cube-architect', correct: 5, attempts: 5, todayKey: '2026-12-04' });

  const bAfter = mergeStates(devB, devA).state;
  const aAfter = mergeStates(devA, bAfter).state;

  const profA = aAfter.profiles[1];
  const profB = bAfter.profiles[1];
  assert.deepEqual(profA.completedDates, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  assert.deepEqual(profB.completedDates, profA.completedDates);
  assert.deepEqual(profA.factHistory, profB.factHistory);
  assert.deepEqual(profA.wordHistory, profB.wordHistory);
  assert.deepEqual(profA.rootHistory, profB.rootHistory);
  assert.deepEqual(profA.gameStats, profB.gameStats);
  assert.deepEqual(profA.gameSkills, profB.gameSkills);
  assert.deepEqual(new Set(profA.unlockedBadges), new Set(profB.unlockedBadges));
});

// 4. 3-Device Triangle Convergence (iPad + Mom's Phone + Chromebook)
await check('Three devices syncing in a triangle converge to the exact union with zero data loss', () => {
  const ipad = loadState();
  const phone = loadState();
  const laptop = loadState();

  ipad.profiles[2].completedDates = ['2026-11-28', '2026-11-30'];
  phone.profiles[2].completedDates = ['2026-11-29', '2026-12-01'];
  laptop.profiles[2].completedDates = ['2026-11-30', '2026-12-02'];

  recordWordAttempt(ipad.profiles[2], 'wb:t3-telescope', true, '2026-11-28', { constructed: true, rootFamily: 'tele' });
  recordWordAttempt(phone.profiles[2], 'wb:t3-biology', true, '2026-12-01', { constructed: true, rootFamily: 'bio' });
  recordWordAttempt(laptop.profiles[2], 'wb:t3-geology', true, '2026-12-02', { constructed: true, rootFamily: 'geo' });

  const phone1 = mergeStates(phone, ipad).state;
  const laptop1 = mergeStates(laptop, phone1).state;
  const ipad1 = mergeStates(ipad, laptop1).state;
  const phone2 = mergeStates(phone1, ipad1).state;

  const expectedDates = ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'];
  for (const dev of [ipad1, phone2, laptop1]) {
    const p = dev.profiles[2];
    assert.deepEqual(p.completedDates, expectedDates);
    assert.ok(p.wordHistory['wb:t3-telescope']);
    assert.ok(p.wordHistory['wb:t3-biology']);
    assert.ok(p.wordHistory['wb:t3-geology']);
    assert.ok(p.unlockedBadges.includes('five-stars'), 'Combined 5 stars across 3 devices must unlock five-stars badge!');
  }
});

// 5. Same-Day Split Daily Mix Auto-Completion
await check('Splitting Todays 4-game Daily Mix across two devices completes the day and awards the Daily Star on merge', () => {
  const mix = ['cube-architect', 'number-line', 'balance-lab', 'word-builder'];
  const day = '2026-12-07';
  const devA = loadState();
  const devB = loadState();
  devA.profiles[0].dailyProgress[day] = { mixIds: mix, doneGameIds: ['cube-architect', 'number-line'], completed: false };
  devB.profiles[0].dailyProgress[day] = { mixIds: mix, doneGameIds: ['balance-lab', 'word-builder'], completed: false };

  const { state: merged, summary } = mergeStates(devA, devB);
  const p = merged.profiles[0];
  assert.equal(p.dailyProgress[day].completed, true, 'All 4 mix games done across 2 devices must complete Today');
  assert.deepEqual(new Set(p.dailyProgress[day].doneGameIds), new Set(mix));
  assert.ok(p.completedDates.includes(day), 'Completed day must be added to completedDates');
  assert.ok(p.unlockedBadges.includes('daily-star'), 'Daily Star badge must unlock automatically');
  assert.equal(summary.totals.addedStars, 1);
  assert.equal(summary.totals.addedDailyGames, 2);
});

// 6. Same-Day Conflicting mixIds Resolution & Bonus Mix Union
await check('Conflicting same-day mixIds prefer completed mix, then mix with more done games, and never falsely complete mismatched mixes', () => {
  const day = '2026-12-07';
  const mixA = ['cube-architect', 'number-line', 'balance-lab', 'word-builder'];
  const mixB = ['shape-shifter', 'fact-studio', 'clue-grid', 'word-groups'];

  // 6a: Device A has 0 done on mixA; Device B has 2 done on mixB -> mixB wins!
  const s1a = loadState();
  const s1b = loadState();
  s1a.profiles[0].dailyProgress[day] = { mixIds: mixA, doneGameIds: [], completed: false };
  s1b.profiles[0].dailyProgress[day] = { mixIds: mixB, doneGameIds: ['shape-shifter', 'fact-studio'], completed: false };
  const r1 = mergeStates(s1a, s1b).state.profiles[0].dailyProgress[day];
  assert.deepEqual(r1.mixIds, mixB);
  assert.equal(r1.completed, false);

  // 6b: Device A completed mixA (4/4), Device B has 0 done on mixB -> mixA MUST win and stay completed!
  const s2a = loadState();
  const s2b = loadState();
  s2a.profiles[0].dailyProgress[day] = { mixIds: mixA, doneGameIds: [...mixA], completed: true, bonusDoneIds: ['shape-shifter'] };
  s2a.profiles[0].completedDates = [day];
  s2b.profiles[0].dailyProgress[day] = { mixIds: mixB, doneGameIds: [], completed: false, bonusDoneIds: ['cage-math'] };
  const r2 = mergeStates(s2b, s2a).state.profiles[0].dailyProgress[day];
  assert.deepEqual(r2.mixIds, mixA);
  assert.equal(r2.completed, true);
  assert.deepEqual(new Set(r2.bonusDoneIds), new Set(['shape-shifter', 'cage-math']));

  // 6c: Device A finished 2 of mixA, Device B finished 2 of totally different mixB -> 4 doneGameIds total, NOT falsely completed!
  const s3a = loadState();
  const s3b = loadState();
  s3a.profiles[0].dailyProgress[day] = { mixIds: mixA, doneGameIds: ['cube-architect', 'number-line'], completed: false };
  s3b.profiles[0].dailyProgress[day] = { mixIds: mixB, doneGameIds: ['shape-shifter', 'fact-studio'], completed: false };
  const r3 = mergeStates(s3a, s3b).state.profiles[0];
  assert.equal(r3.dailyProgress[day].doneGameIds.length, 4);
  assert.equal(r3.dailyProgress[day].completed, false, 'Must NOT falsely mark mix complete when mix games are still unfinished');
  assert.equal(r3.completedDates.includes(day), false);
});

// 7. Cross-Device Threshold Milestone Unlocks
await check('Cross-device combined totals automatically unlock five-stars, all-rounder, word-collector, and fact-smooth badges', () => {
  const devA = loadState();
  const devB = loadState();
  const pA = devA.profiles[1];
  const pB = devB.profiles[1];

  pA.completedDates = ['2026-12-01', '2026-12-02', '2026-12-03'];
  pB.completedDates = ['2026-12-04', '2026-12-05'];

  pA.gameStats = { 'cube-architect': { plays: 1, bestScore: 5, totalCorrect: 5, totalAttempts: 5, lastNote: '' }, 'number-line': { plays: 1, bestScore: 5, totalCorrect: 5, totalAttempts: 5, lastNote: '' } };
  pB.gameStats = { 'balance-lab': { plays: 1, bestScore: 5, totalCorrect: 5, totalAttempts: 5, lastNote: '' }, 'word-builder': { plays: 1, bestScore: 5, totalCorrect: 5, totalAttempts: 5, lastNote: '' } };

  for (let i = 0; i < 8; i++) recordWordAttempt(pA, `wb:t2-a${i}`, true, '2026-12-01', { constructed: true });
  for (let i = 0; i < 7; i++) recordWordAttempt(pB, `wb:t2-b${i}`, true, '2026-12-04', { constructed: true });
  for (let i = 0; i < 12; i++) recordFactAttempt(pA, `2x${i + 1}`, true, 1500, '2026-12-01', { isUntimed: true });
  for (let i = 0; i < 8; i++) recordFactAttempt(pB, `3x${i + 1}`, true, 1500, '2026-12-04', { isUntimed: true });

  assert.ok(!pA.unlockedBadges.includes('five-stars'));
  assert.ok(!pB.unlockedBadges.includes('five-stars'));

  const merged = mergeStates(devA, devB).state.profiles[1];
  assert.ok(merged.unlockedBadges.includes('five-stars'), '5 combined stars must unlock five-stars');
  assert.ok(merged.unlockedBadges.includes('all-rounder'), '4 combined games must unlock all-rounder');
  assert.ok(merged.unlockedBadges.includes('word-collector'), '15 combined Box-3 words must unlock word-collector');
  assert.ok(merged.unlockedBadges.includes('fact-smooth'), '20 combined Box-3 facts must unlock fact-smooth');
});

// 8. Spaced-Retrieval Regression vs Advancement & Tie-Breakers
await check('SRS merge respects newer misses (regression), newer mastery (advancement), same-day timestamps, and conservative tie-breaking', () => {
  const devA = loadState();
  const devB = loadState();
  const pA = devA.profiles[1];
  const pB = devB.profiles[1];

  // Regression: Mastered on Dec 1 (A), MISSED on Dec 8 (B) -> Dec 8 miss MUST win!
  pA.factHistory['7x8'] = { box: 3, attempts: 3, misses: 0, lastMs: 1800, avgMs: 1900, verifiedUntimed: true, lastSeenDay: '2026-12-01', dueDay: '2026-12-08', lastSeenAt: 1000 };
  pB.factHistory['7x8'] = { box: 1, attempts: 4, misses: 1, lastMs: 4900, avgMs: 2600, verifiedUntimed: false, lastSeenDay: '2026-12-08', dueDay: '2026-12-09', lastSeenAt: 2000 };

  // Advancement: Missed on Dec 1 (A), mastered on Dec 3 (B) -> Dec 3 mastery MUST win!
  pA.factHistory['6x7'] = { box: 1, attempts: 1, misses: 1, lastMs: 5000, avgMs: 5000, verifiedUntimed: false, lastSeenDay: '2026-12-01', dueDay: '2026-12-02', lastSeenAt: 1000 };
  pB.factHistory['6x7'] = { box: 3, attempts: 3, misses: 1, lastMs: 2000, avgMs: 2800, verifiedUntimed: true, lastSeenDay: '2026-12-03', dueDay: '2026-12-10', lastSeenAt: 2000 };

  // Same-day timestamp tie-break: later lastSeenAt wins
  pA.wordHistory['wb:t2-unhappy'] = { box: 2, attempts: 1, misses: 0, lastSeenDay: '2026-12-07', dueDay: '2026-12-10', lastSeenAt: 1796600001000 };
  pB.wordHistory['wb:t2-unhappy'] = { box: 1, attempts: 2, misses: 1, lastSeenDay: '2026-12-07', dueDay: '2026-12-08', lastSeenAt: 1796600099000 };

  // Same-day missing timestamps: higher attempts wins
  pA.wordHistory['wb:t2-reread'] = { box: 2, attempts: 1, misses: 0, lastSeenDay: '2026-12-07', dueDay: '2026-12-10', lastSeenAt: 0 };
  pB.wordHistory['wb:t2-reread'] = { box: 3, attempts: 2, misses: 0, lastSeenDay: '2026-12-07', dueDay: '2026-12-14', lastSeenAt: 0 };

  // Same-day identical attempts, missing timestamps, one missed -> conservative miss wins!
  pA.wordHistory['wb:t2-disagree'] = { box: 2, attempts: 1, misses: 0, lastSeenDay: '2026-12-07', dueDay: '2026-12-10', lastSeenAt: 0 };
  pB.wordHistory['wb:t2-disagree'] = { box: 1, attempts: 1, misses: 1, lastSeenDay: '2026-12-07', dueDay: '2026-12-08', lastSeenAt: 0 };

  const merged = mergeStates(devA, devB).state.profiles[1];
  assert.equal(merged.factHistory['7x8'].box, 1, 'Newer Dec 8 miss must win over older Dec 1 mastery');
  assert.equal(merged.factHistory['7x8'].verifiedUntimed, false);
  assert.equal(merged.factHistory['6x7'].box, 3, 'Newer Dec 3 mastery must win over older Dec 1 miss');
  assert.equal(merged.factHistory['6x7'].verifiedUntimed, true);
  assert.equal(merged.wordHistory['wb:t2-unhappy'].box, 1, 'Later same-day lastSeenAt must win');
  assert.equal(merged.wordHistory['wb:t2-reread'].box, 3, 'Higher same-day attempts must win when timestamps absent');
  assert.equal(merged.wordHistory['wb:t2-disagree'].box, 1, 'Conservative miss must win on exact same-day/attempt tie');
});

// 9. Cross-Game Root Transfer Anti-Spam Across Devices
await check('rootHistory merge propagates lastTransferredDay across devices to prevent re-triggering the same Root Recall', () => {
  const devA = loadState();
  const devB = loadState();
  recordPracticedRoot(devA.profiles[2], 'tele', '2026-12-01');
  recordPracticedRoot(devB.profiles[2], 'tele', '2026-12-01');
  markRootTransferred(devB.profiles[2], 'tele', '2026-12-11');

  // Sync B -> A: A must inherit lastTransferredDay so Dec 12 won't spam!
  const aMerged = mergeStates(devA, devB).state.profiles[2];
  assert.equal(aMerged.rootHistory.tele.lastTransferredDay, '2026-12-11');
  assert.equal(getDueTransferRoots(aMerged, '2026-12-12', 7, 14).length, 0);

  // Later re-practice on A on Dec 25 makes it due again on Jan 4 (10 days later)
  recordPracticedRoot(aMerged, 'tele', '2026-12-25');
  const bMerged = mergeStates(devB, { ...devA, profiles: [devA.profiles[0], devA.profiles[1], aMerged] }).state.profiles[2];
  assert.equal(bMerged.rootHistory.tele.lastPracticedDay, '2026-12-25');
  assert.equal(bMerged.rootHistory.tele.lastTransferredDay, '2026-12-11');
  assert.equal(getDueTransferRoots(bMerged, '2027-01-04', 7, 14).length, 1);
});

// 10. Adaptive gameSkills: Played vs Auto-Seed vs Parent Manual Override + Subtype Merge
await check('gameSkills merge respects played > auto-seed, parent manual override > older play, newer play > older override, and merges subtypeMastery', () => {
  const devA = loadState();
  const devB = loadState();
  const pA = devA.profiles[1];
  const pB = devB.profiles[1];

  // Auto-seed (B) vs Played (A)
  pB.gameSkills['balance-lab'] = { rating: 2.22, seedRating: 2.22, recentQualities: [], streakClean: 0, streakMiss: 0, highEdgeStreak: 0, lowEdgeStreak: 0, isRescue: false, roundsLogged: 0, lastPlayedDay: null, subtypeMastery: {}, updatedAt: 0 };
  pA.gameSkills['balance-lab'] = {
    rating: 2.84, seedRating: 2.22, recentQualities: [1, 1, 1], streakClean: 3, streakMiss: 0, highEdgeStreak: 0, lowEdgeStreak: 0, isRescue: false, roundsLogged: 8, lastPlayedDay: '2026-12-06',
    subtypeMastery: { 'two-scale': { box: 1, attempts: 2, misses: 1, lastSeenDay: '2026-12-06', dueDay: '2026-12-07' } },
    updatedAt: 1796500000000,
  };
  let m1 = mergeStates(devB, devA).state.profiles[1];
  assert.equal(m1.gameSkills['balance-lab'].rating, 2.84, 'Played skill must beat untouched auto-seed');

  // Parent manual override on B at T2 > T1 beats older gameplay on A, while KEEPING A's subtypeMastery!
  setGameSkillOverride(pB, 'balance-lab', 3.6, 'analyze');
  pB.gameSkills['balance-lab'].updatedAt = 1796600000000;
  pB.gameSkills['balance-lab'].manualOverrideAt = 1796600000000;
  pB.gameSkills['balance-lab'].subtypeMastery = {
    'fn-machine': { box: 3, attempts: 2, misses: 0, lastSeenDay: '2026-12-07', dueDay: '2026-12-14' },
  };
  const m2 = mergeStates(devA, devB).state.profiles[1];
  assert.equal(m2.gameSkills['balance-lab'].rating, 3.6, 'Newer parent manual override must win over older gameplay');
  assert.ok(m2.gameSkills['balance-lab'].subtypeMastery['two-scale'], 'Subtype mastery from Device A must be preserved');
  assert.ok(m2.gameSkills['balance-lab'].subtypeMastery['fn-machine'], 'Subtype mastery from Device B must be preserved');

  // Newer gameplay on A at T3 > T2 beats older override
  pA.gameSkills['balance-lab'].rating = 3.74;
  pA.gameSkills['balance-lab'].roundsLogged = 12;
  pA.gameSkills['balance-lab'].lastPlayedDay = '2026-12-08';
  pA.gameSkills['balance-lab'].updatedAt = 1796700000000;
  const m3 = mergeStates(devB, devA).state.profiles[1];
  assert.equal(m3.gameSkills['balance-lab'].rating, 3.74, 'Newer gameplay must win over older manual override');
});

// 11. Profile Settings Rename/Avatar/Tier Precedence vs Untouched Default Starter
await check('Profile settings merge respects settingsUpdatedAt and overrides untouched starter defaults without losing renames on gameplay', () => {
  const devA = loadState();
  const devB = loadState();

  // Parent renames Sprout -> Maya on Device A
  devA.profiles[0].name = 'Maya';
  devA.profiles[0].avatar = 'cat';
  devA.profiles[0].tier = 2;
  touchProfileSettings(devA.profiles[0], 1796500000000);

  // Kid plays a game on untouched Device B later (updatedAt > T1, but settingsUpdatedAt === 0!)
  recordGameResult(devB, 'kid-sprout', { gameId: 'cube-architect', correct: 5, attempts: 5, todayKey: '2026-12-07' });

  const merged = mergeStates(devB, devA).state.profiles[0];
  assert.equal(merged.name, 'Maya', 'Explicit rename on A must win over untouched starter name on B even if B played a game');
  assert.equal(merged.avatar, 'cat');
  assert.equal(merged.tier, 2);
  assert.equal(merged.gameStats['cube-architect'].plays, 1, 'Game play from B must still be preserved!');

  // Later rename on B (T3 > T1) wins cleanly
  devB.profiles[0].name = 'Maya K.';
  touchProfileSettings(devB.profiles[0], 1796600000000);
  const merged2 = mergeStates(devA, devB).state.profiles[0];
  assert.equal(merged2.name, 'Maya K.');
});

// 12. Single-Profile Sync Sibling Isolation & Custom Profile Addition
await check('Single-profile sync updates ONLY target kid, leaves siblings 100% untouched, and keeps distinct-ID same-name custom kids separate', async () => {
  const devB = loadState();
  devB.profiles[0].completedDates = ['2026-11-01', '2026-11-02', '2026-11-03'];
  devB.profiles[2].completedDates = ['2026-11-10'];
  const sproutSnap = JSON.stringify(devB.profiles[0]);
  const chalSnap = JSON.stringify(devB.profiles[2]);

  const devA = loadState();
  devA.profiles[1].completedDates = ['2026-12-01', '2026-12-02'];
  devA.profiles[0].completedDates = ['2026-12-05']; // Different sprout data on A — must NOT leak during single-profile Explorer sync!

  const token = await encodeSyncPayload(devA, { scope: 'profile', profileId: 'kid-explorer' });
  const decoded = await decodeSyncPayload(buildSyncUrl(token));
  assert.equal(decoded.scope, 'profile');
  assert.equal(decoded.profiles.length, 1);

  const { state: merged } = mergeStates(devB, decoded);
  assert.equal(merged.activeProfileId, 'kid-explorer', 'Single-profile sync should focus synced player');
  assert.equal(JSON.stringify(merged.profiles[0]), sproutSnap, 'Sibling kid-sprout must remain 100% untouched');
  assert.equal(JSON.stringify(merged.profiles[2]), chalSnap, 'Sibling kid-challenger must remain 100% untouched');
  assert.deepEqual(merged.profiles[1].completedDates, ['2026-12-01', '2026-12-02']);

  // Distinct custom IDs with identical display name ("Leo") stay separate (no cross-kid clobbering!)
  const d1 = loadState();
  const d2 = loadState();
  const leo1 = addProfile(d1, { name: 'Leo', avatar: 'dino', tier: 1 });
  const leo2 = addProfile(d2, { name: 'Leo', avatar: 'panda', tier: 3 });
  leo2.id = `${leo1.id}-other`;
  const mCustom = mergeStates(d1, d2).state;
  assert.equal(mCustom.profiles.filter((p) => p.name === 'Leo').length, 2, 'Distinct custom profile IDs must never silently collide');
});

// 13. Legacy v1 JSON Backup Safe Merge into v2 State
await check('Legacy v1 JSON backup decodes and merges cleanly into v2 state without NaN or lost fields', async () => {
  const local = loadState();
  local.profiles[0].completedDates = ['2026-12-07'];
  const legacyV1 = JSON.stringify({
    version: 1,
    activeProfileId: 'kid-sprout',
    profiles: [
      {
        id: 'kid-sprout',
        name: 'Nova',
        tier: 4,
        completedDates: ['2026-12-01', '2026-12-02'],
        factHistory: { '7x8': { box: 1, attempts: 2, misses: 1, lastSeenDay: '2026-12-01' } },
      },
    ],
  });
  const decoded = await decodeSyncPayload(legacyV1);
  const { state: merged } = mergeStates(local, decoded);
  const p = merged.profiles[0];
  assert.deepEqual(p.completedDates, ['2026-12-01', '2026-12-02', '2026-12-07']);
  assert.ok(isValidDateKey(p.factHistory['7x8'].dueDay));
  assert.equal(typeof p.rootHistory, 'object');
  assert.equal(typeof p.gameSkills, 'object');
});

// 14. Compact Codec Round-Trip, Unicode/Emoji Names & Chat Punctuation Stripping
await check('Compact #sync= codec round-trips Unicode names, all learning records, and handles chat-wrapped URLs cleanly', async () => {
  const st = loadState();
  const kid = st.profiles[2];
  kid.name = 'Zoë 🌟';
  kid.avatar = 'narwhal';
  touchProfileSettings(kid, 1796600123456);
  kid.completedDates = ['2026-11-20', '2026-11-25', '2026-12-01', '2026-12-07'];
  recordFactAttempt(kid, '9x8', true, 1750, '2026-12-01', { isUntimed: true });
  recordWordAttempt(kid, 'wb:t3-telescope', true, '2026-12-01', { constructed: true, rootFamily: 'tele' });
  markRootTransferred(kid, 'tele', '2026-12-10');
  setGameSkillOverride(kid, 'target-forge', 3.45, 'compute');
  updateGameSkill(kid, 'story-detective', { quality: 0.95, firstTry: true, subtype: 'root-transfer' }, '2026-12-07');
  evaluateThresholdBadges(kid);

  const token = await encodeSyncPayload(st, { scope: 'profile', profileId: kid.id });
  assert.ok(token.startsWith('z1.') || token.startsWith('j1.'));
  const url = buildSyncUrl(token, 'https://ark369.github.io/Daily-brain-training/?foo=1#old');
  assert.ok(url.startsWith('https://ark369.github.io/Daily-brain-training/#sync='));

  // Simulate iMessage/WhatsApp wrapping the URL with punctuation/parentheses
  const chatMsg = `(${url}.)`;
  assert.equal(extractSyncTokenFromHash(chatMsg), token);

  const decoded = await decodeSyncPayload(chatMsg);
  const p = decoded.profiles[0];
  assert.equal(p.name, 'Zoë 🌟');
  assert.equal(p.avatar, 'narwhal');
  assert.deepEqual(p.completedDates, kid.completedDates);
  assert.equal(p.factHistory['9x8'].verifiedUntimed, true);
  assert.equal(p.wordHistory['wb:t3-telescope'].box, 3);
  assert.equal(p.rootHistory.tele.lastTransferredDay, '2026-12-10');
  assert.equal(p.gameSkills['target-forge'].rating, 3.45);
  assert.ok(p.gameSkills['target-forge'].manualOverrideAt > 0);
  assert.ok(p.gameSkills['story-detective'].subtypeMastery['root-transfer']);

  // Re-merging own sync URL back onto source must report zero changes!
  const summary = summarizeMergeDelta(st, decoded);
  assert.equal(summary.hasChanges, false, 'Re-importing own #sync= link must report hasChanges=false');
});

// 15. Adversarial, Corrupted, Prototype-Pollution & Decompression-Bomb Protection
await check('Corrupted tokens, prototype pollution, bogus dates/numbers, and decompression bombs are safely rejected or sanitized', async () => {
  const validToken = await encodeSyncPayload(loadState(), { scope: 'profile' });
  const badInputs = [
    '',
    '   ',
    'not a sync link at all',
    'x9.AAAA',
    'z1.not!valid@base64',
    validToken.slice(0, Math.floor(validToken.length / 2)), // truncated mid-stream
    validToken.slice(0, -4) + 'ZZZZ', // bit-flipped tail
    '{"version":2,"profiles":[]}',
    '{"not":"valid"}',
  ];
  for (const bad of badInputs) {
    await assert.rejects(() => decodeSyncPayload(bad), `Expected rejection for bad input: ${bad.slice(0, 30)}`);
  }

  // Decompression bomb: 600 KB of zeros compresses into <700 bytes of valid deflate-raw!
  const bombRaw = Buffer.alloc(600 * 1024, 0x20);
  const bombDeflated = zlib.deflateRawSync(bombRaw);
  const bombB64 = bombDeflated.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await assert.rejects(() => decodeSyncPayload(`z1.${bombB64}`), /maximum safe size|Corrupted/);

  // Prototype pollution + out-of-range fields + XSS avatar + invalid calendar dates
  const evilJson = `{
    "version": 2,
    "profiles": [{
      "id": "kid-sprout",
      "name": "   ",
      "avatar": "<svg onload=alert(1)>",
      "tier": 99,
      "completedDates": ["2026-02-30", "2026-13-01", "1999-01-01", "2026-12-07", "2026-12-07"],
      "gameStats": {
        "__proto__": { "polluted": true },
        "constructor": { "polluted": true },
        "cube-architect": { "plays": -5, "bestScore": null, "totalCorrect": 999, "totalAttempts": 10 }
      },
      "gameSkills": {
        "cube-architect": { "rating": 999, "roundsLogged": -3, "recentQualities": [5, -2, "bad"] }
      },
      "factHistory": {
        "7x8": { "box": -99, "attempts": 2, "misses": 99, "lastSeenDay": "not-a-date", "dueDay": "2026-02-31" }
      }
    }]
  }`;
  const decodedEvil = await decodeSyncPayload(evilJson);
  assert.equal(({}).polluted, undefined, 'Object.prototype must NEVER be polluted');
  const ep = decodedEvil.profiles[0];
  assert.equal(ep.name, 'Explorer');
  assert.equal(ep.avatar, 'fox', 'Unknown/XSS avatar must fallback to safe fox');
  assert.equal(ep.tier, 4, 'Tier must clamp to [1..4]');
  assert.deepEqual(ep.completedDates, ['2026-12-07'], 'Invalid calendar dates like Feb 30 must be rejected');
  assert.equal(ep.gameStats['cube-architect'].plays, 0);
  assert.ok(ep.gameStats['cube-architect'].totalCorrect <= ep.gameStats['cube-architect'].totalAttempts);
  assert.equal(ep.gameSkills['cube-architect'].rating, 4.95);
  assert.equal(ep.factHistory['7x8'].box, 1);
  assert.ok(isValidDateKey(ep.factHistory['7x8'].dueDay));
});

// 16. Heavy Multi-Month Profile Fits Easily Inside Single Scannable QR + End-to-End QR Decode Check
await check('Heavy 120-day profile compresses cleanly into a single scannable QR code (and decodes bit-for-bit via zbarimg if installed)', async () => {
  const st = loadState();
  const kid = st.profiles[1];
  for (let i = 0; i < 120; i++) {
    const dt = new Date(Date.UTC(2026, 7, 1 + i));
    const dk = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    kid.completedDates.push(dk);
  }
  for (let i = 0; i < 80; i++) {
    recordWordAttempt(kid, `wb:t2-item-${i}`, i % 5 !== 0, '2026-12-01', { constructed: true });
    recordFactAttempt(kid, `${(i % 9) + 2}x${(i % 8) + 2}`, true, 1800, '2026-12-01', { isUntimed: true });
  }
  for (let i = 0; i < 300; i++) {
    kid.roundHistory.push({ g: 'target-forge', t: 2, s: 'three-card', ok: true, ms: 3800, tip: false, d: '2026-12-07' });
  }

  const token = await encodeSyncPayload(st, { scope: 'profile', profileId: kid.id });
  const url = buildSyncUrl(token, 'https://ark369.github.io/Daily-brain-training/');
  assert.ok(
    url.length <= MAX_QR_URL_CHARS,
    `Heavy 120-day single profile URL (${url.length} chars) should fit comfortably inside single QR (<= ${MAX_QR_URL_CHARS})`
  );

  const qr = renderQrSvg(url, { ecc: 'L' });
  assert.ok(qr.version >= 1 && qr.version <= 30);
  assert.ok(qr.svg.startsWith('<svg') && qr.svg.includes('<path d='));

  // Overflow check: QR encoder cleanly rejects payload larger than V30-L capacity
  assert.throws(() => encodeQrMatrix('x'.repeat(MAX_QR_BYTES_L + 50), 'L'), /too large/);

  // If zbarimg is installed (local dev VM), verify end-to-end real QR decode -> decodeSyncPayload -> mergeStates!
  let hasZbar = false;
  try {
    execFileSync('which', ['zbarimg'], { stdio: 'ignore' });
    hasZbar = true;
  } catch {}
  if (hasZbar) {
    const { size, modules } = encodeQrMatrix(url, 'L');
    const margin = 4;
    const scale = 3;
    const dim = (size + margin * 2) * scale;
    let pbm = `P1\n${dim} ${dim}\n`;
    for (let y = 0; y < size + margin * 2; y++) {
      let line = '';
      for (let x = 0; x < size + margin * 2; x++) {
        const r = y - margin;
        const c = x - margin;
        const dark = r >= 0 && r < size && c >= 0 && c < size && modules[r * size + c] ? '1' : '0';
        for (let sx = 0; sx < scale; sx++) line += `${dark} `;
      }
      for (let sy = 0; sy < scale; sy++) pbm += `${line}\n`;
    }
    const tmp = '/tmp/dts_sync_qr_e2e.pbm';
    fs.writeFileSync(tmp, pbm);
    const scannedUrl = execFileSync('zbarimg', ['--raw', '--quiet', '-Sdisable', '-Sqrcode.enable', tmp], {
      encoding: 'utf8',
    }).replace(/\r?\n$/, '');
    fs.unlinkSync(tmp);
    assert.equal(scannedUrl, url, 'Real QR scan must reproduce exact #sync= URL bit-for-bit');
    const scannedPayload = await decodeSyncPayload(scannedUrl);
    const freshDevice = loadState();
    const mergedFresh = mergeStates(freshDevice, scannedPayload).state;
    assert.equal(mergedFresh.profiles[1].completedDates.length, 120);
  }
});

// 17. Property-Based Randomized Semilattice Fuzz Test (200 random profile pairs!)
await check('200-trial randomized fuzz test confirms purity, idempotence, absorption, and monotonicity across all fields', () => {
  // Deterministic PRNG so failures are 100% reproducible
  let seed = 0x51a9c3d;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const randInt = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

  const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
  const games = ['cube-architect', 'shape-shifter', 'fact-studio', 'target-forge', 'balance-lab', 'word-builder', 'story-detective'];
  const facts = ['7x8', '6x9', '8x8', '9x7'];
  const words = ['wb:t2-unhappy', 'wb:t2-reread', 'wb:t3-telescope', 'sd:s2-01'];
  const roots = ['un-', 're-', 'tele', 'bio'];
  const badges = ['spatial-builder', 'number-navigator', 'logic-detective', 'word-wizard', 'perfect-round'];

  function makeRandomProfile() {
    const p = hydrateProfile({
      id: 'kid-fuzz',
      name: pick(['Sprout (5→6)', 'Maya', 'Leo', 'Sam']),
      avatar: pick(['fox', 'owl', 'cat', 'dino']),
      tier: randInt(1, 4),
      readAloud: rnd() < 0.5,
      calmMode: rnd() < 0.5,
      labMode: rnd() < 0.5,
      settingsUpdatedAt: rnd() < 0.5 ? 0 : randInt(1000, 5000) * 1000,
      updatedAt: randInt(1000, 9000) * 1000,
    });
    for (const d of dates) {
      if (rnd() < 0.4) p.completedDates.push(d);
      if (rnd() < 0.45) {
        const done = games.filter(() => rnd() < 0.35);
        p.dailyProgress[d] = {
          doneGameIds: done,
          completed: rnd() < 0.3,
          mixIds: [games[0], games[2], games[4], games[5]],
          bonusDoneIds: rnd() < 0.25 ? [pick(games)] : [],
        };
      }
    }
    for (const g of games) {
      if (rnd() < 0.5) {
        const att = randInt(3, 25);
        const cor = randInt(0, att);
        p.gameStats[g] = { plays: randInt(1, 6), bestScore: randInt(1, 12), totalCorrect: cor, totalAttempts: att, lastNote: '' };
        p.gameMastery[g] = { stage: randInt(1, 3), cleanPlays: randInt(0, 8), recentAccuracies: [80, 100] };
      }
      if (rnd() < 0.6) {
        p.gameSkills[g] = {
          rating: Number((1 + rnd() * 3.9).toFixed(2)),
          seedRating: 2.22,
          recentQualities: [0.8, 1],
          streakClean: randInt(0, 4),
          streakMiss: randInt(0, 2),
          highEdgeStreak: 0,
          lowEdgeStreak: 0,
          isRescue: rnd() < 0.2,
          roundsLogged: randInt(0, 20),
          lastPlayedDay: rnd() < 0.8 ? pick(dates) : null,
          subtypeMastery: {
            sub1: { box: randInt(1, 5), attempts: randInt(1, 6), misses: randInt(0, 2), lastSeenDay: pick(dates), dueDay: '2026-12-15' },
          },
          updatedAt: rnd() < 0.7 ? randInt(1000, 9000) * 1000 : 0,
          ...(rnd() < 0.2 ? { manualOverrideAt: randInt(1000, 9000) * 1000 } : {}),
        };
      }
    }
    for (const f of facts) {
      if (rnd() < 0.6) {
        const att = randInt(1, 6);
        const mis = randInt(0, att);
        p.factHistory[f] = {
          box: randInt(1, 5), attempts: att, misses: mis, lastMs: randInt(900, 5000), avgMs: randInt(1200, 4000),
          verifiedUntimed: rnd() < 0.5, lastSeenDay: pick(dates), dueDay: '2026-12-15',
          lastSeenAt: rnd() < 0.6 ? randInt(1000, 9000) * 1000 : 0,
        };
      }
    }
    for (const w of words) {
      if (rnd() < 0.6) {
        const att = randInt(1, 6);
        p.wordHistory[w] = {
          box: randInt(1, 5), attempts: att, misses: randInt(0, att), lastSeenDay: pick(dates), dueDay: '2026-12-15',
          lastSeenAt: rnd() < 0.6 ? randInt(1000, 9000) * 1000 : 0,
        };
      }
    }
    for (const r of roots) {
      if (rnd() < 0.5) {
        p.rootHistory[r] = {
          lastPracticedDay: pick(dates),
          count: randInt(1, 5),
          lastTransferredDay: rnd() < 0.5 ? pick(dates) : null,
        };
      }
    }
    if (rnd() < 0.7) {
      const cnt = randInt(5, 28);
      p.recentPuzzles['word-groups:2'] = Array.from({ length: cnt }, (_, idx) => `wg2-${randInt(1, 32)}-${idx % 3}`);
    }
    if (rnd() < 0.6) {
      const rc = randInt(1, 12);
      p.roundHistory = Array.from({ length: rc }, () => ({
        g: pick(games),
        t: randInt(1, 4),
        s: 'default',
        ok: rnd() < 0.8,
        ms: randInt(800, 9000),
        tip: rnd() < 0.2,
        d: pick(dates),
      }));
    }
    for (const b of badges) if (rnd() < 0.4) p.unlockedBadges.push(b);
    return hydrateProfile(p);
  }

  for (let trial = 0; trial < 200; trial++) {
    const A = makeRandomProfile();
    const B = makeRandomProfile();
    const snapA = JSON.stringify(A);
    const snapB = JSON.stringify(B);

    const { profile: M } = mergeProfiles(A, B);

    // 1. Purity
    assert.equal(JSON.stringify(A), snapA);
    assert.equal(JSON.stringify(B), snapB);

    // 2. Monotonicity
    for (const d of [...A.completedDates, ...B.completedDates]) {
      assert.ok(M.completedDates.includes(d), `Trial ${trial}: lost completedDate ${d}`);
    }
    for (const b of [...A.unlockedBadges, ...B.unlockedBadges]) {
      assert.ok(M.unlockedBadges.includes(b), `Trial ${trial}: lost badge ${b}`);
    }
    for (const g of games) {
      const maxBest = Math.max(A.gameStats[g]?.bestScore || 0, B.gameStats[g]?.bestScore || 0);
      if (maxBest > 0) assert.ok((M.gameStats[g]?.bestScore || 0) >= maxBest);
      const maxStage = Math.max(A.gameMastery[g]?.stage || 1, B.gameMastery[g]?.stage || 1);
      if (M.gameMastery[g]) assert.ok(M.gameMastery[g].stage >= maxStage);
    }

    // 3. Idempotence: merge(M, M) === M
    const { profile: M2 } = mergeProfiles(M, M);
    assert.deepEqual(M2, M, `Trial ${trial}: failed idempotence merge(M, M)`);

    // 4. Semilattice Absorption: merge(M, A) === M AND merge(M, B) === M
    const { profile: MA } = mergeProfiles(M, A);
    const { profile: MB } = mergeProfiles(M, B);
    assert.deepEqual(MA, M, `Trial ${trial}: failed left absorption merge(merge(A,B), A)`);
    assert.deepEqual(MB, M, `Trial ${trial}: failed right absorption merge(merge(A,B), B)`);
  }
});

// 18. Boundary Cap & Legacy Override Edge Cases (legacy skill vs parent override, >30 recentPuzzles, >300 same-day roundHistory)
await check('Legacy skill vs newer parent override, >30 recentPuzzles cap, and >300 same-day roundHistory satisfy strict absorption', () => {
  const devA = loadState();
  const devB = loadState();
  const pA = devA.profiles[1];
  const pB = devB.profiles[1];

  // Legacy skill on A (updatedAt: 0, lastPlayedDay: 2026-12-06) vs parent manual override on B on 2026-12-07 (lastPlayedDay: null!)
  pA.gameSkills['cage-math'] = {
    rating: 2.35, seedRating: 2.22, recentQualities: [1], streakClean: 1, streakMiss: 0,
    highEdgeStreak: 0, lowEdgeStreak: 0, isRescue: false, roundsLogged: 6, lastPlayedDay: '2026-12-06',
    subtypeMastery: {}, updatedAt: 0,
  };
  setGameSkillOverride(pB, 'cage-math', 3.5, 'compute');
  const dec7Ms = Date.UTC(2026, 11, 7, 15, 0, 0);
  pB.gameSkills['cage-math'].updatedAt = dec7Ms;
  pB.gameSkills['cage-math'].manualOverrideAt = dec7Ms;
  pB.gameSkills['cage-math'].lastPlayedDay = null;

  // >30 disjoint recentPuzzles (25 on A + 25 on B = 50 -> capped at 30)
  pA.recentPuzzles['word-groups:2'] = Array.from({ length: 25 }, (_, i) => `a-${i}`);
  pB.recentPuzzles['word-groups:2'] = Array.from({ length: 25 }, (_, i) => `b-${i}`);

  // >300 same-day roundHistory entries (220 on A + 220 on B = 440 -> capped deterministically at 300)
  pA.roundHistory = Array.from({ length: 220 }, (_, i) => ({
    g: 'target-forge', t: 2, s: 'three-card', ok: true, ms: 1000 + i, tip: false, d: '2026-12-07',
  }));
  pB.roundHistory = Array.from({ length: 220 }, (_, i) => ({
    g: 'target-forge', t: 2, s: 'three-card', ok: true, ms: 5000 + i, tip: false, d: '2026-12-07',
  }));

  const { profile: M } = mergeProfiles(pA, pB);
  assert.equal(M.gameSkills['cage-math'].rating, 3.5, 'Newer parent manual override must beat legacy skill even when override has null lastPlayedDay');
  assert.equal(M.recentPuzzles['word-groups:2'].length, 30);
  assert.equal(M.roundHistory.length, 300);

  // Strict absorption & idempotence even at hard caps!
  assert.deepEqual(mergeProfiles(M, pA).profile, M, 'Capped merge must satisfy left absorption');
  assert.deepEqual(mergeProfiles(M, pB).profile, M, 'Capped merge must satisfy right absorption');
  assert.deepEqual(mergeProfiles(M, M).profile, M, 'Capped merge must satisfy idempotence');
});

await check('hydrateState sanitizes invalid themes and mergeStates preserves local device theme', () => {
  const local = loadState();
  local.theme = 'notebook';
  const incoming = loadState();
  incoming.theme = 'bauhaus';

  const legacyHydrated = hydrateState({ ...clone(local), theme: undefined });
  assert.equal(legacyHydrated.theme, 'studio', 'Legacy state without theme must default to studio');

  const tamperedHydrated = hydrateState({ ...clone(local), theme: 'invalid-xss-theme' });
  assert.equal(tamperedHydrated.theme, 'studio', 'Invalid theme IDs must sanitize back to studio');

  const validHydrated = hydrateState(clone(local));
  assert.equal(validHydrated.theme, 'notebook', 'Valid theme IDs must round-trip through hydrateState');

  const merged = mergeStates(local, incoming);
  assert.equal(merged.state.theme, 'notebook', 'mergeStates must preserve local device theme preference');
});

console.log(`ALL ${passed} SYNC, MERGE, SECURITY & QR VERIFICATION CHECKS PASSED!`);
