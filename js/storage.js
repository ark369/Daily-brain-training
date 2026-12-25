/**
 * LocalStorage persistence for multi-kid profiles, forgiving daily sticker calendar,
 * per-pillar tier overrides, and spaced-retrieval math fact scheduling.
 */

import { DEFAULT_THEME_ID, isValidThemeId } from './themes.js';

const STORAGE_KEY = 'daily_thinking_studio_v1';

export const TIERS = [
  {
    id: 1,
    name: 'Sprout',
    ageLabel: 'Ages 5–6',
    shortDesc: 'Untimed · Read-aloud friendly · Foundations',
  },
  {
    id: 2,
    name: 'Explorer',
    ageLabel: 'Ages 7–8',
    shortDesc: 'Spatial 3D · Mental math · Calm 60s Fact Sprint',
  },
  {
    id: 3,
    name: 'Challenger',
    ageLabel: 'Ages 9–10',
    shortDesc: 'Fractions · Visual algebra · Greek/Latin roots',
  },
  {
    id: 4,
    name: 'Trailblazer',
    ageLabel: 'Ages 11+',
    shortDesc: 'Stretch tier · Negatives · Two-scale algebra',
  },
];

export function getTierInfo(tierId) {
  return TIERS.find((t) => t.id === Number(tierId)) || TIERS[0];
}

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FACT_INTERVAL_DAYS = { 1: 1, 2: 2, 3: 7, 4: 14, 5: 30 };
const WORD_INTERVAL_DAYS = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };
const VALID_AVATAR_KEYS = new Set([
  'fox', 'owl', 'otter', 'dino', 'panda', 'bunny', 'cat', 'turtle',
  'narwhal', 'sloth', 'wolf', 'dragon',
]);

const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isValidDateKey(val) {
  if (typeof val !== 'string' || val.length !== 10) return false;
  if (val.charCodeAt(4) !== 45 || val.charCodeAt(7) !== 45) return false;
  const c0 = val.charCodeAt(0) - 48;
  const c1 = val.charCodeAt(1) - 48;
  const c2 = val.charCodeAt(2) - 48;
  const c3 = val.charCodeAt(3) - 48;
  const c5 = val.charCodeAt(5) - 48;
  const c6 = val.charCodeAt(6) - 48;
  const c8 = val.charCodeAt(8) - 48;
  const c9 = val.charCodeAt(9) - 48;
  if (
    c0 < 0 || c0 > 9 || c1 < 0 || c1 > 9 || c2 < 0 || c2 > 9 || c3 < 0 || c3 > 9 ||
    c5 < 0 || c5 > 9 || c6 < 0 || c6 > 9 || c8 < 0 || c8 > 9 || c9 < 0 || c9 > 9
  ) {
    return false;
  }
  const y = c0 * 1000 + c1 * 100 + c2 * 10 + c3;
  const m = c5 * 10 + c6;
  const d = c8 * 10 + c9;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  const maxDay =
    m === 2 && (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : DAYS_IN_MONTH[m];
  return d <= maxDay;
}

function safeRecordEntries(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  return Object.entries(obj).filter(([k]) => !FORBIDDEN_KEYS.has(k));
}

function createProfile({
  id,
  name,
  avatar,
  tier,
  readAloud = false,
  calmMode = false,
  labMode = false,
  settingsUpdatedAt = 0,
  updatedAt = 0,
}) {
  return {
    id,
    name,
    avatar,
    tier,
    pillarTiers: {}, // legacy optional overrides (still migrated into gameSkills cleanly)
    readAloud,
    calmMode,
    labMode: Boolean(labMode || Number(tier) === 4),
    completedDates: [], // ['YYYY-MM-DD', ...] forgiving sticker calendar
    dailyProgress: {}, // { 'YYYY-MM-DD': { doneGameIds: [], completed: false, mixIds: [], bonusDoneIds: [] } }
    gameStats: {}, // { gameId: { plays, bestScore, totalCorrect, totalAttempts, lastNote } }
    gameMastery: {}, // { gameId: { stage: 1..3, cleanPlays: 0, recentAccuracies: [] } }
    gameSkills: {}, // { gameId: { rating: 1.0..4.95, recentQualities: [], streakClean, streakMiss, isRescue, subtypeMastery } }
    factHistory: {}, // { '7x6': { box, attempts, misses, lastMs, avgMs, lastSeenDay, dueDay, verifiedUntimed } }
    wordHistory: {}, // { 'wb:t3:telescope': { box, attempts, misses, dueDay, lastSeenDay, lastSeenAt } }
    rootHistory: {}, // { 'tele': { lastPracticedDay, count, lastTransferredDay } } cross-game root transfer
    recentPuzzles: {}, // { 'balance-lab:3': ['alg:2:5:3', ...] } persisted rolling freshness buffer
    roundHistory: [], // local-only per-round timing & first-try telemetry (capped at 300)
    unlockedBadges: [], // non-punitive competence badges
    settingsUpdatedAt,
    updatedAt,
  };
}

export function touchProfileSettings(profile, now = Date.now()) {
  if (!profile || typeof profile !== 'object') return;
  profile.settingsUpdatedAt = Math.max(Number(profile.settingsUpdatedAt) || 0, now);
  profile.updatedAt = Math.max(Number(profile.updatedAt) || 0, now);
}

function defaultState() {
  const profiles = [
    createProfile({
      id: 'kid-sprout',
      name: 'Sprout (5→6)',
      avatar: 'fox',
      tier: 1,
      readAloud: true,
      calmMode: true,
      labMode: false,
    }),
    createProfile({
      id: 'kid-explorer',
      name: 'Explorer (7→8)',
      avatar: 'owl',
      tier: 2,
      readAloud: false,
      calmMode: false,
      labMode: false,
    }),
    createProfile({
      id: 'kid-challenger',
      name: 'Challenger (9→10)',
      avatar: 'otter',
      tier: 3,
      readAloud: false,
      calmMode: false,
      labMode: false,
    }),
  ];
  return {
    version: 2,
    activeProfileId: profiles[0].id,
    soundEnabled: true,
    theme: DEFAULT_THEME_ID,
    profiles,
  };
}

function getSafeStorage() {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function migrateFactHistory(rawFactHistory) {
  const out = {};
  if (!rawFactHistory || typeof rawFactHistory !== 'object') return out;
  const today = getTodayKey();
  for (const [k, rec] of safeRecordEntries(rawFactHistory)) {
    if (!rec || typeof rec !== 'object') continue;
    const box = Math.max(1, Math.min(5, Math.round(Number(rec.box) || 1)));
    const attempts = Math.max(0, Math.round(Number(rec.attempts) || 0));
    const misses = Math.max(0, Math.min(attempts || Number.MAX_SAFE_INTEGER, Math.round(Number(rec.misses) || 0)));
    const verifiedUntimed =
      typeof rec.verifiedUntimed === 'boolean'
        ? rec.verifiedUntimed
        : box >= 3 || (box === 2 && misses === 0);
    const lastSeenDay = isValidDateKey(rec.lastSeenDay) ? rec.lastSeenDay : today;
    const dueDay = isValidDateKey(rec.dueDay)
      ? rec.dueDay
      : addDaysToKey(lastSeenDay, box >= 3 ? 7 : box === 2 ? 2 : 1);
    const lastMs = Math.max(0, Math.min(300000, Math.round(Number(rec.lastMs) || 0)));
    const avgMs = Math.max(0, Math.min(300000, Math.round(Number(rec.avgMs) || lastMs)));
    const lastSeenAt = Math.max(0, Math.round(Number(rec.lastSeenAt) || 0));
    out[k] = {
      box,
      attempts,
      misses,
      lastMs,
      avgMs,
      verifiedUntimed,
      dueDay,
      lastSeenDay,
      lastSeenAt,
    };
  }
  return out;
}

function sanitizeWordHistory(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const today = getTodayKey();
  for (const [k, rec] of safeRecordEntries(raw)) {
    if (!rec || typeof rec !== 'object') continue;
    const box = Math.max(1, Math.min(5, Math.round(Number(rec.box) || 1)));
    const attempts = Math.max(0, Math.round(Number(rec.attempts) || 0));
    const misses = Math.max(0, Math.min(attempts || Number.MAX_SAFE_INTEGER, Math.round(Number(rec.misses) || 0)));
    const lastSeenDay = isValidDateKey(rec.lastSeenDay) ? rec.lastSeenDay : today;
    const dueDay = isValidDateKey(rec.dueDay)
      ? rec.dueDay
      : addDaysToKey(lastSeenDay, WORD_INTERVAL_DAYS[box] || 7);
    const lastSeenAt = Math.max(0, Math.round(Number(rec.lastSeenAt) || 0));
    out[k] = { box, attempts, misses, dueDay, lastSeenDay, lastSeenAt };
  }
  return out;
}

function sanitizeRootHistory(raw) {
  const out = {};
  for (const [k, rec] of safeRecordEntries(raw)) {
    if (!rec || typeof rec !== 'object') continue;
    const key = String(k).trim().toLowerCase().slice(0, 24);
    if (!key || FORBIDDEN_KEYS.has(key)) continue;
    const lastPracticedDay = isValidDateKey(rec.lastPracticedDay) ? rec.lastPracticedDay : null;
    if (!lastPracticedDay) continue;
    const lastTransferredDay = isValidDateKey(rec.lastTransferredDay) ? rec.lastTransferredDay : null;
    const count = Math.max(1, Math.round(Number(rec.count) || 1));
    out[key] = { lastPracticedDay, count, lastTransferredDay };
  }
  return out;
}

function sanitizeDailyProgress(raw) {
  const out = {};
  for (const [dayKey, dp] of safeRecordEntries(raw)) {
    if (!isValidDateKey(dayKey) || !dp || typeof dp !== 'object') continue;
    const doneGameIds = Array.isArray(dp.doneGameIds)
      ? Array.from(new Set(dp.doneGameIds.filter((id) => typeof id === 'string' && id.trim())))
      : [];
    const bonusDoneIds = Array.isArray(dp.bonusDoneIds)
      ? Array.from(new Set(dp.bonusDoneIds.filter((id) => typeof id === 'string' && id.trim())))
      : [];
    const mixIds = Array.isArray(dp.mixIds)
      ? dp.mixIds.filter((id) => typeof id === 'string' && id.trim()).slice(0, 6)
      : undefined;
    const rec = {
      doneGameIds,
      completed: Boolean(dp.completed),
    };
    if (mixIds && mixIds.length > 0) rec.mixIds = mixIds;
    if (bonusDoneIds.length > 0) rec.bonusDoneIds = bonusDoneIds;
    out[dayKey] = rec;
  }
  return out;
}

function sanitizeGameStats(raw) {
  const out = {};
  for (const [gid, st] of safeRecordEntries(raw)) {
    if (!st || typeof st !== 'object') continue;
    const plays = Math.max(0, Math.round(Number(st.plays) || 0));
    const bestScore = Math.max(0, Math.round(Number(st.bestScore) || 0));
    const totalAttempts = Math.max(0, Math.round(Number(st.totalAttempts) || 0));
    const totalCorrect = Math.max(0, Math.min(totalAttempts || Number.MAX_SAFE_INTEGER, Math.round(Number(st.totalCorrect) || 0)));
    const lastNote = typeof st.lastNote === 'string' ? st.lastNote.slice(0, 140) : '';
    out[gid] = { plays, bestScore, totalCorrect, totalAttempts, lastNote };
  }
  return out;
}

function sanitizeGameMastery(raw) {
  const out = {};
  for (const [gid, gm] of safeRecordEntries(raw)) {
    if (!gm || typeof gm !== 'object') continue;
    const cleanPlays = Math.max(0, Math.round(Number(gm.cleanPlays) || 0));
    const rawStage = Math.max(1, Math.min(3, Math.round(Number(gm.stage) || 1)));
    const derivedStage = cleanPlays >= 6 ? 3 : cleanPlays >= 3 ? 2 : 1;
    const recentAccuracies = Array.isArray(gm.recentAccuracies)
      ? gm.recentAccuracies
          .map((n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0))))
          .slice(-6)
      : [];
    out[gid] = {
      stage: Math.max(rawStage, derivedStage),
      cleanPlays,
      recentAccuracies,
    };
  }
  return out;
}

function sanitizeGameSkills(raw, fallbackTier) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const today = getTodayKey();
  for (const [gid, sk] of safeRecordEntries(raw)) {
    if (!sk || typeof sk !== 'object') continue;
    const numRating = Number(sk.rating);
    const rating = Number.isFinite(numRating)
      ? Math.max(1.0, Math.min(4.95, Number(numRating.toFixed(2))))
      : Number((fallbackTier + 0.22).toFixed(2));
    const numSeed = Number(sk.seedRating);
    const seedRating = Number.isFinite(numSeed)
      ? Math.max(1.0, Math.min(4.95, Number(numSeed.toFixed(2))))
      : rating;
    const recentQualities = Array.isArray(sk.recentQualities)
      ? sk.recentQualities
          .map((q) => Number(q))
          .filter((q) => Number.isFinite(q))
          .map((q) => Math.max(0, Math.min(1, Number(q.toFixed(2)))))
          .slice(-8)
      : [];
    const subtypeMastery = {};
    for (const [subKey, sub] of safeRecordEntries(sk.subtypeMastery)) {
      if (!sub || typeof sub !== 'object') continue;
      const box = Math.max(1, Math.min(5, Math.round(Number(sub.box) || 1)));
      const attempts = Math.max(0, Math.round(Number(sub.attempts) || 0));
      const misses = Math.max(0, Math.min(attempts || Number.MAX_SAFE_INTEGER, Math.round(Number(sub.misses) || 0)));
      const lastSeenDay = isValidDateKey(sub.lastSeenDay) ? sub.lastSeenDay : today;
      const dueDay = isValidDateKey(sub.dueDay) ? sub.dueDay : addDaysToKey(lastSeenDay, 7);
      subtypeMastery[String(subKey).slice(0, 36)] = { box, attempts, misses, dueDay, lastSeenDay };
    }
    const cleanRec = {
      rating,
      seedRating,
      recentQualities,
      streakClean: Math.max(0, Math.round(Number(sk.streakClean) || 0)),
      streakMiss: Math.max(0, Math.round(Number(sk.streakMiss) || 0)),
      highEdgeStreak: Math.max(0, Math.round(Number(sk.highEdgeStreak) || 0)),
      lowEdgeStreak: Math.max(0, Math.round(Number(sk.lowEdgeStreak) || 0)),
      isRescue: Boolean(sk.isRescue),
      roundsLogged: Math.max(0, Math.round(Number(sk.roundsLogged) || 0)),
      lastPlayedDay: isValidDateKey(sk.lastPlayedDay) ? sk.lastPlayedDay : null,
      subtypeMastery,
      updatedAt: Math.max(0, Math.round(Number(sk.updatedAt) || 0)),
    };
    if (Number(sk.manualOverrideAt) > 0) {
      cleanRec.manualOverrideAt = Math.round(Number(sk.manualOverrideAt));
    }
    out[gid] = cleanRec;
  }
  return out;
}

function sanitizeRecentPuzzles(raw) {
  const out = {};
  for (const [scopeKey, list] of safeRecordEntries(raw)) {
    if (!Array.isArray(list)) continue;
    const clean = [];
    for (const sig of list) {
      if (typeof sig === 'string' && sig.length > 0 && sig.length <= 64) {
        const idx = clean.indexOf(sig);
        if (idx !== -1) clean.splice(idx, 1);
        clean.push(sig);
      }
    }
    if (clean.length > 0) out[scopeKey] = clean.slice(-30);
  }
  return out;
}

function sanitizeRoundHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const today = getTodayKey();
  const out = [];
  for (const row of raw.slice(-300)) {
    if (!row || typeof row !== 'object' || typeof row.g !== 'string') continue;
    out.push({
      g: row.g.slice(0, 32),
      t: Math.max(1, Math.min(4, Math.round(Number(row.t) || 1))),
      s: String(row.s || 'default').slice(0, 32),
      ok: Boolean(row.ok),
      ms: Math.max(0, Math.min(300000, Math.round(Number(row.ms) || 0))),
      tip: Boolean(row.tip),
      d: isValidDateKey(row.d) ? row.d : today,
    });
  }
  return out;
}

export function hydrateProfile(p) {
  if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id.trim()) return null;
  const id = p.id.trim().slice(0, 64);
  if (FORBIDDEN_KEYS.has(id)) return null;
  const tier = Math.max(1, Math.min(4, Math.round(Number(p.tier) || 1)));
  const rawAvatar = typeof p.avatar === 'string' ? p.avatar.trim() : '';
  const avatar = VALID_AVATAR_KEYS.has(rawAvatar) ? rawAvatar : 'fox';
  const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : 'Explorer';
  const completedDates = Array.isArray(p.completedDates)
    ? Array.from(new Set(p.completedDates.filter(isValidDateKey))).sort()
    : [];
  const unlockedBadges = Array.isArray(p.unlockedBadges)
    ? Array.from(new Set(p.unlockedBadges.filter((b) => typeof b === 'string' && b.trim()).map((b) => b.trim().slice(0, 40))))
    : [];
  const pillarTiers = {};
  for (const [pil, t] of safeRecordEntries(p.pillarTiers)) {
    const num = Math.round(Number(t));
    if (num >= 1 && num <= 4) pillarTiers[pil] = num;
  }

  return {
    id,
    name,
    avatar,
    tier,
    pillarTiers,
    readAloud: typeof p.readAloud === 'boolean' ? p.readAloud : tier === 1,
    calmMode: typeof p.calmMode === 'boolean' ? p.calmMode : tier === 1,
    labMode: typeof p.labMode === 'boolean' ? p.labMode : tier === 4,
    completedDates,
    dailyProgress: sanitizeDailyProgress(p.dailyProgress),
    gameStats: sanitizeGameStats(p.gameStats),
    gameMastery: sanitizeGameMastery(p.gameMastery),
    gameSkills: sanitizeGameSkills(p.gameSkills, tier),
    factHistory: migrateFactHistory(p.factHistory),
    wordHistory: sanitizeWordHistory(p.wordHistory),
    rootHistory: sanitizeRootHistory(p.rootHistory),
    recentPuzzles: sanitizeRecentPuzzles(p.recentPuzzles),
    roundHistory: sanitizeRoundHistory(p.roundHistory),
    unlockedBadges,
    settingsUpdatedAt: Math.max(0, Math.round(Number(p.settingsUpdatedAt) || 0)),
    updatedAt: Math.max(0, Math.round(Number(p.updatedAt) || 0)),
  };
}

export function hydrateState(parsed) {
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
    return null;
  }
  const seenIds = new Set();
  const profiles = [];
  for (const raw of parsed.profiles) {
    const clean = hydrateProfile(raw);
    if (clean && !seenIds.has(clean.id)) {
      seenIds.add(clean.id);
      profiles.push(clean);
    }
  }
  if (profiles.length === 0) return null;

  const activeProfileId = profiles.some((p) => p.id === parsed.activeProfileId)
    ? parsed.activeProfileId
    : profiles[0].id;

  return {
    version: 2,
    activeProfileId,
    soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    theme: isValidThemeId(parsed.theme) ? parsed.theme : DEFAULT_THEME_ID,
    profiles,
  };
}

export function loadState() {
  const storage = getSafeStorage();
  if (!storage) return defaultState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return hydrateState(parsed) || defaultState();
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors gracefully
  }
}

export function getActiveProfile(state) {
  return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
}

export function getEffectiveTier(profile, pillarId) {
  const override = profile.pillarTiers && profile.pillarTiers[pillarId];
  return Number(override || profile.tier || 1);
}

export function addProfile(state, { name, avatar = 'dino', tier = 1 }) {
  const now = Date.now();
  const id = `kid-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const profile = createProfile({
    id,
    name: name.trim() || 'New Explorer',
    avatar,
    tier: Number(tier) || 1,
    readAloud: Number(tier) === 1,
    calmMode: Number(tier) === 1,
    labMode: Number(tier) === 4,
    settingsUpdatedAt: now,
    updatedAt: now,
  });
  state.profiles.push(profile);
  state.activeProfileId = profile.id;
  saveState(state);
  return profile;
}

export function deleteProfile(state, profileId) {
  if (state.profiles.length <= 1) return false;
  state.profiles = state.profiles.filter((p) => p.id !== profileId);
  if (state.activeProfileId === profileId) {
    state.activeProfileId = state.profiles[0].id;
  }
  saveState(state);
  return true;
}

const GAME_TO_BADGE = {
  'cube-architect': 'spatial-builder',
  'shape-shifter': 'spatial-builder',
  'shape-composer': 'spatial-builder',
  'track-beam-lab': 'spatial-builder',
  'number-line': 'number-navigator',
  'fact-studio': 'number-navigator',
  'target-forge': 'number-navigator',
  'cage-math': 'number-navigator',
  'balance-lab': 'logic-detective',
  'clue-grid': 'logic-detective',
  'traffic-jam': 'logic-detective',
  'code-cracker': 'logic-detective',
  'word-builder': 'word-wizard',
  'word-connections': 'word-wizard',
  'story-detective': 'word-wizard',
  'word-groups': 'word-wizard',
};

const SHELF_THRESHOLDS = [1, 2, 4, 6, 9, 12, 16, 20, 25, 32, 40, 50];
const BONUS_AVATAR_THRESHOLDS = [
  { key: 'narwhal', stars: 3 },
  { key: 'sloth', stars: 7 },
  { key: 'wolf', stars: 14 },
  { key: 'dragon', stars: 25 },
];

export function evaluateThresholdBadges(profile) {
  if (!profile) return [];
  if (!Array.isArray(profile.unlockedBadges)) profile.unlockedBadges = [];
  const granted = [];
  const grant = (badgeId) => {
    if (badgeId && !profile.unlockedBadges.includes(badgeId)) {
      profile.unlockedBadges.push(badgeId);
      granted.push(badgeId);
    }
  };

  const totalStars = Array.isArray(profile.completedDates) ? profile.completedDates.length : 0;
  if (totalStars >= 1) grant('daily-star');
  if (totalStars >= 5) grant('five-stars');
  if (totalStars >= 15) grant('fifteen-stars');
  if (totalStars >= 30) grant('thirty-stars');

  const playedGames = Object.values(profile.gameStats || {}).filter((st) => (st?.plays || 0) > 0).length;
  const statKeyCount = Math.max(playedGames, Object.keys(profile.gameStats || {}).length);
  if (statKeyCount >= 4) grant('all-rounder');
  if (statKeyCount >= 8) grant('grand-explorer');

  const masteredWords = Object.values(profile.wordHistory || {}).filter((r) => r && r.box >= 3).length;
  if (masteredWords >= 15) grant('word-collector');
  if (masteredWords >= 45) grant('word-scholar');

  const smoothFacts = Object.values(profile.factHistory || {}).filter((r) => r && r.box >= 3).length;
  if (smoothFacts >= 20) grant('fact-smooth');

  const maxStage = Math.max(1, ...Object.values(profile.gameMastery || {}).map((m) => (m && m.stage) || 1));
  if (maxStage >= 2) grant('stage-2-unlock');
  if (maxStage >= 3) grant('stage-3-master');

  return granted;
}

export function recordGameResult(state, profileId, {
  gameId,
  correct,
  attempts,
  masteryNote,
  isDailyMix = false,
  isBonusMix = false,
  dailyGameIds = [],
  effortVerified = true,
  todayKey = getTodayKey(),
}) {
  const profile = state.profiles.find((p) => p.id === profileId);
  if (!profile) {
    return {
      completedDailyNow: false,
      newBadges: [],
      isNewPersonalBest: false,
      stageUp: null,
      unlockedShelfCount: 0,
      newAvatarKey: null,
    };
  }

  const prevStars = profile.completedDates.length;
  const prev = profile.gameStats[gameId] || {
    plays: 0,
    bestScore: 0,
    totalCorrect: 0,
    totalAttempts: 0,
    lastNote: '',
  };
  const isNewPersonalBest = effortVerified && prev.plays > 0 && correct > prev.bestScore;
  profile.gameStats[gameId] = {
    plays: prev.plays + 1,
    bestScore: effortVerified ? Math.max(prev.bestScore, correct) : prev.bestScore,
    totalCorrect: prev.totalCorrect + correct,
    totalAttempts: prev.totalAttempts + attempts,
    lastNote: masteryNote || prev.lastNote,
  };

  if (profile.gameSkills && profile.gameSkills[gameId]) {
    profile.gameSkills[gameId].lastPlayedDay = todayKey;
    profile.gameSkills[gameId].updatedAt = Date.now();
  }

  // Update within-tier 3-stage Mastery progression
  const isFactSprint = gameId === 'fact-studio';
  const sessionAcc = attempts > 0 ? Math.min(1, correct / attempts) : 0;
  const isCleanSession = effortVerified && (isFactSprint ? correct >= 8 || sessionAcc >= 0.8 : sessionAcc >= 0.8);

  if (!profile.gameMastery) profile.gameMastery = {};
  const gm = profile.gameMastery[gameId] || { stage: 1, cleanPlays: 0, recentAccuracies: [] };
  const prevStage = gm.stage || 1;
  if (isCleanSession) gm.cleanPlays = (gm.cleanPlays || 0) + 1;
  gm.recentAccuracies = [...(gm.recentAccuracies || []), Math.round(sessionAcc * 100)].slice(-6);
  const nextStage = gm.cleanPlays >= 6 ? 3 : gm.cleanPlays >= 3 ? 2 : 1;
  gm.stage = Math.max(prevStage, nextStage);
  profile.gameMastery[gameId] = gm;
  const stageUp = gm.stage > prevStage ? { from: prevStage, to: gm.stage } : null;

  let completedDailyNow = false;
  if (isDailyMix && effortVerified) {
    const dp = profile.dailyProgress[todayKey] || { doneGameIds: [], completed: false };
    if (!dp.doneGameIds.includes(gameId)) {
      dp.doneGameIds.push(gameId);
    }
    const allDone =
      dailyGameIds.length > 0 && dailyGameIds.every((id) => dp.doneGameIds.includes(id));
    if (allDone && !dp.completed) {
      dp.completed = true;
      completedDailyNow = true;
      if (!profile.completedDates.includes(todayKey)) {
        profile.completedDates.push(todayKey);
      }
    }
    profile.dailyProgress[todayKey] = dp;
  } else if (isBonusMix && effortVerified) {
    const dp = profile.dailyProgress[todayKey] || { doneGameIds: [], completed: false };
    if (!Array.isArray(dp.bonusDoneIds)) dp.bonusDoneIds = [];
    if (!dp.bonusDoneIds.includes(gameId)) dp.bonusDoneIds.push(gameId);
    profile.dailyProgress[todayKey] = dp;
  }

  const totalStars = profile.completedDates.length;
  const newlyUnlockedShelfThreshold =
    completedDailyNow && totalStars > prevStars && SHELF_THRESHOLDS.includes(totalStars)
      ? totalStars
      : 0;
  const newAvatarObj =
    completedDailyNow && totalStars > prevStars
      ? BONUS_AVATAR_THRESHOLDS.find((a) => a.stars === totalStars) || null
      : null;

  // Evaluate 16 competence-based Mastery Milestones (never granted for button-mashing 0/5!)
  if (!Array.isArray(profile.unlockedBadges)) profile.unlockedBadges = [];
  const newBadges = [];
  const grant = (badgeId) => {
    if (badgeId && !profile.unlockedBadges.includes(badgeId)) {
      profile.unlockedBadges.push(badgeId);
      newBadges.push(badgeId);
    }
  };

  if (isCleanSession) grant(GAME_TO_BADGE[gameId]);
  if (!isFactSprint && attempts >= 4 && correct === attempts) grant('perfect-round');
  newBadges.push(...evaluateThresholdBadges(profile));

  profile.updatedAt = Date.now();
  saveState(state);
  return {
    completedDailyNow,
    newBadges,
    isNewPersonalBest,
    stageUp,
    unlockedShelfCount: newlyUnlockedShelfThreshold,
    newAvatarKey: newAvatarObj ? newAvatarObj.key : null,
  };
}

/**
 * Recommends gentle tier promotions in Parent Corner when a child consistently
 * shows strong mastery in a pillar (>= 4 plays with >= 88% avg accuracy, or Stage 3 reached).
 */
export function getTierUpRecommendations(profile, pillars, games) {
  const recs = [];
  for (const pil of pillars) {
    const curTier = getEffectiveTier(profile, pil.id);
    if (curTier >= 4) continue;
    const pilGames = games.filter((g) => g.meta.pillar === pil.id);
    let totalPlays = 0;
    let accSum = 0;
    let accCount = 0;
    let hitStage3 = false;

    for (const g of pilGames) {
      const st = profile.gameStats && profile.gameStats[g.meta.id];
      const gm = profile.gameMastery && profile.gameMastery[g.meta.id];
      if (st) totalPlays += st.plays || 0;
      if (gm && gm.stage >= 3) hitStage3 = true;
      if (gm && Array.isArray(gm.recentAccuracies)) {
        for (const a of gm.recentAccuracies) {
          accSum += a;
          accCount += 1;
        }
      }
    }

    const avgAcc = accCount > 0 ? Math.round(accSum / accCount) : 0;
    if ((accCount >= 4 && avgAcc >= 88) || hitStage3) {
      recs.push({
        pillarId: pil.id,
        pillarName: pil.name,
        currentTier: curTier,
        nextTier: curTier + 1,
        avgAcc,
        totalPlays: accCount || totalPlays,
      });
    }
  }
  return recs;
}

/**
 * Spaced-retrieval fact scheduler (Leitner + multi-day dueDay + IES Rec. 6 untimed accuracy gate).
 * - Box 1: Missed fact (due +1d; needs untimed accuracy to re-verify + 2 smooth recalls to graduate).
 * - Box 2: Hesitant (>3200ms) or 1 smooth recall after a miss (due +2d).
 * - Box 3–5: Smooth & automatic (due +7d -> +14d -> +30d for real multi-week retention!).
 */
export function recordFactAttempt(
  profile,
  factKey,
  isCorrect,
  elapsedMs,
  todayKey = getTodayKey(),
  { isUntimed = false } = {}
) {
  if (!profile.factHistory) profile.factHistory = {};
  const existing = profile.factHistory[factKey];
  const isFast = elapsedMs <= 3200;
  const now = Date.now();

  if (!existing) {
    const box = !isCorrect ? 1 : isFast ? 3 : 2;
    profile.factHistory[factKey] = {
      box,
      attempts: 1,
      misses: isCorrect ? 0 : 1,
      lastMs: Math.round(elapsedMs),
      avgMs: Math.round(elapsedMs),
      verifiedUntimed: Boolean(isCorrect && (isUntimed || isFast)),
      dueDay: addDaysToKey(todayKey, FACT_INTERVAL_DAYS[box] || 7),
      lastSeenDay: todayKey,
      lastSeenAt: now,
    };
    profile.updatedAt = now;
    return;
  }

  const rec = { ...existing };
  rec.attempts += 1;
  rec.lastMs = Math.round(elapsedMs);
  rec.avgMs = Math.round((rec.avgMs * (rec.attempts - 1) + elapsedMs) / rec.attempts);
  rec.lastSeenDay = todayKey;
  rec.lastSeenAt = now;

  if (!isCorrect) {
    rec.misses += 1;
    rec.box = 1;
    rec.verifiedUntimed = false;
  } else {
    if (isUntimed || isFast) rec.verifiedUntimed = true;
    if (!isFast) {
      // Accurate but hesitant — hold at box 2 (or box 1 if still recovering from a miss)
      rec.box = Math.min(Math.max(1, rec.box), 2);
    } else {
      // Accurate and smooth — climb 1 -> 2 -> 3 (graduated) -> 4 -> 5
      rec.box = Math.min(5, (rec.box || 1) + 1);
    }
  }
  rec.dueDay = addDaysToKey(todayKey, FACT_INTERVAL_DAYS[rec.box] || 7);

  profile.factHistory[factKey] = rec;
  profile.updatedAt = now;
}

export function getTrickyFacts(profile, limit = 8) {
  const entries = Object.entries(profile.factHistory || {});
  return entries
    .filter(([, rec]) => {
      if (rec.box <= 1) return true;
      if (rec.box === 2) {
        // Auto-heal legacy records where a 1-attempt fast accurate fact landed at box 2
        if (rec.misses === 0 && rec.lastMs <= 3200 && rec.attempts <= 1) return false;
        return true;
      }
      return false;
    })
    .sort((a, b) => {
      if (a[1].box !== b[1].box) return a[1].box - b[1].box;
      return b[1].lastMs - a[1].lastMs;
    })
    .slice(0, limit)
    .map(([key, rec]) => ({ key, ...rec }));
}

export function getDueFacts(profile, todayKey = getTodayKey(), limit = 10) {
  const entries = Object.entries(profile?.factHistory || {});
  return entries
    .filter(([, rec]) => rec && (rec.dueDay ? rec.dueDay <= todayKey : rec.box <= 2))
    .sort((a, b) => {
      if (a[1].box !== b[1].box) return a[1].box - b[1].box;
      return String(a[1].dueDay || '').localeCompare(String(b[1].dueDay || ''));
    })
    .slice(0, limit)
    .map(([key, rec]) => ({ key, ...rec }));
}

export function getVerifiedFactKeys(profile) {
  const verified = new Set();
  for (const [key, rec] of Object.entries(profile?.factHistory || {})) {
    if (!rec) continue;
    if (rec.verifiedUntimed === true || (rec.box >= 3 && (rec.misses || 0) === 0)) {
      verified.add(key);
    }
  }
  return verified;
}

export function addDaysToKey(dateKey, deltaDays) {
  const safeKey = typeof dateKey === 'string' && dateKey.includes('-') ? dateKey : getTodayKey();
  const [y, m, d] = safeKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function daysBetweenKeys(fromKey, toKey) {
  if (typeof fromKey !== 'string' || typeof toKey !== 'string') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromKey) || !/^\d{4}-\d{2}-\d{2}$/.test(toKey)) return null;
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86400000);
}

/**
 * Cross-game root transfer tracker (Word Builder -> Story Detective 7–14 days later).
 * Stamps when a child practices an affix/root family so unseen contextual mysteries
 * can naturally resurface that morphology after a true multi-day delay.
 */
export function recordPracticedRoot(profile, rootFamily, todayKey = getTodayKey()) {
  if (!profile || !rootFamily) return;
  const key = String(rootFamily).trim().toLowerCase();
  if (!key) return;
  if (!profile.rootHistory || typeof profile.rootHistory !== 'object') {
    profile.rootHistory = {};
  }
  const prev = profile.rootHistory[key];
  profile.rootHistory[key] = {
    lastPracticedDay: todayKey,
    count: (prev && Number(prev.count) ? Number(prev.count) : 0) + 1,
    lastTransferredDay: (prev && prev.lastTransferredDay) || null,
  };
  profile.updatedAt = Date.now();
}

export function getDueTransferRoots(profile, todayKey = getTodayKey(), minDays = 7, maxDays = 14) {
  const hist = (profile && profile.rootHistory) || {};
  const due = [];
  for (const [root, rec] of Object.entries(hist)) {
    if (!rec || !rec.lastPracticedDay) continue;
    const daysAgo = daysBetweenKeys(rec.lastPracticedDay, todayKey);
    if (daysAgo === null || daysAgo < minDays || daysAgo > maxDays) continue;
    // Skip if already checked via cross-game transfer since this practice (or within minDays)
    if (rec.lastTransferredDay) {
      if (rec.lastTransferredDay >= rec.lastPracticedDay) continue;
      const sinceTransfer = daysBetweenKeys(rec.lastTransferredDay, todayKey);
      if (sinceTransfer !== null && sinceTransfer < minDays) continue;
    }
    due.push({
      root,
      daysAgo,
      lastPracticedDay: rec.lastPracticedDay,
      count: rec.count || 1,
    });
  }
  return due.sort((a, b) => b.daysAgo - a.daysAgo || b.count - a.count || a.root.localeCompare(b.root));
}

export function markRootTransferred(profile, rootFamily, todayKey = getTodayKey()) {
  if (!profile || !rootFamily) return;
  const key = String(rootFamily).trim().toLowerCase();
  if (!key) return;
  if (!profile.rootHistory || typeof profile.rootHistory !== 'object') {
    profile.rootHistory = {};
  }
  const prev = profile.rootHistory[key] || { lastPracticedDay: todayKey, count: 1 };
  profile.rootHistory[key] = {
    ...prev,
    lastTransferredDay: todayKey,
  };
  profile.updatedAt = Date.now();
}

/**
 * Spaced-retrieval mastery scheduler for WordCraft & Story items (2-recall mastery rule).
 * - First clean MCQ recall -> Box 2 (due +3d; prevents 25% lucky guess from counting as mastered!)
 * - First clean CONSTRUCTED recall (tile building / transfer) -> Box 3 (due +7d, Mastered!)
 * - Missed -> Box 1 (due +1d; resurfaces tomorrow)
 * - Climbs Box 1 (+1d) -> Box 2 (+3d) -> Box 3 (+7d) -> Box 4 (+14d) -> Box 5 (+30d)
 */
export function recordWordAttempt(
  profile,
  wordKey,
  isCleanCorrect,
  todayKeyOrOpts = getTodayKey(),
  maybeOpts = {}
) {
  if (!profile || !wordKey) return;
  let todayKey = getTodayKey();
  let opts = maybeOpts || {};
  if (typeof todayKeyOrOpts === 'string' && todayKeyOrOpts.includes('-')) {
    todayKey = todayKeyOrOpts;
  } else if (todayKeyOrOpts && typeof todayKeyOrOpts === 'object') {
    opts = todayKeyOrOpts;
  }
  const constructed = Boolean(opts.constructed);

  if (!profile.wordHistory) profile.wordHistory = {};
  const existing = profile.wordHistory[wordKey];
  const now = Date.now();

  let nextBox;
  let attempts;
  let misses;
  if (!existing) {
    nextBox = !isCleanCorrect ? 1 : constructed ? 3 : 2;
    attempts = 1;
    misses = isCleanCorrect ? 0 : 1;
  } else {
    attempts = (existing.attempts || 0) + 1;
    misses = (existing.misses || 0) + (isCleanCorrect ? 0 : 1);
    nextBox = isCleanCorrect ? Math.min(5, (existing.box || 1) + 1) : 1;
  }

  profile.wordHistory[wordKey] = {
    box: nextBox,
    attempts,
    misses,
    dueDay: addDaysToKey(todayKey, WORD_INTERVAL_DAYS[nextBox] || 7),
    lastSeenDay: todayKey,
    lastSeenAt: now,
  };
  profile.updatedAt = now;

  if (opts.rootFamily) {
    recordPracticedRoot(profile, opts.rootFamily, todayKey);
  }
}

/**
 * Selects `count` unique items prioritizing:
 * 1. Up to 2 overdue review items (missed/dueDay <= todayKey, not seen in this exact turn)
 * 2. Brand-new unseen items (shuffled)
 * 3. Remaining due / oldest-seen items so back-to-back replays never repeat recent cards
 */
export function selectSpacedWords(
  bank,
  profile,
  count,
  keyFn,
  todayKey = getTodayKey(),
  recentSigs = null
) {
  const history = (profile && profile.wordHistory) || {};
  const recentArr = Array.isArray(recentSigs) ? recentSigs : [];
  const recentRankMap = new Map();
  for (let i = 0; i < recentArr.length; i++) {
    recentRankMap.set(recentArr[i], i);
  }
  const getRecencyRank = (item, key) => {
    if (recentRankMap.has(key)) return recentRankMap.get(key);
    if (item && item.id && recentRankMap.has(item.id)) return recentRankMap.get(item.id);
    return -1;
  };
  const shuffleLocal = (arr) => {
    const c = [...arr];
    for (let i = c.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [c[i], c[j]] = [c[j], c[i]];
    }
    return c;
  };

  const overdueMissed = [];
  const unseenFresh = [];
  const unseenRecent = [];
  const dueReview = [];
  const futureMastered = [];

  for (const item of bank) {
    const k = keyFn(item);
    const rec = history[k];
    const rRank = getRecencyRank(item, k);
    if (!rec) {
      if (rRank === -1) unseenFresh.push(item);
      else unseenRecent.push({ item, rRank });
    } else if (rec.box <= 1 && rec.dueDay <= todayKey) {
      overdueMissed.push({ item, rec, rRank });
    } else if (rec.dueDay <= todayKey) {
      dueReview.push({ item, rec, rRank });
    } else {
      futureMastered.push({ item, rec, rRank });
    }
  }

  // Within each bucket, prefer items not recently dealt (rRank === -1) and oldest seen first
  const byOldest = (a, b) => {
    const aRecent = a.rRank !== -1 ? 1 : 0;
    const bRecent = b.rRank !== -1 ? 1 : 0;
    if (aRecent !== bRecent) return aRecent - bRecent;
    if (a.rRank !== b.rRank) return a.rRank - b.rRank;
    return (a.rec.lastSeenAt || 0) - (b.rec.lastSeenAt || 0);
  };
  overdueMissed.sort(byOldest);
  dueReview.sort(byOldest);
  futureMastered.sort(byOldest);
  unseenRecent.sort((a, b) => a.rRank - b.rRank);

  const picked = [];
  const used = new Set();
  const addItem = (it) => {
    const k = keyFn(it);
    if (!used.has(k) && picked.length < count) {
      used.add(k);
      picked.push(it);
    }
  };

  // Up to 2 missed/due items first for true spaced retrieval
  overdueMissed.slice(0, 2).forEach((x) => addItem(x.item));
  // Fill mostly with brand-new unseen items not dealt in recent/abandoned sessions
  shuffleLocal(unseenFresh).forEach(addItem);
  // Then other due items
  dueReview.forEach((x) => addItem(x.item));
  // Then unseen items from older abandoned sessions (oldest first)
  unseenRecent.forEach((x) => addItem(x.item));
  // Then any remaining missed items
  overdueMissed.slice(2).forEach((x) => addItem(x.item));
  // Finally oldest mastered items (least recently seen first)
  futureMastered.forEach((x) => addItem(x.item));

  return shuffleLocal(picked);
}

// Persistent cross-reload rolling freshness cache per profile + game:tier scope
const anonRecentMap = new Map();

export function getRecentPuzzleSigs(profile, scopeKey) {
  if (profile) {
    if (!profile.recentPuzzles) profile.recentPuzzles = {};
    if (!Array.isArray(profile.recentPuzzles[scopeKey])) {
      profile.recentPuzzles[scopeKey] = [];
    }
    return profile.recentPuzzles[scopeKey];
  }
  if (!anonRecentMap.has(scopeKey)) anonRecentMap.set(scopeKey, []);
  return anonRecentMap.get(scopeKey);
}

export function recordRecentPuzzleSigs(profile, scopeKey, sigs, maxLen = 30) {
  const list = getRecentPuzzleSigs(profile, scopeKey);
  const cap = Math.min(30, Math.max(1, Number(maxLen) || 30));
  for (const s of sigs) {
    if (typeof s !== 'string' || !s) continue;
    const trimmed = s.length <= 64 ? s : s.slice(0, 64);
    const idx = list.indexOf(trimmed);
    if (idx !== -1) list.splice(idx, 1);
    list.push(trimmed);
  }
  if (list.length > cap) {
    list.splice(0, list.length - cap);
  }
}

/**
 * Returns -1 when `sig` is completely fresh (not in `recentList`),
 * otherwise its LRU rank (0 = oldest / least recently seen, higher = more recent).
 */
export function getRecentRecencyRank(recentList, sig) {
  if (!Array.isArray(recentList) || !sig) return -1;
  return recentList.indexOf(sig);
}

/**
 * Selects up to `count` distinct items from `pool`, strictly avoiding `excludeSigs`,
 * prioritizing items absent from `recentList` (shuffled), and when a small pool is
 * saturated, falling back to the LEAST-recently-seen items (never immediately repeating
 * the previous session).
 */
export function pickFreshFromPool(pool, sigFn, recentList = [], excludeSigs = new Set(), count = 1) {
  const rankMap = new Map();
  if (Array.isArray(recentList)) {
    for (let i = 0; i < recentList.length; i++) {
      rankMap.set(recentList[i], i);
    }
  }
  const unseen = [];
  const seen = [];
  const seenLocal = new Set();
  for (const item of pool) {
    const sig = sigFn(item);
    if (!sig || excludeSigs.has(sig) || seenLocal.has(sig)) continue;
    seenLocal.add(sig);
    const rank = rankMap.has(sig) ? rankMap.get(sig) : -1;
    if (rank === -1) unseen.push(item);
    else seen.push({ item, rank });
  }
  // Fisher-Yates shuffle unseen
  for (let i = unseen.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
  }
  // Sort seen strictly oldest-first (lowest index in recentList first)
  seen.sort((a, b) => a.rank - b.rank);

  const out = unseen.slice(0, count);
  if (out.length < count) {
    for (const entry of seen) {
      out.push(entry.item);
      if (out.length >= count) break;
    }
  }
  return out;
}

/**
 * Deterministic compact signature hash (<= 32 chars) so large puzzle states
 * (e.g. 5x5 Cage Math boards or 20-cell Shape Composer silhouettes) always stay
 * well under the 64-char storage cap and survive page reloads intact.
 */
export function compactHashSig(prefix, raw) {
  const str = String(raw);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(36);
  const p2 = (h2 >>> 0).toString(36);
  return `${prefix}:${p1}${p2}`.slice(0, 64);
}

export function getGameStage(profile, gameId) {
  const m = profile && profile.gameMastery && profile.gameMastery[gameId];
  return Math.max(1, Math.min(3, Number((m && m.stage) || 1)));
}

/**
 * Local-only per-round difficulty & friction telemetry (never leaves device; included in Backup JSON).
 */
export function recordRoundTelemetry(
  state,
  profileId,
  { gameId, tier, subtype = 'default', firstTry = true, timeMs = 0, usedTip = false, todayKey = getTodayKey() }
) {
  const profile = state && state.profiles && state.profiles.find((p) => p.id === profileId);
  if (!profile) return;
  if (!Array.isArray(profile.roundHistory)) profile.roundHistory = [];
  profile.roundHistory.push({
    g: String(gameId),
    t: Math.max(1, Math.min(4, Number(tier) || 1)),
    s: String(subtype || 'default').slice(0, 32),
    ok: Boolean(firstTry),
    ms: Math.max(0, Math.min(300000, Math.round(Number(timeMs) || 0))),
    tip: Boolean(usedTip),
    d: todayKey,
  });
  if (profile.roundHistory.length > 300) {
    profile.roundHistory.splice(0, profile.roundHistory.length - 300);
  }
  saveState(state);
}

export function clearRoundTelemetry(state, profileId) {
  const profile = state && state.profiles && state.profiles.find((p) => p.id === profileId);
  if (!profile) return;
  profile.roundHistory = [];
  saveState(state);
}

export function getDifficultyInsights(profile, games) {
  const hist = (profile && Array.isArray(profile.roundHistory) && profile.roundHistory) || [];
  if (hist.length === 0) return [];
  const byKey = new Map();
  for (const row of hist) {
    const key = `${row.g}|${row.t}`;
    if (!byKey.has(key)) {
      byKey.set(key, { gameId: row.g, tier: row.t, times: [], okCount: 0, tipCount: 0, total: 0 });
    }
    const agg = byKey.get(key);
    agg.total += 1;
    if (row.ok) agg.okCount += 1;
    if (row.tip) agg.tipCount += 1;
    if (row.ms > 0) agg.times.push(row.ms);
  }

  const results = [];
  for (const agg of byKey.values()) {
    const game = games.find((gm) => gm.meta.id === agg.gameId);
    const firstTryPct = Math.round((agg.okCount / agg.total) * 100);
    const tipPct = Math.round((agg.tipCount / agg.total) * 100);
    const sorted = [...agg.times].sort((a, b) => a - b);
    const medianMs = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    const medianSec = Number((medianMs / 1000).toFixed(1));

    let status = 'gathering';
    let statusLabel = 'Gathering data';
    if (agg.total >= 3) {
      if (firstTryPct < 60) {
        status = 'hard';
        statusLabel = 'Spiky / Practice';
      } else if (agg.total >= 4 && firstTryPct >= 95 && medianSec > 0 && medianSec < 4.5) {
        status = 'easy';
        statusLabel = 'Too Easy?';
      } else {
        status = 'flow';
        statusLabel = 'Flow Zone';
      }
    }

    results.push({
      gameId: agg.gameId,
      title: game ? game.meta.title : agg.gameId,
      pillar: game ? game.meta.pillar : 'visualize',
      tier: agg.tier,
      total: agg.total,
      firstTryPct,
      tipPct,
      medianSec,
      status,
      statusLabel,
    });
  }

  // Sort: spiky first, then too easy, then flow, then gathering
  const order = { hard: 0, easy: 1, flow: 2, gathering: 3 };
  return results.sort((a, b) => order[a.status] - order[b.status] || b.total - a.total);
}

export function exportStateJson(state) {
  return JSON.stringify(state, null, 2);
}

export function importStateJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  const hydrated = hydrateState(parsed);
  if (!hydrated) {
    throw new Error('Invalid backup file format.');
  }
  saveState(hydrated);
  return hydrated;
}
