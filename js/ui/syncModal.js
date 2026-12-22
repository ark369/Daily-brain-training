/**
 * Local-Only Device Sync UI (QR Code, #sync= Magic Link, Web Share Sheet & Safe Merge Preview)
 * - Send Modal: 1-tap QR code + Share/Copy link for Active Kid (default) or All Players,
 *   plus paste-code / JSON import drawer that always previews before merging.
 * - Incoming Merge Modal: Shows exact conflict-free delta per player (+stars, +words, +facts,
 *   +badges, updated skills, or new player) before committing to localStorage.
 */

import { getAvatarSvg } from '../avatars.js';
import { escapeHtml } from '../games/utils.js';
import { saveState, exportStateJson, hydrateState } from '../storage.js';
import {
  encodeSyncPayload,
  decodeSyncPayload,
  buildSyncUrl,
  mergeStates,
  summarizeMergeDelta,
  MAX_QR_URL_CHARS,
} from '../sync.js';
import { renderQrSvg } from '../qr.js';
import { recordFeatureEvent } from '../telemetry.js';

function formatDeltaChips(delta) {
  if (delta.isNewProfile) {
    const chips = ['New player'];
    if (delta.addedStars > 0) chips.push(`★ ${delta.addedStars}`);
    if (delta.addedWords > 0) chips.push(`${delta.addedWords} words`);
    if (delta.addedFacts > 0) chips.push(`${delta.addedFacts} facts`);
    return chips;
  }
  const chips = [];
  if (delta.addedStars > 0) chips.push(`+${delta.addedStars} ${delta.addedStars === 1 ? 'star' : 'stars'}`);
  if (delta.addedDailyGames > 0) chips.push(`+${delta.addedDailyGames} daily ${delta.addedDailyGames === 1 ? 'game' : 'games'}`);
  if (delta.addedWords > 0) chips.push(`+${delta.addedWords} ${delta.addedWords === 1 ? 'word' : 'words'}`);
  if (delta.addedFacts > 0) chips.push(`+${delta.addedFacts} ${delta.addedFacts === 1 ? 'fact' : 'facts'}`);
  if (delta.addedRoots > 0) chips.push(`+${delta.addedRoots} ${delta.addedRoots === 1 ? 'root' : 'roots'}`);
  if (delta.addedBadges > 0) chips.push(`+${delta.addedBadges} ${delta.addedBadges === 1 ? 'badge' : 'badges'}`);
  if (delta.updatedSkills > 0) chips.push(`${delta.updatedSkills} ${delta.updatedSkills === 1 ? 'level' : 'levels'} updated`);
  if (delta.settingsChanged) chips.push('Profile updated');
  if (chips.length === 0) chips.push('Already up to date');
  return chips;
}

function copyTextFallback(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Promise.resolve(ok);
  } catch {
    return Promise.resolve(false);
  }
}

export function openIncomingSyncModal(modalRoot, state, incomingPayload, handlers) {
  let confirmReplace = false;
  const preview = summarizeMergeDelta(state, incomingPayload);
  const canReplaceAll = incomingPayload.scope !== 'profile' && (incomingPayload.profiles?.length || 0) >= 1;

  function close() {
    window.removeEventListener('keydown', onKey);
    modalRoot.innerHTML = '';
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  window.addEventListener('keydown', onKey);

  function commitMerge() {
    const { state: merged, summary } = mergeStates(state, incomingPayload);
    Object.assign(state, merged);
    saveState(state);
    if (summary.hasChanges) recordFeatureEvent('syncMerge');
    close();
    handlers.onStateUpdated?.();
    if (!summary.hasChanges) {
      handlers.onToast?.('Already up to date — nothing new to merge!');
    } else if (summary.totals.newProfiles > 0) {
      handlers.onToast?.('Synced & added player progress!');
    } else {
      handlers.onToast?.('Progress merged safely!');
    }
  }

  function commitReplaceAll() {
    const clean = hydrateState(incomingPayload);
    if (!clean) {
      handlers.onToast?.('Could not read backup profiles.');
      return;
    }
    Object.assign(state, clean);
    saveState(state);
    recordFeatureEvent('syncMerge');
    close();
    handlers.onStateUpdated?.();
    handlers.onToast?.('Replaced device progress from backup.');
  }

  function render() {
    const cardsHtml = preview.profileDeltas
      .map((d) => {
        const chips = formatDeltaChips(d);
        const existingLocal = state.profiles.find((p) => p.id === d.profileId);
        const badgeText = d.isNewProfile
          ? 'Adds Player'
          : existingLocal && existingLocal.name !== d.name
            ? `Merges into ${existingLocal.name}`
            : 'Merges Progress';
        return `
          <div class="sync-delta-card ${d.isNewProfile ? 'is-new' : ''}">
            <div class="sync-delta-head">
              <div class="sync-delta-who">
                <span class="profile-avatar">${getAvatarSvg(d.avatar)}</span>
                <strong>${escapeHtml(d.name)}</strong>
              </div>
              <span class="sync-delta-tag ${d.isNewProfile ? 'is-new' : ''}">${escapeHtml(badgeText)}</span>
            </div>
            <div class="sync-delta-chips">
              ${chips
                .map(
                  (c) =>
                    `<span class="sync-chip ${c === 'Already up to date' ? 'is-muted' : ''}">${escapeHtml(c)}</span>`
                )
                .join('')}
            </div>
          </div>
        `;
      })
      .join('');

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="sync-in-backdrop" role="dialog" aria-modal="true" aria-labelledby="sync-in-title">
        <div class="modal-panel sync-modal-panel">
          <div class="modal-header">
            <div>
              <h2 id="sync-in-title">Sync Progress</h2>
              <p class="sync-sub">Safe merge keeps every star, word, and skill from both devices.</p>
            </div>
            <button type="button" class="btn btn-secondary" id="btn-close-sync-in" style="min-height:38px;padding:6px 14px;">Cancel</button>
          </div>

          <div class="sync-delta-list">${cardsHtml}</div>

          <div class="sync-primary-actions">
            <button type="button" class="btn btn-primary btn-lg" id="btn-confirm-merge">
              ${preview.hasChanges ? 'Merge Progress ✓' : 'Keep Current (Up to Date)'}
            </button>
          </div>

          ${
            canReplaceAll
              ? `<div class="sync-replace-row">
                   ${
                     confirmReplace
                       ? `<span class="sync-replace-warn">This overwrites all local profiles on this device.</span>
                          <div class="sync-replace-btns">
                            <button type="button" class="btn btn-secondary" id="btn-cancel-replace" style="min-height:36px;padding:4px 12px;font-size:0.82rem;">Keep Merge</button>
                            <button type="button" class="btn btn-secondary" id="btn-do-replace" style="min-height:36px;padding:4px 12px;font-size:0.82rem;color:#B54729;border-color:#E46B49;">Yes, Replace All</button>
                          </div>`
                       : `<button type="button" class="sync-text-link" id="btn-arm-replace">Replace all local profiles instead…</button>`
                   }
                 </div>`
              : ''
          }
        </div>
      </div>
    `;

    modalRoot.querySelector('#btn-close-sync-in').addEventListener('click', close);
    modalRoot.querySelector('#sync-in-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sync-in-backdrop') close();
    });
    modalRoot.querySelector('#btn-confirm-merge').addEventListener('click', commitMerge);

    const armReplace = modalRoot.querySelector('#btn-arm-replace');
    if (armReplace) {
      armReplace.addEventListener('click', () => {
        confirmReplace = true;
        render();
      });
    }
    const cancelReplace = modalRoot.querySelector('#btn-cancel-replace');
    if (cancelReplace) {
      cancelReplace.addEventListener('click', () => {
        confirmReplace = false;
        render();
      });
    }
    const doReplace = modalRoot.querySelector('#btn-do-replace');
    if (doReplace) {
      doReplace.addEventListener('click', commitReplaceAll);
    }
  }

  render();
}

export function openSyncModal(modalRoot, state, activeProfile, handlers) {
  let scope = 'profile'; // 'profile' | 'all'
  let renderSeq = 0;
  let currentUrl = '';
  let currentToken = '';
  let qrSvgHtml = '';
  let qrTooLarge = false;
  let importOpen = false;
  let pasteError = '';

  let closed = false;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  function close() {
    closed = true;
    renderSeq += 1;
    window.removeEventListener('keydown', onKey);
    modalRoot.innerHTML = '';
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  window.addEventListener('keydown', onKey);

  async function refreshSyncArtifact() {
    const seq = ++renderSeq;
    try {
      const token = await encodeSyncPayload(state, {
        scope,
        profileId: activeProfile.id,
        includeTelemetry: false,
      });
      if (closed || seq !== renderSeq) return;
      const url = buildSyncUrl(token);
      currentToken = token;
      currentUrl = url;

      if (url.length <= MAX_QR_URL_CHARS) {
        const qr = renderQrSvg(url, {
          ecc: 'L',
          margin: 4,
          dark: '#1E2430',
          light: '#FFFFFF',
          label: `QR code to sync ${scope === 'profile' ? activeProfile.name : 'all players'}`,
        });
        qrSvgHtml = qr.svg;
        qrTooLarge = false;
      } else {
        qrSvgHtml = '';
        qrTooLarge = true;
      }
    } catch {
      if (closed || seq !== renderSeq) return;
      qrSvgHtml = '';
      qrTooLarge = true;
    }
    if (closed || seq !== renderSeq) return;
    render();
  }

  function render() {
    const scopeLabel = scope === 'profile' ? activeProfile.name : `All ${state.profiles.length} Players`;
    const qrAreaHtml = !currentUrl
      ? `<div class="sync-qr-loading">Preparing sync QR…</div>`
      : qrTooLarge
        ? `<div class="sync-qr-fallback">
             <strong>Too much history for 1 QR code</strong>
             <p>Tap <strong>${canNativeShare ? 'Share Link' : 'Copy Link'}</strong> below${
               scope === 'all' ? ', or switch to <strong>This Kid</strong> for a QR code' : ''
             }.</p>
           </div>`
        : `<div class="sync-qr-frame" id="sync-qr-frame">${qrSvgHtml}</div>
           <p class="sync-scan-hint">Point another tablet or phone camera here to merge <strong>${escapeHtml(scopeLabel)}</strong>.</p>`;

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="sync-backdrop" role="dialog" aria-modal="true" aria-labelledby="sync-modal-title">
        <div class="modal-panel sync-modal-panel">
          <div class="modal-header">
            <div>
              <h2 id="sync-modal-title">Sync Device</h2>
              <p class="sync-sub">Move &amp; merge progress across iPad, phone, or laptop — no login.</p>
            </div>
            <button type="button" class="btn btn-secondary" id="btn-close-sync" style="min-height:38px;padding:6px 14px;">Done</button>
          </div>

          <div class="sync-scope-tabs" role="tablist" aria-label="Choose what to sync">
            <button type="button" class="filter-btn ${scope === 'profile' ? 'active' : ''}" data-sync-scope="profile" role="tab" aria-selected="${scope === 'profile'}">
              This Kid (${escapeHtml(activeProfile.name)})
            </button>
            ${
              state.profiles.length > 1
                ? `<button type="button" class="filter-btn ${scope === 'all' ? 'active' : ''}" data-sync-scope="all" role="tab" aria-selected="${scope === 'all'}">
                     All Players (${state.profiles.length})
                   </button>`
                : ''
            }
          </div>

          <div class="sync-qr-stage">${qrAreaHtml}</div>

          <div class="sync-action-row">
            ${
              canNativeShare
                ? `<button type="button" class="btn btn-primary" id="btn-share-sync" ${!currentUrl ? 'disabled' : ''}>Share Link…</button>
                   <button type="button" class="btn btn-secondary" id="btn-copy-sync" ${!currentUrl ? 'disabled' : ''}>Copy Link</button>`
                : `<button type="button" class="btn btn-primary" id="btn-copy-sync" ${!currentUrl ? 'disabled' : ''}>Copy Sync Link</button>
                   <button type="button" class="btn btn-secondary" id="btn-dl-sync-json">Download JSON</button>`
            }
          </div>

          <div class="sync-import-box">
            <button type="button" class="sync-import-toggle" id="btn-toggle-import" aria-expanded="${String(importOpen)}">
              <span>Have a sync link, code, or backup file?</span>
              <span>${importOpen ? '▴' : '▾'}</span>
            </button>
            ${
              importOpen
                ? `<div class="sync-import-body">
                     <div class="sync-paste-row">
                       <input type="text" class="text-input sync-paste-input" id="input-sync-paste" placeholder="Paste #sync= link or code…" aria-label="Paste sync link or code" />
                       <button type="button" class="btn btn-primary" id="btn-apply-paste" style="min-height:42px;padding:0 16px;">Preview</button>
                     </div>
                     ${pasteError ? `<p class="sync-error-text">${escapeHtml(pasteError)}</p>` : ''}
                     <div class="sync-file-row">
                       <label class="btn btn-secondary" style="min-height:38px;font-size:0.84rem;cursor:pointer;">
                         Import / Merge JSON File
                         <input type="file" id="input-sync-file" accept="application/json" hidden />
                       </label>
                       ${
                         canNativeShare
                           ? `<button type="button" class="btn btn-secondary" id="btn-dl-sync-json" style="min-height:38px;font-size:0.84rem;">Download JSON</button>`
                           : ''
                       }
                     </div>
                   </div>`
                : ''
            }
          </div>

          <p class="sync-privacy-note">
            100% local · Progress travels inside the <code>#sync=</code> hash fragment and is never sent to any server.
          </p>
        </div>
      </div>
    `;

    modalRoot.querySelector('#btn-close-sync').addEventListener('click', close);
    modalRoot.querySelector('#sync-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sync-backdrop') close();
    });

    modalRoot.querySelectorAll('[data-sync-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextScope = btn.dataset.syncScope;
        if (nextScope === scope) return;
        scope = nextScope;
        currentUrl = '';
        qrSvgHtml = '';
        render();
        refreshSyncArtifact();
      });
    });

    const shareBtn = modalRoot.querySelector('#btn-share-sync');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        if (!currentUrl) return;
        try {
          await navigator.share({
            title: `Thinking Studio Sync — ${scopeLabel}`,
            text: `Open to merge ${scopeLabel}'s progress in Daily Thinking Studio`,
            url: currentUrl,
          });
        } catch (err) {
          if (err?.name !== 'AbortError') {
            const ok = await copyTextFallback(currentUrl);
            handlers.onToast?.(ok ? 'Sync link copied!' : 'Could not share link.');
          }
        }
      });
    }

    const copyBtn = modalRoot.querySelector('#btn-copy-sync');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        if (!currentUrl) return;
        const ok = await copyTextFallback(currentUrl);
        handlers.onToast?.(ok ? 'Sync link copied!' : 'Copy failed — try Download JSON.');
      });
    }

    const dlBtn = modalRoot.querySelector('#btn-dl-sync-json');
    if (dlBtn) {
      dlBtn.addEventListener('click', () => {
        const blob = new Blob([exportStateJson(state)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'daily-thinking-studio-backup.json';
        a.click();
        URL.revokeObjectURL(url);
        handlers.onToast?.('Backup JSON downloaded!');
      });
    }

    modalRoot.querySelector('#btn-toggle-import').addEventListener('click', () => {
      importOpen = !importOpen;
      pasteError = '';
      render();
      if (importOpen) {
        modalRoot.querySelector('.sync-import-box')?.scrollIntoView({ block: 'nearest' });
      }
    });

    const applyPasteBtn = modalRoot.querySelector('#btn-apply-paste');
    if (applyPasteBtn) {
      const handlePaste = async () => {
        const inp = modalRoot.querySelector('#input-sync-paste');
        const val = inp ? inp.value.trim() : '';
        if (!val) {
          pasteError = 'Paste a #sync= link or sync code first.';
          render();
          return;
        }
        try {
          const decoded = await decodeSyncPayload(val);
          close();
          openIncomingSyncModal(modalRoot, state, decoded, handlers);
        } catch {
          pasteError = 'Could not read that sync link — check that the full link was copied.';
          render();
        }
      };
      applyPasteBtn.addEventListener('click', handlePaste);
      modalRoot.querySelector('#input-sync-paste')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handlePaste();
      });
    }

    const fileInput = modalRoot.querySelector('#input-sync-file');
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const decoded = await decodeSyncPayload(text);
          close();
          openIncomingSyncModal(modalRoot, state, decoded, handlers);
        } catch {
          pasteError = 'Could not read backup file — please choose a valid JSON backup.';
          render();
        }
      });
    }
  }

  render();
  refreshSyncArtifact();
}
