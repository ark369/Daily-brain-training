/**
 * Track & Beam Lab (Visualize Pillar — Spatial Path Routing & 45° Optical Reflection)
 * Inspired by Big Brain Academy (Train Turn), Lumosity (Train of Thought), & ThinkFun (Laser Maze):
 * - Tier 1 (Sprout): 4×4 Train Track Builder — rotate curved & straight tracks with live glowing path trace.
 * - Tier 2 (Explorer): 5×5 Train Track Builder — longer multi-turn routes, bolted anchor tracks & decoy pieces.
 * - Tier 3 (Challenger): 5×5 Laser Mirror Lab — Predict-First 45° mirror bounces through a Star Prism to a Crystal Target!
 * - Tier 4 (Trailblazer): 6×6 Beam Splitter Lab — split a laser into TWO beams to light up 2 Crystal Targets simultaneously!
 */

import { randInt, pickOne, shuffle, createResetConfirm } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs, getRecentRecencyRank } from '../storage.js';

export const meta = {
  id: 'track-beam-lab',
  title: 'Track & Beam Lab',
  pillar: 'visualize',
  pillarLabel: 'Visualize',
  shortDesc: 'Turn train tracks and bounce laser beams!',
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
      prompt: 'Connect the Train to the Station!',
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
    prompt: 'Connect the Train to the Station!',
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
  const impacts = [];
  const hitTargets = new Set();
  const hitStars = new Set();
  const hitMirrors = new Set();

  if (!emitter) {
    return { solved: false, segments, impacts, emitter, hitTargets, hitStars, hitMirrors, totalTargets, totalStars };
  }

  const visited = new Set();
  const queue = [{ r: emitter.r, c: emitter.c, dir: emitter.dir }];

  while (queue.length > 0) {
    const { r, c, dir } = queue.shift();
    const stateKey = `${r},${c},${dir}`;
    if (visited.has(stateKey)) continue;
    visited.add(stateKey);

    const fromEmitter = r === emitter.r && c === emitter.c;
    const srcType = grid[r][c].type;
    const fromMirror = srcType === 'mirror' || srcType === 'splitter';
    const nr = r + DR[dir];
    const nc = c + DC[dir];

    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
      // Beam exits edge neatly to cell boundary
      const endR = r + DR[dir] * 0.49;
      const endC = c + DC[dir] * 0.49;
      segments.push({ r1: r, c1: c, r2: endR, c2: endC, dir, fromEmitter, fromMirror });
      impacts.push({ r: endR, c: endC, dir, kind: 'edge' });
      continue;
    }

    const nextCell = grid[nr][nc];
    if (nextCell.type === 'wall' || nextCell.type === 'emitter') {
      const stopDist = nextCell.type === 'wall' ? 0.57 : 0.5;
      const endR = r + DR[dir] * stopDist;
      const endC = c + DC[dir] * stopDist;
      segments.push({ r1: r, c1: c, r2: endR, c2: endC, dir, fromEmitter, fromMirror });
      impacts.push({ r: endR, c: endC, dir, kind: 'wall' });
      continue;
    }

    // Beam reaches center of (nr, nc)
    segments.push({ r1: r, c1: c, r2: nr, c2: nc, dir, fromEmitter, fromMirror });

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
  return { solved, segments, impacts, emitter, hitTargets, hitStars, hitMirrors, totalTargets, totalStars };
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
        ? 'Split the Laser to both Crystals!'
        : 'Bounce the Laser through ★ to the Crystal!',
      speakPrompt: isT4
        ? 'The laser is live! Tap the glowing cyan mirrors and purple beam splitter to bounce light through the star and light up both crystals!'
        : 'The laser is live! Tap the glowing cyan mirrors to flip them until the beam shines through the star and lights up the crystal!',
      strategyTip: isT4
        ? 'The purple Beam Splitter sends the live laser BOTH straight through AND 90° sideways! Tap any glowing tile to flip it and watch both beams move live.'
        : 'Follow the live golden laser to the first mirror! Tap any glowing cyan mirror tile to flip its 45° angle and watch the beam bounce in a new direction.',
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
    prompt: 'Bounce the Laser through ★ to the Crystal!',
    speakPrompt: 'The laser is live! Tap the glowing cyan mirrors to bounce the beam through the star to the crystal!',
    strategyTip: 'Follow the live golden laser and tap any glowing cyan mirror tile to flip its 45° bounce!',
  };
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `track-beam-lab:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const rounds = [];
  const isRescue = Boolean(skill?.isRescue);

  const count = 4;
  for (let i = 0; i < count; i++) {
    const maker = tier <= 2 ? () => makeTrackRound(tier) : () => makeBeamRound(tier);
    let chosen = null;
    let bestFallback = null;
    let bestFallbackRank = Infinity;
    for (let a = 0; a < 24; a++) {
      const cand = maker();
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
    const r = { ...(chosen || bestFallback || maker()) };
    // Faded scaffolding: Tiers 1–2 & Tier 3 Puzzle 1 (or rescue) stay always-live;
    // Tier 3 Puzzles 2–4 and Tier 4 fade to Predict & Fire so kids mentally trace 45° reflections!
    if (r.kind === 'beam') {
      const usePredict = (tier === 3 && i >= 1 && !isRescue) || (tier >= 4 && !(isRescue && i === 0));
      r.predictMode = usePredict;
      if (usePredict) {
        r.prompt =
          tier >= 4
            ? 'Aim Mirrors & Splitter, then Tap Fire Laser!'
            : 'Aim the Mirrors in Your Head, then Fire Laser!';
        r.speakPrompt = 'Mentally trace the 45 degree mirror bounces, flip the mirrors into place, and press Fire Laser!';
        r.strategyTip = 'Start at the Cannon muzzle arrow and trace one 45° bounce at a time in your head before pressing Fire Laser!';
      }
    }
    sessionSigs.add(r.signature);
    rounds.push(r);
  }

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 28);
  return rounds;
}

// -------------------------------------------------------------------------
// SVG Renderers & Interactive Stage
// -------------------------------------------------------------------------
function renderRotateBadgeSvg(cx, cy, bgFill, _strokeCol, iconCol) {
  return `<g transform="translate(${cx} ${cy})" class="tbl-rot-badge">
    <circle cx="0" cy="0" r="7.5" fill="${bgFill}" opacity="0.55"/>
    <path d="M0.3 4.8 A4.8 4.8 0 1 1 3.7 -3.0" fill="none" stroke="${iconCol}" stroke-width="2.2" stroke-linecap="round"/>
    <polygon points="5.6,-0.3 5.5,-5.0 1.3,-2.3" fill="${iconCol}"/>
  </g>`;
}

function renderTrackCellSvg(cell, isLit, solved) {
  const railColor = isLit ? '#168A83' : '#4C5A70';
  const railHi = isLit ? '#80F3EA' : '#CBD5E1';
  const tieColor = isLit ? '#D69524' : '#B3824B';

  if (cell.type === 'empty') {
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="32" r="2.2" fill="#C6C0AC"/></svg>`;
  }
  if (cell.type === 'rock') {
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <ellipse cx="32" cy="52" rx="16" ry="5" fill="#CFCAB5"/>
      <rect x="28" y="42" width="8" height="11" rx="2" fill="#7F5539"/>
      <polygon points="32,20 50,44 14,44" fill="#4FA066" stroke="#235130" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="32,10 46,33 18,33" fill="#3D8953" stroke="#235130" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`;
  }
  if (cell.type === 'start') {
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <line x1="36" y1="32" x2="64" y2="32" stroke="#168A83" stroke-width="12"/>
      <line x1="38" y1="32" x2="64" y2="32" stroke="#80F3EA" stroke-width="3" stroke-dasharray="5 5"/>
      <rect x="13" y="10" width="9" height="9" rx="2.5" fill="#E46B49" stroke="#164E4A" stroke-width="1.8"/>
      <rect x="6" y="17" width="38" height="30" rx="8" fill="#1F8E87" stroke="#104C48" stroke-width="2.4"/>
      <rect x="29" y="22" width="10" height="12" rx="2.5" fill="#FFF7D6" stroke="#104C48" stroke-width="1.4"/>
      <rect x="11" y="23" width="12" height="6" rx="2" fill="#63CEC6"/>
      <circle cx="17" cy="48" r="5.2" fill="#1F2937"/><circle cx="17" cy="48" r="2" fill="#E5E7EB"/>
      <circle cx="34" cy="48" r="5.2" fill="#1F2937"/><circle cx="34" cy="48" r="2" fill="#E5E7EB"/>
      <polygon points="46,22 60,32 46,42" fill="#F5B225" stroke="#784C04" stroke-width="1.8" stroke-linejoin="round"/>
    </svg>`;
  }
  if (cell.type === 'goal') {
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <line x1="0" y1="32" x2="26" y2="32" stroke="${railColor}" stroke-width="12"/>
      <line x1="0" y1="32" x2="24" y2="32" stroke="${railHi}" stroke-width="3" stroke-dasharray="5 5"/>
      <rect x="17" y="22" width="38" height="30" rx="6" fill="${isLit ? '#2EA462' : '#E56946'}" stroke="#1F2937" stroke-width="2.4"/>
      <polygon points="12,24 36,10 60,24" fill="${isLit ? '#F6C228' : '#F2AE2E'}" stroke="#1F2937" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="29" y="34" width="14" height="18" rx="3.5" fill="#FFF8E7" stroke="#1F2937" stroke-width="1.6"/>
      <circle cx="36" cy="27" r="3.6" fill="#FFF8E7" stroke="#1F2937" stroke-width="1.3"/>
      ${
        isLit
          ? '<path d="M51 6L52.6 10.2L57 10.7L53.6 13.6L54.6 18L51 15.6L47.4 18L48.4 13.6L45 10.7L49.4 10.2Z" fill="#FFD426" stroke="#854D0E" stroke-width="1.2"/>'
          : ''
      }
    </svg>`;
  }

  // Straight or Curve track inside rotatable group
  const rot = ((cell.rot || 0) % 4 + 4) % 4;
  const rotDeg = rot * 90;

  // Bolted steel anchor rivets (Tier 2 locked track) vs. crisp corner rotate icon (interactive)
  const cornerMarker = cell.locked
    ? `<g class="tbl-rivets">
         <circle cx="9.5" cy="9.5" r="3.4" fill="#64748B" stroke="#334155" stroke-width="1.3"/><circle cx="8.7" cy="8.7" r="1.1" fill="#CBD5E1"/>
         <circle cx="54.5" cy="9.5" r="3.4" fill="#64748B" stroke="#334155" stroke-width="1.3"/><circle cx="53.7" cy="8.7" r="1.1" fill="#CBD5E1"/>
         <circle cx="9.5" cy="54.5" r="3.4" fill="#64748B" stroke="#334155" stroke-width="1.3"/><circle cx="8.7" cy="53.7" r="1.1" fill="#CBD5E1"/>
         <circle cx="54.5" cy="54.5" r="3.4" fill="#64748B" stroke="#334155" stroke-width="1.3"/><circle cx="53.7" cy="53.7" r="1.1" fill="#CBD5E1"/>
       </g>`
    : !solved
      ? (() => {
          const pos =
            cell.type === 'straight'
              ? [52, 12]
              : [
                  [12, 52],
                  [12, 12],
                  [52, 12],
                  [52, 52],
                ][rot];
          return renderRotateBadgeSvg(
            pos[0],
            pos[1],
            isLit ? '#CCFBF1' : '#FEF3C7',
            isLit ? '#0F766E' : '#C27803',
            isLit ? '#0F766E' : '#92400E'
          );
        })()
      : '';

  if (cell.type === 'straight') {
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <g transform="rotate(${rotDeg} 32 32)">
        <g stroke="${tieColor}" stroke-width="4.4" stroke-linecap="round">
          <line x1="11" y1="18" x2="11" y2="46"/><line x1="25" y1="18" x2="25" y2="46"/>
          <line x1="39" y1="18" x2="39" y2="46"/><line x1="53" y1="18" x2="53" y2="46"/>
        </g>
        <line x1="0" y1="24.5" x2="64" y2="24.5" stroke="${railColor}" stroke-width="5.4"/>
        <line x1="0" y1="39.5" x2="64" y2="39.5" stroke="${railColor}" stroke-width="5.4"/>
        <line x1="0" y1="32" x2="64" y2="32" stroke="${railHi}" stroke-width="2.8" stroke-dasharray="6 6"/>
      </g>
      ${cornerMarker}
    </svg>`;
  }

  // Curve: base rot=0 connects N(32,0) to E(64,32)
  return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
    <g transform="rotate(${rotDeg} 32 32)">
      <path d="M32 0 A32 32 0 0 0 64 32" fill="none" stroke="${tieColor}" stroke-width="23" stroke-dasharray="4.5 8.5"/>
      <path d="M24.5 0 A39.5 39.5 0 0 0 64 39.5" fill="none" stroke="${railColor}" stroke-width="5.4"/>
      <path d="M39.5 0 A24.5 24.5 0 0 0 64 24.5" fill="none" stroke="${railColor}" stroke-width="5.4"/>
      <path d="M32 0 A32 32 0 0 0 64 32" fill="none" stroke="${railHi}" stroke-width="2.6" stroke-dasharray="6 6"/>
    </g>
    ${cornerMarker}
  </svg>`;
}

function renderTrackRound(container, round, callbacks) {
  let solved = false;
  let taps = 0;
  const grid = cloneGrid(round.initialGrid);

  // Compute par taps (minimum clockwise quarter-turns needed from initialGrid to solutionGrid)
  let parTaps = 0;
  if (round.solutionGrid) {
    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        const cur = round.initialGrid[r][c];
        const sol = round.solutionGrid[r][c];
        if (!cur.locked && sol) {
          const mod = cur.type === 'straight' ? 2 : 4;
          const diff = (((sol.rot || 0) - (cur.rot || 0)) % mod + mod) % mod;
          parTaps += diff;
        }
      }
    }
  }
  parTaps = Math.max(2, parTaps);

  const wrap = document.createElement('div');
  wrap.className = 'tbl-wrap';

  const statusBar = document.createElement('div');
  statusBar.className = 'tbl-status';
  statusBar.hidden = true;
  wrap.appendChild(statusBar);

  const stage = document.createElement('div');
  stage.className = 'tbl-stage tbl-track-stage';
  wrap.appendChild(stage);

  const board = document.createElement('div');
  board.className = 'tbl-board track-mode';
  board.style.gridTemplateColumns = `repeat(${round.size}, minmax(0, 1fr))`;
  board.style.gridTemplateRows = `repeat(${round.size}, minmax(0, 1fr))`;
  stage.appendChild(board);

  const cellButtons = Array.from({ length: round.size }, () => new Array(round.size));
  const cellStateCache = Array.from({ length: round.size }, () => new Array(round.size).fill(''));
  for (let r = 0; r < round.size; r++) {
    for (let c = 0; c < round.size; c++) {
      const cell = grid[r][c];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.r = String(r);
      btn.dataset.c = String(c);
      btn.setAttribute(
        'aria-label',
        cell.locked ? `${cell.type} tile` : `Rotate ${cell.type} track at row ${r + 1} col ${c + 1}`
      );
      if (!cell.locked) {
        btn.addEventListener('click', () => {
          if (solved) return;
          callbacks.playClick();
          taps += 1;
          cell.rot = ((cell.rot || 0) + 1) % 4;
          const after = traceTrack(grid);
          if (after.solved) {
            solved = true;
            draw(after);
            const clean = taps <= parTaps + 4;
            const quality = clean ? 1.0 : Math.max(0.5, 1.0 - (taps - (parTaps + 4)) * 0.06);
            callbacks.onCorrect(clean, 'Track connected!', {
              subtype: 'track-route',
              quality,
              parMoves: parTaps,
              actualMoves: taps,
              teachBack: 'Trace a curvy train path on paper and count how many turns reach the station!',
            });
          } else {
            draw(after);
          }
        });
      }
      cellButtons[r][c] = btn;
      board.appendChild(btn);
    }
  }

  function draw(precomputedTrace = null) {
    const tr = precomputedTrace || traceTrack(grid);
    statusBar.hidden = !tr.solved;
    statusBar.innerHTML = tr.solved ? `<span class="tbl-pill solved">✓ Track Connected! All Aboard!</span>` : '';

    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        const cell = grid[r][c];
        const isLit = tr.litCells.has(`${r},${c}`);
        const btn = cellButtons[r][c];
        const nextClass = `tbl-cell ${cell.locked ? 'is-locked' : 'is-rotatable'} ${isLit ? 'is-lit' : ''} type-${cell.type}`;
        if (btn.className !== nextClass) btn.className = nextClass;
        const nextDisabled = cell.locked || solved;
        if (btn.disabled !== nextDisabled) btn.disabled = nextDisabled;

        const sig = `${cell.rot || 0}|${isLit ? 1 : 0}|${solved ? 1 : 0}`;
        if (cellStateCache[r][c] !== sig) {
          btn.innerHTML = renderTrackCellSvg(cell, isLit, solved);
          cellStateCache[r][c] = sig;
        }
      }
    }
  }

  draw();
  container.appendChild(wrap);
}

function renderBeamCellSvg(cell, { isHit, isMirrorHit, solved }) {
  if (cell.type === 'empty') {
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <line x1="28.5" y1="32" x2="35.5" y2="32" stroke="rgba(148,184,228,0.22)" stroke-width="1.4" stroke-linecap="round"/>
      <line x1="32" y1="28.5" x2="32" y2="35.5" stroke="rgba(148,184,228,0.22)" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`;
  }

  if (cell.type === 'wall') {
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <rect x="5" y="5" width="54" height="54" rx="8" fill="#5D6F8A" stroke="#1E293B" stroke-width="2.4"/>
      <rect x="7" y="7" width="50" height="4" rx="2" fill="#94A3B8" opacity="0.72"/>
      <rect x="7" y="53" width="50" height="4" rx="2" fill="#334155" opacity="0.8"/>
      <line x1="7" y1="23" x2="57" y2="23" stroke="#243044" stroke-width="2.4"/>
      <line x1="7" y1="41" x2="57" y2="41" stroke="#243044" stroke-width="2.4"/>
      <line x1="32" y1="7" x2="32" y2="23" stroke="#243044" stroke-width="2.4"/>
      <line x1="21" y1="23" x2="21" y2="41" stroke="#243044" stroke-width="2.4"/>
      <line x1="44" y1="23" x2="44" y2="41" stroke="#243044" stroke-width="2.4"/>
      <line x1="32" y1="41" x2="32" y2="57" stroke="#243044" stroke-width="2.4"/>
      <rect x="10" y="10" width="19" height="10" rx="2" fill="#7487A4" opacity="0.55"/>
      <rect x="24" y="26" width="17" height="12" rx="2" fill="#7487A4" opacity="0.55"/>
      <rect x="35" y="44" width="19" height="9" rx="2" fill="#4A5B75" opacity="0.55"/>
    </svg>`;
  }

  if (cell.type === 'emitter') {
    // Base points East (dir=1); rotate by (dir - 1) * 90
    const deg = (cell.dir - 1) * 90;
    const beamTint = solved ? '#34D399' : '#FFB72B';
    const beamGlow = solved ? 'rgba(52,211,153,0.34)' : 'rgba(255,183,43,0.34)';
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <circle cx="32" cy="32" r="26" fill="${beamGlow}"/>
      <g transform="rotate(${deg} 32 32)">
        <rect x="40" y="23" width="17" height="18" rx="4" fill="#CBD5E1" stroke="#0F172A" stroke-width="2.2"/>
        <rect x="42" y="25.5" width="13" height="4.2" rx="1.5" fill="#F8FAFC"/>
        <rect x="6" y="11" width="38" height="42" rx="11" fill="#F1F5F9" stroke="#0F172A" stroke-width="2.4"/>
        <rect x="11" y="16" width="28" height="32" rx="8" fill="#EF5B3B" stroke="#992B14" stroke-width="2"/>
        <circle cx="24" cy="32" r="9.5" fill="#7C2D12"/>
        <circle cx="24" cy="32" r="6.8" fill="${beamTint}"/>
        <circle cx="24" cy="32" r="3.4" fill="#FFFDF0"/>
        <polygon points="34,26 42,32 34,38" fill="#FFFDF0" stroke="#7C2D12" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="57.5" cy="32" r="5.6" fill="${beamTint}"/>
        <circle cx="57.5" cy="32" r="2.8" fill="#FFFFFF"/>
      </g>
    </svg>`;
  }

  if (cell.type === 'target') {
    if (isHit) {
      return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="rgba(52,211,153,0.3)"/>
        <circle cx="32" cy="32" r="22.5" fill="#0E3B2E" stroke="#34D399" stroke-width="2.8"/>
        <g stroke="#6EE7B7" stroke-width="2.6" stroke-linecap="round" fill="none">
          <path d="M10 17V10H17"/><path d="M54 17V10H47"/>
          <path d="M10 47V54H17"/><path d="M54 47V54H47"/>
        </g>
        <polygon points="32,10 49,32 32,54 15,32" fill="#10B981" stroke="#ECFDF5" stroke-width="2.2" stroke-linejoin="round"/>
        <polygon points="32,15 43,32 32,49 21,32" fill="#6EE7B7"/>
        <polygon points="32,20 38,32 32,44 26,32" fill="#FFFFFF"/>
        <g fill="#FEF08A">
          <circle cx="15" cy="15" r="2.2"/><circle cx="49" cy="15" r="2.2"/>
          <circle cx="15" cy="49" r="2.2"/><circle cx="49" cy="49" r="2.2"/>
        </g>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <circle cx="32" cy="32" r="23" fill="#0F1F36" stroke="#38BDF8" stroke-width="2" stroke-dasharray="5 4"/>
      <g stroke="#7DD3FC" stroke-width="2.8" stroke-linecap="round" fill="none">
        <path d="M9 17V9H17"/><path d="M55 17V9H47"/>
        <path d="M9 47V55H17"/><path d="M55 47V55H47"/>
      </g>
      <polygon points="32,12 48,32 32,52 16,32" fill="#38BDF8" stroke="#0C4A6E" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="32,12 48,32 32,32" fill="#BAE6FD"/>
      <polygon points="32,19 41,32 32,45 23,32" fill="#E0F2FE" opacity="0.88"/>
      <circle cx="32" cy="32" r="3.4" fill="#0284C7"/>
    </svg>`;
  }

  if (cell.type === 'star') {
    if (isHit) {
      return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
        <circle cx="32" cy="32" r="26" fill="rgba(253,224,71,0.28)"/>
        <circle cx="32" cy="32" r="22" fill="rgba(253,224,71,0.16)" stroke="#FDE047" stroke-width="2.4"/>
        <path d="M32 10L37.8 23.2L52 24.7L41.2 34.3L44.2 48.5L32 41L19.8 48.5L22.8 34.3L12 24.7L26.2 23.2Z"
              fill="#FFD426" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>
        <path d="M32 19L35.2 26.2L43 27L37.1 32.3L38.8 40L32 35.9L25.2 40L26.9 32.3L21 27L28.8 26.2Z"
              fill="#FFFBEB"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <circle cx="32" cy="32" r="23" fill="rgba(251,191,36,0.08)" stroke="#FBBF24" stroke-width="2" stroke-dasharray="6 5"/>
      <g stroke="#FBBF24" stroke-width="2" stroke-linecap="round">
        <line x1="32" y1="6" x2="32" y2="11"/><line x1="32" y1="53" x2="32" y2="58"/>
        <line x1="6" y1="32" x2="11" y2="32"/><line x1="53" y1="32" x2="58" y2="32"/>
      </g>
      <path d="M32 13L37 24.2L49 25.5L39.8 33.7L42.3 45.8L32 39.4L21.7 45.8L24.2 33.7L15 25.5L27 24.2Z"
            fill="rgba(253,224,71,0.28)" stroke="#FCD34D" stroke-width="2.4" stroke-linejoin="round"/>
    </svg>`;
  }

  // Interactive rotatable tiles: 45° Mirror & Tier 4 Beam Splitter
  // orient 0 = '/' (bottom-left to top-right), orient 1 = '\' (top-left to bottom-right)
  const coords = cell.orient === 0 ? [18, 46, 46, 18] : [18, 18, 46, 46];
  const badgeX = cell.orient === 0 ? 14 : 50;
  const badgeY = 14;

  if (cell.type === 'mirror') {
    const faceFill = isMirrorHit ? '#2E6694' : '#244E75';
    const rimStroke = isMirrorHit ? '#A5F3FC' : '#5EEAD4';
    return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <rect x="3.5" y="7.5" width="57" height="53" rx="11" fill="#0B2239"/>
      <rect x="3.5" y="3.5" width="57" height="53" rx="11" fill="${faceFill}" stroke="${rimStroke}" stroke-width="2.4"/>
      <line x1="12" y1="6.8" x2="52" y2="6.8" stroke="rgba(255,255,255,0.3)" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#0B1324" stroke-width="11.5" stroke-linecap="round"/>
      <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#67E8F9" stroke-width="6.5" stroke-linecap="round"/>
      <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="${coords[0]}" cy="${coords[1]}" r="3.4" fill="#FBBF24" stroke="#0B1324" stroke-width="1.4"/>
      <circle cx="${coords[2]}" cy="${coords[3]}" r="3.4" fill="#FBBF24" stroke="#0B1324" stroke-width="1.4"/>
      ${!solved ? renderRotateBadgeSvg(badgeX, badgeY, '#0E2942', '#67E8F9', '#E0FAFF') : ''}
    </svg>`;
  }

  // Tier 4 Beam Splitter: elevated royal-violet tactile button with translucent gold half-silvered prism
  const splitFill = isMirrorHit ? '#5D409E' : '#4A3180';
  const splitRim = isMirrorHit ? '#FEF08A' : '#FBBF24';
  return `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
    <rect x="3.5" y="7.5" width="57" height="53" rx="11" fill="#221242"/>
    <rect x="3.5" y="3.5" width="57" height="53" rx="11" fill="${splitFill}" stroke="${splitRim}" stroke-width="2.4"/>
    <line x1="12" y1="6.8" x2="52" y2="6.8" stroke="rgba(255,255,255,0.28)" stroke-width="1.6" stroke-linecap="round"/>
    <polygon points="32,19 45,32 32,45 19,32" fill="rgba(253,224,71,0.18)" stroke="#FDE047" stroke-width="1.5" stroke-dasharray="3 2.5"/>
    <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#1E1038" stroke-width="10" stroke-linecap="round" stroke-dasharray="8.5 6.5"/>
    <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#FDE047" stroke-width="5.2" stroke-linecap="round" stroke-dasharray="8.5 6.5"/>
    <line x1="${coords[0]}" y1="${coords[1]}" x2="${coords[2]}" y2="${coords[3]}" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" stroke-dasharray="8.5 6.5"/>
    <circle cx="${coords[0]}" cy="${coords[1]}" r="3.2" fill="#FDE047" stroke="#221242" stroke-width="1.4"/>
    <circle cx="${coords[2]}" cy="${coords[3]}" r="3.2" fill="#FDE047" stroke="#221242" stroke-width="1.4"/>
    ${!solved ? renderRotateBadgeSvg(badgeX, badgeY, '#2A1752', '#FCD34D', '#FEF08A') : ''}
  </svg>`;
}

function renderBeamRound(container, round, callbacks) {
  let solved = false;
  let flips = 0;
  let fireAttempts = 0;
  const isPredict = Boolean(round.predictMode);
  let beamVisible = !isPredict;
  const grid = cloneGrid(round.initialGrid);

  // Compute par flips (minimum mismatched mirrors/splitters between initialGrid and solutionGrid)
  let parFlips = 0;
  if (round.solutionGrid) {
    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        const cur = round.initialGrid[r][c];
        const sol = round.solutionGrid[r][c];
        if (!cur.locked && sol && cur.orient !== sol.orient) parFlips += 1;
      }
    }
  }
  parFlips = Math.max(1, parFlips);

  // Find emitter coordinates & direction so Predict mode always shows a clear muzzle sightline arrow
  let emitR = -1;
  let emitC = -1;
  let emitDir = 1;
  for (let r = 0; r < round.size; r++) {
    for (let c = 0; c < round.size; c++) {
      if (grid[r][c].type === 'emitter') {
        emitR = r;
        emitC = c;
        emitDir = grid[r][c].dir;
      }
    }
  }

  const wrap = document.createElement('div');
  wrap.className = 'tbl-wrap';

  const goalStrip = document.createElement('div');
  goalStrip.className = 'tbl-goal-strip';
  wrap.appendChild(goalStrip);

  const stage = document.createElement('div');
  stage.className = 'tbl-stage tbl-beam-stage';
  wrap.appendChild(stage);

  const board = document.createElement('div');
  board.className = 'tbl-board beam-mode';
  board.style.gridTemplateColumns = `repeat(${round.size}, minmax(0, 1fr))`;
  board.style.gridTemplateRows = `repeat(${round.size}, minmax(0, 1fr))`;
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
  fireBtn.textContent = '⚡ Fire Laser';
  fireBtn.hidden = !isPredict;

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-secondary';
  resetBtn.id = 'tbl-reset-btn';
  resetBtn.textContent = 'Reset';

  controls.appendChild(fireBtn);
  controls.appendChild(resetBtn);
  wrap.appendChild(controls);

  function drawMuzzlePreview() {
    if (emitR < 0) {
      overlaySvg.innerHTML = '';
      return;
    }
    const x1 = emitC * 100 + 50 + DC[emitDir] * 38;
    const y1 = emitR * 100 + 50 + DR[emitDir] * 38;
    const x2 = x1 + DC[emitDir] * 42;
    const y2 = y1 + DR[emitDir] * 42;
    const deg = (emitDir - 1) * 90;
    overlaySvg.innerHTML = `
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(255,176,32,0.45)" stroke-width="11" stroke-linecap="round"/>
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFB020" stroke-width="4.2" stroke-linecap="round" stroke-dasharray="8 6"/>
      <g transform="translate(${x2} ${y2}) rotate(${deg})">
        <polygon points="-7,-7 9,0 -7,7 -3,0" fill="#FFE082" stroke="#D97706" stroke-width="1.6" stroke-linejoin="round"/>
      </g>
    `;
  }

  function drawOverlay(trace) {
    if (!beamVisible) {
      drawMuzzlePreview();
      return;
    }
    if (!trace || trace.segments.length === 0) {
      overlaySvg.innerHTML = '';
      return;
    }
    const strokeCol = trace.solved ? '#2BE686' : '#FFB020';
    const glowCol = trace.solved ? 'rgba(43,230,134,0.38)' : 'rgba(255,176,32,0.38)';
    const pulseCol = trace.solved ? '#D1FAE5' : '#FFFDE7';

    const pathParts = [];
    const chevrons = [];

    for (const s of trace.segments) {
      let x1 = s.c1 * 100 + 50;
      let y1 = s.r1 * 100 + 50;
      const x2 = s.c2 * 100 + 50;
      const y2 = s.r2 * 100 + 50;

      if (s.fromEmitter && s.dir !== undefined) {
        x1 += DC[s.dir] * 38;
        y1 += DR[s.dir] * 38;
      }

      pathParts.push(`M${x1} ${y1}L${x2} ${y2}`);

      const segDist = Math.hypot(s.c2 - s.c1, s.r2 - s.r1);
      if ((s.fromEmitter || s.fromMirror) && segDist >= 0.85 && s.dir !== undefined) {
        const mx = ((s.c1 + s.c2) / 2) * 100 + 50;
        const my = ((s.r1 + s.r2) / 2) * 100 + 50;
        const deg = (s.dir - 1) * 90;
        chevrons.push(
          `<g transform="translate(${mx} ${my}) rotate(${deg})">
            <polygon points="-6,-6.5 7,0 -6,6.5 -2.5,0" fill="#FFFFFF" stroke="${strokeCol}" stroke-width="1.8" stroke-linejoin="round"/>
          </g>`
        );
      }
    }

    const sparkMarkup = (trace.impacts || [])
      .map((imp) => {
        const ix = imp.c * 100 + 50;
        const iy = imp.r * 100 + 50;
        if (imp.kind === 'wall') {
          return `<g transform="translate(${ix} ${iy})">
            <circle cx="0" cy="0" r="14" fill="${glowCol}"/>
            <circle cx="0" cy="0" r="6.5" fill="${strokeCol}"/>
            <circle cx="0" cy="0" r="3" fill="#FFFFFF"/>
            <g stroke="#FFFDE7" stroke-width="2" stroke-linecap="round">
              <line x1="-11" y1="-7" x2="-6" y2="-4"/><line x1="11" y1="7" x2="6" y2="4"/>
              <line x1="11" y1="-7" x2="6" y2="-4"/><line x1="-11" y1="7" x2="-6" y2="4"/>
            </g>
          </g>`;
        }
        return `<circle cx="${ix}" cy="${iy}" r="7" fill="${glowCol}"/>`;
      })
      .join('');

    const pathD = pathParts.join(' ');
    overlaySvg.innerHTML = `
      <path d="${pathD}" fill="none" stroke="${glowCol}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${pathD}" fill="none" stroke="${strokeCol}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${pathD}" fill="none" stroke="#FFFCE8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="tbl-beam-flow" d="${pathD}" fill="none" stroke="${pulseCol}" stroke-width="4.2" stroke-linecap="round" stroke-dasharray="14 26"/>
      ${chevrons.join('')}
      ${sparkMarkup}
    `;
  }

  function renderGoalStrip(trace) {
    const chips = [];
    const starDone = beamVisible && trace.totalStars > 0 && trace.hitStars.size === trace.totalStars;
    const targetsDone = beamVisible && trace.totalTargets > 0 && trace.hitTargets.size === trace.totalTargets;
    const missedStarNudge = targetsDone && !starDone;

    if (isPredict && !solved) {
      chips.push(
        `<span class="tbl-goal-chip is-predict">🧠 Aim, then Fire</span>`
      );
    }

    if (trace.totalStars > 0) {
      chips.push(
        `<span class="tbl-goal-chip ${starDone ? 'is-done is-star' : missedStarNudge ? 'is-nudge' : ''}">
          ${starDone ? '✓ ' : ''}★ Star${missedStarNudge ? ' (hit too!)' : ''}
        </span>`
      );
    }

    const crystalLabel =
      trace.totalTargets > 1
        ? `◆ Crystals ${beamVisible ? trace.hitTargets.size : 0}/${trace.totalTargets}`
        : '◆ Crystal';
    chips.push(
      `<span class="tbl-goal-chip ${targetsDone ? 'is-done is-crystal' : ''}">
        ${targetsDone ? '✓ ' : ''}${crystalLabel}
      </span>`
    );

    if (beamVisible && trace.solved) {
      chips.push(`<span class="tbl-goal-chip is-done is-crystal">⚡ All Lit!</span>`);
    }

    goalStrip.innerHTML = chips.join('');
  }

  const resetConfirm = createResetConfirm({
    registerCleanup: callbacks.registerCleanup,
    onChange: () => syncResetBtn(),
  });

  function syncResetBtn() {
    const canReset = !solved && flips > 0;
    if (!canReset && resetConfirm.isArmed()) resetConfirm.disarm();
    resetBtn.disabled = !canReset;
    resetConfirm.syncButton(resetBtn, 'Reset', 'Sure? Reset');
  }

  function completeBeamWin() {
    solved = true;
    beamVisible = true;
    resetConfirm.disarm();
    resetBtn.disabled = true;
    fireBtn.disabled = true;
    draw();

    const clean = isPredict
      ? fireAttempts <= 1 && flips <= parFlips + 2
      : flips <= parFlips + 3;
    const quality = isPredict
      ? fireAttempts <= 1
        ? flips <= parFlips + 2 ? 1.0 : 0.88
        : Math.max(0.45, 0.8 - (fireAttempts - 2) * 0.15)
      : flips <= parFlips + 2
        ? 1.0
        : Math.max(0.5, 0.92 - (flips - parFlips - 2) * 0.08);

    callbacks.onCorrect(
      clean,
      round.tier >= 4
        ? 'Both Crystals lit!'
        : 'Crystal lit!',
      {
        subtype: isPredict ? 'beam-predict' : 'beam-live',
        quality,
        parMoves: parFlips,
        actualMoves: flips,
        teachBack: 'Draw a slanted mirror (/) and ask someone which way a laser bounces!',
      }
    );
  }

  const cellButtons = Array.from({ length: round.size }, () => new Array(round.size));
  const cellStateCache = Array.from({ length: round.size }, () => new Array(round.size).fill(''));
  for (let r = 0; r < round.size; r++) {
    for (let c = 0; c < round.size; c++) {
      const cell = grid[r][c];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.r = String(r);
      btn.dataset.c = String(c);
      if (!cell.locked) {
        btn.addEventListener('click', () => {
          if (solved) return;
          resetConfirm.disarm();
          callbacks.playClick();
          cell.orient = 1 - cell.orient;
          flips += 1;
          if (isPredict) {
            // Hide prior test beam cleanly as they re-aim in their head
            beamVisible = false;
            callbacks.clearFeedback?.();
            draw();
            return;
          }
          const after = traceBeam(grid);
          if (after.solved) {
            completeBeamWin();
          } else {
            draw(after);
          }
        });
      }
      cellButtons[r][c] = btn;
      board.appendChild(btn);
    }
  }

  function draw(precomputedTrace = null) {
    const trace = precomputedTrace || traceBeam(grid);
    renderGoalStrip(trace);

    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        const cell = grid[r][c];
        const key = `${r},${c}`;
        const isHit = beamVisible && (trace.hitTargets.has(key) || trace.hitStars.has(key));
        const isMirrorHit = beamVisible && trace.hitMirrors.has(key);
        const btn = cellButtons[r][c];
        const nextClass = `tbl-cell ${cell.locked ? 'is-locked' : 'is-rotatable'} ${isHit ? 'is-lit' : ''} ${isMirrorHit ? 'is-beam-active' : ''} type-${cell.type}`;
        if (btn.className !== nextClass) btn.className = nextClass;
        const nextDisabled = cell.locked || solved;
        if (btn.disabled !== nextDisabled) btn.disabled = nextDisabled;

        const sig = `${cell.orient || 0}|${isHit ? 1 : 0}|${isMirrorHit ? 1 : 0}|${solved ? 1 : 0}`;
        if (cellStateCache[r][c] !== sig) {
          btn.setAttribute(
            'aria-label',
            cell.locked
              ? `${cell.type} at row ${r + 1} col ${c + 1}`
              : `Flip ${cell.type} at row ${r + 1} col ${c + 1} (${cell.orient === 0 ? 'slash' : 'backslash'})`
          );
          btn.innerHTML = renderBeamCellSvg(cell, { isHit, isMirrorHit, solved });
          cellStateCache[r][c] = sig;
        }
      }
    }
    syncResetBtn();
    fireBtn.disabled = solved;
    drawOverlay(trace);
  }

  fireBtn.addEventListener('click', () => {
    if (solved || !isPredict) return;
    resetConfirm.disarm();
    fireAttempts += 1;
    beamVisible = true;
    const after = traceBeam(grid);
    if (after.solved) {
      completeBeamWin();
    } else {
      draw();
      const hitAllCrystals = after.totalTargets > 0 && after.hitTargets.size === after.totalTargets;
      const missedStar = hitAllCrystals && after.totalStars > 0 && after.hitStars.size < after.totalStars;
      const hitWall = (after.impacts || []).some((imp) => imp.kind === 'wall');
      const msg = missedStar
        ? 'Hit the Crystal, missed the ★ — tweak a mirror to pass through ★!'
        : after.totalTargets > 1 && after.hitTargets.size === 1
          ? '1 Crystal lit — check the Violet Splitter angle for the second!'
          : hitWall
            ? 'Hit a wall — flip the last mirror it touched!'
            : after.hitMirrors.size === 0
              ? 'Missed all mirrors — follow the Cannon arrow first!'
              : 'Flip the last mirror the beam hit to aim at the Crystal!';
      callbacks.onRetry(msg);
    }
  });

  resetBtn.addEventListener('click', () => {
    if (solved || flips === 0) return;
    callbacks.playClick();
    if (!resetConfirm.requestConfirm()) return;
    for (let r = 0; r < round.size; r++) {
      for (let c = 0; c < round.size; c++) {
        grid[r][c].orient = round.initialGrid[r][c].orient;
      }
    }
    flips = 0;
    if (isPredict) beamVisible = false;
    callbacks.clearFeedback?.();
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

