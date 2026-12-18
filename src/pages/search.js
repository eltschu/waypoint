'use strict';

const query = (new URLSearchParams(location.search).get('q') || '').trim();
const resultsEl = document.getElementById('results');
const aboutEl = document.getElementById('about');
const input = document.getElementById('sq');
const clearBtn = document.getElementById('sq-clear');
let page = 1;

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

function hue(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

function hostOf(url) {
  try { return new URL(url).host.replace(/^www\./, ''); } catch { return url; }
}

/** Site icon, falling back to a coloured letter when the icon can't load. */
function siteIcon(url, favicon) {
  const host = hostOf(url);
  const wrap = el('span', 'r-icon');
  const letter = () => {
    const s = el('span', 'letter', (host[0] || '?').toUpperCase());
    s.style.setProperty('--h', hue(host));
    return s;
  };
  const src = favicon || (host ? `https://icons.duckduckgo.com/ip3/${host}.ico` : null);
  if (!src) { wrap.append(letter()); return wrap; }
  const img = el('img');
  img.alt = '';
  img.src = src;
  img.addEventListener('error', () => img.replaceWith(letter()));
  wrap.append(img);
  return wrap;
}

/** Text with the search words in bold. Built from DOM nodes, never from HTML strings. */
function emphasize(text) {
  const frag = document.createDocumentFragment();
  const words = [...new Set(query.toLowerCase().split(/\s+/).filter((w) => w.length > 1))]
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) { frag.append(text); return frag; }
  const re = new RegExp(`(${words.join('|')})`, 'gi');
  text.split(re).forEach((part, i) => frag.append(i % 2 ? el('strong', null, part) : part));
  return frag;
}

function crumbs(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean).map((p) => {
      try { return decodeURIComponent(p); } catch { return p; }
    });
    return [u.host.replace(/^www\./, ''), ...parts.slice(0, 3)].join(' › ');
  } catch {
    return url;
  }
}

function resultItem(r) {
  const item = el('article', 'r');
  const head = el('a', 'r-head');
  head.href = r.url;
  const site = el('span', 'r-site');
  site.append(el('span', 'r-host', hostOf(r.url)), el('span', 'r-crumbs', crumbs(r.url)));
  head.append(siteIcon(r.url), site);

  const title = el('a', 'r-title', r.title);
  title.href = r.url;
  item.append(head, title);
  if (r.snippet) {
    const p = el('p', 'r-snippet');
    p.append(emphasize(r.snippet));
    item.append(p);
  }
  return item;
}

function localBlock(items) {
  const box = el('section', 'local');
  box.append(el('h2', 'section-label', 'From your bookmarks and history'));
  const list = el('div', 'local-list');
  for (const it of items) {
    const a = el('a', 'local-item');
    a.href = it.url;
    a.title = it.url;
    a.append(siteIcon(it.url, it.favicon), el('span', null, it.title || hostOf(it.url)));
    list.append(a);
  }
  box.append(list);
  return box;
}

function onionBlock(items) {
  const box = el('section', 'onions');
  const head = el('h2', 'section-label', 'Onion sites');
  head.append(el('span', 'onion-tag', 'Tor'));
  box.append(head);
  const note = el('p', 'onion-note', 'Well-known services on the Tor network. They open in a Tor tab, so sites can’t see your IP address.');
  box.append(note);
  const list = el('div', 'r-list');
  for (const o of items) {
    const item = el('article', 'r onion');
    const head2 = el('a', 'r-head');
    head2.href = o.url;
    head2.title = o.url;
    const badge = el('span', 'onion-ico');
    badge.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3c-1 3-6 5-6 11a6 6 0 0 0 12 0c0-6-5-8-6-11z"/><path d="M12 9c-1 2-3 3-3 6a3 3 0 0 0 6 0c0-3-2-4-3-6z"/></svg>';
    const site = el('span', 'r-site');
    site.append(el('span', 'r-host', o.name), el('span', 'r-crumbs', `${o.clearnet} · onion`));
    head2.append(badge, site);
    const title = el('a', 'r-title', o.name);
    title.href = o.url;
    item.append(head2, title);
    item.append(el('p', 'r-snippet', o.about));
    list.append(item);
  }
  box.append(list);
  return box;
}

function renderAbout(about) {
  if (!about) { aboutEl.hidden = true; return; }
  aboutEl.replaceChildren();
  const card = el('div', 'about-card');
  if (about.image) {
    const img = el('img', 'about-img');
    img.alt = '';
    img.src = about.image;
    img.addEventListener('error', () => img.remove());
    card.append(img);
  }
  card.append(el('h2', 'about-title', about.title));
  if (about.description) card.append(el('p', 'about-desc', about.description));
  card.append(el('p', 'about-text', about.extract));
  const more = el('a', 'about-link', 'Read more on Wikipedia');
  more.href = about.url;
  card.append(more);
  aboutEl.append(card);
  aboutEl.hidden = false;
}

function skeleton() {
  const wrap = el('div', 'skeleton');
  for (let i = 0; i < 5; i += 1) {
    const s = el('div', 'sk');
    s.append(el('div', 'sk-line sk-short'), el('div', 'sk-line sk-title'), el('div', 'sk-line'), el('div', 'sk-line sk-mid'));
    wrap.append(s);
  }
  return wrap;
}

function notice(title, detail) {
  const box = el('div', 'notice');
  box.append(el('h2', null, title));
  if (detail) box.append(el('p', null, detail));
  return box;
}

async function load(p) {
  const response = await fetch(`results.json?${new URLSearchParams({ q: query, page: String(p) })}`);
  if (!response.ok) throw new Error(`Search failed (${response.status})`);
  return response.json();
}

function moreButton(hasMore) {
  if (!hasMore) return null;
  const btn = el('button', 'more', 'More results');
  btn.type = 'button';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Loading…';
    try {
      const data = await load(page + 1);
      if (data.error) {
        // Keep the button so the person can try again (the results service sometimes asks to wait).
        btn.disabled = false;
        btn.textContent = 'Couldn’t load more · Try again';
        btn.title = data.error;
        return;
      }
      page = data.page;
      const list = resultsEl.querySelector('.r-list');
      const shown = new Set([...list.querySelectorAll('a[href]')].map((a) => a.href));
      for (const r of data.results) if (!shown.has(new URL(r.url).href)) list.append(resultItem(r));
      const next = moreButton(data.hasMore && data.results.length > 0);
      if (next) btn.replaceWith(next);
      else btn.remove();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Couldn’t load more · Try again';
    }
  });
  return btn;
}

async function run() {
  input.value = query;
  clearBtn.hidden = !query;
  if (!query) {
    document.title = 'Waypoint Search';
    resultsEl.append(notice('Search the web', 'Type something in the box above or the address bar.'));
    input.focus();
    return;
  }
  document.title = `${query} - Waypoint Search`;
  resultsEl.replaceChildren(skeleton());

  let data;
  try {
    data = await load(1);
  } catch (err) {
    resultsEl.replaceChildren(notice('Search isn’t available right now', String(err.message || err)));
    return;
  }

  const parts = [];
  if (data.local?.length) parts.push(localBlock(data.local));
  if (data.onions?.length) parts.push(onionBlock(data.onions));
  if (data.results.length) {
    parts.push(el('h2', 'section-label', 'Web'));
    const list = el('div', 'r-list');
    data.results.forEach((r, i) => {
      const item = resultItem(r);
      item.style.setProperty('--i', String(i));
      list.append(item);
    });
    parts.push(list);
    const more = moreButton(data.hasMore);
    if (more) parts.push(more);
  } else if (data.error) {
    parts.push(notice('Web results are unavailable right now', data.error));
  } else {
    parts.push(notice(`No results for “${query}”`, 'Check the spelling or try fewer or different words.'));
  }
  resultsEl.replaceChildren(...parts);
  renderAbout(data.about);
}

document.getElementById('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const value = input.value.trim();
  if (value && value !== query) location.href = `?${new URLSearchParams({ q: value })}`;
});
input.addEventListener('input', () => { clearBtn.hidden = !input.value; });
clearBtn.addEventListener('click', () => { input.value = ''; clearBtn.hidden = true; input.focus(); });
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== input) { e.preventDefault(); input.focus(); input.select(); }
});

run();
