import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { getModifiers, getRates, addStardust, boosts } from './production.js';

let readyAt = 0; // ms timestamp when the next pulse may fire
let autoPulseAt = Infinity;

export function pulseReadyIn(nowMs) {
  return Math.max(0, (readyAt - nowMs) / 1000);
}

/**
 * Fire a stellar pulse: an instant stardust burst plus a short "resonance"
 * production boost. The main active-play verb of the game.
 * @returns burst amount, or null if on cooldown.
 */
export function firePulse(nowMs, { auto = false } = {}) {
  if (nowMs < readyAt) return null;
  const m = getModifiers();
  readyAt = nowMs + m.pulseCooldown * 1000;

  const calm = getRates(0); // un-boosted rates so resonance can't compound bursts
  const burst = Math.max(m.pulseBurstSeconds * calm.stardust, 1);
  addStardust(burst);

  boosts.resonanceMult = m.pulseBoostMult;
  boosts.resonanceUntil = nowMs + m.pulseBoostDuration * 1000;

  state.totals.pulses += 1;
  events.emit('pulse', { burst, auto, nowMs });
  return burst;
}

/** Called every logic tick; drives the Auto-Pulse research effect. */
export function tickPulse(nowMs) {
  const interval = getModifiers().autoPulseInterval;
  if (!interval) return;
  if (autoPulseAt === Infinity) autoPulseAt = nowMs + interval * 1000;
  if (nowMs >= autoPulseAt) {
    autoPulseAt = nowMs + interval * 1000;
    firePulse(nowMs, { auto: true });
  }
}

export function resetPulse() {
  readyAt = 0;
  autoPulseAt = Infinity;
  boosts.resonanceUntil = 0;
}
