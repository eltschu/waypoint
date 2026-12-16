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
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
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
    for (const [k, v] of Object.entries({ field: t.field, 'field-deep': t.fieldDeep, 'field-glow': t.fieldGlow,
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
};
api.onEvent((name, data) => handlers[name]?.(data));

function render() {
  renderDarkWeb();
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
    el.querySelector('.title').textContent = t.title;
    el.title = t.url ? `${t.title}\n${t.url}` : t.title;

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
btn.account.addEventListener('click', () => api.send('settings', 'account'));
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
let selectOnMouseUp = false;

const rows = () => [suggestions.primary, ...suggestions.items].filter(Boolean);

function setOverlay(on) {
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
