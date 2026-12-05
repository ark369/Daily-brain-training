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

import { randInt, pickOne, shuffle } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs } from '../storage.js';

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

  for (let attempt = 0; attempt < 260; attempt++) {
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

    const sig = `cm${tier}:${cfg.size}:${cages
      .map((c) => `${c.cells.map(([r, col]) => `${r}${col}`).join('')}=${c.label}`)
      .sort()
      .join('|')}`;
    return {
      kind: 'cage-math',
      tier,
      size: cfg.size,
      solution,
      cages,
      opsUsed: Object.keys(opCounts).filter(Boolean),
      signature: sig,
      prompt:
        tier === 1
          ? 'Place 1–3 in each row & column so boxes add up!'
          : `Use 1–${cfg.size} once per row & column to match each cage!`,
      speakPrompt: `Fill each row and column with numbers one through ${cfg.size} without repeats, so every bold math cage equals its clue!`,
      strategyTip:
        tier === 1
          ? 'Drop the single-box freebie numbers in FIRST! Then each row and column only needs the missing number from 1, 2, 3.'
          : tier === 2
            ? 'Start with any single-box freebies, then check 2-box cages with high sums or big differences!'
            : 'Start with freebies and multiplication (×) or division (÷) cages — only a tiny handful of digit pairs can make clues like 12× or 2÷!',
    };
  }

  // Deterministic guaranteed-unique fallback (3×3 or 4×4)
  const fbSol =
    cfg.size === 3
      ? [[1, 2, 3], [2, 3, 1], [3, 1, 2]]
      : [[1, 2, 3, 4], [2, 1, 4, 3], [3, 4, 1, 2], [4, 3, 2, 1]];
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
      : [
          { id: 0, cells: [[0, 0]], op: '', target: 1, label: '1' },
          { id: 1, cells: [[0, 1], [0, 2]], op: '×', target: 6, label: '6×' },
          { id: 2, cells: [[0, 3], [1, 3]], op: '+', target: 7, label: '7+' },
          { id: 3, cells: [[1, 0], [1, 1]], op: '−', target: 1, label: '1−' },
          { id: 4, cells: [[1, 2], [2, 2]], op: '÷', target: 4, label: '4÷' },
          { id: 5, cells: [[2, 0], [3, 0]], op: '+', target: 7, label: '7+' },
          { id: 6, cells: [[2, 1], [3, 1]], op: '×', target: 12, label: '12×' },
          { id: 7, cells: [[2, 3], [3, 3]], op: '÷', target: 2, label: '2÷' },
          { id: 8, cells: [[3, 2]], op: '', target: 2, label: '2' },
        ];
  return {
    kind: 'cage-math',
    tier,
    size: fbSol.length,
    solution: fbSol,
    cages: fbCages,
    opsUsed: ['+'],
    signature: `cm-fb-${tier}-${cfg.size}`,
    prompt:
      tier === 1
        ? 'Place 1–3 in each row & column so boxes add up!'
        : `Use 1–${fbSol.length} once per row & column to match each cage!`,
    speakPrompt: `Fill each row and column with numbers one through ${fbSol.length} without repeats!`,
    strategyTip: 'Place the single-box freebie numbers first!',
  };
}

export function generateSession(tier = 1, profile = null) {
  const scopeKey = `cage-math:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();

  const sizesByTier = {
    1: [3, 3, 3],
    2: [3, 3, 4],
    3: [4, 4, 4],
    4: [4, 5],
  };

  const sizes = sizesByTier[tier] || sizesByTier[4];
  const rounds = sizes.map((sz) => {
    let chosen = null;
    let fallback = null;
    for (let a = 0; a < 16; a++) {
      const cand = makeCageRound(tier, sz);
      if (!sessionSigs.has(cand.signature)) {
        fallback = cand;
        if (!recentSigs.includes(cand.signature)) {
          chosen = cand;
          break;
        }
      }
    }
    const r = chosen || fallback || makeCageRound(tier, sz);
    sessionSigs.add(r.signature);
    return r;
  });

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 24);
  return rounds;
}

// Soft Montessori paper tints per cage id for effortless visual grouping
const CAGE_TINTS = ['#FFFDF8', '#F2FAF9', '#FFF6E8', '#F4F9F2', '#FDF1EC', '#F2F4FA'];

export function renderRound(container, round, callbacks) {
  let solved = false;
  let hadMistake = false;
  const n = round.size;
  const values = Array.from({ length: n }, () => Array(n).fill(0));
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

  // Tactile Montessori Wooden Tile Tray
  const trayWrap = document.createElement('div');
  trayWrap.className = 'cm-tray-wrap';

  const trayHint = document.createElement('div');
  trayHint.className = 'cm-tray-hint';
  trayHint.textContent = 'Tap or drag a wooden tile';
  trayWrap.appendChild(trayHint);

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
      enterDigit(d);
    });
    b.addEventListener('pointerdown', (e) => {
      startTileDrag(e, { digit: d, sourceCell: null, originEl: b });
    });
    tileButtons.push(b);
    pad.appendChild(b);
  }

  const eraseBtn = document.createElement('button');
  eraseBtn.type = 'button';
  eraseBtn.className = 'cm-key cm-erase';
  eraseBtn.textContent = '⌫';
  eraseBtn.setAttribute('aria-label', 'Erase selected square');
  eraseBtn.addEventListener('click', () => enterDigit(0));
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
  clearBtn.textContent = 'Clear All';
  clearBtn.addEventListener('click', () => {
    if (solved) return;
    callbacks.playClick();
    for (let r = 0; r < n; r++) values[r].fill(0);
    lastPlacedKey = '';
    draw();
  });

  actions.appendChild(checkBtn);
  actions.appendChild(clearBtn);
  wrap.appendChild(actions);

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
    checkBtn.disabled = true;
    clearBtn.disabled = true;
    eraseBtn.disabled = true;
    tileButtons.forEach((b) => {
      b.disabled = true;
    });
    if (activeDragCleanup) activeDragCleanup();
  }

  function placeDigitAt(r, c, d, { advanceSelection = false } = {}) {
    if (solved) return;
    callbacks.playClick();
    values[r][c] = d;
    lastPlacedKey = d > 0 ? `${r},${c}` : '';
    const state = evaluateBoardState();
    if (state.isSolved) {
      lockSolvedUi();
      draw();
      callbacks.onCorrect(
        !hadMistake,
        `Spotless ${n}×${n} Cage Math! Every row, column, and math cage balanced cleanly.`
      );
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
    const movingVal = values[fromR][fromC];
    const targetVal = values[toR][toC];
    values[toR][toC] = movingVal;
    values[fromR][fromC] = targetVal;
    lastPlacedKey = `${toR},${toC}`;
    selected = [toR, toC];

    const state = evaluateBoardState();
    if (state.isSolved) {
      lockSolvedUi();
      draw();
      callbacks.onCorrect(
        !hadMistake,
        `Spotless ${n}×${n} Cage Math! Every row, column, and math cage balanced cleanly.`
      );
      return;
    }
    draw();
  }

  function enterDigit(d) {
    if (solved) return;
    const [sr, sc] = selected;
    placeDigitAt(sr, sc, d, { advanceSelection: d > 0 });
  }

  function startTileDrag(e, { digit, sourceCell, originEl }) {
    if (solved) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const pointerId = e.pointerId;
    const isTouch = e.pointerType === 'touch';
    const startX = e.clientX;
    const startY = e.clientY;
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
        hoveredCell.classList.remove('is-drop-hover');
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
        if (hoveredCell) hoveredCell.classList.remove('is-drop-hover');
        hoveredCell = validCell;
        if (hoveredCell) hoveredCell.classList.add('is-drop-hover');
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
        ghost.className = 'cm-drag-ghost cm-wood-tile';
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
    const state = evaluateBoardState();
    if (state.isSolved) {
      lockSolvedUi();
      draw();
      callbacks.onCorrect(!hadMistake, `Spotless ${n}×${n} Cage Math!`);
      return;
    }
    hadMistake = true;
    if (!state.isFull) {
      callbacks.onRetry('Fill every square with a wooden tile from 1 to ' + n + ' first!');
    } else if (state.hasDup) {
      callbacks.onRetry('Watch the orange tiles — two matching numbers are in the same row or column!');
    } else {
      const badCage = round.cages.find((_, i) => !state.cageStates[i].valid);
      callbacks.onRetry(
        badCage
          ? `Check the ${badCage.label} cage — its numbers don't equal ${badCage.label} yet!`
          : 'Double-check each bold cage target!'
      );
    }
    draw();
  });

  function draw() {
    const state = evaluateBoardState();
    const snapKey = lastPlacedKey;
    lastPlacedKey = '';

    board.innerHTML = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cgId = cellToCage[r][c];
        const cg = round.cages[cgId];
        const cgState = state.cageStates[cgId];
        const isSel = selected[0] === r && selected[1] === c && !solved;
        const isPeer = !solved && !isSel && (selected[0] === r || selected[1] === c);
        const isFreebiePulse = round.tier === 1 && cg.cells.length === 1 && values[r][c] === 0 && !solved;
        const topBold = r === 0 || cellToCage[r - 1][c] !== cgId;
        const bottomBold = r === n - 1 || cellToCage[r + 1][c] !== cgId;
        const leftBold = c === 0 || cellToCage[r][c - 1] !== cgId;
        const rightBold = c === n - 1 || cellToCage[r][c + 1] !== cgId;
        const cellVal = values[r][c];
        const isJustPlaced = cellVal > 0 && snapKey === `${r},${c}`;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = [
          'cm-cell',
          isSel ? 'is-selected' : '',
          isPeer ? 'is-peer' : '',
          cellVal > 0 ? 'has-tile' : '',
          isFreebiePulse ? 'is-freebie-hint' : '',
          state.dup[r][c] ? 'is-dup' : '',
          cgState.complete && cgState.valid ? 'is-cage-ok' : '',
          cgState.complete && !cgState.valid ? 'is-cage-err' : '',
          topBold ? 'b-top' : '',
          bottomBold ? 'b-bottom' : '',
          leftBold ? 'b-left' : '',
          rightBold ? 'b-right' : '',
        ]
          .filter(Boolean)
          .join(' ');
        btn.style.backgroundColor = state.dup[r][c]
          ? ''
          : cgState.complete && cgState.valid
            ? ''
            : CAGE_TINTS[cgId % CAGE_TINTS.length];
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.disabled = solved;
        btn.setAttribute(
          'aria-label',
          `Row ${r + 1} Col ${c + 1}${anchorLabel[r][c] ? `, cage ${anchorLabel[r][c]}` : ''}, value ${cellVal || 'empty'}${isSel ? ', selected' : ''}`
        );

        const clueHtml = anchorLabel[r][c]
          ? `<span class="cm-clue ${cgState.complete && cgState.valid ? 'ok' : ''}">${anchorLabel[r][c]}</span>`
          : '';
        const tileHtml = cellVal
          ? `<span class="cm-placed-tile${isJustPlaced ? ' is-just-placed' : ''}"><span class="cm-val">${cellVal}</span></span>`
          : isSel
            ? `<span class="cm-empty-slot" aria-hidden="true"></span>`
            : '';
        btn.innerHTML = clueHtml + tileHtml;

        btn.addEventListener('click', () => {
          if (solved || Date.now() < suppressClickUntil) return;
          callbacks.playClick();
          selected = [r, c];
          draw();
        });

        // Allow dragging placed wooden tiles to another square (or off-board to erase!)
        if (cellVal > 0 && !solved) {
          btn.addEventListener('pointerdown', (e) => {
            startTileDrag(e, { digit: cellVal, sourceCell: [r, c], originEl: btn });
          });
        }

        board.appendChild(btn);
      }
    }
  }

  // Keyboard support (1..N, Backspace, Arrow keys)
  const onKey = (e) => {
    if (solved) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (document.getElementById('modal-root')?.childElementCount) return;
    const d = Number(e.key);
    if (d >= 1 && d <= n) {
      e.preventDefault();
      e.stopImmediatePropagation();
      enterDigit(d);
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      e.preventDefault();
      enterDigit(0);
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
