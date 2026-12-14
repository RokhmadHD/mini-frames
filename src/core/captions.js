import { promises as fs } from 'fs';
import { createCanvas } from '@napi-rs/canvas';
import { Primitives } from './primitives.js';
import './fonts.js';

/**
 * Captions: parse SRT / WebVTT and burn the active cue into the frame.
 * comp.addCaptions('subs.srt', { font, fill, background, bottom, maxWidth })
 */

/** Parse SRT or VTT into [{ start, end, text }] with seconds as numbers. */
export function parseCaptions(raw) {
  const text = String(raw).replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const blocks = text.split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    if (!lines.length) continue;
    // Optional numeric index, then "00:00:01,000 --> 00:00:03,500"
    let timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) continue;
    const m = lines[timingIdx].match(
      /(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})/
    );
    if (!m) continue;
    const toSec = (h, mm, ss, ms) =>
      Number(h) * 3600 + Number(mm) * 60 + Number(ss) + Number(ms.padEnd(3, '0')) / 1000;
    const start = toSec(m[1], m[2], m[3], m[4]);
    const end = toSec(m[5], m[6], m[7], m[8]);
    const body = lines.slice(timingIdx + 1).join('\n')
      .replace(/<[^>]+>/g, '')     // strip <i>, <b>, <c.yellow>, timestamps
      .replace(/\{\\[^}]*\}/g, '') // strip ASS overrides
      .trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** Read + parse the caption file once per composition. */
export async function ensureCaptions(comp) {
  const c = comp.captions;
  if (!c) return null;
  if (!c.cues) {
    const raw = await fs.readFile(c.src, 'utf8');
    c.cues = parseCaptions(raw);
  }
  return c;
}

/** Active cue at a time in seconds. */
export function activeCue(cues, seconds) {
  if (!cues) return null;
  for (const cue of cues) {
    if (seconds >= cue.start && seconds < cue.end) return cue;
  }
  return null;
}

const measureCanvas = createCanvas(8, 8);

/** Draw one cue centered near the bottom of the frame. */
export function drawCaption(ctx, cue, comp, opts = {}) {
  const {
    font = '600 46px system-ui, sans-serif',
    fill = '#ffffff',
    stroke = null,
    strokeWidth = 0,
    background = 'rgba(0,0,0,0.55)',
    radius = 16,
    padding = 22,
    bottom = 120,
    maxWidth = comp.width * 0.82,
    lineHeight = 1.25,
    align = 'center',
    uppercase = false,
    shadow = null,
  } = opts;

  const text = uppercase ? cue.text.toUpperCase() : cue.text;
  const mctx = measureCanvas.getContext('2d');
  mctx.font = font;
  const lines = Primitives.wrapText(mctx, text, maxWidth);
  const size = parseFloat((/(\d+(?:\.\d+)?)px/.exec(font) || [0, 24])[1]) || 24;
  const lh = size * lineHeight;

  const widest = Math.max(...lines.map((l) => mctx.measureText(l).width), 0);
  const blockW = widest + padding * 2;
  const blockH = lines.length * lh + padding * 2;
  const cx = comp.width / 2;
  const cy = comp.height - bottom - blockH / 2;

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  if (background) {
    ctx.fillStyle = background;
    ctx.beginPath();
    if (radius > 0) ctx.roundRect(cx - blockW / 2, cy - blockH / 2, blockW, blockH, radius);
    else ctx.rect(cx - blockW / 2, cy - blockH / 2, blockW, blockH);
    ctx.fill();
  }

  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const tx = align === 'center' ? cx : align === 'right' ? cx + blockW / 2 - padding : cx - blockW / 2 + padding;

  if (shadow) {
    ctx.shadowColor = shadow.color ?? 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = shadow.blur ?? 12;
    ctx.shadowOffsetY = shadow.y ?? 4;
  }

  const first = cy - blockH / 2 + padding + lh / 2;
  lines.forEach((line, i) => {
    const y = first + i * lh;
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, tx, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(line, tx, y);
  });

  ctx.restore();
}
