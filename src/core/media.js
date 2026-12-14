import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';

/**
 * Video clips are decoded once into a JPEG frame sequence in the OS temp dir,
 * keyed by file path + mtime + size + fps + width. Later renders reuse the
 * directory, so a clip is only paid for once.
 *
 * This is intentionally not a real-time decoder: extracting frames up front
 * keeps every frame deterministic and lets the renderer treat video exactly
 * like an image layer.
 */

const ROOT = path.join(os.tmpdir(), 'mini-frames-media');
const cache = new Map();

function keyOf(parts) {
  return crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
}

const frameName = (i) => `f${String(i + 1).padStart(5, '0')}.jpg`;

function run(ffmpegPath, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args);
    let err = '';
    proc.stderr.on('data', (d) => { err += d.toString(); });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err.trim() || `ffmpeg exited ${code}`))));
  });
}

/**
 * Ensure a clip is extracted. Returns { dir, fps, count } or null on failure.
 * spec: { src, fps = 30, width, trim = 0 }
 */
export async function ensureVideoFrames(spec) {
  const { src, fps = 30, width = 0, trim = 0 } = spec;
  const abs = path.resolve(src);
  const st = await fs.stat(abs).catch(() => null);
  if (!st) {
    console.warn(`[mini-frames] video not found: ${src}`);
    return null;
  }

  const key = keyOf([abs, st.size, Math.round(st.mtimeMs), fps, Math.round(width), trim]);
  if (cache.has(key)) return cache.get(key);

  const dir = path.join(ROOT, key);
  const metaPath = path.join(dir, 'meta.json');
  let meta = null;
  try { meta = JSON.parse(await fs.readFile(metaPath, 'utf8')); } catch { /* not extracted yet */ }

  if (!meta) {
    const { default: ffmpegPath } = await import('ffmpeg-static');
    const tmp = `${dir}.tmp`;
    await fs.rm(tmp, { recursive: true, force: true });
    await fs.mkdir(tmp, { recursive: true });

    const args = ['-y', '-v', 'error'];
    if (trim > 0) args.push('-ss', String(trim));
    args.push('-i', abs);
    const vf = [`fps=${fps}`];
    if (width > 0) vf.push(`scale=${Math.round(width)}:-2`);
    args.push('-vf', vf.join(','), '-q:v', '3', path.join(tmp, 'f%05d.jpg'));

    try {
      await run(ffmpegPath, args);
    } catch (e) {
      console.warn(`[mini-frames] video extract failed: ${src} (${e.message.split('\n')[0]})`);
      await fs.rm(tmp, { recursive: true, force: true });
      return null;
    }

    const files = (await fs.readdir(tmp)).filter((f) => f.endsWith('.jpg'));
    if (!files.length) {
      console.warn(`[mini-frames] video has no frames: ${src}`);
      await fs.rm(tmp, { recursive: true, force: true });
      return null;
    }
    meta = { src: abs, fps, count: files.length, trim, width };
    await fs.writeFile(path.join(tmp, 'meta.json'), JSON.stringify(meta));
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rename(tmp, dir);
  }

  const seq = { dir, fps: meta.fps, count: meta.count };
  cache.set(key, seq);
  return seq;
}

/** Frame path for a clip-local time in seconds (clamped). */
export function videoFrameAt(seq, seconds) {
  if (!seq || !seq.count) return null;
  const i = Math.min(seq.count - 1, Math.max(0, Math.floor(seconds * seq.fps + 1e-6)));
  return path.join(seq.dir, frameName(i));
}

/** Seconds of footage available in an extracted sequence. */
export const videoDuration = (seq) => (seq ? seq.count / seq.fps : 0);

/** Forget in-process sequences (the extracted files stay for the next run). */
export function clearVideoCache() {
  cache.clear();
}
