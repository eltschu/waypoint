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
  data.account = await post('account', { action: 'signout' });
  renderAccount();
  flashSaved('Signed out');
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
