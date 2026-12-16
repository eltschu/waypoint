'use strict';

// Themes: each preset names the window "field" colour for light and dark mode; every
// other colour (text on the field, cut-out surfaces, page grounds) is derived from it.

const PRESETS = {
  waypoint: { name: 'Waypoint', light: { field: '#094EFF' }, dark: { field: '#0A1C46', cut: '#094EFF' } },
  midnight: { name: 'Midnight', light: { field: '#1B2140', accent: '#4656D8' }, dark: { field: '#0C0F1E', cut: '#262E55', accent: '#93A1FF' } },
  sunset: { name: 'Sunset', light: { field: '#DD4318' }, dark: { field: '#2A1009', cut: '#DD4318', accent: '#FF8A63' } },
  mint: { name: 'Mint', light: { field: '#06836B' }, dark: { field: '#04211B', cut: '#06836B', accent: '#4FD8B6' } },
  grape: { name: 'Grape', light: { field: '#6A34E0' }, dark: { field: '#170D33', cut: '#6A34E0', accent: '#B39BFF' } },
  rose: { name: 'Rose', light: { field: '#CC2760' }, dark: { field: '#2A0A17', cut: '#CC2760', accent: '#FF89B0' } },
  graphite: { name: 'Graphite', light: { field: '#2F343C', accent: '#2F343C' }, dark: { field: '#111317', cut: '#2B2F36', accent: '#C4CCD8' } },
};

const WALLPAPERS = {
  field: 'Theme colour',
  aurora: 'Aurora',
  dusk: 'Dusk',
  ocean: 'Ocean',
  night: 'Night sky',
  custom: 'Your image',
};

const hexRe = /^#[0-9a-f]{6}$/i;
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
function mix(a, b, amount) {
  const x = toRgb(a), y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * amount));
}
function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
/** Darken (or lighten) `color` until it reaches `ratio` against `against`. */
function ensureContrast(color, against, ratio, toward = '#000000') {
  let c = color;
  for (let i = 0; i < 20 && contrast(c, against) < ratio; i += 1) c = mix(c, toward, 0.08);
  return c;
}

function preset(settings) {
  if (settings.theme === 'custom' && hexRe.test(settings.customColor || '')) {
    const c = settings.customColor;
    return { light: { field: c }, dark: { field: mix(c, '#05060a', 0.82), cut: ensureContrast(c, '#ffffff', 3) } };
  }
  return PRESETS[settings.theme] || PRESETS.waypoint;
}

function tokens(settings, dark) {
  const p = preset(settings);
  const L = dark ? p.dark : p.light;
  const field = L.field;
  const ink = contrast(field, '#ffffff') >= 3 ? '#ffffff' : '#0b1020';
  const cut = L.cut || (dark ? mix(field, '#ffffff', 0.12) : '#ffffff');
  const cutInk = contrast(cut, '#ffffff') >= 4.5 ? '#ffffff' : ensureContrast(mix(field, '#060a18', 0.7), cut, 7);
  const accent = L.accent || (dark
    ? ensureContrast(mix(p.light.field, '#ffffff', 0.35), mix(field, '#000000', 0.3), 4.5, '#ffffff')
    : ensureContrast(field, '#ffffff', 4.5));
  const bg = dark ? mix(field, '#000000', 0.35) : mix(p.light.field, '#ffffff', 0.93);
  const text = dark ? '#eef2ff' : mix(p.light.field, '#060a18', 0.86);
  return {
    dark,
    field,
    fieldDeep: mix(field, '#000000', dark ? 0.3 : 0.2),
    fieldGlow: mix(field, '#ffffff', dark ? 0.08 : 0.18),
    ink,
    cut,
    cutInk,
    accent,
    bg,
    card: dark ? mix(field, '#ffffff', 0.06) : '#ffffff',
    text,
    muted: mix(text, bg, 0.38),
    line: mix(bg, text, dark ? 0.16 : 0.12),
    surface: dark ? mix(field, '#05070d', 0.55) : '#ffffff', // behind a loading page
  };
}

/** CSS custom properties for the built-in pages (waypoint://…/theme.css). */
function css(t, settings) {
  const vars = {
    '--field': t.field, '--field-deep': t.fieldDeep, '--field-glow': t.fieldGlow, '--ink': t.ink,
    '--cut': t.cut, '--cut-ink': t.cutInk, '--accent': t.accent, '--cut-accent': t.dark ? t.cutInk : t.accent, '--bg': t.bg, '--card': t.card,
    '--text': t.text, '--muted': t.muted, '--line': t.line,
  };
  let out = `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')};color-scheme:${t.dark ? 'dark' : 'light'}}`;
  if (settings.motion === 'off') out += '*,*::before,*::after{animation:none!important;transition:none!important}';
  if (settings.motion === 'subtle') out += '*,*::before,*::after{animation-duration:.01s!important;transition-duration:.12s!important}';
  return out;
}

module.exports = { PRESETS, WALLPAPERS, tokens, css, mix, hexRe };
