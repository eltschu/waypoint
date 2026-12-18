'use strict';

const {
  app, BaseWindow, WebContentsView, Menu, ipcMain, protocol, net, session,
  shell, nativeTheme, dialog, clipboard, safeStorage,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { search: webSearch } = require('./search');
const theme = require('./theme');
const sync = require('./sync');
const blocker = require('./blocker');
const privacy = require('./privacy');
const importer = require('./importer');
const passwords = require('./passwords');
const crypto = require('node:crypto');

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const APP_NAME = 'Waypoint';
const SEARCH_NAME = 'Waypoint Search';
const SEARCH_URL = 'waypoint://search/?q=';
const NEWTAB_URL = 'waypoint://newtab/';
const HISTORY_URL = 'waypoint://history/';
const ERROR_URL = 'waypoint://error/';
// Load failures that can simply mean "Tor hasn't finished connecting yet": connection and
// proxy errors, timeouts, empty responses, and onion lookups that couldn't resolve.
const TOR_NOT_READY = new Set([-2, -7, -15, -21, -101, -102, -105, -106, -109, -118, -130, -131, -324]);
const SETTINGS_URL = 'waypoint://settings/';
const PASSWORDS_URL = 'waypoint://passwords/';
const CLAUDE_URL = 'https://claude.ai/new';
const PAGES_DIR = path.join(__dirname, 'pages');
const ASSETS_DIR = path.join(__dirname, 'assets');
const MAX_HISTORY = 5000;
const CLAUDE_BUTTON = 80; // the floating button's view, including room for its glow
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const SMOKE_DIR = process.env.WAYPOINT_SMOKE || '';

app.setName(APP_NAME);
if (SMOKE_DIR) app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-smoke-')));

// One Waypoint at a time: launching it again (say, a link clicked in another app)
// hands the link to the window that is already open.
// The portable copy (Waypoint-Portable.exe) keeps everything in a folder next to itself,
// so it works from a USB stick or a school account without installing anything.
const PORTABLE_DIR = process.env.PORTABLE_EXECUTABLE_DIR || '';
if (PORTABLE_DIR && !process.env.WAYPOINT_SMOKE) app.setPath('userData', path.join(PORTABLE_DIR, 'Waypoint Data'));

// Keep a stray error from an async handler from popping Electron's scary "A JavaScript error
// occurred in the main process" dialog or taking the whole browser down. We log it so it can
// be found later (Menu › Help, or waypoint://error logs) and show a small toast instead.
function errorLogPath() {
  const dir = path.join(app.getPath('userData'), 'logs');
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* ignore */ }
  return path.join(dir, 'errors.log');
}
function logError(where, err) {
  const msg = err && err.stack ? err.stack : String(err);
  const line = `[${new Date().toISOString()}] ${where}: ${msg}\n`;
  try { fs.appendFileSync(errorLogPath(), line); } catch { /* disk full or read-only */ }
  try { process.stderr.write(line); } catch { /* ignore */ }
  try { if (typeof sendUI === 'function') sendUI('toast', { text: 'Something went wrong, but Waypoint kept going. Details are in the error log (Help menu).' }); } catch { /* UI not ready */ }
}
process.on('uncaughtException', (err) => logError('uncaughtException', err));
process.on('unhandledRejection', (reason) => logError('unhandledRejection', reason));

const firstInstance = app.requestSingleInstanceLock();
if (!firstInstance) app.quit();

/** Web links and local pages passed on the command line, as URLs to open. */
function linksFromArgs(argv) {
  const out = [];
  for (const arg of argv.slice(1)) {
    if (typeof arg !== 'string' || arg.startsWith('-')) continue;
    if (/^https?:\/\//i.test(arg)) out.push(arg);
    else if (/\.(html?|xhtml|pdf|svg|png|jpe?g|gif|webp|txt)$/i.test(arg) && fs.existsSync(arg)) {
      out.push(pathToFileURL(path.resolve(arg)).href);
    }
  }
  return out;
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'waypoint', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// ---------------------------------------------------------------------------
// Persistent data (bookmarks, history, last session)
// ---------------------------------------------------------------------------

const DEFAULT_SETTINGS = {
  theme: 'waypoint', // a key of theme.PRESETS, or 'custom'
  customColor: '#094EFF',
  mode: 'system', // light | dark | system
  darkWeb: false, // dark mode for every website, not just Waypoint
  blockTrackers: true, // cancel requests to known ad and tracking servers
  maxPrivacy: false, // clean links, block third-party cookies, HTTPS only, hide IP from WebRTC, send GPC
  clearOnExit: false, // delete cookies, site data and cache when Waypoint closes
  savePasswords: true, // offer to save passwords when you sign in
  autofillPasswords: true, // fill saved passwords in on sign-in forms
  sleepTabs: '30', // minutes a background tab waits before it sleeps: off | 15 | 30 | 60
  wallpaper: 'field', // a key of theme.WALLPAPERS
  showShortcuts: true,
  showClock: true,
  greetingName: '',
  tabsPosition: 'top', // top | side
  compact: false,
  floatingPage: true,
  showHome: true,
  showBookmarksBar: true,
  motion: 'full', // full | subtle | off
  loadingScreen: true,
  claudeButton: true,
  claudeSide: 'right', // right | left
};
const SETTING_CHOICES = {
  mode: ['light', 'dark', 'system'],
  tabsPosition: ['top', 'side'],
  motion: ['full', 'subtle', 'off'],
  claudeSide: ['right', 'left'],
  sleepTabs: ['off', '15', '30', '60'],
  wallpaper: Object.keys(theme.WALLPAPERS),
  theme: [...Object.keys(theme.PRESETS), 'custom'],
};

/** Keep only known settings with the right type (and an allowed value). */
function cleanSettings(input, base = DEFAULT_SETTINGS) {
  const out = { ...base };
  if (!input || typeof input !== 'object') return out;
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const v = input[k];
    if (v === undefined || typeof v !== typeof def) continue;
    if (SETTING_CHOICES[k] && !SETTING_CHOICES[k].includes(v)) continue;
    if (k === 'customColor' && !theme.hexRe.test(v)) continue;
    out[k] = typeof v === 'string' ? v.slice(0, 60) : v;
  }
  return out;
}

const store = {
  bookmarks: [],
  removedBookmarks: {}, // url -> time, so a deletion syncs to other devices
  history: [],
  settings: { ...DEFAULT_SETTINGS },
  settingsUpdated: 0,
  wallpaperFile: '', // this device's custom new-tab image (not synced)
  account: null, // { name, folder, key (encrypted with safeStorage), lastSync }
  session: null,
  trackerAllow: [], // sites where the blocker is switched off (this device only)
  passwords: [], // { id, origin, username, secret (encrypted by Windows), created, updated, used }
  removedPasswords: {}, // origin\nusername -> time, so a deletion syncs
  neverSave: [], // sites you said never to save passwords for
};
const storeFile = () => path.join(app.getPath('userData'), 'waypoint-data.json');

function loadStore() {
  try {
    const data = JSON.parse(fs.readFileSync(storeFile(), 'utf8'));
    if (Array.isArray(data.bookmarks)) store.bookmarks = data.bookmarks;
    if (data.removedBookmarks && typeof data.removedBookmarks === 'object') store.removedBookmarks = data.removedBookmarks;
    if (Array.isArray(data.history)) store.history = data.history;
    store.settings = cleanSettings(data.settings);
    if (typeof data.showBookmarksBar === 'boolean' && !data.settings) store.settings.showBookmarksBar = data.showBookmarksBar;
    if (typeof data.settingsUpdated === 'number') store.settingsUpdated = data.settingsUpdated;
    if (typeof data.wallpaperFile === 'string') store.wallpaperFile = data.wallpaperFile;
    if (data.account && typeof data.account.name === 'string') store.account = data.account;
    if (data.session && (Array.isArray(data.session.tabs) || Array.isArray(data.session.urls))) store.session = data.session;
    if (typeof data.deviceId === 'string') store.deviceId = data.deviceId;
    if (Array.isArray(data.passwords)) store.passwords = data.passwords.filter((p) => p && typeof p.origin === 'string' && typeof p.secret === 'string');
    if (data.removedPasswords && typeof data.removedPasswords === 'object') store.removedPasswords = data.removedPasswords;
    if (Array.isArray(data.neverSave)) store.neverSave = data.neverSave.filter((o) => typeof o === 'string');
    if (typeof data.tor === 'boolean') store.tor = data.tor;
    if (Array.isArray(data.devices)) store.devices = data.devices;
    if (Array.isArray(data.trackerAllow)) store.trackerAllow = data.trackerAllow.filter((h) => typeof h === 'string').slice(0, 500);
  } catch { /* first run, or unreadable file: start fresh */ }
}
const settings = () => store.settings;

let saveTimer = null;
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 1000);
  syncSoon();
}
function saveNow() {
  clearTimeout(saveTimer);
  try {
    fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
    const tmp = `${storeFile()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store));
    fs.renameSync(tmp, storeFile());
  } catch (err) {
    console.error('Could not save browser data:', err);
  }
}

// ---------------------------------------------------------------------------
// URL helpers
// ---------------------------------------------------------------------------

const isNewTab = (url) => !url || url.startsWith(NEWTAB_URL);

/** Turn whatever the user typed into a URL: an address, or a web search. */
function toUrl(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) || /^(about|data):/i.test(s)) return s;
  if (/^(localhost|\[[0-9a-f:]+\]|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]|$)/i.test(s)) return `http://${s}`;
  if (!/\s/.test(s) && /^[^/?#\s]+\.onion(:\d+)?([/?#].*)?$/i.test(s)) return `http://${s}`; // Tor encrypts onion traffic itself
  if (!/\s/.test(s) && /^[^/?#\s]+\.[a-z][a-z0-9-]{1,62}\.?(:\d+)?([/?#].*)?$/i.test(s)) return `https://${s}`;
  if (!/\s/.test(s) && /^[a-z0-9-]+:\d+([/?#].*)?$/i.test(s)) return `http://${s}`;
  return SEARCH_URL + encodeURIComponent(s);
}

function originOf(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.origin : null;
  } catch { return null; }
}

// ---------------------------------------------------------------------------
// Window & tab state
// ---------------------------------------------------------------------------

let win = null;
let ui = null; // the browser chrome: full window, behind the page
let loaderView = null; // the logo loader shown while a page is loading
let claudeBtn = null; // floating Claude button
let claudePanel = null; // floating claude.ai panel, created on first open
let claudeOpen = false;
let insets = { top: 116, left: 8, right: 8, bottom: 8 }; // page area, reported by the chrome UI
let overlay = false;
let htmlFullscreen = false;
const tabs = new Map();
let order = [];
let activeId = null;
let lastActiveId = null; // the tab before this one, for Ctrl+\\ split view
// Split view: two tabs side by side. Shown whenever one of them is the active tab.
let split = null; // { ids: [leftId, rightId], ratio }
const SPLIT_GAP = 10;
let nextTabId = 1;
const closedTabs = [];
const permissionMemory = new Map();
const downloads = new Map();
let nextDownloadId = 1;

const activeTab = () => tabs.get(activeId) || null;
const navHistory = (wc) => wc.navigationHistory || {
  canGoBack: () => wc.canGoBack(),
  canGoForward: () => wc.canGoForward(),
  goBack: () => wc.goBack(),
  goForward: () => wc.goForward(),
};

function sendUI(name, data) {
  if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('ui-event', name, data);
}

/** For an error page, the address that failed to load (kept in its query string). */
function errorTarget(url) {
  if (!url || !url.startsWith(ERROR_URL)) return null;
  try { return new URL(url).searchParams.get('url') || null; } catch { return null; }
}
const onErrorPage = (t) => Boolean(errorTarget(t.url));
const restorableUrl = (t) => errorTarget(t.url) || t.url;
const displayUrl = (t) => errorTarget(t.url) || (isNewTab(t.url) ? '' : t.url);

/**
 * Chromium keeps a history entry for a URL that failed to load. Drop it (and older
 * error pages for the same URL) so Back leaves the error page instead of retrying.
 */
function pruneFailedEntries(wc, failedUrl) {
  const h = wc.navigationHistory;
  if (!h || typeof h.getAllEntries !== 'function' || typeof h.removeEntryAtIndex !== 'function') return;
  const entries = h.getAllEntries();
  for (let i = h.getActiveIndex() - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    if (entry.url !== failedUrl && errorTarget(entry.url) !== failedUrl) break;
    h.removeEntryAtIndex(i);
  }
}

function tabTitle(t) {
  if (t.title) return t.title;
  if (isNewTab(t.url)) return 'New Tab';
  const url = displayUrl(t);
  try { return new URL(url).host || url; } catch { return url || 'Untitled'; }
}

const themeTokens = () => theme.tokens(settings(), nativeTheme.shouldUseDarkColors);

/** Height of the title-bar row (where the window buttons sit). Keep in sync with ui.css. */
function topRowHeight() {
  const s = settings();
  if (s.tabsPosition === 'side') return s.compact ? 40 : 46;
  return s.compact ? 36 : 42;
}

function applyWindowTheme() {
  if (!win || win.isDestroyed()) return;
  const t = themeTokens();
  win.setBackgroundColor(t.field);
  win.setTitleBarOverlay({ color: t.field, symbolColor: t.ink, height: topRowHeight() });
  if (loaderView) loaderView.setBackgroundColor(t.surface);
}

// Tab state is pushed to the toolbar UI, at most once per tick.
let statePending = false;
function pushState() {
  if (statePending) return;
  statePending = true;
  setImmediate(() => {
    statePending = false;
    if (!ui || ui.webContents.isDestroyed()) return;
    const snap = snapshot();
    ui.webContents.send('state', snap);
    const small = { theme: snap.theme, motion: snap.settings.motion, claudeOpen, claudeSide: snap.settings.claudeSide };
    for (const v of [loaderView, claudeBtn]) if (v && !v.webContents.isDestroyed()) v.webContents.send('state', small);
    const t = activeTab();
    if (win && !win.isDestroyed()) win.setTitle(t ? `${tabTitle(t)} - ${APP_NAME}` : APP_NAME);
  });
}

function snapshot() {
  const t = activeTab();
  let nav = {};
  if (t && !t.wc.isDestroyed()) {
    const h = navHistory(t.wc);
    const url = displayUrl(t);
    nav = {
      url,
      error: onErrorPage(t),
      canGoBack: h.canGoBack(),
      canGoForward: h.canGoForward(),
      loading: t.loading,
      zoom: Math.round(t.wc.getZoomFactor() * 100),
      bookmarked: store.bookmarks.some((b) => b.url === url),
      blocked: blockedCount(t),
      blocker: !settings().blockTrackers ? 'off' : store.trackerAllow.includes(hostOf(t.wc.getURL())) ? 'allowed' : 'on',
      private: !!t.private,
      logins: tabOrigin(t) ? loginsFor(tabOrigin(t)).length : 0,
      tor: t.private && store.tor ? torState.status : null,
      torProgress: torState.progress || 0,
      maxPrivacy: settings().maxPrivacy,
    };
  }
  return {
    activeId,
    nav,
    searchName: SEARCH_NAME,
    bookmarks: store.bookmarks,
    showBookmarksBar: settings().showBookmarksBar,
    settings: settings(),
    theme: themeTokens(),
    topHeight: topRowHeight(),
    claudeOpen,
    update: ['ready', 'available'].includes(updateState.status) ? { version: updateState.version, download: updateState.status === 'available' } : null,
    split: splitShowing() ? { ratio: split.ratio, gap: SPLIT_GAP, side: split.ids[0] === activeId ? 'left' : 'right', ids: split.ids } : null,
    splitIds: split ? split.ids : [],
    account: store.account ? { name: store.account.name, status: syncState.status } : null,
    remoteTabs: (store.devices || []).flatMap((d) => (d.tabs || []).slice(0, 20).map((x) => ({ ...x, device: d.name }))).slice(0, 60),
    tabs: order.map((id) => {
      const tab = tabs.get(id);
      const alive = !tab.wc.isDestroyed();
      return {
        id,
        title: tabTitle(tab),
        url: displayUrl(tab),
        favicon: tab.favicon,
        loading: tab.loading,
        unseen: !!tab.unseen,
        pinned: !!tab.pinned,
        private: !!tab.private,
        sleeping: !!tab.sleeping,
        audible: alive && tab.wc.isCurrentlyAudible(),
        muted: alive && tab.wc.isAudioMuted(),
      };
    }),
  };
}

// The chrome view fills the window behind everything; the page floats in the area the chrome
// leaves free (`insets`), with rounded corners. Loader, Claude panel and button sit above it.

function pageRect() {
  const [width, height] = win.getContentSize();
  if (htmlFullscreen) return { x: 0, y: 0, width, height };
  return {
    x: insets.left,
    y: insets.top,
    width: Math.max(0, width - insets.left - insets.right),
    height: Math.max(0, height - insets.top - insets.bottom),
  };
}
const pageRadius = () => (htmlFullscreen || !settings().floatingPage ? 0 : 12);
const setRadius = (view, r) => { if (typeof view.setBorderRadius === 'function') view.setBorderRadius(r); };

function claudeButtonRect(r = pageRect()) {
  const left = settings().claudeSide === 'left';
  return {
    x: left ? r.x - 2 : r.x + r.width - CLAUDE_BUTTON + 2,
    y: r.y + r.height - CLAUDE_BUTTON + 2,
    width: CLAUDE_BUTTON,
    height: CLAUDE_BUTTON,
  };
}

function claudePanelRect(r = pageRect()) {
  const b = claudeButtonRect(r);
  const width = Math.max(280, Math.min(440, r.width - 32));
  const top = b.y + 8; // where the old 64px view started: the panel sits just above the button
  const height = Math.max(240, Math.min(760, top - r.y - 12));
  const left = settings().claudeSide === 'left';
  return { x: left ? r.x + 16 : r.x + r.width - width - 16, y: top - height + 2, width, height };
}

const splitShowing = () => !!split && split.ids.includes(activeId) && !htmlFullscreen;
const splitPartner = (id) => (split && split.ids.includes(id) ? split.ids.find((x) => x !== id) : null);

/** Where a tab's page goes: the whole page area, or its half of a split. */
function tabRect(t) {
  const r = pageRect();
  if (!t || !splitShowing() || !split.ids.includes(t.id)) return r;
  const leftW = Math.round((r.width - SPLIT_GAP) * split.ratio);
  return split.ids[0] === t.id
    ? { x: r.x, y: r.y, width: leftW, height: r.height }
    : { x: r.x + leftW + SPLIT_GAP, y: r.y, width: Math.max(0, r.width - leftW - SPLIT_GAP), height: r.height };
}

function layout() {
  if (!win || win.isDestroyed()) return;
  const [width, height] = win.getContentSize();
  ui.setVisible(!htmlFullscreen);
  ui.setBounds({ x: 0, y: 0, width, height });
  const r = pageRect();
  const radius = pageRadius();
  const t = activeTab();
  if (t) { t.view.setBounds(tabRect(t)); setRadius(t.view, radius); }
  const partner = splitShowing() ? tabs.get(splitPartner(activeId)) : null;
  if (partner) { partner.view.setVisible(true); partner.view.setBounds(tabRect(partner)); setRadius(partner.view, radius); }
  if (loaderView) { loaderView.setBounds(tabRect(t)); setRadius(loaderView, radius); }
  const showClaude = settings().claudeButton && !htmlFullscreen;
  if (claudeBtn) {
    claudeBtn.setVisible(showClaude);
    claudeBtn.setBounds(claudeButtonRect(r));
  }
  if (claudePanel && !animating.has(claudePanel)) {
    claudePanel.setVisible(claudeOpen && !htmlFullscreen);
    claudePanel.setBounds(claudePanelRect(r));
  }
}

/** Stacking order, bottom to top: chrome, tabs, loader, Claude panel, Claude button (chrome on top while its dropdown is open). */
function restack() {
  if (!win || win.isDestroyed()) return;
  const cv = win.contentView;
  for (const v of [loaderView, claudePanel, claudeBtn]) if (v) cv.addChildView(v);
  if (overlay) cv.addChildView(ui);
  else cv.addChildView(ui, 0);
}

// Smooth view movement (views can't be CSS-animated): ease bounds over a few frames.
const animating = new Map();
function animateBounds(view, from, to, ms, done) {
  clearInterval(animating.get(view));
  if (settings().motion === 'off') { view.setBounds(to); animating.delete(view); done?.(); return; }
  const duration = settings().motion === 'subtle' ? ms * 0.6 : ms;
  const start = Date.now();
  const ease = (p) => 1 - (1 - p) ** 3;
  const lerp = (a, b, p) => Math.round(a + (b - a) * p);
  const step = () => {
    if (!win || win.isDestroyed()) return clearInterval(animating.get(view));
    const p = Math.min(1, (Date.now() - start) / duration);
    const e = ease(p);
    view.setBounds({ x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), width: lerp(from.width, to.width, e), height: lerp(from.height, to.height, e) });
    if (p >= 1) { clearInterval(animating.get(view)); animating.delete(view); done?.(); }
  };
  animating.set(view, setInterval(step, 12));
  step();
}

// ---------------------------------------------------------------------------
// Page loader: the Waypoint logo animation over a page until it has content
// ---------------------------------------------------------------------------

let loaderShownAt = 0;
let loaderTimer = null;

function wantsLoader() {
  const t = activeTab();
  return !!(t && settings().loadingScreen && t.loading && t.blank && !htmlFullscreen && !t.wc.isDestroyed());
}

function updateLoader() {
  if (!loaderView) return;
  clearTimeout(loaderTimer);
  const shown = loaderView.getVisible();
  if (wantsLoader()) {
    if (!shown) {
      loaderView.setBounds(pageRect());
      setRadius(loaderView, pageRadius());
      loaderView.setVisible(true);
      loaderView.webContents.send('ui-event', 'show');
      loaderShownAt = Date.now();
    }
    return;
  }
  if (!shown) return;
  // Once shown, stay long enough for the dot to start turning into the logo.
  const wait = loaderShownAt + 550 - Date.now();
  if (wait > 0) { loaderTimer = setTimeout(updateLoader, wait); return; }
  loaderView.webContents.send('ui-event', 'hide');
  loaderTimer = setTimeout(() => { if (!wantsLoader()) loaderView.setVisible(false); }, 200);
}

// ---------------------------------------------------------------------------
// Claude: floating button + panel
// ---------------------------------------------------------------------------

function ensureClaudePanel() {
  if (claudePanel) return claudePanel;
  claudePanel = new WebContentsView({ webPreferences: { contextIsolation: true, sandbox: true, spellcheck: true } });
  claudePanel.setBackgroundColor(themeTokens().surface);
  setRadius(claudePanel, 16);
  claudePanel.setVisible(false);
  win.contentView.addChildView(claudePanel);
  const wc = claudePanel.webContents;
  // Sign-in popups (Google, Apple, SSO) need a real popup window; other links open as tabs.
  wc.setWindowOpenHandler(({ url, features }) => {
    if (/^https:\/\/(accounts\.google\.com|appleid\.apple\.com|claude\.ai|[^/]*\.claude\.ai)\//i.test(url) && features) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, autoHideMenuBar: true } };
    }
    createTab(url);
    return { action: 'deny' };
  });
  wc.on('before-input-event', (event, input) => { if (handleShortcut(input)) event.preventDefault(); });
  wc.on('context-menu', (_e, p) => showPanelMenu(wc, p));
  wc.loadURL(CLAUDE_URL).catch(() => {});
  restack();
  return claudePanel;
}

function setClaude(open, prompt) {
  if (!win) return;
  const panel = ensureClaudePanel();
  if (prompt) panel.webContents.loadURL(`${CLAUDE_URL}?q=${encodeURIComponent(prompt)}`).catch(() => {});
  if (open === claudeOpen) { if (open) panel.webContents.focus(); return; }
  claudeOpen = open;
  const to = claudePanelRect();
  const b = claudeButtonRect();
  const from = { x: settings().claudeSide === 'left' ? b.x : b.x + b.width - 40, y: b.y, width: 40, height: 40 };
  if (open) {
    panel.setBounds(from);
    panel.setVisible(true);
    restack();
    animateBounds(panel, from, to, 220, () => panel.webContents.focus());
  } else {
    animateBounds(panel, panel.getBounds(), from, 160, () => { if (!claudeOpen) panel.setVisible(false); });
    activeTab()?.wc.focus();
  }
  if (claudeBtn) claudeBtn.webContents.send('ui-event', 'open', claudeOpen);
  pushState();
}
const toggleClaude = () => setClaude(!claudeOpen);

function showPanelMenu(wc, p) {
  const items = [];
  if (p.linkURL) items.push({ label: 'Open link in new tab', click: () => createTab(p.linkURL) }, { label: 'Copy link address', click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' });
  if (p.isEditable) items.push({ label: 'Cut', enabled: p.editFlags.canCut, click: () => wc.cut() }, { label: 'Paste', enabled: p.editFlags.canPaste, click: () => wc.paste() });
  if (p.selectionText.trim() || p.isEditable) items.push({ label: 'Copy', enabled: p.editFlags.canCopy, click: () => wc.copy() });
  items.push({ type: 'separator' }, { label: 'Open Claude in a tab', click: () => { createTab(wc.getURL()); setClaude(false); } },
    { label: 'Reload', click: () => wc.reload() }, { label: 'Close panel', click: () => setClaude(false) });
  Menu.buildFromTemplate(items).popup({ window: win });
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

const TAB_PREFERENCES = { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true,
  preload: path.join(__dirname, 'tab-preload.js') }; // sign-in detection and password filling only

// ---------------------------------------------------------------------------
// Private tabs share one in-memory session: cookies, storage and cache never touch
// the disk, and they are wiped when the last private tab closes. With Tor turned on,
// that session goes through Tor.
// ---------------------------------------------------------------------------

const PRIVATE_NEWTAB_URL = `${NEWTAB_URL}?private`;
let privateSes = null;
let privateReady = Promise.resolve();

function privateSession() {
  if (privateSes) return privateSes;
  privateSes = session.fromPartition('waypoint-private'); // no "persist:" prefix: memory only
  privateSes.protocol.handle('waypoint', handleInternal);
  setupSession(privateSes);
  privateReady = applyTor();
  return privateSes;
}

const tabPrefs = (priv) => (priv ? { ...TAB_PREFERENCES, session: privateSession() } : TAB_PREFERENCES);

function wipePrivateIfDone() {
  if (!privateSes || [...tabs.values()].some((t) => t.private)) return;
  privateSes.clearStorageData().catch(() => {});
  privateSes.clearCache().catch(() => {});
  privateSes.clearAuthCache().catch(() => {});
}

const newPrivateTab = (url) => createTab(url || PRIVATE_NEWTAB_URL, { private: true, index: activeId == null ? undefined : order.indexOf(activeId) + 1 });

function setWebRtcPolicy(t) {
  if (t.wc.isDestroyed()) return;
  // Stops scripts finding your real IP address through WebRTC (video-call plumbing).
  t.wc.setWebRTCIPHandlingPolicy(t.private || settings().maxPrivacy ? 'disable_non_proxied_udp' : 'default');
}

// ---------------------------------------------------------------------------
// Tor for private tabs: uses Tor running on this PC (Tor Browser or the Tor service).
// ---------------------------------------------------------------------------

let torState = { status: 'off', port: 0 }; // off | checking | starting | on | missing

// Waypoint's own Tor: the Tor Project's engine, shipped in resources/tor and started hidden
// when a Tor tab needs it (unless Tor Browser or the Tor service is already running).
const ownTor = { proc: null, port: 0, progress: 0 };

function torEngine() {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'build');
  const exe = path.join(base, 'tor', 'tor', 'tor.exe');
  return fs.existsSync(exe) ? exe : null;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = require('node:net').createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => { const { port } = srv.address(); srv.close(() => resolve(port)); });
  });
}

// Tabs that opened before Tor finished connecting wait on this instead of failing.
let torReadyWaiters = [];
function whenTorReady(timeoutMs = 120000) {
  if (!store.tor) return Promise.resolve(false);
  if (torState.status === 'on') return Promise.resolve(true);
  if (torState.status === 'missing' || torState.status === 'off') return Promise.resolve(false);
  return new Promise((resolve) => {
    const w = { resolve };
    w.timer = setTimeout(() => { torReadyWaiters = torReadyWaiters.filter((x) => x !== w); resolve(false); }, timeoutMs);
    torReadyWaiters.push(w);
  });
}
function settleTorReady(ok) {
  const ws = torReadyWaiters;
  torReadyWaiters = [];
  for (const w of ws) { clearTimeout(w.timer); w.resolve(ok); }
}

function updateOwnTorState() {
  if (!torState.own) return;
  const wasReady = torState.status === 'on';
  torState = { ...torState, status: ownTor.progress >= 100 ? 'on' : 'starting', progress: ownTor.progress };
  if (!wasReady && torState.status === 'on') settleTorReady(true); // bootstrap just finished
  pushState();
}

async function startOwnTor() {
  if (ownTor.proc) return ownTor.port;
  const exe = torEngine();
  if (!exe) return 0;
  const root = path.dirname(path.dirname(exe));
  const port = await freePort();
  const controlPort = await freePort();
  const dataDir = path.join(app.getPath('userData'), 'tor');
  fs.mkdirSync(dataDir, { recursive: true });
  const { spawn } = require('node:child_process');
  const proc = spawn(exe, [
    '--SocksPort', `127.0.0.1:${port}`,
    // A control port, authenticated by a cookie file only this PC can read, lets Waypoint ask
    // Tor for a fresh circuit ("new identity") without restarting it.
    '--ControlPort', `127.0.0.1:${controlPort}`,
    '--CookieAuthentication', '1',
    '--DataDirectory', dataDir,
    '--GeoIPFile', path.join(root, 'data', 'geoip'),
    '--GeoIPv6File', path.join(root, 'data', 'geoip6'),
    '--ClientOnly', '1',
    '--AvoidDiskWrites', '1',
    '--Log', 'notice stdout',
    '__OwningControllerProcess', String(process.pid), // Tor quits if Waypoint ever dies
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  ownTor.proc = proc;
  ownTor.port = port;
  ownTor.controlPort = controlPort;
  ownTor.dataDir = dataDir;
  ownTor.progress = 0;
  const listening = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 20000);
    let buf = '';
    proc.stdout.on('data', (d) => {
      buf += d;
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        if (/Opened Socks listener/i.test(line)) { clearTimeout(timer); resolve(true); }
        const m = line.match(/Bootstrapped (\d+)%/);
        if (m) { ownTor.progress = Number(m[1]); updateOwnTorState(); }
      }
    });
    proc.once('error', () => { clearTimeout(timer); resolve(false); });
    proc.once('exit', () => { clearTimeout(timer); resolve(false); });
  });
  proc.once('exit', () => {
    if (ownTor.proc !== proc) return;
    ownTor.proc = null;
    ownTor.port = 0;
    ownTor.progress = 0;
    if (store.tor && torState.own) { torState = { ...torState, status: 'missing' }; pushState(); }
    settleTorReady(false); // Tor died: stop anything waiting for it
  });
  if (!(await listening)) { stopOwnTor(); return 0; }
  return port;
}

function stopOwnTor() {
  const p = ownTor.proc;
  ownTor.proc = null;
  ownTor.port = 0;
  ownTor.controlPort = 0;
  ownTor.progress = 0;
  settleTorReady(false);
  if (p && p.exitCode == null) p.kill();
}
app.on('will-quit', stopOwnTor);

// Ask Tor for a brand-new circuit over the control port (authenticated by its cookie file),
// so the next pages come through fresh relays and a new exit IP. Returns true on success.
function torNewIdentity() {
  return new Promise((resolve) => {
    if (!ownTor.proc || !ownTor.controlPort) return resolve(false);
    let cookie;
    try { cookie = fs.readFileSync(path.join(ownTor.dataDir, 'control_auth_cookie')).toString('hex'); }
    catch { return resolve(false); }
    const sock = require('node:net').connect(ownTor.controlPort, '127.0.0.1');
    let buf = '';
    let done = false;
    const finish = (ok) => { if (done) return; done = true; try { sock.end(); } catch { /* closed */ } resolve(ok); };
    const timer = setTimeout(() => finish(false), 8000);
    sock.on('connect', () => sock.write(`AUTHENTICATE ${cookie}\r\n`));
    sock.on('data', (d) => {
      buf += d.toString();
      if (/^5\d\d/.test(buf)) { clearTimeout(timer); return finish(false); } // auth or command error
      if (!buf.includes('SIGNAL')) {
        if (/^250/.test(buf)) { buf = 'SIGNAL'; sock.write('SIGNAL NEWNYM\r\n'); }
      } else if (/250\s*OK\s*$/m.test(buf)) {
        clearTimeout(timer); finish(true);
      }
    });
    sock.on('error', () => { clearTimeout(timer); finish(false); });
    sock.on('close', () => { clearTimeout(timer); finish(done); });
  });
}

async function newTorIdentity() {
  if (!(store.tor && torState.own && ownTor.proc)) return false;
  const ok = await torNewIdentity();
  if (ok && privateSes) await privateSes.closeAllConnections(); // drop old circuits' connections
  return ok;
}

async function applyTor() {
  const ses = privateSes;
  if (!store.tor) {
    stopOwnTor();
    torState = { status: 'off', port: 0 };
    settleTorReady(false);
    if (ses) { await ses.setProxy({ mode: 'direct' }); await ses.closeAllConnections(); }
    pushState();
    return torState;
  }
  // Fail closed: private tabs point at Tor before we know it's there, so nothing leaks around it.
  if (ses) await ses.setProxy({ proxyRules: `socks5://127.0.0.1:${torState.port || 9150}` });
  torState = { ...torState, status: 'checking' };
  pushState();
  // Tor Browser or the Tor service already running? Use it. Otherwise start our own.
  let port = ownTor.proc ? 0 : await privacy.findTor();
  let own = false;
  if (!port) { port = await startOwnTor(); own = !!port; }
  if (ses) {
    await ses.setProxy({ proxyRules: `socks5://127.0.0.1:${port || 9150}` });
    await ses.closeAllConnections();
  }
  torState = own
    ? { status: ownTor.progress >= 100 ? 'on' : 'starting', port, own: true, progress: ownTor.progress }
    : { status: port ? 'on' : 'missing', port, own: false, progress: port ? 100 : 0 };
  if (torState.status === 'on') settleTorReady(true);
  else if (torState.status === 'missing') settleTorReady(false);
  pushState();
  return torState;
}

async function setTor(on) {
  store.tor = !!on;
  saveSoon();
  privateReady = applyTor();
  const st = await privateReady;
  for (const t of tabs.values()) {
    if (t.private && !t.sleeping && /^https?:/.test(t.wc.getURL())) t.wc.reload();
  }
  return st;
}

async function openOnion(url) {
  if (!store.tor) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      title: 'Open with Tor',
      message: 'Sites ending in .onion only work through Tor',
      detail: 'Waypoint can open them in a private tab that goes through its built-in Tor. Connecting takes a few seconds the first time.',
      buttons: ['Turn on Tor and open', 'Cancel'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response !== 0) return;
    await setTor(true);
  }
  newPrivateTab(url);
}

function createTab(url = NEWTAB_URL, { activate = true, index, adopt, pinned, private: priv } = {}) {
  const id = nextTabId++;
  if (priv && (!url || url === NEWTAB_URL)) url = PRIVATE_NEWTAB_URL;
  if (priv && store.tor && torState.status === 'missing') privateReady = applyTor(); // maybe it's running now
  const view = adopt
    ? new WebContentsView({ webContents: adopt })
    : new WebContentsView({ webPreferences: tabPrefs(priv) });
  view.setBackgroundColor(isNewTab(url) ? themeTokens().field : themeTokens().surface);
  view.setVisible(false);
  setRadius(view, pageRadius());
  win.contentView.addChildView(view);
  restack(); // loader, Claude and an open dropdown stay above pages

  const tab = { id, view, wc: view.webContents, url: url || '', title: '', favicon: null,
    loading: !!adopt, blank: !url?.startsWith('waypoint:'), pinned: !!pinned, historyEntry: null, private: !!priv };
  tabs.set(id, tab);
  const firstUnpinned = order.findIndex((x) => !tabs.get(x).pinned);
  const pinnedCount = firstUnpinned < 0 ? order.length : firstUnpinned;
  let at = index == null ? order.length : Math.max(0, Math.min(index, order.length));
  at = tab.pinned ? Math.min(at, pinnedCount) : Math.max(at, pinnedCount);
  order.splice(at, 0, id);
  wireTab(tab);
  if (!adopt) {
    const go = () => { if (!tab.wc.isDestroyed()) tab.wc.loadURL(url).catch(() => { /* reported through did-fail-load */ }); };
    if (priv) privateReady.then(go, go); else go(); // a private tab waits until Tor is wired up
  }

  if (activate || activeId == null) activateTab(id);
  else pushState();
  return tab;
}

function activateTab(id, { focus = true } = {}) {
  const t = tabs.get(id);
  if (!t) return;
  const prev = activeTab();
  if (prev && prev !== t) {
    lastActiveId = prev.id;
    // Moving between the two halves of a split keeps both on screen.
    const stayVisible = split && split.ids.includes(prev.id) && split.ids.includes(id);
    if (!stayVisible) prev.view.setVisible(false);
    const oldPartner = tabs.get(splitPartner(prev.id));
    if (oldPartner && oldPartner !== t && !split.ids.includes(id)) oldPartner.view.setVisible(false);
    if (!prev.wc.isDestroyed()) prev.wc.stopFindInPage('clearSelection');
    sendUI('close-find');
  }
  if (prev && prev !== t) prev.lastSeen = Date.now();
  activeId = id;
  t.lastSeen = Date.now();
  t.unseen = false;
  if (t.sleeping) wakeTab(t);
  const partnerToWake = tabs.get(splitPartner(id));
  if (partnerToWake?.sleeping) wakeTab(partnerToWake);
  t.view.setVisible(true);
  layout();
  updateLoader();
  if (focus) {
    if (isNewTab(t.url)) focusAddress();
    else t.wc.focus();
  }
  pushState();
}

// ---------- Sleeping tabs ----------
// A tab you haven't looked at for a while lets go of its page (and the memory and CPU
// that page uses). It keeps its title, icon and back/forward history, and wakes up
// where it was when you click it.
const SLEEP_URL = 'waypoint://sleep/';

function canSleep(t) {
  if (!t || t.sleeping || t.wc.isDestroyed() || t.id === activeId || t.pinned || t.loading) return false;
  if (splitShowing() && split.ids.includes(t.id)) return false;
  if (!/^https?:/.test(t.url) || t.wc.isCurrentlyAudible() || t.wc.isDevToolsOpened()) return false;
  return true;
}

function sleepTab(t) {
  if (!canSleep(t)) return false;
  const h = t.wc.navigationHistory;
  t.sleeping = { entries: h.getAllEntries(), index: h.getActiveIndex(), zoom: t.wc.getZoomFactor() };
  t.darkCss = null;
  t.blocked = null;
  t.wc.loadURL(SLEEP_URL).catch(() => {});
  pushState();
  return true;
}

function wakeTab(t) {
  const s = t.sleeping;
  if (!s) return;
  t.sleeping = null;
  t.blank = true; // the logo loader covers the page while it comes back
  // History can only be restored into a page that hasn't loaded anything yet,
  // so the tab gets a fresh page and the old placeholder is closed.
  const old = t.view;
  const muted = !old.webContents.isDestroyed() && old.webContents.isAudioMuted();
  const view = new WebContentsView({ webPreferences: tabPrefs(t.private) });
  view.setBackgroundColor(themeTokens().surface);
  view.setVisible(old.getVisible());
  view.setBounds(old.getBounds());
  setRadius(view, pageRadius());
  win.contentView.addChildView(view);
  t.view = view;
  t.wc = view.webContents;
  t.wc.setAudioMuted(muted);
  wireTab(t);
  win.contentView.removeChildView(old);
  if (!old.webContents.isDestroyed()) old.webContents.close();
  restack();
  const fallback = () => t.wc.loadURL(t.url).catch(() => {});
  if (s.entries?.length) {
    t.wc.navigationHistory.restore({ entries: s.entries, index: s.index })
      .then(() => { if (s.zoom && s.zoom !== 1) t.wc.setZoomFactor(s.zoom); })
      .catch((err) => { t.wakeError = String(err?.message || err); fallback(); });
  } else fallback();
  pushState();
}

function sleepIdleTabs(force = false) {
  const minutes = Number(settings().sleepTabs);
  if (!force && !minutes) return 0;
  let n = 0;
  for (const t of tabs.values()) {
    if (!force && Date.now() - (t.lastSeen || 0) < minutes * 60_000) continue;
    if (sleepTab(t)) n += 1;
  }
  return n;
}
setInterval(() => { if (win) sleepIdleTabs(); }, 60_000);

// ---------- Split view ----------
function splitWith(otherId) {
  const t = activeTab();
  const other = tabs.get(otherId);
  if (!t || !other || other === t) return;
  if (split) { for (const id of split.ids) if (id !== t.id && id !== otherId) tabs.get(id)?.view.setVisible(false); }
  split = { ids: [t.id, otherId], ratio: split?.ratio || 0.5 };
  layout();
  restack();
  pushState();
}

function splitWithNewTab() {
  const t = activeTab();
  if (!t) return;
  const fresh = createTab(NEWTAB_URL, { activate: false, index: order.indexOf(t.id) + 1 });
  splitWith(fresh.id);
  activateTab(fresh.id);
}

function unsplit() {
  if (!split) return;
  for (const id of split.ids) if (id !== activeId) tabs.get(id)?.view.setVisible(false);
  split = null;
  layout();
  pushState();
}

function toggleSplit() {
  if (splitShowing()) return unsplit();
  const recent = lastActiveId && tabs.has(lastActiveId) && lastActiveId !== activeId ? lastActiveId : null;
  if (recent) splitWith(recent);
  else splitWithNewTab();
}

function swapSplit() {
  if (!split) return;
  split.ids.reverse();
  split.ratio = 1 - split.ratio;
  layout();
  pushState();
}

function setSplitRatio(ratio) {
  if (!split) return;
  split.ratio = Math.max(0.2, Math.min(0.8, Number(ratio) || 0.5));
  layout();
  pushState();
}

function togglePin(id) {
  const t = tabs.get(id);
  if (!t) return;
  t.pinned = !t.pinned;
  order.splice(order.indexOf(id), 1);
  const firstUnpinned = order.findIndex((x) => !tabs.get(x).pinned);
  order.splice(firstUnpinned < 0 ? order.length : firstUnpinned, 0, id);
  pushState();
}

async function screenshot() {
  const t = activeTab();
  if (!t || t.wc.isDestroyed()) return;
  const image = await t.wc.capturePage();
  clipboard.writeImage(image);
  const dir = path.join(app.getPath('pictures'), 'Waypoint');
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '.');
  const file = path.join(dir, `Waypoint ${stamp}.png`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, image.toPNG());
    const id = nextDownloadId++;
    const info = { id, name: path.basename(file), state: 'completed', received: fs.statSync(file).size, total: 0, path: file, note: 'Screenshot · copied' };
    downloads.set(id, info);
    sendUI('download', info);
  } catch (err) {
    console.error('Could not save screenshot:', err);
  }
}

let closeTabActivate = null; // closing one half of a split moves you to the other half
function closeTab(id) {
  const t = tabs.get(id);
  if (!t) return;
  const index = order.indexOf(id);
  if (!isNewTab(t.url) && !t.private) {
    closedTabs.push({ url: restorableUrl(t), index });
    if (closedTabs.length > 25) closedTabs.shift();
  }
  if (split && split.ids.includes(id)) {
    const partner = tabs.get(splitPartner(id));
    split = null;
    if (partner && activeId !== id) partner.view.setVisible(partner.id === activeId);
    if (partner && activeId === id) { closeTabActivate = partner.id; }
  }
  if (lastActiveId === id) lastActiveId = null;
  order.splice(index, 1);
  tabs.delete(id);
  if (t.private) setImmediate(wipePrivateIfDone);
  else syncSoon(); // open tabs are part of what syncs
  if (win && !win.isDestroyed()) win.contentView.removeChildView(t.view);
  if (!t.wc.isDestroyed()) t.wc.close();

  if (order.length === 0) {
    activeId = null;
    if (win && !win.isDestroyed()) win.close();
    return;
  }
  if (activeId === id) {
    activeId = null;
    const next = closeTabActivate && tabs.has(closeTabActivate) ? closeTabActivate : order[Math.min(index, order.length - 1)];
    closeTabActivate = null;
    activateTab(next);
  } else {
    pushState();
  }
}

function moveTab(id, toIndex) {
  const from = order.indexOf(id);
  if (from < 0) return;
  order.splice(from, 1);
  let to = Number(toIndex) || 0;
  if (to > from) to -= 1;
  // Pinned tabs stay together at the start.
  const firstUnpinned = order.findIndex((x) => !tabs.get(x).pinned);
  const pinnedCount = firstUnpinned < 0 ? order.length : firstUnpinned;
  to = tabs.get(id).pinned ? Math.min(to, pinnedCount) : Math.max(to, pinnedCount);
  order.splice(Math.max(0, Math.min(to, order.length)), 0, id);
  pushState();
}

function cycleTab(step) {
  if (order.length < 2) return;
  const i = order.indexOf(activeId);
  activateTab(order[(i + step + order.length) % order.length]);
}

function selectTabNumber(n) {
  const id = n === 9 ? order[order.length - 1] : order[n - 1];
  if (id) activateTab(id);
}

function reopenClosedTab() {
  const last = closedTabs.pop();
  if (last) createTab(last.url, { index: last.index });
}

function reloadTab(t, ignoreCache = false) {
  if (!t) return;
  if (t.sleeping) return void wakeTab(t);
  if (onErrorPage(t)) t.wc.loadURL(errorTarget(t.url)).catch(() => {});
  else if (ignoreCache) t.wc.reloadIgnoringCache();
  else t.wc.reload();
}

function zoomTab(t, direction) {
  if (!t) return;
  const current = t.wc.getZoomFactor();
  let next = 1;
  if (direction > 0) next = ZOOM_STEPS.find((z) => z > current + 0.001) ?? current;
  if (direction < 0) next = [...ZOOM_STEPS].reverse().find((z) => z < current - 0.001) ?? current;
  t.wc.setZoomFactor(next);
  pushState();
}

function recordVisit(t, url) {
  t.historyEntry = null;
  if (t.private || !/^https?:/i.test(url)) return; // private tabs leave no history
  const entry = { url, title: '', favicon: null, time: Date.now() };
  store.history.push(entry);
  if (store.history.length > MAX_HISTORY) store.history.splice(0, store.history.length - MAX_HISTORY);
  t.historyEntry = entry;
  saveSoon();
}

function wireTab(t) {
  setWebRtcPolicy(t);
  wirePasswords(t);
  const wc = t.wc;

  // Links that open a new window (target=_blank, window.open, middle-click) become tabs.
  // The new page is created by Chromium so it keeps its opener (needed by sign-in popups).
  wc.setWindowOpenHandler(({ url, disposition }) => {
    if (privacy.isOnion(url) && !(t.private && store.tor)) { openOnion(url); return { action: 'deny' }; }
    return {
    action: 'allow',
    createWindow: (options) => createTab(url, {
      adopt: options.webContents,
      private: t.private,
      activate: disposition !== 'background-tab',
      index: order.indexOf(t.id) + 1,
    }).wc,
    };
  });

  // The logo loader covers a page from the start of a navigation to a new document until
  // that document is ready (not for Waypoint's own pages, which load instantly).
  const ready = () => { if (t.blank) { t.blank = false; if (t.id === activeId) updateLoader(); } };
  wc.on('did-start-navigation', (details) => {
    if (!details.isMainFrame || details.isSameDocument || details.url.startsWith('waypoint:')) return;
    t.blank = true;
    if (t.id === activeId) {
      clearTimeout(t.loaderDelay);
      t.loaderDelay = setTimeout(updateLoader, 140); // fast pages never show it
    }
  });
  wc.on('did-start-navigation', (details) => {
    if (!details.isMainFrame || details.isSameDocument) return;
    t.darkCss = null;
    t.blocked = null;
  });
  // A link to a .onion site (e.g. from search) can't load without Tor. Catch the click and
  // reopen it in a Tor tab, unless this tab is already a private Tor tab.
  wc.on('will-navigate', (e, url) => {
    if (privacy.isOnion(url) && !(t.private && store.tor)) {
      e.preventDefault();
      openOnion(url);
    }
  });
  wc.on('dom-ready', () => { applyDarkWeb(t).finally(ready); });
  wc.on('focus', () => { if (t.id !== activeId && splitShowing() && split.ids.includes(t.id)) activateTab(t.id, { focus: false }); });
  wc.on('did-fail-load', ready);

  wc.on('did-start-loading', () => { if (t.sleeping) return; t.loading = true; pushState(); });
  wc.on('did-stop-loading', () => {
    ready();
    t.loading = false;
    if (t.sleeping) return;
    // A tab that finishes loading in the background stays lit until it is visited.
    if (t.quiet) t.quiet = false;
    else if (t.id !== activeId) t.unseen = true;
    pushState();
  });

  wc.on('did-navigate', (_e, url) => {
    if (t.sleeping) return;
    t.url = url;
    t.title = '';
    t.favicon = null;
    const failed = errorTarget(url);
    if (failed) pruneFailedEntries(wc, failed);
    recordVisit(t, url);
    pushState();
  });

  wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
    if (!isMainFrame || t.sleeping) return;
    t.url = url;
    pushState();
  });

  wc.on('page-title-updated', (_e, title) => {
    if (t.sleeping) return;
    t.title = title;
    if (t.historyEntry && t.historyEntry.url === t.url) { t.historyEntry.title = title; saveSoon(); }
    pushState();
  });

  wc.on('page-favicon-updated', (_e, favicons) => {
    if (t.sleeping) return;
    t.favicon = favicons.find((f) => f && f !== 'data:,') || null; // "data:," means "no icon"
    if (t.historyEntry && t.historyEntry.url === t.url) t.historyEntry.favicon = t.favicon;
    pushState();
  });

  wc.on('did-fail-load', (_e, code, description, url, isMainFrame) => {
    if (t.sleeping) return;
    if (!isMainFrame || code === -3 || url.startsWith(ERROR_URL)) return; // -3: aborted
    if (httpsFallback(t, url)) return;
    // A Tor tab that failed only because Tor hadn't finished connecting: wait for Tor, then
    // load the page itself instead of making the person retry by hand. Onion lookups are slow.
    if (t.private && store.tor && torState.status !== 'on' && !t.torWaiting && TOR_NOT_READY.has(code)) {
      t.torWaiting = true;
      const target = url;
      const q = new URLSearchParams({ url: target, code: String(code), desc: description, tor: 'starting' });
      wc.loadURL(`${ERROR_URL}?${q}`).catch(() => {}); // shows "Tor is still connecting…"
      whenTorReady().then((ok) => {
        t.torWaiting = false;
        if (wc.isDestroyed() || !onErrorPage(t)) return; // person navigated away meanwhile
        if (ok) { wc.loadURL(target).catch(() => {}); return; }
        // Tor didn't connect in time — usually the network is blocking Tor.
        const q2 = new URLSearchParams({ url: target, code: String(code), desc: description, tor: torState.status, torTimeout: '1' });
        wc.loadURL(`${ERROR_URL}?${q2}`).catch(() => {});
      });
      return;
    }
    const query = new URLSearchParams({ url, code: String(code), desc: description });
    if (t.private && store.tor) query.set('tor', torState.status);
    wc.loadURL(`${ERROR_URL}?${query}`).catch(() => {});
  });

  wc.on('render-process-gone', (_e, details) => {
    if (details.reason === 'clean-exit' || wc.isDestroyed()) return;
    wc.loadURL(`${ERROR_URL}?${new URLSearchParams({ url: restorableUrl(t), code: 'crashed', desc: details.reason })}`)
      .catch(() => {});
  });

  wc.on('found-in-page', (_e, result) => {
    if (t.id === activeId) sendUI('find-result', { active: result.activeMatchOrdinal, matches: result.matches });
  });

  wc.on('enter-html-full-screen', () => {
    htmlFullscreen = true;
    win.setFullScreen(true);
    layout();
  });
  wc.on('leave-html-full-screen', () => {
    htmlFullscreen = false;
    win.setFullScreen(false);
    layout();
  });

  wc.on('zoom-changed', (_e, direction) => zoomTab(t, direction === 'in' ? 1 : -1));
  wc.on('audio-state-changed', pushState);
  wc.on('before-input-event', (event, input) => { if (handleShortcut(input)) event.preventDefault(); });
  wc.on('context-menu', (_e, params) => showPageMenu(t, params));
  wc.on('destroyed', () => { if (tabs.has(t.id) && t.wc === wc) closeTab(t.id); }); // e.g. page called window.close()
}

// ---------------------------------------------------------------------------
// Actions shared by shortcuts, menus and the toolbar
// ---------------------------------------------------------------------------

function focusAddress() {
  if (!ui || ui.webContents.isDestroyed()) return;
  ui.webContents.focus();
  sendUI('focus-address');
}

function openFind() {
  if (!ui || htmlFullscreen) return;
  ui.webContents.focus();
  sendUI('open-find');
}

function openUrl(input, where = 'current') {
  let url = toUrl(input);
  if (!url) return;
  const cur = activeTab();
  // Searching from a Tor tab looks through onion sites instead of the web.
  if (cur && cur.private && store.tor && url.startsWith(SEARCH_URL) && !/[?&]onion=/.test(url)) {
    url += '&onion=1';
  }
  if (privacy.isOnion(url) && !(cur && cur.private && store.tor)) return void openOnion(url);
  if (cur && cur.private && where !== 'current') return void newPrivateTab(url);
  if (where === 'background') return void createTab(url, { activate: false, index: order.indexOf(activeId) + 1 });
  if (where === 'foreground') return void createTab(url, { index: order.indexOf(activeId) + 1 });
  const t = activeTab();
  if (!t) return void createTab(url);
  t.wc.loadURL(url).catch(() => {});
  t.wc.focus();
}

function toggleBookmark() {
  const t = activeTab();
  if (!t) return;
  const url = displayUrl(t);
  if (!url || url.startsWith('waypoint:')) return;
  const i = store.bookmarks.findIndex((b) => b.url === url);
  if (i >= 0) removeBookmark(store.bookmarks[i]);
  else store.bookmarks.push({ url, title: tabTitle(t), favicon: t.favicon, added: Date.now() });
  saveSoon();
  pushState();
}

function removeBookmark(b) {
  store.bookmarks = store.bookmarks.filter((x) => x !== b);
  store.removedBookmarks[b.url] = Date.now();
  saveSoon();
  pushState();
}

function toggleBookmarksBar() {
  updateSettings({ showBookmarksBar: !settings().showBookmarksBar });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function updateSettings(patch, { fromSync = false } = {}) {
  if (patch && patch.maxPrivacy === true) patch = { ...patch, blockTrackers: true }; // max privacy includes the blocker
  const before = settings();
  store.settings = cleanSettings(patch, before);
  if (!fromSync) store.settingsUpdated = Date.now();
  applySettings(before);
  saveSoon();
  return settings();
}

/** Light, dark or Windows' choice, except that dark websites mean dark everywhere. */
const themeSourceFor = (s) => (s.darkWeb ? 'dark' : s.mode);

// ---------- Dark websites ----------
// Sites that have their own dark design get it (Waypoint reports a dark preference).
// Light-only sites are turned dark by flipping their colours, then flipping images,
// video and other media back so photos look right.
const DARK_WEB_CSS = `
html { filter: invert(0.92) hue-rotate(180deg) !important; background: #fff !important; }
img, video, picture, canvas, iframe, embed, object, svg image,
[style*="background-image"], [data-waypoint-keep] { filter: invert(1) hue-rotate(180deg) !important; }
picture img { filter: none !important; }
`;
const PAGE_BRIGHTNESS = `(() => {
  const read = (el) => {
    if (!el) return null;
    const m = getComputedStyle(el).backgroundColor.match(/[\\d.]+/g);
    if (!m || (m[3] !== undefined && Number(m[3]) < 0.2)) return null;
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  };
  const fromColorScheme = matchMedia('(prefers-color-scheme: dark)').matches && getComputedStyle(document.documentElement).colorScheme.includes('dark');
  const bg = read(document.body) ?? read(document.documentElement);
  return bg === null ? (fromColorScheme ? 0 : 1) : bg;
})()`;

async function applyDarkWeb(t) {
  if (!t || t.wc.isDestroyed()) return;
  const want = settings().darkWeb && /^(https?|file):/.test(t.wc.getURL());
  if (!want) {
    if (t.darkCss) { const key = t.darkCss; t.darkCss = null; await t.wc.removeInsertedCSS(key).catch(() => {}); }
    return;
  }
  if (t.darkCss) return;
  const brightness = await t.wc.executeJavaScript(PAGE_BRIGHTNESS).catch(() => 1);
  if (brightness < 0.45 || t.wc.isDestroyed() || !settings().darkWeb) return; // already dark
  t.darkCss = await t.wc.insertCSS(DARK_WEB_CSS, { cssOrigin: 'user' }).catch(() => null);
}

// ---------- Tracker blocker helpers ----------
let blockedTotal = 0;
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
function tabByWebContentsId(id) {
  if (id == null) return null;
  for (const t of tabs.values()) if (!t.wc.isDestroyed() && t.wc.id === id) return t;
  return null;
}
let blockedPush = null; // blocked-count updates are batched: a page can block hundreds of requests
function pushStateSoon() {
  if (blockedPush) return;
  blockedPush = setTimeout(() => { blockedPush = null; pushState(); }, 150);
}
const blockedCount = (t) => (t?.blocked ? [...t.blocked.values()].reduce((a, b) => a + b, 0) : 0);

function showShieldMenu() {
  const t = activeTab();
  if (!t || !win) return;
  const host = hostOf(t.wc.getURL());
  const allowed = store.trackerAllow.includes(host);
  const on = settings().blockTrackers;
  const list = t.blocked ? [...t.blocked.entries()].sort((a, b) => b[1] - a[1]) : [];
  const count = blockedCount(t);
  const items = [
    { label: !on ? 'Tracker & ad blocker is off' : allowed ? `Blocker is off for ${host}` : count ? `Blocked ${count} tracker${count === 1 ? '' : 's'} and ads on this page` : 'No trackers found on this page', enabled: false },
    ...list.slice(0, 8).map(([d, n]) => ({ label: `   ${d}${n > 1 ? `  ×${n}` : ''}`, enabled: false })),
    ...(list.length > 8 ? [{ label: `   and ${list.length - 8} more`, enabled: false }] : []),
    { type: 'separator' },
  ];
  if (on && host) {
    items.push(allowed
      ? { label: `Block trackers on ${host}`, click: () => setSiteAllowed(host, false) }
      : { label: `Allow trackers on ${host}`, sublabel: 'Use this if the site doesn’t work right', click: () => setSiteAllowed(host, true) });
  }
  items.push({ label: on ? 'Turn off the blocker everywhere' : 'Turn on the blocker', click: () => updateSettings({ blockTrackers: !on }) });
  items.push({ label: `${blockedTotal.toLocaleString()} blocked since Waypoint started`, enabled: false });
  Menu.buildFromTemplate(items).popup({ window: win });
}

function setSiteAllowed(host, allow) {
  store.trackerAllow = store.trackerAllow.filter((h) => h !== host);
  if (allow) store.trackerAllow.push(host);
  saveSoon();
  const t = activeTab();
  if (t) reloadTab(t);
  pushState();
}

function toggleDarkWeb() {
  updateSettings({ darkWeb: !settings().darkWeb });
}

function applySettings(before = {}) {
  const s = settings();
  nativeTheme.themeSource = themeSourceFor(s);
  if (before.darkWeb !== s.darkWeb) for (const t of tabs.values()) applyDarkWeb(t);
  if (before.maxPrivacy !== s.maxPrivacy) for (const t of tabs.values()) setWebRtcPolicy(t);
  applyWindowTheme();
  if (claudePanel && !s.claudeButton && claudeOpen) setClaude(false);
  layout();
  updateLoader();
  pushState();
  // Built-in pages pick up the new theme without a reload.
  const themeChanged = ['theme', 'customColor', 'mode', 'motion', 'darkWeb'].some((k) => before[k] !== s[k]);
  for (const t of tabs.values()) {
    if (t.wc.isDestroyed() || !t.url.startsWith('waypoint:')) continue;
    if (themeChanged) t.wc.executeJavaScript(`document.querySelectorAll('link[href^="theme.css"]').forEach((l) => { l.href = 'theme.css?' + Date.now(); })`).catch(() => {});
    if (isNewTab(t.url)) t.wc.executeJavaScript('window.refreshNewTab && window.refreshNewTab()').catch(() => {});
  }
}

async function pickWallpaper() {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Choose a new tab background',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'] }],
  });
  if (canceled || !filePaths[0]) return settings();
  const ext = path.extname(filePaths[0]).toLowerCase();
  const dest = path.join(app.getPath('userData'), `wallpaper${ext}`);
  for (const old of fs.readdirSync(app.getPath('userData')).filter((f) => f.startsWith('wallpaper.'))) {
    fs.rmSync(path.join(app.getPath('userData'), old), { force: true });
  }
  fs.copyFileSync(filePaths[0], dest);
  store.wallpaperFile = dest;
  return updateSettings({ wallpaper: 'custom' });
}

// ---------------------------------------------------------------------------
// Waypoint account: encrypted sync through a cloud folder (see sync.js)
// ---------------------------------------------------------------------------

const syncState = { status: 'off', message: '' };
let syncKey = null;
let syncTimer = null;

const syncWhat = () => ({ bookmarks: true, history: true, settings: true, tabs: true, passwords: true, ...(store.account?.what || {}) });

function thisDevice() {
  if (!store.deviceId) store.deviceId = crypto.randomUUID();
  const open = order.map((id) => tabs.get(id))
    .filter((t) => t && !t.private)
    .map((t) => ({ url: restorableUrl(t), title: tabTitle(t) }))
    .filter((x) => /^https?:/i.test(x.url));
  return { id: store.deviceId, name: os.hostname(), tabs: open };
}

function ago(time) {
  const s = Math.round((Date.now() - time) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(time).toLocaleDateString();
}

const menuText = (text, max = 60) => {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return (t.length > max ? `${t.slice(0, max - 1)}…` : t).replace(/&/g, '&&');
};

function showAccountMenu() {
  if (!win) return;
  const a = store.account;
  const items = [];
  if (!a) {
    items.push(
      { label: 'Not signed in', enabled: false },
      { label: 'Sign in to sync bookmarks, history, settings and tabs', enabled: false },
      { type: 'separator' },
      { label: 'Sign in or create account…', click: () => openSettings('account') },
      { label: 'Import from Edge or Chrome…', click: () => openSettings('import') },
    );
  } else {
    items.push(
      { label: menuText(a.name), enabled: false },
      { label: syncState.status === 'error' ? menuText(`Sync problem: ${syncState.message}`) : a.lastSync ? `Synced ${ago(a.lastSync)}` : 'Not synced yet', enabled: false },
      { type: 'separator' },
      { label: 'Sync now', click: runSync },
    );
    const devices = (store.devices || []).filter((d) => d.tabs && d.tabs.length);
    if (devices.length) {
      items.push({ type: 'separator' }, ...devices.slice(0, 6).map((d) => ({
        label: menuText(`Tabs on ${d.name}`),
        submenu: [
          ...d.tabs.slice(0, 25).map((x) => ({ label: menuText(x.title || x.url), click: () => createTab(x.url) })),
          { type: 'separator' },
          { label: 'Open all', click: () => d.tabs.slice(0, 25).forEach((x) => createTab(x.url, { activate: false })) },
        ],
      })));
    }
    items.push(
      { type: 'separator' },
      { label: 'Account & sync settings', click: () => openSettings('account') },
      { label: 'Import from Edge or Chrome…', click: () => openSettings('import') },
      { label: 'Sign out', click: () => { try { signOut(); } catch (err) { dialog.showErrorBox('Couldn’t sign out', err.message); } } },
    );
  }
  Menu.buildFromTemplate(items).popup({ window: win });
}

function accountStatus() {
  const a = store.account;
  return {
    what: syncWhat(),
    deviceName: os.hostname(),
    devices: (store.devices || []).map((d) => ({ name: d.name, updated: d.updated, tabs: (d.tabs || []).length })),
    signedIn: !!a,
    name: a?.name || '',
    folder: a?.folder || sync.defaultFolder(),
    lastSync: a?.lastSync || 0,
    status: syncState.status,
    message: syncState.message,
    file: a ? sync.accountFile(a.folder, a.name) : '',
  };
}

function runSync() {
  const a = store.account;
  if (!a || !syncKey) return;
  clearTimeout(syncTimer);
  try {
    const file = sync.accountFile(a.folder, a.name);
    if (!fs.existsSync(a.folder)) throw new Error(`The sync folder isn’t available: ${a.folder}`);
    const before = JSON.stringify(settings());
    const pw = syncWhat().passwords ? passwordsForSync() : null;
    const merged = sync.merge(store, sync.readRemote(file, syncKey), { what: syncWhat(), device: thisDevice(), passwords: pw });
    if (pw) applySyncedPasswords(pw.result);
    sync.writeRemote(file, syncKey, merged);
    a.lastSync = Date.now();
    syncState.status = 'ok';
    syncState.message = '';
    if (JSON.stringify(settings()) !== before) applySettings({});
    clearTimeout(saveTimer);
    saveNow();
    pushState();
  } catch (err) {
    syncState.status = 'error';
    syncState.message = err.message;
    pushState();
  }
}

function syncSoon() {
  if (!store.account || !syncKey) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(runSync, 8000);
}

function signIn(name, passphrase, folder) {
  name = String(name || '').trim();
  folder = String(folder || '').trim() || sync.defaultFolder();
  if (!/^[\w .@-]{2,64}$/.test(name)) throw new Error('Pick an account name of 2–64 letters, numbers, spaces, dots or dashes.');
  if (String(passphrase || '').length < 8) throw new Error('Use a passphrase of at least 8 characters.');
  if (!folder || !fs.existsSync(folder)) throw new Error('Choose a folder that syncs between your computers (like OneDrive).');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows can’t protect the sign-in key on this PC.');
  const key = sync.deriveKey(name, passphrase);
  const file = sync.accountFile(folder, name);
  const remote = sync.readRemote(file, key); // throws on a wrong passphrase
  syncKey = key;
  store.account = { name, folder, key: safeStorage.encryptString(key.toString('base64')).toString('base64'), lastSync: 0 };
  runSync();
  return { created: !remote, ...accountStatus() };
}

// Signing out saves everything to the account file, then takes the synced data off this PC:
// it comes back when you sign in again. If the save fails, nothing is removed.
function signOut() {
  if (!store.account) return;
  let clear = false;
  if (syncKey) {
    runSync();
    if (syncState.status !== 'ok') {
      throw new Error(`Couldn’t save your data to your account, so you’re still signed in and nothing was removed. ${syncState.message || ''}`.trim());
    }
    clear = true;
  }
  if (clear) {
    const what = syncWhat();
    if (what.bookmarks) { store.bookmarks = []; store.removedBookmarks = {}; }
    if (what.history) { store.history = []; for (const t of tabs.values()) t.historyEntry = null; }
    if (what.passwords) { store.passwords = []; store.removedPasswords = {}; }
    store.devices = [];
  }
  store.account = null;
  syncKey = null;
  syncState.status = 'off';
  syncState.message = '';
  saveSoon();
  pushState();
}

function loadAccountKey() {
  if (!store.account) return;
  try {
    syncKey = Buffer.from(safeStorage.decryptString(Buffer.from(store.account.key, 'base64')), 'base64');
    syncState.status = 'ok';
  } catch {
    syncState.status = 'error';
    syncState.message = 'Sign in again to keep syncing.';
  }
}

function toggleFullScreen() {
  if (win) win.setFullScreen(!win.isFullScreen());
}

function toggleDevTools() {
  const t = activeTab();
  if (!t) return;
  if (t.wc.isDevToolsOpened()) t.wc.closeDevTools();
  else t.wc.openDevTools({ mode: 'detach' });
}

const goBack = () => { const t = activeTab(); if (t && navHistory(t.wc).canGoBack()) navHistory(t.wc).goBack(); };
const goForward = () => { const t = activeTab(); if (t && navHistory(t.wc).canGoForward()) navHistory(t.wc).goForward(); };
const goHome = () => { const t = activeTab(); if (t) t.wc.loadURL(NEWTAB_URL).catch(() => {}); };

async function clearBrowsingData() {
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Clear data', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    title: 'Clear browsing data',
    message: 'Clear browsing data?',
    detail: 'This deletes your history, cookies, site data and cache. Bookmarks are kept.',
  });
  if (response !== 0) return;
  store.history = [];
  for (const t of tabs.values()) t.historyEntry = null;
  saveSoon();
  await session.defaultSession.clearStorageData();
  await session.defaultSession.clearCache();
  permissionMemory.clear();
}

// ---------------------------------------------------------------------------
// Password manager. On this PC passwords are encrypted by Windows (DPAPI, tied to your
// Windows account). When you sync them they travel inside your passphrase-encrypted
// account file. Pages never see a password until Waypoint fills it into a form on the
// site it was saved for.
// ---------------------------------------------------------------------------

const loginKey = (p) => `${p.origin}\n${p.username}`;
const seal = (text) => safeStorage.encryptString(String(text)).toString('base64');
function unseal(b64) {
  try { return safeStorage.decryptString(Buffer.from(b64, 'base64')); } catch { return null; }
}
const tabOrigin = (t) => (t && !t.wc.isDestroyed() ? passwords.originOf(t.wc.getURL()) : null);
const loginsFor = (origin) => store.passwords.filter((p) => p.origin === origin)
  .sort((a, b) => (b.used || b.updated || 0) - (a.used || a.updated || 0));
const fromMainFrame = (event) => {
  const f = event.senderFrame;
  const m = event.sender.mainFrame;
  return !!f && !!m && f.processId === m.processId && f.routingId === m.routingId;
};

function storePassword({ origin, username, password }) {
  const now = Date.now();
  const k = loginKey({ origin, username });
  const have = store.passwords.find((p) => loginKey(p) === k);
  if (have) {
    have.secret = seal(password);
    have.updated = now;
  } else {
    store.passwords.push({ id: crypto.randomUUID(), origin, username, secret: seal(password), created: now, updated: now, used: now });
  }
  delete store.removedPasswords[k];
  saveSoon();
  pushState();
}

function removePassword(id) {
  const p = store.passwords.find((x) => x.id === id);
  if (!p) return false;
  store.passwords = store.passwords.filter((x) => x !== p);
  store.removedPasswords[loginKey(p)] = Date.now();
  saveSoon();
  pushState();
  return true;
}

// Sync works on decrypted copies; they only exist in memory while the account file is written.
function passwordsForSync() {
  return {
    list: store.passwords.map((p) => ({ origin: p.origin, username: p.username, password: unseal(p.secret), created: p.created, updated: p.updated }))
      .filter((p) => p.password != null),
    removed: { ...store.removedPasswords },
  };
}
function applySyncedPasswords(result) {
  if (!result) return;
  const byKey = new Map(store.passwords.map((p) => [loginKey(p), p]));
  store.passwords = result.list.map((r) => {
    const have = byKey.get(loginKey(r));
    if (have && have.updated === r.updated) return have;
    return { id: have?.id || crypto.randomUUID(), origin: r.origin, username: r.username, secret: seal(r.password),
      created: r.created || r.updated, updated: r.updated, used: have?.used || 0 };
  });
  store.removedPasswords = result.removed;
}

function wirePasswords(t) {
  // Offer to save once the sign-in goes through: the next page loads, or the form goes away.
  t.askToSave = () => {
    const p = t.pendingLogin;
    t.pendingLogin = null;
    if (p && Date.now() - p.time < 30000) offerToSave(p);
  };
  t.wc.on('did-navigate', () => { if (!t.sleeping) t.askToSave(); });
  t.wc.on('did-navigate-in-page', (_e, _url, isMain) => { if (isMain && !t.sleeping) t.askToSave(); });
}

let saveDialogOpen = false;
async function offerToSave(p) {
  if (!win || win.isDestroyed() || saveDialogOpen) return;
  saveDialogOpen = true;
  try {
    const host = new URL(p.origin).host;
    const syncs = store.account && syncWhat().passwords;
    // The self-test has nobody to click Save.
    const { response } = SMOKE_DIR ? { response: 0 } : await dialog.showMessageBox(win, {
      type: 'question',
      noLink: true,
      title: p.update ? 'Update password' : 'Save password',
      message: p.update ? `Update your saved password for ${host}?` : `Save your password for ${host}?`,
      detail: `${p.username ? `Username: ${p.username}\n` : ''}Waypoint keeps it encrypted on this PC${syncs ? ' and in your account' : ''}, and fills it in next time.`,
      buttons: p.update ? ['Update', 'Not now'] : ['Save', 'Not now', 'Never for this site'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) storePassword(p);
    if (response === 2 && !store.neverSave.includes(p.origin)) { store.neverSave.push(p.origin); saveSoon(); }
  } finally {
    saveDialogOpen = false;
  }
}

ipcMain.on('pw:submitted', (event, login) => {
  const t = tabByWebContentsId(event.sender.id);
  if (!t || t.private || !fromMainFrame(event) || !settings().savePasswords) return; // private tabs keep nothing
  const origin = tabOrigin(t);
  const username = String(login?.username || '').slice(0, 256);
  const password = String(login?.password || '');
  if (!origin || !password || password.length > 1024 || store.neverSave.includes(origin)) return;
  const have = store.passwords.find((p) => loginKey(p) === loginKey({ origin, username }));
  if (have && unseal(have.secret) === password) { have.used = Date.now(); saveSoon(); return; }
  t.pendingLogin = { origin, username, password, update: !!have, time: Date.now() };
});
ipcMain.on('pw:done', (event) => tabByWebContentsId(event.sender.id)?.askToSave?.());
ipcMain.handle('pw:autofill', (event) => {
  const t = tabByWebContentsId(event.sender.id);
  if (!t || !fromMainFrame(event) || !settings().autofillPasswords) return null;
  const origin = tabOrigin(t);
  const login = origin && loginsFor(origin)[0];
  const password = login ? unseal(login.secret) : null;
  if (password == null) return null;
  login.used = Date.now();
  saveSoon();
  return { username: login.username, password };
});

function fillLogin(t, login) {
  // The page may have moved on since the menu opened: only ever fill on the login's own site.
  if (!t || t.wc.isDestroyed() || tabOrigin(t) !== login.origin) return;
  const password = unseal(login.secret);
  if (password == null) return;
  login.used = Date.now();
  saveSoon();
  t.wc.send('pw:fill', { username: login.username, password });
}

function copySecret(login) {
  const password = unseal(login.secret);
  if (password == null) return false;
  clipboard.writeText(password);
  // Don't leave it on the clipboard.
  setTimeout(() => { if (clipboard.readText() === password) clipboard.clear(); }, 45000);
  return true;
}

function suggestPassword(t) {
  if (!t || t.wc.isDestroyed()) return;
  t.wc.send('pw:generated', passwords.generatePassword());
}

function openPasswords() {
  const existing = order.map((id) => tabs.get(id)).find((t) => t.url.startsWith(PASSWORDS_URL));
  if (existing) activateTab(existing.id); else createTab(PASSWORDS_URL, { index: order.indexOf(activeId) + 1 });
}

function loginMenuItems(t, list) {
  return list.slice(0, 12).map((l) => ({
    label: menuText(l.username || '(no username)'),
    submenu: [
      { label: 'Fill in', click: () => fillLogin(t, l) },
      { label: 'Copy username', enabled: !!l.username, click: () => clipboard.writeText(l.username) },
      { label: 'Copy password', click: () => copySecret(l) },
    ],
  }));
}

function showPasswordMenu() {
  const t = activeTab();
  if (!t || !win) return;
  const origin = tabOrigin(t);
  const host = origin ? new URL(origin).host : '';
  const list = origin ? loginsFor(origin) : [];
  const items = [];
  if (origin) {
    items.push({ label: list.length ? `Saved for ${menuText(host)}` : `No passwords saved for ${menuText(host)}`, enabled: false });
    items.push(...loginMenuItems(t, list), { type: 'separator' }, { label: 'Suggest a strong password', click: () => suggestPassword(t) });
    if (store.neverSave.includes(origin)) {
      items.push({ label: `Offer to save passwords on ${menuText(host)} again`, click: () => { store.neverSave = store.neverSave.filter((o) => o !== origin); saveSoon(); } });
    }
    items.push({ type: 'separator' });
  }
  items.push({ label: 'Manage passwords', click: openPasswords });
  Menu.buildFromTemplate(items).popup({ window: win });
}

/** Requests from waypoint://passwords: only that page sends the header. */
async function handlePasswordsRequest(u, request) {
  if (request.headers.get('x-waypoint') !== 'passwords') return new Response('Forbidden', { status: 403 });
  if (u.pathname === '/data.json') {
    return Response.json({
      logins: store.passwords.map((p) => ({ id: p.id, origin: p.origin, username: p.username, updated: p.updated, used: p.used || 0 }))
        .sort((a, b) => a.origin.localeCompare(b.origin) || a.username.localeCompare(b.username)),
      neverSave: store.neverSave,
      syncing: !!(store.account && syncWhat().passwords),
      signedIn: !!store.account,
      savePasswords: settings().savePasswords,
    });
  }
  if (request.method !== 'POST') return new Response('Forbidden', { status: 403 });
  let body = {};
  try { body = await request.json(); } catch { /* empty */ }
  const find = () => store.passwords.find((p) => p.id === body.id);
  try {
    switch (u.pathname) {
      case '/reveal': {
        const p = find();
        const password = p ? unseal(p.secret) : null;
        if (password == null) throw new Error('That password can’t be read on this PC.');
        return Response.json({ password });
      }
      case '/copy': {
        const p = find();
        if (!p || !copySecret(p)) throw new Error('That password can’t be read on this PC.');
        return Response.json({ ok: true });
      }
      case '/save': {
        const origin = passwords.originOf(String(body.url || '').trim());
        const username = String(body.username || '').trim().slice(0, 256);
        const password = String(body.password || '');
        if (!origin) throw new Error('Enter the site’s address, like example.com.');
        if (!password) throw new Error('Enter a password.');
        const old = body.id && find();
        if (old && loginKey(old) !== loginKey({ origin, username })) removePassword(old.id);
        storePassword({ origin, username, password });
        return Response.json({ ok: true });
      }
      case '/delete':
        if (!removePassword(body.id)) throw new Error('That login is already gone.');
        return Response.json({ ok: true });
      case '/generate':
        return Response.json({ password: passwords.generatePassword(Math.min(64, Math.max(12, Number(body.length) || 20))) });
      case '/never':
        store.neverSave = store.neverSave.filter((o) => o !== body.origin);
        saveSoon();
        return Response.json({ ok: true });
      case '/import': {
        if (!store.account) throw new Error('Sign in to your Waypoint account first: imported passwords are kept in your account.');
        const { canceled, filePaths } = await dialog.showOpenDialog(win, {
          title: 'Import passwords from a CSV file',
          properties: ['openFile'],
          filters: [{ name: 'CSV files', extensions: ['csv'] }],
        });
        if (canceled || !filePaths[0]) return Response.json({ canceled: true });
        const logins = passwords.loginsFromCsv(fs.readFileSync(filePaths[0], 'utf8'));
        let added = 0;
        let updated = 0;
        for (const l of logins) {
          const have = store.passwords.find((p) => loginKey(p) === loginKey(l));
          if (have && unseal(have.secret) === l.password) continue;
          storePassword(l);
          if (have) updated += 1; else added += 1;
        }
        return Response.json({ found: logins.length, added, updated });
      }
      case '/export': {
        const { response } = await dialog.showMessageBox(win, {
          type: 'warning',
          title: 'Export passwords',
          message: 'Export your passwords to a file?',
          detail: 'The file isn’t encrypted: anyone who can open it can read every password in it. Delete it once you’ve imported it somewhere else.',
          buttons: ['Export', 'Cancel'],
          defaultId: 1,
          cancelId: 1,
          noLink: true,
        });
        if (response !== 0) return Response.json({ canceled: true });
        const { canceled, filePath } = await dialog.showSaveDialog(win, {
          title: 'Save passwords as',
          defaultPath: path.join(app.getPath('downloads'), 'Waypoint Passwords.csv'),
          filters: [{ name: 'CSV files', extensions: ['csv'] }],
        });
        if (canceled || !filePath) return Response.json({ canceled: true });
        const list = passwordsForSync().list;
        fs.writeFileSync(filePath, passwords.loginsToCsv(list));
        return Response.json({ exported: list.length, file: path.basename(filePath) });
      }
      default:
        return new Response('Not found', { status: 404 });
    }
  } catch (err) {
    return Response.json({ error: err.message }, { status: 400 });
  }
}

// ---------------------------------------------------------------------------
// Updates: the installed app checks the GitHub releases of eltschu/waypoint,
// downloads a newer version in the background and installs it on restart.
// ---------------------------------------------------------------------------

const RELEASES_URL = 'https://github.com/eltschu/waypoint/releases/latest';
let updater = null;
let updateState = { status: 'idle' }; // idle | checking | current | downloading | ready | error | dev

function setupUpdates() {
  if (!app.isPackaged || SMOKE_DIR) { updateState = { status: 'dev' }; return; }
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch { updateState = { status: 'dev' }; return; }
  // Only an installed copy can replace itself; portable and zip copies just say a new version is out.
  const canInstall = fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall Waypoint.exe'));
  updater.autoDownload = canInstall;
  updater.autoInstallOnAppQuit = canInstall;
  updater.logger = null;
  const set = (next) => { updateState = { ...next, checked: Date.now() }; pushState(); };
  updater.on('checking-for-update', () => set({ status: 'checking' }));
  updater.on('update-not-available', () => set({ status: 'current' }));
  updater.on('update-available', (info) => set(canInstall ? { status: 'downloading', version: info.version, percent: 0 } : { status: 'available', version: info.version }));
  updater.on('download-progress', (p) => set({ status: 'downloading', version: updateState.version, percent: Math.round(p.percent || 0) }));
  updater.on('update-downloaded', (info) => set({ status: 'ready', version: info.version }));
  updater.on('error', (err) => set({ status: 'error', message: friendlyUpdateError(err) }));
  setTimeout(checkForUpdates, 8000);
  setInterval(checkForUpdates, 4 * 60 * 60 * 1000);
}

function friendlyUpdateError(err) {
  const m = String(err?.message || err || '');
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|net::ERR/i.test(m)) return 'Couldn’t reach GitHub. Waypoint will try again later.';
  if (/404|No published versions|Cannot find latest/i.test(m)) return 'No releases published yet.';
  return 'Couldn’t check for updates right now.';
}

function checkForUpdates() {
  if (!updater || ['checking', 'downloading', 'ready'].includes(updateState.status)) return;
  updater.checkForUpdates().catch((err) => { updateState = { status: 'error', message: friendlyUpdateError(err), checked: Date.now() }; pushState(); });
}

function installUpdate() {
  if (updateState.status === 'available') return void shell.openExternal(RELEASES_URL);
  if (updateState.status !== 'ready' || !updater) return;
  if (win && !win.isDestroyed()) win.close(); // saves the session first
  setImmediate(() => updater.quitAndInstall(true, true));
}

function showAbout() {
  dialog.showMessageBox(win, {
    type: 'info',
    title: `About ${APP_NAME}`,
    message: `${APP_NAME} ${app.getVersion()}`,
    detail: `Chromium ${process.versions.chrome}\nElectron ${process.versions.electron}\n\nData folder:\n${app.getPath('userData')}`,
  });
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

function showAppMenu() {
  const t = activeTab();
  const zoom = t ? Math.round(t.wc.getZoomFactor() * 100) : 100;
  Menu.buildFromTemplate([
    { label: 'Command palette…', accelerator: 'Ctrl+K', click: openPalette },
    { label: 'New tab', accelerator: 'Ctrl+T', click: () => createTab() },
    { label: 'New private tab', accelerator: 'Ctrl+Shift+N', click: () => newPrivateTab() },
    { label: 'Reopen closed tab', accelerator: 'Ctrl+Shift+T', enabled: closedTabs.length > 0, click: reopenClosedTab },
    { type: 'separator' },
    { label: 'History', accelerator: 'Ctrl+H', click: () => createTab(HISTORY_URL) },
    { label: 'Passwords', click: openPasswords },
    { label: 'Split view', type: 'checkbox', checked: splitShowing(), accelerator: 'Ctrl+\\', click: toggleSplit },
    { label: 'Dark websites', type: 'checkbox', checked: settings().darkWeb, accelerator: 'Ctrl+Shift+D', click: toggleDarkWeb },
    { label: 'Show bookmarks bar', type: 'checkbox', checked: settings().showBookmarksBar, accelerator: 'Ctrl+Shift+B', click: toggleBookmarksBar },
    { type: 'separator' },
    { label: claudeOpen ? 'Hide Claude' : 'Ask Claude', accelerator: 'Ctrl+Shift+Space', click: toggleClaude },
    {
      label: 'Ask Claude about this page',
      enabled: !!t && /^https?:/.test(t.url),
      click: () => setClaude(true, `Summarize this page for me: ${activeTab().url}`),
    },
    { label: 'Screenshot page', accelerator: 'Ctrl+Shift+S', enabled: !!t, click: screenshot },
    { type: 'separator' },
    {
      label: `Zoom (${zoom}%)`,
      enabled: !!t,
      submenu: [
        { label: 'Zoom in', accelerator: 'Ctrl+=', click: () => zoomTab(activeTab(), 1) },
        { label: 'Zoom out', accelerator: 'Ctrl+-', click: () => zoomTab(activeTab(), -1) },
        { label: 'Actual size', accelerator: 'Ctrl+0', click: () => zoomTab(activeTab(), 0) },
      ],
    },
    { label: 'Find in page…', accelerator: 'Ctrl+F', enabled: !!t, click: openFind },
    { label: 'Print…', accelerator: 'Ctrl+P', enabled: !!t, click: () => activeTab()?.wc.print() },
    { label: 'Full screen', accelerator: 'F11', type: 'checkbox', checked: win.isFullScreen(), click: toggleFullScreen },
    { type: 'separator' },
    { label: 'Developer tools', accelerator: 'F12', enabled: !!t, click: toggleDevTools },
    { label: 'Open error log', enabled: fs.existsSync(errorLogPath()), click: () => shell.openPath(errorLogPath()) },
    { label: 'Clear browsing data…', click: clearBrowsingData },
    { type: 'separator' },
    { label: 'Settings', accelerator: 'Ctrl+,', click: openSettings },
    { label: store.account ? `Account: ${store.account.name}` : 'Sign in to sync…', click: () => openSettings('account') },
    updateState.status === 'ready'
      ? { label: `Restart to update to ${updateState.version}`, click: installUpdate }
      : { label: 'Check for updates', enabled: !!updater, click: () => { checkForUpdates(); openSettings('updates'); } },
    { label: `About ${APP_NAME}`, click: showAbout },
    { label: 'Exit', click: () => win.close() },
  ]).popup({ window: win });
}

function showTabMenu(id) {
  const t = tabs.get(id);
  if (!t) return;
  const i = order.indexOf(id);
  Menu.buildFromTemplate([
    { label: 'New tab to the right', click: () => createTab(NEWTAB_URL, { index: order.indexOf(id) + 1 }) },
    split && split.ids.includes(id)
      ? { label: 'Exit split view', click: () => { activateTab(id); unsplit(); } }
      : { label: 'Open beside this tab (split view)', enabled: id !== activeId, click: () => splitWith(id) },
    { type: 'separator' },
    { label: 'Reload', click: () => reloadTab(t) },
    { label: 'Put to sleep', sublabel: 'Frees its memory until you click it', enabled: canSleep(t), click: () => sleepTab(t) },
    { label: t.pinned ? 'Unpin tab' : 'Pin tab', click: () => togglePin(id) },
    { label: 'Duplicate', click: () => createTab(restorableUrl(t), { index: order.indexOf(id) + 1 }) },
    { label: t.wc.isAudioMuted() ? 'Unmute tab' : 'Mute tab', click: () => { t.wc.setAudioMuted(!t.wc.isAudioMuted()); pushState(); } },
    { type: 'separator' },
    { label: 'Close tab', accelerator: 'Ctrl+W', click: () => closeTab(id) },
    {
      label: 'Close other tabs',
      enabled: order.length > 1,
      click: () => { activateTab(id); order.filter((x) => x !== id).forEach((x) => closeTab(x)); },
    },
    {
      label: 'Close tabs to the right',
      enabled: i < order.length - 1,
      click: () => order.slice(order.indexOf(id) + 1).forEach((x) => closeTab(x)),
    },
    { type: 'separator' },
    { label: 'Reopen closed tab', accelerator: 'Ctrl+Shift+T', enabled: closedTabs.length > 0, click: reopenClosedTab },
  ]).popup({ window: win });
}

function showBookmarkMenu(url) {
  const b = store.bookmarks.find((x) => x.url === url);
  if (!b) return;
  Menu.buildFromTemplate([
    { label: 'Open', click: () => openUrl(b.url) },
    { label: 'Open in new tab', click: () => openUrl(b.url, 'background') },
    { label: 'Copy link', click: () => clipboard.writeText(b.url) },
    { type: 'separator' },
    {
      label: 'Delete bookmark',
      click: () => removeBookmark(b),
    },
  ]).popup({ window: win });
}

function showPageMenu(t, p) {
  const wc = t.wc;
  const items = [];
  const sep = { type: 'separator' };
  if (p.formControlType === 'input-password' && tabOrigin(t)) {
    const list = loginsFor(tabOrigin(t));
    items.push(
      { label: 'Suggest a strong password', click: () => suggestPassword(t) },
      ...(list.length ? [{ label: 'Fill in a saved password', submenu: loginMenuItems(t, list) }] : []),
      { label: 'Manage passwords', click: openPasswords },
      sep,
    );
  }
  if (p.linkURL) {
    items.push(
      { label: 'Open link in new tab', click: () => createTab(p.linkURL, { activate: false, index: order.indexOf(t.id) + 1, private: t.private }) },
      ...(t.private ? [] : [{ label: 'Open link in private tab', click: () => newPrivateTab(p.linkURL) }]),
      { label: 'Copy link address', click: () => clipboard.writeText(p.linkURL) },
      sep,
    );
  }
  if (p.mediaType === 'image' && p.srcURL) {
    items.push(
      { label: 'Open image in new tab', click: () => createTab(p.srcURL, { activate: false, index: order.indexOf(t.id) + 1 }) },
      { label: 'Save image as…', click: () => wc.downloadURL(p.srcURL) },
      { label: 'Copy image', click: () => wc.copyImageAt(p.x, p.y) },
      { label: 'Copy image address', click: () => clipboard.writeText(p.srcURL) },
      sep,
    );
  }
  if (p.isEditable) {
    items.push(
      { label: 'Undo', enabled: p.editFlags.canUndo, click: () => wc.undo() },
      { label: 'Redo', enabled: p.editFlags.canRedo, click: () => wc.redo() },
      sep,
      { label: 'Cut', enabled: p.editFlags.canCut, click: () => wc.cut() },
      { label: 'Copy', enabled: p.editFlags.canCopy, click: () => wc.copy() },
      { label: 'Paste', enabled: p.editFlags.canPaste, click: () => wc.paste() },
      { label: 'Select all', click: () => wc.selectAll() },
      sep,
    );
  } else if (p.selectionText.trim()) {
    const text = p.selectionText.trim().replace(/\s+/g, ' ');
    const short = text.length > 30 ? `${text.slice(0, 30)}…` : text;
    items.push(
      { label: 'Copy', click: () => wc.copy() },
      { label: `Search for “${short}”`, click: () => createTab(SEARCH_URL + encodeURIComponent(text), { index: order.indexOf(t.id) + 1 }) },
      { label: `Ask Claude about “${short}”`, click: () => setClaude(true, `Explain this:\n\n"${text.slice(0, 4000)}"`) },
      sep,
    );
  }
  if (!p.linkURL && p.mediaType === 'none' && !p.isEditable && !p.selectionText.trim()) {
    const h = navHistory(wc);
    items.push(
      { label: 'Back', enabled: h.canGoBack(), click: goBack },
      { label: 'Forward', enabled: h.canGoForward(), click: goForward },
      { label: 'Reload', click: () => reloadTab(t) },
      sep,
      { label: 'Print…', click: () => wc.print() },
      sep,
    );
  }
  items.push({ label: 'Inspect', click: () => { wc.inspectElement(p.x, p.y); } });
  Menu.buildFromTemplate(items).popup({ window: win });
}

function showAddressMenu(p) {
  if (!p.isEditable) return;
  const wc = ui.webContents;
  const pasteText = clipboard.readText().trim();
  Menu.buildFromTemplate([
    { label: 'Undo', enabled: p.editFlags.canUndo, click: () => wc.undo() },
    { type: 'separator' },
    { label: 'Cut', enabled: p.editFlags.canCut, click: () => wc.cut() },
    { label: 'Copy', enabled: p.editFlags.canCopy, click: () => wc.copy() },
    { label: 'Paste', enabled: p.editFlags.canPaste, click: () => wc.paste() },
    { label: 'Paste and go', enabled: !!pasteText, click: () => openUrl(pasteText) },
    { type: 'separator' },
    { label: 'Select all', click: () => wc.selectAll() },
  ]).popup({ window: win });
}

// ---------------------------------------------------------------------------
// Keyboard shortcuts (work wherever focus is: page or toolbar)
// ---------------------------------------------------------------------------

function handleShortcut(input) {
  if (input.type !== 'keyDown') return false;
  const ctrl = input.control || input.meta;
  const { shift, alt, code } = input;
  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;
  const t = activeTab();
  const run = (fn) => { fn(); return true; };

  if (ctrl && alt && shift && key === 'i') return run(() => ui.webContents.openDevTools({ mode: 'detach' }));
  if (ctrl && shift && !alt && code === 'Space') return run(toggleClaude);
  if (ctrl && shift && !alt && key === 's') return run(screenshot);
  if (ctrl && !shift && !alt && code === 'Comma') return run(() => openSettings());
  if (!ctrl && !alt && key === 'Escape' && claudeOpen && claudePanel?.webContents.isFocused()) return run(() => setClaude(false));
  if (ctrl && !alt) {
    if (key === 't') return run(() => (shift ? reopenClosedTab() : createTab()));
    if (key === 'n' && shift) return run(() => newPrivateTab());
    if (key === 'w' || key === 'F4') return run(() => activeId && closeTab(activeId));
    if (key === 'Tab') return run(() => cycleTab(shift ? -1 : 1));
    if (key === 'PageDown') return run(() => cycleTab(1));
    if (key === 'PageUp') return run(() => cycleTab(-1));
    if (!shift && /^Digit[1-9]$/.test(code)) return run(() => selectTabNumber(Number(code.slice(5))));
    if (key === 'l') return run(focusAddress);
    if (key === 'r' || key === 'F5') return run(() => reloadTab(t, shift || key === 'F5'));
    if (key === 'f') return run(openFind);
    if (key === 'g') return run(() => sendUI('find-next', shift ? -1 : 1));
    if (code === 'Equal' || code === 'NumpadAdd') return run(() => zoomTab(t, 1));
    if (code === 'Minus' || code === 'NumpadSubtract') return run(() => zoomTab(t, -1));
    if (code === 'Digit0' || code === 'Numpad0') return run(() => zoomTab(t, 0));
    if (key === 'd' && !shift) return run(toggleBookmark);
    if (key === 'd' && shift) return run(toggleDarkWeb);
    if (key === 'k' && !shift) return run(openPalette);
    if (code === 'Backslash' && !shift) return run(toggleSplit);
    if (key === 'b' && shift) return run(toggleBookmarksBar);
    if (key === 'h') return run(() => createTab(HISTORY_URL));
    if (key === 'p' && !shift) return run(() => t?.wc.print());
    if (key === 'i' && shift) return run(toggleDevTools);
    return false;
  }
  if (alt && !ctrl) {
    if (key === 'ArrowLeft') return run(goBack);
    if (key === 'ArrowRight') return run(goForward);
    if (key === 'Home') return run(goHome);
    if (key === 'd') return run(focusAddress);
    return false;
  }
  if (!ctrl && !alt) {
    if (key === 'F5') return run(() => reloadTab(t, shift));
    if (key === 'F6') return run(focusAddress);
    if (key === 'F3') return run(() => sendUI('find-next', shift ? -1 : 1));
    if (key === 'F11') return run(toggleFullScreen);
    if (key === 'F12') return run(toggleDevTools);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Address bar suggestions
// ---------------------------------------------------------------------------

function suggest(query) {
  const raw = String(query || '').trim();
  const q = raw.toLowerCase();
  if (!q) return { primary: null, items: [] };
  const target = toUrl(raw);
  const primary = { url: target, text: raw, isSearch: target.startsWith(SEARCH_URL) };

  const found = new Map();
  const consider = (url, title, favicon, weight, time = 0) => {
    if (!`${url} ${title || ''}`.toLowerCase().includes(q)) return null;
    let e = found.get(url);
    if (!e) { e = { url, title: '', favicon: null, score: 0, time: 0, bookmark: false }; found.set(url, e); }
    e.score += weight;
    if (title) e.title = title;
    if (favicon) e.favicon = favicon;
    e.time = Math.max(e.time, time);
    return e;
  };
  for (const h of store.history) consider(h.url, h.title, h.favicon, 1, h.time);
  for (const b of store.bookmarks) { const e = consider(b.url, b.title, b.favicon, 10); if (e) e.bookmark = true; }
  for (const e of found.values()) {
    if (e.url.replace(/^https?:\/\/(www\.)?/i, '').toLowerCase().startsWith(q)) e.score += 25;
  }
  const items = [...found.values()]
    .filter((e) => e.url !== target)
    .sort((a, b) => b.score - a.score || b.time - a.time)
    .slice(0, 6);
  return { primary, items };
}

// ---------------------------------------------------------------------------
// Commands from the toolbar UI
// ---------------------------------------------------------------------------

const commands = {
  navigate: (text, where) => openUrl(text, where),
  openUrl: (url, where) => openUrl(url, where),
  back: goBack,
  forward: goForward,
  reload: () => reloadTab(activeTab()),
  stop: () => activeTab()?.wc.stop(),
  home: goHome,
  newTab: () => createTab(),
  closeTab: (id) => closeTab(id),
  activate: (id) => { if (id !== activeId) activateTab(id); },
  moveTab: (id, index) => moveTab(id, index),
  toggleMute: (id) => {
    const t = tabs.get(id);
    if (t) { t.wc.setAudioMuted(!t.wc.isAudioMuted()); pushState(); }
  },
  tabMenu: (id) => showTabMenu(id),
  bookmarkMenu: (url) => showBookmarkMenu(url),
  appMenu: () => showAppMenu(),
  toggleBookmark,
  zoom: (direction) => zoomTab(activeTab(), direction),
  find: (text, opts = {}) => {
    const t = activeTab();
    if (t && text) t.wc.findInPage(String(text), { forward: opts.forward !== false, findNext: !!opts.findNext });
  },
  stopFind: () => activeTab()?.wc.stopFindInPage('clearSelection'),
  focusPage: () => activeTab()?.wc.focus(),
  showDownload: (id) => { const d = downloads.get(id); if (d?.path) shell.showItemInFolder(d.path); },
  insets: (next) => {
    const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    const n = { top: clamp(next?.top, 600), left: clamp(next?.left, 600), right: clamp(next?.right, 200), bottom: clamp(next?.bottom, 200) };
    if (JSON.stringify(n) !== JSON.stringify(insets)) { insets = n; layout(); }
  },
  overlay: (on) => {
    overlay = !!on;
    restack(); // the chrome goes above the page while its dropdown is open
  },
  togglePin: (id) => togglePin(id),
  claude: () => toggleClaude(),
  settings: (section) => openSettings(section),
  darkWeb: () => toggleDarkWeb(),
  shieldMenu: () => showShieldMenu(),
  accountMenu: () => showAccountMenu(),
  passwordMenu: () => showPasswordMenu(),
  passwords: () => openPasswords(),
  newPrivateTab: () => newPrivateTab(),
  toggleTor: () => setTor(!store.tor),
  torTab: async () => { if (!store.tor) await setTor(true); newPrivateTab(); },
  newTorIdentity: async () => {
    if (!(store.tor && torState.own)) { sendUI('toast', { text: 'Turn on Tor first to get a new identity.' }); return; }
    sendUI('toast', { text: 'Getting a new Tor circuit…' });
    const ok = await newTorIdentity();
    sendUI('toast', { text: ok ? 'New Tor identity: your next pages use fresh relays.' : 'Couldn’t get a new Tor circuit.' });
    if (ok) { const t = activeTab(); if (t && t.private) t.wc.reload(); }
  },
  installUpdate: () => installUpdate(),
  splitWith: (id) => splitWith(id),
  sleepOthers: () => sleepIdleTabs(true),
  splitNew: () => splitWithNewTab(),
  toggleSplit: () => toggleSplit(),
  unsplit: () => unsplit(),
  swapSplit: () => swapSplit(),
  splitRatio: (r) => setSplitRatio(r),
  // Used by the command palette.
  setSetting: (patch) => { if (patch && typeof patch === 'object') updateSettings(patch); },
  screenshot: () => screenshot(),
  reopenTab: () => reopenClosedTab(),
  history: () => createTab(HISTORY_URL),
  fullScreen: () => toggleFullScreen(),
  devTools: () => toggleDevTools(),
  clearData: () => clearBrowsingData(),
  openFind: () => openFind(),
  askClaudePage: () => { const t = activeTab(); if (t && /^https?:/.test(t.url)) setClaude(true, `Summarize this page for me: ${t.url}`); },
  closePalette: () => activeTab()?.wc.focus(),
};

function openPalette() {
  if (!ui) return;
  ui.webContents.focus();
  sendUI('palette');
}

function openSettings(section) {
  const url = SETTINGS_URL + (section ? `#${section}` : '');
  const existing = order.map((id) => tabs.get(id)).find((t) => t.url.startsWith(SETTINGS_URL));
  if (existing) {
    activateTab(existing.id);
    if (section) existing.wc.executeJavaScript(`location.hash = ${JSON.stringify(section)}`).catch(() => {});
  } else {
    createTab(url, { index: order.indexOf(activeId) + 1 });
  }
}

ipcMain.on('cmd', (event, name, ...args) => {
  if (!ui || event.sender !== ui.webContents) return;
  const fn = commands[name];
  if (typeof fn === 'function') fn(...args);
});
// The floating Claude button has exactly one thing to say.
ipcMain.on('claude-button', (event) => {
  if (claudeBtn && event.sender === claudeBtn.webContents) toggleClaude();
});
ipcMain.handle('suggest', (event, q) => (ui && event.sender === ui.webContents ? suggest(q) : null));

// ---------------------------------------------------------------------------
// Internal pages: waypoint://newtab, waypoint://history, waypoint://error
// ---------------------------------------------------------------------------

const PAGE_HOSTS = new Set(['newtab', 'history', 'error', 'search', 'settings', 'passwords']);

function pageData(host) {
  if (host === 'newtab') {
    const bookmarks = store.bookmarks.slice(0, 8);
    const taken = new Set(bookmarks.map((b) => originOf(b.url)));
    const counts = new Map();
    for (const h of store.history) {
      const o = originOf(h.url);
      if (!o || taken.has(o)) continue;
      const e = counts.get(o) || { url: `${o}/`, favicon: null, count: 0 };
      e.count += 1;
      if (h.favicon) e.favicon = h.favicon;
      counts.set(o, e);
    }
    const topSites = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8 - bookmarks.length);
    const s = settings();
    const wallpaper = s.wallpaper === 'custom' && !(store.wallpaperFile && fs.existsSync(store.wallpaperFile)) ? 'field' : s.wallpaper;
    return {
      bookmarks, topSites, searchUrl: SEARCH_URL, searchName: SEARCH_NAME,
      wallpaper, showShortcuts: s.showShortcuts, showClock: s.showClock, greetingName: s.greetingName,
      account: store.account ? store.account.name : '',
      tor: store.tor ? torState.status : 'off',
      devices: (store.devices || []).filter((d) => d.tabs && d.tabs.length).slice(0, 3)
        .map((d) => ({ name: d.name, updated: d.updated, tabs: d.tabs.slice(0, 4) })),
    };
  }
  if (host === 'history') return { history: store.history.slice(-2000).reverse() };
  if (host === 'settings') {
    return {
      settings: settings(),
      presets: Object.entries(theme.PRESETS).map(([id, p]) => ({ id, name: p.name, light: p.light.field, glow: p.light.glow || p.light.field, dark: p.dark.cut || p.dark.field })),
      wallpapers: theme.WALLPAPERS,
      hasWallpaperFile: !!(store.wallpaperFile && fs.existsSync(store.wallpaperFile)),
      account: accountStatus(),
      version: app.getVersion(),
      update: updateState,
      releasesUrl: RELEASES_URL,
      tor: { on: !!store.tor, ...torState },
      importSources: importer.findProfiles().map((p) => ({ id: p.id, label: p.label })),
    };
  }
  return {};
}

/** POST endpoints used by the settings page. */
async function handleSettingsPost(u, request) {
  // A custom header can only be sent by our own pages (cross-site requests would need CORS).
  if (request.method !== 'POST' || request.headers.get('x-waypoint') !== 'settings') {
    return new Response('Forbidden', { status: 403 });
  }
  let body = {};
  try { body = await request.json(); } catch { /* empty body */ }
  try {
    if (u.pathname === '/save') return Response.json({ settings: updateSettings(body) });
    if (u.pathname === '/reset') return Response.json({ settings: updateSettings(DEFAULT_SETTINGS) });
    if (u.pathname === '/wallpaper') return Response.json({ settings: await pickWallpaper() });
    if (u.pathname === '/account') {
      if (body.action === 'signin') return Response.json(signIn(body.name, body.passphrase, body.folder));
      if (body.action === 'signout') { signOut(); return Response.json(accountStatus()); }
      if (body.action === 'sync') { runSync(); return Response.json(accountStatus()); }
      if (body.action === 'folder') {
        const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: 'Choose your sync folder', properties: ['openDirectory'] });
        return Response.json({ folder: canceled ? '' : filePaths[0] || '' });
      }
    }
    if (u.pathname === '/account' && body.action === 'what') {
      if (!store.account) throw new Error('Sign in first.');
      const what = {};
      for (const k of ['bookmarks', 'history', 'settings', 'tabs', 'passwords']) what[k] = body.what?.[k] !== false;
      store.account.what = what;
      runSync();
      return Response.json(accountStatus());
    }
    if (u.pathname === '/tor') {
      if (body.action === 'set') await setTor(!!body.on);
      if (body.action === 'check') { privateReady = applyTor(); await privateReady; }
      if (body.action === 'private') newPrivateTab();
      if (body.action === 'download') createTab('https://www.torproject.org/download/');
      return Response.json({ tor: { on: !!store.tor, ...torState } });
    }
    if (u.pathname === '/import') {
      if (!store.account) throw new Error('Sign in to your Waypoint account first: imported data is kept in your account.');
      const result = importer.importProfile(store, String(body.id || ''), { bookmarks: body.bookmarks !== false, history: body.history !== false }, MAX_HISTORY);
      saveSoon();
      pushState();
      return Response.json(result);
    }
    if (u.pathname === '/unimport') {
      if (!store.account) throw new Error('Sign in to your Waypoint account first.');
      const result = importer.undoImport(store, String(body.id || ''));
      for (const t of tabs.values()) if (t.historyEntry && !store.history.includes(t.historyEntry)) t.historyEntry = null;
      saveSoon();
      pushState();
      return Response.json(result);
    }
    if (u.pathname === '/update') {
      if (body.action === 'check') checkForUpdates();
      if (body.action === 'install') installUpdate();
      if (body.action === 'releases') shell.openExternal(RELEASES_URL);
      return Response.json({ update: updateState, version: app.getVersion() });
    }
  } catch (err) {
    return Response.json({ error: err.message }, { status: 400 });
  }
  return new Response('Not found', { status: 404 });
}

async function handleInternal(request) {
  const u = new URL(request.url);
  if (u.hostname === 'sleep') return new Response('<!doctype html><meta charset="utf-8"><title>Sleeping</title>', { headers: { 'content-type': 'text/html' } });
  if (!PAGE_HOSTS.has(u.hostname)) return new Response('Not found', { status: 404 });
  if (u.hostname === 'passwords' && (u.pathname === '/data.json' || (u.pathname !== '/' && !u.pathname.includes('.')))) {
    return handlePasswordsRequest(u, request);
  }
  if (u.pathname === '/data.json') return Response.json(pageData(u.hostname));
  if (u.pathname === '/theme.css') {
    return new Response(theme.css(themeTokens(), settings()), { headers: { 'content-type': 'text/css', 'cache-control': 'no-store' } });
  }
  if (u.hostname === 'newtab' && u.pathname === '/wallpaper') {
    if (!store.wallpaperFile || !fs.existsSync(store.wallpaperFile)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(store.wallpaperFile).toString());
  }
  if (u.hostname === 'settings' && u.pathname !== '/' && !u.pathname.includes('.')) return handleSettingsPost(u, request);
  if (u.hostname === 'search' && u.pathname === '/results.json') {
    const onion = u.searchParams.get('onion') === '1';
    const results = await webSearch(u.searchParams.get('q'), u.searchParams.get('page'), (q) => suggest(q).items, { onion });
    return Response.json(results);
  }
  if (u.hostname === 'history' && u.pathname === '/clear') {
    // A custom header can only be sent by our own page (cross-site requests would need CORS).
    if (request.method !== 'POST' || request.headers.get('x-waypoint') !== 'history') {
      return new Response('Forbidden', { status: 403 });
    }
    store.history = [];
    for (const t of tabs.values()) t.historyEntry = null;
    saveSoon();
    return Response.json({ ok: true });
  }
  const name = u.pathname === '/' ? `${u.hostname}.html` : path.basename(u.pathname);
  const file = [PAGES_DIR, ASSETS_DIR].map((dir) => path.join(dir, name)).find((f) => fs.existsSync(f));
  if (!file) return new Response('Not found', { status: 404 });
  const res = await net.fetch(pathToFileURL(file).toString());
  // Pages change with the app; never let a stale copy linger.
  return new Response(res.body, { status: res.status, headers: { 'content-type': res.headers.get('content-type') || '', 'cache-control': 'no-cache' } });
}

// ---------------------------------------------------------------------------
// Session: user agent, permissions, downloads
// ---------------------------------------------------------------------------

const AUTO_ALLOW = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'keyboardLock', 'speaker-selection']);
const PERMISSION_TEXT = {
  geolocation: 'know your location',
  notifications: 'show notifications',
  'clipboard-read': 'see text and images copied to the clipboard',
  'display-capture': 'see your screen',
  'idle-detection': 'know when you are actively using this device',
  'window-management': 'manage windows on all your displays',
  midiSysex: 'control and reprogram your MIDI devices',
  openExternal: 'open an external application',
};

// Hosts upgraded to HTTPS, and hosts that turned out to need plain HTTP.
const upgradedHosts = new Set();
const httpAllowed = new Set();

function httpsFallback(t, url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || !upgradedHosts.has(u.hostname) || httpAllowed.has(u.hostname)) return false;
  httpAllowed.add(u.hostname);
  u.protocol = 'http:';
  t.wc.loadURL(u.toString()).catch(() => {});
  return true;
}

/** Is this request going to a different site from the page that made it? */
function isThirdParty(details) {
  let host = '';
  try { host = new URL(details.url).hostname; } catch { return false; }
  const t = tabByWebContentsId(details.webContentsId);
  const pageHost = t && !t.wc.isDestroyed() ? hostOf(t.wc.getURL()) : hostOf(details.referrer || '');
  return !!pageHost && !!host && !blocker.sameSite(host, pageHost);
}

function setupSession(ses) {
  const ua = ses.getUserAgent().replace(/ (Electron|Waypoint|waypoint-browser)\/\S+/gi, '');
  ses.setUserAgent(ua);
  app.userAgentFallback = ua;

  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    if (AUTO_ALLOW.has(permission)) return callback(true);
    let text = PERMISSION_TEXT[permission];
    if (permission === 'media') {
      const types = details.mediaTypes || [];
      text = types.includes('video') && types.includes('audio') ? 'use your camera and microphone'
        : types.includes('video') ? 'use your camera' : 'use your microphone';
    }
    if (!text || !win) return callback(false);
    let origin = '';
    try { origin = new URL(details.requestingUrl || wc.getURL()).origin; } catch { /* ignore */ }
    const key = `${origin}|${permission}`;
    if (permissionMemory.has(key)) return callback(permissionMemory.get(key));
    let site = origin;
    try { site = new URL(origin).host || origin; } catch { /* ignore */ }
    dialog.showMessageBox(win, {
      type: 'question',
      buttons: ['Allow', 'Block'],
      defaultId: 1,
      cancelId: 1,
      title: 'Permission request',
      message: `${site || 'This page'} wants to ${text}`,
      detail: permission === 'openExternal' && details.externalURL ? details.externalURL : undefined,
      checkboxLabel: 'Remember my choice until I close Waypoint',
      checkboxChecked: true,
    }).then(({ response, checkboxChecked }) => {
      const allowed = response === 0;
      if (checkboxChecked) permissionMemory.set(key, allowed);
      callback(allowed);
    }).catch(() => callback(false));
  });

  // Tracker & ad blocker. Never blocks a page itself or anything from the page's own site.
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, callback) => {
    if (details.resourceType === 'mainFrame') {
      if (settings().maxPrivacy) {
        const clean = privacy.stripTracking(details.url);
        if (clean) return callback({ redirectURL: clean });
        const secure = privacy.httpsUpgrade(details.url, httpAllowed);
        if (secure) {
          upgradedHosts.add(new URL(secure).hostname);
          return callback({ redirectURL: secure });
        }
      }
      return callback({});
    }
    if (!settings().blockTrackers) return callback({});
    let host = '';
    try { host = new URL(details.url).hostname; } catch { return callback({}); }
    const hit = blocker.match(host);
    if (!hit) return callback({});
    const t = tabByWebContentsId(details.webContentsId);
    const pageHost = t ? hostOf(t.wc.getURL()) : hostOf(details.referrer);
    if (!t || blocker.sameSite(host, pageHost) || store.trackerAllow.includes(pageHost)) return callback({});
    t.blocked ??= new Map();
    t.blocked.set(hit, (t.blocked.get(hit) || 0) + 1);
    blockedTotal += 1;
    if (t.id === activeId) pushStateSoon();
    callback({ cancel: true });
  });

  // Maximum privacy: ask sites not to sell or share your data (Global Privacy Control), and
  // keep cookies and the full referring address away from other sites a page pulls in.
  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    if (!settings().maxPrivacy) return callback({});
    const h = details.requestHeaders;
    h['Sec-GPC'] = '1';
    h.DNT = '1';
    if (details.resourceType !== 'mainFrame' && isThirdParty(details)) {
      for (const k of Object.keys(h)) if (k.toLowerCase() === 'cookie') delete h[k];
      for (const k of Object.keys(h)) {
        if (k.toLowerCase() !== 'referer') continue;
        try { h[k] = `${new URL(h[k]).origin}/`; } catch { delete h[k]; }
      }
    }
    callback({ requestHeaders: h });
  });
  ses.webRequest.onHeadersReceived((details, callback) => {
    if (!settings().maxPrivacy || details.resourceType === 'mainFrame' || !isThirdParty(details)) return callback({});
    const h = { ...details.responseHeaders };
    let changed = false;
    for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie') { delete h[k]; changed = true; }
    callback(changed ? { responseHeaders: h } : {});
  });

  ses.on('will-download', (_e, item) => {
    const id = nextDownloadId++;
    const info = { id, name: item.getFilename(), state: 'progressing', received: 0, total: item.getTotalBytes(), path: '' };
    downloads.set(id, info);
    let last = 0;
    const update = (force) => {
      const now = Date.now();
      if (!force && now - last < 250) return;
      last = now;
      info.received = item.getReceivedBytes();
      info.total = item.getTotalBytes();
      info.path = item.getSavePath();
      if (info.path) info.name = path.basename(info.path);
      sendUI('download', { ...info });
    };
    item.on('updated', (_ev, state) => { info.state = state === 'interrupted' ? 'interrupted' : 'progressing'; update(false); });
    item.once('done', (_ev, state) => { info.state = state; update(true); });
    update(true);
  });
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

function createWindow() {
  const colors = themeTokens();
  win = new BaseWindow({
    width: 1280,
    height: 840,
    minWidth: 480,
    minHeight: 320,
    title: APP_NAME,
    icon: path.join(ASSETS_DIR, 'logo-blue-256.png'),
    show: false,
    backgroundColor: colors.field,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: colors.field, symbolColor: colors.ink, height: topRowHeight() },
  });

  const preload = path.join(__dirname, 'preload.js');
  const viewPrefs = { preload, contextIsolation: true, sandbox: true };

  ui = new WebContentsView({ webPreferences: viewPrefs });
  ui.setBackgroundColor(colors.field);
  win.contentView.addChildView(ui);

  loaderView = new WebContentsView({ webPreferences: viewPrefs });
  loaderView.setBackgroundColor(colors.surface);
  loaderView.setVisible(false);
  loaderView.webContents.loadFile(path.join(__dirname, 'ui', 'loader.html'));
  win.contentView.addChildView(loaderView);

  claudeBtn = new WebContentsView({ webPreferences: viewPrefs });
  claudeBtn.setBackgroundColor('#00000000');
  claudeBtn.webContents.loadFile(path.join(__dirname, 'ui', 'claude-button.html'));
  win.contentView.addChildView(claudeBtn);

  for (const view of [loaderView, claudeBtn]) {
    const wc = view.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('before-input-event', (event, input) => { if (handleShortcut(input)) event.preventDefault(); });
  }
  layout();

  const uiwc = ui.webContents;
  uiwc.setWindowOpenHandler(() => ({ action: 'deny' }));
  uiwc.on('will-navigate', (e) => e.preventDefault()); // e.g. a link dropped on the toolbar
  uiwc.on('before-input-event', (event, input) => { if (handleShortcut(input)) event.preventDefault(); });
  uiwc.on('context-menu', (_e, p) => showAddressMenu(p));
  uiwc.once('did-finish-load', () => {
    restoreSession();
    for (const url of linksFromArgs(process.argv)) createTab(url);
    win.show();
    if (SMOKE_DIR) runSmokeTest(SMOKE_DIR);
  });
  uiwc.loadFile(path.join(__dirname, 'ui', 'index.html'));

  win.on('resize', layout);
  win.on('enter-full-screen', layout);
  win.on('leave-full-screen', layout);
  win.on('app-command', (_e, command) => {
    if (command === 'browser-backward') goBack();
    if (command === 'browser-forward') goForward();
  });
  win.on('close', () => {
    store.session = {
      tabs: order.filter((id) => !tabs.get(id).private).map((id) => ({ url: restorableUrl(tabs.get(id)), pinned: !!tabs.get(id).pinned })),
      active: order.filter((id) => !tabs.get(id).private).indexOf(activeId),
    };
    saveNow();
  });
  win.on('closed', () => {
    const all = [...tabs.values()];
    tabs.clear();
    order = [];
    for (const t of all) if (!t.wc.isDestroyed()) t.wc.close();
    for (const v of [ui, loaderView, claudeBtn, claudePanel]) if (v && !v.webContents.isDestroyed()) v.webContents.close();
    win = null;
  });
}

function restoreSession() {
  const s = store.session;
  const saved = Array.isArray(s?.tabs) ? s.tabs : (s?.urls || []).map((url) => ({ url, pinned: false }));
  const list = saved.filter((e) => e && typeof e.url === 'string' && e.url && !e.url.startsWith(ERROR_URL));
  if (!list.length || SMOKE_DIR) return void createTab(NEWTAB_URL);
  list.forEach((e) => { createTab(e.url, { activate: false, pinned: !!e.pinned }).quiet = true; });
  const i = Math.max(0, Math.min(Number(s.active) || 0, order.length - 1));
  activateTab(order[i]);
}

nativeTheme.on('updated', () => {
  if (!win) return;
  applyWindowTheme();
  pushState();
});

// Smooth scrolling everywhere, like the rest of the motion in Waypoint.
app.commandLine.appendSwitch('enable-smooth-scrolling');

app.on('second-instance', (_e, argv) => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
  for (const url of linksFromArgs(argv)) createTab(url);
});

app.whenReady().then(() => {
  if (!firstInstance) return;
  if (process.platform === 'win32') app.setAppUserModelId('app.waypoint.browser');
  Menu.setApplicationMenu(null);
  loadStore();
  if (SMOKE_DIR) store.settings = cleanSettings(store.settings);
  nativeTheme.themeSource = themeSourceFor(settings());
  loadAccountKey();
  protocol.handle('waypoint', handleInternal);
  setupSession(session.defaultSession);
  createWindow();
  setTimeout(runSync, 2000); // each is a no-op until you sign in
  setupUpdates();
  setInterval(runSync, 2 * 60 * 1000);
});

app.on('window-all-closed', () => app.quit());
let exitCleared = false;
app.on('before-quit', (e) => {
  if (store.account && syncKey) runSync();
  saveNow();
  if (settings().clearOnExit && !exitCleared && !SMOKE_DIR) {
    exitCleared = true;
    e.preventDefault();
    const ses = session.defaultSession;
    Promise.allSettled([ses.clearStorageData(), ses.clearCache(), ses.clearAuthCache()]).finally(() => app.quit());
  }
});

// ---------------------------------------------------------------------------
// Self-test: `WAYPOINT_SMOKE=<folder> npm start` drives the browser, saves
// screenshots and a JSON report to <folder>, then quits.
// ---------------------------------------------------------------------------

async function runSmokeTest(outDir) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const timeout = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error(`${what} timed out`); })]);
  const settle = async () => {
    await wait(400);
    const t = activeTab();
    if (t && t.wc.isLoading()) await Promise.race([new Promise((r) => t.wc.once('did-stop-loading', r)), wait(10000)]);
    await wait(700);
  };
  const report = { steps: [], captureErrors: [] };
  const capture = async (name) => {
    try {
      const [top, page] = await timeout(Promise.all([ui.webContents.capturePage(), activeTab().wc.capturePage()]), 6000, 'capture');
      fs.writeFileSync(path.join(outDir, `${name}-toolbar.png`), top.toPNG());
      fs.writeFileSync(path.join(outDir, `${name}-page.png`), page.toPNG());
    } catch (err) {
      report.captureErrors.push(`${name}: ${err.message}`); // e.g. window covered or screen locked
    }
  };
  const step = (name, extra = {}) => report.steps.push({ name, ...extra, state: snapshot() });
  try {
    fs.mkdirSync(outDir, { recursive: true });
    await settle();
    step('start', { insets });
    await capture('1-newtab');

    // The logo loader should appear for a real page load and be gone afterwards.
    let loaderSeen = false;
    const poll = setInterval(() => { if (loaderView.getVisible()) loaderSeen = true; }, 30);
    openUrl('example.com');
    await settle();
    clearInterval(poll);
    await wait(400);
    report.loader = { seen: loaderSeen, visibleAfter: loaderView.getVisible() };
    step('navigate example.com');
    await capture('2-example');

    // Dark websites: example.com has its own dark design (kept as is); a light-only page gets darkened.
    const lightPage = path.join(outDir, 'light.html');
    fs.writeFileSync(lightPage, '<!doctype html><title>Light page</title><body style="background:#fff;color:#123;font:20px system-ui;padding:40px"><h1>A light-only page</h1><p>White background, dark text, and a photo that must keep its colours:</p><div style="width:220px;height:140px;background:linear-gradient(90deg,#e53935,#fdd835,#43a047)"></div><img alt="" width="220" height="140" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22220%22 height=%22140%22%3E%3Crect width=%22220%22 height=%22140%22 fill=%22%23ff7a00%22/%3E%3Ccircle cx=%22110%22 cy=%2270%22 r=%2240%22 fill=%22%231e88e5%22/%3E%3C/svg%3E"></body>');
    toggleDarkWeb();
    await wait(800);
    report.darkWebNative = { css: !!activeTab().darkCss };
    createTab(pathToFileURL(lightPage).href);
    await settle();
    const pageBg = () => activeTab().wc.executeJavaScript(`getComputedStyle(document.documentElement).filter`);
    report.darkWeb = { on: settings().darkWeb, css: !!activeTab().darkCss, filter: await pageBg(), source: nativeTheme.themeSource,
      button: await ui.webContents.executeJavaScript(`document.querySelector('#darkweb').getAttribute('aria-pressed')`) };
    await capture('2b-example-dark');
    reloadTab(activeTab());
    await settle();
    report.darkWeb.afterReload = { css: !!activeTab().darkCss, filter: await pageBg() };
    toggleDarkWeb();
    await wait(500);
    report.darkWeb.off = { css: !!activeTab().darkCss, filter: await pageBg(), source: nativeTheme.themeSource };
    closeTab(activeId);

    // Tracker blocker: a page that pulls in two well-known trackers gets both cancelled.
    const trackerPage = path.join(outDir, 'trackers.html');
    fs.writeFileSync(trackerPage, '<!doctype html><title>Tracker test</title><p>Loads two trackers.</p><script src="https://www.google-analytics.com/analytics.js"></script><img src="https://securepubads.g.doubleclick.net/pixel.gif?x=1" alt=""><script>window.loadedGA = typeof ga !== "undefined";</script>');
    createTab(pathToFileURL(trackerPage).href);
    await settle();
    report.blocker = { blocked: blockedCount(activeTab()), domains: [...(activeTab().blocked?.keys() || [])], gaLoaded: await activeTab().wc.executeJavaScript('window.loadedGA') };
    closeTab(activeId);

    // Command palette: open, search, run an action with Enter.
    openPalette();
    await wait(400);
    const uiJs = (code) => ui.webContents.executeJavaScript(code);
    await uiJs(`(() => { const i = document.querySelector('#pal-input'); i.value = 'exa'; i.dispatchEvent(new Event('input')); })()`);
    await wait(700);
    report.palette = { rowsExa: await uiJs(`[...document.querySelectorAll('.pal-row .pal-label')].map((r) => r.textContent)`), overlay };
    await capture('2c-palette');
    await uiJs(`(() => { const i = document.querySelector('#pal-input'); i.value = 'dark web'; i.dispatchEvent(new Event('input')); })()`);
    await wait(500);
    report.palette.firstForDark = await uiJs(`document.querySelector('.pal-row.sel .pal-label')?.textContent`);
    await uiJs(`document.querySelector('#pal-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await wait(500);
    report.palette.ranDarkWeb = settings().darkWeb;
    report.palette.closed = await uiJs(`document.querySelector('#palette').hidden`);
    report.palette.overlayAfter = overlay;
    if (settings().darkWeb) toggleDarkWeb();

    // Split view: example.com on the left, a new tab on the right.
    const before = activeId;
    splitWithNewTab();
    await settle();
    const [L, R] = split.ids;
    const b = (id) => ({ ...tabs.get(id).view.getBounds(), visible: tabs.get(id).view.getVisible() });
    report.split = { showing: splitShowing(), leftIsBefore: L === before, activeRight: activeId === R, left: b(L), right: b(R), page: pageRect(),
      uiSplit: await ui.webContents.executeJavaScript(`[document.body.classList.contains('split'), document.querySelector('#page-frame').dataset.active, document.querySelectorAll('.tab.in-split').length]`) };
    await capture('2d-split');
    setSplitRatio(0.65);
    await wait(150);
    report.split.leftAfterResize = b(L).width;
    tabs.get(L).wc.focus();
    await wait(300);
    report.split.focusMovesActive = activeId === L;
    const third = createTab(NEWTAB_URL);
    await wait(300);
    report.split.otherTabHidesPair = !b(L).visible && !b(R).visible && !splitShowing();
    activateTab(R);
    await wait(200);
    report.split.backShowsPair = splitShowing() && b(L).visible && b(R).visible;
    closeTab(third.id);
    closeTab(R);
    await wait(200);
    report.split.closeEndsSplit = split === null && activeId === L && b(L).width === pageRect().width;

    // Sleeping tabs: a background tab with history sleeps, keeps its title, and wakes with history intact.
    const sleeper = createTab('https://example.com/', { activate: false });
    await wait(2500);
    sleeper.wc.loadURL('https://example.org/');
    await wait(2500);
    const beforeSleep = { title: tabTitle(sleeper), entries: sleeper.wc.navigationHistory.length(), index: sleeper.wc.navigationHistory.getActiveIndex() };
    const slept = sleepTab(sleeper);
    await wait(1200);
    report.sleep = { slept, beforeSleep, sleepingUrl: sleeper.wc.getURL(), titleWhileAsleep: tabTitle(sleeper), urlWhileAsleep: displayUrl(sleeper),
      uiFaded: await ui.webContents.executeJavaScript(`document.querySelectorAll('.tab.sleeping').length`),
      activeCantSleep: !sleepTab(activeTab()) };
    activateTab(sleeper.id);
    await settle();
    await wait(500);
    const h = sleeper.wc.navigationHistory;
    report.sleep.wakeError = sleeper.wakeError || null;
    report.sleep.entriesAfter = sleeper.wc.navigationHistory.getAllEntries().map((e) => e.url);
    report.sleep.woke = { url: sleeper.wc.getURL(), title: tabTitle(sleeper), entries: h.length(), index: h.getActiveIndex(), canGoBack: h.canGoBack(), sleeping: !!sleeper.sleeping };
    closeTab(sleeper.id);

    // Settings page, themes and layouts.
    createTab(SETTINGS_URL);
    await settle();
    report.settingsPage = await activeTab().wc.executeJavaScript(`({
      swatches: document.querySelectorAll('.swatch').length,
      walls: document.querySelectorAll('.wall-pick').length,
      onTheme: document.querySelector('.swatch.on')?.dataset.value,
      field: getComputedStyle(document.documentElement).getPropertyValue('--field').trim(),
    })`);
    await capture('7-settings');
    updateSettings({ theme: 'sunset', tabsPosition: 'side', mode: 'dark' });
    await wait(900);
    report.themedSettings = await activeTab().wc.executeJavaScript(`getComputedStyle(document.documentElement).getPropertyValue('--field').trim()`);
    report.sideInsets = { ...insets };
    await capture('8-side-sunset-dark');
    updateSettings({ theme: 'waypoint', tabsPosition: 'top', mode: 'light', wallpaper: 'aurora' });
    closeTab(activeId);
    createTab();
    await settle();
    await capture('9-newtab-aurora');
    updateSettings({ wallpaper: 'field' });
    closeTab(activeId);

    // Claude panel opens above the page and closes again.
    setClaude(true);
    await wait(900);
    report.claude = { open: claudeOpen, visible: claudePanel.getVisible(), bounds: claudePanel.getBounds(), page: pageRect(), url: claudePanel.webContents.getURL() };
    setClaude(false);
    await wait(500);
    report.claude.closedVisible = claudePanel.getVisible();

    // Account sync against a throwaway folder.
    const syncDir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-sync-test-'));
    const pass = `test-${Math.random().toString(36).slice(2)}`;
    const first = signIn('smoke tester', pass, syncDir);
    const file = sync.accountFile(syncDir, 'smoke tester');
    report.sync = { created: first.created, fileExists: fs.existsSync(file), status: syncState.status };
    signOut();
    try { signIn('smoke tester', 'wrong-passphrase', syncDir); report.sync.wrongPass = 'accepted?!'; } catch (err) { report.sync.wrongPass = err.message; }
    const again = signIn('smoke tester', pass, syncDir);
    report.sync.reSignIn = { created: again.created, bookmarks: store.bookmarks.length };
    signOut();
    fs.rmSync(syncDir, { recursive: true, force: true });

    // ---------- Accounts: tabs from another computer, choosing what syncs ----------
    {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-sync2-'));
      const pass2 = `test-${Math.random().toString(36).slice(2)}`;
      signIn('device tester', pass2, dir);
      const f2 = sync.accountFile(dir, 'device tester');
      const key = sync.deriveKey('device tester', pass2);
      const acct = sync.readRemote(f2, key);
      acct.devices['other-pc'] = { name: 'LAPTOP-TEST', tabs: [{ url: 'https://example.org/', title: 'Example from the laptop' }], updated: Date.now() };
      acct.history.push({ url: 'https://remote-only.example/', title: 'remote', time: Date.now() - 1000 });
      sync.writeRemote(f2, key, acct);
      store.account.what = { ...syncWhat(), history: false };
      runSync();
      const after = sync.readRemote(f2, key);
      report.accounts = {
        devices: (store.devices || []).map((d) => d.name),
        remoteTabs: snapshot().remoteTabs.length,
        myTabsInAccount: after.devices[store.deviceId]?.tabs?.length,
        historyOffNotPulled: !store.history.some((h) => h.url === 'https://remote-only.example/'),
        accountKeepsRemoteHistory: after.history.some((h) => h.url === 'https://remote-only.example/'),
        status: accountStatus().devices,
      };
      createTab(NEWTAB_URL);
      await settle();
      report.accounts.newtabDevices = await activeTab().wc.executeJavaScript(`[...document.querySelectorAll('#devices a')].map((a) => a.textContent)`);
      await capture('20-devices-newtab');
      closeTab(activeId);
      signOut();
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // A local two-site web server (127.0.0.1 and localhost are different sites).
    const http = require('node:http');
    const net = require('node:net');
    const seen = [];
    const server = http.createServer((req, res) => {
      seen.push({ host: req.headers.host, url: req.url, cookie: req.headers.cookie || '', gpc: req.headers['sec-gpc'] || '' });
      if (req.url.startsWith('/first')) {
        res.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'fp=1; Path=/' });
        return res.end('<title>First party</title><p>first</p>');
      }
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(`<title>Page ${req.headers.host}</title><p>${req.url}</p>`);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;

    // ---------- Maximum privacy ----------
    {
      updateSettings({ blockTrackers: false });
      updateSettings({ maxPrivacy: true });
      const t = createTab(`${base}/page?utm_source=news&id=5&fbclid=abc`);
      await settle();
      report.maxPrivacy = {
        url: t.wc.getURL(),
        serverSaw: seen.filter((x) => x.url.startsWith('/page')).map((x) => x.url),
        gpc: seen.filter((x) => x.url.startsWith('/page')).at(-1)?.gpc,
        blockerTurnedOn: settings().blockTrackers,
        webrtc: t.wc.getWebRTCIPHandlingPolicy(),
        upgrade: [privacy.httpsUpgrade('http://example.com/a?b=1', new Set()), privacy.httpsUpgrade('http://192.168.1.4/', new Set()), privacy.httpsUpgrade('http://x.onion/', new Set())],
      };
      await capture('21-maxprivacy');
      t.wc.loadURL('http://neverssl.com/').catch(() => {});
      await settle();
      await wait(2500);
      report.maxPrivacy.neverssl = { url: t.wc.getURL(), fellBackToHttp: httpAllowed.has('neverssl.com'), upgraded: upgradedHosts.has('neverssl.com') };
      closeTab(t.id);
      updateSettings({ maxPrivacy: false });
      report.maxPrivacy.webrtcAfterOff = activeTab().wc.getWebRTCIPHandlingPolicy();
    }

    // ---------- Private tabs ----------
    {
      const histBefore = store.history.length;
      const p = newPrivateTab();
      await settle();
      report.privateTab = {
        url: p.wc.getURL(),
        newtab: await p.wc.executeJavaScript(`({ note: !document.getElementById('private-note').hidden, tiles: document.getElementById('tiles').hidden, devices: document.getElementById('devices').hidden, title: document.title, bodyPrivate: document.body.classList.contains('private') })`),
        chip: await uiJs(`({ shown: !document.getElementById('private-chip').hidden, text: document.querySelector('#private-chip .t').textContent })`),
        tabClass: await uiJs(`!!document.querySelector('.tab.private.active')`),
        separateSession: p.wc.session !== session.defaultSession,
      };
      await capture('22-private-newtab');
      p.wc.loadURL(`${base}/first`);
      await settle();
      report.privateTab.cookieInPrivate = (await p.wc.session.cookies.get({ name: 'fp' })).length;
      report.privateTab.cookieInNormal = (await session.defaultSession.cookies.get({ name: 'fp' })).length;
      report.privateTab.historyUnchanged = store.history.length === histBefore;
      report.privateTab.webrtc = p.wc.getWebRTCIPHandlingPolicy();
      const ps = p.wc.session;
      closeTab(p.id);
      await wait(800);
      report.privateTab.cookieAfterClose = (await ps.cookies.get({ name: 'fp' })).length;
      report.privateTab.notInClosedTabs = !closedTabs.some((c) => c.url.includes(`:${port}/first`));
    }

    // ---------- Tor for private tabs, against a stand-in SOCKS5 proxy on Tor Browser's port ----------
    {
      const socksSeen = [];
      const socks = net.createServer((c) => {
        c.on('error', () => {});
        c.once('data', () => {
          c.write(Buffer.from([5, 0]));
          c.once('data', (req) => {
            let host = '';
            let i = 4;
            if (req[3] === 3) { host = req.slice(5, 5 + req[4]).toString(); i = 5 + req[4]; }
            else if (req[3] === 1) { host = [...req.slice(4, 8)].join('.'); i = 8; }
            socksSeen.push(`${host}:${req.readUInt16BE(i)}`);
            const up = net.connect(port, '127.0.0.1', () => {
              c.write(Buffer.from([5, 0, 0, 1, 127, 0, 0, 1, 0, 0]));
              up.pipe(c);
              c.pipe(up);
            });
            up.on('error', () => c.destroy());
          });
        });
      });
      const listening = await new Promise((r) => { socks.once('error', () => r(false)); socks.listen(9150, '127.0.0.1', () => r(true)); });
      if (!listening) {
        report.tor = { skipped: 'port 9150 is in use (Tor Browser running?)' };
      } else {
        const st = await setTor(true);
        openUrl('smoketest.onion/hello'); // from a normal tab: opens a private Tor tab
        await settle();
        const t = activeTab();
        report.tor = {
          state: st,
          openedPrivate: !!t.private,
          url: t.wc.getURL(),
          title: await t.wc.executeJavaScript('document.title').catch((e) => String(e)),
          proxySaw: [...socksSeen],
          chip: await uiJs(`document.querySelector('#private-chip .t').textContent`),
          toUrl: toUrl('abc.onion'),
        };
        await capture('23-tor');
        // Tor goes away: private tabs fail closed instead of leaking.
        await new Promise((r) => socks.close(r));
        privateReady = applyTor();
        await privateReady;
        t.wc.loadURL('http://example.com/').catch(() => {});
        await settle();
        await wait(1500);
        report.tor.missingState = torState.status;
        report.tor.missingPage = await activeTab().wc.executeJavaScript(`document.getElementById('headline')?.textContent || location.href`).catch((e) => String(e));
        await capture('24-tor-missing');
        closeTab(activeTab().id);
        await setTor(false);
        report.tor.offState = torState.status;
      }
      if (listening) socks.close();
    }
    server.close();

    // ---------- Waypoint's own Tor, on the real Tor network ----------
    if (torEngine()) {
      const t0 = Date.now();
      await setTor(true); // nothing on 9150/9050 now, so the built-in engine starts
      report.ownTor = { startedOwn: !!torState.own, firstStatus: torState.status, port: torState.port };
      for (let i = 0; i < 120 && ownTor.progress < 100; i++) await wait(1000);
      report.ownTor.bootstrapped = ownTor.progress;
      report.ownTor.seconds = Math.round((Date.now() - t0) / 1000);
      const tt = newPrivateTab('https://check.torproject.org/api/ip');
      await settle();
      await wait(2000);
      report.ownTor.check = await tt.wc.executeJavaScript('document.body.innerText').catch((e) => String(e));
      report.ownTor.chip = await uiJs(`document.querySelector('#private-chip .t').textContent`);
      report.ownTor.torButton = await uiJs(`!!document.getElementById('tor-btn').querySelector('svg')`);
      closeTab(tt.id);
      await setTor(false);
      report.ownTor.stopped = !ownTor.proc;
    } else {
      report.ownTor = { skipped: 'no engine in build/tor' };
    }

    // ---------- Password manager, against a local sign-in page ----------
    {
      const http = require('node:http');
      const loginPage = '<title>Sign in</title><form action="/welcome" method="post"><input name="user" id="user" type="email"><input name="pass" id="pass" type="password"><button id="go">Sign in</button></form>';
      const pwServer = http.createServer((req, res) => {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(req.url.startsWith('/welcome') ? '<title>Welcome</title><p>signed in</p>' : loginPage);
      });
      await new Promise((r) => pwServer.listen(0, '127.0.0.1', r));
      const site = `http://127.0.0.1:${pwServer.address().port}`;
      const signInWith = async (t, user, pass) => {
        await t.wc.executeJavaScript(`document.getElementById('user').value = ${JSON.stringify(user)}; document.getElementById('pass').value = ${JSON.stringify(pass)}; document.getElementById('go').click();`);
        await settle();
        await wait(800);
      };
      const t = createTab(`${site}/login`);
      await settle();
      await signInWith(t, 'me@school.test', 'Correct-Horse-9');
      const saved = store.passwords.find((p) => p.origin === site);
      report.passwords = {
        saved: !!saved,
        username: saved?.username,
        storedEncrypted: !!saved && !JSON.stringify(saved).includes('Correct-Horse-9'),
        decrypts: saved ? unseal(saved.secret) === 'Correct-Horse-9' : false,
      };
      t.wc.loadURL(`${site}/login`);
      await settle();
      await wait(1200);
      report.passwords.autofilled = await t.wc.executeJavaScript(`[document.getElementById('user').value, document.getElementById('pass').value === 'Correct-Horse-9']`);
      report.passwords.navLogins = snapshot().nav.logins;
      report.passwords.keyButton = await uiJs(`!document.getElementById('keys').hidden`);
      report.passwords.otherSiteCanRead = await t.wc.executeJavaScript(`fetch('waypoint://passwords/data.json', { headers: { 'x-waypoint': 'passwords' } }).then((r) => 'status ' + r.status).catch((e) => 'blocked: ' + e.message)`);
      await capture('27-password-autofill');
      // Signing in again with a changed password offers an update.
      await signInWith(t, 'me@school.test', 'New-Horse-10');
      report.passwords.updated = unseal(store.passwords.find((p) => p.origin === site).secret) === 'New-Horse-10' && store.passwords.filter((p) => p.origin === site).length === 1;
      closeTab(t.id);

      // Private tabs never save.
      const p = newPrivateTab(`${site}/login`);
      await settle();
      await signInWith(p, 'secret@school.test', 'Private-Pass-1');
      report.passwords.privateSaved = store.passwords.some((x) => x.username === 'secret@school.test');
      closeTab(p.id);

      // The passwords page.
      createTab(PASSWORDS_URL);
      await settle();
      report.passwords.page = await activeTab().wc.executeJavaScript(`(async () => {
        const rows = document.querySelectorAll('#list .pw-row').length;
        document.querySelector('#list .pw-row .pw-actions button').click();
        await new Promise((r) => setTimeout(r, 500));
        return { rows, revealed: document.querySelector('#list .pw-secret').textContent, generated: document.getElementById('generated').textContent.length, count: document.getElementById('count').textContent };
      })()`);
      await capture('28-passwords-page');
      closeTab(activeTab().id);

      // Passwords sync inside the encrypted account file.
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-pwsync-'));
      const pass3 = `test-${Math.random().toString(36).slice(2)}`;
      signIn('pw tester', pass3, dir);
      const acct = sync.readRemote(sync.accountFile(dir, 'pw tester'), sync.deriveKey('pw tester', pass3));
      report.passwords.inAccount = (acct.passwords || []).some((x) => x.origin === site && x.password === 'New-Horse-10');
      report.passwords.accountFileHidesIt = !fs.readFileSync(sync.accountFile(dir, 'pw tester'), 'utf8').includes('New-Horse-10');
      signOut();
      fs.rmSync(dir, { recursive: true, force: true });
      pwServer.close();
    }

    // ---------- Import from Edge (a fake profile) ----------
    {
      const fakeLocal = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-import-test-'));
      const root = path.join(fakeLocal, 'Microsoft', 'Edge', 'User Data');
      const prof = path.join(root, 'Default');
      fs.mkdirSync(prof, { recursive: true });
      fs.writeFileSync(path.join(root, 'Local State'), JSON.stringify({ profile: { info_cache: { Default: { name: 'Personal' } } } }));
      fs.writeFileSync(path.join(prof, 'Bookmarks'), JSON.stringify({ roots: {
        bookmark_bar: { children: [{ type: 'url', name: 'Edge bookmark', url: 'https://edge-import.example/' },
          { type: 'folder', name: 'Work', children: [{ type: 'url', name: 'Nested', url: 'https://nested.example/' }] }] },
        other: { children: [] } } }));
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(path.join(prof, 'History'));
      db.exec('CREATE TABLE urls(id INTEGER PRIMARY KEY, url TEXT, title TEXT); CREATE TABLE visits(id INTEGER PRIMARY KEY, url INTEGER, visit_time INTEGER);');
      db.prepare('INSERT INTO urls VALUES (1, ?, ?)').run('https://edge-history.example/', 'From Edge');
      db.prepare('INSERT INTO visits VALUES (1, 1, ?)').run((Date.now() - 3600e3 + 11644473600000) * 1000);
      db.close();
      const realLocal = process.env.LOCALAPPDATA;
      process.env.LOCALAPPDATA = fakeLocal;
      const importSync = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-import-sync-'));
      signIn('import tester', `test-${Math.random().toString(36).slice(2)}`, importSync);
      try {
        createTab(`${SETTINGS_URL}#import`);
        await settle();
        report.import = await activeTab().wc.executeJavaScript(`(async () => {
          const opts = [...document.querySelectorAll('#import-source option')].map((o) => o.textContent);
          document.getElementById('import-run').click();
          for (let i = 0; i < 60 && !/Imported|already|Couldn|Close|Choose/.test(document.getElementById('import-result').textContent); i++) await new Promise((r) => setTimeout(r, 100));
          return { opts, result: document.getElementById('import-result').textContent };
        })()`);
        report.import.inStore = {
          bookmark: store.bookmarks.some((b) => b.url === 'https://nested.example/'),
          history: store.history.some((h) => h.url === 'https://edge-history.example/' && Math.abs(h.time - (Date.now() - 3600e3)) < 60e3),
        };
        signOut();
        report.import.clearedOnSignOut = !store.bookmarks.some((b) => b.url === 'https://nested.example/');
        report.import.importNeedsAccount = await activeTab().wc.executeJavaScript(`(async () => {
          document.getElementById('import-result').textContent = '';
          document.getElementById('import-run').click();
          for (let i = 0; i < 40 && !document.getElementById('import-result').textContent.includes('Sign in'); i++) await new Promise((r) => setTimeout(r, 100));
          return document.getElementById('import-result').textContent;
        })()`);
        await capture('25-import');
        activeTab().wc.executeJavaScript(`location.hash = 'privacy'; document.getElementById('privacy').scrollIntoView()`).catch(() => {});
        await wait(600);
        await capture('26-privacy-settings');
        activeTab().wc.executeJavaScript(`document.getElementById('account').scrollIntoView()`).catch(() => {});
        await wait(400);
        closeTab(activeTab().id);
      } finally {
        process.env.LOCALAPPDATA = realLocal;
        if (store.account) signOut();
        fs.rmSync(fakeLocal, { recursive: true, force: true });
        fs.rmSync(importSync, { recursive: true, force: true });
      }
    }

    toggleBookmark();
    await wait(100);
    step('bookmark');
    report.suggestExam = suggest('exam');
    report.toUrl = ['example.com', 'localhost:3000', 'hello world', 'https://a.b/c', '192.168.1.1', 'foo:8080']
      .map((s) => [s, toUrl(s)]);

    commands.find('domain', { findNext: true, forward: true });
    await wait(600);

    createTab('https://example.org', { activate: false });
    await wait(200);
    step('background tab');
    activateTab(order[1]);
    await settle();
    step('switch tab');

    openUrl('no-such-host.invalid');
    await settle();
    await wait(800);
    step('error page');
    await capture('3-error');

    reloadTab(activeTab());
    await settle();
    await wait(800);
    const entries = () => activeTab().wc.navigationHistory.getAllEntries().map((e) => e.url);
    step('reload error page', { entries: entries() });

    goBack();
    await settle();
    step('back', { entries: entries() });

    createTab(HISTORY_URL);
    await settle();
    step('history page');
    await capture('4-history');

    openUrl('electron framework');
    await settle();
    await wait(4000);
    report.searchPage = await activeTab().wc.executeJavaScript(`({
      title: document.title,
      results: document.querySelectorAll('.r').length,
      local: document.querySelectorAll('.local-item').length,
      about: !document.getElementById('about').hidden,
      notice: document.querySelector('.notice')?.textContent || null,
      first: document.querySelector('.r-title')?.href || null,
      more: !!document.querySelector('.more'),
    })`);
    step('search');
    await capture('6-search');

    // Onion sites are searchable by keyword and show a curated Tor section.
    const onionTab = createTab(SEARCH_URL + encodeURIComponent('bbc news'));
    await settle();
    await wait(2500);
    report.onionSearch = {
      directMatch: require('./onion-sites').matchOnions('bbc news').map((o) => o.name),
      section: await onionTab.wc.executeJavaScript(`({
        shown: document.querySelectorAll('.onions .r.onion').length,
        names: [...document.querySelectorAll('.onions .r-host')].map((e) => e.textContent),
        tag: document.querySelector('.onion-tag')?.textContent || null,
        firstIsOnion: /\\.onion\\//.test(document.querySelector('.onions .r-title')?.href || ''),
      })`).catch((e) => String(e)),
    };
    await capture('6b-onion-search');
    closeTab(onionTab.id);
    await settle();

    // Onion-only browse mode: the whole directory, grouped, no web results.
    const onionOnlyTab = createTab(`${SEARCH_URL}&onion=1`);
    await settle();
    await wait(1500);
    report.onionOnly = await onionOnlyTab.wc.executeJavaScript(`({
      toggleOn: document.getElementById('onion-toggle')?.classList.contains('on'),
      count: document.querySelectorAll('.onions .r.onion').length,
      categories: [...document.querySelectorAll('.onion-cat')].map((e) => e.textContent),
      noWeb: !document.querySelector('.section-label')?.textContent.includes('Web'),
    })`).catch((e) => String(e));
    await capture('6c-onion-only');
    closeTab(onionOnlyTab.id);
    await settle();
    report.torIdentity = { hasControlFn: typeof torNewIdentity === 'function', hasCmd: typeof commands.newTorIdentity === 'function' };

    const searchTab = activeTab();
    const navs = [];
    searchTab.wc.on('did-start-navigation', (d) => { if (d.isMainFrame) navs.push(d.url); });
    report.moreBefore = { url: searchTab.wc.getURL(), more: await searchTab.wc.executeJavaScript(`document.querySelector('.more')?.outerHTML || null`) };
    await searchTab.wc.executeJavaScript(`document.querySelector('.more')?.click()`);
    await wait(5000);
    report.searchPage2 = await searchTab.wc.executeJavaScript(`document.querySelectorAll('.r').length`).catch((e) => String(e));
    report.moreAfter = { url: searchTab.wc.getURL(), navs, active: activeTab() === searchTab };

    createTab();
    await settle();
    await capture('5-newtab-with-bookmark');
    closeTab(activeId);
    reopenClosedTab();
    step('close/reopen');
  } catch (err) {
    report.error = String(err && err.stack || err);
  }
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  // Close like a user would; if a page (e.g. claude.ai) holds the quit up, don't wait forever.
  if (win && !win.isDestroyed()) win.close();
  app.quit();
  setTimeout(() => app.exit(0), 4000);
}
