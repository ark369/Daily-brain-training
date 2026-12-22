/**
 * Local-Only Usage Telemetry & WhatsApp/SMS Feedback Snapshot Verification Suite
 * Verifies:
 * - Zero PII leakage (no names, avatars, profile IDs, or exact calendar dates)
 * - WhatsApp / SMS chat-safety (no _, *, ~, ., /, = characters in encoded tokens)
 * - Session funnel, early drop-off round tracking, scaffolding & error ring buffer
 * - Extraction & multi-snapshot aggregation from noisy WhatsApp/SMS chat transcripts
 * - Decompression-bomb and prototype-pollution security guards
 */

import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { installMiniDom } from './helpers/mini_dom.mjs';

installMiniDom();

const { loadState, addProfile, recordGameResult, recordRoundTelemetry } = await import('../js/storage.js');
const { updateGameSkill } = await import('../js/adaptive.js');
const { GAMES } = await import('../js/games/index.js');
const {
  loadTelemetry,
  clearTelemetry,
  recordAppBoot,
  recordFeatureEvent,
  recordSessionStart,
  recordSessionComplete,
  recordSessionAbandon,
  recordGameScaffold,
  recordRuntimeError,
  sanitizeTelemetry,
  buildFeedbackSnapshot,
  encodeFeedbackSnapshot,
  extractFeedbackTokens,
  decodeFeedbackToken,
  decodeFeedbackText,
  formatFeedbackMessage,
  aggregateFeedbackSnapshots,
  formatAggregateMarkdown,
} = await import('../js/telemetry.js');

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

await check('Records session funnel, drop-off rounds, scaffolding, features, and capped deduplicated errors', () => {
  clearTelemetry();
  recordAppBoot();
  recordFeatureEvent('parentOpen');
  recordFeatureEvent('syncOpen');
  recordFeatureEvent('syncMerge');
  recordSessionStart('cage-math', { isDailyMix: true });
  recordGameScaffold('cage-math', 'tip');
  recordGameScaffold('cage-math', 'worked');
  recordGameScaffold('cage-math', 'retry');
  recordGameScaffold('cage-math', 'rescue');
  recordSessionAbandon('cage-math', 2);

  recordSessionStart('cube-architect', { isDailyMix: false, isBonusMix: false });
  recordGameScaffold('cube-architect', 'reflectGood');
  recordSessionComplete('cube-architect', { completedDailyNow: true });

  // Duplicate errors & URL stripping
  recordRuntimeError('TypeError: bad read at https://example.com/secret/js/games/cageMath.js:42', 'https://example.com/js/games/cageMath.js', 42);
  recordRuntimeError('TypeError: bad read at https://example.com/secret/js/games/cageMath.js:42', 'https://example.com/js/games/cageMath.js', 42);
  for (let i = 0; i < 16; i++) {
    recordRuntimeError(`Synthetic error #${i}`);
  }

  const tel = loadTelemetry();
  assert.equal(tel.feat.opens, 1);
  assert.equal(tel.feat.parentOpen, 1);
  assert.equal(tel.feat.dailyDone, 1);
  assert.equal(tel.games['cage-math'].st, 1);
  assert.equal(tel.games['cage-math'].ab, 1);
  assert.equal(tel.games['cage-math'].dr['2'], 1);
  assert.equal(tel.games['cage-math'].ti, 1);
  assert.equal(tel.games['cage-math'].wk, 1);
  assert.equal(tel.games['cage-math'].rs, 1);
  assert.equal(tel.games['cube-architect'].co, 1);
  assert.equal(tel.games['cube-architect'].rg, 1);
  assert.equal(tel.errs.length, 12, 'Error buffer must be capped at 12 entries');
  for (const e of tel.errs) {
    assert.equal(e.m.includes('https://'), false, `Error message must strip full URLs: ${e.m}`);
  }
});

await check('Snapshot strips all PII (names, avatars, profile IDs, calendar dates) and stays WhatsApp/SMS-safe', async () => {
  clearTelemetry();
  const state = loadState();
  const secretKid = addProfile(state, { name: 'MayaSecretName', avatar: 'narwhal', tier: 3 });
  secretKid.id = 'kid-private-9988';
  recordGameResult(state, secretKid.id, {
    gameId: 'cage-math',
    correct: 2,
    attempts: 4,
    isDailyMix: true,
    dailyGameIds: ['cage-math'],
    todayKey: '2026-12-22',
  });
  for (let i = 0; i < 4; i++) {
    recordRoundTelemetry(state, secretKid.id, {
      gameId: 'cage-math',
      tier: 3,
      subtype: 'mul-cage',
      firstTry: i === 0,
      timeMs: 6500 + i * 500,
      usedTip: i > 0,
      todayKey: '2026-12-22',
    });
  }
  updateGameSkill(secretKid, 'cage-math', { quality: 0.48, firstTry: false, subtype: 'mul-cage', pillarId: 'compute' }, '2026-12-22');

  recordSessionStart('cage-math', { isDailyMix: true });
  recordSessionComplete('cage-math', { completedDailyNow: true });

  const packed = buildFeedbackSnapshot(state, { note: 'Great puzzles, Cage Math T3 was spicy!' });
  const token = await encodeFeedbackSnapshot(packed);
  const message = formatFeedbackMessage(packed, token, GAMES);

  // Zero PII in packed JSON, encoded token, or formatted WhatsApp text
  const combined = `${JSON.stringify(packed)}\n${token}\n${message}`;
  assert.equal(combined.includes('MayaSecretName'), false, 'Child name leaked into feedback snapshot');
  assert.equal(combined.includes('kid-private-9988'), false, 'Profile ID leaked into feedback snapshot');
  assert.equal(combined.includes('narwhal'), false, 'Avatar key leaked into feedback snapshot');
  assert.equal(combined.includes('2026-12-22'), false, 'Calendar date leaked into feedback snapshot');

  // Strict chat-safe alphabet (no _, *, ~, ., /, =, spaces)
  assert.match(token, /^DTS-FB1:(z1|j1):[A-Za-z0-9+-]+$/, `Token contains unsafe chat characters: ${token}`);
  assert.equal(token.includes('_'), false);
  assert.equal(token.includes('*'), false);
  assert.equal(token.includes('~'), false);
  assert.equal(token.includes('.'), false);
  assert.equal(token.includes('/'), false);

  // Round-trip decode matches
  const decoded = await decodeFeedbackToken(token);
  assert.equal(decoded.learners.length, 1, 'Only active learners should be exported (untouched starter profiles excluded)');
  assert.equal(decoded.learners[0].tier, 3);
  assert.equal(decoded.note, 'Great puzzles, Cage Math T3 was spicy!');
  assert.equal(decoded.cal.length, 1);
  assert.equal(decoded.sub.length, 1);
  assert.equal(decoded.sub[0].subtype, 'mul-cage');
});

await check('Extracts and aggregates multiple snapshots from messy WhatsApp / iMessage chat text', async () => {
  // Build Friend 1 snapshot (high drop-off on Cage Math R2)
  window.localStorage.clear();
  clearTelemetry();
  const s1 = loadState();
  const k1 = addProfile(s1, { name: 'KidOne', avatar: 'fox', tier: 2 });
  for (let i = 0; i < 4; i++) {
    recordSessionStart('cage-math', { isDailyMix: true });
    if (i < 3) recordSessionAbandon('cage-math', 1); // Round 2 (0-indexed 1)
    else recordSessionComplete('cage-math', {});
    recordRoundTelemetry(s1, k1.id, {
      gameId: 'cage-math',
      tier: 2,
      subtype: 'add-cage',
      firstTry: i === 3,
      timeMs: 8200,
      usedTip: true,
      todayKey: '2026-12-20',
    });
  }
  recordRuntimeError('ReferenceError: testBug', 'cageMath.js', 99);
  const p1 = buildFeedbackSnapshot(s1, { note: 'Friend A: got stuck on round 2 of Cage Math' });
  const t1 = await encodeFeedbackSnapshot(p1);
  const m1 = formatFeedbackMessage(p1, t1, GAMES);

  // Build Friend 2 snapshot (smooth Cube Architect + fast easy Number Line)
  window.localStorage.clear();
  clearTelemetry();
  const s2 = loadState();
  const k2 = addProfile(s2, { name: 'KidTwo', avatar: 'owl', tier: 1 });
  for (let i = 0; i < 5; i++) {
    recordSessionStart('number-line', { isDailyMix: false });
    recordSessionComplete('number-line', {});
    recordRoundTelemetry(s2, k2.id, {
      gameId: 'number-line',
      tier: 1,
      subtype: 'whole',
      firstTry: true,
      timeMs: 2100,
      usedTip: false,
      todayKey: '2026-12-21',
    });
  }
  const p2 = buildFeedbackSnapshot(s2, { note: 'Friend B: Number Line was super easy!' });
  const t2 = await encodeFeedbackSnapshot(p2);
  const m2 = formatFeedbackMessage(p2, t2, GAMES);

  // Paste messy WhatsApp transcript with timestamps, duplicate token, and 1 broken token
  const whatsappPaste = `
[12/22, 09:12] Sarah: Hey! Here's our snapshot from the iPad 😊
${m1}
[12/22, 09:13] You: Awesome thanks!
[12/22, 09:14] Sarah: Oops pasted twice: ${t1}
[12/22, 09:20] Alex: Here's ours too:
${m2}
Broken snippet: DTS-FB1:z1:NOTVALIDDATA
  `;

  const extracted = extractFeedbackTokens(whatsappPaste);
  assert.equal(extracted.length, 3, 'Should extract 2 valid unique tokens + 1 broken token (deduplicating t1)');

  const { snapshots, invalidTokens } = await decodeFeedbackText(whatsappPaste);
  assert.equal(snapshots.length, 2);
  assert.equal(invalidTokens.length, 1);

  const agg = aggregateFeedbackSnapshots(snapshots, GAMES);
  assert.equal(agg.snapshotCount, 2);
  assert.equal(agg.learnerCount, 2);
  assert.equal(agg.learnersByTier[1], 1);
  assert.equal(agg.learnersByTier[2], 1);
  assert.equal(agg.totalSessionsStarted, 9);
  assert.equal(agg.totalSessionsCompleted, 6);
  assert.equal(agg.totalSessionsAbandoned, 3);
  assert.equal(agg.notes.length, 2);
  assert.equal(agg.totalErrors, 1);

  const cageRow = agg.gameRows.find((r) => r.gameId === 'cage-math');
  assert.ok(cageRow);
  assert.equal(cageRow.status, 'dropoff');
  assert.equal(cageRow.topDropRound, 2);

  const nlRow = agg.gameRows.find((r) => r.gameId === 'number-line');
  assert.ok(nlRow);
  assert.equal(nlRow.status, 'easy');

  const md = formatAggregateMarkdown(agg);
  assert.ok(md.includes('# Daily Thinking Studio — Usage Insights (2 snapshots)'));
  assert.ok(md.includes('Cage Math'));
  assert.ok(md.includes('Friend A: got stuck on round 2 of Cage Math'));
});

await check('Security guards reject decompression bombs and strip prototype-pollution keys', async () => {
  // 1. Decompression bomb (>128 KB of zeros compressed to tiny deflate-raw)
  const huge = Buffer.alloc(160 * 1024, 65);
  const deflated = zlib.deflateRawSync(huge);
  const chatB64 = deflated.toString('base64').replace(/\//g, '-').replace(/=+$/, '');
  await assert.rejects(
    () => decodeFeedbackToken(`DTS-FB1:z1:${chatB64}`),
    /safe size limit|Corrupted/i,
    'Decompression bomb must be rejected'
  );

  // 2. Prototype pollution keys in telemetry JSON
  const malicious = JSON.parse('{"v":1,"games":{"__proto__":{"st":99},"constructor":{"st":99},"cube-architect":{"st":2}},"feat":{"__proto__":5,"opens":3}}');
  const clean = sanitizeTelemetry(malicious);
  assert.equal(Object.prototype.hasOwnProperty.call(clean.games, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(clean.games, 'constructor'), false);
  assert.equal(clean.games['cube-architect'].st, 2);
  assert.equal(clean.feat.opens, 3);
});

await check('Filters retired game IDs (e.g. rule-switcher) and surfaces historical roundHistory tip counts', async () => {
  window.localStorage.clear();
  clearTelemetry();
  const st = loadState();
  const kid = st.profiles[1];
  // Historical pre-v24 rounds (zero live telemetry session starts) + a retired game entry
  for (let i = 0; i < 3; i++) {
    recordRoundTelemetry(st, kid.id, {
      gameId: 'rule-switcher',
      tier: 2,
      subtype: 'function-machine',
      firstTry: false,
      timeMs: 12000,
      usedTip: true,
      todayKey: '2026-12-10',
    });
    recordRoundTelemetry(st, kid.id, {
      gameId: 'word-groups',
      tier: 2,
      subtype: 'word-groups',
      firstTry: i === 0,
      timeMs: 19000,
      usedTip: i > 0,
      todayKey: '2026-12-20',
    });
  }

  const packed = buildFeedbackSnapshot(st);
  const tok = await encodeFeedbackSnapshot(packed);
  const decoded = await decodeFeedbackToken(tok);
  assert.equal(decoded.cal.some((c) => c.gameId === 'rule-switcher'), false, 'Retired game must be excluded on build');
  assert.equal(decoded.sub.some((s) => s.gameId === 'rule-switcher'), false, 'Retired game subtypes must be excluded on build');

  // Even if an older pre-v25 snapshot already contained rule-switcher, aggregation must filter it out
  decoded.cal.push({ gameId: 'rule-switcher', tier: 2, total: 5, ok: 3, tip: 0, medianSec: 14.5, avgRating: null });
  decoded.sub.push({ gameId: 'rule-switcher', tier: 2, subtype: 'function-machine', total: 2, ok: 1, medianSec: 19.3 });

  const agg = aggregateFeedbackSnapshots([decoded], GAMES);
  assert.equal(agg.gameRows.some((r) => r.gameId === 'rule-switcher'), false, 'Retired game must be excluded in aggregation');
  assert.equal(agg.trickySubtypes.some((s) => s.gameId === 'rule-switcher'), false, 'Retired subtypes must be excluded in aggregation');

  const wgRow = agg.gameRows.find((r) => r.gameId === 'word-groups');
  assert.ok(wgRow);
  assert.equal(wgRow.tips, 2, 'Historical roundHistory tip counts should surface in aggregated game row');
  assert.equal(agg.totalTips, 2, 'Historical roundHistory tip counts should surface in totalTips');
});

console.log(`ALL ${passed} TELEMETRY & FEEDBACK SNAPSHOT CHECKS PASSED!`);
