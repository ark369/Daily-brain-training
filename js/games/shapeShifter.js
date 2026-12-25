/**
 * Shape Shifter (Visualize Pillar — Symmetry Painting & Predict-First Mental Rotation)
 * - Mirror Painter: Vertical (all tiers), Horizontal (Tiers 2–4), and Diagonal (Tiers 3–4 / Stage 2+)!
 * - Mental Rotation:
 *     * Tier 1 (Sprout): Concrete live turn buttons (↺ / ↻) as hands-on spatial scaffolding.
 *     * Tiers 2–4 (Ages 7–11+): Predict-First Mental Rotation! Child rotates mentally first
 *       (1 Turn Right / 2 Turns / 1 Turn Left / Flipped Impostor), then watches the piece
 *       smoothly animate to visually verify!
 * - 12 mathematically verified connected, strictly chiral polyominoes (tetrominoes, pentominoes, hexominoes).
 */

import { randInt, pickOne, shuffle } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs, getRecentRecencyRank, getGameStage } from '../storage.js';

export const meta = {
  id: 'shape-shifter',
  title: 'Shape Shifter',
  pillar: 'visualize',
  pillarLabel: 'Visualize',
  shortDesc: 'Paint mirror shapes and spin blocks in your mind!',
  scienceNote: 'Predict-first mental rotation & multi-axis symmetry transfer directly to geometry (Hawes et al., 2022).',
  timed: false,
};

// 12 asymmetric polyominoes — every single one verified orthogonally connected and strictly chiral
// (its horizontal mirror NEVER equals any 90° rotation). Index 0 carries the gold landmark dot.
export const CHIRAL_SHAPES = [
  // Tetrominoes & Pentominoes (Tiers 1–4)
  { name: 'L-Block', minTier: 1, cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { name: 'Z-Step', minTier: 1, cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
  { name: 'P-Flag', minTier: 1, cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]] },
  { name: 'F-Tree', minTier: 1, cells: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]] },
  { name: 'N-Slide', minTier: 1, cells: [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1]] },
  { name: 'Y-Branch', minTier: 1, cells: [[0, 0], [1, 0], [1, 1], [2, 0], [3, 0]] },
  // Hexominoes (Tiers 2–4)
  { name: 'J-Spur', minTier: 2, cells: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [1, 1]] },
  { name: 'C-Hook', minTier: 2, cells: [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { name: 'P-Wing', minTier: 2, cells: [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [2, 0]] },
  { name: 'Z-Hook', minTier: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2], [3, 2]] },
  { name: 'F-Tall', minTier: 3, cells: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1], [3, 1]] },
  { name: 'T-Step', minTier: 3, cells: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1], [2, 2]] },
  // Heptominoes (Tier 4 stretch)
  { name: 'S-Crown', minTier: 4, cells: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2]] },
  { name: 'L-Wing', minTier: 4, cells: [[0, 0], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [3, 2]] },
];

export function normalizeCells(cells) {
  const minR = Math.min(...cells.map(([r]) => r));
  const minC = Math.min(...cells.map(([, c]) => c));
  return cells.map(([r, c]) => [r - minR, c - minC]);
}

export function rotateCells90CW(cells) {
  const norm = normalizeCells(cells);
  const maxR = Math.max(...norm.map(([r]) => r));
  return normalizeCells(norm.map(([r, c]) => [c, maxR - r]));
}

export function flipCellsHorizontal(cells) {
  const norm = normalizeCells(cells);
  const maxC = Math.max(...norm.map(([, c]) => c));
  return normalizeCells(norm.map(([r, c]) => [r, maxC - c]));
}

export function cellsSignature(cells) {
  return normalizeCells(cells)
    .map(([r, c]) => `${r},${c}`)
    .sort()
    .join('|');
}

function generateMirrorRound(tier, preferredAxis = null) {
  const axis =
    preferredAxis ||
    (tier === 1
      ? 'vertical'
      : tier === 2
        ? pickOne(['vertical', 'horizontal'])
        : tier === 3
          ? pickOne(['vertical', 'horizontal', 'diagonal'])
          : pickOne(['diagonal', 'anti-diagonal']));

  if (axis === 'diagonal' || axis === 'anti-diagonal') {
    const isAnti = axis === 'anti-diagonal';
    const size = tier >= 4 ? 5 : 4;
    const givenCoords = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if ((!isAnti && r < c) || (isAnti && r + c < size - 1)) {
          givenCoords.push([r, c]);
        }
      }
    }
    const targetCount = tier >= 4 ? randInt(5, 7) : randInt(3, 4);
    const chosen = shuffle(givenCoords).slice(0, targetCount);
    const grid = Array.from({ length: size }, () => Array(size).fill(0));
    chosen.forEach(([r, c]) => {
      grid[r][c] = 1;
    });
    const expectedLower = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (_, c) => {
        if (!isAnti) return r > c ? grid[c][r] : 0;
        return r + c > size - 1 ? grid[size - 1 - c][size - 1 - r] : 0;
      })
    );
    const sig = `mir:${axis}:${size}:${chosen.map(([r, c]) => `${r}${c}`).sort().join('-')}`;
    return {
      kind: 'mirror',
      axis,
      signature: sig,
      rows: size,
      cols: size,
      leftGrid: grid,
      expectedRight: expectedLower,
      prompt: 'Paint the diagonal reflection!',
      speakPrompt:
        'Tap the squares across the diagonal mirror line to paint the exact reflection of the teal pattern!',
      strategyTip: isAnti
        ? 'Count perpendicular steps from each teal square to the diagonal line, then go the EXACT same distance on the opposite side!'
        : 'Across a diagonal mirror, rows and columns trade places! A tile at Row 1, Column 3 reflects to Row 3, Column 1.',
    };
  }

  const rows = axis === 'horizontal' ? 3 : tier === 1 ? 3 : 4;
  const cols = axis === 'horizontal' ? (tier >= 3 ? 5 : 4) : tier === 1 ? 3 : tier === 2 ? 3 : 4;
  const targetCount = tier === 1 ? randInt(3, 4) : tier === 2 ? randInt(4, 6) : randInt(5, 7);

  const leftGrid = Array.from({ length: rows }, () => Array(cols).fill(0));
  const coords = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) coords.push([r, c]);
  }
  const chosen = shuffle(coords).slice(0, targetCount);
  chosen.forEach(([r, c]) => {
    leftGrid[r][c] = 1;
  });

  const expectedRight =
    axis === 'horizontal'
      ? Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, c) => leftGrid[rows - 1 - r][c])
        )
      : Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, c) => leftGrid[r][cols - 1 - c])
        );

  const sig = `mir:${axis}:${leftGrid.map((r) => r.join('')).join('/')}`;
  return {
    kind: 'mirror',
    axis,
    signature: sig,
    rows,
    cols,
    leftGrid,
    expectedRight,
    prompt:
      axis === 'horizontal'
        ? 'Paint the mirror below the line!'
        : 'Paint the mirror on the right!',
    speakPrompt:
      axis === 'horizontal'
        ? 'Tap squares in the bottom grid to reflect the teal pattern across the horizontal mirror line!'
        : 'Tap squares on the right side to paint the exact mirror reflection of the pattern on the left!',
    strategyTip:
      axis === 'horizontal'
        ? 'Tiles touching the horizontal mirror line stay right next to the mirror line! Check one column at a time.'
        : 'Tiles close to the dotted mirror line stay close to the mirror line! Check one row at a time from top to bottom.',
  };
}

function hasFourUniqueOrientations(cells) {
  const sigs = new Set();
  let cur = normalizeCells(cells);
  for (let t = 0; t < 4; t++) {
    sigs.add(cellsSignature(cur));
    cur = rotateCells90CW(cur);
  }
  return sigs.size === 4;
}

function getEligibleShapesForTier(tier, predictFirst) {
  const minCells = tier >= 4 ? 6 : tier === 3 ? 5 : 4;
  return CHIRAL_SHAPES.filter(
    (s) =>
      s.minTier <= tier &&
      s.cells.length >= minCells &&
      (!predictFirst || hasFourUniqueOrientations(s.cells))
  );
}

function generateRotateRound(tier, preferredShape = null) {
  const predictFirst = tier >= 2;
  const eligible = getEligibleShapesForTier(tier, predictFirst);
  const base =
    preferredShape && eligible.some((s) => s.name === preferredShape.name)
      ? preferredShape
      : pickOne(eligible);

  // Pick a random starting orientation for player's piece (0..3 CW turns from base)
  const canBeFlipped = tier >= 3;
  const isFlippedImpostor = canBeFlipped && Math.random() < 0.4;

  // Pick required CW turns (1 = 90° CW, 2 = 180°, 3 = 270° CW / 90° CCW)
  // For 2-orientation shapes (like Z-Step in Tier 1), only 1 or 3 changes orientation!
  const turnPool = hasFourUniqueOrientations(base.cells) ? [1, 2, 3] : [1, 3];
  const turnsNeededCW = pickOne(turnPool);
  const startBase = isFlippedImpostor ? flipCellsHorizontal(base.cells) : normalizeCells(base.cells);
  const startOffset = randInt(0, 3);
  let startCells = startBase;
  for (let t = 0; t < startOffset; t++) {
    startCells = rotateCells90CW(startCells);
  }

  let targetCells = normalizeCells(base.cells);
  const targetOffset = (startOffset + turnsNeededCW) % 4;
  for (let t = 0; t < targetOffset; t++) {
    targetCells = rotateCells90CW(targetCells);
  }

  const validTurnsCW = [];
  if (!isFlippedImpostor) {
    let cur = startCells;
    for (let t = 0; t < 4; t++) {
      if (t > 0 && cellsSignature(cur) === cellsSignature(targetCells)) validTurnsCW.push(t);
      cur = rotateCells90CW(cur);
    }
  }

  const canonicalStart = hasFourUniqueOrientations(base.cells) ? startOffset : startOffset % 2;
  const sig = `rot:${base.name}:${isFlippedImpostor ? 'flip' : turnsNeededCW}:${canonicalStart}`;

  return {
    kind: 'rotate',
    signature: sig,
    shapeName: base.name,
    predictFirst,
    canBeFlipped,
    isFlippedImpostor,
    turnsNeededCW: isFlippedImpostor ? null : turnsNeededCW,
    validTurnsCW,
    targetCells,
    targetSig: cellsSignature(targetCells),
    startCells,
    prompt: predictFirst
      ? canBeFlipped
        ? 'Which turn matches — or is it flipped?'
        : 'Which turn matches the target?'
      : 'Turn your piece to match!',
    speakPrompt: predictFirst
      ? 'Imagine turning your orange piece in your head! Which turn makes it match the teal target?'
      : 'Use the turn buttons to spin your shape until it points the exact same way as the target!',
    strategyTip:
      'Track the gold landmark dot! Watch which corner it starts in and imagine turning clockwise like a clock hand (90° = quarter turn).',
  };
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `shape-shifter:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const stage = skill?.isRescue ? 1 : (skill?.subStage || getGameStage(profile, meta.id));
  const sessionSigs = new Set();

  const eligibleShapes = shuffle(getEligibleShapesForTier(tier, tier >= 2));
  const rotShape0 = eligibleShapes[0];
  const rotShape1 = eligibleShapes[1 % eligibleShapes.length];
  const rotShape2 = eligibleShapes[2 % eligibleShapes.length];

  const mirrorAxis1 = tier >= 4 && !skill?.isRescue ? 'diagonal' : 'vertical';
  const mirrorAxis2 =
    tier === 1
      ? 'vertical'
      : tier === 2
        ? 'horizontal'
        : tier === 3
          ? stage >= 2
            ? 'diagonal'
            : pickOne(['horizontal', 'diagonal'])
          : 'anti-diagonal';

  const makers = [
    () => generateMirrorRound(tier, mirrorAxis1),
    () => generateRotateRound(tier, rotShape0),
    () => generateMirrorRound(tier, mirrorAxis2),
    () => generateRotateRound(tier, rotShape1),
    () => (tier >= 2 ? generateRotateRound(tier, rotShape2) : generateMirrorRound(tier, 'vertical')),
  ];

  const rounds = makers.map((fn) => {
    let bestFallback = null;
    let bestFallbackRank = Infinity;
    for (let a = 0; a < 24; a++) {
      const cand = fn();
      if (sessionSigs.has(cand.signature)) continue;
      const rank = getRecentRecencyRank(recentSigs, cand.signature);
      if (rank === -1) {
        sessionSigs.add(cand.signature);
        return cand;
      }
      if (rank < bestFallbackRank) {
        bestFallbackRank = rank;
        bestFallback = cand;
      }
    }
    const chosen = bestFallback || fn();
    sessionSigs.add(chosen.signature);
    return chosen;
  });

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 28);
  return rounds;
}

function renderPolyominoSvg(cells, colorFill = '#2E9690', strokeColor = '#1E6863', showLandmark = true) {
  const norm = normalizeCells(cells);
  const maxR = Math.max(...norm.map(([r]) => r));
  const maxC = Math.max(...norm.map(([, c]) => c));
  const span = Math.max(maxR + 1, maxC + 1);
  const cellSize = span >= 4 ? 24 : 28;
  const width = (maxC + 1) * cellSize;
  const height = (maxR + 1) * cellSize;
  const ox = (120 - width) / 2;
  const oy = (120 - height) / 2;

  const rects = norm.map(([r, c], idx) => {
    const x = ox + c * cellSize;
    const y = oy + r * cellSize;
    const dot =
      showLandmark && idx === 0
        ? `<circle cx="${x + cellSize / 2}" cy="${y + cellSize / 2}" r="4.6" fill="#F6C84C" stroke="#8C6208" stroke-width="1.4"/>`
        : '';
    return `
      <rect x="${x + 1.5}" y="${y + 1.5}" width="${cellSize - 3}" height="${cellSize - 3}" rx="5.5"
            fill="${colorFill}" stroke="${strokeColor}" stroke-width="2"/>
      ${dot}
    `;
  });

  return `<svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true">${rects.join('')}</svg>`;
}

export function renderRound(container, round, callbacks) {
  if (round.kind === 'mirror') {
    if (round.axis === 'diagonal' || round.axis === 'anti-diagonal') {
      renderDiagonalMirrorRound(container, round, callbacks);
    } else {
      renderMirrorRound(container, round, callbacks);
    }
  } else if (round.predictFirst) {
    renderPredictRotateRound(container, round, callbacks);
  } else {
    renderLiveRotateRound(container, round, callbacks);
  }
}

function playMirrorVerifyFlourish(stageEl, axisEls, pairs) {
  stageEl.classList.add('is-mirror-solved');
  axisEls.forEach((el) => {
    if (el) el.classList.add('is-verified');
  });

  const sorted = [...pairs].sort((a, b) => a.dist - b.dist);
  const stageRect = stageEl.getBoundingClientRect();
  const w = Math.max(1, Math.round(stageRect.width));
  const h = Math.max(1, Math.round(stageRect.height));

  const svgParts = [];
  for (const { givenEl, userEl, dist } of sorted) {
    const baseDelay = Math.max(0, dist - 1) * 105;
    const popDelay = baseDelay + 85;
    givenEl.style.setProperty('--wave-delay', `${popDelay}ms`);
    userEl.style.setProperty('--wave-delay', `${popDelay}ms`);
    givenEl.classList.add('is-mirror-verified');
    userEl.classList.add('is-mirror-verified');

    const gRect = givenEl.getBoundingClientRect();
    const uRect = userEl.getBoundingClientRect();
    const x1 = gRect.left + gRect.width / 2 - stageRect.left;
    const y1 = gRect.top + gRect.height / 2 - stageRect.top;
    const x2 = uRect.left + uRect.width / 2 - stageRect.left;
    const y2 = uRect.top + uRect.height / 2 - stageRect.top;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const halfLen = Math.max(1, Math.hypot(x2 - x1, y2 - y1) / 2);
    const lenStr = halfLen.toFixed(1);

    svgParts.push(
      `<line class="mirror-beam" x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke-dasharray="${lenStr}" style="--beam-len:${lenStr};--wave-delay:${baseDelay}ms;"/>`,
      `<line class="mirror-beam" x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke-dasharray="${lenStr}" style="--beam-len:${lenStr};--wave-delay:${baseDelay}ms;"/>`,
      `<circle class="mirror-beam-dot" cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4.5" style="--wave-delay:${baseDelay}ms;"/>`
    );
  }

  const prevSvg = stageEl.querySelector('.mirror-verify-svg');
  if (prevSvg) prevSvg.remove();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'mirror-verify-svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = svgParts.join('');
  stageEl.appendChild(svg);
}

function playMirrorMissPulse(axisEls, extraButtons, timerRef) {
  if (timerRef.id) {
    clearTimeout(timerRef.id);
    timerRef.id = null;
  }
  axisEls.forEach((el) => {
    if (!el) return;
    el.classList.remove('is-check-pulse');
    void el.offsetWidth;
    el.classList.add('is-check-pulse');
  });
  extraButtons.forEach((btn) => {
    if (!btn) return;
    btn.classList.remove('is-mirror-bump');
    void btn.offsetWidth;
    btn.classList.add('is-mirror-bump');
  });
  timerRef.id = setTimeout(() => {
    timerRef.id = null;
    axisEls.forEach((el) => el && el.classList.remove('is-check-pulse'));
    extraButtons.forEach((btn) => btn && btn.classList.remove('is-mirror-bump'));
  }, 340);
}

function renderDiagonalMirrorRound(container, round, callbacks) {
  const size = round.rows;
  const isAnti = round.axis === 'anti-diagonal';
  const userGrid = Array.from({ length: size }, () => Array(size).fill(0));
  let solved = false;
  let hadMistake = false;
  let missCount = 0;
  const missTimerRef = { id: null };

  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      if (missTimerRef.id) {
        clearTimeout(missTimerRef.id);
        missTimerRef.id = null;
      }
    });
  }

  const isAxis = (r, c) => (isAnti ? r + c === size - 1 : r === c);
  const isGiven = (r, c) => (isAnti ? r + c < size - 1 : r < c);
  const isInteractive = (r, c) => (isAnti ? r + c > size - 1 : r > c);

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '18px';
  wrap.style.width = '100%';

  const board = document.createElement('div');
  board.className = 'mirror-grid diagonal-board';
  board.style.gridTemplateColumns = `repeat(${size}, 1fr)`;

  const axisEls = [];
  const givenCells = [];
  const buttons = [];
  for (let r = 0; r < size; r++) {
    givenCells[r] = [];
    buttons[r] = [];
    for (let c = 0; c < size; c++) {
      if (isAxis(r, c)) {
        const diag = document.createElement('div');
        diag.className = 'mirror-cell diag-axis';
        diag.setAttribute('aria-hidden', 'true');
        axisEls.push(diag);
        board.appendChild(diag);
      } else if (isGiven(r, c)) {
        const cell = document.createElement('div');
        cell.className = `mirror-cell given ${round.leftGrid[r][c] ? 'filled-a' : ''}`;
        givenCells[r][c] = cell;
        board.appendChild(cell);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mirror-cell interactive';
        btn.setAttribute('aria-label', `Row ${r + 1}, Column ${c + 1}`);
        btn.addEventListener('click', () => {
          if (solved) return;
          callbacks.playClick();
          userGrid[r][c] = userGrid[r][c] ? 0 : 1;
          btn.classList.toggle('filled-b', Boolean(userGrid[r][c]));
          btn.classList.remove('hint-pulse', 'is-mirror-bump');
        });
        buttons[r][c] = btn;
        board.appendChild(btn);
      }
    }
  }

  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'btn btn-primary';
  checkBtn.textContent = 'Check Mirror';
  checkBtn.addEventListener('click', () => {
    if (solved) return;
    let painted = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (isInteractive(r, c)) painted += userGrid[r][c];
      }
    }
    if (painted === 0) {
      callbacks.onRetry('Tap squares across the diagonal line first!', { skipCooldown: true });
      return;
    }
    let mismatches = 0;
    let extraCount = 0;
    let missingCount = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isInteractive(r, c)) continue;
        if (userGrid[r][c] !== round.expectedRight[r][c]) {
          mismatches += 1;
          if (userGrid[r][c] === 1) extraCount += 1;
          else missingCount += 1;
        }
      }
    }
    if (mismatches === 0) {
      solved = true;
      checkBtn.disabled = true;
      const pairs = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (buttons[r][c]) buttons[r][c].classList.remove('hint-pulse', 'is-mirror-bump');
          if (isGiven(r, c) && round.leftGrid[r][c] === 1) {
            const tr = isAnti ? size - 1 - c : c;
            const tc = isAnti ? size - 1 - r : r;
            const dist = isAnti ? size - 1 - (r + c) : c - r;
            if (givenCells[r][c] && buttons[tr][tc]) {
              pairs.push({ givenEl: givenCells[r][c], userEl: buttons[tr][tc], dist });
            }
          }
        }
      }
      playMirrorVerifyFlourish(board, axisEls, pairs);
      callbacks.onCorrect(!hadMistake, 'Clean diagonal mirror!');
    } else {
      hadMistake = true;
      missCount += 1;
      // Only highlight extra squares on Miss #1; reveal at most 1 missing square cue on Miss #2+ so kids actually reflect!
      let hintedMissed = 0;
      const extraButtons = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isInteractive(r, c)) continue;
          const ok = userGrid[r][c] === round.expectedRight[r][c];
          if (!ok) {
            const isExtra = userGrid[r][c] === 1;
            const shouldPulse = isExtra || (missCount >= 2 && hintedMissed < 1);
            if (isExtra) extraButtons.push(buttons[r][c]);
            if (!isExtra && shouldPulse) hintedMissed += 1;
            buttons[r][c].classList.toggle('hint-pulse', shouldPulse);
          } else {
            buttons[r][c].classList.remove('hint-pulse');
          }
        }
      }
      playMirrorMissPulse(axisEls, extraButtons, missTimerRef);
      const parts = [];
      if (extraCount > 0) parts.push(`${extraCount} extra`);
      if (missingCount > 0) parts.push(`${missingCount} missing`);
      const tipTail = isAnti
        ? 'count steps straight across the diagonal!'
        : 'rows and columns trade places!';
      callbacks.onRetry(`${parts.join(', ')} — ${tipTail}`);
    }
  });

  wrap.appendChild(board);
  wrap.appendChild(checkBtn);
  container.appendChild(wrap);
}

function renderMirrorRound(container, round, callbacks) {
  const userGrid = Array.from({ length: round.rows }, () => Array(round.cols).fill(0));
  let solved = false;
  let hadMistake = false;
  let missCount = 0;
  const missTimerRef = { id: null };

  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      if (missTimerRef.id) {
        clearTimeout(missTimerRef.id);
        missTimerRef.id = null;
      }
    });
  }

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '18px';
  wrap.style.width = '100%';

  const workspace = document.createElement('div');
  workspace.className = round.axis === 'horizontal' ? 'mirror-workspace horizontal' : 'mirror-workspace';

  const leftEl = document.createElement('div');
  leftEl.className = 'mirror-grid';
  leftEl.style.gridTemplateColumns = `repeat(${round.cols}, 1fr)`;
  const leftCells = [];
  for (let r = 0; r < round.rows; r++) {
    leftCells[r] = [];
    for (let c = 0; c < round.cols; c++) {
      const cell = document.createElement('div');
      cell.className = `mirror-cell given ${round.leftGrid[r][c] ? 'filled-a' : ''}`;
      leftCells[r][c] = cell;
      leftEl.appendChild(cell);
    }
  }

  const divider = document.createElement('div');
  divider.className = round.axis === 'horizontal' ? 'mirror-divider horizontal' : 'mirror-divider';
  divider.setAttribute('aria-hidden', 'true');

  const rightEl = document.createElement('div');
  rightEl.className = 'mirror-grid';
  rightEl.style.gridTemplateColumns = `repeat(${round.cols}, 1fr)`;
  const rightButtons = [];

  for (let r = 0; r < round.rows; r++) {
    rightButtons[r] = [];
    for (let c = 0; c < round.cols; c++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mirror-cell interactive';
      btn.setAttribute('aria-label', `Row ${r + 1}, Column ${c + 1}`);
      btn.addEventListener('click', () => {
        if (solved) return;
        callbacks.playClick();
        userGrid[r][c] = userGrid[r][c] ? 0 : 1;
        btn.classList.toggle('filled-b', Boolean(userGrid[r][c]));
        btn.classList.remove('hint-pulse', 'is-mirror-bump');
      });
      rightButtons[r][c] = btn;
      rightEl.appendChild(btn);
    }
  }

  workspace.appendChild(leftEl);
  workspace.appendChild(divider);
  workspace.appendChild(rightEl);

  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'btn btn-primary';
  checkBtn.textContent = 'Check Mirror';
  checkBtn.addEventListener('click', () => {
    if (solved) return;
    let painted = 0;
    for (let r = 0; r < round.rows; r++) for (let c = 0; c < round.cols; c++) painted += userGrid[r][c];
    if (painted === 0) {
      callbacks.onRetry('Tap squares on your side first!', { skipCooldown: true });
      return;
    }
    let mismatches = 0;
    let extraCount = 0;
    let missingCount = 0;
    let firstBadRow = -1;
    let firstBadCol = -1;
    for (let r = 0; r < round.rows; r++) {
      for (let c = 0; c < round.cols; c++) {
        if (userGrid[r][c] !== round.expectedRight[r][c]) {
          mismatches += 1;
          if (firstBadRow === -1) {
            firstBadRow = r;
            firstBadCol = c;
          }
          if (userGrid[r][c] === 1) extraCount += 1;
          else missingCount += 1;
        }
      }
    }
    if (mismatches === 0) {
      solved = true;
      checkBtn.disabled = true;
      const pairs = [];
      const isHoriz = round.axis === 'horizontal';
      for (let r = 0; r < round.rows; r++) {
        for (let c = 0; c < round.cols; c++) {
          rightButtons[r][c].classList.remove('hint-pulse', 'is-mirror-bump');
          if (round.leftGrid[r][c] === 1) {
            const tr = isHoriz ? round.rows - 1 - r : r;
            const tc = isHoriz ? c : round.cols - 1 - c;
            const dist = isHoriz ? round.rows - r : round.cols - c;
            pairs.push({ givenEl: leftCells[r][c], userEl: rightButtons[tr][tc], dist });
          }
        }
      }
      playMirrorVerifyFlourish(workspace, [divider], pairs);
      callbacks.onCorrect(!hadMistake, 'Clean symmetry!');
    } else {
      hadMistake = true;
      missCount += 1;
      // On Miss #1 highlight only wrongly painted extras + name the row/col; reveal at most 1 missing cue on Miss #2+
      let hintedMissed = 0;
      const extraButtons = [];
      for (let r = 0; r < round.rows; r++) {
        for (let c = 0; c < round.cols; c++) {
          const right = userGrid[r][c] === round.expectedRight[r][c];
          if (!right) {
            const isExtra = userGrid[r][c] === 1;
            const shouldPulse = isExtra || (missCount >= 2 && hintedMissed < 1);
            if (isExtra) extraButtons.push(rightButtons[r][c]);
            if (!isExtra && shouldPulse) hintedMissed += 1;
            rightButtons[r][c].classList.toggle('hint-pulse', shouldPulse);
          } else {
            rightButtons[r][c].classList.remove('hint-pulse');
          }
        }
      }
      playMirrorMissPulse([divider], extraButtons, missTimerRef);
      const parts = [];
      if (extraCount > 0) parts.push(`${extraCount} extra`);
      if (missingCount > 0) parts.push(`${missingCount} missing`);
      const region =
        round.axis === 'horizontal'
          ? `Column ${firstBadCol + 1}`
          : `Row ${firstBadRow + 1}`;
      callbacks.onRetry(
        `Check ${region} (${parts.join(', ')}) — count steps from the mirror line!`
      );
    }
  });

  wrap.appendChild(workspace);
  wrap.appendChild(checkBtn);
  container.appendChild(wrap);
}

/**
 * Predict-First Mental Rotation (Tiers 2–4):
 * Child mentally rotates first, taps their prediction, and watches the piece animate to verify!
 */
function renderPredictRotateRound(container, round, callbacks) {
  let solved = false;
  let hadMistake = false;
  let resetTimer = null;

  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      if (resetTimer) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }
    });
  }

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '18px';
  wrap.style.width = '100%';

  const arena = document.createElement('div');
  arena.className = 'rotate-arena';

  const targetBox = document.createElement('div');
  targetBox.className = 'shape-box';
  targetBox.innerHTML = `
    <span class="shape-box-label">Target</span>
    <div>${renderPolyominoSvg(round.targetCells, '#2E9690', '#1E6863', false)}</div>
  `;

  const playerBox = document.createElement('div');
  playerBox.className = 'shape-box';
  playerBox.innerHTML = `<span class="shape-box-label">Your Piece</span>`;

  const rotator = document.createElement('div');
  rotator.className = 'shape-rotator';
  rotator.innerHTML = renderPolyominoSvg(round.startCells, '#E46B49', '#B3482B', true);
  playerBox.appendChild(rotator);

  arena.appendChild(targetBox);
  arena.appendChild(playerBox);

  const options = [
    { key: '1', angle: 90, label: '↻ Turn Right (90°)' },
    { key: '2', angle: 180, label: '↻ Half Turn (180°)' },
    { key: '3', angle: -90, label: '↺ Turn Left (270°)' },
  ];
  if (round.canBeFlipped) {
    options.push({ key: 'flip', angle: 0, label: "⇄ Flipped! (Won't Fit)" });
  }

  const grid = document.createElement('div');
  grid.className = round.canBeFlipped ? 'choice-grid' : 'choice-grid cols-3';

  options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = opt.label;
    btn.addEventListener('click', () => {
      if (solved) return;
      if (resetTimer) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }
      const expectedKey = round.isFlippedImpostor ? 'flip' : String(round.turnsNeededCW);

      // Smoothly animate the chosen rotation so the child sees immediate spatial feedback!
      if (opt.key === 'flip') {
        rotator.style.transform = 'scaleX(-1)';
      } else {
        rotator.style.transform = `rotate(${opt.angle}deg)`;
      }

      if (opt.key === expectedKey) {
        solved = true;
        btn.classList.add('is-correct');
        const msg = round.isFlippedImpostor
          ? 'Flipped — no spin can match it!'
          : `${opt.label.replace(/[↻↺]\s*/, '')} — exact match!`;
        callbacks.onCorrect(!hadMistake, msg);
      } else {
        hadMistake = true;
        btn.classList.add('is-wrong');
        btn.disabled = true;
        // Snap back after showing why that turn didn't match
        resetTimer = setTimeout(() => {
          resetTimer = null;
          if (!solved) rotator.style.transform = 'rotate(0deg)';
        }, 700);
        // Strictly neutral with respect to isFlippedImpostor so we never spoil the answer!
        const hint =
          opt.key === 'flip'
            ? 'Flipping reversed it — track the gold dot and try a spin!'
            : round.canBeFlipped
              ? 'Watch the gold dot — check if another spin fits or if the arm points the opposite way!'
              : 'Watch the gold dot and try another turn!';
        callbacks.onRetry(hint);
      }
    });
    grid.appendChild(btn);
  });

  wrap.appendChild(arena);
  wrap.appendChild(grid);
  container.appendChild(wrap);
}

/**
 * Concrete Live-Spin Rotation (Tier 1 — Sprout ages 5–6):
 * Hands-on ↺ / ↻ buttons build embodied intuition before predict-first rotation in Tier 2+.
 */
function renderLiveRotateRound(container, round, callbacks) {
  let currentCells = round.startCells;
  let visualAngle = 0;
  let solved = false;
  let hadMistake = false;

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.gap = '18px';
  wrap.style.width = '100%';

  const arena = document.createElement('div');
  arena.className = 'rotate-arena';

  const targetBox = document.createElement('div');
  targetBox.className = 'shape-box';
  targetBox.innerHTML = `
    <span class="shape-box-label">Target</span>
    <div>${renderPolyominoSvg(round.targetCells, '#2E9690', '#1E6863', false)}</div>
  `;

  const playerBox = document.createElement('div');
  playerBox.className = 'shape-box';
  playerBox.innerHTML = `<span class="shape-box-label">Your Piece</span>`;

  const rotator = document.createElement('div');
  rotator.className = 'shape-rotator';
  rotator.innerHTML = renderPolyominoSvg(round.startCells, '#E46B49', '#B3482B', true);
  playerBox.appendChild(rotator);

  arena.appendChild(targetBox);
  arena.appendChild(playerBox);

  const controls = document.createElement('div');
  controls.className = 'rotate-controls';

  const turnLeftBtn = document.createElement('button');
  turnLeftBtn.type = 'button';
  turnLeftBtn.className = 'btn btn-secondary';
  turnLeftBtn.textContent = '↺ Turn Left';
  turnLeftBtn.addEventListener('click', () => {
    if (solved) return;
    callbacks.playClick();
    visualAngle -= 90;
    currentCells = rotateCells90CW(rotateCells90CW(rotateCells90CW(currentCells)));
    rotator.style.transform = `rotate(${visualAngle}deg)`;
  });

  const turnRightBtn = document.createElement('button');
  turnRightBtn.type = 'button';
  turnRightBtn.className = 'btn btn-secondary';
  turnRightBtn.textContent = '↻ Turn Right';
  turnRightBtn.addEventListener('click', () => {
    if (solved) return;
    callbacks.playClick();
    visualAngle += 90;
    currentCells = rotateCells90CW(currentCells);
    rotator.style.transform = `rotate(${visualAngle}deg)`;
  });

  controls.appendChild(turnLeftBtn);
  controls.appendChild(turnRightBtn);

  const matchBtn = document.createElement('button');
  matchBtn.type = 'button';
  matchBtn.className = 'btn btn-primary';
  matchBtn.textContent = '✓ Matches Target!';
  matchBtn.addEventListener('click', () => {
    if (solved) return;
    if (cellsSignature(currentCells) === round.targetSig) {
      solved = true;
      callbacks.onCorrect(!hadMistake, 'Exact match!');
    } else {
      hadMistake = true;
      callbacks.onRetry('Not lined up yet — try another 90° turn!');
    }
  });

  wrap.appendChild(arena);
  wrap.appendChild(controls);
  wrap.appendChild(matchBtn);
  container.appendChild(wrap);
}
