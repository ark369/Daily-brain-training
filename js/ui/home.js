/**
 * Home Screen (Streamlined Kid-First Montessori Edition):
 * - Compact avatar + name switcher (no age/tier clutter under kids' names)
 * - Clean Today's Mix hero with 4 custom-illustrated game tiles and 1 clear Play CTA
 * - Slim Stars & Keepsake Shelf bar (or compact Lab Skill meters for Tier 4 Lab View)
 * - Icon-first All Games launcher where every game has its own recognizable artwork
 */

import { getAvatarSvg, getGameIcon, STAR_SVG, STUDIO_BADGES, STUDIO_SHELF_ITEMS, UI_ICONS } from '../avatars.js';
import { getDailyMix, getBonusMix, getMonthCalendarData } from '../daily.js';
import { PILLARS, GAMES } from '../games/index.js';
import { getTodayKey, saveState } from '../storage.js';
import { getEffectiveSkill, getDueReviewCount } from '../adaptive.js';
import { escapeHtml } from '../games/utils.js';

let progressDrawerOpen = false;

export function renderHome(container, state, activeProfile, activeFilter, handlers) {
  const todayKey = getTodayKey();
  const prevMix = activeProfile.dailyProgress?.[todayKey]?.mixIds;
  const hadLockedMix = Array.isArray(prevMix) && prevMix.length === PILLARS.length;
  const dailyGames = getDailyMix(todayKey, activeProfile);
  if (!hadLockedMix) {
    saveState(state);
  }

  const dp = activeProfile.dailyProgress[todayKey] || { doneGameIds: [], completed: false };
  const doneSet = new Set(dp.doneGameIds || []);
  const nextDailyIdx = dailyGames.findIndex((g) => !doneSet.has(g.meta.id));
  const dailyDoneCount = dailyGames.filter((g) => doneSet.has(g.meta.id)).length;
  const isDailyComplete = dailyDoneCount === dailyGames.length;
  const isLabView = Boolean(activeProfile.labMode);

  const totalStars = (activeProfile.completedDates || []).length;
  const unlockedShelfCount = STUDIO_SHELF_ITEMS.filter((it) => totalStars >= it.starsRequired).length;
  const nextShelfItem = STUDIO_SHELF_ITEMS.find((it) => totalStars < it.starsRequired);
  const latestUnlockedItem =
    unlockedShelfCount > 0 ? STUDIO_SHELF_ITEMS[unlockedShelfCount - 1] : null;
  const previewShelfItem = latestUnlockedItem || nextShelfItem || STUDIO_SHELF_ITEMS[0];

  // Memoize per-game skill & due counts so each game is computed at most once per Home render
  const skillCache = new Map();
  const dueCache = new Map();
  const getSkillCached = (g) => {
    let v = skillCache.get(g.meta.id);
    if (!v) {
      v = getEffectiveSkill(activeProfile, g.meta.id, g.meta.pillar, todayKey);
      skillCache.set(g.meta.id, v);
    }
    return v;
  };
  const getDueCached = (g) => {
    let v = dueCache.get(g.meta.id);
    if (!v) {
      v = getDueReviewCount(activeProfile, g.meta.id, todayKey);
      dueCache.set(g.meta.id, v);
    }
    return v;
  };

  // Lab View pillar averages for older kids (10-11+) — only computed when Lab View is active
  const pillarAvgs = isLabView
    ? PILLARS.map((pil) => {
        const pilGames = GAMES.filter((g) => g.meta.pillar === pil.id);
        const avg =
          pilGames.reduce((s, g) => s + getSkillCached(g).rating, 0) / pilGames.length;
        return { pil, avg: Number(avg.toFixed(1)) };
      })
    : [];

  // Build progress drawer HTML lazily on first open so closed drawers don't parse 12 keepsake SVGs + 31 calendar cells
  function buildProgressDrawerHtml() {
    const calData = getMonthCalendarData(activeProfile.completedDates);
    const unlockedSet = new Set(activeProfile.unlockedBadges || []);
    const unlockedBadges = STUDIO_BADGES.filter((b) => unlockedSet.has(b.id));
    const nextBadges = STUDIO_BADGES.filter((b) => !unlockedSet.has(b.id)).slice(
      0,
      Math.max(2, 4 - unlockedBadges.length)
    );
    const displayBadges = [...unlockedBadges.slice(-4), ...nextBadges].slice(0, 6);

    if (isLabView) {
      return `
        <div class="drawer-cal-panel" aria-label="Monthly calendar and milestones">
          <div class="calendar-header">
            <h2 class="calendar-title">${escapeHtml(calData.monthName)}</h2>
            <span class="calendar-count">★ ${calData.starsThisMonth}</span>
          </div>
          <div class="calendar-grid">
            ${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="cal-dow">${d}</div>`).join('')}
            ${calData.cells
              .map((cell) => {
                if (cell.empty) return '<div class="cal-cell empty"></div>';
                return `<div class="cal-cell ${cell.hasStar ? 'has-star' : ''} ${cell.isToday ? 'is-today' : ''}">${cell.hasStar ? STAR_SVG : cell.day}</div>`;
              })
              .join('')}
          </div>
          <div class="badge-shelf" aria-label="Milestones">
            <div class="badge-shelf-head">
              <span>Milestones</span>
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
      `;
    }

    return `
      <div class="progress-drawer-grid">
        <div class="drawer-cal-panel" aria-label="Monthly sticker calendar">
          <div class="calendar-header">
            <h2 class="calendar-title">${escapeHtml(calData.monthName)}</h2>
            <span class="calendar-count">★ ${calData.starsThisMonth}</span>
          </div>

          <div class="calendar-grid" aria-label="Days completed this month">
            ${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<div class="cal-dow">${d}</div>`).join('')}
            ${calData.cells
              .map((cell) => {
                if (cell.empty) return '<div class="cal-cell empty"></div>';
                return `
                  <div class="cal-cell ${cell.hasStar ? 'has-star' : ''} ${cell.isToday ? 'is-today' : ''}"
                       title="${cell.key}${cell.hasStar ? ' — Completed!' : ''}">
                    ${cell.hasStar ? STAR_SVG : cell.day}
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="badge-shelf" aria-label="Milestones">
            <div class="badge-shelf-head">
              <span>Badges</span>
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

        <div class="drawer-shelf-panel" aria-label="Studio Shelf">
          <div class="shelf-head">
            <h2 class="shelf-title">${escapeHtml(activeProfile.name)}’s Shelf</h2>
          </div>
          <div class="shelf-ledge" role="list" aria-label="Studio keepsakes">
            ${STUDIO_SHELF_ITEMS.map((item) => {
              const unlocked = totalStars >= item.starsRequired;
              return `
                <div role="listitem"
                     class="shelf-item ${unlocked ? 'unlocked' : 'locked'}"
                     title="${escapeHtml(item.title)} (${unlocked ? 'Unlocked!' : `★ ${item.starsRequired}`})">
                  <div class="shelf-item-art">${item.svg}</div>
                  <span class="shelf-item-label">${unlocked ? escapeHtml(item.title) : `★ ${item.starsRequired}`}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderGamesGridHtml(filterId) {
    const list = filterId === 'all' ? GAMES : GAMES.filter((g) => g.meta.pillar === filterId);
    return list
      .map((g) => {
        const sk = isLabView ? getSkillCached(g) : null;
        const due = getDueCached(g);
        const cornerBadge =
          due.box1 > 0
            ? '<span class="tile-corner is-due" title="Review ready">↺</span>'
            : isLabView
              ? `<span class="tile-corner is-lv">${sk.rating.toFixed(1)}</span>`
              : '';
        return `
          <button type="button" class="game-card ${g.meta.pillar}" data-free-game="${escapeHtml(g.meta.id)}">
            ${cornerBadge}
            <span class="game-icon-wrap ${g.meta.pillar}">${getGameIcon(g.meta.id, g.meta.pillar)}</span>
            <span class="game-card-title">${escapeHtml(g.meta.title)}</span>
          </button>
        `;
      })
      .join('');
  }

  container.innerHTML = `
    <section class="profile-bar" aria-label="Switch player">
      <div class="profile-strip">
        ${state.profiles
          .map((p) => {
            const isCurrent = p.id === activeProfile.id;
            return `
              <button type="button"
                      class="profile-chip ${isCurrent ? 'active' : ''}"
                      data-profile-id="${escapeHtml(p.id)}"
                      aria-pressed="${isCurrent}">
                <span class="profile-avatar">${getAvatarSvg(p.avatar)}</span>
                <span class="profile-name">${escapeHtml(p.name)}</span>
              </button>
            `;
          })
          .join('')}
      </div>
      <button type="button"
              class="profile-sync-btn"
              id="btn-open-sync"
              aria-label="Sync to another device"
              title="Sync to another device">
        ${UI_ICONS.sync}
      </button>
    </section>

    <section class="card daily-hero ${isLabView ? 'is-lab-view' : ''}" aria-label="Today's Mix">
      <div class="daily-hero-header">
        <h1 class="daily-title">
          ${isDailyComplete ? 'All Done! ★' : "Today's Mix"}
        </h1>
        <div class="mix-progress-pill" aria-label="${dailyDoneCount} of ${dailyGames.length} finished">
          <span class="mix-progress-dots" aria-hidden="true">
            ${dailyGames
              .map(
                (g) =>
                  `<span class="mix-pdot ${g.meta.pillar} ${doneSet.has(g.meta.id) ? 'is-done' : ''}"></span>`
              )
              .join('')}
          </span>
          <span class="mix-progress-num">${dailyDoneCount}/${dailyGames.length}</span>
        </div>
      </div>

      <div class="mix-lineup" role="list" aria-label="Today's 4 games">
        ${dailyGames
          .map((g, idx) => {
            const isDone = doneSet.has(g.meta.id);
            const isNext = !isDailyComplete && idx === nextDailyIdx;
            const due = isDone ? { box1: 0 } : getDueCached(g);
            const sk = !isDone && isLabView ? getSkillCached(g) : null;
            const cornerTag = isDone
              ? '<span class="mix-corner is-done" aria-label="Done">✓</span>'
              : due.box1 > 0
                ? '<span class="mix-corner is-due" title="Review ready">↺</span>'
                : isLabView
                  ? `<span class="mix-corner is-lv">${sk.rating.toFixed(1)}</span>`
                  : isNext
                    ? '<span class="mix-corner is-play" aria-hidden="true">▶</span>'
                    : '';
            return `
              <button type="button"
                      role="listitem"
                      class="mix-step ${g.meta.pillar} ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}"
                      data-daily-game="${escapeHtml(g.meta.id)}">
                <span class="mix-step-icon ${g.meta.pillar}">${getGameIcon(g.meta.id, g.meta.pillar)}</span>
                <span class="mix-step-game">${escapeHtml(g.meta.title)}</span>
                ${cornerTag}
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="daily-actions">
        ${
          isDailyComplete
            ? `<button type="button" class="btn btn-primary btn-lg" id="btn-bonus-mix">Bonus Mix →</button>`
            : `<button type="button" class="btn btn-primary btn-lg" id="btn-start-daily">
                 ${dailyDoneCount === 0 ? 'Start Mix →' : `Continue (${dailyDoneCount}/4) →`}
               </button>`
        }
      </div>
    </section>

    ${
      isLabView
        ? `<section class="card lab-overview-card" aria-label="Skill profile">
             <div class="lab-overview-head">
               <div class="lab-head-meta">
                 <h2 class="lab-overview-title">Skills</h2>
                 <span class="lab-star-chip">★ ${totalStars} ${totalStars === 1 ? 'day' : 'days'}</span>
               </div>
               <button type="button" class="progress-toggle-pill" id="btn-toggle-progress" aria-expanded="${String(progressDrawerOpen)}" aria-controls="progress-drawer-body">
                 ${progressDrawerOpen ? 'Hide ▴' : 'Calendar ▾'}
               </button>
             </div>
             <div class="lab-pillar-grid">
               ${pillarAvgs
                 .map(
                   ({ pil, avg }) => `
                     <div class="lab-pillar-meter">
                       <div class="lab-pillar-row">
                         <span><span class="pillar-dot ${pil.id}" style="display:inline-block;margin-right:6px;"></span><strong>${escapeHtml(pil.name)}</strong></span>
                         <span class="lab-pillar-val">${avg.toFixed(1)}</span>
                       </div>
                       <div class="skill-bar-track">
                         <div class="skill-bar-fill ${pil.id}" style="width:${Math.min(100, Math.max(12, ((avg - 1) / 3.95) * 100))}%"></div>
                       </div>
                     </div>`
                 )
                 .join('')}
             </div>
             <div class="progress-drawer-body" id="progress-drawer-body" ${progressDrawerOpen ? '' : 'hidden'}>
               ${progressDrawerOpen ? buildProgressDrawerHtml() : ''}
             </div>
           </section>`
        : `<section class="card progress-summary-card" aria-label="Stars and studio shelf">
             <button type="button"
                     class="progress-summary-toggle"
                     id="btn-toggle-progress"
                     aria-expanded="${String(progressDrawerOpen)}"
                     aria-controls="progress-drawer-body">
               <div class="progress-summary-left">
                 <span class="progress-preview-art ${latestUnlockedItem ? 'unlocked' : 'upcoming'}" aria-hidden="true">
                   ${previewShelfItem ? previewShelfItem.svg : STAR_SVG}
                 </span>
                 <span class="progress-summary-title">
                   ★ ${totalStars} · ${unlockedShelfCount}/${STUDIO_SHELF_ITEMS.length} Shelf
                 </span>
               </div>
               <span class="progress-toggle-pill">
                 ${progressDrawerOpen ? 'Hide ▴' : 'Shelf ▾'}
               </span>
             </button>

             <div class="progress-drawer-body" id="progress-drawer-body" ${progressDrawerOpen ? '' : 'hidden'}>
               ${progressDrawerOpen ? buildProgressDrawerHtml() : ''}
             </div>
           </section>`
    }

    <section id="free-play-lab" class="free-play-section" aria-label="All Games">
      <div class="section-header">
        <h2 class="section-title">All Games</h2>

        <div class="pillar-filter" role="tablist" aria-label="Filter games">
          <button type="button" class="filter-btn ${activeFilter === 'all' ? 'active' : ''}" data-filter="all">All</button>
          ${PILLARS.map(
            (pil) =>
              `<button type="button" class="filter-btn ${activeFilter === pil.id ? 'active' : ''}" data-filter="${pil.id}">
                 <span class="pillar-dot ${pil.id}" aria-hidden="true"></span>${escapeHtml(pil.name)}
               </button>`
          ).join('')}
        </div>
      </div>

      <div class="games-grid" id="home-games-grid">
        ${renderGamesGridHtml(activeFilter)}
      </div>
    </section>
  `;

  // Bind events
  let drawerHydrated = progressDrawerOpen;
  let currentFilter = activeFilter;
  const gamesGridEl = container.querySelector('#home-games-grid');

  function bindFreeGameButtons() {
    if (!gamesGridEl) return;
    gamesGridEl.querySelectorAll('[data-free-game]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handlers.onStartGame(btn.dataset.freeGame, { isDailyMix: false, dailyGames });
      });
    });
  }
  bindFreeGameButtons();

  container.querySelectorAll('[data-profile-id]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSelectProfile(btn.dataset.profileId));
  });

  const syncBtn = container.querySelector('#btn-open-sync');
  if (syncBtn && handlers.onOpenSync) {
    syncBtn.addEventListener('click', () => handlers.onOpenSync());
  }

  const progressBtn = container.querySelector('#btn-toggle-progress');
  const progressBody = container.querySelector('#progress-drawer-body');
  if (progressBtn && progressBody) {
    progressBtn.addEventListener('click', () => {
      progressDrawerOpen = !progressDrawerOpen;
      if (progressDrawerOpen && !drawerHydrated) {
        progressBody.innerHTML = buildProgressDrawerHtml();
        drawerHydrated = true;
      }
      progressBody.hidden = !progressDrawerOpen;
      progressBtn.setAttribute('aria-expanded', String(progressDrawerOpen));
      if (isLabView) {
        progressBtn.textContent = progressDrawerOpen ? 'Hide ▴' : 'Calendar ▾';
      } else {
        const pill = progressBtn.querySelector('.progress-toggle-pill');
        if (pill) pill.textContent = progressDrawerOpen ? 'Hide ▴' : 'Shelf ▾';
      }
    });
  }

  const startDailyBtn = container.querySelector('#btn-start-daily');
  if (startDailyBtn) {
    startDailyBtn.addEventListener('click', () => {
      const targetGame = dailyGames[Math.max(0, nextDailyIdx)];
      handlers.onStartGame(targetGame.meta.id, { isDailyMix: true, dailyGames });
    });
  }

  const bonusMixBtn = container.querySelector('#btn-bonus-mix');
  if (bonusMixBtn) {
    bonusMixBtn.addEventListener('click', () => {
      const todayIds = dailyGames.map((g) => g.meta.id);
      const bonusGames = getBonusMix(todayKey, activeProfile, todayIds);
      handlers.onStartGame(bonusGames[0].meta.id, {
        isDailyMix: false,
        isBonusMix: true,
        dailyGames,
        bonusGames,
      });
    });
  }

  container.querySelectorAll('[data-daily-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onStartGame(btn.dataset.dailyGame, { isDailyMix: true, dailyGames });
    });
  });

  const filterButtons = Array.from(container.querySelectorAll('[data-filter]'));
  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextFilter = btn.dataset.filter;
      if (nextFilter !== currentFilter && gamesGridEl) {
        currentFilter = nextFilter;
        filterButtons.forEach((b) => b.classList.toggle('active', b.dataset.filter === nextFilter));
        gamesGridEl.innerHTML = renderGamesGridHtml(nextFilter);
        bindFreeGameButtons();
      }
      handlers.onFilterChange(nextFilter);
    });
  });
}
