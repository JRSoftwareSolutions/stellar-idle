// Thin client for the account/save API served by server/server.js.
const TOKEN_KEY = 'stellarForgeToken';
const USER_KEY = 'stellarForgeUser';

export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  get username() {
    return localStorage.getItem(USER_KEY);
  },
  get loggedIn() {
    return Boolean(this.token);
  },
  set(token, username) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, username);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

async function request(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server. Are you running "npm start"?');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok) {
    if (res.status === 401) session.clear();
    throw new Error(data?.error || `Server error (${res.status})`);
  }
  return data;
}

export async function register(username, password) {
  const data = await request('/api/register', { method: 'POST', body: { username, password } });
  session.set(data.token, data.username);
  return data;
}

export async function login(username, password) {
  const data = await request('/api/login', { method: 'POST', body: { username, password } });
  session.set(data.token, data.username);
  return data;
}

export async function logout() {
  try {
    await request('/api/logout', { method: 'POST' });
  } finally {
    session.clear();
  }
}

export async function saveToCloud(saveJson) {
  return request('/api/save', { method: 'PUT', body: { save: saveJson } });
}

export async function loadFromCloud() {
  const data = await request('/api/save');
  return data.save; // may be null if never saved
}
