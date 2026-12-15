import { createCanvas } from '@napi-rs/canvas';
import { promises as fs } from 'fs';
import { join } from 'path';
import { spawn } from 'child_process';
import { Worker } from 'worker_threads';
import os from 'os';
import { fileURLToPath } from 'url';
import { applyCamera } from './helpers.js';
import { LayerRenderer, Primitives } from './primitives.js';
import { getPreset } from './presets.js';
import { ensureCaptions, activeCue, drawCaption } from './captions.js';
import './fonts.js';

const __dirname = join(fileURLToPath(import.meta.url), '..');
let camWarned = false;

/** Compute normalized time for a frame index */
export const frameTime = (i, total) => (total <= 1 ? 0 : i / (total - 1));

/** Draw one frame of the composition onto a ctx. */
export async function drawFrame(ctx, comp, t) {
  const { width, height, backgroundColor } = comp;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = `rgba(${backgroundColor.r},${backgroundColor.g},${backgroundColor.b},${backgroundColor.a})`;
  ctx.fillRect(0, 0, width, height);

  let cam = comp._camera ? comp._camera.getStyle(t) : null;
  if (cam && !['x', 'y', 'zoom', 'rotation'].every((k) => Number.isFinite(cam[k] ?? 0))) {
    if (!camWarned) {
      camWarned = true;
      console.warn('[mini-frames] camera has non-finite values — camera ignored for this render.');
    }
    cam = null;
  }
  for (const layer of comp.layers) {
    if (!layer.visible) continue;
    const style = layer.getStyle(t);
    if (!style) continue;
    ctx.save();
    if (cam) applyCamera(ctx, cam, width, height, layer.depth ?? 1);
    await LayerRenderer.render(ctx, layer, style, width, height, t);
    ctx.restore();
  }

  // Composition-level post pass: vignette/grain over the whole frame.
  if (comp.effects && comp.effects.length) Primitives.frameEffects(ctx, comp, t);

  // Captions are burned in last, in screen space (not affected by the camera).
  if (comp.captions) {
    const cap = await ensureCaptions(comp);
    const cue = activeCue(cap.cues, t * comp.duration);
    if (cue) drawCaption(ctx, cue, comp, cap);
  }
}

/**
 * Render a single frame. Writes a PNG when `outPath` is given, otherwise returns
 * a Buffer (`await renderStill(comp, t)`).
 */
export async function renderStill(comp, t, outPath) {
  const canvas = createCanvas(comp.width, comp.height);
  await drawFrame(canvas.getContext('2d'), comp, t);
  const png = canvas.toBuffer('image/png');
  if (!outPath) return png;
  await fs.writeFile(outPath, png);
  return outPath;
}

/** Render a contact sheet of `count` evenly spaced frames. */
export async function renderSheet(comp, count, outPath, options = {}) {
  const { cols = 4, thumbWidth = 320 } = options;
  const rows = Math.ceil(count / cols);
  const scale = thumbWidth / comp.width;
  const thumbHeight = Math.round(comp.height * scale);
  const sheet = createCanvas(cols * thumbWidth, rows * thumbHeight);
  const sctx = sheet.getContext('2d');
  sctx.fillStyle = '#000';
  sctx.fillRect(0, 0, sheet.width, sheet.height);

  const thumb = createCanvas(comp.width, comp.height);
  const tctx = thumb.getContext('2d');
  const total = comp.totalFrames;

  for (let i = 0; i < count; i++) {
    const idx = Math.round((i / Math.max(1, count - 1)) * (total - 1));
    await drawFrame(tctx, comp, frameTime(idx, total));
    const col = i % cols, row = Math.floor(i / cols);
    sctx.drawImage(thumb, col * thumbWidth, row * thumbHeight, thumbWidth, thumbHeight);
  }
  await fs.writeFile(outPath, sheet.toBuffer('image/png'));
  return outPath;
}

const framePath = (dir, i) => join(dir, `frame_${String(i).padStart(5, '0')}.png`);

/** [start..end] as an array (inclusive). */
const rangeArray = (start, end) => Array.from({ length: Math.max(0, end - start + 1) }, (_, k) => start + k);

/** Frame files in [start..end] that don't exist (or are empty) yet. */
async function missingFrames(framesDir, start, end) {
  const all = rangeArray(start, end);
  const present = await Promise.all(all.map(async (i) => {
    const st = await fs.stat(framePath(framesDir, i)).catch(() => null);
    return st && st.size > 0;
  }));
  return all.filter((_, k) => !present[k]);
}

/**
 * Frame-cache manifest: a reused frames dir is only valid when the composition
 * geometry and source file are unchanged.
 */
async function prepareFrames(framesDir, comp, info, resume) {
  await fs.mkdir(framesDir, { recursive: true });
  const manifestPath = join(framesDir, 'manifest.json');
  const stamp = JSON.stringify(info);
  let old = null;
  try { old = JSON.parse(await fs.readFile(manifestPath, 'utf8')); } catch { /* first run */ }

  const compatible = old !== null && JSON.stringify(old) === stamp;
  if (resume && old !== null && !compatible) {
    // Stale frames from a different composition/size: drop them.
    const files = await fs.readdir(framesDir).catch(() => []);
    await Promise.all(files.filter((f) => f.endsWith('.png')).map((f) => fs.rm(join(framesDir, f), { force: true })));
  }
  if (!compatible) await fs.writeFile(manifestPath, stamp);
  return compatible;
}

/** Render a PNG sequence to a directory. Existing frames are kept when `skipExisting`. */
export async function renderPNGSequence(comp, framesDir, options = {}) {
  const { startFrame = 0, endFrame = comp.totalFrames - 1, onProgress, skipExisting = false, frames } = options;
  await fs.mkdir(framesDir, { recursive: true });
  const list = frames || rangeArray(startFrame, endFrame);
  const canvas = createCanvas(comp.width, comp.height);
  const ctx = canvas.getContext('2d');
  const total = comp.totalFrames;
  let done = 0, rendered = 0;

  for (const i of list) {
    const file = framePath(framesDir, i);
    if (skipExisting) {
      const st = await fs.stat(file).catch(() => null);
      if (st && st.size > 0) {
        done++;
        if (onProgress) onProgress(done, list.length);
        continue;
      }
    }
    await drawFrame(ctx, comp, frameTime(i, total));
    await fs.writeFile(file, canvas.toBuffer('image/png'));
    done++; rendered++;
    if (onProgress) onProgress(done, list.length);
  }
  return { framesDir, startNumber: list[0] ?? startFrame, count: list.length, rendered };
}

/** Build ffmpeg encode args from a preset. */
function encodeArgs(preset, inArgs, outPath, fps) {
  const args = [...inArgs];
  if (preset.gif) {
    args.push('-vf', 'split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse', '-loop', '0', outPath);
    return args;
  }
  args.push('-c:v', preset.codec);
  if (preset.codec === 'libx264') args.push('-preset', 'slow', '-crf', String(preset.crf ?? 18));
  if (preset.codec === 'libvpx-vp9') {
    args.push('-crf', String(preset.crf ?? 30), '-b:v', '0', '-row-mt', '1');
  }
  if (preset.profile) args.push('-profile:v', preset.profile);
  if (preset.pixFmt) args.push('-pix_fmt', preset.pixFmt);
  if (preset.ext === 'mp4') args.push('-movflags', '+faststart');
  args.push(outPath);
  return args;
}

/** Encode a PNG sequence directory to video. */
export function encodeFromPNG(framesDir, outPath, fps, preset, options = {}) {
  const { startNumber = 0, count } = options;
  return new Promise(async (resolve, reject) => {
    const { default: ffmpegPath } = await import('ffmpeg-static');
    const inArgs = ['-y', '-framerate', String(fps), '-start_number', String(startNumber),
      '-i', join(framesDir, 'frame_%05d.png'), '-frames:v', String(count)];
    const args = encodeArgs(preset, inArgs, outPath, fps);
    const proc = spawn(ffmpegPath, args);
    let err = '';
    proc.stderr.on('data', d => err += d.toString());
    proc.on('close', code => code === 0 ? resolve(outPath) : reject(new Error(`ffmpeg ${code}: ${err}`)));
  });
}

/** Stream rendered frames into ffmpeg via stdin (no PNG round-trip). */
export function renderPipe(comp, outPath, options = {}) {
  const { preset, onProgress, framesDir, startFrame = 0, endFrame = comp.totalFrames - 1 } = options;
  return new Promise(async (resolve, reject) => {
    const { default: ffmpegPath } = await import('ffmpeg-static');
    const width = comp.width, height = comp.height, fps = comp.fps;
    const total = comp.totalFrames;
    const count = endFrame - startFrame + 1;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    const inArgs = ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-r', String(fps), '-i', '-'];
    const args = encodeArgs(preset, inArgs, outPath, fps);
    const proc = spawn(ffmpegPath, args);
    let err = '';
    proc.stderr.on('data', d => err += d.toString());

    (async () => {
      try {
        if (framesDir) await fs.mkdir(framesDir, { recursive: true });
        for (let i = startFrame; i <= endFrame; i++) {
          await drawFrame(ctx, comp, frameTime(i, total));
          const data = ctx.getImageData(0, 0, width, height).data;
          const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
          if (!proc.stdin.write(buf)) {
            await new Promise(r => proc.stdin.once('drain', r));
          }
          if (framesDir) {
            await fs.writeFile(join(framesDir, `frame_${String(i).padStart(5, '0')}.png`), canvas.toBuffer('image/png'));
          }
          if (onProgress) onProgress(i - startFrame + 1, count);
        }
        proc.stdin.end();
      } catch (e) {
        try { proc.kill(); } catch { }
        reject(e);
      }
    })();

    proc.on('close', code => code === 0 ? resolve(outPath) : reject(new Error(`ffmpeg ${code}: ${err}`)));
    proc.on('error', reject);
  });
}

/** Render using a worker pool to PNG frames, then encode. */
export async function renderWorkers(comp, compPath, outPath, options = {}) {
  const { workers = Math.max(1, os.cpus().length - 1), framesDir, onProgress, startFrame = 0, endFrame = comp.totalFrames - 1, frames } = options;
  await fs.mkdir(framesDir, { recursive: true });
  const total = comp.totalFrames;
  const list = frames || rangeArray(startFrame, endFrame);
  const count = list.length;
  if (!count) return { framesDir, startNumber: startFrame, count: 0, rendered: 0 };
  const n = Math.min(workers, count);
  const per = Math.ceil(count / n);
  let completed = 0;
  const workerFile = join(__dirname, '..', 'workers', 'render-worker.js');

  const jobs = [];
  for (let w = 0; w < n; w++) {
    const chunk = list.slice(w * per, (w + 1) * per);
    if (!chunk.length) break;
    jobs.push(new Promise((resolve, reject) => {
      const worker = new Worker(workerFile, {
        workerData: {
          compPath,
          framesDir,
          frames: chunk,
          width: comp.width, height: comp.height,
          fps: comp.fps, duration: comp.duration,
          backgroundColor: comp.backgroundColor,
          total
        }
      });
      worker.on('message', msg => {
        if (msg.type === 'progress') {
          completed++;
          if (onProgress) onProgress(completed, count);
        } else if (msg.type === 'done') {
          resolve();
        }
      });
      worker.on('error', reject);
      worker.on('exit', code => { if (code !== 0) reject(new Error(`worker exit ${code}`)); });
    }));
  }
  await Promise.all(jobs);
  return { framesDir, startNumber: list[0] ?? startFrame, count, rendered: count };
}

/** Mux audio tracks into an already-encoded video. */
export function muxAudio(videoPath, outPath, audio) {
  return new Promise(async (resolve, reject) => {
    const { default: ffmpegPath } = await import('ffmpeg-static');
    const args = ['-y', '-i', videoPath];
    for (const a of audio) {
      args.push('-itsoffset', String(a.offset || 0), '-i', a.src);
    }
    if (audio.length === 1) {
      args.push('-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    } else {
      const parts = audio.map((a, i) => `[${i + 1}:a]volume=${a.volume ?? 1}[a${i}]`).join(';');
      const mix = audio.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${audio.length}[aout]`;
      args.push('-filter_complex', `${parts};${mix}`, '-map', '0:v', '-map', '[aout]',
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    }
    args.push(outPath);
    const proc = spawn(ffmpegPath, args);
    let err = '';
    proc.stderr.on('data', d => err += d.toString());
    proc.on('close', code => code === 0 ? resolve(outPath) : reject(new Error(`mux ${code}: ${err}`)));
  });
}

/** High-level: render + (optionally) mux audio. */
export async function renderComposition(comp, outputDir, options = {}) {
  const {
    mp4 = true, mode = 'pipe', name, framesName = 'frames', dumpFrames = false,
    presetName = 'youtube', workers = 0, crf, onProgress, compPath, startFrame, endFrame,
    resume = false,
  } = options;

  const preset = { ...getPreset(presetName) };
  if (crf !== undefined) preset.crf = crf;
  const ext = preset.ext;
  const mp4Name = name || `output.${ext}`;
  await fs.mkdir(outputDir, { recursive: true });

  const total = comp.totalFrames;
  const s = startFrame ?? 0;
  const e = endFrame ?? total - 1;

  if (!mp4) {
    const framesDir = join(outputDir, framesName);
    const r = await renderPNGSequence(comp, framesDir, { startFrame: s, endFrame: e, onProgress, skipExisting: resume });
    return { framesDir, videoPath: null, rendered: r.rendered, reused: r.count - r.rendered };
  }

  // Resume mode always goes through the PNG frame cache so a partial render can
  // be picked up where it stopped.
  if (resume) {
    const framesDir = join(outputDir, framesName);
    const stat = await fs.stat(compPath || '').catch(() => null);
    const compatible = await prepareFrames(framesDir, comp, {
      width: comp.width, height: comp.height, fps: comp.fps, duration: comp.duration,
      start: s, end: e,
      comp: compPath || 'builtin',
      mtime: stat ? Math.round(stat.mtimeMs) : 0,
      captions: comp.captions?.src || null,
    }, true);

    const pending = compatible ? await missingFrames(framesDir, s, e) : rangeArray(s, e);
    const videoPath = join(outputDir, mp4Name);
    if (pending.length) {
      if (workers > 1 && compPath) {
        await renderWorkers(comp, compPath, null, { framesDir, onProgress, startFrame: s, endFrame: e, frames: pending });
      } else {
        await renderPNGSequence(comp, framesDir, { frames: pending, onProgress });
      }
    }
    await encodeFromPNG(framesDir, videoPath, comp.fps, preset, { startNumber: s, count: e - s + 1 });
    return finish(videoPath, comp, outputDir, { rendered: pending.length, reused: e - s + 1 - pending.length });
  }

  if (workers > 1) {
    const framesDir = join(outputDir, framesName);
    await prepareFrames(framesDir, comp, {
      width: comp.width, height: comp.height, fps: comp.fps, duration: comp.duration,
      start: s, end: e,
      comp: compPath || 'builtin',
      mtime: 0,
      captions: comp.captions?.src || null,
    }, false);
    await renderWorkers(comp, compPath, null, { framesDir, onProgress, startFrame: s, endFrame: e });
    const videoPath = join(outputDir, mp4Name);
    await encodeFromPNG(framesDir, videoPath, comp.fps, preset, { startNumber: s, count: e - s + 1 });
    return finish(videoPath, comp, outputDir);
  }

  if (mode === 'pipe') {
    const videoPath = join(outputDir, mp4Name);
    const framesDir = dumpFrames ? join(outputDir, framesName) : undefined;
    await renderPipe(comp, videoPath, { preset, onProgress, startFrame: s, endFrame: e, framesDir });
    return finish(videoPath, comp, outputDir);
  }

  // png mode
  const framesDir = join(outputDir, framesName);
  const r = await renderPNGSequence(comp, framesDir, { startFrame: s, endFrame: e, onProgress, skipExisting: resume });
  const videoPath = join(outputDir, mp4Name);
  await encodeFromPNG(framesDir, videoPath, comp.fps, preset, { startNumber: s, count: e - s + 1 });
  return finish(videoPath, comp, outputDir, { rendered: r.rendered, reused: r.count - r.rendered });
}

async function finish(videoPath, comp, outputDir, counts = {}) {
  if (comp.audio && comp.audio.length) {
    const muxed = videoPath.replace(/(\.[^.]+)$/, '_audio$1');
    await muxAudio(videoPath, muxed, comp.audio);
    return { videoPath: muxed, framesDir: null, ...counts };
  }
  return { videoPath, framesDir: null, ...counts };
}