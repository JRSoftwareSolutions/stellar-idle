// End-to-end test of the account/save API against a real server instance.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3719;
const BASE = `http://localhost:${PORT}`;
const TMP_DB = path.join(os.tmpdir(), `stellar-forge-test-${Date.now()}.json`);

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

function api(pathname, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(BASE + pathname, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(async (res) => ({ status: res.status, data: await res.json().catch(() => null) }));
}

const server = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: TMP_DB },
  stdio: ['ignore', 'pipe', 'inherit'],
});

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(BASE + '/');
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not start');
}

try {
  await waitForServer();

  console.log('static hosting');
  const index = await fetch(BASE + '/');
  check('serves index.html', index.ok && (await index.text()).includes('Stellar Forge'));
  const js = await fetch(BASE + '/js/main.js');
  check('serves modules with correct MIME', js.ok && js.headers.get('content-type').includes('javascript'));
  const traversal = await fetch(BASE + '/..%2f..%2fpackage.json');
  check('blocks path traversal', traversal.status === 403 || traversal.status === 404);

  console.log('registration');
  let res = await api('/api/register', { method: 'POST', body: { username: 'ab', password: 'secret123' } });
  check('rejects short username', res.status === 400);
  res = await api('/api/register', { method: 'POST', body: { username: 'tester', password: '123' } });
  check('rejects short password', res.status === 400);
  res = await api('/api/register', { method: 'POST', body: { username: 'tester', password: 'secret123' } });
  check('register succeeds', res.status === 200 && typeof res.data.token === 'string');
  const token = res.data.token;
  res = await api('/api/register', { method: 'POST', body: { username: 'TESTER', password: 'other456' } });
  check('duplicate username rejected (case-insensitive)', res.status === 409);

  console.log('login');
  res = await api('/api/login', { method: 'POST', body: { username: 'tester', password: 'wrongpass' } });
  check('wrong password rejected', res.status === 401);
  res = await api('/api/login', { method: 'POST', body: { username: 'Tester', password: 'secret123' } });
  check('login succeeds (case-insensitive)', res.status === 200 && typeof res.data.token === 'string');

  console.log('cloud saves');
  res = await api('/api/save');
  check('unauthenticated GET rejected', res.status === 401);
  res = await api('/api/save', { method: 'PUT', body: { save: '{"x":1}' } });
  check('unauthenticated PUT rejected', res.status === 401);
  res = await api('/api/save', { token });
  check('empty save initially', res.status === 200 && res.data.save === null);
  const savePayload = JSON.stringify({ version: 1, resources: { stardust: 42 } });
  res = await api('/api/save', { method: 'PUT', token, body: { save: savePayload } });
  check('save accepted', res.status === 200);
  res = await api('/api/save', { method: 'PUT', token, body: { save: 'not json{{' } });
  check('invalid JSON save rejected', res.status === 400);
  res = await api('/api/save', { token });
  check('save round-trips', res.status === 200 && res.data.save === savePayload);

  console.log('logout');
  res = await api('/api/logout', { method: 'POST', token });
  check('logout ok', res.status === 200);
  res = await api('/api/save', { token });
  check('token invalid after logout', res.status === 401);

  console.log('misc');
  res = await api('/api/nonexistent');
  check('unknown API 404s', res.status === 404);
} finally {
  server.kill();
  fs.rmSync(TMP_DB, { force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
