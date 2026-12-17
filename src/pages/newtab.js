'use strict';

function hue(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

function hostOf(url) {
  try { return new URL(url).host.replace(/^www\./, ''); } catch { return url; }
}

function letter(label) {
  const s = document.createElement('span');
  s.className = 'letter';
  s.textContent = (label[0] || '?').toUpperCase();
  s.style.setProperty('--h', hue(label));
  return s;
}

function tile(site) {
  const a = document.createElement('a');
  a.className = 'tile';
  a.href = site.url;
  a.title = site.url;
  const disc = document.createElement('span');
  disc.className = 'disc';
  if (site.favicon) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = site.favicon;
    img.addEventListener('error', () => img.replaceWith(letter(hostOf(site.url))));
    disc.append(img);
  } else {
    disc.append(letter(hostOf(site.url)));
  }
  const label = document.createElement('span');
  label.textContent = site.title;
  a.append(disc, label);
  return a;
}

// ---------- Clock & greeting ----------

let clockTimer = null;
let greetName = '';
function tick() {
  const now = new Date();
  document.getElementById('time').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  document.getElementById('time').dateTime = now.toISOString();
  const h = now.getHours();
  const part = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  document.getElementById('greeting').textContent = greetName ? `${part}, ${greetName}` : part;
  clearTimeout(clockTimer);
  clockTimer = setTimeout(tick, (60 - now.getSeconds()) * 1000 + 50);
}

// ---------- Page ----------

let searchUrl = 'waypoint://search/?q=';
const q = document.getElementById('q');
document.getElementById('search').addEventListener('submit', (e) => {
  e.preventDefault();
  const value = q.value.trim();
  if (value) location.href = searchUrl + encodeURIComponent(value);
});

async function load() {
  const data = await fetch('data.json').then((r) => r.json()).catch(() => ({}));
  searchUrl = data.searchUrl || searchUrl;

  const wall = data.wallpaper || 'field';
  document.body.dataset.wallpaper = wall;
  document.querySelector('.wall').style.backgroundImage = wall === 'custom' ? `url("wallpaper?${Date.now()}")` : '';

  const showClock = data.showClock !== false;
  greetName = data.greetingName || data.account || '';
  document.getElementById('clock').hidden = !showClock;
  document.getElementById('wordmark').hidden = showClock;
  document.querySelector('.corner-mark').hidden = !showClock;
  if (showClock) tick(); else clearTimeout(clockTimer);

  const sites = [
    ...(data.bookmarks || []).map((b) => ({ url: b.url, title: b.title || hostOf(b.url), favicon: b.favicon })),
    ...(data.topSites || []).map((s) => ({ url: s.url, title: hostOf(s.url), favicon: s.favicon })),
  ].slice(0, 8);
  const tiles = document.getElementById('tiles');
  const showShortcuts = data.showShortcuts !== false;
  tiles.hidden = !showShortcuts;
  tiles.replaceChildren(...(showShortcuts ? sites : []).map((site, i) => {
    const el = tile(site);
    el.style.setProperty('--i', String(i));
    return el;
  }));
  document.getElementById('hint').hidden = isPrivate || !showShortcuts || sites.length > 0;

  // Private tabs: no shortcuts or synced tabs (they'd reveal your normal browsing), just what's private.
  document.body.classList.toggle('private', isPrivate);
  document.getElementById('private-note').hidden = !isPrivate;
  if (isPrivate) {
    tiles.hidden = true;
    const line = document.getElementById('tor-line');
    const tor = data.tor || 'off';
    line.dataset.state = tor;
    line.textContent = tor === 'on' ? 'Going through Tor: sites can’t see your IP address, and .onion addresses work.'
      : tor === 'missing' ? 'Tor couldn’t start. Turn Tor off and on again in Settings › Privacy.'
      : tor === 'checking' || tor === 'starting' ? 'Connecting to the Tor network… pages load once it’s ready.'
      : 'Want to hide your IP address too? Click the onion button in the toolbar for a Tor tab.';
  }

  const devices = document.getElementById('devices');
  const groups = isPrivate ? [] : (data.devices || []);
  devices.hidden = !groups.length;
  devices.replaceChildren(...groups.map((d) => {
    const box = document.createElement('div');
    box.className = 'device';
    const h = document.createElement('h2');
    h.textContent = `Open on ${d.name}`;
    const list = document.createElement('ul');
    for (const t of d.tabs) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = t.url;
      a.title = t.url;
      a.textContent = t.title || hostOf(t.url);
      li.append(a);
      list.append(li);
    }
    box.append(h, list);
    return box;
  }));
}

const isPrivate = new URLSearchParams(location.search).has('private');
if (isPrivate) document.title = 'Private tab';

// The browser calls this when settings change, so an open new tab updates in place.
window.refreshNewTab = load;
load();
