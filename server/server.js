// Stellar Forge server: serves the game and a small account/save API.
// Zero dependencies — Node 18+ only. Run with `npm start`.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'db.json');
const PORT = process.env.PORT || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// --- Tiny JSON-file database -------------------------------------------------

let db = { users: {}, tokens: {} };

function loadDb() {
  try {
    db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    if (!db.users) db.users = {};
    if (!db.tokens) db.tokens = {};
  } catch {
    db = { users: {}, tokens: {} };
  }
}

let saveTimer = null;
function persistDb() {
  // Debounced write so bursts of saves don't hammer the disk.
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.writeFile(DB_PATH, JSON.stringify(db), (err) => {
      if (err) console.error('Failed to persist database:', err);
    });
  }, 250);
}

// --- Password hashing (scrypt) -------------------------------------------------

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

// --- Helpers ---------------------------------------------------------------------

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req, limitBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function authUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  const username = db.tokens[token];
  return username && db.users[username] ? { username, token } : null;
}

function issueToken(username) {
  // Cap tokens per user (drop oldest sessions).
  const existing = Object.entries(db.tokens).filter(([, u]) => u === username);
  if (existing.length >= 10) delete db.tokens[existing[0][0]];
  const token = crypto.randomBytes(32).toString('hex');
  db.tokens[token] = username;
  return token;
}

// --- API routes ---------------------------------------------------------------------

const routes = {
  'POST /api/register': async (req, res) => {
    const { username, password } = await readBody(req);
    if (typeof username !== 'string' || !/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
      return sendJson(res, 400, { error: 'Username must be 3-24 characters (letters, numbers, _ or -).' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
    }
    const key = username.toLowerCase();
    if (db.users[key]) {
      return sendJson(res, 409, { error: 'That username is already taken.' });
    }
    const { salt, hash } = hashPassword(password);
    db.users[key] = { username, salt, hash, save: null, updatedAt: Date.now(), createdAt: Date.now() };
    const token = issueToken(key);
    persistDb();
    sendJson(res, 200, { token, username });
  },

  'POST /api/login': async (req, res) => {
    const { username, password } = await readBody(req);
    const key = typeof username === 'string' ? username.toLowerCase() : '';
    const user = db.users[key];
    if (!user || typeof password !== 'string' || !verifyPassword(password, user.salt, user.hash)) {
      return sendJson(res, 401, { error: 'Invalid username or password.' });
    }
    const token = issueToken(key);
    persistDb();
    sendJson(res, 200, { token, username: user.username });
  },

  'POST /api/logout': async (req, res) => {
    const auth = authUser(req);
    if (auth) {
      delete db.tokens[auth.token];
      persistDb();
    }
    sendJson(res, 200, { ok: true });
  },

  'PUT /api/save': async (req, res) => {
    const auth = authUser(req);
    if (!auth) return sendJson(res, 401, { error: 'Not signed in.' });
    const { save } = await readBody(req);
    if (typeof save !== 'string' || save.length > 1024 * 1024) {
      return sendJson(res, 400, { error: 'Invalid save payload.' });
    }
    try {
      JSON.parse(save); // must at least be valid JSON
    } catch {
      return sendJson(res, 400, { error: 'Save is not valid JSON.' });
    }
    const user = db.users[auth.username];
    user.save = save;
    user.updatedAt = Date.now();
    persistDb();
    sendJson(res, 200, { ok: true, updatedAt: user.updatedAt });
  },

  'GET /api/save': async (req, res) => {
    const auth = authUser(req);
    if (!auth) return sendJson(res, 401, { error: 'Not signed in.' });
    const user = db.users[auth.username];
    sendJson(res, 200, { save: user.save, updatedAt: user.updatedAt });
  },
};

// --- Static files ---------------------------------------------------------------------

function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(PUBLIC_DIR, urlPath);
  // Prevent path traversal.
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

// --- Server ---------------------------------------------------------------------

loadDb();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const routeKey = `${req.method} ${url.pathname}`;
  const handler = routes[routeKey];
  if (handler) {
    try {
      await handler(req, res);
    } catch (err) {
      const status = err.message === 'Payload too large' ? 413 : 400;
      sendJson(res, status, { error: err.message });
    }
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    return sendJson(res, 404, { error: 'Unknown API endpoint.' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end('Method not allowed');
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`Stellar Forge running at http://localhost:${PORT}`);
});
