import { el, clear } from './dom.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { getRates } from '../systems/production.js';
import { formatNumber, formatRate } from '../core/format.js';
import { isUnlocked } from '../systems/unlocks.js';

const PILLS = [
  { id: 'stardust', name: 'Stardust', show: () => true, rate: (r) => r.stardust },
  { id: 'plasma', name: 'Plasma', show: () => isUnlocked('research') || state.resources.plasma > 0, rate: (r) => r.plasma },
  { id: 'starlight', name: 'Starlight', show: () => isUnlocked('constellations') || state.resources.starlight > 0 },
  { id: 'novaCores', name: 'Nova Cores', show: () => isUnlocked('prestige') || state.resources.novaCores > 0 },
];

const nodes = {};

export function initHud() {
  events.on('stateLoaded', resetHud);
  updateHud(performance.now());
}

export function updateHud(nowMs) {
  const container = document.getElementById('hud-resources');
  const rates = getRates(nowMs);
  for (const pill of PILLS) {
    const visible = pill.show();
    let node = nodes[pill.id];
    if (visible && !node) {
      node = el(
        'div',
        { class: `res-pill ${pill.id}` },
        el('span', { class: 'res-name', text: pill.name }),
        el('span', { class: 'res-value', text: '0' }),
        pill.rate ? el('span', { class: 'res-rate', text: '' }) : null,
      );
      nodes[pill.id] = node;
      container.append(node);
    }
    if (!node) continue;
    node.querySelector('.res-value').textContent = formatNumber(state.resources[pill.id]);
    if (pill.rate) node.querySelector('.res-rate').textContent = formatRate(pill.rate(rates));
  }
}

export function resetHud() {
  for (const key of Object.keys(nodes)) delete nodes[key];
  clear(document.getElementById('hud-resources'));
  initHud();
}
