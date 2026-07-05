import { CONFIG } from '../data/gameData.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { getModifiers } from './production.js';

// A memory-trace minigame: the constellation flashes its stars in order, then
// the player must click them back in that order before the sky fades.
// Success earns Starlight, the permanent meta-currency.

export const constellation = {
  phase: 'idle', // idle | showing | tracing
  nodes: [], // { x, y } normalized coords
  order: [], // indices into nodes, the sequence to repeat
  progress: 0, // how many of `order` correctly clicked
  showIndex: 0, // which node is currently being flashed
  showTimer: 0,
  deadline: 0, // ms timestamp for tracing phase
  cooldownUntil: 0, // ms timestamp
  reward: 1,
  mistakes: 0,
};

const SHOW_STEP = 0.7; // seconds per flash

export function isUnlocked() {
  return state.unlocked.includes('constellations');
}

export function cooldownRemaining(nowMs) {
  return Math.max(0, (constellation.cooldownUntil - nowMs) / 1000);
}

export function canStart(nowMs) {
  return isUnlocked() && constellation.phase === 'idle' && nowMs >= constellation.cooldownUntil;
}

function nodeCount() {
  const { minNodes, maxNodes } = CONFIG.constellations;
  return Math.min(minNodes + Math.floor(state.totals.constellationsSolved / 2), maxNodes);
}

function generateNodes(count) {
  const nodes = [];
  let guard = 0;
  while (nodes.length < count && guard++ < 500) {
    const x = 0.12 + Math.random() * 0.76;
    const y = 0.1 + Math.random() * 0.72;
    // Keep clear of the star at the center and of other nodes.
    const dcx = x - 0.5;
    const dcy = y - 0.5;
    if (dcx * dcx + dcy * dcy < 0.05) continue;
    if (nodes.some((n) => (n.x - x) ** 2 + (n.y - y) ** 2 < 0.02)) continue;
    nodes.push({ x, y });
  }
  return nodes;
}

export function startConstellation(nowMs) {
  if (!canStart(nowMs)) return false;
  const count = nodeCount();
  constellation.nodes = generateNodes(count);
  constellation.order = constellation.nodes.map((_, i) => i).sort(() => Math.random() - 0.5);
  constellation.progress = 0;
  constellation.showIndex = 0;
  constellation.showTimer = SHOW_STEP;
  constellation.phase = 'showing';
  constellation.mistakes = 0;
  constellation.reward = 1 + Math.floor(Math.max(0, count - CONFIG.constellations.minNodes) / 2);
  events.emit('constellationStarted', constellation);
  return true;
}

export function tickConstellation(dt, nowMs) {
  if (constellation.phase === 'showing') {
    constellation.showTimer -= dt;
    if (constellation.showTimer <= 0) {
      constellation.showIndex += 1;
      constellation.showTimer = SHOW_STEP;
      if (constellation.showIndex >= constellation.order.length) {
        constellation.phase = 'tracing';
        const time = CONFIG.constellations.baseTime + getModifiers().constellationBonusTime;
        constellation.deadline = nowMs + time * 1000;
        events.emit('constellationTracing', constellation);
      }
    }
  } else if (constellation.phase === 'tracing') {
    if (nowMs > constellation.deadline) fail('The stars faded before you finished.');
  }
}

/** Handle a click during the tracing phase. Returns 'hit' | 'miss' | null. */
export function clickConstellation(nx, ny, radius = 0.05) {
  if (constellation.phase !== 'tracing') return null;
  let nearest = -1;
  let best = radius * radius;
  constellation.nodes.forEach((n, i) => {
    const d = (n.x - nx) ** 2 + (n.y - ny) ** 2;
    if (d < best) {
      best = d;
      nearest = i;
    }
  });
  if (nearest === -1) return null;

  const expected = constellation.order[constellation.progress];
  if (nearest === expected) {
    constellation.progress += 1;
    events.emit('constellationProgress', constellation);
    if (constellation.progress >= constellation.order.length) succeed();
    return 'hit';
  }
  // A wrong star scrambles your tracing; two mistakes and the pattern is lost.
  constellation.mistakes += 1;
  constellation.progress = 0;
  if (constellation.mistakes >= 2) {
    fail('The pattern slipped away.');
  } else {
    events.emit('constellationMistake', constellation);
  }
  return 'miss';
}

function succeed() {
  const reward = constellation.reward;
  state.resources.starlight += reward;
  state.totals.constellationsSolved += 1;
  endAttempt();
  events.emit('constellationSolved', { reward });
}

function fail(reason) {
  endAttempt();
  events.emit('constellationFailed', { reason });
}

function endAttempt() {
  constellation.phase = 'idle';
  constellation.cooldownUntil = performance.now() + CONFIG.constellations.cooldown * 1000;
}

export function resetConstellation() {
  constellation.phase = 'idle';
  constellation.nodes = [];
  constellation.cooldownUntil = 0;
}
