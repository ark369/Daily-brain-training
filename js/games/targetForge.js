/**
 * Target Forge (Compute Pillar — Number Bonds, Flexible Mental Decomposition & Factor Forge)
 * Active construction math game where kids build equations from tactile number cards
 * to hit a Target Number — ANY valid combination using available cards is accepted!
 * - Tier 1 (Sprout): Part-part-whole number bonds (pick 2 cards that add to target 6–18).
 * - Tier 2 (Explorer): 2-card addition & subtraction forge (target 8–48).
 * - Tier 3 (Challenger): Factor Pair Forge (×) & 2-step Combo Forge (+, −, ×).
 * - Tier 4 (Trailblazer): 3-card expression forge ((a op b) op c = target) with +, −, ×!
 */

import { randInt, pickOne, shuffle } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs, getRecentRecencyRank } from '../storage.js';

export const meta = {
  id: 'target-forge',
  title: 'Target Forge',
  pillar: 'compute',
  pillarLabel: 'Compute',
  shortDesc: 'Combine number cards (+, −, ×) to hit the target!',
  scienceNote: 'Constructive target-number building develops flexible mental arithmetic and factor fluency.',
  timed: false,
};

function makeUniqueCards(required, totalCount, minV, maxV) {
  const cards = [...required];
  let guard = 0;
  while (cards.length < totalCount && guard < 80) {
    guard += 1;
    const v = randInt(minV, maxV);
    if (!cards.includes(v)) cards.push(v);
  }
  while (cards.length < totalCount) {
    cards.push(randInt(minV, maxV));
  }
  return shuffle(cards);
}

const BOND_PAIRS = [];
for (let t = 6; t <= 16; t++) {
  for (let a = 2; a <= Math.floor(t / 2); a++) {
    BOND_PAIRS.push([a, t - a, t]);
  }
}

function makeBondRound() {
  const [a, b, target] = pickOne(BOND_PAIRS);
  const cards = makeUniqueCards([a, b], 5, 1, Math.max(10, target - 1));
  return {
    kind: 'two-card',
    ops: ['+'],
    defaultOp: '+',
    target,
    cards,
    sampleSolution: `${a} + ${b} = ${target}`,
    signature: `tf1:${target}:${a}+${b}`,
    prompt: `Add 2 cards to make ${target}!`,
    speakPrompt: `Pick two number cards that add up to ${target}!`,
    strategyTip: `Pick one card and count on to ${target} — see if the number you need is sitting in the tray!`,
  };
}

function makeAddSubRound() {
  const isSub = Math.random() < 0.45;
  if (isSub) {
    const target = randInt(8, 28);
    const b = randInt(4, 15);
    const a = target + b;
    const cards = makeUniqueCards([a, b], 5, 3, a + 6);
    return {
      kind: 'two-card',
      ops: ['+', '−'],
      defaultOp: '+',
      target,
      cards,
      sampleSolution: `${a} − ${b} = ${target}`,
      signature: `tf2:sub:${target}:${a}-${b}`,
      prompt: `Use 2 cards (+ or −) for ${target}!`,
      speakPrompt: `Combine two number cards with plus or minus to make ${target}!`,
      strategyTip: `Can two smaller cards add up to ${target}, or can you subtract a smaller card from a bigger card?`,
    };
  }
  const target = randInt(16, 46);
  const a = randInt(6, target - 6);
  const b = target - a;
  const cards = makeUniqueCards([a, b], 5, 4, target - 2);
  return {
    kind: 'two-card',
    ops: ['+', '−'],
    defaultOp: '+',
    target,
    cards,
    sampleSolution: `${a} + ${b} = ${target}`,
    signature: `tf2:add:${target}:${Math.min(a, b)}+${Math.max(a, b)}`,
    prompt: `Use 2 cards (+ or −) for ${target}!`,
    speakPrompt: `Combine two number cards with plus or minus to make ${target}!`,
    strategyTip: `Look at the ones digits first! Which two cards have ones digits that combine to make ${target % 10}?`,
  };
}

const FACTOR_PAIRS = [];
for (let a = 3; a <= 9; a++) {
  for (let b = Math.max(5, a); b <= 12; b++) {
    const prod = a * b;
    if (prod >= 20 && prod <= 84) {
      FACTOR_PAIRS.push([a, b]);
    }
  }
}

function makeFactorRound() {
  const [a, b] = pickOne(FACTOR_PAIRS);
  const target = a * b;
  const cards = makeUniqueCards([a, b], 5, 3, 12);
  return {
    kind: 'two-card',
    ops: ['×'],
    defaultOp: '×',
    target,
    cards,
    sampleSolution: `${a} × ${b} = ${target}`,
    signature: `tf3:fac:${target}:${a}x${b}`,
    prompt: `Multiply 2 cards to make ${target}!`,
    speakPrompt: `Factor forge! Pick two cards that multiply together to equal ${target}.`,
    strategyTip: `Test the cards one by one: which card divides evenly into ${target}?`,
  };
}

function makeThreeCardRound(tier, preferredPattern = null) {
  if (tier >= 4) {
    const t4Ops = ['+', '−', '×', '÷'];
    const pattern = preferredPattern || pickOne(['mulAddSub', 'addThenMul', 'subThenMul', 'divThenMul', 'divThenAdd', 'mulThenDiv']);

    if (pattern === 'divThenMul') {
      const b = randInt(3, 8);
      const q = randInt(4, 9);
      const a = b * q;
      const minC = Math.max(5, Math.ceil(28 / q));
      let c = randInt(minC, 11);
      if (c === b || c === a) c = c < 11 ? c + 1 : minC;
      const target = q * c;
      let largeDistractor = Math.max(18, a + pickOne([-6, 6, 8, -4]));
      if (largeDistractor === a || largeDistractor === b || largeDistractor === c) largeDistractor += 3;
      const cards = makeUniqueCards([a, b, c, largeDistractor], 5, 3, 14);
      return {
        kind: 'three-card',
        ops: t4Ops,
        defaultOp: '+',
        target,
        cards,
        sampleSolution: `(${a} ÷ ${b}) × ${c} = ${target}`,
        signature: `tf4:dm:${target}:${a}/${b}x${c}`,
        prompt: `Use 3 cards to make ${target}!`,
        speakPrompt: `Build a three-card expression using parentheses and plus, minus, times, or divide to make ${target}!`,
        strategyTip: `Look for a pair of cards that divides evenly first — then multiply that quotient by a third card to hit ${target}!`,
      };
    }

    if (pattern === 'divThenAdd') {
      const b = randInt(3, 9);
      const q = randInt(4, 9);
      const a = b * q;
      const c = randInt(Math.max(20, 28 - q), 36);
      const target = q + c;
      let midDistractor = randInt(16, 48);
      while (midDistractor === a || midDistractor === b || midDistractor === c) {
        midDistractor = midDistractor < 48 ? midDistractor + 1 : 16;
      }
      const cards = makeUniqueCards([a, b, c, midDistractor], 5, 3, 13);
      return {
        kind: 'three-card',
        ops: t4Ops,
        defaultOp: '+',
        target,
        cards,
        sampleSolution: `(${a} ÷ ${b}) + ${c} = ${target}`,
        signature: `tf4:da:${target}:${a}/${b}+${c}`,
        prompt: `Use 3 cards to make ${target}!`,
        speakPrompt: `Build a three-card expression using parentheses and plus, minus, times, or divide to make ${target}!`,
        strategyTip: `Divide a big card evenly inside the parentheses to make a small number, then add another card to reach ${target}!`,
      };
    }

    if (pattern === 'mulThenDiv') {
      const c = pickOne([3, 4, 5, 6]);
      const k = randInt(2, 4);
      const a = c * k;
      const minB = Math.max(6, Math.ceil(28 / k));
      let b = randInt(minB, Math.min(18, Math.floor(64 / k)));
      if (b === a || b === c) b += 1;
      const target = k * b;
      const cards = makeUniqueCards([a, b, c], 5, 3, Math.max(15, a + 2));
      return {
        kind: 'three-card',
        ops: t4Ops,
        defaultOp: '+',
        target,
        cards,
        sampleSolution: `(${a} × ${b}) ÷ ${c} = ${target}`,
        signature: `tf4:md:${target}:${Math.min(a, b)}x${Math.max(a, b)}/${c}`,
        prompt: `Use 3 cards to make ${target}!`,
        speakPrompt: `Build a three-card expression using parentheses and plus, minus, times, or divide to make ${target}!`,
        strategyTip: `Try multiplying two cards inside the parentheses, then dividing cleanly by a third card to land on ${target}!`,
      };
    }

    if (pattern === 'addThenMul') {
      const a = randInt(4, 11);
      const b = randInt(4, 10);
      const c = randInt(4, 9);
      const target = (a + b) * c;
      const cards = makeUniqueCards([a, b, c], 5, 3, 14);
      return {
        kind: 'three-card',
        ops: t4Ops,
        defaultOp: '+',
        target,
        cards,
        sampleSolution: `(${a} + ${b}) × ${c} = ${target}`,
        signature: `tf4:am:${target}:${Math.min(a, b)}+${Math.max(a, b)}x${c}`,
        prompt: `Use 3 cards to make ${target}!`,
        speakPrompt: `Build a three-card expression using parentheses and plus, minus, times, or divide to make ${target}!`,
        strategyTip: `Check which card divides evenly into ${target} — then add two cards inside the parentheses to make the other factor!`,
      };
    }
    if (pattern === 'subThenMul') {
      const b = randInt(3, 9);
      const diff = randInt(5, 9);
      const a = b + diff;
      const c = randInt(6, 10);
      const target = (a - b) * c;
      const cards = makeUniqueCards([a, b, c], 5, 3, Math.max(15, a + 2));
      return {
        kind: 'three-card',
        ops: t4Ops,
        defaultOp: '+',
        target,
        cards,
        sampleSolution: `(${a} − ${b}) × ${c} = ${target}`,
        signature: `tf4:sm:${target}:${a}-${b}x${c}`,
        prompt: `Use 3 cards to make ${target}!`,
        speakPrompt: `Build a three-card expression using parentheses and plus, minus, times, or divide to make ${target}!`,
        strategyTip: `Find a factor of ${target} on the outside, then subtract two cards inside the parentheses to build the other factor!`,
      };
    }
    // mulAddSub with genuine 11+ magnitudes (target >= 28)
    const a = randInt(5, 11);
    const b = randInt(5, 9);
    const c = randInt(3, 14);
    const prod = a * b;
    const op2 = prod - c >= 28 && Math.random() < 0.5 ? '−' : '+';
    const target = op2 === '+' ? prod + c : prod - c;
    const cards = makeUniqueCards([a, b, c], 5, 3, Math.max(14, c + 2));
    return {
      kind: 'three-card',
      ops: t4Ops,
      defaultOp: '+',
      target,
      cards,
      sampleSolution: `(${a} × ${b}) ${op2} ${c} = ${target}`,
      signature: `tf4:ms:${target}:${Math.min(a, b)}x${Math.max(a, b)}${op2}${c}`,
      prompt: `Use 3 cards to make ${target}!`,
      speakPrompt: `Build a three-card equation using plus, minus, times, or divide to make ${target}!`,
      strategyTip: `Try multiplying two cards to land close to ${target}, then add or subtract the third card!`,
    };
  }

  // Tier 3: approachable 3-card combo (a × b) ± c with target >= 18
  const a = randInt(4, 8);
  const b = randInt(4, 8);
  const c = randInt(2, 9);
  const prod = a * b;
  const actualOp2 = prod - c >= 18 && Math.random() < 0.45 ? '−' : '+';
  const target = actualOp2 === '+' ? prod + c : prod - c;
  const cards = makeUniqueCards([a, b, c], 5, 2, Math.max(11, c + 2));

  return {
    kind: 'three-card',
    ops: ['+', '−', '×'],
    defaultOp: '+',
    target,
    cards,
    sampleSolution: `(${a} × ${b}) ${actualOp2} ${c} = ${target}`,
    signature: `tf3c:${target}:${Math.min(a, b)}x${Math.max(a, b)}${actualOp2}${c}`,
    prompt: `Use 3 cards to make ${target}!`,
    speakPrompt: `Build a three-card equation using plus, minus, or times to make ${target}!`,
    strategyTip: `Try multiplying two cards to get CLOSE to ${target}, then add or subtract the third card to land right on it!`,
  };
}

export function evalOp(a, op, b) {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (op === '+') return a + b;
  if (op === '−') return a - b;
  if (op === '×') return a * b;
  if (op === '÷') {
    if (b === 0 || a % b !== 0) return null;
    return a / b;
  }
  return null;
}

const canonPair = (a, op, b) => (op === '+' || op === '×' ? `${Math.min(a, b)}${op}${Math.max(a, b)}` : `${a}${op}${b}`);

export function canonicalizeExpression(isThree, v0, op1, v1, op2 = null, v2 = null) {
  if (!isThree) return canonPair(v0, op1, v1);

  const isAdd1 = op1 === '+' || op1 === '−';
  const isAdd2 = op2 === '+' || op2 === '−';
  if (isAdd1 && isAdd2) {
    const pos = [v0];
    const neg = [];
    (op1 === '+' ? pos : neg).push(v1);
    (op2 === '+' ? pos : neg).push(v2);
    pos.sort((a, b) => a - b);
    neg.sort((a, b) => a - b);
    return `add:${pos.join(',')}-${neg.join(',')}`;
  }

  const isMul1 = op1 === '×' || op1 === '÷';
  const isMul2 = op2 === '×' || op2 === '÷';
  if (isMul1 && isMul2) {
    const num = [v0];
    const den = [];
    (op1 === '×' ? num : den).push(v1);
    (op2 === '×' ? num : den).push(v2);
    num.sort((a, b) => a - b);
    den.sort((a, b) => a - b);
    return `mul:${num.join(',')}/${den.join(',')}`;
  }

  return `(${canonPair(v0, op1, v1)})${op2}${v2}`;
}

function countDistinctSolutions(round) {
  const isThree = round.kind === 'three-card';
  const sols = new Set();
  const cards = round.cards;
  const ops = round.ops;

  if (!isThree) {
    for (let i = 0; i < cards.length; i++) {
      for (let j = 0; j < cards.length; j++) {
        if (i === j) continue;
        for (const op of ops) {
          if (evalOp(cards[i], op, cards[j]) === round.target) {
            sols.add(canonicalizeExpression(false, cards[i], op, cards[j]));
          }
        }
      }
    }
  } else {
    for (let i = 0; i < cards.length; i++) {
      for (let j = 0; j < cards.length; j++) {
        if (i === j) continue;
        for (let k = 0; k < cards.length; k++) {
          if (k === i || k === j) continue;
          for (const o1 of ops) {
            const mid = evalOp(cards[i], o1, cards[j]);
            if (mid === null) continue;
            for (const o2 of ops) {
              if (evalOp(mid, o2, cards[k]) === round.target) {
                sols.add(canonicalizeExpression(true, cards[i], o1, cards[j], o2, cards[k]));
              }
            }
          }
        }
      }
    }
  }
  return sols.size;
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `target-forge:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const sessionTargets = new Set();
  const subStage = skill?.subStage || 1;
  const isRescue = Boolean(skill?.isRescue);

  const blueprints = {
    1: [makeBondRound, makeBondRound, makeBondRound, makeBondRound, makeBondRound],
    2: [makeAddSubRound, makeAddSubRound, makeAddSubRound, makeAddSubRound],
    3: [
      makeFactorRound,
      () => makeThreeCardRound(3),
      makeFactorRound,
      () => (subStage >= 3 && !isRescue ? makeThreeCardRound(4, 'mulAddSub') : makeThreeCardRound(3)),
    ],
    4: [
      () => makeThreeCardRound(4, 'mulAddSub'),
      () => makeThreeCardRound(4, 'divThenMul'),
      () => makeThreeCardRound(4, Math.random() < 0.5 ? 'addThenMul' : 'subThenMul'),
      () => makeThreeCardRound(4, Math.random() < 0.55 ? 'divThenAdd' : 'mulThenDiv'),
    ],
  };

  let taggedSecondWay = false;
  const rounds = (blueprints[tier] || blueprints[4]).map((fn) => {
    let bestFallback = null;
    let bestFallbackRank = Infinity;
    for (let a = 0; a < 32; a++) {
      const cand = fn();
      if (sessionSigs.has(cand.signature)) continue;
      const targetClash = sessionTargets.has(cand.target);
      const rank = getRecentRecencyRank(recentSigs, cand.signature);
      if (rank === -1 && !targetClash) {
        sessionSigs.add(cand.signature);
        sessionTargets.add(cand.target);
        return cand;
      }
      const effRank = (rank === -1 ? -1 : rank) + (targetClash ? 100 : 0);
      if (effRank < bestFallbackRank) {
        bestFallbackRank = effRank;
        bestFallback = cand;
      }
    }
    const chosen = bestFallback || fn();
    sessionSigs.add(chosen.signature);
    sessionTargets.add(chosen.target);
    return chosen;
  }).map((r, idx) => {
    // On Tiers 2–4 (when not in rescue), tag 1 multi-solution puzzle as a "Forge a 2nd Way!" bonus challenge!
    if (tier >= 2 && !isRescue && !taggedSecondWay && idx >= 1 && countDistinctSolutions(r) >= 2) {
      taggedSecondWay = true;
      return {
        ...r,
        requireSecondWay: true,
        prompt: `${r.prompt} (2 Ways!)`,
      };
    }
    return r;
  });

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 28);
  return rounds;
}

const OP_NAMES = {
  '+': 'plus',
  '−': 'minus',
  '×': 'times',
  '÷': 'divided by',
};

const OP_GLYPHS = {
  '+': '<svg class="forge-op-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5.5v13M5.5 12h13" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
  '−': '<svg class="forge-op-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5.5 12h13" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
  '×': '<svg class="forge-op-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
  '÷': '<svg class="forge-op-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5.5 12h13" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><circle cx="12" cy="6.4" r="2.05" fill="currentColor"/><circle cx="12" cy="17.6" r="2.05" fill="currentColor"/></svg>',
};

function renderOpGlyph(op) {
  return OP_GLYPHS[op] || op;
}

function evalPreview(a, op, b) {
  if (a === null || b === null) return null;
  const exact = evalOp(a, op, b);
  if (exact !== null) return { exact: true, value: exact, display: String(exact) };
  if (op === '÷') {
    if (b === 0) return { exact: false, value: null, display: '—' };
    return { exact: false, value: a / b, display: String(Number((a / b).toFixed(1))) };
  }
  return null;
}

export function renderRound(container, round, callbacks) {
  const isThree = round.kind === 'three-card';
  let slots = isThree ? [null, null, null] : [null, null]; // card indices into round.cards
  let activeSlot = 0;
  let op1 = round.defaultOp || '+';
  let op2 = '+';
  let openOp = null; // null | 1 | 2
  let landedOp = null; // null | 1 | 2 — triggers top-of-stack settle pop
  let solved = false;
  let hadMistake = false;
  let firstWayCanon = null;
  let firstWayExpr = '';

  const wrap = document.createElement('div');
  wrap.className = 'forge-stage';
  container.appendChild(wrap);

  function computeStep1Preview() {
    if (!isThree || slots[0] === null || slots[1] === null) return null;
    return evalPreview(round.cards[slots[0]], op1, round.cards[slots[1]]);
  }

  function computeCurrentPreview() {
    if (slots.some((s) => s === null)) return null;
    const v0 = round.cards[slots[0]];
    const v1 = round.cards[slots[1]];
    const p1 = evalPreview(v0, op1, v1);
    if (!isThree) return p1;
    if (!p1 || !p1.exact) return { exact: false, value: null, display: '—' };
    return evalPreview(p1.value, op2, round.cards[slots[2]]);
  }

  function canonicalCurrent() {
    return canonicalizeExpression(
      isThree,
      round.cards[slots[0]],
      op1,
      round.cards[slots[1]],
      op2,
      isThree ? round.cards[slots[2]] : null
    );
  }

  function nextEmptySlot(startFrom = 0) {
    for (let offset = 0; offset < slots.length; offset++) {
      const idx = (startFrom + offset) % slots.length;
      if (slots[idx] === null) return idx;
    }
    return -1;
  }

  function handleDocClick(e) {
    if (openOp === null) return;
    if (!e.target || !e.target.closest('.forge-op-wrap')) {
      openOp = null;
      render();
    }
  }

  function handleDocKeydown(e) {
    if (openOp !== null && e.key === 'Escape') {
      e.preventDefault();
      openOp = null;
      render();
    }
  }

  document.addEventListener('click', handleDocClick);
  document.addEventListener('keydown', handleDocKeydown);
  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      document.removeEventListener('click', handleDocClick);
      document.removeEventListener('keydown', handleDocKeydown);
    });
  }

  function render() {
    const step1Prev = computeStep1Preview();
    const curPrev = computeCurrentPreview();
    const curResult = curPrev && curPrev.exact ? curPrev.value : null;
    const allFilled = !slots.includes(null);
    const usedSet = new Set(slots.filter((x) => x !== null));
    const currentLanded = landedOp;
    landedOp = null;
    const hasEmpty = slots.includes(null);
    if (hasEmpty && slots[activeSlot] !== null) {
      const firstEmpty = nextEmptySlot(0);
      if (firstEmpty !== -1) activeSlot = firstEmpty;
    }

    const slotBtn = (idx) => {
      const cardIdx = slots[idx];
      const val = cardIdx !== null ? round.cards[cardIdx] : '?';
      const isNext = !solved && cardIdx === null && idx === activeSlot;
      return `<button type="button"
                      class="forge-slot ${cardIdx !== null ? 'filled' : ''} ${isNext ? 'is-next' : ''}"
                      data-slot="${idx}"
                      aria-label="${cardIdx !== null ? `Remove ${val} from slot ${idx + 1}` : `Select empty slot ${idx + 1}`}"
                      ${solved ? 'disabled' : ''}>${val}</button>`;
    };

    const opPicker = (which, activeVal) => {
      const opLabel = OP_NAMES[activeVal] || activeVal;
      if (round.ops.length === 1) {
        return `<span class="forge-op-fixed" role="img" aria-label="${opLabel}">${renderOpGlyph(activeVal)}</span>`;
      }
      const isOpen = !solved && openOp === which;
      const justLanded = !isOpen && currentLanded === which;
      const opCount = round.ops.length;
      const fanOffsets =
        opCount === 4
          ? ['81px', '27px', '-27px', '-81px']
          : opCount === 3
            ? ['54px', '0px', '-54px']
            : ['27px', '-27px'];
      return `
        <div class="forge-op-wrap ${isOpen ? 'is-open' : ''}" data-op-which="${which}">
          <button type="button"
                  class="forge-op-trigger ${isOpen ? 'is-open' : ''} ${justLanded ? 'is-landed' : ''}"
                  data-op-toggle="${which}"
                  aria-haspopup="listbox"
                  aria-expanded="${isOpen}"
                  aria-label="Spread ${opCount} operation tiles, currently ${opLabel} on top"
                  ${solved ? 'disabled' : ''}>
            ${opCount >= 4 ? '<span class="forge-stack-tile layer-4" aria-hidden="true"></span>' : ''}
            ${opCount >= 3 ? '<span class="forge-stack-tile layer-3" aria-hidden="true"></span>' : ''}
            <span class="forge-stack-tile layer-2" aria-hidden="true"></span>
            <span class="forge-stack-top">${renderOpGlyph(activeVal)}</span>
          </button>
          ${
            isOpen
              ? `<div class="forge-op-popover ${opCount >= 4 ? 'is-four' : ''}" role="listbox" aria-label="Choose operation tile to put on top">
                   ${round.ops
                     .map(
                       (op, idx) =>
                         `<button type="button"
                                  class="forge-op-opt ${activeVal === op ? 'active' : ''}"
                                  style="--fan-from-x:${fanOffsets[idx] || '0px'};"
                                  role="option"
                                  aria-selected="${activeVal === op}"
                                  aria-label="${OP_NAMES[op] || op}"
                                  data-op-choice="${op}"
                                  data-op-which="${which}">${renderOpGlyph(op)}</button>`
                     )
                     .join('')}
                 </div>`
              : ''
          }
        </div>
      `;
    };

    const resultText = curPrev ? curPrev.display : '?';
    const resultFracClass = curPrev && !curPrev.exact ? 'is-frac' : '';
    const step1Text = step1Prev ? (step1Prev.exact ? `= ${step1Prev.display}` : `≈ ${step1Prev.display}`) : 'Step 1';
    const step1FracClass = step1Prev && !step1Prev.exact ? 'is-frac' : '';

    const equationHtml = isThree
      ? `
        <div class="forge-equation-card is-three">
          <div class="forge-expr-row">
            <div class="forge-paren-group ${step1Prev && step1Prev.exact ? 'is-ready' : ''}">
              <span class="forge-paren" aria-hidden="true">(</span>
              ${slotBtn(0)}
              ${opPicker(1, op1)}
              ${slotBtn(1)}
              <span class="forge-paren" aria-hidden="true">)</span>
              <span class="forge-sub-pill ${step1Prev ? 'is-filled' : ''} ${step1FracClass}" aria-live="polite">
                ${step1Text}
              </span>
            </div>
            ${opPicker(2, op2)}
            ${slotBtn(2)}
            <span class="forge-eq-sign" aria-hidden="true">=</span>
            <span class="forge-result ${curResult === round.target ? 'match' : ''} ${resultFracClass}" aria-live="polite">${resultText}</span>
          </div>
        </div>
      `
      : `
        <div class="forge-equation-card is-two">
          <div class="forge-expr-row">
            ${slotBtn(0)}
            ${opPicker(1, op1)}
            ${slotBtn(1)}
            <span class="forge-eq-sign" aria-hidden="true">=</span>
            <span class="forge-result ${curResult === round.target ? 'match' : ''} ${resultFracClass}" aria-live="polite">${resultText}</span>
          </div>
        </div>
      `;

    wrap.innerHTML = `
      <div class="forge-target-banner">
        <span class="forge-target-label">TARGET</span>
        <span class="forge-target-num">${round.target}</span>
      </div>

      ${
        firstWayExpr
          ? `<div class="forge-first-way animate-pop">✓ Way 1: <strong>${firstWayExpr}</strong> — Now find Way #2!</div>`
          : round.requireSecondWay
            ? `<div class="forge-multi-badge">✨ Find 2 different ways!</div>`
            : ''
      }

      ${equationHtml}

      <div class="forge-cards-tray" id="forge-tray">
        ${round.cards
          .map(
            (val, idx) => `
          <button type="button"
                  class="forge-num-card ${usedSet.has(idx) ? 'used' : ''}"
                  data-card-idx="${idx}"
                  ${usedSet.has(idx) || solved ? 'disabled' : ''}>
            ${val}
          </button>`
          )
          .join('')}
      </div>

      <div class="rotate-controls">
        <button type="button" class="btn btn-secondary" id="btn-forge-clear" ${usedSet.size === 0 || solved ? 'disabled' : ''}>Clear</button>
        <button type="button" class="btn btn-primary" id="btn-forge-check" ${!allFilled || solved ? 'disabled' : ''}>
          ${firstWayExpr ? 'Forge Way #2!' : 'Forge It!'}
        </button>
      </div>
    `;

    wrap.querySelectorAll('[data-card-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (solved) return;
        const idx = Number(btn.dataset.cardIdx);
        const targetSlot = slots[activeSlot] === null ? activeSlot : nextEmptySlot(activeSlot);
        if (targetSlot === -1) return;
        callbacks.playClick();
        openOp = null;
        slots[targetSlot] = idx;
        const nextSlot = nextEmptySlot(targetSlot + 1);
        activeSlot = nextSlot !== -1 ? nextSlot : targetSlot;
        render();
      });
    });

    wrap.querySelectorAll('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (solved) return;
        const sIdx = Number(btn.dataset.slot);
        callbacks.playClick();
        openOp = null;
        if (slots[sIdx] !== null) {
          slots[sIdx] = null;
        }
        activeSlot = sIdx;
        render();
      });
    });

    wrap.querySelectorAll('[data-op-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (solved) return;
        const which = Number(btn.dataset.opToggle);
        callbacks.playClick();
        openOp = openOp === which ? null : which;
        render();
      });
    });

    wrap.querySelectorAll('[data-op-choice]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (solved) return;
        const which = Number(btn.dataset.opWhich);
        const chosenOp = btn.dataset.opChoice;
        callbacks.playClick();
        if (which === 1) op1 = chosenOp;
        else op2 = chosenOp;
        landedOp = which;
        openOp = null;
        render();
      });
    });

    wrap.querySelector('#btn-forge-clear').addEventListener('click', () => {
      if (solved) return;
      callbacks.playClick();
      openOp = null;
      slots = isThree ? [null, null, null] : [null, null];
      activeSlot = 0;
      render();
    });

    wrap.querySelector('#btn-forge-check').addEventListener('click', () => {
      if (solved) return;
      openOp = null;
      const preview = computeCurrentPreview();
      if (!preview || !preview.exact) {
        hadMistake = true;
        callbacks.onRetry('Not a whole number — pick cards that divide evenly!');
        return;
      }
      const val = preview.value;
      if (val === round.target) {
        const expr = isThree
          ? `(${round.cards[slots[0]]} ${op1} ${round.cards[slots[1]]}) ${op2} ${round.cards[slots[2]]} = ${round.target}`
          : `${round.cards[slots[0]]} ${op1} ${round.cards[slots[1]]} = ${round.target}`;
        const canon = canonicalCurrent();

        if (round.requireSecondWay && !firstWayCanon) {
          callbacks.playSwitch();
          callbacks.clearFeedback?.();
          firstWayCanon = canon;
          firstWayExpr = expr;
          slots = isThree ? [null, null, null] : [null, null];
          activeSlot = 0;
          render();
          return;
        }
        if (round.requireSecondWay && canon === firstWayCanon) {
          callbacks.onRetry(
            expr === firstWayExpr
              ? 'Already built that way — try different cards or operators!'
              : 'Same math in a new order — try different cards or operators!'
          );
          return;
        }

        solved = true;
        render();
        const msg = firstWayExpr ? `Two ways forged!` : expr;
        callbacks.onCorrect(!hadMistake, msg, {
          subtype: round.requireSecondWay ? 'two-way-forge' : round.kind,
          teachBack: firstWayExpr
            ? `Challenge someone to make ${round.target} two ways from [${round.cards.join(', ')}]!`
            : `Ask someone how they’d make ${round.target} from [${round.cards.join(', ')}]!`,
        });
      } else {
        hadMistake = true;
        const gap = Math.abs(val - round.target);
        let msg;
        if (gap <= 3) {
          msg = `Close! ${val} is just ${gap} ${val < round.target ? 'under' : 'over'} ${round.target}.`;
        } else if (round.ops.includes('×') && val < round.target / 2) {
          msg = `${val} is too small — try × to grow faster!`;
        } else if (round.ops.includes('÷') && val > round.target * 2) {
          msg = `${val} is too big — try − or ÷!`;
        } else {
          msg = `${val} is ${val < round.target ? 'too small' : 'too big'} — swap a card or operator!`;
        }
        callbacks.onRetry(msg);
      }
    });
  }

  render();
}
