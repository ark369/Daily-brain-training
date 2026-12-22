/**
 * Shape Composer (Visualize Pillar — 2D Spatial Composition / Tangram Tiling & 3D Cube Net Folding)
 * Directly targets the highest-transfer spatial skills in K–6 research:
 * - Tiers 1–2 (Sprout & Explorer): Interactive Mosaic/Tangram Tile Fitting — constructively
 *   partitioned silhouettes so every board is 100% guaranteed solvable (with optional rotation on T2+).
 * - Tiers 3–4 (Challenger & Trailblazer): 3D Cube Net Folding (exact 3D rolling simulator covering
 *   all 11 mathematically valid cube nets + 8 classic invalid impostors + "Which face lands opposite ★?").
 */

import { randInt, pickOne, shuffle, shouldIgnoreKeyEvent } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs } from '../storage.js';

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
  { fill: '#2E9690', stroke: '#1B615D' }, // Teal
  { fill: '#E46B49', stroke: '#A84125' }, // Coral
  { fill: '#E9A825', stroke: '#A16E08' }, // Gold
  { fill: '#4A9964', stroke: '#2B683F' }, // Sage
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
      const sig = `fit:${boardRows}x${boardCols}:${trimmed.map(([r, c]) => `${r}${c}`).sort().join('-')}`;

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
  const subStage = skill?.subStage || 1;
  const isRescue = Boolean(skill?.isRescue);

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
      () => (subStage >= 2 ? makeCubeNetValidRound(4) : makeTileFitRound(4)),
    ],
  };

  const rounds = (blueprints[tier] || blueprints[4]).map((fn) => {
    let fallback = null;
    for (let a = 0; a < 22; a++) {
      const cand = fn();
      if (!sessionSigs.has(cand.signature)) {
        fallback = cand;
        if (!recentSigs.includes(cand.signature)) {
          sessionSigs.add(cand.signature);
          return cand;
        }
      }
    }
    const chosen = fallback || fn();
    sessionSigs.add(chosen.signature);
    return chosen;
  });

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 28);
  return rounds;
}

function renderMiniPieceSvg(cells, color, cellPx = 20) {
  const n = normP(cells);
  const maxR = Math.max(...n.map(([r]) => r));
  const maxC = Math.max(...n.map(([, c]) => c));
  const w = (maxC + 1) * cellPx + 4;
  const h = (maxR + 1) * cellPx + 4;
  const rects = n
    .map(
      ([r, c]) =>
        `<rect x="${c * cellPx + 2}" y="${r * cellPx + 2}" width="${cellPx - 2}" height="${cellPx - 2}" rx="4" fill="${color.fill}" stroke="${color.stroke}" stroke-width="1.8"/>`
    )
    .join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${rects}</svg>`;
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
              ? 'Yes! Every flap folds cleanly around to form all 6 faces of a cube.'
              : 'Good eye! Two squares overlap when folded, so it cannot close into a cube.',
            {
              subtype: 'cube-net-valid',
              teachBack: 'Cut a 6-square shape out of scrap paper and challenge someone to predict whether it folds into a cube!',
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
            'Hold the Gold BASE flat on the table and mentally fold each attached square up 90° — watch whether all 4 walls and the lid land in separate spots or if two flaps collide!',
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
            `Awesome 3D folding! Face ${letter} lands right on top, opposite the ★.`,
            {
              subtype: 'cube-net-opposite',
              teachBack: 'Draw a T-shaped 6-square cube net on paper and ask someone which face lands on top!',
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
            ? `Face ${letter} shares a fold edge with ★ — when ★ stays flat on the floor, Face ${letter} folds straight up into a side WALL, not the top lid!`
            : `Face ${letter} folds around to become one of the 4 side WALLS! Keep ★ flat on the table and trace which square folds flat across the very top.`;
          callbacks.onRetry(hint);
        }
      });
      grid.appendChild(btn);
    });
  }

  wrap.appendChild(grid);
  container.appendChild(wrap);
}

function renderTileFitRound(container, round, callbacks) {
  const targetSet = new Set(round.targetCells.map(([r, c]) => `${r},${c}`));
  const piecesState = round.pieces.map((p) => ({
    ...p,
    curCells: p.cells.map(([r, c]) => [r, c]),
    placedAt: null, // array of [r, c] on board when placed
  }));
  let selectedId = piecesState[0].id;
  let hoverAnchor = null;
  let solved = false;
  let hadMistake = false;

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '16px';
  wrap.style.width = '100%';
  container.appendChild(wrap);

  function ownerAt(r, c) {
    return piecesState.find(
      (p) => p.placedAt && p.placedAt.some(([pr, pc]) => pr === r && pc === c)
    );
  }

  function findPlacement(anchorR, anchorC) {
    const piece = piecesState.find((p) => p.id === selectedId);
    if (!piece || piece.placedAt) return null;
    // Try aligning ANY cell of the selected piece to the anchor square so placement feels super forgiving!
    for (const [refR, refC] of piece.curCells) {
      const mapped = piece.curCells.map(([pr, pc]) => [anchorR + pr - refR, anchorC + pc - refC]);
      const valid = mapped.every(([r, c]) => targetSet.has(`${r},${c}`) && !ownerAt(r, c));
      if (valid) return { piece, cells: mapped, valid: true };
    }
    const [r0, c0] = piece.curCells[0];
    const fallback = piece.curCells
      .map(([pr, pc]) => [anchorR + pr - r0, anchorC + pc - c0])
      .filter(([r, c]) => targetSet.has(`${r},${c}`) && !ownerAt(r, c));
    return { piece, cells: fallback, valid: false };
  }

  function tryPlaceAt(anchorR, anchorC) {
    const res = findPlacement(anchorR, anchorC);
    if (!res || !res.valid) return false;
    res.piece.placedAt = res.cells;
    const nextFree = piecesState.find((p) => !p.placedAt);
    selectedId = nextFree ? nextFree.id : null;
    hoverAnchor = null;
    return true;
  }

  function rotateSelected() {
    if (solved || selectedId === null) return;
    const piece = piecesState.find((p) => p.id === selectedId);
    if (!piece || piece.placedAt) return;
    callbacks.playClick();
    piece.curCells = rotP90(piece.curCells);
    render();
  }

  // Keyboard shortcut: press R to rotate selected piece!
  if (round.allowRotate && callbacks.registerCleanup) {
    const onKey = (e) => {
      if (solved || e.metaKey || e.ctrlKey || e.altKey || shouldIgnoreKeyEvent(e)) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rotateSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    callbacks.registerCleanup(() => window.removeEventListener('keydown', onKey));
  }

  const cellBtnMap = new Map();

  function paintGhostPreview() {
    cellBtnMap.forEach((btn) => {
      btn.classList.remove('ghost-valid', 'ghost-invalid');
      if (!btn.classList.contains('filled')) {
        btn.style.removeProperty('--ghost-fill');
        btn.style.removeProperty('--ghost-stroke');
      }
    });
    if (solved || !hoverAnchor || selectedId === null) return;
    const res = findPlacement(hoverAnchor[0], hoverAnchor[1]);
    if (!res) return;
    for (const [r, c] of res.cells) {
      const btn = cellBtnMap.get(`${r},${c}`);
      if (!btn || btn.classList.contains('filled')) continue;
      if (res.valid) {
        btn.classList.add('ghost-valid');
        btn.style.setProperty('--ghost-fill', res.piece.color.fill);
        btn.style.setProperty('--ghost-stroke', res.piece.color.stroke);
      } else {
        btn.classList.add('ghost-invalid');
      }
    }
  }

  function render() {
    const filledCount = piecesState.reduce((sum, p) => sum + (p.placedAt ? p.placedAt.length : 0), 0);

    const helperMsg =
      filledCount > 0 && !solved
        ? 'Tap a placed piece to lift it'
        : round.allowRotate && !solved
          ? 'Tap Rotate (or R) to turn'
          : '';

    wrap.innerHTML = `
      <div class="composer-board" style="grid-template-columns: repeat(${round.boardCols}, var(--comp-cell-size, 54px));" id="comp-board"></div>
      <div class="composer-tray" id="comp-tray"></div>
      ${helperMsg ? `<div style="font-size:0.8rem;color:var(--ink-muted);text-align:center;">${helperMsg}</div>` : ''}
      <div class="rotate-controls">
        ${
          round.allowRotate
            ? `<button type="button" class="btn btn-secondary" id="btn-comp-rot" ${selectedId === null || solved ? 'disabled' : ''}>↻ Rotate</button>`
            : ''
        }
        <button type="button" class="btn btn-secondary" id="btn-comp-reset" ${filledCount === 0 || solved ? 'disabled' : ''}>Reset</button>
      </div>
    `;

    cellBtnMap.clear();
    const boardEl = wrap.querySelector('#comp-board');
    boardEl.addEventListener('pointerleave', () => {
      hoverAnchor = null;
      paintGhostPreview();
    });

    for (let r = 0; r < round.boardRows; r++) {
      for (let c = 0; c < round.boardCols; c++) {
        const key = `${r},${c}`;
        if (!targetSet.has(key)) {
          const voidCell = document.createElement('div');
          voidCell.className = 'comp-cell void';
          boardEl.appendChild(voidCell);
          continue;
        }
        const owner = ownerAt(r, c);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `comp-cell socket ${owner ? 'filled' : ''}`;
        if (owner) {
          btn.style.background = owner.color.fill;
          btn.style.borderColor = owner.color.stroke;
          btn.title = 'Tap to lift this piece back to the tray';
        }
        btn.setAttribute('aria-label', `Board row ${r + 1}, col ${c + 1}`);
        cellBtnMap.set(key, btn);

        btn.addEventListener('pointerenter', (ev) => {
          if (ev.pointerType === 'touch' || solved || owner) return;
          hoverAnchor = [r, c];
          paintGhostPreview();
        });

        btn.addEventListener('click', () => {
          if (solved) return;
          if (owner) {
            callbacks.playClick();
            owner.placedAt = null;
            selectedId = owner.id;
            hoverAnchor = null;
            render();
            return;
          }
          if (selectedId === null) return;
          if (tryPlaceAt(r, c)) {
            callbacks.playClick();
            const nowFilled = piecesState.reduce((sum, p) => sum + (p.placedAt ? p.placedAt.length : 0), 0);
            if (nowFilled === round.targetCells.length) {
              solved = true;
              render();
              callbacks.onCorrect(!hadMistake, 'Perfect fit! Every square of the silhouette is completely tiled.');
            } else {
              render();
            }
          } else {
            hadMistake = true;
            callbacks.onRetry(
              round.allowRotate
                ? 'That piece does not quite fit there — try rotating it or tapping a different square!'
                : 'That piece does not fit there — try placing it in a different corner of the outline!'
            );
          }
        });
        boardEl.appendChild(btn);
      }
    }

    const trayEl = wrap.querySelector('#comp-tray');
    piecesState.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `comp-piece-btn ${selectedId === p.id ? 'selected' : ''} ${p.placedAt ? 'used' : ''}`;
      btn.innerHTML = renderMiniPieceSvg(p.curCells, p.color, 20);
      btn.title = p.placedAt ? 'Placed on board (tap board to pick up)' : 'Tap to select piece';
      btn.disabled = Boolean(p.placedAt) || solved;
      btn.addEventListener('click', () => {
        if (solved || p.placedAt) return;
        callbacks.playClick();
        selectedId = p.id;
        render();
      });
      trayEl.appendChild(btn);
    });

    const rotBtn = wrap.querySelector('#btn-comp-rot');
    if (rotBtn) {
      rotBtn.addEventListener('click', rotateSelected);
    }

    wrap.querySelector('#btn-comp-reset').addEventListener('click', () => {
      if (solved) return;
      callbacks.playClick();
      piecesState.forEach((p) => {
        p.placedAt = null;
      });
      selectedId = piecesState[0].id;
      hoverAnchor = null;
      render();
    });

    paintGhostPreview();
  }

  render();
}
