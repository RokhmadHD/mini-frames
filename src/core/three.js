/**
 * Lightweight 3D for the Canvas 2D renderer.
 *
 * There is no WebGL here on purpose: the engine renders through Skia
 * (@napi-rs/canvas), which has no GL context. Instead we project vertices with a
 * pinhole camera and paint sorted polygons — enough for floating cards, grids,
 * particles and wireframes, with zero native dependencies.
 *
 *   const s = scene3d([
 *     box({ color: '#00F5D4' }),
 *     grid3d({ size: 12, divisions: 12 }),
 *   ], { camera: { y: 1.6, z: 6 } });
 *
 *   s.addExpr('rotateY', expr((t) => t * Math.PI * 2));
 */
import { Layer, kf, parseColor } from './types.js';

const UP = [0, 1, 0];
const rad = (deg) => (deg * Math.PI) / 180;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a) => Math.hypot(a[0], a[1], a[2]) || 1;
const normalize = (a) => {
  const l = length(a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Rotate a point by [rx, ry, rz] radians (X, then Y, then Z). */
export function rotatePoint(p, [rx = 0, ry = 0, rz = 0] = []) {
  let [x, y, z] = p;
  if (rx) {
    const c = Math.cos(rx), s = Math.sin(rx);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  if (rz) {
    const c = Math.cos(rz), s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return [x, y, z];
}

/**
 * Pinhole camera looking from (x,y,z) at (targetX,targetY,targetZ).
 * Returned basis: f = forward, r = right, u = up.
 */
export function makeCamera({
  x = 0, y = 0, z = 6,
  targetX = 0, targetY = 0, targetZ = 0,
  fov = 50, near = 0.1, far = 200,
} = {}) {
  const eye = [x, y, z];
  const f = normalize(sub([targetX, targetY, targetZ], eye));
  let r = cross(f, UP);
  // Looking straight up/down makes f parallel to UP; pick another reference.
  if (length(r) < 1e-6) r = cross(f, [0, 0, 1]);
  r = normalize(r);
  const u = cross(r, f);
  return { eye, f, r, u, fov, near, far };
}

/**
 * Project a world point to screen space.
 * `depth` is the distance along the camera axis; `visible` is false behind the
 * near plane or past the far plane.
 */
export function projectPoint(p, cam, width, height) {
  const d = sub(p, cam.eye);
  const depth = dot(d, cam.f);
  if (!(depth > cam.near) || depth > cam.far) {
    return { x: 0, y: 0, depth, visible: false };
  }
  const focal = height / 2 / Math.tan(rad(cam.fov) / 2);
  return {
    x: width / 2 + (focal * dot(d, cam.r)) / depth,
    y: height / 2 - (focal * dot(d, cam.u)) / depth,
    depth,
    visible: true,
  };
}

/* ------------------------------------------------------------------ *
 * geometry (plain data)
 * ------------------------------------------------------------------ */

/** Custom mesh: vertices [[x,y,z]…], faces as index loops (3 or 4 indices). */
export function mesh(vertices, faces, options = {}) {
  return { kind: 'mesh', vertices, faces, ...options };
}

const CUBE_FACES = [
  [4, 5, 6, 7], // +z front
  [1, 0, 3, 2], // -z back
  [5, 1, 2, 6], // +x right
  [0, 4, 7, 3], // -x left
  [3, 7, 6, 2], // +y top
  [0, 1, 5, 4], // -y bottom
];

export function box({
  w = 1, h = 1, d = 1,
  color = '#eaf6ff', stroke, strokeWidth = 1,
  wireframe = false, shading = true,
  position = [0, 0, 0], rotation = [0, 0, 0],
} = {}) {
  const [hw, hh, hd] = [w / 2, h / 2, d / 2];
  const vertices = [
    [-hw, -hh, -hd], [hw, -hh, -hd], [hw, hh, -hd], [-hw, hh, -hd],
    [-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd],
  ];
  return mesh(vertices, CUBE_FACES, {
    color, stroke, strokeWidth, wireframe, shading, position, rotation,
  });
}

/**
 * Quad on the XY plane facing +z. Quads have no inside, so they are drawn
 * double-sided unless you pass `twoSided: false`.
 */
export function plane3d({
  w = 2, h = 2, color = '#eaf6ff', stroke, strokeWidth = 1,
  wireframe = false, shading = false, twoSided = true,
  position = [0, 0, 0], rotation = [0, 0, 0],
} = {}) {
  const [hw, hh] = [w / 2, h / 2];
  return mesh(
    [[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]],
    [[0, 1, 2, 3]],
    { color, stroke, strokeWidth, wireframe, shading, twoSided, position, rotation },
  );
}

/** Grid of lines on the XZ plane (y = 0 by default). */
export function grid3d({
  size = 10, divisions = 10, color = 'rgba(0,245,212,0.25)',
  width = 1, y = 0, position = [0, 0, 0], rotation = [0, 0, 0],
} = {}) {
  const step = size / divisions;
  const half = size / 2;
  const segments = [];
  for (let i = 0; i <= divisions; i++) {
    const v = -half + i * step;
    segments.push([[-half, 0, v], [half, 0, v]]);
    segments.push([[v, 0, -half], [v, 0, half]]);
  }
  return { kind: 'lines', segments, color, width, y, position, rotation };
}

/** Deterministic point cloud (seeded, so renders match). */
export function points3d({
  count = 160, spread = 6, seed = 7, color = 'rgba(0,245,212,0.7)',
  size = 2.4, depth = 0.5, position = [0, 0, 0], rotation = [0, 0, 0],
} = {}) {
  // Small local PRNG: independent of rand() so geometry stays stable.
  let s = (seed * 2654435761) % 4294967296;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const points = [];
  for (let i = 0; i < count; i++) {
    points.push([
      (next() - 0.5) * spread,
      (next() - 0.5) * spread * depth,
      (next() - 0.5) * spread,
    ]);
  }
  return { kind: 'points', points, color, size, position, rotation };
}

/** Polyline through explicit points. */
export function line3d(points, {
  color = '#00f5d4', width = 2, closed = false,
  position = [0, 0, 0], rotation = [0, 0, 0],
} = {}) {
  const segments = [];
  for (let i = 0; i < points.length - 1; i++) segments.push([points[i], points[i + 1]]);
  if (closed && points.length > 2) segments.push([points[points.length - 1], points[0]]);
  return { kind: 'lines', segments, color, width, position, rotation };
}

/* ------------------------------------------------------------------ *
 * layer
 * ------------------------------------------------------------------ */

/**
 * A 3D layer. Everything animatable is a normal track, so `addTrack`,
 * `addExpr` and the scene window all work as usual:
 *
 *   s.addTrack('rotateY', [kf(0, 0), kf(1, Math.PI * 2)])
 *   s.addTrack('camZ', [kf(0, 9), kf(1, 5, 'easeInOutQuad')])
 */
export function orbit({ radius = 6, speed = 1, height = 0, target = [0, 0, 0], phase = 0 } = {}) {
  const [tx = 0, ty = 0, tz = 0] = target;
  return {
    camX: (t) => tx + Math.cos(t * speed * Math.PI * 2 + phase) * radius,
    camY: () => ty + height,
    camZ: (t) => tz + Math.sin(t * speed * Math.PI * 2 + phase) * radius,
  };
}

export function scene3d(objects = [], options = {}) {
  const {
    name = 'scene3d',
    camera = {},
    rotate = {},
    fog = null,
    light = [0.4, 0.8, 0.6],
    cull = false,
    axes = false,
    opacity = 1,
    depth,
  } = options;

  const sceneObjects = [...objects];
  if (axes) {
    const len = typeof axes === 'number' ? axes : 2;
    sceneObjects.push(
      line3d([[0, 0, 0], [len, 0, 0]], { color: '#ff4d4d', width: 2 }),
      line3d([[0, 0, 0], [0, len, 0]], { color: '#4dff4d', width: 2 }),
      line3d([[0, 0, 0], [0, 0, len]], { color: '#4d94ff', width: 2 }),
    );
  }

  const layer = new Layer(name);
  layer.addTrack('type', [kf(0, 'three')]);
  layer.addTrack('scene', [kf(0, { objects: sceneObjects, fog, light, cull })]);

  const camX = camera.x ?? 0;
  const camY = camera.y ?? 0;
  const camZ = camera.z ?? 6;
  if (typeof camX === 'function') layer.addExpr('camX', camX);
  else layer.addTrack('camX', [kf(0, camX)]);
  if (typeof camY === 'function') layer.addExpr('camY', camY);
  else layer.addTrack('camY', [kf(0, camY)]);
  if (typeof camZ === 'function') layer.addExpr('camZ', camZ);
  else layer.addTrack('camZ', [kf(0, camZ)]);
  layer.addTrack('camTargetX', [kf(0, camera.targetX ?? 0)]);
  layer.addTrack('camTargetY', [kf(0, camera.targetY ?? 0)]);
  layer.addTrack('camTargetZ', [kf(0, camera.targetZ ?? 0)]);
  layer.addTrack('camFov', [kf(0, camera.fov ?? 50)]);
  layer.addTrack('camNear', [kf(0, camera.near ?? 0.1)]);
  layer.addTrack('camFar', [kf(0, camera.far ?? 200)]);

  layer.addTrack('rotateX', [kf(0, rotate.x ?? 0)]);
  layer.addTrack('rotateY', [kf(0, rotate.y ?? 0)]);
  layer.addTrack('rotateZ', [kf(0, rotate.z ?? 0)]);

  if (opacity !== 1) layer.addTrack('opacity', [kf(0, opacity)]);
  if (depth !== undefined) layer.depth = depth;
  return layer;
}

/* ------------------------------------------------------------------ *
 * painter
 * ------------------------------------------------------------------ */

const toRgba = (value, alpha = 1) => {
  const c = parseColor(value) || { r: 234, g: 246, b: 255, a: 1 };
  const a = (c.a ?? 1) * alpha;
  return `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${Math.max(0, Math.min(1, a))})`;
};

const lerpColor = (value, towards, amount) => {
  const c = parseColor(value) || { r: 234, g: 246, b: 255, a: 1 };
  const t = parseColor(towards) || { r: 0, g: 0, b: 0, a: 1 };
  const k = Math.max(0, Math.min(1, amount));
  return `rgb(${Math.round(c.r + (t.r - c.r) * k)},${Math.round(c.g + (t.g - c.g) * k)},${Math.round(c.b + (t.b - c.b) * k)})`;
};

const faceNormal = (pts) => {
  const a = sub(pts[1], pts[0]);
  const b = sub(pts[2], pts[0]);
  return normalize(cross(a, b));
};

/** Paint a 3D scene into the current context (absolute coordinates). */
export function drawScene3d(ctx, style, width, height) {
  const scene = style.scene;
  if (!scene || !Array.isArray(scene.objects) || !scene.objects.length) return;

  const cam = makeCamera({
    x: style.camX ?? 0,
    y: style.camY ?? 0,
    z: style.camZ ?? 6,
    targetX: style.camTargetX ?? 0,
    targetY: style.camTargetY ?? 0,
    targetZ: style.camTargetZ ?? 0,
    fov: style.camFov ?? 50,
    near: style.camNear ?? 0.1,
    far: style.camFar ?? 200,
  });

  const worldRot = [style.rotateX ?? 0, style.rotateY ?? 0, style.rotateZ ?? 0];
  const light = normalize(scene.light || [0.4, 0.8, 0.6]);
  const fog = scene.fog;
  const fogAmount = (depth) => {
    if (!fog) return 0;
    const near = fog.near ?? cam.near;
    const far = fog.far ?? cam.far;
    return Math.max(0, Math.min(1, (depth - near) / Math.max(1e-6, far - near)));
  };

  const faces = [];
  const lines = [];
  const dots = [];

  for (const obj of scene.objects) {
    if (!obj) continue;
    const objRot = obj.rotation || [0, 0, 0];
    const objPos = obj.position || [0, 0, 0];
    const place = (p) => add(rotatePoint(rotatePoint(p, objRot), worldRot), objPos);

    if (obj.kind === 'mesh') {
      const world = obj.vertices.map(place);
      for (const face of obj.faces) {
        const pts = face.map((i) => world[i]);
        if (obj.wireframe) {
          for (let i = 0; i < pts.length; i++) {
            lines.push({
              a: pts[i], b: pts[(i + 1) % pts.length],
              color: obj.color, width: obj.strokeWidth ?? 1.5,
            });
          }
          continue;
        }
        faces.push({ pts, obj });
      }
      if (obj.stroke && !obj.wireframe) {
        for (const face of obj.faces) {
          const pts = face.map((i) => world[i]);
          for (let i = 0; i < pts.length; i++) {
            lines.push({ a: pts[i], b: pts[(i + 1) % pts.length], color: obj.stroke, width: obj.strokeWidth ?? 1 });
          }
        }
      }
      continue;
    }

    if (obj.kind === 'lines') {
      for (const [a, b] of obj.segments) {
        const pa = place([a[0], a[1] + (obj.y ?? 0), a[2]]);
        const pb = place([b[0], b[1] + (obj.y ?? 0), b[2]]);
        lines.push({ a: pa, b: pb, color: obj.color, width: obj.width ?? 1 });
      }
      continue;
    }

    if (obj.kind === 'points') {
      for (const p of obj.points) dots.push({ p: place(p), color: obj.color, size: obj.size ?? 2 });
    }
  }

  // Depth-sorted painting: far polygons first.
  const project = (p) => projectPoint(p, cam, width, height);
  const items = [];

  for (const f of faces) {
    const proj = f.pts.map(project);
    if (proj.some((p) => !p.visible)) continue;
    const depth = proj.reduce((s, p) => s + p.depth, 0) / proj.length;

    if (scene.cull && !f.obj.twoSided) {
      // Screen space has y pointing down, so a front-facing (CCW) polygon gets a
      // negative signed area here; anything else faces away from the camera.
      let area = 0;
      for (let i = 0; i < proj.length; i++) {
        const a = proj[i];
        const b = proj[(i + 1) % proj.length];
        area += a.x * b.y - b.x * a.y;
      }
      if (area >= 0) continue;
    }

    let color = f.obj.color ?? '#eaf6ff';
    if (f.obj.shading) {
      const n = faceNormal(f.pts);
      // With culling on, back faces never reach here, so a clamped lambert term
      // is safe; without culling we need |dot| or the far side goes black.
      const oneSided = scene.cull && !f.obj.twoSided;
      const lambert = oneSided ? Math.max(0, dot(n, light)) : Math.abs(dot(n, light));
      const shade = 0.35 + 0.75 * lambert;
      const c = parseColor(color) || { r: 234, g: 246, b: 255 };
      color = `rgb(${Math.round(c.r * shade)},${Math.round(c.g * shade)},${Math.round(c.b * shade)})`;
    }
    if (fog) color = lerpColor(color, fog.color ?? '#000', fogAmount(depth));
    items.push({ kind: 'face', depth, proj, color, obj: f.obj });
  }

  for (const l of lines) {
    const a = project(l.a);
    const b = project(l.b);
    if (!a.visible || !b.visible) continue;
    const depth = (a.depth + b.depth) / 2;
    const color = fog ? lerpColor(l.color, fog.color ?? '#000', fogAmount(depth)) : l.color;
    items.push({ kind: 'line', depth, a, b, color, width: l.width });
  }

  for (const d of dots) {
    const p = project(d.p);
    if (!p.visible) continue;
    const color = fog ? lerpColor(d.color, fog.color ?? '#000', fogAmount(p.depth)) : d.color;
    items.push({ kind: 'dot', depth: p.depth, p, color, size: d.size });
  }

  items.sort((a, b) => b.depth - a.depth);

  for (const it of items) {
    if (it.kind === 'face') {
      ctx.beginPath();
      it.proj.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = toRgba(it.color);
      ctx.fill();
      continue;
    }
    if (it.kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(it.a.x, it.a.y);
      ctx.lineTo(it.b.x, it.b.y);
      ctx.strokeStyle = toRgba(it.color);
      ctx.lineWidth = it.width ?? 1;
      ctx.stroke();
      continue;
    }
    ctx.beginPath();
    ctx.arc(it.p.x, it.p.y, Math.max(0.4, (it.size ?? 2) * (1 + 2 / it.p.depth)), 0, Math.PI * 2);
    ctx.fillStyle = toRgba(it.color);
    ctx.fill();
  }
}
