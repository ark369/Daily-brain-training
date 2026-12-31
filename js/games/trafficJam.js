/**
 * Traffic Jam (Analyze Pillar — Sequential Multi-Step Lookahead Planning / Rush Hour)
 * Every puzzle is generated and verified by an exact Breadth-First Search (BFS) solver
 * for guaranteed solvability and exact minimum-move tier calibration:
 * - Tier 1 (Sprout): 4×4 parking lot, 2–4 optimal moves (zero reading required!).
 * - Tier 2 (Explorer): 5×5 lot with cars & trucks, 4–6 optimal moves.
 * - Tier 3 (Challenger): 6×6 lot with multi-step unblocking chains, 7–10 optimal moves.
 * - Tier 4 (Trailblazer): 6×6 deep lookahead puzzles, 11–16 optimal moves!
 */

import { randInt, pickOne, shuffle, shouldIgnoreKeyEvent, createResetConfirm } from './utils.js';
import {
  getRecentPuzzleSigs,
  recordRecentPuzzleSigs,
  pickFreshFromPool,
  getRecentRecencyRank,
} from '../storage.js';

export const meta = {
  id: 'traffic-jam',
  title: 'Traffic Jam',
  pillar: 'analyze',
  pillarLabel: 'Analyze',
  shortDesc: 'Slide cars and trucks to free the Red Car!',
  scienceNote: 'Multi-step sliding-block puzzles train forward lookahead planning and sub-goal decomposition.',
  timed: false,
};

const VEHICLE_PALETTE = [
  { name: 'Teal Van', bg: '#2B9A94', border: '#155C58', roof: '#65CFC8', style: 'van' },
  { name: 'Gold Taxi', bg: '#F0AE24', border: '#9A6806', roof: '#FCD977', style: 'taxi' },
  { name: 'Sage Bus', bg: '#439E61', border: '#215E35', roof: '#7FD199', style: 'bus' },
  { name: 'Cobalt Coupe', bg: '#457BD1', border: '#234987', roof: '#85B1F0', style: 'coupe' },
  { name: 'Plum Truck', bg: '#865EB0', border: '#4E326E', roof: '#B894DE', style: 'truck' },
  { name: 'Apricot Jeep', bg: '#EA813D', border: '#994713', roof: '#FAB482', style: 'van' },
  { name: 'Slate Camper', bg: '#5B6C87', border: '#2E3A4F', roof: '#93A5C2', style: 'van' },
  { name: 'Mint Mini', bg: '#34AD8F', border: '#196955', roof: '#7AE0C7', style: 'coupe' },
  { name: 'Berry Van', bg: '#CC587F', border: '#802B48', roof: '#EB92B1', style: 'van' },
  { name: 'Ochre Truck', bg: '#C98C2B', border: '#7A4F0C', roof: '#EBC073', style: 'truck' },
  { name: 'Sky Sedan', bg: '#459EC7', border: '#216382', roof: '#8AD0EE', style: 'coupe' },
];

export function buildOccupancyGrid(size, vehicles, pos) {
  const occ = Array.from({ length: size }, () => Array(size).fill(-1));
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const p = pos[i];
    for (let k = 0; k < v.len; k++) {
      const r = v.dir === 'H' ? v.fixed : p + k;
      const c = v.dir === 'H' ? p + k : v.fixed;
      if (r >= 0 && r < size && c >= 0 && c < size) {
        occ[r][c] = i;
      }
    }
  }
  return occ;
}

export function getSlideBounds(size, vehicles, pos, idx) {
  const occ = buildOccupancyGrid(size, vehicles, pos);
  const v = vehicles[idx];
  const p = pos[idx];
  let minP = p;
  while (minP > 0) {
    const checkR = v.dir === 'H' ? v.fixed : minP - 1;
    const checkC = v.dir === 'H' ? minP - 1 : v.fixed;
    if (occ[checkR][checkC] !== -1) break;
    minP -= 1;
  }
  let maxP = p;
  while (maxP + v.len < size) {
    const checkR = v.dir === 'H' ? v.fixed : maxP + v.len;
    const checkC = v.dir === 'H' ? maxP + v.len : v.fixed;
    if (occ[checkR][checkC] !== -1) break;
    maxP += 1;
  }
  return { minP, maxP };
}

const POW8 = Array.from({ length: 17 }, (_, i) => 8 ** i);

// Reusable BFS scratch buffers (grown on demand, zero per-call typed-array GC!)
let bfsScratchCap = 0;
let bfsScratchWidth = 0;
let bfsQPos = null;
let bfsQDist = null;
let bfsQFirst = null;
let bfsQKey = null;
const bfsOcc = new Int8Array(64);
const revScratchPos = new Uint8Array(512 * 10);
const revScratchDist = new Int16Array(512);
const revScratchKey = new Float64Array(512);
const revScratchOcc = new Int8Array(64);

function ensureBfsScratch(cap, n) {
  if (cap > bfsScratchCap || cap * n > bfsScratchWidth) {
    bfsScratchCap = Math.max(bfsScratchCap, cap);
    bfsScratchWidth = Math.max(bfsScratchWidth, bfsScratchCap * Math.max(n, 8));
    bfsQPos = new Uint8Array(bfsScratchWidth);
    bfsQDist = new Int16Array(bfsScratchCap);
    bfsQFirst = new Int32Array(bfsScratchCap);
    bfsQKey = new Float64Array(bfsScratchCap);
  }
}

function packPositionsKey(pos, n) {
  if (n > 17) return pos.join(',');
  let key = 0;
  for (let i = 0; i < n; i++) {
    key += pos[i] * POW8[i];
  }
  return key;
}

/**
 * Exact BFS solver: 1 move = sliding any single vehicle by 1..k empty cells.
 * Returns { solvable, minMoves, firstMove } where firstMove = { idx, from, to }.
 */
export function solveTrafficJam(size, vehicles, startPos, maxStates = 8000, maxDepth = Infinity) {
  const goalCol = size - 2;
  if (startPos[0] === goalCol) {
    return { solvable: true, minMoves: 0, firstMove: null };
  }
  if (maxDepth <= 0) {
    return { solvable: false, minMoves: -1, firstMove: null };
  }

  const n = vehicles.length;
  const useNumericKey = n <= 17;
  const dirs = new Uint8Array(n); // 1 = H, 0 = V
  const lens = new Uint8Array(n);
  const fixeds = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    dirs[i] = vehicles[i].dir === 'H' ? 1 : 0;
    lens[i] = vehicles[i].len;
    fixeds[i] = vehicles[i].fixed;
  }

  const cap = Math.max(16, maxStates);
  ensureBfsScratch(cap, n);
  const qPos = bfsQPos;
  const qDist = bfsQDist;
  const qFirst = bfsQFirst;
  const qKey = useNumericKey ? bfsQKey : null;
  const occ = size * size <= bfsOcc.length ? bfsOcc : new Int8Array(size * size);
  const cellCount = size * size;
  const tmpPos = useNumericKey ? null : new Array(n);

  const startKey = packPositionsKey(startPos, n);
  const visited = new Set([startKey]);
  for (let i = 0; i < n; i++) qPos[i] = startPos[i];
  qDist[0] = 0;
  qFirst[0] = -1;
  if (useNumericKey) qKey[0] = startKey;

  let head = 0;
  let tail = 1;

  while (head < tail && visited.size < cap) {
    const dist = qDist[head];
    if (dist >= maxDepth) {
      head++;
      continue;
    }
    const baseOff = head * n;
    const firstPacked = qFirst[head];
    const baseKey = useNumericKey ? qKey[head] : 0;
    head++;

    occ.fill(-1, 0, cellCount);
    for (let i = 0; i < n; i++) {
      const p = qPos[baseOff + i];
      const len = lens[i];
      const fx = fixeds[i];
      if (dirs[i]) {
        const rowOff = fx * size + p;
        for (let k = 0; k < len; k++) occ[rowOff + k] = i;
      } else {
        let cell = p * size + fx;
        for (let k = 0; k < len; k++) {
          occ[cell] = i;
          cell += size;
        }
      }
    }

    const nextDist = dist + 1;

    for (let i = 0; i < n; i++) {
      const isH = dirs[i];
      const len = lens[i];
      const fx = fixeds[i];
      const p = qPos[baseOff + i];
      const stride = useNumericKey ? POW8[i] : 0;

      // Slide backward
      for (let np = p - 1; np >= 0; np--) {
        const idxCell = isH ? fx * size + np : np * size + fx;
        if (occ[idxCell] !== -1) break;
        let key;
        if (useNumericKey) {
          key = baseKey + (np - p) * stride;
        } else {
          for (let j = 0; j < n; j++) tmpPos[j] = qPos[baseOff + j];
          tmpPos[i] = np;
          key = tmpPos.join(',');
        }
        if (!visited.has(key)) {
          if (tail >= cap) break;
          visited.add(key);
          const dstOff = tail * n;
          for (let j = 0; j < n; j++) qPos[dstOff + j] = qPos[baseOff + j];
          qPos[dstOff + i] = np;
          qDist[tail] = nextDist;
          qFirst[tail] = firstPacked === -1 ? (i << 8) | (p << 4) | np : firstPacked;
          if (useNumericKey) qKey[tail] = key;
          tail++;
        }
      }

      // Slide forward
      for (let np = p + 1; np + len <= size; np++) {
        const endCoord = np + len - 1;
        const idxCell = isH ? fx * size + endCoord : endCoord * size + fx;
        if (occ[idxCell] !== -1) break;
        if (i === 0 && np === goalCol) {
          const fmPacked = firstPacked === -1 ? (p << 4) | np : firstPacked;
          return {
            solvable: true,
            minMoves: nextDist,
            firstMove: {
              idx: fmPacked >>> 8,
              from: (fmPacked >>> 4) & 0xf,
              to: fmPacked & 0xf,
            },
          };
        }
        let key;
        if (useNumericKey) {
          key = baseKey + (np - p) * stride;
        } else {
          for (let j = 0; j < n; j++) tmpPos[j] = qPos[baseOff + j];
          tmpPos[i] = np;
          key = tmpPos.join(',');
        }
        if (!visited.has(key)) {
          if (tail >= cap) break;
          visited.add(key);
          const dstOff = tail * n;
          for (let j = 0; j < n; j++) qPos[dstOff + j] = qPos[baseOff + j];
          qPos[dstOff + i] = np;
          qDist[tail] = nextDist;
          qFirst[tail] = firstPacked === -1 ? (i << 8) | (p << 4) | np : firstPacked;
          if (useNumericKey) qKey[tail] = key;
          tail++;
        }
      }
    }
  }

  return { solvable: false, minMoves: -1, firstMove: null };
}

// 56 BFS-verified deep 6×6 Rush Hour puzzles (×2 vertical reflection = 112 unique deep boards!)
// Guarantees instant <1ms load times on phones + strict 7–10 (T3) and 11–17 (T4) optimal move calibration!
const DEEP_RUSH_T3 = [
  { id: 't3-01', minMoves: 7, cars: [['H', 2, 2, 2], ['V', 3, 1, 2], ['V', 2, 5, 4], ['V', 2, 2, 0], ['H', 2, 0, 3], ['V', 2, 2, 3], ['V', 3, 4, 3], ['V', 2, 4, 1]] },
  { id: 't3-02', minMoves: 8, cars: [['H', 2, 2, 1], ['V', 2, 4, 3], ['H', 3, 0, 2], ['V', 2, 4, 1], ['H', 2, 4, 0], ['V', 2, 2, 4], ['H', 3, 5, 3], ['V', 3, 3, 2], ['V', 2, 1, 0]] },
  { id: 't3-03', minMoves: 9, cars: [['H', 2, 2, 0], ['V', 2, 4, 4], ['H', 3, 3, 2], ['H', 3, 5, 1], ['V', 2, 3, 1], ['H', 2, 1, 0], ['H', 2, 0, 3], ['V', 3, 2, 0]] },
  { id: 't3-04', minMoves: 7, cars: [['H', 2, 2, 0], ['H', 3, 3, 1], ['V', 2, 0, 3], ['V', 2, 4, 2], ['H', 2, 5, 0], ['V', 2, 1, 0], ['V', 3, 3, 0], ['H', 2, 1, 4], ['H', 2, 5, 3]] },
  { id: 't3-05', minMoves: 8, cars: [['H', 2, 2, 0], ['H', 3, 4, 1], ['V', 3, 5, 2], ['V', 2, 0, 3], ['V', 2, 2, 1], ['H', 3, 1, 3], ['V', 2, 4, 2], ['V', 2, 3, 2]] },
  { id: 't3-06', minMoves: 10, cars: [['H', 2, 2, 1], ['H', 2, 0, 4], ['H', 3, 4, 0], ['V', 2, 5, 1], ['V', 2, 2, 0], ['H', 2, 3, 4], ['V', 3, 3, 2], ['V', 2, 3, 0], ['H', 3, 5, 1], ['H', 2, 1, 0]] },
  { id: 't3-07', minMoves: 9, cars: [['H', 2, 2, 1], ['H', 2, 5, 4], ['V', 2, 3, 1], ['V', 3, 4, 2], ['V', 2, 0, 4], ['V', 2, 2, 0], ['V', 3, 2, 3], ['H', 2, 1, 0], ['V', 2, 3, 4]] },
  { id: 't3-08', minMoves: 9, cars: [['H', 2, 2, 1], ['H', 3, 3, 2], ['V', 2, 2, 4], ['H', 2, 5, 3], ['V', 3, 4, 0], ['V', 2, 5, 1], ['V', 3, 3, 0], ['H', 2, 4, 0], ['V', 2, 2, 0]] },
  { id: 't3-09', minMoves: 8, cars: [['H', 2, 2, 0], ['V', 2, 2, 0], ['V', 3, 2, 2], ['H', 2, 1, 0], ['V', 2, 1, 3], ['V', 2, 4, 1], ['H', 2, 4, 3], ['H', 2, 0, 3], ['V', 2, 3, 2], ['H', 3, 5, 2]] },
  { id: 't3-10', minMoves: 10, cars: [['H', 2, 2, 0], ['H', 3, 0, 2], ['V', 2, 0, 4], ['V', 3, 3, 2], ['V', 3, 5, 2], ['V', 2, 0, 0], ['V', 2, 5, 0], ['V', 2, 2, 1], ['H', 3, 3, 0]] },
  { id: 't3-11', minMoves: 8, cars: [['H', 2, 2, 0], ['V', 2, 1, 0], ['V', 2, 4, 3], ['H', 2, 4, 1], ['H', 3, 0, 2], ['V', 2, 2, 1], ['H', 3, 5, 0], ['H', 2, 3, 1], ['V', 2, 4, 1], ['H', 2, 5, 3]] },
  { id: 't3-12', minMoves: 7, cars: [['H', 2, 2, 0], ['V', 3, 1, 3], ['V', 2, 2, 2], ['V', 3, 5, 0], ['V', 2, 2, 4], ['H', 2, 1, 3], ['H', 2, 3, 4], ['H', 2, 1, 1], ['V', 2, 3, 3], ['H', 3, 0, 2]] },
  { id: 't3-13', minMoves: 8, cars: [['H', 2, 2, 1], ['V', 2, 3, 2], ['V', 2, 5, 3], ['V', 3, 1, 3], ['V', 2, 3, 4], ['H', 2, 1, 3], ['V', 2, 2, 3], ['V', 2, 5, 1], ['V', 2, 2, 0]] },
  { id: 't3-14', minMoves: 7, cars: [['H', 2, 2, 1], ['V', 2, 0, 0], ['H', 2, 1, 3], ['V', 3, 3, 2], ['H', 2, 5, 0], ['V', 2, 4, 4], ['H', 2, 5, 2], ['V', 2, 1, 0], ['H', 2, 3, 4], ['V', 3, 0, 2]] },
  { id: 't3-15', minMoves: 7, cars: [['H', 2, 2, 0], ['H', 3, 0, 2], ['V', 2, 4, 3], ['V', 3, 3, 2], ['H', 2, 1, 4], ['V', 2, 2, 4], ['H', 3, 5, 3], ['H', 2, 3, 1], ['V', 2, 2, 1]] },
  { id: 't3-16', minMoves: 8, cars: [['H', 2, 2, 1], ['V', 2, 4, 1], ['V', 3, 5, 2], ['V', 2, 2, 3], ['V', 3, 3, 0], ['H', 2, 3, 3], ['V', 2, 2, 0], ['V', 2, 0, 0], ['V', 3, 0, 3], ['H', 2, 5, 1]] },
  { id: 't3-17', minMoves: 7, cars: [['H', 2, 2, 1], ['V', 3, 3, 1], ['V', 2, 0, 2], ['H', 2, 1, 1], ['H', 2, 4, 2], ['V', 3, 1, 3], ['V', 2, 4, 4], ['H', 2, 3, 4]] },
  { id: 't3-18', minMoves: 7, cars: [['H', 2, 2, 2], ['H', 2, 3, 0], ['V', 2, 5, 0], ['V', 2, 3, 0], ['V', 3, 3, 3], ['H', 2, 5, 4], ['H', 2, 4, 0], ['V', 3, 5, 2], ['V', 2, 1, 1]] },
  { id: 't3-19', minMoves: 8, cars: [['H', 2, 2, 0], ['V', 3, 1, 3], ['V', 3, 2, 1], ['H', 3, 5, 2], ['V', 2, 4, 3], ['H', 3, 1, 3], ['H', 2, 4, 2], ['V', 2, 5, 2]] },
  { id: 't3-20', minMoves: 7, cars: [['H', 2, 2, 0], ['V', 2, 0, 3], ['V', 2, 4, 1], ['V', 3, 3, 2], ['H', 3, 0, 2], ['V', 2, 0, 0], ['V', 3, 2, 1], ['H', 2, 4, 1]] },
  { id: 't3-21', minMoves: 8, cars: [['H', 2, 2, 1], ['H', 2, 4, 3], ['H', 3, 3, 1], ['V', 2, 0, 2], ['H', 3, 0, 0], ['H', 3, 1, 0], ['V', 3, 3, 0], ['H', 2, 5, 3], ['H', 2, 4, 0], ['H', 2, 5, 0]] },
  { id: 't3-22', minMoves: 8, cars: [['H', 2, 2, 1], ['V', 2, 3, 1], ['H', 2, 1, 0], ['V', 2, 2, 0], ['H', 3, 0, 3], ['H', 2, 1, 4], ['H', 2, 3, 1], ['V', 3, 3, 3], ['V', 2, 4, 2], ['H', 2, 4, 1]] },
  { id: 't3-23', minMoves: 10, cars: [['H', 2, 2, 1], ['H', 2, 4, 2], ['V', 3, 3, 1], ['V', 3, 1, 3], ['V', 2, 4, 4], ['H', 2, 0, 3], ['V', 2, 1, 0], ['H', 2, 3, 4]] },
  { id: 't3-24', minMoves: 7, cars: [['H', 2, 2, 1], ['H', 2, 5, 1], ['H', 2, 3, 1], ['H', 2, 5, 3], ['H', 3, 0, 3], ['V', 3, 3, 2], ['H', 2, 3, 4], ['V', 3, 0, 1], ['V', 2, 5, 1], ['V', 2, 2, 0]] },
  { id: 't3-25', minMoves: 9, cars: [['H', 2, 2, 1], ['V', 2, 5, 2], ['H', 2, 5, 3], ['H', 2, 3, 0], ['H', 3, 4, 3], ['H', 3, 1, 1], ['V', 2, 4, 1], ['H', 2, 0, 3], ['V', 2, 2, 3], ['V', 2, 3, 2], ['H', 2, 5, 0], ['V', 2, 0, 1]] },
  { id: 't3-26', minMoves: 9, cars: [['H', 2, 2, 0], ['V', 3, 2, 2], ['V', 3, 4, 3], ['H', 3, 0, 3], ['V', 2, 4, 1], ['V', 2, 1, 0], ['V', 3, 3, 1], ['H', 2, 5, 2], ['V', 2, 5, 2], ['H', 2, 3, 0]] },
  { id: 't3-27', minMoves: 9, cars: [['H', 2, 2, 0], ['H', 2, 3, 0], ['V', 3, 2, 2], ['H', 2, 0, 3], ['V', 2, 4, 2], ['V', 2, 0, 4], ['H', 3, 5, 1], ['H', 2, 1, 4], ['V', 3, 5, 2], ['V', 2, 3, 1], ['H', 2, 1, 0], ['V', 2, 2, 0]] },
  { id: 't3-28', minMoves: 9, cars: [['H', 2, 2, 0], ['H', 3, 0, 1], ['H', 2, 3, 4], ['H', 3, 1, 2], ['V', 2, 1, 4], ['H', 3, 4, 3], ['V', 2, 2, 3], ['V', 3, 5, 0], ['V', 2, 0, 3], ['V', 2, 3, 2]] },
  { id: 't3-29', minMoves: 10, cars: [['H', 2, 2, 0], ['H', 3, 1, 2], ['V', 2, 1, 3], ['H', 2, 1, 0], ['V', 3, 5, 2], ['H', 2, 5, 4], ['V', 2, 4, 2], ['V', 2, 2, 2], ['H', 3, 4, 2], ['H', 3, 0, 1]] },
  { id: 't3-30', minMoves: 9, cars: [['H', 2, 2, 0], ['V', 2, 2, 2], ['V', 2, 3, 1], ['V', 2, 4, 4], ['V', 2, 4, 2], ['H', 2, 0, 4], ['H', 2, 0, 2], ['V', 2, 1, 0], ['V', 3, 5, 1], ['V', 2, 0, 3], ['H', 3, 5, 1]] },
];

const DEEP_RUSH_T4 = [
  { id: 't4-01', minMoves: 17, cars: [['H', 2, 2, 0], ['H', 3, 1, 1], ['V', 2, 4, 1], ['V', 2, 2, 4], ['V', 2, 1, 4], ['H', 2, 3, 0], ['V', 2, 2, 2], ['V', 2, 3, 2], ['H', 2, 4, 3]] },
  { id: 't4-02', minMoves: 13, cars: [['H', 2, 2, 2], ['H', 2, 1, 1], ['H', 2, 3, 1], ['H', 2, 5, 1], ['H', 3, 0, 0], ['V', 2, 3, 0], ['V', 3, 0, 1], ['H', 2, 4, 0], ['H', 3, 3, 3], ['V', 2, 5, 1], ['H', 2, 4, 3], ['H', 2, 0, 4]] },
  { id: 't4-03', minMoves: 12, cars: [['H', 2, 2, 0], ['H', 3, 5, 2], ['V', 3, 2, 2], ['H', 2, 1, 1], ['V', 2, 0, 0], ['H', 3, 1, 3], ['H', 2, 4, 3], ['V', 2, 3, 2], ['H', 2, 0, 1], ['V', 2, 5, 4], ['V', 2, 0, 3]] },
  { id: 't4-04', minMoves: 15, cars: [['H', 2, 2, 0], ['V', 2, 1, 3], ['H', 2, 3, 4], ['H', 3, 0, 1], ['V', 2, 0, 3], ['H', 2, 3, 2], ['V', 2, 0, 0], ['V', 2, 4, 4], ['V', 2, 2, 1], ['V', 2, 4, 0], ['H', 3, 5, 0]] },
  { id: 't4-05', minMoves: 11, cars: [['H', 2, 2, 1], ['V', 2, 3, 1], ['H', 3, 1, 0], ['V', 3, 4, 2], ['H', 2, 0, 3], ['H', 2, 1, 4], ['H', 2, 0, 1], ['V', 3, 5, 2], ['V', 3, 2, 3], ['H', 2, 3, 0], ['V', 3, 3, 3], ['H', 2, 5, 4]] },
  { id: 't4-06', minMoves: 12, cars: [['H', 2, 2, 0], ['H', 3, 5, 3], ['H', 2, 0, 0], ['V', 2, 1, 3], ['H', 2, 5, 1], ['V', 3, 5, 2], ['H', 2, 1, 2], ['H', 3, 4, 2], ['H', 2, 0, 2], ['H', 2, 1, 4], ['V', 2, 2, 2], ['H', 2, 0, 4]] },
  { id: 't4-07', minMoves: 13, cars: [['H', 2, 2, 0], ['H', 3, 3, 3], ['V', 3, 0, 3], ['H', 2, 5, 2], ['H', 2, 4, 4], ['V', 3, 5, 0], ['H', 3, 0, 1], ['V', 2, 0, 0], ['V', 2, 3, 1], ['H', 2, 5, 4], ['V', 2, 1, 3], ['V', 2, 2, 2]] },
  { id: 't4-08', minMoves: 11, cars: [['H', 2, 2, 2], ['H', 3, 5, 1], ['V', 2, 3, 3], ['H', 2, 5, 4], ['V', 3, 0, 3], ['V', 2, 4, 2], ['V', 2, 0, 1], ['H', 2, 1, 4], ['H', 2, 0, 4], ['H', 2, 4, 4], ['H', 2, 4, 1], ['V', 2, 3, 0]] },
  { id: 't4-09', minMoves: 12, cars: [['H', 2, 2, 1], ['V', 2, 0, 2], ['H', 3, 3, 1], ['V', 2, 0, 4], ['H', 2, 0, 4], ['V', 2, 4, 3], ['H', 2, 4, 1], ['V', 2, 0, 0], ['V', 2, 1, 0], ['H', 2, 5, 3], ['V', 2, 3, 0], ['V', 2, 4, 1]] },
  { id: 't4-10', minMoves: 11, cars: [['H', 2, 2, 0], ['V', 2, 2, 2], ['H', 2, 3, 0], ['H', 3, 1, 1], ['V', 3, 4, 1], ['V', 2, 2, 4], ['H', 3, 0, 2], ['V', 3, 5, 1], ['H', 2, 0, 0], ['V', 2, 3, 2], ['H', 3, 5, 3]] },
  { id: 't4-11', minMoves: 13, cars: [['H', 2, 2, 1], ['V', 3, 2, 3], ['H', 3, 4, 3], ['V', 2, 3, 2], ['V', 2, 0, 1], ['H', 3, 0, 0], ['H', 2, 1, 4], ['H', 3, 1, 1], ['H', 2, 5, 0], ['V', 2, 0, 3]] },
  { id: 't4-12', minMoves: 11, cars: [['H', 2, 2, 0], ['V', 3, 1, 3], ['H', 2, 1, 1], ['V', 2, 2, 2], ['H', 2, 0, 0], ['H', 2, 1, 3], ['V', 3, 5, 2], ['H', 3, 4, 2], ['H', 3, 0, 2], ['H', 3, 5, 3], ['V', 2, 5, 0]] },
  { id: 't4-13', minMoves: 11, cars: [['H', 2, 2, 1], ['H', 3, 1, 0], ['V', 3, 4, 2], ['H', 2, 5, 4], ['V', 2, 5, 3], ['V', 3, 3, 3], ['V', 2, 3, 1], ['V', 3, 2, 3], ['H', 2, 3, 0], ['V', 2, 5, 1], ['H', 3, 0, 1]] },
  { id: 't4-14', minMoves: 11, cars: [['H', 2, 2, 0], ['H', 3, 0, 1], ['V', 3, 3, 2], ['H', 3, 1, 1], ['V', 2, 0, 3], ['H', 2, 5, 2], ['H', 2, 1, 4], ['H', 2, 3, 1], ['H', 2, 5, 4], ['V', 2, 0, 0], ['V', 2, 1, 4]] },
  { id: 't4-15', minMoves: 11, cars: [['H', 2, 2, 2], ['H', 3, 5, 1], ['H', 3, 0, 0], ['V', 2, 0, 4], ['H', 2, 1, 0], ['H', 3, 4, 3], ['H', 2, 5, 4], ['V', 2, 2, 3], ['V', 3, 5, 1], ['V', 2, 3, 0], ['V', 2, 0, 2], ['V', 2, 4, 1]] },
  { id: 't4-16', minMoves: 17, cars: [['H', 2, 2, 0], ['V', 2, 5, 2], ['H', 2, 4, 4], ['V', 3, 3, 2], ['H', 2, 0, 4], ['H', 2, 0, 2], ['H', 3, 5, 2], ['H', 2, 3, 1], ['V', 2, 2, 1], ['H', 3, 1, 3], ['V', 2, 0, 4], ['V', 2, 1, 0]] },
  { id: 't4-17', minMoves: 13, cars: [['H', 2, 2, 1], ['V', 3, 0, 3], ['V', 3, 0, 0], ['H', 2, 3, 1], ['V', 2, 3, 3], ['V', 2, 1, 4], ['H', 2, 0, 3], ['V', 2, 2, 0], ['H', 2, 4, 4], ['V', 2, 4, 2], ['V', 2, 3, 1]] },
  { id: 't4-18', minMoves: 13, cars: [['H', 2, 2, 0], ['H', 3, 4, 1], ['H', 2, 0, 3], ['V', 3, 3, 1], ['V', 2, 5, 0], ['H', 3, 3, 0], ['V', 2, 2, 1], ['V', 2, 1, 0], ['V', 2, 0, 4], ['H', 2, 4, 4]] },
  { id: 't4-19', minMoves: 13, cars: [['H', 2, 2, 1], ['H', 3, 5, 0], ['V', 3, 0, 1], ['H', 3, 3, 3], ['H', 2, 1, 3], ['V', 3, 5, 0], ['H', 2, 4, 0], ['H', 3, 0, 1], ['H', 2, 4, 4], ['V', 2, 3, 4], ['H', 2, 1, 1], ['H', 2, 5, 4]] },
  { id: 't4-20', minMoves: 13, cars: [['H', 2, 2, 0], ['V', 2, 1, 4], ['V', 3, 4, 0], ['H', 2, 1, 2], ['H', 2, 3, 4], ['V', 2, 3, 4], ['H', 2, 0, 2], ['V', 2, 2, 4], ['H', 2, 5, 4], ['V', 2, 2, 2], ['V', 3, 0, 3]] },
  { id: 't4-21', minMoves: 16, cars: [['H', 2, 2, 0], ['H', 2, 5, 0], ['H', 3, 3, 1], ['H', 3, 4, 2], ['H', 2, 0, 4], ['H', 3, 5, 2], ['H', 2, 1, 0], ['V', 2, 3, 0], ['V', 3, 5, 1], ['V', 3, 2, 0]] },
  { id: 't4-22', minMoves: 17, cars: [['H', 2, 2, 0], ['V', 2, 1, 0], ['H', 3, 4, 1], ['V', 2, 4, 0], ['V', 2, 4, 4], ['H', 2, 3, 0], ['H', 2, 1, 2], ['V', 3, 5, 1], ['V', 2, 2, 2]] },
  { id: 't4-23', minMoves: 17, cars: [['H', 2, 2, 0], ['H', 3, 4, 3], ['V', 2, 5, 1], ['H', 2, 5, 0], ['V', 2, 2, 2], ['H', 2, 0, 3], ['H', 2, 1, 3], ['V', 2, 1, 0], ['V', 2, 2, 4], ['V', 2, 3, 2], ['V', 2, 4, 2]] },
  { id: 't4-24', minMoves: 13, cars: [['H', 2, 2, 2], ['V', 2, 4, 4], ['H', 2, 0, 3], ['V', 3, 5, 3], ['H', 2, 5, 0], ['H', 2, 3, 0], ['H', 2, 0, 0], ['V', 2, 1, 1], ['V', 2, 2, 0], ['H', 2, 3, 3], ['V', 2, 4, 1]] },
  { id: 't4-25', minMoves: 16, cars: [['H', 2, 2, 0], ['V', 2, 2, 2], ['V', 2, 3, 2], ['V', 2, 0, 4], ['V', 2, 4, 4], ['H', 3, 1, 0], ['V', 2, 4, 0], ['H', 2, 0, 0], ['H', 2, 4, 2], ['H', 2, 3, 0], ['V', 2, 5, 3], ['V', 2, 5, 0]] },
  { id: 't4-26', minMoves: 14, cars: [['H', 2, 2, 1], ['H', 2, 4, 0], ['V', 2, 3, 2], ['H', 3, 3, 0], ['H', 2, 4, 2], ['H', 3, 0, 3], ['V', 3, 5, 3], ['H', 3, 5, 2], ['H', 2, 5, 0], ['V', 2, 4, 3], ['V', 2, 2, 0]] },
];

export const DEEP_RUSH_BANKS = { 3: DEEP_RUSH_T3, 4: DEEP_RUSH_T4 };

function materializeDeepBoard(entry, tier, mirror = false) {
  const palette = shuffle(VEHICLE_PALETTE);
  const redColor = { name: 'Red Car', bg: '#E45238', border: '#942815', roof: '#FF8D78' };
  const cars = mirror
    ? entry.cars.map(([dir, len, fixed, p]) =>
        dir === 'H' ? ['H', len, 5 - fixed, p] : ['V', len, fixed, 6 - len - p]
      )
    : entry.cars;
  const vehicles = cars.map(([dir, len, fixed], id) => ({
    id,
    dir,
    len,
    fixed,
    color: id === 0 ? redColor : palette[(id - 1) % palette.length],
  }));
  const initialPos = cars.map(([, , , p]) => p);
  const exitRow = vehicles[0].fixed;
  return {
    kind: 'traffic-jam',
    subkind: `rush-t${tier}`,
    baseId: entry.id,
    tier,
    size: 6,
    exitRow,
    vehicles,
    initialPos,
    minMoves: entry.minMoves,
    signature: `tj${tier}:${entry.id}:${mirror ? 'm' : 'n'}`,
    prompt: 'Drive the Red Car to the EXIT!',
    speakPrompt: 'Slide the cars and trucks forward or backward until the red car has a clear path out the exit!',
    strategyTip: 'Work backward: spot what blocks the Red Car, then clear what blocks that!',
  };
}

/**
 * Tier 1–2: Live procedural Reverse-BFS generator (< 3ms per puzzle!).
 * Tier 3–4: Instant selection from 84 BFS-verified deep 6×6 boards (42 base × 2 vertical mirrors).
 */
function makeTrafficRound(
  tier,
  excludeSigs = new Set(),
  skill = null,
  recentSigs = [],
  excludeBaseIds = new Set()
) {
  const subStage = skill?.subStage || 1;
  const isRescue = Boolean(skill?.isRescue);

  if (tier >= 3) {
    const bank = DEEP_RUSH_BANKS[tier] || DEEP_RUSH_T4;
    const expanded = [];
    for (const entry of bank) {
      expanded.push({ entry, mirror: false, sig: `tj${tier}:${entry.id}:n` });
      expanded.push({ entry, mirror: true, sig: `tj${tier}:${entry.id}:m` });
    }
    // Filter by subStage/rescue difficulty band FIRST so a saturated recent buffer never pushes rescue learners into harder bands
    let banded = expanded;
    if (tier === 3) {
      banded = isRescue || subStage === 1
        ? expanded.filter((item) => item.entry.minMoves <= 8)
        : subStage >= 3
          ? expanded.filter((item) => item.entry.minMoves >= 9)
          : expanded;
    } else if (tier === 4) {
      banded = isRescue || subStage === 1
        ? expanded.filter((item) => item.entry.minMoves <= 12)
        : subStage >= 3
          ? expanded.filter((item) => item.entry.minMoves >= 13)
          : expanded;
    }
    const bandPool = banded.length > 0 ? banded : expanded;
    // Block mirror pairs (:n and :m of the same base board) from appearing in the same session
    const noMirrorDup = bandPool.filter((item) => !excludeBaseIds.has(item.entry.id));
    const eligible = noMirrorDup.length > 0 ? noMirrorDup : bandPool;
    const picked =
      pickFreshFromPool(eligible, (item) => item.sig, recentSigs, excludeSigs, 1)[0] ||
      pickFreshFromPool(expanded, (item) => item.sig, recentSigs, excludeSigs, 1)[0] ||
      pickOne(expanded);
    return materializeDeepBoard(picked.entry, tier, picked.mirror);
  }

  const cfg = {
    1: { size: 4, exitRow: 1, minCars: 4, maxCars: 5, minMoves: 2, maxMoves: isRescue ? 3 : 4, reverseCap: 220 },
    2: {
      size: 5,
      exitRow: 2,
      minCars: 6,
      maxCars: 7,
      minMoves: subStage >= 3 && !isRescue ? 5 : 4,
      maxMoves: isRescue ? 5 : 6,
      reverseCap: 450,
    },
  }[tier];

  const { size, exitRow } = cfg;

  for (let attempt = 0; attempt < 90; attempt++) {
    const targetCount = randInt(cfg.minCars, cfg.maxCars);
    const vehicles = [
      {
        id: 0,
        dir: 'H',
        len: 2,
        fixed: exitRow,
        color: { name: 'Red Car', bg: '#E45238', border: '#942815', roof: '#FF8D78' },
      },
    ];
    const goalPos = [size - 2];
    const occ = Array.from({ length: size }, () => Array(size).fill(-1));
    occ[exitRow][size - 2] = 0;
    occ[exitRow][size - 1] = 0;

    let packGuard = 0;
    const palette = shuffle(VEHICLE_PALETTE);
    while (vehicles.length < targetCount && packGuard < 140) {
      packGuard += 1;
      const dir = vehicles.length <= 3 ? (Math.random() < 0.65 ? 'V' : 'H') : Math.random() < 0.5 ? 'V' : 'H';
      const len = size >= 5 && Math.random() < 0.25 ? 3 : 2;
      let fixed;
      if (dir === 'H') {
        const rows = [];
        for (let r = 0; r < size; r++) {
          if (r !== exitRow) rows.push(r);
        }
        fixed = pickOne(rows);
      } else {
        fixed = randInt(0, size - 1);
      }
      const p = randInt(0, size - len);

      let free = true;
      for (let k = 0; k < len; k++) {
        const r = dir === 'H' ? fixed : p + k;
        const c = dir === 'H' ? p + k : fixed;
        if (occ[r][c] !== -1) {
          free = false;
          break;
        }
      }
      if (!free) continue;

      const idx = vehicles.length;
      for (let k = 0; k < len; k++) {
        const r = dir === 'H' ? fixed : p + k;
        const c = dir === 'H' ? p + k : fixed;
        occ[r][c] = idx;
      }
      vehicles.push({
        id: idx,
        dir,
        len,
        fixed,
        color: palette[(idx - 1) % palette.length],
      });
      goalPos.push(p);
    }

    if (vehicles.length < cfg.minCars) continue;

    // Fast pre-filter: without vertical cars able to block the Red Car's exit lane, deep chains are impossible
    let vBlockers = 0;
    for (let i = 1; i < vehicles.length; i++) {
      if (vehicles[i].dir === 'V' && vehicles[i].fixed >= 1 && vehicles[i].fixed <= size - 1) {
        vBlockers += 1;
      }
    }
    if (vBlockers < (cfg.minMoves >= 5 ? 2 : 1)) continue;

    const nCars = vehicles.length;
    const dirs = new Uint8Array(nCars);
    const lens = new Uint8Array(nCars);
    const fixeds = new Uint8Array(nCars);
    for (let i = 0; i < nCars; i++) {
      dirs[i] = vehicles[i].dir === 'H' ? 1 : 0;
      lens[i] = vehicles[i].len;
      fixeds[i] = vehicles[i].fixed;
    }

    const revCap = cfg.reverseCap;
    const qPos = revScratchPos;
    const qDist = revScratchDist;
    const qKey = revScratchKey;
    const curOcc = revScratchOcc;
    const cellCount = size * size;

    const rootKey = packPositionsKey(goalPos, nCars);
    const visited = new Set([rootKey]);
    for (let i = 0; i < nCars; i++) qPos[i] = goalPos[i];
    qDist[0] = 0;
    qKey[0] = rootKey;

    const maxRedCol = Math.max(1, size - 4);
    const candidates = [];
    let head = 0;
    let tail = 1;

    while (head < tail && visited.size < revCap) {
      const idxNode = head++;
      const dist = qDist[idxNode];
      const baseOff = idxNode * nCars;
      if (dist >= cfg.minMoves && dist <= cfg.maxMoves + 2 && qPos[baseOff] <= maxRedCol) {
        candidates.push({ off: baseOff, approxDist: dist });
      }
      if (dist >= cfg.maxMoves + 2) continue;

      const baseKey = qKey[idxNode];
      curOcc.fill(-1, 0, cellCount);
      for (let i = 0; i < nCars; i++) {
        const p = qPos[baseOff + i];
        const len = lens[i];
        const fx = fixeds[i];
        if (dirs[i]) {
          const rowOff = fx * size + p;
          for (let k = 0; k < len; k++) curOcc[rowOff + k] = i;
        } else {
          let cell = p * size + fx;
          for (let k = 0; k < len; k++) {
            curOcc[cell] = i;
            cell += size;
          }
        }
      }

      const nextDist = dist + 1;
      for (let i = 0; i < nCars; i++) {
        const isH = dirs[i];
        const len = lens[i];
        const fx = fixeds[i];
        const p = qPos[baseOff + i];
        const stride = POW8[i];

        for (let np = p - 1; np >= 0; np--) {
          const idxCell = isH ? fx * size + np : np * size + fx;
          if (curOcc[idxCell] !== -1) break;
          const key = baseKey + (np - p) * stride;
          if (!visited.has(key)) {
            if (tail >= revCap) break;
            visited.add(key);
            const dstOff = tail * nCars;
            for (let j = 0; j < nCars; j++) qPos[dstOff + j] = qPos[baseOff + j];
            qPos[dstOff + i] = np;
            qDist[tail] = nextDist;
            qKey[tail] = key;
            tail++;
          }
        }
        for (let np = p + 1; np + len <= size; np++) {
          const endCoord = np + len - 1;
          const idxCell = isH ? fx * size + endCoord : endCoord * size + fx;
          if (curOcc[idxCell] !== -1) break;
          const key = baseKey + (np - p) * stride;
          if (!visited.has(key)) {
            if (tail >= revCap) break;
            visited.add(key);
            const dstOff = tail * nCars;
            for (let j = 0; j < nCars; j++) qPos[dstOff + j] = qPos[baseOff + j];
            qPos[dstOff + i] = np;
            qDist[tail] = nextDist;
            qKey[tail] = key;
            tail++;
          }
        }
      }
    }

    if (candidates.length === 0) continue;
    candidates.sort((a, b) => b.approxDist - a.approxDist);
    const pool = candidates.slice(0, 10);
    for (const cand of shuffle(pool).slice(0, 4)) {
      const candPos = Array.from(qPos.subarray(cand.off, cand.off + nCars));
      const check = solveTrafficJam(size, vehicles, candPos, 4000, cfg.maxMoves);
      if (check.solvable && check.minMoves >= cfg.minMoves && check.minMoves <= cfg.maxMoves) {
        const canonicalCars = vehicles.map((v, i) => `${v.dir}${v.len}@${v.fixed},${candPos[i]}`).sort().join('|');
        const sig = `tj${tier}:${size}:${canonicalCars}`;
        return {
          kind: 'traffic-jam',
          subkind: `rush-t${tier}`,
          tier,
          size,
          exitRow,
          vehicles,
          initialPos: candPos,
          minMoves: check.minMoves,
          signature: sig,
          prompt: 'Drive the Red Car to the EXIT!',
          speakPrompt: 'Slide the cars and trucks forward or backward until the red car has a clear path out the exit!',
          strategyTip: 'Clear the car blocking the Red Car, then what blocks that!',
        };
      }
    }
  }

  // Deterministic BFS-verified fallback for T1/T2
  const fbSpecs = {
    1: {
      size: 4,
      exitRow: 1,
      vehicles: [
        { id: 0, dir: 'H', len: 2, fixed: 1, color: { name: 'Red Car', bg: '#E45238', border: '#942815', roof: '#FF8D78' } },
        { id: 1, dir: 'V', len: 2, fixed: 2, color: VEHICLE_PALETTE[0] },
        { id: 2, dir: 'H', len: 2, fixed: 2, color: VEHICLE_PALETTE[1] },
        { id: 3, dir: 'V', len: 2, fixed: 3, color: VEHICLE_PALETTE[2] },
      ],
      initialPos: [0, 0, 2, 0],
    },
    2: {
      size: 5,
      exitRow: 2,
      vehicles: [
        { id: 0, dir: 'H', len: 2, fixed: 2, color: { name: 'Red Car', bg: '#E45238', border: '#942815', roof: '#FF8D78' } },
        { id: 1, dir: 'H', len: 2, fixed: 1, color: VEHICLE_PALETTE[0] },
        { id: 2, dir: 'H', len: 2, fixed: 0, color: VEHICLE_PALETTE[1] },
        { id: 3, dir: 'V', len: 2, fixed: 4, color: VEHICLE_PALETTE[2] },
        { id: 4, dir: 'H', len: 3, fixed: 4, color: VEHICLE_PALETTE[3] },
        { id: 5, dir: 'V', len: 2, fixed: 2, color: VEHICLE_PALETTE[4] },
      ],
      initialPos: [0, 1, 0, 1, 1, 2],
    },
  };
  const fb = fbSpecs[tier] || fbSpecs[1];
  const check = solveTrafficJam(fb.size, fb.vehicles, fb.initialPos, 4000);
  return {
    kind: 'traffic-jam',
    subkind: `rush-t${tier}`,
    tier,
    size: fb.size,
    exitRow: fb.exitRow,
    vehicles: fb.vehicles,
    initialPos: fb.initialPos,
    minMoves: Math.max(2, check.minMoves),
    signature: `tj-fb-${tier}`,
    prompt: 'Drive the Red Car to the EXIT!',
    speakPrompt: 'Slide the cars and trucks until the red car reaches the exit!',
    strategyTip: 'Clear the vehicle blocking the Red Car first!',
  };
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `traffic-jam:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const sessionBaseIds = new Set();
  const rounds = [];

  for (let i = 0; i < 3; i++) {
    let r;
    if (tier >= 3) {
      r = makeTrafficRound(tier, sessionSigs, skill, recentSigs, sessionBaseIds);
    } else {
      let chosen = null;
      let bestFallback = null;
      let bestFallbackRank = Infinity;
      for (let a = 0; a < 12; a++) {
        const cand = makeTrafficRound(tier, sessionSigs, skill, recentSigs, sessionBaseIds);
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
      r = chosen || bestFallback || makeTrafficRound(tier, sessionSigs, skill, recentSigs, sessionBaseIds);
    }
    sessionSigs.add(r.signature);
    if (r.baseId) sessionBaseIds.add(r.baseId);
    rounds.push(r);
  }

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 24);
  return rounds;
}

function renderVehicleSvg(v, isTarget) {
  const { bg, border, roof } = v.color;
  const style = isTarget ? 'hero' : v.len >= 3 ? (v.color.style === 'bus' ? 'bus' : 'truck') : v.color.style || 'coupe';
  const lenUnits = v.len * 100;

  let inner = '';

  if (v.len >= 3) {
    if (style === 'bus') {
      // Friendly 3-unit streamlined toy city bus
      inner = `
        <rect x="34" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
        <rect x="34" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
        <rect x="134" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
        <rect x="134" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
        <rect x="230" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
        <rect x="230" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
        <rect x="12" y="18" width="278" height="72" rx="18" fill="rgba(15,23,42,0.18)"/>
        <rect x="10" y="14" width="280" height="72" rx="18" fill="${bg}" stroke="${border}" stroke-width="4.5"/>
        <rect x="16" y="18" width="266" height="11" rx="5.5" fill="rgba(255,255,255,0.22)"/>
        <rect x="36" y="23" width="214" height="54" rx="10" fill="${roof}" stroke="${border}" stroke-width="2.6"/>
        <rect x="64" y="34" width="38" height="32" rx="7" fill="rgba(255,253,245,0.52)" stroke="${border}" stroke-width="2"/>
        <rect x="126" y="34" width="38" height="32" rx="7" fill="rgba(255,253,245,0.52)" stroke="${border}" stroke-width="2"/>
        <rect x="188" y="34" width="38" height="32" rx="7" fill="rgba(255,253,245,0.52)" stroke="${border}" stroke-width="2"/>
        <rect x="255" y="22" width="24" height="56" rx="7" fill="#BAE6FD" stroke="#1E293B" stroke-width="2.5"/>
        <line x1="261" y1="27" x2="273" y2="39" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.8"/>
        <rect x="17" y="26" width="14" height="48" rx="5" fill="#93C5FD" stroke="#1E293B" stroke-width="2.2"/>
        <rect x="281" y="22" width="8" height="15" rx="3" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
        <rect x="281" y="63" width="8" height="15" rx="3" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
        <rect x="11" y="23" width="6" height="15" rx="2.5" fill="#FCA5A5"/>
        <rect x="11" y="62" width="6" height="15" rx="2.5" fill="#FCA5A5"/>
      `;
    } else {
      // 3-unit Cargo Delivery Truck (trailer + hitch + cab!)
      inner = `
        <rect x="34" y="8" width="30" height="12" rx="4" fill="#1E293B"/>
        <rect x="34" y="80" width="30" height="12" rx="4" fill="#1E293B"/>
        <rect x="92" y="8" width="30" height="12" rx="4" fill="#1E293B"/>
        <rect x="92" y="80" width="30" height="12" rx="4" fill="#1E293B"/>
        <rect x="234" y="9" width="30" height="12" rx="4" fill="#1E293B"/>
        <rect x="234" y="79" width="30" height="12" rx="4" fill="#1E293B"/>
        <rect x="12" y="18" width="194" height="74" rx="12" fill="rgba(15,23,42,0.18)"/>
        <rect x="212" y="20" width="76" height="68" rx="16" fill="rgba(15,23,42,0.18)"/>
        <rect x="196" y="34" width="22" height="32" rx="5" fill="#334155" stroke="#1E293B" stroke-width="2.4"/>
        <rect x="10" y="13" width="192" height="74" rx="11" fill="${bg}" stroke="${border}" stroke-width="4.5"/>
        <rect x="18" y="20" width="176" height="60" rx="7" fill="#FFFBF2" opacity="0.88" stroke="${border}" stroke-width="2"/>
        <g stroke="${roof}" stroke-width="3.2" stroke-linecap="round">
          <line x1="48" y1="26" x2="48" y2="74"/><line x1="84" y1="26" x2="84" y2="74"/>
          <line x1="120" y1="26" x2="120" y2="74"/><line x1="156" y1="26" x2="156" y2="74"/>
        </g>
        <rect x="11" y="21" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
        <rect x="11" y="65" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
        <rect x="210" y="16" width="78" height="68" rx="15" fill="${bg}" stroke="${border}" stroke-width="4.5"/>
        <rect x="217" y="24" width="32" height="52" rx="8" fill="${roof}" stroke="${border}" stroke-width="2"/>
        <rect x="252" y="22" width="23" height="56" rx="7" fill="#BAE6FD" stroke="#1E293B" stroke-width="2.4"/>
        <line x1="258" y1="28" x2="269" y2="40" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
        <rect x="246" y="10" width="9" height="7" rx="3" fill="${border}"/>
        <rect x="246" y="83" width="9" height="7" rx="3" fill="${border}"/>
        <rect x="280" y="23" width="8" height="14" rx="3" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
        <rect x="280" y="63" width="8" height="14" rx="3" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
      `;
    }
  } else if (style === 'hero') {
    // Hero Crimson Toy Sports Roadster with twin racing stripes & golden star!
    inner = `
      <rect x="34" y="8" width="34" height="13" rx="4.5" fill="#1E293B"/>
      <rect x="34" y="79" width="34" height="13" rx="4.5" fill="#1E293B"/>
      <rect x="132" y="8" width="34" height="13" rx="4.5" fill="#1E293B"/>
      <rect x="132" y="79" width="34" height="13" rx="4.5" fill="#1E293B"/>
      <rect x="12" y="19" width="178" height="70" rx="24" fill="rgba(15,23,42,0.2)"/>
      <rect x="10" y="14" width="180" height="72" rx="24" fill="#E64430" stroke="#8A1C0F" stroke-width="4.5"/>
      <rect x="18" y="19" width="162" height="11" rx="5.5" fill="rgba(255,255,255,0.22)"/>
      <rect x="15" y="40" width="170" height="6.5" rx="3" fill="#FFFDF8" opacity="0.92"/>
      <rect x="15" y="53.5" width="170" height="6.5" rx="3" fill="#FFFDF8" opacity="0.92"/>
      <rect x="122" y="9" width="10" height="7" rx="3" fill="#8A1C0F"/>
      <rect x="122" y="84" width="10" height="7" rx="3" fill="#8A1C0F"/>
      <rect x="33" y="25" width="22" height="50" rx="8" fill="#7DD3FC" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M122 22 H142 Q152 22 152 34 V66 Q152 78 142 78 H122 Z" fill="#BAE6FD" stroke="#1E293B" stroke-width="2.6"/>
      <line x1="130" y1="28" x2="144" y2="43" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round" opacity="0.88"/>
      <rect x="52" y="23" width="74" height="54" rx="14" fill="#FF6F59" stroke="#8A1C0F" stroke-width="2.8"/>
      <path d="M89 33L93.5 43.2L104.5 44.3L96.2 51.6L98.5 62.5L89 56.8L79.5 62.5L81.8 51.6L73.5 44.3L84.5 43.2Z"
            fill="#FDE047" stroke="#854D0E" stroke-width="2" stroke-linejoin="round"/>
      <rect x="179" y="22" width="10" height="16" rx="4" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.8"/>
      <rect x="179" y="62" width="10" height="16" rx="4" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.8"/>
      <rect x="11" y="24" width="6" height="15" rx="3" fill="#FCA5A5"/>
      <rect x="11" y="61" width="6" height="15" rx="3" fill="#FCA5A5"/>
    `;
  } else if (style === 'taxi') {
    // Classic Gold City Taxi with checkered hood stripe & roof sign!
    inner = `
      <rect x="34" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="34" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="134" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="134" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="12" y="18" width="178" height="72" rx="20" fill="rgba(15,23,42,0.18)"/>
      <rect x="10" y="14" width="180" height="72" rx="20" fill="${bg}" stroke="${border}" stroke-width="4.5"/>
      <g fill="#1E293B" opacity="0.82">
        <rect x="155" y="24" width="8" height="9"/><rect x="163" y="33" width="8" height="9"/>
        <rect x="155" y="42" width="8" height="9"/><rect x="163" y="51" width="8" height="9"/>
        <rect x="155" y="60" width="8" height="9"/><rect x="163" y="69" width="8" height="7"/>
      </g>
      <rect x="32" y="25" width="22" height="50" rx="7" fill="#93C5FD" stroke="#1E293B" stroke-width="2.4"/>
      <rect x="124" y="23" width="26" height="54" rx="8" fill="#BAE6FD" stroke="#1E293B" stroke-width="2.5"/>
      <line x1="131" y1="28" x2="143" y2="41" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
      <rect x="52" y="23" width="74" height="54" rx="12" fill="${roof}" stroke="${border}" stroke-width="2.6"/>
      <rect x="81" y="33" width="16" height="34" rx="5" fill="#FFFDF8" stroke="#1E293B" stroke-width="2.2"/>
      <rect x="85.5" y="40" width="7" height="20" rx="2.5" fill="#F59E0B"/>
      <rect x="180" y="22" width="9" height="15" rx="3.5" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.6"/>
      <rect x="180" y="63" width="9" height="15" rx="3.5" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.6"/>
      <rect x="11" y="24" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
      <rect x="11" y="62" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
    `;
  } else if (style === 'van') {
    // Playful Adventure Van / Jeep with roof rack & rear spare wheel!
    inner = `
      <rect x="34" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="34" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="134" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="134" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="5" y="34" width="10" height="32" rx="4" fill="#1E293B"/>
      <rect x="14" y="18" width="176" height="72" rx="16" fill="rgba(15,23,42,0.18)"/>
      <rect x="12" y="14" width="178" height="72" rx="16" fill="${bg}" stroke="${border}" stroke-width="4.5"/>
      <rect x="18" y="18" width="164" height="10" rx="5" fill="rgba(255,255,255,0.2)"/>
      <rect x="136" y="22" width="26" height="56" rx="7" fill="#BAE6FD" stroke="#1E293B" stroke-width="2.5"/>
      <line x1="143" y1="27" x2="155" y2="40" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
      <rect x="28" y="23" width="106" height="54" rx="10" fill="${roof}" stroke="${border}" stroke-width="2.5"/>
      <line x1="52" y1="25" x2="52" y2="75" stroke="${border}" stroke-width="4" stroke-linecap="round" opacity="0.72"/>
      <line x1="104" y1="25" x2="104" y2="75" stroke="${border}" stroke-width="4" stroke-linecap="round" opacity="0.72"/>
      <rect x="64" y="33" width="28" height="34" rx="6" fill="rgba(255,255,255,0.45)" stroke="${border}" stroke-width="1.8"/>
      <rect x="130" y="9" width="9" height="7" rx="3" fill="${border}"/>
      <rect x="130" y="84" width="9" height="7" rx="3" fill="${border}"/>
      <rect x="181" y="22" width="8" height="15" rx="3" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
      <rect x="181" y="63" width="8" height="15" rx="3" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
      <rect x="13" y="23" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
      <rect x="13" y="63" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
    `;
  } else {
    // Cozy Rounded Toy Coupe / Sedan
    inner = `
      <rect x="34" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="34" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="134" y="8" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="134" y="80" width="32" height="12" rx="4" fill="#1E293B"/>
      <rect x="12" y="18" width="178" height="72" rx="23" fill="rgba(15,23,42,0.18)"/>
      <rect x="10" y="14" width="180" height="72" rx="23" fill="${bg}" stroke="${border}" stroke-width="4.5"/>
      <rect x="18" y="19" width="162" height="11" rx="5.5" fill="rgba(255,255,255,0.22)"/>
      <rect x="122" y="9" width="9" height="7" rx="3" fill="${border}"/>
      <rect x="122" y="84" width="9" height="7" rx="3" fill="${border}"/>
      <rect x="34" y="26" width="22" height="48" rx="8" fill="#93C5FD" stroke="#1E293B" stroke-width="2.4"/>
      <rect x="124" y="23" width="26" height="54" rx="8" fill="#BAE6FD" stroke="#1E293B" stroke-width="2.5"/>
      <line x1="131" y1="28" x2="143" y2="41" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
      <rect x="54" y="24" width="72" height="52" rx="14" fill="${roof}" stroke="${border}" stroke-width="2.6"/>
      <rect x="66" y="31" width="46" height="9" rx="4.5" fill="rgba(255,255,255,0.38)"/>
      <rect x="180" y="22" width="9" height="15" rx="3.5" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
      <rect x="180" y="63" width="9" height="15" rx="3.5" fill="#FEF08A" stroke="#CA8A04" stroke-width="1.6"/>
      <rect x="11" y="24" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
      <rect x="11" y="62" width="6" height="14" rx="2.5" fill="#FCA5A5"/>
    `;
  }

  if (v.dir === 'V') {
    return `<svg class="tj-car-svg" viewBox="0 0 100 ${lenUnits}" aria-hidden="true"><g transform="translate(100 0) rotate(90)">${inner}</g></svg>`;
  }
  return `<svg class="tj-car-svg" viewBox="0 0 ${lenUnits} 100" aria-hidden="true">${inner}</svg>`;
}

export function renderRound(container, round, callbacks) {
  let solved = false;
  let usedHint = false;
  const n = round.size;
  let pos = round.initialPos.slice();
  const history = [];
  let selectedIdx = 0;
  let hintMove = null;
  let victoryTimer = null;

  const wrap = document.createElement('div');
  wrap.className = 'tj-wrap';

  const statsBar = document.createElement('div');
  statsBar.className = 'tj-stats';
  wrap.appendChild(statsBar);

  const stageRow = document.createElement('div');
  stageRow.className = 'tj-stage-row';

  const board = document.createElement('div');
  board.className = `tj-board size-${n}`;
  board.style.setProperty('--tj-n', String(n));
  stageRow.appendChild(board);

  // Static parking lot courtyard bays (built once!)
  const lotBg = document.createElement('div');
  lotBg.className = 'tj-lot-bg';
  lotBg.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  lotBg.style.gridTemplateRows = `repeat(${n}, 1fr)`;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const bay = document.createElement('div');
      bay.className = `tj-bay${r === round.exitRow ? ' is-exit-lane' : ''}`;
      if (r === round.exitRow && c === n - 1) {
        bay.innerHTML = `<span class="tj-exit-chevrons" aria-hidden="true">››</span>`;
      }
      lotBg.appendChild(bay);
    }
  }
  board.appendChild(lotBg);

  // Open curb cutout on the right wall aligned cleanly with exitRow!
  const exitOpening = document.createElement('div');
  exitOpening.className = 'tj-exit-opening';
  exitOpening.style.top = `${(round.exitRow / n) * 100}%`;
  exitOpening.style.height = `${(1 / n) * 100}%`;
  board.appendChild(exitOpening);

  // Sleek unified lane slide-track layer (updated cleanly without touching cars)
  const guidesLayer = document.createElement('div');
  guidesLayer.className = 'tj-guides-layer';
  board.appendChild(guidesLayer);

  // Exit Gate aligned cleanly with exitRow!
  const exitGate = document.createElement('div');
  exitGate.className = 'tj-exit-gate';
  exitGate.style.top = `${((round.exitRow + 0.5) / n) * 100}%`;
  exitGate.innerHTML = `<span class="tj-exit-arrow">EXIT →</span>`;
  board.appendChild(exitGate);

  wrap.appendChild(stageRow);

  const controls = document.createElement('div');
  controls.className = 'tj-controls';

  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'btn btn-secondary';
  undoBtn.textContent = '↩ Undo';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-secondary';
  resetBtn.textContent = 'Reset';

  const hintBtn = document.createElement('button');
  hintBtn.type = 'button';
  hintBtn.className = 'btn btn-secondary';
  hintBtn.id = 'tj-hint-btn';
  hintBtn.textContent = 'Show Move';

  controls.appendChild(undoBtn);
  controls.appendChild(resetBtn);
  controls.appendChild(hintBtn);
  wrap.appendChild(controls);

  function renderLaneGuides() {
    guidesLayer.innerHTML = '';
    if (solved) return;

    const selV = round.vehicles[selectedIdx];
    const selP = pos[selectedIdx];
    const bounds = getSlideBounds(n, round.vehicles, pos, selectedIdx);

    // Build up to 2 sleek unified pill rails: before the car & after the car
    const segments = [];
    if (bounds.minP < selP) {
      segments.push({
        kind: 'before',
        startCell: bounds.minP,
        endCell: selP - 1,
        arrow: selV.dir === 'H' ? '‹' : '⌃',
      });
    }
    if (bounds.maxP > selP) {
      segments.push({
        kind: 'after',
        startCell: selP + selV.len,
        endCell: bounds.maxP + selV.len - 1,
        arrow: selV.dir === 'H' ? '›' : '⌄',
      });
    }

    for (const seg of segments) {
      const span = seg.endCell - seg.startCell + 1;
      const rail = document.createElement('div');
      rail.className = `tj-lane-rail ${selV.dir === 'H' ? 'dir-h' : 'dir-v'}${selectedIdx === 0 && seg.kind === 'after' && bounds.maxP === n - 2 ? ' is-escape-rail' : ''}`;

      if (selV.dir === 'H') {
        rail.style.left = `${(seg.startCell / n) * 100}%`;
        rail.style.top = `${(selV.fixed / n) * 100}%`;
        rail.style.width = `${(span / n) * 100}%`;
        rail.style.height = `${(1 / n) * 100}%`;
      } else {
        rail.style.left = `${(selV.fixed / n) * 100}%`;
        rail.style.top = `${(seg.startCell / n) * 100}%`;
        rail.style.width = `${(1 / n) * 100}%`;
        rail.style.height = `${(span / n) * 100}%`;
      }

      const trackInner = document.createElement('div');
      trackInner.className = 'tj-lane-track';
      rail.appendChild(trackInner);

      for (let i = 0; i < span; i++) {
        const cellCoord = seg.startCell + i;
        const dest = seg.kind === 'before' ? cellCoord : cellCoord - selV.len + 1;
        const stopBtn = document.createElement('button');
        stopBtn.type = 'button';
        stopBtn.className = 'tj-lane-stop';
        if (hintMove && hintMove.idx === selectedIdx && dest === hintMove.to) {
          stopBtn.classList.add('is-hint-target');
        }
        const r = selV.dir === 'H' ? selV.fixed : cellCoord;
        const c = selV.dir === 'H' ? cellCoord : selV.fixed;
        stopBtn.dataset.r = String(r);
        stopBtn.dataset.c = String(c);
        stopBtn.setAttribute('aria-label', `Slide ${selV.color.name} to row ${r + 1} col ${c + 1}`);
        stopBtn.innerHTML = `<span class="tj-stop-pip" aria-hidden="true">${seg.arrow}</span>`;
        stopBtn.addEventListener('click', () => commitMove(selectedIdx, dest));
        trackInner.appendChild(stopBtn);
      }

      guidesLayer.appendChild(rail);
    }
  }

  function getVehicleLabel(v, isTarget) {
    if (isTarget) return 'Red Car';
    const colorWord = (v.color.name || 'Blue').split(' ')[0];
    if (v.len >= 3) return v.color.style === 'bus' ? `${colorWord} Bus` : `${colorWord} Truck`;
    if (v.color.style === 'taxi') return `${colorWord} Taxi`;
    if (v.color.style === 'van') return `${colorWord} Van`;
    return `${colorWord} Car`;
  }

  // Persistent vehicle DOM nodes (built ONCE so glides & escapes are 100% silky!)
  const carEls = round.vehicles.map((v, idx) => {
    const car = document.createElement('div');
    car.className = `tj-car ${v.dir === 'H' ? 'dir-h' : 'dir-v'}${idx === 0 ? ' is-target-car' : ''}`;
    car.dataset.carIdx = String(idx);
    car.setAttribute('role', 'button');
    car.setAttribute('tabindex', '0');
    car.setAttribute(
      'aria-label',
      `${getVehicleLabel(v, idx === 0)}, ${v.dir === 'H' ? 'horizontal' : 'vertical'}, length ${v.len}`
    );
    car.style.width = `${((v.dir === 'H' ? v.len : 1) / n) * 100}%`;
    car.style.height = `${((v.dir === 'H' ? 1 : v.len) / n) * 100}%`;
    car.innerHTML = renderVehicleSvg(v, idx === 0);

    // Butter-smooth pointer drag + instant lane guide update + zero-sticky Red Car escape!
    car.addEventListener('pointerdown', (e) => {
      if (solved) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();

      if (selectedIdx !== idx) {
        selectedIdx = idx;
        syncVehicles();
        renderLaneGuides();
      }

      const rect = board.getBoundingClientRect();
      const cellPx = rect.width / n;
      const bounds = getSlideBounds(n, round.vehicles, pos, idx);
      const canEscapeNow = idx === 0 && bounds.maxP === n - 2;
      const maxDragP = canEscapeNow ? bounds.maxP + 0.52 : bounds.maxP;
      const startClient = v.dir === 'H' ? e.clientX : e.clientY;
      const origP = pos[idx];
      let dragged = false;
      let currentFloatP = origP;
      let finished = false;

      try {
        car.setPointerCapture(e.pointerId);
      } catch {}
      car.classList.add('is-dragging');

      const detach = () => {
        if (finished) return;
        finished = true;
        car.removeEventListener('pointermove', onMove);
        car.removeEventListener('pointerup', onUp);
        car.removeEventListener('pointercancel', onUp);
        car.classList.remove('is-dragging');
        try {
          if (car.hasPointerCapture(e.pointerId)) car.releasePointerCapture(e.pointerId);
        } catch {}
      };

      const onMove = (ev) => {
        if (finished || ev.pointerId !== e.pointerId) return;
        const curClient = v.dir === 'H' ? ev.clientX : ev.clientY;
        const deltaPx = curClient - startClient;
        if (Math.abs(deltaPx) > 5) dragged = true;
        const rawP = origP + deltaPx / cellPx;
        currentFloatP = Math.max(bounds.minP, Math.min(maxDragP, rawP));
        if (v.dir === 'H') {
          car.style.left = `${(currentFloatP / n) * 100}%`;
        } else {
          car.style.top = `${(currentFloatP / n) * 100}%`;
        }

        // Zero-sticky auto-escape: as soon as the Red Car nose reaches the open exit gateway, launch!
        if (canEscapeNow && dragged && currentFloatP >= n - 2 - 0.14) {
          detach();
          commitMove(0, n - 2);
        }
      };

      const onUp = (ev) => {
        if (finished || ev.pointerId !== e.pointerId) return;
        detach();

        let snapped = Math.round(currentFloatP);
        if (canEscapeNow && dragged && currentFloatP >= n - 2 - 0.42) {
          snapped = n - 2;
        } else {
          snapped = Math.max(bounds.minP, Math.min(bounds.maxP, snapped));
        }

        if (dragged && snapped !== origP) {
          commitMove(idx, snapped);
        } else {
          if (!dragged) callbacks.playClick();
          syncVehicles();
          renderLaneGuides();
        }
      };

      car.addEventListener('pointermove', onMove);
      car.addEventListener('pointerup', onUp);
      car.addEventListener('pointercancel', onUp);
    });

    board.appendChild(car);
    return car;
  });

  function syncVehicles() {
    round.vehicles.forEach((v, idx) => {
      const car = carEls[idx];
      const p = pos[idx];
      const isEscaped = solved && idx === 0;
      const drawP = isEscaped ? n - 2 + 0.34 : p;

      car.style.left = `${((v.dir === 'H' ? drawP : v.fixed) / n) * 100}%`;
      car.style.top = `${((v.dir === 'H' ? v.fixed : drawP) / n) * 100}%`;
      car.classList.toggle('is-selected', idx === selectedIdx && !solved);
      car.classList.toggle('is-hint-car', Boolean(hintMove && hintMove.idx === idx && !solved));
      car.classList.toggle('is-escaped', isEscaped);
      car.setAttribute('tabindex', solved ? '-1' : '0');
    });
  }

  resetBtn.id = 'tj-reset-btn';
  const resetConfirm = createResetConfirm({
    registerCleanup: callbacks.registerCleanup,
    onChange: () => syncResetBtn(),
  });

  function syncResetBtn() {
    const canReset = !solved && history.length > 0;
    if (!canReset && resetConfirm.isArmed()) resetConfirm.disarm();
    resetBtn.disabled = !canReset;
    resetConfirm.syncButton(resetBtn, 'Reset', 'Sure? Reset');
  }

  function updateHud() {
    statsBar.innerHTML = solved
      ? `<span class="tj-stat-pill">Moves: <strong>${history.length}</strong> · Best: <strong>${round.minMoves}</strong></span>`
      : `<span class="tj-stat-pill">Moves: <strong>${history.length}</strong></span>`;
    undoBtn.disabled = solved || history.length === 0;
    syncResetBtn();
    hintBtn.disabled = solved;
    exitGate.classList.toggle('is-solved', solved);
    exitGate.innerHTML = solved
      ? `<span class="tj-exit-arrow">EXIT ✓</span>`
      : `<span class="tj-exit-arrow">EXIT →</span>`;
  }

  function draw() {
    updateHud();
    syncVehicles();
    renderLaneGuides();
  }

  function commitMove(idx, newP) {
    if (solved || newP === pos[idx]) return;
    resetConfirm.disarm();
    history.push(pos.slice());
    pos[idx] = newP;
    selectedIdx = idx;
    hintMove = null;
    callbacks.playClick();

    if (pos[0] === n - 2) {
      solved = true;
      draw();
      const moveCount = history.length;
      const eff = round.minMoves / Math.max(moveCount, round.minMoves);
      const quality = usedHint
        ? Number(Math.min(0.65, eff).toFixed(2))
        : moveCount <= round.minMoves + 1
          ? 1.0
          : Number(Math.max(0.5, eff).toFixed(2));
      const reflection = {
        question: 'How did you plan the escape?',
        options: [
          { label: 'Worked backward from EXIT', good: true, reply: 'Working backward unlocks tough jams!' },
          { label: 'Cleared a long truck first', good: true, reply: 'Making room for trucks opens the board!' },
          { label: 'Slid cars until a gap opened', good: false, reply: 'Next puzzle, spot the Red Car’s blocker first!' },
        ],
      };
      // Let the Red Car finish its smooth exit glide before mounting the victory banner (zero jolt!)
      victoryTimer = setTimeout(() => {
        victoryTimer = null;
        callbacks.onCorrect(
          !usedHint && moveCount <= round.minMoves + 2,
          'Clear road!',
          {
            quality,
            parMoves: round.minMoves,
            actualMoves: moveCount,
            subtype: round.subkind || `rush-t${round.tier}`,
            reflection,
            teachBack: `Show someone how working backward freed the Red Car in ${moveCount} moves!`,
          }
        );
      }, 270);
      return;
    }
    draw();
  }

  undoBtn.addEventListener('click', () => {
    if (solved || history.length === 0) return;
    resetConfirm.disarm();
    callbacks.playClick();
    pos = history.pop();
    hintMove = null;
    draw();
  });

  resetBtn.addEventListener('click', () => {
    if (solved || history.length === 0) return;
    callbacks.playClick();
    if (!resetConfirm.requestConfirm()) return;
    pos = round.initialPos.slice();
    history.length = 0;
    hintMove = null;
    draw();
  });

  hintBtn.addEventListener('click', () => {
    if (solved) return;
    resetConfirm.disarm();
    callbacks.playClick();
    const res = solveTrafficJam(n, round.vehicles, pos, 8000);
    if (res.solvable && res.firstMove) {
      usedHint = true;
      hintMove = res.firstMove;
      selectedIdx = res.firstMove.idx;
      draw();
    }
  });

  // Keyboard arrow nudge for selected vehicle
  const onKey = (e) => {
    if (solved || shouldIgnoreKeyEvent(e)) return;
    const v = round.vehicles[selectedIdx];
    const bounds = getSlideBounds(n, round.vehicles, pos, selectedIdx);
    if (v.dir === 'H' && e.key === 'ArrowRight' && pos[selectedIdx] < bounds.maxP) {
      e.preventDefault();
      commitMove(selectedIdx, pos[selectedIdx] + 1);
    } else if (v.dir === 'H' && e.key === 'ArrowLeft' && pos[selectedIdx] > bounds.minP) {
      e.preventDefault();
      commitMove(selectedIdx, pos[selectedIdx] - 1);
    } else if (v.dir === 'V' && e.key === 'ArrowDown' && pos[selectedIdx] < bounds.maxP) {
      e.preventDefault();
      commitMove(selectedIdx, pos[selectedIdx] + 1);
    } else if (v.dir === 'V' && e.key === 'ArrowUp' && pos[selectedIdx] > bounds.minP) {
      e.preventDefault();
      commitMove(selectedIdx, pos[selectedIdx] - 1);
    }
  };
  window.addEventListener('keydown', onKey);
  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => {
      window.removeEventListener('keydown', onKey);
      if (victoryTimer) {
        clearTimeout(victoryTimer);
        victoryTimer = null;
      }
    });
  }

  draw();
  container.appendChild(wrap);
}
