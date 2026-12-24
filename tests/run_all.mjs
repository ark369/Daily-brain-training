/**
 * Unified Zero-Dependency Verification Runner for Daily Thinking Studio.
 * Runs syntax checks on every JS/MJS file followed by all 4 test suites.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function walkJsFiles(relDir) {
  const out = [];
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return out;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = path.join(relDir, entry.name);
    if (entry.isDirectory()) out.push(...walkJsFiles(rel));
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) out.push(rel);
  }
  return out.sort();
}

const t0 = Date.now();

// 1. Fast syntax check across all runtime and test JS/MJS files
const jsFiles = ['sw.js', ...walkJsFiles('js'), ...walkJsFiles('tests')];
for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', path.join(ROOT, file)], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}
console.log(`ALL ${jsFiles.length} JS/MJS FILES PASSED SYNTAX CHECK!`);

// 2. Run all verification suites sequentially
const suites = [
  'tests/verify_app_integrity.mjs',
  'tests/verify_generators.mjs',
  'tests/verify_sync_merge.mjs',
  'tests/verify_telemetry.mjs',
  'tests/verify_ui_smoke.mjs',
  'tests/verify_performance.mjs',
];

for (const suite of suites) {
  execFileSync(process.execPath, [path.join(ROOT, suite)], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
console.log(`\nALL VERIFICATION SUITES PASSED in ${elapsedSec}s!`);
