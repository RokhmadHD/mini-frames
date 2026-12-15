import { Keyframe, Group, Layer, kf, videoLayer } from './types.js';
import { Primitives } from './primitives.js';
import { createCanvas } from '@napi-rs/canvas';
import './fonts.js';

/** Deterministic hashed noise in [-1, 1] */
function hash(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/**
 * Deterministic scalar in [0, 1) for a seed. Use this when you want a *number*:
 * `const x = 100 + rand(7) * 800;`. (noise() returns a function of t instead.)
 */
export function rand(seed = 0) {
  return (hash(seed) + 1) / 2;
}

/** Smooth seeded noise sampled at integer steps, lerped between: noise(seed)(t) */
export function noise(seed = 0) {
  const fn = (t) => {
    const i = Math.floor(t);
    const f = t - i;
    const s = f * f * (3 - 2 * f); // smoothstep
    const a = hash(i + seed * 13.37);
    const b = hash(i + 1 + seed * 13.37);
    return a + (b - a) * s;
  };
  // Using noise(seed) directly as a number is a common mistake; make it coerce
  // to a deterministic scalar instead of producing NaN.
  fn.valueOf = () => rand(seed);
  fn[Symbol.toPrimitive] = () => fn.valueOf();
  return fn;
}

/** Procedural expression track value: expr(t => ...) */
export function expr(fn) {
  return fn;
}

/** Smooth random wiggle around 0. wiggle(freq, amp, {seed}) -> (t) => value */
export function wiggle(freq = 1, amp = 10, options = {}) {
  const no = noise(options.seed ?? 0);
  return (t) => no(t * freq) * amp;
}

/** Linear counter from -> to over t (0-1), with optional rounding */
export function counter(from = 0, to = 1, options = {}) {
  const { round = null, prefix = '', suffix = '' } = options;
  return (t) => {
    let v = from + (to - from) * t;
    // `round` is the step size (1 = integers, 5 = multiples of 5); 0 also means
    // integers, which used to divide by zero and render NaN.
    const step = round === 0 ? 1 : round;
    if (step) v = Math.round(v / step) * step;
    return prefix || suffix ? `${prefix}${v}${suffix}` : v;
  };
}

/** Ping-pong / loop remap of t into 0-1 */
export function loop(mode = 'pingpong') {
  return (t) => {
    const tt = ((t % 1) + 1) % 1;
    if (mode === 'pingpong') return tt < 0.5 ? tt * 2 : (1 - tt) * 2;
    return tt;
  };
}

/** ease t helper reused in expressions */
export const mix = (a, b, t) => a + (b - a) * t;

/**
 * Apply the same keyframe track to many layers with a time offset.
 * stagger(layers, 'opacity', [kf(0,0), kf(0.3,1)], { each: 0.08, from: 'start' })
 * `each` is in normalized timeline units (0-1 across the composition).
 */
export function stagger(layers, property, keyframes, options = {}) {
  const { each = 0.08, from = 'start', seed = 0 } = options;
  const order = [...layers];
  if (from === 'center') {
    const mid = (order.length - 1) / 2;
    order.sort((a, b) => Math.abs(order.indexOf(a) - mid) - Math.abs(order.indexOf(b) - mid));
  } else if (from === 'end') {
    order.reverse();
  } else if (from === 'random') {
    // deterministic shuffle — same composition always renders identical frames
    shuffleSeeded(order, seed);
  }
  const rank = new Map();
  order.forEach((layer, i) => rank.set(layer, i));
  const clobbers = layers.some((l) => l.tracks.some((t) => t.property === property));
  if (clobbers && !staggerWarned.has(property)) {
    staggerWarned.add(property);
    console.warn(`[mini-frames] stagger() replaces existing "${property}" tracks (e.g. splitText line placement). Use riseIn() for offset animations instead.`);
  }
  layers.forEach((layer, i) => {
    const offset = rank.get(layer) * each;
    const shifted = keyframes.map(k => new Keyframe(
      k.time + offset, k.value, k.easing
    ));
    layer.addTrack(property, shifted);
  });
  return layers;
}

const staggerWarned = new Set();

/**
 * Offset-in animation that preserves each layer's existing position — the safe
 * companion to splitText(), where y already encodes the line/word placement.
 *
 * riseIn(parts, { distance: 80, each: 0.04 });        // slide up into place
 */
export function riseIn(layers, options = {}) {
  const { distance = 80, each = 0.04, duration = 0.25, from = 'start', easing = 'easeOutBack', seed = 0 } = options;
  const order = [...layers];
  if (from === 'center') {
    const mid = (order.length - 1) / 2;
    order.sort((a, b) => Math.abs(order.indexOf(a) - mid) - Math.abs(order.indexOf(b) - mid));
  } else if (from === 'end') {
    order.reverse();
  } else if (from === 'random') {
    shuffleSeeded(order, seed);
  }
  const rank = new Map();
  order.forEach((l, i) => rank.set(l, i));

  for (const layer of layers) {
    const baseTrack = [...layer.tracks].reverse().find((t) => t.property === 'y');
    const base = baseTrack?.keyframes?.[0]?.value ?? 0;
    const delay = rank.get(layer) * each;
    const end = Math.min(1, delay + duration);
    // Replace any y track so the computed value is unambiguous.
    layer.tracks = layer.tracks.filter((t) => t.property !== 'y');
    layer.addTrack('y', [
      kf(0, base + distance),
      kf(delay, base + distance),
      kf(end, base, easing),
    ]);
  }
  return layers;
}

let _measureCtx = null;
function measureCtx() {
  if (!_measureCtx) _measureCtx = createCanvas(8, 8).getContext('2d');
  return _measureCtx;
}

/** Parse a CSS font shorthand into its size (px) and the rest. */
function parseFont(font) {
  const m = /(\d+(?:\.\d+)?)px\s*(.*)$/.exec(font);
  if (!m) return { size: 24, prefix: '', family: 'system-ui, sans-serif' };
  return { size: Number(m[1]), prefix: font.slice(0, m.index).trim(), family: m[2] };
}

/**
 * Measure text with the engine's wrapping rules (same as the renderer).
 * measureText('judul panjang', '900 110px system-ui', { maxWidth: 900 })
 * → { width, height, lines, lineHeight, size }
 */
export function measureText(str, font = '400 48px system-ui, sans-serif', options = {}) {
  const { maxWidth, lineHeight = 1.2 } = options;
  const ctx = measureCtx();
  ctx.font = font;
  const { size } = parseFont(font);
  const lines = maxWidth
    ? Primitives.wrapText(ctx, String(str), maxWidth)
    : String(str).split('\n');
  const width = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
  const lh = size * lineHeight;
  return { width, height: lines.length * lh, lines, lineHeight: lh, size };
}

/**
 * Shrink a font until the text fits the given box, keeping weight + family.
 * Long headlines then never overflow a vertical frame.
 *
 * const font = fitText('CARA BIKIN VIDEO DENGAN KODE', {
 *   font: '900 120px system-ui, sans-serif', maxWidth: 880, maxHeight: 400,
 * });
 */
export function fitText(str, options = {}) {
  const {
    font = '900 96px system-ui, sans-serif',
    maxWidth = 900,
    maxHeight = Infinity,
    min = 12,
    lineHeight = 1.2,
    step = 2,
    wrap = true, // false = keep one line and shrink until it fits maxWidth
  } = options;

  const { size, prefix, family } = parseFont(font);
  const make = (px) => `${prefix ? `${prefix} ` : ''}${px}px ${family}`;
  let px = size;

  // `wrap: true` keeps the layer's maxWidth wrapping (pass the same maxWidth to
  // the layer); `wrap: false` forces a single line that fits the box.
  while (px > min) {
    const m = measureText(str, make(px), wrap ? { maxWidth, lineHeight } : { lineHeight });
    const fitsWidth = wrap || m.width <= maxWidth;
    if (fitsWidth && m.height <= maxHeight) break;
    px -= step;
  }
  return make(Math.max(min, px));
}

/**
 * Video layer (not added to the composition). Frames are extracted once with
 * ffmpeg and cached, so the clip can be reused in several layers for free.
 *
 * const clip = video('assets/broll.mp4', { x: 0, y: 0, w: W, h: H, start: 2, end: 5 });
 * comp.addLayer(clip);
 */
/** Video layer shorthand (see videoLayer): `video('clip.mp4', { w, h, start, end })`. */
export const video = videoLayer;

/**
 * SVG layer from a file path or inline markup string. Rendered through the same
 * image pipeline (objectFit, radius, caching), so it can be scaled/rotated and
 * animated like any other layer.
 *
 *   comp.addLayer(svg('<svg …><circle …/></svg>', { x: 540, y: 900, w: 200, h: 200 }));
 *   comp.addLayer(svg('assets/logo.svg', { x: 100, y: 100, w: 120, h: 120, opacity: 0.9 }));
 */
export function svg(source, options = {}) {
  const {
    x = 0, y = 0, w, h,
    opacity = 1,
    radius = 0,
    objectFit = 'fill',
    depth,
    name = 'svg',
  } = options;
  const layer = new Layer(name);
  layer.addTrack('type', [kf(0, 'svg')]);
  layer.addTrack('src', [kf(0, source)]);
  layer.addTrack('x', [kf(0, x)]);
  layer.addTrack('y', [kf(0, y)]);
  if (w !== undefined) layer.addTrack('w', [kf(0, w)]);
  if (h !== undefined) layer.addTrack('h', [kf(0, h)]);
  if (opacity !== 1) layer.addTrack('opacity', [kf(0, opacity)]);
  if (radius) layer.addTrack('radius', [kf(0, radius)]);
  if (objectFit !== 'fill') layer.addTrack('objectFit', [kf(0, objectFit)]);
  if (depth !== undefined) layer.depth = depth;
  return layer;
}

/**
 * Split a line of text into one layer per word (or character), laid out as if
 * it were a single string. Returns the layers (not added to the comp) so you
 * can stagger them:
 *
 * const parts = splitText('TERIMA KASIH', {
 *   font: '900 110px system-ui, sans-serif', x: CX, y: CY, gap: 26,
 * });
 * stagger(parts, 'opacity', [kf(0, 0), kf(0.3, 1, 'easeOutExpo')], { each: 0.04 });
 */
export function splitText(str, options = {}) {
  const {
    by = 'word',
    font = '900 96px system-ui, sans-serif',
    x = 0,
    y = 0,
    fill = { r: 240, g: 244, b: 255 },
    gap,
    align = 'center',
    lineHeight = 1.2,
    depth = 0.8,
    prefix = 'part',
    uppercase = false,
    baseline = 'middle',
  } = options;

  const text = uppercase ? String(str).toUpperCase() : String(str);
  const ctx = measureCtx();
  ctx.font = font;
  const size = parseFloat((/(\d+(?:\.\d+)?)px/.exec(font) || [0, 24])[1]) || 24;
  const lineH = size * lineHeight;
  const spaceW = ctx.measureText(' ').width;
  const gapW = gap != null ? gap : (by === 'word' ? spaceW : 0);

  const rawLines = text.split('\n');
  const blockH = rawLines.length * lineH;
  const layers = [];
  let index = 0;

  rawLines.forEach((line, li) => {
    const tokens = by === 'char'
      ? [...line]
      : line.split(/\s+/).filter(Boolean);
    const widths = tokens.map((tok) => (tok === ' ' ? spaceW : ctx.measureText(tok).width));
    const total = widths.reduce((a, b) => a + b, 0) + gapW * Math.max(0, tokens.length - 1);
    let cursor = align === 'center' ? x - total / 2
      : align === 'right' ? x - total
        : x;
    const lineY = y - (blockH - lineH) / 2 + li * lineH;

    tokens.forEach((tok, i) => {
      const w = widths[i];
      if (tok.trim() !== '') {
        const l = new Layer(`${prefix}-${index++}`, [], { depth });
        l.addTrack('type', [kf(0, 'text')]);
        l.addTrack('text', [kf(0, tok)]);
        l.addTrack('font', [kf(0, font)]);
        l.addTrack('fill', [kf(0, fill)]);
        l.addTrack('align', [kf(0, 'center')]);
        l.addTrack('baseline', [kf(0, baseline)]);
        l.addTrack('x', [kf(0, cursor + w / 2)]);
        l.addTrack('y', [kf(0, lineY)]);
        layers.push(l);
      }
      cursor += w + gapW;
    });
  });

  return layers;
}

/** Deterministic in-place Fisher-Yates shuffle. */function shuffleSeeded(arr, seed = 0) {
  let a = (seed >>> 0) + 0x9e3779b9;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Group layers: one shared transform (anchor = x/y), opacity, blend and effects.
 * group('card', [box, label], { x: 540, y: 900, rotation: 0.1 })
 */
export function group(name, children = [], options = {}) {
  return new Group(name, children, options);
}

/**
 * Scene = group with a time window in seconds. Children animate in local 0-1
 * space, so scene tracks can be authored without knowing the total duration.
 * scene('intro', [title, sub], { start: 0, end: 4 })
 */
export function scene(name, children = [], options = {}) {
  const { start, end, local = true, ...rest } = options;
  return new Group(name, children, {
    ...rest,
    start,
    end,
    timeMode: local ? 'local' : (rest.timeMode ?? 'global'),
  });
}

/** Apply a camera transform to a ctx; depth scales pan/zoom/rotation. */
export function applyCamera(ctx, cam, width, height, depth = 1) {
  if (!cam) return;
  if (depth === 0) return;
  const zoom = 1 + ((cam.zoom ?? 1) - 1) * depth;
  const px = (cam.x ?? 0) * depth;
  const py = (cam.y ?? 0) * depth;
  const rot = (cam.rotation ?? 0) * depth;
  ctx.translate(width / 2, height / 2);
  if (rot) ctx.rotate(rot);
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2 - px, -height / 2 - py);
}

/** Gradient descriptors (serializable, interpolatable-safe) */
export const linearGradient = (stops, angle = 0) => ({ kind: 'linear', stops, angle });
export const radialGradient = (stops, options = {}) => ({ kind: 'radial', stops, ...options });