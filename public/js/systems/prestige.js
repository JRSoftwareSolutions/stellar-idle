import { CONFIG, COLLECTORS } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { invalidateModifiers } from './production.js';
import { resetPulse } from './pulse.js';
import { resetComets } from './comets.js';
import { resetConstellation } from './constellations.js';

/** Nova cores the current run would grant right now. */
export function pendingCores() {
  const { threshold, exponent } = CONFIG.prestige;
  const progress = state.totals.stardustEarnedRun / threshold;
  if (progress < 1) return 0;
  return Math.floor(Math.pow(progress, exponent));
}

/** Fraction (0..1) of the way to the first core, for UI progress bars. */
export function prestigeProgress() {
  return Math.min(1, state.totals.stardustEarnedRun / CONFIG.prestige.threshold);
}

/**
 * Collapse the star. Resets the run (collectors, upgrades, research, run
 * resources) but keeps everything permanent: nova cores, starlight and its
 * upgrades, comet milestones, lifetime totals, unlocked systems.
 */
export function supernova() {
  const cores = pendingCores();
  if (cores <= 0) return false;

  state.resources.novaCores += cores;
  state.resources.stardust = 0;
  state.resources.plasma = 0;
  state.totals.stardustEarnedRun = 0;
  state.totals.supernovae += 1;
  for (const c of COLLECTORS) state.collectors[c.id] = 0;
  state.upgrades = [];
  state.research = [];

  resetPulse();
  resetComets();
  resetConstellation();
  invalidateModifiers();
  events.emit('supernova', { cores });
  return true;
}
