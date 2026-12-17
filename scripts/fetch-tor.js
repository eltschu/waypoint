'use strict';

// Downloads the Tor Project's official Tor engine for Windows into build/tor, after checking
// it against the checksum list the Tor Project signs. Run by `npm run dist` and the release build.
//   node scripts/fetch-tor.js            (skips the download if build/tor is already this version)
//   TOR_REQUIRE_GPG=1 node scripts/...   (fail if the signature can't be checked; used in CI)

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const https = require('node:https');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const VERSION = '16.0.4';
const BASE = `https://dist.torproject.org/torbrowser/${VERSION}/`;
const FILE = `tor-expert-bundle-windows-x86_64-${VERSION}.tar.gz`;
const SUMS = 'sha256sums-signed-build.txt';
// "Tor Browser Developers (signing key)", the key that signs Tor Browser and Tor releases.
const SIGNING_KEY = 'EF6E286DDA85EA2A4BA7DE684E2C6E8793298290';

const root = path.join(__dirname, '..');
const out = path.join(root, 'build', 'tor');
const stamp = path.join(out, 'VERSION');

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'user-agent': 'waypoint-build' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(get(new URL(res.headers.location, url).toString()));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`${url}: HTTP ${res.statusCode}`)); }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

function checkSignature(sums, sig) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-gpg-'));
  try {
    const keyFile = path.join(home, 'key.asc');
    const sumsFile = path.join(home, SUMS);
    const sigFile = `${sumsFile}.asc`;
    return get(`https://keys.openpgp.org/vks/v1/by-fingerprint/${SIGNING_KEY}`).then((key) => {
      fs.writeFileSync(keyFile, key);
      fs.writeFileSync(sumsFile, sums);
      fs.writeFileSync(sigFile, sig);
      // Relative paths and --homedir . work for both Git's gpg and Gpg4win.
      const gpg = (args, opts) => execFileSync('gpg', ['--homedir', '.', '--batch', ...args], { cwd: home, ...opts });
      gpg(['--quiet', '--import', 'key.asc'], { stdio: 'pipe' });
      let status = '';
      try {
        status = gpg(['--status-fd', '1', '--verify', `${SUMS}.asc`, SUMS], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
      } catch (err) {
        status = String(err.stdout || '');
      }
      // VALIDSIG's last field is the primary key's fingerprint.
      const ok = status.split('\n').some((l) => l.startsWith('[GNUPG:] VALIDSIG ') && l.trim().endsWith(SIGNING_KEY));
      if (!ok) throw new Error('The checksum list is not signed by the Tor Project’s signing key.');
    });
  } finally {
    setTimeout(() => fs.rmSync(home, { recursive: true, force: true }), 2000);
  }
}

async function main() {
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8').trim() === VERSION && fs.existsSync(path.join(out, 'tor', 'tor.exe'))) {
    console.log(`Tor ${VERSION} is already in build/tor.`);
    return;
  }
  console.log(`Downloading ${FILE} from dist.torproject.org…`);
  const [tarball, sums, sig] = await Promise.all([get(BASE + FILE), get(BASE + SUMS), get(`${BASE}${SUMS}.asc`)]);

  try {
    await checkSignature(sums, sig);
    console.log('Signature on the checksum list: good (Tor Project signing key).');
  } catch (err) {
    if (process.env.TOR_REQUIRE_GPG) throw err;
    console.warn(`Couldn’t check the signature (${err.message}); relying on the checksum over HTTPS.`);
  }

  const want = sums.toString().split('\n').map((l) => l.trim().split(/\s+/)).find((p) => p[1] === FILE)?.[0];
  const have = crypto.createHash('sha256').update(tarball).digest('hex');
  if (!want || want !== have) throw new Error(`Checksum mismatch for ${FILE}: expected ${want}, got ${have}.`);
  console.log(`Checksum: good (${have.slice(0, 16)}…).`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-tor-'));
  try {
    fs.writeFileSync(path.join(tmp, FILE), tarball);
    execFileSync('tar', ['-xzf', FILE], { cwd: tmp, stdio: 'inherit' }); // relative name: no drive-letter confusion
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    // The engine and its GeoIP data; the censorship-circumvention transports aren't bundled.
    fs.cpSync(path.join(tmp, 'tor'), path.join(out, 'tor'), { recursive: true, filter: (src) => !/pluggable_transports|tor-gencert/.test(src) });
    if (fs.existsSync(path.join(tmp, 'data'))) fs.cpSync(path.join(tmp, 'data'), path.join(out, 'data'), { recursive: true });
    fs.rmSync(path.join(out, 'data', 'torrc-defaults'), { force: true }); // points at the transports we leave out
    fs.copyFileSync(path.join(root, 'build', 'tor-NOTICE.txt'), path.join(out, 'LICENSE.txt'));
    fs.writeFileSync(stamp, `${VERSION}\n`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (!fs.existsSync(path.join(out, 'tor', 'tor.exe'))) throw new Error('tor.exe wasn’t in the package.');
  console.log(`Tor ${VERSION} is ready in build/tor.`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
