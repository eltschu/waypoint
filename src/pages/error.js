'use strict';

const params = new URLSearchParams(location.search);
const url = params.get('url') || '';
const code = params.get('code') || '';
const desc = params.get('desc') || '';

let host = url;
try { host = new URL(url).host || url; } catch { /* keep raw */ }
document.title = host || 'Page not available';

const UNREACHABLE = 'This site can’t be reached';
const n = Number(code);
let headline = 'This page couldn’t load';
let detail = `Something went wrong while loading ${host}.`;
let danger = false;

const tor = params.get('tor');
if (params.get('torTimeout')) {
  headline = 'Tor is taking too long to connect';
  detail = `Waypoint waited, but its built-in Tor couldn’t finish connecting, so ${host} didn’t load. This usually means the network you’re on is blocking Tor. Try again on a different network, or turn Tor off and on in Settings › Privacy. Reload to keep trying.`;
} else if (tor && tor !== 'on' && (n === -130 || n === -102 || n === -118 || n === -324 || n === -15)) {
  headline = tor === 'starting' || tor === 'checking' ? 'Tor is still connecting' : 'Tor isn’t running';
  detail = tor === 'starting' || tor === 'checking'
    ? 'Waypoint’s built-in Tor is still connecting to the Tor network. Try again in a few seconds.'
    : 'This private tab goes through Tor, and Tor couldn’t start. Turn Tor off and on again in Settings › Privacy, then try again.';
} else if (tor && n === -105) {
  headline = UNREACHABLE;
  detail = `${host} couldn’t be found on the Tor network. Onion addresses change often; check that this one is current.`;
} else if (code === 'crashed') {
  headline = 'This page crashed';
  detail = 'Something went wrong while displaying this page. Reload to try again.';
} else if (n === -105 || n === -137) {
  headline = UNREACHABLE;
  detail = `The server address for ${host} couldn’t be found. Check the address for typos.`;
} else if (n === -106) {
  headline = 'You’re offline';
  detail = 'Check your network connection, then try again.';
} else if (n === -102) {
  headline = UNREACHABLE;
  detail = `${host} refused to connect.`;
} else if (n === -118 || n === -7) {
  headline = UNREACHABLE;
  detail = `${host} took too long to respond.`;
} else if (n === -109 || n === -101 || n === -100) {
  headline = UNREACHABLE;
  detail = `The connection to ${host} was interrupted or the server is unreachable.`;
} else if (n <= -200 && n > -300) {
  headline = 'Your connection isn’t private';
  detail = `Waypoint couldn’t verify the security certificate for ${host}, so the page was blocked to protect you.`;
  danger = true;
}

const ICON_ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
const ICON_CLOUD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z"/><path d="m2 2 20 20"/></svg>';

const badge = document.getElementById('badge');
badge.innerHTML = danger ? ICON_ALERT : ICON_CLOUD;
badge.classList.toggle('danger', danger);
document.getElementById('headline').textContent = headline;
document.getElementById('detail').textContent = detail;
document.getElementById('code').textContent = [desc, code && code !== 'crashed' ? `(${code})` : ''].filter(Boolean).join(' ');

if (/^https?:\/\//i.test(url) && !danger) {
  const retry = document.getElementById('retry');
  retry.href = url;
  retry.hidden = false;
}
