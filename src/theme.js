'use strict';

// Themes: each preset names the window "field" colour for light and dark mode; every
// other colour (text on the field, cut-out surfaces, page grounds) is derived from it.

// `glow` is a second colour that drifts across the window with the field colour.
const PRESETS = {
  waypoint: { name: 'Waypoint', light: { field: '#094EFF', glow: '#00B7FF' }, dark: { field: '#0A1C46', cut: '#094EFF', glow: '#2A6BFF' } },
  synthwave: { name: 'Synthwave', light: { field: '#7B1FE0', glow: '#FF2E97' }, dark: { field: '#1A0833', cut: '#7B1FE0', glow: '#D81B8A', accent: '#FF7AC6' } },
  aurora: { name: 'Aurora', light: { field: '#0A6E7A', glow: '#3B3FD8' }, dark: { field: '#03191F', cut: '#0A7A73', glow: '#0E8A74', accent: '#5CF2C7' } },
  lava: { name: 'Lava', light: { field: '#C21F12', glow: '#F27A00' }, dark: { field: '#240805', cut: '#C21F12', glow: '#B33A00', accent: '#FF9466' } },
  ocean: { name: 'Ocean', light: { field: '#0047AB', glow: '#008C9E' }, dark: { field: '#04142E', cut: '#0B4FB3', glow: '#007C99', accent: '#5CD3FF' } },
  neon: { name: 'Neon', light: { field: '#0B0F14', glow: '#0F5A3A', accent: '#0B7A4B' }, dark: { field: '#06080B', cut: '#16201B', glow: '#0F7A45', accent: '#39FF9C' } },
  midnight: { name: 'Midnight', light: { field: '#1B2140', glow: '#3B2A7A', accent: '#4656D8' }, dark: { field: '#0C0F1E', cut: '#262E55', glow: '#3A2A8A', accent: '#93A1FF' } },
  sunset: { name: 'Sunset', light: { field: '#DD4318', glow: '#C21F6A' }, dark: { field: '#2A1009', cut: '#DD4318', glow: '#8A1A48', accent: '#FF8A63' } },
  mint: { name: 'Mint', light: { field: '#06836B', glow: '#0A6FA0' }, dark: { field: '#04211B', cut: '#06836B', glow: '#0A5A6E', accent: '#4FD8B6' } },
  grape: { name: 'Grape', light: { field: '#6A34E0', glow: '#2F5BEA' }, dark: { field: '#170D33', cut: '#6A34E0', glow: '#2A3A9E', accent: '#B39BFF' } },
  rose: { name: 'Rose', light: { field: '#CC2760', glow: '#8A2BD6' }, dark: { field: '#2A0A17', cut: '#CC2760', glow: '#5E1A7A', accent: '#FF89B0' } },
  graphite: { name: 'Graphite', light: { field: '#2F343C', glow: '#4A5260', accent: '#2F343C' }, dark: { field: '#111317', cut: '#2B2F36', glow: '#23272F', accent: '#C4CCD8' } },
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
    return { light: { field: c, glow: mix(c, '#ffffff', 0.25) }, dark: { field: mix(c, '#05060a', 0.82), cut: ensureContrast(c, '#ffffff', 3), glow: mix(c, '#05060a', 0.6) } };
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
  // Keep text on the glow as readable as on the field.
  const glow = ensureContrast(L.glow || mix(field, '#ffffff', 0.2), ink, 3, ink === '#ffffff' ? '#000000' : '#ffffff');
  const bg = dark ? mix(field, '#000000', 0.35) : mix(p.light.field, '#ffffff', 0.93);
  const text = dark ? '#eef2ff' : mix(p.light.field, '#060a18', 0.86);
  return {
    dark,
    field,
    fieldDeep: mix(field, '#000000', dark ? 0.3 : 0.2),
    fieldGlow: mix(field, '#ffffff', dark ? 0.08 : 0.18),
    glow,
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
    '--field': t.field, '--field-deep': t.fieldDeep, '--field-glow': t.fieldGlow, '--glow': t.glow, '--ink': t.ink,
    '--cut': t.cut, '--cut-ink': t.cutInk, '--accent': t.accent, '--cut-accent': t.dark ? t.cutInk : t.accent, '--bg': t.bg, '--card': t.card,
    '--text': t.text, '--muted': t.muted, '--line': t.line,
  };
  let out = `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')};color-scheme:${t.dark ? 'dark' : 'light'}}`;
  if (settings.motion === 'off') out += '*,*::before,*::after{animation:none!important;transition:none!important}';
  if (settings.motion === 'subtle') out += '*,*::before,*::after{animation-duration:.01s!important;transition-duration:.12s!important}';
  return out;
}

module.exports = { PRESETS, WALLPAPERS, tokens, css, mix, hexRe };
