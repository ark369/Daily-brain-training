/**
 * Structural, PWA & Cross-File Integrity Verification Suite
 * Catches high-frequency regressions that unit/generator tests miss:
 * - sw.js APP_SHELL precache drift (missing new files or stale deleted paths)
 * - manifest.webmanifest & index.html broken local asset paths
 * - Game registry parity across js/games/index.js, js/adaptive.js, and js/avatars.js
 * - Broken relative ES module imports across js/ and tests/
 * - Leftover retired Rule Switcher CSS selectors
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES, PILLARS } from '../js/games/index.js';
import { GAME_PROFILES, getParentCoachingInsights } from '../js/adaptive.js';
import { GAME_ICONS } from '../js/avatars.js';
import { loadState } from '../js/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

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

function walkFiles(relDir, predicate = () => true) {
  const results = [];
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return results;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const relPath = path.posix.join(relDir.replaceAll('\\', '/'), entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(relPath, predicate));
    } else if (predicate(relPath)) {
      results.push(relPath);
    }
  }
  return results.sort();
}

// 1. Service Worker APP_SHELL parity & cache version check
check('sw.js CACHE_NAME is valid and APP_SHELL matches all runtime assets on disk 1:1', () => {
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const cacheMatch = swSrc.match(/const\s+CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(cacheMatch && /^dts-shell-v\d+$/.test(cacheMatch[1]), 'sw.js must define CACHE_NAME as dts-shell-v<N>');

  const arrayMatch = swSrc.match(/const\s+APP_SHELL\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(arrayMatch, 'sw.js must define const APP_SHELL = [...]');
  const shellEntries = [...arrayMatch[1].matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  assert.ok(shellEntries.includes('./'), 'APP_SHELL must include "./"');

  // No duplicate entries
  assert.equal(new Set(shellEntries).size, shellEntries.length, 'APP_SHELL contains duplicate entries');

  // Every listed file exists on disk
  for (const entry of shellEntries) {
    if (entry === './') continue;
    const rel = entry.slice(2);
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `sw.js APP_SHELL references missing file: ${entry}`);
  }

  // Every runtime file on disk is cached in APP_SHELL
  const runtimeFiles = [
    './index.html',
    './manifest.webmanifest',
    ...walkFiles('assets').map((f) => `./${f}`),
    ...walkFiles('css', (f) => f.endsWith('.css')).map((f) => `./${f}`),
    ...walkFiles('js', (f) => f.endsWith('.js')).map((f) => `./${f}`),
  ];
  const shellSet = new Set(shellEntries);
  const missingFromSw = runtimeFiles.filter((f) => !shellSet.has(f));
  assert.deepEqual(
    missingFromSw,
    [],
    `Runtime files missing from sw.js APP_SHELL (offline PWA will break): ${missingFromSw.join(', ')}`
  );
});

// 2. manifest.webmanifest validity & icon files
check('manifest.webmanifest is valid JSON and all icon paths exist on disk', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(raw);
  assert.ok(manifest.name && manifest.short_name, 'manifest must have name and short_name');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'manifest must list icons');
  for (const icon of manifest.icons) {
    assert.ok(icon.src && icon.src.startsWith('./'), `Icon src should be relative: ${icon.src}`);
    const rel = icon.src.slice(2);
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Manifest icon missing on disk: ${icon.src}`);
  }
});

// 3. index.html local asset references & CSS coverage / brace balance
check('index.html references valid local assets, loads all css/ stylesheets, and every CSS file has balanced braces', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const localRefs = [...html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(localRefs.length >= 6, 'Expected local asset references in index.html');
  for (const ref of localRefs) {
    const clean = ref.split('?')[0].split('#')[0];
    const rel = clean.slice(2);
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `index.html references missing local asset: ${ref}`);
  }

  const linkedCss = new Set(
    [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="(\.\/[^"]+\.css)"/g)].map((m) => m[1])
  );
  const diskCss = walkFiles('css', (f) => f.endsWith('.css'));
  for (const relCss of diskCss) {
    assert.ok(linkedCss.has(`./${relCss}`), `Stylesheet ./${relCss} exists on disk but is not linked in index.html`);
    const content = fs.readFileSync(path.join(ROOT, relCss), 'utf8');
    let depth = 0;
    let inComment = false;
    for (let i = 0; i < content.length; i++) {
      if (!inComment && content[i] === '/' && content[i + 1] === '*') { inComment = true; i += 1; continue; }
      if (inComment && content[i] === '*' && content[i + 1] === '/') { inComment = false; i += 1; continue; }
      if (!inComment) {
        if (content[i] === '{') depth += 1;
        else if (content[i] === '}') depth -= 1;
        assert.ok(depth >= 0, `Unmatched closing brace "}" in ${relCss}`);
      }
    }
    assert.equal(depth, 0, `Unbalanced braces in ${relCss} (final depth=${depth})`);
  }
});

// 4. Game module discovery & cross-module registry parity
check('All game files in js/games/ are registered and synchronized across index.js, adaptive.js, and avatars.js', () => {
  const pillarIds = new Set(PILLARS.map((p) => p.id));
  const diskGameFiles = walkFiles('js/games', (f) => f.endsWith('.js'))
    .map((f) => path.posix.basename(f))
    .filter((name) => name !== 'index.js' && name !== 'utils.js');

  assert.equal(
    diskGameFiles.length,
    GAMES.length,
    `Mismatch between game modules on disk (${diskGameFiles.length}) and GAMES registry (${GAMES.length})`
  );

  const indexSrc = fs.readFileSync(path.join(ROOT, 'js/games/index.js'), 'utf8');
  for (const file of diskGameFiles) {
    assert.ok(
      indexSrc.includes(`'./${file}'`),
      `Game file js/games/${file} is not imported in js/games/index.js`
    );
  }

  const seenIds = new Set();
  const sampleProfile = loadState().profiles[0];
  const insights = getParentCoachingInsights(sampleProfile, GAMES, '2026-12-21');
  const levelMap = new Map(insights.gameLevels.map((g) => [g.gameId, g]));

  for (const game of GAMES) {
    assert.ok(game.meta && typeof game.meta === 'object', 'Game missing exported meta');
    const { id, title, pillar, pillarLabel, shortDesc, scienceNote, timed } = game.meta;
    assert.ok(id && typeof id === 'string', 'Game meta.id must be a non-empty string');
    assert.ok(!seenIds.has(id), `Duplicate game id: ${id}`);
    seenIds.add(id);

    assert.ok(title && typeof title === 'string', `${id}: missing meta.title`);
    assert.ok(pillarIds.has(pillar), `${id}: invalid pillar "${pillar}"`);
    assert.ok(pillarLabel && typeof pillarLabel === 'string', `${id}: missing meta.pillarLabel`);
    assert.ok(shortDesc && typeof shortDesc === 'string', `${id}: missing meta.shortDesc`);
    assert.ok(scienceNote && typeof scienceNote === 'string', `${id}: missing meta.scienceNote`);
    assert.equal(typeof timed, 'boolean', `${id}: meta.timed must be boolean`);
    assert.equal(typeof game.generateSession, 'function', `${id}: missing generateSession()`);
    assert.equal(typeof game.renderRound, 'function', `${id}: missing renderRound()`);
    if (game.renderWorkedExample !== undefined) {
      assert.equal(typeof game.renderWorkedExample, 'function', `${id}: renderWorkedExample must be a function`);
    }

    // adaptive.js GAME_PROFILES parity
    const prof = GAME_PROFILES[id];
    assert.ok(prof, `${id}: missing entry in js/adaptive.js GAME_PROFILES`);
    assert.equal(prof.pillar, pillar, `${id}: GAME_PROFILES pillar mismatch (${prof.pillar} vs ${pillar})`);
    assert.ok(['light', 'medium', 'heavy'].includes(prof.weight), `${id}: invalid GAME_PROFILES weight`);
    assert.ok(typeof prof.mins === 'number' && prof.mins > 0, `${id}: invalid GAME_PROFILES mins`);

    // avatars.js custom icon parity
    assert.ok(
      typeof GAME_ICONS[id] === 'string' && GAME_ICONS[id].includes('<svg'),
      `${id}: missing custom SVG icon in js/avatars.js GAME_ICONS`
    );

    // Parent coaching insights coverage
    assert.ok(levelMap.has(id), `${id}: missing from getParentCoachingInsights().gameLevels`);
  }

  // Ensure GAME_PROFILES and GAME_ICONS don't have stale/orphaned game IDs
  for (const id of Object.keys(GAME_PROFILES)) {
    assert.ok(seenIds.has(id), `Stale game id "${id}" in js/adaptive.js GAME_PROFILES`);
  }
  for (const id of Object.keys(GAME_ICONS)) {
    assert.ok(seenIds.has(id), `Stale game id "${id}" in js/avatars.js GAME_ICONS`);
  }
});

// 5. All relative ES imports across js/ and tests/ resolve to real files
check('Every relative ES import in js/ and tests/ resolves to an existing file', () => {
  const codeFiles = [
    ...walkFiles('js', (f) => f.endsWith('.js')),
    ...walkFiles('tests', (f) => f.endsWith('.mjs') || f.endsWith('.js')),
  ];
  const importRe = /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  for (const relFile of codeFiles) {
    const absFile = path.join(ROOT, relFile);
    const src = fs.readFileSync(absFile, 'utf8');
    for (const match of src.matchAll(importRe)) {
      const spec = match[1];
      const target = path.resolve(path.dirname(absFile), spec);
      assert.ok(
        fs.existsSync(target),
        `Broken relative import "${spec}" in ${relFile} (resolved to ${path.relative(ROOT, target)})`
      );
    }
  }
});

// 6. Zero dead Rule Switcher CSS selectors remain
check('Retired Rule Switcher CSS classes do not exist in css/', () => {
  const cssFiles = walkFiles('css', (f) => f.endsWith('.css'));
  const retiredSelectors = ['.rule-banner', '.token-card', '.pattern-row', '.pattern-tile', '.pattern-matrix'];
  for (const relFile of cssFiles) {
    const src = fs.readFileSync(path.join(ROOT, relFile), 'utf8');
    for (const sel of retiredSelectors) {
      assert.equal(src.includes(sel), false, `Dead retired selector "${sel}" found in ${relFile}`);
    }
  }
});

// 7. Zero external runtime/build dependencies in package.json (if present)
check('Repository stays zero-dependency (no runtime or dev dependencies)', () => {
  const pkgPath = path.join(ROOT, 'package.json');
  if (!fs.existsSync(pkgPath)) return;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const deps = Object.keys(pkg.dependencies || {});
  const devDeps = Object.keys(pkg.devDependencies || {});
  assert.deepEqual(deps, [], 'Expected zero runtime dependencies');
  assert.deepEqual(devDeps, [], 'Expected zero dev dependencies');
});

// 8. AI workspace scaffolding hygiene (AGENTS.md budget & Antigravity SKILL.md frontmatter)
check('AGENTS.md stays within 24KB context cap and all .agents/skills/*/SKILL.md have valid frontmatter', () => {
  const agentsPath = path.join(ROOT, 'AGENTS.md');
  assert.ok(fs.existsSync(agentsPath), 'Root AGENTS.md must exist');
  const agentsBytes = fs.statSync(agentsPath).size;
  assert.ok(
    agentsBytes > 500 && agentsBytes <= 24000,
    `AGENTS.md must stay under Antigravity 24KB per-file rule limit (got ${agentsBytes} bytes)`
  );

  const skillsRoot = path.join(ROOT, '.agents', 'skills');
  assert.ok(fs.existsSync(skillsRoot), '.agents/skills directory must exist');
  const skillDirs = fs
    .readdirSync(skillsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  assert.ok(skillDirs.length >= 1, 'Expected at least one workspace skill under .agents/skills/');

  for (const dir of skillDirs) {
    const skillFile = path.join(skillsRoot, dir, 'SKILL.md');
    assert.ok(fs.existsSync(skillFile), `Missing SKILL.md in .agents/skills/${dir}`);
    const content = fs.readFileSync(skillFile, 'utf8');
    const fm = content.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(fm, `.agents/skills/${dir}/SKILL.md must start with YAML frontmatter`);
    assert.ok(/^name:\s*[a-z0-9-]+/m.test(fm[1]), `.agents/skills/${dir}/SKILL.md missing valid lowercase hyphenated name`);
    assert.ok(/^description:\s*\S+/m.test(fm[1]), `.agents/skills/${dir}/SKILL.md missing description`);
  }
});

console.log(`ALL ${passed} APP INTEGRITY & PWA CHECKS PASSED!`);
