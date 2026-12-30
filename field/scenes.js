// Every scene the dots can stand in: how it is built and how the camera looks at it.
// The page picks one with data-scene. How a scene moves is in shaders.js, under its name.
//
// `view(p, t)` gets the scroll through the scene (0..1) and the seconds so far. `yaw` and
// `pitch` turn the camera around `look`, `dist` is how far away it is. `dot` is how large the
// dots are, in pixels on a screen 900 high: smaller where there is more to draw.

import { hash, Kit, letters, picture } from './kit.js';
import { gym, pose } from './gym.js';

const TAU = Math.PI * 2;
const GOLDEN = 2.399963229728653;
const mix = (a, b, u) => a + (b - a) * u;
const ease = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
const ramp = (a, b, x) => ease((x - a) / (b - a));
const steps = (n, make) => Array.from({ length: n + 1 }, (_, i) => make(i / n));

/** Loose dots that leave a ball of radius `r`. */
const leaving = (kit, r, n) => kit.put(n, (dot, i) => {
  const up = 1 - (2 * (i + 0.5)) / n;
  const s = Math.sqrt(1 - up * up);
  dot.x = Math.cos(i * GOLDEN) * s * r; dot.y = up * r; dot.z = Math.sin(i * GOLDEN) * s * r;
  dot.param = hash(i + 3);
}, { group: 98, solid: 0, size: 0.85 });

const FACE_SIZE = 2.5 / 800;
/** The photo as rows of dots over its real relief. Made outside the page; see data/README.md. */
function face(kit, { portrait }) {
  kit.put(portrait.length / 4, (dot, i) => {
    const [x, y, z, a] = portrait.subarray(i * 4, i * 4 + 4);
    dot.x = (x / 40) * FACE_SIZE;
    dot.y = (-15 - y / 40) * FACE_SIZE;
    // Shallow: seen from this close, its full depth would stretch the face.
    dot.z = (z / 40 - 560) * FACE_SIZE * 0.2;
    dot.size = 1.08 * (0.74 + 0.26 * Math.max(0, Math.min(1, (z / 28800 - 0.45) / 0.5)));
    dot.a = a / 32000;
    dot.param = hash(i);
  }, { solid: 0 });
}

/** A sheet of dots; the waves are in the shader. */
function sea(kit) {
  const [w, h] = [4.6, 4];
  const across = Math.round(w / kit.pitch);
  const down = Math.round(h / kit.pitch);
  for (let row = 0; row <= down; row++) kit.put(across, (dot, i) => {
    dot.x = ((i + (row % 2) * 0.5) / across - 0.5) * w;
    dot.z = (row / down - 0.5) * h;
    dot.ny = 1;
    const edge = Math.hypot(dot.x / (w / 2), dot.z / (h / 2));
    if (edge > 0.72 + 0.3 * hash(row * 997 + i)) dot.a = 0;
  });
}

const LON = (11.97 * Math.PI) / 180;
const LAT = (57.7 * Math.PI) / 180;
const onEarth = (lat, lon, r = 1) => [Math.cos(lat) * Math.sin(lon) * r, Math.sin(lat) * r, Math.cos(lat) * Math.cos(lon) * r];

function earth(kit, { land }) {
  kit.fill(4 * Math.PI, (dot, i, n) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const lon = ((i * GOLDEN) % TAU) - Math.PI;
    const s = Math.sqrt(1 - y * y);
    dot.x = dot.nx = Math.sin(lon) * s; dot.y = dot.ny = y; dot.z = dot.nz = Math.cos(lon) * s;
    dot.group = land((lon + Math.PI) / TAU, Math.acos(y) / Math.PI) ? 1 : 0;
  });
  // Göteborg: a pin, and rings that spread from it.
  kit.line([onEarth(LAT, LON), onEarth(LAT, LON, 1.34)], { group: 2 });
  kit.ball(onEarth(LAT, LON, 1.38), 0.045, { group: 2 });
  for (let ring = 0; ring < 3; ring++) kit.put(46, (dot, i, n) => {
    [dot.x, dot.y, dot.z] = onEarth(LAT, LON);
    dot.param = ring / 3 + (i / n) * 0.3333;
  }, { group: 3, solid: 0 });
}

/** One body of liquid that lets go of others. Their places are in the shader. */
function cells(kit) {
  [0.62, 0.3, 0.24, 0.19, 0.14, 0.1].forEach((r, g) => {
    kit.ball([0, 0, 0], r, { group: g, param: r });
    if (g) kit.put(Math.round(0.9 / kit.pitch), () => {}, { group: 10 + g, param: (i, n) => i / n, solid: 0 });
  });
}

function candles(kit) {
  // Down, doubt, and then up.
  const prices = [0.3, 0.42, 0.36, 0.24, 0.3, 0.16, 0.05, 0.12, 0.02, 0.1, 0.24, 0.18, 0.34, 0.5, 0.43, 0.6, 0.78, 0.7, 0.92, 1.12, 1.3];
  const y = (v) => v * 1.05 - 0.62;
  const middles = [];
  for (let i = 0; i < 20; i++) {
    const [open, price] = [prices[i], prices[i + 1]];
    const x = (i - 9.5) * 0.15;
    const up = price >= open;
    const tall = Math.max(0.05, Math.abs(price - open) * 1.05);
    const o = { group: i, a: up ? 2.4 : 0.8 };
    kit.box([x, (y(open) + y(price)) / 2, 0], [0.095, tall, 0.095], o);
    kit.line([[x, Math.min(y(open), y(price)) - 0.05 - hash(i) * 0.09, 0], [x, Math.max(y(open), y(price)) + 0.05 + hash(i + 50) * 0.1, 0]], o);
    middles.push([x, y((open + price) / 2) + 0.2, 0.2]);
  }
  kit.line(middles, { group: 90 });
  for (const z of steps(9, (u) => mix(-0.8, 0.8, u))) kit.line([[-1.6, -0.76, z], [1.6, -0.76, z]], { group: 91, a: 0.22 });
}

function city(kit) {
  const step = 0.36;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const far = Math.hypot(i, j);
    if (far > 4.5) continue;
    const seed = i * 13 + j * 57;
    const h = 0.1 + (0.3 + hash(seed) * 1.25) * Math.exp(-far * far * 0.1) * (hash(seed + 3) > 0.12 ? 1 : 0.4);
    kit.box([i * step, -0.6 + h / 2, j * step], [0.2 + hash(seed + 1) * 0.05, h, 0.2 + hash(seed + 2) * 0.05], { group: Math.floor(far * 9) });
  }
  // Traffic between the blocks.
  for (let i = -4; i < 4; i++) for (const lane of [-1, 1]) {
    const c = (i + 0.5) * step + lane * 0.022;
    const speed = lane * (0.1 + 0.1 * hash(i + lane));
    for (const axis of [0, 1]) kit.put(12, (dot, k) => {
      const run = (hash(k * 3 + i) - 0.5) * 3.4;
      dot.x = axis ? c : run; dot.z = axis ? run : c; dot.y = -0.585;
    }, { group: 90 + axis, param: speed, solid: 0 });
  }
}

const SCREEN = { w: 1.86, h: 1.14, y: -0.56, z: -0.5, lean: 0.26 };
const onScreen = (u, v, lift = 0) => {
  const up = v * SCREEN.h;
  return [(u - 0.5) * SCREEN.w, SCREEN.y + up * Math.cos(SCREEN.lean) + lift * Math.sin(SCREEN.lean), SCREEN.z - up * Math.sin(SCREEN.lean) + lift * Math.cos(SCREEN.lean)];
};

function computer(kit) {
  kit.box([0, -0.6, 0.12], [1.9, 0.05, 1.2], { a: 0.5 });
  for (let row = 0; row < 5; row++) for (let i = 0; i < 13; i++) {
    if (row === 4 && i > 3 && i < 9) continue;
    kit.box([(i - 6) * 0.128, -0.55, -0.28 + row * 0.115], [0.085, 0.02, 0.07]);
  }
  kit.box([0, -0.55, 0.18], [0.6, 0.02, 0.07]);
  for (const inset of [0, 1]) {
    const [u, v] = [(inset * kit.pitch) / SCREEN.w, (inset * kit.pitch) / SCREEN.h];
    kit.line([onScreen(u, 0.02), onScreen(u, 1 - v), onScreen(1 - u, 1 - v), onScreen(1 - u, 0.02), onScreen(u, 0.02)]);
  }
  // The lid, so nothing shows through it.
  kit.fill(SCREEN.w * SCREEN.h, (dot, i) => {
    [dot.x, dot.y, dot.z] = onScreen((i * 0.7548776662466927) % 1, 0.02 + 0.98 * ((i * 0.5698402909980532) % 1), -0.03);
    dot.nz = Math.cos(SCREEN.lean); dot.ny = Math.sin(SCREEN.lean);
  }, { a: 0 });
}

function laptop(kit) {
  computer(kit);
  const lines = 11;
  const thick = kit.pitch / SCREEN.h;
  for (let line = 0; line < lines; line++) {
    const depth = [0, 1, 1, 2, 3, 2, 1, 0, 1, 2, 1][line];
    let u = 0.11 + depth * 0.05;
    const v = 0.91 - line * 0.077;
    const words = 1 + Math.floor(hash(line * 3 + 1) * 4);
    for (let w = 0; w < words; w++) {
      const long = 0.05 + hash(line * 7 + w * 3) * 0.15;
      if (u + long > 0.95) break;
      const at = (line + w / words) / lines;
      const a = [1, 0.45, 0.75, 0.3][Math.floor(hash(line * 5 + w * 11) * 4)];
      for (const row of [0, 1]) kit.line([onScreen(u, v - row * thick, 0.012), onScreen(u + long, v - row * thick, 0.012)], { group: 1, a, param: (i, n) => at + (i / n) * (1 / words / lines) });
      u += long + 0.035;
    }
  }
}

function chart(kit) {
  computer(kit);
  const tall = [0.22, 0.34, 0.28, 0.46, 0.4, 0.62, 0.55, 0.8, 0.98];
  const top = tall.map((h, i) => [(i - 4) * 0.19, -0.35 + h + 0.12, -0.12]);
  tall.forEach((h, i) => kit.box([(i - 4) * 0.19, -0.35 + h / 2, -0.12], [0.11, h, 0.11], { group: 10 + i }));
  kit.line(top, { group: 20 });
  top.forEach((at) => kit.ball(at, 0.03, { group: 20 }));
}

function bulb(kit) {
  const glass = (u) => {
    const a = u * 2.42;
    if (a < 2.05) return [Math.sin(a) * 0.68, 0.3 + Math.cos(a) * 0.68];
    const k = (a - 2.05) / 0.37;
    return [mix(Math.sin(2.05) * 0.68, 0.27, ease(k)), mix(0.3 + Math.cos(2.05) * 0.68, -0.55, k)];
  };
  kit.lathe(steps(60, glass), { a: 0.75, solid: 0, group: 3 });
  // The screw, its threads pressed into it, and the foot.
  kit.lathe(steps(40, (u) => [0.27 + 0.022 * Math.sin(u * TAU * 4), mix(-0.55, -0.95, u)]));
  kit.lathe(steps(6, (u) => [0.25 * (1 - u * 0.75), -0.96 - u * 0.12]));
  for (const s of [-1, 1]) kit.line([[s * 0.07, -0.5, 0], [s * 0.1, 0, 0], [s * 0.24, 0.3, 0]]);
  for (const lift of [0, 1, 2]) kit.line(steps(80, (u) => [mix(-0.24, 0.24, u), 0.3 + lift * kit.pitch * 0.8 + 0.07 * Math.sin(u * TAU * 3), 0.05 * Math.cos(u * TAU * 3)]), { group: 1 });
  // Rays: rows of dots that leave the bulb.
  kit.put(90 * 9, (dot, i) => {
    const ray = i % 90;
    const up = 1 - (2 * (ray + 0.5)) / 90;
    const s = Math.sqrt(1 - up * up);
    dot.x = Math.cos(ray * GOLDEN) * s; dot.z = Math.sin(ray * GOLDEN) * s; dot.y = up + 0.3;
    dot.param = Math.floor(i / 90) / 9;
  }, { group: 2, solid: 0 });
}

function phone(kit) {
  const [w, h, t] = [1.02, 2.08, 0.12];
  const round = (r, k) => steps(96, (u) => {
    const a = u * TAU + 0.0001;
    return [Math.sign(Math.cos(a)) * (w / 2 - r) + Math.cos(a) * r, Math.sign(Math.sin(a)) * (h / 2 - r) + Math.sin(a) * r, k];
  });
  for (const u of steps(Math.max(2, Math.round(t / kit.pitch)), (u) => u - 0.5)) kit.line(round(0.17, u * t), { a: Math.abs(u) > 0.4 ? 1 : 0.6 });
  kit.box([0, 0, 0], [w - 0.12, h - 0.12, t * 0.8], { a: 0 });
  kit.line([[-0.11, h / 2 - 0.13, 0.06], [0.11, h / 2 - 0.13, 0.06]]);
  // Notes: a heading and lines of words, written one after the other.
  const write = (y, words, rows, group) => {
    let x = -0.38;
    for (const long of words) {
      for (let row = 0; row < rows; row++) kit.line([[x, y - row * kit.pitch, 0.062], [x + long, y - row * kit.pitch, 0.062]], { group, param: (i, n) => (x + 0.38 + (i / n) * long) / 0.8 });
      x += long + 0.07;
    }
  };
  write(0.7, [0.34], 3, 1);
  [[0.24, 0.12, 0.06], [0.24, 0.12, 0.06], [0.2, 0.17, 0.06], [0.2, 0.17, 0.06], [0.33, 0.14], [0.28, 0.09, 0.09], [0.16, 0.22, 0.14]]
    .forEach((words, i) => write(0.44 - i * 0.19, words, 2, 2 + i));
}

const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
function clock(kit) {
  const font = `700 118px ${MONO}`;
  kit.slab(letters('04 45', 380, 120, font), [2.3, 0.726, 0.2]);
  kit.slab(letters(':', 380, 120, font), [2.3, 0.726, 0.2], [0, 0, 0], { group: 1 });
  for (let i = 0; i < 60; i++) {
    const a = Math.PI / 2 - (i / 60) * TAU;
    const long = i % 5 ? 0.06 : 0.14;
    kit.line([[Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0], [Math.cos(a) * (1.4 - long), Math.sin(a) * (1.4 - long), 0]], { group: 2, param: i / 60 });
  }
}

/** What Repit is about: food, training and sleep. Each turns around its own middle. */
function trio(kit) {
  // The apple. Its middle is at zero; the shader puts the three in their places.
  const dent = (f) => 0.82 * (1 - 0.5 * Math.exp(-((f / 0.5) ** 2)) - 0.2 * Math.exp(-(((Math.PI - f) / 0.42) ** 2)));
  const [A, D, M] = [0.62, 0.86, 0.6];
  kit.lathe(steps(80, (u) => { const f = 0.02 + u * (Math.PI - 0.04); return [Math.sin(f) * dent(f) * (1.04 + 0.16 * Math.cos(f)) * A, Math.cos(f) * dent(f) * 1.04 * A]; }), { group: 1 });
  kit.line(steps(8, (u) => [0.17 * u * u * A, (0.36 + 0.62 * u) * A, 0]), { group: 1 });
  const leaf = (bow) => steps(20, (u) => [mix(0.1, 0.74, u) * A + 0.42 * bow * 2 * u * (1 - u) * A, mix(0.74, 1.04, u) * A - 0.91 * bow * 2 * u * (1 - u) * A, 0]);
  for (const bow of [-0.34, 0, 0.34]) kit.line(leaf(bow), { group: 1, a: bow ? 1 : 0.5 });
  // The dumbbell, turned on the lathe and laid down.
  const half = [[0, 0.55], [0.31, 0.55], [0.31, 0.41], [0.42, 0.41], [0.42, 0.27], [0.075, 0.27]];
  const lay = (dot) => { [dot.x, dot.y] = [dot.y, -dot.x]; [dot.nx, dot.ny] = [dot.ny, -dot.nx]; };
  kit.lathe([...half, ...half.map(([r, y]) => [r, -y]).reverse()].map(([r, y]) => [r * D, y * D]), { group: 2 }, lay);
  // The moon, with its craters and three stars.
  const inside = (x, y) => Math.min(1 - Math.hypot(x, y), Math.hypot(x - 0.44, y - 0.2) - 0.8);
  kit.fill(Math.PI * M * M, (dot, i, n) => {
    const r = Math.sqrt((i + 0.5) / n);
    const [x, y] = [Math.cos(i * GOLDEN) * r, Math.sin(i * GOLDEN) * r];
    dot.x = x * M; dot.y = y * M;
    dot.a = inside(x, y) > 0.01 ? 0.42 + 0.58 * r ** 4 : 0;
    for (const [cx, cy, size] of [[-0.62, -0.02, 0.13], [-0.4, -0.52, 0.16], [0.08, -0.76, 0.09]]) {
      const away = Math.hypot(x - cx, y - cy) / size;
      if (away < 0.85) dot.a *= 0.3; else if (away < 1.2 && dot.a) dot.a = 1;
    }
  }, { group: 3, solid: 0 });
  for (const [x, y, size] of [[0.44, 0.28, 0.2], [0.86, -0.12, 0.13], [0.5, -0.36, 0.09]]) {
    for (const [i, j] of [[1, 0], [0, 1]]) kit.line([[(x - i * size) * M, (y - j * size) * M, 0], [(x + i * size) * M, (y + j * size) * M, 0]], { group: 4 });
  }
}

function logo(kit, { mark }) {
  kit.slab(mark, [2.5, 2.5, 0.34]);
  kit.put(240, (dot, i) => {
    const r = 1.3 + hash(i) * 0.4;
    dot.x = Math.cos(i * GOLDEN) * r; dot.z = Math.sin(i * GOLDEN) * r; dot.y = (hash(i + 8) - 0.5) * 0.5;
    dot.param = hash(i + 2);
  }, { group: 1, solid: 0, a: 0.7 });
}

/** The edges of a ball made of triangles. */
function geodesic(times) {
  const f = (1 + Math.sqrt(5)) / 2;
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const points = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]].map(norm);
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((t) => t.map((i) => points[i]));
  for (let n = 0; n < times; n++) faces = faces.flatMap(([a, b, c]) => {
    const half = (p, q) => norm(p.map((x, i) => (x + q[i]) / 2));
    const [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)];
    return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
  });
  const seen = new Map();
  for (const t of faces) for (let i = 0; i < 3; i++) {
    const key = [t[i], t[(i + 1) % 3]].map((p) => p.map((x) => x.toFixed(3)).join()).sort().join('|');
    seen.set(key, [t[i], t[(i + 1) % 3]]);
  }
  return [...seen.values()];
}

function lock(kit) {
  const hole = (x, y) => Math.hypot(x, y - 0.08) < 0.1 || (y < 0.08 && y > -0.22 && Math.abs(x) < 0.035 + (0.08 - y) * 0.12);
  kit.box([0, -0.25, 0], [1.05, 0.82, 0.4]);
  for (const dot of kit.dots) if (dot.nz === 1 && hole(dot.x, dot.y + 0.25)) dot.a = 0;
  const arch = steps(32, (u) => { const a = Math.PI * (1 - u); return [Math.cos(a) * 0.33, 0.45 + Math.sin(a) * 0.33, 0]; });
  // The bow: rings along its whole length.
  const bow = [...steps(8, (u) => [-0.33, mix(0.16, 0.44, u), 0]), ...arch, ...steps(8, (u) => [0.33, mix(0.44, 0.16, u), 0])];
  let since = 0;
  bow.slice(1).forEach((p, i) => {
    const from = bow[i];
    const [dx, dy] = [p[0] - from[0], p[1] - from[1]];
    const long = Math.hypot(dx, dy);
    since += long;
    if (since < kit.pitch || !long) return;
    since = 0;
    const n = Math.round((TAU * 0.08) / kit.pitch);
    kit.put(n, (dot, k) => {
      const [c, s] = [Math.cos((k / n) * TAU), Math.sin((k / n) * TAU)];
      dot.nx = (-dy / long) * c; dot.ny = (dx / long) * c; dot.nz = s;
      dot.x = p[0] + dot.nx * 0.08; dot.y = p[1] + dot.ny * 0.08; dot.z = s * 0.08;
    }, { group: 1 });
  });
  for (const line of geodesic(1)) kit.line(line.map((p) => p.map((x) => x * 1.28)), { group: 2 });
}

function network(kit) {
  const nodes = Array.from({ length: 44 }, (_, i) => {
    const up = 1 - (2 * (i + 0.5)) / 44;
    const s = Math.sqrt(1 - up * up);
    const r = i % 4 === 0 ? 0.55 : 1.05 + hash(i) * 0.25;
    return [Math.cos(i * GOLDEN) * s * r * 1.15, up * r * 0.95, Math.sin(i * GOLDEN) * s * r];
  });
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  nodes.forEach((p, i) => {
    kit.ball(p, i % 4 === 0 ? 0.11 : 0.06, { param: hash(i) });
    nodes.map((q, j) => [gap(p, q), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 3)
      .forEach(([, j]) => { if (j > i || hash(i * j) > 0.6) kit.line([p, nodes[j]], { group: 1 + hash(i * 31 + j) * 8 }); });
  });
}

/** The voice ball from the Repit app: sound comes in at two places and runs over it as rings. */
function orb(kit) {
  kit.ball([0, 0, 0], 1);
  leaving(kit, 0.95, 420);
}

/** The app's speaking ribbon, closed into a ring. `x` is along it, `y` across. */
function ring(kit) {
  const strands = Math.round(0.62 / kit.pitch);
  const along = Math.round((TAU * 1.2) / kit.pitch);
  for (let s = 0; s <= strands; s++) kit.put(along, (dot, i) => {
    dot.x = ((i + (s % 2) * 0.5) / along) * TAU;
    dot.y = s / strands - 0.5;
  }, { solid: 0 });
}

export const SCENES = {
  face: { build: face, pitch: 4.773 * FACE_SIZE, view: (p) => ({ yaw: 0, pitch: 0, dist: 3.1 - ramp(0.45, 1, p) * 0.7, follow: 0.3, look: [-0.02, -0.14, 0] }) },
  sea: { build: sea, dot: 5, view: (p, t) => ({ yaw: 0.5 + t * 0.015 + p * 0.5, pitch: mix(0.62, 0.36, ease(p)), roll: 0.06, dist: mix(4.9, 4.1, ease(p)) }) },
  earth: { build: earth, dot: 4.4, view: (p, t) => ({ yaw: LON - 1.5 * (1 - ramp(0.05, 0.6, p)) + 0.12 * Math.sin(t * 0.3), pitch: mix(0.25, 0.72, ramp(0.1, 0.65, p)), dist: mix(4.9, 4.1, ramp(0.2, 0.9, p)) }) },
  cells: { build: cells, dot: 4.8, view: (p, t) => ({ yaw: t * 0.05 + p * 0.8, pitch: 0.2, dist: mix(5.2, 4.6, ease(p)) }) },
  candles: { build: candles, dot: 4, view: (p, t) => ({ yaw: mix(-0.75, 0.35, ease(p)) + 0.05 * Math.sin(t * 0.5), pitch: 0.16, dist: 4.9 }) },
  city: { build: city, dot: 3.6, view: (p, t) => ({ yaw: 0.5 + p * 1.1 + t * 0.04, pitch: mix(0.62, 0.34, ease(p)), dist: mix(5.6, 4.6, ease(p)), look: [0, -0.1, 0] }) },
  laptop: { build: laptop, dot: 3.4, view: (p, t) => ({ yaw: mix(0.62, 0.12, ease(p)) + 0.05 * Math.sin(t * 0.5), pitch: 0.27, dist: mix(4.6, 4, ease(p)), look: [0, -0.1, 0] }) },
  chart: { build: chart, dot: 3.4, view: (p, t) => ({ yaw: mix(0.12, -0.55, ease(p)) + 0.05 * Math.sin(t * 0.5), pitch: 0.24, dist: 4.1, look: [0, -0.05, 0] }) },
  bulb: { build: bulb, dot: 4.4, view: (p, t) => ({ yaw: 0.5 * Math.sin(t * 0.35), pitch: 0.06, dist: 4.7, look: [0, 0, 0] }) },
  phone: { build: phone, dot: 4.4, view: (p, t) => ({ yaw: mix(0.6, -0.4, ease(p)) + 0.07 * Math.sin(t * 0.6), pitch: 0.08, dist: 4.5 }) },
  clock: { build: clock, dot: 4.2, view: (p, t) => ({ yaw: mix(-0.6, 0.45, ease(p)) + 0.05 * Math.sin(t * 0.6), pitch: 0.06, dist: 5.7 }) },
  trio: { build: trio, dot: 4.2, view: (p, t) => ({ yaw: 0.06 * Math.sin(t * 0.4), pitch: 0.12, dist: mix(5.6, 5.2, ease(p)) }) },
  mark: { build: logo, dot: 4.6, view: (p, t) => ({ yaw: mix(-0.9, 0.5, ease(p)) + 0.1 * Math.sin(t * 0.5), pitch: 0.12, dist: 4.6 }) },
  gym: { build: gym, dot: 2.8, bones: pose, view: (p, t) => {
    // Starts at the bar and pulls back until the whole gym is there.
    const back = ramp(0.28, 0.78, p);
    return { yaw: mix(-0.55, 0.42, ease(p)) + 0.05 * Math.sin(t * 0.3), pitch: mix(0.1, 0.36, back), dist: mix(3, 5.7, back), look: [mix(0.12, 0.42, back), mix(-0.26, -0.32, back), mix(0, -0.15, back)] };
  } },
  lock: { build: lock, dot: 4, view: (p, t) => ({ yaw: mix(-0.7, 0.4, ease(p)) + 0.08 * Math.sin(t * 0.4), pitch: 0.14, dist: 5.2 }) },
  network: { build: network, dot: 4, view: (p, t) => ({ yaw: t * 0.09 + p, pitch: 0.18, dist: mix(5.6, 4.8, ease(p)) }) },
  orb: { build: orb, dot: 5, view: () => ({ yaw: 0, pitch: 0, dist: 4.9, phone: 1.28 }) },
  ring: { build: ring, dot: 4.6, view: (p, t) => ({ yaw: 0.25 * Math.sin(t * 0.2), pitch: mix(0.5, 0.1, ease(p)), dist: 6.1, phone: 1.15 }) },
};
export const NAMES = Object.keys(SCENES);

/** Builds a scene for a screen that shows one unit as `unit` pixels: its dots, and how far apart they stand. */
export function bake(name, assets, count, unit, large) {
  const scene = SCENES[name];
  let pitch = scene.pitch ?? (scene.dot * large * 1.4) / unit;
  for (;; pitch *= 1.06) {
    const kit = new Kit(pitch);
    scene.build(kit, assets);
    const data = kit.bake(count);
    if (data) return { data, pitch };
  }
}

/** Loads the portrait and the two pictures the models are made from. */
export async function loadAssets() {
  const url = (file) => new URL(`../data/${file}`, import.meta.url).href;
  const read = async (file, filled) => {
    const image = new Image();
    image.src = url(file);
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    return picture(width, height, (x, y) => filled(data[(y * width + x) * 4]));
  };
  const dots = async () => new Int16Array(await (await fetch(url('face.bin'))).arrayBuffer());
  const [portrait, land, mark] = await Promise.all([dots(), read('land.png', (v) => v > 127), read('mark.png?v=2', (v) => (v > 200 ? 2.6 : v > 100 ? 0.9 : 0))]);
  return { portrait, land, mark };
}
