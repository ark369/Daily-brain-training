/**
 * Fact Studio (Compute Pillar — Strict IES Rec. 6 Accuracy-Before-Speed + Spaced Retrieval)
 * - Phase 1 (Always Untimed, Active Construction): 3 interactive strategy warm-ups
 *   (tap to bridge dots into a 10-frame, tap to slice a multiplication array into friendly chunks,
 *   or mental decomposition shortcuts) answered on the keypad — ZERO 4-choice guessing & ZERO spoiler tips!
 * - Phase 2 (Accuracy-Before-Speed Gate — IES Practice Guide 2021, Rec. 6):
 *     * Untimed Mastery Deck: New/unverified facts are practiced calmly untimed until verified accurate.
 *     * Calm 60-Second Fluency Sprint: Automatically unlocks on Tiers 2–4 (when Calm Mode is OFF)
 *       ONLY once >= 10 facts in this skill band are verified accurate, drawing strictly from verified
 *       facts + up to 2 freshly warmed-up facts, with a 1.4s corrective encoding pause on misses and
 *       true multi-day dueDay spacing (1d -> 2d -> 7d -> 14d -> 30d)!
 */

import { randInt, pickOne, shuffle, isModalOpen, shouldIgnoreKeyEvent } from './utils.js';
import {
  recordFactAttempt,
  getTrickyFacts,
  getDueFacts,
  getVerifiedFactKeys,
  getTodayKey,
  getRecentPuzzleSigs,
  recordRecentPuzzleSigs,
  pickFreshFromPool,
} from '../storage.js';

export const meta = {
  id: 'fact-studio',
  title: 'Fact Studio',
  pillar: 'compute',
  pillarLabel: 'Compute',
  shortDesc: 'Build fast, calm math facts with visual tricks!',
  scienceNote: 'Strategy + accuracy-before-speed fluency builds automatic recall without anxiety (IES 2021).',
  timed: true,
};

const recentFluencyMap = new Map();
const SPRINT_UNLOCK_MIN_VERIFIED = 10;

function getRecentSet(map, key) {
  if (!map.has(key)) map.set(key, new Set());
  return map.get(key);
}

function buildWarmupPool(tier) {
  const pool = [];

  if (tier === 1) {
    for (let a = 6; a <= 9; a++) {
      for (let b = 2; b <= Math.min(6, a - 1); b++) {
        if (a + b >= 11 && a + b <= 15) {
          const need = 10 - a;
          const rem = b - need;
          pool.push({
            factKey: `${a}+${b}`,
            equation: `${a} + ${b} = ?`,
            answer: a + b,
            visual: { type: 'tenframe', a, b, need, rem },
            strategyTip: `Fill the first 10-frame! Move ${need} from ${b} to make a full 10, then count the extra dots!`,
            teachLine: `Show someone how to solve ${a} + ${b} by making 10 first (${a} + ${need}, then + ${rem})!`,
          });
        }
      }
    }
    for (let d = 3; d <= 8; d++) {
      const tip =
        d <= 5
          ? `Doubles! Count two equal groups of ${d}.`
          : `Split each ${d} into 5 plus ${d - 5}: put the two 5s together to make 10, then add the extra dots!`;
      pool.push({
        factKey: `${d}+${d}`,
        equation: `${d} + ${d} = ?`,
        answer: d + d,
        visual: { type: 'tenframe', a: d, b: d, need: Math.max(0, 10 - d), rem: Math.max(0, d - (10 - d)) },
        strategyTip: tip,
        teachLine: `Ask someone for the quick Doubles trick for ${d} + ${d}!`,
      });
    }
    return pool;
  }

  if (tier === 2) {
    for (const [a, b] of [[8, 6], [8, 7], [9, 6], [9, 7], [9, 8], [7, 6], [7, 5], [8, 5]]) {
      const need = 10 - a;
      const rem = b - need;
      pool.push({
        factKey: `${a}+${b}`,
        equation: `${a} + ${b} = ?`,
        answer: a + b,
        visual: { type: 'tenframe', a, b, need, rem },
        strategyTip: `Bridge through 10! Take ${need} from ${b} to reach 10, then add the leftover ${rem}.`,
        teachLine: `Show someone how to bridge through 10 on ${a} + ${b}!`,
      });
    }
    const splits = [
      { cols: 4, splitA: 2, splitB: 2, makeTip: (r) => `Double-double! Find 2 × ${r} first, then double that chunk.` },
      { cols: 6, splitA: 5, splitB: 1, makeTip: (r) => `Slice 6 columns into 5 + 1! Find (5 × ${r}) and add one more ${r}.` },
      { cols: 7, splitA: 5, splitB: 2, makeTip: (r) => `Slice 7 columns into 5 + 2! Combine (5 × ${r}) plus (2 × ${r}).` },
      { cols: 8, splitA: 5, splitB: 3, makeTip: (r) => `Slice 8 columns into 5 + 3 (or double 4 × ${r})!` },
      { cols: 9, splitA: 5, splitB: 4, makeTip: (r) => `Try (10 × ${r}) minus one group of ${r} — or slice into 5 + 4!` },
    ];
    for (let rows = 2; rows <= 5; rows++) {
      for (const s of splits) {
        if (s.cols * rows > 45) continue;
        pool.push({
          factKey: `${s.cols}x${rows}`,
          equation: `${s.cols} × ${rows} = ?`,
          answer: s.cols * rows,
          visual: { type: 'splitarray', rows, colsA: s.splitA, colsB: s.splitB },
          strategyTip: s.makeTip(rows),
          teachLine: `Show someone how slicing ${s.cols} × ${rows} into (${s.splitA} × ${rows}) + (${s.splitB} × ${rows}) makes it easy!`,
        });
      }
    }
    return pool;
  }

  if (tier === 3) {
    const splits = [
      { cols: 4, splitA: 2, splitB: 2, makeTip: (r) => `Double-double! Compute 2 × ${r}, then double that result.` },
      { cols: 6, splitA: 5, splitB: 1, makeTip: (r) => `Slice 6 columns into 5 + 1: compute (5 × ${r}) then add 1 more ${r}.` },
      { cols: 7, splitA: 5, splitB: 2, makeTip: (r) => `Slice 7 columns into 5 + 2: compute (5 × ${r}) + (2 × ${r}).` },
      { cols: 8, splitA: 5, splitB: 3, makeTip: (r) => `Slice 8 columns into 5 + 3 — or double (4 × ${r})!` },
      { cols: 9, splitA: 5, splitB: 4, makeTip: (r) => `Think (10 × ${r}) minus one ${r}, or slice the array into 5 + 4!` },
    ];
    for (let rows = 4; rows <= 9; rows++) {
      for (const s of splits) {
        if (s.cols === 4 && rows < 6) continue;
        pool.push({
          factKey: `${s.cols}x${rows}`,
          equation: `${s.cols} × ${rows} = ?`,
          answer: s.cols * rows,
          visual: { type: 'splitarray', rows, colsA: s.splitA, colsB: s.splitB },
          strategyTip: s.makeTip(rows),
          teachLine: `Explain how to crack ${s.cols} × ${rows} by splitting it into (${s.splitA} × ${rows}) + (${s.splitB} × ${rows})!`,
        });
      }
    }
    return pool;
  }

  // Tier 4: Mental decomposition shortcuts (strictly zero answer spoilers in tips!)
  for (const a of [13, 14, 15, 16, 17, 18, 19]) {
    for (const b of [6, 7, 8, 9]) {
      const ones = a - 10;
      pool.push({
        factKey: `${a}x${b}`,
        equation: `${a} × ${b} = ?`,
        answer: a * b,
        visual: { type: 'decompose', label: `Split ${a} into 10 + ${ones}`, partA: `10 × ${b}`, partB: `${ones} × ${b}` },
        strategyTip: `Distribute! Split ${a} into 10 + ${ones}, multiply each chunk by ${b}, and add the two partial products.`,
        solvedRecap: `Split ${a} into 10 + ${ones}: (10 × ${b}) + (${ones} × ${b}) = ${10 * b} + ${ones * b} = ${a * b}!`,
        teachLine: `Challenge someone to do ${a} × ${b} mentally by splitting ${a} into 10 + ${ones}!`,
      });
    }
  }
  for (const even of [18, 24, 26, 28, 34, 36, 38, 46]) {
    pool.push({
      factKey: `${even}x5`,
      equation: `${even} × 5 = ?`,
      answer: even * 5,
      visual: { type: 'decompose', label: `Half of ${even}, then × 10`, partA: `${even} ÷ 2`, partB: `then × 10` },
      strategyTip: `Multiplying by 5 is the same as taking half first and then multiplying by 10!`,
      solvedRecap: `Half then × 10: ${even} ÷ 2 = ${even / 2}, then ${even / 2} × 10 = ${even * 5}!`,
      teachLine: `Teach someone the "half then × 10" shortcut for ${even} × 5!`,
    });
  }
  for (const mult4 of [8, 12, 16, 20, 24]) {
    pool.push({
      factKey: `25x${mult4}`,
      equation: `25 × ${mult4} = ?`,
      answer: 25 * mult4,
      visual: { type: 'decompose', label: `Divide ${mult4} by 4, then × 100`, partA: `${mult4} ÷ 4`, partB: `then × 100` },
      strategyTip: `Since 25 × 4 makes 100, divide ${mult4} into groups of 4, then multiply by 100!`,
      solvedRecap: `Groups of four 25s: ${mult4} ÷ 4 = ${mult4 / 4}, then ${mult4 / 4} × 100 = ${25 * mult4}!`,
      teachLine: `Teach someone the "÷ 4 then × 100" trick for 25 × ${mult4}!`,
    });
  }
  for (const [base, adj, add] of [
    [99, 1, 57],
    [99, 1, 78],
    [98, 2, 65],
    [98, 2, 87],
    [199, 1, 46],
    [198, 2, 75],
  ]) {
    const rounded = base + adj;
    pool.push({
      factKey: `${base}+${add}`,
      equation: `${base} + ${add} = ?`,
      answer: base + add,
      visual: { type: 'decompose', label: `Add ${rounded}, then − ${adj}`, partA: `${rounded} + ${add}`, partB: `then − ${adj}` },
      strategyTip: `Compensation! Round ${base} up to ${rounded}, add ${add}, then subtract the extra ${adj}.`,
      solvedRecap: `Round & adjust: ${rounded} + ${add} = ${rounded + add}, then ${rounded + add} − ${adj} = ${base + add}!`,
      teachLine: `Show someone the compensation shortcut for ${base} + ${add} (round to ${rounded}, then adjust)!`,
    });
  }
  return pool;
}

function canonicalFactKey(f) {
  if (!f || !f.factKey) return '';
  const m = String(f.factKey).match(/^(\d+)([+x])(\d+)$/);
  if (!m) return String(f.factKey);
  const a = Number(m[1]);
  const b = Number(m[3]);
  return `${Math.min(a, b)}${m[2]}${Math.max(a, b)}`;
}

function buildNoBackToBackSprintQueue(dueVerified, otherVerified, count = 60) {
  const base = [...dueVerified, ...otherVerified];
  if (base.length === 0) return [];
  // First pass preserves multi-day overdue verified facts at the front, followed by shuffled other verified facts
  const queue = [...shuffle(dueVerified), ...shuffle(otherVerified)];
  while (queue.length < count) {
    const nextChunk = shuffle(base);
    const prev = queue[queue.length - 1];
    if (prev && nextChunk.length > 1) {
      const prevKey = prev.factKey;
      const prevCanon = canonicalFactKey(prev);
      if (nextChunk[0].factKey === prevKey || (nextChunk.length > 2 && canonicalFactKey(nextChunk[0]) === prevCanon)) {
        const swapIdx = nextChunk.findIndex(
          (item) => item.factKey !== prevKey && (nextChunk.length <= 2 || canonicalFactKey(item) !== prevCanon)
        );
        if (swapIdx > 0) {
          [nextChunk[0], nextChunk[swapIdx]] = [nextChunk[swapIdx], nextChunk[0]];
        }
      }
    }
    queue.push(...nextChunk);
  }
  return queue.slice(0, count);
}

function selectWarmupItems(tier, profile) {
  const pool = buildWarmupPool(tier);
  const scopeKey = `fact-warmup:${tier}`;
  const recentList = getRecentPuzzleSigs(profile, scopeKey);

  // LRU-aware selection: never wipes recentList all at once, so last session's warm-ups can't immediately repeat
  const chosen = pickFreshFromPool(pool, (item) => item.factKey, recentList, new Set(), 3);
  recordRecentPuzzleSigs(
    profile,
    scopeKey,
    chosen.map((c) => c.factKey),
    Math.min(28, Math.max(9, pool.length - 4))
  );

  return chosen.map((p) => ({ ...p, phase: 'warmup' }));
}

function buildFactPool(tier, subStage = 1) {
  const map = new Map();
  const add = (item) => {
    if (!map.has(item.factKey)) map.set(item.factKey, item);
  };

  if (tier === 1) {
    const maxSum = subStage >= 3 ? 16 : subStage === 2 ? 14 : 11;
    for (let a = 1; a <= 9; a++) {
      for (let b = 1; b <= 9; b++) {
        if (a + b <= maxSum) {
          add({ factKey: `${a}+${b}`, equation: `${a} + ${b} = ?`, answer: a + b, a, b, op: '+' });
        }
      }
    }
    const maxSub = subStage >= 2 ? 12 : 9;
    for (let a = 4; a <= maxSub; a++) {
      for (let b = 1; b <= Math.min(5, a - 1); b++) {
        add({ factKey: `${a}-${b}`, equation: `${a} − ${b} = ?`, answer: a - b, a, b, op: '-' });
      }
    }
  } else if (tier === 2) {
    for (let a = 5; a <= 9; a++) {
      for (let b = 3; b <= 9; b++) {
        add({ factKey: `${a}+${b}`, equation: `${a} + ${b} = ?`, answer: a + b, a, b, op: '+' });
        add({ factKey: `${a + b}-${a}`, equation: `${a + b} − ${a} = ?`, answer: b, a: a + b, b: a, op: '-' });
      }
    }
    const mults = subStage >= 2 ? [2, 3, 4, 5, 10] : [2, 5, 10];
    for (const m of mults) {
      for (let k = 2; k <= 9; k++) {
        add({ factKey: `${m}x${k}`, equation: `${m} × ${k} = ?`, answer: m * k, a: m, b: k, op: 'x' });
      }
    }
  } else if (tier === 3) {
    const minFactor = subStage >= 3 ? 4 : 3;
    for (let a = minFactor; a <= 9; a++) {
      for (let b = 3; b <= 9; b++) {
        if (a === 3 && b === 3) continue;
        add({
          factKey: `${a}x${b}`,
          equation: `${a} × ${b} = ?`,
          answer: a * b,
          a,
          b,
          op: 'x',
          isHardPair: a >= 4 && b >= 4,
        });
        add({
          factKey: `${a * b}/${a}`,
          equation: `${a * b} ÷ ${a} = ?`,
          answer: b,
          a: a * b,
          b: a,
          op: '/',
          isHardPair: false,
        });
      }
    }
  } else {
    const factors = [6, 7, 8, 9, 11, 12];
    for (const a of factors) {
      for (const b of factors) {
        add({ factKey: `${a}x${b}`, equation: `${a} × ${b} = ?`, answer: a * b, a, b, op: 'x' });
        add({ factKey: `${a * b}/${a}`, equation: `${a * b} ÷ ${a} = ?`, answer: b, a: a * b, b: a, op: '/' });
      }
    }
    for (const a of [13, 14, 15, 16, 17, 18, 19]) {
      for (const b of [3, 4, 6]) {
        add({ factKey: `${a}x${b}`, equation: `${a} × ${b} = ?`, answer: a * b, a, b, op: 'x' });
      }
    }
    for (let i = 0; i < 24; i++) {
      const a = randInt(34, 89);
      const b = pickOne([17, 19, 25, 28, 29, 35]);
      if (i % 2 === 0) {
        add({ factKey: `${a}+${b}`, equation: `${a} + ${b} = ?`, answer: a + b, a, b, op: '+' });
      } else {
        const big = Math.max(a, b + 14);
        add({ factKey: `${big}-${b}`, equation: `${big} − ${b} = ?`, answer: big - b, a: big, b, op: '-' });
      }
    }
  }
  return Array.from(map.values());
}

/**
 * IES Rec. 6 Accuracy-Before-Speed Queue Builder:
 * - If sprintEligible (tier >= 2, !calmMode, and >= 10 verified facts in this pool):
 *   draws STRICTLY from verified accurate facts (prioritizing multi-day dueDay retention checks)
 *   with zero back-to-back repeats across shuffle boundaries.
 * - Otherwise (Untimed Mastery mode):
 *   prioritizes overdue Box 1-2 tricky facts + unverified pool facts so the child calmly verifies
 *   them untimed and earns them into their verified Sprint Deck!
 */
function selectFluencyQueue(tier, profile, warmups = [], subStage = 1, count = 60) {
  const pool = buildFactPool(tier, subStage);
  const byKey = new Map(pool.map((f) => [f.factKey, f]));
  const warmupKeys = new Set(warmups.map((w) => w.factKey));
  const warmupCanon = new Set(warmups.map(canonicalFactKey));
  const todayKey = getTodayKey();
  const verifiedSet = getVerifiedFactKeys(profile);

  const verifiedInPool = pool.filter((f) => verifiedSet.has(f.factKey));
  const sprintEligible =
    tier >= 2 &&
    !(profile && profile.calmMode) &&
    verifiedInPool.length >= SPRINT_UNLOCK_MIN_VERIFIED;

  const memScopeKey = `${profile?.id || 'anon'}:${tier}`;
  const recent = getRecentSet(recentFluencyMap, memScopeKey);
  const persistedScopeKey = `fact-fluency:${tier}`;
  const persistedRecent = new Set(getRecentPuzzleSigs(profile, persistedScopeKey));

  if (sprintEligible) {
    // STRICT IES REC. 6: Only verified accurate facts enter timed sprint; preserve dueVerified priority at front!
    const dueVerified = getDueFacts(profile, todayKey, 12)
      .filter((d) => verifiedSet.has(d.key) && byKey.has(d.key))
      .map((d) => byKey.get(d.key));
    const dueKeys = new Set(dueVerified.map((x) => x.factKey));
    const otherVerified = verifiedInPool.filter((f) => !dueKeys.has(f.factKey));
    return {
      queue: buildNoBackToBackSprintQueue(dueVerified, otherVerified, count),
      useTimedSprint: true,
      verifiedCount: verifiedInPool.length,
    };
  }

  // UNTIMED MASTERY MODE: prioritize overdue/tricky facts + brand-new unverified facts to verify them!
  const trickyItems = [];
  const usedKeys = new Set();
  if (profile) {
    const dueList = [...getDueFacts(profile, todayKey, 8), ...getTrickyFacts(profile, 8)];
    for (const tf of dueList) {
      if (trickyItems.length >= 4) break;
      if (byKey.has(tf.key) && !warmupKeys.has(tf.key) && !usedKeys.has(tf.key)) {
        trickyItems.push(byKey.get(tf.key));
        usedKeys.add(tf.key);
      }
    }
  }

  const isRecentFluency = (fk) => recent.has(fk) || persistedRecent.has(fk);
  const unverifiedFresh = shuffle(
    pool.filter(
      (f) =>
        !usedKeys.has(f.factKey) &&
        !warmupKeys.has(f.factKey) &&
        !warmupCanon.has(canonicalFactKey(f)) &&
        !verifiedSet.has(f.factKey) &&
        !isRecentFluency(f.factKey)
    )
  );
  const unverifiedFreshSet = new Set(unverifiedFresh.map((f) => f.factKey));
  // Deprioritize commutative twins of warm-ups & recently seen facts behind non-recent facts
  const restFresh = shuffle(
    pool.filter(
      (f) =>
        !usedKeys.has(f.factKey) &&
        !warmupKeys.has(f.factKey) &&
        !unverifiedFreshSet.has(f.factKey) &&
        !warmupCanon.has(canonicalFactKey(f)) &&
        !isRecentFluency(f.factKey)
    )
  );
  const restFreshSet = new Set(restFresh.map((f) => f.factKey));
  const tailRest = shuffle(
    pool.filter(
      (f) =>
        !usedKeys.has(f.factKey) &&
        !warmupKeys.has(f.factKey) &&
        !unverifiedFreshSet.has(f.factKey) &&
        !restFreshSet.has(f.factKey)
    )
  );
  const combined = [...unverifiedFresh, ...restFresh, ...tailRest];
  const queue = combined.slice(0, Math.max(0, count - trickyItems.length));

  const spacedSlots = [1, 3, 5, 7];
  trickyItems.forEach((item, idx) => {
    const pos = Math.min(queue.length, spacedSlots[idx] ?? queue.length);
    queue.splice(pos, 0, item);
  });

  // Persist the front untimed mastery batch so back-to-back or abandoned reloads don't repeat the same facts
  const masteryLen = tier === 1 ? 6 : 8;
  recordRecentPuzzleSigs(
    profile,
    persistedScopeKey,
    queue.slice(0, masteryLen).map((f) => f.factKey),
    24
  );

  return {
    queue,
    useTimedSprint: false,
    verifiedCount: verifiedInPool.length,
  };
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const subStage = skill?.subStage || 1;
  const warmups = selectWarmupItems(tier, profile);
  const { queue: fluencyQueue, useTimedSprint, verifiedCount } = selectFluencyQueue(
    tier,
    profile,
    warmups,
    subStage,
    60
  );
  const prevBest = profile?.gameStats?.[meta.id]?.bestScore || 0;

  return [
    {
      kind: 'fact-studio-flow',
      tier,
      subStage,
      scopeKey: `${profile?.id || 'anon'}:${tier}`,
      warmups,
      fluencyQueue,
      useTimedSprint,
      verifiedCount,
      sprintTargetVerified: SPRINT_UNLOCK_MIN_VERIFIED,
      prevBest,
      prompt: 'Interactive Strategy Warm-Up (Untimed)',
      speakPrompt: 'First, let us build 3 quick visual math tricks — untimed!',
      strategyTip:
        tier === 1
          ? 'Tap "Fill 10!" to move dots into a full 10-frame, then type the total on the keypad!'
          : 'Tap the visual split trick first to break the fact into friendlier pieces, then type the total!',
    },
  ];
}

function renderInteractiveTenFrame(a, b, bridged) {
  const need = Math.max(0, 10 - a);
  const frame2Count = bridged ? Math.max(0, a + b - 10) : b;

  const drawFrame = (primary, secondary, label, highlightSecondary = false) => {
    let cells = '';
    for (let i = 0; i < 10; i++) {
      let dot = '';
      if (i < primary) dot = '<span class="ten-dot a"></span>';
      else if (i < primary + secondary) {
        dot = `<span class="ten-dot b${highlightSecondary ? ' is-bridged' : ''}"></span>`;
      }
      cells += `<div class="ten-cell">${dot}</div>`;
    }
    return `<div class="ten-frame-col"><div class="ten-frame" aria-hidden="true">${cells}</div><span class="ten-frame-cap">${label}</span></div>`;
  };

  if (a + b <= 10) {
    return `<div class="split-array-wrap">${drawFrame(a, b, `${a} + ${b}`)}</div>`;
  }
  return `
    <div class="split-array-wrap">
      ${bridged ? drawFrame(a, need, 'Full 10!', true) : drawFrame(a, 0, `${a} dots`)}
      ${bridged ? drawFrame(0, frame2Count, `+ ${frame2Count} more`) : drawFrame(0, b, `${b} dots`)}
    </div>
  `;
}

function renderInteractiveSplitArray(rows, colsA, colsB, isSliced, showProducts = false) {
  const totalCols = colsA + colsB;
  const drawGrid = (cols, cls) => {
    const dots = Array.from({ length: rows * cols }, () => `<span class="array-dot ${cls}"></span>`).join('');
    return `<div class="array-grid" style="grid-template-columns:repeat(${cols}, 14px);">${dots}</div>`;
  };

  if (!isSliced) {
    return `
      <div class="split-array-wrap">
        <div class="array-chunk">
          ${drawGrid(totalCols, 'a')}
          <span class="array-label">${totalCols} × ${rows}</span>
        </div>
      </div>
    `;
  }
  const labelA = showProducts ? `${colsA} × ${rows} = ${colsA * rows}` : `${colsA} × ${rows}`;
  const labelB = showProducts ? `${colsB} × ${rows} = ${colsB * rows}` : `${colsB} × ${rows}`;
  return `
    <div class="split-array-wrap is-sliced">
      <div class="array-chunk">
        ${drawGrid(colsA, 'a')}
        <span class="array-label">${labelA}</span>
      </div>
      <span style="font-weight:700;font-size:1.2rem;color:var(--ink-muted);">+</span>
      <div class="array-chunk">
        ${drawGrid(colsB, 'b')}
        <span class="array-label">${labelB}</span>
      </div>
    </div>
  `;
}

function buildSolvedRecap(item) {
  if (item.solvedRecap) return item.solvedRecap;
  const v = item.visual;
  if (!v) return item.strategyTip || '';
  if (v.type === 'tenframe') {
    if (v.a === v.b) {
      if (v.a <= 5) {
        return `Quick doubles: two groups of ${v.a} make ${item.answer}!`;
      }
      const extra = v.a - 5;
      return `Two 5s make 10, plus ${extra} + ${extra} = ${extra * 2} → 10 + ${extra * 2} = ${item.answer}!`;
    }
    if (v.a + v.b > 10) {
      return `Make 10 first: ${v.a} + ${v.need} = 10, then 10 + ${v.rem} = ${item.answer}!`;
    }
    return `${v.a} + ${v.b} = ${item.answer}!`;
  }
  if (v.type === 'splitarray') {
    const cols = v.colsA + v.colsB;
    const partA = v.colsA * v.rows;
    const partB = v.colsB * v.rows;
    if (v.colsA === v.colsB) {
      return `Double-double: (${v.colsA} × ${v.rows}) + (${v.colsB} × ${v.rows}) = ${partA} + ${partB} = ${item.answer}!`;
    }
    return `Split ${cols} into ${v.colsA} + ${v.colsB}: (${v.colsA} × ${v.rows}) + (${v.colsB} × ${v.rows}) = ${partA} + ${partB} = ${item.answer}!`;
  }
  return item.strategyTip || '';
}

function formatSpeakRecap(text) {
  return String(text || '')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/−/g, ' minus ')
    .replace(/→/g, ', so ');
}

export function renderRound(container, round, callbacks) {
  let stagePhase = 'warmup';
  let warmupIdx = 0;
  let warmupClean = 0;
  let fluencyIdx = 0;
  let fluencyCorrect = 0;
  let fluencyAttempts = 0;
  let secondsLeft = 60;
  let sprintTimerId = null;
  let stepTimeoutId = null;
  let pauseLock = false;
  let activeKeyHandler = null;
  let itemStartTs = performance.now();
  let typedVal = '';
  let finished = false;
  let dynamicUseTimedSprint = Boolean(round.useTimedSprint);
  let verifiedNow = round.verifiedCount || 0;

  const root = document.createElement('div');
  root.className = 'fact-flow';
  container.appendChild(root);

  function clearKeyHandler() {
    if (activeKeyHandler) {
      window.removeEventListener('keydown', activeKeyHandler);
      activeKeyHandler = null;
    }
  }

  function bindGlobalKeyHandler(fn) {
    clearKeyHandler();
    activeKeyHandler = (e) => {
      if (finished || shouldIgnoreKeyEvent(e)) return;
      fn(e);
    };
    window.addEventListener('keydown', activeKeyHandler);
  }

  function cleanup() {
    finished = true;
    clearKeyHandler();
    if (sprintTimerId) {
      clearInterval(sprintTimerId);
      sprintTimerId = null;
    }
    if (stepTimeoutId) {
      clearTimeout(stepTimeoutId);
      stepTimeoutId = null;
    }
  }

  callbacks.registerCleanup(cleanup);

  function finishWholeGame() {
    if (finished) return;
    cleanup();
    const totalCorrect = dynamicUseTimedSprint ? fluencyCorrect : warmupClean + fluencyCorrect;
    const totalAtt = dynamicUseTimedSprint ? Math.max(1, fluencyAttempts) : round.warmups.length + fluencyAttempts;
    const acc = totalAtt > 0 ? totalCorrect / totalAtt : 0;
    const note = dynamicUseTimedSprint
      ? `${fluencyCorrect} verified facts smoothly recalled in 60s (${Math.round(acc * 100)}% accuracy)!`
      : `${warmupClean}/3 strategy builds + ${fluencyCorrect}/${Math.max(1, fluencyAttempts)} mastery facts verified!`;
    const sampleWarmup = round.warmups[0];
    callbacks.onCustomComplete({
      correct: totalCorrect,
      attempts: totalAtt,
      qualityAvg: acc,
      masteryNote: note,
      teachBack: sampleWarmup?.teachLine || 'Show someone your favorite mental-math splitting trick from today!',
    });
  }

  // PHASE 1: INTERACTIVE STRATEGY WARM-UP (Active construction + keypad, ZERO MCQ / ZERO spoilers!)
  function renderWarmup() {
    if (finished) return;
    stagePhase = 'warmup';
    const item = round.warmups[warmupIdx];
    const isLastWarmup = warmupIdx >= round.warmups.length - 1;
    let hadMistake = false;
    let answered = false;
    let answeredAt = 0;
    let advanced = false;
    let visualActivated = false;
    let wTyped = '';
    const wStartTs = performance.now();

    callbacks.setPrompt(
      `Strategy Build (${warmupIdx + 1}/${round.warmups.length})`,
      item.strategyTip,
      `Build the trick, then solve ${item.equation.replace('?', '')}`
    );

    function advanceWarmup() {
      if (finished || advanced) return;
      advanced = true;
      callbacks.playClick();
      warmupIdx += 1;
      if (warmupIdx < round.warmups.length) {
        renderWarmup();
      } else {
        // Re-check sprint eligibility now that warm-ups verified up to 3 fresh facts!
        if (round.tier >= 2 && !(callbacks.profile && callbacks.profile.calmMode)) {
          const vKeys = getVerifiedFactKeys(callbacks.profile);
          const pool = buildFactPool(round.tier, round.subStage);
          const vInPool = pool.filter((f) => vKeys.has(f.factKey));
          verifiedNow = vInPool.length;
          if (vInPool.length >= SPRINT_UNLOCK_MIN_VERIFIED && !dynamicUseTimedSprint) {
            dynamicUseTimedSprint = true;
            const byKey = new Map(pool.map((f) => [f.factKey, f]));
            const dueVerified = getDueFacts(callbacks.profile, getTodayKey(), 12)
              .filter((d) => vKeys.has(d.key) && byKey.has(d.key))
              .map((d) => byKey.get(d.key));
            const dueKeys = new Set(dueVerified.map((x) => x.factKey));
            const otherVerified = vInPool.filter((f) => !dueKeys.has(f.factKey));
            round.fluencyQueue = buildNoBackToBackSprintQueue(dueVerified, otherVerified, 60);
          }
        }
        renderTransition();
      }
    }

    function drawWarmup() {
      let visualHtml = '';
      let actionBtnHtml = '';
      if (item.visual.type === 'tenframe') {
        visualHtml = renderInteractiveTenFrame(item.visual.a, item.visual.b, visualActivated);
        if (!answered && item.visual.a + item.visual.b > 10) {
          actionBtnHtml = `<button type="button" class="btn btn-secondary fact-trick-btn" id="btn-do-trick">
            ${visualActivated ? '↺ Reset Dots' : `✨ Move ${item.visual.need} to Make 10!`}
          </button>`;
        }
      } else if (item.visual.type === 'splitarray') {
        visualHtml = renderInteractiveSplitArray(
          item.visual.rows,
          item.visual.colsA,
          item.visual.colsB,
          visualActivated,
          answered
        );
        if (!answered) {
          actionBtnHtml = `<button type="button" class="btn btn-secondary fact-trick-btn" id="btn-do-trick">
            ${visualActivated ? '↺ Join Array' : `✂️ Slice into ${item.visual.colsA} + ${item.visual.colsB}`}
          </button>`;
        }
      } else if (item.visual.type === 'decompose') {
        visualHtml = visualActivated
          ? `<div class="fact-decomp-steps animate-pop">
               <span class="fact-decomp-chip">${item.visual.partA}</span>
               <span class="fact-decomp-plus">→</span>
               <span class="fact-decomp-chip">${item.visual.partB}</span>
             </div>`
          : `<div class="fact-strategy-pill"><strong>${item.visual.label}</strong></div>`;
        if (!answered) {
          actionBtnHtml = `<button type="button" class="btn btn-secondary fact-trick-btn" id="btn-do-trick">
            ${visualActivated ? 'Hide Steps' : '✨ Show Steps'}
          </button>`;
        }
      }

      if (answered) {
        const solvedEqHtml = item.equation.replace('?', `<span class="fact-eq-ans">${item.answer}</span>`);
        const recapText = buildSolvedRecap(item);
        root.innerHTML = `
          <div class="fact-equation is-solved">${solvedEqHtml}</div>
          <div class="fact-visual-scaffold">${visualHtml}</div>
          <div class="fact-solved-panel animate-pop" role="status" aria-live="polite">
            <div class="fact-solved-banner">
              <span class="fact-solved-check" aria-hidden="true">✓</span>
              <div class="fact-solved-copy">
                <div class="fact-solved-recap">${recapText}</div>
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-lg fact-next-btn" id="btn-warmup-next">
              ${isLastWarmup ? 'Continue →' : 'Next Trick →'}
            </button>
          </div>
        `;

        const nextBtn = root.querySelector('#btn-warmup-next');
        if (nextBtn) {
          nextBtn.addEventListener('click', advanceWarmup);
        }

        bindGlobalKeyHandler((e) => {
          if (stagePhase !== 'warmup' || !answered || advanced) return;
          if (e.repeat || performance.now() - answeredAt < 180) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            advanceWarmup();
          }
        });
        return;
      }

      root.innerHTML = `
        <div class="fact-equation">${item.equation}</div>
        <div class="fact-visual-scaffold">${visualHtml}</div>
        ${actionBtnHtml ? `<div class="fact-trick-row">${actionBtnHtml}</div>` : ''}
        <div class="fact-answer-display" id="warmup-input" aria-live="polite">${wTyped || '\u00A0'}</div>
        <div id="warmup-msg" class="fact-msg-slot"></div>
        <div class="fact-keypad" id="warmup-keypad">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'Go']
            .map((k) => `<button type="button" class="keypad-btn ${k === 'Go' ? 'action-go' : ''}" data-key="${k}">${k}</button>`)
            .join('')}
        </div>
      `;

      const inputEl = root.querySelector('#warmup-input');
      const msgBox = root.querySelector('#warmup-msg');

      const trickBtn = root.querySelector('#btn-do-trick');
      if (trickBtn) {
        trickBtn.addEventListener('click', () => {
          if (answered || finished) return;
          callbacks.playClick();
          visualActivated = !visualActivated;
          drawWarmup();
        });
      }

      function submitWarmup() {
        if (answered || finished || wTyped === '') return;
        const guess = Number(wTyped);
        if (guess === item.answer) {
          answered = true;
          answeredAt = performance.now();
          visualActivated = true;
          callbacks.playCorrect();
          if (!hadMistake) warmupClean += 1;
          if (callbacks.profile) {
            recordFactAttempt(callbacks.profile, item.factKey, !hadMistake, performance.now() - wStartTs, getTodayKey(), {
              isUntimed: true,
            });
            if (!hadMistake) verifiedNow += 1;
          }
          if (callbacks.speakRule) {
            callbacks.speakRule(formatSpeakRecap(`${item.equation.replace('?', item.answer)}. ${buildSolvedRecap(item)}`));
          }
          drawWarmup();
        } else {
          hadMistake = true;
          callbacks.playRetry();
          const dirNote = guess < item.answer ? 'Try higher' : 'Try lower';
          if (!visualActivated && trickBtn) {
            visualActivated = true;
            wTyped = '';
            drawWarmup();
            const mb = root.querySelector('#warmup-msg');
            if (mb) mb.innerHTML = `<div class="feedback-banner retry">${dirNote} — use the visual above!</div>`;
          } else {
            wTyped = '';
            if (inputEl) inputEl.textContent = '\u00A0';
            msgBox.innerHTML = `<div class="feedback-banner retry">${dirNote} — ${item.strategyTip}</div>`;
          }
        }
      }

      function handleKey(k) {
        if (answered || finished) return;
        if (k === '⌫') {
          wTyped = wTyped.slice(0, -1);
          inputEl.textContent = wTyped || '\u00A0';
          callbacks.playClick();
        } else if (k === 'Go') {
          submitWarmup();
        } else if (/^\d$/.test(k) && wTyped.length < 3) {
          wTyped += k;
          inputEl.textContent = wTyped;
          callbacks.playClick();
        }
      }

      root.querySelectorAll('#warmup-keypad .keypad-btn').forEach((btn) => {
        btn.addEventListener('click', () => handleKey(btn.dataset.key));
      });

      bindGlobalKeyHandler((e) => {
        if (stagePhase !== 'warmup' || answered) return;
        if (/^\d$/.test(e.key)) {
          e.preventDefault();
          handleKey(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handleKey('⌫');
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleKey('Go');
        }
      });
    }

    drawWarmup();
  }

  function renderTransition() {
    if (finished) return;
    stagePhase = 'transition';
    const untimedTarget = round.tier === 1 ? 6 : 8;
    const showUnlockProgress = round.tier >= 2 && !(callbacks.profile && callbacks.profile.calmMode) && !dynamicUseTimedSprint;

    callbacks.setPrompt(
      dynamicUseTimedSprint ? 'Calm 60s Sprint' : 'Mastery Practice',
      'Accuracy always comes before speed! Only facts you know accurately enter timed sprints.',
      dynamicUseTimedSprint
        ? 'Great warm up! Ready for a calm 60 second sprint using facts you already know accurately?'
        : `Great warm up! Let us practice ${untimedTarget} untimed facts calmly.`
    );

    const bestLine =
      dynamicUseTimedSprint && round.prevBest > 0
        ? `<span class="fact-phase-badge">★ Best: ${round.prevBest}</span>`
        : showUnlockProgress
          ? `<span class="fact-phase-badge">${verifiedNow}/${SPRINT_UNLOCK_MIN_VERIFIED} verified for 60s Sprint</span>`
          : '';

    root.innerHTML = `
      <div class="word-stage-card animate-pop">
        <h3>${dynamicUseTimedSprint ? 'Calm 60s Sprint!' : 'Ready for Practice!'}</h3>
        <p class="word-clue">
          ${
            dynamicUseTimedSprint
              ? 'Your verified facts — smooth & steady.'
              : `${untimedTarget} mixed facts · no timer.`
          }
        </p>
        ${bestLine}
        <button type="button" class="btn btn-warm btn-lg" id="btn-start-fluency">
          ${dynamicUseTimedSprint ? 'Start 60s Sprint →' : 'Start Practice →'}
        </button>
      </div>
    `;

    const startBtn = root.querySelector('#btn-start-fluency');
    startBtn.addEventListener('click', () => {
      callbacks.playClick();
      startFluency();
    });

    bindGlobalKeyHandler((e) => {
      if (stagePhase === 'transition' && e.key === 'Enter') {
        e.preventDefault();
        startBtn.click();
      }
    });
  }

  function buildFactStrategyNudge(f, guess) {
    const dir = guess < f.answer ? 'Try higher' : 'Try lower';
    if (f.op === '+') {
      if (f.a === f.b) return `${dir} — double ${f.a}!`;
      const big = Math.max(f.a, f.b);
      const small = Math.min(f.a, f.b);
      if (big < 10 && big + small > 10) {
        return `${dir} — make 10 first: ${big} + ${10 - big}, then add the rest!`;
      }
      return `${dir} — start at ${big}, then add ${small} in chunks.`;
    }
    if (f.op === '-') {
      return `${dir} — think: ${f.b} + ? = ${f.a}`;
    }
    if (f.op === 'x') {
      const hi = Math.max(f.a, f.b);
      const lo = Math.min(f.a, f.b);
      if (hi === 9) return `${dir} — try (10 × ${lo}) − ${lo}!`;
      if (hi === 4) return `${dir} — double 2 × ${lo}!`;
      if (hi >= 6 && hi <= 8) return `${dir} — split: (5 × ${lo}) + (${hi - 5} × ${lo})`;
      if (hi >= 11) return `${dir} — split: (10 × ${lo}) + (${hi - 10} × ${lo})`;
      return `${dir} — skip-count by ${hi}, ${lo} times!`;
    }
    if (f.op === '/') {
      return `${dir} — think: ${f.b} × ? = ${f.a}`;
    }
    return `${dir} — split into friendlier chunks!`;
  }

  function startFluency() {
    if (finished) return;
    stagePhase = 'fluency';
    fluencyIdx = 0;
    fluencyCorrect = 0;
    fluencyAttempts = 0;
    let factMissCount = 0;
    secondsLeft = 60;
    typedVal = '';
    pauseLock = false;

    callbacks.setPrompt(
      dynamicUseTimedSprint ? 'Calm 60s Sprint' : 'Mastery Practice',
      'Split tricky facts into 5s and 10s. Accuracy comes first!',
      ''
    );

    const untimedTarget = round.tier === 1 ? 6 : 8;

    root.innerHTML = `
      ${
        dynamicUseTimedSprint
          ? `<div class="calm-timer-wrap">
              <div class="calm-timer-head">
                <span id="fluency-score-lbl">Accurate: 0</span>
                <span id="fluency-time-lbl">60s left</span>
              </div>
              <div class="calm-timer-track">
                <div class="calm-timer-fill" id="fluency-bar" style="width:100%"></div>
              </div>
            </div>`
          : `<span class="fact-phase-badge" id="fluency-untimed-lbl">Fact 1 of ${untimedTarget}</span>`
      }
      <div class="fact-equation" id="fluency-eq"></div>
      <div class="fact-answer-display" id="fluency-input" aria-live="polite">&nbsp;</div>
      <div id="fluency-feedback" class="fact-msg-slot"></div>
      <div class="fact-keypad" id="fact-keypad">
        ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'Go']
          .map(
            (k) =>
              `<button type="button" class="keypad-btn ${k === 'Go' ? 'action-go' : ''}" data-key="${k}">${k}</button>`
          )
          .join('')}
      </div>
    `;

    const eqEl = root.querySelector('#fluency-eq');
    const inputEl = root.querySelector('#fluency-input');
    const fbEl = root.querySelector('#fluency-feedback');
    const scoreLbl = root.querySelector('#fluency-score-lbl');
    const timeLbl = root.querySelector('#fluency-time-lbl');
    const barEl = root.querySelector('#fluency-bar');
    const untimedLbl = root.querySelector('#fluency-untimed-lbl');

    function currentFact() {
      return round.fluencyQueue[fluencyIdx % round.fluencyQueue.length];
    }

    function showCurrentFact() {
      const f = currentFact();
      if (round.scopeKey && f && f.factKey) {
        getRecentSet(recentFluencyMap, round.scopeKey).add(f.factKey);
      }
      factMissCount = 0;
      typedVal = '';
      itemStartTs = performance.now();
      eqEl.textContent = f.equation;
      inputEl.textContent = '\u00A0';
      if (untimedLbl) {
        untimedLbl.textContent = `Fact ${Math.min(untimedTarget, fluencyIdx + 1)} of ${untimedTarget}`;
      }
    }

    function submitAnswer() {
      if (finished || pauseLock || typedVal === '') return;
      const f = currentFact();
      const guess = Number(typedVal);
      const elapsed = performance.now() - itemStartTs;
      const isRight = guess === f.answer;

      if (dynamicUseTimedSprint) {
        fluencyAttempts += 1;
        if (callbacks.profile) {
          recordFactAttempt(callbacks.profile, f.factKey, isRight, elapsed, getTodayKey(), {
            isUntimed: false,
          });
        }
        if (isRight) {
          fluencyCorrect += 1;
          callbacks.playCorrect();
          fbEl.innerHTML = `<div class="feedback-banner correct" style="padding:6px 14px;">Nice! ${f.equation.replace('?', f.answer)}</div>`;
          if (scoreLbl) scoreLbl.textContent = `Accurate: ${fluencyCorrect}`;
          fluencyIdx += 1;
          showCurrentFact();
        } else {
          callbacks.playRetry();
          fbEl.innerHTML = `<div class="feedback-banner retry" style="padding:6px 14px;">Remember: <strong>${f.equation.replace('?', f.answer)}</strong> (we'll review this one tomorrow!)</div>`;
          // 1.4s corrective encoding pause so the brain actually encodes the correct pair!
          pauseLock = true;
          eqEl.textContent = f.equation.replace('?', String(f.answer));
          stepTimeoutId = setTimeout(() => {
            if (finished) return;
            pauseLock = false;
            fluencyIdx += 1;
            showCurrentFact();
          }, 1400);
        }
        return;
      }

      // UNTIMED MASTERY PRACTICE (IES Rec. 6):
      // - 1st miss: non-spoiler strategy coaching + brief pause (NO immediate answer reveal!)
      // - 2nd+ miss: reveal worked fact so learner encodes it once without getting stuck
      // - Only first-try clean answers count as verified accurate (prevents copy-typing from verifying a missed fact!)
      if (isRight) {
        const wasClean = factMissCount === 0;
        if (wasClean) {
          fluencyAttempts += 1;
          fluencyCorrect += 1;
          if (callbacks.profile) {
            recordFactAttempt(callbacks.profile, f.factKey, true, elapsed, getTodayKey(), {
              isUntimed: true,
            });
          }
        }
        callbacks.playCorrect();
        fbEl.innerHTML = wasClean
          ? `<div class="feedback-banner correct" style="padding:6px 14px;">Nice! ${f.equation.replace('?', f.answer)}</div>`
          : `<div class="feedback-banner correct" style="padding:6px 14px;">Got it! ${f.equation.replace('?', f.answer)} — we'll check this one again tomorrow!</div>`;
        fluencyIdx += 1;
        if (fluencyIdx >= untimedTarget) {
          stepTimeoutId = setTimeout(finishWholeGame, 450);
          return;
        }
        showCurrentFact();
      } else {
        factMissCount += 1;
        callbacks.playRetry();
        if (factMissCount === 1) {
          fluencyAttempts += 1;
          if (callbacks.profile) {
            recordFactAttempt(callbacks.profile, f.factKey, false, elapsed, getTodayKey(), {
              isUntimed: true,
            });
          }
          fbEl.innerHTML = `<div class="feedback-banner retry" style="padding:6px 14px;">Not ${guess} — ${buildFactStrategyNudge(f, guess)}</div>`;
        } else {
          fbEl.innerHTML = `<div class="feedback-banner retry" style="padding:6px 14px;">Here's the fact: <strong>${f.equation.replace('?', f.answer)}</strong> — type ${f.answer} once to lock it in!</div>`;
        }
        typedVal = '';
        inputEl.textContent = '\u00A0';
        pauseLock = true;
        stepTimeoutId = setTimeout(() => {
          if (finished) return;
          pauseLock = false;
        }, 750);
      }
    }

    function handleKey(k) {
      if (finished || pauseLock) return;
      if (k === '⌫') {
        typedVal = typedVal.slice(0, -1);
        inputEl.textContent = typedVal || '\u00A0';
        callbacks.playClick();
      } else if (k === 'Go') {
        submitAnswer();
      } else if (/^\d$/.test(k) && typedVal.length < 3) {
        typedVal += k;
        inputEl.textContent = typedVal;
        callbacks.playClick();
      }
    }

    root.querySelectorAll('.keypad-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleKey(btn.dataset.key));
    });

    bindGlobalKeyHandler((e) => {
      if (stagePhase !== 'fluency') return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleKey(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKey('⌫');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleKey('Go');
      }
    });

    if (dynamicUseTimedSprint) {
      sprintTimerId = setInterval(() => {
        if (isModalOpen()) return;
        if (pauseLock) return; // Don't burn timer during 1.4s corrective encoding pause!
        secondsLeft -= 1;
        if (timeLbl) timeLbl.textContent = `${Math.max(0, secondsLeft)}s left`;
        if (barEl) barEl.style.width = `${Math.max(0, (secondsLeft / 60) * 100)}%`;
        if (secondsLeft <= 0) {
          finishWholeGame();
        }
      }, 1000);
    }

    showCurrentFact();
  }

  renderWarmup();
}
