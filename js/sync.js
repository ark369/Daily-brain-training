/**
 * Local-Only Multi-Device Sync Engine (Zero Dependencies, Zero Backend)
 * - Conflict-free idempotent merge (CRDT-lite) for profiles, stars, daily mixes,
 *   spaced-retrieval facts/words/roots, adaptive skills, mastery, and milestones.
 * - Compact tuple packing + native Web CompressionStream('deflate-raw') + base64url
 *   codec for 1-scan QR codes and client-only `#sync=` URL hash fragments.
 * - Strict sanitization & decompression-bomb guards against malformed/tampered inputs.
 */

import {
  hydrateProfile,
  hydrateState,
  evaluateThresholdBadges,
  isValidDateKey,
  getTodayKey,
} from './storage.js';

export const SYNC_HASH_PREFIX = '#sync=';
export const MAX_QR_URL_CHARS = 1680; // Keeps QR <= Version 29-L for crisp phone/tablet camera scanning
const MAX_DECOMPRESSED_BYTES = 512 * 1024; // 512 KB decompression bomb ceiling
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function safeEntries(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  return Object.entries(obj).filter(([k]) => !FORBIDDEN_KEYS.has(k));
}

function unionStrings(a, b) {
  const out = [];
  const seen = new Set();
  for (const list of [a, b]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
  }
  return out;
}

function isUntouchedStarterProfile(p) {
  if (!p) return true;
  if ((p.settingsUpdatedAt || 0) > 0) return false;
  if ((p.completedDates || []).length > 0) return false;
  if ((p.unlockedBadges || []).length > 0) return false;
  if (Object.values(p.gameStats || {}).some((st) => (st?.plays || 0) > 0)) return false;
  if (Object.keys(p.wordHistory || {}).length > 0) return false;
  if (Object.keys(p.factHistory || {}).length > 0) return false;
  if (Object.keys(p.rootHistory || {}).length > 0) return false;
  if (Object.values(p.gameSkills || {}).some((sk) => (sk?.roundsLogged || 0) > 0 || (sk?.manualOverrideAt || 0) > 0)) {
    return false;
  }
  return true;
}

function pickNewerSrsRecord(a, b, { isFact = false } = {}) {
  if (!a) return { ...b };
  if (!b) return { ...a };

  const dayA = a.lastSeenDay || '';
  const dayB = b.lastSeenDay || '';
  if (dayA !== dayB) {
    return dayB > dayA ? { ...b } : { ...a };
  }

  // Same calendar day: prefer strictly newer epoch timestamp when BOTH have real timestamps
  const tsA = Number(a.lastSeenAt) || 0;
  const tsB = Number(b.lastSeenAt) || 0;
  if (tsA > 0 && tsB > 0 && tsA !== tsB) {
    return tsB > tsA ? { ...b } : { ...a };
  }

  // Fallback when same day without distinguishing timestamps (e.g. compact QR sync):
  // Higher attempts indicates more recent progression
  const attA = Number(a.attempts) || 0;
  const attB = Number(b.attempts) || 0;
  if (attA !== attB) {
    return attB > attA ? { ...b } : { ...a };
  }

  // Same day & attempts: preserve conservative SRS miss so forgotten items aren't silently dropped
  const misA = Number(a.misses) || 0;
  const misB = Number(b.misses) || 0;
  if (misA !== misB) {
    return misB > misA ? { ...b } : { ...a };
  }

  // True tie: prefer higher box, and for facts preserve untimed verification
  const winner = (b.box || 1) > (a.box || 1) ? { ...b } : { ...a };
  if (isFact) {
    winner.verifiedUntimed = Boolean(a.verifiedUntimed || b.verifiedUntimed);
  }
  return winner;
}

function mergeSubtypeMastery(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const k of keys) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = pickNewerSrsRecord(aMap[k], bMap[k]);
  }
  return out;
}

function hasSkillActivity(sk) {
  if (!sk) return false;
  return (
    (sk.roundsLogged || 0) > 0 ||
    (sk.manualOverrideAt || 0) > 0 ||
    Boolean(sk.lastPlayedDay) ||
    (sk.updatedAt || 0) > 0
  );
}

function dateKeyFromEpochMs(ms) {
  const n = Number(ms) || 0;
  if (n <= 0) return '';
  const dt = new Date(n);
  if (Number.isNaN(dt.getTime())) return '';
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function mergeGameSkills(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const gid of keys) {
    if (FORBIDDEN_KEYS.has(gid)) continue;
    const a = aMap[gid];
    const b = bMap[gid];
    if (!a) {
      out[gid] = {
        ...b,
        recentQualities: [...(b.recentQualities || [])],
        subtypeMastery: mergeSubtypeMastery({}, b.subtypeMastery),
      };
      continue;
    }
    if (!b) {
      out[gid] = {
        ...a,
        recentQualities: [...(a.recentQualities || [])],
        subtypeMastery: mergeSubtypeMastery(a.subtypeMastery, {}),
      };
      continue;
    }

    const activeA = hasSkillActivity(a);
    const activeB = hasSkillActivity(b);
    let pickB = false;

    if (activeB && !activeA) {
      pickB = true;
    } else if (activeA && !activeB) {
      pickB = false;
    } else {
      const updA = Number(a.updatedAt) || 0;
      const updB = Number(b.updatedAt) || 0;
      const ovrA = Number(a.manualOverrideAt) || 0;
      const ovrB = Number(b.manualOverrideAt) || 0;
      const dayA = [a.lastPlayedDay || '', dateKeyFromEpochMs(ovrA)].sort().pop() || '';
      const dayB = [b.lastPlayedDay || '', dateKeyFromEpochMs(ovrB)].sort().pop() || '';

      if (updA > 0 && updB > 0 && updA !== updB) {
        pickB = updB > updA;
      } else if (dayA !== dayB) {
        pickB = dayB > dayA;
      } else if (ovrA !== ovrB) {
        pickB = ovrB > ovrA;
      } else if ((b.roundsLogged || 0) !== (a.roundsLogged || 0)) {
        pickB = (b.roundsLogged || 0) > (a.roundsLogged || 0);
      } else {
        pickB = false;
      }
    }

    const winner = pickB ? b : a;
    out[gid] = {
      ...winner,
      recentQualities: [...(winner.recentQualities || [])],
      subtypeMastery: mergeSubtypeMastery(a.subtypeMastery, b.subtypeMastery),
      updatedAt: Math.max(Number(a.updatedAt) || 0, Number(b.updatedAt) || 0),
    };
    if (Math.max(Number(a.manualOverrideAt) || 0, Number(b.manualOverrideAt) || 0) > 0) {
      out[gid].manualOverrideAt = Math.max(Number(a.manualOverrideAt) || 0, Number(b.manualOverrideAt) || 0);
    }
  }
  return out;
}

function mergeGameStats(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const gid of keys) {
    if (FORBIDDEN_KEYS.has(gid)) continue;
    const a = aMap[gid];
    const b = bMap[gid];
    if (!a) {
      out[gid] = { ...b };
      continue;
    }
    if (!b) {
      out[gid] = { ...a };
      continue;
    }

    let primary = a;
    if ((b.plays || 0) > (a.plays || 0)) primary = b;
    else if ((b.plays || 0) === (a.plays || 0)) {
      if ((b.totalAttempts || 0) > (a.totalAttempts || 0)) primary = b;
      else if ((b.totalAttempts || 0) === (a.totalAttempts || 0) && (b.totalCorrect || 0) > (a.totalCorrect || 0)) {
        primary = b;
      }
    }
    const secondary = primary === a ? b : a;
    out[gid] = {
      plays: primary.plays || 0,
      bestScore: Math.max(a.bestScore || 0, b.bestScore || 0),
      totalCorrect: primary.totalCorrect || 0,
      totalAttempts: primary.totalAttempts || 0,
      lastNote: primary.lastNote || secondary.lastNote || '',
    };
  }
  return out;
}

function mergeGameMastery(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const gid of keys) {
    if (FORBIDDEN_KEYS.has(gid)) continue;
    const a = aMap[gid];
    const b = bMap[gid];
    if (!a) {
      out[gid] = { ...b, recentAccuracies: [...(b.recentAccuracies || [])] };
      continue;
    }
    if (!b) {
      out[gid] = { ...a, recentAccuracies: [...(a.recentAccuracies || [])] };
      continue;
    }
    const cleanPlays = Math.max(a.cleanPlays || 0, b.cleanPlays || 0);
    const derivedStage = cleanPlays >= 6 ? 3 : cleanPlays >= 3 ? 2 : 1;
    const stage = Math.max(1, Math.min(3, Math.max(a.stage || 1, b.stage || 1, derivedStage)));
    const useB =
      (b.cleanPlays || 0) > (a.cleanPlays || 0) ||
      ((b.cleanPlays || 0) === (a.cleanPlays || 0) &&
        (b.recentAccuracies || []).length > (a.recentAccuracies || []).length);
    out[gid] = {
      stage,
      cleanPlays,
      recentAccuracies: [...((useB ? b.recentAccuracies : a.recentAccuracies) || [])].slice(-6),
    };
  }
  return out;
}

function mergeFactHistory(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const k of keys) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = pickNewerSrsRecord(aMap[k], bMap[k], { isFact: true });
  }
  return out;
}

function mergeWordHistory(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const k of keys) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = pickNewerSrsRecord(aMap[k], bMap[k], { isFact: false });
  }
  return out;
}

function mergeRootHistory(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const k of keys) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    const a = aMap[k];
    const b = bMap[k];
    if (!a) {
      out[k] = { ...b };
      continue;
    }
    if (!b) {
      out[k] = { ...a };
      continue;
    }
    const lastPracticedDay =
      (b.lastPracticedDay || '') > (a.lastPracticedDay || '') ? b.lastPracticedDay : a.lastPracticedDay;
    const trA = a.lastTransferredDay || '';
    const trB = b.lastTransferredDay || '';
    const maxTr = trB > trA ? trB : trA;
    out[k] = {
      lastPracticedDay,
      count: Math.max(a.count || 1, b.count || 1),
      lastTransferredDay: maxTr || null,
    };
  }
  return out;
}

function mergeDailyProgress(aMap = {}, bMap = {}, completedDatesSet) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const dayKey of keys) {
    if (!isValidDateKey(dayKey)) continue;
    const a = aMap[dayKey] || {};
    const b = bMap[dayKey] || {};
    const doneGameIds = unionStrings(a.doneGameIds, b.doneGameIds);
    const bonusDoneIds = unionStrings(a.bonusDoneIds, b.bonusDoneIds);

    const mixA = Array.isArray(a.mixIds) && a.mixIds.length === 4 ? a.mixIds : null;
    const mixB = Array.isArray(b.mixIds) && b.mixIds.length === 4 ? b.mixIds : null;
    let mixIds = mixA || mixB || undefined;
    if (mixA && mixB) {
      if (a.completed && !b.completed) {
        mixIds = mixA;
      } else if (b.completed && !a.completed) {
        mixIds = mixB;
      } else {
        const doneSet = new Set(doneGameIds);
        const hitsA = mixA.filter((id) => doneSet.has(id)).length;
        const hitsB = mixB.filter((id) => doneSet.has(id)).length;
        if (hitsB > hitsA) {
          mixIds = mixB;
        } else if (hitsA > hitsB) {
          mixIds = mixA;
        } else {
          const aDone = (a.doneGameIds || []).length;
          const bDone = (b.doneGameIds || []).length;
          mixIds = bDone > aDone ? mixB : mixA;
        }
      }
    }

    const mixComplete = Boolean(mixIds && mixIds.length === 4 && mixIds.every((id) => doneGameIds.includes(id)));
    const completed = Boolean(a.completed || b.completed || mixComplete || completedDatesSet.has(dayKey));
    if (completed) completedDatesSet.add(dayKey);

    const rec = { doneGameIds, completed };
    if (mixIds) rec.mixIds = [...mixIds];
    if (bonusDoneIds.length > 0) rec.bonusDoneIds = bonusDoneIds;
    out[dayKey] = rec;
  }
  return out;
}

function mergeRecentPuzzles(aMap = {}, bMap = {}) {
  const out = {};
  const keys = new Set([...Object.keys(aMap || {}), ...Object.keys(bMap || {})]);
  for (const scope of keys) {
    if (FORBIDDEN_KEYS.has(scope)) continue;
    const seen = new Set();
    const aTail = [];
    for (const sig of aMap[scope] || []) {
      if (typeof sig === 'string' && sig.length > 0 && !seen.has(sig)) {
        seen.add(sig);
        aTail.push(sig);
      }
    }
    const keptA = aTail.slice(-30);
    const keptSet = new Set(keptA);
    const remaining = 30 - keptA.length;
    const fromB = [];
    if (remaining > 0) {
      const bClean = [];
      const bSeen = new Set();
      for (const sig of bMap[scope] || []) {
        if (typeof sig === 'string' && sig.length > 0 && !keptSet.has(sig) && !bSeen.has(sig)) {
          bSeen.add(sig);
          bClean.push(sig);
        }
      }
      fromB.push(...bClean.slice(-remaining));
    }
    const combined = [...fromB, ...keptA];
    if (combined.length > 0) out[scope] = combined;
  }
  return out;
}

function roundEventKey(row) {
  return `${row.d}|${row.g}|${row.t}|${row.s}|${row.ok ? 1 : 0}|${String(row.ms).padStart(6, '0')}|${row.tip ? 1 : 0}`;
}

function mergeRoundHistory(aArr = [], bArr = []) {
  const byKey = new Map();
  for (const row of [...(aArr || []), ...(bArr || [])]) {
    if (!row || typeof row !== 'object') continue;
    const key = roundEventKey(row);
    if (!byKey.has(key)) {
      byKey.set(key, { ...row });
    }
  }
  return Array.from(byKey.entries())
    .sort(([kA], [kB]) => (kA < kB ? -1 : kA > kB ? 1 : 0))
    .map(([, row]) => row)
    .slice(-300);
}

function mergeHydratedProfiles(local, inc) {
  if (!local && !inc) throw new Error('Cannot merge two invalid profiles.');
  if (!local) return { profile: inc, delta: computeSingleProfileDelta(null, inc) };
  if (!inc) return { profile: local, delta: computeSingleProfileDelta(local, local) };

  const lSet = local.settingsUpdatedAt || 0;
  const iSet = inc.settingsUpdatedAt || 0;
  const localUntouched = isUntouchedStarterProfile(local);
  const incUntouched = isUntouchedStarterProfile(inc);

  let preferIncSettings = false;
  if (iSet > lSet) {
    preferIncSettings = true;
  } else if (lSet > iSet) {
    preferIncSettings = false;
  } else if (localUntouched && !incUntouched) {
    preferIncSettings = true;
  } else if (!localUntouched && incUntouched) {
    preferIncSettings = false;
  } else if ((inc.updatedAt || 0) > (local.updatedAt || 0)) {
    preferIncSettings = true;
  }

  const settingsSrc = preferIncSettings ? inc : local;
  const otherSrc = preferIncSettings ? local : inc;
  const pillarTiers = { ...(otherSrc.pillarTiers || {}), ...(settingsSrc.pillarTiers || {}) };

  const completedDatesSet = new Set([...(local.completedDates || []), ...(inc.completedDates || [])]);
  const dailyProgress = mergeDailyProgress(local.dailyProgress, inc.dailyProgress, completedDatesSet);
  const completedDates = Array.from(completedDatesSet).filter(isValidDateKey).sort();

  const gameStats = mergeGameStats(local.gameStats, inc.gameStats);
  const gameMastery = mergeGameMastery(local.gameMastery, inc.gameMastery);
  const gameSkills = mergeGameSkills(local.gameSkills, inc.gameSkills);
  const factHistory = mergeFactHistory(local.factHistory, inc.factHistory);
  const wordHistory = mergeWordHistory(local.wordHistory, inc.wordHistory);
  const rootHistory = mergeRootHistory(local.rootHistory, inc.rootHistory);
  const recentPuzzles = mergeRecentPuzzles(local.recentPuzzles, inc.recentPuzzles);
  const roundHistory = mergeRoundHistory(local.roundHistory, inc.roundHistory);
  const unlockedBadges = unionStrings(local.unlockedBadges, inc.unlockedBadges);

  const merged = {
    id: local.id,
    name: settingsSrc.name,
    avatar: settingsSrc.avatar,
    tier: settingsSrc.tier,
    pillarTiers,
    readAloud: settingsSrc.readAloud,
    calmMode: settingsSrc.calmMode,
    labMode: settingsSrc.labMode,
    completedDates,
    dailyProgress,
    gameStats,
    gameMastery,
    gameSkills,
    factHistory,
    wordHistory,
    rootHistory,
    recentPuzzles,
    roundHistory,
    unlockedBadges,
    settingsUpdatedAt: Math.max(lSet, iSet),
    updatedAt: Math.max(local.updatedAt || 0, inc.updatedAt || 0),
  };

  // Unlock any cross-device threshold milestones earned by the combined progress!
  evaluateThresholdBadges(merged);

  return {
    profile: merged,
    delta: computeSingleProfileDelta(local, merged),
  };
}

/**
 * Pure, conflict-free, idempotent merge of two profiles sharing the same ID.
 */
export function mergeProfiles(localRaw, incomingRaw) {
  const local = hydrateProfile(localRaw);
  const inc = hydrateProfile(incomingRaw);
  return mergeHydratedProfiles(local, inc);
}

function computeSingleProfileDelta(before, after) {
  if (!before) {
    return {
      isNewProfile: true,
      profileId: after.id,
      name: after.name,
      avatar: after.avatar,
      addedStars: (after.completedDates || []).length,
      addedWords: Object.keys(after.wordHistory || {}).length,
      addedFacts: Object.keys(after.factHistory || {}).length,
      addedRoots: Object.keys(after.rootHistory || {}).length,
      addedBadges: (after.unlockedBadges || []).length,
      updatedSkills: Object.values(after.gameSkills || {}).filter(hasSkillActivity).length,
      addedDailyGames: Object.values(after.dailyProgress || {}).reduce((s, d) => s + (d.doneGameIds || []).length, 0),
      settingsChanged: true,
    };
  }

  const prevStars = new Set(before.completedDates || []);
  const addedStars = (after.completedDates || []).filter((d) => !prevStars.has(d)).length;

  const prevBadges = new Set(before.unlockedBadges || []);
  const addedBadges = (after.unlockedBadges || []).filter((b) => !prevBadges.has(b)).length;

  let addedWords = 0;
  for (const [k, rec] of Object.entries(after.wordHistory || {})) {
    const prev = before.wordHistory?.[k];
    if (!prev || prev.lastSeenDay !== rec.lastSeenDay || prev.box !== rec.box || prev.attempts !== rec.attempts) {
      addedWords += 1;
    }
  }

  let addedFacts = 0;
  for (const [k, rec] of Object.entries(after.factHistory || {})) {
    const prev = before.factHistory?.[k];
    if (!prev || prev.lastSeenDay !== rec.lastSeenDay || prev.box !== rec.box || prev.attempts !== rec.attempts) {
      addedFacts += 1;
    }
  }

  let addedRoots = 0;
  for (const [k, rec] of Object.entries(after.rootHistory || {})) {
    const prev = before.rootHistory?.[k];
    if (
      !prev ||
      prev.lastPracticedDay !== rec.lastPracticedDay ||
      prev.lastTransferredDay !== rec.lastTransferredDay
    ) {
      addedRoots += 1;
    }
  }

  let updatedSkills = 0;
  for (const [gid, sk] of Object.entries(after.gameSkills || {})) {
    const prev = before.gameSkills?.[gid];
    if (
      !prev ||
      prev.rating !== sk.rating ||
      prev.roundsLogged !== sk.roundsLogged ||
      prev.lastPlayedDay !== sk.lastPlayedDay
    ) {
      updatedSkills += 1;
    }
  }

  let addedDailyGames = 0;
  for (const [dayKey, dp] of Object.entries(after.dailyProgress || {})) {
    const prevDone = new Set(before.dailyProgress?.[dayKey]?.doneGameIds || []);
    for (const gid of dp.doneGameIds || []) {
      if (!prevDone.has(gid)) addedDailyGames += 1;
    }
  }

  const settingsChanged =
    before.name !== after.name ||
    before.avatar !== after.avatar ||
    before.tier !== after.tier ||
    before.readAloud !== after.readAloud ||
    before.calmMode !== after.calmMode ||
    before.labMode !== after.labMode;

  return {
    isNewProfile: false,
    profileId: after.id,
    name: after.name,
    avatar: after.avatar,
    addedStars,
    addedWords,
    addedFacts,
    addedRoots,
    addedBadges,
    updatedSkills,
    addedDailyGames,
    settingsChanged,
  };
}

/**
 * Pure merge of incoming state or single-profile payload into localState.
 * Sibling profiles not present in a single-profile sync payload remain 100% untouched.
 */
export function mergeStates(localState, incomingPayload) {
  const base = hydrateState(localState);
  if (!base) throw new Error('Local state is invalid.');

  const incHydrated = hydrateState(incomingPayload);
  if (!incHydrated) throw new Error('Incoming sync data is invalid or empty.');

  const mergedProfiles = base.profiles.slice();
  const indexById = new Map(mergedProfiles.map((p, idx) => [p.id, idx]));
  const profileDeltas = [];

  for (const incProf of incHydrated.profiles) {
    if (indexById.has(incProf.id)) {
      const idx = indexById.get(incProf.id);
      const { profile, delta } = mergeHydratedProfiles(mergedProfiles[idx], incProf);
      mergedProfiles[idx] = profile;
      profileDeltas.push(delta);
    } else {
      evaluateThresholdBadges(incProf);
      indexById.set(incProf.id, mergedProfiles.length);
      mergedProfiles.push(incProf);
      profileDeltas.push(computeSingleProfileDelta(null, incProf));
    }
  }

  // If this was a single-profile sync, focus that player automatically for low-friction play!
  const isSingleProfileSync =
    incomingPayload?.scope === 'profile' || incHydrated.profiles.length === 1;
  const activeProfileId = isSingleProfileSync
    ? incHydrated.profiles[0].id
    : mergedProfiles.some((p) => p.id === base.activeProfileId)
      ? base.activeProfileId
      : mergedProfiles[0].id;

  const hasChanges = profileDeltas.some(
    (d) =>
      d.isNewProfile ||
      d.addedStars > 0 ||
      d.addedWords > 0 ||
      d.addedFacts > 0 ||
      d.addedRoots > 0 ||
      d.addedBadges > 0 ||
      d.updatedSkills > 0 ||
      d.addedDailyGames > 0 ||
      d.settingsChanged
  );

  return {
    state: {
      version: 2,
      activeProfileId,
      soundEnabled: base.soundEnabled,
      theme: base.theme,
      profiles: mergedProfiles,
    },
    summary: {
      scope: isSingleProfileSync ? 'profile' : 'all',
      hasChanges,
      profileDeltas,
      totals: {
        newProfiles: profileDeltas.filter((d) => d.isNewProfile).length,
        addedStars: profileDeltas.reduce((s, d) => s + d.addedStars, 0),
        addedWords: profileDeltas.reduce((s, d) => s + d.addedWords, 0),
        addedFacts: profileDeltas.reduce((s, d) => s + d.addedFacts, 0),
        addedRoots: profileDeltas.reduce((s, d) => s + d.addedRoots, 0),
        addedBadges: profileDeltas.reduce((s, d) => s + d.addedBadges, 0),
        updatedSkills: profileDeltas.reduce((s, d) => s + d.updatedSkills, 0),
        addedDailyGames: profileDeltas.reduce((s, d) => s + d.addedDailyGames, 0),
      },
    },
  };
}

export function summarizeMergeDelta(localState, incomingPayload) {
  return mergeStates(localState, incomingPayload).summary;
}

// =========================================================================
// COMPACT PACK / UNPACK FOR QR CODES & `#sync=` URL HASH FRAGMENTS
// =========================================================================

function packProfile(raw, { includeTelemetry = false, alreadyHydrated = false } = {}) {
  const p = alreadyHydrated ? raw : hydrateProfile(raw);
  if (!p) return null;
  const out = {
    i: p.id,
    n: p.name,
    a: p.avatar,
    t: p.tier,
    f: (p.readAloud ? 1 : 0) | (p.calmMode ? 2 : 0) | (p.labMode ? 4 : 0),
  };
  if (p.settingsUpdatedAt > 0) out.su = p.settingsUpdatedAt;
  if (p.updatedAt > 0) out.u = p.updatedAt;
  if (Object.keys(p.pillarTiers).length > 0) out.pt = p.pillarTiers;
  if (p.completedDates.length > 0) out.cd = p.completedDates;
  if (p.unlockedBadges.length > 0) out.ub = p.unlockedBadges;

  // Compact dailyProgress (keep recent 45 days + any completed day with mix/bonus info)
  const dpOut = {};
  const today = getTodayKey();
  const dpEntries = Object.entries(p.dailyProgress).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [dayKey, dp] of dpEntries.slice(-45)) {
    const hasUseful =
      (dp.doneGameIds && dp.doneGameIds.length > 0) ||
      dp.completed ||
      (dp.bonusDoneIds && dp.bonusDoneIds.length > 0) ||
      dayKey === today;
    if (!hasUseful) continue;
    dpOut[dayKey] = [
      dp.doneGameIds || [],
      dp.completed ? 1 : 0,
      dp.mixIds || null,
      dp.bonusDoneIds && dp.bonusDoneIds.length > 0 ? dp.bonusDoneIds : null,
    ];
  }
  if (Object.keys(dpOut).length > 0) out.dp = dpOut;

  const gsOut = {};
  for (const [gid, st] of Object.entries(p.gameStats)) {
    if (st.plays > 0 || st.bestScore > 0 || st.totalAttempts > 0) {
      gsOut[gid] = [st.plays, st.bestScore, st.totalCorrect, st.totalAttempts, st.lastNote || ''];
    }
  }
  if (Object.keys(gsOut).length > 0) out.gs = gsOut;

  const gmOut = {};
  for (const [gid, gm] of Object.entries(p.gameMastery)) {
    if (gm.stage > 1 || gm.cleanPlays > 0 || (gm.recentAccuracies || []).length > 0) {
      gmOut[gid] = [gm.stage, gm.cleanPlays, gm.recentAccuracies || []];
    }
  }
  if (Object.keys(gmOut).length > 0) out.gm = gmOut;

  const skOut = {};
  for (const [gid, sk] of Object.entries(p.gameSkills)) {
    const hasSubs = Object.keys(sk.subtypeMastery || {}).length > 0;
    if (!hasSkillActivity(sk) && !hasSubs) continue;
    const subPack = {};
    for (const [subK, sub] of Object.entries(sk.subtypeMastery || {})) {
      subPack[subK] = [sub.box, sub.attempts, sub.misses, sub.lastSeenDay, sub.dueDay];
    }
    skOut[gid] = [
      sk.rating,
      sk.seedRating,
      sk.recentQualities || [],
      sk.streakClean || 0,
      sk.streakMiss || 0,
      sk.highEdgeStreak || 0,
      sk.lowEdgeStreak || 0,
      sk.isRescue ? 1 : 0,
      sk.roundsLogged || 0,
      sk.lastPlayedDay || null,
      Object.keys(subPack).length > 0 ? subPack : null,
      sk.updatedAt || 0,
      sk.manualOverrideAt || 0,
    ];
  }
  if (Object.keys(skOut).length > 0) out.sk = skOut;

  const fhOut = {};
  for (const [fk, rec] of Object.entries(p.factHistory)) {
    fhOut[fk] = [
      rec.box,
      rec.attempts,
      rec.misses,
      rec.lastMs,
      rec.avgMs,
      rec.verifiedUntimed ? 1 : 0,
      rec.lastSeenDay,
      rec.dueDay,
      rec.lastSeenAt ? Math.floor(rec.lastSeenAt / 1000) : 0,
    ];
  }
  if (Object.keys(fhOut).length > 0) out.fh = fhOut;

  const whOut = {};
  for (const [wk, rec] of Object.entries(p.wordHistory)) {
    whOut[wk] = [
      rec.box,
      rec.attempts,
      rec.misses,
      rec.lastSeenDay,
      rec.dueDay,
      rec.lastSeenAt ? Math.floor(rec.lastSeenAt / 1000) : 0,
    ];
  }
  if (Object.keys(whOut).length > 0) out.wh = whOut;

  const rhOut = {};
  for (const [rk, rec] of Object.entries(p.rootHistory)) {
    rhOut[rk] = [rec.lastPracticedDay, rec.count, rec.lastTransferredDay || null];
  }
  if (Object.keys(rhOut).length > 0) out.rh = rhOut;

  if (includeTelemetry && p.roundHistory.length > 0) out.tl = p.roundHistory;

  return out;
}

function unpackProfile(c) {
  if (!c || typeof c !== 'object' || typeof c.i !== 'string') return null;
  const flags = Number(c.f) || 0;
  const dailyProgress = {};
  for (const [dayKey, arr] of safeEntries(c.dp)) {
    if (!Array.isArray(arr)) continue;
    dailyProgress[dayKey] = {
      doneGameIds: Array.isArray(arr[0]) ? arr[0] : [],
      completed: Boolean(arr[1]),
      ...(Array.isArray(arr[2]) ? { mixIds: arr[2] } : {}),
      ...(Array.isArray(arr[3]) ? { bonusDoneIds: arr[3] } : {}),
    };
  }
  const gameStats = {};
  for (const [gid, arr] of safeEntries(c.gs)) {
    if (!Array.isArray(arr)) continue;
    gameStats[gid] = {
      plays: arr[0] || 0,
      bestScore: arr[1] || 0,
      totalCorrect: arr[2] || 0,
      totalAttempts: arr[3] || 0,
      lastNote: typeof arr[4] === 'string' ? arr[4] : '',
    };
  }
  const gameMastery = {};
  for (const [gid, arr] of safeEntries(c.gm)) {
    if (!Array.isArray(arr)) continue;
    gameMastery[gid] = {
      stage: arr[0] || 1,
      cleanPlays: arr[1] || 0,
      recentAccuracies: Array.isArray(arr[2]) ? arr[2] : [],
    };
  }
  const gameSkills = {};
  for (const [gid, arr] of safeEntries(c.sk)) {
    if (!Array.isArray(arr)) continue;
    const subtypeMastery = {};
    if (arr[10] && typeof arr[10] === 'object') {
      for (const [subK, subArr] of safeEntries(arr[10])) {
        if (!Array.isArray(subArr)) continue;
        subtypeMastery[subK] = {
          box: subArr[0] || 1,
          attempts: subArr[1] || 0,
          misses: subArr[2] || 0,
          lastSeenDay: subArr[3],
          dueDay: subArr[4],
        };
      }
    }
    gameSkills[gid] = {
      rating: arr[0],
      seedRating: arr[1],
      recentQualities: Array.isArray(arr[2]) ? arr[2] : [],
      streakClean: arr[3] || 0,
      streakMiss: arr[4] || 0,
      highEdgeStreak: arr[5] || 0,
      lowEdgeStreak: arr[6] || 0,
      isRescue: Boolean(arr[7]),
      roundsLogged: arr[8] || 0,
      lastPlayedDay: arr[9] || null,
      subtypeMastery,
      updatedAt: Number(arr[11]) || 0,
      ...(Number(arr[12]) > 0 ? { manualOverrideAt: Number(arr[12]) } : {}),
    };
  }
  const factHistory = {};
  for (const [fk, arr] of safeEntries(c.fh)) {
    if (!Array.isArray(arr)) continue;
    factHistory[fk] = {
      box: arr[0] || 1,
      attempts: arr[1] || 0,
      misses: arr[2] || 0,
      lastMs: arr[3] || 0,
      avgMs: arr[4] || 0,
      verifiedUntimed: Boolean(arr[5]),
      lastSeenDay: arr[6],
      dueDay: arr[7],
      lastSeenAt: (Number(arr[8]) || 0) * 1000,
    };
  }
  const wordHistory = {};
  for (const [wk, arr] of safeEntries(c.wh)) {
    if (!Array.isArray(arr)) continue;
    wordHistory[wk] = {
      box: arr[0] || 1,
      attempts: arr[1] || 0,
      misses: arr[2] || 0,
      lastSeenDay: arr[3],
      dueDay: arr[4],
      lastSeenAt: (Number(arr[5]) || 0) * 1000,
    };
  }
  const rootHistory = {};
  for (const [rk, arr] of safeEntries(c.rh)) {
    if (!Array.isArray(arr)) continue;
    rootHistory[rk] = {
      lastPracticedDay: arr[0],
      count: arr[1] || 1,
      lastTransferredDay: arr[2] || null,
    };
  }

  return hydrateProfile({
    id: c.i,
    name: c.n,
    avatar: c.a,
    tier: c.t,
    pillarTiers: c.pt || {},
    readAloud: Boolean(flags & 1),
    calmMode: Boolean(flags & 2),
    labMode: Boolean(flags & 4),
    completedDates: c.cd || [],
    dailyProgress,
    gameStats,
    gameMastery,
    gameSkills,
    factHistory,
    wordHistory,
    rootHistory,
    roundHistory: c.tl || [],
    unlockedBadges: c.ub || [],
    settingsUpdatedAt: Number(c.su) || 0,
    updatedAt: Number(c.u) || 0,
  });
}

function bytesToBase64Url(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  if (typeof b64url !== 'string' || !/^[A-Za-z0-9_-]+$/.test(b64url)) {
    throw new Error('Malformed sync code characters.');
  }
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deflateRawBytes(inputBytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const writeDone = writer.write(inputBytes).then(() => writer.close());
  writeDone.catch(() => {});
  const chunks = [];
  let total = 0;
  const reader = cs.readable.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await writeDone;
  const out = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    out.set(ch, off);
    off += ch.byteLength;
  }
  return out;
}

async function inflateRawBytes(inputBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress sync links.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  let writeErr = null;
  const writeDone = writer
    .write(inputBytes)
    .then(() => writer.close())
    .catch((err) => {
      writeErr = err;
    });
  const chunks = [];
  let total = 0;
  const reader = ds.readable.getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_DECOMPRESSED_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error('Sync payload exceeds maximum safe size.');
      }
      chunks.push(value);
    }
    await writeDone;
    if (writeErr) throw writeErr;
  } catch (err) {
    await reader.cancel().catch(() => {});
    await writeDone;
    throw new Error(err?.message || 'Corrupted sync payload.');
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    out.set(ch, off);
    off += ch.byteLength;
  }
  return out;
}

export async function encodeSyncPayload(
  state,
  { scope = 'profile', profileId = null, includeTelemetry = false } = {}
) {
  let selectedProfiles = [];
  if (scope === 'profile' && state && Array.isArray(state.profiles) && state.profiles.length > 0) {
    const targetId = profileId || state.activeProfileId;
    const rawTarget = state.profiles.find((p) => p && p.id === targetId) || state.profiles[0];
    const cleanTarget = hydrateProfile(rawTarget);
    if (cleanTarget) selectedProfiles = [cleanTarget];
  }
  if (selectedProfiles.length === 0) {
    const cleanState = hydrateState(state);
    if (!cleanState) throw new Error('No valid profiles to sync.');
    const targetId = profileId || cleanState.activeProfileId;
    selectedProfiles =
      scope === 'profile'
        ? [cleanState.profiles.find((p) => p.id === targetId) || cleanState.profiles[0]]
        : cleanState.profiles;
  }

  const packed = {
    v: 3,
    s: scope === 'profile' ? 'p' : 'a',
    p: selectedProfiles
      .map((pr) => packProfile(pr, { includeTelemetry, alreadyHydrated: true }))
      .filter(Boolean),
  };

  const jsonStr = JSON.stringify(packed);
  const rawBytes = new TextEncoder().encode(jsonStr);
  const compressed = await deflateRawBytes(rawBytes);

  if (compressed && compressed.byteLength < rawBytes.byteLength) {
    return `z1.${bytesToBase64Url(compressed)}`;
  }
  return `j1.${bytesToBase64Url(rawBytes)}`;
}

export function extractSyncTokenFromHash(hashOrUrl) {
  const str = String(hashOrUrl || '').trim();
  if (!str) return null;
  const idx = str.indexOf(SYNC_HASH_PREFIX);
  if (idx !== -1) {
    const rest = str
      .slice(idx + SYNC_HASH_PREFIX.length)
      .split(/[&#\s]/)[0]
      .replace(/[.,;!?)\]>'"]+$/, '');
    return rest || null;
  }
  const cleaned = str.replace(/[.,;!?)\]>'"]+$/, '');
  if (/^(z1|j1)\.[A-Za-z0-9_-]+$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function buildSyncUrl(token, baseHref = null) {
  const href = baseHref || (typeof window !== 'undefined' ? window.location.href : 'https://ark369.github.io/Daily-brain-training/');
  const cleanBase = String(href).split('#')[0].split('?')[0];
  return `${cleanBase}${SYNC_HASH_PREFIX}${token}`;
}

export async function decodeSyncPayload(input) {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('Empty sync input.');

  // Support raw JSON backups as well as compact #sync= links / tokens
  let parsed = null;
  if (raw.startsWith('{')) {
    if (raw.length > MAX_DECOMPRESSED_BYTES) {
      throw new Error('Backup JSON exceeds maximum safe size.');
    }
    parsed = JSON.parse(raw);
  } else {
    const token = extractSyncTokenFromHash(raw);
    if (!token) throw new Error('Could not find a valid sync code or link.');
    const dot = token.indexOf('.');
    if (dot <= 0) throw new Error('Unsupported sync token format.');
    const prefix = token.slice(0, dot);
    const body = token.slice(dot + 1);
    const rawBytes = base64UrlToBytes(body);
    let jsonBytes;
    if (prefix === 'z1') {
      jsonBytes = await inflateRawBytes(rawBytes);
    } else if (prefix === 'j1') {
      if (rawBytes.byteLength > MAX_DECOMPRESSED_BYTES) {
        throw new Error('Sync payload exceeds maximum safe size.');
      }
      jsonBytes = rawBytes;
    } else {
      throw new Error(`Unsupported sync format "${prefix}".`);
    }
    parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
  }

  // Compact v3 format
  if (parsed && parsed.v === 3 && Array.isArray(parsed.p)) {
    const profiles = parsed.p.map(unpackProfile).filter(Boolean);
    if (profiles.length === 0) throw new Error('Sync link contained no valid player profiles.');
    return {
      version: 2,
      scope: parsed.s === 'p' ? 'profile' : 'all',
      activeProfileId: profiles[0].id,
      soundEnabled: true,
      profiles,
    };
  }

  // Standard v1 / v2 full JSON backup format
  const hydrated = hydrateState(parsed);
  if (!hydrated) throw new Error('Backup did not contain valid player profiles.');
  return {
    ...hydrated,
    scope: parsed?.scope === 'profile' ? 'profile' : 'all',
  };
}
