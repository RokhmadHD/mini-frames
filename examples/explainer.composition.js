// vid-portrait.js — "Video itu cuma kode." (explainer mini-frames, 60 detik, 1080x1920 @30fps)
import { Composition, Layer, kf } from '../src/core/types.js';
import { expr, linearGradient, radialGradient } from '../src/core/helpers.js';

export default function createComposition() {
  const W = 1080, H = 1920, CX = W / 2, CY = H / 2, D = 60;
  const T = (s) => s / D;                       // detik -> t ternormalisasi (0..1)
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  const ACC1 = '#7c5cff', ACC2 = '#00e5c3';
  const WHITE = { r: 240, g: 244, b: 255 };
  const MUTED = { r: 150, g: 160, b: 200 };
  const SANS = 'system-ui, sans-serif';
  const MONO = 'ui-monospace, Menlo, Consolas, monospace';
  const GRAD = linearGradient([[0, ACC1], [1, ACC2]], 0);

  const comp = new Composition({ width: W, height: H, fps: 30, duration: D, backgroundColor: '#0a0a12' });

  // ---------- helpers ----------
  const fade = (s0, s1, fin = 0.6, fout = 0.5) => [
    kf(T(s0), 0),
    kf(T(s0 + fin), 1, 'easeOutExpo'),
    kf(T(s1 - fout), 1),
    kf(T(s1), 0, 'easeInQuad'),
  ];

  const text = (name, str, o) => {
    const l = new Layer(name, [], { depth: o.depth ?? 0.8 });
    l.addTrack('type', [kf(0, 'text')]);
    if (o.expr) l.addExpr('text', o.expr); else l.addTrack('text', [kf(0, str)]);
    l.addTrack('font', [kf(0, o.font)]);
    l.addTrack('fill', [kf(0, o.fill ?? WHITE)]);
    l.addTrack('align', [kf(0, o.align ?? 'center')]);
    l.addTrack('baseline', [kf(0, 'middle')]);
    if (o.maxWidth) l.addTrack('maxWidth', [kf(0, o.maxWidth)]);
    l.addTrack('x', [kf(0, o.x)]);
    l.addTrack('y', [kf(T(o.s0), o.y + (o.rise ?? 40)), kf(T(o.s0 + 0.8), o.y, 'easeOutExpo')]);
    l.addTrack('opacity', fade(o.s0, o.s1, o.fin, o.fout));
    if (o.pop) l.addTrack('scale', [kf(T(o.s0), 0.75), kf(T(o.s0 + 0.9), 1, 'easeOutBack')]);
    comp.addLayer(l);
    return l;
  };

  const card = (id, cx, cy, w, h, title, sub, s0, s1, opts = {}) => {
    const r = new Layer(id + '-box', [], { depth: 0.8 });
    r.addTrack('type', [kf(0, 'rect')]);
    r.addTrack('x', [kf(0, cx - w / 2)]);
    r.addTrack('y', [kf(T(s0), cy - h / 2 + 40), kf(T(s0 + 0.8), cy - h / 2, 'easeOutExpo')]);
    r.addTrack('w', [kf(0, w)]);
    r.addTrack('h', [kf(0, h)]);
    r.addTrack('radius', [kf(0, 28)]);
    r.addTrack('fill', [kf(0, { r: 20, g: 24, b: 52, a: 0.85 })]);
    r.addTrack('stroke', [kf(0, { r: 124, g: 92, b: 255, a: 0.7 })]);
    r.addTrack('strokeWidth', [kf(0, 2)]);
    r.addTrack('shadow', [kf(0, { blur: 30, color: '#000000aa', x: 0, y: 12 })]);
    r.addTrack('opacity', fade(s0, s1));
    comp.addLayer(r);
    const hasSub = sub != null && sub !== '';
    text(id + '-t', title, {
      x: cx, y: hasSub ? cy - (opts.titleDy ?? 18) : cy, s0, s1,
      font: `800 ${opts.titleSize ?? 40}px ${SANS}`, fill: WHITE, maxWidth: w - 56,
      fin: 0.5, fout: 0.4,
    });
    if (hasSub) {
      text(id + '-s', sub, {
        x: cx, y: cy + (opts.subDy ?? 40), s0: s0 + 0.1, s1,
        font: `500 ${opts.subSize ?? 24}px ${SANS}`, fill: MUTED, maxWidth: w - 72,
        fin: 0.5, fout: 0.4,
      });
    }
  };

  const bar = (id, x, y, w, h, fill, s0, s1, wGrowS) => {
    const l = new Layer(id, [], { depth: 0.8 });
    l.addTrack('type', [kf(0, 'rect')]);
    l.addTrack('x', [kf(0, x)]);
    l.addTrack('y', [kf(0, y)]);
    l.addTrack('h', [kf(0, h)]);
    l.addTrack('fill', [kf(0, fill)]);
    l.addTrack('w', wGrowS != null
      ? [kf(T(wGrowS), 0), kf(T(wGrowS + 0.6), w, 'easeOutCubic')]
      : [kf(0, w)]);
    l.addTrack('opacity', fade(s0, s1));
    comp.addLayer(l);
  };

  const countUp = (from, to, s0, s1, suffix = '') => expr((t) => {
    const u = clamp01((t - T(s0)) / (T(s1) - T(s0)));
    const e = 1 - Math.pow(1 - u, 3);
    return Math.round(from + (to - from) * e) + suffix;
  });

  // ---------- persistent: background, glow, particles, HUD ----------
  const bg = new Layer('bg', [], { depth: 0 });
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, W)]); bg.addTrack('h', [kf(0, H)]);
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#161a3a'], [1, '#05060b']], { cx: 0.5, cy: 0.42, r1: 0.95 }))]);
  comp.addLayer(bg);

  const blob = (id, color, x0, y0, r, depth, fx, fy) => {
    const l = new Layer(id, [], { depth, opacity: 0.9 });
    l.addTrack('type', [kf(0, 'circle')]);
    l.addTrack('r', [kf(0, r)]);
    l.addTrack('fill', [kf(0, color)]);
    l.addExpr('x', expr((t) => x0 + Math.sin(t * 6.283 * fx) * 120));
    l.addExpr('y', expr((t) => y0 + Math.cos(t * 6.283 * fy) * 160));
    l.addEffect('blur', { radius: [kf(0, 90)] });
    comp.addLayer(l);
  };
  blob('glow-violet', { r: 124, g: 92, b: 255, a: 0.30 }, 300, 520, 320, 0.3, 2, 3);
  blob('glow-mint', { r: 0, g: 229, b: 195, a: 0.20 }, 820, 1400, 300, 0.5, 3, 2);

  // partikel deterministik (PRNG ber-seed)
  const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const rand = rng(2026);
  for (let i = 0; i < 28; i++) {
    const x0 = rand() * W, y0 = rand() * H;
    const r = 2 + rand() * 3, depth = 0.3 + rand() * 0.7;
    const sway = 20 + rand() * 50, f = 1 + Math.floor(rand() * 4), ph = rand() * 6.283;
    const drift = 250 + rand() * 450;
    const p = new Layer('p' + i, [], { depth, opacity: 0.15 + rand() * 0.35 });
    p.addTrack('type', [kf(0, 'circle')]);
    p.addTrack('r', [kf(0, r)]);
    p.addTrack('fill', [kf(0, i % 2 ? { r: 0, g: 229, b: 195, a: 1 } : { r: 160, g: 140, b: 255, a: 1 })]);
    p.addExpr('x', expr((t) => x0 + Math.sin(t * 6.283 * f + ph) * sway));
    p.addExpr('y', expr((t) => (((y0 - t * drift) % H) + H) % H));
    comp.addLayer(p);
  }

  // watermark + progress bar (fixed ke layar)
  text('brand', 'mini-frames', {
    x: 48, y: 60, s0: 0.5, s1: 60, fin: 1, fout: 0.1, rise: 0, align: 'left', depth: 0,
    font: `700 26px ${MONO}`, fill: { r: 140, g: 150, b: 200 },
  });
  const prog = new Layer('progress', [], { depth: 0 });
  prog.addTrack('type', [kf(0, 'rect')]);
  prog.addTrack('x', [kf(0, 0)]); prog.addTrack('y', [kf(0, H - 6)]); prog.addTrack('h', [kf(0, 6)]);
  prog.addTrack('w', [kf(0, 0), kf(1, W)]);
  prog.addTrack('fill', [kf(0, GRAD)]);
  comp.addLayer(prog);

  // kamera: push pelan
  const cam = comp.camera();
  cam.addTrack('zoom', [kf(0, 1), kf(1, 1.06, 'easeInOutCubic')]);
  cam.addTrack('y', [kf(0, 0), kf(1, -20, 'easeInOutQuad')]);

  // ---------- SCENE 1: Hook (0–6s) ----------
  text('hook-title', 'VIDEO ITU\nCUMA KODE.', {
    x: CX, y: 700, s0: 0, s1: 6, pop: true, maxWidth: 900,
    font: `900 118px ${SANS}`, fill: GRAD,
  });
  text('hook-sub', 'Dan kamu bisa menulisnya, frame demi frame.', {
    x: CX, y: 1000, s0: 1.2, s1: 6, maxWidth: 840,
    font: `500 46px ${SANS}`, fill: WHITE,
  });
  bar('hook-line', CX - 160, 1120, 320, 6, GRAD, 1.8, 6, 1.8);

  // ---------- SCENE 2: Apa itu mini-frames (6–14s) ----------
  text('what-title', 'mini-frames', {
    x: CX, y: 300, s0: 6, s1: 14, pop: true,
    font: `900 100px ${SANS}`, fill: GRAD,
  });
  text('what-sub', 'Engine animasi minimalis: kode → canvas → MP4', {
    x: CX, y: 420, s0: 6.5, s1: 14, maxWidth: 880,
    font: `500 40px ${SANS}`, fill: WHITE,
  });
  card('c1', CX, 760, 840, 220, 'Composition', 'ukuran, fps, durasi, latar', 8, 14);
  card('c2', CX, 1060, 840, 220, 'Layer', 'rect, circle, teks, gambar, path', 8.5, 14);
  card('c3', CX, 1360, 840, 220, 'Keyframe', 'waktu + nilai + easing', 9, 14);

  // ---------- SCENE 3: Pipeline (14–24s) ----------
  text('pipe-title', 'Cara kerjanya', {
    x: CX, y: 300, s0: 14, s1: 24, font: `900 80px ${SANS}`, fill: WHITE,
  });
  const nodes = [
    ['Kode JS', 'Composition + Layer'],
    ['Canvas 2D', '@napi-rs/canvas'],
    ['Frame', 'PNG atau raw RGBA'],
    ['MP4', 'dikodekan FFmpeg'],
  ];
  nodes.forEach(([a, b], i) => {
    const cy = 600 + i * 320;
    card('n' + i, CX, cy, 760, 200, a, b, 15 + i * 0.7, 24);
    if (i < nodes.length - 1) {
      // panah vertikal ke bawah
      const arrow = new Layer('arrow' + i, [], { depth: 0.8 });
      arrow.addTrack('type', [kf(0, 'path')]);
      arrow.addTrack('path', [kf(0, [['M', CX, cy + 110], ['L', CX, cy + 190], ['M', CX - 16, cy + 174], ['L', CX, cy + 196], ['L', CX + 16, cy + 174]])]);
      arrow.addTrack('stroke', [kf(0, { r: 124, g: 92, b: 255 })]);
      arrow.addTrack('strokeWidth', [kf(0, 6)]);
      arrow.addTrack('opacity', fade(15.5 + i * 0.7, 24));
      comp.addLayer(arrow);
    }
  });
  text('pipe-cap', 'Setiap frame = fungsi murni dari waktu.', {
    x: CX, y: 1760, s0: 19, s1: 24, maxWidth: 880,
    font: `600 42px ${SANS}`, fill: GRAD,
  });

  // ---------- SCENE 4: Easing (24–34s) ----------
  text('ease-title', 'Easing = karakter gerak', {
    x: CX, y: 340, s0: 24, s1: 34, maxWidth: 900, font: `900 80px ${SANS}`, fill: WHITE,
  });
  const rows = [
    ['linear', 'linear', 700, { r: 160, g: 170, b: 210, a: 1 }],
    ['easeOutBack', 'easeOutBack', 1040, { r: 124, g: 92, b: 255, a: 1 }],
    ['easeOutBounce', 'easeOutBounce', 1380, { r: 0, g: 229, b: 195, a: 1 }],
  ];
  rows.forEach(([label, ease, y, color], i) => {
    const s0 = 24.4 + i * 0.3;
    text('ease-l' + i, label, {
      x: 70, y, s0, s1: 34, align: 'left', font: `600 34px ${MONO}`, fill: WHITE,
    });
    bar('ease-track' + i, 400, y - 2, 560, 4, { r: 60, g: 66, b: 110, a: 1 }, s0, 34);
    const c = new Layer('ease-dot' + i, [], { depth: 0.8 });
    c.addTrack('type', [kf(0, 'circle')]);
    c.addTrack('r', [kf(0, 30)]);
    c.addTrack('fill', [kf(0, color)]);
    c.addTrack('shadow', [kf(0, { blur: 24, color: '#7c5cff99', x: 0, y: 0 })]);
    c.addTrack('y', [kf(0, y)]);
    c.addTrack('x', [
      kf(T(24), 400),
      kf(T(25.5), 400),
      kf(T(28.5), 960, ease),
      kf(T(29.8), 960),
      kf(T(32.6), 400, 'easeInOutCubic'),
    ]);
    c.addTrack('opacity', fade(s0, 34));
    comp.addLayer(c);
  });

  // ---------- SCENE 5: Fitur (34–44s) ----------
  text('feat-title', 'Fitur yang siap pakai', {
    x: CX, y: 340, s0: 34, s1: 44, maxWidth: 900, font: `900 80px ${SANS}`, fill: WHITE,
  });
  const feats = [
    ['Kamera', 'pan, zoom, parallax'],
    ['Mask & Efek', 'blur, vignette, grading'],
    ['Ekspresi', 'gerak prosedural'],
    ['Audio', 'mix + sinkron cue'],
    ['Gradien', 'fill, stroke, shadow'],
    ['Stagger', 'reveal kata demi kata'],
  ];
  feats.forEach(([a, b], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    card('f' + i, 300 + col * 480, 720 + row * 320, 440, 240, a, b, 34.6 + i * 0.35, 44,
      { titleSize: 38, subSize: 23 });
  });

  // ---------- SCENE 6: Angka (44–52s) ----------
  text('stat-title', 'Ringan, tapi bertenaga', {
    x: CX, y: 340, s0: 44, s1: 52, maxWidth: 900, font: `900 80px ${SANS}`, fill: WHITE,
  });
  const stats = [
    [700, countUp(0, 39, 44.8, 47.6), 'paket dependensi'],
    [1080, countUp(0, 20, 45.0, 47.8, '+'), 'fungsi easing'],
    [1460, countUp(0, 60, 45.2, 48.0), 'fps, target 4K'],
  ];
  stats.forEach(([y, ex, label], i) => {
    const s0 = 44.6 + i * 0.3;
    text('stat-n' + i, '', { x: CX, y, s0, s1: 52, expr: ex, font: `900 170px ${SANS}`, fill: GRAD });
    text('stat-l' + i, label, { x: CX, y: y + 130, s0: s0 + 0.2, s1: 52, font: `500 38px ${SANS}`, fill: MUTED, maxWidth: 520 });
    bar('stat-u' + i, CX - 90, y + 190, 180, 5, GRAD, s0 + 0.3, 52, s0 + 0.4);
  });

  // ---------- SCENE 7: Outro (52–60s) ----------
  text('out-1', 'Tulis kode.', {
    x: CX, y: 720, s0: 52, s1: 60.6, fout: 0.6, pop: true, font: `900 130px ${SANS}`, fill: WHITE,
  });
  text('out-2', 'Render video.', {
    x: CX, y: 900, s0: 53.2, s1: 60.6, fout: 0.6, pop: true, font: `900 130px ${SANS}`, fill: GRAD,
  });
  // kotak perintah
  card('cmd', CX, 1300, 920, 150, '$ mf render vid-portrait.js -o out --preset reel', null, 55, 60,
    { titleSize: 30 });

  return comp;
}
