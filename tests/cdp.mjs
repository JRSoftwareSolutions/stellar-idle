// Minimal Chrome DevTools Protocol helper: launches a headless browser
// (trying each installed candidate until one responds) and exposes a tiny
// send/evaluate API over WebSocket. Requires Node 21+ (WebSocket client).
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const CANDIDATES = [
  process.env.BROWSER_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function probeCdp(port, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`http://localhost:${port}/json`);
      const page = (await res.json()).find((t) => t.type === 'page');
      if (page) return page;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  return null;
}

export async function launchBrowser(port, { width = 1280, height = 800 } = {}) {
  const profileDir = path.join(os.tmpdir(), `sf-cdp-profile-${port}`);
  fs.mkdirSync(profileDir, { recursive: true });
  for (const exe of CANDIDATES) {
    if (!fs.existsSync(exe)) continue;
    const proc = spawn(exe, [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${profileDir}`,
      `--window-size=${width},${height}`,
      '--hide-scrollbars',
      'about:blank',
    ], { stdio: 'ignore' });
    const target = await probeCdp(port);
    if (target) return { proc, target, browser: path.basename(exe) };
    try {
      proc.kill();
    } catch { /* already dead */ }
  }
  throw new Error('No working headless browser found (set BROWSER_PATH to a Chrome/Edge executable).');
}

export async function connect(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('WebSocket connection failed'));
  });

  let msgId = 0;
  const pending = new Map();
  const eventHandlers = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method && eventHandlers.has(msg.method)) {
      eventHandlers.get(msg.method)(msg.params);
    }
  };

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++msgId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  return {
    send,
    on: (method, fn) => eventHandlers.set(method, fn),
    async evaluate(expression) {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true });
      if (res.result?.exceptionDetails) {
        throw new Error('evaluate failed: ' + (res.result.exceptionDetails.exception?.description || expression));
      }
      return res.result?.result?.value;
    },
    close: () => ws.close(),
  };
}
