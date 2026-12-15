/**
 * A small, dependency-free slice of the Framer Motion model.
 *
 * The engine animates layer properties with tracks, so this module is a thin
 * layer on top: variants, orchestration (delayChildren / staggerChildren) and
 * transitions (tween or spring) become tracks. Two rules matter:
 *
 * 1. `x`, `y` and `rotate` are **offsets** from the layer's authored position,
 *    and `scale` multiplies it — exactly like Framer's transform values.
 *    `{ y: 40 }` nudges a layer 40px down instead of teleporting it to y=40.
 *    `opacity` is absolute and clamped to 0-1.
 * 2. Times are in **seconds** by default, resolved against the layer window at
 *    render time. Calling `motion()` before `comp.addLayer()` is safe.
 *
 * Calls compose: `motion()` for the entrance plus `presence()` for the exit
 * animates the same property twice without fighting, because each call is
 * stored as a program and only takes over once it starts.
 *
 *   motion(card, {
 *     variants: {
 *       hidden: { opacity: 0, y: 40, scale: 0.96 },
 *       visible: { opacity: 1, y: 0, scale: 1 },
 *     },
 *     initial: 'hidden',
 *     animate: 'visible',
 *     transition: 'snappy',
 *     delay: 0.2,
 *   });
 */
import { Easing, Track } from './types.js';

/** Identity helper: keeps variant maps readable and typo-free. */
export const variants = (definition) => definition;

/** Presets mirror Framer's `transition={{ type: 'spring', … }}` feel. */
export const MOTION_PRESETS = {
  tween: { type: 'tween', duration: 0.5, easing: 'easeOutCubic' },
  soft: { type: 'tween', duration: 0.7, easing: 'easeOutExpo' },
  snappy: { type: 'spring', duration: 0.55, stiffness: 220, damping: 26 },
  bouncy: { type: 'spring', duration: 0.7, stiffness: 260, damping: 14 },
  stiff: { type: 'spring', duration: 0.4, stiffness: 380, damping: 32 },
  gentle: { type: 'spring', duration: 0.85, stiffness: 120, damping: 20 },
  whip: { type: 'spring', duration: 0.35, stiffness: 460, damping: 24 },
};

const OFFSET = new Set(['x', 'y', 'rotation']);
const MULTIPLY = new Set(['scale', 'scaleX', 'scaleY']);
const CLAMP01 = new Set(['opacity']);
const NON_VALUE_KEYS = new Set([
  'transition', 'type', 'duration', 'easing', 'stiffness', 'damping', 'delay', 'stagger',
]);

const EPS = 1e-6;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Seconds covered by the timeline a layer animates in.
 *
 * Top-level layers use their own window. Children of a group/scene are
 * evaluated at the group's local time, so the outer-most group's window is what
 * maps 0-1 onto seconds.
 */
export function windowLength(layer) {
  let anchor = layer;
  const seen = new Set();
  while (anchor.parent && !seen.has(anchor)) {
    seen.add(anchor);
    anchor = anchor.parent;
  }
  const [s, e] = anchor.window ? anchor.window() : [0, 1];
  return Math.max(EPS, (e - s) * (anchor._compDuration || 1));
}

/** Registry of programs per layer/property, so calls can compose. */
function programsFor(layer, property) {
  if (!layer._motion) layer._motion = new Map();
  let entry = layer._motion.get(property);
  if (!entry) {
    const track = layer.tracks?.find((t) => t.property === property);
    const authored = track?.keyframes?.[0]?.value;
    entry = { base: authored, programs: [], track: null, warned: false };
    layer._motion.set(property, entry);
  }
  return entry;
}

function combine(property, base, value) {
  if (OFFSET.has(property)) {
    // Without an authored value we cannot offset anything; use the raw number.
    return Number.isFinite(base) ? base + value : value;
  }
  if (MULTIPLY.has(property)) {
    return (Number.isFinite(base) && base !== 0 ? base : 1) * value;
  }
  return value;
}

const resolveVariant = (map, ref) => {
  if (!ref) return null;
  if (typeof ref === 'string') return map?.[ref] ?? null;
  return ref;
};

/**
 * Build the easing for a transition.
 *
 * `Easing.spring` models a physical spring, so it wants **elapsed seconds**
 * rather than 0-1 progress; returning `timeBased` lets the sampler feed the
 * right value while keeping the call site simple.
 */
function easingFor(transition) {
  if (transition.type === 'spring') {
    const stiffness = transition.stiffness ?? 220;
    const damping = transition.damping ?? 26;
    return { fn: (t, elapsed) => Easing.spring(elapsed, stiffness, damping), timeBased: true };
  }
  if (typeof transition.easing === 'function') return { fn: transition.easing, timeBased: false };
  const name = { ease: 'easeInOutQuad', easeIn: 'easeInQuad', easeOut: 'easeOutQuad' }[transition.easing]
    ?? transition.easing
    ?? 'easeOutCubic';
  return { fn: Easing[name] || Easing.easeOutCubic, timeBased: false };
}

function transitionOf(ref) {
  return typeof ref === 'string'
    ? { ...(MOTION_PRESETS[ref] || MOTION_PRESETS.snappy) }
    : { ...MOTION_PRESETS.snappy, ...ref };
}

/**
 * Turn one variant pair into per-property steps: `[offset, value]` pairs where
 * the offset is in the timeline's own unit (seconds, or 0-1 fractions).
 */
function stepsFor({ from, to, start, duration, layer }) {
  const steps = new Map();
  for (const [rawProperty, target] of Object.entries(to)) {
    if (NON_VALUE_KEYS.has(rawProperty) || target === null || target === undefined) continue;
    const property = rawProperty === 'rotate' ? 'rotation' : rawProperty;
    const base = programsFor(layer, property).base;

    if (Array.isArray(target)) {
      const step = target.length > 1 ? duration / (target.length - 1) : 0;
      const pairs = target.map((v, i) => [start + step * i, combine(property, base, v)]);
      // Hold the first value until the animation starts.
      if (start > 0) pairs.unshift([0, pairs[0][1]]);
      steps.set(property, pairs);
      continue;
    }

    const fromValue = from?.[rawProperty] ?? from?.[property];
    const startValue = fromValue === undefined
      ? (Number.isFinite(base) ? base : combine(property, base, target))
      : combine(property, base, fromValue);
    const endValue = combine(property, base, target);
    const pairs = [[start, startValue], [start + duration, endValue]];
    // Hold the start value at t=0 so the layer never flashes its final state.
    if (start > 0) pairs.unshift([0, startValue]);
    steps.set(property, pairs);
  }
  return steps;
}

/** Compile a program to absolute seconds once the window length is known. */
function compile(program, total) {
  const { unit, fromEnd, gap, steps, easing } = program;
  const scale = unit === 's' ? 1 : total;
  const secs = steps.map(([pos, value]) => [pos * scale, value]);
  const last = secs[secs.length - 1][0];
  const anchor = fromEnd ? total - gap * scale : 0;
  return secs.map(([pos, value]) => [anchor + pos - (fromEnd ? last : 0), value, easing]);
}

function evaluate(compiled, t, property) {
  const value = (() => {
    if (t <= compiled[0][0]) return compiled[0][1];
    for (let i = 1; i < compiled.length; i++) {
      const [a, v0, easing] = compiled[i - 1];
      const [b, v1] = compiled[i];
      if (t <= b) {
        const span = b - a;
        const local = span < EPS ? 1 : (t - a) / span;
        const eased = easing.timeBased ? easing.fn(local, local * span) : easing.fn(local);
        return v0 + (v1 - v0) * eased;
      }
    }
    return compiled[compiled.length - 1][1];
  })();
  return CLAMP01.has(property) ? clamp01(value) : value;
}

/** Attach (or refresh) the sampling track for one property. */
function sync(layer, property) {
  const entry = programsFor(layer, property);
  if (!entry.track) {
    entry.track = new Track(property, [], (localT) => {
      const total = windowLength(layer);
      const t = localT * total;
      const compiled = entry.programs.map((p) => compile(p, total));

      // Later programs win once they start; before the first one starts the
      // property sits at the first program's initial value.
      let active = compiled[0];
      for (const c of compiled) {
        if (c[0][0] <= t + EPS) active = c;
      }
      return evaluate(active, t, property);
    });
  }

  const index = layer.tracks.findIndex((t) => t.property === property && t !== entry.track);
  if (index >= 0) {
    // A single static keyframe is just the authored layout value (that is where
    // offsets come from), so only a real animation is worth warning about.
    const existing = layer.tracks[index];
    const animated = Boolean(existing.expr) || (existing.keyframes?.length ?? 0) > 1;
    if (animated && !entry.warned) {
      entry.warned = true;
      console.warn(
        `[mini-frames] motion() replaced the existing "${property}" track on "${layer.name}".`,
      );
    }
    layer.tracks.splice(index, 1);
  }
  if (!layer.tracks.includes(entry.track)) layer.tracks.push(entry.track);
  return entry;
}

function push(layer, steps, { unit, fromEnd = false, gap = 0, easing }) {
  for (const [property, pairs] of steps) {
    const entry = sync(layer, property);
    entry.programs.push({ unit, fromEnd, gap, steps: pairs, easing });
  }
  return layer;
}

/**
 * Animate a layer from `initial` to `animate` using named variants.
 * Returns the layer, so it can be piped.
 */
export function motion(layer, spec = {}) {
  const {
    variants: map = {},
    initial,
    animate,
    transition: transitionRef = 'snappy',
    at = 0,
    delay = 0,
    duration,
    unit = 's',
  } = spec;

  const from = resolveVariant(map, initial);
  const to = resolveVariant(map, animate);
  if (!to) return layer;

  const transition = transitionOf(transitionRef);
  const start = at + delay;
  const run = duration ?? transition.duration ?? 0.5;
  const easing = easingFor(transition);
  const steps = stepsFor({ from, to, start, duration: run, layer });
  return push(layer, steps, { unit, easing });
}

/** Apply the same motion to many layers, offsetting each (`staggerChildren`). */
export function staggerMotion(layers, spec = {}) {
  const { stagger = 0.08, delay = 0, ...rest } = spec;
  (layers || []).forEach((layer, i) => {
    motion(layer, { ...rest, delay: delay + i * stagger });
  });
  return layers;
}

/**
 * Play an exit variant near the end of the layer window (`AnimatePresence`).
 * The exit finishes `at` seconds before the window closes (default 0), so the
 * last frame of the window is already gone.
 */
export function presence(layer, spec = {}) {
  const {
    variants: map = {},
    animate,
    exit,
    transition: transitionRef = 'snappy',
    duration,
    at = 0,
    unit = 's',
  } = spec;

  const from = resolveVariant(map, animate);
  const to = resolveVariant(map, exit);
  if (!to) return layer;

  const transition = transitionOf(transitionRef);
  const run = duration ?? transition.duration ?? 0.5;
  const easing = easingFor(transition);
  const steps = stepsFor({ from, to, start: 0, duration: run, layer });
  return push(layer, steps, { unit, fromEnd: true, gap: at, easing });
}

/**
 * Derive a value from another animated one:
 *   bar.addExpr('w', useTransform(card.tracks.find(t => t.property === 'opacity'), v => v * 300));
 */
export function useTransform(source, fn) {
  if (typeof source === 'function') return (t) => fn(source(t), t);
  if (source && typeof source.getValue === 'function') return (t) => fn(source.getValue(t), t);
  return () => fn(source);
}

/** Step function: 0 before `at` seconds, 1 after. */
export function usePresenceWindow(layer, { at = 0.5, unit = 's' } = {}) {
  return (localT) => {
    const total = unit === 's' ? windowLength(layer) : 1;
    const t = unit === 's' ? localT * total : localT;
    return t >= at ? 1 : 0;
  };
}
