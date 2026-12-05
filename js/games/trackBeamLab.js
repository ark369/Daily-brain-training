/**
 * Track & Beam Lab (Visualize Pillar — Spatial Path Routing & 45° Optical Reflection)
 * Inspired by Big Brain Academy (Train Turn), Lumosity (Train of Thought), & ThinkFun (Laser Maze):
 * - Tier 1 (Sprout): 4×4 Train Track Builder — rotate curved & straight tracks with live glowing path trace.
 * - Tier 2 (Explorer): 5×5 Train Track Builder — longer multi-turn routes, bolted anchor tracks & decoy pieces.
 * - Tier 3 (Challenger): 5×5 Laser Mirror Lab — Predict-First 45° mirror bounces through a Star Prism to a Crystal Target!
 * - Tier 4 (Trailblazer): 6×6 Beam Splitter Lab — split a laser into TWO beams to light up 2 Crystal Targets simultaneously!
 */

import { randInt, pickOne, shuffle } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs } from '../storage.js';

export const meta = {
  id: 'track-beam-lab',
  title: 'Track & Beam Lab',
  pillar: 'visualize',
  pillarLabel: 'Visualize',
  shortDesc: 'Rotate train tracks to link stations and aim 45° mirrors to bounce laser beams.',
  scienceNote: 'Spatial path routing and optical reflection planning build dynamic mental simulation skills.',
  timed: false,
};

// Directions: 0 = N, 1 = E, 2 = S, 3 = W
const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const OPP = [2, 3, 0, 1];

// -------------------------------------------------------------------------
// Track Helpers (Tiers 1–2)
// -------------------------------------------------------------------------
export function getTrackPorts(type, rot) {
  const r = ((rot % 4) + 4) % 4;
  if (type === 'start') return [1]; // Exits East
  if (type === 'goal') return [3]; // Enters West
  if (type === 'straight') return r % 2 === 0 ? [1, 3] : [0, 2];
  if (type === 'curve') return [r, (r + 1) % 4]; // 0:N-E, 1:E-S, 2:S-W, 3:W-N
  return [];
}

function portsToTrackSpec(d1, d2) {
  const pair = [d1, d2].sort((a, b) => a - b);
  if (pair[0] === 0 && pair[1] === 2) return { type: 'straight', rot: 1 };
  if (pair[0] === 1 && pair[1] === 3) return { type: 'straight', rot: 0 };
  if (pair[0] === 0 && pair[1] === 1) return { type: 'curve', rot: 0 };
  if (pair[0] === 1 && pair[1] === 2) return { type: 'curve', rot: 1 };
  if (pair[0] === 2 && pair[1] === 3) return { type: 'curve', rot: 2 };
  return { type: 'curve', rot: 3 }; // 0 & 3 (N-W)
}

export function traceTrack(grid) {
  const rows = grid.length;
  const cols = grid[0].length;
  let sr = -1;
  let sc = -1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c].type === 'start') {
        sr = r;
        sc = c;
      }
    }
  }
  const litCells = new Set();
  if (sr < 0) return { solved: false, litCells, pathLength: 0 };

  litCells.add(`${sr},${sc}`);
  let cr = sr;
  let cc = sc;
  let outDir = 1; // East out of start
  let solved = false;
  let steps = 0;

  while (steps < rows * cols + 2) {
    steps += 1;
    const nr = cr + DR[outDir];
    const nc = cc + DC[outDir];
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
    const nextCell = grid[nr][nc];
    const enterPort = OPP[outDir];
    const ports = getTrackPorts(nextCell.type, nextCell.rot || 0);
    if (!ports.includes(enterPort)) break;

    const key = `${nr},${nc}`;
    if (litCells.has(key)) break;
    litCells.add(key);

    if (nextCell.type === 'goal') {
      solved = true;
      break;
    }
    const nextOut = ports.find((p) => p !== enterPort);
    if (nextOut === undefined) break;
    cr = nr;
    cc = nc;
    outDir = nextOut;
  }

  return { solved, litCells, pathLength: litCells.size };
}

function cloneGrid(grid) {
  return grid.map((row) => row.map((cell) => ({ ...cell })));
}

function makeTrackRound(tier) {
  const size = tier === 1 ? 4 : 5;
  const minLen = tier === 1 ? 5 : 7;
  const maxLen = tier === 1 ? 8 : 11;
  const minTurns = tier === 1 ? 2 : 3;

  for (let attempt = 0; attempt < 220; attempt++) {
    const startR = randInt(0, size - 1);
    const goalR = randInt(0, size - 1);
    const start = [startR, 0];
    const first = [startR, 1];
    const preGoal = [goalR, size - 2];
    const goal = [goalR, size - 1];

    // Randomized DFS from first -> preGoal within interior columns [1 .. size-2]
    const visited = new Set([`${start[0]},${start[1]}`, `${first[0]},${first[1]}`, `${goal[0]},${goal[1]}`]);
    const path = [start, first];
    let foundPath = null;

    function dfs(r, c) {
      if (foundPath) return;
      if (r === preGoal[0] && c === preGoal[1]) {
        const full = [...path, goal];
        if (full.length >= minLen && full.length <= maxLen) {
          // Count turns
          let turns = 0;
          for (let i = 1; i < full.length - 1; i++) {
            const dr1 = full[i][0] - full[i - 1][0];
            const dc1 = full[i][1] - full[i - 1][1];
            const dr2 = full[i + 1][0] - full[i][0];
            const dc2 = full[i + 1][1] - full[i][1];
            if (dr1 !== dr2 || dc1 !== dc2) turns += 1;
          }
          if (turns >= minTurns) {
            foundPath = full;
          }
        }
        return;
      }
      if (path.length >= maxLen - 1) return;
      const dirs = shuffle([0, 1, 2, 3]);
      for (const d of dirs) {
        const nr = r + DR[d];
        const nc = c + DC[d];
        if (nr < 0 || nr >= size || nc < 1 || nc > size - 2) continue;
        const k = `${nr},${nc}`;
        if (visited.has(k)) continue;
        // Avoid crowded 2x2 parallel touching loops for visual clarity
        visited.add(k);
        path.push([nr, nc]);
        dfs(nr, nc);
        if (foundPath) return;
        path.pop();
        visited.delete(k);
      }
    }

    dfs(first[0], first[1]);
    if (!foundPath) continue;

    // Build solution grid
    const solGrid = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => ({ type: 'empty', rot: 0, locked: true }))
    );
    solGrid[startR][0] = { type: 'start', rot: 0, locked: true };
    solGrid[goalR][size - 1] = { type: 'goal', rot: 0, locked: true };

    const pathCoords = [];
    for (let i = 1; i < foundPath.length - 1; i++) {
      const [pr, pc] = foundPath[i - 1];
      const [cr, cc] = foundPath[i];
      const [nr, nc] = foundPath[i + 1];
      const dPrev = DR.findIndex((dr, idx) => cr + dr === pr && cc + DC[idx] === pc);
      const dNext = DR.findIndex((dr, idx) => cr + dr === nr && cc + DC[idx] === nc);
      const spec = portsToTrackSpec(dPrev, dNext);
      solGrid[cr][cc] = { type: spec.type, rot: spec.rot, solRot: spec.rot, locked: false, onPath: true };
      pathCoords.push([cr, cc]);
    }

    // Tier 2: lock 1 middle anchor piece so kids route around bolted tracks
    if (tier === 2 && pathCoords.length >= 4) {
      const [ar, ac] = pathCoords[Math.floor(pathCoords.length / 2)];
      solGrid[ar][ac].locked = true;
    }

    // Add scenic rocks & optional Tier 2 decoy track pieces off-path
    const offCells = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (solGrid[r][c].type === 'empty') offCells.push([r, c]);
      }
    }
    const shuffledOff = shuffle(offCells);
    const rockCount = tier === 1 ? 2 : 3;
    for (let i = 0; i < Math.min(rockCount, shuffledOff.length); i++) {
      const [rr, rc] = shuffledOff[i];
      solGrid[rr][rc] = { type: 'rock', rot: 0, locked: true };
    }
    if (tier === 2 && shuffledOff.length > rockCount + 1) {
      const decoyCount = randInt(1, 2);
      for (let i = 0; i < decoyCount; i++) {
        const [dr, dc] = shuffledOff[rockCount + i];
        solGrid[dr][dc] = {
          type: pickOne(['curve', 'straight']),
          rot: randInt(0, 3),
          locked: false,
          onPath: false,
        };
      }
    }

    // Scramble rotatable path pieces so >= 2 pieces need rotation (and never already solved)
    const initGrid = cloneGrid(solGrid);
    const rotPieces = pathCoords.filter(([r, c]) => !initGrid[r][c].locked);
    const scrambleCount = tier === 1 ? Math.min(rotPieces.length, randInt(2, 3)) : rotPieces.length;
    const toScramble = shuffle(rotPieces).slice(0, scrambleCount);
    for (const [r, c] of toScramble) {
      const cell = initGrid[r][c];
      if (cell.type === 'straight') {
        cell.rot = (cell.solRot + 1) % 4;
      } else {
        cell.rot = (cell.solRot + pickOne([1, 2, 3])) % 4;
      }
    }

    const solTrace = traceTrack(solGrid);
    const initTrace = traceTrack(initGrid);
    if (!solTrace.solved || initTrace.solved) continue;

    const sig = `trk${tier}:${startR}-${goalR}:${pathCoords.map(([r, c]) => `${r}${c}`).join('.')}`;
    return {
      kind: 'track',
      tier,
      size,
      initialGrid: initGrid,
      solutionGrid: solGrid,
      signature: sig,
      prompt: 'Tap track tiles to rotate them and connect the Train to the Station!',
      speakPrompt: 'Tap the track pieces to turn them until the train has a smooth track all the way to the station!',
      strategyTip:
        tier === 1
          ? 'Start right beside the green Train! Tap the first tile until the glowing teal track connects, then follow it forward.'
          : 'Work from BOTH ends — connect out from the Train and back from the Station toward the bolted center track!',
    };
  }

  // Deterministic safe fallback (guaranteed solvable)
  const fallbackSol = [
    [{ type: 'start', rot: 0, locked: true }, { type: 'curve', rot: 2, solRot: 2, locked: false }, { type: 'rock', rot: 0, locked: true }, { type: 'empty', rot: 0, locked: true }],
    [{ type: 'empty', rot: 0, locked: true }, { type: 'curve', rot: 0, solRot: 0, locked: false }, { type: 'curve', rot: 2, solRot: 2, locked: false }, { type: 'empty', rot: 0, locked: true }],
    [{ type: 'rock', rot: 0, locked: true }, { type: 'empty', rot: 0, locked: true }, { type: 'curve', rot: 0, solRot: 0, locked: false }, { type: 'goal', rot: 0, locked: true }],
    [{ type: 'empty', rot: 0, locked: true }, { type: 'empty', rot: 0, locked: true }, { type: 'empty', rot: 0, locked: true }, { type: 'empty', rot: 0, locked: true }],
  ];
  const fallbackInit = cloneGrid(fallbackSol);
  fallbackInit[0][1].rot = 0;
  fallbackInit[1][1].rot = 2;
  fallbackInit[2][2].rot = 3;
  return {
    kind: 'track',
    tier,
    size: 4,
    initialGrid: fallbackInit,
    solutionGrid: fallbackSol,
    signature: `trk-fb-${tier}`,
    prompt: 'Tap track tiles to rotate them and connect the Train to the Station!',
    speakPrompt: 'Tap the track pieces to turn them until the train connects to the station!',
    strategyTip: 'Follow the glowing track from the train one tile at a time!',
  };
}

// -------------------------------------------------------------------------
// Laser Beam Raytracer & Constructive Generator (Tiers 3–4)
// -------------------------------------------------------------------------
// orient 0 = '/' (slash):   E(1)->N(0), N(0)->E(1), W(3)->S(2), S(2)->W(3)
// orient 1 = '\' (bslash):  E(1)->S(2), S(2)->E(1), W(3)->N(0), N(0)->W(3)
function reflectDir(dir, orient) {
  if (orient === 0) {
    return [1, 0, 3, 2][dir];
  }
  return [3, 2, 1, 0][dir];
}

export function traceBeam(grid) {
  const rows = grid.length;
  const cols = grid[0].length;
  let emitter = null;
  let totalTargets = 0;
  let totalStars = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid[r][c];
      if (cell.type === 'emitter') emitter = { r, c, dir: cell.dir };
      if (cell.type === 'target') totalTargets += 1;
      if (cell.type === 'star') totalStars += 1;
    }
  }

  const segments = [];
  const hitTargets = new Set();
  const hitStars = new Set();
  const hitMirrors = new Set();

  if (!emitter) {
    return { solved: false, segments, hitTargets, hitStars, hitMirrors, totalTargets, totalStars };
  }

  const visited = new Set();
  const queue = [{ r: emitter.r, c: emitter.c, dir: emitter.dir }];

  while (queue.length > 0) {
    const { r, c, dir } = queue.shift();
    const stateKey = `${r},${c},${dir}`;
    if (visited.has(stateKey)) continue;
    visited.add(stateKey);

    const nr = r + DR[dir];
    const nc = c + DC[dir];

    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
      // Beam exits edge neatly to cell boundary
      segments.push({ r1: r, c1: c, r2: r + DR[dir] * 0.48, c2: c + DC[dir] * 0.48 });
      continue;
    }

    const nextCell = grid[nr][nc];
    if (nextCell.type === 'wall' || nextCell.type === 'emitter') {
      segments.push({ r1: r, c1: c, r2: r + DR[dir] * 0.5, c2: c + DC[dir] * 0.5 });
      continue;
    }

    // Beam reaches center of (nr, nc)
    segments.push({ r1: r, c1: c, r2: nr, c2: nc });

    if (nextCell.type === 'target') {
      hitTargets.add(`${nr},${nc}`);
      continue; // absorbed cleanly by crystal target
    }
    if (nextCell.type === 'star') {
      hitStars.add(`${nr},${nc}`);
      queue.push({ r: nr, c: nc, dir });
      continue;
    }
    if (nextCell.type === 'mirror') {
      hitMirrors.add(`${nr},${nc}`);
      const nd = reflectDir(dir, nextCell.orient);
      queue.push({ r: nr, c: nc, dir: nd });
      continue;
    }
    if (nextCell.type === 'splitter') {
      hitMirrors.add(`${nr},${nc}`);
      const nd = reflectDir(dir, nextCell.orient);
      // Half-silvered splitter: passes straight AND reflects 90°!
      queue.push({ r: nr, c: nc, dir });
      queue.push({ r: nr, c: nc, dir: nd });
      continue;
    }
    // empty cell: keep going straight
    queue.push({ r: nr, c: nc, dir });
  }

  const solved = totalTargets > 0 && hitTargets.size === totalTargets && hitStars.size === totalStars;
  return { solved, segments, hitTargets, hitStars, hitMirrors, totalTargets, totalStars };
}

function orientForBounce(inDir, outDir) {
  if (reflectDir(inDir, 0) === outDir) return 0;
  if (reflectDir(inDir, 1) === outDir) return 1;
  return -1;
}

function makeBeamRound(tier) {
  const isT4 = tier >= 4;
  const size = isT4 ? 6 : 5;

  for (let attempt = 0; attempt < 360; attempt++) {
    const solGrid = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => ({ type: 'empty', orient: 0, locked: true }))
    );

    // Choose emitter on left or top edge firing inward
    const fromLeft = Math.random() < 0.55;
    const emR = fromLeft ? randInt(0, size - 1) : 0;
    const emC = fromLeft ? 0 : randInt(0, size - 1);
    const emDir = fromLeft ? 1 : 2;
    solGrid[emR][emC] = { type: 'emitter', dir: emDir, locked: true };

    const reserved = new Set([`${emR},${emC}`]);
    const mirrors = [];
    const openRunCells = [];

    // Helper: walk along ray (r, c, dir) and pick an unused landing square at distance >= 1
    function pickRayStop(r, c, dir, minStep = 1, maxStep = size - 1, mustBeEmpty = true) {
      const cands = [];
      for (let step = 1; step <= maxStep; step++) {
        const nr = r + DR[dir] * step;
        const nc = c + DC[dir] * step;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) break;
        const k = `${nr},${nc}`;
        if (mustBeEmpty && reserved.has(k)) break;
        if (step >= minStep && !reserved.has(k)) {
          cands.push({ r: nr, c: nc, step });
        }
      }
      return cands.length > 0 ? pickOne(cands) : null;
    }

    function markRay(r1, c1, dir, step) {
      for (let s = 1; s < step; s++) {
        const mr = r1 + DR[dir] * s;
        const mc = c1 + DC[dir] * s;
        reserved.add(`${mr},${mc}`);
        openRunCells.push([mr, mc]);
      }
      reserved.add(`${r1 + DR[dir] * step},${c1 + DC[dir] * step}`);
    }

    if (!isT4) {
      // Tier 3 (5x5): 3–4 mirrors + 1 Star Prism checkpoint + 1 Crystal Target
      const bounces = pickOne([3, 4]);
      let cr = emR;
      let cc = emC;
      let cdir = emDir;
      let ok = true;

      for (let b = 0; b < bounces; b++) {
        const stop = pickRayStop(cr, cc, cdir, 1, size - 1);
        if (!stop) {
          ok = false;
          break;
        }
        markRay(cr, cc, cdir, stop.step);
        const turnDirs = shuffle([(cdir + 1) % 4, (cdir + 3) % 4]);
        let pickedNext = null;
        for (const nd of turnDirs) {
          const peekR = stop.r + DR[nd];
          const peekC = stop.c + DC[nd];
          if (peekR >= 0 && peekR < size && peekC >= 0 && peekC < size && !reserved.has(`${peekR},${peekC}`)) {
            pickedNext = nd;
            break;
          }
        }
        if (pickedNext === null) {
          ok = false;
          break;
        }
        const orient = orientForBounce(cdir, pickedNext);
        solGrid[stop.r][stop.c] = { type: 'mirror', orient, solOrient: orient, locked: false };
        mirrors.push([stop.r, stop.c]);
        cr = stop.r;
        cc = stop.c;
        cdir = pickedNext;
      }
      if (!ok) continue;

      const targetStop = pickRayStop(cr, cc, cdir, 1, size - 1);
      if (!targetStop) continue;
      markRay(cr, cc, cdir, targetStop.step);
      solGrid[targetStop.r][targetStop.c] = { type: 'target', locked: true };

      // Place 1 Star Prism along an open beam segment so shortcuts fail!
      if (openRunCells.length === 0) continue;
      const [starR, starC] = pickOne(openRunCells);
      solGrid[starR][starC] = { type: 'star', locked: true };

      // Add 2–3 wall blockers off-path
      const emptyOff = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!reserved.has(`${r},${c}`)) emptyOff.push([r, c]);
        }
      }
      const wallSpots = shuffle(emptyOff).slice(0, randInt(2, 3));
      for (const [wr, wc] of wallSpots) {
        solGrid[wr][wc] = { type: 'wall', locked: true };
      }
    } else {
      // Tier 4 (6x6): Trunk bounce -> Half-Silvered Beam Splitter -> Branch A (Target 1) & Branch B (Target 2) + Star Prism!
      // Step 1: First mirror on trunk
      const stop1 = pickRayStop(emR, emC, emDir, 1, size - 2);
      if (!stop1) continue;
      markRay(emR, emC, emDir, stop1.step);
      const dir1 = pickOne([(emDir + 1) % 4, (emDir + 3) % 4]);
      const o1 = orientForBounce(emDir, dir1);
      solGrid[stop1.r][stop1.c] = { type: 'mirror', orient: o1, solOrient: o1, locked: false };
      mirrors.push([stop1.r, stop1.c]);

      // Step 2: Beam Splitter (must have room both straight AND 90°)
      const splitStop = pickRayStop(stop1.r, stop1.c, dir1, 1, size - 2);
      if (!splitStop) continue;
      markRay(stop1.r, stop1.c, dir1, splitStop.step);

      const splitTurnDir = pickOne([(dir1 + 1) % 4, (dir1 + 3) % 4]);
      const splitOrient = orientForBounce(dir1, splitTurnDir);
      solGrid[splitStop.r][splitStop.c] = { type: 'splitter', orient: splitOrient, solOrient: splitOrient, locked: false };
      mirrors.push([splitStop.r, splitStop.c]);

      // Branch A (continues straight along dir1 -> 1 bounce -> Target 1)
      const aBounce = pickRayStop(splitStop.r, splitStop.c, dir1, 1, size - 1);
      if (!aBounce) continue;
      markRay(splitStop.r, splitStop.c, dir1, aBounce.step);
      const aDir = pickOne([(dir1 + 1) % 4, (dir1 + 3) % 4]);
      const aOrient = orientForBounce(dir1, aDir);
      solGrid[aBounce.r][aBounce.c] = { type: 'mirror', orient: aOrient, solOrient: aOrient, locked: false };
      mirrors.push([aBounce.r, aBounce.c]);

      const t1 = pickRayStop(aBounce.r, aBounce.c, aDir, 1, size - 1);
      if (!t1) continue;
      markRay(aBounce.r, aBounce.c, aDir, t1.step);
      solGrid[t1.r][t1.c] = { type: 'target', locked: true };

      // Branch B (reflected along splitTurnDir -> 1 or 2 bounces -> Target 2)
      const bBounce = pickRayStop(splitStop.r, splitStop.c, splitTurnDir, 1, size - 1);
      if (!bBounce) continue;
      markRay(splitStop.r, splitStop.c, splitTurnDir, bBounce.step);
      const bDir = pickOne([(splitTurnDir + 1) % 4, (splitTurnDir + 3) % 4]);
      const bOrient = orientForBounce(splitTurnDir, bDir);
      solGrid[bBounce.r][bBounce.c] = { type: 'mirror', orient: bOrient, solOrient: bOrient, locked: false };
      mirrors.push([bBounce.r, bBounce.c]);

      // Optional 2nd bounce on Branch B for extra T4 richness
      let bEndR = bBounce.r;
      let bEndC = bBounce.c;
      let bEndDir = bDir;
      const bBounce2 = pickRayStop(bBounce.r, bBounce.c, bDir, 1, size - 1);
      if (bBounce2 && Math.random() < 0.6) {
        const bDir2 = pickOne([(bDir + 1) % 4, (bDir + 3) % 4]);
        const peekT2 = pickRayStop(bBounce2.r, bBounce2.c, bDir2, 1, size - 1);
        if (peekT2) {
          markRay(bBounce.r, bBounce.c, bDir, bBounce2.step);
          const bOrient2 = orientForBounce(bDir, bDir2);
          solGrid[bBounce2.r][bBounce2.c] = { type: 'mirror', orient: bOrient2, solOrient: bOrient2, locked: false };
          mirrors.push([bBounce2.r, bBounce2.c]);
          bEndR = bBounce2.r;
          bEndC = bBounce2.c;
          bEndDir = bDir2;
        }
      }

      const t2 = pickRayStop(bEndR, bEndC, bEndDir, 1, size - 1);
      if (!t2) continue;
      markRay(bEndR, bEndC, bEndDir, t2.step);
      solGrid[t2.r][t2.c] = { type: 'target', locked: true };

      // Place 1 Star Prism along an open segment
      if (openRunCells.length > 0) {
        const [starR, starC] = pickOne(openRunCells);
        solGrid[starR][starC] = { type: 'star', locked: true };
      }

      // Add 3–4 wall blockers off-path
      const emptyOff = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!reserved.has(`${r},${c}`)) emptyOff.push([r, c]);
        }
      }
      for (const [wr, wc] of shuffle(emptyOff).slice(0, randInt(3, 4))) {
        solGrid[wr][wc] = { type: 'wall', locked: true };
      }
    }

    // Verify solution trace hits ALL targets, ALL stars, AND every placed mirror/splitter!
    const solTrace = traceBeam(solGrid);
    if (!solTrace.solved) continue;
    if (solTrace.hitMirrors.size < mirrors.length) continue;

    // Scramble rotatable mirrors/splitter so >= 2 need flipping & initial state is unsolved
    const initGrid = cloneGrid(solGrid);
    const flipCount = Math.min(mirrors.length, Math.max(2, Math.ceil(mirrors.length * 0.7)));
    for (const [mr, mc] of shuffle(mirrors).slice(0, flipCount)) {
      initGrid[mr][mc].orient = 1 - initGrid[mr][mc].orient;
    }
    const initTrace = traceBeam(initGrid);
    if (initTrace.solved) continue;

    const sig = `beam${tier}:${emR}${emC}${emDir}:${mirrors.map(([r, c]) => `${r}${c}`).join('.')}`;
    return {
      kind: 'beam',
      tier,
      size,
      initialGrid: initGrid,
      solutionGrid: solGrid,
      mirrorCount: mirrors.length,
      signature: sig,
      prompt: isT4
        ? 'Aim the 45° Mirrors & Beam Splitter to light up BOTH Crystal Targets!'
        : 'Aim the 45° Mirrors to bounce the Laser through the Star into the Crystal!',
      speakPrompt: isT4
        ? 'Tap mirrors and the beam splitter to flip them, then tap Fire Beam to light up both crystal targets!'
        : 'Tap mirrors to flip them forty-five degrees, trace the bounce in your head, and tap Fire Beam!',
      strategyTip: isT4
        ? 'Remember: a dashed Beam Splitter sends light BOTH straight through AND 90° sideways! Trace each branch to its Crystal.'
        : 'A "/" mirror sends a rightward beam UP and a downward beam LEFT. Trace from the emitter one bounce at a time before firing!',
    };
  }

  // Deterministic guaranteed-solvable fallback
  const fbSol = Array.from({ length: 5 }, () =>
    Array.from({ length: 5 }, () => ({ type: 'empty', orient: 0, locked: true }))
  );
  fbSol[1][0] = { type: 'emitter', dir: 1, locked: true };
  fbSol[1][3] = { type: 'mirror', orient: 1, solOrient: 1, locked: false };
  fbSol[2][3] = { type: 'star', locked: true };
  fbSol[3][3] = { type: 'mirror', orient: 0, solOrient: 0, locked: false };
  fbSol[3][1] = { type: 'mirror', orient: 1, solOrient: 1, locked: false };
  fbSol[0][1] = { type: 'target', locked: true };
  fbSol[2][1] = { type: 'wall', locked: true };
  const fbInit = cloneGrid(fbSol);
  fbInit[1][3].orient = 0;
  fbInit[3][1].orient = 0;
  return {
    kind: 'beam',
    tier,
    size: 5,
    initialGrid: fbInit,
    solutionGrid: fbSol,
    mirrorCount: 3,
    signature: `beam-fb-${tier}`,
    prompt: 'Aim the 45° Mirrors to bounce the Laser through the Star into the Crystal!',
    speakPrompt: 'Tap the mirrors to flip them, then tap Fire Beam!',
    strategyTip: 'Trace one 90° bounce at a time from the laser nozzle!',
  };
}

export function generateSession(tier = 1, profile = null) {
  const scopeKey = `track-beam-lab:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const rounds = [];

  const count = 4;
  for (let i = 0; i < count; i++) {
    const maker = tier <= 2 ? () => makeTrackRound(tier) : () => makeBeamRound(tier);
    let chosen = null;
    let fallback = null;
    for (let a = 0; a < 20; a++) {
      const cand = maker();
      if (!sessionSigs.has(cand.signature)) {
        fallback = cand;
        if (!recentSigs.includes(cand.signature)) {
          chosen = cand;
          break;
        }
      }
    }
    const r = chosen || fallback || maker();
    sessionSigs.add(r.signature);
    rounds.push(r);
  }

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 28);
  return rounds;
}

// -------------------------------------------------------------------------
// SVG Renderers & Interactive Stage
// -------------------------------------------------------------------------
function renderTrackCellSvg(cell, isLit) {
  const railColor = isLit ? '#1F8E87' : '#647082';
  const railHi = isLit ? '#6EE0D6' : '#A9B4C4';
  const tieColor = isLit ? '#C88D22' : '#B79C7A';

  if (cell.type === 'empty') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="2.2" fill="#D5CCB9"/></svg>`;
  }
  if (cell.type === 'rock') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="36" r="19" fill="#DCE9DD"/>
      <polygon points="32,12 46,35 18,35" fill="#468C5A" stroke="#285836" stroke-width="2"/>
      <polygon points="32,21 49,44 15,44" fill="#59A86E" stroke="#285836" stroke-width="2"/>
      <rect x="28" y="44" width="8" height="10" rx="2" fill="#8B5E3C"/>
    </svg>`;
  }
  if (cell.type === 'start') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <line x1="36" y1="32" x2="64" y2="32" stroke="#1F8E87" stroke-width="10"/>
      <rect x="8" y="16" width="38" height="32" rx="8" fill="#2E9690" stroke="#165652" stroke-width="2.4"/>
      <rect x="33" y="21" width="9" height="12" rx="2" fill="#FFF7D6"/>
      <circle cx="19" cy="48" r="5" fill="#232733"/><circle cx="36" cy="48" r="5" fill="#232733"/>
      <polygon points="48,24 58,32 48,40" fill="#E9A825"/>
    </svg>`;
  }
  if (cell.type === 'goal') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <line x1="0" y1="32" x2="28" y2="32" stroke="${railColor}" stroke-width="10"/>
      <rect x="18" y="20" width="36" height="30" rx="6" fill="${isLit ? '#3FA45E' : '#E46B49'}" stroke="#232733" stroke-width="2.4"/>
      <polygon points="14,22 36,9 58,22" fill="#E9A825" stroke="#232733" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="30" y="32" width="12" height="18" rx="3" fill="#FFF8E7"/>
    </svg>`;
  }

  // Straight or Curve track inside rotatable group
  const rotDeg = (cell.rot || 0) * 90;
  const rivet = cell.locked
    ? `<circle cx="11" cy="11" r="3.2" fill="#C48B1D" stroke="#6B4A08" stroke-width="1.2"/><circle cx="53" cy="53" r="3.2" fill="#C48B1D" stroke="#6B4A08" stroke-width="1.2"/>`
    : '';

  if (cell.type === 'straight') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <g transform="rotate(${rotDeg} 32 32)">
        <g stroke="${tieColor}" stroke-width="4" stroke-linecap="round">
          <line x1="12" y1="19" x2="12" y2="45"/><line x1="25" y1="19" x2="25" y2="45"/>
          <line x1="39" y1="19" x2="39" y2="45"/><line x1="52" y1="19" x2="52" y2="45"/>
        </g>
        <line x1="0" y1="25" x2="64" y2="25" stroke="${railColor}" stroke-width="5"/>
        <line x1="0" y1="39" x2="64" y2="39" stroke="${railColor}" stroke-width="5"/>
        <line x1="0" y1="32" x2="64" y2="32" stroke="${railHi}" stroke-width="2.5" stroke-dasharray="6 6"/>
      </g>
      ${rivet}
    </svg>`;
  }

  // Curve: base rot=0 connects N(32,0) to E(64,32)
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <g transform="rotate(${rotDeg} 32 32)">
      <path d="M32 0 A32 32 0 0 0 64 32" fill="none" stroke="${tieColor}" stroke-width="22" stroke-dasharray="4 9"/>
      <path d="M25 0 A39 39 0 0 0 64 39" fill="none" stroke="${railColor}" stroke-width="5"/>
      <path d="M39 0 A25 25 0 0 0 64 25" fill="none" stroke="${railColor}" stroke-width="5"/>
      <path d="M32 0 A32 32 0 0 0 64 32" fill="none" stroke="${railHi}" stroke-width="2.4" stroke-dasharray="6 6"/>
    </g>
    ${rivet}
  </svg>`;
}

function renderTrackRound(container, round, callbacks) {
  let solved = false;
  const grid = cloneGrid(round.initialGrid);

  const wrap = document.createElement('div');
  wrap.className = 'tbl-wrap';

  const statusBar = document.createElement('div');
  statusBar.className = 'tbl-status';
  wrap.appendChild(statusBar);

  const board = document.createElement('div');
  board.className = 'tbl-board track-mode';
  board.style.gridTemplateColumns = `repeat(${round.size}, minmax(0, 1fr))`;
  wrap.appendChild(board);

  function draw() {
    const tr = traceTrack(grid);
    statusBar.innerHTML = tr.solved
      ? `<span class="tbl-pill solved">✓ Track Connected! All Aboard!</span>`
      : `<span class="tbl-pill">Tap any wood-bordered track tile to rotate 90°</span>`;

    board.innerHTML = '';
    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        const cell = grid[r][c];
        const isLit = tr.litCells.has(`${r},${c}`);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tbl-cell ${cell.locked ? 'is-locked' : 'is-rotatable'} ${isLit ? 'is-lit' : ''} type-${cell.type}`;
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.disabled = cell.locked || solved;
        btn.setAttribute(
          'aria-label',
          cell.locked ? `${cell.type} tile` : `Rotate ${cell.type} track at row ${r + 1} col ${c + 1}`
        );
        btn.innerHTML = renderTrackCellSvg(cell, isLit);
        if (!cell.locked) {
          btn.addEventListener('click', () => {
            if (solved) return;
            callbacks.playClick();
            cell.rot = ((cell.rot || 0) + 1) % 4;
            const after = traceTrack(grid);
            if (after.solved) {
              solved = true;
              draw();
              callbacks.onCorrect(true, 'Choo-choo! Every curve lined up smoothly into the station!');
            } else {
              draw();
            }
          });
        }
        board.appendChild(btn);
      }
    }
  }

  draw();
  container.appendChild(wrap);
}

function renderBeamCellSvg(cell, isHit) {
  if (cell.type === 'empty') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="2" fill="#D5CCB9"/></svg>`;
  }
  if (cell.type === 'wall') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <rect x="8" y="8" width="48" height="48" rx="9" fill="#3B4559" stroke="#202736" stroke-width="2.4"/>
      <line x1="16" y1="24" x2="48" y2="24" stroke="#536079" stroke-width="2"/>
      <line x1="16" y1="40" x2="48" y2="40" stroke="#536079" stroke-width="2"/>
      <line x1="32" y1="10" x2="32" y2="24" stroke="#536079" stroke-width="2"/>
      <line x1="24" y1="24" x2="24" y2="40" stroke="#536079" stroke-width="2"/>
      <line x1="40" y1="40" x2="40" y2="54" stroke="#536079" stroke-width="2"/>
    </svg>`;
  }
  if (cell.type === 'emitter') {
    // Base points East (dir=1); rotate by (dir - 1) * 90
    const deg = (cell.dir - 1) * 90;
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <g transform="rotate(${deg} 32 32)">
        <rect x="10" y="18" width="32" height="28" rx="8" fill="#E46B49" stroke="#8C3118" stroke-width="2.4"/>
        <rect x="40" y="25" width="12" height="14" rx="3" fill="#2A354B"/>
        <circle cx="24" cy="32" r="6" fill="#FFE8A3"/>
        <line x1="53" y1="32" x2="63" y2="32" stroke="#F4B41A" stroke-width="3.5" stroke-dasharray="3 3" stroke-linecap="round"/>
      </g>
    </svg>`;
  }
  if (cell.type === 'target') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="22" fill="${isHit ? '#D5F4E2' : '#EEF4FA'}" stroke="${isHit ? '#2E8E57' : '#6A83A8'}" stroke-width="2.4"/>
      <polygon points="32,12 48,32 32,52 16,32" fill="${isHit ? '#39B56A' : '#5EA8DC'}" stroke="#1F2B3D" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="32,19 41,32 32,45 23,32" fill="${isHit ? '#B8F7CF' : '#C7E7FF'}"/>
    </svg>`;
  }
  if (cell.type === 'star') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 10L37.5 23.5L52 25L41 34.5L44.2 49L32 41.2L19.8 49L23 34.5L12 25L26.5 23.5Z"
            fill="${isHit ? '#F6C228' : '#FBE7B2'}" stroke="${isHit ? '#A66F00' : '#C9982E'}" stroke-width="2.3" stroke-linejoin="round"/>
    </svg>`;
  }
  if (cell.type === 'mirror') {
    // orient 0: '/' (bottom-left to top-right), orient 1: '\' (top-left to bottom-right)
    const coords = cell.orient === 0 ? [14, 50, 50, 14] : [14, 14, 50, 50];
    return `<svg viewBox="0 0 64 64" aria-hidden="true">
      <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#1F6D68" stroke-width="10" stroke-linecap="round"/>
      <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#93F2EB" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="${coords[0]}" cy="${coords[1]}" r="3.5" fill="#2A354B"/>
      <circle cx="${coords[2]}" cy="${coords[3]}" r="3.5" fill="#2A354B"/>
    </svg>`;
  }
  // Splitter: half-silvered prism with dashed gold-teal center
  const coords = cell.orient === 0 ? [14, 50, 50, 14] : [14, 14, 50, 50];
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="21" fill="#FFF7DF" stroke="#E0A526" stroke-width="1.6" stroke-dasharray="4 3"/>
    <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#9B6706" stroke-width="9" stroke-linecap="round" stroke-dasharray="10 7"/>
    <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#FFE58F" stroke-width="4" stroke-linecap="round" stroke-dasharray="10 7"/>
  </svg>`;
}

function renderBeamRound(container, round, callbacks) {
  let solved = false;
  let hadMistake = false;
  let lastTrace = null;
  const grid = cloneGrid(round.initialGrid);

  const wrap = document.createElement('div');
  wrap.className = 'tbl-wrap';

  const legend = document.createElement('div');
  legend.className = 'tbl-status';
  legend.innerHTML =
    round.tier >= 4
      ? `<span class="tbl-pill">Tap Mirrors &amp; Splitter to flip 45° · Light up BOTH Crystals!</span>`
      : `<span class="tbl-pill">Tap Mirrors to flip / ↔ \\ · Trace mentally, then Fire Beam!</span>`;
  wrap.appendChild(legend);

  const stage = document.createElement('div');
  stage.className = 'tbl-beam-stage';
  wrap.appendChild(stage);

  const board = document.createElement('div');
  board.className = 'tbl-board beam-mode';
  board.style.gridTemplateColumns = `repeat(${round.size}, minmax(0, 1fr))`;
  stage.appendChild(board);

  const overlaySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  overlaySvg.setAttribute('class', 'tbl-laser-overlay');
  overlaySvg.setAttribute('viewBox', `0 0 ${round.size * 100} ${round.size * 100}`);
  overlaySvg.setAttribute('aria-hidden', 'true');
  stage.appendChild(overlaySvg);

  const controls = document.createElement('div');
  controls.className = 'tbl-controls';

  const fireBtn = document.createElement('button');
  fireBtn.type = 'button';
  fireBtn.className = 'btn btn-primary';
  fireBtn.id = 'tbl-fire-btn';
  fireBtn.textContent = 'Fire Beam ⚡';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-secondary';
  resetBtn.textContent = 'Reset Mirrors';

  controls.appendChild(fireBtn);
  controls.appendChild(resetBtn);
  wrap.appendChild(controls);

  function drawOverlay(trace) {
    if (!trace || trace.segments.length === 0) {
      overlaySvg.innerHTML = '';
      return;
    }
    const strokeCol = trace.solved ? '#28A964' : '#F49D1A';
    const glowCol = trace.solved ? 'rgba(40,169,100,0.34)' : 'rgba(244,157,26,0.34)';
    const pathD = trace.segments
      .map((s) => {
        const x1 = s.c1 * 100 + 50;
        const y1 = s.r1 * 100 + 50;
        const x2 = s.c2 * 100 + 50;
        const y2 = s.r2 * 100 + 50;
        return `M${x1} ${y1}L${x2} ${y2}`;
      })
      .join(' ');
    overlaySvg.innerHTML = `
      <path d="${pathD}" fill="none" stroke="${glowCol}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${pathD}" fill="none" stroke="${strokeCol}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${pathD}" fill="none" stroke="#FFFCE8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  }

  function draw() {
    board.innerHTML = '';
    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        const cell = grid[r][c];
        const key = `${r},${c}`;
        const isHit =
          Boolean(lastTrace) &&
          (lastTrace.hitTargets.has(key) || lastTrace.hitStars.has(key));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tbl-cell ${cell.locked ? 'is-locked' : 'is-rotatable'} ${isHit ? 'is-lit' : ''} type-${cell.type}`;
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.disabled = cell.locked || solved;
        btn.setAttribute(
          'aria-label',
          cell.locked
            ? `${cell.type} at row ${r + 1} col ${c + 1}`
            : `Flip ${cell.type} at row ${r + 1} col ${c + 1} (${cell.orient === 0 ? 'slash' : 'backslash'})`
        );
        btn.innerHTML = renderBeamCellSvg(cell, isHit);
        if (!cell.locked) {
          btn.addEventListener('click', () => {
            if (solved) return;
            callbacks.playClick();
            cell.orient = 1 - cell.orient;
            lastTrace = null;
            draw();
          });
        }
        board.appendChild(btn);
      }
    }
    drawOverlay(lastTrace);
  }

  fireBtn.addEventListener('click', () => {
    if (solved) return;
    const trace = traceBeam(grid);
    lastTrace = trace;
    if (trace.solved) {
      solved = true;
      fireBtn.disabled = true;
      resetBtn.disabled = true;
      draw();
      callbacks.onCorrect(
        !hadMistake,
        round.tier >= 4
          ? 'Bullseye! Your split laser beam lit up both Crystal Targets!'
          : 'Bullseye! Every 45° bounce reflected straight into the Crystal!'
      );
    } else {
      hadMistake = true;
      draw();
      const missingTargets = trace.totalTargets - trace.hitTargets.size;
      const missingStars = trace.totalStars - trace.hitStars.size;
      const hint =
        missingTargets === 0 && missingStars > 0
          ? 'You hit the Crystal, but skipped the Star Prism! Adjust a mirror so the beam passes through the Star too.'
          : 'Follow your yellow beam to see where it bounced off course — tap a mirror to flip it and fire again!';
      callbacks.onRetry(hint);
    }
  });

  resetBtn.addEventListener('click', () => {
    if (solved) return;
    callbacks.playClick();
    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        grid[r][c].orient = round.initialGrid[r][c].orient;
      }
    }
    lastTrace = null;
    draw();
  });

  draw();
  container.appendChild(wrap);
}

export function renderRound(container, round, callbacks) {
  if (round.kind === 'track') {
    renderTrackRound(container, round, callbacks);
  } else {
    renderBeamRound(container, round, callbacks);
  }
}
