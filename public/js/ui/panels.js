import { el, clear } from './dom.js';
import { state } from '../core/state.js';
import { events } from '../core/eventBus.js';
import { formatNumber, formatTime } from '../core/format.js';
import { COLLECTORS, RESEARCH, STARLIGHT_UPGRADES, COMET_MILESTONES, CONFIG } from '../data/gameData.js';
import { getModifiers, canAfford } from '../systems/production.js';
import { getCost, maxAffordable, buyCollector, visibleCollectors } from '../systems/collectors.js';
import { availableUpgrades, buyUpgrade, researchAvailable, buyResearch, starlightCost, buyStarlightUpgrade } from '../systems/upgrades.js';
import { constellation, canStart, startConstellation, cooldownRemaining } from '../systems/constellations.js';
import { pendingCores, prestigeProgress, supernova } from '../systems/prestige.js';
import { isUnlocked } from '../systems/unlocks.js';
import { confirmModal } from './modals.js';
import { toast } from './toasts.js';
import { renderSettingsPanel } from './settings.js';

const PANELS = [
  { id: 'collectors', label: 'Collectors', unlock: 'collectors', render: renderCollectors },
  { id: 'upgrades', label: 'Upgrades', unlock: 'upgrades', render: renderUpgrades },
  { id: 'research', label: 'Research', unlock: 'research', render: renderResearch },
  { id: 'constellations', label: 'Starlight', unlock: 'constellations', render: renderConstellations },
  { id: 'prestige', label: 'Supernova', unlock: 'prestige', render: renderPrestige },
  { id: 'settings', label: 'Options', unlock: null, render: renderSettingsPanel },
];

let activePanel = 'settings';
let updaters = [];
let structureSignature = '';
const seenTabs = new Set(['settings']);

export function initPanels() {
  renderTabs();
  const firstAvailable = PANELS.find((p) => !p.unlock || isUnlocked(p.unlock));
  setActivePanel(firstAvailable ? firstAvailable.id : 'settings');

  const rerender = () => renderActivePanel();
  events.on('systemUnlocked', () => {
    renderTabs();
    renderActivePanel();
  });
  events.on('collectorBought', rerender);
  events.on('upgradeBought', rerender);
  events.on('researchBought', rerender);
  events.on('starlightUpgradeBought', rerender);
  events.on('constellationSolved', rerender);
  events.on('constellationFailed', rerender);
  events.on('constellationStarted', rerender);
  events.on('cometMilestone', rerender);
  events.on('supernova', () => {
    renderTabs();
    setActivePanel('collectors');
  });
  events.on('stateLoaded', () => {
    renderTabs();
    const first = PANELS.find((p) => !p.unlock || isUnlocked(p.unlock));
    setActivePanel(first ? first.id : 'settings');
  });
}

function renderTabs() {
  const nav = document.getElementById('tabs');
  clear(nav);
  for (const p of PANELS) {
    if (p.unlock && !isUnlocked(p.unlock)) continue;
    const btn = el('button', {
      class:
        'tab-btn' +
        (p.id === activePanel ? ' active' : '') +
        (!seenTabs.has(p.id) ? ' attention' : ''),
      text: p.label,
      onClick: () => setActivePanel(p.id),
    });
    nav.append(btn);
  }
}

export function setActivePanel(id) {
  activePanel = id;
  seenTabs.add(id);
  renderTabs();
  renderActivePanel();
}

function renderActivePanel() {
  const container = document.getElementById('panel-container');
  clear(container);
  updaters = [];
  const panel = PANELS.find((p) => p.id === activePanel);
  if (panel) panel.render(container, registerUpdater);
  structureSignature = computeSignature();
}

function registerUpdater(fn) {
  updaters.push(fn);
  fn();
}

/** Called ~5x/sec: refresh affordability, and rebuild if structure changed. */
export function updatePanels(nowMs) {
  const sig = computeSignature();
  if (sig !== structureSignature) {
    renderActivePanel();
    return;
  }
  for (const fn of updaters) fn(nowMs);
}

function computeSignature() {
  if (activePanel === 'collectors') return visibleCollectors().map((c) => c.id).join(',');
  if (activePanel === 'upgrades') return availableUpgrades().map((u) => u.id).join(',');
  return activePanel;
}

// ---------------------------------------------------------------------------
// Collectors
// ---------------------------------------------------------------------------

function renderCollectors(container, addUpdater) {
  container.append(
    el('div', {
      class: 'panel-desc',
      text: 'Orbital bodies produce while you idle. Click your star for pulses; catch comets for bursts.',
    }),
  );
  for (const c of visibleCollectors()) {
    const rateNote = el('span', { class: 'card-meta' });
    const owned = el('span', { class: 'owned-badge' });
    const buy1 = el('button', { class: 'buy', onClick: () => buyCollector(c.id, 1) });
    const buyMax = el('button', {
      class: 'buy',
      onClick: () => {
        const n = maxAffordable(c.id);
        if (n > 0) buyCollector(c.id, n);
      },
    });
    container.append(
      el(
        'div',
        { class: 'card' },
        el('div', { class: 'card-head' }, el('span', { class: 'card-title', text: c.name }), owned),
        el('div', { class: 'card-sub', text: c.desc }),
        el('div', { class: 'card-row' }, rateNote),
        el('div', { class: 'card-row' }, buy1, buyMax),
      ),
    );
    addUpdater(() => {
      const count = state.collectors[c.id] || 0;
      owned.textContent = `×${count}`;
      const cost1 = getCost(c.id, 1);
      buy1.textContent = `Buy 1 — ${formatNumber(cost1)} stardust`;
      buy1.disabled = state.resources.stardust < cost1;
      const n = maxAffordable(c.id);
      buyMax.textContent = n > 1 ? `Buy ${n} — ${formatNumber(getCost(c.id, n))}` : 'Buy max';
      buyMax.disabled = n < 1;

      const m = getModifiers();
      if (c.resource === 'synergy') {
        rateNote.textContent = `+${Math.round(m.synergyPerMoon * 100 * count)}% stardust from all bodies`;
      } else {
        const moons = state.collectors.crystalMoon || 0;
        const synergy = c.resource === 'stardust' ? 1 + moons * m.synergyPerMoon : 1;
        const resMult =
          c.resource === 'stardust' ? m.globalStardust : m.globalPlasma;
        const each = c.baseRate * (m.collectorMult[c.id] || 1) * m.globalAll * resMult * synergy;
        rateNote.textContent = `${formatNumber(each)} ${c.resource}/s each · ${formatNumber(each * count)}/s total`;
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Upgrades
// ---------------------------------------------------------------------------

function costLabel(cost) {
  return Object.entries(cost)
    .map(([res, amt]) => `${formatNumber(amt)} ${res}`)
    .join(' + ');
}

function renderUpgrades(container, addUpdater) {
  container.append(
    el('div', {
      class: 'panel-desc',
      text: `Permanent for this star's lifetime. Purchased: ${state.upgrades.length}. New upgrades appear as your system grows.`,
    }),
  );
  const list = availableUpgrades();
  if (list.length === 0) {
    container.append(el('div', { class: 'card-sub', text: 'Nothing available right now — grow your collectors to reveal more.' }));
    return;
  }
  for (const u of list) {
    const btn = el('button', {
      class: 'buy' + (u.cost.plasma ? ' plasma' : ''),
      text: `${costLabel(u.cost)}`,
      onClick: () => {
        if (buyUpgrade(u.id)) toast(`<b>${u.name}</b> purchased!`, 'good');
      },
    });
    container.append(
      el(
        'div',
        { class: 'card' },
        el('div', { class: 'card-head' }, el('span', { class: 'card-title', text: u.name })),
        el('div', { class: 'card-sub', text: u.desc }),
        el('div', { class: 'card-row' }, btn),
      ),
    );
    addUpdater(() => {
      btn.disabled = !canAfford(u.cost);
    });
  }
}

// ---------------------------------------------------------------------------
// Research
// ---------------------------------------------------------------------------

const BRANCH_NAMES = { production: 'Production', active: 'Active Play', idle: 'Idle & Offline' };

function renderResearch(container, addUpdater) {
  container.append(
    el('div', {
      class: 'panel-desc',
      text: 'Spend plasma across three branches, in any order you like. Research resets on Supernova.',
    }),
  );
  for (const [branch, label] of Object.entries(BRANCH_NAMES)) {
    container.append(el('div', { class: 'branch-label', text: label }));
    for (const r of RESEARCH.filter((x) => x.branch === branch)) {
      const purchased = state.research.includes(r.id);
      const available = researchAvailable(r);
      if (!purchased && !available) {
        // Locked: show a hint of what's ahead without full details.
        const prereqNames = r.requires
          .map((id) => RESEARCH.find((x) => x.id === id)?.name)
          .filter(Boolean)
          .join(', ');
        container.append(
          el(
            'div',
            { class: 'card', style: 'opacity:0.45' },
            el('div', { class: 'card-head' }, el('span', { class: 'card-title', text: r.name })),
            el('div', { class: 'card-sub', text: `Requires: ${prereqNames}` }),
          ),
        );
        continue;
      }
      if (purchased) {
        container.append(
          el(
            'div',
            { class: 'card' },
            el(
              'div',
              { class: 'card-head' },
              el('span', { class: 'card-title', text: r.name }),
              el('span', { class: 'owned-badge', text: 'Researched' }),
            ),
            el('div', { class: 'card-sub', text: r.desc }),
          ),
        );
        continue;
      }
      const btn = el('button', {
        class: 'buy plasma',
        text: `Research — ${formatNumber(r.cost)} plasma`,
        onClick: () => {
          if (buyResearch(r.id)) toast(`<b>${r.name}</b> researched!`, 'good');
        },
      });
      container.append(
        el(
          'div',
          { class: 'card' },
          el('div', { class: 'card-head' }, el('span', { class: 'card-title', text: r.name })),
          el('div', { class: 'card-sub', text: r.desc }),
          el('div', { class: 'card-row' }, btn),
        ),
      );
      addUpdater(() => {
        btn.disabled = state.resources.plasma < r.cost;
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Constellations / Starlight
// ---------------------------------------------------------------------------

function renderConstellations(container, addUpdater) {
  container.append(
    el('div', {
      class: 'panel-desc',
      text: 'Watch the constellation flash, then trace it back in order on the sky. Starlight and its upgrades are PERMANENT — they survive Supernovae.',
    }),
  );

  const startBtn = el('button', {
    class: 'buy starlight',
    onClick: () => {
      if (startConstellation(performance.now())) {
        toast('Watch the sky — memorize the pattern!', 'info');
      }
    },
  });
  container.append(
    el(
      'div',
      { class: 'card' },
      el(
        'div',
        { class: 'card-head' },
        el('span', { class: 'card-title', text: 'Trace a Constellation' }),
        el('span', { class: 'card-meta', text: `Solved: ${state.totals.constellationsSolved}` }),
      ),
      el('div', {
        class: 'card-sub',
        text: 'Stars flash in sequence, then you repeat it. One wrong star resets your trace; two lose the pattern.',
      }),
      el('div', { class: 'card-row' }, startBtn),
    ),
  );
  addUpdater((nowMs = performance.now()) => {
    if (constellation.phase !== 'idle') {
      startBtn.disabled = true;
      startBtn.textContent = 'Tracing in progress…';
    } else {
      const cd = cooldownRemaining(nowMs);
      startBtn.disabled = !canStart(nowMs);
      startBtn.textContent = cd > 0 ? `Stars align in ${formatTime(cd)}` : 'Begin tracing';
    }
  });

  container.append(el('div', { class: 'branch-label', text: 'Starlight Upgrades (permanent)' }));
  for (const su of STARLIGHT_UPGRADES) {
    const btn = el('button', {
      class: 'buy starlight',
      onClick: () => {
        if (buyStarlightUpgrade(su.id)) toast(`<b>${su.name}</b> empowered!`, 'good');
      },
    });
    const levelBadge = el('span', { class: 'owned-badge' });
    container.append(
      el(
        'div',
        { class: 'card' },
        el('div', { class: 'card-head' }, el('span', { class: 'card-title', text: su.name }), levelBadge),
        el('div', { class: 'card-sub', text: su.desc }),
        el('div', { class: 'card-row' }, btn),
      ),
    );
    addUpdater(() => {
      const level = state.starlightUpgrades[su.id] || 0;
      levelBadge.textContent = `Lv ${level}/${su.maxLevel}`;
      if (level >= su.maxLevel) {
        btn.disabled = true;
        btn.textContent = 'Max level';
      } else {
        const cost = starlightCost(su);
        btn.disabled = state.resources.starlight < cost;
        btn.textContent = `Empower — ${cost} starlight`;
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Prestige
// ---------------------------------------------------------------------------

function renderPrestige(container, addUpdater) {
  container.append(
    el('div', {
      class: 'panel-desc',
      text: 'Collapse your star into a Supernova. Collectors, upgrades, research and run resources reset. Nova Cores, Starlight, comet milestones and lifetime stats remain.',
    }),
  );

  const stats = el('div', { class: 'stat-grid' });
  const statCores = statCard(stats, 'Nova Cores');
  const statBonus = statCard(stats, 'Core Bonus');
  const statPending = statCard(stats, 'Cores on Collapse');
  const statNovae = statCard(stats, 'Supernovae');
  container.append(stats);

  const barFill = el('div');
  const barLabel = el('div', { class: 'card-sub' });
  container.append(
    el(
      'div',
      { class: 'card' },
      el('div', { class: 'card-title', text: 'Stellar Instability' }),
      el('div', { class: 'progress-bar' }, barFill),
      barLabel,
    ),
  );

  const btn = el('button', {
    class: 'buy danger',
    onClick: () => {
      const cores = pendingCores();
      if (cores <= 0) return;
      confirmModal(
        'Trigger Supernova?',
        `<p>Your star collapses, granting <b>${formatNumber(cores)} Nova Core${cores === 1 ? '' : 's'}</b> (+${Math.round(
          cores * CONFIG.prestige.corePower * 100,
        )}% all production, permanent).</p><p>Collectors, upgrades, research, stardust and plasma reset.</p>`,
        () => {
          supernova();
          toast('The star is reborn from its own ashes.', 'good', 7000);
        },
        'Supernova',
      );
    },
  });
  container.append(el('div', { class: 'card-row' }, btn));

  addUpdater(() => {
    const cores = pendingCores();
    const progress = prestigeProgress();
    statCores.textContent = formatNumber(state.resources.novaCores);
    statBonus.textContent = `+${Math.round(state.resources.novaCores * CONFIG.prestige.corePower * 100)}%`;
    statPending.textContent = formatNumber(cores);
    statNovae.textContent = formatNumber(state.totals.supernovae);
    barFill.style.width = `${(progress * 100).toFixed(1)}%`;
    barLabel.textContent =
      progress >= 1
        ? 'Critical mass reached. The star is ready to collapse.'
        : `${formatNumber(state.totals.stardustEarnedRun)} / ${formatNumber(CONFIG.prestige.threshold)} stardust forged this run`;
    btn.disabled = cores <= 0;
    btn.textContent = cores > 0 ? `Supernova — gain ${formatNumber(cores)} cores` : 'Not yet unstable enough';
  });

  container.append(el('div', { class: 'branch-label', text: 'Comet Milestones (permanent)' }));
  for (const ms of COMET_MILESTONES) {
    const reached = state.totals.cometsCaught >= ms.count;
    container.append(
      el(
        'div',
        { class: 'card', style: reached ? '' : 'opacity:0.5' },
        el(
          'div',
          { class: 'card-head' },
          el('span', { class: 'card-title', text: ms.name }),
          el('span', {
            class: reached ? 'owned-badge' : 'card-meta',
            text: reached ? 'Earned' : `${state.totals.cometsCaught}/${ms.count} comets`,
          }),
        ),
        el('div', { class: 'card-sub', text: ms.desc }),
      ),
    );
  }
}

function statCard(grid, label) {
  const value = el('div', { class: 'stat-value', text: '0' });
  grid.append(el('div', { class: 'card' }, el('div', { class: 'stat-label', text: label }), value));
  return value;
}
