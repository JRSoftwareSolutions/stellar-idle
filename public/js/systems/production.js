import { COLLECTORS, UPGRADES, RESEARCH, STARLIGHT_UPGRADES, COMET_MILESTONES, CONFIG } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';

const collectorById = Object.fromEntries(COLLECTORS.map((c) => [c.id, c]));
const upgradeById = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
const researchById = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));

// Transient (unsaved) boost state, e.g. pulse resonance.
export const boosts = {
  resonanceUntil: 0, // performance.now()-style ms timestamp; managed by pulse.js
  resonanceMult: 1, // multiplier while resonating (e.g. 2 for +100%)
};

function purchasedEffects() {
  const effs = [];
  for (const id of state.upgrades) {
    const u = upgradeById[id];
    if (u) effs.push(u.effect);
  }
  for (const id of state.research) {
    const r = researchById[id];
    if (r) effs.push(r.effect);
  }
  return effs;
}

/** Sum of all permanent + run effects, recomputed on demand and cached. */
let cache = null;
export function invalidateModifiers() {
  cache = null;
}

export function getModifiers() {
  if (cache) return cache;
  const m = {
    collectorMult: {}, // id -> multiplier
    globalStardust: 1,
    globalPlasma: 1,
    globalAll: 1,
    synergyPerMoon: 0.02,
    pulseBurstSeconds: CONFIG.pulse.burstSeconds,
    pulseBoostMult: CONFIG.pulse.boostMult,
    pulseBoostDuration: CONFIG.pulse.boostDuration,
    pulseCooldown: CONFIG.pulse.cooldown,
    cometIntervalMult: 1,
    cometRewardMult: 1,
    constellationBonusTime: 0,
    offlineCap: CONFIG.offline.capSeconds,
    offlineEff: CONFIG.offline.efficiency,
    autoPulseInterval: 0, // 0 = disabled
  };

  for (const eff of purchasedEffects()) {
    applyEffect(m, eff);
  }
  // Comet milestones (permanent)
  for (const ms of COMET_MILESTONES) {
    if (state.totals.cometsCaught >= ms.count) applyEffect(m, ms.effect);
  }
  // Starlight upgrades (permanent, levelled)
  for (const su of STARLIGHT_UPGRADES) {
    const level = state.starlightUpgrades[su.id] || 0;
    if (level <= 0) continue;
    const e = su.effect;
    if (e.type === 'globalAll') m.globalAll *= 1 + e.perLevel * level;
    else if (e.type === 'pulseCooldown') m.pulseCooldown += e.perLevel * level;
    else if (e.type === 'offlineEff') m.offlineEff += e.perLevel * level;
    else if (e.type === 'cometReward') m.cometRewardMult *= 1 + e.perLevel * level;
  }
  // Nova cores (permanent)
  m.globalAll *= 1 + state.resources.novaCores * CONFIG.prestige.corePower;

  m.pulseCooldown = Math.max(0.4, m.pulseCooldown);
  m.offlineEff = Math.min(1, m.offlineEff);
  cache = m;
  return m;
}

function applyEffect(m, eff) {
  switch (eff.type) {
    case 'collectorMult':
      m.collectorMult[eff.target] = (m.collectorMult[eff.target] || 1) * eff.value;
      break;
    case 'globalStardust': m.globalStardust *= eff.value; break;
    case 'globalPlasma': m.globalPlasma *= eff.value; break;
    case 'globalAll': m.globalAll *= eff.value; break;
    case 'synergyBonus': m.synergyPerMoon += eff.value; break;
    case 'pulseBurst': m.pulseBurstSeconds = eff.value; break;
    case 'pulseBoost': m.pulseBoostMult = eff.value; break;
    case 'pulseDuration': m.pulseBoostDuration = eff.value; break;
    case 'pulseCooldown': m.pulseCooldown += eff.value; break;
    case 'cometRate': m.cometIntervalMult *= eff.value; break;
    case 'cometReward': m.cometRewardMult *= eff.value; break;
    case 'constellationTime': m.constellationBonusTime += eff.value; break;
    case 'offlineCap': m.offlineCap = eff.value; break;
    case 'offlineEff': m.offlineEff = Math.max(m.offlineEff, eff.value); break;
    case 'autoPulse': m.autoPulseInterval = eff.value; break;
    case 'unlock': break; // handled by unlocks.js
    default: break;
  }
}

/** Whether pulse resonance is currently active. */
export function isResonating(nowMs) {
  return nowMs < boosts.resonanceUntil;
}

/**
 * Production per second for each resource.
 * @param {number} nowMs current time (ms) for transient boosts; pass 0 to
 *   compute "calm" rates (used for offline progress).
 */
export function getRates(nowMs = 0) {
  const m = getModifiers();
  const moons = state.collectors.crystalMoon || 0;
  const synergy = 1 + moons * m.synergyPerMoon;
  const resonance = nowMs && isResonating(nowMs) ? 1 + boosts.resonanceMult : 1;

  let stardust = 0;
  let plasma = 0;
  for (const c of COLLECTORS) {
    const count = state.collectors[c.id] || 0;
    if (count <= 0 || c.baseRate <= 0) continue;
    const mult = (m.collectorMult[c.id] || 1) * m.globalAll;
    if (c.resource === 'stardust') {
      stardust += c.baseRate * count * mult * m.globalStardust * synergy;
    } else if (c.resource === 'plasma') {
      plasma += c.baseRate * count * mult * m.globalPlasma;
    }
  }
  return {
    stardust: stardust * resonance,
    plasma: plasma * resonance,
  };
}

export function addStardust(amount) {
  if (!(amount > 0)) return;
  state.resources.stardust += amount;
  state.totals.stardustEarned += amount;
  state.totals.stardustEarnedRun += amount;
}

export function addPlasma(amount) {
  if (!(amount > 0)) return;
  state.resources.plasma += amount;
  state.totals.plasmaEarned += amount;
}

/** Advance the economy by dt seconds. */
export function tick(dt, nowMs) {
  const rates = getRates(nowMs);
  addStardust(rates.stardust * dt);
  addPlasma(rates.plasma * dt);
}

/** True if the player can pay the cost object, e.g. { stardust: 100 }. */
export function canAfford(cost) {
  return Object.entries(cost).every(([res, amt]) => (state.resources[res] || 0) >= amt);
}

export function pay(cost) {
  if (!canAfford(cost)) return false;
  for (const [res, amt] of Object.entries(cost)) state.resources[res] -= amt;
  events.emit('resourcesChanged');
  return true;
}

export { collectorById, upgradeById, researchById };
