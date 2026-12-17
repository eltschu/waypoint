'use strict';

// Password manager helpers: CSV import/export (the format Edge, Chrome, Firefox and
// Bitwarden export) and a strong password generator.

const crypto = require('node:crypto');

/** The site a login belongs to: scheme + host (+ port). Null for anything that isn't a web address. */
function originOf(url) {
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`);
    return /^https?:$/.test(u.protocol) && u.hostname ? u.origin : null;
  } catch { return null; }
}

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const s = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

/** Logins from an exported CSV, whichever browser or manager it came from. */
function loginsFromCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const iUrl = col('url', 'login_uri', 'origin', 'website', 'web site', 'login url');
  const iUser = col('username', 'login_username', 'user', 'login', 'email', 'login name');
  const iPass = col('password', 'login_password');
  if (iUrl < 0 || iPass < 0) throw new Error('That file doesn’t look like a password export (it needs url and password columns).');
  const out = [];
  for (const r of rows.slice(1)) {
    const origin = originOf((r[iUrl] || '').trim());
    const password = r[iPass] || '';
    if (!origin || !password) continue;
    out.push({ origin, username: iUser >= 0 ? (r[iUser] || '').trim() : '', password });
  }
  return out;
}

const csvField = (v) => (/[",\r\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/** Chrome/Edge's export format, which most password managers can import. */
function loginsToCsv(logins) {
  const lines = [['name', 'url', 'username', 'password']];
  for (const l of logins) lines.push([new URL(l.origin).hostname, `${l.origin}/`, l.username, l.password]);
  return `${lines.map((r) => r.map(csvField).join(',')).join('\r\n')}\r\n`;
}

/** A random password with upper and lower case, digits and symbols (no look-alike characters). */
function generatePassword(length = 20) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '-_.!@#$%*+=?'];
  const all = sets.join('');
  for (;;) {
    let p = '';
    for (let i = 0; i < length; i++) p += all[crypto.randomInt(all.length)];
    if (sets.every((set) => [...p].some((ch) => set.includes(ch)))) return p;
  }
}

module.exports = { originOf, parseCsv, loginsFromCsv, loginsToCsv, generatePassword };
