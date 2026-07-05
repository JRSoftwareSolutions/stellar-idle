import { UNLOCKS } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';

export function isUnlocked(id) {
  return state.unlocked.includes(id);
}

/**
 * Check unlock conditions and fire at most ONE new unlock per call, so
 * systems introduce themselves one at a time even if several conditions are
 * met simultaneously (e.g. after an import).
 */
export function checkUnlocks({ silent = false } = {}) {
  for (const def of UNLOCKS) {
    if (state.unlocked.includes(def.id)) continue;
    let met = false;
    try {
      met = def.condition(state);
    } catch {
      met = false;
    }
    if (met) {
      state.unlocked.push(def.id);
      events.emit('systemUnlocked', { ...def, silent });
      return def;
    }
  }
  return null;
}

/** Fast-forward all satisfied unlocks without intro modals (used on load). */
export function checkAllUnlocksSilently() {
  let found;
  do {
    found = checkUnlocks({ silent: true });
  } while (found);
}
