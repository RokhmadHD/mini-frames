// captions.composition.js — splitText() word/char reveals + burned-in SRT captions.
// Render: mf render captions -o out --preset reel
//         (or override the file: mf render captions -o out --preset reel --captions subs.srt)
import { Composition, Layer, kf } from '../src/core/types.js';
import { scene, splitText, stagger, linearGradient, radialGradient } from '../src/core/helpers.js';

export default function createComposition() {
  const W = 1080, H = 1920, CX = W / 2, CY = H / 2, D = 6;
  const SANS = 'system-ui, sans-serif';
  const GRAD = linearGradient([[0, '#7c5cff'], [1, '#00e5c3']], 0);

  const comp = new Composition({
    width: W, height: H, fps: 30, duration: D,
    backgroundColor: '#0a0a12',
  });

  // ---------- background ----------
  const bg = new Layer('bg', [], { depth: 0 });
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, W)]); bg.addTrack('h', [kf(0, H)]);
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#182447'], [1, '#05060b']], { cx: 0.5, cy: 0.42, r1: 0.95 }))]);
  comp.addLayer(bg);

  // ---------- Scene 1 (0-2.4s): words slide up ----------
  const words1 = splitText('VIDEO ITU\nCUMA KODE.', {
    by: 'word', font: `900 118px ${SANS}`, x: CX, y: CY - 80,
    fill: GRAD, gap: 30, prefix: 's1',
  });
  words1.forEach((l) => {
    l.addTrack('opacity', [kf(0, 0), kf(0.35, 1, 'easeOutExpo')]);
    l.addTrack('y', [kf(0, (l.tracks.find(t => t.property === 'y').keyframes[0].value) + 60),
                     kf(0.35, l.tracks.find(t => t.property === 'y').keyframes[0].value, 'easeOutExpo')]);
  });
  stagger(words1, 'rotation', [kf(0, -0.06), kf(0.4, 0, 'easeOutBack')], { each: 0.04 });
  comp.addLayer(scene('intro', words1, { start: 0, end: 2.4 }));

  // ---------- Scene 2 (2.4-4.5s): per-character reveal ----------
  const chars = splitText('SATU FILE', {
    by: 'char', font: `900 150px ${SANS}`, x: CX, y: CY - 60,
    fill: { r: 240, g: 244, b: 255 }, gap: 4, prefix: 's2',
  });
  chars.forEach((l) => {
    l.addTrack('opacity', [kf(0, 0), kf(0.45, 1, 'easeOutExpo')]);
    l.addTrack('scale', [kf(0, 0.6), kf(0.45, 1, 'easeOutBack')]);
  });
  stagger(chars, 'y', [kf(0, CY - 60 + 90), kf(0.4, CY - 60, 'easeOutBack')], { each: 0.015 });

  const sub2 = splitText('satu render', {
    by: 'word', font: `500 56px ${SANS}`, x: CX, y: CY + 200,
    fill: { r: 150, g: 160, b: 200 }, gap: 18, prefix: 's2b',
  });
  sub2.forEach((l) => l.addTrack('opacity', [kf(0, 0), kf(0.5, 0), kf(0.65, 1, 'easeOutExpo')]));
  comp.addLayer(scene('chars', [...chars, ...sub2], { start: 2.4, end: 4.5 }));

  // ---------- Scene 3 (4.5-6s): outro ----------
  const outro = splitText('SUBTITLE', {
    by: 'word', font: `900 120px ${SANS}`, x: CX, y: CY - 40,
    fill: GRAD, prefix: 's3',
  });
  outro.forEach((l) => {
    l.addTrack('opacity', [kf(0, 0), kf(0.4, 1, 'easeOutExpo')]);
    l.addTrack('scale', [kf(0, 0.7), kf(0.4, 1, 'easeOutBack')]);
  });
  comp.addLayer(scene('outro', outro, { start: 4.5, end: 6 }));

  // ---------- burned-in captions ----------
  comp.addCaptions('examples/sample.srt', {
    font: `700 44px ${SANS}`,
    fill: '#ffffff',
    background: 'rgba(0,0,0,0.62)',
    radius: 18,
    padding: 20,
    bottom: 110,
    maxWidth: 900,
  });

  return comp;
}
