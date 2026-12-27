/**
 * Automated Verification Suite for Daily Thinking Studio
 * Stress-tests all 16 mini-game generators across all 4 tiers,
 * 128-day Daily Mix rotation, exact 3D cube-net folding, logic-grid unique solvability,
 * Track & Beam raytracer, Cage Math CSP uniqueness, Traffic Jam BFS depths,
 * Code Cracker Mastermind logic, all 128 Word Groups boards, Tier 4 Target Forge division,
 * Tier 1-4 Cube Architect build mode, cross-game root transfer, and spaced-retrieval scheduling.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GAMES, PILLARS } from '../js/games/index.js';
import { getDailyMix, getBonusMix, getMonthCalendarData } from '../js/daily.js';
import {
  loadState,
  addProfile,
  recordFactAttempt,
  getTrickyFacts,
  getDueFacts,
  getVerifiedFactKeys,
  recordGameResult,
  recordWordAttempt,
  recordPracticedRoot,
  getDueTransferRoots,
  markRootTransferred,
  daysBetweenKeys,
  recordRoundTelemetry,
  getDifficultyInsights,
  clearRoundTelemetry,
  getGameStage,
  getTierUpRecommendations,
  exportStateJson,
  importStateJson,
} from '../js/storage.js';
import {
  getEffectiveSkill,
  updateGameSkill,
  setGameSkillOverride,
  getDueReviewCount,
} from '../js/adaptive.js';
import { CHIRAL_SHAPES, cellsSignature, rotateCells90CW, flipCellsHorizontal } from '../js/games/shapeShifter.js';
import { foldNet3D, VALID_CUBE_NETS, INVALID_CUBE_NETS } from '../js/games/shapeComposer.js';
import { traceTrack, traceBeam } from '../js/games/trackBeamLab.js';
import { evalOp, canonicalizeExpression } from '../js/games/targetForge.js';
import { countCageSolutions } from '../js/games/cageMath.js';
import { countValidAssignments } from '../js/games/clueGrid.js';
import { solveTrafficJam, DEEP_RUSH_BANKS } from '../js/games/trafficJam.js';
import { evaluateCodeGuess, countConsistentCodes, findContradictedRowIndex } from '../js/games/codeCracker.js';
import { ALL_WORD_GROUP_BANKS } from '../js/games/wordGroups.js';
import { extractRootFamily } from '../js/games/wordBuilder.js';
import { ROOT_TRANSFER_STORIES } from '../js/games/storyDetective.js';

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

// 1. Verify registry structure
check('Registry has 4 pillars and 16 games (4 per pillar)', () => {
  assert.equal(PILLARS.length, 4);
  assert.equal(GAMES.length, 16);
  for (const pil of PILLARS) {
    const count = GAMES.filter((g) => g.meta.pillar === pil.id).length;
    assert.equal(count, 4, `Expected 4 games in ${pil.id}`);
  }
  assert.ok(!GAMES.some((g) => g.meta.id === 'rule-switcher'), 'Retired rule-switcher must not be registered');
});

// 2. Verify Daily Mix 128-day decoupled staggered rotation & uniformity
check('Daily Mix picks 1 game per pillar, avoids consecutive repeats, yields 128 unique combos, and hits all 16 games uniformly over 128 days', () => {
  const counts = Object.fromEntries(GAMES.map((g) => [g.meta.id, 0]));
  const combos = new Set();
  let prevByPillar = null;
  const baseMs = Date.UTC(2026, 10, 1);

  for (let offset = 0; offset < 128; offset++) {
    const d = new Date(baseMs + offset * 86400000);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    const mix = getDailyMix(key);
    assert.equal(mix.length, 4);

    const byPillar = {};
    for (const g of mix) {
      byPillar[g.meta.pillar] = g.meta.id;
      counts[g.meta.id] += 1;
    }
    assert.equal(Object.keys(byPillar).length, 4, `All 4 pillars must appear on ${key}`);
    combos.add(PILLARS.map((p) => byPillar[p.id]).join('|'));

    if (prevByPillar) {
      for (const pil of PILLARS) {
        assert.notEqual(
          byPillar[pil.id],
          prevByPillar[pil.id],
          `Pillar ${pil.id} repeated ${byPillar[pil.id]} on consecutive day ${key}`
        );
      }
    }
    prevByPillar = byPillar;
  }

  assert.equal(combos.size, 128, `Expected 128 unique 4-game mixes over 128 days, got ${combos.size}`);
  for (const g of GAMES) {
    assert.equal(counts[g.meta.id], 32, `Expected ${g.meta.id} to appear exactly 32/128 days, got ${counts[g.meta.id]}`);
  }
});

// Helper to verify Target Forge round has at least one exact solution using available cards
function targetForgeHasSolution(r) {
  const n = r.cards.length;
  if (r.kind === 'two-card') {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        for (const op of r.ops) {
          if (evalOp(r.cards[i], op, r.cards[j]) === r.target) return true;
        }
      }
    }
    return false;
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      for (let k = 0; k < n; k++) {
        if (k === i || k === j) continue;
        for (const op1 of r.ops) {
          const mid = evalOp(r.cards[i], op1, r.cards[j]);
          for (const op2 of r.ops) {
            if (evalOp(mid, op2, r.cards[k]) === r.target) return true;
          }
        }
      }
    }
  }
  return false;
}

// 3. Stress-test all 16 generators across all 4 tiers (25 sessions each)
for (const game of GAMES) {
  for (let tier = 1; tier <= 4; tier++) {
    check(`${game.meta.id} tier ${tier} generates valid sessions (25 runs)`, () => {
      for (let run = 0; run < 25; run++) {
        const rounds = game.generateSession(tier, null);
        assert.ok(Array.isArray(rounds) && rounds.length >= 1);

        for (const r of rounds) {
          assert.ok(r.prompt && typeof r.prompt === 'string', 'Missing prompt');
          assert.ok(r.strategyTip && typeof r.strategyTip === 'string', 'Missing strategyTip');
          assert.ok(!r.prompt.includes('undefined') && !r.prompt.includes('NaN'), `Bad prompt: ${r.prompt}`);

          if (game.meta.id === 'cube-architect') {
            assert.ok(r.total >= 2, 'Total cubes must be >= 2');
            if (r.kind === 'build') {
              const expectedSize = 3;
              const expectedMaxH = tier <= 2 ? 2 : tier === 3 ? 3 : 4;
              const [minTot, maxTot] = tier === 1 ? [3, 7] : tier === 2 ? [5, 10] : tier === 3 ? [8, 14] : [11, 20];
              assert.equal(r.grid.length, expectedSize, `Cube Architect T${tier} build must use ${expectedSize}x${expectedSize} blueprint mat`);
              assert.equal(r.maxAllowedH, expectedMaxH, `Cube Architect T${tier} build maxAllowedH mismatch`);
              assert.ok(r.total >= minTot && r.total <= maxTot, `Build total ${r.total} out of [${minTot}, ${maxTot}] for T${tier}`);
              // Verify strict monotonicity so every column and empty cell is 100% visible
              for (let row = 0; row < expectedSize; row++) {
                for (let col = 0; col < expectedSize; col++) {
                  if (row < expectedSize - 1) assert.ok(r.grid[row][col] >= r.grid[row + 1][col], 'Build tower must be monotone along rows');
                  if (col < expectedSize - 1) assert.ok(r.grid[row][col] >= r.grid[row][col + 1], 'Build tower must be monotone along cols');
                }
              }
            } else {
              if (tier === 4) {
                assert.equal(r.grid.length, 4, 'Cube Architect T4 count/topview must use 4x4 grid');
                const baseCols = r.grid.flat().filter((h) => h > 0).length;
                assert.ok(r.total >= 17 && r.total <= 28, `Cube Architect T4 total ${r.total} out of [17, 28]`);
                assert.ok(r.total - baseCols >= 4, `Cube Architect T4 hidden supports ${r.total - baseCols} must be >= 4`);
              }
              if (r.kind === 'count') {
                assert.equal(new Set(r.choices).size, 4, 'Choices must be 4 unique numbers');
                assert.ok(r.choices.includes(r.answer), 'Choices must include answer');
              } else {
                assert.equal(r.options.length, 4);
                assert.ok(r.correctIdx >= 0 && r.correctIdx < 4);
              }
            }
          }

          if (game.meta.id === 'shape-shifter') {
            if (r.kind === 'mirror') {
              assert.equal(r.leftGrid.length, r.rows);
              assert.equal(r.expectedRight.length, r.rows);
              if (tier === 4) {
                assert.equal(r.rows, 5, 'Shape Shifter T4 mirror must be 5x5');
                assert.ok(
                  r.axis === 'diagonal' || r.axis === 'anti-diagonal',
                  `Shape Shifter T4 mirror axis must be diagonal/anti-diagonal, got ${r.axis}`
                );
              }
              for (let row = 0; row < r.rows; row++) {
                for (let col = 0; col < r.cols; col++) {
                  if (r.axis === 'horizontal') {
                    assert.equal(r.expectedRight[row][col], r.leftGrid[r.rows - 1 - row][col]);
                  } else if (r.axis === 'diagonal') {
                    if (row > col) assert.equal(r.expectedRight[row][col], r.leftGrid[col][row]);
                  } else if (r.axis === 'anti-diagonal') {
                    if (row + col > r.rows - 1) {
                      assert.equal(r.expectedRight[row][col], r.leftGrid[r.rows - 1 - col][r.rows - 1 - row]);
                    }
                  } else {
                    assert.equal(r.expectedRight[row][col], r.leftGrid[row][r.cols - 1 - col]);
                  }
                }
              }
            } else if (r.kind === 'rotate') {
              if (tier === 3) assert.ok(r.startCells.length >= 5, `T3 rotate shape too small: ${r.shapeName}`);
              if (tier === 4) assert.ok(r.startCells.length >= 6, `T4 rotate shape too small: ${r.shapeName}`);
              assert.notEqual(cellsSignature(r.startCells), r.targetSig, 'Start shape must not already match target');
              let cur = r.startCells;
              const matches = [];
              for (let t = 0; t < 4; t++) {
                if (cellsSignature(cur) === r.targetSig) matches.push(t);
                cur = rotateCells90CW(cur);
              }
              if (r.isFlippedImpostor) {
                assert.equal(matches.length, 0, 'Flipped impostor must NEVER match via rotation!');
              } else {
                assert.ok(matches.includes(r.turnsNeededCW), `Expected CW match at ${r.turnsNeededCW}, got ${matches}`);
                if (r.predictFirst) {
                  assert.equal(matches.length, 1, `Predict-first must have 1 unambiguous rotation match, got ${matches}`);
                }
              }
            }
          }

          if (game.meta.id === 'shape-composer') {
            if (tier === 2) {
              assert.equal(r.kind, 'tile-fit', 'Tier 2 Shape Composer must not include 3D cube-net folding');
            }
            if (r.kind === 'tile-fit') {
              const pieceArea = r.pieces.reduce((s, p) => s + p.cells.length, 0);
              assert.equal(pieceArea, r.targetCells.length, 'Tile-fit pieces area must match silhouette area');
              assert.ok(r.pieces.length >= 2);
              if (tier === 4) {
                assert.equal(r.pieces.length, 4, 'Tier 4 Tile-Fit must use 4 pieces');
                assert.ok(pieceArea >= 15, `Tier 4 Tile-Fit area ${pieceArea} must be >= 15`);
              }
            } else if (r.kind === 'cube-net-valid') {
              const folded = foldNet3D(r.cells);
              assert.equal(folded.valid, r.isValid, 'Cube net validity must match exact 3D folder');
              const netName = r.signature.split(':')[1];
              if (tier === 4) {
                assert.ok(
                  !['Cross-1', 'Cross-2', 'Block-2x3', 'Long-5'].includes(netName),
                  `Tier 4 cube net must exclude trivial net ${netName}`
                );
              }
            } else if (r.kind === 'cube-net-opposite') {
              const folded = foldNet3D(r.cells);
              assert.equal(folded.valid, true, 'Opposite-face round must use a valid cube net');
              assert.equal(r.faceLabels[folded.oppositeOf0], r.answer, 'Opposite label must match 3D folder');
              assert.equal(new Set(r.options).size, 4);
              assert.ok(r.options.includes(r.answer));
              const netName = r.signature.split(':')[1];
              if (tier === 4) {
                assert.ok(
                  !['Cross-1', 'Cross-2'].includes(netName),
                  `Tier 4 opposite-face net must exclude trivial Cross net ${netName}`
                );
              }
            }
          }

          if (game.meta.id === 'number-line') {
            assert.ok(r.target >= r.min && r.target <= r.max, `Target ${r.target} out of [${r.min}, ${r.max}]`);
            assert.notEqual(r.startPos, r.target, `Number line frog must not start right on target (${r.targetLabel})`);
            assert.ok(r.tolerance > 0);
            if (tier === 3) {
              assert.notEqual(r.targetLabel, '1/2', 'Tier 3 Number Line must skip trivial 1/2');
            }
            if (tier === 4) {
              assert.ok(['int', 'percent', 'decimal'].includes(r.displayMode), `Unexpected T4 displayMode: ${r.displayMode}`);
              if (r.displayMode === 'int') {
                assert.equal(r.min, -15);
                assert.equal(r.max, 15);
                assert.ok(r.startPos < 0 || r.target < 0, `T4 integer hop must involve negative numbers (${r.targetLabel})`);
                assert.ok(!r.targetLabel.includes('-'), `T4 targetLabel should use Unicode minus: ${r.targetLabel}`);
              } else if (r.displayMode === 'percent') {
                assert.ok(r.targetLabel.includes('→ ?%'), `T4 percent must require fraction/decimal conversion, got ${r.targetLabel}`);
              } else if (r.displayMode === 'decimal') {
                assert.equal(r.min, -2);
                assert.equal(r.max, 2);
                assert.ok(r.target < 0, `T4 neg-rational target must be negative, got ${r.target}`);
              }
            }
          }

          if (game.meta.id === 'fact-studio') {
            assert.equal(r.warmups.length, 3);
            assert.ok(r.fluencyQueue.length >= 50, `Expected >=50 unique fluency items, got ${r.fluencyQueue.length}`);
            if (tier === 1) {
              assert.equal(r.useTimedSprint, false, 'Tier 1 must NEVER use timed sprint');
              for (const w of r.warmups) assert.ok(w.answer <= 16, `T1 warmup too large: ${w.prompt} = ${w.answer}`);
            }
            if (tier === 2) {
              for (const w of r.warmups) assert.ok(w.answer <= 45, `T2 warmup exceeds T2 curriculum: ${w.prompt} = ${w.answer}`);
            }
            const warmupKeys = new Set(r.warmups.map((w) => w.factKey));
            assert.equal(warmupKeys.size, 3, 'Warm-ups must have 3 unique factKeys');
            const fluencyKeys = new Set(r.fluencyQueue.map((f) => f.factKey));
            assert.equal(
              fluencyKeys.size,
              r.fluencyQueue.length,
              'Fluency queue must NOT contain duplicate factKeys within a session'
            );
            for (const w of r.warmups) {
              assert.ok(Number.isFinite(w.answer));
              assert.ok(!fluencyKeys.has(w.factKey), `Warm-up ${w.factKey} must not immediately repeat in sprint`);
            }
            for (const f of r.fluencyQueue) {
              assert.ok(Number.isFinite(f.answer));
              if (tier === 4) {
                assert.ok(
                  !['6x4', '4x6', '24/6', '24/4'].includes(f.factKey) && !/(^|x)10($|x)|\/10$/.test(f.factKey),
                  `T4 fluency must exclude trivial fact ${f.factKey}`
                );
              }
            }
          }

          if (game.meta.id === 'target-forge') {
            assert.equal(r.cards.length, 5, 'Target Forge should offer 5 cards');
            assert.ok(Number.isFinite(r.target));
            assert.ok(targetForgeHasSolution(r), `Target Forge round must be solvable (${r.sampleSolution})`);
            if (tier === 1) {
              assert.ok(r.target >= 6 && r.target <= 16, `T1 Target Forge bond ${r.target} out of [6, 16]`);
            }
            if (tier === 2) {
              assert.equal(r.defaultOp, '+', 'Tier 2 Target Forge must default to + (no operator giveaway)');
            }
            if (tier === 3 && r.kind === 'two-card') {
              assert.ok(r.target >= 20, `T3 Factor Forge target ${r.target} must be >= 20`);
            }
            if (tier === 4) {
              assert.equal(r.kind, 'three-card', 'Tier 4 Target Forge must be 100% 3-card expressions');
              assert.equal(r.defaultOp, '+', 'Tier 4 Target Forge must default to + (no operator giveaway)');
              assert.equal(r.ops.length, 4, 'Tier 4 Target Forge must expose 4 stacked operator tiles');
              assert.ok(r.ops.includes('÷'), 'Tier 4 Target Forge must include ÷ operator tile');
              assert.ok(r.target >= 28, `T4 Target Forge target ${r.target} must be >= 28`);
            }
          }

          if (game.meta.id === 'track-beam-lab') {
            if (tier <= 2) {
              assert.equal(r.kind, 'track');
              assert.equal(traceTrack(r.solutionGrid).solved, true, `Track solution T${tier} must solve`);
              assert.equal(traceTrack(r.initialGrid).solved, false, `Track initial T${tier} must not start solved`);
            } else {
              assert.equal(r.kind, 'beam');
              const solT = traceBeam(r.solutionGrid);
              const initT = traceBeam(r.initialGrid);
              assert.equal(solT.solved, true, `Beam solution T${tier} must solve`);
              assert.equal(initT.solved, false, `Beam initial T${tier} must not start solved`);
              if (tier === 4) {
                assert.equal(solT.totalTargets, 2, 'Tier 4 Beam Lab must split laser to hit 2 Crystal Targets');
              }
            }
          }

          if (game.meta.id === 'cage-math') {
            assert.equal(
              countCageSolutions(r.size, r.cages, 2),
              1,
              `Cage Math T${tier} (${r.size}x${r.size}) must have EXACTLY 1 unique solution`
            );
            if (tier === 1) {
              assert.equal(r.size, 3);
              assert.ok(r.cages.every((c) => c.op === '' || c.op === '+'), 'T1 Cage Math must be + only');
            }
            if (tier === 3) {
              assert.equal(r.size, 4);
              assert.ok(r.cages.filter((c) => c.op === '×').length >= 2, 'T3 Cage Math must have >= 2 multiplication cages');
            }
            if (tier === 4 && r.size === 5) {
              assert.ok(r.cages.some((c) => c.op === '×') && r.cages.some((c) => c.op === '÷'), 'T4 5x5 Cage Math must include × and ÷');
            }
          }

          if (game.meta.id === 'balance-lab') {
            assert.ok(typeof r.signature === 'string' && r.signature.length > 0, 'Balance Lab round needs signature');
            assert.ok(!r.strategyTip.includes('Berrys') && !r.speakPrompt.includes('Berrys'), 'Must pluralize Berries properly');
            if (r.kind === 'function-machine') {
              assert.equal(r.examples.length, 3, 'Function Machine must show 3 examples');
              assert.ok(typeof r.ruleLabel === 'string' && r.ruleLabel.length > 0);
              assert.equal(new Set(r.choices).size, 4);
              assert.ok(r.choices.includes(r.answer));
              assert.ok(Array.isArray(r.probes) && r.probes.length >= 2, 'Function Machine must provide experimental probes');
              const shownIns = new Set([...r.examples.map((e) => e.inVal), r.testIn]);
              for (const pr of r.probes) {
                assert.ok(!shownIns.has(pr.inVal), `Probe ${pr.inVal} must not duplicate shown inputs`);
                assert.ok(Number.isInteger(pr.outVal) && pr.outVal >= 0, 'Probe output must be clean non-negative integer');
              }
            } else {
              assert.ok(r.scales.length >= 1);
              if (tier === 3) {
                assert.notEqual(r.kind, 'compare', 'Tier 3 Balance Lab must not serve Tier 1 compare rounds');
              }
              if (tier === 4) {
                assert.ok(!r.signature.startsWith('alg:'), 'Tier 4 Balance Lab must not serve 1-step visualAlgebra rounds');
              }
              for (const sc of r.scales) {
                assert.ok(sc.left.length >= 1 && sc.left.length <= 4, `Left pan overflow: ${sc.left.length}`);
                assert.ok(sc.right.length >= 1 && sc.right.length <= 4, `Right pan overflow: ${sc.right.length}`);
              }
              if (r.kind === 'numeric') {
                assert.equal(new Set(r.choices).size, 4);
                assert.ok(r.choices.includes(r.answer));
                assert.ok(r.answer >= 1);
              } else {
                assert.equal(r.options.length, 3);
                assert.ok(r.options.some((o) => o.key === r.answerKey));
              }
            }
          }

          if (game.meta.id === 'traffic-jam') {
            const expectedRanges = { 1: [2, 4], 2: [4, 6], 3: [7, 10], 4: [11, 17] };
            const [lo, hi] = expectedRanges[tier];
            assert.ok(r.minMoves >= lo && r.minMoves <= hi, `Traffic Jam T${tier} minMoves ${r.minMoves} outside [${lo}..${hi}]`);
            if (run < 6) {
              const check = solveTrafficJam(r.size, r.vehicles, r.initialPos, 10000);
              assert.equal(check.solvable, true, `Traffic Jam T${tier} must be solvable`);
              assert.equal(check.minMoves, r.minMoves, `Traffic Jam BFS mismatch on ${r.signature}`);
            }
          }

          if (game.meta.id === 'code-cracker') {
            assert.equal(r.secret.length, r.slots);
            if (tier === 1) {
              assert.equal(r.feedbackMode, 'per-slot');
              assert.equal(r.allowDuplicates, false);
            } else {
              assert.equal(r.feedbackMode, 'summary');
            }
            if (tier <= 3) {
              assert.equal(new Set(r.secret).size, r.slots, `T${tier} Code Cracker secret must have unique icons`);
            } else {
              assert.equal(r.allowDuplicates, true, 'T4 Code Cracker must allow duplicate icons');
            }
            const winEval = evaluateCodeGuess(r.secret, r.secret);
            assert.equal(winEval.solved, true);
            assert.equal(winEval.exact, r.slots);
          }

          if (game.meta.id === 'clue-grid') {
            assert.equal(r.chars.length, r.size);
            assert.equal(r.items.length, r.size);
            assert.equal(
              countValidAssignments(r.clues, r.size),
              1,
              `Clue Grid must have EXACTLY 1 unique solution (got ${countValidAssignments(r.clues, r.size)})`
            );
            for (const txt of r.clueTexts) {
              assert.ok(!txt.includes('the Soccer') && !txt.includes('the Tennis') && !txt.includes('the Mars') && !txt.includes('the Teal'), `Awkward article in clue: ${txt}`);
            }
            const isCount = r.clues.filter((cl) => cl.type === 'is').length;
            if (tier === 1 || tier === 3) {
              assert.equal(isCount, 1, `Tier ${tier} Clue Grid must have exactly 1 direct anchor clue`);
            }
            if (tier === 2 || tier === 4) {
              assert.equal(isCount, 0, `Tier ${tier} Clue Grid must be pure deduction (0 direct "is" giveaways)`);
            }
          }

          if (game.meta.id === 'word-builder') {
            assert.equal(new Set(r.shuffledOptions).size, 4);
            assert.ok(r.shuffledOptions.includes(r.answer));
            assert.notEqual(r.prompt.trim(), r.clue.trim(), 'Word Builder prompt and clue must not duplicate');
          }

          if (game.meta.id === 'word-connections') {
            assert.ok(!r.prompt.includes('::'), `Prompt must not use :: notation: ${r.prompt}`);
            if (r.kind === 'choice') {
              assert.equal(new Set(r.shuffledOptions).size, 4);
              assert.ok(r.shuffledOptions.includes(r.answer));
              if (r.subkind === 'analogy') {
                assert.equal(r.pairA.length, 2);
                assert.ok(typeof r.pairBLeft === 'string' && r.pairBLeft.length > 0);
              } else if (r.subkind === 'opposite' || r.subkind === 'synonym') {
                assert.ok(typeof r.targetWord === 'string' && r.targetWord.length > 0);
              } else if (r.subkind === 'sentence') {
                assert.ok(typeof r.sentenceBefore === 'string' && typeof r.sentenceAfter === 'string');
              } else if (r.subkind === 'definition') {
                assert.ok(typeof r.definition === 'string' && r.definition.length > 0);
              } else {
                assert.ok(typeof r.cardHint === 'string' && r.cardHint.length > 0);
                assert.notEqual(r.prompt.trim(), r.cardHint.trim(), 'Prompt and cardHint must not duplicate');
              }
            } else {
              assert.equal(r.ordered.length, 3);
              assert.equal(r.shuffledWords.length, 3);
              assert.ok(!r.shuffledWords.every((w, i) => w === r.ordered[i]), 'Ladder shuffledWords must never start already solved');
              assert.ok(r.speakPrompt.includes(r.shuffledWords.join(', ')), 'Ladder speakPrompt must read shuffledWords, never ordered answer');
              assert.ok(typeof r.directionLabel === 'string' && r.directionLabel.length > 0);
            }
          }

          if (game.meta.id === 'story-detective') {
            assert.equal(new Set(r.shuffledOptions).size, 4);
            assert.ok(r.shuffledOptions.includes(r.answer));
            assert.ok(typeof r.title === 'string' && r.title.length > 0);
            assert.ok(typeof r.before === 'string' && r.before.length > 5);
            assert.ok(typeof r.wordKey === 'string' && r.wordKey.startsWith('sd:'));
          }

          if (game.meta.id === 'word-groups') {
            assert.equal(r.tiles.length, r.groups.length * r.groupSize);
            assert.equal(new Set(r.tiles.map((t) => t.word.toLowerCase())).size, r.tiles.length, 'Word Groups tiles must be unique');
          }
        }

        if (game.meta.id === 'cube-architect') {
          assert.ok(rounds.some((r) => r.kind === 'build'), `Cube Architect T${tier} session must include interactive build mode`);
        }
        if (game.meta.id === 'balance-lab') {
          const sigs = new Set(rounds.map((r) => r.signature));
          assert.equal(sigs.size, rounds.length, 'Balance Lab must never repeat a puzzle inside a session');
          assert.equal(rounds[4].kind, 'function-machine', 'Balance Lab Round 5 must be Mystery Function Machine');
        }
        if (game.meta.id === 'cage-math' && tier === 4) {
          assert.ok(rounds.some((r) => r.size === 5), 'Tier 4 Cage Math session must include a 5x5 grid');
        }
      }
    });
  }
}

// 4. Verify all 11 VALID_CUBE_NETS fold validly (with Floor/Lid/4 Walls) and all 8 INVALID_CUBE_NETS identify colliding faces
check('Exact 3D cube-net folder validates all 11 valid hexomino nets, maps 3D roles, and pins colliding faces on all 8 invalid impostors', () => {
  assert.equal(VALID_CUBE_NETS.length, 11);
  assert.equal(INVALID_CUBE_NETS.length, 8);
  for (const net of VALID_CUBE_NETS) {
    const res = foldNet3D(net.cells);
    assert.equal(res.valid, true, `Valid net ${net.name} must fold cleanly`);
    assert.ok(res.oppositeOf0 >= 1 && res.oppositeOf0 <= 5, `Valid net ${net.name} must identify opposite face`);
    assert.equal(res.collidingIndices.length, 0, `Valid net ${net.name} must have 0 collisions`);
    assert.equal(res.faceRoles.filter((r) => r === 'Floor').length, 1);
    assert.equal(res.faceRoles.filter((r) => r === 'Lid').length, 1);
    assert.equal(res.faceRoles.filter((r) => r === 'Wall').length, 4);
  }
  for (const bad of INVALID_CUBE_NETS) {
    const res = foldNet3D(bad.cells);
    assert.equal(res.valid, false, `Invalid net ${bad.name} must fail to fold into a closed cube`);
    assert.ok(res.collidingIndices.length >= 2, `Invalid net ${bad.name} must flag >= 2 colliding faces`);
  }
});

// 5. Verify Spaced-Retrieval Fact Priority, Fast-First-Try Non-Repetition & Graduation
check('Spaced-retrieval prioritizes missed/hesitant facts, ignores fast first-try, and graduates cleanly', () => {
  const st = loadState();
  const kid = st.profiles[1]; // Explorer (Tier 2)

  // Fast first-try correct answer must NOT enter tricky queue!
  recordFactAttempt(kid, '2x6', true, 1300, '2026-11-24');
  assert.equal(kid.factHistory['2x6'].box, 3, 'Fast first-try correct fact should start at box 3');
  assert.ok(!getTrickyFacts(kid, 8).some((t) => t.key === '2x6'), 'Fast first-try fact must not be tricky');

  // Legacy saved record auto-healing (old bug left 1-attempt fast facts at box 2)
  kid.factHistory['4x3'] = { box: 2, attempts: 1, misses: 0, lastMs: 1100, avgMs: 1100, lastSeenDay: '2026-11-24' };
  assert.ok(!getTrickyFacts(kid, 8).some((t) => t.key === '4x3'), 'Legacy 1-attempt fast fact should auto-heal');

  // Missed & hesitant facts DO enter tricky queue
  recordFactAttempt(kid, '7x6', false, 5200, '2026-11-24');
  recordFactAttempt(kid, '3x4', true, 1200, '2026-11-24');
  recordFactAttempt(kid, '5x8', true, 4500, '2026-11-24');

  const tricky = getTrickyFacts(kid, 5);
  assert.equal(tricky[0].key, '7x6', 'Missed fact should rank first in spaced queue');
  assert.ok(tricky.some((t) => t.key === '5x8'), 'Hesitant (>3.2s) fact should appear in queue');
  assert.ok(!tricky.some((t) => t.key === '3x4'), 'Fast mastered fact should stay out of tricky queue');

  // Missed fact graduates cleanly after 2 consecutive smooth recalls (even with lifetime misses === 1!)
  recordFactAttempt(kid, '7x6', true, 1700, '2026-11-25');
  assert.ok(getTrickyFacts(kid, 8).some((t) => t.key === '7x6'), 'After 1 smooth recall, confirm once more (box 2)');
  recordFactAttempt(kid, '7x6', true, 1500, '2026-11-25');
  assert.ok(!getTrickyFacts(kid, 8).some((t) => t.key === '7x6'), 'After 2 smooth recalls, missed fact must graduate!');

  // Completing all 4 daily games awards today's calendar star + first Studio Shelf keepsake
  const today = '2026-11-24';
  const mix = getDailyMix(today);
  const ids = mix.map((g) => g.meta.id);
  let lastRes;
  for (const id of ids) {
    lastRes = recordGameResult(st, kid.id, {
      gameId: id,
      correct: 5,
      attempts: 5,
      masteryNote: '5/5',
      isDailyMix: true,
      dailyGameIds: ids,
      todayKey: today,
    });
  }
  assert.equal(lastRes.completedDailyNow, true);
  assert.equal(lastRes.unlockedShelfCount, 1, '1st Daily Mix star unlocks Studio Shelf keepsake #1');
  assert.ok(kid.completedDates.includes(today));

  const cal = getMonthCalendarData(kid.completedDates, new Date(2026, 10, 24));
  assert.equal(cal.starsThisMonth, 1);
});

// 6. Verify back-to-back replay freshness for Fact Studio, Balance Lab & Story Detective
check('Back-to-back replays of Fact Studio, Balance Lab, and Story Detective avoid immediate repeats', () => {
  const factMod = GAMES.find((g) => g.meta.id === 'fact-studio');
  const balMod = GAMES.find((g) => g.meta.id === 'balance-lab');
  const storyMod = GAMES.find((g) => g.meta.id === 'story-detective');
  const freshProfile = { id: 'replay-test-kid', calmMode: false, factHistory: {}, wordHistory: {}, gameStats: {}, recentPuzzles: {} };

  for (let tier = 1; tier <= 4; tier++) {
    const f1 = factMod.generateSession(tier, freshProfile)[0];
    const f2 = factMod.generateSession(tier, freshProfile)[0];
    const w1 = new Set(f1.warmups.map((w) => w.factKey));
    assert.equal(f2.warmups.filter((w) => w1.has(w.factKey)).length, 0, `Fact Studio T${tier} warm-ups should not repeat`);

    const b1 = balMod.generateSession(tier, freshProfile);
    const b2 = balMod.generateSession(tier, freshProfile);
    const s1 = new Set(b1.map((r) => r.signature));
    assert.equal(b2.filter((r) => s1.has(r.signature)).length, 0, `Balance Lab T${tier} should not repeat`);

    const st1 = storyMod.generateSession(tier, freshProfile);
    st1.forEach((item) => recordWordAttempt(freshProfile, item.wordKey, true, '2026-11-25'));
    const st2 = storyMod.generateSession(tier, freshProfile);
    const stKeys1 = new Set(st1.map((r) => r.wordKey));
    assert.equal(st2.filter((r) => stKeys1.has(r.wordKey)).length, 0, `Story Detective T${tier} mastered stories should not repeat immediately`);
  }
});

// 7. Verify Milestone 2 Competence Milestones, 3-Stage Mastery, Bonus Avatars & Tier-Up Nudge
check('Competence badges reject 0/5 plays, 3-stage mastery climbs at 3 & 6 clean sessions, and bonus avatars + tier nudges fire cleanly', () => {
  const st = loadState();
  const kid = st.profiles[0]; // Sprout (Tier 1)

  // 0/5 must NOT unlock Spatial Ace badge or increment cleanPlays
  const failRes = recordGameResult(st, kid.id, { gameId: 'shape-composer', correct: 0, attempts: 5 });
  assert.ok(!kid.unlockedBadges.includes('spatial-builder'), '0/5 must NOT grant Spatial Ace badge');
  assert.equal(failRes.stageUp, null);
  assert.equal(getGameStage(kid, 'shape-composer'), 1);

  // 3 clean plays -> unlocks Spatial Ace & climbs to Stage 2
  recordGameResult(st, kid.id, { gameId: 'shape-composer', correct: 4, attempts: 5 });
  assert.ok(kid.unlockedBadges.includes('spatial-builder'), '80% clean session should grant Spatial Ace');
  recordGameResult(st, kid.id, { gameId: 'shape-composer', correct: 5, attempts: 5 });
  const stage2Res = recordGameResult(st, kid.id, { gameId: 'shape-composer', correct: 5, attempts: 5 });
  assert.deepEqual(stage2Res.stageUp, { from: 1, to: 2 });
  assert.equal(getGameStage(kid, 'shape-composer'), 2);
  assert.ok(kid.unlockedBadges.includes('stage-2-unlock'));

  // 3 more clean plays (total 6) -> climbs to Stage 3 + triggers Visualize Tier-Up recommendation!
  recordGameResult(st, kid.id, { gameId: 'shape-composer', correct: 5, attempts: 5 });
  recordGameResult(st, kid.id, { gameId: 'shape-composer', correct: 5, attempts: 5 });
  const stage3Res = recordGameResult(st, kid.id, { gameId: 'shape-composer', correct: 5, attempts: 5 });
  assert.deepEqual(stage3Res.stageUp, { from: 2, to: 3 });
  assert.ok(kid.unlockedBadges.includes('stage-3-master'));

  const recs = getTierUpRecommendations(kid, PILLARS, GAMES);
  assert.ok(recs.some((r) => r.pillarId === 'visualize' && r.nextTier === 2), 'Should recommend promoting Visualize to Tier 2');

  // Completing 3 distinct daily dates unlocks Narwhal bonus avatar on star #3
  for (const day of ['2026-11-20', '2026-11-21', '2026-11-22']) {
    const mix = getDailyMix(day);
    const ids = mix.map((g) => g.meta.id);
    let r;
    for (const id of ids) {
      r = recordGameResult(st, kid.id, {
        gameId: id,
        correct: 4,
        attempts: 4,
        isDailyMix: true,
        dailyGameIds: ids,
        todayKey: day,
      });
    }
    if (day === '2026-11-22') {
      assert.equal(r.newAvatarKey, 'narwhal', '3rd Daily Mix star must unlock Narwhal bonus avatar');
    }
  }
});

// 8. Verify EVERY shape in CHIRAL_SHAPES is orthogonally connected and strictly chiral
check('All CHIRAL_SHAPES are orthogonally connected and strictly chiral', () => {
  for (const shape of CHIRAL_SHAPES) {
    // Connectedness BFS
    const set = new Set(shape.cells.map(([r, c]) => `${r},${c}`));
    const visited = new Set([`${shape.cells[0][0]},${shape.cells[0][1]}`]);
    const q = [shape.cells[0]];
    while (q.length) {
      const [r, c] = q.shift();
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${r + dr},${c + dc}`;
        if (set.has(key) && !visited.has(key)) {
          visited.add(key);
          q.push([r + dr, c + dc]);
        }
      }
    }
    assert.equal(visited.size, shape.cells.length, `${shape.name} must be orthogonally connected`);

    // Strict chirality
    const flippedSig = cellsSignature(flipCellsHorizontal(shape.cells));
    let cur = shape.cells;
    const rotSigs = new Set();
    for (let i = 0; i < 4; i++) {
      rotSigs.add(cellsSignature(cur));
      cur = rotateCells90CW(cur);
    }
    assert.ok(!rotSigs.has(flippedSig), `${shape.name} must be strictly chiral!`);
  }
});

// 9. Exhaustively drain and audit ALL curated Word Builder, Word Connections & Story Detective items (592 total)
check('All curated WordCraft and Story Detective items pass structural, spacing, and anti-spoiler checks', () => {
  const wbMod = GAMES.find((g) => g.meta.id === 'word-builder');
  const wcMod = GAMES.find((g) => g.meta.id === 'word-connections');
  const sdMod = GAMES.find((g) => g.meta.id === 'story-detective');

  const drainAll = (mod, tier) => {
    const profile = { id: 'audit', wordHistory: {}, recentPuzzles: {} };
    const byKey = new Map();
    for (let pass = 0; pass < 35; pass++) {
      const rounds = mod.generateSession(tier, profile);
      let added = 0;
      for (const r of rounds) {
        if (!byKey.has(r.wordKey)) {
          byKey.set(r.wordKey, r);
          added += 1;
        }
        recordWordAttempt(profile, r.wordKey, true, '2026-11-25');
      }
      if (added === 0) break;
    }
    return Array.from(byKey.values());
  };

  let wbCoreTotal = 0;
  let wbTransferTotal = 0;
  let wcTotal = 0;
  let sdClozeTotal = 0;
  let sdInfTotal = 0;
  const seenSdIds = new Set();

  for (let tier = 1; tier <= 4; tier++) {
    for (const r of drainAll(wbMod, tier)) {
      if (r.kind === 'transfer') wbTransferTotal += 1;
      else wbCoreTotal += 1;
      assert.equal(new Set(r.shuffledOptions).size, 4, `WB ${r.wordKey} must have 4 unique options`);
      assert.ok(r.shuffledOptions.includes(r.answer), `WB ${r.wordKey} answer missing`);
      assert.ok(r.strategyTip && r.strategyTip.length >= 8, `WB ${r.wordKey} tip too short`);
      if (r.kind === 'morpheme') assert.ok(r.parts.includes('?'), `WB ${r.wordKey} missing ? tile`);
      if (tier === 4) {
        assert.ok(!/\? \(/.test(r.clue), `WB T4 ${r.wordKey} clue must not leak root meaning: ${r.clue}`);
      }
    }

    for (const r of drainAll(wcMod, tier)) {
      wcTotal += 1;
      assert.ok(r.strategyTip && r.strategyTip.length >= 8, `WC ${r.wordKey} tip too short`);
      assert.ok(!r.prompt.includes('::'), `WC ${r.wordKey} contains :: notation`);
      if (r.kind === 'choice') {
        assert.equal(new Set(r.shuffledOptions).size, 4, `WC ${r.wordKey} must have 4 unique options`);
        assert.ok(r.shuffledOptions.includes(r.answer), `WC ${r.wordKey} answer missing`);
        if (r.subkind === 'sentence') {
          if (r.sentenceBefore) assert.match(r.sentenceBefore, /[\s“"‘'(]$/, `WC ${r.wordKey} sentenceBefore spacing`);
          if (r.sentenceAfter) assert.match(r.sentenceAfter, /^[\s.,!?;:’'"”)]/, `WC ${r.wordKey} sentenceAfter spacing`);
        }
      } else {
        assert.equal(new Set(r.ordered).size, 3);
        assert.ok(!r.shuffledWords.every((w, i) => w === r.ordered[i]), `WC ${r.wordKey} ladder pre-solved`);
        assert.ok(r.speakPrompt.includes(r.shuffledWords.join(', ')), `WC ${r.wordKey} ladder read-aloud spoiler`);
      }
    }

    for (const r of drainAll(sdMod, tier)) {
      if (r.kind === 'inference') sdInfTotal += 1;
      else sdClozeTotal += 1;
      assert.ok(r.id && !seenSdIds.has(r.id), `SD duplicate/missing id ${r.id}`);
      seenSdIds.add(r.id);
      assert.equal(new Set(r.shuffledOptions).size, 4, `SD ${r.id} must have 4 unique options`);
      assert.ok(r.shuffledOptions.includes(r.answer), `SD ${r.id} answer missing`);
      if (r.before) assert.match(r.before, /[\s“"‘'(]$/, `SD ${r.id} before spacing`);
      if (r.after) assert.match(r.after, /^[\s.,!?;:’'"”)]/, `SD ${r.id} after spacing`);
      if (r.kind === 'inference') {
        assert.ok(Array.isArray(r.sentences) && r.sentences.length >= 3, `SD inference ${r.id} needs >= 3 sentences`);
        assert.ok(r.evidenceIdx >= 0 && r.evidenceIdx < r.sentences.length, `SD inference ${r.id} invalid evidenceIdx`);
      }
      const ansLow = r.answer.toLowerCase();
      const titleTokens = r.title.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
      const ansStem = ansLow.length >= 5 ? ansLow.slice(0, 5) : null;
      const leaks = titleTokens.some((tok) => tok === ansLow || (ansStem && tok.length >= 5 && tok.startsWith(ansStem)));
      assert.equal(leaks, false, `SD ${r.id} title "${r.title}" leaks answer "${r.answer}"!`);
    }
  }

  assert.equal(wbCoreTotal, 182, 'Word Builder bank must have all 182 core items');
  assert.equal(wbTransferTotal, 42, `Word Builder must drain all 42 Novel Word Transfer items, got ${wbTransferTotal}`);
  assert.equal(wcTotal, 180, 'Word Connections bank must have all 180 items');
  assert.equal(sdClozeTotal, 128, 'Story Detective bank must have all 128 cloze stories');
  assert.equal(sdInfTotal, 60, 'Story Detective bank must have all 60 multi-sentence Case-File inference mysteries');
});

// 10. Verify Backup JSON export/import, legacy v1 migration, malformed rejection & unique profile IDs
check('Backup JSON export/import migrates legacy v1 profiles cleanly, rejects corrupted files, and avoids ID collisions', () => {
  const st = loadState();
  const pA = addProfile(st, { name: 'Twin A', avatar: 'owl', tier: 2 });
  const pB = addProfile(st, { name: 'Twin B', avatar: 'otter', tier: 2 });
  assert.notEqual(pA.id, pB.id, 'Rapidly added profiles must have unique IDs');

  const exported = exportStateJson(st);
  const reimported = importStateJson(exported);
  assert.equal(reimported.profiles.length, st.profiles.length);

  // Legacy v1 backup missing wordHistory, recentPuzzles, gameMastery, and with invalid activeProfileId & out-of-range tier
  const legacyJson = JSON.stringify({
    version: 1,
    activeProfileId: 'deleted-id',
    profiles: [{ id: 'legacy-1', name: 'Leo', tier: 99 }],
  });
  const migrated = importStateJson(legacyJson);
  assert.equal(migrated.activeProfileId, 'legacy-1');
  assert.equal(migrated.profiles[0].tier, 4, 'Out-of-range tier must clamp cleanly to 4');
  assert.deepEqual(migrated.profiles[0].wordHistory, {});
  assert.deepEqual(migrated.profiles[0].recentPuzzles, {});
  assert.deepEqual(migrated.profiles[0].gameMastery, {});
  assert.deepEqual(migrated.profiles[0].roundHistory, []);

  // Malformed or empty profiles must throw cleanly
  assert.throws(() => importStateJson('{"profiles": []}'));
  assert.throws(() => importStateJson('{"profiles": [null, "bad"]}'));
  assert.throws(() => importStateJson('not valid json'));
});

// 11. Verify Local Difficulty & Friction Telemetry aggregation, classification, export/import & clearing
check('Local round telemetry classifies Flow Zone, Too Easy, and Spiky games accurately and persists cleanly', () => {
  const st = loadState();
  const kid = st.profiles[2]; // Challenger

  // 4 fast 100% rounds -> Too Easy?
  for (let i = 0; i < 4; i++) {
    recordRoundTelemetry(st, kid.id, { gameId: 'target-forge', tier: 3, subtype: 'two-card', firstTry: true, timeMs: 2800, usedTip: false });
  }
  // 4 mixed 75% rounds -> Flow Zone
  for (let i = 0; i < 4; i++) {
    recordRoundTelemetry(st, kid.id, { gameId: 'balance-lab', tier: 3, subtype: 'cancel', firstTry: i !== 0, timeMs: 8500, usedTip: i === 0 });
  }
  // 3 low-accuracy rounds -> Spiky / Practice
  for (let i = 0; i < 3; i++) {
    recordRoundTelemetry(st, kid.id, { gameId: 'clue-grid', tier: 3, subtype: '4x4', firstTry: i === 0, timeMs: 14000, usedTip: true });
  }

  const insights = getDifficultyInsights(kid, GAMES);
  assert.equal(insights.length, 3);
  assert.equal(insights[0].gameId, 'clue-grid');
  assert.equal(insights[0].status, 'hard', '33% first-try should classify as Spiky / Practice');
  assert.equal(insights[1].gameId, 'target-forge');
  assert.equal(insights[1].status, 'easy', '100% first-try at 2.8s should classify as Too Easy?');
  assert.equal(insights[2].gameId, 'balance-lab');
  assert.equal(insights[2].status, 'flow', '75% first-try should classify as Flow Zone');

  // Round-trip through Backup JSON preserves telemetry
  const restored = importStateJson(exportStateJson(st));
  assert.equal(restored.profiles[2].roundHistory.length, 11);

  clearRoundTelemetry(st, kid.id);
  assert.equal(getDifficultyInsights(kid, GAMES).length, 0);
});

// 12. Verify PWA manifest, icons, CI workflow, and every sw.js APP_SHELL asset exists on disk
check('PWA manifest, PNG icons, CI workflow, and all Service Worker APP_SHELL paths exist on disk', () => {
  const root = path.resolve(new URL('..', import.meta.url).pathname);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(root, icon.src.replace(/^\.\//, ''))), `Missing manifest icon ${icon.src}`);
  }
  assert.ok(fs.existsSync(path.join(root, '.github/workflows/test.yml')), 'Missing GitHub Actions CI workflow');

  const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const arrMatch = swSrc.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(arrMatch, 'sw.js must define APP_SHELL array');
  const entries = [...arrMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entries.length >= 25, `Expected full app shell precache list, got ${entries.length}`);
  for (const rel of entries) {
    if (rel === './') continue;
    const diskPath = path.join(root, rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `sw.js APP_SHELL path missing on disk: ${rel}`);
  }
});

// 13. Exhaustively audit ALL 128 curated Word Groups boards across Tiers 1–4
check('All 128 curated Word Groups boards have unique IDs, zero duplicate words, exact group sizes, and T1 picture cues', () => {
  let total = 0;
  const seenIds = new Set();
  for (let tier = 1; tier <= 4; tier++) {
    const bank = ALL_WORD_GROUP_BANKS[tier];
    assert.equal(bank.length, 32, `Expected 32 Word Groups boards on Tier ${tier}`);
    for (const b of bank) {
      total += 1;
      assert.ok(b.id && !seenIds.has(b.id), `Duplicate Word Groups id ${b.id}`);
      seenIds.add(b.id);
      const words = new Set();
      const titles = new Set();
      for (const g of b.groups) {
        assert.ok(!titles.has(g.title), `Duplicate category title in ${b.id}`);
        titles.add(g.title);
        assert.equal(g.words.length, b.groupSize, `Group size mismatch in ${b.id}`);
        for (const w of g.words) {
          const norm = w.toLowerCase().trim();
          assert.ok(!words.has(norm), `Duplicate word "${w}" in ${b.id}`);
          words.add(norm);
          if (tier === 1) {
            assert.ok(/[^\x00-\x7F]/.test(w), `Tier 1 Word Groups tile "${w}" should include picture cue`);
          }
        }
      }
    }
  }
  assert.equal(total, 128);
});

// 14. Exhaustively verify ALL 56×2=112 deep 6×6 Traffic Jam boards + Code Cracker duplicate scoring & space counter
check('All 112 deep 6x6 Traffic Jam boards match exact BFS optimal depths and Code Cracker handles duplicate pegs accurately', () => {
  assert.ok(DEEP_RUSH_BANKS[3].length >= 30, 'Expected >=30 base T3 deep boards');
  assert.ok(DEEP_RUSH_BANKS[3].filter((e) => e.minMoves >= 9).length >= 12, 'Expected >=12 T3 subStage-3 base boards (>=9 moves)');
  assert.ok(DEEP_RUSH_BANKS[4].length >= 26, 'Expected >=26 base T4 deep boards');
  assert.ok(DEEP_RUSH_BANKS[4].filter((e) => e.minMoves >= 13).length >= 16, 'Expected >=16 T4 subStage-3 base boards (>=13 moves)');
  for (const [tierKey, lo, hi] of [[3, 7, 10], [4, 11, 17]]) {
    const bank = DEEP_RUSH_BANKS[tierKey];
    assert.ok(bank.length >= 26, `Expected rich Traffic Jam bank for T${tierKey}`);
    for (const entry of bank) {
      for (const mirror of [false, true]) {
        const cars = mirror
          ? entry.cars.map(([d, l, f, p]) => (d === 'H' ? ['H', l, 5 - f, p] : ['V', l, f, 6 - l - p]))
          : entry.cars;
        const vehicles = cars.map(([dir, len, fixed], id) => ({ id, dir, len, fixed }));
        const pos = cars.map(([, , , p]) => p);
        const res = solveTrafficJam(6, vehicles, pos, 10000);
        assert.equal(res.solvable, true, `${entry.id} mirror=${mirror} must be solvable`);
        assert.equal(res.minMoves, entry.minMoves, `${entry.id} mirror=${mirror} exact BFS mismatch`);
        assert.ok(res.minMoves >= lo && res.minMoves <= hi);
      }
    }
  }

  // Mastermind duplicate-peg scoring edge cases
  const eDup = evaluateCodeGuess(['star', 'star', 'drop', 'sun'], ['star', 'drop', 'star', 'star']);
  assert.equal(eDup.exact, 1);
  assert.equal(eDup.misplaced, 2);
  assert.equal(eDup.solved, false);
  const eSwap = evaluateCodeGuess(['star', 'drop', 'sun', 'moon'], ['sun', 'star', 'moon', 'drop']);
  assert.equal(eSwap.exact, 0);
  assert.equal(eSwap.misplaced, 4);

  // Consistent code counter narrows search space cleanly down to 1
  const pal4 = ['star', 'drop', 'sun', 'moon'];
  assert.equal(countConsistentCodes(pal4, 3, false, [], 'per-slot'), 24);
  const exactRow = [{ guess: ['star', 'drop', 'sun'], eval: evaluateCodeGuess(['star', 'drop', 'sun'], ['star', 'drop', 'sun']) }];
  assert.equal(countConsistentCodes(pal4, 3, false, exactRow, 'per-slot'), 1);
  const pal6 = ['star', 'drop', 'sun', 'moon', 'leaf', 'gem'];
  assert.equal(countConsistentCodes(pal6, 4, true, [], 'summary'), 1296);
});

// 15. Multi-month longevity & replay freshness check across all 5 new games
check('All 5 new games avoid back-to-back repeats and sustain high multi-week unique puzzle variety', () => {
  const targetIds = ['track-beam-lab', 'cage-math', 'traffic-jam', 'code-cracker', 'word-groups'];
  const profile = { id: 'longevity-kid', recentPuzzles: {}, wordHistory: {}, factHistory: {}, gameStats: {} };

  for (const id of targetIds) {
    const mod = GAMES.find((g) => g.meta.id === id);
    for (let tier = 1; tier <= 4; tier++) {
      const s1 = mod.generateSession(tier, profile);
      const s2 = mod.generateSession(tier, profile);
      const sig1 = new Set(s1.map((r) => r.signature));
      const overlap = s2.filter((r) => sig1.has(r.signature)).length;
      assert.equal(overlap, 0, `${id} T${tier} repeated a puzzle immediately on back-to-back play`);

      if (id === 'code-cracker') {
        const expectedLen = tier === 1 ? 2 : 1;
        assert.equal(s1.length, expectedLen, `code-cracker T${tier} should generate ${expectedLen} round(s)`);
      }
      if (id === 'cage-math') {
        const expectedLen = tier === 4 ? 1 : 2;
        assert.equal(s1.length, expectedLen, `cage-math T${tier} should generate ${expectedLen} round(s)`);
      }

      // Simulate 6 more sessions (~1 month of Daily Mix appearances) and verify rich diversity
      const seen = new Set([...s1.map((r) => r.signature), ...s2.map((r) => r.signature)]);
      for (let k = 0; k < 6; k++) {
        for (const r of mod.generateSession(tier, profile)) seen.add(r.signature);
      }
      const minExpectedUnique =
        id === 'word-groups'
          ? 16
          : (id === 'code-cracker' && tier >= 2) || (id === 'cage-math' && tier === 4)
            ? 8
            : 14;
      assert.ok(
        seen.size >= minExpectedUnique,
        `${id} T${tier} longevity too narrow: only ${seen.size} unique puzzles over 8 plays`
      );
      if (id === 'word-groups') {
        // With 32 boards/tier and a 28-board rolling buffer, 14 plays should yield >= 24 unique boards!
        for (let k = 0; k < 6; k++) {
          for (const r of mod.generateSession(tier, profile)) seen.add(r.signature);
        }
        assert.ok(
          seen.size >= 24,
          `word-groups T${tier} expanded 32-board longevity too narrow: only ${seen.size} unique boards over 14 plays`
        );
      }
    }
  }
});

// 16. Continuous per-game adaptive skill engine (promotion hysteresis, rescue demotion, parent override, v1->v2 migration)
check('Continuous per-game adaptive engine promotes smoothly, rescues wheel-spinning, supports overrides, and migrates v1 backups', () => {
  const st = loadState();
  const kid = st.profiles[1]; // Explorer (Tier 2 seed ~2.22)
  const day = '2026-12-06';

  const startSkill = getEffectiveSkill(kid, 'balance-lab', 'analyze', day);
  assert.equal(startSkill.tier, 2);
  assert.ok(startSkill.rating >= 2.0 && startSkill.rating < 3.0);

  // Sustained clean solves climb continuously across Tier 2 -> Tier 3 boundary
  let promoted = false;
  for (let i = 0; i < 14; i++) {
    const upd = updateGameSkill(kid, 'balance-lab', { quality: 1.0, firstTry: true, pillarId: 'analyze' }, day);
    if (upd.crossedUp) promoted = true;
  }
  const afterUp = getEffectiveSkill(kid, 'balance-lab', 'analyze', day);
  assert.equal(promoted, true, 'Sustained clean solves must auto-promote across tier boundary');
  assert.equal(afterUp.tier, 3, `Expected auto-promotion to Tier 3, got ${afterUp.rating}`);

  // Two consecutive misses trigger mid-session rescue flag (isRescue) and pull rating down
  const beforeMiss = afterUp.rating;
  updateGameSkill(kid, 'balance-lab', { quality: 0.25, firstTry: false, pillarId: 'analyze' }, day);
  updateGameSkill(kid, 'balance-lab', { quality: 0.25, firstTry: false, pillarId: 'analyze' }, day);
  const afterMiss = getEffectiveSkill(kid, 'balance-lab', 'analyze', day);
  assert.ok(afterMiss.rating < beforeMiss, 'Struggle must lower continuous rating');
  assert.equal(afterMiss.isRescue, true, 'Two consecutive misses must activate isRescue');

  // Parent manual override works cleanly
  setGameSkillOverride(kid, 'balance-lab', 1.6);
  const overridden = getEffectiveSkill(kid, 'balance-lab', 'analyze', day);
  assert.equal(overridden.rating, 1.6);
  assert.equal(overridden.tier, 1);

  // v1 -> v2 backup migration populates gameSkills, labMode, and dueDay on legacy factHistory
  const legacyV1 = JSON.stringify({
    version: 1,
    activeProfileId: 'p-v1',
    profiles: [
      {
        id: 'p-v1',
        name: 'Nova',
        tier: 4,
        factHistory: { '7x8': { box: 1, attempts: 2, misses: 1, lastSeenDay: '2026-12-01' } },
      },
    ],
  });
  const migrated = importStateJson(legacyV1);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.profiles[0].labMode, true, 'Tier 4 profile must default labMode ON');
  assert.ok(migrated.profiles[0].factHistory['7x8'].dueDay, 'Legacy factHistory must gain dueDay on migration');
  assert.ok(migrated.profiles[0].gameSkills && typeof migrated.profiles[0].gameSkills === 'object');
});

// 17. Learner-aware Daily Mix (overdue SRS prioritization, duration budget <=2 Heavy) & Fresh Bonus Mix
check('Learner-aware Daily Mix prioritizes overdue reviews, caps Heavy games, and Bonus Mix serves 4 different games', () => {
  const st = loadState();
  const kid = st.profiles[1];
  const day = '2026-12-06';

  // Seed overdue Word Builder items so Word Builder has urgent due reviews
  kid.wordHistory['wb:t2-unhappy'] = { box: 1, attempts: 2, misses: 1, lastSeenDay: '2026-12-01', dueDay: '2026-12-02' };
  kid.wordHistory['wb:t2-reread'] = { box: 1, attempts: 2, misses: 1, lastSeenDay: '2026-12-01', dueDay: '2026-12-02' };
  kid.wordHistory['wb:t2-preheat'] = { box: 1, attempts: 2, misses: 1, lastSeenDay: '2026-12-01', dueDay: '2026-12-02' };
  const dueWb = getDueReviewCount(kid, 'word-builder', day);
  assert.ok(dueWb.total >= 3 && dueWb.box1 >= 3);

  const mix = getDailyMix(day, kid);
  assert.equal(mix.length, 4);
  assert.equal(new Set(mix.map((g) => g.meta.pillar)).size, 4, 'Learner-aware Daily Mix must span all 4 pillars');
  assert.ok(mix.some((g) => g.meta.id === 'word-builder'), 'Daily Mix must prioritize game with overdue Box-1 reviews');

  // Fresh Bonus Mix must return 4 games across all 4 pillars with ZERO overlap against today's Daily Mix!
  const dailyIds = mix.map((g) => g.meta.id);
  const bonus = getBonusMix(day, kid, dailyIds);
  assert.equal(bonus.length, 4);
  assert.equal(new Set(bonus.map((g) => g.meta.pillar)).size, 4, 'Bonus Mix must cover all 4 pillars');
  for (const g of bonus) {
    assert.ok(!dailyIds.includes(g.meta.id), `Bonus Mix repeated daily game ${g.meta.id}`);
  }
});

// 18. Zero Spoiler Tips across Math, Spatial & WordCraft Games
check('Strategy tips across Balance Lab, Fact Studio, Number Line, Cube Architect, Shape Composer & Word Groups never spoil exact answers', () => {
  const balMod = GAMES.find((g) => g.meta.id === 'balance-lab');
  const factMod = GAMES.find((g) => g.meta.id === 'fact-studio');
  const nlMod = GAMES.find((g) => g.meta.id === 'number-line');
  const cubeMod = GAMES.find((g) => g.meta.id === 'cube-architect');
  const compMod = GAMES.find((g) => g.meta.id === 'shape-composer');

  const cubeNetTips = new Set();

  for (let tier = 1; tier <= 4; tier++) {
    for (let run = 0; run < 20; run++) {
      for (const r of balMod.generateSession(tier, null)) {
        if (typeof r.answer === 'number') {
          const spoilerPattern = new RegExp(`(=|→)\\s*${r.answer}(\\b|!|\\.)`);
          assert.equal(
            spoilerPattern.test(r.strategyTip),
            false,
            `Balance Lab T${tier} (${r.signature}) strategyTip leaked answer ${r.answer}: "${r.strategyTip}"`
          );
        }
        if (r.kind === 'function-machine') {
          assert.ok(
            !r.strategyTip.includes(r.ruleLabel),
            `Function Machine T${tier} strategyTip leaked exact rule "${r.ruleLabel}": "${r.strategyTip}"`
          );
        }
      }
      const fsSession = factMod.generateSession(tier, null)[0];
      for (const w of fsSession.warmups) {
        const spoilerPattern = new RegExp(`=\\s*${w.answer}(\\b|!|\\.)`);
        assert.equal(
          spoilerPattern.test(w.strategyTip || ''),
          false,
          `Fact Studio T${tier} warmup (${w.factKey}) tip leaked answer ${w.answer}: "${w.strategyTip}"`
        );
      }
      for (const r of nlMod.generateSession(tier, null)) {
        if (r.displayMode === 'percent') {
          const pctStr = String(r.target).replace('.', '\\.');
          const pctSpoiler = new RegExp(`(=|→)\\s*${pctStr}%`);
          assert.equal(
            pctSpoiler.test(r.strategyTip),
            false,
            `Number Line T${tier} (${r.targetLabel}) strategyTip leaked percent ${r.target}%: "${r.strategyTip}"`
          );
        }
        if (tier === 1 && typeof r.target === 'number') {
          const hopEndSpoiler = new RegExp(`,\\s*${r.target}!`);
          assert.equal(
            hopEndSpoiler.test(r.strategyTip),
            false,
            `Number Line T1 (${r.targetLabel}) strategyTip listed exact landing number ${r.target}: "${r.strategyTip}"`
          );
        }
      }
      for (const r of cubeMod.generateSession(tier, null)) {
        if (r.kind === 'count') {
          assert.equal(
            r.strategyTip.includes('Layer 1:'),
            false,
            `Cube Architect T${tier} count tip leaked layer breakdown: "${r.strategyTip}"`
          );
        }
      }
      for (const r of compMod.generateSession(tier, null)) {
        if (r.kind === 'cube-net-valid') {
          cubeNetTips.add(r.strategyTip);
        }
      }
    }
  }

  assert.equal(
    cubeNetTips.size,
    1,
    `Shape Composer cube-net-valid tips must be identical/neutral for valid and invalid nets, got ${JSON.stringify([...cubeNetTips])}`
  );

  // Audit all 128 Word Groups boards: no strategyTip may list >= 2 words from any single group
  for (const [tierKey, boards] of Object.entries(ALL_WORD_GROUP_BANKS)) {
    for (const b of boards) {
      const tipL = b.tip.toLowerCase().replace(/-/g, '');
      for (const g of b.groups) {
        const matched = g.words.filter((w) => {
          const clean = w.replace(/^[^\w]+/, '').trim().toLowerCase();
          if (!clean) return false;
          const stems = [clean];
          if (clean.length >= 4 && clean.endsWith('y')) stems.push(`${clean.slice(0, -1)}ies`);
          if (clean.length >= 4 && clean.endsWith('us')) stems.push(`${clean.slice(0, -2)}i`);
          if (clean.length >= 4 && clean.endsWith('o')) stems.push(`${clean}es`);
          if (clean.includes(' ')) {
            clean.split(/\s+/).filter((p) => p.length >= 4).forEach((p) => stems.push(p));
          }
          return stems.some((st) => {
            const esc = st.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp(`\\b${esc}(s|es)?\\b`, 'i').test(tipL);
          });
        });
        assert.ok(
          matched.length < 2,
          `Word Groups T${tierKey} ${b.id} strategyTip leaked ${matched.length} group words (${matched.join(', ')}): "${b.tip}"`
        );
      }
    }
  }
});

// 19. Strict IES Rec. 6 Accuracy-Before-Speed Sprint Gate in Fact Studio
check('Fact Studio blocks timed sprint until >=10 untimed verified facts exist, then sprints ONLY verified facts', () => {
  const factMod = GAMES.find((g) => g.meta.id === 'fact-studio');
  const kid = { id: 'ies-kid', tier: 3, calmMode: false, factHistory: {}, wordHistory: {}, gameStats: {}, recentPuzzles: {} };
  const day = '2026-12-06';

  // Fresh Tier 3 learner has 0 verified facts -> MUST be Untimed Mastery (useTimedSprint: false)!
  const sBefore = factMod.generateSession(3, kid)[0];
  assert.equal(sBefore.useTimedSprint, false, 'Must NOT unlock 60s sprint with 0 verified facts');
  assert.equal(sBefore.verifiedCount, 0);

  // Verify 12 facts untimed (even at a calm 4.5s pace!) from the Tier 3 pool
  const sampleFacts = sBefore.fluencyQueue.slice(0, 12);
  for (const f of sampleFacts) {
    recordFactAttempt(kid, f.factKey, true, 4500, day, { isUntimed: true });
  }
  const verifiedSet = getVerifiedFactKeys(kid);
  assert.ok(verifiedSet.size >= 12);

  // Now Tier 3 learner has >= 10 verified facts -> unlocks Sprint drawing ONLY verified facts!
  const sAfter = factMod.generateSession(3, kid)[0];
  assert.equal(sAfter.useTimedSprint, true, 'Should unlock 60s sprint once >= 10 facts are verified untimed');
  assert.ok(sAfter.fluencyQueue.length >= 10);
  for (const f of sAfter.fluencyQueue) {
    assert.ok(verifiedSet.has(f.factKey), `Sprint deck included unverified fact ${f.factKey}`);
  }

  // Due-fact spacing check: missed fact becomes due tomorrow
  recordFactAttempt(kid, '7x8', false, 4100, '2026-12-01', { isUntimed: true });
  const due = getDueFacts(kid, '2026-12-06');
  assert.ok(due.some((d) => d.key === '7x8'), 'Missed fact from Dec 1 must be due on Dec 6');
});

// 20. 2-Recall WordCraft Mastery, Code Cracker Consistency Coach & Track & Beam Faded Scaffolding
check('WordCraft enforces 2-recall MCQ vs constructed Box-3 mastery, Code Cracker catches contradictions, and Track & Beam fades laser scaffolding', () => {
  const kid = { id: 'wc-kid', wordHistory: {} };

  // Recognition MCQ: 1st clean recall -> Box 2 (+3d), 2nd clean recall -> Box 3 (+7d)
  recordWordAttempt(kid, 'sd:s2-01', true, '2026-12-01', { constructed: false });
  assert.equal(kid.wordHistory['sd:s2-01'].box, 2, '1st clean MCQ recall should land in Box 2 (+3d)');
  assert.equal(kid.wordHistory['sd:s2-01'].dueDay, '2026-12-04');
  recordWordAttempt(kid, 'sd:s2-01', true, '2026-12-04', { constructed: false });
  assert.equal(kid.wordHistory['sd:s2-01'].box, 3, '2nd clean MCQ recall should graduate to Box 3 (+7d)');
  assert.equal(kid.wordHistory['sd:s2-01'].dueDay, '2026-12-11');

  // Constructed assembly/ladder: 1st clean build -> Box 3 (+7d) directly!
  recordWordAttempt(kid, 'wb:t3-telescope', true, '2026-12-01', { constructed: true });
  assert.equal(kid.wordHistory['wb:t3-telescope'].box, 3, 'Constructed clean solve earns Box 3 immediately');

  // Code Cracker consistency coach catches contradiction against Row #1
  const secret = ['star', 'drop', 'sun'];
  const row1Guess = ['star', 'drop', 'moon'];
  const hist = [{ guess: row1Guess, eval: evaluateCodeGuess(secret, row1Guess) }];
  assert.equal(
    findContradictedRowIndex(['moon', 'leaf', 'gem'], hist, 'summary'),
    0,
    'Guess contradicting Row #1 (2 exact) must flag row index 0'
  );
  assert.equal(
    findContradictedRowIndex(secret, hist, 'summary'),
    -1,
    'Logically consistent candidate must return -1'
  );

  // Track & Beam Lab faded scaffolding: T3 P1 live (false), T3 P2..4 & T4 Predict & Fire (true)
  const tblMod = GAMES.find((g) => g.meta.id === 'track-beam-lab');
  const t3Rounds = tblMod.generateSession(3, null);
  assert.equal(t3Rounds[0].predictMode, false, 'Tier 3 Puzzle 1 must keep live laser warm-up');
  assert.equal(t3Rounds[1].predictMode, true, 'Tier 3 Puzzle 2+ must fade to Predict & Fire');
  const t4Rounds = tblMod.generateSession(4, null);
  assert.equal(t4Rounds[0].predictMode, true, 'Tier 4 Beam Lab must default to Predict & Fire');
  const t3Rescue = tblMod.generateSession(3, null, { tier: 3, subStage: 1, isRescue: true });
  assert.equal(t3Rescue[0].predictMode, false, 'Rescue mode must keep live beam scaffolding on');
});

// 21. Target Forge Tier 4 exact integer division operator & division blueprints
check('Target Forge Tier 4 enforces exact integer division and serves division-capable rounds', () => {
  assert.equal(evalOp(24, '÷', 6), 4);
  assert.equal(evalOp(10, '÷', 3), null, 'Inexact division must return null');
  assert.equal(evalOp(8, '÷', 0), null, 'Division by zero must return null');
  assert.equal(evalOp(null, '+', 5), null, 'Null operand must propagate cleanly');

  const tfMod = GAMES.find((g) => g.meta.id === 'target-forge');
  let sawDivSolution = false;
  for (let run = 0; run < 10; run++) {
    const rounds = tfMod.generateSession(4, null);
    assert.equal(rounds.length, 4);
    for (const r of rounds) {
      assert.deepEqual(r.ops, ['+', '−', '×', '÷']);
      if (r.sampleSolution && r.sampleSolution.includes('÷')) sawDivSolution = true;
    }
  }
  assert.equal(sawDivSolution, true, 'Tier 4 Target Forge sessions must include exact-division blueprints');

  // Commutative & associative reorderings must collapse to identical canonical keys
  assert.equal(canonicalizeExpression(false, 8, '+', 5), canonicalizeExpression(false, 5, '+', 8));
  assert.equal(canonicalizeExpression(false, 6, '×', 7), canonicalizeExpression(false, 7, '×', 6));
  assert.equal(canonicalizeExpression(true, 6, '+', 11, '+', 4), canonicalizeExpression(true, 4, '+', 6, '+', 11));
  assert.equal(canonicalizeExpression(true, 10, '+', 6, '−', 4), canonicalizeExpression(true, 10, '−', 4, '+', 6));
  assert.equal(canonicalizeExpression(true, 25, '−', 4, '−', 3), canonicalizeExpression(true, 25, '−', 3, '−', 4));
  assert.equal(canonicalizeExpression(true, 2, '×', 3, '×', 5), canonicalizeExpression(true, 5, '×', 2, '×', 3));
  assert.equal(canonicalizeExpression(true, 54, '÷', 6, '×', 9), canonicalizeExpression(true, 9, '×', 54, '÷', 6));
  assert.equal(canonicalizeExpression(true, 24, '÷', 2, '÷', 3), canonicalizeExpression(true, 24, '÷', 3, '÷', 2));
  // Genuinely distinct expressions must remain distinct
  assert.notEqual(canonicalizeExpression(true, 5, '×', 4, '+', 6), canonicalizeExpression(true, 5, '×', 6, '−', 4));
  assert.notEqual(canonicalizeExpression(true, 6, '+', 4, '×', 3), canonicalizeExpression(true, 6, '×', 4, '+', 6));
});

// 22. Cross-Game Root Transfer (Word Builder -> Story Detective 7-14 days later)
check('Cross-game root transfer resurfaces Word Builder roots inside unseen Story Detective mysteries 7-14 days later without spam', () => {
  // Audit all 24 curated cross-game transfer mysteries
  assert.equal(ROOT_TRANSFER_STORIES.length, 24, 'Expected 24 cross-game root transfer stories (8 per tier T2-T4)');
  const seenIds = new Set();
  for (const tier of [2, 3, 4]) {
    const tierStories = ROOT_TRANSFER_STORIES.filter((s) => s.tier === tier);
    assert.equal(tierStories.length, 8, `Expected 8 root transfer stories on Tier ${tier}`);
    for (const s of tierStories) {
      assert.ok(!seenIds.has(s.id), `Duplicate transfer story id ${s.id}`);
      seenIds.add(s.id);
      assert.ok(s.before.length > 5 && typeof s.after === 'string');
      assert.equal(new Set(s.options).size, 4);
      assert.ok(s.options.includes(s.answer));
      assert.ok(Array.isArray(s.transferRoots) && s.transferRoots.length >= 1);
    }
  }

  // Verify extractRootFamily maps Word Builder items accurately across tiers
  assert.equal(extractRootFamily({ kind: 'cvc', parts: ['?', 'at'], answer: 'c' }, 1), null);
  assert.equal(extractRootFamily({ kind: 'part', parts: ['?', 'heat'], answer: 'pre-' }, 2), 'pre-');
  assert.equal(extractRootFamily({ kind: 'part', parts: ['tele', '?'], answer: 'scope' }, 3), 'tele');
  assert.equal(extractRootFamily({ kind: 'part', parts: ['?', 'logy'], answer: 'chrono' }, 4), 'chrono');
  assert.equal(daysBetweenKeys('2026-12-01', '2026-12-11'), 10);

  const sdMod = GAMES.find((g) => g.meta.id === 'story-detective');
  const st = loadState();
  const kid = st.profiles[2]; // Challenger (Tier 3)
  kid.wordHistory = {};
  kid.rootHistory = {};

  // Day 0: Child practices "tele" in Word Builder
  recordWordAttempt(kid, 'wb:t3-telescope', true, '2026-12-01', { constructed: true, rootFamily: 'tele' });
  assert.equal(kid.rootHistory.tele.lastPracticedDay, '2026-12-01');

  // Day 3 (too early — < 7 days): must NOT surface yet
  assert.equal(getDueTransferRoots(kid, '2026-12-04', 7, 14).length, 0);
  const sDay3 = sdMod.generateSession(3, kid, null, '2026-12-04');
  assert.equal(sDay3.filter((r) => r.isRootTransfer).length, 0, 'Must not surface transfer story at Day 3');

  // Day 20 (too late — > 14 days): outside 7-14 day window
  assert.equal(getDueTransferRoots(kid, '2026-12-21', 7, 14).length, 0);
  const sDay20 = sdMod.generateSession(3, kid, null, '2026-12-21');
  assert.equal(sDay20.filter((r) => r.isRootTransfer).length, 0, 'Must not surface transfer story at Day 20');

  // Day 10 (inside 7-14 day sweet spot): MUST surface unseen "tele" mystery!
  const due10 = getDueTransferRoots(kid, '2026-12-11', 7, 14);
  assert.equal(due10.length, 1);
  assert.equal(due10[0].root, 'tele');
  assert.equal(due10[0].daysAgo, 10);
  const sDay10 = sdMod.generateSession(3, kid, null, '2026-12-11');
  const transfers = sDay10.filter((r) => r.isRootTransfer);
  assert.equal(transfers.length, 1, 'Day 10 session must include 1 cross-game root transfer round');
  assert.equal(transfers[0].transferRoot, 'tele');
  assert.equal(transfers[0].subkind, 'root-transfer');
  assert.equal(transfers[0].id, 'sd-rt3-tele');

  // Backup round-trip preserves rootHistory
  const restored = importStateJson(exportStateJson(st));
  assert.equal(restored.profiles[2].rootHistory.tele.lastPracticedDay, '2026-12-01');

  // After solving on Day 10, Day 11 must NOT re-trigger the same root (anti-spam!)
  recordWordAttempt(kid, transfers[0].wordKey, true, '2026-12-11', { constructed: false });
  markRootTransferred(kid, 'tele', '2026-12-11');
  assert.equal(getDueTransferRoots(kid, '2026-12-12', 7, 14).length, 0);
  const sDay11 = sdMod.generateSession(3, kid, null, '2026-12-12');
  assert.equal(sDay11.filter((r) => r.isRootTransfer).length, 0, 'Must not spam transfer root after completion');
});

// 23. Universal <=64-char round signatures & zero back-to-back repeats across ALL 16 games × 4 tiers
check('All 16 games emit <=64-char signatures, have zero intra-session duplicates, and avoid back-to-back repeats even on abandoned sessions', () => {
  const profile = { id: 'guard-kid', calmMode: false, factHistory: {}, wordHistory: {}, gameStats: {}, recentPuzzles: {} };
  for (const mod of GAMES) {
    for (let tier = 1; tier <= 4; tier++) {
      const s1 = mod.generateSession(tier, profile);
      const s2 = mod.generateSession(tier, profile);
      if (mod.meta.id === 'fact-studio') {
        const w1 = new Set(s1[0].warmups.map((w) => w.factKey));
        const wOverlap = s2[0].warmups.filter((w) => w1.has(w.factKey)).length;
        assert.equal(wOverlap, 0, `fact-studio T${tier} repeated warm-up immediately`);
        continue;
      }
      for (const batch of [s1, s2]) {
        const batchSigs = new Set();
        for (const r of batch) {
          assert.ok(
            typeof r.signature === 'string' && r.signature.length > 0 && r.signature.length <= 64,
            `${mod.meta.id} T${tier} round missing or >64-char signature: ${String(r.signature)}`
          );
          assert.ok(!batchSigs.has(r.signature), `${mod.meta.id} T${tier} duplicated signature ${r.signature} inside one session`);
          batchSigs.add(r.signature);
        }
      }
      const sig1 = new Set(s1.map((r) => r.signature));
      const overlap = s2.filter((r) => sig1.has(r.signature)).length;
      assert.equal(overlap, 0, `${mod.meta.id} T${tier} repeated a puzzle immediately on back-to-back play`);
    }
  }
});

// 24. Saturated small-pool LRU stability, Traffic Jam rescue/mirror guards, Word Groups same-day guard, and Fact Studio sprint boundary guard
check('Small-pool LRU cycling prevents back-to-back repeats after exhaustion and protects Traffic Jam rescue, Word Groups Box-1, and Fact Studio Sprint', () => {
  const profile = { id: 'lru-kid', calmMode: false, factHistory: {}, wordHistory: {}, gameStats: {}, recentPuzzles: {} };
  const ccMod = GAMES.find((g) => g.meta.id === 'code-cracker');
  const tjMod = GAMES.find((g) => g.meta.id === 'traffic-jam');
  const wgMod = GAMES.find((g) => g.meta.id === 'word-groups');
  const fsMod = GAMES.find((g) => g.meta.id === 'fact-studio');

  // Code Cracker T1 (space = 24): run 16 sessions (32 rounds > 24 space) -> zero immediate back-to-back repeats
  let prevCc = new Set();
  for (let s = 0; s < 16; s++) {
    const cur = ccMod.generateSession(1, profile);
    const curSigs = new Set(cur.map((r) => r.signature));
    for (const sig of curSigs) {
      assert.ok(!prevCc.has(sig), `Code Cracker T1 repeated ${sig} back-to-back on session ${s + 1}`);
    }
    prevCc = curSigs;
  }

  // Traffic Jam T4 Rescue (band = 20 <=12 moves): 12 sessions -> never escapes into >12 moves, never pairs mirrors, never repeats back-to-back
  let prevTj = new Set();
  for (let s = 0; s < 12; s++) {
    const cur = tjMod.generateSession(4, profile, { tier: 4, subStage: 1, isRescue: true });
    const baseIds = new Set(cur.map((r) => r.baseId));
    assert.equal(baseIds.size, cur.length, 'Traffic Jam T4 Rescue must not pair :n and :m mirrors in same session');
    const curSigs = new Set(cur.map((r) => r.signature));
    for (const r of cur) {
      assert.ok(r.minMoves <= 12, `Traffic Jam T4 Rescue escaped band with ${r.minMoves} moves on session ${s + 1}`);
      assert.ok(!prevTj.has(r.signature), `Traffic Jam T4 Rescue repeated ${r.signature} back-to-back on session ${s + 1}`);
    }
    prevTj = curSigs;
  }

  // Traffic Jam T3 subStage 3 (band = 12 >=9 moves): 8 sessions -> stays in band & zero back-to-back repeats
  let prevTj3 = new Set();
  for (let s = 0; s < 8; s++) {
    const cur = tjMod.generateSession(3, profile, { tier: 3, subStage: 3, isRescue: false });
    const curSigs = new Set(cur.map((r) => r.signature));
    for (const r of cur) {
      assert.ok(r.minMoves >= 9, `Traffic Jam T3 subStage 3 dropped out of band (${r.minMoves} moves)`);
      assert.ok(!prevTj3.has(r.signature), `Traffic Jam T3 subStage 3 repeated ${r.signature} back-to-back`);
    }
    prevTj3 = curSigs;
  }

  // Word Groups same-day Box-1 trap: missing a board today (dueDay = tomorrow) must NOT immediately re-serve it today
  const wgKid = { id: 'wg-kid', wordHistory: {}, recentPuzzles: {} };
  const wg1 = wgMod.generateSession(2, wgKid, null, '2026-12-10');
  recordWordAttempt(wgKid, wg1[0].wordKey, false, '2026-12-10', { constructed: true });
  const wg2 = wgMod.generateSession(2, wgKid, null, '2026-12-10');
  assert.ok(
    !wg2.some((b) => b.signature === wg1[0].signature),
    'Word Groups must not immediately re-serve a same-day Box-1 board before its dueDay'
  );

  // Fact Studio T1 warmups (pool = 19): 10 sessions -> zero back-to-back warmup repeats even past exhaustion
  let prevWarm = new Set();
  for (let s = 0; s < 10; s++) {
    const cur = fsMod.generateSession(1, profile)[0].warmups;
    const curKeys = new Set(cur.map((w) => w.factKey));
    for (const k of curKeys) {
      assert.ok(!prevWarm.has(k), `Fact Studio T1 warmup repeated ${k} back-to-back on session ${s + 1}`);
    }
    prevWarm = curKeys;
  }

  // Fact Studio Sprint: 10 verified facts -> zero back-to-back identical factKeys across all 60 sprint slots
  const sprintKid = { id: 'sprint-kid', calmMode: false, factHistory: {}, recentPuzzles: {} };
  const seedFacts = fsMod.generateSession(3, sprintKid)[0].fluencyQueue.slice(0, 10);
  for (let i = 0; i < seedFacts.length; i++) {
    const day = i < 2 ? '2026-11-01' : '2026-12-20';
    recordFactAttempt(sprintKid, seedFacts[i].factKey, true, 2000, day, { isUntimed: true });
  }
  const sprintSession = fsMod.generateSession(3, sprintKid)[0];
  assert.equal(sprintSession.useTimedSprint, true);
  for (let i = 1; i < sprintSession.fluencyQueue.length; i++) {
    assert.notEqual(
      sprintSession.fluencyQueue[i].factKey,
      sprintSession.fluencyQueue[i - 1].factKey,
      `Fact Studio Sprint repeated ${sprintSession.fluencyQueue[i].factKey} back-to-back at index ${i}`
    );
  }
});

// 25. Intra-session near-duplicate guards & adaptive orphaned/transfer key filtering
check('Intra-session near-duplicate guards prevent same-value, same-target, same-net, same-footprint, and orphaned due-review leaks', () => {
  const nlMod = GAMES.find((g) => g.meta.id === 'number-line');
  const tfMod = GAMES.find((g) => g.meta.id === 'target-forge');
  const ssMod = GAMES.find((g) => g.meta.id === 'shape-shifter');
  const scMod = GAMES.find((g) => g.meta.id === 'shape-composer');
  const caMod = GAMES.find((g) => g.meta.id === 'cube-architect');
  const cgMod = GAMES.find((g) => g.meta.id === 'clue-grid');

  for (let run = 0; run < 20; run++) {
    // Number Line T3 & T4: no duplicate mathematical target on the same line
    for (const t of [3, 4]) {
      const rounds = nlMod.generateSession(t, null);
      const tKeys = rounds.map((r) => `${r.min ?? 0}:${r.max}:${Number(r.target).toFixed(4)}`);
      assert.equal(new Set(tKeys).size, rounds.length, `Number Line T${t} repeated identical numeric target in one session`);
    }
    // Target Forge T1–T4: no duplicate target number in one session
    for (let t = 1; t <= 4; t++) {
      const rounds = tfMod.generateSession(t, null);
      const targets = rounds.map((r) => r.target);
      assert.equal(new Set(targets).size, rounds.length, `Target Forge T${t} repeated target number in one session`);
    }
    // Shape Shifter: no duplicate rotate shapeName in one session
    for (let t = 1; t <= 4; t++) {
      const rots = ssMod.generateSession(t, null).filter((r) => r.kind === 'rotate');
      assert.equal(new Set(rots.map((r) => r.shapeName)).size, rots.length, `Shape Shifter T${t} repeated base rotate shape`);
    }
    // Shape Composer T3–T4: no duplicate cube net name across netv & neto
    for (const t of [3, 4]) {
      const nets = scMod
        .generateSession(t, null)
        .filter((r) => r.signature.startsWith('netv:') || r.signature.startsWith('neto:'))
        .map((r) => r.signature.split(':')[1]);
      assert.equal(new Set(nets).size, nets.length, `Shape Composer T${t} repeated cube net across rounds`);
    }
    // Cube Architect T3–T4: no duplicate topview binary footprint in one session
    for (const t of [3, 4]) {
      const tvs = caMod
        .generateSession(t, null)
        .filter((r) => r.kind === 'topview')
        .map((r) => r.grid.map((row) => row.map((v) => (v > 0 ? '1' : '0')).join('')).join('/'));
      assert.equal(new Set(tvs).size, tvs.length, `Cube Architect T${t} repeated identical top-view footprint`);
    }
  }

  // Clue Grid T4 Rescue respects recentSigs cleanly across back-to-back plays
  const cgKid = { id: 'cg-rescue', recentPuzzles: {} };
  const cg1 = cgMod.generateSession(4, cgKid, { tier: 4, subStage: 1, isRescue: true });
  const cg2 = cgMod.generateSession(4, cgKid, { tier: 4, subStage: 1, isRescue: true });
  const cgSigs1 = new Set(cg1.map((r) => r.signature));
  assert.equal(cg2.filter((r) => cgSigs1.has(r.signature)).length, 0, 'Clue Grid T4 Rescue must not repeat immediately');

  // Adaptive getDueReviewCount skips one-shot sd:sd-rt* transfer keys and prior-tier orphaned keys
  const st = loadState();
  const promotedKid = st.profiles[2]; // Tier 3 Challenger
  promotedKid.wordHistory = {
    'sd:sd-rt3-tele': { box: 1, attempts: 1, misses: 1, lastSeenDay: '2026-12-01', dueDay: '2026-12-02' },
    'sd:s1-01': { box: 1, attempts: 1, misses: 1, lastSeenDay: '2026-12-01', dueDay: '2026-12-02' },
    'sd:s3-01': { box: 1, attempts: 1, misses: 1, lastSeenDay: '2026-12-01', dueDay: '2026-12-02' },
  };
  const dueSd = getDueReviewCount(promotedKid, 'story-detective', '2026-12-10');
  assert.equal(dueSd.total, 1, 'getDueReviewCount must ignore one-shot sd-rt* and prior-tier orphaned keys');
});

// 26. Expanded longevity banks & procedural pool depth checks
check('Expanded content banks and procedural pools sustain multi-week longevity across Story Detective, Word Builder, Code Cracker, Cube Architect, Clue Grid, Target Forge, and Number Line', () => {
  const sdMod = GAMES.find((g) => g.meta.id === 'story-detective');
  const wbMod = GAMES.find((g) => g.meta.id === 'word-builder');
  const ccMod = GAMES.find((g) => g.meta.id === 'code-cracker');
  const caMod = GAMES.find((g) => g.meta.id === 'cube-architect');
  const cgMod = GAMES.find((g) => g.meta.id === 'clue-grid');
  const tfMod = GAMES.find((g) => g.meta.id === 'target-forge');
  const nlMod = GAMES.find((g) => g.meta.id === 'number-line');

  const kid = { id: 'expanded-longevity', recentPuzzles: {}, wordHistory: {}, factHistory: {}, gameStats: {} };

  // Story Detective T2–T4 Inference: 20 cases/tier -> 8 consecutive sessions (16 cases) must yield 16 unique inference cases!
  for (const t of [2, 3, 4]) {
    const infIds = new Set();
    for (let s = 0; s < 8; s++) {
      const rounds = sdMod.generateSession(t, kid);
      for (const r of rounds) {
        if (r.kind === 'inference') {
          assert.ok(r.evidenceIdx >= 0 && r.evidenceIdx < r.sentences.length, `Invalid evidenceIdx on ${r.id}`);
          assert.equal(new Set(r.shuffledOptions).size, 4, `Inference ${r.id} must have 4 unique choices`);
          assert.ok(r.shuffledOptions.includes(r.answer), `Inference ${r.id} choices missing answer`);
          infIds.add(r.id);
        }
      }
    }
    assert.equal(infIds.size, 16, `Story Detective T${t} inference should sustain 8 sessions (16 unique cases), got ${infIds.size}`);
  }

  // Word Builder T2–T4 Transfer: 14 transfers/tier -> 10 consecutive sessions must yield 10 unique transfer words!
  for (const t of [2, 3, 4]) {
    const trIds = new Set();
    for (let s = 0; s < 10; s++) {
      const rounds = wbMod.generateSession(t, kid);
      const tr = rounds.find((r) => r.kind === 'transfer');
      assert.ok(tr, `Word Builder T${t} session missing transfer round`);
      assert.equal(new Set(tr.shuffledOptions).size, 4);
      trIds.add(tr.id);
    }
    assert.equal(trIds.size, 10, `Word Builder T${t} transfers should sustain 10 unique sessions, got ${trIds.size}`);
  }

  // Code Cracker T1 palette rotation breaks the old 24-code ceiling (>30 unique codes over 20 sessions)
  const ccSigs = new Set();
  for (let s = 0; s < 20; s++) {
    for (const r of ccMod.generateSession(1, kid)) ccSigs.add(r.signature);
  }
  assert.ok(ccSigs.size > 30, `Code Cracker T1 should exceed 30 unique codes via palette rotation, got ${ccSigs.size}`);

  // Cube Architect T1 build breaks the old 8-grid ceiling (>16 unique build grids over 30 sessions)
  const caBuilds = new Set();
  for (let s = 0; s < 30; s++) {
    for (const r of caMod.generateSession(1, kid)) {
      if (r.kind === 'build') caBuilds.add(r.signature);
    }
  }
  assert.ok(caBuilds.size >= 16, `Cube Architect T1 build should yield >=16 unique grids, got ${caBuilds.size}`);

  // Clue Grid exposes >= 14 distinct themes across 30 sessions
  const cgThemes = new Set();
  for (let s = 0; s < 30; s++) {
    for (const r of cgMod.generateSession(2, kid)) cgThemes.add(r.themeId);
  }
  assert.ok(cgThemes.size >= 14, `Clue Grid should surface >=14 themes across 30 sessions, got ${cgThemes.size}`);

  // Target Forge T3 factor pairs break the old 20-pair ceiling (>= 32 unique factor sigs over 40 sessions)
  const tfFacs = new Set();
  for (let s = 0; s < 40; s++) {
    for (const r of tfMod.generateSession(3, kid)) {
      if (r.signature.startsWith('tf3:fac:')) tfFacs.add(r.signature);
    }
  }
  assert.ok(tfFacs.size >= 32, `Target Forge T3 factors should yield >=32 unique pairs, got ${tfFacs.size}`);

  // Number Line T4 static pools break the old 14 neg-rational / 22 percent ceilings
  const nlNeg = new Set();
  const nlPct = new Set();
  for (let s = 0; s < 35; s++) {
    for (const r of nlMod.generateSession(4, kid)) {
      if (r.signature.startsWith('nl4:nr:')) nlNeg.add(r.signature);
      if (r.signature.startsWith('nl4:p:')) nlPct.add(r.signature);
    }
  }
  assert.ok(nlNeg.size >= 20, `Number Line T4 neg-rationals should yield >=20 unique items, got ${nlNeg.size}`);
  assert.ok(nlPct.size >= 28, `Number Line T4 percent conversions should yield >=28 unique items, got ${nlPct.size}`);
});

console.log(`ALL ${passed} GENERATOR & LOGIC VERIFICATION CHECKS PASSED!`);
