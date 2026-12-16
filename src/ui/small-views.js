'use strict';

// Shared by the page loader (loader.html) and the floating Claude button (claude-button.html).
const api = window.waypoint;
const root = document.documentElement;

api.onState((s) => {
  if (s.theme) {
    root.style.setProperty('--accent', s.theme.dark ? s.theme.ink : s.theme.accent);
    root.style.setProperty('--surface', s.theme.surface);
    root.style.setProperty('--cut', s.theme.dark ? s.theme.cut : '#ffffff');
    root.style.setProperty('--cut-ink', s.theme.dark ? s.theme.cutInk : s.theme.cutInk);
  }
  document.body.classList.toggle('motion-off', s.motion === 'off');
  setOpen(!!s.claudeOpen);
});

const button = document.getElementById('claude');
function setOpen(open) {
  if (!button) return;
  button.classList.toggle('open', open);
  button.setAttribute('aria-expanded', String(open));
  button.title = open ? 'Close Claude (Esc)' : 'Ask Claude (Ctrl+Shift+Space)';
}
if (button) button.addEventListener('click', () => api.toggleClaude());

api.onEvent((name, data) => {
  if (name === 'open') setOpen(!!data);
  if (name === 'show') {
    document.body.classList.remove('out', 'in');
    void document.body.offsetWidth; // restart the arrival
    document.body.classList.add('in');
  }
  if (name === 'hide') document.body.classList.add('out');
});
