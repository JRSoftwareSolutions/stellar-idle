import { state } from './core/state.js';
import { events } from './core/eventBus.js';
import { createGameLoop } from './core/gameLoop.js';
import { saveLocal, loadLocal, serialize } from './core/saveManager.js';
import { formatNumber, formatTime } from './core/format.js';
import { CONFIG } from './data/gameData.js';

import { tick } from './systems/production.js';
import { tickPulse, firePulse } from './systems/pulse.js';
import { tickComets } from './systems/comets.js';
import { tickConstellation } from './systems/constellations.js';
import { checkUnlocks, checkAllUnlocksSilently } from './systems/unlocks.js';
import { applyOfflineProgress } from './systems/offline.js';

import { createRenderer } from './render/canvas.js';
import { initHud, updateHud } from './ui/hud.js';
import { initPanels, updatePanels } from './ui/panels.js';
import { showModal } from './ui/modals.js';
import { toast } from './ui/toasts.js';
import * as api from './net/api.js';

// --- Boot -------------------------------------------------------------------

const hadSave = loadLocal();
if (hadSave) {
  const away = applyOfflineProgress();
  if (away) {
    showModal({
      title: 'Welcome back',
      html: `<p>Your star kept forging while you were away for <b>${formatTime(away.elapsed)}</b>${
        away.seconds < away.elapsed ? ` (capped at ${formatTime(away.seconds)})` : ''
      }.</p><p>Collected at ${Math.round(away.efficiency * 100)}% efficiency:</p><p><b>+${formatNumber(
        away.stardust,
      )}</b> stardust${away.plasma > 0 ? ` · <b>+${formatNumber(away.plasma)}</b> plasma` : ''}</p>`,
    });
  }
}
checkAllUnlocksSilently();

const canvas = document.getElementById('game-canvas');
const renderer = createRenderer(canvas);
initHud();
initPanels();

if (!state.seenIntro) {
  state.seenIntro = true;
  showModal({
    title: 'A Star Is Born',
    html: '<p>A lone protostar drifts in the void — yours.</p><p><b>Click the star</b> to send out a stellar pulse: it forges stardust instantly and briefly makes the whole system resonate, boosting production.</p><p>New forces will reveal themselves as your forge grows. The universe rewards both patience and attention.</p>',
    buttons: [{ label: 'Ignite', primary: true }],
  });
}

// --- Unlock announcements -----------------------------------------------------

events.on('systemUnlocked', (def) => {
  if (def.silent) return;
  showModal({
    title: `New System: ${def.title}`,
    html: `<p>${def.text}</p>`,
    buttons: [{ label: 'Understood', primary: true }],
  });
});

events.on('cometMilestone', (ms) => {
  toast(`<b>${ms.name}</b> — ${ms.desc}`, 'good', 7000);
});

events.on('cometEscaped', () => {
  if (Math.random() < 0.4) toast('A comet slipped away…', 'info', 2500);
});

events.on('constellationSolved', ({ reward }) => {
  toast(`Constellation traced! <b>+${reward} Starlight</b>`, 'good', 6000);
});

events.on('constellationFailed', ({ reason }) => {
  toast(reason, 'bad', 5000);
});

// --- Game loop ---------------------------------------------------------------

let unlockCheckTimer = 0;

const loop = createGameLoop((dt, nowMs) => {
  tick(dt, nowMs);
  tickPulse(nowMs);
  tickComets(dt);
  tickConstellation(dt, nowMs);
  unlockCheckTimer += dt;
  if (unlockCheckTimer >= 1) {
    unlockCheckTimer = 0;
    checkUnlocks();
  }
});

let lastFrame = performance.now();
let lastHudUpdate = 0;
let lastPanelUpdate = 0;

function frame(nowMs) {
  const frameDt = Math.min((nowMs - lastFrame) / 1000, 0.1);
  lastFrame = nowMs;

  loop.frame(nowMs);
  renderer.draw(nowMs, frameDt);

  if (nowMs - lastHudUpdate > 250) {
    lastHudUpdate = nowMs;
    updateHud(nowMs);
  }
  if (nowMs - lastPanelUpdate > 200) {
    lastPanelUpdate = nowMs;
    updatePanels(nowMs);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- Input ---------------------------------------------------------------------

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  renderer.handlePointer(e.clientX - rect.left, e.clientY - rect.top, performance.now());
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  canvas.style.cursor = renderer.isPointerOverInteractive(e.clientX - rect.left, e.clientY - rect.top)
    ? 'pointer'
    : 'default';
});

window.addEventListener('resize', () => renderer.resize());

// Keyboard: space pulses.
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    firePulse(performance.now());
  }
});

// --- Persistence -----------------------------------------------------------------

setInterval(() => saveLocal(), CONFIG.autosaveInterval * 1000);

window.addEventListener('beforeunload', () => saveLocal());

// Treat time spent in a hidden tab like offline time (rAF pauses when hidden).
let hiddenAt = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    saveLocal();
  } else {
    if (hiddenAt) {
      const away = applyOfflineProgress(Date.now(), hiddenAt);
      if (away) {
        toast(
          `While the tab slept ${formatTime(away.elapsed)}: <b>+${formatNumber(away.stardust)}</b> stardust`,
          'info',
          5000,
        );
      }
      hiddenAt = null;
    }
    loop.reset();
    lastFrame = performance.now();
  }
});

// Cloud autosync while signed in.
setInterval(async () => {
  if (!api.session.loggedIn) return;
  try {
    await api.saveToCloud(serialize());
  } catch {
    /* transient network issues are fine; manual save reports errors */
  }
}, CONFIG.cloudSyncInterval * 1000);
