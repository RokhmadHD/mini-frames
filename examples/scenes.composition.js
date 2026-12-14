// scenes.composition.js — demo of scene()/group() time windows + image fit/rounding.
// Each scene is a group with a window in seconds; children animate in local 0-1.
import { Composition, Layer, kf } from '../src/core/types.js';
import { scene, group, stagger, linearGradient, radialGradient } from '../src/core/helpers.js';

export default function createComposition() {
  const W = 1080, H = 1920, CX = W / 2, CY = H / 2, D = 9;
  const SANS = 'system-ui, sans-serif';
  const MONO = 'ui-monospace, monospace';
  const GRAD = linearGradient([[0, '#7c5cff'], [1, '#00e5c3']], 0);
  const WHITE = { r: 240, g: 244, b: 255 };
  const MUTED = { r: 150, g: 160, b: 200 };

  const comp = new Composition({
    width: W, height: H, fps: 30, duration: D,
    backgroundColor: '#0a0a12',
  });

  // ---------- persistent background ----------
  const bg = new Layer('bg', [], { depth: 0 });
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, W)]); bg.addTrack('h', [kf(0, H)]);
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#182447'], [1, '#05060b']], { cx: 0.5, cy: 0.42, r1: 0.95 }))]);
  comp.addLayer(bg);

  const text = (name, str, o) => {
    const l = new Layer(name, [], { depth: o.depth ?? 0.8 });
    l.addTrack('type', [kf(0, 'text')]);
    l.addTrack('text', [kf(0, str)]);
    l.addTrack('font', [kf(0, o.font)]);
    l.addTrack('fill', [kf(0, o.fill ?? WHITE)]);
    l.addTrack('align', [kf(0, 'center')]);
    l.addTrack('baseline', [kf(0, 'middle')]);
    if (o.maxWidth) l.addTrack('maxWidth', [kf(0, o.maxWidth)]);
    l.addTrack('x', [kf(0, o.x)]); l.addTrack('y', [kf(0, o.y)]);
    if (o.opacity) l.addTrack('opacity', o.opacity);
    if (o.scale) l.addTrack('scale', o.scale);
    return l;
  };

  // ---------- Scene 1: intro (0-3s), local time ----------
  const introTitle = text('intro-title', 'SCENE\nWINDOWS', {
    x: CX, y: CY - 80, font: `900 150px ${SANS}`, fill: GRAD, maxWidth: 900,
    opacity: [kf(0, 0), kf(0.18, 1, 'easeOutExpo'), kf(0.82, 1), kf(1, 0, 'easeInQuad')],
    scale: [kf(0, 0.7), kf(0.22, 1, 'easeOutBack')],
  });
  const introSub = text('intro-sub', 'tiap scene punya window sendiri', {
    x: CX, y: CY + 180, font: `500 44px ${SANS}`, fill: MUTED,
    opacity: [kf(0, 0), kf(0.25, 0), kf(0.4, 1, 'easeOutExpo'), kf(0.85, 1), kf(1, 0)],
  });
  comp.addLayer(scene('intro', [introTitle, introSub], { start: 0, end: 3 }));

  // ---------- Scene 2: image card (3-6s), group transform ----------
  const card = group('card', [], { x: CX, y: CY, depth: 0.8 });
  card.addTrack('scale', [kf(0, 0.8), kf(0.3, 1, 'easeOutBack')]);
  card.addTrack('rotation', [kf(0, -0.06), kf(0.5, 0.02, 'easeInOutQuad')]);
  card.addTrack('opacity', [kf(0, 0), kf(0.2, 1, 'easeOutExpo'), kf(0.85, 1), kf(1, 0, 'easeInQuad')]);

  const frame = new Layer('frame', [], { depth: 0.8 });
  frame.addTrack('type', [kf(0, 'rect')]);
  frame.addTrack('x', [kf(0, CX - 380)]); frame.addTrack('y', [kf(0, CY - 300)]);
  frame.addTrack('w', [kf(0, 760)]); frame.addTrack('h', [kf(0, 500)]);
  frame.addTrack('radius', [kf(0, 40)]);
  frame.addTrack('fill', [kf(0, { r: 20, g: 24, b: 52, a: 0.9 })]);
  frame.addTrack('stroke', [kf(0, { r: 124, g: 92, b: 255, a: 0.7 })]);
  frame.addTrack('strokeWidth', [kf(0, 3)]);
  frame.addTrack('shadow', [kf(0, { blur: 40, color: '#000000aa', x: 0, y: 16 })]);
  card.add(frame);

  const cover = new Layer('cover', [], { depth: 0.8 });
  cover.addTrack('type', [kf(0, 'image')]);
  cover.addTrack('src', [kf(0, 'assets/demo-cover.png')]);
  cover.addTrack('x', [kf(0, CX - 340)]); cover.addTrack('y', [kf(0, CY - 260)]);
  cover.addTrack('w', [kf(0, 680)]); cover.addTrack('h', [kf(0, 360)]);
  cover.addTrack('radius', [kf(0, 28)]);
  cover.addTrack('objectFit', [kf(0, 'cover')]);
  card.add(cover);

  const caption = text('card-cap', 'objectFit: cover + radius', {
    x: CX, y: CY + 300, font: `600 40px ${MONO}`, fill: WHITE,
  });
  card.add(caption);
  comp.addLayer(scene('image-scene', [card], { start: 3, end: 6 }));

  // ---------- Scene 3: staggered words (6-9s) ----------
  const words = ['SATU', 'KODE', 'SEMUA'];
  const wordLayers = words.map((w, i) => text('w' + i, w, {
    x: CX, y: CY - 160 + i * 170, font: `900 120px ${SANS}`,
    fill: i === 1 ? GRAD : WHITE,
    opacity: [kf(0, 0), kf(0.2, 1, 'easeOutExpo'), kf(0.85, 1), kf(1, 0)],
    scale: [kf(0, 0.85), kf(0.25, 1, 'easeOutBack')],
  }));
  stagger(wordLayers, 'x', [kf(0, CX - 160), kf(0.3, CX, 'easeOutBack')], { each: 0.05 });
  const outro = text('outro-note', '9 detik · 3 scene · 1 file', {
    x: CX, y: CY + 420, font: `500 38px ${SANS}`, fill: MUTED,
    opacity: [kf(0, 0), kf(0.45, 0), kf(0.6, 1, 'easeOutQuad'), kf(0.9, 1), kf(1, 0)],
  });
  comp.addLayer(scene('outro', [...wordLayers, outro], { start: 6, end: 9 }));

  return comp;
}
