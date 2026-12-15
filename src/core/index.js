// Public API for using mini-frames as a library:
//   import { Composition, kf, scene, renderComposition } from 'mini-frames';
export {
  Composition, Layer, Group, Track, Keyframe, Camera, Easing, kf, videoLayer, parseColor,
} from './types.js';

export {
  scene, group, video, svg, splitText, fitText, measureText, stagger, riseIn,
  expr, wiggle, noise, rand, counter, loop, mix,
  linearGradient, radialGradient, applyCamera,
} from './helpers.js';

export {
  renderComposition, renderStill, renderSheet, renderPNGSequence,
  renderWorkers, renderPipe, encodeFromPNG, muxAudio, drawFrame, frameTime,
} from './renderer.js';

export { Primitives, LayerRenderer, clearImageCache } from './primitives.js';

export {
  scene3d, mesh, box, plane3d, grid3d, points3d, line3d,
  makeCamera, projectPoint, rotatePoint, drawScene3d, orbit,
} from './three.js';

export {
  variants, motion, staggerMotion, presence, useTransform,
  usePresenceWindow, MOTION_PRESETS,
} from './motion.js';
export { PRESETS, getPreset } from './presets.js';
export { parseCaptions, ensureCaptions, activeCue, drawCaption } from './captions.js';
export { ensureVideoFrames, videoFrameAt, clearVideoCache } from './media.js';
