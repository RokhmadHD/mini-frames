// 3D without WebGL: pinhole projection painted on Canvas 2D.
// Run: npx mf render examples/three3d.composition.js -o output/three3d --preset reel
import {
  Composition, Layer, kf, expr, scene3d, box, grid3d, points3d, plane3d, line3d,
  linearGradient, radialGradient,
} from 'mini-frames';

const W = 1080, H = 1920;
const MINT = '#00F5D4';
const VIOLET = '#7B2CBF';

function background(comp) {
  const bg = new Layer('bg');
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('x', [kf(0, 0)]);
  bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, W)]);
  bg.addTrack('h', [kf(0, H)]);
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#18213a'], [1, '#05070c']], { cx: 0.5, cy: 0.42, r1: 0.95 }))]);
  comp.addLayer(bg);
}

export default function createComposition() {
  const comp = new Composition({ width: W, height: H, fps: 30, duration: 7, backgroundColor: '#05070c' });
  background(comp);

  // Geometry is plain data: custom meshes, boxes, planes, polylines, grids,
  // seeded point clouds. Every object takes position/rotation in world space.
  const scene = scene3d([
    grid3d({ size: 16, divisions: 16, color: 'rgba(0,245,212,0.28)', y: -1.6 }),

    // The hero cube: solid faces, mint, with a thin frosty edge.
    box({
      w: 2.1, h: 2.1, d: 2.1, color: MINT,
      stroke: 'rgba(234,246,255,0.55)', strokeWidth: 2,
    }),

    // A wireframe satellite cube orbiting behind it.
    box({
      w: 1.2, h: 1.2, d: 1.2, color: VIOLET, wireframe: true,
      position: [-2.0, 1.0, -1.8],
    }),

    // Flat quad used as a "sign" in 3D space.
    plane3d({
      w: 1.8, h: 2.6, color: 'rgba(123,44,191,0.75)',
      position: [2.2, 0.5, -3.0], rotation: [0, -0.5, 0.08],
    }),

    // Depth cue: a polyline loop far away.
    line3d(
      Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return [Math.cos(a) * 6.2, Math.sin(a) * 1.4 + 2.6, Math.sin(a) * 6.2];
      }),
      { color: 'rgba(0,245,212,0.35)', width: 2, closed: true },
    ),

    points3d({ count: 240, spread: 14, seed: 11, color: 'rgba(159,176,199,0.65)', size: 3 }),
  ], {
    camera: { x: 0, y: 1.7, z: 11.5, targetY: 0.35, fov: 44 },
    rotate: { x: 0.16 },
    light: [0.35, 0.85, 0.55],
    fog: { color: '#05070c', near: 7, far: 24 },
    cull: true,
  });

  // Everything is a normal track: seconds/0-1 as usual, and `expr` works too.
  scene.addExpr('rotateY', expr((t) => t * Math.PI * 2));
  scene.addExpr('camY', expr((t) => 1.7 + Math.sin(t * Math.PI * 2) * 0.45));
  scene.addTrack('camZ', [kf(0, 13.5), kf(1, 9.2, 'easeInOutQuad')]);
  comp.addLayer(scene);

  // Subtle gradient wash keeps the horizon readable on phones.
  const wash = new Layer('wash');
  wash.addTrack('type', [kf(0, 'rect')]);
  wash.addTrack('x', [kf(0, 0)]);
  wash.addTrack('y', [kf(0, 1200)]);
  wash.addTrack('w', [kf(0, W)]);
  wash.addTrack('h', [kf(0, 720)]);
  wash.addTrack('fill', [kf(0, linearGradient([[0, 'rgba(5,7,12,0)'], [1, 'rgba(5,7,12,0.85)']], 90))]);
  comp.addLayer(wash);

  // A 2D caption on top, so the 3D layer behaves like any other layer.
  const caption = new Layer('caption');
  caption.addTrack('type', [kf(0, 'text')]);
  caption.addTrack('text', [kf(0, '3D tanpa WebGL')]);
  caption.addTrack('font', [kf(0, '800 54px system-ui, sans-serif')]);
  caption.addTrack('fill', [kf(0, 'rgba(234,246,255,0.92)')]);
  caption.addTrack('x', [kf(0, W / 2)]);
  caption.addTrack('y', [kf(0, 1690)]);
  caption.addTrack('align', [kf(0, 'center')]);
  caption.addTrack('opacity', [kf(0, 0), kf(0.08, 0), kf(0.16, 1, 'easeOutExpo'), kf(0.94, 1), kf(1, 0)]);
  comp.addLayer(caption);

  comp.addEffect('vignette', { strength: 0.45 });

  return comp;
}
