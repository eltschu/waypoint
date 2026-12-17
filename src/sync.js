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

const DEVICE_TTL = 60 * 24 * 60 * 60 * 1000; // forget devices not seen for 60 days
const ALL = { bookmarks: true, history: true, settings: true, tabs: true, passwords: true };
const loginKey = (p) => `${p.origin}\n${p.username}`;

/**
 * Merge the account into this device's store (in place) and return the new account contents.
 * ctx.what turns categories off for this device: they are left as they are in the account
 * (other devices keep syncing them) and this device neither sends nor receives them.
 * ctx.device ({ id, name, tabs }) is this computer and its open tabs.
 */
function merge(store, remote, ctx = {}) {
  remote = remote || {};
  const what = { ...ALL, ...(ctx.what || {}) };
  const out = {
    bookmarks: remote.bookmarks || [],
    removedBookmarks: remote.removedBookmarks || {},
    history: remote.history || [],
    settings: remote.settings,
    settingsUpdated: remote.settingsUpdated || 0,
    devices: { ...(remote.devices || {}) },
    passwords: remote.passwords || [],
    removedPasswords: remote.removedPasswords || {},
  };

  // Saved passwords (ctx.passwords.list holds this device's, decrypted). Newest edit wins;
  // a deletion wins over anything older. The whole account file is encrypted with your passphrase.
  if (what.passwords && ctx.passwords) {
    const removed = { ...out.removedPasswords };
    for (const [k, t] of Object.entries(ctx.passwords.removed || {})) removed[k] = Math.max(removed[k] || 0, t);
    const logins = new Map();
    for (const p of [...out.passwords, ...ctx.passwords.list]) {
      if (!p || typeof p.origin !== 'string' || typeof p.password !== 'string') continue;
      const k = loginKey(p);
      if ((removed[k] || 0) >= (p.updated || 0)) continue;
      const have = logins.get(k);
      if (!have || (p.updated || 0) > (have.updated || 0)) logins.set(k, p);
    }
    out.passwords = [...logins.values()];
    out.removedPasswords = removed;
    ctx.passwords.result = { list: out.passwords, removed };
  }

  if (what.bookmarks) {
    const removed = { ...out.removedBookmarks };
    for (const [url, t] of Object.entries(store.removedBookmarks || {})) removed[url] = Math.max(removed[url] || 0, t);
    const bookmarks = new Map();
    for (const b of [...out.bookmarks, ...store.bookmarks]) {
      if (!b || typeof b.url !== 'string') continue;
      if ((removed[b.url] || 0) >= (b.added || 0)) continue;
      const have = bookmarks.get(b.url);
      if (!have || (b.added || 0) >= (have.added || 0)) bookmarks.set(b.url, { ...have, ...b });
    }
    // Keep this device's order, then anything new from elsewhere.
    const localOrder = new Map(store.bookmarks.map((b, i) => [b.url, i]));
    store.bookmarks = [...bookmarks.values()].sort((a, b) => {
      const ia = localOrder.get(a.url), ib = localOrder.get(b.url);
      if (ia != null && ib != null) return ia - ib;
      if (ia != null || ib != null) return ia != null ? -1 : 1;
      return (a.added || 0) - (b.added || 0);
    });
    store.removedBookmarks = removed;
    out.bookmarks = store.bookmarks;
    out.removedBookmarks = removed;
  }

  if (what.history) {
    const seen = new Set();
    const history = [];
    // Local entries first, so open tabs keep the objects they update (titles, icons).
    for (const h of [...store.history, ...out.history]) {
      if (!h || typeof h.url !== 'string') continue;
      const k = `${h.url}|${h.time}`;
      if (seen.has(k)) continue;
      seen.add(k);
      history.push(h);
    }
    history.sort((a, b) => (a.time || 0) - (b.time || 0));
    store.history = history.slice(-MAX_HISTORY);
    out.history = store.history;
  }

  if (what.settings) {
    if (out.settingsUpdated > (store.settingsUpdated || 0) && out.settings) {
      store.settings = { ...store.settings, ...out.settings };
      store.settingsUpdated = out.settingsUpdated;
    }
    out.settings = store.settings;
    out.settingsUpdated = store.settingsUpdated || 0;
  }

  const now = Date.now();
  const me = ctx.device;
  if (me && me.id) {
    out.devices[me.id] = { name: String(me.name || 'This PC').slice(0, 64), tabs: what.tabs ? (me.tabs || []).slice(0, 50) : [], updated: now };
  }
  for (const [id, d] of Object.entries(out.devices)) {
    if (!d || typeof d !== 'object' || now - (d.updated || 0) > DEVICE_TTL) delete out.devices[id];
  }
  // Other computers on the account, newest first, for "tabs from your other devices".
  store.devices = Object.entries(out.devices)
    .filter(([id]) => id !== me?.id)
    .map(([id, d]) => ({ id, name: d.name, updated: d.updated || 0, tabs: what.tabs && Array.isArray(d.tabs) ? d.tabs : [] }))
    .sort((a, b) => b.updated - a.updated);
  return out;
}

module.exports = { defaultFolder, deriveKey, accountFile, readRemote, writeRemote, merge, WrongPassphrase };
