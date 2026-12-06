/**
 * Game Session Shell (Closed-Loop Adaptive Edition):
 * - Runs each game at its live continuous skill rating (1.0–4.9) via js/adaptive.js
 * - Provides 2-step graduated scaffolding (Step 1 non-spoiler Strategy Tip ->
 *   Step 2 visual Worked Example + automatic fresh isomorphic follow-up puzzle)
 * - Embeds 1 ultra-brief (~5s) structured metacognitive reflection beat per session
 * - Guards Daily Stars against rapid blind-click mashing while forgiving honest struggle
 * - Renders concrete "Teach-Back" cards & Lab View (Tier 4 / toggleable) celebrations
 */

import {
  getAvatarSvg,
  getAvatarLabel,
  MEDAL_SVG,
  STAR_SVG,
  STUDIO_BADGES,
  STUDIO_SHELF_ITEMS,
  UI_ICONS,
} from '../avatars.js';
import {
  playClick,
  playCorrect,
  playRetry,
  playSwitch,
  playCelebrate,
  speakText,
  stopSpeaking,
} from '../audio.js';
import {
  getTierInfo,
  getTodayKey,
  recordGameResult,
  recordRoundTelemetry,
  saveState,
} from '../storage.js';
import {
  getEffectiveSkill,
  updateGameSkill,
  formatSkillBadge,
} from '../adaptive.js';
import { getBonusMix } from '../daily.js';
import { escapeHtml } from '../games/utils.js';

const DEFAULT_REFLECTIONS = {
  visualize: {
    question: 'Quick brain check — which trick helped you picture it?',
    options: [
      { label: 'Tracked one corner or layer', good: true, reply: 'Locking onto one anchor corner or layer frees up working memory!' },
      { label: 'Imagined moving it step by step', good: true, reply: 'Mental simulation step-by-step builds real geometry intuition!' },
      { label: 'Mostly guessed and hoped', good: false, reply: 'Honest check! Next puzzle, try watching just one anchor corner first.' },
    ],
  },
  compute: {
    question: 'Quick brain check — which number trick helped most?',
    options: [
      { label: 'Broke numbers into friendlier chunks', good: true, reply: 'Splitting numbers into friendly landmarks (5s, 10s, halves) is a superpower!' },
      { label: 'Checked landmarks or tested a guess', good: true, reply: 'Using landmarks and adjusting smoothly builds true number sense!' },
      { label: 'Mostly guessed without a plan', good: false, reply: 'Great honesty! Next round, try spotting a friendly 5, 10, or ½ landmark first.' },
    ],
  },
  analyze: {
    question: 'Quick brain check — how did you narrow it down?',
    options: [
      { label: 'Ruled out impossible choices first', good: true, reply: 'Eliminating impossibilities is the heart of deductive logic!' },
      { label: 'Looked one or two steps ahead', good: true, reply: 'Planning ahead before moving turns tricky puzzles into clean chains!' },
      { label: 'Tapped around until it worked', good: false, reply: 'Good catch! Next puzzle, pause 3 seconds to spot the single strongest clue first.' },
    ],
  },
  wordcraft: {
    question: 'Quick brain check — what clue unlocked the answer?',
    options: [
      { label: 'Word parts (prefixes, roots, sounds)', good: true, reply: 'Spotting familiar word parts unlocks hundreds of brand-new words!' },
      { label: 'Context clues & meaning connections', good: true, reply: 'Connecting meanings across clues is how strong readers decode anything!' },
      { label: 'Took a fast guess', good: false, reply: 'Thanks for being honest! Next round, hunt for a root or context clue first.' },
    ],
  },
};

function buildFallbackWorkedSteps(round) {
  if (Array.isArray(round.workedSteps) && round.workedSteps.length > 0) {
    return round.workedSteps;
  }
  const tip = round.strategyTip || 'Look for the clearest anchor clue first and check one piece at a time.';
  return [
    { label: 'Step 1 · Spot the anchor', text: tip },
    {
      label: 'Step 2 · Test & check',
      text: 'Apply that rule to one part at a time, then double-check that every clue matches.',
    },
  ];
}

function buildFallbackTeachBack(gameMod, round) {
  if (round && round.teachBack) return round.teachBack;
  const promptText = round && round.prompt ? round.prompt : gameMod.meta.title;
  const map = {
    visualize: `Show someone nearby how you solved "${promptText}" — trace the shape or path with your finger!`,
    compute: `Explain your shortcut from ${gameMod.meta.title} aloud (explaining a math trick locks it in twice as strongly!).`,
    analyze: `Tell someone what clue you used FIRST in ${gameMod.meta.title} to rule out wrong options!`,
    wordcraft: `Use one word or root you practiced in ${gameMod.meta.title} inside a silly sentence at dinner tonight!`,
  };
  return map[gameMod.meta.pillar] || map.analyze;
}

function renderConfettiHtml() {
  const colors = ['#2E9690', '#E46B49', '#E9A825', '#4B9B64', '#5BC0B8'];
  const pieces = Array.from({ length: 18 }, (_, i) => {
    const left = 6 + ((i * 5.2) % 88);
    const delay = (i % 6) * 90;
    const color = colors[i % colors.length];
    return `<span class="confetti-piece" style="left:${left}%;background:${color};animation-delay:${delay}ms;"></span>`;
  });
  return `<div class="confetti-burst" aria-hidden="true">${pieces.join('')}</div>`;
}

export function runGameSession(container, state, profile, gameMod, options, handlers) {
  const {
    isDailyMix = false,
    isBonusMix = false,
    dailyGames = [],
    bonusGames = [],
  } = options || {};

  const todayKey = getTodayKey();
  const initialSkill = getEffectiveSkill(profile, gameMod.meta.id, gameMod.meta.pillar, todayKey);
  let liveSkill = { ...initialSkill };
  const tier = initialSkill.tier;
  const tierInfo = getTierInfo(tier);
  const rounds = gameMod.generateSession(tier, profile, initialSkill).slice();
  saveState(state);

  let roundIdx = 0;
  let cleanCorrect = 0;
  let totalAttempts = 0;
  let totalRapidMashes = 0;
  let extraIsomorphicAdded = 0;
  let reflectionShown = false;
  let sessionTeachBack = '';
  let sessionCrossedUp = false;
  let activeCleanup = null;
  let sessionKeyHandler = null;

  function runCleanup() {
    stopSpeaking();
    if (sessionKeyHandler) {
      window.removeEventListener('keydown', sessionKeyHandler);
      sessionKeyHandler = null;
    }
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
  }

  function exitToHome() {
    runCleanup();
    handlers.onExitHome();
  }

  function showCelebration({ correct, attempts, masteryNote, teachBack, qualityAvg }) {
    runCleanup();
    playCelebrate();

    // Anti-mashing effort guard: forgiving of honest struggle; only blocks blatant blind rapid-clicking
    const effortVerified = !(totalRapidMashes >= 5 && correct === 0 && attempts >= 3);

    const dailyIds = dailyGames.map((g) => g.meta.id);
    const {
      completedDailyNow,
      newBadges,
      isNewPersonalBest,
      stageUp,
      unlockedShelfCount,
      newAvatarKey,
    } = recordGameResult(state, profile.id, {
      gameId: gameMod.meta.id,
      correct,
      attempts,
      masteryNote,
      isDailyMix,
      isBonusMix,
      dailyGameIds: dailyIds,
      effortVerified,
      todayKey,
    });

    // For custom-flow games like Fact Studio that don't emit per-round onCorrect, update adaptive skill once here
    if (typeof qualityAvg === 'number') {
      const upd = updateGameSkill(
        profile,
        gameMod.meta.id,
        {
          quality: qualityAvg,
          firstTry: qualityAvg >= 0.8,
          subtype: 'fact-session',
          pillarId: gameMod.meta.pillar,
        },
        todayKey
      );
      if (upd.crossedUp) sessionCrossedUp = true;
      saveState(state);
    }

    const updatedSkill = getEffectiveSkill(profile, gameMod.meta.id, gameMod.meta.pillar, todayKey);
    const skillDelta = Number((updatedSkill.rating - initialSkill.rating).toFixed(2));
    const dp = profile.dailyProgress[todayKey] || { doneGameIds: [], completed: false, bonusDoneIds: [] };

    const nextUnfinishedDaily = isDailyMix
      ? dailyGames.find((g) => !dp.doneGameIds.includes(g.meta.id))
      : null;
    const bonusDone = Array.isArray(dp.bonusDoneIds) ? dp.bonusDoneIds : [];
    const nextUnfinishedBonus = isBonusMix
      ? bonusGames.find((g) => !bonusDone.includes(g.meta.id))
      : null;
    const nextStepGame = nextUnfinishedDaily || nextUnfinishedBonus;

    const isLabView = Boolean(profile.labMode);
    const finalTeachBack =
      teachBack ||
      sessionTeachBack ||
      buildFallbackTeachBack(gameMod, rounds[Math.min(roundIdx, rounds.length - 1)]);

    let headline = completedDailyNow
      ? isLabView
        ? `Daily Lab Complete, ${profile.name}!`
        : `Gold Star Earned, ${profile.name}!`
      : isBonusMix && !nextUnfinishedBonus
        ? `Bonus Mix Complete, ${profile.name}!`
        : `${gameMod.meta.title} Complete!`;

    if (!effortVerified) {
      headline = 'Whoa — Super-Fast Tapping!';
    }

    const subText = !effortVerified
      ? 'Looks like those clicks flew by faster than thinking speed! Play one calm, careful round to lock in your progress.'
      : completedDailyNow
        ? isLabView
          ? 'All 4 domains completed today. Your adaptive skill levels are updated — stop strong or launch a Fresh Bonus Mix.'
          : 'You finished all 4 pillars of today’s Thinking Mix! Stop on a high note or keep exploring with a Fresh Bonus Mix.'
        : nextStepGame
          ? `Great focus on ${gameMod.meta.pillarLabel}! Ready for your next studio room?`
          : masteryNote || `Solid practice at ${formatSkillBadge(updatedSkill.rating, { labMode: isLabView })}!`;

    const newBadgeObjs = (newBadges || [])
      .map((id) => STUDIO_BADGES.find((b) => b.id === id))
      .filter(Boolean);
    const newShelfItem =
      !isLabView && unlockedShelfCount
        ? STUDIO_SHELF_ITEMS.find((it) => it.starsRequired === unlockedShelfCount)
        : null;

    const speakSummary = !effortVerified
      ? 'Let us slow down and try one careful round!'
      : completedDailyNow
        ? `Way to go ${profile.name}! You finished your whole daily mix!`
        : `Awesome job finishing ${gameMod.meta.title}!`;
    speakText(speakSummary);

    const deltaTag =
      skillDelta >= 0.05
        ? ` (+${skillDelta.toFixed(2)})`
        : '';

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    container.innerHTML = `
      <section class="card celebration-card ${isLabView ? 'is-lab-view' : ''} animate-pop" aria-label="Game summary" style="position:relative;overflow:hidden;">
        ${effortVerified && !isLabView ? renderConfettiHtml() : ''}
        ${
          !isLabView
            ? `<div class="celebration-mascots">
                 <div class="celebration-avatar">${getAvatarSvg(profile.avatar)}</div>
                 <div class="celebration-medal">
                   ${completedDailyNow ? STAR_SVG.replace('class="cal-star-svg"', 'width="54" height="54"') : MEDAL_SVG}
                 </div>
               </div>`
            : `<div class="lab-cel-header">
                 <span class="game-pillar-tag ${gameMod.meta.pillar}">${escapeHtml(gameMod.meta.pillarLabel)} Lab</span>
                 <span class="lab-level-chip">${escapeHtml(formatSkillBadge(updatedSkill.rating, { labMode: true }))}${escapeHtml(deltaTag)}</span>
               </div>`
        }
        <div>
          <h1 style="font-size:clamp(1.55rem, 3.2vw, 2.15rem);margin-bottom:8px;">${escapeHtml(headline)}</h1>
          <p class="daily-desc" style="margin:0 auto;">${escapeHtml(subText)}</p>
        </div>

        ${
          newShelfItem
            ? `<div class="shelf-unlock-banner animate-pop">
                 ${newShelfItem.svg}
                 <div style="text-align:left;">
                   <strong>New Studio Shelf Keepsake Unlocked!</strong>
                   <div style="font-size:0.86rem;color:var(--ink-secondary);">${escapeHtml(newShelfItem.title)} is now displayed on your Home shelf.</div>
                 </div>
               </div>`
            : ''
        }

        ${
          effortVerified && (newBadgeObjs.length > 0 || isNewPersonalBest || stageUp || newAvatarKey || sessionCrossedUp)
            ? `<div class="badge-pills" style="justify-content:center;">
                ${sessionCrossedUp ? `<span class="studio-badge unlocked visualize">★ Leveled Up to ${escapeHtml(getTierInfo(updatedSkill.tier).name)}!</span>` : ''}
                ${stageUp && !sessionCrossedUp ? `<span class="studio-badge unlocked visualize">★ Mastery Stage ${stageUp.to} Unlocked!</span>` : ''}
                ${!isLabView && newAvatarKey ? `<span class="studio-badge unlocked analyze">★ Bonus Avatar: ${escapeHtml(getAvatarLabel(newAvatarKey))}!</span>` : ''}
                ${isNewPersonalBest ? '<span class="studio-badge unlocked compute">★ New Personal Best!</span>' : ''}
                ${newBadgeObjs
                  .map(
                    (b) =>
                      `<span class="studio-badge unlocked ${b.pillar}">★ Milestone: ${escapeHtml(b.title)}</span>`
                  )
                  .join('')}
               </div>`
            : ''
        }

        <div class="celebration-stats">
          <div class="stat-tile">
            <div class="stat-value">${correct}${attempts > 0 && gameMod.meta.id !== 'fact-studio' ? ` / ${attempts}` : ''}</div>
            <div class="stat-label">${gameMod.meta.id === 'fact-studio' && !profile.calmMode ? 'Accurate Facts' : 'Solved Cleanly'}</div>
          </div>
          <div class="stat-tile">
            <div class="stat-value">${escapeHtml(formatSkillBadge(updatedSkill.rating, { labMode: isLabView }))}</div>
            <div class="stat-label">${escapeHtml(gameMod.meta.title)} Skill${escapeHtml(deltaTag)}</div>
          </div>
          ${
            isDailyMix
              ? `<div class="stat-tile">
                   <div class="stat-value">${dp.doneGameIds.length} / ${dailyGames.length}</div>
                   <div class="stat-label">Daily Mix Steps</div>
                 </div>`
              : isBonusMix
                ? `<div class="stat-tile">
                     <div class="stat-value">${bonusDone.filter((id) => bonusGames.some((g) => g.meta.id === id)).length} / ${bonusGames.length}</div>
                     <div class="stat-label">Bonus Mix Steps</div>
                   </div>`
                : ''
          }
        </div>

        <div class="teach-back-card">
          <div class="teach-back-kicker">Teach-Back Challenge</div>
          <div class="teach-back-body">${escapeHtml(finalTeachBack)}</div>
        </div>

        <div class="celebration-actions">
          ${
            !effortVerified
              ? `<button type="button" class="btn btn-primary btn-lg" id="btn-play-again">Try 1 Careful Round →</button>
                 <button type="button" class="btn btn-secondary" id="btn-back-home-main">Back to Studio Home</button>`
              : nextStepGame
                ? `<button type="button" class="btn btn-primary btn-lg" id="btn-next-daily">
                     Next: ${escapeHtml(nextStepGame.meta.title)} (${escapeHtml(nextStepGame.meta.pillarLabel)}) →
                   </button>
                   <button type="button" class="btn btn-secondary" id="btn-play-again">Play Another Set</button>
                   <button type="button" class="btn btn-ghost" id="btn-pause-home">Pause &amp; Return Home</button>`
                : completedDailyNow
                  ? `<button type="button" class="btn btn-primary btn-lg" id="btn-start-bonus-mix">
                       Start a Fresh Bonus Mix (4 New Games) →
                     </button>
                     <button type="button" class="btn btn-secondary" id="btn-back-home-main">
                       ${isLabView ? 'Back to Lab Home' : 'See My Gold Star & Home'}
                     </button>`
                  : `<button type="button" class="btn btn-primary btn-lg" id="btn-back-home-main">Back to Studio Home</button>
                     <button type="button" class="btn btn-secondary" id="btn-play-again">Play Another Set</button>`
          }
        </div>
      </section>
    `;

    const nextBtn = container.querySelector('#btn-next-daily');
    if (nextBtn && nextStepGame) {
      nextBtn.addEventListener('click', () => {
        playClick();
        handlers.onStartGame(nextStepGame.meta.id, {
          isDailyMix,
          isBonusMix,
          dailyGames,
          bonusGames,
        });
      });
    }
    const bonusBtn = container.querySelector('#btn-start-bonus-mix');
    if (bonusBtn) {
      bonusBtn.addEventListener('click', () => {
        playClick();
        const freshBonus = getBonusMix(todayKey, profile, dailyIds);
        handlers.onStartGame(freshBonus[0].meta.id, {
          isDailyMix: false,
          isBonusMix: true,
          dailyGames,
          bonusGames: freshBonus,
        });
      });
    }
    const homeMainBtn = container.querySelector('#btn-back-home-main');
    if (homeMainBtn) {
      homeMainBtn.addEventListener('click', () => {
        playClick();
        exitToHome();
      });
    }
    const pauseBtn = container.querySelector('#btn-pause-home');
    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        playClick();
        exitToHome();
      });
    }
    const againBtn = container.querySelector('#btn-play-again');
    if (againBtn) {
      againBtn.addEventListener('click', () => {
        playClick();
        handlers.onStartGame(gameMod.meta.id, { isDailyMix, isBonusMix, dailyGames, bonusGames });
      });
    }
  }

  function appendIsomorphicFollowUp() {
    if (extraIsomorphicAdded >= 1) return;
    extraIsomorphicAdded += 1;
    try {
      const freshSkill = getEffectiveSkill(profile, gameMod.meta.id, gameMod.meta.pillar, todayKey);
      const freshBatch = gameMod.generateSession(freshSkill.tier, profile, {
        ...freshSkill,
        isRescue: true,
      });
      const existingSigs = new Set(rounds.map((r) => r.signature).filter(Boolean));
      const candidate =
        freshBatch.find((r) => !r.signature || !existingSigs.has(r.signature)) || freshBatch[0];
      if (candidate && candidate.kind !== 'fact-studio-flow') {
        rounds.push({ ...candidate, isIsomorphicFollowUp: true });
      }
    } catch {
      // ignore if game doesn't support dynamic extra round
    }
  }

  function renderCurrentRound() {
    runCleanup();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const round = rounds[roundIdx];
    const isCustomFlow = rounds.length === 1 && round.kind === 'fact-studio-flow';
    let currentSpeakText = round.speakPrompt || round.prompt;
    let currentTipText = round.strategyTip || '';

    const activeMixList = isDailyMix ? dailyGames : isBonusMix ? bonusGames : [];
    const mixStepNum = activeMixList.length
      ? activeMixList.findIndex((g) => g.meta.id === gameMod.meta.id) + 1
      : 0;
    const levelPillText = formatSkillBadge(liveSkill.rating, {
      labMode: Boolean(profile.labMode),
      compact: true,
    });

    container.innerHTML = `
      <div class="session-wrap">
        <div class="session-topbar">
          <button type="button" class="btn btn-secondary session-exit-btn" id="btn-exit-game" aria-label="Back to Home">
            ← <span class="session-exit-label">Home</span>
          </button>

          <div class="session-info">
            <span class="pillar-dot ${gameMod.meta.pillar} session-mobile-dot" aria-hidden="true"></span>
            <span class="game-pillar-tag ${gameMod.meta.pillar} session-pillar-pill">${escapeHtml(gameMod.meta.pillarLabel)}</span>
            <span class="session-game-title">${escapeHtml(gameMod.meta.title)}</span>
            <span class="tier-badge session-tier-pill">
              ${escapeHtml(levelPillText)}${mixStepNum ? ` · ${mixStepNum}/4` : ''}
            </span>
          </div>

          <div class="session-right-controls">
            ${
              !isCustomFlow
                ? `<div class="session-progress-dots" id="session-progress-dots" aria-label="Puzzle ${roundIdx + 1} of ${rounds.length}">
                    ${rounds
                      .map(
                        (_, i) =>
                          `<span class="progress-dot ${i < roundIdx ? 'done' : i === roundIdx ? 'current' : ''}"></span>`
                      )
                      .join('')}
                   </div>`
                : ''
            }
            <button type="button"
                    class="session-audio-btn"
                    id="btn-session-sound"
                    aria-pressed="${String(state.soundEnabled)}"
                    title="${state.soundEnabled ? 'Mute sound effects' : 'Turn sound effects on'}"
                    aria-label="${state.soundEnabled ? 'Mute sound effects' : 'Turn sound effects on'}">
              ${state.soundEnabled ? UI_ICONS.soundOn : UI_ICONS.soundOff}
            </button>
          </div>
        </div>

        <section class="card game-stage animate-pop">
          ${
            round.isIsomorphicFollowUp
              ? `<div class="isomorphic-pill">Your Turn · Try a fresh one using that same trick!</div>`
              : ''
          }
          <div class="prompt-header">
            <h1 class="prompt-text" id="stage-prompt">${escapeHtml(round.prompt)}</h1>
            <div class="prompt-tools">
              <button type="button" class="speak-btn" id="btn-speak-prompt" title="Read prompt aloud" aria-label="Read prompt aloud">
                ${UI_ICONS.listen}
              </button>
              <button type="button" class="strategy-btn" id="btn-strategy-tip" aria-expanded="false" title="Show strategy tip (T)" ${currentTipText ? '' : 'hidden'}>
                ${UI_ICONS.bulb}
                <span class="strategy-btn-label">Tip</span>
              </button>
            </div>
          </div>

          <div class="strategy-card" id="strategy-drawer" hidden>
            <div class="strategy-step1-text" id="strategy-step1-text">${escapeHtml(currentTipText)}</div>
            <div class="strategy-step2-bar" id="strategy-step2-bar">
              <button type="button" class="btn btn-secondary strategy-walk-btn" id="btn-worked-example">
                Show Me How →
              </button>
            </div>
            <div class="worked-example-box" id="worked-example-box" hidden></div>
          </div>

          <div id="round-mount" class="round-mount"></div>

          <div id="round-feedback-slot" class="round-feedback-slot"></div>
        </section>
      </div>
    `;

    const promptEl = container.querySelector('#stage-prompt');
    const speakBtn = container.querySelector('#btn-speak-prompt');
    const tipBtn = container.querySelector('#btn-strategy-tip');
    const tipDrawer = container.querySelector('#strategy-drawer');
    const tipStep1Text = container.querySelector('#strategy-step1-text');
    const tipStep2Bar = container.querySelector('#strategy-step2-bar');
    const workedBtn = container.querySelector('#btn-worked-example');
    const workedBox = container.querySelector('#worked-example-box');
    const sessionSoundBtn = container.querySelector('#btn-session-sound');
    const mountEl = container.querySelector('#round-mount');
    const feedbackSlot = container.querySelector('#round-feedback-slot');

    container.querySelector('#btn-exit-game').addEventListener('click', () => {
      playClick();
      exitToHome();
    });

    if (sessionSoundBtn && handlers.onToggleSound) {
      sessionSoundBtn.addEventListener('click', () => {
        const nextEnabled = handlers.onToggleSound();
        sessionSoundBtn.setAttribute('aria-pressed', String(nextEnabled));
        sessionSoundBtn.innerHTML = nextEnabled ? UI_ICONS.soundOn : UI_ICONS.soundOff;
        const label = nextEnabled ? 'Mute sound effects' : 'Turn sound effects on';
        sessionSoundBtn.title = label;
        sessionSoundBtn.setAttribute('aria-label', label);
      });
    }

    speakBtn.addEventListener('click', () => {
      speakText(currentSpeakText, true);
    });

    let usedTip = false;
    let usedWorkedExample = false;
    let roundMissCount = 0;
    let roundRapidMashes = 0;
    let lastRetryTs = 0;
    const roundStartMs = Date.now();
    const roundSubtype =
      round.subkind ||
      round.axis ||
      round.displayMode ||
      round.kind ||
      (round.signature ? String(round.signature).split(':')[0] : 'default');

    function openWorkedExample() {
      if (usedWorkedExample) return;
      usedWorkedExample = true;
      usedTip = true;
      tipDrawer.hidden = false;
      tipBtn.setAttribute('aria-expanded', 'true');
      tipBtn.classList.add('is-open');
      const lbl = tipBtn.querySelector('.strategy-btn-label');
      if (lbl) lbl.textContent = 'Hide';
      if (tipStep2Bar) tipStep2Bar.hidden = true;
      workedBox.hidden = false;

      if (typeof gameMod.renderWorkedExample === 'function') {
        workedBox.innerHTML = '';
        gameMod.renderWorkedExample(workedBox, round);
      } else {
        const steps = buildFallbackWorkedSteps(round);
        workedBox.innerHTML = `
          <div class="worked-ex-head">Step-by-Step Walkthrough</div>
          <ol class="worked-ex-steps">
            ${steps
              .map(
                (st) => `<li><strong>${escapeHtml(st.label)}:</strong> ${escapeHtml(st.text)}</li>`
              )
              .join('')}
          </ol>
        `;
      }

      if (!isCustomFlow && !round.isIsomorphicFollowUp) {
        appendIsomorphicFollowUp();
        const dotsHost = container.querySelector('#session-progress-dots');
        if (dotsHost) {
          dotsHost.setAttribute('aria-label', `Puzzle ${roundIdx + 1} of ${rounds.length}`);
          dotsHost.innerHTML = rounds
            .map(
              (_, i) =>
                `<span class="progress-dot ${i < roundIdx ? 'done' : i === roundIdx ? 'current' : ''}"></span>`
            )
            .join('');
        }
      }
    }

    if (workedBtn) {
      workedBtn.addEventListener('click', () => {
        playClick();
        openWorkedExample();
      });
    }

    tipBtn.addEventListener('click', () => {
      playClick();
      const willShow = tipDrawer.hidden;
      if (willShow) usedTip = true;
      tipDrawer.hidden = !willShow;
      tipBtn.setAttribute('aria-expanded', String(willShow));
      tipBtn.classList.toggle('is-open', willShow);
      tipBtn.classList.remove('is-nudged');
      const lbl = tipBtn.querySelector('.strategy-btn-label');
      if (lbl) lbl.textContent = willShow ? 'Hide' : 'Tip';
      if (willShow && profile.readAloud) {
        speakText(currentTipText);
      }
    });

    // Keyboard shortcuts (1-4 choices, T for Strategy Tip, Enter for Next Puzzle)
    if (!isCustomFlow) {
      sessionKeyHandler = (e) => {
        if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
        const modalRoot = document.getElementById('modal-root');
        if (modalRoot && modalRoot.childElementCount > 0) return;
        const nextBtn = feedbackSlot.querySelector('#btn-next-round');
        if (nextBtn && e.key === 'Enter') {
          e.preventDefault();
          nextBtn.click();
          return;
        }
        if ((e.key === 't' || e.key === 'T') && !e.metaKey && !e.ctrlKey && !e.altKey) {
          if (!tipBtn.hidden) {
            e.preventDefault();
            tipBtn.click();
          }
          return;
        }
        if (/^[1-4]$/.test(e.key) && !nextBtn) {
          const btns = Array.from(mountEl.querySelectorAll('.choice-btn'));
          const targetBtn = btns[Number(e.key) - 1];
          if (targetBtn && !targetBtn.disabled) {
            e.preventDefault();
            targetBtn.click();
          }
        }
      };
      window.addEventListener('keydown', sessionKeyHandler);
    }

    if (profile.readAloud && currentSpeakText) {
      speakText(currentSpeakText);
    }

    gameMod.renderRound(mountEl, round, {
      profile,
      skill: liveSkill,
      playClick,
      playCorrect,
      playRetry,
      playSwitch,
      speakRule: (txt) => speakText(txt, false),
      registerCleanup: (fn) => {
        activeCleanup = fn;
      },
      setPrompt: (newPrompt, newTip, newSpeak) => {
        promptEl.textContent = newPrompt;
        if (newTip !== undefined) {
          currentTipText = newTip;
          if (tipStep1Text) tipStep1Text.textContent = newTip;
          tipDrawer.hidden = true;
          tipBtn.hidden = !newTip;
          tipBtn.classList.remove('is-open', 'is-nudged');
          tipBtn.setAttribute('aria-expanded', 'false');
          const lbl = tipBtn.querySelector('.strategy-btn-label');
          if (lbl) lbl.textContent = 'Tip';
        }
        if (newSpeak !== undefined) {
          currentSpeakText = newSpeak;
          if (profile.readAloud && newSpeak) speakText(newSpeak);
        }
      },
      onCorrect: (wasCleanFirstTry, message, meta = {}) => {
        playCorrect();
        totalAttempts += 1;
        const honestClean = Boolean(wasCleanFirstTry) && !usedWorkedExample;
        if (honestClean) cleanCorrect += 1;

        if (meta.teachBack) {
          sessionTeachBack = meta.teachBack;
        } else if (!sessionTeachBack && round.teachBack) {
          sessionTeachBack = round.teachBack;
        }

        // Compute honest internal quality score (0..1) for continuous adaptation
        let quality = typeof meta.quality === 'number' ? meta.quality : honestClean ? 1.0 : 0.48;
        if (usedTip && !usedWorkedExample && quality > 0.86) {
          quality = 0.86;
        }
        if (usedWorkedExample) {
          quality = Math.min(quality, 0.52);
        }
        const rapidMash = roundRapidMashes >= 2;

        const skillUpd = updateGameSkill(
          profile,
          gameMod.meta.id,
          {
            quality,
            firstTry: honestClean,
            subtype: meta.subtype || roundSubtype,
            usedWorkedExample,
            rapidMash,
            pillarId: gameMod.meta.pillar,
          },
          todayKey
        );
        if (skillUpd.crossedUp) sessionCrossedUp = true;
        liveSkill = getEffectiveSkill(profile, gameMod.meta.id, gameMod.meta.pillar, todayKey);

        recordRoundTelemetry(state, profile.id, {
          gameId: gameMod.meta.id,
          tier: liveSkill.tier,
          subtype: meta.subtype || roundSubtype,
          firstTry: honestClean,
          timeMs: Date.now() - roundStartMs,
          usedTip: usedTip || usedWorkedExample,
          todayKey,
        });

        const isLast = roundIdx >= rounds.length - 1;

        // 1 ultra-brief (~5s) structured metacognitive reflection beat per session (Skill >= 1.8)
        const shouldShowReflection =
          !reflectionShown &&
          !meta.skipReflection &&
          !isCustomFlow &&
          liveSkill.rating >= 1.8 &&
          (roundIdx === Math.min(1, rounds.length - 1) || isLast);

        let reflectionHtml = '';
        let reflectionData = null;
        if (shouldShowReflection) {
          reflectionShown = true;
          reflectionData = meta.reflection || round.reflection || DEFAULT_REFLECTIONS[gameMod.meta.pillar];
          if (reflectionData && Array.isArray(reflectionData.options)) {
            reflectionHtml = `
              <div class="reflection-beat animate-pop" id="reflection-beat">
                <div class="reflection-q">${escapeHtml(reflectionData.question)}</div>
                <div class="reflection-chips">
                  ${reflectionData.options
                    .map(
                      (opt, idx) =>
                        `<button type="button" class="reflection-chip" data-ref-idx="${idx}">${escapeHtml(opt.label)}</button>`
                    )
                    .join('')}
                </div>
                <div class="reflection-reply" id="reflection-reply" hidden></div>
              </div>
            `;
          }
        }

        const parBadgeHtml =
          typeof meta.parMoves === 'number' && typeof meta.actualMoves === 'number'
            ? `<span class="par-pill ${meta.actualMoves <= meta.parMoves ? 'is-par' : ''}">
                 ${meta.actualMoves <= meta.parMoves ? '★ On Par' : `${meta.actualMoves} moves`} (Par ${meta.parMoves})
               </span>`
            : '';

        feedbackSlot.innerHTML = `
          <div class="feedback-banner correct">
            <span>✓ ${escapeHtml(message)}</span>
            ${parBadgeHtml}
          </div>
          ${reflectionHtml}
          <button type="button" class="btn btn-primary" id="btn-next-round">
            ${isLast ? 'Finish Round ★' : 'Next Puzzle →'}
          </button>
        `;

        if (reflectionData) {
          const refReply = feedbackSlot.querySelector('#reflection-reply');
          feedbackSlot.querySelectorAll('[data-ref-idx]').forEach((chip) => {
            chip.addEventListener('click', () => {
              playClick();
              const chosen = reflectionData.options[Number(chip.dataset.refIdx)];
              feedbackSlot.querySelectorAll('[data-ref-idx]').forEach((b) => {
                b.classList.toggle('is-picked', b === chip);
                b.disabled = true;
              });
              if (refReply && chosen) {
                refReply.textContent = chosen.reply;
                refReply.hidden = false;
              }
            });
          });
        }

        const nextBtn = feedbackSlot.querySelector('#btn-next-round');
        nextBtn.focus();
        nextBtn.addEventListener('click', () => {
          playClick();
          if (isLast) {
            showCelebration({
              correct: cleanCorrect,
              attempts: totalAttempts,
              masteryNote: `${cleanCorrect}/${rounds.length} solved cleanly`,
            });
          } else {
            roundIdx += 1;
            renderCurrentRound();
          }
        });
      },
      onRetry: (message) => {
        playRetry();
        const now = Date.now();
        roundMissCount += 1;
        if (lastRetryTs > 0 && now - lastRetryTs < 900) {
          roundRapidMashes += 1;
          totalRapidMashes += 1;
        }
        lastRetryTs = now;

        const offerWalkthrough = roundMissCount >= 2 && !usedWorkedExample && !isCustomFlow;
        if (offerWalkthrough && tipBtn && !tipBtn.hidden) {
          tipBtn.classList.add('is-nudged');
        }

        feedbackSlot.innerHTML = `
          <div class="feedback-banner retry animate-shake">
            <span>↺ ${escapeHtml(message)}</span>
            ${
              offerWalkthrough
                ? `<button type="button" class="btn btn-secondary inline-walk-btn" id="btn-inline-walk">Show Me How →</button>`
                : ''
            }
          </div>
        `;
        const inlineWalk = feedbackSlot.querySelector('#btn-inline-walk');
        if (inlineWalk) {
          inlineWalk.addEventListener('click', () => {
            playClick();
            openWorkedExample();
            inlineWalk.remove();
          });
        }
      },
      clearFeedback: () => {
        feedbackSlot.innerHTML = '';
      },
      onCustomComplete: (result) => {
        showCelebration(result);
      },
    });
  }

  renderCurrentRound();
  return runCleanup;
}
