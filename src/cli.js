#!/usr/bin/env node
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join, resolve, extname } from 'path';
import { homedir } from 'os';
import { promises as fs, existsSync, readdirSync } from 'fs';
import { Composition, Layer, Track, Keyframe, Easing, kf } from './core/types.js';
import { LayerFactory } from './core/primitives.js';
import { renderComposition, renderStill, renderSheet } from './core/renderer.js';
import { PRESETS, getPreset } from './core/presets.js';
import { stagger, expr, wiggle, counter, loop, noise, linearGradient, radialGradient } from './core/helpers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Built-in example compositions
const examples = {
  basic: () => {
    const comp = new Composition({ width: 1920, height: 1080, fps: 30, duration: 3, backgroundColor: { r: 10, g: 10, b: 20 } });
    const bg = new Layer('bg');
    bg.addTrack('type', [kf(0, 'rect')]);
    bg.addTrack('fill', [kf(0, { r: 20, g: 20, b: 40 }), kf(1, { r: 60, g: 20, b: 60 }, 'easeInOutQuad')]);
    bg.addTrack('x', [kf(0, 0)]); bg.addTrack('y', [kf(0, 0)]);
    bg.addTrack('w', [kf(0, 1920)]); bg.addTrack('h', [kf(0, 1080)]);
    bg.depth = 0;
    comp.addLayer(bg);

    const circle = new Layer('circle');
    circle.addTrack('type', [kf(0, 'circle')]);
    circle.addTrack('fill', [kf(0, { r: 255, g: 100, b: 100 })]);
    circle.addTrack('x', [kf(0, 200), kf(0.5, 1720, 'easeInOutQuad'), kf(1, 200, 'easeInOutQuad')]);
    circle.addTrack('y', [kf(0, 540)]);
    circle.addTrack('r', [kf(0, 50), kf(0.5, 120, 'easeOutBack'), kf(1, 50, 'easeInBack')]);
    comp.addLayer(circle);

    const text = new Layer('title');
    text.addTrack('type', [kf(0, 'text')]);
    text.addTrack('text', [kf(0, 'MINI FRAMES')]);
    text.addTrack('font', [kf(0, 'bold 120px system-ui, sans-serif')]);
    text.addTrack('fill', [kf(0, { r: 255, g: 255, b: 255 })]);
    text.addTrack('x', [kf(0, 960)]);
    text.addTrack('y', [kf(0, 1200), kf(0.3, 400, 'easeOutBack')]);
    text.addTrack('opacity', [kf(0, 0), kf(0.2, 1, 'easeOutQuad'), kf(0.8, 1), kf(1, 0, 'easeInQuad')]);
    text.addTrack('align', [kf(0, 'center')]);
    comp.addLayer(text);
    return comp;
  },

  kinetic: () => {
    const comp = new Composition({ width: 1080, height: 1920, fps: 30, duration: 5, backgroundColor: { r: 0, g: 0, b: 0 } });
    const colors = [
      { r: 255, g: 70, b: 70 }, { r: 70, g: 255, b: 180 }, { r: 70, g: 180, b: 255 },
      { r: 255, g: 220, b: 70 }, { r: 220, g: 70, b: 255 }
    ];
    colors.forEach((color, i) => {
      const layer = new Layer(`ball${i}`);
      layer.addTrack('type', [kf(0, 'circle')]);
      layer.addTrack('fill', [kf(0, color)]);
      layer.addTrack('r', [kf(0, 60 + i * 10)]);
      const offset = i * 0.15;
      layer.addTrack('x', [kf(0, 100), kf(0.5 - offset, 980, 'easeInOutQuad'), kf(1, 100, 'easeInOutQuad')]);
      layer.addTrack('y', [kf(0, 200 + i * 300), kf(0.25, 1600, 'easeInQuad'), kf(0.5, 200 + i * 300, 'easeOutQuad'), kf(0.75, 1600, 'easeInQuad'), kf(1, 200 + i * 300, 'easeOutQuad')]);
      layer.addTrack('scale', [kf(0, 1), kf(0.25, 1.3, 'easeOutBack'), kf(0.5, 1, 'easeInBack'), kf(0.75, 1.3, 'easeOutBack'), kf(1, 1, 'easeInBack')]);
      comp.addLayer(layer);
    });
    return comp;
  },

  logo_reveal: () => {
    const comp = new Composition({ width: 1920, height: 1080, fps: 30, duration: 4, backgroundColor: { r: 15, g: 15, b: 25 } });
    for (let i = 0; i < 30; i++) {
      const p = new Layer(`particle${i}`);
      const x = Math.random() * 1920, y = Math.random() * 1080, delay = Math.random() * 0.5;
      p.addTrack('type', [kf(0, 'circle')]);
      p.addTrack('fill', [kf(0, { r: 100, g: 200, b: 255, a: 0.6 })]);
      p.addTrack('r', [kf(0, 2 + Math.random() * 4)]);
      p.addTrack('x', [kf(0, x), kf(1, x + (Math.random() - 0.5) * 200)]);
      p.addTrack('y', [kf(0, y), kf(1, y - 200 - Math.random() * 300, 'easeOutQuad')]);
      p.addTrack('opacity', [kf(0, 0), kf(delay, Math.random() * 0.5 + 0.3, 'easeOutQuad'), kf(0.8, Math.random() * 0.5 + 0.3), kf(1, 0, 'easeInQuad')]);
      p.depth = 0.5;
      comp.addLayer(p);
    }
    const logo = new Layer('logo');
    logo.addTrack('type', [kf(0, 'text')]);
    logo.addTrack('text', [kf(0, 'MINI FRAMES')]);
    logo.addTrack('font', [kf(0, '800 140px system-ui, sans-serif')]);
    logo.addTrack('fill', [kf(0, { r: 255, g: 255, b: 255 })]);
    logo.addTrack('x', [kf(0, 960)]); logo.addTrack('y', [kf(0, 540)]);
    logo.addTrack('align', [kf(0, 'center')]); logo.addTrack('baseline', [kf(0, 'middle')]);
    logo.addTrack('opacity', [kf(0, 0), kf(0.15, 0), kf(0.4, 1, 'easeOutExpo')]);
    logo.addTrack('scale', [kf(0, 0.3), kf(0.4, 1.05, 'easeOutBack'), kf(0.55, 1, 'easeInOutQuad')]);
    comp.addLayer(logo);
    const tag = new Layer('tagline');
    tag.addTrack('type', [kf(0, 'text')]);
    tag.addTrack('text', [kf(0, 'HTML → Canvas → MP4')]);
    tag.addTrack('font', [kf(0, '400 36px system-ui, sans-serif')]);
    tag.addTrack('fill', [kf(0, { r: 180, g: 220, b: 255 })]);
    tag.addTrack('x', [kf(0, 960)]); tag.addTrack('y', [kf(0, 660)]);
    tag.addTrack('align', [kf(0, 'center')]);
    tag.addTrack('opacity', [kf(0, 0), kf(0.4, 0), kf(0.65, 1, 'easeOutQuad')]);
    tag.addTrack('scale', [kf(0, 0.8), kf(0.65, 1, 'easeOutBack')]);
    comp.addLayer(tag);
    return comp;
  }
};

const EXAMPLES_DIR = join(__dirname, '..', 'examples');

/** `scenes` -> examples/scenes.composition.js (bare names only, no path chars). */
function examplePath(name) {
  if (/[\\/.]/.test(name)) return null;
  const p = join(EXAMPLES_DIR, `${name}.composition.js`);
  return existsSync(p) ? p : null;
}

/** Expand `~/…` and add `.js` when the extension is missing. */
function resolveFile(input) {
  const p = input.startsWith('~/') ? join(homedir(), input.slice(2)) : input;
  if (existsSync(p)) return resolve(p);
  if (!extname(p) && existsSync(`${p}.js`)) return resolve(`${p}.js`);
  return resolve(p);
}

async function loadComposition(input, props) {
  if (examples[input]) return examples[input]();
  const filepath = examplePath(input) || resolveFile(input);
  try {
    const mod = await import(`file://${filepath}?t=${Date.now()}`);
    if (mod.createComposition && typeof mod.createComposition === 'function') return mod.createComposition(props);
    if (mod.default && typeof mod.default === 'function') return mod.default(props);
    if (mod.composition) return mod.composition;
    throw new Error('Export a function returning Composition or export `composition`');
  } catch (e) {
    throw new Error(`Failed to load composition: ${e.message}`);
  }
}

function isFilePath(input) { return !examples[input] && !examplePath(input); }

function applyPreset(comp, presetName, argv) {
  if (!presetName) return;
  const p = getPreset(presetName);
  if (!argv.width) comp.width = p.width;
  if (!argv.height) comp.height = p.height;
  if (!argv.fps) comp.fps = p.fps;
  return p.ext;
}

// Range in seconds: "1.0-3.0"
function rangeToFrames(range, comp) {
  if (!range) return [0, comp.totalFrames - 1];
  if (typeof range === 'string' && range.includes('-')) {
    const [a, b] = range.split('-').map(Number);
    const s = Math.max(0, Math.round(a * comp.fps));
    const e = Math.min(comp.totalFrames - 1, Math.round(b * comp.fps));
    return [s, e];
  }
  if (typeof range === 'number') {
    const s = Math.max(0, Math.round(range * comp.fps));
    return [s, s];
  }
  return [0, comp.totalFrames - 1];
}

const argv = await yargs(hideBin(process.argv))
  .scriptName('mf')
  .usage('$0 <command> [options]')
  .command('render [composition]', 'Render composition to video (pipe or PNG)', y => y
    .positional('composition', { type: 'string', default: 'basic', description: 'Example name or path to .js file' })
    .option('output', { alias: 'o', type: 'string', default: 'output', description: 'Output directory' })
    .option('preset', { alias: 'p', type: 'string', default: 'youtube', description: `Export preset: ${Object.keys(PRESETS).join(', ')}` })
    .option('name', { alias: 'n', type: 'string', description: 'Output filename' })
    .option('width', { alias: 'w', type: 'number' })
    .option('height', { alias: 'h', type: 'number' })
    .option('fps', { type: 'number' })
    .option('duration', { alias: 'd', type: 'number' })
    .option('mode', { type: 'string', default: 'pipe', choices: ['pipe', 'png'], description: 'pipe = stream to ffmpeg, png = dump PNGs first' })
    .option('frames', { type: 'boolean', default: false, description: 'Also dump PNG frames (pipe mode)' })
    .option('workers', { type: 'number', default: 0, description: 'Parallel PNG workers (0 = auto off)' })
    .option('range', { type: 'string', description: 'Frame range in seconds, e.g. 1.0-3.0' })
    .option('crf', { type: 'number', description: 'Override quality (lower = better)' })
    .option('no-video', { type: 'boolean', default: false, description: 'Only dump PNG frames' })
    .option('props', { type: 'string', description: 'JSON props for parametric composition' })
    .option('captions', { type: 'string', description: 'Burn an SRT/VTT file over the video' })
    .option('resume', { type: 'boolean', default: false, description: 'Reuse PNG frames already rendered in <output>/frames' })
  )
  .command('still [composition]', 'Render a single frame to PNG', y => y
    .positional('composition', { type: 'string', default: 'basic' })
    .option('at', { type: 'number', default: 1.0, description: 'Time in seconds' })
    .option('output', { alias: 'o', type: 'string', default: 'still.png' })
    .option('width', { alias: 'w', type: 'number' })
    .option('height', { alias: 'h', type: 'number' })
    .option('preset', { alias: 'p', type: 'string' })
    .option('props', { type: 'string' })
    .option('captions', { type: 'string', description: 'Burn an SRT/VTT file over the frame' })
  )
  .command('sheet [composition]', 'Render a contact sheet of thumbnails', y => y
    .positional('composition', { type: 'string', default: 'basic' })
    .option('count', { type: 'number', default: 12 })
    .option('cols', { type: 'number', default: 4 })
    .option('output', { alias: 'o', type: 'string', default: 'sheet.png' })
    .option('props', { type: 'string' })
    .option('captions', { type: 'string', description: 'Burn an SRT/VTT file' })
  )
  .command('batch [composition]', 'Render one video per data row (JSON/CSV)', y => y
    .positional('composition', { type: 'string', required: true, description: 'Template composition file' })
    .option('data', { alias: 'i', type: 'string', required: true, description: 'JSON array or CSV file' })
    .option('output', { alias: 'o', type: 'string', default: 'output/batch' })
    .option('preset', { alias: 'p', type: 'string', default: 'youtube' })
    .option('workers', { type: 'number', default: 0 })
  )
  .command('list', 'List built-in examples and presets')
  .command('init [name]', 'Create a new composition file', y => y
    .positional('name', { type: 'string', default: 'my-composition' })
  )
  .demandCommand(1)
  .help()
  .strict()
  .parse();

async function loadProps(str) { return str ? JSON.parse(str) : undefined; }

function applyCaptions(comp, argv) {
  if (argv.captions) comp.addCaptions(resolveFile(argv.captions));
  return comp;
}

if (argv._[0] === 'list') {
  console.log('Examples:');
  for (const [name, fn] of Object.entries(examples)) {
    const c = fn();
    console.log(`  ${name}  ${c.width}x${c.height} @ ${c.fps}fps  ${c.duration}s  ${c.totalFrames} frames  ${c.layers.length} layers`);
  }
  for (const file of readdirSync(EXAMPLES_DIR).filter(f => f.endsWith('.composition.js'))) {
    const name = file.replace('.composition.js', '');
    if (examples[name]) continue;
    try {
      const c = await loadComposition(name);
      console.log(`  ${name}  ${c.width}x${c.height} @ ${c.fps}fps  ${c.duration}s  ${c.totalFrames} frames  ${c.layers.length} layers`);
    } catch { /* skip broken example */ }
  }
  console.log('\nPresets:');
  for (const [name, p] of Object.entries(PRESETS)) {
    console.log(`  ${name.padEnd(14)} ${p.width}x${p.height} @ ${p.fps}fps  ${p.codec}  .${p.ext}`);
  }
  process.exit(0);
}

if (argv._[0] === 'init') {
  const name = argv.name;
  // `mini-frames` resolves both when installed as a dependency and inside the
  // repo itself (Node package self-reference), so generated files are portable.
  const content = `import { Composition, Layer, kf, stagger, expr, wiggle, counter, linearGradient } from 'mini-frames';

export default function createComposition() {
  const comp = new Composition({
    width: 1920,
    height: 1080,
    fps: 30,
    duration: 5,
    backgroundColor: { r: 12, g: 12, b: 18 }
  });

  // Example: animated title
  const title = new Layer('title');
  title.addTrack('type', [kf(0, 'text')]);
  title.addTrack('text', [kf(0, 'HELLO WORLD')]);
  title.addTrack('font', [kf(0, '800 120px system-ui, sans-serif')]);
  title.addTrack('fill', [kf(0, linearGradient([[0, '#ff5f6d'], [1, '#ffc371']], 45))]);
  title.addTrack('x', [kf(0, 960)]);
  title.addTrack('y', [kf(0, 540)]);
  title.addTrack('align', [kf(0, 'center')]);
  title.addTrack('baseline', [kf(0, 'middle')]);
  title.addTrack('opacity', [kf(0, 0), kf(0.4, 1, 'easeOutExpo')]);
  title.addTrack('scale', [kf(0, 0.5), kf(0.5, 1, 'easeOutBack')]);
  comp.addLayer(title);

  return comp;
}
`;
  await fs.writeFile(join(process.cwd(), `${name}.js`), content);
  console.log(`Created ${name}.js`);
  process.exit(0);
}

if (argv._[0] === 'render') {
  const props = await loadProps(argv.props);
  const comp = applyCaptions(await loadComposition(argv.composition, props), argv);
  if (argv.width) comp.width = argv.width;
  if (argv.height) comp.height = argv.height;
  if (argv.fps) comp.fps = argv.fps;
  if (argv.duration) comp.duration = argv.duration;
  applyPreset(comp, argv.preset, argv);

  const [s, e] = rangeToFrames(argv.range, comp);
  const outputDir = resolve(argv.output);
  const compPath = isFilePath(argv.composition) && argv.workers > 1 ? resolveFile(argv.composition) : null;

  const mode = compPath ? 'png' : argv.mode;
  const workers = compPath ? argv.workers : 0;

  const result = await renderComposition(comp, outputDir, {
    mp4: !argv.noVideo,
    resume: argv.resume,
    mode,
    name: argv.name,
    presetName: argv.preset,
    crf: argv.crf,
    workers,
    dumpFrames: argv.frames,
    compPath,
    startFrame: s,
    endFrame: e,
    onProgress: (done, total) => {
      if (done % 10 === 0 || done === total) process.stdout.write(`\rFrame ${done}/${total} (${Math.round(done / total * 100)}%)`);
    }
  });
  process.stdout.write('\n');
  if (argv.resume && result && result.rendered != null) {
    console.log(`resume: ${result.rendered} frame(s) rendered, ${result.reused} reused`);
  }
  process.exit(0);
}

if (argv._[0] === 'still') {
  const props = await loadProps(argv.props);
  const comp = applyCaptions(await loadComposition(argv.composition, props), argv);
  if (argv.preset) applyPreset(comp, argv.preset, argv);
  if (argv.width) comp.width = argv.width;
  if (argv.height) comp.height = argv.height;
  const t = Math.min(1, Math.max(0, argv.at / comp.duration));
  const out = resolve(argv.output);
  await renderStill(comp, t, out);
  console.log(out);
  process.exit(0);
}

if (argv._[0] === 'sheet') {
  const props = await loadProps(argv.props);
  const comp = applyCaptions(await loadComposition(argv.composition, props), argv);
  const out = resolve(argv.output);
  await renderSheet(comp, argv.count, out, { cols: argv.cols });
  console.log(out);
  process.exit(0);
}

if (argv._[0] === 'batch') {
  const dataPath = resolve(argv.data);
  const raw = await fs.readFile(dataPath, 'utf8');
  let rows;
  if (dataPath.endsWith('.json')) {
    rows = JSON.parse(raw);
  } else {
    const lines = raw.split(/\r?\n/).filter(Boolean);
    const headers = lines[0].split(',').map(h => h.trim());
    rows = lines.slice(1).map(line => {
      const cells = line.split(',');
      const o = {};
      headers.forEach((h, i) => o[h] = cells[i]?.trim());
      return o;
    });
  }
  const templatePath = resolve(argv.composition);
  await fs.mkdir(argv.output, { recursive: true });
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const comp = await loadComposition(templatePath, row);
    applyPreset(comp, argv.preset, {});
    const dir = join(argv.output, `item_${String(i).padStart(3, '0')}`);
    process.stdout.write(`\n[${i + 1}/${rows.length}] ${dir}\n`);
    await renderComposition(comp, dir, {
      mp4: true, mode: 'pipe', presetName: argv.preset,
      onProgress: (done, total) => {
        if (done % 20 === 0 || done === total) process.stdout.write(`\r  frame ${done}/${total}`);
      }
    });
  }
  process.stdout.write('\nBatch complete.\n');
  process.exit(0);
}