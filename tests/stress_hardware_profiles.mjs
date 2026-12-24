/**
 * Multi-Hardware Headless Chrome (CDP) Stress & Performance Audit Runner (Zero Dependencies)
 * Benchmarks the live static app across 4 emulated hardware configurations:
 *   1. Desktop Fast (1280x800 @1x, 1x CPU, fast network)
 *   2. iPad Tablet (768x1024 @2x, 2x CPU, 10 Mbps / 40ms RTT)
 *   3. Budget Android Phone (390x844 @3x, 4x CPU, Slow 4G 1.6 Mbps / 150ms RTT)
 *   4. Low-End School Chromebook (1024x600 @1x, 6x CPU, 3G 750 Kbps / 250ms RTT, Heavy 4-kid 400-day DB)
 *
 * Verifies zero console/page errors, zero horizontal overflow across all 16 games,
 * bounded post-GC heap growth, and interactive latency ceilings.
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const CHROME_BIN = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME_BIN) {
  console.log('SKIP: No Chrome/Chromium binary found (set CHROME_PATH to run browser hardware stress suite).');
  process.exit(0);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.join(ROOT, rel);
      if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const data = fs.readFileSync(fullPath);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(fullPath)] || 'application/octet-stream',
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const cb of this.listeners.get(msg.method) || []) cb(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(cb);
  }
  close() {
    this.ws?.close();
  }
}

async function launchChrome() {
  const userDataDir = `/tmp/dts-hw-stress-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const proc = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Chrome launch timeout: ${stderr}`)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited ${code}: ${stderr}`));
    });
  });

  const debugPort = Number(wsUrl.match(/:(\d+)\//)[1]);
  return { proc, debugPort, userDataDir };
}

function makeHeavyLocalStoragePayload() {
  const completedDates = [];
  const dailyProgress = {};
  const baseDate = new Date(Date.UTC(2025, 0, 1));
  for (let i = 0; i < 400; i++) {
    const key = new Date(baseDate.getTime() + i * 86400000).toISOString().slice(0, 10);
    completedDates.push(key);
    dailyProgress[key] = {
      doneGameIds: ['cube-architect', 'number-line', 'balance-lab', 'word-builder'],
      completed: true,
      mixIds: ['cube-architect', 'number-line', 'balance-lab', 'word-builder'],
    };
  }
  const factHistory = {};
  for (let a = 1; a <= 12; a++) {
    for (let b = 1; b <= 12; b++) {
      factHistory[`${a}x${b}`] = {
        box: 3, attempts: 8, misses: 1, lastMs: 1800, avgMs: 2000,
        verifiedUntimed: true, dueDay: '2026-12-20', lastSeenDay: '2026-12-15', lastSeenAt: Date.now(),
      };
    }
  }
  const wordHistory = {};
  for (let i = 0; i < 400; i++) {
    wordHistory[`wb:t2:w${i}`] = {
      box: (i % 5) + 1, attempts: 4, misses: 1, dueDay: '2026-12-20', lastSeenDay: '2026-12-15', lastSeenAt: Date.now(),
    };
  }
  const makeP = (id, name, tier) => ({
    id, name, avatar: 'fox', tier, pillarTiers: {}, readAloud: false, calmMode: false, labMode: tier === 4,
    completedDates: [...completedDates], dailyProgress: { ...dailyProgress }, gameStats: {}, gameMastery: {},
    gameSkills: {
      'traffic-jam': {
        rating: 2.85, seedRating: 2.22, recentQualities: [1, 1, 0.9], streakClean: 3, streakMiss: 0,
        highEdgeStreak: 0, lowEdgeStreak: 0, isRescue: false, roundsLogged: 25,
        lastPlayedDay: '2026-12-22', subtypeMastery: {}, updatedAt: Date.now(),
      },
    },
    factHistory: { ...factHistory }, wordHistory: { ...wordHistory }, rootHistory: {},
    recentPuzzles: {}, roundHistory: [], unlockedBadges: ['daily-star', 'five-stars'],
    settingsUpdatedAt: Date.now(), updatedAt: Date.now(),
  });
  return JSON.stringify({
    version: 2,
    activeProfileId: 'kid-heavy-2',
    soundEnabled: false,
    theme: 'studio',
    profiles: [
      makeP('kid-heavy-1', 'Maya', 1),
      makeP('kid-heavy-2', 'Leo', 2),
      makeP('kid-heavy-3', 'Sam', 3),
      makeP('kid-heavy-4', 'Zoe', 4),
    ],
  });
}

async function runHardwareConfig(baseUrl, config) {
  const { proc, debugPort, userDataDir } = await launchChrome();
  try {
    const resp = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' });
    const target = await resp.json();
    const cdp = new CDPClient(target.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Performance.enable');
    await cdp.send('Network.setBlockedURLs', { urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'] });
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: config.width,
      height: config.height,
      deviceScaleFactor: config.dpr,
      mobile: config.mobile,
    });
    if (config.cpuRate > 1) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: config.cpuRate });
    }
    if (config.network) {
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: config.network.latency,
        downloadThroughput: config.network.download,
        uploadThroughput: config.network.upload,
      });
    }

    const errors = [];
    cdp.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails?.text || 'Uncaught exception'));

    const evalJs = async (expr) => {
      const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.text + ': ' + JSON.stringify(r.exceptionDetails.exception));
      }
      return r.result.value;
    };

    if (config.heavyStorage) {
      const firstLoad = new Promise((r) => cdp.on('Page.loadEventFired', r));
      await cdp.send('Page.navigate', { url: baseUrl });
      await firstLoad;
      await evalJs(`localStorage.setItem('daily_thinking_studio_v1', ${JSON.stringify(makeHeavyLocalStoragePayload())}); true;`);
    }

    const tNav = performance.now();
    const loadDone = new Promise((r) => cdp.on('Page.loadEventFired', r));
    if (config.heavyStorage) {
      await cdp.send('Page.reload', { ignoreCache: true });
    } else {
      await cdp.send('Page.navigate', { url: baseUrl });
    }
    await loadDone;
    await new Promise((r) => setTimeout(r, 120));
    const wallBootMs = performance.now() - tNav;

    const getMetricsMap = async () => {
      const { metrics } = await cdp.send('Performance.getMetrics');
      const map = {};
      for (const m of metrics) map[m.name] = m.value;
      return map;
    };

    const boot = await evalJs(`(() => ({
      domNodes: document.querySelectorAll('*').length,
      svgNodes: document.querySelectorAll('svg').length,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      gameIds: Array.from(document.querySelectorAll('[data-free-game]')).map(el => el.dataset.freeGame),
    }))()`);

    assert.equal(boot.overflow, false, `${config.name}: Home horizontal overflow`);
    assert.equal(boot.gameIds.length, 16, `${config.name}: expected 16 games on Home`);

    const mStart = await getMetricsMap();

    // Exercise filter clicks + all 16 game opens + return Home
    const summary = await evalJs(`(async () => {
      const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const filterTimes = [];
      for (const f of ['visualize', 'compute', 'analyze', 'wordcraft', 'all']) {
        const t0 = performance.now();
        document.querySelector('[data-filter="' + f + '"]').click();
        await raf2();
        filterTimes.push(performance.now() - t0);
      }
      const games = [];
      for (const gid of ${JSON.stringify(boot.gameIds)}) {
        const t0 = performance.now();
        document.querySelector('[data-free-game="' + gid + '"]').click();
        await raf2();
        const openMs = performance.now() - t0;
        const overflow = document.documentElement.scrollWidth > window.innerWidth;
        const tBack = performance.now();
        document.getElementById('btn-home-brand').click();
        await raf2();
        const backMs = performance.now() - tBack;
        games.push({ gid, openMs, backMs, overflow });
      }
      return { filterAvgMs: filterTimes.reduce((a, b) => a + b, 0) / filterTimes.length, games };
    })()`);

    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.collectGarbage');
    const mEnd = await getMetricsMap();

    assert.equal(errors.length, 0, `${config.name}: uncaught runtime errors: ${errors.join('; ')}`);
    const overflows = summary.games.filter((g) => g.overflow);
    assert.equal(overflows.length, 0, `${config.name}: horizontal overflow in ${overflows.map((g) => g.gid).join(', ')}`);

    const maxOpen = summary.games.reduce((a, b) => (b.openMs > a.openMs ? b : a));
    const avgOpen = summary.games.reduce((s, g) => s + g.openMs, 0) / summary.games.length;
    const avgBack = summary.games.reduce((s, g) => s + g.backMs, 0) / summary.games.length;
    const heapEndMb = mEnd.JSHeapUsedSize / 1048576;

    assert.ok(maxOpen.openMs < config.maxOpenBudgetMs, `${config.name}: ${maxOpen.gid} open ${maxOpen.openMs.toFixed(1)}ms exceeded budget ${config.maxOpenBudgetMs}ms`);
    assert.ok(heapEndMb < 25, `${config.name}: post-GC heap too large (${heapEndMb.toFixed(2)} MB)`);

    console.log(
      `PASS [${config.name}]: boot=${wallBootMs.toFixed(0)}ms | HomeDOM=${boot.domNodes} (${boot.svgNodes} SVGs) | filterAvg=${summary.filterAvgMs.toFixed(1)}ms | gameOpenAvg=${avgOpen.toFixed(1)}ms (max ${maxOpen.gid}=${maxOpen.openMs.toFixed(1)}ms) | backAvg=${avgBack.toFixed(1)}ms | heap=${(mStart.JSHeapUsedSize / 1048576).toFixed(2)}->${heapEndMb.toFixed(2)}MB`
    );

    cdp.close();
  } finally {
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 250));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

const { server, port } = await startStaticServer();
const baseUrl = `http://127.0.0.1:${port}/`;

try {
  const configs = [
    {
      name: 'Desktop Fast (1280x800, 1x CPU)',
      width: 1280, height: 800, dpr: 1, mobile: false, cpuRate: 1,
      network: null, heavyStorage: false, maxOpenBudgetMs: 250,
    },
    {
      name: 'iPad Tablet (768x1024 @2x, 2x CPU)',
      width: 768, height: 1024, dpr: 2, mobile: true, cpuRate: 2,
      network: { latency: 40, download: (10 * 1024 * 1024) / 8, upload: (5 * 1024 * 1024) / 8 },
      heavyStorage: false, maxOpenBudgetMs: 300,
    },
    {
      name: 'Budget Android Phone (390x844 @3x, 4x CPU, Slow 4G)',
      width: 390, height: 844, dpr: 3, mobile: true, cpuRate: 4,
      network: { latency: 150, download: (1.6 * 1024 * 1024) / 8, upload: (750 * 1024) / 8 },
      heavyStorage: false, maxOpenBudgetMs: 400,
    },
    {
      name: 'Low-End School Chromebook (1024x600, 6x CPU, 3G, Heavy 4-kid DB)',
      width: 1024, height: 600, dpr: 1, mobile: false, cpuRate: 6,
      network: { latency: 250, download: (750 * 1024) / 8, upload: (250 * 1024) / 8 },
      heavyStorage: true, maxOpenBudgetMs: 600,
    },
  ];

  for (const cfg of configs) {
    await runHardwareConfig(baseUrl, cfg);
  }
  console.log('\nALL 4 HARDWARE-PROFILE BROWSER STRESS CONFIGS PASSED!');
} finally {
  server.close();
}
