/**
 * Game Session Shell (Closed-Loop Adaptive, Low-Noise Mobile-First Edition):
 * - Runs each game at its live continuous skill rating (1.0–4.9) via js/adaptive.js
 * - Provides graduated scaffolding ONLY where a game supplies a real puzzle-specific walkthrough
 * - Auto-advances smoothly on visual/kinesthetic wins; pauses manually ONLY for genuine concept reveals
 * - Uses tailored game-specific reflections (never mismatched generic pillar prompts)
 * - Uses a snappy Mix Handoff between Daily/Bonus Mix games, saving full celebration + Teach-Back for the finish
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
import { escapeHtml, shouldIgnoreKeyEvent } from '../games/utils.js';
import {
  recordSessionStart,
  recordSessionComplete,
  recordSessionAbandon,
  recordGameScaffold,
  recordFeatureEvent,
} from '../telemetry.js';

function buildFallbackTeachBack(gameMod, round) {
  if (round && round.teachBack) return round.teachBack;
  const map = {
    visualize: `Trace your solution from ${gameMod.meta.title} with a finger and show someone nearby!`,
    compute: `Explain your favorite shortcut from ${gameMod.meta.title} out loud!`,
    analyze: `Tell someone which clue you used FIRST in ${gameMod.meta.title}!`,
    wordcraft: `Use a word you practiced in ${gameMod.meta.title} in a silly sentence tonight!`,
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

/**
 * @param {HTMLElement} container
 * @param {import('../types.js').AppState} state
 * @param {import('../types.js').Profile} profile
 * @param {import('../types.js').GameModule} gameMod
 * @param {{ isDailyMix?: boolean, isBonusMix?: boolean, dailyGames?: import('../types.js').GameModule[], bonusGames?: import('../types.js').GameModule[] }} [options]
 * @param {{ onExitHome: () => void, onStartGame: (gameId: string, opts?: Object) => void, onToggleSound?: () => boolean }} handlers
 * @returns {() => void} Teardown cleanup function
 */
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
  let sessionCompleted = false;
  let sessionAbandonLogged = false;
  let activeCleanups = [];
  let sessionKeyHandler = null;

  recordSessionStart(gameMod.meta.id, { isDailyMix, isBonusMix });

  function runCleanup() {
    stopSpeaking();
    if (sessionKeyHandler) {
      window.removeEventListener('keydown', sessionKeyHandler);
      sessionKeyHandler = null;
    }
    if (activeCleanups.length > 0) {
      const fns = activeCleanups;
      activeCleanups = [];
      for (const fn of fns) {
        try {
          fn();
        } catch {
          // ensure one failing cleanup never blocks subsequent teardowns
        }
      }
    }
  }

  function teardownSession() {
    if (!sessionCompleted && !sessionAbandonLogged) {
      sessionAbandonLogged = true;
      recordSessionAbandon(gameMod.meta.id, roundIdx);
    }
    runCleanup();
  }

  function exitToHome() {
    teardownSession();
    handlers.onExitHome();
  }

  function showCelebration({ correct, attempts, masteryNote, teachBack, qualityAvg }) {
    sessionCompleted = true;
    runCleanup();
    playCelebrate();

    // Anti-mashing effort guard: forgiving of honest struggle; blocks blatant blind rapid-clicking
    const cleanRatio = attempts > 0 ? correct / attempts : 1;
    const effortVerified = !(totalRapidMashes >= 4 && attempts >= 3 && cleanRatio < 0.25);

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

    recordSessionComplete(gameMod.meta.id, {
      completedDailyNow,
      completedBonusNow: Boolean(isBonusMix && !nextUnfinishedBonus),
    });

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

    const isGenericCleanNote = Boolean(masteryNote && /^\d+\/\d+\s+solved cleanly$/i.test(masteryNote.trim()));
    const subText = !effortVerified
      ? 'Slow down and try one careful round!'
      : completedDailyNow
        ? 'All 4 puzzles done today!'
        : nextStepGame
          ? `Up next: ${nextStepGame.meta.title}`
          : isGenericCleanNote
            ? ''
            : masteryNote || '';

    const newBadgeObjs = (newBadges || [])
      .map((id) => STUDIO_BADGES.find((b) => b.id === id))
      .filter(Boolean);
    const newShelfItem =
      !isLabView && unlockedShelfCount
        ? STUDIO_SHELF_ITEMS.find((it) => it.starsRequired === unlockedShelfCount)
        : null;

    const isMidMixHandoff = Boolean(effortVerified && nextStepGame && !completedDailyNow);
    const activeMixTotal = isDailyMix ? dailyGames.length : isBonusMix ? bonusGames.length : 0;
    const activeMixDone = isDailyMix
      ? dp.doneGameIds.length
      : isBonusMix
        ? bonusDone.filter((id) => bonusGames.some((g) => g.meta.id === id)).length
        : 0;
    const activeMixGames = isDailyMix ? dailyGames : isBonusMix ? bonusGames : [];
    const activeDoneSet = new Set(isDailyMix ? dp.doneGameIds : bonusDone);

    const speakSummary = !effortVerified
      ? 'Let us slow down and try one careful round!'
      : completedDailyNow
        ? `Way to go ${profile.name}! You finished your whole daily mix!`
        : isMidMixHandoff
          ? `Nice job! Up next, ${nextStepGame.meta.title}!`
          : `Awesome job finishing ${gameMod.meta.title}!`;
    speakText(speakSummary);

    const deltaTag =
      skillDelta >= 0.05
        ? ` (+${skillDelta.toFixed(2)})`
        : '';

    const badgesHtml =
      effortVerified && (newBadgeObjs.length > 0 || isNewPersonalBest || stageUp || newAvatarKey || sessionCrossedUp)
        ? `<div class="badge-pills" style="justify-content:center;">
            ${sessionCrossedUp ? `<span class="studio-badge unlocked visualize">★ Level Up: ${escapeHtml(getTierInfo(updatedSkill.tier).name)}!</span>` : ''}
            ${stageUp && !sessionCrossedUp ? `<span class="studio-badge unlocked visualize">★ Stage ${stageUp.to}!</span>` : ''}
            ${!isLabView && newAvatarKey ? `<span class="studio-badge unlocked analyze">★ New Avatar: ${escapeHtml(getAvatarLabel(newAvatarKey))}!</span>` : ''}
            ${isNewPersonalBest ? '<span class="studio-badge unlocked compute">★ Personal Best!</span>' : ''}
            ${newBadgeObjs
              .map(
                (b) =>
                  `<span class="studio-badge unlocked ${b.pillar}">★ ${escapeHtml(b.title)}</span>`
              )
              .join('')}
           </div>`
        : '';

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (isMidMixHandoff) {
      const scoreSummary =
        attempts > 0 && gameMod.meta.id !== 'fact-studio'
          ? `${correct}/${attempts} clean`
          : `${correct} accurate`;
      container.innerHTML = `
        <section class="card celebration-card is-mix-handoff ${isLabView ? 'is-lab-view' : ''} animate-pop" aria-label="Game complete">
          <div class="mix-handoff-top">
            <span class="mix-handoff-check" aria-hidden="true">✓</span>
            <div class="mix-progress-pill" aria-label="${activeMixDone} of ${activeMixTotal} games done">
              <span class="mix-progress-dots" aria-hidden="true">
                ${activeMixGames
                  .map(
                    (g) =>
                      `<span class="mix-pdot ${g.meta.pillar} ${activeDoneSet.has(g.meta.id) ? 'is-done' : ''}"></span>`
                  )
                  .join('')}
              </span>
              <span class="mix-progress-num">${activeMixDone}/${activeMixTotal}</span>
            </div>
          </div>

          <div class="mix-handoff-copy">
            <h1>${escapeHtml(gameMod.meta.title)} Done!</h1>
            <p class="mix-handoff-meta">${escapeHtml(scoreSummary)}${isLabView ? ` · ${escapeHtml(formatSkillBadge(updatedSkill.rating, { labMode: true }))}${escapeHtml(deltaTag)}` : ''}</p>
          </div>

          ${badgesHtml}

          <div class="celebration-actions">
            <button type="button" class="btn btn-primary btn-lg" id="btn-next-daily">
              Next: ${escapeHtml(nextStepGame.meta.title)} →
            </button>
            <button type="button" class="btn btn-ghost" id="btn-pause-home">Home</button>
          </div>
        </section>
      `;
    } else {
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
            <h1 style="font-size:clamp(1.55rem, 3.2vw, 2.15rem);margin-bottom:${subText ? '8px' : '0'};">${escapeHtml(headline)}</h1>
            ${subText ? `<p class="daily-desc" style="margin:0 auto;">${escapeHtml(subText)}</p>` : ''}
          </div>

          ${
            newShelfItem
              ? `<div class="shelf-unlock-banner animate-pop">
                   ${newShelfItem.svg}
                   <div style="text-align:left;">
                     <strong>Shelf Keepsake Unlocked!</strong>
                     <div style="font-size:0.86rem;color:var(--ink-secondary);">${escapeHtml(newShelfItem.title)}</div>
                   </div>
                 </div>`
              : ''
          }

          ${badgesHtml}

          <div class="celebration-stats">
            <div class="stat-tile">
              <div class="stat-value">${correct}${attempts > 0 && gameMod.meta.id !== 'fact-studio' ? ` / ${attempts}` : ''}</div>
              <div class="stat-label">${gameMod.meta.id === 'fact-studio' && !profile.calmMode ? 'Accurate' : 'Clean Solves'}</div>
            </div>
            ${
              isLabView
                ? `<div class="stat-tile">
                     <div class="stat-value">${escapeHtml(formatSkillBadge(updatedSkill.rating, { labMode: true }))}</div>
                     <div class="stat-label">Skill${escapeHtml(deltaTag)}</div>
                   </div>`
                : ''
            }
            ${
              isDailyMix
                ? `<div class="stat-tile">
                     <div class="stat-value">${activeMixDone} / ${activeMixTotal}</div>
                     <div class="stat-label">Today's Mix</div>
                   </div>`
                : isBonusMix
                  ? `<div class="stat-tile">
                       <div class="stat-value">${activeMixDone} / ${activeMixTotal}</div>
                       <div class="stat-label">Bonus Mix</div>
                     </div>`
                  : ''
            }
          </div>

          ${
            effortVerified
              ? `<div class="teach-back-card">
                   <div class="teach-back-kicker">Teach Someone</div>
                   <div class="teach-back-body">${escapeHtml(finalTeachBack)}</div>
                 </div>`
              : ''
          }

          <div class="celebration-actions">
            ${
              !effortVerified
                ? `<button type="button" class="btn btn-primary btn-lg" id="btn-play-again">Try 1 Careful Round →</button>
                   <button type="button" class="btn btn-secondary" id="btn-back-home-main">Home</button>`
                : completedDailyNow
                  ? `<button type="button" class="btn btn-primary btn-lg" id="btn-start-bonus-mix">
                       Bonus Mix →
                     </button>
                     <button type="button" class="btn btn-secondary" id="btn-back-home-main">
                       ${isLabView ? 'Lab Home' : 'Home'}
                     </button>`
                  : `<button type="button" class="btn btn-primary btn-lg" id="btn-back-home-main">Home</button>
                     <button type="button" class="btn btn-secondary" id="btn-play-again">Play Again</button>`
            }
          </div>
        </section>
      `;
    }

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
      const currentRound = rounds[roundIdx];
      const currentSubkind = currentRound?.subkind || currentRound?.kind || null;
      const freshSkill = getEffectiveSkill(profile, gameMod.meta.id, gameMod.meta.pillar, todayKey);
      // Snapshot recentPuzzles before probing so unplayed candidates from freshBatch don't evict real history
      const prevRecent = profile?.recentPuzzles
        ? Object.fromEntries(
            Object.entries(profile.recentPuzzles).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])
          )
        : null;
      const freshBatch = gameMod.generateSession(freshSkill.tier, profile, {
        ...freshSkill,
        isRescue: true,
      });
      if (prevRecent && profile) {
        profile.recentPuzzles = prevRecent;
      }
      const getRoundKey = (r) => r?.signature || r?.wordKey || r?.id || null;
      const currentKey = getRoundKey(currentRound);
      const existingKeys = new Set(rounds.map(getRoundKey).filter(Boolean));
      const validBatch = freshBatch.filter((r) => r && r.kind !== 'fact-studio-flow');
      const nonDupes = validBatch.filter((r) => {
        const k = getRoundKey(r);
        return !k || !existingKeys.has(k);
      });
      const candidate =
        (currentSubkind && nonDupes.find((r) => (r.subkind || r.kind) === currentSubkind)) ||
        nonDupes[0] ||
        validBatch.find((r) => getRoundKey(r) !== currentKey) ||
        validBatch[0] ||
        null;
      if (candidate) {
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
    const hasWorkedWalkthrough =
      !isCustomFlow &&
      (typeof gameMod.renderWorkedExample === 'function' ||
        (Array.isArray(round.workedSteps) && round.workedSteps.length > 0));
    let currentSpeakText = round.speakPrompt || round.prompt;
    let currentTipText = round.strategyTip || '';

    const activeMixList = isDailyMix ? dailyGames : isBonusMix ? bonusGames : [];
    const mixStepNum = activeMixList.length
      ? activeMixList.findIndex((g) => g.meta.id === gameMod.meta.id) + 1
      : 0;
    const levelPillText = profile.labMode
      ? `${formatSkillBadge(liveSkill.rating, { labMode: true, compact: true })}${mixStepNum ? ` · ${mixStepNum}/4` : ''}`
      : mixStepNum
        ? `${mixStepNum}/4`
        : '';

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
            ${
              levelPillText
                ? `<span class="tier-badge session-tier-pill">${escapeHtml(levelPillText)}</span>`
                : ''
            }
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
              ? `<div class="isomorphic-pill">Your Turn · Fresh One</div>`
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
            <div class="strategy-step2-bar" id="strategy-step2-bar" ${hasWorkedWalkthrough ? '' : 'hidden'}>
              <button type="button" class="btn btn-secondary strategy-walk-btn" id="btn-worked-example" ${hasWorkedWalkthrough ? '' : 'hidden'}>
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
      recordFeatureEvent('speakPrompt');
      speakText(currentSpeakText, true);
    });

    let usedTip = false;
    let usedWorkedExample = false;
    let roundMissCount = 0;
    let roundRapidMashes = 0;
    let lastRetryTs = 0;
    let inRetryCooldown = false;
    let retryCooldownTimer = null;
    let autoAdvanceTimer = null;
    const roundStartMs = Date.now();
    const roundSubtype =
      round.subkind ||
      round.axis ||
      round.displayMode ||
      round.kind ||
      (round.signature ? String(round.signature).split(':')[0] : 'default');

    function clearAutoAdvance() {
      if (autoAdvanceTimer) {
        clearTimeout(autoAdvanceTimer);
        autoAdvanceTimer = null;
      }
    }

    function syncProgressDots() {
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

    function clearRetryCooldown() {
      if (retryCooldownTimer) {
        clearTimeout(retryCooldownTimer);
        retryCooldownTimer = null;
      }
      inRetryCooldown = false;
      mountEl.classList.remove('is-retry-cooling');
    }

    function startRetryCooldown(ms) {
      clearRetryCooldown();
      inRetryCooldown = true;
      mountEl.classList.add('is-retry-cooling');
      retryCooldownTimer = setTimeout(() => {
        retryCooldownTimer = null;
        inRetryCooldown = false;
        mountEl.classList.remove('is-retry-cooling');
      }, ms);
    }

    // Intercept rapid clicks inside #round-mount during the brief reading beat so learners absorb the clue
    const onMountGuardClick = (e) => {
      if (!inRetryCooldown) return;
      // Always allow audio "hear word" helper buttons during the reading beat
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('.choice-hear-btn, .wb-tile-audio')) {
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      roundRapidMashes += 1;
      totalRapidMashes += 1;
      const bannerEl = feedbackSlot.querySelector('.feedback-banner.retry');
      if (bannerEl) {
        bannerEl.setAttribute('data-pace-guarded', 'true');
        bannerEl.classList.remove('is-pace-pulsed');
        void bannerEl.offsetWidth;
        bannerEl.classList.add('is-pace-pulsed');
      }
    };
    mountEl.addEventListener('click', onMountGuardClick, true);
    activeCleanups.push(() => {
      clearRetryCooldown();
      clearAutoAdvance();
      mountEl.removeEventListener('click', onMountGuardClick, true);
    });

    function openWorkedExample() {
      if (usedWorkedExample || !hasWorkedWalkthrough) return;
      usedWorkedExample = true;
      usedTip = true;
      recordGameScaffold(gameMod.meta.id, 'worked');
      tipDrawer.hidden = false;
      tipBtn.setAttribute('aria-expanded', 'true');
      tipBtn.classList.add('is-open');
      const lbl = tipBtn.querySelector('.strategy-btn-label');
      if (lbl) lbl.textContent = 'Hide';
      if (tipStep1Text) tipStep1Text.hidden = true;
      if (tipStep2Bar) tipStep2Bar.hidden = true;
      workedBox.hidden = false;

      if (typeof gameMod.renderWorkedExample === 'function') {
        workedBox.innerHTML = '';
        gameMod.renderWorkedExample(workedBox, round);
      } else if (Array.isArray(round.workedSteps) && round.workedSteps.length > 0) {
        workedBox.innerHTML = `
          <div class="worked-ex-head">Step-by-Step</div>
          <ol class="worked-ex-steps">
            ${round.workedSteps
              .map(
                (st) => `<li><strong>${escapeHtml(st.label)}:</strong> ${escapeHtml(st.text)}</li>`
              )
              .join('')}
          </ol>
        `;
      }

      if (!isCustomFlow && !round.isIsomorphicFollowUp) {
        appendIsomorphicFollowUp();
        syncProgressDots();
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
      if (willShow && !usedTip) {
        recordGameScaffold(gameMod.meta.id, 'tip');
      }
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
        if (shouldIgnoreKeyEvent(e)) return;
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
          if (inRetryCooldown) {
            e.preventDefault();
            roundRapidMashes += 1;
            totalRapidMashes += 1;
            return;
          }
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
        if (typeof fn === 'function') activeCleanups.push(fn);
      },
      setPrompt: (newPrompt, newTip, newSpeak) => {
        promptEl.textContent = newPrompt;
        if (newTip !== undefined) {
          currentTipText = newTip;
          if (tipStep1Text) {
            tipStep1Text.textContent = newTip;
            tipStep1Text.hidden = false;
          }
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
        clearRetryCooldown();
        clearAutoAdvance();
        // Lock sibling choice buttons cleanly once solved
        mountEl.querySelectorAll('.choice-btn:not(.is-correct)').forEach((btn) => {
          btn.disabled = true;
        });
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
        if (rapidMash) {
          recordGameScaffold(gameMod.meta.id, 'rapidMash');
        }

        const wasRescue = Boolean(liveSkill.isRescue);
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
        if (!wasRescue && liveSkill.isRescue) {
          recordGameScaffold(gameMod.meta.id, 'rescue');
        }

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

        // Only surface a reflection beat when the game/round defines a tailored, puzzle-specific reflection
        const customReflection = meta.reflection || round.reflection || null;
        const shouldShowReflection =
          Boolean(customReflection && Array.isArray(customReflection.options)) &&
          !reflectionShown &&
          !meta.skipReflection &&
          !isCustomFlow &&
          liveSkill.rating >= 2.0 &&
          (roundIdx === Math.min(1, rounds.length - 1) || isLast);

        let reflectionHtml = '';
        let reflectionData = null;
        if (shouldShowReflection) {
          reflectionShown = true;
          reflectionData = customReflection;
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

        const parBadgeHtml =
          typeof meta.parMoves === 'number' && typeof meta.actualMoves === 'number'
            ? `<span class="par-pill ${meta.actualMoves <= meta.parMoves ? 'is-par' : ''}">
                 ${meta.actualMoves <= meta.parMoves ? '★ On Par' : `${meta.actualMoves} moves`} (Par ${meta.parMoves})
               </span>`
            : '';

        let advanced = false;
        function advanceRound(fromUserClick = false) {
          if (advanced) return;
          advanced = true;
          clearAutoAdvance();
          if (fromUserClick) playClick();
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
        }

        const shouldPauseForReveal = Boolean(meta.reveal || reflectionData);

        if (shouldPauseForReveal) {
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
                if (chosen) {
                  recordGameScaffold(gameMod.meta.id, chosen.good ? 'reflectGood' : 'reflectGuess');
                }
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
          if (!reflectionData) nextBtn.focus();
          nextBtn.addEventListener('click', () => advanceRound(true));
        } else {
          // Smooth auto-advance for visual/kinesthetic wins (tap or Enter skips immediately)
          const autoDelayMs = parBadgeHtml ? 1450 : 1150;
          feedbackSlot.innerHTML = `
            <button type="button" class="feedback-banner correct is-auto-advance" id="btn-next-round" style="--auto-ms:${autoDelayMs}ms;">
              <span>✓ ${escapeHtml(message)}</span>
              ${parBadgeHtml}
              <span class="auto-next-cue" aria-hidden="true">${isLast ? '★' : '→'}</span>
              <span class="auto-advance-bar" aria-hidden="true"></span>
            </button>
          `;
          const nextBtn = feedbackSlot.querySelector('#btn-next-round');
          nextBtn.addEventListener('click', () => advanceRound(true));
          autoAdvanceTimer = setTimeout(() => advanceRound(false), autoDelayMs);
        }
      },
      onRetry: (message, opts = {}) => {
        playRetry();
        const isValidationNudge = Boolean(opts.skipCooldown);
        let isRapidRetry = false;
        let cooldownMs = 0;

        if (!isValidationNudge) {
          recordGameScaffold(gameMod.meta.id, 'retry');
          const now = Date.now();
          roundMissCount += 1;
          if (lastRetryTs > 0 && now - lastRetryTs < 2000) {
            isRapidRetry = true;
            roundRapidMashes += 1;
            totalRapidMashes += 1;
          }
          lastRetryTs = now;
          cooldownMs = isRapidRetry ? 1800 : roundMissCount >= 2 ? 1400 : 900;
          startRetryCooldown(cooldownMs);

          // Queue 1 fresh isomorphic follow-up puzzle when solved by elimination (2+ misses or binary miss)
          if ((roundMissCount >= 2 || opts.forceFollowUp) && !isCustomFlow && !round.isIsomorphicFollowUp) {
            appendIsomorphicFollowUp();
            syncProgressDots();
          }
        }

        const offerWalkthrough = hasWorkedWalkthrough && roundMissCount >= 2 && !usedWorkedExample && !isCustomFlow;
        if (roundMissCount >= 2 && tipBtn && !tipBtn.hidden && tipDrawer.hidden) {
          tipBtn.classList.add('is-nudged');
        }

        feedbackSlot.innerHTML = `
          <div class="feedback-banner retry animate-shake${isRapidRetry ? ' is-pace-pulsed' : ''}" role="status" aria-live="polite"${isRapidRetry ? ' data-pace-guarded="true"' : ''}>
            <div class="retry-banner-body">
              <span>↺ ${escapeHtml(message)}</span>
            </div>
            ${
              offerWalkthrough
                ? `<button type="button" class="btn btn-secondary inline-walk-btn" id="btn-inline-walk">Show Me How →</button>`
                : ''
            }
            ${
              cooldownMs > 0
                ? `<span class="retry-cooldown-bar" style="--retry-cool-ms:${cooldownMs}ms;" aria-hidden="true"></span>`
                : ''
            }
          </div>
        `;
        if (profile.readAloud && message && !isValidationNudge) {
          speakText(message, false);
        }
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
        clearRetryCooldown();
        clearAutoAdvance();
        feedbackSlot.innerHTML = '';
      },
      onCustomComplete: (result) => {
        showCelebration(result);
      },
    });
  }

  renderCurrentRound();
  return teardownSession;
}
