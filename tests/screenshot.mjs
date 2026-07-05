// Boots the game with a seeded mid-game save and captures a screenshot.
// Usage: node --experimental-websocket tests/screenshot.mjs [output.png]
// Requires a running server on :3000 (npm start).
import fs from 'node:fs';
import { launchBrowser, connect } from './cdp.mjs';

const GAME_URL = 'http://localhost:3000/';
const OUT = process.argv[2] || 'screenshot.png';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const seedSave = JSON.stringify({
  version: 1,
  resources: { stardust: 184_000, plasma: 42, starlight: 2, novaCores: 0 },
  totals: {
    stardustEarned: 900_000, stardustEarnedRun: 900_000, plasmaEarned: 80,
    cometsCaught: 7, pulses: 120, constellationsSolved: 1, supernovae: 0,
  },
  collectors: {
    dustSwirl: 14, protoPlanet: 8, gasGiant: 5, plasmaRing: 3,
    crystalMoon: 2, ionNebula: 0, quasarSiphon: 0, darkMatterLoom: 0,
  },
  upgrades: ['dustMagnets', 'moltenCores', 'resonantCore'],
  research: ['stellarWinds1'],
  starlightUpgrades: {},
  unlocked: ['collectors', 'upgrades', 'comets', 'research'],
  seenIntro: true,
  lastSeen: Date.now(),
  createdAt: Date.now(),
});

const { proc, target, browser } = await launchBrowser(9334, { width: 1440, height: 900 });
console.log(`using ${browser}`);

try {
  const cdp = await connect(target);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  // Seed the save from a non-game page on the same origin, so the game's own
  // beforeunload autosave can't overwrite it during navigation.
  await cdp.send('Page.navigate', { url: GAME_URL + 'css/style.css' });
  await sleep(1200);
  await cdp.evaluate(`localStorage.setItem('stellarForgeSave', ${JSON.stringify(seedSave)})`);
  await cdp.send('Page.navigate', { url: GAME_URL });
  await sleep(4000);

  // Dismiss any welcome-back modal and pulse once for effect.
  await cdp.evaluate('document.querySelector(".modal button.primary")?.click()');
  await sleep(400);
  const center = await cdp.evaluate(
    '(() => { const r = document.getElementById("game-canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()',
  );
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: center.x, y: center.y, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: center.x, y: center.y, button: 'left', clickCount: 1 });
  await sleep(500);

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));
  console.log('Saved', OUT);
  cdp.close();
} finally {
  try {
    proc.kill();
  } catch { /* already exited */ }
}
