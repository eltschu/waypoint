'use strict';

// Maximum privacy helpers: link cleaning, HTTPS upgrades, and finding a local Tor.

const net = require('node:net');

// Query parameters that exist only to follow clicks from site to site.
const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid', 'ttclid',
  'igshid', 'li_fat_id', 'mc_cid', 'mc_eid', 'mkt_tok', '_hsenc', '_hsmi', '__hssc', '__hstc', '__hsfp',
  'hsCtaTracking', 'oly_anon_id', 'oly_enc_id', 'rb_clickid', 's_cid', 'vero_conv', 'vero_id',
  'wickedid', '_openstat', '_ga', '_gl', 'srsltid', 'epik', 'sc_cid',
]);

/** The URL without tracking parameters, or null when there was nothing to remove. */
function stripTracking(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.search) return null;
  const drop = [...u.searchParams.keys()].filter((k) => k.toLowerCase().startsWith('utm_') || TRACKING_PARAMS.has(k));
  if (!drop.length) return null;
  for (const k of drop) u.searchParams.delete(k);
  return u.toString();
}

/** Hosts that only exist on this computer or network, where HTTPS usually isn't set up. */
function isLocalHost(host) {
  return !host.includes('.') || host === 'localhost' || /\.(localhost|local|lan|home|internal|test|onion)$/i.test(host)
    || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.startsWith('[');
}

/** The https:// version of a plain-http page address, or null when it should stay as it is. */
function httpsUpgrade(url, allowHttp) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' || isLocalHost(u.hostname) || allowHttp.has(u.hostname)) return null;
  u.protocol = 'https:';
  if (u.port === '80') u.port = '';
  return u.toString();
}

const isOnion = (url) => { try { return new URL(url).hostname.endsWith('.onion'); } catch { return false; } };

/** True when a SOCKS5 proxy (Tor) answers on this local port. */
function probeSocks(port, timeout = 1500) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    let settled = false;
    const done = (ok) => { if (settled) return; settled = true; s.destroy(); resolve(ok); };
    s.setTimeout(timeout, () => done(false));
    s.once('error', () => done(false));
    s.once('connect', () => s.write(Buffer.from([5, 1, 0]))); // SOCKS5, one method: no auth
    s.once('data', (b) => done(b[0] === 5 && b[1] === 0));
    s.once('close', () => done(false));
  });
}

/** The port Tor listens on here: 9150 (Tor Browser) or 9050 (the Tor service); 0 if neither. */
async function findTor() {
  for (const port of [9150, 9050]) if (await probeSocks(port)) return port;
  return 0;
}

module.exports = { stripTracking, httpsUpgrade, isLocalHost, isOnion, probeSocks, findTor };
