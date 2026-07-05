import { UPGRADES, RESEARCH, STARLIGHT_UPGRADES } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { pay, invalidateModifiers } from './production.js';

// --- Run upgrades ---------------------------------------------------------

export function upgradeAvailable(u) {
  if (state.upgrades.includes(u.id)) return false;
  const req = u.requires || {};
  if (req.collector && (state.collectors[req.collector] || 0) < req.count) return false;
  if (req.totalStardust && state.totals.stardustEarned < req.totalStardust) return false;
  return true;
}

export function availableUpgrades() {
  return UPGRADES.filter(upgradeAvailable);
}

export function buyUpgrade(id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || !upgradeAvailable(u)) return false;
  if (!pay(u.cost)) return false;
  state.upgrades.push(id);
  invalidateModifiers();
  events.emit('upgradeBought', u);
  return true;
}

// --- Research -------------------------------------------------------------

export function researchAvailable(r) {
  if (state.research.includes(r.id)) return false;
  return (r.requires || []).every((dep) => state.research.includes(dep));
}

export function buyResearch(id) {
  const r = RESEARCH.find((x) => x.id === id);
  if (!r || !researchAvailable(r)) return false;
  if (!pay({ plasma: r.cost })) return false;
  state.research.push(id);
  invalidateModifiers();
  events.emit('researchBought', r);
  return true;
}

// --- Starlight (permanent) upgrades ---------------------------------------

export function starlightCost(su) {
  const level = state.starlightUpgrades[su.id] || 0;
  return su.costBase + su.costGrowth * level;
}

export function buyStarlightUpgrade(id) {
  const su = STARLIGHT_UPGRADES.find((x) => x.id === id);
  if (!su) return false;
  const level = state.starlightUpgrades[su.id] || 0;
  if (level >= su.maxLevel) return false;
  if (!pay({ starlight: starlightCost(su) })) return false;
  state.starlightUpgrades[su.id] = level + 1;
  invalidateModifiers();
  events.emit('starlightUpgradeBought', su);
  return true;
}
