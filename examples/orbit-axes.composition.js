import {
  Composition, Layer, kf, scene3d, box, grid3d, orbit, motion,
} from '../src/core/index.js';

export default function create() {
  const comp = new Composition({
    width: 1080,
    height: 1920,
    fps: 30,
    duration: 4,
    backgroundColor: '#0b0e14',
  });

  const cam = orbit({ radius: 6, speed: 0.5, height: 2.2 });
  const scene = scene3d([
    grid3d({ size: 8, divisions: 8, color: '#1f2937', y: -1 }),
    box({ size: 1.6, color: '#38bdf8', stroke: '#e0f2fe', strokeWidth: 2 }),
  ], {
    camera: { x: cam.camX, y: cam.camY, z: cam.camZ },
    axes: 2.5,
    cull: true,
  });
  comp.addLayer(scene);

  const badge = new Layer('badge');
  badge.addTrack('type', [kf(0, 'text')]);
  badge.addTrack('text', [kf(0, 'ORBIT + AXES')]);
  badge.addTrack('x', [kf(0, 540)]);
  badge.addTrack('y', [kf(0, 220)]);
  badge.addTrack('fontSize', [kf(0, 48)]);
  badge.addTrack('color', [kf(0, '#f8fafc')]);
  badge.addTrack('align', [kf(0, 'center')]);
  motion(badge, {
    variants: {
      hidden: { opacity: 0, y: -30, scale: 0.9 },
      visible: { opacity: 1, y: 0, scale: 1 },
    },
    initial: 'hidden',
    animate: 'visible',
    transition: 'whip',
    delay: 0.2,
  });
  comp.addLayer(badge);

  return comp;
}
