// Browser smoke test: loads the game headless, fails on console errors or
// uncaught exceptions, clicks the star, and verifies state + local saving.
// Requires Node 21+ and Chrome or Edge. Run: node --experimental-websocket tests/browser.smoke.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, connect } from './cdp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_URL = 'http://localhost:3000/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;
const check = (name, cond) => {
  if (cond) passed++;
  else {
    failed++;
    console.error(`  FAIL: ${name}`);
  }
};

// Start a server if one isn't already running on :3000.
let ownServer = null;
try {
  await fetch(GAME_URL);
} catch {
  ownServer = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(GAME_URL);
      break;
    } catch {
      await sleep(100);
    }
  }
}

const { proc: browserProc, target, browser } = await launchBrowser(9333);
console.log(`using ${browser}`);
const errors = [];

try {
  const cdp = await connect(target);
  cdp.on('Runtime.exceptionThrown', (p) => {
    errors.push(p.exceptionDetails?.exception?.description || 'uncaught exception');
  });
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') errors.push(p.args?.map((a) => a.value ?? a.description).join(' '));
  });

  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');

  // Wipe any previous save (persistent profile) from a non-game page so the
  // game's beforeunload autosave can't interfere, then load fresh.
  await cdp.send('Page.navigate', { url: GAME_URL + 'css/style.css' });
  await sleep(1000);
  await cdp.evaluate('localStorage.clear()');
  await cdp.send('Page.navigate', { url: GAME_URL });
  await sleep(3500); // let the game boot and run frames

  check('page title correct', (await cdp.evaluate('document.title')) === 'Stellar Forge');
  check('canvas present and sized', (await cdp.evaluate('document.getElementById("game-canvas").width')) > 0);
  check('HUD shows stardust pill', (await cdp.evaluate('document.querySelectorAll(".res-pill").length')) >= 1);
  check('intro modal appeared', (await cdp.evaluate('document.querySelector(".modal") !== null')) === true);

  await cdp.evaluate('document.querySelector(".modal button.primary")?.click()');
  await sleep(300);
  check('modal dismissed', (await cdp.evaluate('document.querySelector(".modal")')) === null);

  // Click the center of the canvas (the star) → pulses → stardust.
  const center = await cdp.evaluate(
    '(() => { const r = document.getElementById("game-canvas").getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()',
  );
  for (let i = 0; i < 3; i++) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: center.cx, y: center.cy, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: center.cx, y: center.cy, button: 'left', clickCount: 1 });
    await sleep(1700); // pulse cooldown
  }
  const hudValue = await cdp.evaluate('document.querySelector(".res-pill.stardust .res-value").textContent');
  check('clicking the star produced stardust', hudValue !== '0');

  // Local persistence via the beforeunload hook.
  await cdp.evaluate('window.dispatchEvent(new Event("beforeunload"))');
  await sleep(200);
  check('local save written', (await cdp.evaluate('localStorage.getItem("stellarForgeSave") !== null')) === true);
  check('saved stardust > 0', (await cdp.evaluate('JSON.parse(localStorage.getItem("stellarForgeSave")).resources.stardust')) > 0);

  check('no console errors or exceptions', errors.length === 0);
  if (errors.length) console.error('Browser errors:', errors);

  cdp.close();
} finally {
  try {
    browserProc.kill();
  } catch { /* already exited */ }
  if (ownServer) {
    try {
      ownServer.kill();
    } catch { /* already exited */ }
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
