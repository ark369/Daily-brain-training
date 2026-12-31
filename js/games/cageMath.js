/**
 * Cage Math (Compute Pillar — Kid-Friendly KenKen / Calcudoku)
 * Combines mental arithmetic (+, −, ×, ÷) with Latin-square row/column deduction!
 * Every single generated board is mathematically proven by an exact CSP solver to have
 * EXACTLY ONE valid solution:
 * - Tier 1 (Sprout): 3×3 Latin square (1–3), + cages only + friendly anchor freebies.
 * - Tier 2 (Explorer): 3×3 & intro 4×4 grids with + and − cages.
 * - Tier 3 (Challenger): 4×4 grids (1–4) with +, −, and × cages (guaranteed multiplication).
 * - Tier 4 (Trailblazer): Spicy 4×4 & full 5×5 grids (1–5) with +, −, ×, and ÷ cages!
 */

import { randInt, pickOne, shuffle, shouldIgnoreKeyEvent, createResetConfirm } from './utils.js';
import {
  getRecentPuzzleSigs,
  recordRecentPuzzleSigs,
  getRecentRecencyRank,
  compactHashSig,
} from '../storage.js';

export const meta = {
  id: 'cage-math',
  title: 'Cage Math',
  pillar: 'compute',
  pillarLabel: 'Compute',
  shortDesc: 'Fill 1–N squares so every math box matches!',
  scienceNote: 'KenKen-style cage puzzles unify arithmetic decomposition, factoring, and systematic constraint logic.',
  timed: false,
};

function makeRandomLatinSquare(n) {
  const rowOrder = shuffle(Array.from({ length: n }, (_, i) => i));
  const colOrder = shuffle(Array.from({ length: n }, (_, i) => i));
  const symOrder = shuffle(Array.from({ length: n }, (_, i) => i + 1));

  const grid = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => symOrder[(rowOrder[r] + colOrder[c]) % n])
  );

  // Random 2×2 intercalate swaps widen isotopy diversity for 4×4 and 5×5
  if (n >= 4) {
    for (let k = 0; k < 24; k++) {
      const r1 = randInt(0, n - 1);
      const r2 = randInt(0, n - 1);
      const c1 = randInt(0, n - 1);
      const c2 = randInt(0, n - 1);
      if (r1 === r2 || c1 === c2) continue;
      if (grid[r1][c1] === grid[r2][c2] && grid[r1][c2] === grid[r2][c1]) {
        const tmp = grid[r1][c1];
        grid[r1][c1] = grid[r1][c2];
        grid[r1][c2] = tmp;
        grid[r2][c2] = grid[r2][c1];
        grid[r2][c1] = tmp;
      }
    }
  }
  return grid;
}

export function evaluateCage(cage, values) {
  if (values.some((v) => !v)) return { complete: false, valid: true };
  if (cage.op === '') return { complete: true, valid: values[0] === cage.target };
  if (cage.op === '+') {
    const sum = values.reduce((a, b) => a + b, 0);
    return { complete: true, valid: sum === cage.target };
  }
  if (cage.op === '×') {
    const prod = values.reduce((a, b) => a * b, 1);
    return { complete: true, valid: prod === cage.target };
  }
  if (cage.op === '−') {
    const [a, b] = values;
    return { complete: true, valid: Math.abs(a - b) === cage.target };
  }
  if (cage.op === '÷') {
    const hi = Math.max(values[0], values[1]);
    const lo = Math.min(values[0], values[1]);
    return { complete: true, valid: lo > 0 && hi % lo === 0 && hi / lo === cage.target };
  }
  return { complete: true, valid: false };
}

/**
 * Exact backtracking CSP solver with bitmask row/col checks and partial-cage pruning.
 * Stops early once `limit` solutions are found (default 2 -> proves strict uniqueness!).
 */
export function countCageSolutions(size, cages, limit = 2) {
  const cellToCage = Array.from({ length: size }, () => Array(size).fill(-1));
  cages.forEach((cg, idx) => {
    for (const [r, c] of cg.cells) cellToCage[r][c] = idx;
  });

  // Order cells by tightest cages first: 1-cell, then 2-cell (÷, −, ×, +), then 3-cell
  const opPriority = { '': 0, '÷': 1, '−': 2, '×': 3, '+': 4 };
  const cageOrder = cages
    .map((cg, idx) => ({ idx, len: cg.cells.length, prio: opPriority[cg.op] ?? 5 }))
    .sort((a, b) => a.len - b.len || a.prio - b.prio);

  const cellOrder = [];
  for (const item of cageOrder) {
    for (const [r, c] of cages[item.idx].cells) {
      cellOrder.push([r, c, item.idx]);
    }
  }

  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const rowMask = Array(size).fill(0);
  const colMask = Array(size).fill(0);
  const cageFilled = Array(cages.length).fill(0);
  const cageVals = cages.map(() => []);
  let solutions = 0;

  function cagePartialOk(cageIdx) {
    const cg = cages[cageIdx];
    const vals = cageVals[cageIdx];
    const filled = cageFilled[cageIdx];
    const rem = cg.cells.length - filled;

    if (cg.op === '') return vals[0] === cg.target;

    if (cg.op === '+') {
      let sum = 0;
      for (let i = 0; i < filled; i++) sum += vals[i];
      if (rem === 0) return sum === cg.target;
      return sum + rem <= cg.target && sum + rem * size >= cg.target;
    }

    if (cg.op === '×') {
      let prod = 1;
      for (let i = 0; i < filled; i++) prod *= vals[i];
      if (rem === 0) return prod === cg.target;
      if (cg.target % prod !== 0) return false;
      const needed = cg.target / prod;
      return needed <= Math.pow(size, rem);
    }

    if (cg.op === '−') {
      if (rem > 0) {
        const v = vals[0];
        return v + cg.target <= size || v - cg.target >= 1;
      }
      return Math.abs(vals[0] - vals[1]) === cg.target;
    }

    if (cg.op === '÷') {
      if (rem > 0) {
        const v = vals[0];
        return v * cg.target <= size || (v % cg.target === 0 && v / cg.target >= 1);
      }
      const hi = Math.max(vals[0], vals[1]);
      const lo = Math.min(vals[0], vals[1]);
      return hi % lo === 0 && hi / lo === cg.target;
    }
    return true;
  }

  function backtrack(step) {
    if (solutions >= limit) return;
    if (step === cellOrder.length) {
      solutions += 1;
      return;
    }
    const [r, c, cgIdx] = cellOrder[step];
    const used = rowMask[r] | colMask[c];

    for (let v = 1; v <= size; v++) {
      const bit = 1 << v;
      if (used & bit) continue;
      grid[r][c] = v;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      cageVals[cgIdx].push(v);
      cageFilled[cgIdx] += 1;

      if (cagePartialOk(cgIdx)) {
        backtrack(step + 1);
      }

      cageFilled[cgIdx] -= 1;
      cageVals[cgIdx].pop();
      rowMask[r] &= ~bit;
      colMask[c] &= ~bit;
      grid[r][c] = 0;
      if (solutions >= limit) return;
    }
  }

  backtrack(0);
  return solutions;
}

function assignCageClue(cells, solution, allowedOps) {
  const vals = cells.map(([r, c]) => solution[r][c]);
  if (cells.length === 1) {
    return { cells, op: '', target: vals[0], label: String(vals[0]) };
  }
  if (cells.length === 2) {
    const hi = Math.max(vals[0], vals[1]);
    const lo = Math.min(vals[0], vals[1]);
    const cands = [];
    if (allowedOps.includes('÷') && hi % lo === 0 && hi / lo >= 2) {
      cands.push({ op: '÷', target: hi / lo, weight: 4 });
    }
    if (allowedOps.includes('×') && hi * lo >= 3) {
      cands.push({ op: '×', target: hi * lo, weight: 3 });
    }
    if (allowedOps.includes('−')) {
      cands.push({ op: '−', target: hi - lo, weight: 2 });
    }
    if (allowedOps.includes('+')) {
      cands.push({ op: '+', target: hi + lo, weight: 2 });
    }
    const weighted = [];
    for (const c of cands) {
      for (let i = 0; i < c.weight; i++) weighted.push(c);
    }
    const picked = pickOne(weighted);
    return { cells, op: picked.op, target: picked.target, label: `${picked.target}${picked.op}` };
  }
  // 3-cell cage: + or ×
  const cands = [];
  if (allowedOps.includes('×')) {
    const prod = vals.reduce((a, b) => a * b, 1);
    if (prod <= 60) cands.push({ op: '×', target: prod });
  }
  if (allowedOps.includes('+')) {
    cands.push({ op: '+', target: vals.reduce((a, b) => a + b, 0) });
  }
  const picked = pickOne(cands);
  return { cells, op: picked.op, target: picked.target, label: `${picked.target}${picked.op}` };
}

function partitionGridIntoCages(size, maxFreebies, maxCageSize, minFreebies = 0) {
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const cages = [];
  let freebies = 0;
  const allCells = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) allCells.push([r, c]);
  }

  for (const [r, c] of shuffle(allCells)) {
    if (visited[r][c]) continue;
    visited[r][c] = true;
    const cells = [[r, c]];

    // Decide desired size
    let desired;
    if (freebies < minFreebies) {
      desired = 1;
    } else if (freebies < maxFreebies && Math.random() < (size === 3 ? 0.25 : 0.14)) {
      desired = 1;
    } else {
      desired = maxCageSize >= 3 && Math.random() < (size >= 5 ? 0.42 : 0.28) ? 3 : 2;
    }

    while (cells.length < desired) {
      const neighbors = [];
      for (const [cr, cc] of cells) {
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc]) {
            neighbors.push([nr, nc]);
          }
        }
      }
      if (neighbors.length === 0) break;
      const [nr, nc] = pickOne(neighbors);
      visited[nr][nc] = true;
      cells.push([nr, nc]);
    }

    if (cells.length === 1) freebies += 1;
    // Sort cells in reading order so cell[0] is always top-left label anchor
    cells.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    cages.push(cells);
  }
  return { cages, freebies };
}

function makeCageRound(tier, forcedSize = null) {
  const cfg = {
    1: { size: forcedSize || 3, ops: ['+'], minFree: 2, maxFree: 3, maxCage: 2, requireOps: ['+'] },
    2: { size: forcedSize || 3, ops: ['+', '−'], minFree: forcedSize === 4 ? 2 : 1, maxFree: forcedSize === 4 ? 3 : 2, maxCage: 2, requireOps: ['−'] },
    3: { size: forcedSize || 4, ops: ['+', '−', '×'], minFree: 0, maxFree: 1, maxCage: 3, requireOps: ['×'] },
    4: { size: forcedSize || 5, ops: ['+', '−', '×', '÷'], minFree: 0, maxFree: 1, maxCage: 3, requireOps: ['×', '÷'] },
  }[tier];

  for (let attempt = 0; attempt < 480; attempt++) {
    const solution = makeRandomLatinSquare(cfg.size);
    const { cages: rawCages, freebies } = partitionGridIntoCages(
      cfg.size,
      cfg.maxFree,
      cfg.maxCage,
      cfg.minFree
    );
    if (freebies > cfg.maxFree || freebies < cfg.minFree) continue;

    const cages = rawCages.map((cells, id) => ({
      id,
      ...assignCageClue(cells, solution, cfg.ops),
    }));

    // Enforce tier operator richness
    const opCounts = {};
    for (const cg of cages) opCounts[cg.op] = (opCounts[cg.op] || 0) + 1;
    if (cfg.requireOps.some((op) => !opCounts[op])) continue;
    if (tier === 3 && (opCounts['×'] || 0) < 2) continue;

    // Exact uniqueness check (strictly 1 valid solution!)
    if (countCageSolutions(cfg.size, cages, 2) !== 1) continue;

    const rawSig = `cm${tier}:${cfg.size}:${cages
      .map((c) => `${c.cells.map(([r, col]) => `${r}${col}`).join('')}=${c.label}`)
      .sort()
      .join('|')}`;
    const sig = rawSig.length <= 56 ? rawSig : compactHashSig(`cm${tier}x${cfg.size}`, rawSig);
    return {
      kind: 'cage-math',
      tier,
      size: cfg.size,
      solution,
      cages,
      opsUsed: Object.keys(opCounts).filter(Boolean),
      signature: sig,
      prompt:
        cfg.size === 3
          ? 'Fill 1–3 in each row & column!'
          : `Fill 1–${cfg.size} to match each cage!`,
      speakPrompt: `Fill each row and column with numbers one through ${cfg.size} without repeats, so every bold math cage equals its clue!`,
      strategyTip:
        cfg.size === 3
          ? 'Drop the single-box freebie numbers in FIRST! Then each row and column only needs the missing number from 1, 2, 3.'
          : tier <= 2
            ? 'Start with any single-box freebies, then check 2-box cages with high sums or big differences!'
            : 'Start with freebies and × or ÷ cages, and switch to Maybe notes to jot possibilities in tricky squares!',
    };
  }

  // Deterministic guaranteed-unique fallback (mathematically verified countCageSolutions === 1)
  const fbSol =
    cfg.size === 3
      ? [[1, 2, 3], [2, 3, 1], [3, 1, 2]]
      : tier <= 2
        ? [[3, 2, 4, 1], [4, 1, 3, 2], [2, 4, 1, 3], [1, 3, 2, 4]]
        : [[1, 4, 2, 3], [3, 2, 1, 4], [4, 1, 3, 2], [2, 3, 4, 1]];
  const fbCages =
    cfg.size === 3
      ? [
          { id: 0, cells: [[0, 0]], op: '', target: 1, label: '1' },
          { id: 1, cells: [[0, 1], [0, 2]], op: '+', target: 5, label: '5+' },
          { id: 2, cells: [[1, 0], [2, 0]], op: '+', target: 5, label: '5+' },
          { id: 3, cells: [[1, 1]], op: '', target: 3, label: '3' },
          { id: 4, cells: [[1, 2], [2, 2]], op: '+', target: 3, label: '3+' },
          { id: 5, cells: [[2, 1]], op: '', target: 1, label: '1' },
        ]
      : tier <= 2
        ? [
            { id: 0, cells: [[3, 1]], op: '', target: 3, label: '3' },
            { id: 1, cells: [[3, 0]], op: '', target: 1, label: '1' },
            { id: 2, cells: [[2, 2], [2, 3]], op: '+', target: 4, label: '4+' },
            { id: 3, cells: [[1, 0], [2, 0]], op: '−', target: 2, label: '2−' },
            { id: 4, cells: [[0, 0], [0, 1]], op: '−', target: 1, label: '1−' },
            { id: 5, cells: [[0, 3], [1, 3]], op: '+', target: 3, label: '3+' },
            { id: 6, cells: [[1, 1], [2, 1]], op: '+', target: 5, label: '5+' },
            { id: 7, cells: [[3, 2], [3, 3]], op: '−', target: 2, label: '2−' },
            { id: 8, cells: [[0, 2], [1, 2]], op: '+', target: 7, label: '7+' },
          ]
        : [
            { id: 0, cells: [[2, 1], [3, 1], [3, 2]], op: '×', target: 12, label: '12×' },
            { id: 1, cells: [[1, 3], [2, 3]], op: '×', target: 8, label: '8×' },
            { id: 2, cells: [[3, 3]], op: '', target: 1, label: '1' },
            { id: 3, cells: [[1, 2], [2, 2]], op: '×', target: 3, label: '3×' },
            { id: 4, cells: [[0, 2], [0, 3]], op: '+', target: 5, label: '5+' },
            { id: 5, cells: [[1, 0], [2, 0], [3, 0]], op: '×', target: 24, label: '24×' },
            { id: 6, cells: [[0, 0], [0, 1], [1, 1]], op: '+', target: 7, label: '7+' },
          ];
  return {
    kind: 'cage-math',
    tier,
    size: fbSol.length,
    solution: fbSol,
    cages: fbCages,
    opsUsed: Array.from(new Set(fbCages.map((c) => c.op).filter(Boolean))),
    signature: `cm-fb-${tier}-${cfg.size}`,
    prompt:
      fbSol.length === 3
        ? 'Fill 1–3 in each row & column!'
        : `Fill 1–${fbSol.length} to match each cage!`,
    speakPrompt: `Fill each row and column with numbers one through ${fbSol.length} without repeats!`,
    strategyTip: 'Place the single-box freebie numbers first!',
  };
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `cage-math:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const subStage = skill?.subStage || 1;
  const isRescue = Boolean(skill?.isRescue);

  const sizesByTier = {
    1: subStage >= 3 && !isRescue ? [3, 4] : [3, 3],
    2: isRescue ? [3, 3] : subStage >= 3 ? [4, 4] : [3, 4],
    3: isRescue ? [3, 4] : [4, 4],
    4: isRescue ? [4] : [5],
  };

  const sizes = sizesByTier[tier] || sizesByTier[4];
  const rounds = sizes.map((sz) => {
    let chosen = null;
    let bestFallback = null;
    let bestFallbackRank = Infinity;
    for (let a = 0; a < 16; a++) {
      const cand = makeCageRound(tier, sz);
      if (sessionSigs.has(cand.signature)) continue;
      const rank = getRecentRecencyRank(recentSigs, cand.signature);
      if (rank === -1) {
        chosen = cand;
        break;
      }
      if (rank < bestFallbackRank) {
        bestFallbackRank = rank;
        bestFallback = cand;
      }
    }
    const r = chosen || bestFallback || makeCageRound(tier, sz);
    sessionSigs.add(r.signature);
    return r;
  });

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 24);
  return rounds;
}

// Soft Montessori paper tints per cage id for effortless visual grouping
const CAGE_TINTS = ['#FFFDF8', '#F2FAF9', '#FFF6E8', '#F4F9F2', '#FDF1EC', '#F2F4FA'];

const ICON_WOOD_TILE = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="3" fill="#F4DBAA" stroke="#8E5C1E" stroke-width="1.6"/><line x1="5.5" y1="5" x2="10.5" y2="5" stroke="#8E5C1E" stroke-width="1.3" stroke-linecap="round"/></svg>`;
const ICON_PENCIL = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M11.6 2.1a1.5 1.5 0 0 1 2.1 2.1L6.2 11.7l-3.3.9.9-3.3 7.8-7.2Z" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="1.5" stroke-linejoin="round"/><line x1="9.7" y1="4" x2="11.8" y2="6.1" stroke="#1D4ED8" stroke-width="1.4"/></svg>`;

export function renderRound(container, round, callbacks) {
  let solved = false;
  let hadMistake = false;
  let placementCount = 0;
  const n = round.size;
  const parPlacements = n * n;
  const notesEnabled = round.tier >= 3 || n >= 4;
  let noteMode = false;
  const values = Array.from({ length: n }, () => Array(n).fill(0));
  const notes = Array.from({ length: n }, () => Array.from({ length: n }, () => new Set()));
  const firstFreebie = round.cages.find((cg) => cg.cells.length === 1);
  let selected = firstFreebie ? firstFreebie.cells[0].slice() : [0, 0];
  let lastPlacedKey = '';
  let suppressClickUntil = 0;
  let activeDragCleanup = null;

  const cellToCage = Array.from({ length: n }, () => Array(n).fill(0));
  const anchorLabel = Array.from({ length: n }, () => Array(n).fill(''));
  round.cages.forEach((cg, idx) => {
    cg.cells.forEach(([r, c], ci) => {
      cellToCage[r][c] = idx;
      if (ci === 0) anchorLabel[r][c] = cg.label;
    });
  });

  const wrap = document.createElement('div');
  wrap.className = 'cm-wrap';

  const board = document.createElement('div');
  board.className = `cm-board size-${n}`;
  board.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
  wrap.appendChild(board);

  // Tactile Montessori Wooden Tile Tray (with Place / Maybe toggle on 4x4 & 5x5 boards)
  const trayWrap = document.createElement('div');
  trayWrap.className = 'cm-tray-wrap';

  let placeModeBtn = null;
  let noteModeBtn = null;

  if (notesEnabled) {
    const modeSwitch = document.createElement('div');
    modeSwitch.className = 'cm-mode-switch';
    modeSwitch.setAttribute('role', 'tablist');
    modeSwitch.setAttribute('aria-label', 'Tile placement mode');

    placeModeBtn = document.createElement('button');
    placeModeBtn.type = 'button';
    placeModeBtn.className = 'cm-mode-btn is-place is-active';
    placeModeBtn.dataset.mode = 'place';
    placeModeBtn.setAttribute('role', 'tab');
    placeModeBtn.setAttribute('aria-selected', 'true');
    placeModeBtn.innerHTML = `${ICON_WOOD_TILE}<span>Place</span>`;
    placeModeBtn.addEventListener('click', () => setNoteMode(false));

    noteModeBtn = document.createElement('button');
    noteModeBtn.type = 'button';
    noteModeBtn.className = 'cm-mode-btn is-note';
    noteModeBtn.dataset.mode = 'note';
    noteModeBtn.setAttribute('role', 'tab');
    noteModeBtn.setAttribute('aria-selected', 'false');
    noteModeBtn.innerHTML = `${ICON_PENCIL}<span>Maybe</span>`;
    noteModeBtn.addEventListener('click', () => setNoteMode(true));

    modeSwitch.appendChild(placeModeBtn);
    modeSwitch.appendChild(noteModeBtn);
    trayWrap.appendChild(modeSwitch);
  } else {
    const trayHint = document.createElement('div');
    trayHint.className = 'cm-tray-hint';
    trayHint.textContent = 'Tap or drag a wooden tile';
    trayWrap.appendChild(trayHint);
  }

  const pad = document.createElement('div');
  pad.className = 'cm-numpad';
  const tileButtons = [];

  for (let d = 1; d <= n; d++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cm-key cm-wood-tile';
    b.dataset.digit = String(d);
    b.setAttribute('aria-label', `Place or drag wooden tile ${d}`);
    b.innerHTML = `<span class="cm-tile-num">${d}</span>`;
    b.addEventListener('click', () => {
      if (Date.now() < suppressClickUntil) return;
      if (noteMode) {
        toggleNoteAt(selected[0], selected[1], d);
      } else {
        enterDigit(d);
      }
    });
    b.addEventListener('pointerdown', (e) => {
      startTileDrag(e, { digit: d, sourceCell: null, originEl: b, isNoteDrag: noteMode });
    });
    tileButtons.push(b);
    pad.appendChild(b);
  }

  const eraseBtn = document.createElement('button');
  eraseBtn.type = 'button';
  eraseBtn.className = 'cm-key cm-erase';
  eraseBtn.textContent = '⌫';
  eraseBtn.setAttribute('aria-label', 'Erase selected square');
  eraseBtn.addEventListener('click', () => eraseSelected());
  pad.appendChild(eraseBtn);

  trayWrap.appendChild(pad);
  wrap.appendChild(trayWrap);

  const actions = document.createElement('div');
  actions.className = 'cm-actions';
  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'btn btn-primary';
  checkBtn.id = 'cm-check-btn';
  checkBtn.textContent = 'Check Grid ✓';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn-secondary';
  clearBtn.id = 'cm-clear-btn';
  clearBtn.textContent = 'Clear All';

  function hasBoardWork() {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (values[r][c] > 0 || notes[r][c].size > 0) return true;
      }
    }
    return false;
  }

  const clearConfirm = createResetConfirm({
    registerCleanup: callbacks.registerCleanup,
    onChange: () => syncClearBtn(),
  });

  function syncClearBtn() {
    const canClear = !solved && hasBoardWork();
    if (!canClear && clearConfirm.isArmed()) clearConfirm.disarm();
    clearBtn.disabled = !canClear;
    clearConfirm.syncButton(clearBtn, 'Clear All', 'Sure? Clear');
  }

  clearBtn.addEventListener('click', () => {
    if (solved || !hasBoardWork()) return;
    callbacks.playClick();
    if (!clearConfirm.requestConfirm()) return;
    for (let r = 0; r < n; r++) {
      values[r].fill(0);
      for (let c = 0; c < n; c++) notes[r][c].clear();
    }
    lastPlacedKey = '';
    callbacks.clearFeedback?.();
    draw();
  });

  actions.appendChild(checkBtn);
  actions.appendChild(clearBtn);
  wrap.appendChild(actions);

  function setNoteMode(next) {
    if (solved || !notesEnabled) return;
    const val = Boolean(next);
    if (noteMode === val) return;
    clearConfirm.disarm();
    callbacks.playClick();
    noteMode = val;
    draw();
  }

  function syncTrayUi() {
    trayWrap.classList.toggle('is-note-mode', noteMode);
    if (placeModeBtn && noteModeBtn) {
      placeModeBtn.classList.toggle('is-active', !noteMode);
      placeModeBtn.setAttribute('aria-selected', String(!noteMode));
      placeModeBtn.disabled = solved;
      noteModeBtn.classList.toggle('is-active', noteMode);
      noteModeBtn.setAttribute('aria-selected', String(noteMode));
      noteModeBtn.disabled = solved;
    }

    const [sr, sc] = selected;
    const selNotes = notes[sr][sc];
    tileButtons.forEach((b, idx) => {
      const d = idx + 1;
      b.classList.toggle('cm-wood-tile', !noteMode);
      b.classList.toggle('cm-note-tile', noteMode);
      b.classList.toggle('is-note-active', noteMode && values[sr][sc] === 0 && selNotes.has(d));
      b.setAttribute(
        'aria-label',
        noteMode ? `Toggle maybe note ${d}` : `Place or drag wooden tile ${d}`
      );
    });
    eraseBtn.setAttribute(
      'aria-label',
      noteMode ? 'Clear notes in selected square' : 'Erase selected square'
    );
    syncClearBtn();
  }

  function autoCleanPeerNotes(r, c, d) {
    if (!notesEnabled || d <= 0) return;
    for (let i = 0; i < n; i++) {
      notes[r][i].delete(d);
      notes[i][c].delete(d);
    }
  }

  function computeConflicts() {
    const dup = Array.from({ length: n }, () => Array(n).fill(false));
    for (let r = 0; r < n; r++) {
      const seen = new Map();
      for (let c = 0; c < n; c++) {
        const v = values[r][c];
        if (!v) continue;
        if (seen.has(v)) {
          dup[r][c] = true;
          dup[r][seen.get(v)] = true;
        } else {
          seen.set(v, c);
        }
      }
    }
    for (let c = 0; c < n; c++) {
      const seen = new Map();
      for (let r = 0; r < n; r++) {
        const v = values[r][c];
        if (!v) continue;
        if (seen.has(v)) {
          dup[r][c] = true;
          dup[seen.get(v)][c] = true;
        } else {
          seen.set(v, r);
        }
      }
    }
    return dup;
  }

  function evaluateBoardState() {
    let filledCount = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (values[r][c] > 0) filledCount += 1;
      }
    }
    const dup = computeConflicts();
    let hasDup = false;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (dup[r][c]) hasDup = true;
      }
    }
    const cageStates = round.cages.map((cg) =>
      evaluateCage(cg, cg.cells.map(([r, c]) => values[r][c]))
    );
    const allCagesOk = cageStates.every((st) => st.complete && st.valid);
    return {
      isFull: filledCount === n * n,
      hasDup,
      dup,
      cageStates,
      isSolved: filledCount === n * n && !hasDup && allCagesOk,
    };
  }

  function lockSolvedUi() {
    solved = true;
    noteMode = false;
    clearConfirm.disarm();
    checkBtn.disabled = true;
    syncClearBtn();
    eraseBtn.disabled = true;
    tileButtons.forEach((b) => {
      b.disabled = true;
    });
    if (placeModeBtn) placeModeBtn.disabled = true;
    if (noteModeBtn) noteModeBtn.disabled = true;
    if (activeDragCleanup) activeDragCleanup();
  }

  function toggleNoteAt(r, c, d) {
    if (solved || !notesEnabled) return;
    clearConfirm.disarm();
    callbacks.playClick();
    if (values[r][c] > 0) {
      values[r][c] = 0;
      notes[r][c].clear();
      notes[r][c].add(d);
    } else if (notes[r][c].has(d)) {
      notes[r][c].delete(d);
    } else {
      notes[r][c].add(d);
    }
    lastPlacedKey = '';
    selected = [r, c];
    draw();
  }

  function eraseSelected() {
    if (solved) return;
    clearConfirm.disarm();
    const [sr, sc] = selected;
    if (noteMode) {
      if (notes[sr][sc].size > 0 || values[sr][sc] > 0) {
        callbacks.playClick();
        notes[sr][sc].clear();
        if (values[sr][sc] > 0) values[sr][sc] = 0;
        draw();
      }
      return;
    }
    if (values[sr][sc] > 0) {
      placeDigitAt(sr, sc, 0, { advanceSelection: false });
    } else if (notes[sr][sc].size > 0) {
      callbacks.playClick();
      notes[sr][sc].clear();
      draw();
    }
  }

  function finishCageSolved() {
    lockSolvedUi();
    draw();
    const efficient = !hadMistake && placementCount <= Math.ceil(parPlacements * 1.6);
    const quality = !hadMistake
      ? placementCount <= Math.ceil(parPlacements * 1.45)
        ? 1.0
        : Math.max(0.62, 0.94 - (placementCount - parPlacements * 1.45) * 0.04)
      : 0.55;
    callbacks.onCorrect(
      efficient,
      `Spotless ${n}×${n} Cage Math! Every row, column, and math cage balanced cleanly.`,
      {
        subtype: `cage-${n}x${n}`,
        quality,
        parMoves: parPlacements,
        actualMoves: placementCount,
        teachBack: `Tell someone which math cage gave you the very first guaranteed clue on your ${n}×${n} board!`,
      }
    );
  }

  function placeDigitAt(r, c, d, { advanceSelection = false } = {}) {
    if (solved) return;
    clearConfirm.disarm();
    callbacks.playClick();
    if (d > 0 && values[r][c] !== d) placementCount += 1;
    values[r][c] = d;
    if (d > 0) {
      notes[r][c].clear();
      autoCleanPeerNotes(r, c, d);
    }
    lastPlacedKey = d > 0 ? `${r},${c}` : '';
    const state = evaluateBoardState();
    if (state.isSolved) {
      finishCageSolved();
      return;
    }

    if (advanceSelection && d > 0) {
      let advanced = false;
      for (let offset = 1; offset <= n * n; offset++) {
        const idx = (r * n + c + offset) % (n * n);
        const nr = Math.floor(idx / n);
        const nc = idx % n;
        if (values[nr][nc] === 0) {
          selected = [nr, nc];
          advanced = true;
          break;
        }
      }
      if (!advanced) selected = [r, c];
    } else {
      selected = [r, c];
    }
    draw();
  }

  function moveOrSwapTile(fromR, fromC, toR, toC) {
    if (solved) return;
    callbacks.playClick();
    if (fromR === toR && fromC === toC) {
      selected = [toR, toC];
      lastPlacedKey = '';
      draw();
      return;
    }
    placementCount += 1;
    const movingVal = values[fromR][fromC];
    const targetVal = values[toR][toC];
    values[toR][toC] = movingVal;
    values[fromR][fromC] = targetVal;
    notes[toR][toC].clear();
    if (movingVal > 0) autoCleanPeerNotes(toR, toC, movingVal);
    if (targetVal > 0) {
      notes[fromR][fromC].clear();
      autoCleanPeerNotes(fromR, fromC, targetVal);
    }
    lastPlacedKey = `${toR},${toC}`;
    selected = [toR, toC];

    const state = evaluateBoardState();
    if (state.isSolved) {
      finishCageSolved();
      return;
    }
    draw();
  }

  function enterDigit(d) {
    if (solved) return;
    const [sr, sc] = selected;
    placeDigitAt(sr, sc, d, { advanceSelection: d > 0 });
  }

  function startTileDrag(e, { digit, sourceCell, originEl, isNoteDrag = false }) {
    if (solved) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const pointerId = e.pointerId;
    const isTouch = e.pointerType === 'touch';
    const startX = e.clientX;
    const startY = e.clientY;
    const noteDrag = Boolean(isNoteDrag && !sourceCell);
    let dragging = false;
    let ghost = null;
    let hoveredCell = null;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (ghost) {
        ghost.remove();
        ghost = null;
      }
      if (hoveredCell) {
        hoveredCell.classList.remove('is-drop-hover', 'is-note-hover');
        hoveredCell = null;
      }
      if (originEl) {
        originEl.classList.remove('is-drag-source', 'is-dragging-source');
      }
      if (activeDragCleanup === cleanup) activeDragCleanup = null;
    };

    const updateHover = (clientX, clientY) => {
      const hitY = isTouch ? clientY - 18 : clientY;
      const el = document.elementFromPoint(clientX, hitY);
      const cell = el ? el.closest('.cm-cell') : null;
      const validCell = cell && board.contains(cell) ? cell : null;
      if (hoveredCell !== validCell) {
        if (hoveredCell) hoveredCell.classList.remove('is-drop-hover', 'is-note-hover');
        hoveredCell = validCell;
        if (hoveredCell) {
          hoveredCell.classList.add('is-drop-hover');
          if (noteDrag) hoveredCell.classList.add('is-note-hover');
        }
      }
      if (ghost && sourceCell) {
        ghost.classList.toggle('is-off-board', !hoveredCell);
      }
    };

    const positionGhost = (clientX, clientY) => {
      if (!ghost) return;
      ghost.style.left = `${clientX}px`;
      ghost.style.top = `${isTouch ? clientY - 22 : clientY}px`;
    };

    const onMove = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragging && dist > 7) {
        dragging = true;
        ghost = document.createElement('div');
        ghost.className = noteDrag ? 'cm-drag-ghost cm-note-tile is-note-ghost' : 'cm-drag-ghost cm-wood-tile';
        ghost.setAttribute('aria-hidden', 'true');
        ghost.innerHTML = `<span class="cm-tile-num">${digit}</span>`;
        document.body.appendChild(ghost);
        if (originEl) {
          originEl.classList.add(sourceCell ? 'is-drag-source' : 'is-dragging-source');
        }
      }
      if (dragging) {
        positionGhost(ev.clientX, ev.clientY);
        updateHover(ev.clientX, ev.clientY);
      }
    };

    const onUp = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const dropTarget = hoveredCell;
      const wasDragging = dragging;
      cleanup();

      if (wasDragging) {
        suppressClickUntil = Date.now() + 350;
        if (ev.type === 'pointerup') {
          if (dropTarget) {
            const tr = Number(dropTarget.dataset.r);
            const tc = Number(dropTarget.dataset.c);
            if (sourceCell) {
              moveOrSwapTile(sourceCell[0], sourceCell[1], tr, tc);
            } else if (noteDrag) {
              toggleNoteAt(tr, tc, digit);
            } else {
              placeDigitAt(tr, tc, digit, { advanceSelection: false });
            }
          } else if (sourceCell) {
            // Dragging a placed tile off the board returns it cleanly to the tray
            placeDigitAt(sourceCell[0], sourceCell[1], 0, { advanceSelection: false });
          }
        }
      }
    };

    activeDragCleanup = cleanup;
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  checkBtn.addEventListener('click', () => {
    if (solved) return;
    clearConfirm.disarm();
    const state = evaluateBoardState();
    if (state.isSolved) {
      lockSolvedUi();
      draw();
      callbacks.onCorrect(!hadMistake, `Spotless ${n}×${n} Cage Math!`);
      return;
    }
    if (!state.isFull) {
      callbacks.onRetry(`Fill every square (1–${n}) first!`, { skipCooldown: true });
    } else if (state.hasDup) {
      hadMistake = true;
      callbacks.onRetry('Orange tiles repeat in a row or column!');
    } else {
      hadMistake = true;
      const badCage = round.cages.find((_, i) => !state.cageStates[i].valid);
      let msg = 'Check each cage target!';
      if (badCage) {
        const vals = badCage.cells.map(([r, c]) => values[r][c]);
        if (badCage.op === '+') {
          const sum = vals.reduce((a, b) => a + b, 0);
          msg = `Cage ${badCage.label}: adds to ${sum}, not ${badCage.target}!`;
        } else if (badCage.op === '×') {
          const prod = vals.reduce((a, b) => a * b, 1);
          msg = `Cage ${badCage.label}: multiplies to ${prod}, not ${badCage.target}!`;
        } else if (badCage.op === '−') {
          const diff = Math.abs(vals[0] - vals[1]);
          msg = `Cage ${badCage.label}: difference is ${diff}, not ${badCage.target}!`;
        } else if (badCage.op === '÷') {
          msg = `Cage ${badCage.label}: divide bigger ÷ smaller to get ${badCage.target}!`;
        } else {
          msg = `Check the ${badCage.label} single-box freebie!`;
        }
      }
      callbacks.onRetry(msg);
    }
    draw();
  });

  function renderNotesGridHtml(cellNotes) {
    const slots = [];
    for (let d = 1; d <= n; d++) {
      const has = cellNotes.has(d);
      slots.push(`<span class="cm-note-pip${has ? ' is-on' : ''}">${has ? d : ''}</span>`);
    }
    return `<span class="cm-notes-grid cols-${n === 4 ? 2 : 3}" aria-hidden="true">${slots.join('')}</span>`;
  }

  // Build persistent grid cells once so taps/drags never tear down and recreate the entire board DOM
  const cellButtons = Array.from({ length: n }, () => new Array(n));
  const cellHtmlCache = Array.from({ length: n }, () => new Array(n).fill(''));
  const cellStaticClasses = Array.from({ length: n }, () => new Array(n));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cgId = cellToCage[r][c];
      const topBold = r === 0 || cellToCage[r - 1][c] !== cgId;
      const bottomBold = r === n - 1 || cellToCage[r + 1][c] !== cgId;
      const leftBold = c === 0 || cellToCage[r][c - 1] !== cgId;
      const rightBold = c === n - 1 || cellToCage[r][c + 1] !== cgId;
      const staticCls = [
        'cm-cell',
        topBold ? 'b-top' : '',
        bottomBold ? 'b-bottom' : '',
        leftBold ? 'b-left' : '',
        rightBold ? 'b-right' : '',
      ]
        .filter(Boolean)
        .join(' ');
      cellStaticClasses[r][c] = staticCls;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.r = String(r);
      btn.dataset.c = String(c);
      btn.addEventListener('click', () => {
        if (solved || Date.now() < suppressClickUntil) return;
        clearConfirm.disarm();
        callbacks.playClick();
        selected = [r, c];
        draw();
      });
      // Allow dragging placed wooden tiles to another square (or off-board to erase!)
      btn.addEventListener('pointerdown', (e) => {
        const curVal = values[r][c];
        if (curVal > 0 && !solved) {
          startTileDrag(e, { digit: curVal, sourceCell: [r, c], originEl: btn, isNoteDrag: false });
        }
      });
      cellButtons[r][c] = btn;
      board.appendChild(btn);
    }
  }

  function draw() {
    const state = evaluateBoardState();
    const snapKey = lastPlacedKey;
    lastPlacedKey = '';

    syncTrayUi();
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cgId = cellToCage[r][c];
        const cg = round.cages[cgId];
        const cgState = state.cageStates[cgId];
        const isSel = selected[0] === r && selected[1] === c && !solved;
        const isPeer = !solved && !isSel && (selected[0] === r || selected[1] === c);
        const isFreebiePulse = round.tier === 1 && cg.cells.length === 1 && values[r][c] === 0 && !solved;
        const cellVal = values[r][c];
        const cellNotes = notes[r][c];
        const isJustPlaced = cellVal > 0 && snapKey === `${r},${c}`;
        const btn = cellButtons[r][c];

        const nextClass = [
          cellStaticClasses[r][c],
          isSel ? 'is-selected' : '',
          isSel && noteMode ? 'is-note-cursor' : '',
          isPeer ? 'is-peer' : '',
          cellVal > 0 ? 'has-tile' : '',
          cellVal === 0 && cellNotes.size > 0 ? 'has-notes' : '',
          isFreebiePulse ? 'is-freebie-hint' : '',
          state.dup[r][c] ? 'is-dup' : '',
          cgState.complete && cgState.valid ? 'is-cage-ok' : '',
          cgState.complete && !cgState.valid ? 'is-cage-err' : '',
        ]
          .filter(Boolean)
          .join(' ');
        if (btn.className !== nextClass) btn.className = nextClass;
        if (solved) btn.style.setProperty('--win-delay', `${(r + c) * 65}ms`);

        const nextBg = state.dup[r][c]
          ? ''
          : cgState.complete && cgState.valid
            ? ''
            : CAGE_TINTS[cgId % CAGE_TINTS.length];
        if (btn.style.backgroundColor !== nextBg) btn.style.backgroundColor = nextBg;
        if (btn.disabled !== solved) btn.disabled = solved;

        const noteDesc =
          cellVal === 0 && cellNotes.size > 0
            ? `, maybe ${Array.from(cellNotes).sort((a, b) => a - b).join(', ')}`
            : '';
        btn.setAttribute(
          'aria-label',
          `Row ${r + 1} Col ${c + 1}${anchorLabel[r][c] ? `, cage ${anchorLabel[r][c]}` : ''}, value ${cellVal || 'empty'}${noteDesc}${isSel ? ', selected' : ''}`
        );

        const clueHtml = anchorLabel[r][c]
          ? `<span class="cm-clue ${cgState.complete && cgState.valid ? 'ok' : ''}">${anchorLabel[r][c]}</span>`
          : '';
        const bodyHtml = cellVal
          ? `<span class="cm-placed-tile${isJustPlaced ? ' is-just-placed' : ''}"><span class="cm-val">${cellVal}</span></span>`
          : cellNotes.size > 0
            ? renderNotesGridHtml(cellNotes)
            : isSel
              ? `<span class="cm-empty-slot${noteMode ? ' is-note-slot' : ''}" aria-hidden="true"></span>`
              : '';
        const nextHtml = clueHtml + bodyHtml;
        if (cellHtmlCache[r][c] !== nextHtml || isJustPlaced) {
          btn.innerHTML = nextHtml;
          cellHtmlCache[r][c] = nextHtml;
        }
      }
    }
  }

  // Keyboard support (1..N, Shift+1..N for notes, N to toggle Maybe mode, Backspace, Arrow keys)
  const onKey = (e) => {
    if (solved || shouldIgnoreKeyEvent(e)) return;

    if (notesEnabled && (e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      setNoteMode(!noteMode);
      return;
    }

    const codeMatch = /^Digit([1-9])$/.exec(e.code || '');
    if (notesEnabled && e.shiftKey && codeMatch) {
      const sd = Number(codeMatch[1]);
      if (sd >= 1 && sd <= n) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleNoteAt(selected[0], selected[1], sd);
        return;
      }
    }

    const d = Number(e.key);
    if (d >= 1 && d <= n) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (noteMode) {
        toggleNoteAt(selected[0], selected[1], d);
      } else {
        enterDigit(d);
      }
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      e.preventDefault();
      eraseSelected();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      selected = [selected[0], (selected[1] + 1) % n];
      draw();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selected = [selected[0], (selected[1] + n - 1) % n];
      draw();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      selected = [(selected[0] + 1) % n, selected[1]];
      draw();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selected = [(selected[0] + n - 1) % n, selected[1]];
      draw();
    }
  };
  window.addEventListener('keydown', onKey, true);
  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      window.removeEventListener('keydown', onKey, true);
      if (activeDragCleanup) activeDragCleanup();
    });
  }

  draw();
  container.appendChild(wrap);
}
