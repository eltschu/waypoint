'use strict';

const $ = (s) => document.querySelector(s);
const HEADERS = { 'x-waypoint': 'passwords', 'content-type': 'application/json' };

async function call(path, body = {}) {
  const res = await fetch(path, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Something went wrong.');
  return json;
}

let data = { logins: [], neverSave: [] };
const hostOf = (origin) => { try { return new URL(origin).host.replace(/^www\./, ''); } catch { return origin; } };
const hue = (text) => { let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

function note(text, bad = false) {
  const el = $('#note');
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

async function load() {
  data = await fetch('data.json', { headers: HEADERS }).then((r) => r.json());
  render();
}

function button(label, onClick, cls = 'ghost small') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function row(login) {
  const li = document.createElement('li');
  li.className = 'pw-row';
  const disc = document.createElement('span');
  disc.className = 'pw-disc';
  disc.textContent = (hostOf(login.origin)[0] || '?').toUpperCase();
  disc.style.setProperty('--h', hue(login.origin));
  const who = document.createElement('div');
  who.className = 'pw-who';
  const site = document.createElement('a');
  site.className = 'label';
  site.href = login.origin;
  site.textContent = hostOf(login.origin);
  const user = document.createElement('p');
  user.className = 'sub';
  user.textContent = login.username || '(no username)';
  who.append(site, user);
  const secret = document.createElement('code');
  secret.className = 'pw-secret';
  secret.textContent = '••••••••••';
  let hideTimer = null;
  const show = button('Show', async () => {
    if (show.textContent === 'Hide') {
      secret.textContent = '••••••••••';
      show.textContent = 'Show';
      return;
    }
    try {
      secret.textContent = (await call('reveal', { id: login.id })).password;
      show.textContent = 'Hide';
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { secret.textContent = '••••••••••'; show.textContent = 'Show'; }, 20000);
    } catch (err) { note(err.message, true); }
  });
  const copy = button('Copy', async () => {
    try { await call('copy', { id: login.id }); note(`Copied the password for ${hostOf(login.origin)}. It’s cleared from the clipboard in 45 seconds.`); } catch (err) { note(err.message, true); }
  });
  const edit = button('Edit', async () => {
    try {
      const { password } = await call('reveal', { id: login.id });
      openEditor(login, password);
    } catch (err) { note(err.message, true); }
  });
  const del = button('Delete', async () => {
    if (!confirm(`Delete the saved password for ${login.username || 'this login'} on ${hostOf(login.origin)}?`)) return;
    try { await call('delete', { id: login.id }); note(`Deleted the password for ${hostOf(login.origin)}.`); load(); } catch (err) { note(err.message, true); }
  });
  del.classList.add('danger');
  const actions = document.createElement('div');
  actions.className = 'pw-actions';
  actions.append(show, copy, edit, del);
  li.append(disc, who, secret, actions);
  return li;
}

function render() {
  const q = $('#search').value.trim().toLowerCase();
  const all = data.logins || [];
  const shown = all.filter((l) => !q || l.origin.toLowerCase().includes(q) || l.username.toLowerCase().includes(q));
  $('#count').textContent = all.length ? `${all.length} saved` : '';
  $('#list').replaceChildren(...shown.map(row));
  $('#empty').hidden = all.length > 0;
  $('#nomatch').hidden = !all.length || shown.length > 0;
  $('#export').disabled = !all.length;
  $('#where').textContent = data.syncing
    ? 'Encrypted with your Windows account on this PC, and synced to your Waypoint account.'
    : data.signedIn
      ? 'Encrypted with your Windows account on this PC. Password sync is off for this computer (Settings › Account).'
      : 'Encrypted with your Windows account on this PC. Sign in to an account in Settings to use them on your other computers too.';
  const never = data.neverSave || [];
  $('#never-box').hidden = !never.length;
  $('#never').replaceChildren(...never.map((origin) => {
    const li = document.createElement('li');
    li.className = 'pw-row';
    const name = document.createElement('span');
    name.className = 'label pw-who';
    name.textContent = hostOf(origin);
    li.append(name, button('Offer again', async () => { await call('never', { origin }); load(); }));
    return li;
  }));
}

// ---------- Add / edit ----------

let editing = null;
const form = $('#form');
function openEditor(login = null, password = '') {
  editing = login;
  $('#editor').hidden = false;
  $('#editor-title').textContent = login ? `Edit password for ${hostOf(login.origin)}` : 'Add a password';
  form.url.value = login ? login.origin : '';
  form.username.value = login ? login.username : '';
  form.password.value = password;
  form.password.type = 'password';
  $('#form-show').textContent = 'Show';
  $('#form-error').textContent = '';
  $('#editor').scrollIntoView({ behavior: 'smooth', block: 'center' });
  (login ? form.password : form.url).focus();
}
function closeEditor() {
  editing = null;
  form.reset();
  $('#editor').hidden = true;
}
$('#add').addEventListener('click', () => openEditor());
$('#cancel').addEventListener('click', closeEditor);
$('#form-show').addEventListener('click', () => {
  const hidden = form.password.type === 'password';
  form.password.type = hidden ? 'text' : 'password';
  $('#form-show').textContent = hidden ? 'Hide' : 'Show';
});
$('#form-generate').addEventListener('click', async () => {
  form.password.value = (await call('generate')).password;
  form.password.type = 'text';
  $('#form-show').textContent = 'Hide';
});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await call('save', { id: editing?.id, url: form.url.value, username: form.username.value, password: form.password.value });
    note(editing ? 'Saved your changes.' : `Saved the password for ${form.url.value.trim()}.`);
    closeEditor();
    load();
  } catch (err) {
    $('#form-error').textContent = err.message;
  }
});

// ---------- Import / export ----------

$('#import').addEventListener('click', async () => {
  try {
    const r = await call('import');
    if (r.canceled) return;
    if (!r.found) { note('That file didn’t have any website passwords in it.', true); return; }
    const parts = [`${r.added} new`, r.updated ? `${r.updated} updated` : ''].filter(Boolean).join(', ');
    note(`Imported ${r.found} password${r.found === 1 ? '' : 's'} (${parts}). You can delete the CSV file now; it isn’t encrypted.`);
    load();
  } catch (err) { note(err.message, true); }
});
$('#export').addEventListener('click', async () => {
  try {
    const r = await call('export');
    if (!r.canceled) note(`Exported ${r.exported} password${r.exported === 1 ? '' : 's'} to ${r.file}. That file isn’t encrypted, so delete it when you’re done.`);
  } catch (err) { note(err.message, true); }
});

// ---------- Generator ----------

async function generate() { $('#generated').textContent = (await call('generate')).password; }
$('#gen-new').addEventListener('click', generate);
$('#gen-copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('#generated').textContent);
  note('Copied the generated password.');
});

$('#search').addEventListener('input', render);
load();
generate();
