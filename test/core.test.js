import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  Easing, Track, Layer, Composition, kf, parseColor, svg,
  linearGradient, radialGradient, stagger, riseIn, splitText,
  fitText, measureText, rand, noise, counter, loop, PRESETS, getPreset,
} from 'mini-frames';

test('easing endpoints stay 0 → 1', () => {
  for (const [name, fn] of Object.entries(Easing)) {
    assert.ok(Math.abs(fn(0)) < 1e-9, `${name}(0) = ${fn(0)}`);
    assert.ok(Math.abs(fn(1) - 1) < 1e-9, `${name}(1) = ${fn(1)}`);
  }
});

test('track interpolates numbers and honours easing', () => {
  const t = new Track('x', [kf(0, 0), kf(1, 100)]);
  assert.equal(t.getValue(0), 0);
  assert.equal(t.getValue(0.5), 50);
  assert.equal(t.getValue(2), 100);
  // Easing written on the destination keyframe applies to that segment.
  const eased = new Track('x', [kf(0, 0), kf(1, 100, 'easeInQuad')]);
  assert.equal(eased.getValue(0.5), 25);
  // ...and easing on the starting keyframe still works for older files.
  const legacy = new Track('x', [kf(0, 0, 'easeInQuad'), kf(1, 100)]);
  assert.equal(legacy.getValue(0.5), 25);
});

test('track interpolates colors and points', () => {
  const c = new Track('fill', [kf(0, '#000000'), kf(1, '#ffffff')]);
  assert.equal(c.getValue(0.5), '#808080');
  const p = new Track('pos', [kf(0, { x: 0, y: 10 }), kf(1, { x: 10, y: 20 })]);
  assert.deepEqual(p.getValue(0.5), { x: 5, y: 15 });
});

test('gradient stops and geometry interpolate instead of snapping', () => {
  const g0 = linearGradient([[0, '#ff0000'], [1, '#0000ff']], 0);
  const g1 = linearGradient([[0, '#00ff00'], [1, '#ffffff']], 180);
  const t = new Track('fill', [kf(0, g0), kf(1, g1)]);
  const mid = t.getValue(0.5);
  assert.equal(mid.angle, 90);
  assert.equal(mid.stops[0][1], '#808000');
  assert.equal(mid.stops[1][1], '#8080ff');
  assert.notDeepEqual(t.getValue(0.4), t.getValue(0.6));
});

test('radial gradients interpolate centre and radius', () => {
  const t = new Track('fill', [
    kf(0, radialGradient([[0, 'rgba(0,245,212,0.22)'], [1, 'rgba(0,245,212,0)']], { cx: 0.5, cy: 0.5, r1: 0.5 })),
    kf(1, radialGradient([[0, '#000'], [1, '#fff']], { cx: 0.1, cy: 0.9, r1: 0.9 })),
  ]);
  const mid = t.getValue(0.5);
  assert.equal(mid.cx, 0.3);
  assert.equal(mid.cy, 0.7);
  assert.equal(mid.r1, 0.7);
});

test('gradients with different stop counts snap', () => {
  const a = linearGradient([[0, '#000'], [1, '#fff']]);
  const b = linearGradient([[0, '#000'], [0.5, '#f00'], [1, '#fff']]);
  const t = new Track('fill', [kf(0, a), kf(1, b)]);
  assert.equal(t.getValue(0.2), a);
  assert.equal(t.getValue(0.8), b);
});

test('parseColor handles hex, short hex and rgba()', () => {
  assert.deepEqual(parseColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseColor('#00f5d4'), { r: 0, g: 245, b: 212, a: 1 });
  assert.deepEqual(parseColor('rgba(10, 20, 30, 0.5)'), { r: 10, g: 20, b: 30, a: 0.5 });
  assert.equal(parseColor('not-a-color'), null);
  assert.equal(parseColor(12), null);
});

test('rand is deterministic and in range; noise stays a function', () => {
  assert.equal(rand(7), rand(7));
  assert.notEqual(rand(7), rand(8));
  for (let i = 0; i < 50; i++) {
    const v = rand(i);
    assert.ok(v >= 0 && v < 1, `rand(${i}) = ${v}`);
  }
  assert.equal(typeof noise(3), 'function');
  assert.ok(Number.isFinite(noise(3)(0.25)));
  // Accidental numeric use coerces instead of producing NaN.
  assert.ok(Number.isFinite(noise(3) * 100));
});

test('counter and loop produce the expected values', () => {
  assert.equal(counter(0, 10)(0.5), 5);
  assert.equal(counter(0, 10, { round: 0 })(0.55), 6);
  assert.equal(counter(0, 10, { round: 0 })(0.5), 5);
  assert.equal(counter(0, 9, { prefix: '$', round: 1 })(2 / 3), '$6');
  const l = loop('pingpong');
  assert.equal(l(0), 0);
  assert.equal(l(0.25), 0.5);
  assert.equal(l(0.5), 1);
  assert.equal(l(0.75), 0.5);
});

test('stagger offsets keyframe times, riseIn preserves line positions', () => {
  const mk = () => {
    const l = new Layer('l');
    l.addTrack('y', [kf(0, 100)]);
    return l;
  };
  const a = mk(), b = mk();
  stagger([a, b], 'rotation', [kf(0, 0), kf(0.4, 1)], { each: 0.1 });
  assert.equal(a.tracks.at(-1).keyframes[1].time, 0.4);
  assert.equal(b.tracks.at(-1).keyframes[1].time, 0.5);

  const parts = splitText('ONE\nTWO', { by: 'word', font: '700 80px system-ui', x: 100, y: 100 });
  const rest = parts.map((p) => p.getStyle(1).y);
  riseIn(parts, { distance: 60, each: 0.1 });
  parts.forEach((p, i) => assert.equal(p.getStyle(1).y, rest[i]));
  assert.ok(parts[0].getStyle(0).y > rest[0]);
});

test('fitText and measureText respect the box', () => {
  const font = fitText('SATU FILE UNTUK SEMUA VIDEO', { font: '900 120px system-ui', maxWidth: 800, maxHeight: 400, wrap: false });
  const m = measureText('SATU FILE UNTUK SEMUA VIDEO', font);
  assert.ok(m.width <= 800, `width ${m.width}`);
  assert.ok(m.size <= 120);
});

test('presets map orientation correctly', () => {
  assert.deepEqual([getPreset('reel').width, getPreset('reel').height], [1080, 1920]);
  assert.deepEqual([getPreset('shorts').width, getPreset('shorts').height], [1080, 1920]);
  assert.deepEqual([getPreset('youtube').width, getPreset('youtube').height], [1920, 1080]);
  assert.ok(PRESETS.square);
});

test('svg layers render inline markup and files', async () => {
  const { renderStill } = await import('mini-frames');
  const comp = new Composition({ width: 100, height: 100, fps: 10, duration: 1, backgroundColor: '#000' });
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#ff0000"/></svg>`;
  comp.addLayer(svg(markup, { x: 0, y: 0, w: 100, h: 100 }));
  const png = await renderStill(comp, 0);
  const img = await loadImage(png);
  const ctx = createCanvas(100, 100).getContext('2d');
  ctx.drawImage(img, 0, 0);
  const [r, g, b] = ctx.getImageData(50, 50, 1, 1).data;
  assert.ok(r > 200 && g < 40 && b < 40, `pixel ${r},${g},${b}`);

  const fromFile = new Composition({ width: 100, height: 100, fps: 10, duration: 1, backgroundColor: '#000' });
  fromFile.addLayer(svg('assets/logo.svg', { x: 0, y: 0, w: 100, h: 100 }));
  const logoPng = await renderStill(fromFile, 0);
  const logoImg = await loadImage(logoPng);
  ctx.clearRect(0, 0, 100, 100);
  ctx.drawImage(logoImg, 0, 0);
  const data = ctx.getImageData(0, 0, 100, 100).data;
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 90) lit++;
  assert.ok(lit > 100, `lit pixels ${lit}`);
});

test('radial gradients are centred on the shape, not the canvas origin', async () => {
  const { renderStill } = await import('mini-frames');
  const comp = new Composition({ width: 200, height: 200, fps: 10, duration: 1, backgroundColor: '#000' });
  const c = new Layer('c');
  c.addTrack('type', [kf(0, 'circle')]);
  c.addTrack('x', [kf(0, 140)]);
  c.addTrack('y', [kf(0, 140)]);
  c.addTrack('r', [kf(0, 50)]);
  c.addTrack('fill', [kf(0, radialGradient([[0, '#fff'], [1, '#000']], { cx: 0.5, cy: 0.5, r1: 0.5 }))]);
  comp.addLayer(c);
  const png = await renderStill(comp, 0);
  const img = await loadImage(png);
  const ctx = createCanvas(200, 200).getContext('2d');
  ctx.drawImage(img, 0, 0);
  const centre = ctx.getImageData(140, 140, 1, 1).data[0];
  const nearEdge = ctx.getImageData(193, 140, 1, 1).data[0];
  assert.ok(centre > 200, `centre bright ${centre}`);
  assert.ok(nearEdge < 60, `edge dark ${nearEdge}`);
});

test('layers with non-finite values are skipped, not fatal', async () => {
  const { renderStill } = await import('mini-frames');
  const comp = new Composition({ width: 64, height: 64, fps: 10, duration: 1, backgroundColor: '#000' });
  const bad = new Layer('bad');
  bad.addTrack('type', [kf(0, 'circle')]);
  bad.addTrack('x', [kf(0, NaN)]);
  bad.addTrack('y', [kf(0, 32)]);
  bad.addTrack('r', [kf(0, 10)]);
  comp.addLayer(bad);
  const good = new Layer('good');
  good.addTrack('type', [kf(0, 'circle')]);
  good.addTrack('x', [kf(0, 32)]);
  good.addTrack('y', [kf(0, 32)]);
  good.addTrack('r', [kf(0, 10)]);
  good.addTrack('fill', [kf(0, '#0f0')]);
  comp.addLayer(good);
  const out = await renderStill(comp, 0.5);
  assert.ok(Buffer.isBuffer(out) && out.length > 0);
});

/* ------------------------------------------------------------------ *
 * 3D: projection + painter
 * ------------------------------------------------------------------ */

test('projectPoint maps world space to screen space', async () => {
  const { makeCamera, projectPoint } = await import('mini-frames');
  const W = 100, H = 100;
  const cam = makeCamera({ x: 0, y: 0, z: 6, fov: 50 });
  const centre = projectPoint([0, 0, 0], cam, W, H);
  assert.ok(centre.visible);
  assert.ok(Math.abs(centre.x - 50) < 1e-6 && Math.abs(centre.y - 50) < 1e-6);
  assert.ok(Math.abs(centre.depth - 6) < 1e-6);

  // +x pushes right, +y pushes up (screen y grows downwards).
  const right = projectPoint([1, 0, 0], cam, W, H);
  const up = projectPoint([0, 1, 0], cam, W, H);
  assert.ok(right.x > 50 && up.y < 50, `${right.x} ${up.y}`);

  // Same x at twice the distance sits halfway to the centre.
  const far = projectPoint([2, 0, 0], makeCamera({ x: 0, y: 0, z: 12, fov: 50 }), W, H);
  assert.ok(Math.abs(far.x - 50 - (right.x - 50)) < 1e-6);

  // Behind the camera and past the far plane are not visible.
  assert.equal(projectPoint([0, 0, 10], cam, W, H).visible, false);
  assert.equal(projectPoint([0, 0, -500], cam, W, H).visible, false);
});

test('scene3d paints a lit cube and respects culling', async () => {
  const { renderStill, scene3d, box } = await import('mini-frames');
  const make = (cull) => {
    const comp = new Composition({ width: 120, height: 120, fps: 10, duration: 1, backgroundColor: '#000000' });
    const s = scene3d([box({ w: 2, h: 2, d: 2, color: '#00F5D4' })], {
      camera: { x: 0, y: 0, z: 4.4, fov: 50 },
      light: [0.3, 0.8, 0.5],
      cull,
    });
    comp.addLayer(s);
    return comp;
  };

  const lit = async (comp) => {
    const png = await renderStill(comp, 0.5);
    const img = await loadImage(png);
    const ctx = createCanvas(120, 120).getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, 120, 120).data;
    let bright = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 40) bright++;
    return bright;
  };

  const withCull = await lit(make(true));
  assert.ok(withCull > 600, `culled cube pixels ${withCull}`);
  // Culling must never show *more* than the uncalled painter (back faces).
  assert.ok(withCull <= (await lit(make(false))) + 1);
});

/* ------------------------------------------------------------------ *
 * motion: Framer-style variants
 * ------------------------------------------------------------------ */

const comp1s = () => new Composition({ width: 200, height: 200, fps: 10, duration: 1, backgroundColor: '#000' });

const boxLayer = (name, props = {}) => {
  const l = new Layer(name);
  for (const [k, v] of Object.entries({ type: 'rect', w: 40, h: 40, fill: '#fff', ...props })) {
    l.addTrack(k, [kf(0, v)]);
  }
  return l;
};

test('motion treats x/y as offsets and keeps the authored layout', async () => {
  const { motion } = await import('mini-frames');
  const comp = comp1s();
  const l = boxLayer('box', { x: 100, y: 120 });
  motion(l, {
    variants: {
      hidden: { opacity: 0, x: -50, y: 30, scale: 0.5 },
      visible: { opacity: 1, x: 0, y: 0, scale: 1 },
    },
    initial: 'hidden',
    animate: 'visible',
    transition: { type: 'tween', duration: 0.5, easing: 'linear' },
  });
  comp.addLayer(l);

  const at = (s) => l.getStyle(s);
  assert.equal(at(0).x, 50);
  assert.equal(at(0).y, 150);
  assert.equal(at(0).opacity, 0);
  assert.equal(at(1).x, 100);
  assert.equal(at(1).y, 120);
  assert.equal(at(1).opacity, 1);
  assert.equal(at(1).scale, 1);
  const mid = at(0.25);
  assert.ok(mid.x > 50 && mid.x < 100, `mid x ${mid.x}`);
  assert.ok(mid.opacity > 0 && mid.opacity < 1, `mid opacity ${mid.opacity}`);
});

test('motion clamps opacity and resolves seconds against the layer window', async () => {
  const { motion, scene } = await import('mini-frames');
  const comp = new Composition({ width: 200, height: 200, fps: 10, duration: 10, backgroundColor: '#000' });
  const l = boxLayer('box');
  // A 2s window: a 0.4s tween covers the first 20% of the window.
  const s = scene('s', [l], { start: 2, end: 4 });
  motion(l, {
    variants: { a: { opacity: 0 }, b: { opacity: 1 } },
    initial: 'a',
    animate: 'b',
    transition: { type: 'tween', duration: 0.4, easing: 'linear' },
  });
  comp.addLayer(s);

  // The scene maps its 2s window onto 0-1 for children, so 0.4s is 0.2 local.
  assert.equal(l.getStyle(0).opacity, 0);
  assert.ok(Math.abs(l.getStyle(0.1).opacity - 0.5) < 1e-9);
  assert.equal(l.getStyle(0.5).opacity, 1);
  assert.equal(l.getStyle(1).opacity, 1);
});

test('staggerMotion offsets each layer, presence exits before the window ends', async () => {
  const { motion, staggerMotion, presence } = await import('mini-frames');
  const comp = comp1s();
  const layers = [0, 1, 2].map((i) => boxLayer(`d${i}`, { x: 20 + i * 60, y: 100 }));
  staggerMotion(layers, {
    variants: { hidden: { opacity: 0 }, visible: { opacity: 1 } },
    initial: 'hidden',
    animate: 'visible',
    transition: { type: 'tween', duration: 0.2, easing: 'linear' },
    delay: 0.1,
    stagger: 0.1,
  });
  layers.forEach((l) => comp.addLayer(l));

  assert.equal(layers[0].getStyle(0).opacity, 0);
  assert.ok(layers[0].getStyle(0.2).opacity > 0, 'first started');
  assert.equal(layers[2].getStyle(0.2).opacity, 0, 'last still waiting');
  assert.equal(layers[2].getStyle(0.9).opacity, 1);

  // Exit: 0.2s long, ending 0.1s before the window closes. The entrance is
  // preserved because motion() and presence() compose on the same property.
  const p = boxLayer('p', { x: 100, y: 100 });
  motion(p, {
    variants: { hidden: { opacity: 0, y: 40 }, visible: { opacity: 1, y: 0 } },
    initial: 'hidden',
    animate: 'visible',
    transition: { type: 'tween', duration: 0.2, easing: 'linear' },
  });
  presence(p, {
    variants: { visible: { opacity: 1, y: 0 }, gone: { opacity: 0, y: -40 } },
    animate: 'visible',
    exit: 'gone',
    transition: { type: 'tween', duration: 0.2, easing: 'linear' },
    at: 0.1,
  });
  comp.addLayer(p);

  assert.equal(p.getStyle(0).opacity, 0);
  assert.ok(Math.abs(p.getStyle(0.4).opacity - 1) < 1e-9);
  assert.ok(p.getStyle(0.8).opacity > 0 && p.getStyle(0.8).opacity < 1, 'exiting midway');
  assert.ok(Math.abs(p.getStyle(0.9).opacity) < 1e-9);
  assert.ok(Math.abs(p.getStyle(0.9).y - 60) < 1e-9);
});

test('useTransform reads another track', async () => {
  const { motion, useTransform } = await import('mini-frames');
  const comp = comp1s();
  const src = boxLayer('src');
  motion(src, {
    variants: { a: { opacity: 0 }, b: { opacity: 1 } },
    initial: 'a',
    animate: 'b',
    transition: { type: 'tween', duration: 1, easing: 'linear' },
  });
  comp.addLayer(src);
  const bar = boxLayer('bar', { w: 0 });
  const track = src.tracks.find((t) => t.property === 'opacity');
  bar.addExpr('w', useTransform(track, (v) => v * 100));
  comp.addLayer(bar);
  assert.equal(bar.getStyle(0.5).w, 50);
  assert.equal(bar.getStyle(1).w, 100);
});

test('orbit returns deterministic camX/camY/camZ expressions', async () => {
  const { orbit, scene3d } = await import('mini-frames');
  const cam = orbit({ radius: 5, speed: 1, height: 2, target: [1, 0, -1] });
  assert.ok(Math.abs(cam.camX(0) - 6) < 1e-9);
  assert.ok(Math.abs(cam.camY(0) - 2) < 1e-9);
  assert.ok(Math.abs(cam.camZ(0) - (-1)) < 1e-9);
  assert.ok(Math.abs(cam.camX(0.25) - 1) < 1e-9);
  assert.ok(Math.abs(cam.camZ(0.25) - 4) < 1e-9);

  const s = scene3d([], { camera: { x: cam.camX, y: cam.camY, z: cam.camZ } });
  const comp = comp1s();
  comp.addLayer(s);
  assert.ok(Math.abs(s.getStyle(0.25).camX - 1) < 1e-9);
  assert.ok(Math.abs(s.getStyle(0.25).camZ - 4) < 1e-9);
});

test('scene3d axes option draws X/Y/Z debug lines', async () => {
  const { scene3d, drawFrame } = await import('mini-frames');
  const comp = new Composition({ width: 120, height: 120, fps: 10, duration: 1, backgroundColor: '#000' });
  comp.addLayer(scene3d([], { axes: 2, camera: { x: 2, y: 2, z: 5 } }));
  const canvas = createCanvas(120, 120);
  await drawFrame(canvas.getContext('2d'), comp, 0);
  const data = canvas.getContext('2d').getImageData(0, 0, 120, 120).data;
  let hasRed = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 150 && data[i + 1] < 100 && data[i + 2] < 100) {
      hasRed = true;
      break;
    }
  }
  assert.ok(hasRed, 'axes should draw red X-axis line');
});

test('MOTION_PRESETS includes gentle and whip', async () => {
  const { MOTION_PRESETS } = await import('mini-frames');
  assert.equal(MOTION_PRESETS.gentle.type, 'spring');
  assert.equal(MOTION_PRESETS.whip.type, 'spring');
  assert.ok(MOTION_PRESETS.whip.stiffness > MOTION_PRESETS.gentle.stiffness);
});
