'use strict';

// Runs in every web page (isolated from the page's own scripts): notices when you sign in
// so Waypoint can offer to save the password, and fills saved logins back in.
// Passwords only pass between this page and Waypoint, never to any other site.

const { ipcRenderer } = require('electron');

const isWeb = /^https?:$/.test(location.protocol);

const visible = (el) => {
  if (!el || el.disabled || el.readOnly) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};
const passwordFields = (root = document) => [...root.querySelectorAll('input[type="password"]')].filter(visible);
const USER_TYPES = /^(text|email|tel|)$/i;

/** The username box that goes with a password box: the closest visible text field before it. */
function usernameFor(pw) {
  const scope = pw.form || document;
  const inputs = [...scope.querySelectorAll('input')];
  const before = inputs.slice(0, inputs.indexOf(pw)).reverse();
  return before.find((i) => USER_TYPES.test(i.type) && visible(i) && !/search|code|otp|captcha/i.test(`${i.name} ${i.id} ${i.autocomplete}`))
    || before.find((i) => USER_TYPES.test(i.type) && i.value);
}

/** Set a value the way typing would, so sites built with React and friends notice it. */
function setValue(input, value) {
  const proto = Object.getPrototypeOf(input);
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  input.focus();
  if (setter) setter.call(input, value); else input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

// ---------- Noticing a sign-in ----------

let lastSent = '';
function report(scope) {
  const pws = [...(scope || document).querySelectorAll('input[type="password"]')].filter((i) => i.value);
  if (!pws.length) return;
  // On sign-up and change-password forms the last box is the new password.
  const pw = pws[pws.length - 1];
  const user = usernameFor(pws[0]);
  const login = { username: user ? user.value.trim() : '', password: pw.value };
  const key = `${login.username}\0${login.password}`;
  if (key === lastSent) return;
  lastSent = key;
  ipcRenderer.send('pw:submitted', login);
  // Sites that sign you in without loading a new page: if the password box goes away, it worked.
  setTimeout(() => { if (!pw.isConnected || !visible(pw)) ipcRenderer.send('pw:done'); }, 2000);
}

if (isWeb) {
  document.addEventListener('submit', (e) => report(e.target), true);
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element && e.target.closest('button, input[type="submit"], input[type="image"], [role="button"]');
    if (!b || /show|hide|reveal|toggle|eye/i.test(`${b.getAttribute('aria-label') || ''} ${b.className}`)) return;
    report(b.closest('form') || document);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && (e.target.type === 'password' || e.target.form?.querySelector('input[type="password"]'))) {
      report(e.target.form || document);
    }
  }, true);
}

// ---------- Filling saved logins ----------

const filled = new WeakSet();

function fill(login, { force = false } = {}) {
  const pws = passwordFields();
  if (!pws.length) return false;
  let did = false;
  for (const pw of pws) {
    if (!force && (filled.has(pw) || pw.value || pw.autocomplete === 'new-password')) continue;
    const user = usernameFor(pw);
    if (user && login.username && (force || !user.value)) setValue(user, login.username);
    setValue(pw, login.password);
    filled.add(pw);
    did = true;
  }
  if (did) document.activeElement?.blur?.();
  return did;
}

let asking = false;
let nothingSaved = false; // don't keep asking on a site with no saved logins
async function autofill() {
  if (!isWeb || asking || nothingSaved) return;
  const empty = passwordFields().filter((pw) => !filled.has(pw) && !pw.value && pw.autocomplete !== 'new-password');
  if (!empty.length) return;
  asking = true;
  try {
    const login = await ipcRenderer.invoke('pw:autofill');
    if (login) fill(login); else nothingSaved = true;
  } catch { /* Waypoint said no: autofill is off, or nothing is saved here */ }
  asking = false;
}

// Waypoint's key menu or right-click menu picked a login, or a generated password.
ipcRenderer.on('pw:fill', (_e, login) => fill(login, { force: true }));
ipcRenderer.on('pw:generated', (_e, password) => {
  const focused = document.activeElement;
  const targets = passwordFields().filter((pw) => !pw.value || pw === focused || pw.autocomplete === 'new-password');
  for (const pw of (targets.length ? targets : passwordFields())) setValue(pw, password);
});

if (isWeb) {
  let timer = null;
  const soon = () => { clearTimeout(timer); timer = setTimeout(autofill, 300); };
  window.addEventListener('DOMContentLoaded', () => {
    soon();
    // Sign-in forms often appear later (pop-ups, single-page apps).
    new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  });
}
