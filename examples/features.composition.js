import { Composition, Layer, kf } from '../src/core/types.js';
import { stagger, wiggle, expr, counter, linearGradient, radialGradient } from '../src/core/helpers.js';

/**
 * Exercises the new feature set:
 * camera + parallax, stagger, expressions (wiggle/counter), gradients,
 * shadows, dash, mask, and effects.
 */
export default function createComposition() {
  const comp = new Composition({
    width: 1920, height: 1080, fps: 30, duration: 6,
    backgroundColor: { r: 8, g: 10, b: 18 }
  });

  // Background: radial gradient, locked to screen (depth 0)
  const bg = new Layer('bg');
  bg.depth = 0;
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#1b2a4a'], [1, '#05070d']], { cx: 0.5, cy: 0.5, r1: 0.8 }))]);
  bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, 1920)]); bg.addTrack('h', [kf(0, 1080)]);
  comp.addLayer(bg);

  // Camera: slow zoom + pan
  const cam = comp.camera();
  cam.addTrack('zoom', [kf(0, 1), kf(1, 1.25, 'easeInOutCubic')]);
  cam.addTrack('x', [kf(0, -60), kf(1, 60, 'easeInOutQuad')]);
  cam.addTrack('y', [kf(0, 20), kf(1, -20, 'easeInOutQuad')]);

  // Floating gradient orbs at different depths (parallax)
  const orbColors = [['#ff5f6d', '#ffc371'], ['#4facfe', '#00f2fe'], ['#a18cd1', '#fbc2eb']];
  orbColors.forEach((pair, i) => {
    const orb = new Layer(`orb${i}`);
    orb.depth = 0.4 + i * 0.3;
    orb.addTrack('type', [kf(0, 'circle')]);
    orb.addTrack('fill', [kf(0, radialGradient([[0, pair[0]], [1, pair[1]]], { cx: 0.4, cy: 0.4, r1: 0.6 }))]);
    orb.addTrack('x', [kf(0, 480 + i * 480)]);
    orb.addTrack('y', [kf(0, 420 + (i % 2) * 240)]);
    orb.addTrack('r', [kf(0, 160)]);
    orb.addExpr('x', wiggle(0.7 + i * 0.3, 40, { seed: i + 1 }));
    orb.addTrack('shadow', [kf(0, { blur: 60, color: '#000000aa' })]);
    orb.addTrack('opacity', [kf(0, 0.85)]);
    comp.addLayer(orb);
  });

  // Masked spotlight rect (circle mask)
  const mask = new Layer('mask');
  mask.addTrack('type', [kf(0, 'circle')]);
  mask.addTrack('x', [kf(0, 960)]); mask.addTrack('y', [kf(0, 540)]);
  mask.addTrack('r', [kf(0, 420)]);
  const spot = new Layer('spot');
  spot.depth = 0;
  spot.mask = { layer: mask, mode: 'alpha' };
  spot.addTrack('type', [kf(0, 'rect')]);
  spot.addTrack('fill', [kf(0, linearGradient([[0, '#ffd36e'], [1, '#ff8c42']], 90))]);
  spot.addTrack('x', [kf(0, 480)]); spot.addTrack('y', [kf(0, 260)]);
  spot.addTrack('w', [kf(0, 960)]); spot.addTrack('h', [kf(0, 560)]);
  spot.addTrack('radius', [kf(0, 24)]);
  comp.addLayer(spot);

  // Staggered title words
  const words = ['MAKE', 'IT', 'MOVE'];
  const wordLayers = words.map((w, i) => {
    const l = new Layer(`word${i}`);
    l.addTrack('type', [kf(0, 'text')]);
    l.addTrack('text', [kf(0, w)]);
    l.addTrack('font', [kf(0, '900 96px system-ui, sans-serif')]);
    l.addTrack('fill', [kf(0, { r: 255, g: 255, b: 255 })]);
    l.addTrack('align', [kf(0, 'center')]);
    l.addTrack('x', [kf(0, 960)]);
    l.addTrack('y', [kf(0, 640 + i * 110)]);
    l.addTrack('opacity', [kf(0, 0), kf(0.35, 1, 'easeOutExpo')]);
    l.addTrack('y', [kf(0, 680 + i * 110), kf(0.35, 640 + i * 110, 'easeOutBack')]);
    l.depth = 0.8;
    comp.addLayer(l);
    return l;
  });
  stagger(wordLayers, 'rotation', [kf(0, -0.08), kf(0.4, 0, 'easeOutBack')], { each: 0.08 });

  // Counter using expression
  const count = new Layer('count');
  count.depth = 0.5;
  count.addTrack('type', [kf(0, 'text')]);
  const countFn = counter(0, 2026, { round: 1 });
  count.addExpr('text', expr((t) => String(countFn(t)).padStart(4, '0')));
  count.addTrack('font', [kf(0, '700 48px ui-monospace, monospace')]);
  count.addTrack('fill', [kf(0, { r: 120, g: 220, b: 255 })]);
  count.addTrack('align', [kf(0, 'center')]);
  count.addTrack('x', [kf(0, 960)]);
  count.addTrack('y', [kf(0, 1000)]);
  count.addTrack('shadow', [kf(0, { blur: 12, color: '#00e0ff88' })]);
  comp.addLayer(count);

  // Blur effect that eases in
  const blurText = new Layer('blurtext');
  blurText.depth = 0;
  blurText.addTrack('type', [kf(0, 'text')]);
  blurText.addTrack('text', [kf(0, 'FOCUS')]);
  blurText.addTrack('font', [kf(0, '800 72px system-ui, sans-serif')]);
  blurText.addTrack('fill', [kf(0, { r: 255, g: 255, b: 255, a: 0.9 })]);
  blurText.addTrack('align', [kf(0, 'center')]);
  blurText.addTrack('x', [kf(0, 960)]);
  blurText.addTrack('y', [kf(0, 240)]);
  blurText.addEffect('blur', { radius: [kf(0, 24), kf(0.6, 0, 'easeOutCubic')] });
  comp.addLayer(blurText);

  return comp;
}