/**
 * Local-Only Privacy-First Usage Telemetry & Anonymized Feedback Snapshot Engine
 * - 100% offline-only: zero outbound network calls, zero user/device IDs, zero PII.
 * - Auto-collects compact local usage counters (session funnel, mid-session drop-offs,
 *   scaffolding/worked-example opens, feature adoption, coarse device class, runtime errors)
 *   in its own localStorage key so player sync QR payloads remain lean.
 * - Packs an anonymized snapshot into a WhatsApp / SMS-safe token (`DTS-FB1:z1:...`)
 *   using `[A-Za-z0-9+-]` (no `_`, `*`, `~`, `.`, or `/` so chat apps never apply markdown
 *   formatting or auto-link accidental domains).
 * - Decodes & aggregates 1..N pasted WhatsApp / text messages right inside Parent Corner.
 */

import { GAMES } from './games/index.js';

export const TELEMETRY_STORAGE_KEY = 'daily_thinking_studio_telemetry_v1';
export const FEEDBACK_TOKEN_PREFIX = 'DTS-FB1:';
export const APP_TELEMETRY_VERSION = 'v27';

const MAX_DECOMPRESSED_BYTES = 128 * 1024;
const MAX_ERRORS = 12;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const VALID_FEATURE_KEYS = new Set([
  'opens',
  'dailyDone',
  'bonusDone',
  'parentOpen',
  'syncOpen',
  'syncMerge',
  'readAloudToggle',
  'soundToggle',
  'speakPrompt',
  'profileSwitch',
]);

const SCAFFOLD_FIELD_MAP = {
  tip: 'ti',
  worked: 'wk',
  rescue: 'rs',
  rapidMash: 'rm',
  retry: 'rt',
  reflectGood: 'rg',
  reflectGuess: 'rx',
};

function getSafeStorage() {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function safeInt(val, max = 1_000_000) {
  const n = Math.round(Number(val) || 0);
  return Math.max(0, Math.min(max, n));
}

function safeEntries(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  return Object.entries(obj).filter(([k]) => !FORBIDDEN_KEYS.has(k));
}

function createEmptyGameBucket() {
  return {
    st: 0,
    co: 0,
    ab: 0,
    dm: 0,
    bm: 0,
    fp: 0,
    ti: 0,
    wk: 0,
    rs: 0,
    rm: 0,
    rt: 0,
    rg: 0,
    rx: 0,
    dr: {},
  };
}

export function detectEnvironment() {
  if (typeof window === 'undefined') {
    return { vp: 'desktop', pwa: false, touch: false, ver: APP_TELEMETRY_VERSION };
  }
  const width = Number(window.innerWidth) || 1024;
  const vp = width < 640 ? 'phone' : width <= 1024 ? 'tablet' : 'desktop';
  let pwa = false;
  try {
    pwa = Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true
    );
  } catch {
    pwa = false;
  }
  let touch = false;
  try {
    touch = Boolean(
      window.matchMedia?.('(pointer: coarse)')?.matches ||
        (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0)
    );
  } catch {
    touch = false;
  }
  return { vp, pwa, touch, ver: APP_TELEMETRY_VERSION };
}

export function createDefaultTelemetry() {
  return {
    v: 1,
    env: detectEnvironment(),
    games: {},
    feat: {
      opens: 0,
      dailyDone: 0,
      bonusDone: 0,
      parentOpen: 0,
      syncOpen: 0,
      syncMerge: 0,
      readAloudToggle: 0,
      soundToggle: 0,
      speakPrompt: 0,
      profileSwitch: 0,
    },
    errs: [],
  };
}

export function sanitizeTelemetry(raw) {
  const base = createDefaultTelemetry();
  if (!raw || typeof raw !== 'object') return base;

  if (raw.env && typeof raw.env === 'object') {
    const vp = raw.env.vp === 'phone' || raw.env.vp === 'tablet' || raw.env.vp === 'desktop'
      ? raw.env.vp
      : base.env.vp;
    base.env = {
      vp,
      pwa: Boolean(raw.env.pwa),
      touch: Boolean(raw.env.touch),
      ver: typeof raw.env.ver === 'string' ? raw.env.ver.slice(0, 16) : APP_TELEMETRY_VERSION,
    };
  }

  for (const [k, v] of safeEntries(raw.feat)) {
    if (VALID_FEATURE_KEYS.has(k)) {
      base.feat[k] = safeInt(v);
    }
  }

  for (const [gid, rec] of safeEntries(raw.games)) {
    if (!rec || typeof rec !== 'object') continue;
    const cleanId = String(gid).slice(0, 32);
    if (!cleanId || FORBIDDEN_KEYS.has(cleanId)) continue;
    const dr = {};
    for (const [rk, cnt] of safeEntries(rec.dr)) {
      const idx = Math.round(Number(rk));
      const c = safeInt(cnt);
      if (Number.isInteger(idx) && idx >= 0 && idx <= 20 && c > 0) {
        dr[String(idx)] = c;
      }
    }
    base.games[cleanId] = {
      st: safeInt(rec.st),
      co: safeInt(rec.co),
      ab: safeInt(rec.ab),
      dm: safeInt(rec.dm),
      bm: safeInt(rec.bm),
      fp: safeInt(rec.fp),
      ti: safeInt(rec.ti),
      wk: safeInt(rec.wk),
      rs: safeInt(rec.rs),
      rm: safeInt(rec.rm),
      rt: safeInt(rec.rt),
      rg: safeInt(rec.rg),
      rx: safeInt(rec.rx),
      dr,
    };
  }

  if (Array.isArray(raw.errs)) {
    const seen = new Map();
    for (const item of raw.errs.slice(0, MAX_ERRORS * 2)) {
      if (!item || typeof item !== 'object' || typeof item.m !== 'string') continue;
      const msg = sanitizeErrorMessage(item.m);
      if (!msg) continue;
      const cnt = Math.max(1, safeInt(item.c || 1, 9999));
      seen.set(msg, (seen.get(msg) || 0) + cnt);
    }
    base.errs = Array.from(seen.entries())
      .slice(-MAX_ERRORS)
      .map(([m, c]) => ({ m, c }));
  }

  return base;
}

let cachedTelStorage = null;
let cachedTelRaw = null;
let cachedTelObj = null;

function readTelemetryInternal() {
  const storage = getSafeStorage();
  if (!storage) return createDefaultTelemetry();
  try {
    const raw = storage.getItem(TELEMETRY_STORAGE_KEY);
    if (!raw) {
      cachedTelStorage = null;
      cachedTelRaw = null;
      cachedTelObj = null;
      return createDefaultTelemetry();
    }
    if (storage === cachedTelStorage && raw === cachedTelRaw && cachedTelObj) {
      return cachedTelObj;
    }
    const sanitized = sanitizeTelemetry(JSON.parse(raw));
    cachedTelStorage = storage;
    cachedTelRaw = raw;
    cachedTelObj = sanitized;
    return sanitized;
  } catch {
    cachedTelStorage = null;
    cachedTelRaw = null;
    cachedTelObj = null;
    return createDefaultTelemetry();
  }
}

export function loadTelemetry() {
  const tel = readTelemetryInternal();
  // Return an isolated clone to external callers so accidental mutation cannot poison the cache
  return sanitizeTelemetry(tel);
}

export function saveTelemetry(tel) {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    const serialized = JSON.stringify(tel);
    storage.setItem(TELEMETRY_STORAGE_KEY, serialized);
    cachedTelStorage = storage;
    cachedTelRaw = serialized;
    cachedTelObj = tel;
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function clearTelemetry() {
  const fresh = createDefaultTelemetry();
  saveTelemetry(fresh);
  return fresh;
}

function mutateTelemetry(fn) {
  try {
    const tel = readTelemetryInternal();
    fn(tel);
    saveTelemetry(tel);
    return tel;
  } catch {
    return null;
  }
}

function ensureGameBucket(tel, gameId) {
  const gid = String(gameId || '').slice(0, 32);
  if (!gid || FORBIDDEN_KEYS.has(gid)) return null;
  if (!tel.games[gid]) tel.games[gid] = createEmptyGameBucket();
  return tel.games[gid];
}

export function recordAppBoot() {
  return mutateTelemetry((tel) => {
    tel.env = detectEnvironment();
    tel.feat.opens = safeInt(tel.feat.opens) + 1;
  });
}

export function recordFeatureEvent(featureKey) {
  if (!VALID_FEATURE_KEYS.has(featureKey)) return null;
  return mutateTelemetry((tel) => {
    tel.feat[featureKey] = safeInt(tel.feat[featureKey]) + 1;
  });
}

export function recordSessionStart(gameId, { isDailyMix = false, isBonusMix = false } = {}) {
  return mutateTelemetry((tel) => {
    const b = ensureGameBucket(tel, gameId);
    if (!b) return;
    b.st += 1;
    if (isDailyMix) b.dm += 1;
    else if (isBonusMix) b.bm += 1;
    else b.fp += 1;
  });
}

export function recordSessionComplete(gameId, { completedDailyNow = false, completedBonusNow = false } = {}) {
  return mutateTelemetry((tel) => {
    const b = ensureGameBucket(tel, gameId);
    if (b) b.co += 1;
    if (completedDailyNow) tel.feat.dailyDone = safeInt(tel.feat.dailyDone) + 1;
    if (completedBonusNow) tel.feat.bonusDone = safeInt(tel.feat.bonusDone) + 1;
  });
}

export function recordSessionAbandon(gameId, roundIdx = 0) {
  return mutateTelemetry((tel) => {
    const b = ensureGameBucket(tel, gameId);
    if (!b) return;
    b.ab += 1;
    const rKey = String(Math.max(0, Math.min(20, Math.round(Number(roundIdx) || 0))));
    b.dr[rKey] = safeInt(b.dr[rKey]) + 1;
  });
}

export function recordGameScaffold(gameId, eventName) {
  const field = SCAFFOLD_FIELD_MAP[eventName];
  if (!field) return null;
  return mutateTelemetry((tel) => {
    const b = ensureGameBucket(tel, gameId);
    if (!b) return;
    b[field] = safeInt(b[field]) + 1;
  });
}

export function sanitizeErrorMessage(message, source = '', line = 0) {
  let msg = String(message || 'Unknown error')
    .replace(/https?:\/\/[^\s)]+/g, (url) => {
      const clean = url.split('?')[0].split('#')[0];
      const parts = clean.split('/');
      return parts[parts.length - 1] || 'script';
    })
    .replace(/\s+/g, ' ')
    .trim();

  if (source) {
    const cleanSrc = String(source).split('?')[0].split('#')[0];
    const base = cleanSrc.split('/').pop() || '';
    const loc = base ? `${base}${line ? `:${Math.round(Number(line) || 0)}` : ''}` : '';
    if (loc && !msg.includes(loc)) {
      msg = `${msg} (${loc})`;
    }
  }
  return msg.slice(0, 96);
}

export function recordRuntimeError(errOrMsg, source = '', line = 0) {
  const rawMsg =
    errOrMsg && typeof errOrMsg === 'object'
      ? `${errOrMsg.name ? `${errOrMsg.name}: ` : ''}${errOrMsg.message || String(errOrMsg)}`
      : String(errOrMsg || 'Runtime error');
  const msg = sanitizeErrorMessage(rawMsg, source, line);
  if (!msg) return null;
  return mutateTelemetry((tel) => {
    const existing = tel.errs.find((e) => e.m === msg);
    if (existing) {
      existing.c = safeInt(existing.c + 1, 9999);
    } else {
      tel.errs.push({ m: msg, c: 1 });
      if (tel.errs.length > MAX_ERRORS) {
        tel.errs.splice(0, tel.errs.length - MAX_ERRORS);
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Chat-Safe Base64 Codec (`[A-Za-z0-9+-]`, zero WhatsApp markdown/link triggers)
// ---------------------------------------------------------------------------

function bytesToChatB64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\//g, '-').replace(/=+$/, '');
}

function chatB64ToBytes(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9+-]+$/.test(str)) {
    throw new Error('Malformed feedback token characters.');
  }
  const padded = str.replace(/-/g, '/') + '==='.slice((str.length + 3) % 4);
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
    throw new Error('This browser cannot decompress feedback codes.');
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
        throw new Error('Feedback snapshot exceeds safe size limit.');
      }
      chunks.push(value);
    }
    await writeDone;
    if (writeErr) throw writeErr;
  } catch (err) {
    await reader.cancel().catch(() => {});
    await writeDone;
    throw new Error(err?.message || 'Corrupted feedback snapshot.');
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    out.set(ch, off);
    off += ch.byteLength;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Anonymized Snapshot Packing & Unpacking (ZERO PII)
// ---------------------------------------------------------------------------

function medianOf(nums) {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Build a strictly anonymized snapshot object from local AppState + telemetry.
 * Strips all child names, avatars, profile IDs, and calendar dates.
 */
export function buildFeedbackSnapshot(state, { note = '', telemetry = null, gamesList = GAMES } = {}) {
  const tel = sanitizeTelemetry(telemetry || loadTelemetry());
  const profiles = Array.isArray(state?.profiles) ? state.profiles : [];
  const validGameIds = new Set(gamesList.map((g) => g.meta.id));

  const learners = [];
  const calMap = new Map(); // `${gameId}|${tier}` -> { g, t, total, ok, tip, times[], ratings[] }
  const subMap = new Map(); // `${gameId}|${tier}|${sub}` -> { g, t, s, total, ok, times[] }

  for (const p of profiles) {
    if (!p || typeof p !== 'object') continue;
    const totalPlays = Object.values(p.gameStats || {}).reduce((sum, st) => sum + safeInt(st?.plays), 0);
    const days = Array.isArray(p.completedDates) ? p.completedDates.length : 0;
    const rounds = Array.isArray(p.roundHistory) ? p.roundHistory : [];
    const verifiedFacts = Object.values(p.factHistory || {}).filter((f) => f && f.verifiedUntimed).length;
    const masteredWords = Object.values(p.wordHistory || {}).filter((w) => w && (w.box || 1) >= 3).length;
    const isActive = totalPlays > 0 || days > 0 || rounds.length > 0 || verifiedFacts > 0 || masteredWords > 0;

    if (isActive) {
      const flags =
        (p.readAloud ? 1 : 0) |
        (p.calmMode ? 2 : 0) |
        (p.labMode ? 4 : 0);
      learners.push([
        Math.max(1, Math.min(4, Math.round(Number(p.tier) || 1))),
        safeInt(days),
        safeInt(totalPlays),
        safeInt(verifiedFacts),
        safeInt(masteredWords),
        flags,
      ]);
    }

    // Aggregate per-(game, tier) and per-subtype calibration from roundHistory (active games only)
    for (const row of rounds) {
      if (!row || typeof row.g !== 'string') continue;
      const g = row.g.slice(0, 32);
      if (!validGameIds.has(g)) continue;
      const t = Math.max(1, Math.min(4, Math.round(Number(row.t) || 1)));
      const s = String(row.s || 'default').slice(0, 24);
      const cKey = `${g}|${t}`;
      if (!calMap.has(cKey)) {
        calMap.set(cKey, { g, t, total: 0, ok: 0, tip: 0, times: [], ratings: [] });
      }
      const c = calMap.get(cKey);
      c.total += 1;
      if (row.ok) c.ok += 1;
      if (row.tip) c.tip += 1;
      if (row.ms > 0) c.times.push(row.ms);

      const sKey = `${g}|${t}|${s}`;
      if (!subMap.has(sKey)) {
        subMap.set(sKey, { g, t, s, total: 0, ok: 0, times: [] });
      }
      const sub = subMap.get(sKey);
      sub.total += 1;
      if (row.ok) sub.ok += 1;
      if (row.ms > 0) sub.times.push(row.ms);
    }

    // Attach current adaptive ratings into matching (game, tier) buckets
    for (const [gid, sk] of safeEntries(p.gameSkills)) {
      if (!validGameIds.has(gid) || !sk || typeof sk !== 'object' || !(sk.roundsLogged > 0)) continue;
      const rating = Math.max(1, Math.min(4.95, Number(sk.rating) || 1));
      const t = Math.max(1, Math.min(4, Math.floor(rating)));
      const cKey = `${gid}|${t}`;
      if (!calMap.has(cKey)) {
        calMap.set(cKey, { g: gid, t, total: 0, ok: 0, tip: 0, times: [], ratings: [] });
      }
      calMap.get(cKey).ratings.push(rating);
    }
  }

  // Pack sparse game telemetry (active games only)
  const gamesPacked = {};
  for (const [gid, b] of safeEntries(tel.games)) {
    if (!validGameIds.has(gid)) continue;
    const sum = b.st + b.co + b.ab + b.ti + b.wk + b.rs + b.rm + b.rt + b.rg + b.rx;
    if (sum <= 0) continue;
    const tuple = [b.st, b.co, b.ab, b.dm, b.bm, b.fp, b.ti, b.wk, b.rs, b.rm, b.rt, b.rg, b.rx];
    if (b.dr && Object.keys(b.dr).length > 0) tuple.push(b.dr);
    gamesPacked[gid] = tuple;
  }

  // Pack sparse feature counters
  const featPacked = {};
  for (const [k, v] of safeEntries(tel.feat)) {
    if (v > 0) featPacked[k] = v;
  }

  // Pack calibration rollups (top 32 by roundsLogged)
  const cal = Array.from(calMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 32)
    .map((c) => {
      const medTenths = Math.round(medianOf(c.times) / 100);
      const avgRatingTenths = c.ratings.length
        ? Math.round((c.ratings.reduce((a, b) => a + b, 0) / c.ratings.length) * 10)
        : 0;
      return [c.g, c.t, c.total, c.ok, c.tip, medTenths, avgRatingTenths];
    });

  // Pack tricky subtype watchlist (total >= 2 and first-try < 75%)
  const sub = Array.from(subMap.values())
    .filter((s) => s.total >= 2 && s.ok / s.total < 0.75)
    .sort((a, b) => a.ok / a.total - b.ok / b.total || b.total - a.total)
    .slice(0, 16)
    .map((s) => [s.g, s.t, s.s, s.total, s.ok, Math.round(medianOf(s.times) / 100)]);

  const vpCode = tel.env.vp === 'phone' ? 'p' : tel.env.vp === 'tablet' ? 't' : 'd';
  const cleanNote = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const errs = tel.errs.slice(0, MAX_ERRORS).map((e) => [e.m, e.c]);

  const packed = {
    v: 1,
    e: [vpCode, tel.env.pwa ? 1 : 0, tel.env.touch ? 1 : 0, tel.env.ver || APP_TELEMETRY_VERSION],
    l: learners,
  };
  if (cleanNote) packed.n = cleanNote;
  if (Object.keys(featPacked).length > 0) packed.f = featPacked;
  if (Object.keys(gamesPacked).length > 0) packed.g = gamesPacked;
  if (cal.length > 0) packed.c = cal;
  if (sub.length > 0) packed.s = sub;
  if (errs.length > 0) packed.x = errs;

  return packed;
}

export async function encodeFeedbackSnapshot(packedSnapshot) {
  const jsonStr = JSON.stringify(packedSnapshot);
  const rawBytes = new TextEncoder().encode(jsonStr);
  const compressed = await deflateRawBytes(rawBytes);
  if (compressed && compressed.byteLength < rawBytes.length) {
    return `${FEEDBACK_TOKEN_PREFIX}z1:${bytesToChatB64(compressed)}`;
  }
  return `${FEEDBACK_TOKEN_PREFIX}j1:${bytesToChatB64(rawBytes)}`;
}

/**
 * Extracts all unique DTS-FB1 tokens from arbitrary pasted WhatsApp / SMS / text messages.
 */
export function extractFeedbackTokens(rawText) {
  const str = String(rawText || '');
  const matches = str.match(/DTS-FB1:(?:z1|j1):[A-Za-z0-9+-]+/g) || [];
  return Array.from(new Set(matches));
}

function unpackSnapshotObject(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) {
    throw new Error('Unsupported feedback snapshot version.');
  }
  const envArr = Array.isArray(raw.e) ? raw.e : [];
  const vp = envArr[0] === 'p' ? 'phone' : envArr[0] === 't' ? 'tablet' : 'desktop';
  const env = {
    vp,
    pwa: Boolean(envArr[1]),
    touch: Boolean(envArr[2]),
    ver: typeof envArr[3] === 'string' ? envArr[3].slice(0, 16) : 'unknown',
  };

  const learners = [];
  if (Array.isArray(raw.l)) {
    for (const arr of raw.l.slice(0, 20)) {
      if (!Array.isArray(arr)) continue;
      const flags = safeInt(arr[5], 15);
      learners.push({
        tier: Math.max(1, Math.min(4, Math.round(Number(arr[0]) || 1))),
        days: safeInt(arr[1]),
        plays: safeInt(arr[2]),
        verifiedFacts: safeInt(arr[3]),
        masteredWords: safeInt(arr[4]),
        readAloud: Boolean(flags & 1),
        calmMode: Boolean(flags & 2),
        labMode: Boolean(flags & 4),
      });
    }
  }

  const feat = {};
  for (const [k, v] of safeEntries(raw.f)) {
    if (VALID_FEATURE_KEYS.has(k)) feat[k] = safeInt(v);
  }

  const games = {};
  for (const [gid, arr] of safeEntries(raw.g)) {
    if (!Array.isArray(arr)) continue;
    const cleanId = String(gid).slice(0, 32);
    if (!cleanId || FORBIDDEN_KEYS.has(cleanId)) continue;
    const dr = {};
    if (arr[13] && typeof arr[13] === 'object') {
      for (const [rk, cnt] of safeEntries(arr[13])) {
        const idx = Math.round(Number(rk));
        const c = safeInt(cnt);
        if (Number.isInteger(idx) && idx >= 0 && idx <= 20 && c > 0) {
          dr[String(idx)] = c;
        }
      }
    }
    games[cleanId] = {
      st: safeInt(arr[0]),
      co: safeInt(arr[1]),
      ab: safeInt(arr[2]),
      dm: safeInt(arr[3]),
      bm: safeInt(arr[4]),
      fp: safeInt(arr[5]),
      ti: safeInt(arr[6]),
      wk: safeInt(arr[7]),
      rs: safeInt(arr[8]),
      rm: safeInt(arr[9]),
      rt: safeInt(arr[10]),
      rg: safeInt(arr[11]),
      rx: safeInt(arr[12]),
      dr,
    };
  }

  const cal = [];
  if (Array.isArray(raw.c)) {
    for (const arr of raw.c.slice(0, 64)) {
      if (!Array.isArray(arr) || typeof arr[0] !== 'string') continue;
      cal.push({
        gameId: arr[0].slice(0, 32),
        tier: Math.max(1, Math.min(4, Math.round(Number(arr[1]) || 1))),
        total: safeInt(arr[2]),
        ok: safeInt(arr[3]),
        tip: safeInt(arr[4]),
        medianSec: Number((safeInt(arr[5], 3000) / 10).toFixed(1)),
        avgRating: arr[6] ? Number((safeInt(arr[6], 50) / 10).toFixed(1)) : null,
      });
    }
  }

  const sub = [];
  if (Array.isArray(raw.s)) {
    for (const arr of raw.s.slice(0, 32)) {
      if (!Array.isArray(arr) || typeof arr[0] !== 'string') continue;
      sub.push({
        gameId: arr[0].slice(0, 32),
        tier: Math.max(1, Math.min(4, Math.round(Number(arr[1]) || 1))),
        subtype: String(arr[2] || 'default').slice(0, 24),
        total: safeInt(arr[3]),
        ok: safeInt(arr[4]),
        medianSec: Number((safeInt(arr[5], 3000) / 10).toFixed(1)),
      });
    }
  }

  const errs = [];
  if (Array.isArray(raw.x)) {
    for (const arr of raw.x.slice(0, MAX_ERRORS)) {
      if (!Array.isArray(arr) || typeof arr[0] !== 'string') continue;
      const m = sanitizeErrorMessage(arr[0]);
      if (m) errs.push({ m, c: Math.max(1, safeInt(arr[1] || 1, 9999)) });
    }
  }

  return {
    v: 1,
    env,
    note: typeof raw.n === 'string' ? raw.n.trim().slice(0, 160) : '',
    learners,
    feat,
    games,
    cal,
    sub,
    errs,
  };
}

export async function decodeFeedbackToken(token) {
  const clean = String(token || '').trim();
  if (!clean.startsWith(FEEDBACK_TOKEN_PREFIX)) {
    throw new Error('Feedback code must start with DTS-FB1:.');
  }
  const rest = clean.slice(FEEDBACK_TOKEN_PREFIX.length);
  const sep = rest.indexOf(':');
  if (sep <= 0) throw new Error('Malformed feedback code header.');
  const codec = rest.slice(0, sep);
  const body = rest.slice(sep + 1);
  const rawBytes = chatB64ToBytes(body);
  let jsonBytes;
  if (codec === 'z1') {
    jsonBytes = await inflateRawBytes(rawBytes);
  } else if (codec === 'j1') {
    if (rawBytes.byteLength > MAX_DECOMPRESSED_BYTES) {
      throw new Error('Feedback snapshot exceeds safe size limit.');
    }
    jsonBytes = rawBytes;
  } else {
    throw new Error(`Unsupported feedback codec "${codec}".`);
  }
  const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
  return unpackSnapshotObject(parsed);
}

export async function decodeFeedbackText(rawText) {
  const tokens = extractFeedbackTokens(rawText);
  const snapshots = [];
  const invalidTokens = [];
  for (const tok of tokens) {
    try {
      snapshots.push(await decodeFeedbackToken(tok));
    } catch {
      invalidTokens.push(tok);
    }
  }
  return { snapshots, invalidTokens, tokenCount: tokens.length };
}

/**
 * Formats a friendly, human-readable WhatsApp / iMessage text block paired with the compact code.
 * Parents can read every line before sending and verify zero PII is included.
 */
export function formatFeedbackMessage(packedSnapshot, token, gamesList = GAMES) {
  const snap = unpackSnapshotObject(packedSnapshot);
  const gameTitleMap = new Map(gamesList.map((g) => [g.meta.id, g.meta.title]));

  const learnerCount = snap.learners.length;
  const tiers = Array.from(new Set(snap.learners.map((l) => `T${l.tier}`))).sort();
  const totalDays = snap.learners.reduce((s, l) => s + l.days, 0);
  const totalProfilePlays = snap.learners.reduce((s, l) => s + l.plays, 0);

  let started = 0;
  let completed = 0;
  let abandoned = 0;
  const playCounts = [];
  for (const [gid, b] of Object.entries(snap.games)) {
    started += b.st;
    completed += b.co;
    abandoned += b.ab;
    const count = Math.max(b.st, b.co);
    if (count > 0) {
      playCounts.push({ gid, title: gameTitleMap.get(gid) || gid, count });
    }
  }
  playCounts.sort((a, b) => b.count - a.count);

  const lines = ['Daily Thinking Studio · Usage Snapshot'];
  const summaryParts = [];
  if (learnerCount > 0) {
    summaryParts.push(`${learnerCount} ${learnerCount === 1 ? 'learner' : 'learners'} (${tiers.join(', ')})`);
  } else if (started === 0 && totalProfilePlays === 0) {
    summaryParts.push('No sessions logged yet');
  }
  if (started > 0) {
    const pct = Math.round((completed / started) * 100);
    summaryParts.push(`${started} ${started === 1 ? 'session' : 'sessions'} (${pct}% finished)`);
  } else if (totalProfilePlays > 0) {
    summaryParts.push(`${totalProfilePlays} total plays`);
  }
  if (totalDays > 0) summaryParts.push(`${totalDays}★ ${totalDays === 1 ? 'day' : 'days'}`);
  lines.push(summaryParts.join(' · '));

  if (playCounts.length > 0) {
    const topStr = playCounts
      .slice(0, 3)
      .map((x) => `${x.title} (${x.count})`)
      .join(', ');
    lines.push(`Top played: ${topStr}`);
  }

  const watchItems = [];
  for (const c of snap.cal) {
    if (c.total >= 3) {
      const pct = Math.round((c.ok / c.total) * 100);
      if (pct < 60) {
        watchItems.push(`${gameTitleMap.get(c.gameId) || c.gameId} T${c.tier} (${pct}% 1st-try)`);
      }
    }
  }
  const errTotal = snap.errs.reduce((s, e) => s + e.c, 0);
  const metaTail = [];
  if (watchItems.length > 0) metaTail.push(`Tricky: ${watchItems.slice(0, 2).join(', ')}`);
  if (abandoned > 0) metaTail.push(`${abandoned} exited early`);
  metaTail.push(`${errTotal} ${errTotal === 1 ? 'error' : 'errors'}`);
  metaTail.push(`${snap.env.vp}${snap.env.pwa ? ' PWA' : ''}`);
  lines.push(metaTail.join(' · '));

  if (snap.note) {
    lines.push(`Note: ${snap.note}`);
  }

  lines.push('');
  lines.push(token);
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Multi-Snapshot Aggregation & Markdown Summary
// ---------------------------------------------------------------------------

export function aggregateFeedbackSnapshots(decodedList, gamesList = GAMES) {
  const list = Array.isArray(decodedList) ? decodedList : [];
  const gameMetaMap = new Map(gamesList.map((g) => [g.meta.id, g.meta]));

  const learnersByTier = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let learnerCount = 0;
  let totalDays = 0;
  let totalPlays = 0;
  let totalVerifiedFacts = 0;
  let totalMasteredWords = 0;
  let readAloudLearners = 0;
  let calmModeLearners = 0;
  let labModeLearners = 0;

  const devices = { phone: 0, tablet: 0, desktop: 0, pwa: 0, touch: 0 };
  const features = {
    opens: 0,
    dailyDone: 0,
    bonusDone: 0,
    parentOpen: 0,
    syncOpen: 0,
    syncMerge: 0,
    readAloudToggle: 0,
    soundToggle: 0,
    speakPrompt: 0,
    profileSwitch: 0,
  };
  const notes = [];
  const errMap = new Map();
  const gameAgg = new Map();
  const subAgg = new Map();

  function getOrInitGame(gid) {
    if (!gameAgg.has(gid)) {
      const meta = gameMetaMap.get(gid);
      gameAgg.set(gid, {
        gameId: gid,
        title: meta ? meta.title : gid,
        pillar: meta ? meta.pillar : 'visualize',
        started: 0,
        completed: 0,
        abandoned: 0,
        dailyMix: 0,
        bonusMix: 0,
        freePlay: 0,
        tips: 0,
        worked: 0,
        rescues: 0,
        rapidMashes: 0,
        retries: 0,
        reflectGood: 0,
        reflectGuess: 0,
        dropRounds: {},
        rounds: 0,
        firstTryOk: 0,
        calTips: 0,
        weightedSecSum: 0,
        weightedSecDen: 0,
        ratingSum: 0,
        ratingCount: 0,
      });
    }
    return gameAgg.get(gid);
  }

  for (const snap of list) {
    if (!snap || typeof snap !== 'object') continue;
    if (snap.env) {
      if (snap.env.vp === 'phone') devices.phone += 1;
      else if (snap.env.vp === 'tablet') devices.tablet += 1;
      else devices.desktop += 1;
      if (snap.env.pwa) devices.pwa += 1;
      if (snap.env.touch) devices.touch += 1;
    }
    if (snap.note) notes.push(snap.note);

    for (const l of snap.learners || []) {
      learnerCount += 1;
      learnersByTier[l.tier] = (learnersByTier[l.tier] || 0) + 1;
      totalDays += l.days || 0;
      totalPlays += l.plays || 0;
      totalVerifiedFacts += l.verifiedFacts || 0;
      totalMasteredWords += l.masteredWords || 0;
      if (l.readAloud) readAloudLearners += 1;
      if (l.calmMode) calmModeLearners += 1;
      if (l.labMode) labModeLearners += 1;
    }

    for (const [k, v] of Object.entries(snap.feat || {})) {
      if (k in features) features[k] += safeInt(v);
    }

    for (const [gid, b] of Object.entries(snap.games || {})) {
      if (!gameMetaMap.has(gid)) continue;
      const g = getOrInitGame(gid);
      g.started += b.st || 0;
      g.completed += b.co || 0;
      g.abandoned += b.ab || 0;
      g.dailyMix += b.dm || 0;
      g.bonusMix += b.bm || 0;
      g.freePlay += b.fp || 0;
      g.tips += b.ti || 0;
      g.worked += b.wk || 0;
      g.rescues += b.rs || 0;
      g.rapidMashes += b.rm || 0;
      g.retries += b.rt || 0;
      g.reflectGood += b.rg || 0;
      g.reflectGuess += b.rx || 0;
      for (const [rk, cnt] of Object.entries(b.dr || {})) {
        g.dropRounds[rk] = (g.dropRounds[rk] || 0) + cnt;
      }
    }

    for (const c of snap.cal || []) {
      if (!gameMetaMap.has(c.gameId)) continue;
      const g = getOrInitGame(c.gameId);
      g.rounds += c.total || 0;
      g.firstTryOk += c.ok || 0;
      g.calTips += c.tip || 0;
      if (c.medianSec > 0 && c.total > 0) {
        g.weightedSecSum += c.medianSec * c.total;
        g.weightedSecDen += c.total;
      }
      if (typeof c.avgRating === 'number' && c.avgRating > 0) {
        g.ratingSum += c.avgRating;
        g.ratingCount += 1;
      }
    }

    for (const s of snap.sub || []) {
      if (!gameMetaMap.has(s.gameId)) continue;
      const key = `${s.gameId}|${s.tier}|${s.subtype}`;
      if (!subAgg.has(key)) {
        const meta = gameMetaMap.get(s.gameId);
        subAgg.set(key, {
          gameId: s.gameId,
          title: meta ? meta.title : s.gameId,
          tier: s.tier,
          subtype: s.subtype,
          total: 0,
          ok: 0,
          secSum: 0,
          secDen: 0,
        });
      }
      const sa = subAgg.get(key);
      sa.total += s.total || 0;
      sa.ok += s.ok || 0;
      if (s.medianSec > 0 && s.total > 0) {
        sa.secSum += s.medianSec * s.total;
        sa.secDen += s.total;
      }
    }

    for (const e of snap.errs || []) {
      errMap.set(e.m, (errMap.get(e.m) || 0) + (e.c || 1));
    }
  }

  let totalSessionsStarted = 0;
  let totalSessionsCompleted = 0;
  let totalSessionsAbandoned = 0;
  let totalRounds = 0;
  let totalTips = 0;
  let totalWorked = 0;
  let totalReflectGood = 0;
  let totalReflectGuess = 0;
  let totalDailyMixStarts = 0;
  let totalBonusMixStarts = 0;
  let totalFreePlayStarts = 0;

  const gameRows = [];
  for (const g of gameAgg.values()) {
    const effectiveTips = Math.max(g.tips, g.calTips);
    totalSessionsStarted += g.started;
    totalSessionsCompleted += g.completed;
    totalSessionsAbandoned += g.abandoned;
    totalRounds += g.rounds;
    totalTips += effectiveTips;
    totalWorked += g.worked;
    totalReflectGood += g.reflectGood;
    totalReflectGuess += g.reflectGuess;
    totalDailyMixStarts += g.dailyMix;
    totalBonusMixStarts += g.bonusMix;
    totalFreePlayStarts += g.freePlay;

    const completionPct = g.started > 0 ? Math.round((g.completed / g.started) * 100) : null;
    const abandonPct = g.started > 0 ? Math.round((g.abandoned / g.started) * 100) : 0;
    const firstTryPct = g.rounds > 0 ? Math.round((g.firstTryOk / g.rounds) * 100) : null;
    const tipPct = g.rounds > 0 ? Math.round((g.calTips / g.rounds) * 100) : null;
    const medianSec = g.weightedSecDen > 0 ? Number((g.weightedSecSum / g.weightedSecDen).toFixed(1)) : 0;
    const avgRating = g.ratingCount > 0 ? Number((g.ratingSum / g.ratingCount).toFixed(1)) : null;

    let topDropRound = null;
    let maxDrop = 0;
    for (const [rk, cnt] of Object.entries(g.dropRounds)) {
      if (cnt > maxDrop) {
        maxDrop = cnt;
        topDropRound = Number(rk) + 1; // 1-indexed for humans
      }
    }

    let status = 'gathering';
    let statusLabel = 'Gathering';
    if (g.started >= 3 && abandonPct >= 30) {
      status = 'dropoff';
      statusLabel = `Drop-off (${abandonPct}%)`;
    } else if (g.rounds >= 3 && firstTryPct !== null && firstTryPct < 60) {
      status = 'hard';
      statusLabel = 'Spiky / Hard';
    } else if (g.rounds >= 4 && firstTryPct !== null && firstTryPct >= 95 && medianSec > 0 && medianSec < 4.5) {
      status = 'easy';
      statusLabel = 'Too Easy?';
    } else if (g.rounds >= 3 || g.started >= 2) {
      status = 'flow';
      statusLabel = 'Flow Zone';
    }

    gameRows.push({
      ...g,
      tips: effectiveTips,
      completionPct,
      abandonPct,
      firstTryPct,
      tipPct,
      medianSec,
      avgRating,
      topDropRound,
      status,
      statusLabel,
    });
  }

  const statusOrder = { dropoff: 0, hard: 1, easy: 2, flow: 3, gathering: 4 };
  gameRows.sort(
    (a, b) =>
      statusOrder[a.status] - statusOrder[b.status] ||
      (b.started + b.rounds) - (a.started + a.rounds)
  );

  const watchlist = gameRows.filter((r) => r.status === 'dropoff' || r.status === 'hard' || r.status === 'easy');

  const trickySubtypes = Array.from(subAgg.values())
    .map((s) => ({
      gameId: s.gameId,
      title: s.title,
      tier: s.tier,
      subtype: s.subtype,
      total: s.total,
      firstTryPct: s.total > 0 ? Math.round((s.ok / s.total) * 100) : 0,
      medianSec: s.secDen > 0 ? Number((s.secSum / s.secDen).toFixed(1)) : 0,
    }))
    .sort((a, b) => a.firstTryPct - b.firstTryPct || b.total - a.total);

  const errors = Array.from(errMap.entries())
    .map(([message, count]) => ({ message, count }))
    .sort((a, b) => b.count - a.count);

  const totalErrors = errors.reduce((s, e) => s + e.count, 0);
  const completionPct =
    totalSessionsStarted > 0 ? Math.round((totalSessionsCompleted / totalSessionsStarted) * 100) : null;

  return {
    snapshotCount: list.length,
    learnerCount,
    learnersByTier,
    totalDays,
    totalPlays,
    totalVerifiedFacts,
    totalMasteredWords,
    readAloudLearners,
    calmModeLearners,
    labModeLearners,
    totalSessionsStarted,
    totalSessionsCompleted,
    totalSessionsAbandoned,
    completionPct,
    totalRounds,
    totalTips,
    totalWorked,
    totalReflectGood,
    totalReflectGuess,
    totalDailyMixStarts,
    totalBonusMixStarts,
    totalFreePlayStarts,
    devices,
    features,
    notes,
    gameRows,
    watchlist,
    trickySubtypes,
    errors,
    totalErrors,
  };
}

export function formatAggregateMarkdown(agg) {
  const lines = [
    `# Daily Thinking Studio — Usage Insights (${agg.snapshotCount} ${agg.snapshotCount === 1 ? 'snapshot' : 'snapshots'})`,
    '',
    `- **Active learners:** ${agg.learnerCount} (T1: ${agg.learnersByTier[1]}, T2: ${agg.learnersByTier[2]}, T3: ${agg.learnersByTier[3]}, T4: ${agg.learnersByTier[4]})`,
    `- **Sessions:** ${agg.totalSessionsStarted} started · ${agg.totalSessionsCompleted} completed${agg.completionPct !== null ? ` (${agg.completionPct}%)` : ''} · ${agg.totalSessionsAbandoned} exited early`,
    `- **Rounds logged:** ${agg.totalRounds} · **Gold-star days:** ${agg.totalDays} · **Runtime errors:** ${agg.totalErrors}`,
    `- **Mix split:** Daily Mix ${agg.totalDailyMixStarts} · Bonus Mix ${agg.totalBonusMixStarts} · Free Play ${agg.totalFreePlayStarts}`,
    `- **Scaffolding:** ${agg.totalTips} tips · ${agg.totalWorked} Show-Me-How walkthroughs · Reflections: ${agg.totalReflectGood} strategy / ${agg.totalReflectGuess} guessed`,
    `- **Devices:** Phone ${agg.devices.phone} · Tablet ${agg.devices.tablet} · Desktop ${agg.devices.desktop} · Installed PWA: ${agg.devices.pwa}`,
  ];

  if (agg.notes.length > 0) {
    lines.push('', '## Friend Notes');
    for (const n of agg.notes) lines.push(`- ${n}`);
  }

  if (agg.gameRows.length > 0) {
    lines.push(
      '',
      '## Per-Game Funnel & Calibration',
      '| Game | Started | Done | Drop-off | 1st-Try % | Median | Tips/Walk | Status |',
      '| :--- | ---: | ---: | :--- | ---: | ---: | ---: | :--- |'
    );
    for (const r of agg.gameRows) {
      const dropStr = r.abandoned > 0 ? `${r.abandoned}${r.topDropRound ? ` (R${r.topDropRound})` : ''}` : '0';
      lines.push(
        `| ${r.title} | ${r.started} | ${r.completed} | ${dropStr} | ${r.firstTryPct !== null ? `${r.firstTryPct}%` : '—'} | ${r.medianSec ? `${r.medianSec}s` : '—'} | ${r.tips}/${r.worked} | ${r.statusLabel} |`
      );
    }
  }

  if (agg.trickySubtypes.length > 0) {
    lines.push('', '## Tricky Subtypes (<75% 1st-Try)');
    for (const s of agg.trickySubtypes.slice(0, 12)) {
      lines.push(`- **${s.title}** (T${s.tier} · \`${s.subtype}\`): ${s.firstTryPct}% 1st-try across ${s.total} rounds${s.medianSec ? ` (${s.medianSec}s median)` : ''}`);
    }
  }

  if (agg.errors.length > 0) {
    lines.push('', '## Runtime Errors');
    for (const e of agg.errors) lines.push(`- (${e.count}x) \`${e.message}\``);
  }

  return lines.join('\n');
}
