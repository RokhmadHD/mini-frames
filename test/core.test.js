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
