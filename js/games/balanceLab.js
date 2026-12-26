/**
 * Balance Lab (Analyze Pillar — Pre-Algebraic Equivalence, Systems & Function Machines)
 * Animated brass & wood pan balance scales + Round 5 interactive Mystery Function Machine:
 * - Tier 1 (Sprout): Compare weights, fill missing blocks (1–10), & simple +k/−k/×2 Function Machine.
 * - Tier 2 (Explorer): Transitive 2-scale comparison, missing addends, & +k/−k/×m Function Machine.
 * - Tier 3 (Challenger): Visual algebra (cancellation), 2-scale systems, & 2-step Function Machine.
 * - Tier 4 (Trailblazer): Two-scale linear systems, cancel-both-sides, & quadratic/linear Function Machine.
 */

import { randInt, pickOne, shuffle, makeNumericChoices, shouldIgnoreKeyEvent } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs, getRecentRecencyRank } from '../storage.js';

export const meta = {
  id: 'balance-lab',
  title: 'Balance Lab',
  pillar: 'analyze',
  pillarLabel: 'Analyze',
  shortDesc: 'Weigh gems on tipping scales & crack Mystery Machines!',
  scienceNote: 'Pan-balance puzzles and input-output function machines build core algebraic reasoning.',
  timed: false,
};

const WEIGHT_ITEMS = {
  star: { label: 'Gold Star', short: 'Star', plural: 'Stars', color: '#F4B41A', hi: '#FFE28A', stroke: '#1F2430' },
  gem: { label: 'Teal Gem', short: 'Gem', plural: 'Gems', color: '#1FA39B', hi: '#7BE3DC', stroke: '#1F2430' },
  berry: { label: 'Coral Berry', short: 'Berry', plural: 'Berries', color: '#EB5E3C', hi: '#FFA18A', stroke: '#1F2430' },
  leaf: { label: 'Sage Acorn', short: 'Acorn', plural: 'Acorns', color: '#3FA45E', hi: '#8CE0A4', stroke: '#1F2430' },
};

function renderItemTokenSvg(item, cx, cy, forChoice = false, scale = 1) {
  const filterAttr = forChoice ? '' : 'filter="url(#bal-obj-shadow)"';
  const scaleStr = scale === 1 ? '' : ` scale(${scale})`;
  if (item.type === 'num') {
    return `
      <g transform="translate(${cx}, ${cy})${scaleStr}" ${filterAttr}>
        <rect x="-18" y="-30" width="36" height="30" rx="8" fill="#2A354B" stroke="#181F2E" stroke-width="2.1"/>
        <rect x="-15" y="-27" width="30" height="5" rx="2.5" fill="rgba(255,255,255,0.16)"/>
        <text x="0" y="-9" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">${item.value}</text>
      </g>
    `;
  }
  if (item.type === 'mystery') {
    return `
      <g transform="translate(${cx}, ${cy})${scaleStr}" ${filterAttr}>
        <rect x="-18" y="-30" width="36" height="30" rx="8" fill="#FFE8A3" stroke="#B67600" stroke-width="2.2" stroke-dasharray="4 2.5"/>
        <text x="0" y="-9" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="17" font-weight="700" fill="#8C5800">?</text>
      </g>
    `;
  }
  const info = WEIGHT_ITEMS[item.kind] || WEIGHT_ITEMS.gem;
  if (item.kind === 'star') {
    return `
      <g transform="translate(${cx}, ${cy})${scaleStr} translate(0, -17)" ${filterAttr}>
        <path d="M0,-17 L5,-6 L17,-5 L7.5,3.5 L10.5,15.5 L0,9 L-10.5,15.5 L-7.5,3.5 L-17,-5 L-5,-6 Z"
              fill="${info.color}" stroke="${info.stroke}" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M0,-12 L3,-5 L-4,-4 Z" fill="${info.hi}" opacity="0.85"/>
      </g>
    `;
  }
  if (item.kind === 'gem') {
    return `
      <g transform="translate(${cx}, ${cy})${scaleStr} translate(0, -16)" ${filterAttr}>
        <polygon points="0,-17 16,-4 10,14 -10,14 -16,-4"
                 fill="${info.color}" stroke="${info.stroke}" stroke-width="2.1" stroke-linejoin="round"/>
        <polygon points="0,-13 10,-4 0,0 -10,-4" fill="${info.hi}" opacity="0.72"/>
      </g>
    `;
  }
  if (item.kind === 'berry') {
    return `
      <g transform="translate(${cx}, ${cy})${scaleStr} translate(0, -15)" ${filterAttr}>
        <circle cx="0" cy="1" r="14.5" fill="${info.color}" stroke="${info.stroke}" stroke-width="2.1"/>
        <ellipse cx="-4.5" cy="-4.5" rx="4.2" ry="2.6" transform="rotate(-25 -4.5 -4.5)" fill="${info.hi}" opacity="0.82"/>
        <path d="M-3,-13 Q1,-21 7,-15" fill="none" stroke="#2D7B48" stroke-width="2.6" stroke-linecap="round"/>
      </g>
    `;
  }
  return `
    <g transform="translate(${cx}, ${cy})${scaleStr} translate(0, -15)" ${filterAttr}>
      <ellipse cx="0" cy="3" rx="13" ry="12.5" fill="${info.color}" stroke="${info.stroke}" stroke-width="2.1"/>
      <ellipse cx="-4.5" cy="1" rx="3.2" ry="5" fill="${info.hi}" opacity="0.65"/>
      <rect x="-14" y="-14" width="28" height="8.5" rx="3.8" fill="#7B563E" stroke="${info.stroke}" stroke-width="2"/>
    </g>
  `;
}

function renderScaleSvg(scale) {
  // tilt: negative = left heavier (left dips down), positive = right heavier, 0 = balanced
  const angle = scale.tilt < 0 ? -9 : scale.tilt > 0 ? 9 : 0;

  const drawPanItems = (items, centerX, panY) => {
    const count = items.length;
    const itemScale = count >= 4 ? 0.86 : 1;
    const spacing = count >= 4 ? 33 : 39;
    const startX = centerX - ((count - 1) * spacing) / 2;
    return items
      .map((it, idx) => renderItemTokenSvg(it, startX + idx * spacing, panY - 3, false, itemScale))
      .join('');
  };

  const statusLabel =
    scale.tilt === 0 ? 'BALANCED (=)' : scale.tilt < 0 ? 'LEFT IS HEAVIER' : 'RIGHT IS HEAVIER';
  const pillFill = scale.tilt === 0 ? '#E3F4EB' : '#EFEAE0';
  const pillText = scale.tilt === 0 ? '#1E6E46' : '#585F6D';

  return `
    <svg class="scale-svg" viewBox="0 0 400 186" role="img" aria-label="Pan balance scale: ${statusLabel}">
      <defs>
        <filter id="bal-obj-shadow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-color="#1E2430" flood-opacity="0.2"/>
        </filter>
      </defs>

      <!-- Quiet, recessed warm-linen scale frame so pan objects command attention -->
      <rect x="144" y="138" width="112" height="9" rx="4.5" fill="#E6DFD3" stroke="#CFC7B9" stroke-width="1.2"/>
      <rect x="195" y="68" width="10" height="71" rx="4" fill="#EAE4D9" stroke="#CFC7B9" stroke-width="1.2"/>

      <!-- Beam + Pans -->
      <g class="scale-beam-group" style="transform: rotate(${angle}deg);">
        <line x1="66" y1="68" x2="334" y2="68" stroke="#C2B9AC" stroke-width="3.4" stroke-linecap="round"/>

        <!-- Left Pan -->
        <line x1="79" y1="68" x2="54" y2="112" stroke="#D3CCC0" stroke-width="1.3"/>
        <line x1="79" y1="68" x2="104" y2="112" stroke="#D3CCC0" stroke-width="1.3"/>
        <path d="M 10 112 L 148 112 L 136 121 L 22 121 Z" fill="#EFE9DF" stroke="#CBC3B6" stroke-width="1.3" stroke-linejoin="round"/>
        ${drawPanItems(scale.left, 79, 112)}

        <!-- Right Pan -->
        <line x1="321" y1="68" x2="296" y2="112" stroke="#D3CCC0" stroke-width="1.3"/>
        <line x1="321" y1="68" x2="346" y2="112" stroke="#D3CCC0" stroke-width="1.3"/>
        <path d="M 252 112 L 390 112 L 378 121 L 264 121 Z" fill="#EFE9DF" stroke="#CBC3B6" stroke-width="1.3" stroke-linejoin="round"/>
        ${drawPanItems(scale.right, 321, 112)}
      </g>

      <!-- Subtle pivot pin -->
      <circle cx="200" cy="68" r="5" fill="#DDD6CA" stroke="#B9B0A2" stroke-width="1.3"/>

      <!-- Clean status pill below base -->
      <rect x="136" y="158" width="128" height="22" rx="11" fill="${pillFill}" stroke="#D8D0C4" stroke-width="1.1"/>
      <text x="200" y="173" text-anchor="middle" font-family="Lexend, sans-serif" font-size="11" font-weight="700" fill="${pillText}">
        ${statusLabel}
      </text>
    </svg>
  `;
}

const ALL_KINDS = ['star', 'gem', 'berry', 'leaf'];

function makeCompareRound(tier) {
  const kinds = shuffle(ALL_KINDS).slice(0, 3);
  const [heaviest, middle, lightest] = kinds;
  const askLightest = tier >= 2 ? Math.random() < 0.45 : Math.random() < 0.25;

  // Scale 1 compares heaviest vs middle; Scale 2 compares middle vs lightest
  const flip1 = Math.random() < 0.5;
  const flip2 = Math.random() < 0.5;
  const scale1 = flip1
    ? { left: [{ type: 'shape', kind: middle }], right: [{ type: 'shape', kind: heaviest }], tilt: 1 }
    : { left: [{ type: 'shape', kind: heaviest }], right: [{ type: 'shape', kind: middle }], tilt: -1 };
  const scale2 = flip2
    ? { left: [{ type: 'shape', kind: lightest }], right: [{ type: 'shape', kind: middle }], tilt: 1 }
    : { left: [{ type: 'shape', kind: middle }], right: [{ type: 'shape', kind: lightest }], tilt: -1 };

  const scales = shuffle([scale1, scale2]);
  const answerKind = askLightest ? lightest : heaviest;
  const options = shuffle(kinds).map((k) => ({
    key: k,
    label: WEIGHT_ITEMS[k].label,
  }));

  const hLbl = WEIGHT_ITEMS[heaviest].short;
  const mLbl = WEIGHT_ITEMS[middle].short;
  const lLbl = WEIGHT_ITEMS[lightest].short;

  return {
    kind: 'compare',
    subkind: 'transitive-compare',
    tier,
    signature: `cmp:${askLightest ? 'L' : 'H'}:${heaviest}-${middle}-${lightest}`,
    scales,
    options,
    answerKey: answerKind,
    prompt: askLightest ? 'Which is the LIGHTEST?' : 'Which is the HEAVIEST?',
    speakPrompt: askLightest
      ? 'Look at both balance scales. Which object is the lightest?'
      : 'Look at both balance scales. Remember, the heavier side goes DOWN! Which object is the heaviest?',
    strategyTip: askLightest
      ? 'The heavier side pushes DOWN and the lighter side rises UP! Find the one that rises UP and never pushes another down.'
      : 'The heavier side pushes DOWN! Find the object that pushes down on one scale and never gets lifted on the other.',
    workedSteps: [
      { label: 'Step 1 · Read Scale 1 & Scale 2', text: `Find which object sits in the middle: ${hLbl} > ${mLbl} and ${mLbl} > ${lLbl}.` },
      { label: 'Step 2 · Link the chain', text: `Order from heaviest to lightest: ${hLbl} > ${mLbl} > ${lLbl}. So the ${askLightest ? 'lightest' : 'heaviest'} is the ${WEIGHT_ITEMS[answerKind].label}!` },
    ],
    teachBack: `Explain the "chain trick" (${hLbl} > ${mLbl} > ${lLbl}) — how can you tell which is ${askLightest ? 'lightest' : 'heaviest'} without weighing them directly?`,
  };
}

function makeMissingWeightRound(tier) {
  const total = tier === 1 ? randInt(5, 10) : randInt(11, 24);
  const minKnown = tier === 1 ? 1 : 3;
  let known = randInt(minKnown, total - minKnown);
  let missing = total - known;

  let fullPan;
  if (tier === 1) {
    // Tier 1 (ages 5–6): clean single total weight on the full pan
    fullPan = [{ type: 'num', value: total }];
  } else {
    const minPart = 3;
    let partA = randInt(minPart, total - minPart);
    let partB = total - partA;
    // Avoid trivial identity like [6, 5] vs [6, ?] so kids actually compute the sum
    if (partA === known || partB === known) {
      const validAlts = [];
      for (let v = minKnown; v <= total - minKnown; v++) {
        if (v !== partA && v !== partB) validAlts.push(v);
      }
      if (validAlts.length > 0) {
        known = pickOne(validAlts);
        missing = total - known;
      }
    }
    fullPan = [
      { type: 'num', value: partA },
      { type: 'num', value: partB },
    ];
  }

  const mysteryPan = Math.random() < 0.5
    ? [{ type: 'num', value: known }, { type: 'mystery' }]
    : [{ type: 'mystery' }, { type: 'num', value: known }];
  const solvedMysteryPan = mysteryPan.map((it) =>
    it.type === 'mystery' ? { type: 'num', value: missing } : it
  );

  const mysteryOnLeft = Math.random() < 0.5;
  const left = mysteryOnLeft ? mysteryPan : fullPan;
  const right = mysteryOnLeft ? fullPan : mysteryPan;
  const solvedLeft = mysteryOnLeft ? solvedMysteryPan : fullPan;
  const solvedRight = mysteryOnLeft ? fullPan : solvedMysteryPan;
  const tilt = mysteryOnLeft ? 1 : -1;
  const fullSide = mysteryOnLeft ? 'right' : 'left';
  const mysterySide = mysteryOnLeft ? 'left' : 'right';
  const fullSumText = fullPan.length === 2 ? `${fullPan[0].value} + ${fullPan[1].value} = ${total}` : `${total}`;
  const canonicalFull = [...fullPan.map((p) => p.value)].sort((a, b) => a - b).join('+');

  return {
    kind: 'numeric',
    subkind: 'missing-addend',
    tier,
    signature: `miss:${total}:${missing}:${canonicalFull}`,
    scales: [{ left, right, tilt }],
    solvedScale: { left: solvedLeft, right: solvedRight, tilt: 0 },
    choices: makeNumericChoices(missing, 4, 1, 4),
    answer: missing,
    diagMeta: { total, known },
    prompt: 'Which weight balances the scale?',
    speakPrompt: `Make both sides equal! Add up the ${fullSide} pan, then find what weight goes with ${known} on the ${mysterySide} pan to balance it.`,
    strategyTip: `Find the total on the full ${fullSide} pan first, then ask what weight joins ${known} to make both pans equal!`,
    solvedNote: `Both pans total ${total}: ${known} + ${missing} = ${total}!`,
    workedSteps: [
      { label: `Step 1 · Total the ${fullSide} pan`, text: `The ${fullSide} pan weighs ${fullSumText}.` },
      { label: 'Step 2 · Balance the mystery pan', text: `Take away the ${known} already there: ${total} − ${known} = ${missing}.` },
    ],
    teachBack: `Show how you balanced ${known} + ? = ${fullPan.map((p) => p.value).join(' + ')} by making both sides equal ${total}!`,
  };
}

function makeEqualGroupRound(tier, preferredKind = null) {
  const shapeKind = preferredKind || pickOne(ALL_KINDS);
  const info = WEIGHT_ITEMS[shapeKind];
  const count = tier === 1 ? pickOne([2, 2, 3]) : pickOne([2, 3, 4]);
  const xVal = tier === 1 ? (count === 2 ? randInt(2, 9) : randInt(2, 5)) : randInt(2, 9);
  const total = count * xVal;

  const shapePan = Array.from({ length: count }, () => ({ type: 'shape', kind: shapeKind }));
  const numPan = [{ type: 'num', value: total }];
  const flip = Math.random() < 0.5;
  const left = flip ? numPan : shapePan;
  const right = flip ? shapePan : numPan;

  return {
    kind: 'numeric',
    subkind: 'equal-groups',
    tier,
    signature: `eqgrp:${count}:${xVal}`,
    scales: [{ left, right, tilt: 0 }],
    choices: makeNumericChoices(xVal, 4, 1, 4),
    answer: xVal,
    diagMeta: { count, total, shapeName: info.short, shapePlural: info.plural },
    prompt: `How much does 1 ${info.short} weigh?`,
    speakPrompt: `The scale is balanced! ${count} matching ${info.plural} balance ${total}. How much does 1 ${info.short} weigh?`,
    strategyTip: `All ${count} ${info.plural} weigh the exact same amount — share ${total} into ${count} equal groups!`,
    solvedNote: `${count} matching ${info.plural} share ${total} equally: ${total} ÷ ${count} = ${xVal}!`,
    workedSteps: [
      { label: 'Step 1 · Count equal shapes', text: `There are ${count} identical ${info.plural} balancing ${total}.` },
      { label: 'Step 2 · Split equally', text: `Divide ${total} into ${count} equal parts: ${total} ÷ ${count} = ${xVal}.` },
    ],
    teachBack: `Ask someone: if ${count} identical ${info.plural} balance ${total}, how much does 1 ${info.short} weigh?`,
  };
}

function makeVisualAlgebraRound(tier = 3, preferredKind = null) {
  const shapeKind = preferredKind || pickOne(ALL_KINDS);
  const info = WEIGHT_ITEMS[shapeKind];
  const xVal = tier >= 4 ? randInt(4, 12) : tier <= 2 ? randInt(2, 7) : randInt(2, 10);
  const count = pickOne([2, 3]);
  const extra = tier >= 4 ? randInt(3, 15) : tier <= 2 ? randInt(1, 6) : randInt(1, 9);
  const rightTotal = count * xVal + extra;

  const shapePan = [
    ...Array.from({ length: count }, () => ({ type: 'shape', kind: shapeKind })),
    { type: 'num', value: extra },
  ];
  const numPan = [{ type: 'num', value: rightTotal }];
  const flip = Math.random() < 0.45;
  const left = flip ? numPan : shapePan;
  const right = flip ? shapePan : numPan;

  const simpShapePan = Array.from({ length: count }, () => ({ type: 'shape', kind: shapeKind }));
  const simpNumPan = [{ type: 'num', value: rightTotal - extra }];
  const cancelSteps = [
    {
      label: `✂ Remove ${extra} from both`,
      scaleIndex: 0,
      nextScale: { left: flip ? simpNumPan : simpShapePan, right: flip ? simpShapePan : simpNumPan, tilt: 0 },
    },
  ];

  return {
    kind: 'numeric',
    subkind: 'visual-algebra',
    tier,
    signature: `alg:${count}:${xVal}:${extra}`,
    scales: [{ left, right, tilt: 0 }],
    cancelSteps,
    choices: makeNumericChoices(xVal, 4, 1, 4),
    answer: xVal,
    diagMeta: { count, extra, rightTotal, remainder: rightTotal - extra, shapeName: info.short, shapePlural: info.plural },
    prompt: `How much does 1 ${info.short} weigh?`,
    speakPrompt: `The scale is balanced! ${count} ${info.plural} plus ${extra} balance ${rightTotal}. How much does 1 ${info.short} weigh?`,
    strategyTip: `Keep the scale level by taking the same extra number off BOTH pans first, then split what stays equally among the ${count} ${info.plural}!`,
    solvedNote: `Taking ${extra} off both pans leaves ${count} ${info.plural} = ${rightTotal - extra}, so 1 ${info.short} = ${xVal}!`,
    workedSteps: [
      { label: `Step 1 · Simplify both pans`, text: `Take ${extra} off BOTH pans so the scale stays balanced: ${rightTotal} − ${extra} = ${rightTotal - extra}.` },
      { label: `Step 2 · Share equally`, text: `Now ${count} ${info.plural} = ${rightTotal - extra}, so divide by ${count}: ${rightTotal - extra} ÷ ${count} = ${xVal}.` },
    ],
    reflection: {
      question: `Why did removing ${extra} from both pans keep it level?`,
      options: [
        { label: 'Equal changes keep it balanced', good: true, reply: 'Exact algebra rule! Whatever you take off one pan, take off the other!' },
        { label: 'Shapes became lighter', good: false, reply: 'The shapes stay the same weight — removing the same number from both sides just cleans up the equation!' },
      ],
    },
    teachBack: `Show how you solved ${count} ${info.plural} + ${extra} = ${rightTotal} by taking ${extra} off BOTH sides first!`,
  };
}

function makeCancelBothSidesRound(tier = 3, preferredKind = null, gentle = false) {
  const shapeKind = preferredKind || pickOne(ALL_KINDS);
  const info = WEIGHT_ITEMS[shapeKind];
  // Tier 4 always requires multi-step cancellation + division while staying <= 4 items per pan:
  // 70%: 3x + smallNum = x + bigNum (cancel x, cancel smallNum, ÷2)
  // 30%: 4x = x + bigNum (cancel x, ÷3 with larger xVal)
  const useThreeDiv = tier >= 4 && !gentle && Math.random() < 0.3;
  const extraShapes = tier >= 4 ? (useThreeDiv ? 3 : 2) : Math.random() < 0.65 ? 1 : 2;
  const xVal = tier >= 4 ? (useThreeDiv ? randInt(6, 13) : randInt(4, gentle ? 10 : 14)) : randInt(3, 10);
  const smallNum = tier >= 4 ? (useThreeDiv ? 0 : randInt(3, gentle ? 9 : 14)) : extraShapes === 2 ? 0 : randInt(1, 7);
  const bigNum = smallNum + extraShapes * xVal;

  const sideA = [
    ...Array.from({ length: 1 + extraShapes }, () => ({ type: 'shape', kind: shapeKind })),
    ...(smallNum > 0 ? [{ type: 'num', value: smallNum }] : []),
  ];
  const sideB = [{ type: 'shape', kind: shapeKind }, { type: 'num', value: bigNum }];

  const flip = Math.random() < 0.45;
  const left = flip ? sideB : sideA;
  const right = flip ? sideA : sideB;

  // Interactive step-by-step pan simplification (never directly reveals 1 shape = answer!)
  const step1A = [
    ...Array.from({ length: extraShapes }, () => ({ type: 'shape', kind: shapeKind })),
    ...(smallNum > 0 ? [{ type: 'num', value: smallNum }] : []),
  ];
  const step1B = [{ type: 'num', value: bigNum }];
  const cancelSteps = [
    {
      label: `✂ Remove 1 ${info.short} from both`,
      scaleIndex: 0,
      nextScale: { left: flip ? step1B : step1A, right: flip ? step1A : step1B, tilt: 0 },
    },
  ];
  if (smallNum > 0 && extraShapes >= 2) {
    const step2A = Array.from({ length: extraShapes }, () => ({ type: 'shape', kind: shapeKind }));
    const step2B = [{ type: 'num', value: bigNum - smallNum }];
    cancelSteps.push({
      label: `✂ Remove ${smallNum} from both`,
      scaleIndex: 0,
      nextScale: { left: flip ? step2B : step2A, right: flip ? step2A : step2B, tilt: 0 },
    });
  }

  const numStep = smallNum > 0 ? ` and remove ${smallNum} from both pans` : '';
  const solvedFinal =
    extraShapes === 1
      ? `That leaves 1 ${info.short} = ${xVal}!`
      : `That leaves ${extraShapes} ${info.plural} = ${extraShapes * xVal}, so 1 ${info.short} = ${xVal}!`;

  return {
    kind: 'numeric',
    subkind: 'cancel-both-sides',
    tier,
    signature: `cancel:${extraShapes}:${xVal}:${smallNum}`,
    scales: [{ left, right, tilt: 0 }],
    cancelSteps,
    choices: makeNumericChoices(xVal, 4, 1, tier >= 4 ? 3 : 4),
    answer: xVal,
    diagMeta: {
      count: extraShapes,
      extra: smallNum,
      rightTotal: bigNum,
      remainder: extraShapes * xVal,
      shapeName: info.short,
      shapePlural: info.plural,
    },
    prompt: `How much does 1 ${info.short} weigh?`,
    speakPrompt: `Both pans have ${info.plural}! Try taking one ${info.short} off each pan to see what is left. How much does 1 ${info.short} weigh?`,
    strategyTip: `Spot matching items on BOTH pans! Use the "Remove from both" tool to clear duplicates while keeping the scale level.`,
    solvedNote: `Removing 1 ${info.short} from both pans${numStep}: ${solvedFinal}`,
    workedSteps: [
      { label: `Step 1 · Cancel matching shapes`, text: `Take 1 ${info.short} off BOTH pans. That leaves ${extraShapes} ${extraShapes === 1 ? info.short : info.plural}${smallNum > 0 ? ` + ${smallNum}` : ''} = ${bigNum}.` },
      ...(smallNum > 0
        ? [{ label: `Step 2 · Cancel the extra number`, text: `Take ${smallNum} off BOTH pans: ${bigNum} − ${smallNum} = ${extraShapes * xVal}.` }]
        : []),
      {
        label: `Step ${smallNum > 0 ? 3 : 2} · Find 1 ${info.short}`,
        text: extraShapes === 1 ? `1 ${info.short} = ${xVal}!` : `Split ${extraShapes * xVal} ÷ ${extraShapes} = ${xVal}!`,
      },
    ],
    teachBack: `Explain how cancelling 1 ${info.short} from BOTH pans turned a tricky scale into a much simpler puzzle!`,
  };
}

function makeTwoScaleSystemRound(tier = 4, gentle = false) {
  const [kindA, kindB] = shuffle(ALL_KINDS).slice(0, 2);
  const infoA = WEIGHT_ITEMS[kindA];
  const infoB = WEIGHT_ITEMS[kindB];
  const valA = randInt(tier >= 4 ? (gentle ? 3 : 4) : 2, tier >= 4 ? (gentle ? 9 : 11) : 7);
  const valB = randInt(tier >= 4 ? (gentle ? 3 : 4) : 2, tier >= 4 ? (gentle ? 9 : 12) : 8);
  const countA = pickOne([2, 3]);
  // Tier 4 always requires solving Scale 1 with an offset AND Scale 2 with countB >= 2 (kept <= 4 items/pan!)
  const extraA = tier >= 4 ? randInt(3, gentle ? 8 : 11) : 0;
  const countB = tier >= 4 ? pickOne([2, 3]) : pickOne([1, 2]);
  const countAInS2 = tier >= 4 ? (countB === 3 ? 1 : pickOne([1, 2])) : 1;

  const s1Shapes = [
    ...Array.from({ length: countA }, () => ({ type: 'shape', kind: kindA })),
    ...(extraA > 0 ? [{ type: 'num', value: extraA }] : []),
  ];
  const s1Total = countA * valA + extraA;
  const s1Num = [{ type: 'num', value: s1Total }];
  const flip1 = Math.random() < 0.35;
  const scale1 = {
    left: flip1 ? s1Num : s1Shapes,
    right: flip1 ? s1Shapes : s1Num,
    tilt: 0,
  };

  const cancelSteps = [];
  if (extraA > 0) {
    const s1CleanShapes = Array.from({ length: countA }, () => ({ type: 'shape', kind: kindA }));
    const s1CleanNum = [{ type: 'num', value: countA * valA }];
    cancelSteps.push({
      label: `✂ Remove ${extraA} (Scale 1)`,
      scaleIndex: 0,
      nextScale: { left: flip1 ? s1CleanNum : s1CleanShapes, right: flip1 ? s1CleanShapes : s1CleanNum, tilt: 0 },
    });
  }

  const s2Shapes = [
    ...Array.from({ length: countAInS2 }, () => ({ type: 'shape', kind: kindA })),
    ...Array.from({ length: countB }, () => ({ type: 'shape', kind: kindB })),
  ];
  const s2Total = countAInS2 * valA + countB * valB;
  const s2Num = [{ type: 'num', value: s2Total }];
  const flip2 = Math.random() < 0.35;
  const scale2 = {
    left: flip2 ? s2Num : s2Shapes,
    right: flip2 ? s2Shapes : s2Num,
    tilt: 0,
  };

  const s1Worked =
    extraA > 0
      ? `Take ${extraA} off Scale 1 (${s1Total} − ${extraA} = ${countA * valA}), then ÷ ${countA} → 1 ${infoA.short} = ${valA}.`
      : `${countA} ${infoA.plural} = ${s1Total}, so 1 ${infoA.short} = ${valA}.`;
  const aContrib = countAInS2 * valA;
  const s2Worked =
    countB === 1
      ? `Replace ${countAInS2} ${infoA.short} with ${aContrib}: ${s2Total} − ${aContrib} = ${valB}!`
      : `Replace ${countAInS2} ${countAInS2 === 1 ? infoA.short : infoA.plural} with ${aContrib}: ${s2Total} − ${aContrib} = ${countB * valB}, then ÷ ${countB} → ${valB}!`;

  return {
    kind: 'numeric',
    subkind: 'two-scale-system',
    tier,
    signature: `sys:${countA}:${valA}:${extraA}:${countAInS2}:${countB}:${valB}`,
    scales: [scale1, scale2],
    cancelSteps,
    choices: makeNumericChoices(valB, 4, 1, tier >= 4 ? 3 : 4),
    answer: valB,
    diagMeta: {
      valA,
      valB,
      countB,
      bTotal: countB * valB,
      shapeA: infoA.short,
      shapeB: infoB.short,
      shapeBPlural: infoB.plural,
    },
    prompt: `How much does 1 ${infoB.short} weigh?`,
    speakPrompt: `Both scales are balanced. Use the top scale to find the ${infoA.short} first, then solve for 1 ${infoB.short}.`,
    strategyTip: `Solve the top scale first to discover what 1 ${infoA.short} weighs, then swap each ${infoA.short} on the bottom scale with that number!`,
    solvedNote: `Scale 1 gives 1 ${infoA.short} = ${valA}; plugging into Scale 2 gives 1 ${infoB.short} = ${valB}!`,
    workedSteps: [
      { label: `Step 1 · Solve Scale 1 (${infoA.short})`, text: s1Worked },
      { label: `Step 2 · Substitute into Scale 2 (${infoB.short})`, text: s2Worked },
    ],
    teachBack: `Explain your 2-scale substitution! First you found 1 ${infoA.short} = ${valA}, then how did that unlock 1 ${infoB.short} = ${valB}?`,
  };
}

/**
 * High-transfer Algebraic Function Machine (IN -> [ ? ] -> OUT)
 * Includes 3 safe experimental probe inputs so kids can test 1 extra number
 * (like 0, 1, or 10) to deduce the hidden rule interactively!
 */
export function makeFunctionMachineRound(tier, preferredFamily = null) {
  let fn;
  let ruleLabel;
  let sig;
  let workedRule;
  let inputs;
  let probeCandidates;

  if (tier === 1) {
    const roll = Math.random();
    const opFn =
      roll < 4 / 8
        ? () => {
            const k = randInt(1, 4);
            return {
              fn: (x) => x + k,
              ruleLabel: `+ ${k}`,
              sig: `fm1:+${k}`,
              inputs: shuffle([1, 2, 3, 4, 5, 6]).slice(0, 4),
              probeCandidates: [0, 7, 8, 9, 10],
              workedRule: `Every number going in gets +${k} added to it.`,
            };
          }
        : roll < 7 / 8
          ? () => {
              const k = randInt(1, 3);
              return {
                fn: (x) => x - k,
                ruleLabel: `− ${k}`,
                sig: `fm1:-${k}`,
                inputs: shuffle([4, 5, 6, 7, 8, 9]).slice(0, 4),
                probeCandidates: [3, 10, 11],
                workedRule: `The machine subtracts ${k} from every input.`,
              };
            }
          : () => ({
              fn: (x) => x * 2,
              ruleLabel: 'Double (× 2)',
              sig: 'fm1:x2',
              inputs: shuffle([1, 2, 3, 4, 5, 6]).slice(0, 4),
              probeCandidates: [0, 7, 8, 10],
              workedRule: 'The machine DOUBLES every input (× 2).',
            });
    ({ fn, ruleLabel, sig, inputs, probeCandidates, workedRule } = opFn());
  } else if (tier === 2) {
    const ops = [
      () => {
        const k = randInt(4, 12);
        return {
          fn: (x) => x + k,
          ruleLabel: `+ ${k}`,
          sig: `fm2:+${k}`,
          inputs: shuffle([3, 5, 7, 9, 12, 15]).slice(0, 4),
          probeCandidates: [0, 1, 10, 20],
          workedRule: `The machine adds +${k} to every input.`,
        };
      },
      () => {
        const k = randInt(3, 8);
        return {
          fn: (x) => x - k,
          ruleLabel: `− ${k}`,
          sig: `fm2:-${k}`,
          inputs: shuffle([10, 12, 15, 18, 20, 24]).slice(0, 4),
          probeCandidates: [9, 11, 14, 30],
          workedRule: `The machine subtracts ${k} from every input.`,
        };
      },
      () => {
        const m = pickOne([2, 3, 4, 5, 10]);
        return {
          fn: (x) => x * m,
          ruleLabel: `× ${m}`,
          sig: `fm2:x${m}`,
          inputs: shuffle([2, 3, 4, 5, 6, 7, 8]).slice(0, 4),
          probeCandidates: [0, 1, 9, 10],
          workedRule: `The machine multiplies every input by ${m}.`,
        };
      },
    ];
    ({ fn, ruleLabel, sig, inputs, probeCandidates, workedRule } = pickOne(ops)());
  } else if (tier === 3) {
    const ops = [
      () => {
        const m = pickOne([2, 3]);
        const b = randInt(1, 5);
        return {
          fn: (x) => x * m + b,
          ruleLabel: `× ${m}, then + ${b}`,
          sig: `fm3:${m}x+${b}`,
          inputs: shuffle([2, 3, 4, 5, 6, 7, 8]).slice(0, 4),
          probeCandidates: [0, 1, 10, 12],
          workedRule: `Two-step rule: multiply the input by ${m}, then add ${b}.`,
        };
      },
      () => {
        const m = pickOne([2, 3, 4]);
        const b = randInt(1, 3);
        return {
          fn: (x) => x * m - b,
          ruleLabel: `× ${m}, then − ${b}`,
          sig: `fm3:${m}x-${b}`,
          inputs: shuffle([2, 3, 4, 5, 6, 7, 8]).slice(0, 4),
          probeCandidates: [1, 9, 10, 11],
          workedRule: `Two-step rule: multiply the input by ${m}, then subtract ${b}.`,
        };
      },
      () => {
        const b = randInt(1, 5);
        return {
          fn: (x) => x / 2 + b,
          ruleLabel: `÷ 2, then + ${b}`,
          sig: `fm3:half+${b}`,
          inputs: shuffle([4, 6, 8, 10, 12, 14]).slice(0, 4),
          probeCandidates: [0, 2, 16, 20],
          workedRule: `Take half of the input (÷ 2), then add ${b}.`,
        };
      },
    ];
    ({ fn, ruleLabel, sig, inputs, probeCandidates, workedRule } = pickOne(ops)());
  } else {
    // Tier 4: 5 distinct algebraic families (linear, quadratic +c, quadratic -c, pronic n(n+1), double quadratic)
    const families = {
      linear: () => {
        const m = pickOne([3, 4, 5, 6]);
        const b = pickOne([-5, -4, -3, 3, 5, 7]);
        const sign = b >= 0 ? `+ ${b}` : `− ${Math.abs(b)}`;
        return {
          fn: (x) => x * m + b,
          ruleLabel: `${m}n ${sign}`,
          sig: `fm4:${m}x+${b}`,
          inputs: shuffle([2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4),
          probeCandidates: [1, 10, 11, 12],
          workedRule: `Linear function: multiply by ${m}, then ${sign}.`,
        };
      },
      sqPlus: () => {
        const c = randInt(2, 6);
        return {
          fn: (x) => x * x + c,
          ruleLabel: `n² + ${c}`,
          sig: `fm4:sq+${c}`,
          inputs: shuffle([2, 3, 4, 5, 6, 7]).slice(0, 4),
          probeCandidates: [0, 1, 8, 10],
          workedRule: `Square the input (n × n), then add ${c}.`,
        };
      },
      sqMinus: () => {
        const c = randInt(1, 4);
        return {
          fn: (x) => x * x - c,
          ruleLabel: `n² − ${c}`,
          sig: `fm4:sq-${c}`,
          inputs: shuffle([3, 4, 5, 6, 7, 8]).slice(0, 4),
          probeCandidates: [2, 9, 10, 11],
          workedRule: `Square the input (n × n), then subtract ${c}.`,
        };
      },
      pronic: () => ({
        fn: (x) => x * (x + 1),
        ruleLabel: 'n × (n + 1)',
        sig: 'fm4:n(n+1)',
        inputs: shuffle([2, 3, 4, 5, 6, 7, 8]).slice(0, 4),
        probeCandidates: [0, 1, 9, 10],
        workedRule: 'Multiply the input by the very next whole number: n × (n + 1).',
      }),
      doubleSq: () => {
        const b = pickOne([-1, 1, 2]);
        const sign = b >= 0 ? `+ ${b}` : `− ${Math.abs(b)}`;
        return {
          fn: (x) => 2 * x * x + b,
          ruleLabel: `2n² ${sign}`,
          sig: `fm4:2sq+${b}`,
          inputs: shuffle([2, 3, 4, 5, 6]).slice(0, 4),
          probeCandidates: [1, 7, 8, 10],
          workedRule: `Square the input, double it (2n²), then ${sign}.`,
        };
      },
    };
    let famKey = preferredFamily && families[preferredFamily] ? preferredFamily : null;
    if (!famKey) {
      const r = Math.random();
      famKey = r < 0.42 ? 'linear' : r < 0.64 ? 'sqPlus' : r < 0.82 ? 'sqMinus' : r < 0.93 ? 'doubleSq' : 'pronic';
    }
    ({ fn, ruleLabel, sig, inputs, probeCandidates, workedRule } = families[famKey]());
  }

  const examples = inputs.slice(0, 3).sort((a, b) => a - b).map((x) => ({ inVal: x, outVal: fn(x) }));
  const testIn = inputs[3];
  const answer = fn(testIn);
  const usedSet = new Set(inputs);
  const probes = probeCandidates
    .filter((v) => !usedSet.has(v) && Number.isInteger(fn(v)) && fn(v) >= 0)
    .slice(0, 3)
    .map((v) => ({ inVal: v, outVal: fn(v) }));
  const spread = answer > 30 ? 6 : 4;
  const choices = makeNumericChoices(answer, 4, 1, spread);

  // Pure non-spoiler investigative strategy nudges! (Exact rule lives only in workedSteps!)
  const nonSpoilerTip =
    tier === 1
      ? 'Compare IN and OUT on every row — does the number grow by the same amount, shrink, or double? Try your Free Test!'
      : tier === 2
        ? 'Check if the difference between IN and OUT stays the same. If it changes, test multiplication — or probe 0 or 1!'
        : tier === 3
          ? 'Look at how much OUT jumps when IN grows by 1 (that hints at the multiplier!), and run your Free Test on 0 or 1!'
          : 'Compare how fast OUT grows: steady steps mean a linear rule (mn + b), while accelerating jumps hint at squares (n²)!';

  return {
    kind: 'function-machine',
    subkind: 'function-machine',
    tier,
    signature: `${sig}:in=${testIn}`,
    examples,
    testIn,
    probes,
    answer,
    ruleLabel,
    choices,
    prompt: 'Mystery Machine! What comes OUT?',
    speakPrompt: `Look at how the Mystery Machine changes each number going in. If ${testIn} goes in, what number comes out?`,
    strategyTip: nonSpoilerTip,
    workedSteps: [
      { label: 'Step 1 · Spot the rule', text: workedRule },
      { label: `Step 2 · Apply to ${testIn}`, text: `Put ${testIn} through "${ruleLabel}" → ${answer} comes OUT!` },
    ],
    teachBack: `Quiz someone with the Mystery Machine rule "${ruleLabel}" — give them 3 inputs and see if they can predict what comes out for ${testIn}!`,
  };
}

function getFmRulePrefix(sig) {
  if (typeof sig !== 'string' || !sig.startsWith('fm')) return null;
  const idx = sig.indexOf(':in=');
  return idx > 0 ? sig.slice(0, idx) : sig;
}

function generateUniqueRound(makerFn, sessionSigs, recentSigs) {
  // Avoid repeating the exact same Function Machine rule in consecutive sessions even with a different testIn
  const recentFmRules = new Set(
    recentSigs
      .filter((s) => typeof s === 'string' && s.startsWith('fm'))
      .slice(-2)
      .map(getFmRulePrefix)
      .filter(Boolean)
  );
  let bestFallback = null;
  let bestRank = Infinity;
  for (let attempt = 0; attempt < 28; attempt++) {
    const candidate = makerFn();
    if (sessionSigs.has(candidate.signature)) continue;
    const rank = getRecentRecencyRank(recentSigs, candidate.signature);
    const fmRule = candidate.kind === 'function-machine' ? getFmRulePrefix(candidate.signature) : null;
    const ruleRecentlyUsed = Boolean(fmRule && recentFmRules.has(fmRule));
    if (rank === -1 && !ruleRecentlyUsed) {
      return candidate;
    }
    const effRank = (rank === -1 ? -1 : rank) + (ruleRecentlyUsed ? 50 : 0);
    if (effRank < bestRank) {
      bestRank = effRank;
      bestFallback = candidate;
    }
  }
  return bestFallback || makerFn();
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `balance-lab:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const shapeOrder = shuffle(ALL_KINDS);
  let shapeCursor = 0;
  const nextShape = () => shapeOrder[shapeCursor++ % shapeOrder.length];
  const subStage = skill?.subStage || 1;
  const isRescue = Boolean(skill?.isRescue);

  const blueprints = {
    1: [
      () => makeMissingWeightRound(1),
      () => makeCompareRound(1),
      () => makeEqualGroupRound(1, nextShape()),
      () => makeMissingWeightRound(1),
      () => makeFunctionMachineRound(1),
    ],
    2: [
      () => makeCompareRound(2),
      () => makeMissingWeightRound(2),
      () => makeEqualGroupRound(2, nextShape()),
      () => (subStage >= 3 && !isRescue ? makeVisualAlgebraRound(2, nextShape()) : makeMissingWeightRound(2)),
      () => makeFunctionMachineRound(2),
    ],
    3: isRescue
      ? [
          () => makeEqualGroupRound(3, nextShape()),
          () => makeVisualAlgebraRound(3, nextShape()),
          () => makeVisualAlgebraRound(3, nextShape()),
          () => makeCancelBothSidesRound(3, nextShape()),
          () => makeFunctionMachineRound(3),
        ]
      : subStage >= 3
        ? [
            () => makeVisualAlgebraRound(3, nextShape()),
            () => makeCancelBothSidesRound(3, nextShape()),
            () => makeTwoScaleSystemRound(3),
            () => makeTwoScaleSystemRound(3),
            () => makeFunctionMachineRound(3),
          ]
        : [
            () => makeVisualAlgebraRound(3, nextShape()),
            () => makeCancelBothSidesRound(3, nextShape()),
            () => makeVisualAlgebraRound(3, nextShape()),
            () => makeTwoScaleSystemRound(3),
            () => makeFunctionMachineRound(3),
          ],
    4: [
      () => makeTwoScaleSystemRound(4, isRescue),
      () => makeCancelBothSidesRound(4, nextShape(), isRescue),
      () => makeTwoScaleSystemRound(4, isRescue),
      () => makeCancelBothSidesRound(4, nextShape(), isRescue),
      () => makeFunctionMachineRound(4),
    ],
  };

  const makers = blueprints[tier] || blueprints[4];
  const rounds = makers.map((fn) => {
    const r = generateUniqueRound(fn, sessionSigs, recentSigs);
    sessionSigs.add(r.signature);
    return r;
  });

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 30);
  return rounds;
}

function diagnoseBalanceMiss(round, guess) {
  const m = round.diagMeta;
  if (!m) {
    return 'Not quite balanced yet — test your answer back on the scale to check if both sides match!';
  }
  if (round.subkind === 'missing-addend') {
    if (guess === m.total) {
      return `${m.total} is the total of the whole pan! Take away the ${m.known} already sitting on the mystery pan.`;
    }
    if (guess === m.total + m.known) {
      return `Careful — adding ${m.total} and ${m.known} makes that pan way heavier! Subtract ${m.known} from ${m.total} instead.`;
    }
  }
  if (round.subkind === 'equal-groups') {
    if (guess === m.total) {
      return `${m.total} is ALL ${m.count} ${m.shapePlural} together — share ${m.total} equally among ${m.count} to find just ONE!`;
    }
  }
  if (round.subkind === 'visual-algebra' || round.subkind === 'cancel-both-sides') {
    if (m.count > 1 && guess === m.remainder) {
      return `Nice progress! ${m.remainder} is what ALL ${m.count} ${m.shapePlural} weigh together — divide by ${m.count} to find just ONE ${m.shapeName}!`;
    }
    if (m.extra > 0 && m.count > 1 && Math.abs(guess - Math.round(m.rightTotal / m.count)) <= 0) {
      return `Remember to take the extra ${m.extra} off BOTH pans BEFORE dividing by ${m.count}!`;
    }
    if (m.extra > 0 && guess === m.rightTotal + m.extra) {
      return `Oops — adding ${m.extra} makes the scale tip! Take ${m.extra} AWAY from both pans instead.`;
    }
  }
  if (round.subkind === 'two-scale-system') {
    if (guess === m.valA) {
      return `Nice — ${m.valA} is what 1 ${m.shapeA} weighs on Scale 1! Now plug ${m.valA} into Scale 2 to find 1 ${m.shapeB}!`;
    }
    if (m.countB > 1 && guess === m.bTotal) {
      return `Almost! ${m.bTotal} is what all ${m.countB} ${m.shapeBPlural} weigh together — divide by ${m.countB} for just ONE ${m.shapeB}!`;
    }
  }
  return guess > round.answer
    ? `${guess} would make the shape pan too heavy — try a smaller value!`
    : `${guess} would be too light to balance the pan — try a larger value!`;
}

function buildBalanceKeypad(labelText, onSubmit, callbacks) {
  let typed = '';
  let locked = false;

  const box = document.createElement('div');
  box.className = 'bal-keypad-wrap';
  box.innerHTML = `
    <div class="bal-entry-row">
      <span class="bal-entry-label">${labelText}</span>
      <div class="bal-entry-display" id="bal-display" aria-live="polite">?</div>
    </div>
    <div class="bal-keypad-grid">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button type="button" class="bal-key" data-digit="${d}">${d}</button>`).join('')}
      <button type="button" class="bal-key is-util" data-action="back" aria-label="Backspace">⌫</button>
      <button type="button" class="bal-key" data-digit="0">0</button>
      <button type="button" class="bal-key is-go" data-action="go" id="bal-go-btn" disabled>Check =</button>
    </div>
  `;

  const displayEl = box.querySelector('#bal-display');
  const goBtn = box.querySelector('#bal-go-btn');

  function sync() {
    displayEl.textContent = typed || '?';
    displayEl.classList.toggle('has-val', typed.length > 0);
    goBtn.disabled = locked || typed.length === 0;
  }

  function pushDigit(d) {
    if (locked || typed.length >= 3) return;
    callbacks.playClick();
    typed = typed === '0' ? String(d) : typed + String(d);
    sync();
  }

  function backspace() {
    if (locked || !typed) return;
    callbacks.playClick();
    typed = typed.slice(0, -1);
    sync();
  }

  let wrongTimer = null;

  function submit() {
    if (locked || !typed) return;
    const val = Number(typed);
    const ok = onSubmit(val);
    if (ok) {
      locked = true;
      displayEl.classList.add('is-correct');
      box.querySelectorAll('.bal-key').forEach((b) => {
        b.disabled = true;
      });
    } else {
      displayEl.classList.add('is-wrong');
      if (wrongTimer) clearTimeout(wrongTimer);
      wrongTimer = setTimeout(() => {
        wrongTimer = null;
        displayEl.classList.remove('is-wrong');
        typed = '';
        sync();
      }, 360);
    }
  }

  box.querySelectorAll('[data-digit]').forEach((btn) => {
    btn.addEventListener('click', () => pushDigit(btn.dataset.digit));
  });
  box.querySelector('[data-action="back"]').addEventListener('click', backspace);
  goBtn.addEventListener('click', submit);

  const onKey = (e) => {
    if (locked || shouldIgnoreKeyEvent(e)) return;
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      pushDigit(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      backspace();
    } else if (e.key === 'Enter' && typed.length > 0) {
      e.preventDefault();
      submit();
    }
  };
  window.addEventListener('keydown', onKey, true);
  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      if (wrongTimer) {
        clearTimeout(wrongTimer);
        wrongTimer = null;
      }
      window.removeEventListener('keydown', onKey, true);
    });
  }

  return box;
}

export function renderWorkedExample(container, round) {
  const steps = Array.isArray(round.workedSteps) ? round.workedSteps : [];
  container.innerHTML = `
    <div class="worked-ex-head">⚖️ Step-by-Step Balance Walkthrough</div>
    <ol class="worked-ex-steps">
      ${steps.map((st) => `<li><strong>${st.label}:</strong> ${st.text}</li>`).join('')}
    </ol>
  `;
}

function renderFunctionMachineRound(container, round, callbacks) {
  let solved = false;
  let hadMistake = false;
  let probeUsed = false;

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '14px';
  wrap.style.width = '100%';

  const card = document.createElement('div');
  card.className = 'fm-card';
  card.innerHTML = `
    <div class="fm-header">
      <span>IN</span>
      <span class="fm-rule-pill" id="fm-rule-pill">⚙ Mystery Rule</span>
      <span>OUT</span>
    </div>
    <div class="fm-rows" id="fm-rows">
      ${round.examples
        .map(
          (ex) => `
        <div class="fm-row">
          <span class="fm-val">${ex.inVal}</span>
          <span class="fm-pipe">→</span>
          <span class="fm-box">?</span>
          <span class="fm-pipe">→</span>
          <span class="fm-val out">${ex.outVal}</span>
        </div>
      `
        )
        .join('')}
      <div class="fm-row challenge" id="fm-challenge-row">
        <span class="fm-val">${round.testIn}</span>
        <span class="fm-pipe">→</span>
        <span class="fm-box" id="fm-active-box">?</span>
        <span class="fm-pipe">→</span>
        <span class="fm-val mystery" id="fm-mystery">?</span>
      </div>
    </div>
  `;
  wrap.appendChild(card);

  // Interactive "Free Test" experimental probe bar (1 free live experiment!)
  if (round.probes && round.probes.length > 0) {
    const probeBar = document.createElement('div');
    probeBar.className = 'fm-probe-bar';
    const label = document.createElement('span');
    label.className = 'fm-probe-label';
    label.textContent = '🔬 Test 1:';
    probeBar.appendChild(label);

    const probeBtns = round.probes.map((pr) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary fm-probe-btn';
      btn.textContent = `${pr.inVal} → ?`;
      btn.addEventListener('click', () => {
        if (solved || probeUsed) return;
        probeUsed = true;
        callbacks.playClick();
        const rowsEl = card.querySelector('#fm-rows');
        const challRow = card.querySelector('#fm-challenge-row');
        const newRow = document.createElement('div');
        newRow.className = 'fm-row is-probe animate-pop';
        newRow.innerHTML = `
          <span class="fm-val probe-in">${pr.inVal}</span>
          <span class="fm-pipe">→</span>
          <span class="fm-box">?</span>
          <span class="fm-pipe">→</span>
          <span class="fm-val out probe-out">${pr.outVal}</span>
        `;
        if (rowsEl && challRow) rowsEl.insertBefore(newRow, challRow);
        label.textContent = `✓ ${pr.inVal} → ${pr.outVal}`;
        probeBtns.forEach((b) => {
          b.disabled = true;
          if (b === btn) b.classList.add('is-used');
        });
      });
      probeBar.appendChild(btn);
      return btn;
    });
    wrap.appendChild(probeBar);
  }

  function handleMachineAnswer(val) {
    if (solved) return true;
    if (val === round.answer) {
      solved = true;
      const m = card.querySelector('#fm-mystery');
      if (m) {
        m.textContent = String(val);
        m.classList.remove('mystery');
        m.classList.add('solved');
      }
      const rp = card.querySelector('#fm-rule-pill');
      if (rp) {
        rp.textContent = `✓ Rule: ${round.ruleLabel}`;
        rp.classList.add('revealed');
      }
      card.querySelectorAll('.fm-box').forEach((b) => {
        b.textContent = round.ruleLabel;
        b.classList.add('revealed');
      });
      wrap.querySelectorAll('.fm-probe-btn').forEach((b) => {
        b.disabled = true;
      });
      callbacks.onCorrect(!hadMistake, `Rule: ${round.ruleLabel}`, {
        subtype: 'function-machine',
        teachBack: round.teachBack,
        reveal: true,
      });
      return true;
    }
    hadMistake = true;
    const dirNote = val > round.answer ? 'too high' : 'too low';
    callbacks.onRetry(
      `Not ${val} (${dirNote}) — check EVERY row${!probeUsed ? ', or tap 🔬 Test above!' : '!'}`
    );
    return false;
  }

  if (round.tier >= 2) {
    wrap.appendChild(buildBalanceKeypad(`IN ${round.testIn} → OUT =`, handleMachineAnswer, callbacks));
  } else {
    const grid = document.createElement('div');
    grid.className = 'choice-grid cols-4';
    round.choices.forEach((val) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = String(val);
      btn.addEventListener('click', () => {
        if (solved) return;
        const ok = handleMachineAnswer(val);
        if (ok) {
          btn.classList.add('is-correct');
        } else {
          btn.classList.add('is-wrong');
          btn.disabled = true;
        }
      });
      grid.appendChild(btn);
    });
    wrap.appendChild(grid);
  }

  container.appendChild(wrap);
}

export function renderRound(container, round, callbacks) {
  if (round.kind === 'function-machine') {
    renderFunctionMachineRound(container, round, callbacks);
    return;
  }
  let solved = false;
  let hadMistake = false;
  let usedCancelTool = false;
  let simpBtnRef = null;
  let resetBtnRef = null;

  const wrap = document.createElement('div');
  wrap.className = 'scales-stack';

  const scaleCards = round.scales.map((sc) => {
    const card = document.createElement('div');
    card.className = 'scale-card';
    card.innerHTML = renderScaleSvg(sc);
    wrap.appendChild(card);
    return card;
  });

  // Tactile "Take Off BOTH Pans" interactive toolbar for algebra & 2-scale rounds
  if (round.cancelSteps && round.cancelSteps.length > 0 && scaleCards[0]) {
    let stepIdx = 0;
    const simpBar = document.createElement('div');
    simpBar.className = 'balance-simplify-bar';

    const simpBtn = document.createElement('button');
    simpBtn.type = 'button';
    simpBtn.className = 'btn btn-secondary bal-cancel-btn';
    simpBtn.textContent = round.cancelSteps[0].label;
    simpBtnRef = simpBtn;

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-ghost';
    resetBtn.style.minHeight = '42px';
    resetBtn.style.fontSize = '0.84rem';
    resetBtn.textContent = 'Reset';
    resetBtn.hidden = true;
    resetBtnRef = resetBtn;

    simpBtn.addEventListener('click', () => {
      if (solved || stepIdx >= round.cancelSteps.length) return;
      callbacks.playClick();
      usedCancelTool = true;
      const step = round.cancelSteps[stepIdx];
      const targetCard = scaleCards[step.scaleIndex || 0];
      if (targetCard) targetCard.innerHTML = renderScaleSvg(step.nextScale);
      stepIdx += 1;
      resetBtn.hidden = false;
      if (stepIdx < round.cancelSteps.length) {
        simpBtn.textContent = round.cancelSteps[stepIdx].label;
      } else {
        simpBtn.textContent = '✓ Balanced (=)';
        simpBtn.disabled = true;
      }
    });

    resetBtn.addEventListener('click', () => {
      if (solved) return;
      callbacks.playClick();
      stepIdx = 0;
      round.scales.forEach((sc, idx) => {
        if (scaleCards[idx]) scaleCards[idx].innerHTML = renderScaleSvg(sc);
      });
      simpBtn.textContent = round.cancelSteps[0].label;
      simpBtn.disabled = false;
      resetBtn.hidden = true;
    });

    simpBar.appendChild(simpBtn);
    simpBar.appendChild(resetBtn);
    wrap.appendChild(simpBar);
  }

  if (round.kind === 'compare') {
    const askingHeaviest = round.prompt.includes('HEAVIEST');
    const gridEl = document.createElement('div');
    gridEl.className = 'choice-grid cols-3';
    round.options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `
        <svg viewBox="-22 -37 44 41" width="44" height="41" aria-hidden="true">
          ${renderItemTokenSvg({ type: 'shape', kind: opt.key }, 0, 0, true)}
        </svg>
        <span>${opt.label}</span>
      `;
      btn.addEventListener('click', () => {
        if (solved) return;
        if (opt.key === round.answerKey) {
          solved = true;
          btn.classList.add('is-correct');
          callbacks.onCorrect(!hadMistake, `${opt.label}!`, {
            subtype: round.subkind,
            teachBack: round.teachBack,
          });
        } else {
          hadMistake = true;
          btn.classList.add('is-wrong');
          btn.disabled = true;
          const diag = askingHeaviest
            ? `${opt.label} tilts UP (lighter) on one scale!`
            : `${opt.label} tilts DOWN (heavier) on one scale!`;
          callbacks.onRetry(diag);
        }
      });
      gridEl.appendChild(btn);
    });
    wrap.appendChild(gridEl);
  } else {
    function handleNumericAnswer(val) {
      if (solved) return true;
      if (val === round.answer) {
        solved = true;
        if (simpBtnRef) simpBtnRef.disabled = true;
        if (resetBtnRef) resetBtnRef.disabled = true;
        if (round.solvedScale && scaleCards[0]) {
          scaleCards[0].innerHTML = renderScaleSvg(round.solvedScale);
        }
        const hasProof = Boolean(round.solvedNote && round.tier >= 3);
        callbacks.onCorrect(!hadMistake, round.solvedNote ? `Balanced! ${round.solvedNote}` : 'Balanced!', {
          subtype: round.subkind,
          teachBack: round.teachBack,
          reflection: round.reflection,
          reveal: hasProof,
        });
        return true;
      }
      hadMistake = true;
      let diag = diagnoseBalanceMiss(round, val);
      if (round.cancelSteps && round.cancelSteps.length > 0 && !usedCancelTool) {
        diag += ' Try ✂ Remove above!';
      }
      callbacks.onRetry(diag);
      return false;
    }

    if (round.tier >= 2) {
      const targetLabel = round.diagMeta?.shapeB
        ? `1 ${round.diagMeta.shapeB} =`
        : round.diagMeta?.shapeName
          ? `1 ${round.diagMeta.shapeName} =`
          : 'Mystery ? =';
      wrap.appendChild(buildBalanceKeypad(targetLabel, handleNumericAnswer, callbacks));
    } else {
      const gridEl = document.createElement('div');
      gridEl.className = 'choice-grid cols-4';
      round.choices.forEach((val) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        btn.textContent = String(val);
        btn.addEventListener('click', () => {
          if (solved) return;
          const ok = handleNumericAnswer(val);
          if (ok) {
            btn.classList.add('is-correct');
          } else {
            btn.classList.add('is-wrong');
            btn.disabled = true;
          }
        });
        gridEl.appendChild(btn);
      });
      wrap.appendChild(gridEl);
    }
  }

  container.appendChild(wrap);
}
