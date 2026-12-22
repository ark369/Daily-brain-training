/**
 * Central Registry of the 4 Evidence-Backed Pillars and 16 Mini-Games (4 per pillar).
 */

import * as cubeArchitect from './cubeArchitect.js';
import * as shapeShifter from './shapeShifter.js';
import * as shapeComposer from './shapeComposer.js';
import * as trackBeamLab from './trackBeamLab.js';
import * as numberLine from './numberLine.js';
import * as factStudio from './factStudio.js';
import * as targetForge from './targetForge.js';
import * as cageMath from './cageMath.js';
import * as balanceLab from './balanceLab.js';
import * as clueGrid from './clueGrid.js';
import * as trafficJam from './trafficJam.js';
import * as codeCracker from './codeCracker.js';
import * as wordBuilder from './wordBuilder.js';
import * as wordConnections from './wordConnections.js';
import * as storyDetective from './storyDetective.js';
import * as wordGroups from './wordGroups.js';

export const PILLARS = [
  {
    id: 'visualize',
    name: 'Visualize',
    tagline: '3D blocks, symmetry, rotation, tiling, cube nets & optical beam paths',
  },
  {
    id: 'compute',
    name: 'Compute',
    tagline: 'Linear number sense, fractions, fluency, target equations & math cages',
  },
  {
    id: 'analyze',
    name: 'Analyze',
    tagline: 'Balance algebra, function machines, logic grids, lookahead & code cracking',
  },
  {
    id: 'wordcraft',
    name: 'WordCraft',
    tagline: 'Phonics, roots, analogies, story inference & hidden word groups',
  },
];

/** @type {import('../types.js').GameModule[]} */
export const GAMES = [
  cubeArchitect,
  shapeShifter,
  shapeComposer,
  trackBeamLab,
  numberLine,
  factStudio,
  targetForge,
  cageMath,
  balanceLab,
  clueGrid,
  trafficJam,
  codeCracker,
  wordBuilder,
  wordConnections,
  storyDetective,
  wordGroups,
];

/**
 * @param {string} gameId
 * @returns {import('../types.js').GameModule}
 */
export function getGameById(gameId) {
  return GAMES.find((g) => g.meta.id === gameId) || GAMES[0];
}
