/**
 * Shared math, randomization, and choice utilities for mini-games.
 */

export function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickMany(arr, count) {
  return shuffle(arr).slice(0, count);
}

/**
 * Generates `count` unique integer choices containing `answer`, tightly spaced
 * around the answer without going below `minVal`.
 */
export function makeNumericChoices(answer, count = 4, minVal = 1, maxSpread = 4) {
  const set = new Set([answer]);
  const offsets = shuffle([-3, -2, -1, 1, 2, 3, -4, 4, -5, 5, 6, -6]);
  for (const off of offsets) {
    if (set.size >= count) break;
    if (Math.abs(off) <= maxSpread) {
      const candidate = answer + off;
      if (candidate >= minVal) set.add(candidate);
    }
  }
  let bump = 1;
  while (set.size < count) {
    if (answer + bump >= minVal) set.add(answer + bump);
    bump += 1;
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Returns true if any Parent Corner / Sync modal is currently mounted in `#modal-root`.
 */
export function isModalOpen() {
  if (typeof document === 'undefined') return false;
  const modalRoot = document.getElementById('modal-root');
  return Boolean(modalRoot && modalRoot.childElementCount > 0);
}

/**
 * Returns true when a global keyboard shortcut handler should yield to form inputs or open modals.
 * @param {KeyboardEvent} event
 */
export function shouldIgnoreKeyEvent(event) {
  if (event?.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) {
    return true;
  }
  return isModalOpen();
}

/**
 * Two-tap inline confirmation guard for destructive board resets/clears.
 * First activation arms confirmation (auto-disarms after timeoutMs or on disarm());
 * second activation confirms and returns true. Automatically registers timer cleanup.
 *
 * @param {{ registerCleanup?: (fn: () => void) => void, onChange?: (armed: boolean) => void, timeoutMs?: number }} [opts]
 */
export function createResetConfirm(opts = {}) {
  const { registerCleanup, onChange, timeoutMs = 3500 } = opts;
  let armed = false;
  let timer = null;

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function disarm() {
    clearTimer();
    if (!armed) return;
    armed = false;
    onChange?.(false);
  }

  function arm() {
    clearTimer();
    armed = true;
    onChange?.(true);
    timer = setTimeout(() => {
      timer = null;
      if (armed) {
        armed = false;
        onChange?.(false);
      }
    }, timeoutMs);
  }

  function requestConfirm() {
    if (!armed) {
      arm();
      return false;
    }
    clearTimer();
    armed = false;
    onChange?.(false);
    return true;
  }

  if (typeof registerCleanup === 'function') {
    registerCleanup(clearTimer);
  }

  return {
    isArmed: () => armed,
    requestConfirm,
    disarm,
    syncButton(btn, idleLabel, confirmLabel) {
      if (!btn) return;
      btn.textContent = armed ? confirmLabel : idleLabel;
      btn.classList.toggle('is-confirm-armed', armed);
      btn.setAttribute('aria-label', armed ? `${confirmLabel} (tap again to confirm)` : idleLabel);
    },
  };
}

