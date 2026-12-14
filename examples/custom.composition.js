import { Composition, Layer, Keyframe, Easing } from '../src/core/types.js';
import { LayerFactory } from '../src/core/primitives.js';

/**
 * Custom composition example showing:
 * - Multiple layer types (rect, circle, text, ellipse)
 * - Keyframe animations with different easings
 * - Color interpolation
 * - Transform animations (position, scale, rotation)
 * - Opacity fade in/out
 * - Staggered animations
 */
export default function createComposition() {
  const comp = new Composition({
    width: 1920,
    height: 1080,
    fps: 30,
    duration: 5,
    backgroundColor: { r: 18, g: 18, b: 28 }
  });

  // ===== Background gradient =====
  const bg = new Layer('background');
  bg.addTrack('type', [new Keyframe(0, 'rect')]);
  bg.addTrack('x', [new Keyframe(0, 0)]);
  bg.addTrack('y', [new Keyframe(0, 0)]);
  bg.addTrack('w', [new Keyframe(0, 1920)]);
  bg.addTrack('h', [new Keyframe(0, 1080)]);
  bg.addTrack('fill', [
    new Keyframe(0, { r: 18, g: 18, b: 28 }),
    new Keyframe(0.5, { r: 35, g: 20, b: 50 }, 'easeInOutQuad'),
    new Keyframe(1, { r: 18, g: 18, b: 28 }, 'easeInOutQuad')
  ]);
  comp.addLayer(bg);

  // ===== Floating orbs =====
  const orbConfigs = [
    { color: { r: 255, g: 90, b: 90 }, delay: 0, x: 300, y: 300 },
    { color: { r: 90, g: 255, b: 180 }, delay: 0.15, x: 1620, y: 300 },
    { color: { r: 90, g: 180, b: 255 }, delay: 0.3, x: 300, y: 780 },
    { color: { r: 255, g: 220, b: 90 }, delay: 0.45, x: 1620, y: 780 }
  ];

  orbConfigs.forEach((cfg, i) => {
    const orb = new Layer(`orb${i}`);
    orb.addTrack('type', [new Keyframe(0, 'circle')]);
    orb.addTrack('fill', [new Keyframe(0, cfg.color)]);

    // Breathing scale
    orb.addTrack('r', [
      new Keyframe(cfg.delay, 40),
      new Keyframe(cfg.delay + 0.3, 80, 'easeOutBack'),
      new Keyframe(cfg.delay + 0.6, 40, 'easeInBack'),
      new Keyframe(cfg.delay + 0.9, 80, 'easeOutBack'),
      new Keyframe(1, 40, 'easeInBack')
    ]);

    // Drift position
    orb.addTrack('x', [
      new Keyframe(0, cfg.x),
      new Keyframe(0.5, cfg.x + (Math.random() - 0.5) * 200, 'easeInOutQuad'),
      new Keyframe(1, cfg.x, 'easeInOutQuad')
    ]);
    orb.addTrack('y', [
      new Keyframe(0, cfg.y),
      new Keyframe(0.5, cfg.y + (Math.random() - 0.5) * 150, 'easeInOutQuad'),
      new Keyframe(1, cfg.y, 'easeInOutQuad')
    ]);

    // Fade in/out
    orb.addTrack('opacity', [
      new Keyframe(0, 0),
      new Keyframe(cfg.delay + 0.1, 0.8, 'easeOutQuad'),
      new Keyframe(1 - cfg.delay - 0.1, 0.8),
      new Keyframe(1, 0, 'easeInQuad')
    ]);

    comp.addLayer(orb);
  });

  // ===== Main title =====
  const title = new Layer('title');
  title.addTrack('type', [new Keyframe(0, 'text')]);
  title.addTrack('text', [new Keyframe(0, 'MINI FRAMES')]);
  title.addTrack('font', [new Keyframe(0, '800 110px system-ui, sans-serif')]);
  title.addTrack('fill', [new Keyframe(0, { r: 255, g: 255, b: 255 })]);
  title.addTrack('x', [new Keyframe(0, 960)]);
  title.addTrack('y', [new Keyframe(0, 540)]);
  title.addTrack('align', [new Keyframe(0, 'center')]);
  title.addTrack('baseline', [new Keyframe(0, 'middle')]);

  // Dramatic entrance
  title.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.1, 0),
    new Keyframe(0.35, 1, 'easeOutExpo')
  ]);
  title.addTrack('scale', [
    new Keyframe(0, 0.2),
    new Keyframe(0.35, 1.08, 'easeOutBack'),
    new Keyframe(0.5, 1, 'easeInOutQuad')
  ]);
  title.addTrack('rotation', [
    new Keyframe(0, -0.15),
    new Keyframe(0.35, 0, 'easeOutBack')
  ]);

  comp.addLayer(title);

  // ===== Subtitle =====
  const subtitle = new Layer('subtitle');
  subtitle.addTrack('type', [new Keyframe(0, 'text')]);
  subtitle.addTrack('text', [new Keyframe(0, 'HTML → Canvas → MP4')]);
  subtitle.addTrack('font', [new Keyframe(0, '400 36px system-ui, sans-serif')]);
  subtitle.addTrack('fill', [new Keyframe(0, { r: 180, g: 220, b: 255 })]);
  subtitle.addTrack('x', [new Keyframe(0, 960)]);
  subtitle.addTrack('y', [new Keyframe(0, 660)]);
  subtitle.addTrack('align', [new Keyframe(0, 'center')]);
  subtitle.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.4, 0),
    new Keyframe(0.65, 1, 'easeOutQuad')
  ]);
  subtitle.addTrack('scale', [
    new Keyframe(0, 0.8),
    new Keyframe(0.65, 1, 'easeOutBack')
  ]);
  comp.addLayer(subtitle);

  // ===== Accent line =====
  const line = new Layer('accent-line');
  line.addTrack('type', [new Keyframe(0, 'rect')]);
  line.addTrack('fill', [new Keyframe(0, { r: 255, g: 140, b: 90 })]);
  line.addTrack('x', [new Keyframe(0, 760)]);
  line.addTrack('y', [new Keyframe(0, 620)]);
  line.addTrack('h', [new Keyframe(0, 4)]);
  line.addTrack('w', [
    new Keyframe(0, 0),
    new Keyframe(0.4, 0),
    new Keyframe(0.65, 400, 'easeOutExpo')
  ]);
  line.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.4, 0),
    new Keyframe(0.65, 1, 'easeOutQuad'),
    new Keyframe(0.9, 1),
    new Keyframe(1, 0, 'easeInQuad')
  ]);
  comp.addLayer(line);

  // ===== Rotating squares =====
  for (let i = 0; i < 6; i++) {
    const sq = new Layer(`square${i}`);
    const angle = (i / 6) * Math.PI * 2;
    const radius = 280;
    const cx = 960, cy = 540;

    sq.addTrack('type', [new Keyframe(0, 'rect')]);
    sq.addTrack('fill', [new Keyframe(0, { r: 100, g: 200, b: 255, a: 0.4 })]);
    sq.addTrack('w', [new Keyframe(0, 30)]);
    sq.addTrack('h', [new Keyframe(0, 30)]);
    sq.addTrack('radius', [new Keyframe(0, 6)]);

    // Orbit
    sq.addTrack('x', [
      new Keyframe(0, cx + Math.cos(angle) * radius - 15),
      new Keyframe(1, cx + Math.cos(angle + Math.PI * 2) * radius - 15, 'linear')
    ]);
    sq.addTrack('y', [
      new Keyframe(0, cy + Math.sin(angle) * radius - 15),
      new Keyframe(1, cy + Math.sin(angle + Math.PI * 2) * radius - 15, 'linear')
    ]);

    // Spin
    sq.addTrack('rotation', [
      new Keyframe(0, 0),
      new Keyframe(1, Math.PI * 4, 'linear')
    ]);

    // Pulse
    sq.addTrack('scale', [
      new Keyframe(0, 1),
      new Keyframe(0.25, 1.5, 'easeOutQuad'),
      new Keyframe(0.5, 1, 'easeInQuad'),
      new Keyframe(0.75, 1.5, 'easeOutQuad'),
      new Keyframe(1, 1, 'easeInQuad')
    ]);

    sq.addTrack('opacity', [
      new Keyframe(0, 0.3),
      new Keyframe(0.5, 0.7, 'easeInOutQuad'),
      new Keyframe(1, 0.3, 'easeInOutQuad')
    ]);

    comp.addLayer(sq);
  }

  return comp;
}