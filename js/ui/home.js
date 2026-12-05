/**
 * Home Screen:
 * - Multi-kid profile switcher
 * - Today's 4-pillar Daily Mix Hero Card
 * - Forgiving Monthly Sticker Calendar & Studio Shelf
 * - Free Play Lab (all 16 mini-games with pillar filters & effective tier badges)
 */

import { getAvatarSvg, PILLAR_ICONS, STAR_SVG, STUDIO_BADGES, STUDIO_SHELF_ITEMS } from '../avatars.js';
import { getDailyMix, getMonthCalendarData } from '../daily.js';
import { PILLARS, GAMES } from '../games/index.js';
import { getEffectiveTier, getGameStage, getTierInfo, getTodayKey } from '../storage.js';
import { escapeHtml } from '../games/utils.js';

let progressDrawerOpen = false;

export function renderHome(container, state, activeProfile, activeFilter, handlers) {
  const todayKey = getTodayKey();
  const dailyGames = getDailyMix(todayKey);
  const dp = activeProfile.dailyProgress[todayKey] || { doneGameIds: [], completed: false };
  const doneSet = new Set(dp.doneGameIds || []);
  const nextDailyIdx = dailyGames.findIndex((g) => !doneSet.has(g.meta.id));
  const dailyDoneCount = dailyGames.filter((g) => doneSet.has(g.meta.id)).length;
  const isDailyComplete = dailyDoneCount === dailyGames.length;
  const computeTier = getEffectiveTier(activeProfile, 'compute');
  const hasTimedSprintToday =
    dailyGames.some((g) => g.meta.timed) && computeTier >= 2 && !activeProfile.calmMode;
  const calData = getMonthCalendarData(activeProfile.completedDates);
  const totalStars = (activeProfile.completedDates || []).length;
  const unlockedSet = new Set(activeProfile.unlockedBadges || []);

  // Show unlocked badges + up to 2 upcoming targets inside expandable progress drawer
  const unlockedBadges = STUDIO_BADGES.filter((b) => unlockedSet.has(b.id));
  const nextBadges = STUDIO_BADGES.filter((b) => !unlockedSet.has(b.id)).slice(0, Math.max(2, 4 - unlockedBadges.length));
  const displayBadges = [...unlockedBadges.slice(-4), ...nextBadges].slice(0, 6);

  const unlockedShelfCount = STUDIO_SHELF_ITEMS.filter((it) => totalStars >= it.starsRequired).length;
  const nextShelfItem = STUDIO_SHELF_ITEMS.find((it) => totalStars < it.starsRequired);
  const latestUnlockedItem =
    unlockedShelfCount > 0 ? STUDIO_SHELF_ITEMS[unlockedShelfCount - 1] : null;
  const previewShelfItem = latestUnlockedItem || nextShelfItem || STUDIO_SHELF_ITEMS[0];

  const filteredGames =
    activeFilter === 'all' ? GAMES : GAMES.filter((g) => g.meta.pillar === activeFilter);

  container.innerHTML = `
    <section class="profile-strip" aria-label="Choose player profile">
      <span class="profile-strip-label">Player</span>
      ${state.profiles
        .map((p) => {
          const pTier = getTierInfo(p.tier);
          const isCurrent = p.id === activeProfile.id;
          const redundantTier = p.name.toLowerCase().includes(pTier.name.toLowerCase());
          const subLabel = redundantTier ? pTier.ageLabel : `${pTier.name} · ${pTier.ageLabel}`;
          return `
            <button type="button"
                    class="profile-chip ${isCurrent ? 'active' : ''} ${redundantTier ? 'is-preset-name' : ''}"
                    data-profile-id="${escapeHtml(p.id)}"
                    aria-pressed="${isCurrent}">
              <span class="profile-avatar">${getAvatarSvg(p.avatar)}</span>
              <span class="profile-meta">
                <span class="profile-name">${escapeHtml(p.name)}</span>
                <span class="profile-tier">${escapeHtml(subLabel)}</span>
              </span>
            </button>
          `;
        })
        .join('')}
    </section>

    <section class="card daily-hero" aria-label="Today's Daily Mix">
      <div class="daily-hero-header">
        <div>
          <p class="daily-greeting">Hi ${escapeHtml(activeProfile.name)}!</p>
          <h1 class="daily-title">
            ${isDailyComplete ? "Today's Mix Complete! ★" : "Today's Thinking Mix"}
          </h1>
          <p class="daily-desc">
            ${
              isDailyComplete
                ? 'Gold star earned! Stop on a high note or explore Free Play below.'
                : '4 quick puzzles picked for you — one from each studio room!'
            }
          </p>
        </div>
      </div>

      <div class="mix-lineup" role="list" aria-label="Today's 4 games">
        ${dailyGames
          .map((g, idx) => {
            const isDone = doneSet.has(g.meta.id);
            const isNext = !isDailyComplete && idx === nextDailyIdx;
            return `
              <button type="button"
                      role="listitem"
                      class="mix-step ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}"
                      data-daily-game="${escapeHtml(g.meta.id)}">
                <div class="mix-step-top">
                  <span class="pillar-dot ${g.meta.pillar}"></span>
                  <span class="mix-step-status">${isDone ? '✓ Done' : isNext ? 'Up Next' : `Step ${idx + 1}`}</span>
                </div>
                <span class="mix-step-pillar">${escapeHtml(g.meta.pillarLabel)}</span>
                <span class="mix-step-game">${escapeHtml(g.meta.title)}</span>
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="daily-actions">
        ${
          isDailyComplete
            ? `<a href="#free-play-lab" class="btn btn-primary btn-lg" id="btn-jump-freeplay">Explore Free Play ↓</a>
               <button type="button" class="btn btn-secondary" id="btn-replay-mix">Replay Mix</button>`
            : `<button type="button" class="btn btn-primary btn-lg" id="btn-start-daily">
                 ${dailyDoneCount === 0 ? "Start Today's Mix →" : `Continue Mix (${dailyDoneCount}/4) →`}
               </button>
               <span class="daily-note">${
                 hasTimedSprintToday
                   ? '3 untimed + 1 calm 60s Fact Sprint'
                   : 'All untimed · Take your time'
               }</span>`
        }
      </div>
    </section>

    <section class="card progress-summary-card" aria-label="Stars, calendar and studio shelf">
      <button type="button"
              class="progress-summary-toggle"
              id="btn-toggle-progress"
              aria-expanded="${String(progressDrawerOpen)}"
              aria-controls="progress-drawer-body">
        <div class="progress-summary-left">
          <span class="progress-preview-art ${latestUnlockedItem ? 'unlocked' : 'upcoming'}" aria-hidden="true">
            ${previewShelfItem ? previewShelfItem.svg : STAR_SVG}
          </span>
          <div class="progress-summary-copy">
            <span class="progress-summary-title">
              ★ ${totalStars} ${totalStars === 1 ? 'Star' : 'Stars'} · ${unlockedShelfCount}/${STUDIO_SHELF_ITEMS.length} Shelf
            </span>
            <span class="progress-summary-sub">
              ${
                nextShelfItem
                  ? `Next keepsake: ${escapeHtml(nextShelfItem.title)} at ★ ${nextShelfItem.starsRequired}`
                  : 'All 12 Studio Shelf keepsakes collected!'
              }
            </span>
          </div>
        </div>
        <span class="progress-toggle-pill">
          ${progressDrawerOpen ? 'Hide Shelf ▴' : 'Calendar & Shelf ▾'}
        </span>
      </button>

      <div class="progress-drawer-body" id="progress-drawer-body" ${progressDrawerOpen ? '' : 'hidden'}>
        <div class="progress-drawer-grid">
          <div class="drawer-cal-panel" aria-label="Monthly sticker calendar and milestones">
            <div class="calendar-header">
              <h2 class="calendar-title">${escapeHtml(calData.monthName)}</h2>
              <span class="calendar-count">★ ${calData.starsThisMonth} ${calData.starsThisMonth === 1 ? 'day' : 'days'}</span>
            </div>

            <div class="calendar-grid" aria-label="Days completed this month">
              ${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="cal-dow">${d}</div>`).join('')}
              ${calData.cells
                .map((cell) => {
                  if (cell.empty) return '<div class="cal-cell empty"></div>';
                  return `
                    <div class="cal-cell ${cell.hasStar ? 'has-star' : ''} ${cell.isToday ? 'is-today' : ''}"
                         title="${cell.key}${cell.hasStar ? ' — Daily Mix completed!' : ''}">
                      ${cell.hasStar ? STAR_SVG : cell.day}
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="badge-shelf" aria-label="Mastery milestones">
              <div class="badge-shelf-head">
                <span>Mastery Milestones</span>
                <span>${unlockedSet.size}/${STUDIO_BADGES.length}</span>
              </div>
              <div class="badge-pills">
                ${displayBadges
                  .map((b) => {
                    const unlocked = unlockedSet.has(b.id);
                    return `<span class="studio-badge ${unlocked ? `unlocked ${b.pillar}` : ''}" title="${escapeHtml(b.desc)}">${unlocked ? '★ ' : ''}${escapeHtml(b.title)}</span>`;
                  })
                  .join('')}
              </div>
            </div>
          </div>

          <div class="drawer-shelf-panel" aria-label="Studio Shelf collection">
            <div class="shelf-head">
              <div>
                <h2 class="shelf-title">${escapeHtml(activeProfile.name)}’s Studio Shelf</h2>
                <p class="shelf-sub">Earn permanent keepsakes with every Daily Mix star.</p>
              </div>
            </div>
            <div class="shelf-ledge" role="list" aria-label="Studio keepsakes">
              ${STUDIO_SHELF_ITEMS.map((item) => {
                const unlocked = totalStars >= item.starsRequired;
                return `
                  <div role="listitem"
                       class="shelf-item ${unlocked ? 'unlocked' : 'locked'}"
                       title="${escapeHtml(item.title)} (${unlocked ? 'Unlocked!' : `Unlocks at ${item.starsRequired} total daily stars`})">
                    <div class="shelf-item-art">${item.svg}</div>
                    <span class="shelf-item-label">${unlocked ? escapeHtml(item.title) : `★ ${item.starsRequired}`}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="free-play-lab" aria-label="Free Play Lab">
      <div class="section-header">
        <div>
          <h2 class="section-title">Free Play Lab</h2>
          <p class="section-sub">Pick any puzzle room to explore at your own pace!</p>
        </div>

        <div class="pillar-filter" role="tablist" aria-label="Filter games by thinking pillar">
          <button type="button" class="filter-btn ${activeFilter === 'all' ? 'active' : ''}" data-filter="all">All (${GAMES.length})</button>
          ${PILLARS.map(
            (pil) =>
              `<button type="button" class="filter-btn ${activeFilter === pil.id ? 'active' : ''}" data-filter="${pil.id}">${escapeHtml(pil.name)}</button>`
          ).join('')}
        </div>
      </div>

      <div class="games-grid">
        ${filteredGames
          .map((g) => {
            const effTier = getTierInfo(getEffectiveTier(activeProfile, g.meta.pillar));
            const stats = activeProfile.gameStats[g.meta.id];
            const stage = getGameStage(activeProfile, g.meta.id);
            const showSprint = g.meta.timed && effTier.id >= 2 && !activeProfile.calmMode;
            return `
              <button type="button" class="game-card" data-free-game="${escapeHtml(g.meta.id)}">
                <div>
                  <div class="game-card-top">
                    <span class="game-icon-wrap ${g.meta.pillar}">${PILLAR_ICONS[g.meta.pillar]}</span>
                    <div class="game-card-tags">
                      ${stage >= 2 ? `<span class="stage-pill">S${stage}</span>` : ''}
                      <span class="game-pillar-tag ${g.meta.pillar}">${escapeHtml(g.meta.pillarLabel)}</span>
                    </div>
                  </div>
                  <h3 class="game-card-title">${escapeHtml(g.meta.title)}</h3>
                  <p class="game-card-desc">${escapeHtml(g.meta.shortDesc)}</p>
                </div>
                <div class="game-card-footer">
                  <span class="game-card-badge">${escapeHtml(effTier.name)}${showSprint ? ' · 60s' : ''}</span>
                  <span>${stats ? `${stats.plays}×` : 'Play →'}</span>
                </div>
              </button>
            `;
          })
          .join('')}
      </div>
    </section>
  `;

  // Bind events
  container.querySelectorAll('[data-profile-id]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSelectProfile(btn.dataset.profileId));
  });

  const progressBtn = container.querySelector('#btn-toggle-progress');
  const progressBody = container.querySelector('#progress-drawer-body');
  if (progressBtn && progressBody) {
    progressBtn.addEventListener('click', () => {
      progressDrawerOpen = !progressDrawerOpen;
      progressBody.hidden = !progressDrawerOpen;
      progressBtn.setAttribute('aria-expanded', String(progressDrawerOpen));
      const pill = progressBtn.querySelector('.progress-toggle-pill');
      if (pill) pill.textContent = progressDrawerOpen ? 'Hide Shelf ▴' : 'Calendar & Shelf ▾';
    });
  }

  const startDailyBtn = container.querySelector('#btn-start-daily');
  if (startDailyBtn) {
    startDailyBtn.addEventListener('click', () => {
      const targetGame = dailyGames[Math.max(0, nextDailyIdx)];
      handlers.onStartGame(targetGame.meta.id, { isDailyMix: true, dailyGames });
    });
  }

  const replayMixBtn = container.querySelector('#btn-replay-mix');
  if (replayMixBtn) {
    replayMixBtn.addEventListener('click', () => {
      handlers.onStartGame(dailyGames[0].meta.id, { isDailyMix: true, dailyGames });
    });
  }

  container.querySelectorAll('[data-daily-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onStartGame(btn.dataset.dailyGame, { isDailyMix: true, dailyGames });
    });
  });

  container.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onFilterChange(btn.dataset.filter));
  });

  container.querySelectorAll('[data-free-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onStartGame(btn.dataset.freeGame, { isDailyMix: false, dailyGames });
    });
  });
}
