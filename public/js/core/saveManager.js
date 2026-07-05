import { state, hydrateState, replaceState } from './state.js';
import { invalidateModifiers } from '../systems/production.js';
import { events } from './eventBus.js';

const STORAGE_KEY = 'stellarForgeSave';
const EXPORT_PREFIX = 'SF1:';

const hasLocalStorage = typeof localStorage !== 'undefined';

// --- Base64 helpers (unicode-safe, work in browser and Node) ---------------

function encodeB64(str) {
  if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64');
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function decodeB64(b64) {
  if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64').toString('utf8');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

// --- Serialization ----------------------------------------------------------

export function serialize() {
  state.lastSeen = Date.now();
  return JSON.stringify(state);
}

/** Load raw save data (parsed object) into the live state. */
export function loadIntoState(raw) {
  replaceState(hydrateState(raw));
  invalidateModifiers();
  events.emit('stateLoaded');
}

// --- localStorage -----------------------------------------------------------

export function saveLocal() {
  if (!hasLocalStorage) return false;
  try {
    localStorage.setItem(STORAGE_KEY, serialize());
    events.emit('saved', { where: 'local' });
    return true;
  } catch (err) {
    console.error('Local save failed', err);
    return false;
  }
}

export function loadLocal() {
  if (!hasLocalStorage) return false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    loadIntoState(JSON.parse(raw));
    return true;
  } catch (err) {
    console.error('Local load failed', err);
    return false;
  }
}

export function wipeLocal() {
  if (hasLocalStorage) localStorage.removeItem(STORAGE_KEY);
}

// --- Export / import --------------------------------------------------------

export function exportSave() {
  return EXPORT_PREFIX + encodeB64(serialize());
}

/**
 * Import a save string. Throws with a friendly message on invalid input.
 */
export function importSave(text) {
  const trimmed = (text || '').trim();
  if (!trimmed.startsWith(EXPORT_PREFIX)) {
    throw new Error('That does not look like a Stellar Forge save (missing SF1 header).');
  }
  let parsed;
  try {
    parsed = JSON.parse(decodeB64(trimmed.slice(EXPORT_PREFIX.length)));
  } catch {
    throw new Error('Save data is corrupted and could not be read.');
  }
  if (!parsed || typeof parsed !== 'object' || !parsed.resources) {
    throw new Error('Save data is missing required fields.');
  }
  loadIntoState(parsed);
  saveLocal();
  return true;
}
