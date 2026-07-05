// All static game content lives here, data-driven so new content is added
// without touching system logic.

// ---------------------------------------------------------------------------
// Collectors: orbital bodies. Two production lanes (stardust / plasma) plus a
// synergy body, forming the horizontal spine of a run.
// ---------------------------------------------------------------------------
export const COLLECTORS = [
  {
    id: 'dustSwirl',
    name: 'Dust Swirl',
    desc: 'A shimmering ring of cosmic dust drifting into your star.',
    resource: 'stardust',
    baseRate: 0.5,
    baseCost: 15,
    costGrowth: 1.15,
    orbit: 1,
    color: '#c9b18c',
    size: 5,
  },
  {
    id: 'protoPlanet',
    name: 'Proto-Planet',
    desc: 'A molten infant world, shedding stardust as it cools.',
    resource: 'stardust',
    baseRate: 4,
    baseCost: 250,
    costGrowth: 1.15,
    orbit: 2,
    color: '#e07a4f',
    size: 8,
  },
  {
    id: 'gasGiant',
    name: 'Gas Giant',
    desc: 'A striped colossus whose storms churn out stardust.',
    resource: 'stardust',
    baseRate: 30,
    baseCost: 4_000,
    costGrowth: 1.16,
    orbit: 3,
    color: '#d8a13c',
    size: 13,
  },
  {
    id: 'plasmaRing',
    name: 'Plasma Ring',
    desc: 'A superheated torus that condenses raw plasma. Opens the plasma economy.',
    resource: 'plasma',
    baseRate: 0.2,
    baseCost: 25_000,
    costGrowth: 1.17,
    orbit: 4,
    color: '#5fd7ff',
    size: 9,
  },
  {
    id: 'crystalMoon',
    name: 'Crystal Moon',
    desc: 'Refracts starlight onto every body. +2% stardust production each (multiplicative lens).',
    resource: 'synergy',
    baseRate: 0,
    synergyPerUnit: 0.02,
    baseCost: 90_000,
    costGrowth: 1.18,
    orbit: 5,
    color: '#c48cf0',
    size: 7,
  },
  {
    id: 'ionNebula',
    name: 'Ion Nebula',
    desc: 'A charged cloud humming with plasma discharge.',
    resource: 'plasma',
    baseRate: 1.5,
    baseCost: 600_000,
    costGrowth: 1.17,
    orbit: 6,
    color: '#7f9dff',
    size: 15,
  },
  {
    id: 'quasarSiphon',
    name: 'Quasar Siphon',
    desc: 'Funnels the fury of a distant quasar straight into your forge.',
    resource: 'stardust',
    baseRate: 400,
    baseCost: 2_500_000,
    costGrowth: 1.2,
    orbit: 7,
    color: '#ff6fb0',
    size: 11,
  },
  {
    id: 'darkMatterLoom',
    name: 'Dark Matter Loom',
    desc: 'Weaves the invisible scaffolding of the universe into stardust.',
    resource: 'stardust',
    baseRate: 6_000,
    baseCost: 60_000_000,
    costGrowth: 1.22,
    orbit: 8,
    color: '#8a7fff',
    size: 12,
  },
];

// ---------------------------------------------------------------------------
// Upgrades: one-time purchases (vertical progression within a run).
// effect types are interpreted by production.js / pulse.js.
// ---------------------------------------------------------------------------
export const UPGRADES = [
  { id: 'dustMagnets', name: 'Dust Magnets', desc: 'Dust Swirls ×2', cost: { stardust: 120 }, requires: { collector: 'dustSwirl', count: 5 }, effect: { type: 'collectorMult', target: 'dustSwirl', value: 2 } },
  { id: 'gravityWells', name: 'Gravity Wells', desc: 'Dust Swirls ×3', cost: { stardust: 3_500 }, requires: { collector: 'dustSwirl', count: 20 }, effect: { type: 'collectorMult', target: 'dustSwirl', value: 3 } },
  { id: 'moltenCores', name: 'Molten Cores', desc: 'Proto-Planets ×2', cost: { stardust: 2_200 }, requires: { collector: 'protoPlanet', count: 5 }, effect: { type: 'collectorMult', target: 'protoPlanet', value: 2 } },
  { id: 'tectonicForges', name: 'Tectonic Forges', desc: 'Proto-Planets ×3', cost: { stardust: 45_000 }, requires: { collector: 'protoPlanet', count: 20 }, effect: { type: 'collectorMult', target: 'protoPlanet', value: 3 } },
  { id: 'stormEngines', name: 'Storm Engines', desc: 'Gas Giants ×2', cost: { stardust: 30_000 }, requires: { collector: 'gasGiant', count: 5 }, effect: { type: 'collectorMult', target: 'gasGiant', value: 2 } },
  { id: 'heliumHarvest', name: 'Helium Harvest', desc: 'Gas Giants ×3', cost: { stardust: 700_000 }, requires: { collector: 'gasGiant', count: 20 }, effect: { type: 'collectorMult', target: 'gasGiant', value: 3 } },
  { id: 'magneticBottles', name: 'Magnetic Bottles', desc: 'Plasma Rings ×2', cost: { stardust: 180_000 }, requires: { collector: 'plasmaRing', count: 5 }, effect: { type: 'collectorMult', target: 'plasmaRing', value: 2 } },
  { id: 'ionCascade', name: 'Ion Cascade', desc: 'Ion Nebulae ×2', cost: { plasma: 120 }, requires: { collector: 'ionNebula', count: 5 }, effect: { type: 'collectorMult', target: 'ionNebula', value: 2 } },
  { id: 'siphonLattice', name: 'Siphon Lattice', desc: 'Quasar Siphons ×2', cost: { stardust: 18_000_000 }, requires: { collector: 'quasarSiphon', count: 5 }, effect: { type: 'collectorMult', target: 'quasarSiphon', value: 2 } },
  { id: 'loomThreads', name: 'Loom Threads', desc: 'Dark Matter Looms ×2', cost: { stardust: 400_000_000 }, requires: { collector: 'darkMatterLoom', count: 5 }, effect: { type: 'collectorMult', target: 'darkMatterLoom', value: 2 } },

  { id: 'resonantCore', name: 'Resonant Core', desc: 'Pulse burst grants 8s of production (was 4s)', cost: { stardust: 800 }, requires: { totalStardust: 400 }, effect: { type: 'pulseBurst', value: 8 } },
  { id: 'harmonicShell', name: 'Harmonic Shell', desc: 'Pulse resonance boost +150% (was +100%)', cost: { stardust: 12_000 }, requires: { totalStardust: 6_000 }, effect: { type: 'pulseBoost', value: 1.5 } },
  { id: 'echoChamber', name: 'Echo Chamber', desc: 'Pulse resonance lasts 10s (was 6s)', cost: { stardust: 250_000 }, requires: { totalStardust: 100_000 }, effect: { type: 'pulseDuration', value: 10 } },

  { id: 'stellarAlloys', name: 'Stellar Alloys', desc: 'All stardust production +25%', cost: { stardust: 60_000 }, requires: { totalStardust: 30_000 }, effect: { type: 'globalStardust', value: 1.25 } },
  { id: 'fusionCatalysts', name: 'Fusion Catalysts', desc: 'All stardust production +50%', cost: { plasma: 60 }, requires: { totalStardust: 500_000 }, effect: { type: 'globalStardust', value: 1.5 } },
  { id: 'chromaticLens', name: 'Chromatic Lens', desc: 'Crystal Moon synergy 2% → 3% per moon', cost: { plasma: 200 }, requires: { collector: 'crystalMoon', count: 5 }, effect: { type: 'synergyBonus', value: 0.01 } },
  { id: 'eventHorizonTap', name: 'Event Horizon Tap', desc: 'All production +100%', cost: { stardust: 150_000_000 }, requires: { totalStardust: 50_000_000 }, effect: { type: 'globalAll', value: 2 } },
];

// ---------------------------------------------------------------------------
// Research tree: plasma-funded, organised in three independent branches so the
// player chooses a direction (horizontal progression).
// ---------------------------------------------------------------------------
export const RESEARCH = [
  // Production branch
  { id: 'stellarWinds1', branch: 'production', name: 'Stellar Winds I', desc: 'Stardust production +25%', cost: 10, requires: [], effect: { type: 'globalStardust', value: 1.25 } },
  { id: 'stellarWinds2', branch: 'production', name: 'Stellar Winds II', desc: 'Stardust production +50%', cost: 80, requires: ['stellarWinds1'], effect: { type: 'globalStardust', value: 1.5 } },
  { id: 'fusionMastery', branch: 'production', name: 'Fusion Mastery', desc: 'Plasma production +50%', cost: 150, requires: ['stellarWinds1'], effect: { type: 'globalPlasma', value: 1.5 } },
  { id: 'gravLensing', branch: 'production', name: 'Gravitational Lensing', desc: 'All production +75%', cost: 600, requires: ['stellarWinds2', 'fusionMastery'], effect: { type: 'globalAll', value: 1.75 } },

  // Active branch
  { id: 'cometLure', branch: 'active', name: 'Comet Lure', desc: 'Comets appear 35% more often', cost: 25, requires: [], effect: { type: 'cometRate', value: 0.65 } },
  { id: 'cometPayload', branch: 'active', name: 'Comet Payload', desc: 'Comet rewards ×2', cost: 90, requires: ['cometLure'], effect: { type: 'cometReward', value: 2 } },
  { id: 'starCharts', branch: 'active', name: 'Star Charts', desc: 'Unlocks Constellations: trace star patterns for permanent Starlight bonuses', cost: 40, requires: [], effect: { type: 'unlock', value: 'constellations' } },
  { id: 'astralFocus', branch: 'active', name: 'Astral Focus', desc: 'Constellation time window +4s', cost: 200, requires: ['starCharts'], effect: { type: 'constellationTime', value: 4 } },

  // Idle branch
  { id: 'deepMemory', branch: 'idle', name: 'Deep Memory', desc: 'Offline progress cap 8h → 24h', cost: 50, requires: [], effect: { type: 'offlineCap', value: 24 * 3600 } },
  { id: 'emberBanks', branch: 'idle', name: 'Ember Banks', desc: 'Offline efficiency 50% → 75%', cost: 220, requires: ['deepMemory'], effect: { type: 'offlineEff', value: 0.75 } },
  { id: 'autoPulse', branch: 'idle', name: 'Auto-Pulse', desc: 'The star pulses itself every 20s while you watch', cost: 350, requires: ['deepMemory'], effect: { type: 'autoPulse', value: 20 } },
];

// ---------------------------------------------------------------------------
// Starlight upgrades: bought with Starlight from constellations.
// PERMANENT — they survive Supernovae.
// ---------------------------------------------------------------------------
export const STARLIGHT_UPGRADES = [
  { id: 'radiance', name: 'Radiance', desc: '+10% all production per level', maxLevel: 10, costBase: 1, costGrowth: 1, effect: { type: 'globalAll', perLevel: 0.10 } },
  { id: 'swiftPulse', name: 'Swift Pulse', desc: '-0.15s pulse cooldown per level', maxLevel: 4, costBase: 2, costGrowth: 1, effect: { type: 'pulseCooldown', perLevel: -0.15 } },
  { id: 'nightVigil', name: 'Night Vigil', desc: '+5% offline efficiency per level', maxLevel: 5, costBase: 2, costGrowth: 2, effect: { type: 'offlineEff', perLevel: 0.05 } },
  { id: 'cometAffinity', name: 'Comet Affinity', desc: '+25% comet rewards per level', maxLevel: 5, costBase: 3, costGrowth: 2, effect: { type: 'cometReward', perLevel: 0.25 } },
];

// ---------------------------------------------------------------------------
// Comet milestones: permanent bonuses earned only through the active act of
// catching comets. Survive Supernovae.
// ---------------------------------------------------------------------------
export const COMET_MILESTONES = [
  { id: 'comet5', count: 5, name: 'Comet Spotter', desc: '+5% all production, forever', effect: { type: 'globalAll', value: 1.05 } },
  { id: 'comet20', count: 20, name: 'Comet Chaser', desc: '+10% all production, forever', effect: { type: 'globalAll', value: 1.1 } },
  { id: 'comet50', count: 50, name: 'Comet Whisperer', desc: 'Pulse cooldown -0.25s, forever', effect: { type: 'pulseCooldown', value: -0.25 } },
  { id: 'comet100', count: 100, name: 'Comet Sovereign', desc: '+25% all production, forever', effect: { type: 'globalAll', value: 1.25 } },
];

// ---------------------------------------------------------------------------
// System unlock gates. Systems introduce themselves one at a time; each fires
// an intro modal the first time its condition is met.
// ---------------------------------------------------------------------------
export const UNLOCKS = [
  {
    id: 'collectors',
    title: 'Orbital Collectors',
    text: 'Your star has attracted its first debris. Spend stardust on orbital bodies — they produce for you even while you are away.',
    condition: (s) => s.totals.stardustEarned >= 10,
  },
  {
    id: 'upgrades',
    title: 'Upgrades',
    text: 'Engineering breakthroughs are available. Upgrades permanently improve your collectors and your pulse for this star\u2019s lifetime.',
    condition: (s) => s.totals.stardustEarned >= 150,
  },
  {
    id: 'comets',
    title: 'Comets',
    text: 'Comets now streak through your system. Click one before it escapes for a burst of stardust — catching enough of them grants permanent bonuses that survive everything.',
    condition: (s) => s.totals.stardustEarned >= 5_000,
  },
  {
    id: 'research',
    title: 'Plasma & Research',
    text: 'The Plasma Ring is within reach. Plasma fuels Research: three branches, your choice of order. Research unlocks entirely new systems.',
    condition: (s) => s.totals.stardustEarned >= 25_000,
  },
  {
    id: 'constellations',
    title: 'Constellations',
    text: 'The Star Charts reveal patterns in the night. Trace a constellation in the correct order before it fades to earn Starlight — a permanent currency that survives Supernovae.',
    condition: (s) => s.research.includes('starCharts'),
  },
  {
    id: 'prestige',
    title: 'Supernova',
    text: 'Your star strains against its own gravity. Trigger a Supernova to collapse this run into Nova Cores (+20% all production each, permanent). Collectors, upgrades and research reset — Starlight, comet milestones and cores remain.',
    condition: (s) => s.totals.stardustEarnedRun >= 100_000_000,
  },
];

// ---------------------------------------------------------------------------
// Tuning constants
// ---------------------------------------------------------------------------
export const CONFIG = {
  pulse: {
    cooldown: 1.5, // seconds
    burstSeconds: 4, // instant stardust = this many seconds of production
    burstFlat: 1, // minimum stardust per pulse (early game)
    boostMult: 1.0, // +100% while resonating
    boostDuration: 6, // seconds
  },
  comets: {
    minInterval: 35,
    maxInterval: 90,
    lifetime: 9, // seconds on screen
    rewardSeconds: 90, // seconds of production per catch
    rewardFlat: 25,
  },
  constellations: {
    cooldown: 240, // seconds between attempts
    baseTime: 10, // seconds to finish tracing
    minNodes: 4,
    maxNodes: 8,
  },
  prestige: {
    threshold: 1e9, // stardust-earned-this-run for the first core
    exponent: 0.5,
    corePower: 0.2, // +20% per core
  },
  offline: {
    efficiency: 0.5,
    capSeconds: 8 * 3600,
    minSeconds: 30,
  },
  autosaveInterval: 20, // seconds
  cloudSyncInterval: 60, // seconds
};
