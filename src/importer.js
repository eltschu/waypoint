'use strict';

// Import bookmarks and history from Chromium browsers on this PC (Edge, Chrome, Brave).
// They keep bookmarks in a JSON file and history in a SQLite database in each profile.

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const BROWSERS = [
  { id: 'edge', name: 'Microsoft Edge', dir: ['Microsoft', 'Edge', 'User Data'] },
  { id: 'chrome', name: 'Google Chrome', dir: ['Google', 'Chrome', 'User Data'] },
  { id: 'brave', name: 'Brave', dir: ['BraveSoftware', 'Brave-Browser', 'User Data'] },
];

const localAppData = () => process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');

// Chromium stores times as microseconds since 1601 (too big for a JS number, so they come as BigInt).
const fromWebKit = (us) => {
  if (typeof us === 'bigint') return us > 0n ? Number(us / 1000n) - 11644473600000 : 0;
  const n = Number(us);
  return n > 0 ? Math.round(n / 1000 - 11644473600000) : 0;
};

/** Every browser profile on this PC that has bookmarks or history to import. */
function findProfiles(base = localAppData()) {
  const out = [];
  for (const b of BROWSERS) {
    const root = path.join(base, ...b.dir);
    if (!fs.existsSync(root)) continue;
    let names = {};
    try { names = JSON.parse(fs.readFileSync(path.join(root, 'Local State'), 'utf8')).profile?.info_cache || {}; } catch { /* no names */ }
    let dirs = [];
    try { dirs = fs.readdirSync(root).filter((d) => d === 'Default' || /^Profile \d+$/.test(d)); } catch { continue; }
    dirs = dirs.filter((d) => ['Bookmarks', 'History'].some((f) => fs.existsSync(path.join(root, d, f))));
    for (const d of dirs) {
      const profile = names[d]?.name || (d === 'Default' ? 'Default' : d);
      out.push({ id: `${b.id}/${d}`, browser: b.name, profile, label: dirs.length > 1 ? `${b.name}: ${profile}` : b.name, dir: path.join(root, d) });
    }
  }
  return out;
}

function readBookmarks(dir) {
  const file = path.join(dir, 'Bookmarks');
  if (!fs.existsSync(file)) return [];
  const roots = JSON.parse(fs.readFileSync(file, 'utf8')).roots || {};
  const out = [];
  const walk = (n) => {
    if (!n) return;
    if (n.type === 'url' && /^https?:/i.test(n.url || '')) out.push({ url: n.url, title: n.name || '' });
    for (const c of n.children || []) walk(c);
  };
  walk(roots.bookmark_bar);
  walk(roots.other);
  walk(roots.synced);
  return out;
}

function readHistory(dir, browser, limit = 5000) {
  const src = path.join(dir, 'History');
  if (!fs.existsSync(src)) return [];
  // The browser keeps the database open, so read a copy.
  const copy = path.join(os.tmpdir(), `waypoint-import-${process.pid}-${Date.now()}.sqlite`);
  try {
    fs.copyFileSync(src, copy);
  } catch {
    throw new Error(`${browser} is using its history right now. Close ${browser} and try again.`);
  }
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(copy, { readOnly: true });
    try {
      const query = db.prepare(`SELECT u.url AS url, u.title AS title, v.visit_time AS t
        FROM visits v JOIN urls u ON u.id = v.url
        WHERE u.url LIKE 'http%' ORDER BY v.visit_time DESC LIMIT ?`);
      query.setReadBigInts(true);
      const rows = query.all(limit);
      return rows.map((r) => ({ url: r.url, title: r.title || '', favicon: null, time: fromWebKit(r.t) }))
        .filter((h) => h.time > 0).reverse();
    } finally {
      db.close();
    }
  } catch (err) {
    if (/is using its history/.test(err.message)) throw err;
    throw new Error(`Couldn’t read ${browser}’s history. Close ${browser} and try again.`);
  } finally {
    fs.rmSync(copy, { force: true });
  }
}

/** Adds what's new to the store (in place) and says how much was added. */
function mergeInto(store, { bookmarks = [], history = [] }, maxHistory, from = '') {
  const now = Date.now();
  const have = new Set(store.bookmarks.map((b) => b.url));
  let addedBookmarks = 0;
  for (const b of bookmarks) {
    if (have.has(b.url)) continue;
    have.add(b.url);
    // Stamped with the import time, so sync treats them as newer than an old removal.
    store.bookmarks.push({ url: b.url, title: b.title, favicon: null, added: now, ...(from && { imported: from }) });
    if (store.removedBookmarks) delete store.removedBookmarks[b.url];
    addedBookmarks += 1;
  }
  const seen = new Set(store.history.map((h) => `${h.url}|${h.time}`));
  let addedHistory = 0;
  for (const h of history) {
    const k = `${h.url}|${h.time}`;
    if (seen.has(k)) continue;
    seen.add(k);
    store.history.push(from ? { ...h, imported: from } : h);
    addedHistory += 1;
  }
  store.history.sort((a, b) => (a.time || 0) - (b.time || 0));
  if (store.history.length > maxHistory) store.history.splice(0, store.history.length - maxHistory);
  return { bookmarks: addedBookmarks, history: addedHistory };
}

/** Imports one profile (by id from findProfiles) into the store. */
function importProfile(store, id, { bookmarks = true, history = true } = {}, maxHistory = 5000, base) {
  const p = findProfiles(base).find((x) => x.id === id);
  if (!p) throw new Error('That browser profile isn’t on this PC any more.');
  // One part failing (say, history locked by the open browser) doesn't stop the other.
  let historyError = '';
  let visits = [];
  if (history) {
    try { visits = readHistory(p.dir, p.browser); } catch (err) { historyError = err.message; }
  }
  const data = { bookmarks: bookmarks ? readBookmarks(p.dir) : [], history: visits };
  if (historyError && !bookmarks) throw new Error(historyError);
  return { from: p.label, historyError, ...mergeInto(store, data, maxHistory, p.id) };
}

/**
 * Takes back what was imported from one profile. Imports from now on are tagged; for older
 * ones, bookmarks count as imported when they share their exact "added" time (one import
 * run) with other bookmarks that are also in that browser, and history when the same visit
 * (address and time to the millisecond) is in that browser's history.
 */
function undoImport(store, id, base) {
  const p = findProfiles(base).find((x) => x.id === id);
  let sourceUrls = new Set();
  let sourceVisits = new Set();
  let historyError = '';
  if (p) {
    try { sourceUrls = new Set(readBookmarks(p.dir).map((b) => b.url)); } catch { /* tagged ones only */ }
    try { sourceVisits = new Set(readHistory(p.dir, p.browser).map((h) => `${h.url}|${h.time}`)); } catch (err) { historyError = err.message; }
  }
  const batch = new Map(); // added time -> how many bookmarks from the source share it
  for (const b of store.bookmarks) if (!b.imported && sourceUrls.has(b.url)) batch.set(b.added, (batch.get(b.added) || 0) + 1);
  const isImported = (b) => b.imported === id || (!b.imported && sourceUrls.has(b.url) && batch.get(b.added) >= 3);
  const goneBookmarks = store.bookmarks.filter(isImported);
  store.bookmarks = store.bookmarks.filter((b) => !isImported(b));
  const now = Date.now();
  store.removedBookmarks = store.removedBookmarks || {};
  for (const b of goneBookmarks) store.removedBookmarks[b.url] = now; // so sync doesn't bring them back
  const before = store.history.length;
  store.history = store.history.filter((h) => !(h.imported === id || (!h.imported && sourceVisits.has(`${h.url}|${h.time}`))));
  return { from: p ? p.label : id, bookmarks: goneBookmarks.length, history: before - store.history.length, historyError };
}

module.exports = { undoImport, findProfiles, readBookmarks, readHistory, mergeInto, importProfile, fromWebKit };
