// fittext.composition.js — fitText()/measureText(): type that never overflows.
// Render: mf render fittext -o out --preset reel
import { Composition, Layer, kf } from '../src/core/types.js';
import { scene, fitText, measureText, stagger, linearGradient } from '../src/core/helpers.js';

export default function createComposition() {
  const W = 1080, H = 1920, CX = W / 2, CY = H / 2, D = 5.4;
  const SANS = 'system-ui, sans-serif';
  const GRAD = linearGradient([[0, '#ffffff'], [1, '#7c5cff']], 90);

  const comp = new Composition({
    width: W, height: H, fps: 30, duration: D,
    backgroundColor: '#080910',
  });

  const bg = new Layer('bg', [], { depth: 0 });
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, W)]); bg.addTrack('h', [kf(0, H)]);
  bg.addTrack('fill', [kf(0, { r: 8, g: 9, b: 16 })]);
  comp.addLayer(bg);

  const headlines = [
    { text: 'SATU FILE UNTUK SEMUA VIDEO', maxHeight: 460 },
    { text: 'TEXT YANG SELALU PAS DI FRAME', maxHeight: 380 },
    { text: 'FIT, THEN ANIMATE', maxHeight: 300 },
  ];

  const per = D / headlines.length;

  headlines.forEach((h, i) => {
    const font = fitText(h.text, { font: `900 150px ${SANS}`, maxWidth: 880, maxHeight: h.maxHeight });
    const m = measureText(h.text, font, { maxWidth: 880 });
    const px = Math.round(m.size);

    const title = new Layer(`title-${i}`, [], { depth: 0.8 });
    title.addTrack('type', [kf(0, 'text')]);
    title.addTrack('text', [kf(0, h.text)]);
    title.addTrack('font', [kf(0, font)]);
    title.addTrack('fill', [kf(0, GRAD)]);
    title.addTrack('align', [kf(0, 'center')]);
    title.addTrack('baseline', [kf(0, 'middle')]);
    title.addTrack('maxWidth', [kf(0, 880)]);
    title.addTrack('x', [kf(0, CX)]);
    title.addTrack('y', [kf(0, CY)]);
    title.addTrack('opacity', [kf(0, 0), kf(0.18, 1, 'easeOutExpo'), kf(0.82, 1), kf(1, 0, 'easeInQuad')]);
    title.addTrack('scale', [kf(0, 0.94), kf(0.22, 1, 'easeOutBack')]);

    const label = new Layer(`label-${i}`, [], { depth: 0.8 });
    label.addTrack('type', [kf(0, 'text')]);
    label.addTrack('text', [kf(0, `${px}px · ${m.lines.length} baris`)]);
    label.addTrack('font', [kf(0, `500 34px ui-monospace, monospace`)]);
    label.addTrack('fill', [kf(0, { r: 140, g: 150, b: 190 })]);
    label.addTrack('align', [kf(0, 'center')]);
    label.addTrack('x', [kf(0, CX)]);
    label.addTrack('y', [kf(0, CY + m.height / 2 + 90)]);
    label.addTrack('opacity', [kf(0, 0), kf(0.3, 1, 'easeOutQuad'), kf(0.82, 1), kf(1, 0, 'easeInQuad')]);

    comp.addLayer(scene(`s${i}`, [title, label], { start: i * per, end: (i + 1) * per }));
  });

  return comp;
}
