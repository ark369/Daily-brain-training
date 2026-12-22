/**
 * Local-Only Usage Feedback Modal (Share via Text / WhatsApp + Paste & Analyze)
 * - Share Tab: Generates an anonymized, zero-PII text summary + chat-safe DTS-FB1 token
 *   ready for 1-tap Copy or native Web Share into WhatsApp / iMessage / SMS.
 * - Analyze Tab: Extracts 1..N DTS-FB1 tokens from pasted WhatsApp / SMS conversations
 *   (ignoring timestamps and chat chatter) and renders an aggregated insights dashboard
 *   covering funnel drop-offs, per-game difficulty calibration, tricky subtypes, feature
 *   adoption, devices, and runtime errors.
 */

import { GAMES } from '../games/index.js';
import { escapeHtml } from '../games/utils.js';
import {
  loadTelemetry,
  clearTelemetry,
  buildFeedbackSnapshot,
  encodeFeedbackSnapshot,
  decodeFeedbackToken,
  decodeFeedbackText,
  formatFeedbackMessage,
  aggregateFeedbackSnapshots,
  formatAggregateMarkdown,
} from '../telemetry.js';

function copyTextFallback(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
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

function renderAggregatedReportHtml(agg, { invalidCount = 0 } = {}) {
  const tierSummary = [1, 2, 3, 4]
    .filter((t) => agg.learnersByTier[t] > 0)
    .map((t) => `T${t}: ${agg.learnersByTier[t]}`)
    .join(' · ');

  const notesHtml =
    agg.notes.length > 0
      ? `
        <div class="fb-section">
          <div class="fb-section-title">Notes (${agg.notes.length})</div>
          <ul class="fb-notes-list">
            ${agg.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';

  const watchlistHtml =
    agg.watchlist.length > 0
      ? `
        <div class="fb-section">
          <div class="fb-section-title">Needs Attention (${agg.watchlist.length})</div>
          <div class="fb-chip-list">
            ${agg.watchlist
              .map(
                (r) =>
                  `<span class="fb-status-pill is-${escapeHtml(r.status)}">${escapeHtml(r.title)} · ${escapeHtml(r.statusLabel)}${r.topDropRound && r.status === 'dropoff' ? ` @ R${r.topDropRound}` : ''}</span>`
              )
              .join('')}
          </div>
        </div>
      `
      : '';

  const gamesTableHtml =
    agg.gameRows.length > 0
      ? `
        <div class="fb-section">
          <div class="fb-section-title">Game Funnel &amp; Calibration</div>
          <div class="fb-table-wrap">
            <table class="fb-table">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>Start</th>
                  <th>Done</th>
                  <th>Drop</th>
                  <th>1st-Try</th>
                  <th>Med</th>
                  <th>Tip/Walk</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${agg.gameRows
                  .map(
                    (r) => `
                      <tr>
                        <td class="fb-game-cell">
                          <span class="pillar-dot ${escapeHtml(r.pillar)}"></span>
                          <span>${escapeHtml(r.title)}</span>
                        </td>
                        <td>${r.started}</td>
                        <td>${r.completed}</td>
                        <td>${r.abandoned > 0 ? `${r.abandoned}${r.topDropRound ? ` <span class="fb-dim">(R${r.topDropRound})</span>` : ''}` : '0'}</td>
                        <td>${r.firstTryPct !== null ? `${r.firstTryPct}%` : '—'}</td>
                        <td>${r.medianSec ? `${r.medianSec}s` : '—'}</td>
                        <td>${r.tips}/${r.worked}</td>
                        <td><span class="fb-status-pill is-${escapeHtml(r.status)}">${escapeHtml(r.statusLabel)}</span></td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `
      : `<div class="fb-empty-hint">No game sessions logged in these snapshots yet.</div>`;

  const subtypesHtml =
    agg.trickySubtypes.length > 0
      ? `
        <div class="fb-section">
          <div class="fb-section-title">Tricky Puzzle Subtypes (&lt;75% 1st-Try)</div>
          <div class="fb-chip-list">
            ${agg.trickySubtypes
              .slice(0, 12)
              .map(
                (s) =>
                  `<span class="fb-meta-chip">${escapeHtml(s.title)} T${s.tier} · <strong>${escapeHtml(s.subtype)}</strong> (${s.firstTryPct}% of ${s.total})</span>`
              )
              .join('')}
          </div>
        </div>
      `
      : '';

  const featureChips = [
    `Daily Mix: ${agg.totalDailyMixStarts}`,
    `Bonus Mix: ${agg.totalBonusMixStarts}`,
    `Free Play: ${agg.totalFreePlayStarts}`,
    `Tips: ${agg.totalTips}`,
    `Show Me How: ${agg.totalWorked}`,
    `Reflections: ${agg.totalReflectGood} strategy / ${agg.totalReflectGuess} guess`,
    `Read-Aloud learners: ${agg.readAloudLearners}`,
    `Calm Mode: ${agg.calmModeLearners}`,
    `Lab View: ${agg.labModeLearners}`,
    `Sync opens/merges: ${agg.features.syncOpen}/${agg.features.syncMerge}`,
    `Devices: Phone ${agg.devices.phone} · Tablet ${agg.devices.tablet} · Desktop ${agg.devices.desktop}`,
    `Installed PWA: ${agg.devices.pwa}`,
  ];

  const errorsHtml =
    agg.errors.length > 0
      ? `
        <div class="fb-section">
          <div class="fb-section-title">Runtime Errors (${agg.totalErrors})</div>
          <ul class="fb-errors-list">
            ${agg.errors
              .map((e) => `<li><span class="fb-err-count">${e.count}×</span> <code>${escapeHtml(e.message)}</code></li>`)
              .join('')}
          </ul>
        </div>
      `
      : `
        <div class="fb-section">
          <div class="fb-section-title">Runtime Health</div>
          <div class="fb-health-ok">Zero runtime errors reported across ${agg.snapshotCount} ${agg.snapshotCount === 1 ? 'snapshot' : 'snapshots'}.</div>
        </div>
      `;

  return `
    <div class="fb-report">
      ${
        invalidCount > 0
          ? `<div class="fb-warn-banner">Skipped ${invalidCount} incomplete or corrupted ${invalidCount === 1 ? 'code' : 'codes'}.</div>`
          : ''
      }
      <div class="fb-kpi-grid">
        <div class="fb-kpi-card">
          <span class="fb-kpi-val">${agg.snapshotCount}</span>
          <span class="fb-kpi-label">${agg.snapshotCount === 1 ? 'Snapshot' : 'Snapshots'} · ${agg.learnerCount} ${agg.learnerCount === 1 ? 'learner' : 'learners'}</span>
          ${tierSummary ? `<span class="fb-kpi-sub">${escapeHtml(tierSummary)}</span>` : ''}
        </div>
        <div class="fb-kpi-card">
          <span class="fb-kpi-val">${agg.completionPct !== null ? `${agg.completionPct}%` : '—'}</span>
          <span class="fb-kpi-label">Session Finish Rate</span>
          <span class="fb-kpi-sub">${agg.totalSessionsCompleted}/${agg.totalSessionsStarted} done · ${agg.totalSessionsAbandoned} early exit</span>
        </div>
        <div class="fb-kpi-card">
          <span class="fb-kpi-val">${agg.totalRounds}</span>
          <span class="fb-kpi-label">Rounds Logged</span>
          <span class="fb-kpi-sub">★ ${agg.totalDays} daily ${agg.totalDays === 1 ? 'star' : 'stars'} · ${agg.totalPlays} plays</span>
        </div>
        <div class="fb-kpi-card">
          <span class="fb-kpi-val">${agg.totalErrors}</span>
          <span class="fb-kpi-label">Runtime Errors</span>
          <span class="fb-kpi-sub">${agg.features.opens} app ${agg.features.opens === 1 ? 'open' : 'opens'}</span>
        </div>
      </div>

      ${notesHtml}
      ${watchlistHtml}
      ${gamesTableHtml}
      ${subtypesHtml}

      <div class="fb-section">
        <div class="fb-section-title">Feature &amp; Device Mix</div>
        <div class="fb-chip-list">
          ${featureChips.map((c) => `<span class="fb-meta-chip">${escapeHtml(c)}</span>`).join('')}
        </div>
      </div>

      ${errorsHtml}

      <div class="fb-report-actions">
        <button type="button" class="btn btn-secondary" id="btn-fb-copy-md" style="min-height:38px;font-size:0.84rem;">
          Copy Markdown Summary
        </button>
      </div>
    </div>
  `;
}

export function openFeedbackModal(modalRoot, state, handlers = {}) {
  let activeTab = 'share'; // 'share' | 'analyze'
  let noteText = '';
  let shareToken = '';
  let shareMessage = '';
  let shareError = '';
  let confirmingClear = false;
  let pasteInputText = '';
  let includeThisDevice = false;
  let analyzedReport = null;
  let analyzedInvalidCount = 0;
  let analyzeError = '';
  let closed = false;
  let encodeSeq = 0;
  let noteTimer = null;

  function onEscKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }
  window.addEventListener('keydown', onEscKey);

  function close() {
    if (closed) return;
    closed = true;
    if (noteTimer) {
      clearTimeout(noteTimer);
      noteTimer = null;
    }
    window.removeEventListener('keydown', onEscKey);
    modalRoot.innerHTML = '';
    handlers.onClose?.();
  }

  async function refreshShareArtifact() {
    const seq = ++encodeSeq;
    try {
      const packed = buildFeedbackSnapshot(state, { note: noteText, telemetry: loadTelemetry() });
      const tok = await encodeFeedbackSnapshot(packed);
      if (closed || seq !== encodeSeq) return;
      shareToken = tok;
      shareMessage = formatFeedbackMessage(packed, tok, GAMES);
      shareError = '';
    } catch (err) {
      if (closed || seq !== encodeSeq) return;
      shareError = err?.message || 'Could not prepare snapshot.';
    }
    updatePreviewOnly();
  }

  function updatePreviewOnly() {
    if (closed || activeTab !== 'share') return;
    const pre = modalRoot.querySelector('#fb-message-preview');
    const copyBtn = modalRoot.querySelector('#btn-fb-copy');
    const copyCodeBtn = modalRoot.querySelector('#btn-fb-copy-code');
    const shareBtn = modalRoot.querySelector('#btn-fb-share');
    const sizeHint = modalRoot.querySelector('#fb-size-hint');

    if (pre) {
      pre.value = shareError ? shareError : shareMessage || 'Preparing anonymous snapshot…';
    }
    const ready = Boolean(shareMessage && shareToken && !shareError);
    if (copyBtn) copyBtn.disabled = !ready;
    if (copyCodeBtn) copyCodeBtn.disabled = !ready;
    if (shareBtn) shareBtn.disabled = !ready;
    if (sizeHint && ready) {
      sizeHint.textContent = `${shareMessage.length} chars · fits cleanly in 1 WhatsApp or SMS message`;
    }
  }

  async function runAnalysis() {
    analyzeError = '';
    analyzedInvalidCount = 0;
    const snapshots = [];

    if (pasteInputText.trim()) {
      const { snapshots: parsed, invalidTokens, tokenCount } = await decodeFeedbackText(pasteInputText);
      if (closed) return;
      snapshots.push(...parsed);
      analyzedInvalidCount = invalidTokens.length;
      if (tokenCount === 0 && !includeThisDevice) {
        analyzeError = 'No DTS-FB1 feedback codes found in the pasted text.';
        analyzedReport = null;
        render();
        return;
      }
    }

    if (includeThisDevice) {
      try {
        const localPacked = buildFeedbackSnapshot(state, { telemetry: loadTelemetry() });
        const localTok = await encodeFeedbackSnapshot(localPacked);
        const localDecoded = await decodeFeedbackToken(localTok);
        if (closed) return;
        snapshots.push(localDecoded);
      } catch {
        // ignore if local snapshot failed
      }
    }

    if (snapshots.length === 0) {
      analyzeError = analyzedInvalidCount > 0
        ? 'Could not decode any pasted feedback codes — check that the full DTS-FB1 line was copied.'
        : 'Paste at least one WhatsApp/text message above, or check "Include this device".';
      analyzedReport = null;
      render();
      return;
    }

    analyzedReport = aggregateFeedbackSnapshots(snapshots, GAMES);
    render();
  }

  function render() {
    if (closed) return;
    const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    let bodyHtml = '';
    if (activeTab === 'share') {
      const ready = Boolean(shareMessage && shareToken && !shareError);
      bodyHtml = `
        <div class="parent-section">
          <div class="fb-privacy-pill">
            100% offline &amp; anonymous — strips all names, avatars, and calendar dates.
          </div>

          <div class="field-group">
            <label class="field-label" for="fb-note-input">Optional Quick Note (embedded in snapshot, max 160 chars)</label>
            <input
              id="fb-note-input"
              class="text-input"
              type="text"
              maxlength="160"
              placeholder="e.g. Loved Cube Architect; got stuck on Cage Math"
              value="${escapeHtml(noteText)}"
            />
          </div>

          <div class="field-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <label class="field-label" for="fb-message-preview">Ready to Paste into Text or WhatsApp</label>
              <span class="fb-size-hint" id="fb-size-hint">${
                ready ? `${shareMessage.length} chars · fits cleanly in 1 WhatsApp or SMS message` : 'Generating…'
              }</span>
            </div>
            <textarea
              id="fb-message-preview"
              class="fb-textarea fb-preview-area"
              rows="8"
              readonly
              aria-label="Usage snapshot text preview"
            >${escapeHtml(shareError ? shareError : shareMessage || 'Preparing anonymous snapshot…')}</textarea>
          </div>

          <div class="fb-action-row">
            <button type="button" class="btn btn-primary" id="btn-fb-copy" ${ready ? '' : 'disabled'}>
              Copy for Text / WhatsApp
            </button>
            ${
              canNativeShare
                ? `<button type="button" class="btn btn-secondary" id="btn-fb-share" ${ready ? '' : 'disabled'}>Share…</button>`
                : `<button type="button" class="btn btn-secondary" id="btn-fb-copy-code" ${ready ? '' : 'disabled'}>Copy Code Only</button>`
            }
          </div>

          <div class="fb-footer-row">
            <span class="fb-dim">Only counts sessions, difficulty &amp; errors on this device.</span>
            ${
              confirmingClear
                ? `<div style="display:flex;gap:6px;align-items:center;">
                     <button type="button" class="btn btn-secondary" id="btn-fb-cancel-clear" style="min-height:32px;padding:4px 10px;font-size:0.78rem;">Cancel</button>
                     <button type="button" class="btn btn-warm" id="btn-fb-clear" style="min-height:32px;padding:4px 10px;font-size:0.78rem;">Confirm Clear Stats</button>
                   </div>`
                : `<button type="button" class="btn btn-ghost" id="btn-fb-clear" style="min-height:32px;padding:4px 8px;font-size:0.78rem;color:var(--ink-muted);">Clear Local Usage Stats</button>`
            }
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="parent-section">
          <div class="field-group">
            <label class="field-label" for="fb-paste-input">
              Paste 1 or More Text / WhatsApp Messages (timestamps &amp; chat text are ignored automatically)
            </label>
            <textarea
              id="fb-paste-input"
              class="fb-textarea"
              rows="5"
              placeholder="Paste messages containing DTS-FB1:z1:... codes here…"
            >${escapeHtml(pasteInputText)}</textarea>
          </div>

          <div class="fb-analyze-bar">
            <label class="fb-checkbox-label">
              <input type="checkbox" id="chk-fb-include-local" ${includeThisDevice ? 'checked' : ''} />
              <span>Include this device</span>
            </label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary" id="btn-fb-this-device" style="min-height:38px;padding:6px 12px;font-size:0.84rem;">
                Inspect This Device
              </button>
              <button type="button" class="btn btn-primary" id="btn-fb-analyze" style="min-height:38px;padding:6px 14px;font-size:0.86rem;">
                Analyze Snapshots
              </button>
            </div>
          </div>

          ${analyzeError ? `<div class="fb-warn-banner">${escapeHtml(analyzeError)}</div>` : ''}
          ${analyzedReport ? renderAggregatedReportHtml(analyzedReport, { invalidCount: analyzedInvalidCount }) : ''}
        </div>
      `;
    }

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="fb-backdrop" role="dialog" aria-modal="true" aria-labelledby="fb-modal-title">
        <div class="modal-panel fb-modal-panel">
          <div class="modal-header">
            <div>
              <h2 id="fb-modal-title">Usage Feedback</h2>
              <p style="font-size:0.84rem;color:var(--ink-muted);">Share anonymized snapshots via text/WhatsApp or analyze pasted ones</p>
            </div>
            <button type="button" class="btn btn-secondary" id="btn-close-fb" style="min-height:38px;padding:6px 14px;">Done</button>
          </div>

          <div class="parent-tabs" role="tablist">
            <button type="button" class="filter-btn ${activeTab === 'share' ? 'active' : ''}" data-fbtab="share">Share Snapshot</button>
            <button type="button" class="filter-btn ${activeTab === 'analyze' ? 'active' : ''}" data-fbtab="analyze">Analyze Pasted</button>
          </div>

          ${bodyHtml}
        </div>
      </div>
    `;

    modalRoot.querySelector('#btn-close-fb').addEventListener('click', close);
    modalRoot.querySelector('#fb-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'fb-backdrop') close();
    });

    modalRoot.querySelectorAll('[data-fbtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.fbtab;
        confirmingClear = false;
        render();
        if (activeTab === 'share') refreshShareArtifact();
      });
    });

    if (activeTab === 'share') {
      const noteInput = modalRoot.querySelector('#fb-note-input');
      if (noteInput) {
        noteInput.addEventListener('input', () => {
          noteText = noteInput.value.slice(0, 160);
          if (noteTimer) clearTimeout(noteTimer);
          noteTimer = setTimeout(() => {
            noteTimer = null;
            refreshShareArtifact();
          }, 120);
        });
      }

      const copyBtn = modalRoot.querySelector('#btn-fb-copy');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          if (!shareMessage) return;
          const ok = await copyTextFallback(shareMessage);
          handlers.onToast?.(
            ok
              ? 'Copied! Paste into WhatsApp or Messages.'
              : 'Select the preview text above and copy manually.'
          );
        });
      }

      const copyCodeBtn = modalRoot.querySelector('#btn-fb-copy-code');
      if (copyCodeBtn) {
        copyCodeBtn.addEventListener('click', async () => {
          if (!shareToken) return;
          const ok = await copyTextFallback(shareToken);
          handlers.onToast?.(ok ? 'Feedback code copied!' : 'Could not access clipboard.');
        });
      }

      const shareBtn = modalRoot.querySelector('#btn-fb-share');
      if (shareBtn) {
        shareBtn.addEventListener('click', async () => {
          if (!shareMessage) return;
          try {
            await navigator.share({
              title: 'Daily Thinking Studio · Usage Snapshot',
              text: shareMessage,
            });
          } catch (err) {
            if (err && err.name !== 'AbortError') {
              const ok = await copyTextFallback(shareMessage);
              if (ok) handlers.onToast?.('Copied! Paste into WhatsApp or Messages.');
            }
          }
        });
      }

      const cancelClearBtn = modalRoot.querySelector('#btn-fb-cancel-clear');
      if (cancelClearBtn) {
        cancelClearBtn.addEventListener('click', () => {
          confirmingClear = false;
          render();
        });
      }

      const clearBtn = modalRoot.querySelector('#btn-fb-clear');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          if (!confirmingClear) {
            confirmingClear = true;
            render();
            return;
          }
          clearTelemetry();
          confirmingClear = false;
          handlers.onToast?.('Local usage stats cleared (kids’ progress untouched).');
          render();
          refreshShareArtifact();
        });
      }
    } else {
      const pasteEl = modalRoot.querySelector('#fb-paste-input');
      if (pasteEl) {
        pasteEl.addEventListener('input', () => {
          pasteInputText = pasteEl.value;
        });
      }

      const chkLocal = modalRoot.querySelector('#chk-fb-include-local');
      if (chkLocal) {
        chkLocal.addEventListener('change', () => {
          includeThisDevice = Boolean(chkLocal.checked);
        });
      }

      const thisDeviceBtn = modalRoot.querySelector('#btn-fb-this-device');
      if (thisDeviceBtn) {
        thisDeviceBtn.addEventListener('click', () => {
          includeThisDevice = true;
          runAnalysis();
        });
      }

      const analyzeBtn = modalRoot.querySelector('#btn-fb-analyze');
      if (analyzeBtn) {
        analyzeBtn.addEventListener('click', () => {
          runAnalysis();
        });
      }

      const copyMdBtn = modalRoot.querySelector('#btn-fb-copy-md');
      if (copyMdBtn && analyzedReport) {
        copyMdBtn.addEventListener('click', async () => {
          const md = formatAggregateMarkdown(analyzedReport);
          const ok = await copyTextFallback(md);
          handlers.onToast?.(ok ? 'Markdown summary copied!' : 'Could not access clipboard.');
        });
      }
    }
  }

  render();
  refreshShareArtifact();
}
