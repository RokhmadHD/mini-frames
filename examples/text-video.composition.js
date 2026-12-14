import { Composition, Layer, Keyframe, Easing } from '../src/core/types.js';

/**
 * Kinetic Typography Video
 * Showcases various text animation techniques
 */
export default function createComposition() {
  const comp = new Composition({
    width: 1920,
    height: 1080,
    fps: 30,
    duration: 8,
    backgroundColor: { r: 12, g: 12, b: 18 }
  });

  // ===== Helpers =====
  const centerX = 960;
  const centerY = 540;

  // ===== Scene 1: Title Reveal (0-1.5s) =====
  const title = new Layer('title');
  title.addTrack('type', [new Keyframe(0, 'text')]);
  title.addTrack('text', [new Keyframe(0, 'MINI FRAMES')]);
  title.addTrack('font', [new Keyframe(0, '900 140px system-ui, sans-serif')]);
  title.addTrack('fill', [new Keyframe(0, { r: 255, g: 255, b: 255 })]);
  title.addTrack('x', [new Keyframe(0, centerX)]);
  title.addTrack('y', [new Keyframe(0, centerY)]);
  title.addTrack('align', [new Keyframe(0, 'center')]);
  title.addTrack('baseline', [new Keyframe(0, 'middle')]);

  title.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.05, 0),
    new Keyframe(0.15, 1, 'easeOutExpo')
  ]);
  title.addTrack('scale', [
    new Keyframe(0, 0.3),
    new Keyframe(0.15, 1.05, 'easeOutBack'),
    new Keyframe(0.22, 1, 'easeInOutQuad')
  ]);
  title.addTrack('tracking', [new Keyframe(0, 0)]); // custom prop for letter spacing
  comp.addLayer(title);

  // Title glow effect (background rect)
  const titleGlow = new Layer('title-glow');
  titleGlow.addTrack('type', [new Keyframe(0, 'rect')]);
  titleGlow.addTrack('fill', [new Keyframe(0, { r: 255, g: 140, b: 60, a: 0 })]);
  titleGlow.addTrack('x', [new Keyframe(0, centerX - 500)]);
  titleGlow.addTrack('y', [new Keyframe(0, centerY - 80)]);
  titleGlow.addTrack('w', [new Keyframe(0, 1000)]);
  titleGlow.addTrack('h', [new Keyframe(0, 160)]);
  titleGlow.addTrack('radius', [new Keyframe(0, 20)]);
  titleGlow.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.1, 0.3, 'easeOutQuad'),
    new Keyframe(0.3, 0.1, 'easeInOutQuad'),
    new Keyframe(0.5, 0)
  ]);
  titleGlow.addTrack('scale', [
    new Keyframe(0, 0.8),
    new Keyframe(0.3, 1.2, 'easeOutQuad')
  ]);
  comp.addLayer(titleGlow);

  // ===== Scene 2: Word-by-word reveal (1.5-3.5s) =====
  const words = [
    { text: 'HTML', color: { r: 227, g: 76, b: 38 }, delay: 0 },
    { text: 'CANVAS', color: { r: 255, g: 190, b: 40 }, delay: 0.25 },
    { text: 'MP4', color: { r: 76, g: 175, b: 80 }, delay: 0.5 },
    { text: 'EASY', color: { r: 76, g: 200, b: 255 }, delay: 0.75 }
  ];

  words.forEach((w, i) => {
    const layer = new Layer(`word-${i}`);
    layer.addTrack('type', [new Keyframe(0, 'text')]);
    layer.addTrack('text', [new Keyframe(0, w.text)]);
    layer.addTrack('font', [new Keyframe(0, '700 72px system-ui, sans-serif')]);
    layer.addTrack('fill', [new Keyframe(0, w.color)]);
    layer.addTrack('x', [new Keyframe(0, centerX)]);
    layer.addTrack('y', [new Keyframe(0, centerY + 200)]);
    layer.addTrack('align', [new Keyframe(0, 'center')]);
    layer.addTrack('baseline', [new Keyframe(0, 'middle')]);

    const start = 0.2 + w.delay;
    layer.addTrack('opacity', [
      new Keyframe(0, 0),
      new Keyframe(start, 0),
      new Keyframe(start + 0.15, 1, 'easeOutExpo')
    ]);
    layer.addTrack('y', [
      new Keyframe(0, centerY + 300),
      new Keyframe(start, centerY + 300),
      new Keyframe(start + 0.2, centerY + 200, 'easeOutBack')
    ]);
    layer.addTrack('scale', [
      new Keyframe(0, 0.5),
      new Keyframe(start, 0.5),
      new Keyframe(start + 0.2, 1.1, 'easeOutBack'),
      new Keyframe(start + 0.3, 1, 'easeInOutQuad')
    ]);
    layer.addTrack('rotation', [
      new Keyframe(0, (Math.random() - 0.5) * 0.3),
      new Keyframe(start + 0.2, 0, 'easeOutBack')
    ]);

    // Fade out at end
    layer.addTrack('opacity', [
      new Keyframe(0, 0),
      new Keyframe(start, 0),
      new Keyframe(start + 0.15, 1, 'easeOutExpo'),
      new Keyframe(0.7, 1),
      new Keyframe(0.85, 0, 'easeInQuad')
    ]);

    comp.addLayer(layer);
  });

  // ===== Scene 3: Typewriter effect (3.5-5.5s) =====
  const sentences = [
    'Write HTML.',
    'Render frames.',
    'Encode video.',
    'Ship content.'
  ];

  sentences.forEach((sentence, i) => {
    const layer = new Layer(`sentence-${i}`);
    layer.addTrack('type', [new Keyframe(0, 'text')]);
    layer.addTrack('text', [new Keyframe(0, '')]); // Will animate via custom logic
    layer.addTrack('font', [new Keyframe(0, '500 48px ui-monospace, SFMono-Regular, Menlo, monospace')]);
    layer.addTrack('fill', [new Keyframe(0, { r: 200, g: 220, b: 255 })]);
    layer.addTrack('x', [new Keyframe(0, centerX)]);
    layer.addTrack('y', [new Keyframe(0, centerY - 60 + i * 70)]);
    layer.addTrack('align', [new Keyframe(0, 'center')]);
    layer.addTrack('baseline', [new Keyframe(0, 'middle')]);

    const start = 0.5 + i * 0.4;
    layer.addTrack('opacity', [
      new Keyframe(0, 0),
      new Keyframe(start, 1, 'easeOutQuad')
    ]);

    // Store sentence for custom rendering
    layer._sentence = sentence;
    layer._start = start;
    layer._charDuration = 0.03;

    comp.addLayer(layer);
  });

  // Cursor for typewriter
  const cursor = new Layer('cursor');
  cursor.addTrack('type', [new Keyframe(0, 'text')]);
  cursor.addTrack('text', [new Keyframe(0, '|')]);
  cursor.addTrack('font', [new Keyframe(0, '500 48px ui-monospace, SFMono-Regular, Menlo, monospace')]);
  cursor.addTrack('fill', [new Keyframe(0, { r: 255, g: 180, b: 80 })]);
  cursor.addTrack('x', [new Keyframe(0, centerX)]);
  cursor.addTrack('y', [new Keyframe(0, centerY - 60)]);
  cursor.addTrack('align', [new Keyframe(0, 'center')]);
  cursor.addTrack('baseline', [new Keyframe(0, 'middle')]);
  cursor.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.5, 1),
    new Keyframe(2.1, 1),
    new Keyframe(2.2, 0)
  ]);
  // Blink
  for (let t = 0.5; t < 2.1; t += 0.12) {
    cursor.addTrack('opacity', [
      new Keyframe(t, 1),
      new Keyframe(t + 0.06, 0),
      new Keyframe(t + 0.12, 1)
    ]);
  }
  comp.addLayer(cursor);

  // ===== Scene 4: Feature list (5.5-7s) =====
  const features = [
    'Timeline & Keyframes',
    '20+ Easing Functions',
    'Shapes, Text, Images',
    'Canvas 2D + WebGL Ready',
    'FFmpeg MP4 Export'
  ];

  features.forEach((feat, i) => {
    const layer = new Layer(`feature-${i}`);
    layer.addTrack('type', [new Keyframe(0, 'text')]);
    layer.addTrack('text', [new Keyframe(0, `✓ ${feat}`)]);
    layer.addTrack('font', [new Keyframe(0, '400 32px system-ui, sans-serif')]);
    layer.addTrack('fill', [new Keyframe(0, { r: 160, g: 210, b: 255 })]);
    layer.addTrack('x', [new Keyframe(0, centerX - 300)]);
    layer.addTrack('y', [new Keyframe(0, centerY - 80 + i * 50)]);
    layer.addTrack('align', [new Keyframe(0, 'left')]);
    layer.addTrack('baseline', [new Keyframe(0, 'middle')]);

    const start = 0.75 + i * 0.12;
    layer.addTrack('opacity', [
      new Keyframe(0, 0),
      new Keyframe(start, 0),
      new Keyframe(start + 0.15, 1, 'easeOutExpo')
    ]);
    layer.addTrack('x', [
      new Keyframe(0, centerX - 400),
      new Keyframe(start, centerX - 400),
      new Keyframe(start + 0.2, centerX - 300, 'easeOutBack')
    ]);

    // Checkmark animation
    const check = new Layer(`check-${i}`);
    check.addTrack('type', [new Keyframe(0, 'text')]);
    check.addTrack('text', [new Keyframe(0, '✓')]);
    check.addTrack('font', [new Keyframe(0, '700 32px system-ui, sans-serif')]);
    check.addTrack('fill', [new Keyframe(0, { r: 76, g: 200, b: 120 })]);
    check.addTrack('x', [new Keyframe(0, centerX - 340)]);
    check.addTrack('y', [new Keyframe(0, centerY - 80 + i * 50)]);
    check.addTrack('align', [new Keyframe(0, 'center')]);
    check.addTrack('baseline', [new Keyframe(0, 'middle')]);
    check.addTrack('opacity', [
      new Keyframe(0, 0),
      new Keyframe(start + 0.1, 0),
      new Keyframe(start + 0.25, 1, 'easeOutBack')
    ]);
    check.addTrack('scale', [
      new Keyframe(0, 0),
      new Keyframe(start + 0.1, 0),
      new Keyframe(start + 0.2, 1.4, 'easeOutBack'),
      new Keyframe(start + 0.3, 1, 'easeInOutQuad')
    ]);
    comp.addLayer(check);

    comp.addLayer(layer);
  });

  // ===== Scene 5: Outro (7-8s) =====
  const outro = new Layer('outro');
  outro.addTrack('type', [new Keyframe(0, 'text')]);
  outro.addTrack('text', [new Keyframe(0, 'mini-frames.dev')]);
  outro.addTrack('font', [new Keyframe(0, '500 42px system-ui, sans-serif')]);
  outro.addTrack('fill', [new Keyframe(0, { r: 140, g: 160, b: 190 })]);
  outro.addTrack('x', [new Keyframe(0, centerX)]);
  outro.addTrack('y', [new Keyframe(0, centerY + 120)]);
  outro.addTrack('align', [new Keyframe(0, 'center')]);
  outro.addTrack('baseline', [new Keyframe(0, 'middle')]);
  outro.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.9, 0),
    new Keyframe(0.95, 1, 'easeOutQuad')
  ]);
  comp.addLayer(outro);

  // Final logo mark
  const mark = new Layer('mark');
  mark.addTrack('type', [new Keyframe(0, 'circle')]);
  mark.addTrack('fill', [new Keyframe(0, { r: 255, g: 140, b: 60 })]);
  mark.addTrack('x', [new Keyframe(0, centerX)]);
  mark.addTrack('y', [new Keyframe(0, centerY - 200)]);
  mark.addTrack('r', [new Keyframe(0, 40)]);
  mark.addTrack('opacity', [
    new Keyframe(0, 0),
    new Keyframe(0.88, 0),
    new Keyframe(0.92, 1, 'easeOutBack')
  ]);
  mark.addTrack('scale', [
    new Keyframe(0, 0),
    new Keyframe(0.88, 0),
    new Keyframe(0.92, 1.2, 'easeOutBack'),
    new Keyframe(0.96, 1, 'easeInOutQuad')
  ]);
  comp.addLayer(mark);

  // ===== Background particles (throughout) =====
  for (let i = 0; i < 40; i++) {
    const p = new Layer(`particle-${i}`);
    const x = Math.random() * 1920;
    const y = Math.random() * 1080;
    const size = 1 + Math.random() * 3;
    const color = Math.random() > 0.5
      ? { r: 255, g: 140, b: 60, a: 0.3 }
      : { r: 80, g: 180, b: 255, a: 0.3 };
    const driftX = (Math.random() - 0.5) * 300;
    const driftY = -100 - Math.random() * 400;
    const delay = Math.random() * 0.5;
    const dur = 4 + Math.random() * 4;

    p.addTrack('type', [new Keyframe(0, 'circle')]);
    p.addTrack('fill', [new Keyframe(0, color)]);
    p.addTrack('r', [new Keyframe(0, size)]);
    p.addTrack('x', [
      new Keyframe(0, x),
      new Keyframe(1, x + driftX, 'linear')
    ]);
    p.addTrack('y', [
      new Keyframe(0, y),
      new Keyframe(1, y + driftY, 'easeOutQuad')
    ]);
    p.addTrack('opacity', [
      new Keyframe(0, 0),
      new Keyframe(delay, Math.random() * 0.4 + 0.1, 'easeOutQuad'),
      new Keyframe(0.8, Math.random() * 0.4 + 0.1),
      new Keyframe(1, 0, 'easeInQuad')
    ]);
    comp.addLayer(p);
  }

  return comp;
}