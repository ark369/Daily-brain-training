/**
 * Daily Thinking Studio — Main Application Controller
 */

import { loadState, saveState, getActiveProfile, touchProfileSettings } from './storage.js';
import { setSoundEnabled, setSpeechEnabled, playClick, stopSpeaking } from './audio.js';
import { UI_ICONS } from './avatars.js';
import { getGameById } from './games/index.js';
import { renderHome } from './ui/home.js';
import { runGameSession } from './ui/session.js';
import { openParentModal } from './ui/parent.js';
import { openSyncModal, openIncomingSyncModal } from './ui/syncModal.js';
import { extractSyncTokenFromHash, decodeSyncPayload } from './sync.js';
import { recordAppBoot, recordFeatureEvent, recordRuntimeError } from './telemetry.js';
import { applyTheme } from './themes.js';

const state = loadState();
applyTheme(state.theme);
let activeFilter = 'all';
let currentView = 'home'; // 'home' | 'session'
let sessionCleanup = null;

const mainEl = document.getElementById('app-main');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');
const soundBtn = document.getElementById('btn-toggle-sound');
const soundIcon = document.getElementById('sound-icon');
const speechBtn = document.getElementById('btn-toggle-speech');
const speechIcon = document.getElementById('speech-icon');
const parentBtn = document.getElementById('btn-open-parent');
const parentIcon = document.getElementById('parent-icon');
const brandBtn = document.getElementById('btn-home-brand');

speechIcon.innerHTML = UI_ICONS.speak;
parentIcon.innerHTML = UI_ICONS.settings;

let toastTimer = null;
function showToast(msg) {
  if (toastTimer) clearTimeout(toastTimer);
  toastRoot.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = String(msg);
  toastRoot.appendChild(el);
  toastTimer = setTimeout(() => {
    toastRoot.innerHTML = '';
    toastTimer = null;
  }, 2600);
}

function syncAudioControls() {
  const profile = getActiveProfile(state);
  setSoundEnabled(state.soundEnabled);
  setSpeechEnabled(profile.readAloud);
  applyTheme(state.theme);

  soundBtn.setAttribute('aria-pressed', String(state.soundEnabled));
  soundIcon.innerHTML = state.soundEnabled ? UI_ICONS.soundOn : UI_ICONS.soundOff;
  speechBtn.setAttribute('aria-pressed', String(Boolean(profile.readAloud)));
}

function cleanupSession() {
  stopSpeaking();
  if (sessionCleanup) {
    sessionCleanup();
    sessionCleanup = null;
  }
}

function openDeviceSync() {
  recordFeatureEvent('syncOpen');
  const profile = getActiveProfile(state);
  openSyncModal(modalRoot, state, profile, {
    onToast: showToast,
    onStateUpdated: () => {
      syncAudioControls();
      if (currentView === 'home') goHome();
    },
  });
}

function goHome({ preserveScroll = false } = {}) {
  cleanupSession();
  currentView = 'home';
  document.body.classList.remove('in-session');
  const profile = getActiveProfile(state);
  syncAudioControls();

  renderHome(mainEl, state, profile, activeFilter, {
    onSelectProfile: (profileId) => {
      playClick();
      if (state.activeProfileId !== profileId) recordFeatureEvent('profileSwitch');
      state.activeProfileId = profileId;
      saveState(state);
      goHome({ preserveScroll: true });
    },
    onFilterChange: (filterId) => {
      playClick();
      activeFilter = filterId;
      goHome({ preserveScroll: true });
    },
    onStartGame: (gameId, opts) => {
      playClick();
      startGame(gameId, opts);
    },
    onOpenSync: () => {
      playClick();
      openDeviceSync();
    },
  });
  if (!preserveScroll) {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
}

function toggleSoundEffects() {
  state.soundEnabled = !state.soundEnabled;
  saveState(state);
  syncAudioControls();
  recordFeatureEvent('soundToggle');
  if (state.soundEnabled) playClick();
  showToast(state.soundEnabled ? 'Sound chimes ON' : 'Sound chimes muted');
  return state.soundEnabled;
}

function startGame(gameId, opts) {
  cleanupSession();
  currentView = 'session';
  document.body.classList.add('in-session');
  const profile = getActiveProfile(state);
  syncAudioControls();
  const gameMod = getGameById(gameId);

  sessionCleanup = runGameSession(mainEl, state, profile, gameMod, opts, {
    onExitHome: () => goHome(),
    onStartGame: (nextId, nextOpts) => startGame(nextId, nextOpts),
    onToggleSound: toggleSoundEffects,
  });
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

soundBtn.addEventListener('click', () => {
  toggleSoundEffects();
});

speechBtn.addEventListener('click', () => {
  const profile = getActiveProfile(state);
  profile.readAloud = !profile.readAloud;
  touchProfileSettings(profile);
  saveState(state);
  syncAudioControls();
  recordFeatureEvent('readAloudToggle');
  playClick();
  showToast(
    profile.readAloud
      ? `Read Aloud ON for ${profile.name}`
      : `Read Aloud OFF for ${profile.name}`
  );
});

let parentGateTimer = null;
let parentGateArmed = false;

function disarmParentGate() {
  parentGateArmed = false;
  if (parentGateTimer) {
    clearTimeout(parentGateTimer);
    parentGateTimer = null;
  }
  parentBtn.classList.remove('gate-armed');
  parentBtn.setAttribute('aria-label', 'Parent Corner');
}

parentBtn.addEventListener('click', () => {
  playClick();
  if (!parentGateArmed) {
    parentGateArmed = true;
    parentBtn.classList.add('gate-armed');
    parentBtn.setAttribute('aria-label', 'Tap again to open Parent Corner');
    showToast('Parents — tap gear once more to open');
    parentGateTimer = setTimeout(disarmParentGate, 3500);
    return;
  }
  disarmParentGate();
  recordFeatureEvent('parentOpen');
  openParentModal(modalRoot, state, {
    onToast: showToast,
    onStateUpdated: () => {
      syncAudioControls();
      if (currentView === 'home') goHome();
    },
  });
});

brandBtn.addEventListener('click', () => {
  playClick();
  goHome();
});

async function checkIncomingSyncHash() {
  const token = extractSyncTokenFromHash(window.location.hash);
  if (!token) return;
  // Clear #sync= from URL immediately so page reloads never re-prompt
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    // ignore history errors in restricted frames
  }
  try {
    // Refresh from localStorage in case another browser tab wrote newer progress
    Object.assign(state, loadState());
    const incoming = await decodeSyncPayload(token);
    openIncomingSyncModal(modalRoot, state, incoming, {
      onToast: showToast,
      onStateUpdated: () => {
        syncAudioControls();
        goHome();
      },
    });
  } catch {
    showToast('Sync link looks incomplete — please scan or copy it again.');
  }
}

window.addEventListener('hashchange', () => {
  checkIncomingSyncHash();
});

// Local-only runtime error capture (no network calls, deduplicated ring buffer)
window.addEventListener('error', (event) => {
  recordRuntimeError(event?.error || event?.message || 'Script error', event?.filename, event?.lineno);
});
window.addEventListener('unhandledrejection', (event) => {
  recordRuntimeError(event?.reason || 'Unhandled promise rejection');
});

// Boot
recordAppBoot();
goHome();
checkIncomingSyncHash();

// Offline-first PWA Service Worker registration
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

