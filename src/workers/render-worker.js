import { parentPort, workerData } from 'worker_threads';
import { createCanvas } from '@napi-rs/canvas';
import { promises as fs } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { drawFrame, frameTime } from '../core/renderer.js';
import { Composition } from '../core/types.js';

const {
  compPath, framesDir, frames,
  width, height, fps, duration, backgroundColor, total
} = workerData;

const list = Array.isArray(frames) && frames.length
  ? frames
  : Array.from({ length: Math.max(0, workerData.end - workerData.start + 1) }, (_, k) => workerData.start + k);

async function main() {
  const mod = await import(pathToFileURL(compPath).href);
  let comp;
  if (typeof mod.default === 'function') comp = mod.default();
  else if (mod.composition) comp = mod.composition;
  else throw new Error('Composition module must export default function or `composition`');

  if (!(comp instanceof Composition)) {
    // Allow plain objects: wrap minimal
    throw new Error('Composition export did not return a Composition');
  }

  // Override with renderer's resolved settings for consistency
  comp.width = width;
  comp.height = height;
  comp.fps = fps;
  comp.duration = duration;
  comp.backgroundColor = backgroundColor;

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  for (const i of list) {
    await drawFrame(ctx, comp, frameTime(i, total));
    const buf = canvas.toBuffer('image/png');
    await fs.writeFile(join(framesDir, `frame_${String(i).padStart(5, '0')}.png`), buf);
    parentPort.postMessage({ type: 'progress' });
  }
  parentPort.postMessage({ type: 'done' });
}

main().catch(err => {
  parentPort.postMessage({ type: 'error', message: err?.stack || String(err) });
  process.exit(1);
});