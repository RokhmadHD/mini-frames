import { GlobalFonts } from '@napi-rs/canvas';

/**
 * napi-rs does not resolve generic CSS families ("system-ui", "sans-serif").
 * Without an alias, text falls back to a slab/mono default face.
 * Here we map generic + common web names onto fonts that are actually installed.
 */

const SANS = [
  'Inter', 'Lato', 'Liberation Sans', 'Nimbus Sans',
  'DejaVu Sans', 'Noto Sans', 'FreeSans', 'Carlito',
];
const MONO = [
  'JetBrains Mono', 'Fira Code', 'Source Code Pro', 'DejaVu Sans Mono',
  'Liberation Mono', 'Nimbus Mono PS', 'FreeMono',
];
const SERIF = [
  'Source Serif 4', 'Liberation Serif', 'Nimbus Roman',
  'DejaVu Serif', 'Noto Serif', 'FreeSerif',
];

const ALIASES = [
  [SANS, ['system-ui', 'ui-sans-serif', 'sans-serif', '-apple-system', 'BlinkMacSystemFont',
    'Helvetica', 'Helvetica Neue', 'Arial', 'Segoe UI', 'Roboto']],
  [MONO, ['ui-monospace', 'monospace', 'Menlo', 'Consolas', 'SFMono-Regular', 'Courier New']],
  [SERIF, ['serif', 'Georgia', 'Times New Roman', 'ui-serif']],
];

let installed = false;

/** Pick the first candidate family that exists, then alias the generic names onto it. */
export function installFontAliases() {
  if (installed) return;
  installed = true;
  const have = new Set(GlobalFonts.families.map((f) => f.family));
  const pick = (cands) => cands.find((c) => have.has(c));
  for (const [cands, aliases] of ALIASES) {
    const target = pick(cands);
    if (!target) continue;
    for (const alias of aliases) {
      if (have.has(alias)) continue; // never shadow a real family
      try { GlobalFonts.setAlias(target, alias); } catch { /* ignore */ }
    }
  }
}

installFontAliases();
