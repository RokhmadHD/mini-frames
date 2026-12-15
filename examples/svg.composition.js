// SVG layers: inline markup or a file, treated like images (fit, radius, cache).
// Run: npm run svg  (writes output/svg.mp4)
import { Composition, Layer, kf, scene, svg, linearGradient, radialGradient, stagger } from 'mini-frames';

const W = 1080, H = 1920, CX = W / 2, CY = H / 2;

export default function createComposition() {
  const comp = new Composition({ width: W, height: H, fps: 30, duration: 5 });

  const bg = new Layer('bg');
  bg.addTrack('type', [kf(0, 'rect')]);
  bg.addTrack('x', [kf(0, 0)]);
  bg.addTrack('y', [kf(0, 0)]);
  bg.addTrack('w', [kf(0, W)]);
  bg.addTrack('h', [kf(0, H)]);
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#151a33'], [1, '#05060b']], { cx: 0.5, cy: 0.4, r1: 0.95 }))]);
  comp.addLayer(bg);

  // 1) File-based SVG, scaled up and rotated
  const logo = svg('assets/logo.svg', { x: CX - 160, y: 380, w: 320, h: 320, objectFit: 'contain' });
  logo.addTrack('opacity', [kf(0, 0), kf(0.2, 1, 'easeOutExpo')]);
  logo.addTrack('scale', [kf(0, 0.6), kf(0.35, 1, 'easeOutBack')]);
  logo.addTrack('rotation', [kf(0, -0.35), kf(0.5, 0, 'easeOutCubic')]);
  logo.addTrack('shape', [kf(0, 0)]); // arbitrary tracks are ignored by the renderer
  comp.addLayer(logo);

  // 2) Inline SVG built per composition (no asset file needed)
  const frameSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 120">
    <rect x="4" y="4" width="392" height="112" rx="56" fill="none" stroke="#00f5d4" stroke-width="6"/>
    <text x="200" y="76" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="700" fill="#eaf6ff">INLINE SVG</text>
  </svg>`;

  const badge = svg(frameSvg, { x: CX - 300, y: 820, w: 600, h: 180, objectFit: 'contain' });
  badge.addTrack('opacity', [kf(0.15, 0), kf(0.45, 1, 'easeOutExpo')]);
  badge.addTrack('y', [kf(0.15, 880), kf(0.45, 820, 'easeOutBack')]);
  comp.addLayer(badge);

  // 3) Three inline SVGs staggered in, rounded clip
  const dots = [0, 1, 2].map((i) => {
    const d = svg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="${['#00f5d4', '#7b2cbf', '#ff2a85'][i]}"/>
        <circle cx="50" cy="50" r="20" fill="#0a0a12"/>
      </svg>`,
      { x: CX - 260 + i * 180, y: 1180, w: 160, h: 160, radius: 80, name: `dot-${i}` }
    );
    return d;
  });
  stagger(dots, 'opacity', [kf(0.4, 0), kf(0.62, 1, 'easeOutExpo')], { each: 0.08 });
  stagger(dots, 'scale', [kf(0.4, 0.4), kf(0.62, 1, 'easeOutBack')], { each: 0.08 });
  comp.addLayer(scene('dots', dots, { start: 0, end: 5 }));

  return comp;
}
