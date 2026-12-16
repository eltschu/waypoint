'use strict';

// Waypoint accounts: your bookmarks, history and settings are encrypted with a key made
// from your account name + passphrase and kept in a cloud folder you already sync between
// computers (OneDrive by default). Sign in with the same name and passphrase on another PC
// and it merges in. Nobody without the passphrase can read the file, including the cloud.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const MAX_HISTORY = 5000;

function defaultFolder() {
  const candidates = [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial,
    path.join(os.homedir(), 'OneDrive'), path.join(os.homedir(), 'Google Drive'), path.join(os.homedir(), 'Dropbox')];
  return candidates.find((p) => p && fs.existsSync(p)) || '';
}

const cleanName = (name) => String(name || '').trim().toLowerCase();

function deriveKey(name, passphrase) {
  return crypto.scryptSync(String(passphrase), `waypoint-account:${cleanName(name)}`, 32,
    { N: 2 ** 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 });
}

function accountFile(folder, name) {
  const id = crypto.createHash('sha256').update(cleanName(name)).digest('hex').slice(0, 24);
  return path.join(folder, 'Waypoint Sync', `${id}.wpsync`);
}

function encrypt(key, data) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()]);
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: body.toString('base64') });
}

function decrypt(key, text) {
  const box = JSON.parse(text);
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
  d.setAuthTag(Buffer.from(box.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8'));
}

class WrongPassphrase extends Error {}

/** Reads the account file; null when it does not exist yet. */
function readRemote(file, key) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  try { return decrypt(key, text); } catch { throw new WrongPassphrase('That passphrase doesn’t match this account.'); }
}

function writeRemote(file, key, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, encrypt(key, data));
  fs.renameSync(tmp, file);
}

/** What this device contributes to the account. */
function pack(store) {
  return {
    bookmarks: store.bookmarks,
    removedBookmarks: store.removedBookmarks || {},
    history: store.history,
    settings: store.settings,
    settingsUpdated: store.settingsUpdated || 0,
  };
}

/** Merge the account into this device's store (in place); returns the merged account. */
function merge(store, remote) {
  if (!remote) return pack(store);
  const removed = { ...(remote.removedBookmarks || {}) };
  for (const [url, t] of Object.entries(store.removedBookmarks || {})) removed[url] = Math.max(removed[url] || 0, t);

  const bookmarks = new Map();
  for (const b of [...(remote.bookmarks || []), ...store.bookmarks]) {
    if (!b || typeof b.url !== 'string') continue;
    if ((removed[b.url] || 0) >= (b.added || 0)) continue;
    const have = bookmarks.get(b.url);
    if (!have || (b.added || 0) >= (have.added || 0)) bookmarks.set(b.url, { ...have, ...b });
  }
  // Keep this device's order, then anything new from elsewhere.
  const localOrder = store.bookmarks.map((b) => b.url);
  store.bookmarks = [...bookmarks.values()].sort((a, b) => {
    const ia = localOrder.indexOf(a.url), ib = localOrder.indexOf(b.url);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0 || ib >= 0) return ia >= 0 ? -1 : 1;
    return (a.added || 0) - (b.added || 0);
  });
  store.removedBookmarks = removed;

  const seen = new Set();
  const history = [];
  // Local entries first, so open tabs keep the objects they update (titles, icons).
  for (const h of [...store.history, ...(remote.history || [])]) {
    if (!h || typeof h.url !== 'string') continue;
    const k = `${h.url}|${h.time}`;
    if (seen.has(k)) continue;
    seen.add(k);
    history.push(h);
  }
  history.sort((a, b) => (a.time || 0) - (b.time || 0));
  store.history = history.slice(-MAX_HISTORY);

  if ((remote.settingsUpdated || 0) > (store.settingsUpdated || 0) && remote.settings) {
    store.settings = { ...store.settings, ...remote.settings };
    store.settingsUpdated = remote.settingsUpdated;
  }
  return pack(store);
}

module.exports = { defaultFolder, deriveKey, accountFile, readRemote, writeRemote, merge, WrongPassphrase };
