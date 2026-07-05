import { CONFIG, COMET_MILESTONES } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { getModifiers, getRates, addStardust, addPlasma, invalidateModifiers } from './production.js';

// Comets live in a normalized 0..1 coordinate space; the renderer scales them.
export const activeComets = [];

let nextSpawnIn = randomInterval();

function randomInterval() {
  const { minInterval, maxInterval } = CONFIG.comets;
  return minInterval + Math.random() * (maxInterval - minInterval);
}

function spawnComet() {
  // Enter from a random edge point, exit through the opposite side.
  const fromLeft = Math.random() < 0.5;
  const y0 = 0.1 + Math.random() * 0.5;
  const y1 = 0.3 + Math.random() * 0.6;
  const comet = {
    id: Math.random().toString(36).slice(2),
    x: fromLeft ? -0.05 : 1.05,
    y: y0,
    vx: (fromLeft ? 1.1 : -1.1) / CONFIG.comets.lifetime,
    vy: (y1 - y0) / CONFIG.comets.lifetime,
    age: 0,
    caught: false,
  };
  activeComets.push(comet);
  events.emit('cometSpawned', comet);
}

export function tickComets(dt) {
  if (!state.unlocked.includes('comets')) return;

  nextSpawnIn -= dt;
  if (nextSpawnIn <= 0) {
    spawnComet();
    nextSpawnIn = randomInterval() * getModifiers().cometIntervalMult;
  }

  for (let i = activeComets.length - 1; i >= 0; i--) {
    const c = activeComets[i];
    c.age += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (c.age > CONFIG.comets.lifetime + 2 || c.x < -0.1 || c.x > 1.1) {
      activeComets.splice(i, 1);
      if (!c.caught) events.emit('cometEscaped', c);
    }
  }
}

/**
 * Attempt to catch a comet near the given normalized point.
 * @returns reward info or null.
 */
export function tryCatchComet(nx, ny, radius = 0.045) {
  for (let i = 0; i < activeComets.length; i++) {
    const c = activeComets[i];
    const dx = c.x - nx;
    const dy = c.y - ny;
    if (dx * dx + dy * dy <= radius * radius) {
      activeComets.splice(i, 1);
      return grantCometReward(c);
    }
  }
  return null;
}

function grantCometReward(comet) {
  comet.caught = true;
  const m = getModifiers();
  const calm = getRates(0);
  const stardust = Math.max(
    calm.stardust * CONFIG.comets.rewardSeconds * m.cometRewardMult,
    CONFIG.comets.rewardFlat,
  );
  const plasma = calm.plasma * CONFIG.comets.rewardSeconds * m.cometRewardMult * 0.5;
  addStardust(stardust);
  if (plasma > 0) addPlasma(plasma);

  const before = state.totals.cometsCaught;
  state.totals.cometsCaught += 1;
  const milestone = COMET_MILESTONES.find((ms) => before < ms.count && state.totals.cometsCaught >= ms.count);
  if (milestone) {
    invalidateModifiers();
    events.emit('cometMilestone', milestone);
  }
  const reward = { stardust, plasma, milestone, comet };
  events.emit('cometCaught', reward);
  return reward;
}

export function resetComets() {
  activeComets.length = 0;
  nextSpawnIn = randomInterval();
}
