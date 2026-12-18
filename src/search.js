'use strict';

// Waypoint Search backend. Gathers results for waypoint://search from:
//   - the web, via DuckDuckGo's no-JavaScript HTML endpoint (parsed here, never shown as-is)
//   - Wikipedia's public API, for a short "about" panel
// Results are cached for a few minutes so Back/Forward and paging are instant.

const { net } = require('electron');
const { matchOnions, allOnions } = require('./onion-sites');

const WEB_URL = 'https://html.duckduckgo.com/html/';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map();   // `${query}|${page}` -> { time, data }
const nextForms = new Map(); // "query|page" -> hidden fields of that page's "Next" form

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const plainText = (html) => decodeEntities(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

/** Result links go through a redirect (`/l/?uddg=<real url>`); return the real address. */
function realUrl(href) {
  const raw = decodeEntities(href);
  try {
    const u = new URL(raw, 'https://duckduckgo.com');
    const target = u.searchParams.get('uddg');
    if (target) return target;
    return /^https?:$/.test(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}

function parseWeb(html) {
  const results = [];
  const blocks = html.split(/<div class="result results_links/).slice(1);
  for (const block of blocks) {
    if (/result--ad/.test(block.slice(0, 200))) continue; // skip ads
    const link = block.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const url = realUrl(link[1]);
    if (!url || /duckduckgo\.com\/y\.js/.test(url)) continue;
    const snippet = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    results.push({ url, title: plainText(link[2]) || url, snippet: snippet ? plainText(snippet[1]) : '' });
  }
  // The "Next" button is a form; its hidden fields are exactly what the next page needs.
  const form = (html.match(/<form[^>]*>[\s\S]*?<\/form>/g) || []).find((f) => /value="Next"/.test(f));
  let next = null;
  if (form) {
    next = {};
    for (const input of form.match(/<input[^>]*>/g) || []) {
      const name = input.match(/name="([^"]*)"/);
      const value = input.match(/value="([^"]*)"/);
      if (name && !/type=["']submit/.test(input)) next[name[1]] = decodeEntities(value ? value[1] : '');
    }
  }
  return { results, next, hasMore: !!next };
}

async function fetchWeb(query, page) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  let response;
  if (page <= 1) {
    response = await net.fetch(`${WEB_URL}?${new URLSearchParams({ q: query, kl: 'wt-wt' })}`);
  } else {
    // Reuse the previous page's "Next" form when we have it; otherwise make a best guess.
    const s = String((page - 1) * 10);
    const body = new URLSearchParams(nextForms.get(`${query}|${page - 1}`) || {
      q: query, s, dc: String(Number(s) + 1), v: 'l', o: 'json', api: 'd.js', kl: 'wt-wt',
    });
    response = await net.fetch(WEB_URL, { method: 'POST', headers, body: body.toString() });
  }
  const html = await response.text();
  const parsed = parseWeb(html);
  if (parsed.next) {
    nextForms.set(`${query}|${page}`, parsed.next);
    if (nextForms.size > 200) nextForms.delete(nextForms.keys().next().value);
  }
  if (!parsed.results.length && /anomaly|captcha|challenge/i.test(html)) {
    throw new Error('The web results service asked to slow down. Try again in a minute.');
  }
  if (!response.ok && !parsed.results.length) throw new Error(`Web results unavailable (HTTP ${response.status}).`);
  return parsed;
}

const normalize = (s) => s.toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function fetchWiki(query) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', redirects: '1',
    generator: 'search', gsrsearch: query, gsrlimit: '1',
    prop: 'extracts|pageimages|description|info', inprop: 'url',
    exintro: '1', explaintext: '1', exsentences: '3', piprop: 'thumbnail', pithumbsize: '320',
  });
  const response = await net.fetch(`${WIKI_API}?${params}`, {
    headers: { 'Api-User-Agent': 'WaypointBrowser/1.0 (desktop web browser)' },
  });
  if (!response.ok) return null;
  const data = await response.json();
  const page = data?.query?.pages?.[0];
  if (!page || !page.extract) return null;
  // Only show the panel when the article is clearly about what was searched.
  const q = normalize(query);
  const title = normalize(page.title);
  if (!q || !title || !(title === q || title.startsWith(`${q} `) || q.includes(title))) return null;
  return {
    title: page.title,
    description: page.description || '',
    extract: page.extract,
    url: page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    image: page.thumbnail?.source || null,
  };
}

/**
 * Search the web. `local` is a function returning matching history/bookmark entries.
 * Never throws: failures are reported in the `error` field so the page can still show
 * whatever did load.
 */
async function search(query, page = 1, local = () => [], opts = {}) {
  const q = String(query || '').trim().slice(0, 500);
  const p = Math.max(1, Math.min(20, Number(page) || 1));

  // Onion-only mode: just the Tor directory, no web search. Empty query browses all of it.
  if (opts.onion) {
    return { query: q, page: 1, onionOnly: true, results: [], hasMore: false,
      onions: allOnions(q), local: [] };
  }
  if (!q) return { query: q, page: p, results: [], hasMore: false };

  const key = `${q}|${p}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < CACHE_MS) return hit.data;

  const started = Date.now();
  const [web, wiki] = await Promise.allSettled([
    fetchWeb(q, p),
    p === 1 ? fetchWiki(q) : Promise.resolve(null),
  ]);
  const data = {
    query: q,
    page: p,
    results: web.status === 'fulfilled' ? web.value.results : [],
    hasMore: web.status === 'fulfilled' && web.value.hasMore,
    error: web.status === 'rejected' ? String(web.reason?.message || web.reason) : null,
    about: wiki.status === 'fulfilled' ? wiki.value : null,
    local: p === 1 ? local(q).slice(0, 4) : [],
    onions: p === 1 ? matchOnions(q) : [],
    ms: Date.now() - started,
  };
  if (!data.error) cache.set(key, { time: Date.now(), data });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return data;
}

module.exports = { search, parseWeb };
