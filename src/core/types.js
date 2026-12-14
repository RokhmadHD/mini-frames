/** @typedef {{x:number,y:number,w:number,h:number}} Rect */
/** @typedef {{r:number,g:number,b:number,a?:number}} Color */
/** @typedef {{x:number,y:number}} Point */

/** Easing functions */
export const Easing = {
  linear: t => t,
  easeInQuad: t => t * t,
  easeOutQuad: t => t * (2 - t),
  easeInOutQuad: t => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
  easeInCubic: t => t ** 3,
  easeOutCubic: t => 1 - (1 - t) ** 3,
  easeInOutCubic: t => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  easeInQuart: t => t ** 4,
  easeOutQuart: t => 1 - (1 - t) ** 4,
  easeInOutQuart: t => t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2,
  easeInExpo: t => t === 0 ? 0 : 2 ** (10 * (t - 1)),
  easeOutExpo: t => t === 1 ? 1 : 1 - 2 ** (-10 * t),
  easeInOutExpo: t => t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2,
  easeInBack: t => 2.70158 * t ** 3 - 1.70158 * t ** 2,
  easeOutBack: t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  easeInOutBack: t => t < 0.5 ? (2.5949095 * (2 * t) ** 3 - 1.5949095 * (2 * t) ** 2) / 2 : (2.5949095 * (2 * t - 2) ** 3 + 1.5949095 * (2 * t - 2) ** 2 + 2) / 2,
  easeOutBounce: t => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
  spring: (t, stiffness = 100, damping = 10) => {
    const w = Math.sqrt(stiffness), c = damping / (2 * Math.sqrt(stiffness));
    if (c < 1) {
      const d = w * Math.sqrt(1 - c * c);
      return 1 - Math.exp(-c * w * t) * (Math.cos(d * t) + (c * w / d) * Math.sin(d * t));
    }
    return 1 - Math.exp(-c * w * t) * (1 + c * w * t);
  }
};

/** Keyframe value */
export class Keyframe {
  constructor(time, value, easing = 'linear') {
    this.time = time;      // 0-1 (relative to layer duration)
    this.value = value;    // any interpolatable value
    this.easing = easing;  // easing name or function
  }
}

/** Short alias: kf(time, value, easing) */
export const kf = (time, value, easing = 'linear') => new Keyframe(time, value, easing);

/** Property track with keyframes or a procedural expression */
export class Track {
  constructor(property, keyframes = [], expr = null) {
    this.property = property;  // e.g., 'opacity', 'x', 'scale', 'rotation'
    this.keyframes = keyframes.sort((a, b) => a.time - b.time);
    this.expr = expr;          // optional (t, track) => value
  }

  /** Get interpolated value at time t (0-1) */
  getValue(t) {
    if (this.expr) return this.expr(t, this);
    if (this.keyframes.length === 0) return undefined;
    if (this.keyframes.length === 1) return this.keyframes[0].value;
    if (t <= this.keyframes[0].time) return this.keyframes[0].value;
    if (t >= this.keyframes[this.keyframes.length - 1].time) {
      return this.keyframes[this.keyframes.length - 1].value;
    }

    // Find surrounding keyframes
    for (let i = 0; i < this.keyframes.length - 1; i++) {
      const k0 = this.keyframes[i];
      const k1 = this.keyframes[i + 1];
      if (t >= k0.time && t <= k1.time) {
        const localT = (t - k0.time) / (k1.time - k0.time);
        const easingFn = typeof k0.easing === 'function' ? k0.easing : Easing[k0.easing] || Easing.linear;
        const easedT = easingFn(localT);
        return this.interpolate(k0.value, k1.value, easedT);
      }
    }
    return this.keyframes[this.keyframes.length - 1].value;
  }

  interpolate(v0, v1, t) {
    // Number
    if (typeof v0 === 'number' && typeof v1 === 'number') {
      return v0 + (v1 - v0) * t;
    }
    // Gradient descriptors / non-interpolatable objects snap
    if (v0 && v1 && typeof v0 === 'object' && (v0.kind || v1.kind)) {
      return t < 0.5 ? v0 : v1;
    }
    // Color {r,g,b,a}
    if (v0 && v1 && typeof v0 === 'object' && 'r' in v0) {
      return {
        r: Math.round(v0.r + (v1.r - v0.r) * t),
        g: Math.round(v0.g + (v1.g - v0.g) * t),
        b: Math.round(v0.b + (v1.b - v0.b) * t),
        a: v0.a !== undefined && v1.a !== undefined ? v0.a + (v1.a - v0.a) * t : 1
      };
    }
    // Point {x,y}
    if (v0 && v1 && typeof v0 === 'object' && 'x' in v0) {
      return {
        x: v0.x + (v1.x - v0.x) * t,
        y: v0.y + (v1.y - v0.y) * t
      };
    }
    // Array (e.g., [x, y, scale])
    if (Array.isArray(v0) && Array.isArray(v1)) {
      return v0.map((_, i) => v0[i] + (v1[i] - v0[i]) * t);
    }
    // String (no interpolation, snap)
    return t < 0.5 ? v0 : v1;
  }
}

/** Layer = collection of tracks */
export class Layer {
  constructor(name, tracks = [], options = {}) {
    this.name = name;
    this.tracks = tracks;
    this.opacity = options.opacity ?? 1;
    this.visible = options.visible ?? true;
    this.blendMode = options.blendMode || 'source-over';
    this.transformOrigin = options.transformOrigin || { x: 0.5, y: 0.5 };
    this.depth = options.depth ?? 1;        // parallax factor for camera (0 = locked to screen)
    this.effects = options.effects || [];   // [{type, params}]
    this.mask = options.mask || null;       // {layer, mode:'alpha'|'clip', invert}
    // Time window: seconds (start/end) resolved against the composition duration,
    // or normalized 0-1 (startT/endT) for scene-local children.
    this.start = options.start ?? null;
    this.end = options.end ?? null;
    this.startT = options.startT ?? null;
    this.endT = options.endT ?? null;
    // 'global' = tracks are absolute 0-1; 'local' = window is remapped to 0-1
    this.timeMode = options.timeMode || 'global';
    this._compDuration = null;
  }

  /** Restrict this layer to a time window. `start`/`end` are in seconds. */
  at(start, end, options = {}) {
    this.start = start;
    this.end = end;
    if (options.local) this.timeMode = 'local';
    return this;
  }

  /** Resolved normalized window [startT, endT]. */
  window() {
    const dur = this._compDuration || 1;
    const s = this.startT ?? (this.start != null ? this.start / dur : 0);
    const e = this.endT ?? (this.end != null ? this.end / dur : 1);
    return [s, e];
  }

  /** Is the layer alive at normalized time t? */
  activeAt(t) {
    if (!this.visible) return false;
    const [s, e] = this.window();
    return t >= s - 1e-9 && t <= e + 1e-9;
  }

  /** Layer-local time: window remapped to 0-1 when timeMode === 'local'. */
  localTime(t) {
    if (this.timeMode !== 'local') return t;
    const [s, e] = this.window();
    return e > s ? (t - s) / (e - s) : 0;
  }

  /** Get computed style at time t (0-1), or null when outside the time window. */
  getStyle(t) {
    if (!this.activeAt(t)) return null;
    const tt = this.localTime(t);
    const style = {};
    for (const track of this.tracks) {
      style[track.property] = track.getValue(tt);
    }
    return style;
  }

  /** Add a track */
  addTrack(property, keyframes) {
    this.tracks.push(new Track(property, keyframes));
    return this;
  }

  /** Add a procedural expression track */
  addExpr(property, fn) {
    this.tracks.push(new Track(property, [], fn));
    return this;
  }

  /** Add a post effect */
  addEffect(type, params = {}) {
    this.effects.push({ type, params });
    return this;
  }

  /** Shortcut: animate property */
  animate(property, keyframes) {
    return this.addTrack(property, keyframes);
  }
}

/**
 * Group = layer with children. Own x/y is the pivot/anchor, rotation and scale
 * happen around it, opacity multiplies, and children evaluate at the group's
 * local time when timeMode === 'local'.
 */
export class Group extends Layer {
  constructor(name, children = [], options = {}) {
    super(name, [], options);
    this.children = [];
    for (const c of children) this.add(c);
  }

  add(child) {
    child._compDuration = this._compDuration;
    this.children.push(child);
    return child;
  }

  getStyle(t) {
    if (!this.activeAt(t)) return null;
    return super.getStyle(t);
  }
}

/** Virtual camera (x, y, zoom, rotation) applied to layers by depth */
export class Camera {
  constructor() {
    this.tracks = [];
  }
  addTrack(property, keyframes) {
    this.tracks.push(new Track(property, keyframes));
    return this;
  }
  addExpr(property, fn) {
    this.tracks.push(new Track(property, [], fn));
    return this;
  }
  getStyle(t) {
    const style = { x: 0, y: 0, zoom: 1, rotation: 0 };
    for (const track of this.tracks) style[track.property] = track.getValue(t);
    return style;
  }
}

/**
 * Build a video layer without adding it to a composition (so it can be nested
 * in a group/scene). Frames are extracted once by the renderer and cached.
 */
export function videoLayer(src, options = {}) {
  const {
    name,
    x = 0, y = 0, w, h,
    trim = 0, speed = 1, start, end, local = false, fps,
    objectFit = 'cover', radius = 0, opacity = 1, depth = 1, scale,
  } = options;

  const layer = new Layer(name || 'video', [], { opacity, depth });
  layer.video = { src, trim, speed, fps, scale: scale || w || 0 };
  layer.addTrack('type', [kf(0, 'video')]);
  layer.addTrack('x', [kf(0, x)]);
  layer.addTrack('y', [kf(0, y)]);
  if (w != null) layer.addTrack('w', [kf(0, w)]);
  if (h != null) layer.addTrack('h', [kf(0, h)]);
  layer.addTrack('objectFit', [kf(0, objectFit)]);
  if (radius) layer.addTrack('radius', [kf(0, radius)]);
  if (start != null) layer.at(start, end, { local });
  return layer;
}

/** Composition = timeline + settings */
export class Composition {
  constructor(options = {}) {
    this.width = options.width || 1920;
    this.height = options.height || 1080;
    this.fps = options.fps || 30;
    this.duration = options.duration || 5; // seconds
    this.backgroundColor = options.backgroundColor || { r: 0, g: 0, b: 0, a: 1 };
    this.layers = [];
    this._camera = null;
    this.audio = [];      // [{src, offset, volume}]
    this.captions = null;
    this.effects = [];    // composition-level effects (grain, vignette) applied to the whole frame
  }

  addLayer(layer) {
    layer._compDuration = this.duration;
    if (layer.children) {
      const stamp = (l) => {
        l._compDuration = this.duration;
        if (l.children) l.children.forEach(stamp);
      };
      layer.children.forEach(stamp);
    }
    if (layer.video && !layer.video.fps) layer.video.fps = this.fps;
    this.layers.push(layer);
    return layer;
  }

  /** Get (or create) the scene camera */
  camera() {
    if (!this._camera) this._camera = new Camera();
    return this._camera;
  }

  addAudio(src, options = {}) {
    this.audio.push({ src, offset: options.offset || 0, volume: options.volume ?? 1 });
    return this;
  }

  addCaptions(src, options = {}) {
    this.captions = { src, ...options };
    return this;
  }

  /**
   * Add a video clip. Frames are extracted once with ffmpeg at the composition
   * fps and cached in the OS temp dir, then drawn like an image layer.
   *
   * comp.addVideo('clip.mp4', { w, h, x, y, start: 1, end: 4, trim: 2, speed: 1 })
   */
  addVideo(src, options = {}) {
    return this.addLayer(videoLayer(src, options));
  }

  /** Composition-level post effect: `grain`, `vignette`. */
  addEffect(type, params = {}) {
    this.effects.push({ type, params });
    return this;
  }

  get totalFrames() {
    return Math.round(this.duration * this.fps);
  }

  get frameTime() {
    return 1 / this.fps;
  }
}