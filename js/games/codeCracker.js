/**
 * Code Cracker (Analyze Pillar — Active Hypothesis Testing / Mastermind & Zoombinis Style)
 * Trains scientific experimentation and combinatorial elimination using colorblind-safe
 * Color + Icon studio tokens, plus a live "Possible Codes Left" information meter!
 * - Tier 1 (Sprout): 3 slots, 4 icons, no duplicates, direct per-slot ✓/↔/· feedback.
 * - Tier 2 (Explorer): 3 slots, 5 icons, no duplicates, classic summary pegs (● Exact, ○ Moved).
 * - Tier 3 (Challenger): 4 slots, 6 icons, no duplicates, classic summary pegs.
 * - Tier 4 (Trailblazer): 4 slots, 6 icons, DUPLICATES ALLOWED (1,296 codes!), classic summary pegs!
 */

import { pickOne, shuffle } from './utils.js';
import { getRecentPuzzleSigs, recordRecentPuzzleSigs } from '../storage.js';

export const meta = {
  id: 'code-cracker',
  title: 'Code Cracker',
  pillar: 'analyze',
  pillarLabel: 'Analyze',
  shortDesc: 'Test symbols and crack the secret vault code!',
  scienceNote: 'Mastermind-style deduction uniquely trains active hypothesis testing and information gathering.',
  timed: false,
};

export const TOKENS = [
  {
    id: 'star',
    label: 'Coral Star',
    short: 'Star',
    bg: '#E46B49',
    border: '#9C3B1F',
    svg: `<path d="M24 7L28.5 17.5L40 18.8L31.2 26.2L33.8 37.5L24 31.5L14.2 37.5L16.8 26.2L8 18.8L19.5 17.5Z" fill="#FFFDF8" stroke="#7A2A12" stroke-width="1.8" stroke-linejoin="round"/>`,
  },
  {
    id: 'drop',
    label: 'Teal Drop',
    short: 'Drop',
    bg: '#2E9690',
    border: '#195E5A',
    svg: `<path d="M24 8C24 8 36 21 36 29A12 12 0 1 1 12 29C12 21 24 8 24 8Z" fill="#FFFDF8" stroke="#144E4A" stroke-width="1.8" stroke-linejoin="round"/>`,
  },
  {
    id: 'sun',
    label: 'Gold Sun',
    short: 'Sun',
    bg: '#E9A825',
    border: '#9E6D08',
    svg: `<circle cx="24" cy="24" r="9" fill="#FFFDF8" stroke="#855804" stroke-width="1.8"/><g stroke="#FFFDF8" stroke-width="2.6" stroke-linecap="round"><line x1="24" y1="6" x2="24" y2="11"/><line x1="24" y1="37" x2="24" y2="42"/><line x1="6" y1="24" x2="11" y2="24"/><line x1="37" y1="24" x2="42" y2="24"/><line x1="11.5" y1="11.5" x2="15" y2="15"/><line x1="33" y1="33" x2="36.5" y2="36.5"/><line x1="36.5" y1="11.5" x2="33" y2="15"/><line x1="15" y1="33" x2="11.5" y2="36.5"/></g>`,
  },
  {
    id: 'moon',
    label: 'Plum Moon',
    short: 'Moon',
    bg: '#7D5BA6',
    border: '#4E3470',
    svg: `<path d="M29 10A14 14 0 1 0 36 33A11 11 0 1 1 29 10Z" fill="#FFFDF8" stroke="#422961" stroke-width="1.8" stroke-linejoin="round"/>`,
  },
  {
    id: 'leaf',
    label: 'Sage Clover',
    short: 'Clover',
    bg: '#3F9B5F',
    border: '#216338',
    svg: `<circle cx="24" cy="15" r="6.5" fill="#FFFDF8"/><circle cx="15.5" cy="24" r="6.5" fill="#FFFDF8"/><circle cx="32.5" cy="24" r="6.5" fill="#FFFDF8"/><path d="M24 25V39" stroke="#FFFDF8" stroke-width="3.4" stroke-linecap="round"/>`,
  },
  {
    id: 'gem',
    label: 'Sky Diamond',
    short: 'Diamond',
    bg: '#3B82C4',
    border: '#205182',
    svg: `<polygon points="24,7 39,24 24,41 9,24" fill="#FFFDF8" stroke="#18436E" stroke-width="1.8" stroke-linejoin="round"/>`,
  },
];

const TOKEN_MAP = Object.fromEntries(TOKENS.map((t) => [t.id, t]));

export function evaluateCodeGuess(secret, guess) {
  const n = secret.length;
  const slotStatus = Array(n).fill('absent');
  const remSecret = {};
  let exact = 0;

  for (let i = 0; i < n; i++) {
    if (guess[i] === secret[i]) {
      exact += 1;
      slotStatus[i] = 'exact';
    } else {
      remSecret[secret[i]] = (remSecret[secret[i]] || 0) + 1;
    }
  }

  let misplaced = 0;
  for (let i = 0; i < n; i++) {
    if (slotStatus[i] === 'exact') continue;
    const tok = guess[i];
    if (remSecret[tok] > 0) {
      misplaced += 1;
      remSecret[tok] -= 1;
      slotStatus[i] = 'misplaced';
    }
  }

  return { exact, misplaced, slotStatus, solved: exact === n };
}

/**
 * Counts how many codes from the tier's valid search space remain 100% consistent
 * with every guess + feedback observed so far! (At most 6^4 = 1,296 checks -> < 0.4ms!)
 */
export function countConsistentCodes(paletteIds, slots, allowDuplicates, history, feedbackMode = 'summary') {
  let count = 0;
  const cur = [];
  const used = new Set();

  function matchesAll(candidate) {
    for (const h of history) {
      const ev = evaluateCodeGuess(candidate, h.guess);
      if (feedbackMode === 'per-slot') {
        for (let i = 0; i < slots; i++) {
          if (ev.slotStatus[i] !== h.eval.slotStatus[i]) return false;
        }
      } else if (ev.exact !== h.eval.exact || ev.misplaced !== h.eval.misplaced) {
        return false;
      }
    }
    return true;
  }

  function dfs() {
    if (cur.length === slots) {
      if (matchesAll(cur)) count += 1;
      return;
    }
    for (const id of paletteIds) {
      if (!allowDuplicates && used.has(id)) continue;
      cur.push(id);
      if (!allowDuplicates) used.add(id);
      dfs();
      cur.pop();
      if (!allowDuplicates) used.delete(id);
    }
  }

  dfs();
  return count;
}

/**
 * Checks whether a candidate code is logically consistent with every earlier guess in `history`.
 * Returns the 0-based index of the FIRST contradicted history row, or -1 if consistent!
 */
export function findContradictedRowIndex(candidate, history, feedbackMode = 'summary') {
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const ev = evaluateCodeGuess(candidate, h.guess);
    if (feedbackMode === 'per-slot') {
      for (let s = 0; s < candidate.length; s++) {
        if (ev.slotStatus[s] !== h.eval.slotStatus[s]) return i;
      }
    } else if (ev.exact !== h.eval.exact || ev.misplaced !== h.eval.misplaced) {
      return i;
    }
  }
  return -1;
}

function makeCodeRound(tier, skill = null) {
  const isRescue = Boolean(skill?.isRescue);
  const cfg = {
    1: { slots: 3, paletteSize: 4, allowDuplicates: false, maxTries: isRescue ? 7 : 6, parTries: 4, feedbackMode: 'per-slot' },
    2: { slots: 3, paletteSize: 5, allowDuplicates: false, maxTries: isRescue ? 7 : 6, parTries: 4, feedbackMode: 'summary' },
    3: { slots: 4, paletteSize: 6, allowDuplicates: false, maxTries: isRescue ? 8 : 7, parTries: 5, feedbackMode: 'summary' },
    4: { slots: 4, paletteSize: 6, allowDuplicates: true, maxTries: isRescue ? 9 : 8, parTries: 6, feedbackMode: 'summary' },
  }[tier];

  const palette = TOKENS.slice(0, cfg.paletteSize);
  const paletteIds = palette.map((t) => t.id);

  let secret;
  if (!cfg.allowDuplicates) {
    secret = shuffle(paletteIds).slice(0, cfg.slots);
  } else {
    // Tier 4: ensure ~60% of codes actually use at least 1 repeated icon so duplicates truly matter!
    const wantDup = Math.random() < 0.65;
    for (let guard = 0; guard < 20; guard++) {
      const cand = Array.from({ length: cfg.slots }, () => pickOne(paletteIds));
      const uniqueCount = new Set(cand).size;
      if (!wantDup || (uniqueCount >= 2 && uniqueCount <= 3)) {
        secret = cand;
        break;
      }
    }
    if (!secret) secret = Array.from({ length: cfg.slots }, () => pickOne(paletteIds));
  }

  const totalSpace = cfg.allowDuplicates
    ? Math.pow(cfg.paletteSize, cfg.slots)
    : Array.from({ length: cfg.slots }, (_, i) => cfg.paletteSize - i).reduce((a, b) => a * b, 1);

  return {
    kind: 'code-cracker',
    subkind: `code-t${tier}`,
    tier,
    slots: cfg.slots,
    palette,
    paletteIds,
    allowDuplicates: cfg.allowDuplicates,
    maxTries: cfg.maxTries,
    parTries: cfg.parTries,
    feedbackMode: cfg.feedbackMode,
    totalSpace,
    secret,
    signature: `cc${tier}:${secret.join('-')}`,
    prompt:
      tier === 1
        ? 'Crack the 3-symbol Secret Code!'
        : tier === 4
          ? 'Crack the Master Code! (Repeats OK)'
          : 'Crack the Secret Vault Code!',
    speakPrompt:
      tier === 1
        ? 'Pick three symbols to test the vault code. A green check means right symbol and right spot. A gold arrow means right symbol in a different spot!'
        : `Build a ${cfg.slots}-symbol code and press Test Code! Solid green pegs mean right symbol in the right spot. Gold rings mean right symbol in the wrong spot.`,
    strategyTip:
      tier === 1
        ? 'Keep any symbol with a green ✓ in the exact same slot! Move any gold ↔ symbol to a different slot, and swap out gray symbols.'
        : tier === 4
          ? 'Test pairs like A-A-B-B first! That rapidly tells you how many of each symbol exist — even when duplicates are hiding in the code.'
          : 'Try 4 different symbols on Guess 1, then test the remaining symbols on Guess 2! Once you know WHICH symbols are in the code, focus on swapping their order.',
    workedSteps: [
      {
        label: 'Step 1 · Gather symbol facts',
        text: cfg.allowDuplicates
          ? 'Start with paired symbols (like A-A-B-B) to quickly count how many of each icon are in the vault.'
          : `Test ${cfg.slots} distinct symbols first, then test the unused symbols to identify which ones belong in the code.`,
      },
      {
        label: 'Step 2 · Cross-check every row',
        text: 'Before hitting Test Code, check that your new guess would produce the exact same ✓ and ↔ pegs on every earlier row!',
      },
    ],
    teachBack: `Explain your Code Cracker strategy: how did your first 2 guesses shrink ${totalSpace.toLocaleString()} possible codes down to just 1?`,
  };
}

export function generateSession(tier = 1, profile = null, skill = null) {
  const scopeKey = `code-cracker:${tier}`;
  const recentSigs = getRecentPuzzleSigs(profile, scopeKey);
  const sessionSigs = new Set();
  const rounds = [];

  for (let i = 0; i < 3; i++) {
    let chosen = null;
    let fallback = null;
    for (let a = 0; a < 20; a++) {
      const cand = makeCodeRound(tier, skill);
      if (!sessionSigs.has(cand.signature)) {
        fallback = cand;
        if (!recentSigs.includes(cand.signature)) {
          chosen = cand;
          break;
        }
      }
    }
    const r = chosen || fallback || makeCodeRound(tier, skill);
    sessionSigs.add(r.signature);
    rounds.push(r);
  }

  recordRecentPuzzleSigs(profile, scopeKey, Array.from(sessionSigs), 28);
  return rounds;
}

function renderTokenChip(tokId, size = 32) {
  const t = TOKEN_MAP[tokId];
  if (!t) return '';
  return `
    <span class="cc-tok-disc" style="background:${t.bg};border-color:${t.border};--tok-sz:${size}px;" title="${t.label}">
      <svg viewBox="0 0 48 48" aria-hidden="true">${t.svg}</svg>
    </span>
  `;
}

function describeContradiction(guess, guessNum, row, rowIdx, remaining, feedbackMode) {
  const rowNum = rowIdx + 1;
  const remLabel = remaining === 1 ? '1 code left' : `${remaining.toLocaleString()} left`;
  if (feedbackMode === 'per-slot') {
    for (let s = 0; s < row.guess.length; s++) {
      if (row.eval.slotStatus[s] === 'exact' && guess[s] !== row.guess[s]) {
        return `💡 Still ${remLabel} — Row #${rowNum} already showed ${TOKEN_MAP[row.guess[s]].short} belongs in Spot ${s + 1} (green ✓)!`;
      }
    }
    for (let s = 0; s < row.guess.length; s++) {
      if (row.eval.slotStatus[s] === 'absent' && guess.includes(row.guess[s])) {
        return `💡 Still ${remLabel} — Row #${rowNum} already ruled out ${TOKEN_MAP[row.guess[s]].short} (gray ·)!`;
      }
    }
    for (let s = 0; s < row.guess.length; s++) {
      if (row.eval.slotStatus[s] === 'misplaced') {
        if (guess[s] === row.guess[s]) {
          return `💡 Still ${remLabel} — on Row #${rowNum}, ${TOKEN_MAP[row.guess[s]].short} had ↔, so move it out of Spot ${s + 1}!`;
        }
        if (!guess.includes(row.guess[s])) {
          return `💡 Still ${remLabel} — on Row #${rowNum}, ${TOKEN_MAP[row.guess[s]].short} had ↔, so keep it in your code in a new spot!`;
        }
      }
    }
    return `💡 Still ${remLabel} — check Row #${rowNum}'s ✓ and ↔ clues to narrow it down!`;
  }

  const hypEv = evaluateCodeGuess(guess, row.guess);
  return `💡 Still ${remLabel} — Row #${rowNum} already ruled #${guessNum} out (if #${guessNum} were the secret, #${rowNum} would score ${hypEv.exact}✓ ${hypEv.misplaced}↔ instead of ${row.eval.exact}✓ ${row.eval.misplaced}↔).`;
}

export function renderRound(container, round, callbacks) {
  let solved = false;
  let hadFailLimit = false;
  let tryLimit = round.maxTries;
  const history = [];
  let draft = Array(round.slots).fill(null);
  let activeSlot = 0;
  let lastSubmittedIdx = -1;
  let coachRowIdx = -1;
  let coachNote = '';
  let coachTone = '';
  let zeroInfoGuesses = 0;
  let lastRemaining = round.totalSpace;

  const wrap = document.createElement('div');
  wrap.className = 'cc-wrap';
  wrap.style.setProperty('--cc-slots', String(round.slots));
  wrap.style.setProperty('--cc-pal-n', String(round.palette.length));

  const layout = document.createElement('div');
  layout.className = 'cc-layout';
  wrap.appendChild(layout);

  // Left / Primary Column: Vault Header + Legend + Column-Aligned Guess Board (History + Live Draft!)
  const boardCol = document.createElement('div');
  boardCol.className = 'cc-board-col';
  layout.appendChild(boardCol);

  const vaultBar = document.createElement('div');
  vaultBar.className = 'cc-vault-bar';
  boardCol.appendChild(vaultBar);

  const legend = document.createElement('div');
  legend.className = 'cc-legend';
  legend.innerHTML =
    round.feedbackMode === 'per-slot'
      ? `<span><strong class="cc-tag exact">✓</strong> Right spot</span>
         <span><strong class="cc-tag moved">↔</strong> Move</span>
         <span><strong class="cc-tag miss">·</strong> Miss</span>`
      : `<span><span class="cc-peg exact"></span> Exact</span>
         <span><span class="cc-peg moved"></span> Move</span>
         <span class="cc-rule-tag">${round.allowDuplicates ? 'Repeats OK' : 'All unique'}</span>`;
  boardCol.appendChild(legend);

  const boardList = document.createElement('div');
  boardList.className = 'cc-board';
  boardCol.appendChild(boardList);

  const coachBanner = document.createElement('div');
  coachBanner.className = 'cc-coach-banner';
  coachBanner.setAttribute('role', 'status');
  coachBanner.setAttribute('aria-live', 'polite');
  coachBanner.hidden = true;
  boardCol.appendChild(coachBanner);

  const limitBanner = document.createElement('div');
  limitBanner.className = 'cc-limit-banner';
  limitBanner.hidden = true;
  boardCol.appendChild(limitBanner);

  // Right / Bottom Dock: Symbol Picker + Actions
  const dock = document.createElement('div');
  dock.className = 'cc-dock';
  layout.appendChild(dock);

  function clearCoach() {
    coachRowIdx = -1;
    coachNote = '';
    coachTone = '';
  }

  function clearDupCoach() {
    if (coachTone === 'dup') {
      clearCoach();
    }
  }

  function findNextEmptySlot(startFrom = 0) {
    for (let offset = 0; offset < round.slots; offset++) {
      const idx = (startFrom + offset) % round.slots;
      if (draft[idx] === null) return idx;
    }
    return -1;
  }

  function addTokenToDraft(tokId) {
    if (solved || !limitBanner.hidden) return;
    const targetIdx = draft[activeSlot] === null ? activeSlot : findNextEmptySlot(activeSlot);
    if (targetIdx === -1) return;

    if (!round.allowDuplicates && draft.includes(tokId)) {
      callbacks.onRetry('Each icon can only appear ONCE in this tier — pick a different icon!');
      return;
    }

    callbacks.playClick();
    clearDupCoach();
    draft[targetIdx] = tokId;
    const nextEmpty = findNextEmptySlot(targetIdx + 1);
    activeSlot = nextEmpty !== -1 ? nextEmpty : targetIdx;
    draw();
  }

  function copyLastGuess() {
    if (solved || !limitBanner.hidden || history.length === 0) return;
    callbacks.playClick();
    clearDupCoach();
    draft = history[history.length - 1].guess.slice();
    activeSlot = round.slots - 1;
    draw();
  }

  function clearDraft() {
    if (solved || !limitBanner.hidden || draft.every((x) => x === null)) return;
    callbacks.playClick();
    clearDupCoach();
    draft = Array(round.slots).fill(null);
    activeSlot = 0;
    draw();
  }

  function backspaceDraft() {
    if (solved || !limitBanner.hidden) return;
    if (draft[activeSlot] !== null) {
      callbacks.playClick();
      clearDupCoach();
      draft[activeSlot] = null;
      draw();
      return;
    }
    for (let i = round.slots - 1; i >= 0; i--) {
      if (draft[i] !== null) {
        callbacks.playClick();
        clearDupCoach();
        draft[i] = null;
        activeSlot = i;
        draw();
        return;
      }
    }
  }

  function submitDraft() {
    if (solved || !limitBanner.hidden || draft.includes(null)) return;

    // Only guard against accidentally re-submitting an exact identical previous row
    const dupIdx = history.findIndex((h) => h.guess.every((tok, idx) => tok === draft[idx]));
    if (dupIdx !== -1) {
      callbacks.playRetry();
      coachRowIdx = dupIdx;
      coachTone = 'dup';
      coachNote = `You already tested this exact code on Guess #${dupIdx + 1} — swap at least one icon!`;
      draw();
      return;
    }

    const submittedGuess = draft.slice();
    const prevHistory = history.slice();
    const prevRemaining = lastRemaining;
    const contradictedIdx =
      prevHistory.length > 0 ? findContradictedRowIndex(submittedGuess, prevHistory, round.feedbackMode) : -1;

    const ev = evaluateCodeGuess(round.secret, submittedGuess);
    history.push({ guess: submittedGuess, eval: ev });
    lastSubmittedIdx = history.length - 1;
    draft = Array(round.slots).fill(null);
    activeSlot = 0;

    const newRemaining = ev.solved
      ? 1
      : countConsistentCodes(round.paletteIds, round.slots, round.allowDuplicates, history, round.feedbackMode);
    if (!ev.solved && newRemaining >= prevRemaining && prevRemaining > 1) {
      zeroInfoGuesses += 1;
    }
    lastRemaining = newRemaining;

    if (ev.solved) {
      clearCoach();
      solved = true;
      limitBanner.hidden = true;
      draw();
      const tries = history.length;
      const par = round.parTries || round.slots + 1;
      const infoPen = Math.min(0.28, zeroInfoGuesses * 0.12);
      const rawQ = hadFailLimit
        ? 0.45
        : tries <= par
          ? 1.0 - infoPen
          : Math.max(0.52, 0.9 - (tries - par) * 0.1 - infoPen);
      const quality = Number(Math.max(0.35, Math.min(1, rawQ)).toFixed(2));
      callbacks.onCorrect(
        !hadFailLimit && tries <= par + 1,
        `Vault cracked in ${tries} ${tries === 1 ? 'try' : 'tries'}! Brilliant deduction!`,
        {
          quality,
          parMoves: par,
          actualMoves: tries,
          subtype: round.subkind,
          teachBack: round.teachBack,
        }
      );
      return;
    }

    callbacks.playClick();
    if (history.length >= tryLimit) {
      clearCoach();
      hadFailLimit = true;
      limitBanner.hidden = false;
      limitBanner.innerHTML = `
        <p>Out of ${tryLimit} tries — want 2 bonus tries to keep cracking, or peek at the secret code?</p>
        <div class="cc-limit-actions">
          <button type="button" class="btn btn-primary" id="cc-bonus-btn">+2 Bonus Tries</button>
          <button type="button" class="btn btn-secondary" id="cc-reveal-btn">Reveal &amp; Continue</button>
        </div>
      `;
      limitBanner.querySelector('#cc-bonus-btn').addEventListener('click', () => {
        callbacks.playClick();
        tryLimit += 2;
        limitBanner.hidden = true;
        draw();
      });
      limitBanner.querySelector('#cc-reveal-btn').addEventListener('click', () => {
        solved = true;
        limitBanner.hidden = true;
        draw();
        const names = round.secret.map((id) => TOKEN_MAP[id].short).join(' · ');
        callbacks.onCorrect(false, `The secret code was ${names}! Great experimenting — ready for the next vault!`, {
          quality: 0.25,
          subtype: round.subkind,
          teachBack: round.teachBack,
        });
      });
      draw();
      return;
    }

    // Calm, non-blocking post-submit insight (rewards effective probes; explains zero-info slips concretely)
    if (newRemaining >= prevRemaining) {
      coachTone = 'warn';
      if (contradictedIdx !== -1) {
        coachRowIdx = contradictedIdx;
        coachNote = describeContradiction(
          submittedGuess,
          history.length,
          prevHistory[contradictedIdx],
          contradictedIdx,
          newRemaining,
          round.feedbackMode
        );
      } else {
        coachRowIdx = -1;
        coachNote = `💡 Still ${newRemaining.toLocaleString()} left — try a fresh mix of icons to rule out more codes!`;
      }
    } else if (contradictedIdx !== -1) {
      coachTone = 'probe';
      coachRowIdx = -1;
      coachNote =
        newRemaining === 1
          ? `🧪 Smart probe! Narrowed ${prevRemaining.toLocaleString()} → 1 possible code — you have enough clues to crack it!`
          : `🧪 Smart probe! Narrowed ${prevRemaining.toLocaleString()} → ${newRemaining.toLocaleString()} possible codes.`;
    } else {
      clearCoach();
    }

    draw();
  }

  function draw() {
    const remaining =
      history.length === 0
        ? round.totalSpace
        : countConsistentCodes(
            round.paletteIds,
            round.slots,
            round.allowDuplicates,
            history,
            round.feedbackMode
          );
    const leftText = solved
      ? '🔓 Open!'
      : remaining === 1
        ? '🎯 1 left!'
        : `🔍 ${remaining.toLocaleString()} left`;

    // Compact 1-row Vault Header
    vaultBar.innerHTML = `
      <div class="cc-vault-slots" aria-label="${solved ? 'Vault open' : 'Hidden vault code'}">
        ${round.secret
          .map((id) =>
            solved
              ? `<div class="cc-vault-slot is-open animate-pop">${renderTokenChip(id, 30)}</div>`
              : `<div class="cc-vault-slot">?</div>`
          )
          .join('')}
      </div>
      <div class="cc-vault-meta">
        <span class="cc-tries-badge">Try ${Math.min(history.length + (solved ? 0 : 1), tryLimit)}/${tryLimit}</span>
        <span class="cc-left-badge ${remaining === 1 || solved ? 'is-hot' : ''}">${leftText}</span>
      </div>
    `;

    // Unified Column-Aligned Board: ALL Previous Guesses + Live Active Draft Row directly beneath!
    const animateIdx = lastSubmittedIdx;
    lastSubmittedIdx = -1;
    boardList.innerHTML = '';

    history.forEach((row, rIdx) => {
      const rowEl = document.createElement('div');
      rowEl.className = `cc-row ${row.eval.solved ? 'is-solved' : ''} ${rIdx === animateIdx ? 'is-new-row' : ''} ${rIdx === coachRowIdx ? 'is-conflict' : ''}`;

      const slotsHtml = row.guess
        .map((tokId, i) => {
          const st = row.eval.slotStatus[i];
          const badge =
            round.feedbackMode === 'per-slot'
              ? `<span class="cc-slot-mark ${st}">${st === 'exact' ? '✓' : st === 'misplaced' ? '↔' : '·'}</span>`
              : '';
          return `<div class="cc-hist-cell">${renderTokenChip(tokId, 30)}${badge}</div>`;
        })
        .join('');

      let fbHtml = '';
      if (round.feedbackMode === 'summary') {
        const pegs = [];
        for (let i = 0; i < row.eval.exact; i++) pegs.push('<span class="cc-peg exact" title="Exact spot"></span>');
        for (let i = 0; i < row.eval.misplaced; i++) pegs.push('<span class="cc-peg moved" title="Right icon, wrong spot"></span>');
        while (pegs.length < round.slots) pegs.push('<span class="cc-peg empty"></span>');
        fbHtml = `
          <div class="cc-peg-box" aria-label="${row.eval.exact} exact, ${row.eval.misplaced} right icon wrong spot">
            <div class="cc-peg-grid">${pegs.join('')}</div>
            <span class="cc-peg-text">${row.eval.exact}✓ ${row.eval.misplaced}↔</span>
          </div>
        `;
      } else {
        fbHtml = `<div class="cc-peg-text-only">${row.eval.exact}✓ ${row.eval.misplaced}↔</div>`;
      }

      rowEl.innerHTML = `
        <span class="cc-row-num">#${rIdx + 1}</span>
        <div class="cc-hist-slots">${slotsHtml}</div>
        ${fbHtml}
      `;
      boardList.appendChild(rowEl);
    });

    // Live Active Draft Row directly aligned underneath every previous guess!
    const showComposer = !solved && limitBanner.hidden;
    if (showComposer) {
      const draftRowEl = document.createElement('div');
      draftRowEl.className = 'cc-row is-draft';

      const numSpan = document.createElement('span');
      numSpan.className = 'cc-row-num is-active-num';
      numSpan.textContent = `#${history.length + 1}`;
      draftRowEl.appendChild(numSpan);

      const draftSlotsWrap = document.createElement('div');
      draftSlotsWrap.className = 'cc-hist-slots cc-draft-slots';

      draft.forEach((tokId, i) => {
        const isCursor = i === activeSlot;
        const slotBtn = document.createElement('button');
        slotBtn.type = 'button';
        slotBtn.className = `cc-draft-slot ${tokId ? 'filled' : ''} ${isCursor ? 'is-cursor' : ''}`;
        slotBtn.dataset.slotIdx = String(i);
        slotBtn.setAttribute(
          'aria-label',
          tokId
            ? `Remove ${TOKEN_MAP[tokId].label} from slot ${i + 1}`
            : `Select empty slot ${i + 1}`
        );
        slotBtn.innerHTML = tokId
          ? renderTokenChip(tokId, 32)
          : `<span class="cc-slot-idx">${i + 1}</span>`;
        slotBtn.addEventListener('click', () => {
          callbacks.playClick();
          clearDupCoach();
          if (tokId) {
            draft[i] = null;
          }
          activeSlot = i;
          draw();
        });
        draftSlotsWrap.appendChild(slotBtn);
      });
      draftRowEl.appendChild(draftSlotsWrap);

      const remainingSlots = draft.filter((x) => x === null).length;
      const statusBadge = document.createElement('div');
      statusBadge.className = `cc-draft-status ${remainingSlots === 0 ? 'is-ready' : ''}`;
      statusBadge.textContent = remainingSlots === 0 ? 'Ready!' : `Pick ${remainingSlots}`;
      draftRowEl.appendChild(statusBadge);

      boardList.appendChild(draftRowEl);
    }

    if (coachNote && showComposer) {
      coachBanner.className = `cc-coach-banner${coachTone === 'probe' ? ' is-probe' : ''}`;
      coachBanner.textContent = coachNote;
      coachBanner.hidden = false;
    } else {
      coachBanner.hidden = true;
    }

    // Symbol Picker & Action Dock
    dock.hidden = !showComposer;
    layout.classList.toggle('is-dock-hidden', !showComposer);
    if (showComposer) {
      dock.innerHTML = '';

      const dockHeading = document.createElement('div');
      dockHeading.className = 'cc-dock-heading';
      dockHeading.textContent =
        history.length === 0
          ? 'Tap symbols to build your first code'
          : `Pick symbols for Try #${history.length + 1}`;
      dock.appendChild(dockHeading);

      const paletteRow = document.createElement('div');
      paletteRow.className = 'cc-palette';
      const draftFull = !draft.includes(null);

      round.palette.forEach((tok) => {
        const usedUnique = !round.allowDuplicates && draft.includes(tok.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cc-pal-btn ${usedUnique ? 'is-used' : ''}`;
        btn.dataset.tokId = tok.id;
        btn.disabled = usedUnique || draftFull;
        btn.setAttribute('aria-label', `Add ${tok.label}`);
        btn.innerHTML = `${renderTokenChip(tok.id, 34)}<span class="cc-pal-name">${tok.short}</span>`;
        btn.addEventListener('click', () => addTokenToDraft(tok.id));
        paletteRow.appendChild(btn);
      });
      dock.appendChild(paletteRow);

      const actionRow = document.createElement('div');
      actionRow.className = 'cc-actions';

      const draftEmpty = draft.every((x) => x === null);
      const secondaryBtn = document.createElement('button');
      secondaryBtn.type = 'button';
      secondaryBtn.className = 'btn btn-secondary cc-secondary-btn';
      if (draftEmpty && history.length > 0) {
        secondaryBtn.id = 'cc-copy-last-btn';
        secondaryBtn.textContent = '↺ Copy Last';
        secondaryBtn.addEventListener('click', copyLastGuess);
      } else {
        secondaryBtn.id = 'cc-clear-btn';
        secondaryBtn.disabled = draftEmpty;
        secondaryBtn.textContent = 'Clear';
        secondaryBtn.addEventListener('click', clearDraft);
      }

      const submitBtn = document.createElement('button');
      submitBtn.type = 'button';
      submitBtn.className = 'btn btn-primary cc-submit-btn';
      submitBtn.id = 'cc-submit-btn';
      submitBtn.disabled = draft.includes(null);
      submitBtn.textContent = 'Test Code →';
      submitBtn.addEventListener('click', submitDraft);

      actionRow.appendChild(secondaryBtn);
      actionRow.appendChild(submitBtn);
      dock.appendChild(actionRow);
    }
  }

  // Keyboard support (1..paletteSize, Backspace, Enter to test)
  const onKey = (e) => {
    if (solved || !limitBanner.hidden) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (document.getElementById('modal-root')?.childElementCount) return;

    const d = Number(e.key);
    if (d >= 1 && d <= round.palette.length) {
      e.preventDefault();
      e.stopImmediatePropagation();
      addTokenToDraft(round.palette[d - 1].id);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      backspaceDraft();
    } else if (e.key === 'Enter' && !draft.includes(null)) {
      e.preventDefault();
      submitDraft();
    }
  };
  window.addEventListener('keydown', onKey, true);
  if (callbacks.registerCleanup) {
    callbacks.registerCleanup(() => window.removeEventListener('keydown', onKey, true));
  }

  draw();
  container.appendChild(wrap);
}
