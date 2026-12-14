import { Composition, Layer, kf } from '../src/core/types.js';
import { linearGradient } from '../src/core/helpers.js';

/**
 * Parametric quote card. Accepts props from `mf batch` rows:
 * { text, author, color1, color2 }
 */
export default function createComposition(props = {}) {
  const text = props.text || 'Stay hungry, stay foolish.';
  const author = props.author || 'Anonymous';
  const c1 = props.color1 || '#667eea';
  const c2 = props.color2 || '#764ba2';

  const comp = new Composition({
    width: 1080, height: 1920, fps: 30, duration: 3,
    backgroundColor: { r: 10, g: 10, b: 16 }
  });

  const bg = new Layer('bg');
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('fill', [kf(0, linearGradient([[0, c1], [1, c2]], 60))]);
  bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, 1080)]); bg.addTrack('h', [kf(0, 1920)]);
  bg.depth = 0;
  comp.addLayer(bg);

  const q = new Layer('quote');
  q.addTrack('type', [kf(0, 'text')]);
  q.addTrack('text', [kf(0, `"${text}"`)]);
  q.addTrack('font', [kf(0, '700 72px system-ui, sans-serif')]);
  q.addTrack('fill', [kf(0, { r: 255, g: 255, b: 255 })]);
  q.addTrack('x', [kf(0, 540)]);
  q.addTrack('y', [kf(0, 900)]);
  q.addTrack('align', [kf(0, 'center')]);
  q.addTrack('baseline', [kf(0, 'middle')]);
  q.addTrack('maxWidth', [kf(0, 900)]);
  q.addTrack('lineHeight', [kf(0, 1.3)]);
  q.addTrack('opacity', [kf(0, 0), kf(0.3, 1, 'easeOutQuad')]);
  q.addTrack('scale', [kf(0, 0.9), kf(0.4, 1, 'easeOutBack')]);
  comp.addLayer(q);

  const a = new Layer('author');
  a.addTrack('type', [kf(0, 'text')]);
  a.addTrack('text', [kf(0, `— ${author}`)]);
  a.addTrack('font', [kf(0, '400 40px system-ui, sans-serif')]);
  a.addTrack('fill', [kf(0, { r: 255, g: 255, b: 255, a: 0.8 })]);
  a.addTrack('x', [kf(0, 540)]);
  a.addTrack('y', [kf(0, 1200)]);
  a.addTrack('align', [kf(0, 'center')]);
  a.addTrack('opacity', [kf(0, 0), kf(0.5, 0), kf(0.7, 1, 'easeOutQuad')]);
  comp.addLayer(a);

  return comp;
}