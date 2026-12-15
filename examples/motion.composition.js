// Framer Motion-style variants on the plain keyframe engine.
// Run: npx mf render examples/motion.composition.js -o output/motion --preset reel
import {
  Composition, Layer, kf, scene, variants, motion, staggerMotion, presence,
  useTransform, radialGradient,
} from 'mini-frames';

const W = 1080, H = 1920;
const C = { mint: '#00F5D4', violet: '#7B2CBF', ink: '#EAF6FF', muted: '#9FB0C7' };

const cardVariants = variants({
  hidden: { opacity: 0, y: 64, scale: 0.94 },
  visible: { opacity: 1, y: 0, scale: 1 },
  gone: { opacity: 0, y: -48, scale: 0.97 },
});

function rect(name, props) {
  const l = new Layer(name);
  for (const [k, v] of Object.entries(props)) l.addTrack(k, [kf(0, v)]);
  return l;
}

export default function createComposition() {
  const comp = new Composition({ width: W, height: H, fps: 30, duration: 8, backgroundColor: '#05070c' });

  const bg = rect('bg', { type: 'rect', x: 0, y: 0, w: W, h: H });
  bg.addTrack('fill', [kf(0, radialGradient([[0, '#171f38'], [1, '#05070c']], { cx: 0.5, cy: 0.35, r1: 0.95 }))]);
  comp.addLayer(bg);

  const layers = [];

  // Entrance from an offset: x/y are offsets from the authored position, so the
  // bar stays at y=320 instead of jumping to y=0.
  const bar = rect('bar', { type: 'rect', x: 96, y: 300, w: 420, h: 10, radius: 5, fill: C.mint });
  motion(bar, {
    variants: { off: { opacity: 0, x: -80 }, on: { opacity: 1, x: 0 } },
    initial: 'off',
    animate: 'on',
    transition: 'soft',
  });
  layers.push(bar);

  // Variant map reused across a list; `staggerMotion` is Framer's
  // staggerChildren + delayChildren.
  const cards = [];
  for (let i = 0; i < 3; i++) {
    cards.push(rect(`card-${i}`, {
      type: 'rect', x: 96, y: 480 + i * 210, w: 888, h: 168, radius: 30,
      fill: 'rgba(255,255,255,0.045)',
      stroke: 'rgba(0,245,212,0.28)', strokeWidth: 2,
    }));
  }
  staggerMotion(cards, {
    variants: cardVariants,
    initial: 'hidden',
    animate: 'visible',
    transition: 'snappy',
    delay: 0.2,
    stagger: 0.12,
  });
  layers.push(...cards);

  // Same idea, one layer: variants can live inline instead of in a map.
  const badge = rect('badge', {
    type: 'circle', x: 900, y: 360, r: 34, fill: 'rgba(123,44,191,0.9)',
  });
  motion(badge, {
    variants: {
      hidden: { opacity: 0, x: 90, scale: 0.6 },
      visible: { opacity: 1, x: 0, scale: 1 },
    },
    initial: 'hidden',
    animate: 'visible',
    transition: 'bouncy',
    delay: 0.5,
  });
  layers.push(badge);

  // Dots: orchestration in the other direction (delay then stagger).
  const dots = [];
  for (let i = 0; i < 9; i++) {
    dots.push(rect(`dot-${i}`, {
      type: 'circle', x: 140 + i * 100, y: 1260, r: 20,
      fill: i % 2 ? C.violet : C.mint,
    }));
  }
  staggerMotion(dots, {
    variants: { hidden: { opacity: 0, scale: 0.2 }, visible: { opacity: 1, scale: 1 } },
    initial: 'hidden',
    animate: 'visible',
    transition: 'bouncy',
    delay: 0.8,
    stagger: 0.07,
  });
  layers.push(...dots);

  // A pill that appears late and leaves early (AnimatePresence): motion() and
  // presence() compose on the same tracks, so the entrance is not overwritten.
  const pill = rect('pill', {
    type: 'rect', x: 96, y: 1480, w: 300, h: 88, radius: 44, fill: C.mint,
  });
  motion(pill, {
    variants: {
      hidden: { opacity: 0, scale: 0.86 },
      visible: { opacity: 1, scale: 1 },
    },
    initial: 'hidden',
    animate: 'visible',
    transition: 'stiff',
    delay: 1.1,
  });
  presence(pill, {
    variants: { visible: { opacity: 1, scale: 1, y: 0 }, gone: { opacity: 0, scale: 0.9, y: -30 } },
    animate: 'visible',
    exit: 'gone',
    transition: { type: 'tween', duration: 0.35, easing: 'easeInQuad' },
    at: 0.15,
  });
  layers.push(pill);

  // Derived value: the underline follows the pill's own opacity track.
  const underline = rect('underline', { type: 'rect', x: 96, y: 1600, w: 0, h: 6, radius: 3, fill: C.ink });
  const pillOpacity = pill.tracks.find((t) => t.property === 'opacity');
  underline.addExpr('w', useTransform(pillOpacity, (v) => 888 * Math.max(0, Math.min(1, v))));
  layers.push(underline);

  comp.addLayer(scene('demo', layers, { start: 0, end: 8 }));
  comp.addEffect('vignette', { strength: 0.4 });
  return comp;
}
