'use strict';

const listEl = document.getElementById('list');
const filterEl = document.getElementById('filter');
const clearBtn = document.getElementById('clear');
let entries = [];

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

function dayLabel(time) {
  const d = new Date(time);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  const full = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  if (d.toDateString() === today.toDateString()) return `Today — ${full}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday — ${full}`;
  return full;
}

function row(h) {
  const a = document.createElement('a');
  a.className = 'entry';
  a.href = h.url;
  a.title = h.url;
  const time = document.createElement('span');
  time.className = 'time';
  time.textContent = new Date(h.time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  let iconEl;
  if (h.favicon) {
    iconEl = document.createElement('img');
    iconEl.alt = '';
    iconEl.src = h.favicon;
    iconEl.addEventListener('error', () => iconEl.replaceWith(letter(hostOf(h.url))));
  } else {
    iconEl = letter(hostOf(h.url));
  }
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = h.title || h.url;
  const host = document.createElement('span');
  host.className = 'host';
  host.textContent = hostOf(h.url);
  a.append(time, iconEl, name, host);
  return a;
}

function render() {
  const f = filterEl.value.trim().toLowerCase();
  listEl.replaceChildren();
  let day = null;
  let group = null;
  let shown = 0;
  let previousUrl = null;
  for (const h of entries) {
    if (h.url === previousUrl) continue; // collapse reloads and repeat visits in a row
    previousUrl = h.url;
    if (f && !`${h.url} ${h.title || ''}`.toLowerCase().includes(f)) continue;
    const d = new Date(h.time).toDateString();
    if (d !== day) {
      day = d;
      const heading = document.createElement('h2');
      heading.className = 'day';
      heading.textContent = dayLabel(h.time);
      group = document.createElement('div');
      group.className = 'list';
      listEl.append(heading, group);
    }
    group.append(row(h));
    shown += 1;
    if (shown >= 600) break;
  }
  if (!shown) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = f ? 'No history matches your search.' : 'Pages you visit will show up here.';
    listEl.append(p);
  }
}

let confirmTimer = null;
clearBtn.addEventListener('click', async () => {
  if (!clearBtn.classList.contains('confirm')) {
    clearBtn.classList.add('confirm');
    clearBtn.textContent = 'Click again to clear';
    confirmTimer = setTimeout(() => {
      clearBtn.classList.remove('confirm');
      clearBtn.textContent = 'Clear history';
    }, 4000);
    return;
  }
  clearTimeout(confirmTimer);
  await fetch('clear', { method: 'POST', headers: { 'x-waypoint': 'history' } });
  entries = [];
  clearBtn.classList.remove('confirm');
  clearBtn.textContent = 'Clear history';
  render();
});

filterEl.addEventListener('input', render);

fetch('data.json')
  .then((r) => r.json())
  .then((data) => { entries = data.history || []; render(); })
  .catch(() => render());
