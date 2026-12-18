'use strict';

// A small, curated directory of well-known, reputable Tor onion services, so people can
// find them by keyword from Waypoint Search instead of pasting a 56-character address.
// These are official onion addresses the organisations publish themselves. We don't crawl
// the Tor network: that would mostly surface unverified and illegal services. Opening one
// uses Waypoint's built-in Tor. Addresses do change — each links back to the organisation's
// normal site so people can check the current address.

const SITES = [
  {
    name: 'The Tor Project',
    url: 'http://2gzyxa5ihm7nsggfxnu52rck2vv4rvmdlkiu3zzui5du4xyclen53wid.onion/',
    clearnet: 'torproject.org',
    about: 'The makers of Tor. Downloads, documentation and support.',
    keywords: 'tor project onion anonymity privacy browser download',
  },
  {
    name: 'DuckDuckGo',
    url: 'https://duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion/',
    clearnet: 'duckduckgo.com',
    about: 'Private web search that doesn’t track you.',
    keywords: 'duckduckgo search engine private web ddg',
  },
  {
    name: 'BBC News',
    url: 'https://www.bbcnewsd73hkzno2ini43t4gblxvycyac5aw4gnv7t2rccijh7745uqd.onion/',
    clearnet: 'bbc.com/news',
    about: 'World news from the BBC, reachable where it’s blocked.',
    keywords: 'bbc news world uk journalism press',
  },
  {
    name: 'ProPublica',
    url: 'https://p53lf57qovyuvwsc6xnrppyply3vtqm7l6pcobkmyqsiofyeznfu5uqd.onion/',
    clearnet: 'propublica.org',
    about: 'Independent investigative journalism.',
    keywords: 'propublica news investigative journalism press reporting',
  },
  {
    name: 'The New York Times',
    url: 'https://www.nytimesn7cgmftshazwhfgzm37qxb44r64ytbb2dj3x62d2lljsciiyd.onion/',
    clearnet: 'nytimes.com',
    about: 'US and world news from The New York Times.',
    keywords: 'new york times nyt news world journalism press',
  },
  {
    name: 'Proton Mail',
    url: 'https://protonmailrmez3lotccipshtkleegetolb73fuirgj7r4o4vfu7ozyd.onion/',
    clearnet: 'proton.me',
    about: 'Encrypted email from Switzerland.',
    keywords: 'proton mail email encrypted secure privacy protonmail',
  },
  {
    name: 'Facebook',
    url: 'https://www.facebookwkhpilnemxj7asaniu7vnjjbiltxjqhye3mhbshg7kx5tfyd.onion/',
    clearnet: 'facebook.com',
    about: 'Facebook’s official onion service.',
    keywords: 'facebook social network meta login',
  },
  {
    name: 'CIA',
    url: 'http://ciadotgov4sjwlzihbbgxnqg3xiyrg7so2r2o3lt5wz5ypk4sxyjstad.onion/',
    clearnet: 'cia.gov',
    about: 'The US Central Intelligence Agency’s official onion site.',
    keywords: 'cia gov government intelligence usa tips',
  },
];

for (const s of SITES) s.haystack = `${s.name} ${s.keywords} ${s.about}`.toLowerCase();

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
      else if (s.haystack.includes(w)) score += 1;
    }
    // Every word has to land somewhere, so "news" matches but "cheap flights" doesn't.
    if (score && words.every((w) => s.haystack.includes(w))) scored.push({ s, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ s }) => ({ name: s.name, url: s.url, clearnet: s.clearnet, about: s.about }));
}

module.exports = { matchOnions, SITES };
