/**
 * Closed-Loop Continuous Adaptive Learning Engine (Zero Dependencies)
 * - Continuous per-game skill rating (1.00–4.95) across Tiers 1–4 & Sub-Stages 1–3
 * - Rolling hysteresis targeting the ~85% optimal learning band (Wilson et al., 2019)
 * - Automatic mid-session wheel-spinning rescue on back-to-back struggle
 * - Per-subtype spaced retrieval scheduling (+1d -> +3d -> +7d -> +14d)
 * - Calm, low-anxiety Parent Corner coaching prompts & mastery summaries
 */

const SUBTYPE_INTERVALS = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };

export const GAME_PROFILES = {
  'cube-architect':   { pillar: 'visualize', weight: 'light',  mins: 1.2 },
  'shape-shifter':    { pillar: 'visualize', weight: 'light',  mins: 1.2 },
  'shape-composer':   { pillar: 'visualize', weight: 'medium', mins: 2.0 },
  'track-beam-lab':   { pillar: 'visualize', weight: 'light',  mins: 1.2 },
  'number-line':      { pillar: 'compute',   weight: 'medium', mins: 1.5 },
  'fact-studio':      { pillar: 'compute',   weight: 'light',  mins: 2.0 },
  'target-forge':     { pillar: 'compute',   weight: 'medium', mins: 2.4 },
  'cage-math':        { pillar: 'compute',   weight: 'heavy',  mins: 2.8 },
  'balance-lab':      { pillar: 'analyze',   weight: 'light',  mins: 1.5 },
  'clue-grid':        { pillar: 'analyze',   weight: 'medium', mins: 2.2 },
  'traffic-jam':      { pillar: 'analyze',   weight: 'medium', mins: 1.6 },
  'code-cracker':     { pillar: 'analyze',   weight: 'heavy',  mins: 2.8 },
  'word-builder':     { pillar: 'wordcraft', weight: 'light',  mins: 1.0 },
  'word-connections': { pillar: 'wordcraft', weight: 'light',  mins: 1.0 },
  'story-detective':  { pillar: 'wordcraft', weight: 'medium', mins: 1.8 },
  'word-groups':      { pillar: 'wordcraft', weight: 'heavy',  mins: 2.6 },
};

const COACHING_PROMPTS = {
  'cube-architect': 'Ask: "How did you spot the hidden cubes underneath—did you count by layers or stacks?" Grab 8 LEGO bricks and try copying one tower together!',
  'shape-shifter': 'Ask: "Which corner did you watch while turning the shape in your head?" Fold a piece of paper in half and draw half a butterfly to mirror it.',
  'shape-composer': 'Ask: "If the star face stays flat on the table, which square folds up first?" Try cutting a quick 6-square paper net to fold a real mini cube!',
  'track-beam-lab': 'Ask: "Before tapping Fire, trace the light path with your finger—which way does a slanted mirror bounce it?"',
  'number-line': 'Ask: "How did you use halfway (50 or ½) as a landmark?" Listen to their shortcut without correcting right away.',
  'fact-studio': 'Ask: "Show me how you break a tricky math fact (like 7 × 8) into two friendlier facts (like 5 × 8 + 2 × 8)!"',
  'target-forge': 'Ask: "Can we make that exact same target number a totally different way using subtraction or multiplication?"',
  'cage-math': 'Ask: "Which cage gave you the very first guaranteed clue? Why did you start there?"',
  'balance-lab': 'Ask: "If you take the same weight off BOTH sides of a balanced scale, why does it stay level?"',
  'clue-grid': 'Ask: "Which clue helped you cross out the most impossible matches first?"',
  'traffic-jam': 'Ask: "Which car was blocking the Red Car first—and what was blocking THAT car?" Great match with physical Rush Hour!',
  'code-cracker': 'Ask: "What did your last guess rule OUT, even if it wasn\'t the final code?"',
  'word-builder': 'Ask: "Can we invent a silly new word using one of the prefixes or roots you practiced today?"',
  'word-connections': 'Ask: "Put two words from today on a mini scale—which one feels stronger, and why?"',
  'story-detective': 'Ask: "Which exact sentence in the mini-story was the smoking-gun clue?"',
  'word-groups': 'Ask: "Did any word try to trick you into the wrong group? What connection ended up locking it in?"',
};

const TIER_NAMES = {
  1: 'Sprout',
  2: 'Explorer',
  3: 'Challenger',
  4: 'Trailblazer',
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function addDaysLocal(dateKey, deltaDays) {
  const [y, m, d] = String(dateKey || '2026-01-01').split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function seedRatingForTier(tier = 1, legacyStage = 1) {
  const t = clamp(Math.floor(Number(tier) || 1), 1, 4);
  const st = clamp(Math.floor(Number(legacyStage) || 1), 1, 3);
  const offset = st === 3 ? 0.78 : st === 2 ? 0.50 : 0.22;
  return Number((t + offset).toFixed(2));
}

export function ratingToTierAndStage(rating) {
  const r = clamp(Number(rating) || 1.22, 1.0, 4.95);
  const tier = clamp(Math.floor(r), 1, 4);
  const frac = r - tier;
  const subStage = frac >= 0.67 ? 3 : frac >= 0.34 ? 2 : 1;
  return { rating: Number(r.toFixed(2)), tier, subStage };
}

export function formatSkillBadge(rating, { labMode = false, compact = false } = {}) {
  const { rating: r, tier } = ratingToTierAndStage(rating);
  const valStr = r.toFixed(1);
  if (compact || labMode) return `Lv ${valStr}`;
  return `${TIER_NAMES[tier]} · ${valStr}`;
}

export function ensureGameSkill(profile, gameId, pillarId = null) {
  if (!profile) {
    return {
      rating: 1.22,
      seedRating: 1.22,
      recentQualities: [],
      streakClean: 0,
      streakMiss: 0,
      highEdgeStreak: 0,
      lowEdgeStreak: 0,
      isRescue: false,
      roundsLogged: 0,
      lastPlayedDay: null,
      subtypeMastery: {},
    };
  }
  if (!profile.gameSkills) profile.gameSkills = {};
  if (!profile.gameSkills[gameId]) {
    const pil = pillarId || GAME_PROFILES[gameId]?.pillar || null;
    const baseTier =
      (pil && profile.pillarTiers && profile.pillarTiers[pil]) ||
      profile.tier ||
      1;
    const legacyStage = (profile.gameMastery && profile.gameMastery[gameId]?.stage) || 1;
    const seed = seedRatingForTier(baseTier, legacyStage);
    profile.gameSkills[gameId] = {
      rating: seed,
      seedRating: seed,
      recentQualities: [],
      streakClean: 0,
      streakMiss: 0,
      highEdgeStreak: 0,
      lowEdgeStreak: 0,
      isRescue: false,
      roundsLogged: 0,
      lastPlayedDay: null,
      subtypeMastery: {},
    };
  }
  const rec = profile.gameSkills[gameId];
  if (!Array.isArray(rec.recentQualities)) rec.recentQualities = [];
  if (!rec.subtypeMastery || typeof rec.subtypeMastery !== 'object') rec.subtypeMastery = {};
  if (typeof rec.rating !== 'number' || Number.isNaN(rec.rating)) {
    rec.rating = seedRatingForTier(profile.tier || 1, 1);
  }
  return rec;
}

export function getEffectiveSkill(profile, gameId, pillarId = null, todayKey = todayLocal()) {
  const rec = ensureGameSkill(profile, gameId, pillarId);
  const { rating, tier, subStage } = ratingToTierAndStage(rec.rating);
  const dueSubtypes = Object.entries(rec.subtypeMastery || {})
    .filter(([, st]) => st && st.box <= 2 && (!st.dueDay || st.dueDay <= todayKey))
    .sort((a, b) => (a[1].box || 1) - (b[1].box || 1))
    .map(([key]) => key);

  const recentMean =
    rec.recentQualities.length > 0
      ? rec.recentQualities.reduce((s, x) => s + x, 0) / rec.recentQualities.length
      : null;

  return {
    rating,
    tier,
    subStage,
    isRescue: Boolean(rec.isRescue),
    dueSubtypes,
    recentMean,
    roundsLogged: rec.roundsLogged || 0,
    seedRating: rec.seedRating || rating,
  };
}

/**
 * Updates per-game continuous skill rating (1.00..4.95) after each solved round,
 * targeting the ~85% optimal challenge band with rolling hysteresis so 1 fluke
 * never causes yo-yoing, while 2+ consecutive misses immediately trigger calm rescue.
 */
export function updateGameSkill(
  profile,
  gameId,
  {
    quality = 1,
    firstTry = true,
    subtype = 'default',
    usedWorkedExample = false,
    rapidMash = false,
    pillarId = null,
  } = {},
  todayKey = todayLocal()
) {
  if (!profile || !gameId) {
    return { prevRating: 1.22, newRating: 1.22, prevTier: 1, newTier: 1, crossedUp: false, crossedDown: false, isRescue: false };
  }
  const rec = ensureGameSkill(profile, gameId, pillarId);
  const prevRating = rec.rating;
  const prevTier = clamp(Math.floor(prevRating), 1, 4);

  // Honest internal quality score (0..1) — never shames the child, prevents inflated ratings
  let q = clamp(Number(quality), 0, 1);
  if (Number.isNaN(q)) q = firstTry ? 1 : 0.4;
  if (usedWorkedExample) q = Math.min(q, 0.52);
  if (rapidMash) q = Math.min(q, 0.15);

  rec.recentQualities = [...rec.recentQualities, Number(q.toFixed(2))].slice(-8);
  rec.roundsLogged = (rec.roundsLogged || 0) + 1;
  rec.lastPlayedDay = todayKey;
  rec.updatedAt = Date.now();

  const isCleanOutcome = firstTry && !usedWorkedExample && !rapidMash && q >= 0.8;
  if (isCleanOutcome) {
    rec.streakClean = (rec.streakClean || 0) + 1;
    rec.streakMiss = 0;
    rec.isRescue = false;
  } else if (q < 0.65) {
    rec.streakMiss = (rec.streakMiss || 0) + 1;
    rec.streakClean = 0;
    if (rec.streakMiss >= 2) rec.isRescue = true;
  } else {
    // Moderate outcome (e.g. par slightly exceeded or 1 slip) — stay steady
    rec.streakMiss = 0;
    rec.isRescue = false;
  }

  const window = rec.recentQualities;
  const mean = window.reduce((s, x) => s + x, 0) / window.length;
  let nextRating = prevRating;

  if (window.length >= 3 && mean >= 0.88 && q >= 0.85) {
    // Cruising above the 85% band -> climb smoothly (~2 clean sessions per full tier)
    const step = mean >= 0.94 && rec.streakClean >= 5 ? 0.12 : 0.09;
    const candidate = clamp(prevRating + step, 1.0, 4.95);
    const curFloor = Math.floor(prevRating);
    const candFloor = Math.floor(candidate);
    if (candFloor > curFloor) {
      rec.highEdgeStreak = (rec.highEdgeStreak || 0) + 1;
      if (rec.highEdgeStreak >= 2) {
        nextRating = Number((candFloor + 0.12).toFixed(2));
        rec.highEdgeStreak = 0;
        rec.lowEdgeStreak = 0;
        rec.streakClean = 0;
      } else {
        // Hold just below tier border for 1 confirmation round (hysteresis)
        nextRating = Number((curFloor + 0.94).toFixed(2));
      }
    } else {
      nextRating = Number(candidate.toFixed(2));
      rec.highEdgeStreak = 0;
    }
    rec.lowEdgeStreak = 0;
  } else if (mean >= 0.72 && mean < 0.88 && isCleanOutcome) {
    // Inside the ~85% optimal learning zone -> gentle forward drift
    const curFloor = Math.floor(prevRating);
    nextRating = Number(Math.min(curFloor + 0.94, prevRating + 0.04).toFixed(2));
    rec.lowEdgeStreak = 0;
  } else if ((window.length >= 2 && mean < 0.62) || rec.streakMiss >= 2) {
    // Struggling / wheel-spinning -> ease downward gently with tier-floor hysteresis
    const step = rec.streakMiss >= 3 || mean < 0.42 ? 0.20 : 0.13;
    const candidate = clamp(prevRating - step, 1.0, 4.95);
    const curFloor = Math.floor(prevRating);
    const candFloor = Math.floor(candidate);
    if (candFloor < curFloor) {
      rec.lowEdgeStreak = (rec.lowEdgeStreak || 0) + 1;
      if (rec.lowEdgeStreak >= 2 || rec.streakMiss >= 3) {
        nextRating = Number(Math.max(1.05, curFloor - 0.22).toFixed(2));
        rec.lowEdgeStreak = 0;
        rec.highEdgeStreak = 0;
      } else {
        // Hold at gentle bottom of current tier for 1 confirmation round
        nextRating = Number((curFloor + 0.06).toFixed(2));
      }
    } else {
      nextRating = Number(candidate.toFixed(2));
      rec.lowEdgeStreak = 0;
    }
    rec.highEdgeStreak = 0;
  }

  rec.rating = clamp(Number(nextRating.toFixed(2)), 1.0, 4.95);

  // Update per-subtype spaced retrieval queue so missed concepts return tomorrow (+1d)
  const subKey = String(subtype || 'default').slice(0, 36);
  if (subKey && subKey !== 'default') {
    const prevSub = rec.subtypeMastery[subKey] || { box: 1, attempts: 0, misses: 0 };
    const nextBox = isCleanOutcome
      ? Math.min(5, (prevSub.attempts === 0 ? 2 : (prevSub.box || 1) + 1))
      : 1;
    rec.subtypeMastery[subKey] = {
      box: nextBox,
      attempts: (prevSub.attempts || 0) + 1,
      misses: (prevSub.misses || 0) + (isCleanOutcome ? 0 : 1),
      dueDay: addDaysLocal(todayKey, SUBTYPE_INTERVALS[nextBox] || 7),
      lastSeenDay: todayKey,
    };
  }

  const newTier = clamp(Math.floor(rec.rating), 1, 4);
  return {
    prevRating,
    newRating: rec.rating,
    prevTier,
    newTier,
    crossedUp: newTier > prevTier,
    crossedDown: newTier < prevTier,
    isRescue: rec.isRescue,
  };
}

export function setGameSkillOverride(profile, gameId, ratingOrNull, pillarId = null) {
  if (!profile || !gameId) return null;
  const rec = ensureGameSkill(profile, gameId, pillarId);
  if (ratingOrNull === null || ratingOrNull === undefined || ratingOrNull === '') {
    const base = seedRatingForTier(profile.tier || 1, 1);
    rec.rating = base;
    rec.seedRating = base;
  } else {
    const r = clamp(Number(ratingOrNull), 1.0, 4.9);
    rec.rating = Number(r.toFixed(2));
  }
  rec.recentQualities = [];
  rec.streakClean = 0;
  rec.streakMiss = 0;
  rec.highEdgeStreak = 0;
  rec.lowEdgeStreak = 0;
  rec.isRescue = false;
  const now = Date.now();
  rec.updatedAt = now;
  rec.manualOverrideAt = now;
  return rec;
}

/**
 * Counts overdue spaced-retrieval items for a specific game across facts, words, and subtypes.
 */
export function getDueReviewCount(profile, gameId, todayKey = todayLocal()) {
  if (!profile) return { total: 0, box1: 0 };
  let total = 0;
  let box1 = 0;

  // 1. Subtype conceptual SRS (applies to ALL 16 games)
  const skillRec = profile.gameSkills && profile.gameSkills[gameId];
  const subMap = skillRec && skillRec.subtypeMastery;
  if (subMap) {
    for (const k in subMap) {
      if (!Object.prototype.hasOwnProperty.call(subMap, k)) continue;
      const st = subMap[k];
      if (st && st.dueDay && st.dueDay <= todayKey && st.box <= 3) {
        total += 1;
        if (st.box <= 1) box1 += 1;
      }
    }
  }

  // 2. Fact Studio spaced facts (dueDay <= today OR box <= 2)
  if (gameId === 'fact-studio' && profile.factHistory) {
    const fh = profile.factHistory;
    for (const k in fh) {
      if (!Object.prototype.hasOwnProperty.call(fh, k)) continue;
      const rec = fh[k];
      if (!rec) continue;
      const isDue = rec.dueDay ? rec.dueDay <= todayKey : rec.box <= 2;
      if (isDue) {
        total += 1;
        if (rec.box <= 1) box1 += 1;
      }
    }
  }

  // 3. WordCraft spaced items across all 4 WordCraft games
  const wordPrefix =
    gameId === 'word-builder'
      ? 'wb:'
      : gameId === 'word-connections'
        ? 'wc:'
        : gameId === 'story-detective'
          ? 'sd:'
          : gameId === 'word-groups'
            ? 'wg:'
            : null;
  if (wordPrefix && profile.wordHistory) {
    const activeTier = getEffectiveSkill(profile, gameId, null, todayKey).tier;
    const wh = profile.wordHistory;
    for (const key in wh) {
      if (!Object.prototype.hasOwnProperty.call(wh, key)) continue;
      if (!key.startsWith(wordPrefix)) continue;
      // One-shot cross-game root transfer stories are never re-selected into Story Detective's regular bank
      if (key.startsWith('sd:sd-rt')) continue;
      // Ignore tier-orphaned items from previous tiers after promotion so they don't permanently pin Daily Mix
      const tierMatch = key.match(/^(?:wb:(?:t|tr)|wc:wc|sd:s|wg:wg)([1-4])-/);
      if (tierMatch && Number(tierMatch[1]) !== activeTier) continue;
      const rec = wh[key];
      if (rec && rec.dueDay && rec.dueDay <= todayKey) {
        total += 1;
        if (rec.box <= 1) box1 += 1;
      }
    }
  }

  return { total, box1 };
}

/**
 * Computes calm, low-anxiety Parent Corner mastery & coaching insights (Maloney et al., 2015).
 * Surfaces live continuous skill levels, mastered skills, working-edge focus, and concrete
 * dinner-table conversation starters rather than alarming red error rates.
 */
export function getParentCoachingInsights(profile, games, todayKey = todayLocal()) {
  const gameLevels = games.map((g) => {
    const sk = getEffectiveSkill(profile, g.meta.id, g.meta.pillar, todayKey);
    const stats = (profile.gameStats && profile.gameStats[g.meta.id]) || null;
    const due = getDueReviewCount(profile, g.meta.id, todayKey);
    const delta = Number((sk.rating - (sk.seedRating || sk.rating)).toFixed(2));
    let trendLabel = 'Exploring';
    let trendKind = 'neutral';
    if (sk.roundsLogged >= 2) {
      if (sk.isRescue || (sk.recentMean !== null && sk.recentMean < 0.65)) {
        trendLabel = 'Building Foundations';
        trendKind = 'building';
      } else if (delta >= 0.25 || (sk.recentMean !== null && sk.recentMean >= 0.88)) {
        trendLabel = 'Growing Strong';
        trendKind = 'growing';
      } else {
        trendLabel = 'Sweet Spot (~85%)';
        trendKind = 'flow';
      }
    }
    return {
      gameId: g.meta.id,
      title: g.meta.title,
      pillar: g.meta.pillar,
      pillarLabel: g.meta.pillarLabel,
      rating: sk.rating,
      tier: sk.tier,
      subStage: sk.subStage,
      plays: stats ? stats.plays : 0,
      roundsLogged: sk.roundsLogged,
      dueCount: due.total,
      isRescue: sk.isRescue,
      delta,
      trendLabel,
      trendKind,
      coachingPrompt: COACHING_PROMPTS[g.meta.id] || '',
    };
  });

  let verifiedFacts = 0;
  let smoothFacts = 0;
  const fh = profile.factHistory;
  if (fh) {
    for (const k in fh) {
      if (!Object.prototype.hasOwnProperty.call(fh, k)) continue;
      const r = fh[k];
      if (!r) continue;
      if (r.verifiedUntimed || r.box >= 3) verifiedFacts += 1;
      if (r.box >= 3) smoothFacts += 1;
    }
  }
  let masteredWords = 0;
  const wh = profile.wordHistory;
  if (wh) {
    for (const k in wh) {
      if (!Object.prototype.hasOwnProperty.call(wh, k)) continue;
      const r = wh[k];
      if (r && r.box >= 3) masteredWords += 1;
    }
  }
  const practicedGames = gameLevels.filter((x) => x.plays > 0 || x.roundsLogged > 0);

  // Pick up to 3 most relevant calm coaching prompts (prioritizing active working-edge games)
  const sortedForCoaching = [...practicedGames].sort((a, b) => {
    const score = (x) => (x.trendKind === 'building' ? 3 : x.dueCount > 0 ? 2 : 1);
    return score(b) - score(a) || b.roundsLogged - a.roundsLogged;
  });
  const coachingCards = (sortedForCoaching.length > 0 ? sortedForCoaching : gameLevels.slice(0, 2))
    .slice(0, 3)
    .map((g) => ({
      gameId: g.gameId,
      title: g.title,
      pillar: g.pillar,
      levelText: formatSkillBadge(g.rating),
      trendLabel: g.trendLabel,
      prompt: g.coachingPrompt,
    }));

  return {
    gameLevels,
    verifiedFacts,
    smoothFacts,
    masteredWords,
    coachingCards,
  };
}
