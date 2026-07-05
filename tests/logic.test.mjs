// Headless test suite for the game logic (systems are DOM-free by design).
import { state, createDefaultState, hydrateState } from '../public/js/core/state.js';
import { loadIntoState, exportSave, importSave } from '../public/js/core/saveManager.js';
import {
  getRates, getModifiers, tick, addStardust, invalidateModifiers,
} from '../public/js/systems/production.js';
import { getCost, maxAffordable, buyCollector, visibleCollectors } from '../public/js/systems/collectors.js';
import { buyUpgrade, buyResearch, buyStarlightUpgrade } from '../public/js/systems/upgrades.js';
import { firePulse, resetPulse, pulseReadyIn } from '../public/js/systems/pulse.js';
import { tickComets, activeComets, tryCatchComet, resetComets } from '../public/js/systems/comets.js';
import {
  constellation, startConstellation, tickConstellation, clickConstellation, resetConstellation,
} from '../public/js/systems/constellations.js';
import { pendingCores, supernova } from '../public/js/systems/prestige.js';
import { checkUnlocks, checkAllUnlocksSilently, isUnlocked } from '../public/js/systems/unlocks.js';
import { applyOfflineProgress } from '../public/js/systems/offline.js';
import { formatNumber } from '../public/js/core/format.js';
import { CONFIG } from '../public/js/data/gameData.js';

let passed = 0;
let failed = 0;

function check(name, condition) {
  if (condition) {
    passed++;
  } else {
    failed++;
    console.error(`  FAIL: ${name}`);
  }
}

function approx(a, b, tolerance = 0.01) {
  return Math.abs(a - b) <= tolerance * Math.max(Math.abs(a), Math.abs(b), 1);
}

function freshState() {
  loadIntoState(createDefaultState());
  resetPulse();
  resetComets();
  resetConstellation();
}

// ---------------------------------------------------------------------------
console.log('formatNumber');
check('small ints', formatNumber(999) === '999');
check('thousands', formatNumber(1500) === '1.5K');
check('millions', formatNumber(2_340_000) === '2.34M');
check('zero', formatNumber(0) === '0');

// ---------------------------------------------------------------------------
console.log('fresh state & pulse');
freshState();
check('starts with 0 stardust', state.resources.stardust === 0);
check('no production initially', getRates(0).stardust === 0);

const burst = firePulse(1000);
check('first pulse gives flat burst', burst === 1 && state.resources.stardust === 1);
check('pulse on cooldown', firePulse(1100) === null);
check('cooldown reported', pulseReadyIn(1100) > 0);
check('pulse ready after cooldown', firePulse(1000 + CONFIG.pulse.cooldown * 1000 + 1) !== null);
check('pulses counted', state.totals.pulses === 2);

// ---------------------------------------------------------------------------
console.log('collectors & production');
freshState();
addStardust(1000);
check('dust swirl base cost', getCost('dustSwirl', 1) === 15);
check('buy dust swirl', buyCollector('dustSwirl', 1) === true);
check('count updated', state.collectors.dustSwirl === 1);
check('cost increases', getCost('dustSwirl', 1) === Math.ceil(15 * 1.15));
check('production now positive', getRates(0).stardust === 0.5);

const before = state.resources.stardust;
tick(10, 0);
check('tick adds production', approx(state.resources.stardust - before, 5));

const budgetLeft = state.resources.stardust;
const n = maxAffordable('dustSwirl');
check('maxAffordable within budget', getCost('dustSwirl', n) <= budgetLeft);
check('maxAffordable is maximal', getCost('dustSwirl', n + 1) > budgetLeft);
check('buy max succeeds', buyCollector('dustSwirl', n) === true);
check('cannot buy beyond budget', buyCollector('dustSwirl', 500) === false);

check('visible collectors gated', visibleCollectors().length < 8);

// ---------------------------------------------------------------------------
console.log('upgrades');
freshState();
addStardust(10_000);
buyCollector('dustSwirl', 5);
const rateBefore = getRates(0).stardust;
check('upgrade needs requirements met', buyUpgrade('gravityWells') === false); // needs 20 swirls
check('buy dustMagnets', buyUpgrade('dustMagnets') === true);
check('cannot rebuy', buyUpgrade('dustMagnets') === false);
check('upgrade doubles rate', approx(getRates(0).stardust, rateBefore * 2));

// ---------------------------------------------------------------------------
console.log('research & unlock chain');
freshState();
state.resources.plasma = 1000;
check('deep research blocked by prereq', buyResearch('stellarWinds2') === false);
check('buy stellarWinds1', buyResearch('stellarWinds1') === true);
check('now stellarWinds2 available', buyResearch('stellarWinds2') === true);
check('plasma deducted', state.resources.plasma === 1000 - 10 - 80);
check('constellations locked initially', !isUnlocked('constellations'));
checkAllUnlocksSilently();
check('constellations stay locked without Star Charts', !isUnlocked('constellations'));
buyResearch('starCharts');
checkAllUnlocksSilently();
check('constellations unlocked by Star Charts research', isUnlocked('constellations'));

// one-at-a-time introduction
freshState();
state.totals.stardustEarned = 1e6;
const first = checkUnlocks();
const second = checkUnlocks();
check('unlocks fire one at a time', first?.id === 'collectors' && second?.id === 'upgrades');

// ---------------------------------------------------------------------------
console.log('comets');
freshState();
state.totals.stardustEarned = 10_000;
checkAllUnlocksSilently();
check('comets unlocked', isUnlocked('comets'));
for (let i = 0; i < 2000 && activeComets.length === 0; i++) tickComets(0.1);
check('a comet eventually spawns', activeComets.length > 0);
const comet = activeComets[0];
const missed = tryCatchComet(comet.x + 0.5, comet.y + 0.3);
check('far click misses', missed === null);
const reward = tryCatchComet(comet.x, comet.y);
check('catching grants stardust', reward !== null && state.resources.stardust >= CONFIG.comets.rewardFlat);
check('catch counted', state.totals.cometsCaught === 1);

state.totals.cometsCaught = 4;
invalidateModifiers();
const multBefore = getModifiers().globalAll;
// simulate one more catch reaching the 5-comet milestone
for (let i = 0; i < 5000 && activeComets.length === 0; i++) tickComets(0.1);
const c2 = activeComets[0];
tryCatchComet(c2.x, c2.y);
check('milestone applied at 5 comets', getModifiers().globalAll > multBefore);

// ---------------------------------------------------------------------------
console.log('constellations');
freshState();
state.unlocked.push('constellations');
check('can start when unlocked', startConstellation(0) === true);
check('phase is showing', constellation.phase === 'showing');
// run through the flash phase
for (let i = 0; i < 200 && constellation.phase === 'showing'; i++) tickConstellation(0.1, i * 100);
check('phase becomes tracing', constellation.phase === 'tracing');
// click every node in the memorized order
for (const idx of [...constellation.order]) {
  const node = constellation.nodes[idx];
  clickConstellation(node.x, node.y);
}
check('constellation solved', state.totals.constellationsSolved === 1);
check('starlight granted', state.resources.starlight >= 1);
check('cooldown active', startConstellation(performance.now()) === false);

// wrong-order failure path
resetConstellation();
startConstellation(0);
for (let i = 0; i < 200 && constellation.phase === 'showing'; i++) tickConstellation(0.1, i * 100);
const wrongIdx = constellation.order[constellation.order.length - 1];
const wrongNode = constellation.nodes[wrongIdx];
clickConstellation(wrongNode.x, wrongNode.y);
check('first mistake resets progress but keeps going', constellation.phase === 'tracing' && constellation.progress === 0);
clickConstellation(wrongNode.x, wrongNode.y);
check('second mistake fails the attempt', constellation.phase === 'idle');

// starlight shop
freshState();
state.resources.starlight = 10;
const baseAll = getModifiers().globalAll;
check('buy starlight upgrade', buyStarlightUpgrade('radiance') === true);
check('radiance boosts production', approx(getModifiers().globalAll, baseAll * 1.1));

// ---------------------------------------------------------------------------
console.log('prestige');
freshState();
addStardust(4e9);
state.resources.starlight = 3;
state.totals.cometsCaught = 25;
state.collectors.dustSwirl = 50;
state.upgrades.push('dustMagnets');
invalidateModifiers();
check('pending cores from 4e9', pendingCores() === 2);
check('supernova succeeds', supernova() === true);
check('cores granted', state.resources.novaCores === 2);
check('collectors reset', state.collectors.dustSwirl === 0);
check('upgrades reset', state.upgrades.length === 0);
check('stardust reset', state.resources.stardust === 0);
check('run counter reset', state.totals.stardustEarnedRun === 0);
check('starlight persists', state.resources.starlight === 3);
check('comet milestones persist', state.totals.cometsCaught === 25);
// 25 comets → comet5 (×1.05) and comet20 (×1.1) milestones persist; 2 cores → ×1.4
check('cores boost production', approx(getModifiers().globalAll, (1 + 2 * CONFIG.prestige.corePower) * 1.05 * 1.1));
check('cannot double-prestige', supernova() === false);

// ---------------------------------------------------------------------------
console.log('offline progress');
freshState();
state.collectors.dustSwirl = 10; // 5/s
invalidateModifiers();
state.lastSeen = Date.now() - 3600 * 1000; // 1 hour ago
const away = applyOfflineProgress();
check('offline summary returned', away !== null);
check('offline gains at 50% for 1h', approx(away.stardust, 5 * 3600 * 0.5));
state.lastSeen = Date.now() - 100 * 3600 * 1000; // 100 hours
const away2 = applyOfflineProgress();
check('offline capped at 8h', approx(away2.seconds, CONFIG.offline.capSeconds));

// ---------------------------------------------------------------------------
console.log('save / load');
freshState();
addStardust(12_345);
state.collectors.gasGiant = 7;
state.research.push('stellarWinds1');
state.totals.cometsCaught = 42;
const exported = exportSave();
check('export has header', exported.startsWith('SF1:'));

freshState();
check('state actually cleared', state.resources.stardust === 0);
importSave(exported);
check('stardust restored', approx(state.resources.stardust, 12_345));
check('collectors restored', state.collectors.gasGiant === 7);
check('research restored', state.research.includes('stellarWinds1'));
check('totals restored', state.totals.cometsCaught === 42);

let threw = false;
try {
  importSave('garbage');
} catch {
  threw = true;
}
check('garbage import throws', threw);
check('state survives failed import', state.collectors.gasGiant === 7);

// hydrate hostile data
const hostile = hydrateState({ resources: { stardust: -5, plasma: 'NaN' }, collectors: { dustSwirl: 3.9 }, upgrades: [42, 'dustMagnets'] });
check('negative resources clamped', hostile.resources.stardust === 0);
check('bad plasma ignored', hostile.resources.plasma === 0);
check('fractional collectors floored', hostile.collectors.dustSwirl === 3);
check('non-string upgrades filtered', hostile.upgrades.length === 1 && hostile.upgrades[0] === 'dustMagnets');

// ---------------------------------------------------------------------------
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
