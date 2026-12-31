/**
 * Parent Corner Modal (Closed-Loop Coaching Edition):
 * - Manage kids' profiles (starting age tier, Read-Aloud, Calm Mode, Lab View)
 * - Inspect live continuous per-game skill levels (1.0–4.9) with optional manual adjust/reset
 * - View newly mastered skills & calm, scripted dinner-table coaching prompts (no alarming red error grades!)
 * - Export/Import local JSON backup & read Research + Offline Pairing notes
 */

import { AVATAR_KEYS, BONUS_AVATAR_STARS, isAvatarUnlocked, getAvatarSvg, getAvatarLabel } from '../avatars.js';
import { PILLARS, GAMES } from '../games/index.js';
import {
  TIERS,
  addProfile,
  deleteProfile,
  saveState,
  touchProfileSettings,
  getTrickyFacts,
  getTodayKey,
  exportStateJson,
} from '../storage.js';
import { decodeSyncPayload } from '../sync.js';
import { openSyncModal, openIncomingSyncModal } from './syncModal.js';
import { openFeedbackModal } from './feedbackModal.js';
import {
  getParentCoachingInsights,
  setGameSkillOverride,
  formatSkillBadge,
  seedRatingForTier,
} from '../adaptive.js';
import { escapeHtml } from '../games/utils.js';
import { THEMES, getThemeMeta, applyTheme } from '../themes.js';

export function openParentModal(modalRoot, state, handlers) {
  let activeTab = 'profiles'; // 'profiles' | 'progress' | 'science'
  let editingProfileId = state.activeProfileId;
  let confirmingDeleteId = null;
  let confirmingResetSkills = false;
  let themeDrawerOpen = false;

  function onEscKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }
  window.addEventListener('keydown', onEscKey);

  function close() {
    window.removeEventListener('keydown', onEscKey);
    modalRoot.innerHTML = '';
    handlers.onStateUpdated();
  }

  function render({ preserveScroll = false } = {}) {
    const prevPanel = preserveScroll ? modalRoot.querySelector('.modal-panel') : null;
    const prevScrollTop = prevPanel ? prevPanel.scrollTop : 0;
    const selectedProfile =
      state.profiles.find((p) => p.id === editingProfileId) || state.profiles[0];
    editingProfileId = selectedProfile.id;
    if (confirmingDeleteId !== selectedProfile.id) confirmingDeleteId = null;
    const todayKey = getTodayKey();

    let bodyHtml = '';

    if (activeTab === 'profiles') {
      bodyHtml = `
        <div class="parent-section">
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${state.profiles
                .map(
                  (p) => `
                  <button type="button" class="filter-btn ${p.id === selectedProfile.id ? 'active' : ''}" data-edit-profile="${escapeHtml(p.id)}">
                    ${escapeHtml(p.name)}
                  </button>`
                )
                .join('')}
            </div>
            <button type="button" class="btn btn-secondary" id="btn-add-kid" style="min-height:38px;padding:6px 14px;font-size:0.86rem;">
              + Add Kid
            </button>
          </div>

          <div class="parent-row">
            <div class="parent-form-grid">
              <div class="field-group">
                <label class="field-label" for="input-kid-name">Child's Name</label>
                <input id="input-kid-name" class="text-input" type="text" maxlength="24" value="${escapeHtml(selectedProfile.name)}" />
              </div>

              <div class="field-group">
                <label class="field-label" for="select-kid-tier">Starting Age Tier (auto-adapts per game afterward)</label>
                <select id="select-kid-tier" class="select-input">
                  ${TIERS.map(
                    (t) =>
                      `<option value="${t.id}" ${Number(selectedProfile.tier) === t.id ? 'selected' : ''}>${t.name} (${t.ageLabel})</option>`
                  ).join('')}
                </select>
              </div>
            </div>

            <div class="field-group">
              <span class="field-label">Animal Avatar (bonus critters unlock with cumulative Daily Mix stars!)</span>
              <div class="avatar-picker">
                ${AVATAR_KEYS.map((key) => {
                  const totalStars = (selectedProfile.completedDates || []).length;
                  const unlocked = isAvatarUnlocked(key, totalStars);
                  const req = BONUS_AVATAR_STARS[key] || 0;
                  return `
                  <button type="button"
                          class="avatar-choice ${selectedProfile.avatar === key ? 'selected' : ''} ${unlocked ? '' : 'locked'}"
                          data-avatar-key="${key}"
                          ${unlocked ? '' : 'disabled'}
                          title="${getAvatarLabel(key)}${unlocked ? '' : ` (unlocks at ★ ${req} daily stars)`}"
                          aria-label="${getAvatarLabel(key)}">
                    ${getAvatarSvg(key)}
                    ${!unlocked ? `<span class="avatar-lock-tag">★${req}</span>` : ''}
                  </button>`;
                }).join('')}
              </div>
            </div>

            <div>
              <div class="toggle-row">
                <div class="toggle-info">
                  <strong>Auto Read-Aloud Prompts</strong>
                  <span>Speaks game questions and Tier 1 word tiles aloud automatically (great for ages 5–6).</span>
                </div>
                <button type="button" class="switch-btn" id="sw-readaloud" role="switch" aria-checked="${Boolean(selectedProfile.readAloud)}"></button>
              </div>

              <div class="toggle-row">
                <div class="toggle-info">
                  <strong>Calm Mode (Purely Untimed Math)</strong>
                  <span>Keeps Fact Studio 100% untimed even after facts are verified accurate.</span>
                </div>
                <button type="button" class="switch-btn" id="sw-calm" role="switch" aria-checked="${Boolean(selectedProfile.calmMode)}"></button>
              </div>

              <div class="toggle-row">
                <div class="toggle-info">
                  <strong>Lab View (Older-Kid Mastery Layout)</strong>
                  <span>Replaces cute keepsake shelves with a sleek live skill-level dashboard (default ON for Ages 11+).</span>
                </div>
                <button type="button" class="switch-btn" id="sw-labmode" role="switch" aria-checked="${Boolean(selectedProfile.labMode)}"></button>
              </div>
            </div>

            ${
              state.profiles.length > 1
                ? `<div style="display:flex;justify-content:flex-end;gap:8px;align-items:center;">
                     ${
                       confirmingDeleteId === selectedProfile.id
                         ? `<button type="button" class="btn btn-secondary" id="btn-cancel-delete" style="min-height:38px;padding:6px 12px;font-size:0.84rem;">Cancel</button>
                            <button type="button" class="btn btn-warm" id="btn-delete-kid" style="min-height:38px;padding:6px 14px;font-size:0.84rem;">Confirm Remove ${escapeHtml(selectedProfile.name)}</button>`
                         : `<button type="button" class="btn btn-ghost" id="btn-delete-kid" style="color:var(--compute-dark);">Remove Profile</button>`
                     }
                   </div>`
                : ''
            }
          </div>

          ${(() => {
            const activeTheme = getThemeMeta(state.theme);
            return `
              <details class="theme-lab-details" id="theme-lab-details" ${themeDrawerOpen ? 'open' : ''}>
                <summary class="theme-lab-summary">
                  <span class="theme-lab-summary-left">
                    <span class="theme-lab-summary-title">Experimental Themes</span>
                    <span class="theme-lab-summary-sub">Try alternate visual styles on this device</span>
                  </span>
                  <span class="theme-lab-summary-right">
                    <span class="theme-active-pill">${escapeHtml(activeTheme.name)}</span>
                    <span class="theme-lab-chevron" aria-hidden="true">▾</span>
                  </span>
                </summary>
                <div class="theme-lab-body">
                  <div class="theme-option-grid" role="radiogroup" aria-label="Studio visual theme">
                    ${THEMES.map((t) => {
                      const isSel = activeTheme.id === t.id;
                      const p = t.preview;
                      const cssVars = `--tp-bg:${p.bg};--tp-surface:${p.surface};--tp-ink:${p.ink};--tp-accent:${p.accent};--tp-accent2:${p.accent2};--tp-border:${p.border};`;
                      return `
                        <button type="button"
                                class="theme-option-card ${isSel ? 'is-selected' : ''}"
                                data-theme-pick="${escapeHtml(t.id)}"
                                role="radio"
                                aria-checked="${isSel}">
                          <div class="theme-mini-preview style-${escapeHtml(p.style)}" style="${cssVars}" aria-hidden="true">
                            <div class="theme-mini-bar">
                              <span class="theme-mini-title"></span>
                              <span class="theme-mini-accent"></span>
                            </div>
                            <div class="theme-mini-cells">
                              <span class="theme-mini-cell is-hi"></span>
                              <span class="theme-mini-cell"></span>
                              <span class="theme-mini-cell"></span>
                            </div>
                          </div>
                          <div class="theme-option-head">
                            <span class="theme-option-name">${escapeHtml(t.name)}</span>
                            ${isSel ? '<span class="theme-option-check">Active</span>' : ''}
                          </div>
                          <span class="theme-option-tagline">${escapeHtml(t.tagline)}</span>
                        </button>`;
                    }).join('')}
                  </div>
                </div>
              </details>
            `;
          })()}
        </div>
      `;
    } else if (activeTab === 'progress') {
      const coaching = getParentCoachingInsights(selectedProfile, GAMES, todayKey);
      const tricky = getTrickyFacts(selectedProfile, 8);

      bodyHtml = `
        <div class="parent-section">
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            ${state.profiles
              .map(
                (p) => `
                <button type="button" class="filter-btn ${p.id === selectedProfile.id ? 'active' : ''}" data-edit-profile="${escapeHtml(p.id)}">
                  ${escapeHtml(p.name)}
                </button>`
              )
              .join('')}
          </div>

          <div class="parent-row">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="profile-avatar" style="width:36px;height:36px;">${getAvatarSvg(selectedProfile.avatar)}</span>
                <strong>${escapeHtml(selectedProfile.name)}’s Growth Snapshot</strong>
              </div>
              <span class="calendar-count">
                ★ ${selectedProfile.completedDates.length} ${selectedProfile.completedDates.length === 1 ? 'day' : 'days'} · ${coaching.verifiedFacts} facts verified · ${coaching.masteredWords} words mastered
              </span>
            </div>

            <div>
              <span class="field-label" style="display:block;margin-bottom:6px;">
                Calm Dinner-Table Prompts (Research tip: curiosity questions boost transfer far better than checking error counts!)
              </span>
              <div class="coaching-card-list">
                ${coaching.coachingCards
                  .map(
                    (card) => `
                      <div class="coaching-card">
                        <div class="coaching-card-head">
                          <strong>${escapeHtml(card.title)}</strong>
                          <span class="game-pillar-tag ${card.pillar}">${escapeHtml(card.levelText)} · ${escapeHtml(card.trendLabel)}</span>
                        </div>
                        <p class="coaching-card-text">${escapeHtml(card.prompt)}</p>
                      </div>`
                  )
                  .join('')}
              </div>
            </div>

            <div>
              <span class="field-label" style="display:block;margin-bottom:6px;">
                Fact Studio Spaced Queue (Facts still building automaticity):
              </span>
              ${
                tricky.length > 0
                  ? `<div class="fact-pill-list">
                      ${tricky
                        .map(
                          (f) =>
                            `<span class="fact-pill">${escapeHtml(f.key.replace('x', ' × ').replace('/', ' ÷ ').replace('+', ' + ').replace('-', ' − '))}</span>`
                        )
                        .join('')}
                     </div>`
                  : '<span style="font-size:0.82rem;color:var(--ink-muted);">All practiced facts are smooth right now (or play Fact Studio to start building the deck!).</span>'
              }
            </div>

            <div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <span class="field-label">Live Per-Game Adaptive Skill Levels (1.0–4.9 · Optional Override)</span>
                ${
                  confirmingResetSkills
                    ? `<div style="display:inline-flex;align-items:center;gap:6px;">
                         <button type="button" class="btn btn-secondary" id="btn-cancel-reset-skills" style="min-height:30px;padding:3px 10px;font-size:0.76rem;">Cancel</button>
                         <button type="button" class="btn btn-warm" id="btn-reset-all-skills" style="min-height:30px;padding:3px 10px;font-size:0.76rem;">Confirm Reset All</button>
                       </div>`
                    : `<button type="button" class="btn btn-ghost" id="btn-reset-all-skills" style="min-height:28px;padding:2px 8px;font-size:0.76rem;color:var(--ink-muted);">
                         Reset All to Starting Tier
                       </button>`
                }
              </div>
              <div class="skill-override-grid">
                ${coaching.gameLevels
                  .map(
                    (gl) => `
                      <div class="skill-override-row">
                        <div class="skill-override-main">
                          <div style="display:flex;align-items:center;gap:6px;">
                            <span class="pillar-dot ${gl.pillar}"></span>
                            <strong>${escapeHtml(gl.title)}</strong>
                          </div>
                          <span class="insight-meta">
                            ${escapeHtml(formatSkillBadge(gl.rating))} · ${escapeHtml(gl.trendLabel)}${gl.dueCount > 0 ? ` · ${gl.dueCount} due` : ''}
                          </span>
                        </div>
                        <div class="skill-nudge-btns">
                          <button type="button" class="skill-step-btn" data-skill-step="-0.5" data-skill-game="${escapeHtml(gl.gameId)}" title="Ease down 0.5 level" aria-label="Lower ${escapeHtml(gl.title)} level">−</button>
                          <span class="skill-step-val">${gl.rating.toFixed(1)}</span>
                          <button type="button" class="skill-step-btn" data-skill-step="0.5" data-skill-game="${escapeHtml(gl.gameId)}" title="Step up 0.5 level" aria-label="Raise ${escapeHtml(gl.title)} level">+</button>
                        </div>
                      </div>`
                  )
                  .join('')}
              </div>
            </div>
          </div>

          <div class="parent-row">
            <strong>Sync &amp; Backup Across Devices</strong>
            <p style="font-size:0.84rem;color:var(--ink-secondary);">
              Progress stays 100% private in this browser. Sync with a 1-scan QR code or magic link, or merge a JSON backup safely.
            </p>
            <div class="parent-sync-actions">
              <button type="button" class="btn btn-primary" id="btn-parent-sync-qr" style="min-height:40px;font-size:0.88rem;">Sync via QR / Link</button>
              <button type="button" class="btn btn-secondary" id="btn-export-json" style="min-height:40px;font-size:0.88rem;">Download JSON</button>
              <label class="btn btn-secondary" style="min-height:40px;font-size:0.88rem;cursor:pointer;">
                Import / Merge JSON
                <input type="file" id="input-import-json" accept="application/json" hidden />
              </label>
            </div>
          </div>

          <div class="parent-row">
            <strong>Usage Feedback &amp; Insights (Offline)</strong>
            <p style="font-size:0.84rem;color:var(--ink-secondary);">
              Copy an anonymous usage snapshot (no names, avatars, or dates) to paste into a text or WhatsApp message, or analyze snapshots friends sent you.
            </p>
            <div class="parent-sync-actions">
              <button type="button" class="btn btn-secondary" id="btn-parent-feedback" style="min-height:40px;font-size:0.88rem;">
                Share / Analyze Usage Snapshot
              </button>
            </div>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="parent-section">
          <div class="parent-row">
            <strong>How the Closed-Loop Adaptive Engine Works</strong>
            <ul class="science-list">
              <li><strong>The 85% Optimal Learning Zone (Wilson et al., 2019):</strong> Each of the 16 games adapts continuously (Levels 1.0–4.9) both upward and downward with rolling hysteresis, automatically easing difficulty or showing a step-by-step worked example if a child hits a rough patch.</li>
              <li><strong>True Spaced Retrieval &amp; Accuracy-Before-Speed (IES 2021):</strong> Today's Mix prioritizes overdue +1d/+3d reviews while keeping sessions at ~8–10 minutes. Fact Studio verifies accuracy untimed BEFORE unlocking any calm 60s fluency sprint.</li>
              <li><strong>Active Construction &amp; Metacognition (Rittle-Johnson; Hawes 2022; Zelazo 2025):</strong> Kids build equations, words, blocks, and paths actively, reflect briefly on what strategy worked, and finish with a concrete Teach-Back prompt to share aloud.</li>
              <li><strong>Low-Anxiety Motivation (Deci &amp; Ryan; Maloney et al., 2015):</strong> Forgiving calendar stars, zero punitive streaks, optional Lab View for ages 11+, and curiosity-focused parent prompts protect intrinsic joy.</li>
            </ul>
          </div>

          <div class="parent-row">
            <strong>High-Impact Offline Pairings</strong>
            <p style="font-size:0.86rem;color:var(--ink-secondary);">
              Hands-on spatial manipulatives amplify math transfer even further (Hawes et al., 2022). Pair this 8–10 minute studio with wooden blocks/LEGO, paper cube nets/origami, family board games (Rush Hour, Set, Blokus, Clue), and reading books aloud!
            </p>
          </div>
        </div>
      `;
    }

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="parent-backdrop" role="dialog" aria-modal="true" aria-labelledby="parent-modal-title">
        <div class="modal-panel">
          <div class="modal-header">
            <div>
              <h2 id="parent-modal-title">Parent Corner</h2>
              <p style="font-size:0.84rem;color:var(--ink-muted);">Customize profiles, live adaptive levels &amp; calm coaching tips</p>
            </div>
            <button type="button" class="btn btn-secondary" id="btn-close-parent" style="min-height:38px;padding:6px 14px;">Done</button>
          </div>

          <div class="parent-tabs" role="tablist">
            <button type="button" class="filter-btn ${activeTab === 'profiles' ? 'active' : ''}" data-ptab="profiles">Kids &amp; Settings</button>
            <button type="button" class="filter-btn ${activeTab === 'progress' ? 'active' : ''}" data-ptab="progress">Growth &amp; Coaching</button>
            <button type="button" class="filter-btn ${activeTab === 'science' ? 'active' : ''}" data-ptab="science">Learning Science</button>
          </div>

          ${bodyHtml}
        </div>
      </div>
    `;

    if (preserveScroll && prevScrollTop > 0) {
      const nextPanel = modalRoot.querySelector('.modal-panel');
      if (nextPanel) nextPanel.scrollTop = prevScrollTop;
    }

    modalRoot.querySelector('#btn-close-parent').addEventListener('click', close);
    modalRoot.querySelector('#parent-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'parent-backdrop') close();
    });

    modalRoot.querySelectorAll('[data-ptab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.ptab;
        confirmingDeleteId = null;
        confirmingResetSkills = false;
        render();
      });
    });

    modalRoot.querySelectorAll('[data-edit-profile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingProfileId = btn.dataset.editProfile;
        confirmingDeleteId = null;
        confirmingResetSkills = false;
        render();
      });
    });

    if (activeTab === 'profiles') {
      modalRoot.querySelector('#btn-add-kid').addEventListener('click', () => {
        const created = addProfile(state, { name: `Kid ${state.profiles.length + 1}`, avatar: 'dino', tier: 1 });
        editingProfileId = created.id;
        confirmingDeleteId = null;
        handlers.onToast(`Added profile "${created.name}"`);
        render();
      });

      const nameInput = modalRoot.querySelector('#input-kid-name');
      nameInput.addEventListener('input', () => {
        selectedProfile.name = nameInput.value.trim() || 'Explorer';
        touchProfileSettings(selectedProfile);
        saveState(state);
      });

      const tierSelect = modalRoot.querySelector('#select-kid-tier');
      tierSelect.addEventListener('change', () => {
        selectedProfile.tier = Number(tierSelect.value);
        if (selectedProfile.tier === 1) {
          selectedProfile.readAloud = true;
          selectedProfile.calmMode = true;
        }
        selectedProfile.labMode = selectedProfile.tier === 4;
        touchProfileSettings(selectedProfile);
        // Re-seed unplayed games cleanly to the new starting tier
        for (const g of GAMES) {
          const sk = selectedProfile.gameSkills && selectedProfile.gameSkills[g.meta.id];
          if (!sk || sk.roundsLogged === 0) {
            setGameSkillOverride(selectedProfile, g.meta.id, seedRatingForTier(selectedProfile.tier, 1), g.meta.pillar);
          }
        }
        saveState(state);
        render();
      });

      modalRoot.querySelectorAll('[data-avatar-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedProfile.avatar = btn.dataset.avatarKey;
          touchProfileSettings(selectedProfile);
          saveState(state);
          render();
        });
      });

      modalRoot.querySelector('#sw-readaloud').addEventListener('click', () => {
        selectedProfile.readAloud = !selectedProfile.readAloud;
        touchProfileSettings(selectedProfile);
        saveState(state);
        render();
      });

      modalRoot.querySelector('#sw-calm').addEventListener('click', () => {
        selectedProfile.calmMode = !selectedProfile.calmMode;
        touchProfileSettings(selectedProfile);
        saveState(state);
        render();
      });

      modalRoot.querySelector('#sw-labmode').addEventListener('click', () => {
        selectedProfile.labMode = !selectedProfile.labMode;
        touchProfileSettings(selectedProfile);
        saveState(state);
        render();
      });

      const cancelDelBtn = modalRoot.querySelector('#btn-cancel-delete');
      if (cancelDelBtn) {
        cancelDelBtn.addEventListener('click', () => {
          confirmingDeleteId = null;
          render();
        });
      }

      const delBtn = modalRoot.querySelector('#btn-delete-kid');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          if (confirmingDeleteId !== selectedProfile.id) {
            confirmingDeleteId = selectedProfile.id;
            render();
            return;
          }
          deleteProfile(state, selectedProfile.id);
          confirmingDeleteId = null;
          editingProfileId = state.profiles[0].id;
          handlers.onToast('Profile removed');
          render();
        });
      }

      const themeDetails = modalRoot.querySelector('#theme-lab-details');
      if (themeDetails) {
        themeDetails.addEventListener('toggle', () => {
          themeDrawerOpen = Boolean(themeDetails.open);
        });
      }

      const themeButtons = Array.from(modalRoot.querySelectorAll('[data-theme-pick]'));
      const activeThemePill = modalRoot.querySelector('.theme-active-pill');
      themeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = applyTheme(btn.dataset.themePick);
          state.theme = picked.id;
          themeDrawerOpen = true;
          saveState(state);
          if (activeThemePill) activeThemePill.textContent = picked.name;
          themeButtons.forEach((cardBtn) => {
            const isSel = cardBtn.dataset.themePick === picked.id;
            cardBtn.classList.toggle('is-selected', isSel);
            cardBtn.setAttribute('aria-checked', String(isSel));
            const head = cardBtn.querySelector('.theme-option-head');
            const existingCheck = cardBtn.querySelector('.theme-option-check');
            if (isSel && !existingCheck && head) {
              const badge = document.createElement('span');
              badge.className = 'theme-option-check';
              badge.textContent = 'Active';
              head.appendChild(badge);
            } else if (!isSel && existingCheck) {
              existingCheck.remove();
            }
          });
          handlers.onToast(`Theme: ${picked.name}`);
        });
      });
    }

    if (activeTab === 'progress') {
      modalRoot.querySelectorAll('[data-skill-game]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const gid = btn.dataset.skillGame;
          const delta = Number(btn.dataset.skillStep);
          const gameObj = GAMES.find((g) => g.meta.id === gid);
          const cur = (selectedProfile.gameSkills && selectedProfile.gameSkills[gid]?.rating) || seedRatingForTier(selectedProfile.tier, 1);
          const next = Math.max(1.0, Math.min(4.9, Number((cur + delta).toFixed(2))));
          setGameSkillOverride(selectedProfile, gid, next, gameObj?.meta.pillar);
          saveState(state);
          render();
        });
      });

      const cancelResetAllBtn = modalRoot.querySelector('#btn-cancel-reset-skills');
      if (cancelResetAllBtn) {
        cancelResetAllBtn.addEventListener('click', () => {
          confirmingResetSkills = false;
          render({ preserveScroll: true });
        });
      }

      const resetAllBtn = modalRoot.querySelector('#btn-reset-all-skills');
      if (resetAllBtn) {
        resetAllBtn.addEventListener('click', () => {
          if (!confirmingResetSkills) {
            confirmingResetSkills = true;
            render({ preserveScroll: true });
            return;
          }
          confirmingResetSkills = false;
          for (const g of GAMES) {
            setGameSkillOverride(selectedProfile, g.meta.id, seedRatingForTier(selectedProfile.tier, 1), g.meta.pillar);
          }
          saveState(state);
          handlers.onToast(`Reset ${selectedProfile.name}'s skills to starting tier`);
          render({ preserveScroll: true });
        });
      }

      modalRoot.querySelector('#btn-parent-sync-qr').addEventListener('click', () => {
        window.removeEventListener('keydown', onEscKey);
        openSyncModal(modalRoot, state, selectedProfile, handlers);
      });

      const fbBtn = modalRoot.querySelector('#btn-parent-feedback');
      if (fbBtn) {
        fbBtn.addEventListener('click', () => {
          window.removeEventListener('keydown', onEscKey);
          openFeedbackModal(modalRoot, state, {
            onToast: handlers.onToast,
            onClose: () => handlers.onStateUpdated(),
          });
        });
      }

      modalRoot.querySelector('#btn-export-json').addEventListener('click', () => {
        const blob = new Blob([exportStateJson(state)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'daily-thinking-studio-backup.json';
        a.click();
        URL.revokeObjectURL(url);
        handlers.onToast('Backup JSON downloaded!');
      });

      modalRoot.querySelector('#input-import-json').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const decoded = await decodeSyncPayload(text);
          window.removeEventListener('keydown', onEscKey);
          openIncomingSyncModal(modalRoot, state, decoded, handlers);
        } catch {
          handlers.onToast('Could not read backup file — please choose a valid JSON backup.');
        }
      });
    }
  }

  render();
}
