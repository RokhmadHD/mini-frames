import { createCanvas, loadImage } from '@napi-rs/canvas';
import { Track } from './types.js';
import { ensureVideoFrames, videoFrameAt } from './media.js';
import { drawScene3d } from './three.js';

/**
 * Images are decoded once and reused for every frame (napi-rs loadImage is
 * async and expensive; re-decoding per frame is the main render slowdown).
 */
const imageCache = new Map();
/** Inline SVG markup is decoded through a Buffer; anything else is a path/URL. */
const isSvgMarkup = (src) => typeof src === 'string' && /^\s*</.test(src) && src.includes('<svg');

function loadImageCached(src) {
  let entry = imageCache.get(src);
  if (!entry) {
    const input = isSvgMarkup(src) ? Buffer.from(src) : src;
    entry = loadImage(input).catch((err) => {
      console.warn(`[mini-frames] image load failed: ${src} (${err.message})`);
      return null;
    });
    imageCache.set(src, entry);
  }
  return entry;
}
export function clearImageCache() { imageCache.clear(); }

/**
 * Film grain: four deterministic noise frames generated at the composition
 * size (a single drawImage per frame instead of tiling a small texture).
 */
const grainTiles = new Map();
function grainTile(width, height, index = 0) {
  const i = ((index % 4) + 4) % 4;
  const key = `${width}x${height}:${i}`;
  if (grainTiles.has(key)) return grainTiles.get(key);
  const c = createCanvas(width, height);
  const g = c.getContext('2d');
  const img = g.createImageData(width, height);
  let s = (i + 1) * 0x9e3779b9;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let p = 0; p < img.data.length; p += 4) {
    const v = 128 + Math.round((rnd() - 0.5) * 255);
    img.data[p] = v;
    img.data[p + 1] = v;
    img.data[p + 2] = v;
    img.data[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainTiles.set(key, c);
  return c;
}

/** Collect non-finite numbers anywhere in a style value (guarded depth). */
function findNonFinite(value, path = '', out = [], depth = 0) {
  if (out.length >= 8 || depth > 6) return out;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) out.push(path || 'value');
    return out;
  }
  if (Array.isArray(value)) {
    if (value.length <= 64) value.forEach((v, i) => findNonFinite(v, `${path}[${i}]`, out, depth + 1));
    return out;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) findNonFinite(v, path ? `${path}.${k}` : k, out, depth + 1);
  }
  return out;
}

/** Rounded-rect path helper shared by rect/image drawing. */
function roundedPath(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  if (r > 0) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** Resolve an effect/fill param that may be a keyframe list. */
function resolveParam(p, t) {
  if (Array.isArray(p) && p.length && p[0] && typeof p[0] === 'object' && 'time' in p[0]) {
    return new Track('v', p).getValue(t);
  }
  return p;
}

function colorToString(c) {
  if (!c) return 'transparent';
  if (typeof c === 'string') return c;
  if (c.kind) return '#000'; // gradients handled by paint
  const a = c.a !== undefined ? c.a : 1;
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

/** Build a canvas paint (string or gradient) from a fill descriptor. */
function makePaint(ctx, fill, bounds = { x: 0, y: 0, w: 100, h: 100 }) {
  if (!fill) return null;
  if (typeof fill === 'string') return fill;
  if (fill.kind === 'linear') {
    const { stops = [], angle = 0 } = fill;
    const rad = (angle * Math.PI) / 180;
    const { x = 0, y = 0, w = 100, h = 100 } = bounds;
    const cx = x + w / 2, cy = y + h / 2;
    const len = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
    const dx = (Math.cos(rad) * len) / 2, dy = (Math.sin(rad) * len) / 2;
    const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    stops.forEach(([o, col]) => g.addColorStop(o, colorToString(col)));
    return g;
  }
  if (fill.kind === 'radial') {
    const { stops = [], cx = 0.5, cy = 0.5, r0 = 0, r1 = 0.5 } = fill;
    const { w = 100, h = 100 } = bounds;
    const bx = bounds.x ?? 0, by = bounds.y ?? 0;
    // Centre inside the shape's own box, not the canvas origin.
    const gx = bx + cx * w, gy = by + cy * h;
    const g = ctx.createRadialGradient(gx, gy, r0 * Math.min(w, h), gx, gy, r1 * Math.min(w, h));
    stops.forEach(([o, col]) => g.addColorStop(o, colorToString(col)));
    return g;
  }
  return colorToString(fill);
}

/** Apply a shadow descriptor to ctx. */
function applyShadow(ctx, shadow) {
  if (!shadow) return;
  ctx.shadowColor = colorToString(shadow.color ?? '#00000088');
  ctx.shadowBlur = shadow.blur ?? 0;
  ctx.shadowOffsetX = shadow.x ?? 0;
  ctx.shadowOffsetY = shadow.y ?? 0;
}
function clearShadow(ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

/** Apply stroke dash descriptor. */
function applyDash(ctx, dash) {
  if (!dash) return;
  if (Array.isArray(dash)) ctx.setLineDash(dash);
  else if (dash.pattern) {
    ctx.setLineDash(dash.pattern);
    ctx.lineDashOffset = dash.offset ?? 0;
  }
}

/** Build ctx.filter string from effect list (only filter-native effects). */
function applyFilter(ctx, effects, t) {
  const parts = [];
  for (const e of effects || []) {
    const p = e.params || {};
    for (const [k, track] of Object.entries(p)) {
      const v = resolveParam(track, t);
      switch (e.type) {
        case 'blur': if (k === 'radius') parts.push(`blur(${v}px)`); break;
        case 'brightness': if (k === 'amount' || k === 'value') parts.push(`brightness(${v})`); break;
        case 'contrast': if (k === 'amount' || k === 'value') parts.push(`contrast(${v})`); break;
        case 'saturate': if (k === 'amount' || k === 'value') parts.push(`saturate(${v})`); break;
        case 'grayscale': if (k === 'amount' || k === 'value') parts.push(`grayscale(${v})`); break;
        case 'sepia': if (k === 'amount' || k === 'value') parts.push(`sepia(${v})`); break;
        case 'hueRotate': if (k === 'deg' || k === 'value') parts.push(`hue-rotate(${v}deg)`); break;
      }
    }
  }
  if (!parts.length) return;
  try { ctx.filter = parts.join(' '); } catch { /* filter unsupported, ignore */ }
}

/** Draw primitives to canvas context */
export class Primitives {
  static drawRect(ctx, style, bounds) {
    const { x = 0, y = 0, w = 100, h = 100, fill, stroke, strokeWidth = 1, radius = 0, shadow } = style;
    const b = { x, y, w, h };
    ctx.beginPath();
    if (radius > 0) {
      const r = Math.min(radius, w / 2, h / 2);
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.rect(x, y, w, h);
    }
    if (fill) {
      applyShadow(ctx, shadow);
      ctx.fillStyle = makePaint(ctx, fill, b);
      ctx.fill();
      clearShadow(ctx);
    }
    if (stroke) {
      applyShadow(ctx, shadow);
      ctx.strokeStyle = makePaint(ctx, stroke, b);
      ctx.lineWidth = strokeWidth;
      applyDash(ctx, style.dash);
      ctx.stroke();
      ctx.setLineDash([]);
      clearShadow(ctx);
    }
  }

  static drawCircle(ctx, style, bounds) {
    const { x = 0, y = 0, r = 50, fill, stroke, strokeWidth = 1, shadow } = style;
    const b = { x: x - r, y: y - r, w: r * 2, h: r * 2 };
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      applyShadow(ctx, shadow);
      ctx.fillStyle = makePaint(ctx, fill, b);
      ctx.fill();
      clearShadow(ctx);
    }
    if (stroke) {
      ctx.strokeStyle = makePaint(ctx, stroke, b);
      ctx.lineWidth = strokeWidth;
      applyDash(ctx, style.dash);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  static drawEllipse(ctx, style, bounds) {
    const { x = 0, y = 0, rx = 50, ry = 30, rotation = 0, fill, stroke, strokeWidth = 1 } = style;
    const b = { x: x - rx, y: y - ry, w: rx * 2, h: ry * 2 };
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = makePaint(ctx, fill, b);
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = makePaint(ctx, stroke, b);
      ctx.lineWidth = strokeWidth;
      applyDash(ctx, style.dash);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  static drawText(ctx, style, bounds) {
    const {
      x = 0, y = 0, text = '', font = '24px sans-serif',
      fill, stroke, strokeWidth = 1,
      align = 'left', baseline = 'alphabetic',
      maxWidth, lineHeight = 1.2, shadow
    } = style;

    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;

    const lines = maxWidth ? this.wrapText(ctx, text, maxWidth) : [text];
    // font shorthand starts with weight/size; take the first "<n>px" token.
    const fontSize = parseFloat((/(\d+(?:\.\d+)?)px/.exec(font) || [0, 24])[1]) || 24;
    const lh = fontSize * lineHeight;
    // keep multi-line blocks vertically centered on y when baseline is middle/center
    const blockOffset = (baseline === 'middle' || baseline === 'center')
      ? -((lines.length - 1) * lh) / 2 : 0;
    const b = bounds || { x: 0, y: 0, w: 400, h: 200 };

    lines.forEach((line, i) => {
      const ly = y + blockOffset + i * lh;
      // only pass maxWidth when the line still overflows, otherwise the glyphs get condensed
      const lw = ctx.measureText(line).width;
      const fit = maxWidth && lw > maxWidth ? maxWidth : undefined;
      if (fill) {
        applyShadow(ctx, shadow);
        ctx.fillStyle = makePaint(ctx, fill, b);
        ctx.fillText(line, x, ly, fit);
        clearShadow(ctx);
      }
      if (stroke) {
        ctx.strokeStyle = makePaint(ctx, stroke, b);
        ctx.lineWidth = strokeWidth;
        applyDash(ctx, style.dash);
        ctx.strokeText(line, x, ly, fit);
        ctx.setLineDash([]);
      }
    });
  }

  static wrapText(ctx, text, maxWidth) {
    const lines = [];
    for (const paragraph of String(text).split('\n')) {
      const words = paragraph.split(' ');
      let current = '';
      for (const word of words) {
        const test = current + (current ? ' ' : '') + word;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      }
      lines.push(current);
    }
    return lines.length ? lines : [''];
  }

  static async drawImage(ctx, style) {
    const {
      x = 0, y = 0, w, h, src, opacity = 1,
      radius = 0, objectFit = 'fill',
    } = style;
    if (!src) return;
    const img = typeof src === 'string' ? await loadImageCached(src) : src;
    if (!img) return;

    const nw = img.width ?? img.naturalWidth ?? 0;
    const nh = img.height ?? img.naturalHeight ?? 0;
    if (!nw || !nh) return;

    // Destination box: explicit w/h, otherwise natural size.
    const boxW = w ?? nw;
    const boxH = h ?? nh;
    let dw = boxW, dh = boxH, dx = x, dy = y;

    if (objectFit === 'cover' || objectFit === 'contain') {
      const k = objectFit === 'cover'
        ? Math.max(boxW / nw, boxH / nh)
        : Math.min(boxW / nw, boxH / nh);
      dw = nw * k;
      dh = nh * k;
      dx = x + (boxW - dw) / 2;
      dy = y + (boxH - dh) / 2;
    }

    ctx.save();
    // Clip to the destination box when fitting or rounding is requested.
    if (radius > 0 || objectFit === 'cover') {
      roundedPath(ctx, x, y, boxW, boxH, radius);
      ctx.clip();
    }
    ctx.globalAlpha *= opacity;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  /**
   * Video frame: extracted JPEGs indexed by clip-local seconds. The clip only
   * decodes on the first frame, and the frame sequence is cached on disk.
   */
  static async drawVideo(ctx, style, layer, t) {
    const v = layer && layer.video;
    if (!v) return;
    const dur = layer._compDuration || 1;
    const winStart = layer.start != null ? layer.start : (layer.startT ?? 0) * dur;
    const local = Math.max(0, t * dur - winStart);
    const seq = await ensureVideoFrames({ src: v.src, fps: v.fps, width: v.scale, trim: v.trim });
    const frame = videoFrameAt(seq, local * (v.speed ?? 1));
    if (!frame) return;
    await Primitives.drawImage(ctx, { ...style, src: frame });
  }

  /** Whole-frame post effects (vignette, grain) applied once per frame. */
  static frameEffects(ctx, comp, t) {
    const w = comp.width, h = comp.height;
    const frame = Math.round(t * comp.duration * comp.fps);
    for (const e of comp.effects || []) {
      this.postEffect(ctx, e, w, h, t, frame);
    }
  }

  /** Shared implementation for layer-level and composition-level effects. */
  static postEffect(ctx, e, width, height, t, frame = 0) {
    if (e.type === 'vignette') {
      const strength = resolveParam(e.params?.strength ?? 0.6, t);
      if (!Number.isFinite(strength)) return;
      const g = ctx.createRadialGradient(
        width / 2, height / 2, Math.min(width, height) * 0.3,
        width / 2, height / 2, Math.max(width, height) * 0.75
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${strength})`);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return;
    }
    if (e.type === 'grain') {
      const amount = resolveParam(e.params?.amount ?? 0.08, t);
      if (!Number.isFinite(amount)) return;
      const tile = grainTile(width, height, frame);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, amount));
      ctx.globalCompositeOperation = 'overlay';
      ctx.drawImage(tile, 0, 0);
      ctx.restore();
    }
  }

  static drawPath(ctx, style, bounds) {
    const { path, fill, stroke, strokeWidth = 1, x = 0, y = 0 } = style;
    if (!path) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (const cmd of path) {
      const [type, ...args] = cmd;
      switch (type) {
        case 'M': ctx.moveTo(...args); break;
        case 'L': ctx.lineTo(...args); break;
        case 'C': ctx.bezierCurveTo(...args); break;
        case 'Q': ctx.quadraticCurveTo(...args); break;
        case 'Z': ctx.closePath(); break;
      }
    }
    if (fill) {
      ctx.fillStyle = makePaint(ctx, fill, bounds || { x: 0, y: 0, w: 500, h: 500 });
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = makePaint(ctx, stroke, bounds || { x: 0, y: 0, w: 500, h: 500 });
      ctx.lineWidth = strokeWidth;
      applyDash(ctx, style.dash);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

/** Layer renderer - draws a layer based on its style */
export class LayerRenderer {
  static async render(ctx, layer, style, width, height, t = 0) {
    // Skia aborts the whole process on NaN/Infinity, so validate first.
    if (!this.sanitize(layer, style)) return;
    if (layer.children) {
      await this.renderGroup(ctx, layer, style, width, height, t);
      return;
    }
    if (layer.mask) {
      await this.renderMasked(ctx, layer, style, width, height, t);
      return;
    }
    await this.draw(ctx, layer, style, width, height, t);
    this.postEffects(ctx, layer, width, height, t);
  }

  /**
   * Group: apply its own transform (anchor = x/y) + opacity, then render
   * children. Children are evaluated at the group's local time so a scene can
   * animate in normalized 0-1 space inside its window.
   */
  static async renderGroup(ctx, layer, style, width, height, t) {
    const effAlpha = layer.opacity * (style.opacity ?? 1);
    if (effAlpha <= 0.001) return;

    const sx = style.scaleX ?? style.scale ?? 1;
    const sy = style.scaleY ?? style.scale ?? 1;
    const rot = style.rotation ?? 0;
    const ox = style.x ?? 0;
    const oy = style.y ?? 0;
    const childT = layer.localTime(t);

    ctx.save();
    ctx.globalAlpha *= effAlpha;
    ctx.globalCompositeOperation = layer.blendMode;
    if (rot || sx !== 1 || sy !== 1) {
      ctx.translate(ox, oy);
      if (rot) ctx.rotate(rot);
      ctx.scale(sx, sy);
      ctx.translate(-ox, -oy);
    }
    applyFilter(ctx, layer.effects, t);

    for (const child of layer.children) {
      if (!child.visible) continue;
      const cStyle = child.getStyle(childT);
      if (!cStyle) continue;
      await this.render(ctx, child, cStyle, width, height, childT);
    }
    ctx.restore();
    this.postEffects(ctx, layer, width, height, t);
  }

  static async draw(ctx, layer, style, width, height, t) {
    const effAlpha = layer.opacity * (style.opacity ?? 1);
    // napi-rs draws shadows even at globalAlpha=0; skip fully transparent layers.
    if (effAlpha <= 0.001) return;
    ctx.save();
    ctx.globalAlpha *= effAlpha;
    ctx.globalCompositeOperation = layer.blendMode;

    // Scale/rotation pivot around the element's own anchor; primitives own absolute x/y.
    const sx = style.scaleX ?? style.scale ?? 1;
    const sy = style.scaleY ?? style.scale ?? 1;
    const rot = style.rotation ?? 0;
    const type = style.type || 'rect';
    const origin = layer.transformOrigin || { x: 0.5, y: 0.5 };
    let px, py;
    if (type === 'rect' || type === 'image' || type === 'svg') {
      px = (style.x ?? 0) + (style.w ?? width) * origin.x;
      py = (style.y ?? 0) + (style.h ?? height) * origin.y;
    } else {
      px = style.x ?? width / 2;
      py = style.y ?? height / 2;
    }
    if (rot || sx !== 1 || sy !== 1) {
      ctx.translate(px, py);
      if (rot) ctx.rotate(rot);
      ctx.scale(sx, sy);
      ctx.translate(-px, -py);
    }

    applyFilter(ctx, layer.effects, t);

    const bounds = { x: 0, y: 0, w: width, h: height };
    switch (type) {
      case 'rect': Primitives.drawRect(ctx, style, bounds); break;
      case 'circle': Primitives.drawCircle(ctx, style, bounds); break;
      case 'ellipse': Primitives.drawEllipse(ctx, style, bounds); break;
      case 'text': Primitives.drawText(ctx, style, bounds); break;
      case 'image':
      case 'svg': await Primitives.drawImage(ctx, style); break;
      case 'video': await Primitives.drawVideo(ctx, style, layer, t); break;
      case 'path': Primitives.drawPath(ctx, style, bounds); break;
      case 'three': drawScene3d(ctx, style, width, height); break;
    }
    ctx.restore();
  }

  /**
   * Reject layers whose computed style contains NaN/Infinity (usually a broken
   * expression) instead of letting Skia crash the render.
   */
  static sanitize(layer, style) {
    const bad = findNonFinite(style);
    if (!bad.length) return true;
    const name = layer?.name || 'layer';
    if (!this._warned) this._warned = new Set();
    const key = `${name}:${bad.join(',')}`;
    if (!this._warned.has(key)) {
      this._warned.add(key);
      console.warn(`[mini-frames] layer "${name}" has non-finite ${bad.join(', ')} — skipped. Tip: noise(seed) returns a function of t; use rand(seed) for a number.`);
    }
    return false;
  }

  static async renderMasked(ctx, layer, style, width, height, t) {
    if (layer.opacity * (style.opacity ?? 1) <= 0.001) return;
    const c = createCanvas(width, height);
    const cx = c.getContext('2d');
    await this.draw(cx, layer, style, width, height, t);

    const mc = createCanvas(width, height);
    const mx = mc.getContext('2d');
    const mStyle = layer.mask.layer.getStyle(t);
    // Mask layer outside its own time window → nothing is visible.
    if (!mStyle || !this.sanitize(layer.mask.layer, mStyle)) return;
    // An alpha matte needs an opaque shape; default to white when none is set.
    if (!mStyle.fill && !mStyle.stroke) mStyle.fill = '#ffffff';
    await this.draw(mx, layer.mask.layer, mStyle, width, height, t);

    cx.globalCompositeOperation = layer.mask.mode === 'clip' ? 'destination-in' : 'destination-in';
    cx.drawImage(mc, 0, 0);

    ctx.save();
    ctx.globalAlpha *= layer.opacity * (style.opacity ?? 1);
    ctx.drawImage(c, 0, 0);
    ctx.restore();
    this.postEffects(ctx, layer, width, height, t);
  }

  /** Simple post effects that draw over the whole frame. */
  static postEffects(ctx, layer, width, height, t) {
    for (const e of layer.effects || []) {
      if (e.type === 'vignette' || e.type === 'grain') Primitives.postEffect(ctx, e, width, height, t);
    }
  }
}

/** Factory for creating common layer types */
export const LayerFactory = {
  rect(name, options = {}) { return { type: 'rect', ...options }; },
  circle(name, options = {}) { return { type: 'circle', ...options }; },
  text(name, options = {}) { return { type: 'text', ...options }; },
  image(name, options = {}) { return { type: 'image', ...options }; },
  path(name, options = {}) { return { type: 'path', ...options }; }
};