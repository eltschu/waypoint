'use strict';

// A curated directory of well-known, reputable Tor onion services, so people can find them
// by keyword from Waypoint Search instead of pasting a 56-character address. These are
// official onion addresses the organisations publish themselves (most verified from the
// site's own Onion-Location header). We don't crawl the Tor network: that would mostly
// surface unverified and illegal services. Opening one uses Waypoint's built-in Tor.

const SITES = [
  // --- Search & directories ---
  {
    name: 'Ahmia', category: 'Search',
    url: 'http://juhanurmihxlp77nkq76byazcldy2hlmovfu2epvl5ankdibsot4csyd.onion/',
    clearnet: 'ahmia.fi',
    about: 'A search engine for onion sites that filters out abuse material.',
    keywords: 'ahmia search engine onion find directory index',
  },
  {
    name: 'DuckDuckGo', category: 'Search',
    url: 'https://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/',
    clearnet: 'duckduckgo.com',
    about: 'Private web search that doesn’t track you.',
    keywords: 'duckduckgo search engine private web ddg',
  },
  {
    name: 'SecureDrop Directory', category: 'Whistleblowing',
    url: 'http://sdolvtfhatvsysc6l34d65ymdwxcujausv7k5jk4cy5ttzhjoi6fzvyd.onion/',
    clearnet: 'securedrop.org',
    about: 'Directory of newsrooms that take documents from sources over Tor.',
    keywords: 'securedrop whistleblower leak tip source journalist documents directory',
  },

  // --- The Tor Project ---
  {
    name: 'The Tor Project', category: 'Privacy tools',
    url: 'http://2gzyxa5ihm7nsggfxnu52rck2vv4rvmdlkiu3zzui5du4xyclen53wid.onion/',
    clearnet: 'torproject.org',
    about: 'The makers of Tor. Downloads, documentation and support.',
    keywords: 'tor project onion anonymity privacy browser download',
  },
  {
    name: 'Tor Project Blog', category: 'Privacy tools',
    url: 'http://pzhdfe7jraknpj2qgu5cz2u3i4deuyfwmonvzu5i3nyw4t4bmg7o5pad.onion/',
    clearnet: 'blog.torproject.org',
    about: 'News and releases from the Tor Project.',
    keywords: 'tor blog news releases privacy updates',
  },

  // --- Privacy tools & operating systems ---
  {
    name: 'Whonix', category: 'Privacy tools',
    url: 'http://www.dds6qkxpwdeubwucdiaord2xgbbeyds25rbsgr73tbfpqpt4a6vjwsyd.onion/',
    clearnet: 'whonix.org',
    about: 'An operating system that sends everything through Tor.',
    keywords: 'whonix operating system os anonymous privacy linux secure',
  },
  {
    name: 'Riseup', category: 'Privacy tools',
    url: 'http://vww6ybal4bd7szmgncyruucpgfkqahzddi37ktceo3ah7ngmcopnpyyd.onion/',
    clearnet: 'riseup.net',
    about: 'Email and tools for people working on social change.',
    keywords: 'riseup email vpn activism privacy secure communication',
  },

  // --- Email ---
  {
    name: 'Proton Mail', category: 'Email',
    url: 'https://protonmailrmez3lotccipshtkleegetolb73fuirgj7r4o4vfu7ozyd.onion/',
    clearnet: 'proton.me',
    about: 'Encrypted email from Switzerland.',
    keywords: 'proton mail email encrypted secure privacy protonmail inbox',
  },

  // --- News & journalism ---
  {
    name: 'BBC News', category: 'News',
    url: 'https://www.bbcnewsd73hkzno2ini43t4gblxvycyac5aw4gnv7t2rccijh7745uqd.onion/',
    clearnet: 'bbc.com/news',
    about: 'World news from the BBC, reachable where it’s blocked.',
    keywords: 'bbc news world uk journalism press media',
  },
  {
    name: 'Deutsche Welle', category: 'News',
    url: 'http://www.dwnewsgngmhlplxy6o2twtfgjnrnjxbegbwqx6wnotdhkzt562tszfid.onion/',
    clearnet: 'dw.com',
    about: 'International news from Germany’s public broadcaster.',
    keywords: 'deutsche welle dw news world germany journalism press',
  },
  {
    name: 'ProPublica', category: 'News',
    url: 'https://p53lf57qovyuvwsc6xnrppyply3vtqm7l6pcobkmyqsiofyeznfu5uqd.onion/',
    clearnet: 'propublica.org',
    about: 'Independent investigative journalism.',
    keywords: 'propublica news investigative journalism press reporting',
  },
  {
    name: 'The New York Times', category: 'News',
    url: 'https://www.nytimesn7cgmftshazwhfgzm37qxb44r64ytbb2dj3x62d2lljsciiyd.onion/',
    clearnet: 'nytimes.com',
    about: 'US and world news from The New York Times.',
    keywords: 'new york times nyt news world journalism press',
  },

  // --- Reference ---
  {
    name: 'Internet Archive', category: 'Reference',
    url: 'https://archivep75mbjunhxc6x4j5mwjmomyxb573v42baldlqu56ruil2oiad.onion/',
    clearnet: 'archive.org',
    about: 'The Wayback Machine, books, audio and video.',
    keywords: 'internet archive wayback machine books library history web',
  },

  // --- Social ---
  {
    name: 'Facebook', category: 'Social',
    url: 'https://www.facebookwkhpilnemxj7asaniu7vnjjbiltxjqhye3mhbshg7kx5tfyd.onion/',
    clearnet: 'facebook.com',
    about: 'Facebook’s official onion service.',
    keywords: 'facebook social network meta login',
  },

  // --- Government ---
  {
    name: 'CIA', category: 'Government',
    url: 'http://ciadotgov4sjwlzihbbgxnqg3xiyrg7so2r2o3lt5wz5ypk4sxyjstad.onion/',
    clearnet: 'cia.gov',
    about: 'The US Central Intelligence Agency’s official onion site.',
    keywords: 'cia gov government intelligence usa tips',
  },
];

for (const s of SITES) s.haystack = `${s.name} ${s.category} ${s.keywords} ${s.about}`.toLowerCase();

const pick = (s) => ({ name: s.name, url: s.url, clearnet: s.clearnet, about: s.about, category: s.category });

/** Onion services whose name or keywords match the query, best first (max `limit`). */
function matchOnions(query, limit = 5) {
  const q = String(query || '').toLowerCase().trim();
  if (q.length < 2) return [];
  const words = [...new Set(q.split(/\s+/).filter((w) => w.length >= 2))];
  if (!words.length) return [];
  const scored = [];
  for (const s of SITES) {
    let score = 0;
    for (const w of words) {
      if (s.name.toLowerCase().includes(w)) score += 3;
      else if (s.category.toLowerCase().includes(w)) score += 2;
      else if (s.haystack.includes(w)) score += 1;
    }
    // Every word has to land somewhere, so "news" matches but "cheap flights" doesn't.
    if (score && words.every((w) => s.haystack.includes(w))) scored.push({ s, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ s }) => pick(s));
}

/** The whole directory for browse/onion-only mode; narrowed by `query` when given. */
function allOnions(query = '') {
  const q = String(query || '').toLowerCase().trim();
  if (q.length >= 2) {
    const words = [...new Set(q.split(/\s+/).filter((w) => w.length >= 2))];
    const hits = matchOnions(q, SITES.length);
    if (hits.length || words.length) return hits;
  }
  return SITES.map(pick);
}

module.exports = { matchOnions, allOnions, SITES };
