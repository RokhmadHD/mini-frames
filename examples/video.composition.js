// video.composition.js — video layers (ffmpeg frame cache), comp-level grain/vignette.
// Render: mf render video -o out --preset reel
import { Composition, Layer, kf } from '../src/core/types.js';
import { scene, group, splitText, stagger, video, linearGradient } from '../src/core/helpers.js';

export default function createComposition() {
  const W = 1080, H = 1920, CX = W / 2, CY = H / 2, D = 6;
  const SANS = 'system-ui, sans-serif';

  const comp = new Composition({
    width: W, height: H, fps: 30, duration: D,
    backgroundColor: '#06070d',
  });

  // Full-bleed background footage.
  comp.addVideo('assets/clip.mp4', {
    name: 'bg', w: W, h: H, objectFit: 'cover', opacity: 0.8, depth: 0,
  });

  // Scrim so type stays readable over the footage.
  const scrim = new Layer('scrim', [], { depth: 0 });
  scrim.addTrack('type', [kf(0, 'rect')]);
  scrim.addTrack('x', [kf(0, 0)]); scrim.addTrack('y', [kf(0, 0)]);
  scrim.addTrack('w', [kf(0, W)]); scrim.addTrack('h', [kf(0, H)]);
  scrim.addTrack('fill', [kf(0, linearGradient([[0, 'rgba(4,6,14,0.6)'], [0.55, 'rgba(4,6,14,0.12)'], [1, 'rgba(4,6,14,0.72)']], 90))]);
  comp.addLayer(scrim);

  // Scene 1 (0–2.4s): split headline.
  const title = splitText('VIDEO\nLAYER', {
    by: 'word', font: `900 150px ${SANS}`, x: CX, y: CY - 90,
    fill: linearGradient([[0, '#ffffff'], [1, '#7c5cff']], 90), gap: 28, prefix: 't',
  });
  title.forEach((l) => {
    l.addTrack('opacity', [kf(0, 0), kf(0.3, 1, 'easeOutExpo')]);
  });
  stagger(title, 'scale', [kf(0, 0.6), kf(0.35, 1, 'easeOutBack')], { each: 0.05 });
  comp.addLayer(scene('intro', title, { start: 0, end: 2.4 }));

  // Scene 2 (2.4–4.6s): a rounded video card with its own clip offset.
  const card = group('card', [], { x: CX, y: CY, depth: 0.8 });
  card.addTrack('scale', [kf(0, 0.85), kf(0.3, 1, 'easeOutBack')]);
  card.addTrack('opacity', [kf(0, 0), kf(0.2, 1, 'easeOutExpo'), kf(0.85, 1), kf(1, 0, 'easeInQuad')]);

  const frame = new Layer('frame', [], { depth: 0.8 });
  frame.addTrack('type', [kf(0, 'rect')]);
  frame.addTrack('x', [kf(0, 120)]); frame.addTrack('y', [kf(0, CY - 380)]);
  frame.addTrack('w', [kf(0, 840)]); frame.addTrack('h', [kf(0, 560)]);
  frame.addTrack('radius', [kf(0, 44)]);
  frame.addTrack('fill', [kf(0, 'rgba(10,12,22,0.72)')]);
  frame.addTrack('stroke', [kf(0, 'rgba(124,92,255,0.75)')]);
  frame.addTrack('strokeWidth', [kf(0, 3)]);
  frame.addTrack('shadow', [kf(0, { blur: 50, color: 'rgba(0,0,0,0.6)', x: 0, y: 20 })]);
  card.add(frame);

  card.add(video('assets/clip.mp4', {
    name: 'inset', x: 160, y: CY - 340, w: 760, h: 480,
    objectFit: 'cover', radius: 32, depth: 0.8, trim: 1.2, speed: 1.6,
  }));

  const cap = new Layer('card-cap', [], { depth: 0.8 });
  cap.addTrack('type', [kf(0, 'text')]);
  cap.addTrack('text', [kf(0, 'trim + speed + cover')]);
  cap.addTrack('font', [kf(0, '600 44px system-ui, sans-serif')]);
  cap.addTrack('fill', [kf(0, { r: 210, g: 220, b: 255 })]);
  cap.addTrack('align', [kf(0, 'center')]);
  cap.addTrack('x', [kf(0, CX)]); cap.addTrack('y', [kf(0, CY + 330)]);
  card.add(cap);
  comp.addLayer(scene('card-scene', [card], { start: 2.4, end: 4.6 }));

  // Scene 3 (4.6–6s): outro over the footage.
  const outro = splitText('SHIP IT', {
    by: 'word', font: `900 130px ${SANS}`, x: CX, y: CY - 40,
    fill: { r: 245, g: 248, b: 255 }, prefix: 'o',
  });
  outro.forEach((l) => {
    l.addTrack('opacity', [kf(0, 0), kf(0.35, 1, 'easeOutExpo')]);
    l.addTrack('scale', [kf(0, 0.7), kf(0.35, 1, 'easeOutBack')]);
  });
  comp.addLayer(scene('outro', outro, { start: 4.6, end: 6 }));

  // Whole-frame post pass + burned-in captions.
  comp.addEffect('vignette', { strength: 0.55 });
  comp.addEffect('grain', { amount: 0.05 });
  comp.addCaptions('examples/sample.srt', {
    font: '700 44px system-ui, sans-serif',
    background: 'rgba(0,0,0,0.6)',
    bottom: 110,
    maxWidth: 900,
  });

  return comp;
}
