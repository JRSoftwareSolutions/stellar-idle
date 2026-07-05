import { COLLECTORS } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { canAfford, pay, invalidateModifiers, collectorById } from './production.js';

export function getCost(collectorId, amount = 1) {
  const def = collectorById[collectorId];
  const owned = state.collectors[collectorId] || 0;
  let total = 0;
  for (let i = 0; i < amount; i++) {
    total += def.baseCost * Math.pow(def.costGrowth, owned + i);
  }
  return Math.ceil(total);
}

export function maxAffordable(collectorId) {
  const def = collectorById[collectorId];
  const owned = state.collectors[collectorId] || 0;
  const budget = state.resources.stardust;
  // Geometric series inversion, then verify.
  const g = def.costGrowth;
  const first = def.baseCost * Math.pow(g, owned);
  if (budget < first) return 0;
  let n = Math.floor(Math.log((budget * (g - 1)) / first + 1) / Math.log(g));
  while (n > 0 && getCost(collectorId, n) > budget) n--;
  while (getCost(collectorId, n + 1) <= budget) n++;
  return n;
}

export function buyCollector(collectorId, amount = 1) {
  if (amount <= 0) return false;
  const cost = getCost(collectorId, amount);
  if (!pay({ stardust: cost })) return false;
  state.collectors[collectorId] = (state.collectors[collectorId] || 0) + amount;
  invalidateModifiers();
  events.emit('collectorBought', { id: collectorId, amount });
  return true;
}

/** Collectors visible in the shop: everything owned, plus unowned ones once
 *  the player has earned a quarter of their base cost. Keeps the list from
 *  overwhelming a new player. */
export function visibleCollectors() {
  return COLLECTORS.filter(
    (c) => (state.collectors[c.id] || 0) > 0 || state.totals.stardustEarned >= c.baseCost * 0.25,
  );
}

export { canAfford };
