/**
 * Shape Composer (Visualize Pillar — 2D Spatial Composition / Tangram Tiling & 3D Cube Net Folding)
 * Directly targets the highest-transfer spatial skills in K–6 research:
 * - Tiers 1–2 (Sprout & Explorer): Interactive Mosaic/Tangram Tile Fitting — constructively
 *   partitioned silhouettes so every board is 100% guaranteed solvable (with optional rotation on T2+).
 * - Tiers 3–4 (Challenger & Trailblazer): 3D Cube Net Folding (exact 3D rolling simulator covering
 *   all 11 mathematically valid cube nets + 8 classic invalid impostors + "Which face lands opposite ★?").
 */

import { randInt, pickOne, shuffle, shouldIgnoreKeyEvent, createResetConfirm } from './utils.js';
import {
  getRecentPuzzleSigs,
  recordRecentPuzzleSigs,
  getRecentRecencyRank,
  compactHashSig,
} from '../storage.js';

export const meta = {
  id: 'shape-composer',
  title: 'Shape Composer',
  pillar: 'visualize',
  pillarLabel: 'Visualize',
  shortDesc: 'Fit puzzle pieces and fold 3D paper cubes!',
  scienceNote: '2D shape composition and 3D net folding are top predictors of geometry & math achievement.',
  timed: false,
};

// =========================================================================
// Exact 3D Cube-Net Folder (BFS over grid cells rolling a 3D orthonormal basis)
// =========================================================================
export function foldNet3D(cells) {
  if (!Array.isArray(cells) || cells.length !== 6) {
    return { valid: false, oppositeOf0: -1, faceRoles: [], collidingIndices: [] };
  }
  const byCoord = new Map(cells.map(([r, c], idx) => [`${r},${c}`, idx]));
  const visited = new Map();
  // Basis vectors: normal (outward face normal), right (+col), down (+row)
  const startBasis = { n: [0, 0, -1], r: [1, 0, 0], d: [0, 1, 0] };
  visited.set(0, startBasis);
  const q = [0];

  const neg = (v) => [-v[0], -v[1], -v[2]];
  const roll = (b, dr, dc) => {
    if (dc === 1) return { n: b.r, r: neg(b.n), d: b.d }; // right
    if (dc === -1) return { n: neg(b.r), r: b.n, d: b.d }; // left
    if (dr === 1) return { n: b.d, r: b.r, d: neg(b.n) }; // down
    return { n: neg(b.d), r: b.r, d: b.n }; // up
  };

  while (q.length > 0) {
    const idx = q.shift();
    const [cr, cc] = cells[idx];
    const basis = visited.get(idx);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nIdx = byCoord.get(`${cr + dr},${cc + dc}`);
      if (nIdx !== undefined && !visited.has(nIdx)) {
        visited.set(nIdx, roll(basis, dr, dc));
        q.push(nIdx);
      }
    }
  }

  if (visited.size !== 6) {
    return { valid: false, oppositeOf0: -1, faceRoles: [], collidingIndices: [] };
  }
  const byNormal = new Map();
  let oppositeOf0 = -1;
  const roleByNormal = {
    '0,0,-1': 'Floor',
    '0,0,1': 'Lid',
    '1,0,0': 'Wall',
    '-1,0,0': 'Wall',
    '0,1,0': 'Wall',
    '0,-1,0': 'Wall',
  };
  const faceRoles = Array(6).fill('Wall');

  for (const [idx, b] of visited.entries()) {
    const key = b.n.join(',');
    if (!byNormal.has(key)) byNormal.set(key, []);
    byNormal.get(key).push(idx);
    faceRoles[idx] = roleByNormal[key] || 'Wall';
    if (key === '0,0,1') oppositeOf0 = idx;
  }

  const collidingIndices = [];
  for (const group of byNormal.values()) {
    if (group.length > 1) collidingIndices.push(...group);
  }
  return { valid: byNormal.size === 6, oppositeOf0, faceRoles, collidingIndices };
}

// All 11 mathematically valid hexomino cube nets!
export const VALID_CUBE_NETS = [
  { name: 'Cross-1', cells: [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]] },
  { name: 'Cross-2', cells: [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0]] },
  { name: 'Cross-3', cells: [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]] },
  { name: 'Cross-4', cells: [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]] },
  { name: 'Cross-5', cells: [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 3]] },
  { name: 'Cross-6', cells: [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]] },
  { name: 'Zig-1', cells: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 1]] },
  { name: 'Zig-2', cells: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 2]] },
  { name: 'Zig-3', cells: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 3]] },
  { name: 'Stair-3', cells: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2], [2, 3]] },
  { name: 'Two-Three', cells: [[0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 4]] },
];

// 8 classic 6-square connected IMPOSTOR nets (faces collide when folded!)
export const INVALID_CUBE_NETS = [
  { name: 'Block-2x3', cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { name: 'Long-5', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 2]] },
  { name: 'U-Loop', cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 2]] },
  { name: 'C-Wrap', cells: [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { name: 'Cluster-4', cells: [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [2, 2]] },
  { name: 'Double-L', cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2]] },
  { name: 'Same-Side-T', cells: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2], [1, 3]] },
  { name: 'Same-Side-2', cells: [[0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [1, 3]] },
];

function transformNet(cells) {
  let out = cells.map(([r, c]) => [r, c]);
  const turns = randInt(0, 3);
  for (let t = 0; t < turns; t++) {
    const maxR = Math.max(...out.map(([r]) => r));
    out = out.map(([r, c]) => [c, maxR - r]);
  }
  if (Math.random() < 0.5) {
    const maxC = Math.max(...out.map(([, c]) => c));
    out = out.map(([r, c]) => [r, maxC - c]);
  }
  const minR = Math.min(...out.map(([r]) => r));
  const minC = Math.min(...out.map(([, c]) => c));
  return out.map(([r, c]) => [r - minR, c - minC]);
}

const HARD_VALID_NETS = VALID_CUBE_NETS.filter((n) => !['Cross-1', 'Cross-2'].includes(n.name));
const HARD_INVALID_NETS = INVALID_CUBE_NETS.filter((n) => !['Block-2x3', 'Long-5'].includes(n.name));

function makeCubeNetValidRound(tier = 3) {
  const isValid = Math.random() < 0.55;
  const validPool = tier >= 4 ? HARD_VALID_NETS : VALID_CUBE_NETS;
  const invalidPool = tier >= 4 ? HARD_INVALID_NETS : INVALID_CUBE_NETS;
  const pick = pickOne(isValid ? validPool : invalidPool);
  const cells = transformNet(pick.cells);
  return {
    kind: 'cube-net-valid',
    signature: `netv:${pick.name}:${isValid}`,
    cells,
    isValid,
    prompt: 'Does this fold into a cube?',
    speakPrompt: 'Imagine folding these six squares along the dotted lines. Does this flat net fold into a closed 3D cube?',
    strategyTip:
      'Pick one square as the bottom floor and fold each attached flap up 90° — watch whether all 4 walls and the top lid land in unique spots, or if two flaps collide (like a 2×2 block or 5 in a row)!',
  };
}

function makeCubeNetOppositeRound(tier = 3) {
  const pick = pickOne(tier >= 4 ? HARD_VALID_NETS : VALID_CUBE_NETS);
  const cells = transformNet(pick.cells);
  // Rotate array order so the ★ Star lands on a random face (index 0)
  const starIdx = randInt(0, 5);
  const reordered = [cells[starIdx], ...cells.filter((_, i) => i !== starIdx)];
  const folded = foldNet3D(reordered);
  const letters = ['A', 'B', 'C', 'D', 'E'];
  const faceLabels = reordered.map((_, idx) => (idx === 0 ? '★' : letters[idx - 1]));
  const answerLetter = faceLabels[folded.oppositeOf0];
  const distractors = shuffle(letters.filter((l) => l !== answerLetter)).slice(0, 3);
  const options = shuffle([answerLetter, ...distractors]);

  return {
    kind: 'cube-net-opposite',
    signature: `neto:${pick.name}:${starIdx}`,
    cells: reordered,
    faceLabels,
    answer: answerLetter,
    options,
    prompt: 'Which letter is opposite ★?',
    speakPrompt: 'Imagine folding this net into a 3D cube with the star as the bottom face. Which letter lands directly on top, opposite the star?',
    strategyTip: 'Hold the ★ flat on the table as the BOTTOM face! Every face touching ★ folds up to become a side wall — the face opposite ★ is the LID on top!',
  };
}

// =========================================================================
// Mode A: Constructive 2D Mosaic / Tangram Tiling (Tiers 1–4)
// =========================================================================
const PIECE_COLORS = [
  { fill: '#2E9690', light: '#56B8B2', stroke: '#1B615D', shadow: '#134946' }, // Teal
  { fill: '#E46B49', light: '#F18E72', stroke: '#A84125', shadow: '#802E17' }, // Coral
  { fill: '#E9A825', light: '#F6C55C', stroke: '#A16E08', shadow: '#7D5304' }, // Gold
  { fill: '#4A9964', light: '#70B988', stroke: '#2B683F', shadow: '#1E4E2E' }, // Sage
];

const PIECE_SHAPES = {
  dominoH: [[0, 0], [0, 1]],
  dominoV: [[0, 0], [1, 0]],
  bar3H: [[0, 0], [0, 1], [0, 2]],
  bar3V: [[0, 0], [1, 0], [2, 0]],
  sq2: [[0, 0], [0, 1], [1, 0], [1, 1]],
  l3a: [[0, 0], [1, 0], [1, 1]],
  l3b: [[0, 1], [1, 0], [1, 1]],
  l3c: [[0, 0], [0, 1], [1, 0]],
  l3d: [[0, 0], [0, 1], [1, 1]],
  t4: [[0, 0], [0, 1], [0, 2], [1, 1]],
  l4: [[0, 0], [1, 0], [2, 0], [2, 1]],
  z4: [[0, 0], [0, 1], [1, 1], [1, 2]],
  p5: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
  u5: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]],
  f5: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]],
};

function normP(cells) {
  const mr = Math.min(...cells.map(([r]) => r));
  const mc = Math.min(...cells.map(([, c]) => c));
  return cells.map(([r, c]) => [r - mr, c - mc]);
}

function rotP90(cells) {
  const n = normP(cells);
  const maxR = Math.max(...n.map(([r]) => r));
  return normP(n.map(([r, c]) => [c, maxR - r]));
}

function makeTileFitRound(tier) {
  const rows = tier === 1 ? 3 : tier >= 4 ? 5 : 4;
  const cols = tier === 1 ? 3 : tier >= 4 ? 5 : 4;
  const targetPieces = tier === 1 ? 2 : tier === 2 ? 3 : 4;
  const allowRotate = tier >= 2;
  const minArea = tier === 1 ? 5 : tier === 2 ? 8 : tier === 3 ? 11 : 15;

  const shapePool =
    tier === 1
      ? ['dominoH', 'dominoV', 'sq2', 'l3a', 'l3b', 'l3c', 'l3d', 'bar3H', 'bar3V']
      : tier === 2
        ? ['dominoH', 'bar3H', 'sq2', 'l3a', 'l3b', 't4', 'l4', 'z4']
        : tier === 3
          ? ['bar3H', 'l3a', 'l3b', 'sq2', 't4', 'l4', 'z4']
          : ['t4', 'l4', 'z4', 'sq2', 'p5', 'u5', 'f5'];

  // Constructively place 2–4 non-overlapping touching pieces to form a guaranteed-solvable silhouette!
  for (let attempt = 0; attempt < 180; attempt++) {
    const occupied = new Map();
    const placed = [];

    for (let p = 0; p < targetPieces; p++) {
      let pieceCells = normP(PIECE_SHAPES[pickOne(shapePool)]);
      const turns = randInt(0, 3);
      for (let t = 0; t < turns; t++) pieceCells = rotP90(pieceCells);

      const candidates = [];
      for (let r0 = 0; r0 < rows; r0++) {
        for (let c0 = 0; c0 < cols; c0++) {
          const abs = pieceCells.map(([dr, dc]) => [r0 + dr, c0 + dc]);
          if (abs.some(([r, c]) => r < 0 || r >= rows || c < 0 || c >= cols || occupied.has(`${r},${c}`))) {
            continue;
          }
          if (p > 0) {
            const touches = abs.some(([r, c]) =>
              [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => occupied.has(`${r + dr},${c + dc}`))
            );
            if (!touches) continue;
          }
          candidates.push(abs);
        }
      }
      if (candidates.length === 0) break;
      const chosenAbs = pickOne(candidates);
      chosenAbs.forEach(([r, c]) => occupied.set(`${r},${c}`, p));
      // For Tier 2+ allowRotate, scramble initial piece orientation in the tray!
      let trayCells = pieceCells;
      if (allowRotate && Math.random() < (tier >= 4 ? 0.85 : 0.65)) {
        const scr = randInt(1, 3);
        for (let t = 0; t < scr; t++) trayCells = rotP90(trayCells);
      }
      placed.push({
        id: p,
        cells: trayCells,
        color: PIECE_COLORS[p % PIECE_COLORS.length],
      });
    }

    if (placed.length === targetPieces && occupied.size >= minArea) {
      const targetCells = Array.from(occupied.keys()).map((k) => k.split(',').map(Number));
      // Trim bounding box tightly
      const minR = Math.min(...targetCells.map(([r]) => r));
      const minC = Math.min(...targetCells.map(([, c]) => c));
      const trimmed = targetCells.map(([r, c]) => [r - minR, c - minC]);
      const boardRows = Math.max(...trimmed.map(([r]) => r)) + 1;
      const boardCols = Math.max(...trimmed.map(([, c]) => c)) + 1;
      const rawSig = `fit:${boardRows}x${boardCols}:${trimmed.map(([r, c]) => `${r}${c}`).sort().join('-')}`;
      const sig = rawSig.length <= 56 ? rawSig : compactHashSig(`fit${boardRows}x${boardCols}`, rawSig);

      return {
        kind: 'tile-fit',
        signature: sig,
        boardRows,
        boardCols,
        targetCells: trimmed,
        pieces: placed,
        allowRotate,
        prompt: allowRotate
          ? 'Rotate & fit pieces into the outline!'
          : 'Fill the outline with pieces!',
        speakPrompt: allowRotate
          ? 'Select each colorful puzzle piece, turn it if you need to, and snap it inside the outline to fill every square!'
          : 'Tap a colorful piece below, then tap the empty board squares to fill the whole shape!',
        strategyTip: 'Place the biggest or trickiest corner piece FIRST — then the remaining empty space shows right where the last piece goes!',
      };
    }
  }

  // Guaranteed fallback 3x2 rectangle made of L3 + L3
  return {
    kind: 'tile-fit',
    signature: 'fit:fallback',
    boardRows: 2,
    boardCols: 3,
    targetCells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]],
    pieces: [
      { id: 0, cells: [[0, 0], [1, 0], [1, 1]], color: PIECE_COLORS[0] },
      { id: 1, cells: [[0, 0], [0, 1], [1, 1]], color: PIECE_COLORS[1] },
    ],
    allowRotate: false,
    prompt: 'Fill the outline with pieces!',
    speakPrompt: 'Tap a piece below and place it onto the outline to fill every square!',
    strategyTip: 'Fit one L-piece into the left corner, then drop the second piece into the remaining space!',
  };
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `shape-composer:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const sessionNetNames = new Set();
  const subStage = skill?.subStage || 1;
  const isRescue = Boolean(skill?.isRescue);

  const getNetName = (sig) =>
    typeof sig === 'string' && (sig.startsWith('netv:') || sig.startsWith('neto:'))
      ? sig.split(':')[1]
      : null;

  const blueprints = {
    1: [
      () => makeTileFitRound(1),
      () => makeTileFitRound(1),
      () => makeTileFitRound(1),
      () => makeTileFitRound(1),
      () => makeTileFitRound(1),
    ],
    2: [
      () => makeTileFitRound(2),
      () => makeTileFitRound(2),
      () => makeTileFitRound(2),
      () => (subStage >= 3 && !isRescue ? makeCubeNetValidRound(3) : makeTileFitRound(2)),
      () => makeTileFitRound(2),
    ],
    3: [
      () => makeTileFitRound(3),
      () => makeCubeNetValidRound(3),
      () => makeCubeNetOppositeRound(3),
      () => makeTileFitRound(3),
      () => (subStage >= 2 && !isRescue ? makeCubeNetOppositeRound(3) : makeCubeNetValidRound(3)),
    ],
    4: [
      () => makeCubeNetOppositeRound(4),
      () => makeCubeNetValidRound(4),
      () => makeTileFitRound(4),
      () => makeCubeNetOppositeRound(4),
      () => (subStage >= 2 && !isRescue ? makeCubeNetValidRound(4) : makeTileFitRound(4)),
    ],
  };

  const rounds = (blueprints[tier] || blueprints[4]).map((fn) => {
    let bestFallback = null;
    let bestFallbackRank = Infinity;
    for (let a = 0; a < 28; a++) {
      const cand = fn();
      if (sessionSigs.has(cand.signature)) continue;
      const netName = getNetName(cand.signature);
      const netClash = Boolean(netName && sessionNetNames.has(netName));
      const rank = getRecentRecencyRank(recentSigs, cand.signature);
      if (rank === -1 && !netClash) {
        sessionSigs.add(cand.signature);
        if (netName) sessionNetNames.add(netName);
        return cand;
      }
      const effRank = (rank === -1 ? -1 : rank) + (netClash ? 100 : 0);
      if (effRank < bestFallbackRank) {
        bestFallbackRank = effRank;
        bestFallback = cand;
      }
    }
    const chosen = bestFallback || fn();
    sessionSigs.add(chosen.signature);
    const netName = getNetName(chosen.signature);
    if (netName) sessionNetNames.add(netName);
    return chosen;
  });

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 28);
  return rounds;
}

function renderMiniPieceSvg(cells, color) {
  const n = normP(cells);
  const maxR = Math.max(...n.map(([r]) => r));
  const maxC = Math.max(...n.map(([, c]) => c));
  const rows = maxR + 1;
  const cols = maxC + 1;
  const span = Math.max(rows, cols);
  const viewSize = 100;
  const cellPx = span >= 4 ? 19 : 23;
  const w = cols * cellPx;
  const h = rows * cellPx;
  const ox = (viewSize - w) / 2;
  const oy = (viewSize - h) / 2;
  const coordSet = new Set(n.map(([r, c]) => `${r},${c}`));
  const fill = color.fill;
  const light = color.light || color.fill;
  const stroke = color.stroke;
  const shadow = color.shadow || color.stroke;

  const shadows = n
    .map(
      ([r, c]) =>
        `<rect x="${ox + c * cellPx + 0.8}" y="${oy + r * cellPx + 3.2}" width="${cellPx - 1.6}" height="${cellPx - 1.6}" rx="4.5" fill="${shadow}" opacity="0.45"/>`
    )
    .join('');

  const bridges = [];
  for (const [r, c] of n) {
    if (coordSet.has(`${r},${c + 1}`)) {
      bridges.push(
        `<rect x="${ox + (c + 1) * cellPx - 4}" y="${oy + r * cellPx + 2.4}" width="8" height="${cellPx - 4.8}" fill="${fill}"/>`
      );
    }
    if (coordSet.has(`${r + 1},${c}`)) {
      bridges.push(
        `<rect x="${ox + c * cellPx + 2.4}" y="${oy + (r + 1) * cellPx - 4}" width="${cellPx - 4.8}" height="8" fill="${fill}"/>`
      );
    }
  }

  const tiles = n
    .map(([r, c]) => {
      const x = ox + c * cellPx;
      const y = oy + r * cellPx;
      return `
        <rect x="${x + 1}" y="${y + 1}" width="${cellPx - 2}" height="${cellPx - 2}" rx="4.5" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
        <rect x="${x + 3.4}" y="${y + 2.8}" width="${cellPx - 6.8}" height="3.2" rx="1.6" fill="${light}" opacity="0.58"/>
      `;
    })
    .join('');

  return `<svg class="comp-mini-svg" viewBox="0 0 ${viewSize} ${viewSize}" width="66" height="66" aria-hidden="true">${shadows}${tiles}${bridges.join('')}</svg>`;
}

function renderCubeNetSvg(cells, faceLabels = null, highlightLabel = null, revealFold = false, foldStep = 3) {
  const maxR = Math.max(...cells.map(([r]) => r));
  const maxC = Math.max(...cells.map(([, c]) => c));
  const s = 46;
  const pad = 12;
  const w = (maxC + 1) * s + pad * 2;
  const h = (maxR + 1) * s + pad * 2;
  const coordSet = new Set(cells.map(([r, c]) => `${r},${c}`));
  const foldInfo = revealFold ? foldNet3D(cells) : null;
  const collideSet = new Set((foldInfo && foldInfo.collidingIndices) || []);

  const squares = cells
    .map(([r, c], idx) => {
      const x = pad + c * s;
      const y = pad + r * s;
      const isStar = faceLabels && faceLabels[idx] === '★';
      const isWin = highlightLabel && faceLabels && faceLabels[idx] === highlightLabel;
      const role = foldInfo && foldInfo.faceRoles[idx];
      const isFloor = revealFold && role === 'Floor';
      const isWall = revealFold && role === 'Wall';
      const isLid = revealFold && role === 'Lid';
      const isCollide = revealFold && foldStep >= 3 && collideSet.has(idx);

      let fill = isStar ? '#FFE499' : isWin ? '#D6F3E3' : '#E3F3F2';
      let stroke = isStar ? '#C98A10' : isWin ? '#2F9E66' : '#2E9690';
      if (revealFold) {
        if (isCollide) {
          fill = '#FAD9CF';
          stroke = '#D94E2A';
        } else if (isFloor && foldStep >= 1) {
          fill = '#FFE499';
          stroke = '#C98A10';
        } else if (isWall && foldStep >= 2) {
          fill = '#CBEBE8';
          stroke = '#1F7A74';
        } else if (isLid && foldStep >= 3) {
          fill = '#C9F0DB';
          stroke = '#238252';
        }
      }

      const tag =
        revealFold && isCollide
          ? 'HIT!'
          : revealFold && isFloor && foldStep >= 1
            ? 'BASE'
            : revealFold && isLid && foldStep >= 3
              ? 'TOP'
              : revealFold && isWall && foldStep >= 2
                ? 'WALL'
                : '';

      let innerText = '';
      if (faceLabels) {
        const yOff = tag ? s / 2 + 1 : s / 2 + 6;
        const textFill = isCollide ? '#9C2D12' : isStar || isFloor ? '#8C5800' : isWin || isLid ? '#18623D' : '#1A4E4B';
        innerText += `<text x="${x + s / 2}" y="${y + yOff}" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="${isStar ? 20 : 17}" font-weight="700" fill="${textFill}">${faceLabels[idx]}</text>`;
        if (tag) {
          innerText += `<text x="${x + s / 2}" y="${y + s - 6}" text-anchor="middle" font-family="Lexend, sans-serif" font-size="8" font-weight="700" fill="${textFill}">${tag}</text>`;
        }
      } else if (tag) {
        const textFill = isCollide ? '#9C2D12' : isFloor ? '#8C5800' : isLid ? '#18623D' : '#1A4E4B';
        innerText = `<text x="${x + s / 2}" y="${y + s / 2 + 4}" text-anchor="middle" font-family="Lexend, sans-serif" font-size="10.5" font-weight="700" fill="${textFill}">${tag}</text>`;
      }

      const activeStep =
        revealFold &&
        ((foldStep === 1 && isFloor) ||
          (foldStep === 2 && isWall) ||
          (foldStep >= 3 && (isLid || isCollide)));

      return `<g class="${activeStep ? 'sc-fold-active' : ''}"><rect x="${x + 1.5}" y="${y + 1.5}" width="${s - 3}" height="${s - 3}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${isCollide || isLid || activeStep ? 2.7 : 2.2}"/>${innerText}</g>`;
    })
    .join('');

  // Draw dashed fold lines along shared interior edges
  const creases = [];
  for (const [r, c] of cells) {
    if (coordSet.has(`${r},${c + 1}`)) {
      const x = pad + (c + 1) * s;
      creases.push(`<line x1="${x}" y1="${pad + r * s + 4}" x2="${x}" y2="${pad + (r + 1) * s - 4}" stroke="#1E6863" stroke-width="2" stroke-dasharray="4 3"/>`);
    }
    if (coordSet.has(`${r + 1},${c}`)) {
      const y = pad + (r + 1) * s;
      creases.push(`<line x1="${pad + c * s + 4}" y1="${y}" x2="${pad + (c + 1) * s - 4}" y2="${y}" stroke="#1E6863" stroke-width="2" stroke-dasharray="4 3"/>`);
    }
  }

  return `<svg class="net-svg" viewBox="0 0 ${w} ${h}" style="max-width:${Math.min(310, w * 1.15)}px;" role="img" aria-label="Flat 6-square cube net">${squares}${creases.join('')}</svg>`;
}

function renderFoldedResultBadge(isValid, topLabel = 'TOP') {
  if (!isValid) {
    return `
      <div class="net-fold-badge invalid animate-pop">
        <span class="net-fold-icon" aria-hidden="true">✕</span>
        <div>
          <strong>Faces Collide!</strong>
          <div style="font-size:0.78rem;color:var(--ink-secondary);">The red <b>HIT!</b> flaps fold into the exact same 3D spot.</div>
        </div>
      </div>
    `;
  }
  return `
    <div class="net-fold-badge valid animate-pop">
      <svg width="48" height="48" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M32 10L52 21L32 32L12 21Z" fill="#C9F0DB" stroke="#238252" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M12 21L32 32V54L12 43Z" fill="#D2ECEA" stroke="#1E6863" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M52 21L32 32V54L52 43Z" fill="#B5DFDC" stroke="#1E6863" stroke-width="2.2" stroke-linejoin="round"/>
        <text x="32" y="24" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="11" font-weight="700" fill="#18623D">${topLabel}</text>
      </svg>
      <div>
        <strong>Folds Cleanly into a Cube!</strong>
        <div style="font-size:0.78rem;color:var(--ink-secondary);">Gold = Base · Teal = 4 Walls · Green = Top Lid</div>
      </div>
    </div>
  `;
}

export function renderWorkedExample(boxEl, round) {
  if (round.kind === 'tile-fit') {
    boxEl.innerHTML = `
      <div class="worked-ex-head">Step-by-Step Tiling Strategy</div>
      <ol class="worked-ex-steps">
        <li><strong>Anchor the biggest piece:</strong> Drop the largest or L-shaped piece into a tight corner first.</li>
        <li><strong>Match the leftover hole:</strong> Look at the exact empty silhouette left behind and rotate the next piece to fit!</li>
      </ol>
    `;
    return;
  }
  const foldInfo = foldNet3D(round.cells);
  boxEl.innerHTML = `
    <div class="worked-ex-head">3D Mental-Folding Walkthrough</div>
    <ol class="worked-ex-steps">
      <li><strong>Step 1 · Pin the Base (★):</strong> Imagine the Gold square staying flat on the table.</li>
      <li><strong>Step 2 · Fold the 4 Walls Up:</strong> Every square sharing an edge with ★ swings straight up 90°.</li>
      <li><strong>Step 3 · Close the Lid:</strong> ${
        foldInfo.valid
          ? 'The remaining square folds flat across the top—directly opposite the Base!'
          : 'Watch for two flaps trying to occupy the exact same wall—that causes a collision!'
      }</li>
    </ol>
  `;
}

export function renderRound(container, round, callbacks) {
  if (round.kind === 'tile-fit') {
    renderTileFitRound(container, round, callbacks);
    return;
  }

  let solved = false;
  let hadMistake = false;
  let foldTimers = [];

  callbacks.registerCleanup?.(() => {
    foldTimers.forEach(clearTimeout);
    foldTimers = [];
  });

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '20px';
  wrap.style.width = '100%';

  const card = document.createElement('div');
  card.className = 'word-stage-card';
  card.innerHTML = `
    <div id="net-svg-slot">${renderCubeNetSvg(round.cells, round.faceLabels || null)}</div>
    <div id="net-fold-caption" class="net-fold-caption" hidden></div>
    <div id="net-fold-slot"></div>
  `;
  wrap.appendChild(card);

  function playAnimatedFoldSequence(faceLabels, highlightLabel, isValid, topLabel) {
    const slot = card.querySelector('#net-svg-slot');
    const cap = card.querySelector('#net-fold-caption');
    const badgeSlot = card.querySelector('#net-fold-slot');
    const steps = [
      { step: 1, text: '1/3 · Pin the Gold BASE flat…' },
      { step: 2, text: '2/3 · Fold the Teal WALLS up 90°…' },
      {
        step: 3,
        text: isValid ? '3/3 · Green TOP LID closes cleanly!' : '3/3 · Two flaps collide on the same spot!',
      },
    ];
    if (cap) cap.hidden = false;
    steps.forEach((st, idx) => {
      const tid = setTimeout(() => {
        if (slot) slot.innerHTML = renderCubeNetSvg(round.cells, faceLabels, highlightLabel, true, st.step);
        if (cap) cap.textContent = st.text;
        if (st.step === 3 && badgeSlot) {
          badgeSlot.innerHTML = renderFoldedResultBadge(isValid, topLabel);
        }
      }, idx * 290);
      foldTimers.push(tid);
    });
  }

  const grid = document.createElement('div');
  grid.className = round.kind === 'cube-net-valid' ? 'choice-grid' : 'choice-grid cols-4';

  if (round.kind === 'cube-net-valid') {
    const opts = [
      { key: true, label: '✓ Yes — Makes a Cube' },
      { key: false, label: '✕ No — Faces Collide' },
    ];
    opts.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        if (solved) return;
        if (opt.key === round.isValid) {
          solved = true;
          btn.classList.add('is-correct');
          playAnimatedFoldSequence(null, null, round.isValid, 'TOP');
          callbacks.onCorrect(
            !hadMistake,
            round.isValid
              ? 'Clean fold — all 6 cube faces!'
              : 'Good eye — two flaps collide!',
            {
              subtype: 'cube-net-valid',
              teachBack: 'Cut a 6-square shape from paper and test if it folds into a cube!',
            }
          );
        } else {
          hadMistake = true;
          btn.classList.add('is-wrong');
          btn.disabled = true;
          // Pin Step 1 (Gold BASE) only so learner visualizes folding walls up 90°; force fresh follow-up net!
          const slot = card.querySelector('#net-svg-slot');
          if (slot) slot.innerHTML = renderCubeNetSvg(round.cells, null, null, true, 1);
          callbacks.onRetry(
            'Hold ★ flat and fold each side up 90° — do all 4 walls and the lid fit?',
            { forceFollowUp: true }
          );
        }
      });
      grid.appendChild(btn);
    });
  } else {
    const [starR, starC] = round.cells[0];
    round.options.forEach((letter) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.textContent = `Face ${letter}`;
      btn.addEventListener('click', () => {
        if (solved) return;
        if (letter === round.answer) {
          solved = true;
          btn.classList.add('is-correct');
          playAnimatedFoldSequence(round.faceLabels, letter, true, letter);
          callbacks.onCorrect(
            !hadMistake,
            `Face ${letter} lands on top, opposite ★!`,
            {
              subtype: 'cube-net-opposite',
              teachBack: 'Draw a 6-square cube net and ask someone which face lands on top!',
            }
          );
        } else {
          hadMistake = true;
          btn.classList.add('is-wrong');
          btn.disabled = true;
          const pickedIdx = round.faceLabels ? round.faceLabels.indexOf(letter) : -1;
          const pickedCoord = pickedIdx >= 0 ? round.cells[pickedIdx] : null;
          const touchesStar =
            pickedCoord && Math.abs(pickedCoord[0] - starR) + Math.abs(pickedCoord[1] - starC) === 1;
          const hint = touchesStar
            ? `Face ${letter} touches ★ — it folds up into a side wall, not the lid!`
            : `Face ${letter} becomes a side wall — trace which square folds across the top!`;
          callbacks.onRetry(hint);
        }
      });
      grid.appendChild(btn);
    });
  }

  wrap.appendChild(grid);
  container.appendChild(wrap);
}

function buildGhostPieceEl(piece, cellSize, gap) {
  const n = piece.baseCells;
  const maxR = Math.max(...n.map(([r]) => r));
  const maxC = Math.max(...n.map(([, c]) => c));
  const rows = maxR + 1;
  const cols = maxC + 1;
  const pitch = cellSize + gap;
  const width = cols * pitch - gap;
  const height = rows * pitch - gap;
  const coordSet = new Set(n.map(([r, c]) => `${r},${c}`));

  const ghost = document.createElement('div');
  ghost.className = 'comp-drag-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.setProperty('--piece-fill', piece.color.fill);
  ghost.style.setProperty('--piece-light', piece.color.light || piece.color.fill);
  ghost.style.setProperty('--piece-stroke', piece.color.stroke);
  ghost.style.setProperty('--piece-shadow', piece.color.shadow || piece.color.stroke);

  const rotator = document.createElement('div');
  rotator.className = 'comp-ghost-rotator';
  rotator.style.width = `${width}px`;
  rotator.style.height = `${height}px`;
  rotator.style.transform = `rotate(${piece.rotSteps * 90}deg)`;

  for (const [r, c] of n) {
    const blk = document.createElement('div');
    const cls = ['comp-ghost-block'];
    if (coordSet.has(`${r - 1},${c}`)) cls.push('same-n');
    if (coordSet.has(`${r + 1},${c}`)) cls.push('same-s');
    if (coordSet.has(`${r},${c - 1}`)) cls.push('same-w');
    if (coordSet.has(`${r},${c + 1}`)) cls.push('same-e');
    blk.className = cls.join(' ');
    blk.style.left = `${c * pitch}px`;
    blk.style.top = `${r * pitch}px`;
    blk.style.width = `${cellSize}px`;
    blk.style.height = `${cellSize}px`;
    rotator.appendChild(blk);
  }

  ghost.appendChild(rotator);
  return { ghost, rotator };
}

function renderTileFitRound(container, round, callbacks) {
  const targetSet = new Set(round.targetCells.map(([r, c]) => `${r},${c}`));
  const piecesState = round.pieces.map((p) => {
    const base = normP(p.cells);
    return {
      ...p,
      baseCells: base,
      curCells: base.map(([r, c]) => [r, c]),
      rotSteps: 0,
      placedAt: null, // array of [r, c] on board when placed
    };
  });

  let selectedId = piecesState[0].id;
  let hoverAnchor = null;
  let hoverPlacedPieceId = null;
  let solved = false;
  let hadMistake = false;
  let suppressClickUntil = 0;
  let activeDrag = null;
  let snapAnimTimer = null;
  let bumpTimer = null;

  const cellBtnMap = new Map();
  const pieceSlotMap = new Map(); // id -> { btn, rotator }

  function computeCurCells(piece) {
    const turns = ((piece.rotSteps % 4) + 4) % 4;
    let out = piece.baseCells.map(([r, c]) => [r, c]);
    for (let t = 0; t < turns; t++) out = rotP90(out);
    piece.curCells = out;
  }

  function ownerAt(r, c, ignorePieceId = null) {
    return piecesState.find(
      (p) =>
        p.id !== ignorePieceId &&
        p.placedAt &&
        p.placedAt.some(([pr, pc]) => pr === r && pc === c)
    );
  }

  function getPieceBounds(cells) {
    const maxR = Math.max(...cells.map(([r]) => r));
    const maxC = Math.max(...cells.map(([, c]) => c));
    return { rows: maxR + 1, cols: maxC + 1 };
  }

  function findTapPlacement(anchorR, anchorC) {
    const piece = piecesState.find((p) => p.id === selectedId);
    if (!piece || piece.placedAt) return null;
    const { rows, cols } = getPieceBounds(piece.curCells);
    const midR = (rows - 1) / 2;
    const midC = (cols - 1) / 2;

    // Prioritize aligning cells closest to the piece's visual center to the tapped socket
    const sortedRefs = [...piece.curCells].sort(
      (a, b) =>
        Math.hypot(a[0] - midR, a[1] - midC) - Math.hypot(b[0] - midR, b[1] - midC)
    );
    for (const [refR, refC] of sortedRefs) {
      const mapped = piece.curCells.map(([pr, pc]) => [anchorR + pr - refR, anchorC + pc - refC]);
      const valid = mapped.every(([r, c]) => targetSet.has(`${r},${c}`) && !ownerAt(r, c));
      if (valid) return { piece, cells: mapped, valid: true };
    }
    const [refR, refC] = sortedRefs[0];
    const fallback = piece.curCells
      .map(([pr, pc]) => [anchorR + pr - refR, anchorC + pc - refC])
      .filter(([r, c]) => targetSet.has(`${r},${c}`));
    return { piece, cells: fallback, valid: false };
  }

  function measureBoardMetrics() {
    const boardRect = boardEl.getBoundingClientRect();
    let refKey = null;
    let refRect = null;
    for (const [key, btn] of cellBtnMap.entries()) {
      refKey = key;
      refRect = btn.getBoundingClientRect();
      break;
    }
    if (!refKey || !refRect || refRect.width <= 0) {
      const cellSize = 54;
      const gap = 4;
      const pitch = cellSize + gap;
      return {
        boardRect,
        originX: boardRect.left + 12,
        originY: boardRect.top + 12,
        cellSize,
        gap,
        pitch,
      };
    }
    const [refR, refC] = refKey.split(',').map(Number);
    const cellSize = refRect.width;
    let pitch = 0;

    for (const [key, btn] of cellBtnMap.entries()) {
      const [r, c] = key.split(',').map(Number);
      if (r === refR && c !== refC) {
        const other = btn.getBoundingClientRect();
        pitch = Math.abs(other.left - refRect.left) / Math.abs(c - refC);
        break;
      }
      if (c === refC && r !== refR) {
        const other = btn.getBoundingClientRect();
        pitch = Math.abs(other.top - refRect.top) / Math.abs(r - refR);
        break;
      }
    }
    if (!pitch || pitch < cellSize) {
      const gapStyle =
        typeof window.getComputedStyle === 'function'
          ? parseFloat(window.getComputedStyle(boardEl).columnGap) || 4
          : 4;
      pitch = cellSize + gapStyle;
    }
    const gap = Math.max(0, pitch - cellSize);
    const originX = refRect.left - refC * pitch;
    const originY = refRect.top - refR * pitch;
    return { boardRect, originX, originY, cellSize, gap, pitch };
  }

  function findDragSnap(piece, ghostCenterX, ghostCenterY, metrics, ignorePieceId) {
    const { boardRect, originX, originY, pitch } = metrics;
    const { rows: pRows, cols: pCols } = getPieceBounds(piece.curCells);
    const pad = pitch * 0.7;
    const overBoard =
      ghostCenterX >= boardRect.left - pad &&
      ghostCenterX <= boardRect.right + pad &&
      ghostCenterY >= boardRect.top - pad &&
      ghostCenterY <= boardRect.bottom + pad;

    if (!overBoard) {
      return { overBoard: false, valid: false, cells: [] };
    }

    const floatC0 = (ghostCenterX - originX) / pitch - pCols / 2;
    const floatR0 = (ghostCenterY - originY) / pitch - pRows / 2;
    const baseR0 = Math.round(floatR0);
    const baseC0 = Math.round(floatC0);

    const candidates = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r0 = baseR0 + dr;
        const c0 = baseC0 + dc;
        const dist = Math.hypot(r0 - floatR0, c0 - floatC0);
        if (dist <= 0.92) {
          candidates.push({ r0, c0, dist });
        }
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);

    for (const cand of candidates) {
      const mapped = piece.curCells.map(([pr, pc]) => [cand.r0 + pr, cand.c0 + pc]);
      const valid = mapped.every(
        ([r, c]) => targetSet.has(`${r},${c}`) && !ownerAt(r, c, ignorePieceId)
      );
      if (valid) {
        return { overBoard: true, valid: true, cells: mapped };
      }
    }

    const mappedBase = piece.curCells
      .map(([pr, pc]) => [baseR0 + pr, baseC0 + pc])
      .filter(([r, c]) => targetSet.has(`${r},${c}`));
    return { overBoard: true, valid: false, cells: mappedBase };
  }

  // Build persistent DOM once (zero innerHTML teardown on rotate / select / place)
  const wrap = document.createElement('div');
  wrap.className = 'comp-wrap';

  const boardFrame = document.createElement('div');
  boardFrame.className = 'comp-board-frame';

  const boardEl = document.createElement('div');
  boardEl.className = 'composer-board';
  boardEl.id = 'comp-board';
  boardEl.style.gridTemplateColumns = `repeat(${round.boardCols}, var(--comp-cell-size, 56px))`;
  boardFrame.appendChild(boardEl);

  const trayWrap = document.createElement('div');
  trayWrap.className = 'comp-tray-wrap';

  const trayHint = document.createElement('div');
  trayHint.className = 'comp-tray-hint';
  trayHint.textContent = round.allowRotate
    ? 'Drag to fit · Tap selected piece to spin'
    : 'Drag or tap pieces into the outline';

  const trayEl = document.createElement('div');
  trayEl.className = 'composer-tray';
  trayEl.id = 'comp-tray';

  trayWrap.appendChild(trayHint);
  trayWrap.appendChild(trayEl);

  const controls = document.createElement('div');
  controls.className = 'rotate-controls comp-controls';

  let rotBtn = null;
  if (round.allowRotate) {
    rotBtn = document.createElement('button');
    rotBtn.type = 'button';
    rotBtn.className = 'btn btn-secondary comp-rot-btn';
    rotBtn.id = 'btn-comp-rot';
    rotBtn.textContent = '↻ Rotate';
    rotBtn.title = 'Rotate selected piece 90° clockwise (R)';
    controls.appendChild(rotBtn);
  }

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-secondary';
  resetBtn.id = 'btn-comp-reset';
  resetBtn.textContent = 'Reset';
  controls.appendChild(resetBtn);

  wrap.appendChild(boardFrame);
  wrap.appendChild(trayWrap);
  wrap.appendChild(controls);
  container.appendChild(wrap);

  function clearGhostPreview() {
    cellBtnMap.forEach((btn) => {
      btn.classList.remove('ghost-valid', 'ghost-invalid');
      btn.style.removeProperty('--ghost-fill');
      btn.style.removeProperty('--ghost-stroke');
    });
  }

  function applyPreview(piece, cells, valid) {
    clearGhostPreview();
    if (solved || !piece || !cells || cells.length === 0) return;
    for (const [r, c] of cells) {
      const btn = cellBtnMap.get(`${r},${c}`);
      if (!btn) continue;
      if (valid) {
        btn.classList.add('ghost-valid');
        btn.style.setProperty('--ghost-fill', piece.color.fill);
        btn.style.setProperty('--ghost-stroke', piece.color.stroke);
      } else {
        btn.classList.add('ghost-invalid');
      }
    }
  }

  function paintHoverPreview() {
    if (activeDrag && activeDrag.dragging) return;
    clearGhostPreview();
    if (solved || !hoverAnchor || selectedId === null) return;
    const res = findTapPlacement(hoverAnchor[0], hoverAnchor[1]);
    if (!res) return;
    applyPreview(res.piece, res.cells, res.valid);
  }

  function triggerBumpCells(cells) {
    if (bumpTimer) {
      clearTimeout(bumpTimer);
      bumpTimer = null;
    }
    cellBtnMap.forEach((btn) => btn.classList.remove('is-bump'));
    if (!cells || cells.length === 0) return;
    for (const [r, c] of cells) {
      const btn = cellBtnMap.get(`${r},${c}`);
      if (btn) {
        void btn.offsetWidth;
        btn.classList.add('is-bump');
      }
    }
    bumpTimer = setTimeout(() => {
      bumpTimer = null;
      cellBtnMap.forEach((btn) => btn.classList.remove('is-bump'));
    }, 280);
  }

  function triggerSnapPop(pieceId) {
    if (snapAnimTimer) {
      clearTimeout(snapAnimTimer);
      snapAnimTimer = null;
    }
    cellBtnMap.forEach((btn) => btn.classList.remove('is-just-placed'));
    const piece = piecesState.find((p) => p.id === pieceId);
    if (!piece || !piece.placedAt) return;
    for (const [r, c] of piece.placedAt) {
      const btn = cellBtnMap.get(`${r},${c}`);
      if (btn) {
        void btn.offsetWidth;
        btn.classList.add('is-just-placed');
      }
    }
    snapAnimTimer = setTimeout(() => {
      snapAnimTimer = null;
      cellBtnMap.forEach((btn) => btn.classList.remove('is-just-placed'));
    }, 240);
  }

  function syncBoard() {
    const draggingId = activeDrag && activeDrag.dragging ? activeDrag.piece.id : null;
    const ownerGrid = new Map();
    for (const p of piecesState) {
      if (!p.placedAt) continue;
      for (const [r, c] of p.placedAt) {
        ownerGrid.set(`${r},${c}`, p);
      }
    }

    for (const [key, btn] of cellBtnMap.entries()) {
      const [r, c] = key.split(',').map(Number);
      const owner = ownerGrid.get(key) || null;
      const isFilled = Boolean(owner);

      btn.classList.toggle('filled', isFilled);
      btn.classList.toggle('is-drag-origin', Boolean(owner && owner.id === draggingId));
      btn.classList.toggle(
        'is-piece-hover',
        Boolean(owner && !solved && draggingId === null && owner.id === hoverPlacedPieceId)
      );

      if (owner) {
        btn.classList.toggle('same-n', ownerGrid.get(`${r - 1},${c}`) === owner);
        btn.classList.toggle('same-s', ownerGrid.get(`${r + 1},${c}`) === owner);
        btn.classList.toggle('same-w', ownerGrid.get(`${r},${c - 1}`) === owner);
        btn.classList.toggle('same-e', ownerGrid.get(`${r},${c + 1}`) === owner);
        btn.style.setProperty('--piece-fill', owner.color.fill);
        btn.style.setProperty('--piece-light', owner.color.light || owner.color.fill);
        btn.style.setProperty('--piece-stroke', owner.color.stroke);
        btn.style.setProperty('--piece-shadow', owner.color.shadow || owner.color.stroke);
        btn.title = 'Drag to move, or tap to lift back to tray';
        btn.setAttribute('aria-label', `Board row ${r + 1}, col ${c + 1}, filled`);
      } else {
        btn.classList.remove('same-n', 'same-s', 'same-w', 'same-e');
        btn.style.removeProperty('--piece-fill');
        btn.style.removeProperty('--piece-light');
        btn.style.removeProperty('--piece-stroke');
        btn.style.removeProperty('--piece-shadow');
        btn.title = '';
        btn.setAttribute('aria-label', `Board row ${r + 1}, col ${c + 1}, empty`);
      }
    }
  }

  function syncTray() {
    const filledCount = piecesState.reduce((sum, p) => sum + (p.placedAt ? p.placedAt.length : 0), 0);
    const draggingTrayId =
      activeDrag && activeDrag.dragging && !activeDrag.fromBoard ? activeDrag.piece.id : null;

    piecesState.forEach((p, idx) => {
      const slot = pieceSlotMap.get(p.id);
      if (!slot) return;
      const isPlaced = Boolean(p.placedAt);
      const isSelected = selectedId === p.id && !isPlaced && !solved;
      slot.btn.classList.toggle('selected', isSelected);
      slot.btn.classList.toggle('used', isPlaced);
      slot.btn.classList.toggle('is-drag-source', draggingTrayId === p.id);
      slot.btn.classList.toggle('can-spin', Boolean(round.allowRotate && isSelected));
      slot.btn.disabled = isPlaced || solved;
      slot.btn.setAttribute('aria-pressed', String(isSelected));
      slot.btn.setAttribute(
        'aria-label',
        isPlaced
          ? `Piece ${idx + 1}, placed on board`
          : isSelected && round.allowRotate
            ? `Piece ${idx + 1}, selected. Tap again to rotate or drag to board`
            : `Piece ${idx + 1}, drag or tap to select`
      );
      slot.btn.title = isPlaced
        ? 'Placed on board'
        : isSelected && round.allowRotate
          ? 'Tap again to spin 90°, or drag to board'
          : 'Drag to board, or tap to select';
      slot.rotator.style.transform = `rotate(${p.rotSteps * 90}deg)`;
    });

    if (rotBtn) {
      rotBtn.disabled = solved || selectedId === null;
    }
    const canReset = !solved && filledCount > 0;
    if (!canReset && resetConfirm.isArmed()) resetConfirm.disarm();
    resetBtn.disabled = !canReset;
    resetConfirm.syncButton(resetBtn, 'Reset', 'Sure? Reset');
  }

  const resetConfirm = createResetConfirm({
    registerCleanup: callbacks.registerCleanup,
    onChange: () => syncTray(),
  });

  function syncAll() {
    syncBoard();
    syncTray();
    paintHoverPreview();
  }

  function checkSolved() {
    const nowFilled = piecesState.reduce((sum, p) => sum + (p.placedAt ? p.placedAt.length : 0), 0);
    if (nowFilled === round.targetCells.length) {
      solved = true;
      resetConfirm.disarm();
      selectedId = null;
      hoverAnchor = null;
      hoverPlacedPieceId = null;
      clearGhostPreview();
      syncAll();
      for (const [r, c] of round.targetCells) {
        const cellBtn = cellBtnMap.get(`${r},${c}`);
        if (cellBtn) cellBtn.style.setProperty('--win-delay', `${(r + c) * 55}ms`);
      }
      callbacks.onCorrect(!hadMistake, 'Perfect fit!');
      return true;
    }
    return false;
  }

  function commitPlacement(piece, cells) {
    resetConfirm.disarm();
    piece.placedAt = cells;
    const nextFree = piecesState.find((p) => !p.placedAt);
    selectedId = nextFree ? nextFree.id : null;
    hoverAnchor = null;
    hoverPlacedPieceId = null;
    callbacks.clearFeedback?.();
    callbacks.playClick();
    clearGhostPreview();
    syncBoard();
    syncTray();
    triggerSnapPop(piece.id);
    checkSolved();
  }

  function rotatePiece(piece, delta = 1) {
    if (solved || !round.allowRotate || !piece) return;
    if (piece.placedAt && !(activeDrag && activeDrag.dragging && activeDrag.piece === piece)) return;
    resetConfirm.disarm();
    callbacks.playClick();
    callbacks.clearFeedback?.();
    piece.rotSteps += delta;
    computeCurCells(piece);

    const slot = pieceSlotMap.get(piece.id);
    if (slot) {
      slot.rotator.style.transform = `rotate(${piece.rotSteps * 90}deg)`;
    }
    if (activeDrag && activeDrag.dragging && activeDrag.piece === piece) {
      if (activeDrag.ghostRotator) {
        activeDrag.ghostRotator.style.transform = `rotate(${piece.rotSteps * 90}deg)`;
      }
      activeDrag.refreshSnap();
    } else {
      paintHoverPreview();
    }
  }

  function rotateSelected(delta = 1) {
    if (solved || !round.allowRotate) return;
    if (activeDrag && activeDrag.dragging) {
      rotatePiece(activeDrag.piece, delta);
      return;
    }
    if (selectedId === null) return;
    const piece = piecesState.find((p) => p.id === selectedId);
    if (!piece || piece.placedAt) return;
    rotatePiece(piece, delta);
  }

  function startPieceDrag(e, piece, { fromBoard = false } = {}) {
    if (solved) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activeDrag) activeDrag.cleanup();

    const pointerId = e.pointerId;
    const isTouch = e.pointerType === 'touch';
    const startX = e.clientX;
    const startY = e.clientY;
    const prevPlacedAt = fromBoard && piece.placedAt ? piece.placedAt.map(([r, c]) => [r, c]) : null;
    const prevRotSteps = piece.rotSteps;

    let dragging = false;
    let ghost = null;
    let ghostRotator = null;
    let metrics = null;
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    let lastClientX = startX;
    let lastClientY = startY;
    let lastSnap = { overBoard: false, valid: false, cells: [] };

    const getGhostCenter = (clientX, clientY) => {
      if (isTouch && metrics) {
        const { rows: curRows } = getPieceBounds(piece.curCells);
        const touchLift = Math.max(46, (curRows * metrics.pitch) / 2 + 18);
        return [clientX, clientY - touchLift];
      }
      return [clientX + grabOffsetX, clientY + grabOffsetY];
    };

    const positionGhost = (clientX, clientY) => {
      if (!ghost) return;
      const [gx, gy] = getGhostCenter(clientX, clientY);
      ghost.style.left = `${gx}px`;
      ghost.style.top = `${gy}px`;
    };

    const refreshSnap = () => {
      if (!dragging || !metrics) return;
      const [gx, gy] = getGhostCenter(lastClientX, lastClientY);
      lastSnap = findDragSnap(piece, gx, gy, metrics, fromBoard ? piece.id : null);
      if (lastSnap.overBoard) {
        applyPreview(piece, lastSnap.cells, lastSnap.valid);
      } else {
        clearGhostPreview();
      }
      if (ghost) {
        ghost.classList.toggle('is-off-board', !lastSnap.overBoard);
        ghost.classList.toggle('is-snappable', lastSnap.overBoard && lastSnap.valid);
        ghost.classList.toggle('is-blocked', lastSnap.overBoard && !lastSnap.valid);
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('contextmenu', onContextMenu);
      if (ghost) {
        ghost.remove();
        ghost = null;
        ghostRotator = null;
      }
      clearGhostPreview();
      if (activeDrag === dragHandle) activeDrag = null;
    };

    const cancelDrag = () => {
      const wasDragging = dragging;
      cleanup();
      if (wasDragging) {
        suppressClickUntil = Date.now() + 320;
        if (fromBoard && prevPlacedAt) {
          piece.rotSteps = prevRotSteps;
          computeCurCells(piece);
          piece.placedAt = prevPlacedAt;
        }
        syncAll();
      }
    };

    const onContextMenu = (ev) => {
      if (!dragging || !round.allowRotate) return;
      ev.preventDefault();
      rotatePiece(piece, 1);
    };

    const onMove = (ev) => {
      if (ev.pointerId !== pointerId) return;
      lastClientX = ev.clientX;
      lastClientY = ev.clientY;
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);

      if (!dragging && dist > 7) {
        dragging = true;
        dragHandle.dragging = true;
        hoverAnchor = null;
        hoverPlacedPieceId = null;
        if (!fromBoard) {
          selectedId = piece.id;
        }

        metrics = measureBoardMetrics();
        if (fromBoard && prevPlacedAt && !isTouch) {
          const minR = Math.min(...prevPlacedAt.map(([r]) => r));
          const maxR = Math.max(...prevPlacedAt.map(([r]) => r));
          const minC = Math.min(...prevPlacedAt.map(([, c]) => c));
          const maxC = Math.max(...prevPlacedAt.map(([, c]) => c));
          const centerX =
            metrics.originX + ((minC + maxC + 1) / 2) * metrics.pitch - metrics.gap / 2;
          const centerY =
            metrics.originY + ((minR + maxR + 1) / 2) * metrics.pitch - metrics.gap / 2;
          grabOffsetX = centerX - startX;
          grabOffsetY = centerY - startY;
        } else {
          grabOffsetX = 0;
          grabOffsetY = 0;
        }

        const built = buildGhostPieceEl(piece, metrics.cellSize, metrics.gap);
        ghost = built.ghost;
        ghostRotator = built.rotator;
        dragHandle.ghostRotator = ghostRotator;
        document.body.appendChild(ghost);
        syncBoard();
        syncTray();
      }

      if (dragging) {
        positionGhost(ev.clientX, ev.clientY);
        refreshSnap();
      }
    };

    const onUp = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const wasDragging = dragging;
      const snap = lastSnap;
      cleanup();

      if (!wasDragging) return;
      suppressClickUntil = Date.now() + 320;

      if (snap.overBoard && snap.valid) {
        commitPlacement(piece, snap.cells);
      } else if (!snap.overBoard) {
        if (fromBoard) {
          piece.placedAt = null;
          selectedId = piece.id;
          callbacks.playClick();
          callbacks.clearFeedback?.();
        }
        syncAll();
      } else {
        // Dropped over board at an invalid spot: gentle bounce-back without jarring lock
        hadMistake = true;
        if (fromBoard && prevPlacedAt) {
          piece.rotSteps = prevRotSteps;
          computeCurCells(piece);
          piece.placedAt = prevPlacedAt;
        }
        syncAll();
        triggerBumpCells(snap.cells);
        callbacks.onRetry(
          round.allowRotate
            ? 'Doesn’t fit there — try spinning or another spot!'
            : 'Doesn’t fit there — try another corner!',
          { skipCooldown: true }
        );
      }
    };

    const onCancel = (ev) => {
      if (ev.pointerId !== pointerId) return;
      cancelDrag();
    };

    const dragHandle = {
      piece,
      fromBoard,
      dragging: false,
      ghostRotator: null,
      refreshSnap,
      cleanup,
      cancelDrag,
    };

    activeDrag = dragHandle;
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('contextmenu', onContextMenu);
  }

  // Populate persistent board cells
  boardEl.addEventListener('pointerleave', () => {
    hoverAnchor = null;
    if (hoverPlacedPieceId !== null) {
      hoverPlacedPieceId = null;
      syncBoard();
    }
    paintHoverPreview();
  });

  for (let r = 0; r < round.boardRows; r++) {
    for (let c = 0; c < round.boardCols; c++) {
      const key = `${r},${c}`;
      if (!targetSet.has(key)) {
        const voidCell = document.createElement('div');
        voidCell.className = 'comp-cell void';
        voidCell.setAttribute('aria-hidden', 'true');
        boardEl.appendChild(voidCell);
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'comp-cell socket';
      btn.dataset.r = String(r);
      btn.dataset.c = String(c);
      btn.setAttribute('aria-label', `Board row ${r + 1}, col ${c + 1}, empty`);
      cellBtnMap.set(key, btn);

      btn.addEventListener('pointerenter', (ev) => {
        if (ev.pointerType === 'touch' || solved || (activeDrag && activeDrag.dragging)) return;
        const owner = ownerAt(r, c);
        if (owner) {
          hoverAnchor = null;
          clearGhostPreview();
          if (hoverPlacedPieceId !== owner.id) {
            hoverPlacedPieceId = owner.id;
            syncBoard();
          }
          return;
        }
        if (hoverPlacedPieceId !== null) {
          hoverPlacedPieceId = null;
          syncBoard();
        }
        hoverAnchor = [r, c];
        paintHoverPreview();
      });

      btn.addEventListener('pointerdown', (ev) => {
        if (solved) return;
        const owner = ownerAt(r, c);
        if (owner) {
          startPieceDrag(ev, owner, { fromBoard: true });
        }
      });

      btn.addEventListener('click', () => {
        if (solved || Date.now() < suppressClickUntil) return;
        const owner = ownerAt(r, c);
        if (owner) {
          callbacks.playClick();
          callbacks.clearFeedback?.();
          owner.placedAt = null;
          selectedId = owner.id;
          hoverAnchor = null;
          hoverPlacedPieceId = null;
          syncAll();
          return;
        }
        if (selectedId === null) return;
        const res = findTapPlacement(r, c);
        if (res && res.valid) {
          commitPlacement(res.piece, res.cells);
        } else {
          hadMistake = true;
          triggerBumpCells(res && res.cells.length ? res.cells : [[r, c]]);
          callbacks.onRetry(
            round.allowRotate
              ? 'Doesn’t fit there — try spinning or another spot!'
              : 'Doesn’t fit there — try another corner!',
            { skipCooldown: true }
          );
        }
      });

      boardEl.appendChild(btn);
    }
  }

  // Populate persistent tray piece slots
  piecesState.forEach((p, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'comp-piece-btn';
    btn.dataset.pieceId = String(p.id);

    const rotator = document.createElement('span');
    rotator.className = 'comp-piece-rotator';
    rotator.innerHTML = renderMiniPieceSvg(p.baseCells, p.color);
    btn.appendChild(rotator);

    if (round.allowRotate) {
      const badge = document.createElement('span');
      badge.className = 'comp-rot-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = '↻';
      btn.appendChild(badge);
    }

    pieceSlotMap.set(p.id, { btn, rotator });

    btn.addEventListener('pointerdown', (ev) => {
      if (solved || p.placedAt) return;
      startPieceDrag(ev, p, { fromBoard: false });
    });

    btn.addEventListener('click', () => {
      if (solved || p.placedAt || Date.now() < suppressClickUntil) return;
      if (selectedId === p.id && round.allowRotate) {
        rotatePiece(p, 1);
      } else {
        callbacks.playClick();
        selectedId = p.id;
        syncTray();
        paintHoverPreview();
      }
    });

    btn.setAttribute('aria-label', `Piece ${idx + 1}`);
    trayEl.appendChild(btn);
  });

  if (rotBtn) {
    rotBtn.addEventListener('click', () => rotateSelected(1));
  }

  resetBtn.addEventListener('click', () => {
    if (solved || !piecesState.some((p) => p.placedAt !== null)) return;
    if (activeDrag) activeDrag.cleanup();
    callbacks.playClick();
    if (!resetConfirm.requestConfirm()) return;
    callbacks.clearFeedback?.();
    piecesState.forEach((p) => {
      p.placedAt = null;
    });
    selectedId = piecesState[0].id;
    hoverAnchor = null;
    hoverPlacedPieceId = null;
    syncAll();
  });

  // Keyboard shortcuts: R / Space / Arrows to rotate (even mid-drag!), 1–4 to pick piece, Escape to cancel drag
  const onKey = (e) => {
    if (solved || e.metaKey || e.ctrlKey || e.altKey || shouldIgnoreKeyEvent(e)) return;
    if (e.key === 'Escape' && activeDrag && activeDrag.dragging) {
      e.preventDefault();
      activeDrag.cancelDrag();
      return;
    }
    if (round.allowRotate) {
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rotateSelected(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowLeft') {
        e.preventDefault();
        rotateSelected(-1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        rotateSelected(1);
        return;
      }
      if (e.key === ' ') {
        const activeTag = document.activeElement && document.activeElement.tagName;
        if ((activeDrag && activeDrag.dragging) || activeTag !== 'BUTTON') {
          e.preventDefault();
          rotateSelected(1);
          return;
        }
      }
    }
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < piecesState.length && !(activeDrag && activeDrag.dragging)) {
      const target = piecesState[idx];
      if (target && !target.placedAt) {
        e.preventDefault();
        callbacks.playClick();
        selectedId = target.id;
        syncTray();
        paintHoverPreview();
      }
    }
  };
  window.addEventListener('keydown', onKey);

  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      window.removeEventListener('keydown', onKey);
      if (activeDrag) activeDrag.cleanup();
      if (snapAnimTimer) {
        clearTimeout(snapAnimTimer);
        snapAnimTimer = null;
      }
      if (bumpTimer) {
        clearTimeout(bumpTimer);
        bumpTimer = null;
      }
    });
  }

  syncAll();
}
