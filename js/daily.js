/**
 * Learner-Aware Daily Mix & Fresh Bonus Mix Scheduler.
 * - Keeps 1 game per pillar (4 games) balanced to ~8–10 minutes (duration-capped)
 * - Prioritizes games with overdue +1d/+3d spaced-retrieval reviews or struggling subtypes
 * - Locks today's mix IDs per profile so the lineup stays steady all day
 * - Provides getBonusMix() for kids who want to keep playing 4 brand-new games afterward
 * - Preserves deterministic date-seeded calendar rotation when called without a profile
 */

import { PILLARS, GAMES } from './games/index.js';
import { getTodayKey } from './storage.js';
import { GAME_PROFILES, getDueReviewCount, getEffectiveSkill } from './adaptive.js';

function hashDateKey(dateKey) {
  const [y, m, d] = String(dateKey || '2026-01-01').split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
}

function deterministicMix(dateKey) {
  const dayNum = hashDateKey(dateKey);

  // Staggered decoupled periods across 4 games/pillar (128 unique daily mixes, uniform 32/128 distribution)
  const picks = PILLARS.map((pillar, pillarIdx) => {
    const pillarGames = GAMES.filter((g) => g.meta.pillar === pillar.id);
    const len = pillarGames.length;
    let raw;
    if (pillarIdx === 0) {
      raw = dayNum;
    } else if (pillarIdx === 1) {
      raw = dayNum + Math.floor(dayNum / 4);
    } else if (pillarIdx === 2) {
      raw = 3 * dayNum + 2 * Math.floor(dayNum / 16);
    } else {
      raw = dayNum + Math.floor(dayNum / 32);
    }
    const idx = ((raw % len) + len) % len;
    return pillarGames[idx];
  });

  const shift = ((dayNum % picks.length) + picks.length) % picks.length;
  return [...picks.slice(shift), ...picks.slice(0, shift)];
}

function daysBetween(dayA, dayB) {
  if (!dayA || !dayB) return 99;
  return hashDateKey(dayB) - hashDateKey(dayA);
}

function scoreGameForLearner(game, profile, todayKey, dayNum, pillarIdx, excludeSet) {
  const id = game.meta.id;
  if (excludeSet.has(id)) return -1e6;

  const due = getDueReviewCount(profile, id, todayKey);
  const sk = getEffectiveSkill(profile, id, game.meta.pillar, todayKey);
  const lastDay = profile?.gameSkills?.[id]?.lastPlayedDay || null;
  const gap = daysBetween(lastDay, todayKey);

  // Base deterministic tie-breaker so untouched profiles still rotate smoothly day-by-day
  const pillarGames = GAMES.filter((g) => g.meta.pillar === game.meta.pillar);
  const rotIdx = (dayNum + pillarIdx) % pillarGames.length;
  const isRotPick = pillarGames[rotIdx]?.meta.id === id;

  let score = isRotPick ? 14 : 0;

  // 1. Overdue spaced-retrieval items (Box 1 = 24h urgent, Box 2-3 = due)
  if (due.box1 > 0) score += 44 + Math.min(18, due.box1 * 6);
  else if (due.total > 0) score += 26 + Math.min(12, due.total * 3);

  // 2. Working-edge / rescue support
  if (sk.isRescue) score += 18;
  else if (sk.roundsLogged === 0) score += 10; // gently invite unexplored rooms

  // 3. Recency spacing — avoid repeating yesterday unless urgent Box-1 review needs 24h recall
  if (gap === 0) score -= 55;
  else if (gap === 1) score -= due.box1 > 0 ? 6 : 38;
  else if (gap === 2) score -= due.box1 > 0 ? 0 : 14;
  else if (gap >= 5 && gap < 99) score += 8;

  return score;
}

/**
 * Selects 1 game per pillar while enforcing a calm ~8–10 minute total duration budget
 * (at most 2 Heavy games per 4-game mix, preferring 1 Heavy + 3 Light/Medium).
 */
function pickBalancedFourGames(profile, todayKey, excludeIds = []) {
  const dayNum = hashDateKey(todayKey);
  const excludeSet = new Set(excludeIds);

  const rankedByPillar = PILLARS.map((pillar, pIdx) => {
    const list = GAMES.filter((g) => g.meta.pillar === pillar.id)
      .map((g) => ({
        game: g,
        score: scoreGameForLearner(g, profile, todayKey, dayNum, pIdx, excludeSet),
        heavy: GAME_PROFILES[g.meta.id]?.weight === 'heavy',
        mins: GAME_PROFILES[g.meta.id]?.mins || 2.4,
      }))
      .sort((a, b) => b.score - a.score);
    return list;
  });

  // Start with top-ranked candidate per pillar
  const chosen = rankedByPillar.map((list) => list[0]);

  // Enforce duration budget: at most 1 Heavy game if possible without sacrificing urgent Box-1 reviews
  // (hard cap: never more than 2 Heavy games in a 4-game mix!)
  const countHeavy = () => chosen.filter((c) => c.heavy).length;
  const totalMins = () => chosen.reduce((s, c) => s + c.mins, 0);

  while (countHeavy() > 2 || (countHeavy() === 2 && totalMins() > 11.2)) {
    // Find the heavy pick with the smallest score drop when swapped to its best non-heavy alternative
    let bestSwap = null;
    for (let i = 0; i < chosen.length; i++) {
      if (!chosen[i].heavy) continue;
      const alt = rankedByPillar[i].find((cand) => !cand.heavy && !excludeSet.has(cand.game.meta.id));
      if (!alt) continue;
      const loss = chosen[i].score - alt.score;
      if (!bestSwap || loss < bestSwap.loss) {
        bestSwap = { idx: i, alt, loss };
      }
    }
    if (!bestSwap) break;
    // Allow 2 heavy games ONLY if swapping would abandon an urgent Box-1 review (loss > 45)
    if (countHeavy() === 2 && bestSwap.loss > 45) break;
    chosen[bestSwap.idx] = bestSwap.alt;
  }

  const picks = chosen.map((c) => c.game);
  const shift = ((dayNum % picks.length) + picks.length) % picks.length;
  return [...picks.slice(shift), ...picks.slice(0, shift)];
}

export function getDailyMix(dateKey = getTodayKey(), profile = null) {
  if (!profile) {
    return deterministicMix(dateKey);
  }

  // Keep today's chosen mix stable once generated for this profile
  const dp = profile.dailyProgress && profile.dailyProgress[dateKey];
  if (dp && Array.isArray(dp.mixIds) && dp.mixIds.length === PILLARS.length) {
    const resolved = dp.mixIds
      .map((id) => GAMES.find((g) => g.meta.id === id))
      .filter(Boolean);
    if (resolved.length === PILLARS.length) return resolved;
  }

  const picks = pickBalancedFourGames(profile, dateKey, []);
  if (!profile.dailyProgress) profile.dailyProgress = {};
  if (!profile.dailyProgress[dateKey]) {
    profile.dailyProgress[dateKey] = { doneGameIds: [], completed: false };
  }
  profile.dailyProgress[dateKey].mixIds = picks.map((g) => g.meta.id);
  return picks;
}

export function getBonusMix(dateKey = getTodayKey(), profile = null, excludeIds = []) {
  if (!profile) {
    const ex = new Set(excludeIds);
    return PILLARS.map((p) => {
      const list = GAMES.filter((g) => g.meta.pillar === p.id);
      return list.find((g) => !ex.has(g.meta.id)) || list[0];
    });
  }
  return pickBalancedFourGames(profile, dateKey, excludeIds);
}

export function getMonthCalendarData(completedDates = [], referenceDate = new Date()) {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startDow = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = getTodayKey(referenceDate);
  const completedSet = new Set(completedDates);

  const monthName = firstDay.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const cells = [];

  for (let i = 0; i < startDow; i++) {
    cells.push({ empty: true });
  }
  let starsThisMonth = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const hasStar = completedSet.has(key);
    if (hasStar) starsThisMonth += 1;
    cells.push({
      empty: false,
      day,
      key,
      hasStar,
      isToday: key === todayKey,
    });
  }

  return { monthName, cells, starsThisMonth };
}
