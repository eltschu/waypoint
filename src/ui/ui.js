'use strict';

const api = window.waypoint;
const $ = (selector) => document.querySelector(selector);

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

const ICONS = {
  back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  forward: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  reload: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  stop: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',
  star: '<path d="m12 2.5 2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z"/>',
  dots: '<circle cx="12" cy="5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="19" r="1.3" fill="currentColor"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/>',
  waypoint: '<path d="M12 3 5 20l7-4 7 4z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  mute: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/>',
  shieldOff: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m4 4 16 16"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 1 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A5.7 5.7 0 0 0 22 9.7C22 5.4 17.5 2 12 2z"/>',
  layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  sparkle: '<path d="M12 3c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7z"/>',
  pin: '<path d="M12 17v5"/><path d="M9 3h6l-1 6 4 4H6l4-4z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3"/><path d="m16 7 3 3"/><path d="m18 5 2 2"/>',
  mask: '<path d="M2 12h20"/><path d="M5 12 7 5h10l2 7"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><path d="M10 17h4"/>',
  onion: '<path d="M12 3c-1 3-6 5-6 11a6 6 0 0 0 12 0c0-6-5-8-6-11z"/><path d="M12 9c-1 2-3 3-3 6a3 3 0 0 0 6 0c0-3-2-4-3-6z"/>',
  download: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};

function icon(name, className = '') {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" `
    + `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);

// ---------------------------------------------------------------------------
// Elements & state
// ---------------------------------------------------------------------------

const chromeEl = $('#chrome');
const tabsEl = $('#tabs');
const addr = $('#address');
const omnibox = $('#omnibox');
const siteIcon = $('#site-icon');
const siteLabel = $('#site-label');
const sugEl = $('#suggestions');
const bmBar = $('#bookmarks-bar');
const findbar = $('#findbar');
const findInput = $('#find-input');
const findCount = $('#find-count');
const downloadsEl = $('#downloads');
const btn = {
  back: $('#back'), forward: $('#forward'), reload: $('#reload'), home: $('#home'),
  star: $('#star'), zoom: $('#zoom'), menu: $('#menu'), newTab: $('#new-tab'), account: $('#account'), darkweb: $('#darkweb'),
};
const pretty = $('#pretty');
const indicator = $('#tab-indicator');
const frame = $('#page-frame');

let state = { tabs: [], activeId: null, nav: {}, bookmarks: [], showBookmarksBar: true, searchName: 'the web' };
const tabEls = new Map();
const brokenIcons = new Set();
let addrDirty = false;

api.onState((s) => { state = s; render(); });

// ---------------------------------------------------------------------------
// Theme & layout (from settings)
// ---------------------------------------------------------------------------

let layoutKey = '';
function applyLook() {
  const t = state.theme;
  if (t) {
    const root = document.documentElement.style;
    for (const [k, v] of Object.entries({ field: t.field, 'field-deep': t.fieldDeep, 'field-glow': t.fieldGlow, glow: t.glow || t.fieldGlow,
      ink: t.ink, cut: t.cut, 'cut-ink': t.cutInk, accent: t.accent })) root.setProperty(`--${k}`, v);
    root.setProperty('--top-h', `${state.topHeight}px`);
    document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light';
  }
  const s = state.settings || {};
  const side = s.tabsPosition === 'side';
  document.body.classList.toggle('side', side);
  document.body.classList.toggle('compact', !!s.compact);
  document.body.classList.toggle('edge', s.floatingPage === false);
  document.body.classList.toggle('no-home', s.showHome === false);
  document.body.dataset.motion = s.motion || 'full';
  const key = side ? 'side' : 'top';
  if (key !== layoutKey) {
    layoutKey = key;
    // Side tabs: the tab list moves to the sidebar and the toolbar moves up into the title row.
    if (side) {
      $('#sidebar').append(btn.newTab, tabsEl);
      $('#tabstrip').insertBefore($('#toolbar'), $('.drag-space'));
    } else {
      $('#tabstrip').insertBefore(tabsEl, $('.drag-space'));
      $('#tabstrip').insertBefore(btn.newTab, $('.drag-space'));
      chromeEl.insertBefore($('#toolbar'), bmBar);
    }
    indicator.classList.remove('ready');
  }
}

// The page sits where #page-frame is: tell the main process.
let lastInsets = '';
function reportInsets() {
  const r = frame.getBoundingClientRect();
  const insets = {
    top: Math.round(r.top), left: Math.round(r.left),
    right: Math.round(window.innerWidth - r.right), bottom: Math.round(window.innerHeight - r.bottom),
  };
  const root = document.body.style;
  root.setProperty('--hx', `${r.left}px`);
  root.setProperty('--hy', `${r.top}px`);
  root.setProperty('--hw', `${r.width}px`);
  root.setProperty('--hh', `${r.height}px`);
  const key = JSON.stringify(insets);
  if (key !== lastInsets) { lastInsets = key; api.send('insets', insets); }
}
new ResizeObserver(reportInsets).observe(frame);
new ResizeObserver(reportInsets).observe(chromeEl);
window.addEventListener('resize', reportInsets);

const handlers = {
  palette: () => openPalette(),
  'focus-address': () => { addr.focus(); addr.select(); },
  'open-find': openFind,
  'close-find': () => closeFind(false),
  'find-next': (dir) => {
    if (findbar.hidden || !findInput.value) return openFind();
    api.send('find', findInput.value, { forward: dir > 0, findNext: false });
  },
  'find-result': ({ active, matches }) => {
    findCount.textContent = matches ? `${active}/${matches}` : 'No results';
    findCount.classList.toggle('none', !matches);
  },
  download: (d) => {
    if (d.state === 'cancelled' && !d.received) downloads.delete(d.id);
    else downloads.set(d.id, d);
    renderDownloads();
  },
  toast: ({ text }) => showToast(text),
};

let toastTimer = null;
function showToast(text) {
  const t = $('#toast');
  if (!t || !text) return;
  t.textContent = text;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => { t.hidden = true; }, 250);
  }, 3200);
}
api.onEvent((name, data) => handlers[name]?.(data));

function render() {
  renderDarkWeb();
  renderShield();
  renderPrivate();
  renderKeys();
  renderUpdate();
  renderSplit();
  applyLook();
  renderTabs();
  renderToolbar();
  renderBookmarks();
  renderAccount();
  reportInsets();
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

const TAB_MIME = 'application/x-waypoint-tab';

function makeTab(id) {
  const el = document.createElement('div');
  el.className = 'tab';
  el.draggable = true;
  el.setAttribute('role', 'tab');
  el.innerHTML = `<div class="tab-inner">
      <span class="fav"><span class="spinner swirl"></span>${icon('globe', 'globe')}</span>
      <span class="title"></span>
      <button class="audio" tabindex="-1"></button>
      <button class="close" tabindex="-1" title="Close tab (Ctrl+W)" aria-label="Close tab">${icon('close')}</button>
    </div>`;
  el.addEventListener('mousedown', (e) => {
    if (e.button === 1) e.preventDefault(); // no autoscroll
    if (e.button === 0 && !e.target.closest('button')) api.send('activate', id);
  });
  el.addEventListener('auxclick', (e) => {
    if (e.button === 1) { e.preventDefault(); api.send('closeTab', id); }
  });
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); api.send('tabMenu', id); });
  el.querySelector('.close').addEventListener('click', (e) => { e.stopPropagation(); api.send('closeTab', id); });
  el.querySelector('.audio').addEventListener('click', (e) => { e.stopPropagation(); api.send('toggleMute', id); });
  el.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData(TAB_MIME, String(id));
    e.dataTransfer.effectAllowed = 'move';
    el.classList.add('dragging');
  });
  el.addEventListener('dragend', () => el.classList.remove('dragging'));
  return el;
}

tabsEl.addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes(TAB_MIME)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
});
tabsEl.addEventListener('drop', (e) => {
  const id = Number(e.dataTransfer.getData(TAB_MIME));
  if (!id) return;
  e.preventDefault();
  const els = [...tabsEl.querySelectorAll('.tab')];
  const side = document.body.classList.contains('side');
  let index = els.length;
  for (let i = 0; i < els.length; i += 1) {
    const r = els[i].getBoundingClientRect();
    if (side ? e.clientY < r.top + r.height / 2 : e.clientX < r.left + r.width / 2) { index = i; break; }
  }
  api.send('moveTab', id, index);
});
$('#tabstrip').addEventListener('dblclick', (e) => {
  if (e.target === tabsEl) api.send('newTab');
});

function placeIndicator() {
  const el = tabEls.get(state.activeId);
  if (!el) { indicator.classList.remove('ready'); return; }
  const s = indicator.style;
  s.setProperty('--ix', `${el.offsetLeft}px`);
  s.setProperty('--iy', `${el.offsetTop}px`);
  s.setProperty('--iw', `${el.offsetWidth}px`);
  s.setProperty('--ih', `${el.offsetHeight}px`);
  if (!indicator.classList.contains('ready')) requestAnimationFrame(() => indicator.classList.add('ready'));
}
new ResizeObserver(() => placeIndicator()).observe(tabsEl);

function renderTabs() {
  const pinned = state.tabs.filter((t) => t.pinned).length;
  tabsEl.style.setProperty('--n', String(state.tabs.length - pinned + pinned * 0.2));
  const live = new Set(state.tabs.map((t) => t.id));
  for (const [id, el] of tabEls) {
    if (!live.has(id)) { el.remove(); tabEls.delete(id); }
  }
  state.tabs.forEach((t, i) => {
    let el = tabEls.get(t.id);
    if (!el) { el = makeTab(t.id); tabEls.set(t.id, el); }
    const slot = tabsEl.children[i + 1]; // children[0] is the indicator
    if (slot !== el) tabsEl.insertBefore(el, slot || null);

    const active = t.id === state.activeId;
    el.classList.toggle('active', active);
    el.setAttribute('aria-selected', String(active));
    el.classList.toggle('loading', t.loading);
    el.classList.toggle('unseen', !!t.unseen);
    el.classList.toggle('pinned', !!t.pinned);
    el.classList.toggle('in-split', (state.splitIds || []).includes(t.id));
    el.classList.toggle('sleeping', !!t.sleeping);
    el.classList.toggle('private', !!t.private);
    el.querySelector('.title').textContent = t.title;
    el.title = (t.url ? `${t.title}\n${t.url}` : t.title) + (t.sleeping ? "\nSleeping to save memory. Click to wake it." : "") + (t.private ? "\nPrivate tab: nothing is saved after you close it." : "");

    const fav = t.favicon && !brokenIcons.has(t.favicon) ? t.favicon : null;
    el.classList.toggle('nofav', !fav);
    let img = el.querySelector('.fav img');
    if (fav && !img) {
      img = document.createElement('img');
      img.alt = '';
      img.addEventListener('error', () => { brokenIcons.add(img.dataset.src); el.classList.add('nofav'); });
      el.querySelector('.fav').prepend(img);
    }
    if (fav && img.dataset.src !== fav) { img.dataset.src = fav; img.src = fav; }

    const audioState = t.muted ? 'mute' : t.audible ? 'volume' : '';
    el.classList.toggle('has-audio', !!audioState);
    const audio = el.querySelector('.audio');
    if (audio.dataset.state !== audioState) {
      audio.dataset.state = audioState;
      audio.innerHTML = audioState ? icon(audioState) : '';
      audio.title = t.muted ? 'Unmute tab' : 'Mute tab';
    }
  });
  // Tabs animate in; measure once they're laid out.
  requestAnimationFrame(placeIndicator);
  const active = tabEls.get(state.activeId);
  if (active && document.body.classList.contains('side')) active.scrollIntoView({ block: 'nearest' });
}

// ---------------------------------------------------------------------------
// Toolbar
// ---------------------------------------------------------------------------

btn.back.addEventListener('click', () => api.send('back'));
btn.forward.addEventListener('click', () => api.send('forward'));
btn.reload.addEventListener('click', () => api.send(state.nav.loading ? 'stop' : 'reload'));
btn.home.addEventListener('click', () => api.send('home'));
btn.star.addEventListener('click', () => api.send('toggleBookmark'));
btn.zoom.addEventListener('click', () => api.send('zoom', 0));
btn.menu.addEventListener('click', () => api.send('appMenu'));
btn.newTab.addEventListener('click', () => api.send('newTab'));
btn.account.addEventListener('click', () => api.send('accountMenu'));
btn.darkweb.addEventListener('click', () => api.send('darkWeb'));

function renderDarkWeb() {
  const on = !!state.settings?.darkWeb;
  if (btn.darkweb.dataset.on === String(on)) return;
  btn.darkweb.dataset.on = String(on);
  btn.darkweb.innerHTML = icon(on ? 'sun' : 'moon');
  btn.darkweb.setAttribute('aria-pressed', String(on));
  btn.darkweb.title = on ? 'Back to normal websites (Ctrl+Shift+D)' : 'Dark websites (Ctrl+Shift+D)';
  btn.darkweb.classList.toggle('on', on);
}

function renderAccount() {
  const a = state.account;
  const key = a ? `${a.name}|${a.status}` : '';
  if (btn.account.dataset.key === key && btn.account.innerHTML) return;
  btn.account.dataset.key = key;
  if (!a) {
    btn.account.innerHTML = icon('user');
    btn.account.title = 'Sign in to sync your stuff between computers';
    return;
  }
  const avatar = document.createElement('span');
  avatar.className = `avatar${a.status === 'error' ? ' error' : ''}`;
  avatar.textContent = (a.name[0] || '?').toUpperCase();
  btn.account.replaceChildren(avatar);
  btn.account.title = a.status === 'error' ? `${a.name}: sync needs attention` : `${a.name}: synced`;
}

function renderToolbar() {
  const nav = state.nav || {};
  const url = nav.url || '';
  btn.back.disabled = !nav.canGoBack;
  btn.forward.disabled = !nav.canGoForward;

  const mode = nav.loading ? 'stop' : 'reload';
  if (btn.reload.dataset.mode !== mode) {
    btn.reload.dataset.mode = mode;
    btn.reload.innerHTML = icon(mode);
    btn.reload.title = nav.loading ? 'Stop loading' : 'Reload (Ctrl+R)';
    btn.reload.setAttribute('aria-label', nav.loading ? 'Stop loading' : 'Reload');
  }

  const editing = document.activeElement === addr && addrDirty;
  if (!editing && addr.value !== url) addr.value = url;
  setPretty(url, nav.error);

  let kind = 'search';
  let tip = '';
  if (!editing && url) {
    if (nav.error) { kind = 'info'; tip = 'This page couldn’t load'; }
    else if (url.startsWith('https://')) { kind = 'lock'; tip = 'Connection is secure'; }
    else if (url.startsWith('http://')) { kind = 'alert'; tip = 'Connection is not secure'; }
    else if (url.startsWith('waypoint://')) { kind = 'waypoint'; tip = 'Waypoint page'; }
    else { kind = 'info'; tip = url.split(':')[0] + ' page'; }
  }
  if (siteIcon.dataset.kind !== kind) {
    siteIcon.dataset.kind = kind;
    siteIcon.innerHTML = kind === 'waypoint' ? '<span class="swirl"></span>' : icon(kind);
  }
  siteIcon.className = kind === 'alert' ? 'insecure' : kind === 'waypoint' ? 'internal' : '';
  siteIcon.title = tip;
  siteLabel.hidden = kind !== 'alert';

  const canBookmark = !!url && !url.startsWith('waypoint:');
  btn.star.disabled = !canBookmark;
  btn.star.classList.toggle('on', !!nav.bookmarked);
  btn.star.title = nav.bookmarked ? 'Remove bookmark (Ctrl+D)' : 'Bookmark this page (Ctrl+D)';

  btn.zoom.hidden = !nav.zoom || nav.zoom === 100;
  btn.zoom.textContent = `${nav.zoom}%`;
}

function setPretty(url, error) {
  let host = '';
  let rest = '';
  try {
    const u = new URL(url);
    if (/^https?:$/.test(u.protocol) && !error) {
      host = u.hostname.replace(/^www\./, '');
      rest = (u.pathname === '/' ? '' : u.pathname) + u.search + u.hash;
      if (u.port) host += `:${u.port}`;
    }
  } catch { /* not a URL: show it as typed */ }
  omnibox.classList.toggle('pretty', !!host);
  pretty.firstChild.textContent = host;
  pretty.lastChild.textContent = rest;
}

// ---------------------------------------------------------------------------
// Bookmarks bar
// ---------------------------------------------------------------------------

function hue(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

function letterIcon(label) {
  const s = document.createElement('span');
  s.className = 'letter';
  const clean = String(label || '?').replace(/^https?:\/\/(www\.)?/i, '');
  s.textContent = (clean[0] || '?').toUpperCase();
  s.style.setProperty('--h', hue(clean));
  return s;
}

function siteIconEl(src, label) {
  if (!src || brokenIcons.has(src)) return letterIcon(label);
  const img = document.createElement('img');
  img.alt = '';
  img.src = src;
  img.addEventListener('error', () => { brokenIcons.add(src); img.replaceWith(letterIcon(label)); });
  return img;
}

let bookmarksKey = '';
function renderBookmarks() {
  bmBar.hidden = !state.showBookmarksBar;
  const key = JSON.stringify(state.bookmarks);
  if (key === bookmarksKey) return;
  bookmarksKey = key;
  bmBar.replaceChildren();

  if (!state.bookmarks.length) {
    const hint = document.createElement('span');
    hint.className = 'bm-hint';
    const kbd = document.createElement('kbd');
    kbd.textContent = 'Ctrl+D';
    hint.append('Press ', kbd, ' or click the star to pin a page here.');
    bmBar.append(hint);
    return;
  }
  for (const b of state.bookmarks) {
    const el = document.createElement('button');
    el.className = 'bm';
    el.title = `${b.title}\n${b.url}`;
    const label = document.createElement('span');
    label.textContent = b.title || b.url;
    el.append(siteIconEl(b.favicon, b.title || b.url), label);
    el.addEventListener('click', (e) => api.send('openUrl', b.url, e.ctrlKey ? 'background' : e.shiftKey ? 'foreground' : 'current'));
    el.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    el.addEventListener('auxclick', (e) => { if (e.button === 1) api.send('openUrl', b.url, 'background'); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); api.send('bookmarkMenu', b.url); });
    bmBar.append(el);
  }
}

// ---------------------------------------------------------------------------
// Address bar & suggestions
// ---------------------------------------------------------------------------

let typed = '';
let suggestions = { primary: null, items: [] };
let selected = -1;
let requestToken = 0;
let overlayOn = false;
let paletteOpen = false;
let selectOnMouseUp = false;

const rows = () => [suggestions.primary, ...suggestions.items].filter(Boolean);

function setOverlay(on) {
  on = on || paletteOpen; // the palette keeps the chrome on top while it is open
  if (on === overlayOn) return;
  overlayOn = on;
  reportInsets();
  document.body.classList.toggle('overlay', on);
  api.send('overlay', on);
}

function go(text, where = 'current') {
  const value = String(text || '').trim();
  if (!value) return;
  api.send('navigate', value, where);
  addrDirty = false;
  hideSuggestions();
  addr.blur();
  renderToolbar();
}

addr.addEventListener('mousedown', () => { if (document.activeElement !== addr) selectOnMouseUp = true; });
addr.addEventListener('mouseup', (e) => {
  if (!selectOnMouseUp) return;
  selectOnMouseUp = false;
  if (addr.selectionStart === addr.selectionEnd) { e.preventDefault(); addr.select(); }
});
addr.addEventListener('focus', () => addr.select());
addr.addEventListener('blur', () => {
  addrDirty = false;
  hideSuggestions();
  renderToolbar();
});

addr.addEventListener('input', () => {
  addrDirty = true;
  typed = addr.value;
  selected = -1;
  renderToolbar();
  updateSuggestions();
});

addr.addEventListener('keydown', (e) => {
  const list = rows();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!list.length) return;
    e.preventDefault();
    selected = e.key === 'ArrowDown' ? Math.min(list.length - 1, selected + 1) : Math.max(-1, selected - 1);
    addr.value = selected > 0 ? list[selected].url : typed;
    markSelected();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    let value = selected > 0 ? list[selected].url : addr.value.trim();
    if (e.ctrlKey && /^[a-z0-9-]+$/i.test(value)) value = `www.${value}.com`;
    go(value, e.altKey ? 'foreground' : 'current');
  } else if (e.key === 'Escape') {
    e.preventDefault();
    if (!sugEl.hidden) {
      hideSuggestions();
      addr.value = typed;
    } else if (addrDirty) {
      addrDirty = false;
      renderToolbar();
      addr.select();
    } else {
      api.send('focusPage');
    }
  }
});

async function updateSuggestions() {
  const token = ++requestToken;
  const q = typed.trim();
  if (!q) return hideSuggestions();
  const result = await api.suggest(q);
  if (token !== requestToken || document.activeElement !== addr || !result) return;
  suggestions = result;
  renderSuggestions();
}

function highlight(text, query) {
  const frag = document.createDocumentFragment();
  const q = query.trim().toLowerCase();
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) { frag.append(text); return frag; }
  const mark = document.createElement('mark');
  mark.textContent = text.slice(i, i + q.length);
  frag.append(text.slice(0, i), mark, text.slice(i + q.length));
  return frag;
}

function renderSuggestions() {
  const list = rows();
  if (!list.length) return hideSuggestions();

  sugEl.replaceChildren(...list.map((s, i) => {
    const row = document.createElement('div');
    row.className = 'sug';
    row.setAttribute('role', 'option');

    const ico = document.createElement('span');
    ico.className = 'ico';
    const t = document.createElement('span');
    t.className = 't';
    const dash = document.createElement('span');
    dash.className = 'dash';
    dash.textContent = '—';
    const u = document.createElement('span');
    u.className = 'u';

    if (i === 0 && s === suggestions.primary) {
      ico.innerHTML = s.isSearch ? '<span class="swirl"></span>' : icon('globe');
      t.textContent = s.isSearch ? s.text : s.url;
      u.textContent = s.isSearch ? state.searchName : 'Go to address';
      u.classList.add('plain');
    } else {
      if (s.bookmark) { ico.classList.add('star'); ico.innerHTML = icon('star'); }
      else if (s.favicon && !brokenIcons.has(s.favicon)) ico.append(siteIconEl(s.favicon, s.url));
      else ico.innerHTML = icon('history');
      t.append(highlight(s.title || s.url, typed));
      u.append(highlight(s.url.replace(/^https?:\/\/(www\.)?/i, ''), typed));
    }
    row.append(ico, t, dash, u);
    row.addEventListener('mousedown', (e) => {
      e.preventDefault();
      go(i === 0 && s === suggestions.primary ? s.text : s.url, e.button === 1 ? 'background' : 'current');
    });
    row.addEventListener('mousemove', () => {
      if (selected !== i) { selected = i; markSelected(); }
    });
    return row;
  }));

  const r = omnibox.getBoundingClientRect();
  sugEl.style.left = `${r.left}px`;
  sugEl.style.top = `${r.bottom + 6}px`;
  sugEl.style.width = `${r.width}px`;
  sugEl.hidden = false;
  markSelected();
  setOverlay(true);
}

function markSelected() {
  [...sugEl.children].forEach((row, i) => row.classList.toggle('sel', i === Math.max(selected, 0)));
}

function hideSuggestions() {
  requestToken += 1;
  sugEl.hidden = true;
  sugEl.replaceChildren();
  suggestions = { primary: null, items: [] };
  selected = -1;
  setOverlay(false);
}

// Clicks on the transparent area around the dropdown close it.
document.addEventListener('mousedown', (e) => {
  if (!sugEl.hidden && !sugEl.contains(e.target) && !omnibox.contains(e.target)) addr.blur();
});
window.addEventListener('resize', () => { if (!sugEl.hidden) renderSuggestions(); });

// ---------------------------------------------------------------------------
// Find in page
// ---------------------------------------------------------------------------

function openFind() {
  findbar.hidden = false;
  findInput.focus();
  findInput.select();
  if (findInput.value) api.send('find', findInput.value, { forward: true, findNext: true });
}

function closeFind(notify = true) {
  if (findbar.hidden) return;
  findbar.hidden = true;
  findCount.textContent = '';
  findCount.classList.remove('none');
  if (notify) {
    api.send('stopFind');
    api.send('focusPage');
  }
}

findInput.addEventListener('input', () => {
  if (findInput.value) {
    api.send('find', findInput.value, { forward: true, findNext: true });
  } else {
    api.send('stopFind');
    findCount.textContent = '';
    findCount.classList.remove('none');
  }
});
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && findInput.value) {
    e.preventDefault();
    api.send('find', findInput.value, { forward: !e.shiftKey, findNext: false });
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeFind();
  }
});
$('#find-next').addEventListener('click', () => findInput.value && api.send('find', findInput.value, { forward: true, findNext: false }));
$('#find-prev').addEventListener('click', () => findInput.value && api.send('find', findInput.value, { forward: false, findNext: false }));
$('#find-close').addEventListener('click', () => closeFind());

// ---------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------

const downloads = new Map();

function formatBytes(n) {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}

function renderDownloads() {
  const list = [...downloads.values()].slice(-3);
  downloadsEl.replaceChildren(...list.map((d) => {
    const el = document.createElement('div');
    el.className = 'dl';
    const failed = d.state === 'interrupted' || d.state === 'cancelled';
    el.classList.toggle('failed', failed);

    const ico = document.createElement('span');
    ico.className = 'dl-icon';
    ico.innerHTML = icon(failed ? 'alert' : 'download');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = d.name;
    name.title = d.path || d.name;
    const status = document.createElement('span');
    status.className = 'status';
    if (d.state === 'progressing') {
      status.textContent = d.total
        ? `${formatBytes(d.received)} of ${formatBytes(d.total)} · ${Math.floor((d.received / d.total) * 100)}%`
        : d.received ? formatBytes(d.received) : 'Starting…';
    } else if (d.state === 'completed') {
      status.textContent = d.note || formatBytes(d.received || d.total);
      if (d.note) ico.innerHTML = icon('camera');
    } else {
      status.textContent = d.state === 'cancelled' ? 'Cancelled' : 'Failed';
    }
    el.append(ico, name, status);

    if (d.state === 'completed') {
      const show = document.createElement('button');
      show.className = 'link';
      show.textContent = 'Show in folder';
      show.addEventListener('click', () => api.send('showDownload', d.id));
      el.append(show);
    }
    const dismiss = document.createElement('button');
    dismiss.className = 'icon-btn small';
    dismiss.title = 'Dismiss';
    dismiss.setAttribute('aria-label', 'Dismiss download');
    dismiss.innerHTML = icon('close');
    dismiss.addEventListener('click', () => { downloads.delete(d.id); renderDownloads(); });
    el.append(dismiss);
    return el;
  }));
}

// ---------------------------------------------------------------------------
// Command palette (Ctrl+K): one box for tabs, actions, bookmarks and history.
// ---------------------------------------------------------------------------

const palEl = $('#palette');
const palInput = $('#pal-input');
const palList = $('#pal-list');
let palItems = [];
let palSel = 0;
let palToken = 0;

const THEMES = [['waypoint', 'Waypoint blue'], ['midnight', 'Midnight'], ['sunset', 'Sunset'], ['mint', 'Mint'], ['grape', 'Grape'], ['rose', 'Rose'], ['graphite', 'Graphite']];

function paletteActions() {
  const s = state.settings || {};
  const tab = state.tabs.find((t) => t.id === state.activeId);
  const web = !!tab && /^https?:/.test(tab.url);
  const a = (label, iconName, run, extra = {}) => ({ kind: 'action', label, icon: iconName, run, ...extra });
  return [
    a('New tab', 'plus', () => api.send('newTab'), { keys: 'Ctrl+T' }),
    a('Passwords', 'key', () => api.send('passwords'), { words: 'password manager logins saved keys vault' }),
    web && a('Saved passwords for this site', 'key', () => api.send('passwordMenu'), { words: 'login fill password' }),
    a('New Tor tab', 'onion', () => api.send('torTab'), { words: 'onion dark web anonymous private ip' }),
    a('Browse onion sites', 'onion', () => api.send('navigate', 'waypoint://search/?onion=1'), { words: 'onion dark web tor directory sites list search' }),
    state.nav?.tor && state.nav.tor !== 'off' && a('New Tor identity', 'onion', () => api.send('newTorIdentity'), { words: 'tor new identity circuit refresh relay exit ip change' }),
    a('New private tab', 'mask', () => api.send('newPrivateTab'), { keys: 'Ctrl+Shift+N', words: 'incognito private secret hidden' }),
    a(state.nav?.tor && state.nav.tor !== 'off' ? 'Turn off Tor for private tabs' : 'Tor for private tabs', 'onion', () => api.send('toggleTor'), { words: 'onion dark web anonymous ip hide' }),
    a(s.maxPrivacy ? 'Turn off maximum privacy' : 'Maximum privacy', 'shield', () => api.send('setSetting', { maxPrivacy: !s.maxPrivacy }), { words: 'privacy cookies tracking https strict' }),
    a('Import from Edge or Chrome', 'download', () => api.send('settings', 'import'), { words: 'migrate bookmarks history transfer move' }),
    a(s.darkWeb ? 'Turn off dark websites' : 'Dark websites', s.darkWeb ? 'sun' : 'moon', () => api.send('darkWeb'), { keys: 'Ctrl+Shift+D', words: 'dark mode night black theme' }),
    a(state.claudeOpen ? 'Hide Claude' : 'Ask Claude', 'sparkle', () => api.send('claude'), { keys: 'Ctrl+Shift+Space', words: 'ai chat assistant' }),
    web && a('Ask Claude about this page', 'sparkle', () => api.send('askClaudePage'), { words: 'summarize summary ai' }),
    a('Reopen closed tab', 'history', () => api.send('reopenTab'), { keys: 'Ctrl+Shift+T', words: 'undo restore' }),
    tab && a(state.nav.bookmarked ? 'Remove bookmark' : 'Bookmark this page', 'star', () => api.send('toggleBookmark'), { keys: 'Ctrl+D', words: 'save favourite favorite' }),
    tab && a(tab.pinned ? 'Unpin this tab' : 'Pin this tab', 'pin', () => api.send('togglePin', tab.id)),
    tab && a('Close this tab', 'close', () => api.send('closeTab', tab.id), { keys: 'Ctrl+W' }),
    tab && a('Find in page', 'search', () => api.send('openFind'), { keys: 'Ctrl+F' }),
    tab && a('Screenshot page', 'camera', () => api.send('screenshot'), { keys: 'Ctrl+Shift+S', words: 'capture image picture' }),
    a('History', 'history', () => api.send('history'), { keys: 'Ctrl+H' }),
    a('Settings', 'gear', () => api.send('settings'), { keys: 'Ctrl+,', words: 'preferences options customize' }),
    a(s.tabsPosition === 'side' ? 'Tabs along the top' : 'Tabs down the side', 'layout', () => api.send('setSetting', { tabsPosition: s.tabsPosition === 'side' ? 'top' : 'side' }), { words: 'vertical sidebar layout' }),
    a(s.compact ? 'Roomy layout' : 'Compact layout', 'layout', () => api.send('setSetting', { compact: !s.compact }), { words: 'smaller density' }),
    a(s.showBookmarksBar ? 'Hide bookmarks bar' : 'Show bookmarks bar', 'star', () => api.send('setSetting', { showBookmarksBar: !s.showBookmarksBar }), { keys: 'Ctrl+Shift+B' }),
    a(s.floatingPage ? 'Edge-to-edge pages' : 'Floating pages', 'layout', () => api.send('setSetting', { floatingPage: !s.floatingPage }), { words: 'rounded card' }),
    a(`Animations: ${s.motion === 'full' ? 'make subtle' : s.motion === 'subtle' ? 'turn off' : 'turn on'}`, 'bolt', () => api.send('setSetting', { motion: s.motion === 'full' ? 'subtle' : s.motion === 'subtle' ? 'off' : 'full' }), { words: 'motion reduce' }),
    ...['light', 'dark', 'system'].filter((m) => m !== s.mode).map((m) => a(m === 'system' ? 'Waypoint colours: match Windows' : `Waypoint colours: ${m}`, m === 'dark' ? 'moon' : 'sun', () => api.send('setSetting', { mode: m }), { words: 'theme appearance mode' })),
    ...THEMES.filter(([id]) => id !== s.theme).map(([id, name]) => a(`Theme: ${name}`, 'palette', () => api.send('setSetting', { theme: id }), { words: 'colour color accent' })),
    a(s.blockTrackers ? 'Turn off tracker blocker' : 'Turn on tracker blocker', 'shield', () => api.send('setSetting', { blockTrackers: !s.blockTrackers }), { words: 'ads adblock privacy shield' }),
    web && a('Trackers blocked on this page', 'shield', () => api.send('shieldMenu'), { words: 'ads adblock privacy shield allow site' }),
    state.split ? a('Exit split view', 'layout', () => api.send('unsplit'), { keys: 'Ctrl+\\', words: 'side by side two pages' })
      : a('Split view', 'layout', () => api.send('toggleSplit'), { keys: 'Ctrl+\\', words: 'side by side two pages' }),
    state.split && a('Swap split sides', 'layout', () => api.send('swapSplit'), { words: 'side by side flip' }),
    !state.split && a('Split view with a new tab', 'layout', () => api.send('splitNew'), { words: 'side by side two pages' }),
    ...state.tabs.filter((x) => x.id !== state.activeId).map((x) => a(`Split view with: ${x.title || x.url}`, 'layout', () => api.send('splitWith', x.id), { words: 'side by side', hideEmpty: true })),
    state.tabs.length > 2 && a('Put other tabs to sleep', 'moon', () => api.send('sleepOthers'), { words: 'memory ram performance speed discard' }),
    state.update && a(state.update.download ? `Download Waypoint ${state.update.version}` : `Restart to update to ${state.update.version}`, 'download', () => api.send('installUpdate'), { words: 'upgrade new version' }),
    a('Check for updates', 'download', () => api.send('settings', 'updates'), { words: 'upgrade new version about' }),
    a('Full screen', 'layout', () => api.send('fullScreen'), { keys: 'F11' }),
    a('Account & sync', 'user', () => api.send('settings', 'account'), { words: 'sign in login' }),
    a('Clear browsing data…', 'close', () => api.send('clearData'), { words: 'delete cookies cache privacy' }),
    tab && a('Developer tools', 'gear', () => api.send('devTools'), { keys: 'F12', words: 'inspect console' }),
  ].filter(Boolean);
}

/** Loose match: every typed character in order. Earlier, tighter and word-start matches score higher. */
function fuzzy(query, text) {
  if (!query) return 1;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  const at = t.indexOf(q);
  if (at >= 0) return 1000 - at * 4 - (t.length - q.length) * 0.1 + (at === 0 || /\W/.test(t[at - 1]) ? 200 : 0);
  let score = 0, last = -1;
  for (const ch of q) {
    const i = t.indexOf(ch, last + 1);
    if (i < 0) return 0;
    score += i === last + 1 ? 8 : 1;
    last = i;
  }
  return score;
}

function openPalette() {
  if (paletteOpen) { palInput.select(); return; }
  if (!sugEl.hidden) addr.blur();
  paletteOpen = true;
  palEl.hidden = false;
  setOverlay(true);
  palInput.value = '';
  palInput.focus();
  refreshPalette();
}

function closePalette(refocusPage = true) {
  if (!paletteOpen) return;
  paletteOpen = false;
  palEl.hidden = true;
  palList.replaceChildren();
  setOverlay(!sugEl.hidden);
  if (refocusPage) api.send('closePalette');
}

async function refreshPalette() {
  const token = ++palToken;
  const q = palInput.value.trim();
  const groups = [];

  const tabs = state.tabs
    .map((t) => ({ kind: 'tab', label: t.title || t.url, sub: t.url.replace(/^https?:\/\/(www\.)?/i, ''), favicon: t.favicon, url: t.url, id: t.id, active: t.id === state.activeId,
      score: Math.max(fuzzy(q, t.title || ''), fuzzy(q, t.url) * 0.9) }))
    .filter((t) => t.score > 0)
    .sort((a, b) => (q ? b.score - a.score : 0))
    .slice(0, q ? 5 : 8);
  if (tabs.length) groups.push(['Open tabs', tabs]);

  if (q) {
    const remote = (state.remoteTabs || [])
      .map((t) => ({ kind: 'page', label: t.title || t.url, sub: `${t.device} · ${t.url.replace(/^https?:\/\/(www\.)?/i, '')}`, url: t.url,
        score: Math.max(fuzzy(q, t.title || ''), fuzzy(q, t.url) * 0.9, fuzzy(q, t.device) * 0.5) }))
      .filter((t) => t.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
    if (remote.length) groups.push(['On your other devices', remote]);
  }

  const actions = paletteActions()
    .map((x) => ({ ...x, score: Math.max(fuzzy(q, x.label), fuzzy(q, x.words || '') * 0.6) }))
    .filter((x) => x.score > 0 && !(x.hideEmpty && !q))
    .sort((a, b) => (q ? b.score - a.score : 0))
    .slice(0, q ? 6 : 6);
  if (actions.length) groups.push(['Actions', actions]);

  if (q) {
    const result = await api.suggest(q);
    if (token !== palToken || !paletteOpen) return;
    const open = new Set(state.tabs.map((t) => t.url));
    const pages = (result?.items || []).filter((p) => !open.has(p.url)).slice(0, 6)
      .map((p) => ({ kind: 'page', label: p.title || p.url, sub: p.url.replace(/^https?:\/\/(www\.)?/i, ''), favicon: p.favicon, url: p.url, bookmark: p.bookmark }));
    if (pages.length) groups.push(['Bookmarks & history', pages]);
    const primary = result?.primary;
    if (primary) groups.push(['', [{ kind: 'go', label: primary.isSearch ? `Search ${state.searchName} for “${q}”` : `Go to ${primary.url}`, text: primary.isSearch ? primary.text : primary.url, isSearch: primary.isSearch }]]);
  }
  renderPalette(groups);
}

function renderPalette(groups) {
  palItems = [];
  const nodes = [];
  for (const [title, items] of groups) {
    if (title) {
      const h = document.createElement('div');
      h.className = 'pal-group';
      h.textContent = title;
      nodes.push(h);
    }
    for (const item of items) {
      const i = palItems.length;
      palItems.push(item);
      const row = document.createElement('div');
      row.className = 'pal-row';
      row.setAttribute('role', 'option');
      row.id = `pal-${i}`;
      const ico = document.createElement('span');
      ico.className = 'ico';
      if (item.kind === 'action') ico.innerHTML = icon(item.icon);
      else if (item.kind === 'go') ico.innerHTML = item.isSearch ? '<span class="swirl"></span>' : icon('globe');
      else if (item.bookmark) { ico.classList.add('star'); ico.innerHTML = icon('star'); }
      else if (item.favicon && !brokenIcons.has(item.favicon)) ico.append(siteIconEl(item.favicon, item.url));
      else ico.innerHTML = icon(item.kind === 'tab' ? 'globe' : 'history');
      const label = document.createElement('span');
      label.className = 'pal-label';
      label.append(highlight(item.label, palInput.value));
      row.append(ico, label);
      if (item.sub) {
        const sub = document.createElement('span');
        sub.className = 'pal-sub';
        sub.textContent = item.sub;
        row.append(sub);
      }
      const tail = item.keys || (item.kind === 'tab' ? (item.active ? 'This tab' : 'Switch') : '');
      if (tail) {
        const k = document.createElement('span');
        k.className = 'pal-keys';
        k.textContent = tail;
        row.append(k);
      }
      row.addEventListener('mousemove', () => { if (palSel !== i) { palSel = i; markPalette(); } });
      row.addEventListener('mousedown', (e) => { e.preventDefault(); runPaletteItem(item, e.ctrlKey || e.button === 1); });
      nodes.push(row);
    }
  }
  if (!palItems.length) {
    const empty = document.createElement('div');
    empty.className = 'pal-empty';
    empty.textContent = 'Nothing matches. Press Enter to search the web.';
    nodes.push(empty);
  }
  palList.replaceChildren(...nodes);
  palSel = 0;
  markPalette();
}

function markPalette() {
  palList.querySelectorAll('.pal-row').forEach((row, i) => row.classList.toggle('sel', i === palSel));
  const sel = palList.querySelector(`#pal-${palSel}`);
  sel?.scrollIntoView({ block: 'nearest' });
  palInput.setAttribute('aria-activedescendant', sel ? sel.id : '');
}

function runPaletteItem(item, newTab = false) {
  closePalette(false);
  if (item.kind === 'tab') api.send('activate', item.id);
  else if (item.kind === 'page') api.send('openUrl', item.url, newTab ? 'foreground' : 'current');
  else if (item.kind === 'go') api.send('navigate', item.text, newTab ? 'foreground' : 'current');
  else item.run();
  if (item.kind !== 'action') api.send('focusPage');
}

palInput.addEventListener('input', refreshPalette);
palInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  else if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); if (palItems.length) { palSel = (palSel + 1) % palItems.length; markPalette(); } }
  else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) { e.preventDefault(); if (palItems.length) { palSel = (palSel - 1 + palItems.length) % palItems.length; markPalette(); } }
  else if (e.key === 'Enter') {
    e.preventDefault();
    const item = palItems[palSel];
    if (item) runPaletteItem(item, e.ctrlKey);
    else if (palInput.value.trim()) { const q = palInput.value; closePalette(false); api.send('navigate', q, e.ctrlKey ? 'foreground' : 'current'); }
  }
});
palEl.addEventListener('mousedown', (e) => { if (e.target === palEl) { e.preventDefault(); closePalette(); } });
palInput.addEventListener('blur', () => setTimeout(() => { if (paletteOpen && document.activeElement !== palInput) closePalette(false); }, 0));

// ---------------------------------------------------------------------------
// Tracker blocker shield (in the address bar)
// ---------------------------------------------------------------------------

const shieldEl = $('#shield');
shieldEl.addEventListener('click', () => api.send('shieldMenu'));

function renderShield() {
  const n = state.nav || {};
  const web = /^https?:/.test(n.url || '');
  shieldEl.hidden = !web;
  if (!web) return;
  const mode = n.blocker || 'on';
  const count = mode === 'on' ? n.blocked || 0 : 0;
  const key = `${mode}|${count}`;
  if (shieldEl.dataset.key === key) return;
  const grew = mode === 'on' && Number(shieldEl.dataset.count || 0) < count;
  shieldEl.dataset.key = key;
  shieldEl.dataset.count = String(count);
  shieldEl.dataset.mode = mode;
  shieldEl.querySelector('.ico').innerHTML = icon(mode === 'on' ? 'shield' : 'shieldOff');
  shieldEl.querySelector('.n').textContent = count ? (count > 99 ? '99+' : String(count)) : '';
  shieldEl.title = mode === 'off' ? 'Tracker & ad blocker is off'
    : mode === 'allowed' ? 'Trackers allowed on this site'
    : count ? `Blocked ${count} tracker${count === 1 ? '' : 's'} and ads` : 'Tracker & ad blocker: nothing found yet';
  shieldEl.setAttribute('aria-label', shieldEl.title);
  if (grew) { shieldEl.classList.remove('bump'); void shieldEl.offsetWidth; shieldEl.classList.add('bump'); }
}

// ---------------------------------------------------------------------------
// Split view: two page cards with a drag handle in the gap between them
// ---------------------------------------------------------------------------

const splitHandle = $('#split-handle');
let splitDrag = null;

function renderSplit() {
  const sp = state.split;
  document.body.classList.toggle('split', !!sp);
  if (!sp) return;
  const w = frame.clientWidth;
  const leftW = Math.round((w - sp.gap) * sp.ratio);
  frame.style.setProperty('--left-w', `${leftW}px`);
  frame.style.setProperty('--split-gap', `${sp.gap}px`);
  frame.dataset.active = sp.side;
}

splitHandle.addEventListener('pointerdown', (e) => {
  if (!state.split) return;
  e.preventDefault();
  splitHandle.setPointerCapture(e.pointerId);
  splitDrag = { left: frame.getBoundingClientRect().left, width: frame.clientWidth };
  document.body.classList.add('splitting');
});
splitHandle.addEventListener('pointermove', (e) => {
  if (!splitDrag || !state.split) return;
  const ratio = (e.clientX - splitDrag.left - state.split.gap / 2) / (splitDrag.width - state.split.gap);
  api.send('splitRatio', ratio);
});
const endSplitDrag = () => { splitDrag = null; document.body.classList.remove('splitting'); };
splitHandle.addEventListener('pointerup', endSplitDrag);
splitHandle.addEventListener('pointercancel', endSplitDrag);
splitHandle.addEventListener('dblclick', () => api.send('splitRatio', 0.5));
new ResizeObserver(() => { if (state.split) renderSplit(); }).observe(frame);

// ---------------------------------------------------------------------------
// Update ready: a pill in the toolbar restarts into the new version
// ---------------------------------------------------------------------------

const updateBtn = $('#update-btn');
updateBtn.addEventListener('click', () => api.send('installUpdate'));
function renderUpdate() {
  const u = state.update;
  updateBtn.hidden = !u;
  if (u) {
    updateBtn.textContent = 'Update';
    updateBtn.title = u.download
      ? `Waypoint ${u.version} is out. Click to download it.`
      : `Waypoint ${u.version} is ready. Click to restart into it (your tabs come back).`;
  }
}

// ---------------------------------------------------------------------------
// Private tabs: a chip in the address bar says the tab is private (or going through Tor)
// ---------------------------------------------------------------------------

const privateChip = $('#private-chip');
function renderPrivate() {
  const n = state.nav || {};
  privateChip.hidden = !n.private;
  document.body.classList.toggle('private-active', !!n.private);
  if (!n.private) return;
  const tor = n.tor;
  const key = `${tor || 'private'}${tor === 'starting' ? n.torProgress : ''}`;
  if (privateChip.dataset.key === key) return;
  privateChip.dataset.key = key;
  privateChip.classList.toggle('tor', !!tor);
  privateChip.classList.toggle('warn', tor === 'missing');
  privateChip.querySelector('.ico').innerHTML = icon(tor ? 'onion' : 'mask');
  privateChip.querySelector('.t').textContent = !tor ? 'Private' : tor === 'on' ? 'Tor' : tor === 'missing' ? 'Tor isn’t running'
    : tor === 'starting' ? `Connecting to Tor… ${n.torProgress || 0}%` : 'Connecting to Tor…';
  privateChip.title = !tor
    ? 'Private tab: Waypoint won’t keep history, cookies or site data from it after you close it.'
    : tor === 'on' ? 'Private tab going through Tor. Sites can’t see your IP address, and .onion sites work.'
    : tor === 'missing' ? 'Tor couldn’t start, so this private tab can’t load pages. Turn Tor off and on again in Settings › Privacy.'
    : tor === 'starting' ? 'Waypoint’s built-in Tor is connecting to the Tor network. Pages load once it’s ready.'
    : 'Looking for Tor on this PC…';
}

// ---------------------------------------------------------------------------
// Saved passwords: a key in the address bar when this site has some
// ---------------------------------------------------------------------------

const keysBtn = $('#keys');
keysBtn.innerHTML = icon('key');
keysBtn.addEventListener('click', () => api.send('passwordMenu'));
function renderKeys() {
  const n = state.nav?.logins || 0;
  keysBtn.hidden = !n;
  keysBtn.title = n === 1 ? 'A password is saved for this site' : `${n} passwords are saved for this site`;
}

// One click: a private tab through Tor.
const torBtn = $('#tor-btn');
torBtn.innerHTML = icon('onion');
torBtn.addEventListener('click', () => api.send('torTab'));
