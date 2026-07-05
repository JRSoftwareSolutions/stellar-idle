import { COLLECTORS } from '../data/gameData.js';

export const SAVE_VERSION = 1;

export function createDefaultState() {
  const collectors = {};
  for (const c of COLLECTORS) collectors[c.id] = 0;
  return {
    version: SAVE_VERSION,
    resources: {
      stardust: 0,
      plasma: 0,
      starlight: 0,
      novaCores: 0,
    },
    totals: {
      stardustEarned: 0, // lifetime, never resets
      stardustEarnedRun: 0, // resets on supernova
      plasmaEarned: 0,
      cometsCaught: 0,
      pulses: 0,
      constellationsSolved: 0,
      supernovae: 0,
    },
    collectors, // id -> count owned
    upgrades: [], // purchased upgrade ids
    research: [], // purchased research ids
    starlightUpgrades: {}, // id -> level
    unlocked: [], // system ids whose intro has fired
    seenIntro: false,
    lastSeen: Date.now(),
    createdAt: Date.now(),
  };
}

// The single mutable game state. Systems read and write through this object;
// loading a save swaps its contents in place so references stay valid.
export const state = createDefaultState();

export function replaceState(next) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, next);
}

/** Merge a (possibly older/partial) save into a fresh default state. */
export function hydrateState(raw) {
  const fresh = createDefaultState();
  if (!raw || typeof raw !== 'object') return fresh;
  const out = fresh;
  if (raw.resources) {
    for (const k of Object.keys(out.resources)) {
      if (Number.isFinite(raw.resources[k])) out.resources[k] = Math.max(0, raw.resources[k]);
    }
  }
  if (raw.totals) {
    for (const k of Object.keys(out.totals)) {
      if (Number.isFinite(raw.totals[k])) out.totals[k] = Math.max(0, raw.totals[k]);
    }
  }
  if (raw.collectors) {
    for (const k of Object.keys(out.collectors)) {
      if (Number.isFinite(raw.collectors[k])) out.collectors[k] = Math.max(0, Math.floor(raw.collectors[k]));
    }
  }
  if (Array.isArray(raw.upgrades)) out.upgrades = raw.upgrades.filter((x) => typeof x === 'string');
  if (Array.isArray(raw.research)) out.research = raw.research.filter((x) => typeof x === 'string');
  if (raw.starlightUpgrades && typeof raw.starlightUpgrades === 'object') {
    for (const [k, v] of Object.entries(raw.starlightUpgrades)) {
      if (Number.isFinite(v) && v > 0) out.starlightUpgrades[k] = Math.floor(v);
    }
  }
  if (Array.isArray(raw.unlocked)) out.unlocked = raw.unlocked.filter((x) => typeof x === 'string');
  out.seenIntro = Boolean(raw.seenIntro);
  if (Number.isFinite(raw.lastSeen)) out.lastSeen = raw.lastSeen;
  if (Number.isFinite(raw.createdAt)) out.createdAt = raw.createdAt;
  out.version = SAVE_VERSION;
  return out;
}
