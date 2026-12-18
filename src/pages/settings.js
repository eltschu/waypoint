'use strict';

const $ = (s) => document.querySelector(s);
let data = null;

async function post(path, body = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'x-waypoint': 'settings', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Something went wrong.');
  return json;
}

let savedTimer = null;
function flashSaved(text = 'Saved') {
  const el = $('#saved');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => el.classList.remove('on'), 1400);
}

async function save(patch) {
  try {
    const { settings } = await post('save', patch);
    data.settings = settings;
    render();
    flashSaved();
  } catch (err) {
    flashSaved(err.message);
  }
}

// ---------- Render ----------

function render() {
  const s = data.settings;

  const themes = $('#themes');
  if (!themes.children.length) {
    for (const p of data.presets) {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.dataset.value = p.id;
      b.setAttribute('role', 'radio');
      b.style.setProperty('--a', p.light);
      b.style.setProperty('--b', p.dark);
      b.style.setProperty('--g', p.glow);
      b.innerHTML = '<span class="chip"></span>';
      b.append(p.name);
      b.addEventListener('click', () => save({ theme: p.id }));
      themes.append(b);
    }
  }
  for (const b of themes.children) {
    const on = b.dataset.value === s.theme;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  }
  $('#customColor').value = s.customColor;
  $('.color-pick').classList.toggle('on', s.theme === 'custom');

  const walls = $('#walls');
  if (!walls.children.length) {
    for (const [id, name] of Object.entries(data.wallpapers)) {
      const b = document.createElement('button');
      b.className = 'wall-pick';
      b.dataset.value = id;
      b.setAttribute('role', 'radio');
      const thumb = document.createElement('span');
      thumb.className = 'thumb';
      thumb.dataset.w = id;
      b.append(thumb, name);
      b.addEventListener('click', async () => {
        if (id === 'custom') {
          try {
            const { settings } = await post('wallpaper');
            data.settings = settings;
            data.hasWallpaperFile = settings.wallpaper === 'custom' || data.hasWallpaperFile;
            render();
            flashSaved();
          } catch (err) { flashSaved(err.message); }
        } else {
          save({ wallpaper: id });
        }
      });
      walls.append(b);
    }
  }
  for (const b of walls.children) {
    const on = b.dataset.value === s.wallpaper;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  }
  const customThumb = walls.querySelector('[data-w="custom"]');
  if (customThumb) customThumb.style.backgroundImage = data.hasWallpaperFile ? `url("waypoint://newtab/wallpaper?${Date.now()}")` : '';

  for (const group of document.querySelectorAll('[data-setting].seg, [data-setting].layouts')) {
    for (const b of group.querySelectorAll('button')) {
      const on = String(s[group.dataset.setting]) === b.dataset.value;
      b.classList.toggle('on', on);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(on));
    }
  }
  for (const input of document.querySelectorAll('input[data-setting]')) {
    const v = s[input.dataset.setting];
    if (input.type === 'checkbox') input.checked = !!v;
    else if (document.activeElement !== input) input.value = v ?? '';
  }

  renderAccount();
  renderUpdates();
  renderTor();
  renderImport();
}

function timeAgo(t) {
  if (!t) return 'not yet';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s} seconds ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(t).toLocaleString();
}

function renderAccount() {
  const a = data.account;
  $('#signed-out').hidden = a.signedIn;
  $('#signed-in').hidden = !a.signedIn;
  if (!a.signedIn) {
    const folder = $('#signin [name=folder]');
    if (!folder.value) folder.value = a.folder || '';
    return;
  }
  $('#avatar').textContent = (a.name[0] || '?').toUpperCase();
  $('#account-name').textContent = a.name;
  $('#account-status').textContent = a.status === 'error' ? a.message : `Synced ${timeAgo(a.lastSync)}`;
  $('#account-status').classList.toggle('bad', a.status === 'error');
  $('#account-folder').textContent = `Stored encrypted in ${a.folder}`;
  for (const box of document.querySelectorAll('#sync-what input')) box.checked = a.what?.[box.value] !== false;
  const list = $('#device-list');
  const rows = [{ name: `${a.deviceName} (this computer)`, updated: a.lastSync, tabs: null }, ...(a.devices || [])];
  list.replaceChildren(...rows.map((d) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = d.name;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = [d.updated ? `synced ${timeAgo(d.updated)}` : 'not synced yet', d.tabs ? `${d.tabs} open tab${d.tabs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
    li.append(name, meta);
    return li;
  }));
}

// ---------- Events ----------

for (const group of document.querySelectorAll('[data-setting].seg, [data-setting].layouts')) {
  group.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-value]');
    if (b) save({ [group.dataset.setting]: b.dataset.value });
  });
}
for (const input of document.querySelectorAll('input[data-setting]')) {
  if (input.type === 'checkbox') {
    input.addEventListener('change', () => save({ [input.dataset.setting]: input.checked }));
  } else {
    let t = null;
    input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => save({ [input.dataset.setting]: input.value.trim() }), 400);
    });
  }
}
$('#customColor').addEventListener('change', (e) => save({ theme: 'custom', customColor: e.target.value.toUpperCase() }));
$('.color-pick span').addEventListener('click', () => save({ theme: 'custom', customColor: $('#customColor').value.toUpperCase() }));

$('#reset').addEventListener('click', async () => {
  const { settings } = await post('reset');
  data.settings = settings;
  render();
  flashSaved('Settings reset');
});

$('#pick-folder').addEventListener('click', async () => {
  const { folder } = await post('account', { action: 'folder' });
  if (folder) $('#signin [name=folder]').value = folder;
});

$('#signin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const err = $('#signin-error');
  const button = e.target.querySelector('.primary');
  err.textContent = '';
  button.disabled = true;
  button.textContent = 'Signing in…';
  try {
    const result = await post('account', { action: 'signin', name: f.get('name'), passphrase: f.get('passphrase'), folder: f.get('folder') });
    e.target.reset();
    data.account = result;
    flashSaved(result.created ? 'Account created' : 'Signed in and synced');
    render();
  } catch (error) {
    err.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = 'Sign in or create account';
  }
});

$('#sync-now').addEventListener('click', async () => {
  data.account = await post('account', { action: 'sync' });
  renderAccount();
  flashSaved(data.account.status === 'error' ? 'Sync failed' : 'Synced');
});
$('#sign-out').addEventListener('click', async () => {
  if (!confirm('Sign out? Your bookmarks, history and passwords are saved to your account and removed from this PC. They come back when you sign in again.')) return;
  try {
    data.account = await post('account', { action: 'signout' });
    renderAccount();
    flashSaved('Signed out');
  } catch (err) {
    $('#account-status').textContent = err.message;
    $('#account-status').classList.add('bad');
  }
});

// Highlight the section in view.
const links = [...document.querySelectorAll('.settings-nav a')];
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    for (const a of links) a.classList.toggle('on', a.getAttribute('href') === `#${entry.target.id}`);
  }
}, { rootMargin: '-30% 0px -60% 0px' });
document.querySelectorAll('main section').forEach((s) => observer.observe(s));

(async () => {
  data = await fetch('data.json').then((r) => r.json());
  render();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
})();

// ---------- Updates ----------
function renderUpdates() {
  const u = data.update || { status: 'dev' };
  $('#version-label').textContent = `Waypoint ${data.version}`;
  const text = {
    dev: 'Running from source: updates come from git instead.',
    idle: 'Waypoint checks GitHub for new versions and installs them when you restart.',
    checking: 'Checking for updates…',
    current: 'You’re on the latest version.',
    downloading: `Downloading ${u.version || 'the update'}… ${u.percent || 0}%`,
    ready: `Waypoint ${u.version} is ready. Restart to finish updating.`,
    available: `Waypoint ${u.version} is out. This copy isn’t installed, so it can’t update itself: download the new version from the releases page.`,
    error: u.message || 'Couldn’t check for updates right now.',
  }[u.status] || '';
  $('#update-status').textContent = text;
  $('#update-install').hidden = u.status !== 'ready';
  $('#update-check').hidden = u.status === 'ready' || u.status === 'dev';
  $('#update-check').disabled = u.status === 'checking' || u.status === 'downloading';
}
async function updateAction(action) {
  const r = await post('update', { action });
  data.update = r.update;
  renderUpdates();
}
$('#update-check').addEventListener('click', async () => {
  await updateAction('check');
  // Follow along while it checks or downloads.
  const poll = setInterval(async () => {
    const d = await fetch('data.json').then((r) => r.json());
    data.update = d.update;
    renderUpdates();
    if (!['checking', 'downloading'].includes(d.update?.status)) clearInterval(poll);
  }, 1000);
});
$('#update-install').addEventListener('click', () => updateAction('install'));
$('#update-releases').addEventListener('click', () => updateAction('releases'));

// ---------- What syncs ----------
for (const box of document.querySelectorAll('#sync-what input')) {
  box.addEventListener('change', async () => {
    const what = {};
    for (const b of document.querySelectorAll('#sync-what input')) what[b.value] = b.checked;
    try { data.account = await post('account', { action: 'what', what }); renderAccount(); } catch (err) { box.checked = !box.checked; alert(err.message); }
  });
}

// ---------- Private tabs & Tor ----------
function renderTor() {
  const t = data.tor || { on: false, status: 'off' };
  $('#tor-switch').checked = !!t.on;
  const status = $('#tor-status');
  status.classList.toggle('bad', t.on && t.status === 'missing');
  status.textContent = !t.on ? ''
    : t.status === 'on' ? (t.own ? 'Connected through Waypoint’s built-in Tor.' : `Connected through Tor already running on this PC (port ${t.port}).`)
    : t.status === 'starting' ? `Connecting to the Tor network… ${t.progress || 0}%`
    : t.status === 'missing' ? 'Tor couldn’t start, so private tabs can’t load pages. Turn this off and on again, or open Tor Browser.'
    : t.status === 'checking' ? 'Looking for Tor…' : '';
  $('#tor-get').hidden = !(t.on && t.status === 'missing');
}
$('#tor-switch').addEventListener('change', async (e) => {
  data.tor = { ...(data.tor || {}), on: e.target.checked, status: e.target.checked ? 'checking' : 'off' };
  renderTor();
  data.tor = (await post('tor', { action: 'set', on: e.target.checked })).tor;
  renderTor();
});
$('#tor-get').addEventListener('click', () => post('tor', { action: 'download' }));
$('#open-private').addEventListener('click', () => post('tor', { action: 'private' }));
// Coming back to this tab after starting Tor Browser: look again.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !data.tor?.on || ['on', 'starting'].includes(data.tor.status)) return;
  data.tor = (await post('tor', { action: 'check' })).tor;
  renderTor();
});

// ---------- Import ----------
function renderImport() {
  const sources = data.importSources || [];
  const select = $('#import-source');
  const keep = select.value;
  select.replaceChildren(...sources.map((s) => new Option(s.label, s.id)));
  if (sources.some((s) => s.id === keep)) select.value = keep;
  $('#import-form').hidden = !sources.length;
  if (!sources.length) $('#import-result').textContent = 'No Edge, Chrome or Brave profiles found on this PC.';
}
$('#import-run').addEventListener('click', async () => {
  const run = $('#import-run');
  const result = $('#import-result');
  const bookmarks = $('#import-bookmarks').checked;
  const history = $('#import-history').checked;
  if (!bookmarks && !history) { result.textContent = 'Choose bookmarks, history, or both.'; return; }
  run.disabled = true;
  result.classList.remove('bad');
  result.textContent = 'Importing…';
  try {
    const r = await post('import', { id: $('#import-source').value, bookmarks, history });
    const parts = [];
    if (bookmarks) parts.push(`${r.bookmarks.toLocaleString()} bookmark${r.bookmarks === 1 ? '' : 's'}`);
    if (history) parts.push(`${r.history.toLocaleString()} history entr${r.history === 1 ? 'y' : 'ies'}`);
    result.textContent = r.bookmarks + r.history
      ? `Imported ${parts.join(' and ')} from ${r.from}.`
      : `Everything from ${r.from} is already in Waypoint.`;
    if (r.historyError) {
      result.textContent = `Imported ${parts[0]} from ${r.from}. History wasn’t imported: ${r.historyError}`;
      result.classList.add('bad');
    }
  } catch (err) {
    result.classList.add('bad');
    result.textContent = err.message;
  } finally {
    run.disabled = false;
  }
});

$('#import-undo').addEventListener('click', async () => {
  const undo = $('#import-undo');
  const result = $('#import-result');
  const source = $('#import-source');
  const label = source.selectedOptions[0]?.textContent || 'that browser';
  if (!confirm(`Remove the bookmarks and history Waypoint imported from ${label}? Bookmarks and history you made in Waypoint stay.`)) return;
  undo.disabled = true;
  result.classList.remove('bad');
  result.textContent = 'Removing…';
  try {
    const r = await post('unimport', { id: source.value });
    const n = r.bookmarks + r.history;
    result.textContent = n
      ? `Removed ${r.bookmarks.toLocaleString()} bookmark${r.bookmarks === 1 ? '' : 's'} and ${r.history.toLocaleString()} history entr${r.history === 1 ? 'y' : 'ies'} imported from ${r.from}.`
      : `Nothing imported from ${r.from} was found.`;
    if (r.historyError) {
      result.textContent += ` Some history may be left: ${r.historyError}`;
      result.classList.add('bad');
    }
  } catch (err) {
    result.classList.add('bad');
    result.textContent = err.message;
  } finally {
    undo.disabled = false;
  }
});

setInterval(async () => {
  if (!data.tor?.on || data.tor.status !== 'starting') return;
  const d = await fetch('data.json').then((r) => r.json()).catch(() => null);
  if (d?.tor) { data.tor = d.tor; renderTor(); }
}, 1000);
