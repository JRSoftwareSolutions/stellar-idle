import { CONFIG } from '../data/gameData.js';
import { state } from '../core/state.js';
import { getModifiers, getRates, addStardust, addPlasma } from './production.js';

/**
 * Grant production for time spent away, at reduced efficiency and capped.
 * Returns a summary for the "welcome back" modal, or null if negligible.
 */
export function applyOfflineProgress(nowEpochMs = Date.now(), sinceEpochMs = state.lastSeen) {
  const elapsed = (nowEpochMs - sinceEpochMs) / 1000;
  if (!Number.isFinite(elapsed) || elapsed < CONFIG.offline.minSeconds) return null;

  const m = getModifiers();
  const seconds = Math.min(elapsed, m.offlineCap);
  const rates = getRates(0);
  const stardust = rates.stardust * seconds * m.offlineEff;
  const plasma = rates.plasma * seconds * m.offlineEff;
  if (stardust <= 0 && plasma <= 0) return null;

  addStardust(stardust);
  addPlasma(plasma);
  return { elapsed, seconds, stardust, plasma, efficiency: m.offlineEff };
}
