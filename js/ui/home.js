/**
 * Home Screen (Closed-Loop Adaptive Edition):
 * - Multi-kid profile switcher
 * - Learner-aware Today's Thinking Mix + "Fresh Bonus Mix" for extended sessions
 * - Studio Shelf / Monthly Calendar OR cleaner "Lab View" mastery dashboard (default Tier 4 / toggleable)
 * - Free Play Lab showing live continuous per-game skill levels & overdue review cues
 */

import { getAvatarSvg, PILLAR_ICONS, STAR_SVG, STUDIO_BADGES, STUDIO_SHELF_ITEMS } from '../avatars.js';
import { getDailyMix, getBonusMix, getMonthCalendarData } from '../daily.js';
import { PILLARS, GAMES } from '../games/index.js';
import { getTierInfo, getTodayKey, saveState } from '../storage.js';
import {
  GAME_PROFILES,
  getEffectiveSkill,
  getDueReviewCount,
  formatSkillBadge,
} from '../adaptive.js';
import { escapeHtml } from '../games/utils.js';

let progressDrawerOpen = false;

export function renderHome(container, state, activeProfile, activeFilter, handlers) {
  const todayKey = getTodayKey();
  const dailyGames = getDailyMix(todayKey, activeProfile);
  saveState(state);

  const dp = activeProfile.dailyProgress[todayKey] || { doneGameIds: [], completed: false };
  const doneSet = new Set(dp.doneGameIds || []);
  const nextDailyIdx = dailyGames.findIndex((g) => !doneSet.has(g.meta.id));
  const dailyDoneCount = dailyGames.filter((g) => doneSet.has(g.meta.id)).length;
  const isDailyComplete = dailyDoneCount === dailyGames.length;
  const isLabView = Boolean(activeProfile.labMode);

  const estMins = Math.round(
    dailyGames.reduce((sum, g) => sum + (GAME_PROFILES[g.meta.id]?.mins || 2.3), 0)
  );
  const totalDueReviews = dailyGames.reduce(
    (sum, g) => sum + getDueReviewCount(activeProfile, g.meta.id, todayKey).total,
    0
  );

  const calData = getMonthCalendarData(activeProfile.completedDates);
  const totalStars = (activeProfile.completedDates || []).length;
  const unlockedSet = new Set(activeProfile.unlockedBadges || []);

  const unlockedBadges = STUDIO_BADGES.filter((b) => unlockedSet.has(b.id));
  const nextBadges = STUDIO_BADGES.filter((b) => !unlockedSet.has(b.id)).slice(
    0,
    Math.max(2, 4 - unlockedBadges.length)
  );
  const displayBadges = [...unlockedBadges.slice(-4), ...nextBadges].slice(0, 6);

  const unlockedShelfCount = STUDIO_SHELF_ITEMS.filter((it) => totalStars >= it.starsRequired).length;
  const nextShelfItem = STUDIO_SHELF_ITEMS.find((it) => totalStars < it.starsRequired);
  const latestUnlockedItem =
    unlockedShelfCount > 0 ? STUDIO_SHELF_ITEMS[unlockedShelfCount - 1] : null;
  const previewShelfItem = latestUnlockedItem || nextShelfItem || STUDIO_SHELF_ITEMS[0];

  // Lab View pillar averages for older kids (10-11+)
  const pillarAvgs = PILLARS.map((pil) => {
    const pilGames = GAMES.filter((g) => g.meta.pillar === pil.id);
    const avg =
      pilGames.reduce((s, g) => s + getEffectiveSkill(activeProfile, g.meta.id, pil.id, todayKey).rating, 0) /
      pilGames.length;
    return { pil, avg: Number(avg.toFixed(1)) };
  });
  const verifiedFactsCount = Object.values(activeProfile.factHistory || {}).filter(
    (r) => r && (r.verifiedUntimed || r.box >= 3)
  ).length;
  const masteredWordsCount = Object.values(activeProfile.wordHistory || {}).filter(
    (r) => r && r.box >= 3
  ).length;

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
          const subLabel = p.labMode
            ? `Lab View · ${pTier.ageLabel}`
            : redundantTier
              ? pTier.ageLabel
              : `${pTier.name} · ${pTier.ageLabel}`;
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

    <section class="card daily-hero ${isLabView ? 'is-lab-view' : ''}" aria-label="Today's Daily Mix">
      <div class="daily-hero-header">
        <div>
          <p class="daily-greeting">${isLabView ? `${escapeHtml(activeProfile.name)}’s Lab` : `Hi ${escapeHtml(activeProfile.name)}!`}</p>
          <h1 class="daily-title">
            ${
              isDailyComplete
                ? isLabView
                  ? "Today's Mix Complete ✓"
                  : "Today's Mix Complete! ★"
                : isLabView
                  ? "Today's Adaptive Mix"
                  : "Today's Thinking Mix"
            }
          </h1>
          <p class="daily-desc">
            ${
              isDailyComplete
                ? isLabView
                  ? 'All 4 domains finished — stop strong, launch a Fresh Bonus Mix, or pick any room below.'
                  : 'Gold star earned! Stop on a high note, launch a Fresh Bonus Mix, or explore Free Play below.'
                : totalDueReviews > 0
                  ? `4 balanced puzzles (~${estMins} min) tailored to your live skill levels & due reviews.`
                  : `4 balanced puzzles (~${estMins} min) — one from each studio room, adapting live to your pace!`
            }
          </p>
        </div>
      </div>

      <div class="mix-lineup" role="list" aria-label="Today's 4 games">
        ${dailyGames
          .map((g, idx) => {
            const isDone = doneSet.has(g.meta.id);
            const isNext = !isDailyComplete && idx === nextDailyIdx;
            const due = getDueReviewCount(activeProfile, g.meta.id, todayKey);
            const sk = getEffectiveSkill(activeProfile, g.meta.id, g.meta.pillar, todayKey);
            return `
              <button type="button"
                      role="listitem"
                      class="mix-step ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}"
                      data-daily-game="${escapeHtml(g.meta.id)}">
                <div class="mix-step-top">
                  <span class="pillar-dot ${g.meta.pillar}"></span>
                  <span class="mix-step-status">
                    ${isDone ? '✓ Done' : due.box1 > 0 ? '↺ Review' : isNext ? 'Up Next' : `Lv ${sk.rating.toFixed(1)}`}
                  </span>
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
            ? `<button type="button" class="btn btn-primary btn-lg" id="btn-bonus-mix">Start a Fresh Bonus Mix →</button>
               <a href="#free-play-lab" class="btn btn-secondary" id="btn-jump-freeplay">Explore Free Play ↓</a>`
            : `<button type="button" class="btn btn-primary btn-lg" id="btn-start-daily">
                 ${dailyDoneCount === 0 ? "Start Today's Mix →" : `Continue Mix (${dailyDoneCount}/4) →`}
               </button>
               <span class="daily-note">~${estMins} min · Adapts automatically to your pace</span>`
        }
      </div>
    </section>

    ${
      isLabView
        ? `<section class="card lab-overview-card" aria-label="Lab mastery levels">
             <div class="lab-overview-head">
               <div>
                 <h2 class="lab-overview-title">Live Skill Profile</h2>
                 <p class="lab-overview-sub">★ ${totalStars} active ${totalStars === 1 ? 'day' : 'days'} · ${verifiedFactsCount} smooth facts · ${masteredWordsCount} mastered words</p>
               </div>
               <button type="button" class="progress-toggle-pill" id="btn-toggle-progress" aria-expanded="${String(progressDrawerOpen)}" aria-controls="progress-drawer-body">
                 ${progressDrawerOpen ? 'Hide Calendar ▴' : 'Calendar & Badges ▾'}
               </button>
             </div>
             <div class="lab-pillar-grid">
               ${pillarAvgs
                 .map(
                   ({ pil, avg }) => `
                     <div class="lab-pillar-meter">
                       <div class="lab-pillar-row">
                         <span><span class="pillar-dot ${pil.id}" style="display:inline-block;margin-right:6px;"></span><strong>${escapeHtml(pil.name)}</strong></span>
                         <span class="lab-pillar-val">Lv ${avg.toFixed(1)}</span>
                       </div>
                       <div class="skill-bar-track">
                         <div class="skill-bar-fill ${pil.id}" style="width:${Math.min(100, Math.max(12, ((avg - 1) / 3.95) * 100))}%"></div>
                       </div>
                     </div>`
                 )
                 .join('')}
             </div>
             <div class="progress-drawer-body" id="progress-drawer-body" ${progressDrawerOpen ? '' : 'hidden'}>
               <div class="drawer-cal-panel" aria-label="Monthly calendar and milestones">
                 <div class="calendar-header">
                   <h2 class="calendar-title">${escapeHtml(calData.monthName)}</h2>
                   <span class="calendar-count">★ ${calData.starsThisMonth} ${calData.starsThisMonth === 1 ? 'day' : 'days'}</span>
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
             </div>
           </section>`
        : `<section class="card progress-summary-card" aria-label="Stars, calendar and studio shelf">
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
           </section>`
    }

    <section id="free-play-lab" aria-label="Free Play Lab">
      <div class="section-header">
        <div>
          <h2 class="section-title">Free Play Lab</h2>
          <p class="section-sub">Pick any puzzle room — each adapts independently to your live skill level!</p>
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
            const sk = getEffectiveSkill(activeProfile, g.meta.id, g.meta.pillar, todayKey);
            const stats = activeProfile.gameStats[g.meta.id];
            const due = getDueReviewCount(activeProfile, g.meta.id, todayKey);
            return `
              <button type="button" class="game-card" data-free-game="${escapeHtml(g.meta.id)}">
                <div>
                  <div class="game-card-top">
                    <span class="game-icon-wrap ${g.meta.pillar}">${PILLAR_ICONS[g.meta.pillar]}</span>
                    <div class="game-card-tags">
                      ${due.box1 > 0 ? `<span class="due-pill" title="Spaced review ready">↺ Due</span>` : ''}
                      <span class="game-pillar-tag ${g.meta.pillar}">${escapeHtml(g.meta.pillarLabel)}</span>
                    </div>
                  </div>
                  <h3 class="game-card-title">${escapeHtml(g.meta.title)}</h3>
                  <p class="game-card-desc">${escapeHtml(g.meta.shortDesc)}</p>
                </div>
                <div class="game-card-footer">
                  <span class="game-card-badge">${escapeHtml(formatSkillBadge(sk.rating, { labMode: isLabView }))}</span>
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
      if (isLabView) {
        progressBtn.textContent = progressDrawerOpen ? 'Hide Calendar ▴' : 'Calendar & Badges ▾';
      } else {
        const pill = progressBtn.querySelector('.progress-toggle-pill');
        if (pill) pill.textContent = progressDrawerOpen ? 'Hide Shelf ▴' : 'Calendar & Shelf ▾';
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

  container.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onFilterChange(btn.dataset.filter));
  });

  container.querySelectorAll('[data-free-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onStartGame(btn.dataset.freeGame, { isDailyMix: false, dailyGames });
    });
  });
}
