# mini-frames

Minimal **HTML/JS → Canvas → MP4** motion engine. Layers + keyframes + easing, rendered with `@napi-rs/canvas`, encoded with FFmpeg.

## Install
```bash
npm install
npm link        # optional: makes `mf` available globally
```

Requires Node 18+. `ffmpeg-static` ships the encoder — no system FFmpeg needed.

## Use it outside this repo

The package exposes its public API, so compositions can live anywhere
(`~/video-gen/vid.js`) instead of inside `examples/`.

```bash
# once: make the engine available globally
cd /path/to/mini-frames && npm install && npm link

# anywhere else
mkdir -p ~/video-gen && cd ~/video-gen
npm link mini-frames          # imports resolve from node_modules
mf init vid                   # writes vid.js importing from 'mini-frames'
mf render vid.js -o out --preset reel
```

Every composition imports the package name:

```js
import { Composition, Layer, kf, scene, fitText, stagger, linearGradient } from 'mini-frames';
```

- `mf <cmd> <file>` accepts relative paths, `~/…`, and a missing `.js` extension.
- Image/video/audio paths inside a composition resolve from the **current working directory**, not from the composition file.
- `--workers` re-imports the composition inside worker threads, so the project’s `node_modules` is used there too.
- No global install needed either: `node /path/to/mini-frames/src/cli.js render ~/video-gen/vid.js -o out`.
- Without `npm link`, `npm install /path/to/mini-frames` (or `npm install github:RokhmadHD/mini-frames`) works the same way.

Library API (no CLI): `import { renderComposition, renderStill } from 'mini-frames'` — the `.` export maps to `src/core/index.js`.

## Commands
```bash
mf list                                   # examples + presets
mf render <name|file> -o out               # pipe: render straight into ffmpeg
mf render scenes -o out                    # example shorthand (examples/scenes.composition.js)
mf render <file> -o out --mode png         # dump PNG frames first
mf render <file> -o out --frames           # also keep PNGs (pipe mode)
mf render <file> -o out --workers 8        # parallel PNG workers
mf render <file> -o out --preset shorts    # 1080x1920 vertical
mf render <file> -o out --range 1.0-3.0    # render a time range (seconds)
mf render <file> -o out --resume            # reuse PNG frames in <out>/frames, render only what's missing
mf render <file> -o out --captions subs.srt  # burn SRT/VTT captions (or comp.addCaptions)
mf render <file> -o out --crf 16           # quality override
mf still <file> --at 2.5 -o frame.png      # single frame
mf sheet <file> --count 12 -o sheet.png    # contact sheet
mf batch <file> --data rows.json -o out    # one video per data row
mf init my-video                           # scaffold composition
```

## Presets
`youtube` `1080p` `4k` `shorts` `tiktok` `reel` `square` `gif` `webm-alpha` `prores-4444`

## Composition basics
```js
import { Composition, Layer, kf, scene, group, stagger, expr, wiggle, counter, linearGradient } from 'mini-frames';

const comp = new Composition({ width: 1080, height: 1920, fps: 30, duration: 7 });

const title = new Layer('title');
title.addTrack('type', [kf(0, 'text')]);
title.addTrack('text', [kf(0, 'HELLO')]);
title.addTrack('font', [kf(0, '900 160px system-ui, sans-serif')]);
title.addTrack('fill', [kf(0, linearGradient([[0, '#fff'], [1, '#ffc371']], 90))]);
title.addTrack('x', [kf(0, 540)]);
title.addTrack('y', [kf(0, 700)]);
title.addTrack('align', [kf(0, 'center')]);
title.addTrack('opacity', [kf(0, 0), kf(0.3, 1, 'easeOutExpo')]);
title.addTrack('scale', [kf(0, 0.5), kf(0.3, 1, 'easeOutBack')]);
title.addEffect('blur', { radius: [kf(0, 16), kf(0.3, 0)] });
comp.addLayer(title);
export default () => comp;
```

Keyframe `time` is **normalized 0–1** across the whole composition.

## Scenes, groups, time windows

`scene()` wraps layers in a group with a time window in **seconds**; children animate
in local 0–1 space, so each scene can be authored without knowing the total duration.
Scenes never overlap by accident — no opacity bookkeeping needed.

```js
const intro = scene('intro', [title, subtitle], { start: 0, end: 4 });
const demo  = scene('demo',  [card, screenshot],  { start: 4, end: 8, local: false });
comp.addLayer(intro);
comp.addLayer(demo);
```

- `scene(name, children, { start, end, local = true, ...layerOptions })`
- `group(name, children, options)` — same, but no time window (persistent).
- Group transform: `x`/`y` is the anchor, `rotation`/`scale` pivot around it; `opacity`, `blendMode`, `effects` apply to all children.
- `layer.at(startSec, endSec, { local: true })` — window on a single layer.
- Outside its window a layer renders nothing (`getStyle` returns `null`), and `local: true` remaps the window to 0–1 for its tracks.


## 3D without WebGL

Skia has no GL context, so there is no `three`/`headless-gl` here. Instead a small
painter projects vertices with a pinhole camera and draws depth-sorted polygons —
enough for floating cards, grids, particles and wireframes, with zero native deps.

```js
import { scene3d, box, grid3d, points3d, plane3d, line3d, expr, kf } from 'mini-frames';

const s = scene3d([
  grid3d({ size: 14, divisions: 14, y: -1.4 }),
  box({ w: 2, h: 2, d: 2, color: '#00F5D4', stroke: 'rgba(255,255,255,0.5)' }),
  box({ w: 1, h: 1, d: 1, wireframe: true, position: [-2, 1, -2] }),
  plane3d({ w: 1.8, h: 2.6, position: [2, 0.5, -3] }),
  points3d({ count: 200, spread: 12, seed: 7 }),
], {
  camera: { x: 0, y: 1.7, z: 11, targetY: 0.3, fov: 44 },
  rotate: { x: 0.16 },              // world rotation applied to every object
  light: [0.35, 0.85, 0.55],        // direction used for face shading
  fog: { color: '#05070c', near: 7, far: 24 },
  cull: true,                       // drop faces pointing away from the camera
});

s.addExpr('rotateY', expr((t) => t * Math.PI * 2));   // any track/expr works
comp.addLayer(s);
```

- `makeCamera({x,y,z,targetX,targetY,targetZ,fov,near,far})`, `projectPoint(p, cam, w, h)` — usable directly
- `mesh(vertices, faces, options)` — custom geometry; faces are index loops (3 or 4+)
- `box({w,h,d,color,stroke,wireframe,shading,position,rotation})`, `plane3d(...)`, `grid3d({size,divisions,y})`, `points3d({count,spread,seed})`, `line3d(points, {closed})`
- Animatable on the layer: `camX/camY/camZ`, `camTargetX/Y/Z`, `camFov`, `rotateX/Y/Z`, plus the usual `opacity`
- Shading is a clamped Lambert term; `cull: true` needs single-sided faces, so planes are two-sided by default (`twoSided: false` to opt in)
- Limits: painter's algorithm sorts per face (no z-buffer), so intersecting geometry can pop; particles are drawn as dots scaled by depth

## Framer-style motion

`motion()` turns variants + transitions into tracks. Two rules:

1. `x`, `y` and `rotate` are **offsets** from the layer's authored position, `scale` multiplies it, `opacity` is absolute (clamped 0–1) — like Framer's transform values. `{ y: 40 }` nudges a layer down; it does not move it to `y = 40`.
2. Times are in **seconds** by default, resolved against the layer's window at render time, so `motion()` can run before `comp.addLayer()`.

```js
import { motion, staggerMotion, presence, variants, useTransform } from 'mini-frames';

const card = variants({
  hidden:  { opacity: 0, y: 64, scale: 0.94 },
  visible: { opacity: 1, y: 0, scale: 1 },
});

motion(layer, {
  variants: card, initial: 'hidden', animate: 'visible',
  transition: 'snappy',      // preset: tween | soft | snappy | bouncy | stiff
  delay: 0.2,
});

// staggerChildren + delayChildren in one call
staggerMotion(layers, { variants: card, initial: 'hidden', animate: 'visible', delay: 0.3, stagger: 0.1 });

// AnimatePresence: the exit finishes `at` seconds before the window closes
presence(pill, {
  variants: { visible: { opacity: 1, scale: 1 }, gone: { opacity: 0, scale: 0.9 } },
  animate: 'visible', exit: 'gone', transition: { type: 'tween', duration: 0.35 }, at: 0.15,
});

// Derived value from another track
bar.addExpr('w', useTransform(pill.tracks.find((t) => t.property === 'opacity'), (v) => 800 * v));
```

- `transition`: preset name, or `{ type: 'spring' | 'tween', duration, easing, stiffness, damping }`; `Easing.spring` gets elapsed seconds, so `stiffness`/`damping` behave like Framer's
- `unit: 'f'` switches `at`/`delay`/`duration` to 0–1 fractions of the window (default `'s'`)
- Arrays animate through several values: `{ x: [0, 60, 0] }`
- Calls **compose**: an entrance from `motion()` plus an exit from `presence()` animate the same property without overwriting each other — each program takes over when it starts
- `usePresenceWindow(layer, { at })` gives a 0/1 step function; `windowLength(layer)` returns the window in seconds
- `motion()` replaces an existing *animated* track for the same property (with a one-time warning); a single static keyframe is treated as the authored value used for offsets


## Features
- **Layers**: rect, circle, ellipse, text, image, path, svg, video, three (3D scene)
- **Scenes/groups**: `scene()` time windows, `group()` nesting, layer transform + opacity inherited by children
- **Text split**: `splitText(str, { by: 'word' | 'char', font, x, y, gap, fill })` → one layer per word/char, laid out as one line, ready for `stagger`
- **Text fit**: `fitText(str, { font, maxWidth, maxHeight })` returns a font string that never overflows; `measureText(str, font, { maxWidth })` returns `{ width, height, lines, size }`
- **Captions**: `comp.addCaptions('subs.srt', { font, fill, background, bottom, maxWidth })` or `--captions subs.srt` — SRT/VTT burned in at render time (screen space)
- **Tracks**: x, y, scale/scaleX/scaleY, rotation, opacity, plus any draw property
- **Text wrap**: `maxWidth` + `lineHeight`; hard `\n` breaks honoured; block stays centered on `y` with `baseline: 'middle'`
- **Fonts**: generic families (`system-ui`, `sans-serif`, `ui-monospace`, `serif`, `Arial`, …) are aliased to installed fonts at startup (`src/core/fonts.js`)
- **Images**: `objectFit: 'fill' | 'cover' | 'contain'`, `radius` (rounded clip), decoded once and cached across frames
- **SVG**: `svg('assets/logo.svg', {x, y, w, h, objectFit, radius})` or `svg('<svg …>…</svg>', …)` — inline markup works too, rendered through the image pipeline
- **Video**: `comp.addVideo('clip.mp4', { w, h, trim, speed, start, end, objectFit, radius })` or nested `video('clip.mp4', …)` — frames extracted once with ffmpeg into the OS temp dir, then drawn like an image layer
- **Easing**: 20+ (quad/cubic/quart/expo/back/bounce/spring) — the easing named on a keyframe shapes the segment that *arrives* at it: `kf(0, 0), kf(0.4, 1, 'easeOutExpo')`
- **Gradients**: `linearGradient(stops, angle)`, `radialGradient(stops, {cx,cy,r0,r1})`; animating between two gradients blends stop colors/offsets plus angle or centre/radius (equal stop counts; otherwise it snaps)
- **Color blending**: hex/rgb strings and `{r,g,b,a}` both interpolate in any track (`fill`, `stroke`, `shadow.color`)
- **Shadow & dash**: `shadow:{blur,color,x,y}`, `dash:[...]` / `dash:{pattern,offset}`
- **Expressions**: `addExpr(prop, expr(t => ...))`, `wiggle`, `counter`, `loop`, `noise`, `rand`
- **Random**: `rand(seed)` → deterministic number in `[0, 1)`; `noise(seed)` → function of `t` (`noise(seed)(t)`). Using `noise(seed)` as a number coerces to `rand(seed)` instead of `NaN`
- **Stagger**: `stagger(layers, prop, keyframes, {each, from})` — shifts keyframe times; it *replaces* an existing track for that property, so use `riseIn` on `splitText` parts
- **Rise in**: `riseIn(layers, {distance, each, duration, easing, from})` — slide-up entrance that keeps each layer's existing `y` (offset-safe for `splitText`)
- **3D**: `scene3d([box(), grid3d(), points3d(), plane3d(), line3d(), mesh()], { camera, rotate, light, fog, cull, axes })` + `orbit({ radius, speed, height, target, phase })` — pinhole projection painted on Canvas 2D, no WebGL or native GL
- **Motion**: `variants`, `motion`, `staggerMotion`, `presence`, `useTransform` — offset-based `x`/`y`/`rotate`, seconds by default, spring or tween transitions, entrance and exit on the same property
- **Camera + parallax**: `comp.camera()`, `layer.depth` (0 = locked to screen)
- **Masks**: `layer.mask = { layer, mode }`
- **Effects**: `blur`, `brightness`, `contrast`, `saturate`, `hueRotate`, plus whole-frame `comp.addEffect('vignette' | 'grain', …)` after the layers
- **Audio**: `comp.addAudio('voice.wav', { offset, volume })` muxed with ffmpeg
- **Tested**: `npm test` runs `node --test` over interpolation, easing, gradients, helpers, presets, 3D projection, motion timing and the NaN guard
- **Resume**: `--resume` caches frames in `<out>/frames` (with a manifest of size/fps/duration/source mtime), so a crashed or interrupted render continues where it stopped; changing the composition invalidates the cache automatically
- **Worker-safe values**: layers whose computed style contains `NaN`/`Infinity` (usually a broken expression) are skipped with a one-time warning instead of crashing Skia
- **Workers**: frame-range parallel rendering
- **Batch**: data-driven templates (JSON/CSV)

## Examples
`examples/text-portrait.composition.js` — 1080×1920 kinetic typography
`examples/scenes.composition.js` — scene windows, groups, image cover/radius
`examples/captions.composition.js` + `sample.srt` — splitText + burned-in captions
`examples/video.composition.js` + `assets/clip.mp4` — video layers, film grain, vignette
`examples/fittext.composition.js` — auto-fitted headlines with measured line count
`examples/svg.composition.js` + `assets/logo.svg` — file and inline SVG layers
`examples/features.composition.js` — camera, gradient, mask, blur, expressions
`examples/three3d.composition.js` — rotating cube, grid, wireframe, points, fog, culling
`examples/orbit-axes.composition.js` — `orbit()` camera helper, `axes` debug lines, `whip` preset
`examples/motion.composition.js` — variants, stagger orchestration, presence exit, derived values
`examples/explainer.composition.js` — 60s portrait explainer (7 scenes)
`examples/quote.js` + `quotes.json` — parametric quote cards for `mf batch`

`PROMPT-BRIEF.md` is a ready-to-paste intake prompt: the LLM asks you ~10 grouped
questions (goal, duration, copy, brand, assets, audio, output) with defaults, then
restates the brief for confirmation **before** writing code.

`PROMPT-CLAUDE-VIDEO.md` is the authoring prompt: API rules, layout math and a
worked example the LLM can follow once the brief is settled.
Paste both — intake first, then the brief.

## License

MIT © RokhmadHD
