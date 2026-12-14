import { Composition, Layer, kf } from '../src/core/types.js';
import { stagger, wiggle, expr, counter, radialGradient, linearGradient } from '../src/core/helpers.js';

/**
 * Portrait kinetic-typography video (1080x1920 / 9:16)
 * Scenes: title reveal -> stacked words -> spec typewriter -> outro.
 */
export default function createComposition() {
  const W = 1080, H = 1920, CX = W / 2, CY = H / 2;
  const comp = new Composition({
    width: W, height: H, fps: 30, duration: 7,
    backgroundColor: { r: 9, g: 10, b: 18 }
  });

  // Background gradient, locked to screen
  const bg = new Layer('bg');
  bg.depth = 0;
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#182447'], [1, '#05060b']], { cx: 0.5, cy: 0.42, r1: 0.9 }))]);
  bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, W)]); bg.addTrack('h', [kf(0, H)]);
  comp.addLayer(bg);

  // Slow camera push-in for depth
  const cam = comp.camera();
  cam.addTrack('zoom', [kf(0, 1), kf(1, 1.12, 'easeInOutCubic')]);
  cam.addTrack('y', [kf(0, 0), kf(1, -30, 'easeInOutQuad')]);

  // Floating accent orbs (parallax)
  const orbColors = [['#ff5f6d', '#ffc371'], ['#4facfe', '#00f2fe'], ['#a18cd1', '#fbc2eb']];
  orbColors.forEach((pair, i) => {
    const orb = new Layer(`orb${i}`);
    orb.depth = 0.3 + i * 0.25;
    orb.addTrack('type', [kf(0, 'circle')]);
    orb.addTrack('fill', [kf(0, radialGradient([[0, pair[0]], [1, pair[1]]], { cx: 0.4, cy: 0.4, r1: 0.6 }))]);
    orb.addTrack('x', [kf(0, 220 + i * 320)]);
    orb.addTrack('y', [kf(0, 420 + (i % 2) * 900)]);
    orb.addTrack('r', [kf(0, 120 + i * 30)]);
    orb.addExpr('x', wiggle(0.6 + i * 0.2, 30, { seed: i + 2 }));
    orb.addTrack('opacity', [kf(0, 0.5)]);
    orb.addTrack('shadow', [kf(0, { blur: 50, color: '#000000aa' })]);
    comp.addLayer(orb);
  });

  // Scene 1: Title reveal (0-2s)
  const titleGlow = new Layer('title-glow');
  titleGlow.depth = 0.6;
  titleGlow.addTrack('type', [kf(0, 'rect')]);
  titleGlow.addTrack('fill', [kf(0, { r: 255, g: 150, b: 70, a: 0.18 })]);
  titleGlow.addTrack('radius', [kf(0, 200)]);
  titleGlow.addTrack('x', [kf(0, 140)]); titleGlow.addTrack('y', [kf(0, 640)]);
  titleGlow.addTrack('w', [kf(0, 800)]); titleGlow.addTrack('h', [kf(0, 300)]);
  titleGlow.addTrack('opacity', [kf(0, 0), kf(0.1, 0.5, 'easeOutQuad'), kf(0.26, 0.2, 'easeInQuad'), kf(0.34, 0)]);
  comp.addLayer(titleGlow);

  const t1 = new Layer('title-1');
  t1.addTrack('type', [kf(0, 'text')]);
  t1.addTrack('text', [kf(0, 'MINI')]);
  t1.addTrack('font', [kf(0, '900 190px system-ui, sans-serif')]);
  t1.addTrack('fill', [kf(0, linearGradient([[0, '#ffffff'], [1, '#ffd7a8']], 90))]);
  t1.addTrack('align', [kf(0, 'center')]);
  t1.addTrack('x', [kf(0, CX)]); t1.addTrack('y', [kf(0, CY - 120)]);
  t1.addTrack('opacity', [kf(0, 0), kf(0.08, 0), kf(0.22, 1, 'easeOutExpo'), kf(0.28, 1), kf(0.32, 0, 'easeInQuad')]);
  t1.addTrack('scale', [kf(0, 0.4), kf(0.22, 1.06, 'easeOutBack'), kf(0.32, 1, 'easeInOutQuad')]);
  t1.addEffect('blur', { radius: [kf(0, 14), kf(0.3, 0, 'easeOutCubic')] });
  comp.addLayer(t1);

  const t2 = new Layer('title-2');
  t2.addTrack('type', [kf(0, 'text')]);
  t2.addTrack('text', [kf(0, 'FRAMES')]);
  t2.addTrack('font', [kf(0, '900 190px system-ui, sans-serif')]);
  t2.addTrack('fill', [kf(0, { r: 255, g: 150, b: 70 })]);
  t2.addTrack('align', [kf(0, 'center')]);
  t2.addTrack('x', [kf(0, CX)]); t2.addTrack('y', [kf(0, CY + 60)]);
  t2.addTrack('opacity', [kf(0, 0), kf(0.12, 0), kf(0.26, 1, 'easeOutExpo'), kf(0.29, 1), kf(0.33, 0, 'easeInQuad')]);
  t2.addTrack('scale', [kf(0, 0.4), kf(0.26, 1.06, 'easeOutBack'), kf(0.34, 1, 'easeInOutQuad')]);
  t2.addTrack('shadow', [kf(0, { blur: 30, color: '#ff963c66' })]);
  comp.addLayer(t2);

  // Scene 2: Stacked words (2-4.5s)
  const words = ['WRITE', 'RENDER', 'SHIP'];
  const wordLayers = words.map((w, i) => {
    const l = new Layer(`word-${i}`);
    l.addTrack('type', [kf(0, 'text')]);
    l.addTrack('text', [kf(0, w)]);
    l.addTrack('font', [kf(0, '800 120px system-ui, sans-serif')]);
    l.addTrack('fill', [kf(0, { r: 230, g: 240, b: 255 })]);
    l.addTrack('align', [kf(0, 'center')]);
    l.addTrack('x', [kf(0, CX)]);
    l.addTrack('y', [kf(0, CY - 220 + i * 150)]);
    l.addTrack('opacity', [kf(0, 0), kf(0.33, 0), kf(0.42, 1, 'easeOutExpo'), kf(0.58, 1), kf(0.64, 0, 'easeInQuad')]);
    l.addTrack('x', [kf(0.33, CX - 260), kf(0.42, CX, 'easeOutBack')]);
    l.addTrack('scale', [kf(0.33, 0.8), kf(0.42, 1, 'easeOutBack')]);
    l.depth = 0.8;
    comp.addLayer(l);
    return l;
  });
  stagger(wordLayers, 'rotation', [kf(0.33, -0.06), kf(0.46, 0, 'easeOutBack')], { each: 0.04 });

  // Accent underline
  const line = new Layer('line');
  line.depth = 0.8;
  line.addTrack('type', [kf(0, 'rect')]);
  line.addTrack('fill', [kf(0, linearGradient([[0, '#ff5f6d'], [1, '#ffc371']], 0))]);
  line.addTrack('x', [kf(0.42, CX - 0)]); line.addTrack('y', [kf(0.42, CY + 260)]);
  line.addTrack('h', [kf(0.42, 6)]);
  line.addTrack('w', [kf(0.42, 0), kf(0.58, 360, 'easeOutExpo')]);
  line.addTrack('opacity', [kf(0, 0), kf(0.42, 1), kf(0.58, 1), kf(0.64, 0, 'easeInQuad')]);
  comp.addLayer(line);

  // Scene 3: Spec typewriter (4.5-5.7s)
  const spec = new Layer('spec');
  spec.depth = 0;
  spec.addTrack('type', [kf(0, 'text')]);
  spec.addTrack('font', [kf(0, '600 64px ui-monospace, monospace')]);
  spec.addTrack('fill', [kf(0, { r: 120, g: 220, b: 255 })]);
  spec.addTrack('align', [kf(0, 'center')]);
  spec.addTrack('x', [kf(0, CX)]);
  spec.addTrack('y', [kf(0, CY + 200)]);
  spec.addExpr('text', expr((t) => {
    const s = '1080 × 1920 @ 30fps';
    const start = 0.66, end = 0.80;
    const p = Math.min(1, Math.max(0, (t - start) / (end - start)));
    return s.slice(0, Math.ceil(p * s.length));
  }));
  spec.addTrack('opacity', [kf(0, 0), kf(0.64, 0), kf(0.67, 1), kf(0.80, 1), kf(0.85, 0, 'easeInQuad')]);
  comp.addLayer(spec);

  // Counter badge
  const badge = new Layer('badge');
  badge.depth = 0;
  badge.addTrack('type', [kf(0, 'text')]);
  badge.addTrack('font', [kf(0, '700 40px system-ui, sans-serif')]);
  badge.addTrack('fill', [kf(0, { r: 255, g: 200, b: 120 })]);
  badge.addTrack('align', [kf(0, 'center')]);
  badge.addTrack('x', [kf(0, CX)]);
  badge.addTrack('y', [kf(0, CY + 300)]);
  const cFn = counter(0, 2026, { round: 1 });
  badge.addExpr('text', expr((t) => String(cFn(Math.min(1, Math.max(0, (t - 0.68) / 0.14)))).padStart(4, '0')));
  badge.addTrack('opacity', [kf(0, 0), kf(0.67, 0), kf(0.70, 1, 'easeOutQuad'), kf(0.80, 1), kf(0.85, 0, 'easeInQuad')]);
  comp.addLayer(badge);

  // Scene 4: Outro (5.7-7s)
  const outro = new Layer('outro');
  outro.depth = 0.4;
  outro.addTrack('type', [kf(0, 'text')]);
  outro.addTrack('text', [kf(0, 'mini-frames')]);
  outro.addTrack('font', [kf(0, '700 54px system-ui, sans-serif')]);
  outro.addTrack('fill', [kf(0, { r: 200, g: 220, b: 255 })]);
  outro.addTrack('align', [kf(0, 'center')]);
  outro.addTrack('x', [kf(0, CX)]);
  outro.addTrack('y', [kf(0, CY + 60)]);
  outro.addTrack('opacity', [kf(0, 0), kf(0.86, 0), kf(0.95, 1, 'easeOutQuad')]);
  outro.addTrack('scale', [kf(0, 0.85), kf(0.95, 1, 'easeOutBack')]);
  comp.addLayer(outro);

  return comp;
}