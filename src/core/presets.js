/**
 * Export presets. Each preset supplies resolution, fps, codec, pixel format,
 * container and quality. CLI flags override preset values.
 *
 * The renderer reads: width, height, fps, codec, pixFmt, ext, crf, alpha, gif.
 */
export const PRESETS = {
  youtube: {
    width: 1920, height: 1080, fps: 30,
    codec: 'libx264', pixFmt: 'yuv420p', ext: 'mp4', crf: 18
  },
  '1080p': {
    width: 1920, height: 1080, fps: 30,
    codec: 'libx264', pixFmt: 'yuv420p', ext: 'mp4', crf: 18
  },
  '4k': {
    width: 3840, height: 2160, fps: 30,
    codec: 'libx264', pixFmt: 'yuv420p', ext: 'mp4', crf: 20
  },
  shorts: {
    width: 1080, height: 1920, fps: 30,
    codec: 'libx264', pixFmt: 'yuv420p', ext: 'mp4', crf: 18
  },
  tiktok: {
    width: 1080, height: 1920, fps: 30,
    codec: 'libx264', pixFmt: 'yuv420p', ext: 'mp4', crf: 18
  },
  reel: {
    width: 1080, height: 1920, fps: 30,
    codec: 'libx264', pixFmt: 'yuv420p', ext: 'mp4', crf: 18
  },
  square: {
    width: 1080, height: 1080, fps: 30,
    codec: 'libx264', pixFmt: 'yuv420p', ext: 'mp4', crf: 18
  },
  gif: {
    width: 640, height: 640, fps: 15,
    codec: 'gif', pixFmt: 'rgb24', ext: 'gif', gif: true
  },
  'webm-alpha': {
    width: 1920, height: 1080, fps: 30,
    codec: 'libvpx-vp9', pixFmt: 'yuva420p', ext: 'webm', crf: 30, alpha: true
  },
  'prores-alpha': {
    width: 1920, height: 1080, fps: 30,
    codec: 'prores_ks', pixFmt: 'yuva444p10le', ext: 'mov', profile: '4444', alpha: true
  },
  'prores-4444': {
    width: 1920, height: 1080, fps: 30,
    codec: 'prores_ks', pixFmt: 'yuva444p10le', ext: 'mov', profile: '4444', alpha: true
  }
};

export function getPreset(name) {
  const p = PRESETS[name];
  if (!p) throw new Error(`Unknown preset "${name}". Available: ${Object.keys(PRESETS).join(', ')}`);
  return { ...p };
}
