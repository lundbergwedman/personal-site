// Every scene the dots can stand in: how it is built and how the camera looks at it.
// The page picks one with data-scene. How a scene moves is in shaders.js, under its name.
//
// `view(p, t)` gets the scroll through the scene (0..1) and the seconds so far. `yaw` and
// `pitch` turn the camera around `look`, `dist` is how far away it is.

import { cells, hash, Kit, letters } from './kit.js';
import { gym, pose } from './gym.js';

const TAU = Math.PI * 2;
const GOLDEN = 2.399963229728653;
const mix = (a, b, u) => a + (b - a) * u;
const ease = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
const ramp = (a, b, x) => ease((x - a) / (b - a));

const RED = [1, 0.23, 0.35];
const GREEN = [0.36, 0.95, 0.62];
const GOLD = [1, 0.8, 0.45];
const BLUE = [0.5, 0.72, 1];
const VIOLET = [0.74, 0.62, 1];
const CYAN = [0.45, 0.88, 0.95];
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** Turned on a lathe: `profile(u)` gives [radius, height] for u in 0..1. */
function lathe(kit, weight, profile, o) {
  return kit.add(weight, (dot, i) => {
    const u = (i * 0.7548776662466927 + 0.5) % 1;
    const angle = i * GOLDEN;
    const [r, y] = profile(u);
    const [r2, y2] = profile(Math.min(1, u + 0.004));
    const slope = Math.hypot(r2 - r, y2 - y) || 1;
    const out = Math.abs(y2 - y) / slope;
    dot.x = Math.cos(angle) * r; dot.z = Math.sin(angle) * r; dot.y = y;
    dot.nx = Math.cos(angle) * out; dot.nz = Math.sin(angle) * out;
    dot.ny = ((r2 - r) / slope) * (y2 < y ? 1 : -1);
  }, o);
}

function face(kit, { portrait }, count) {
  const { width: w, height: h, data } = portrait;
  const at = (x, y, c) => data[(Math.max(0, Math.min(h - 1, y | 0)) * w + Math.max(0, Math.min(w - 1, x | 0))) * 4 + c] / 255;
  const smooth = (x, y, c) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - i, y - j];
    return mix(mix(at(i, j, c), at(i + 1, j, c), u), mix(at(i, j + 1, c), at(i + 1, j + 1, c), u), v);
  };
  // The photo's background is white; stay a little inside the outline.
  const inside = (x, y) => [[0, 0], [-3, 0], [3, 0], [0, -3]].every(([a, b]) => at(x + a, y + b, 2) > 0.5);
  let area = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (inside(x, y)) area += 4;
  const wanted = count * 0.95;
  const pitch = Math.sqrt((area / wanted) * 1.1547);
  const spots = [];
  for (let row = 0, y = 0; y < h; row++, y += pitch * 0.866)
    for (let x = (row % 2) * pitch * 0.5; x < w; x += pitch) if (inside(x, y)) spots.push([x, y]);
  const size = 2.5 / h;
  const near = smooth(w * 0.47, h * 0.4, 1);
  const depth = 1.5;
  kit.add(95, (dot, i, n) => {
    const [x, y] = spots[Math.floor(((i + 0.5) / n) * spots.length)];
    // A touch soft, so skin stays skin.
    const light = 0.3 * smooth(x, y, 0) + 0.175 * (smooth(x - 1.6, y, 0) + smooth(x + 1.6, y, 0) + smooth(x, y - 1.6, 0) + smooth(x, y + 1.6, 0));
    const d = smooth(x, y, 1);
    dot.x = (x - w * 0.475) * size;
    dot.y = (h * 0.45 - y) * size;
    dot.z = (d - near) * depth;
    const gx = ((smooth(x + 2, y, 1) - smooth(x - 2, y, 1)) * depth) / (4 * size);
    const gy = ((smooth(x, y + 2, 1) - smooth(x, y - 2, 1)) * depth) / (4 * size);
    const long = Math.hypot(gx, gy, 1);
    dot.nx = -gx / long; dot.ny = gy / long; dot.nz = 1 / long;
    const fade = ease((h - y) / (h * 0.3)) * ease(x / (w * 0.14)) * ease((w - x) / (w * 0.14));
    // Detail against the surroundings, so eyes, brows and hair stay readable.
    const around = (smooth(x - 9, y, 0) + smooth(x + 9, y, 0) + smooth(x, y - 9, 0) + smooth(x, y + 9, 0)) / 4;
    const crisp = Math.max(0, Math.min(1.2, light + (light - around) * 0.75));
    dot.a = (0.1 + crisp ** 1.7 * 1.75) * fade;
    dot.size = 0.55 + crisp * 0.6;
  }, { solid: 1 });
  // Two thin rings and some dust, as if the head were a planet.
  for (const [group, inner, outer, a, d] of [[1, 1.36, 1.39, 0.8, 5], [2, 1.48, 1.66, 0.4, 0.7]]) kit.ring([0, 0, 0], inner, outer, 'y', { group, a, d });
}

function galaxy(kit) {
  kit.add(80, (dot, i) => {
    const r = hash(i) ** 0.62 * 2;
    const arm = ((i % 4) / 4) * TAU;
    const loose = (hash(i + 7919) - 0.5) ** 3 * 4 * (0.5 + 0.5 * r);
    const angle = arm + Math.log(r + 0.22) * 2.6 + loose;
    dot.x = Math.cos(angle) * r;
    dot.z = Math.sin(angle) * r;
    dot.y = (hash(i + 31) - 0.5) * 0.24 * Math.exp(-r * 1.1) + (hash(i + 77) - 0.5) * 0.04;
    const hot = Math.exp(-r * 1.8);
    const pink = hash(i + 5) > 0.93;
    const far = pink ? [1, 0.5, 0.72] : [0.62, 0.78, 1];
    [dot.r, dot.g, dot.b] = [1, 0.9, 0.74].map((c, k) => mix(far[k], c, hot));
    dot.a = 0.35 + 1.1 * hot + (hash(i + 11) > 0.985 ? 2.4 : 0);
    dot.size = hash(i + 11) > 0.985 ? 1.8 : 0.6 + 0.6 * hash(i + 3);
  }, { solid: 0 });
  kit.add(14, (dot, i) => {
    const r = hash(i + 0.5) ** 2 * 0.42;
    const up = hash(i + 9) * 2 - 1;
    const s = Math.sqrt(1 - up * up);
    dot.x = Math.cos(i * GOLDEN) * s * r; dot.z = Math.sin(i * GOLDEN) * s * r; dot.y = up * r * 0.6;
  }, { solid: 0, col: [1, 0.88, 0.7], a: 1.3, size: 0.8 });
  // A halo of loose stars.
  kit.add(8, (dot, i) => {
    const r = 1 + hash(i + 2) * 2.4;
    const up = (hash(i + 4) * 2 - 1) * 0.6;
    dot.x = Math.cos(i * GOLDEN) * r; dot.z = Math.sin(i * GOLDEN) * r; dot.y = up * r * 0.5;
  }, { solid: 0, a: 0.5, size: 0.7 });
}

const LON = (11.97 * Math.PI) / 180;
const LAT = (57.7 * Math.PI) / 180;
const onEarth = (lat, lon, r = 1) => [Math.cos(lat) * Math.sin(lon) * r, Math.sin(lat) * r, Math.cos(lat) * Math.cos(lon) * r];

function earth(kit, { land }, count) {
  const tries = count * 2.6;
  const ground = [];
  for (let i = 0; i < tries; i++) {
    const y = 1 - (2 * (i + 0.5)) / tries;
    const lon = ((i * GOLDEN) % TAU) - Math.PI;
    const px = Math.floor(((lon + Math.PI) / TAU) * land.width);
    const py = Math.floor((Math.acos(y) / Math.PI) * land.height);
    if (land.data[(py * land.width + px) * 4] > 127) ground.push(y, lon);
  }
  kit.add(70, (dot, i, n) => {
    const k = Math.floor(((i + 0.5) / n) * (ground.length / 2)) * 2;
    const y = ground[k];
    const lon = ground[k + 1];
    const s = Math.sqrt(1 - y * y);
    dot.nx = Math.sin(lon) * s; dot.ny = y; dot.nz = Math.cos(lon) * s;
    dot.x = dot.nx; dot.y = y; dot.z = dot.nz;
    const [gx, gy, gz] = onEarth(LAT, LON);
    const close = Math.max(0, dot.x * gx + dot.y * gy + dot.z * gz);
    dot.a = 0.95 + 0.9 * close ** 60;
    dot.g = 1 - 0.12 * close ** 60; dot.b = 1 - 0.4 * close ** 60;
  });
  kit.ball([0, 0, 0], 0.994, { a: 0.3, col: BLUE, d: 1.1, size: 0.8 });
  // Air.
  kit.ball([0, 0, 0], 1.05, { a: 0.09, col: BLUE, solid: 0, d: 0.5 });
  kit.add(1.6, (dot) => { [dot.x, dot.y, dot.z] = onEarth(LAT, LON); }, { group: 1, col: GOLD, a: 2, solid: 0, param: (i) => (i % 3) / 3 });
  kit.line([onEarth(LAT, LON), onEarth(LAT, LON, 1.42)], 1.6, { group: 2, col: GOLD, a: 2.6, wide: 0.006 });
  kit.ball(onEarth(LAT, LON, 1.43), 0.022, { group: 2, col: GOLD, a: 3, d: 30, solid: 0 });
  kit.ball([1.5, 0.35, 0], 0.13, { group: 3, a: 0.9, d: 2 });
  kit.ring([0, 0, 0], 1.62, 1.625, 'y', { group: 4, a: 0.7, param: 0, d: 1.6 });
}

function orbits(kit) {
  kit.ball([0, 0, 0], 0.36, { col: [1, 0.74, 0.36], a: 1.3, d: 5, group: 0 });
  const away = (g) => 0.55 + g * 0.33 + (g > 4.5 ? 0.35 : 0);
  const planets = [[0.05, [0.85, 0.8, 0.75]], [0.085, [1, 0.85, 0.62]], [0.09, BLUE], [0.065, [1, 0.5, 0.36]], [0.21, [1, 0.86, 0.72]], [0.16, [1, 0.92, 0.72]]];
  planets.forEach(([r, col], i) => {
    const g = i + 1;
    kit.add(4 * Math.PI * r * r * 9, (dot, k, n) => {
      const up = 1 - (2 * (k + 0.5)) / n;
      const s = Math.sqrt(1 - up * up);
      dot.nx = Math.cos(k * GOLDEN) * s; dot.ny = up; dot.nz = Math.sin(k * GOLDEN) * s;
      dot.x = dot.nx * r; dot.y = up * r; dot.z = dot.nz * r;
      if (g === 5) dot.a *= 0.65 + 0.55 * Math.sin(up * 16);
    }, { group: g, col, a: 1.05 });
    const R = away(g);
    kit.ring([0, 0, 0], R - 0.003, R + 0.003, 'y', { group: 30, a: 0.6, d: 2.2 });
  });
  // Saturn's rings, tipped, and the asteroid belt.
  kit.add(1.9, (dot, i, n) => {
    const u = (i + 0.5) / n;
    const r = u < 0.6 ? mix(0.22, 0.31, u / 0.6) : mix(0.33, 0.38, (u - 0.6) / 0.4);
    const x = Math.cos(i * GOLDEN) * r;
    dot.x = x * 0.92; dot.z = Math.sin(i * GOLDEN) * r; dot.y = x * 0.4;
  }, { group: 6, col: [1, 0.9, 0.74], a: 1.1, solid: 0 });
  kit.add(2, (dot, i) => {
    const r = 2.2 + (hash(i) - 0.5) * 0.24;
    dot.x = Math.cos(i * GOLDEN) * r; dot.z = Math.sin(i * GOLDEN) * r; dot.y = (hash(i + 3) - 0.5) * 0.08;
  }, { group: 21, a: 0.6, solid: 0, size: 0.8 });
}

function candles(kit) {
  let price = 0;
  const middles = [];
  for (let i = 0; i < 28; i++) {
    const open = price;
    price += (hash(i * 1.7 + 4) - 0.44) * 0.3 + (i > 15 ? 0.035 : 0);
    const y = (v) => v * 0.52 - 0.2;
    const x = (i - 13.5) * 0.105;
    const col = price >= open ? GREEN : RED;
    const tall = Math.max(0.03, Math.abs(price - open) * 0.52);
    kit.box([x, (y(open) + y(price)) / 2, 0], [0.07, tall, 0.07], { col, group: i, a: 1.25, d: 2.4, edge: 0.7 });
    kit.line([[x, Math.min(y(open), y(price)) - 0.05 - hash(i) * 0.09, 0], [x, Math.max(y(open), y(price)) + 0.05 + hash(i + 50) * 0.1, 0]], 0.06, { col, group: i, a: 1.3 });
    // Volume, standing on the floor behind.
    const bulk = 0.08 + hash(i + 90) * 0.24;
    kit.box([x, -0.75 + bulk / 2, -0.38], [0.07, bulk, 0.07], { group: i, a: 0.45, d: 1.2 });
    middles.push([x, y((open + price) / 2) + 0.13, 0.16]);
  }
  kit.line(middles, 0.11, { group: 90, a: 1.6, wide: 0.008 });
  for (let i = 0; i <= 12; i++) {
    kit.line([[-1.6, -0.76, -0.8 + i * 0.13], [1.6, -0.76, -0.8 + i * 0.13]], 0.02, { group: 91, a: 0.4 });
    kit.line([[-1.6 + i * 0.2667, -0.76, -0.8], [-1.6 + i * 0.2667, -0.76, 0.76]], 0.02, { group: 91, a: 0.4 });
  }
}

function city(kit) {
  const step = 0.31;
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    const far = Math.hypot(i, j);
    if (far > 5.4) continue;
    const seed = i * 13 + j * 57;
    const h = 0.1 + (0.25 + hash(seed) * 1.15) * Math.exp(-far * far * 0.075) * (hash(seed + 3) > 0.12 ? 1 : 0.4);
    const w = 0.15 + hash(seed + 1) * 0.06;
    const t = 0.15 + hash(seed + 2) * 0.06;
    const at = [i * step, -0.6 + h / 2, j * step];
    const group = Math.floor(far * 9);
    kit.box(at, [w, h, t], { group, a: 0.8, d: 0.8, edge: 1 });
    // Lit windows in rows.
    const rows = Math.floor(h / 0.045);
    kit.add((w + t) * h * 2.6, (dot, k) => {
      const row = Math.floor(hash(k + seed) * rows);
      const side = Math.floor(hash(k * 3 + seed) * 4);
      const u = (Math.floor(hash(k * 7 + seed) * 5) + 0.5) / 5 - 0.5;
      const jitter = (hash(k * 11) - 0.5) * 0.012;
      dot.y = -0.6 + (row + 0.5) * (h / rows) + jitter;
      dot.x = at[0] + (side < 2 ? u * w + jitter : (side === 2 ? 0.502 : -0.502) * w);
      dot.z = at[2] + (side < 2 ? (side ? 0.502 : -0.502) * t : u * t + jitter);
      dot.nx = side === 2 ? 1 : side === 3 ? -1 : 0;
      dot.nz = side === 1 ? 1 : side === 0 ? -1 : 0;
      if (hash(row * 5 + Math.floor(u * 9) + side * 31 + seed) < 0.42) dot.a = 0;
      if (hash(row + seed * 3) > 0.6) [dot.r, dot.g, dot.b] = GOLD;
    }, { group, param: 1, a: 3.4, size: 1.05 });
    if (far < 1.5) kit.line([[at[0], h - 0.6, at[2]], [at[0], h - 0.42, at[2]]], 0.05, { group, a: 1.6 });
  }
  // Traffic between the blocks.
  for (let i = -5; i < 5; i++) for (const lane of [-1, 1]) {
    const c = (i + 0.5) * step + lane * 0.018;
    const col = lane > 0 ? [1, 0.9, 0.75] : RED;
    const speed = lane * (0.1 + 0.1 * hash(i + lane));
    const put = (axis) => (dot, k) => {
      const run = (Math.floor(hash(k + i) * 9) / 9 + hash(k * 3) * 0.05 - 0.5) * 3.4;
      dot.x = axis ? c : run; dot.z = axis ? run : c; dot.y = -0.585;
    };
    kit.add(0.05, put(0), { group: 90, param: speed, col, a: 2, solid: 0 });
    kit.add(0.05, put(1), { group: 91, param: speed, col, a: 2, solid: 0 });
  }
  kit.ring([0, -0.6, 0], 0, 1.9, 'y', { group: 95, a: 0.22, d: 0.25 });
}

const SCREEN = { w: 1.86, h: 1.14, y: -0.56, z: -0.5, lean: 0.26 };
const onScreen = (u, v, lift = 0) => {
  const up = v * SCREEN.h;
  return [(u - 0.5) * SCREEN.w, SCREEN.y + up * Math.cos(SCREEN.lean) + lift * Math.sin(SCREEN.lean), SCREEN.z - up * Math.sin(SCREEN.lean) + lift * Math.cos(SCREEN.lean)];
};

function computer(kit) {
  kit.box([0, -0.6, 0.12], [1.9, 0.05, 1.2], { a: 0.6, d: 0.7, edge: 0.9 });
  for (let row = 0; row < 5; row++) for (let i = 0; i < 13; i++) {
    if (row === 4 && i > 3 && i < 9) continue;
    kit.box([(i - 6) * 0.128, -0.565, -0.28 + row * 0.115], [0.1, 0.018, 0.088], { a: 0.75, d: 0.9, edge: 0.5 });
  }
  kit.box([0, -0.565, 0.18], [0.6, 0.018, 0.088], { a: 0.75 });
  kit.box([0, -0.57, 0.49], [0.62, 0.012, 0.36], { a: 0.5, d: 0.6 });
  const corner = (u, v) => onScreen(u, v);
  kit.line([corner(0, 0.02), corner(0, 1), corner(1, 1), corner(1, 0.02), corner(0, 0.02)], 0.5, { a: 1.1, wide: 0.02 });
  // The back of the lid, so nothing shines through it.
  kit.add(2.1 * 0.6, (dot, i) => {
    [dot.x, dot.y, dot.z] = onScreen((i * 0.7548776662466927) % 1, 0.02 + 0.98 * ((i * 0.5698402909980532) % 1), -0.03);
    dot.nz = Math.cos(SCREEN.lean); dot.ny = Math.sin(SCREEN.lean);
  }, { a: 0.1 });
}

function laptop(kit) {
  computer(kit);
  const tokens = [VIOLET, CYAN, [1, 1, 1], GOLD, [1, 0.62, 0.42], GREEN];
  let order = 0;
  const lines = 15;
  for (let line = 0; line < lines; line++) {
    const depth = [0, 1, 1, 2, 2, 3, 2, 1, 0, 0, 1, 2, 2, 1, 0][line];
    let u = 0.1 + depth * 0.045;
    const v = 0.93 - line * 0.06;
    kit.line([onScreen(0.045, v, 0.01), onScreen(0.065, v, 0.01)], 0.4, { a: 0.6, wide: 0.012 });
    const words = 1 + Math.floor(hash(line * 3 + 1) * 4);
    for (let w = 0; w < words; w++) {
      const long = 0.035 + hash(line * 7 + w * 3) * 0.13;
      if (u + long > 0.95) break;
      const at = (line + w / words) / lines;
      kit.line([onScreen(u, v, 0.012), onScreen(u + long, v, 0.012)], 1.25, { group: 1, col: tokens[Math.floor(hash(line * 5 + w * 11) * tokens.length)], a: 1.25, wide: 0.022, param: (i, n) => at + (i / n) * (1 / words / lines) });
      u += long + 0.022;
      order++;
    }
  }
  kit.line([onScreen(0.12, 0.045, 0.012), onScreen(0.12, 0.09, 0.012)], 2, { group: 2, a: 2, wide: 0.02 });
}

function chart(kit) {
  computer(kit);
  const tall = [0.22, 0.34, 0.28, 0.46, 0.4, 0.62, 0.55, 0.8, 0.98];
  tall.forEach((h, i) => {
    kit.box([(i - 4) * 0.19, -0.35 + h / 2, -0.12], [0.11, h, 0.11], { group: 10 + i, col: i === 8 ? GREEN : [1, 1, 1], a: 1.2, d: 2.4, edge: 0.8 });
  });
  kit.line(tall.map((h, i) => [(i - 4) * 0.19, -0.35 + h + 0.12, -0.12]), 0.35, { group: 20, col: GREEN, a: 1.8, wide: 0.012 });
  tall.forEach((h, i) => kit.ball([(i - 4) * 0.19, -0.35 + h + 0.12, -0.12], 0.02, { group: 20, col: GREEN, a: 2, d: 14, solid: 0 }));
  for (let row = 0; row < 6; row++) kit.line([onScreen(0.08, 0.15 + row * 0.15, 0.01), onScreen(0.92, 0.15 + row * 0.15, 0.01)], 0.12, { a: 0.45, group: 0 });
}

function bulb(kit) {
  const glass = (u) => {
    const a = u * 2.42;
    if (a < 2.05) return [Math.sin(a) * 0.68, 0.3 + Math.cos(a) * 0.68];
    const k = (a - 2.05) / 0.37;
    return [mix(Math.sin(2.05) * 0.68, 0.27, ease(k)), mix(0.3 + Math.cos(2.05) * 0.68, -0.55, k)];
  };
  lathe(kit, 6.5, glass, { a: 0.55, solid: 0 });
  for (let i = 0; i < 5; i++) kit.line(Array.from({ length: 40 }, (_, n) => { const a = (n / 39) * TAU; return [Math.cos(a) * 0.285, -0.6 - i * 0.075 - (n / 39) * 0.075, Math.sin(a) * 0.285]; }), 0.3, { a: 1.3, wide: 0.02 });
  kit.tube([0, -0.56, 0], [0, -0.98, 0], 0.26, 0.25, { a: 0.7, d: 1.4 });
  lathe(kit, 0.4, (u) => [0.25 * (1 - u * 0.75), -0.98 - u * 0.13], { a: 1 });
  // Supports and the filament.
  for (const s of [-1, 1]) kit.line([[s * 0.07, -0.5, 0], [s * 0.1, 0, 0], [s * 0.24, 0.3, 0]], 0.18, { a: 0.9 });
  kit.line(Array.from({ length: 240 }, (_, n) => { const u = n / 239; const a = u * TAU * 11; return [mix(-0.24, 0.24, u), 0.3 + 0.1 * Math.sin(u * Math.PI) + Math.cos(a) * 0.035, Math.sin(a) * 0.035]; }), 0.6, { group: 1, col: [1, 0.72, 0.32], a: 1.7, wide: 0.006 });
  kit.add(3.4, (dot, i, n) => {
    // Rays: rows of dots that leave the bulb.
    const ray = i % 90;
    const up = 1 - (2 * (ray + 0.5)) / 90;
    const s = Math.sqrt(1 - up * up);
    dot.x = Math.cos(ray * GOLDEN) * s; dot.z = Math.sin(ray * GOLDEN) * s; dot.y = up + 0.3;
    dot.param = (Math.floor(i / 90) / Math.ceil(n / 90) + hash(ray)) % 1;
  }, { group: 2, col: [1, 0.84, 0.56], a: 1, solid: 0 });
}

function phone(kit) {
  const [w, h, t] = [1.02, 2.08, 0.1];
  const round = (r, k) => Array.from({ length: 65 }, (_, n) => {
    const a = (n / 64) * TAU + 0.0001;
    const c = Math.sign(Math.cos(a)) * (w / 2 - r) + Math.cos(a) * r;
    const s = Math.sign(Math.sin(a)) * (h / 2 - r) + Math.sin(a) * r;
    return [c, s, k];
  });
  for (const z of [-t / 2, -t / 4, 0, t / 4, t / 2]) kit.line(round(0.17, z), 0.17, { a: Math.abs(z) > 0.04 ? 1.5 : 0.7 });
  kit.box([0, 0, 0], [w - 0.1, h - 0.1, t * 0.8], { a: 0.1, d: 0.6, edge: 0 });
  kit.line([[-0.11, h / 2 - 0.12, 0.06], [0.11, h / 2 - 0.12, 0.06]], 0.5, { a: 1.2, wide: 0.05 });
  const note = (text, y, size, group, o) => {
    const image = letters(text, 300, 40, `${o?.bold ? 700 : 500} ${size}px Inter, system-ui, sans-serif`);
    kit.slab(image, [0.98, 0.1307, 0], [0, y, 0.062], { group, d: 7, solid: 0, a: 1.35, size: 0.7, param: (i, n) => i / n, ...o });
  };
  note('Notes', 0.7, 34, 1, { bold: true });
  ['Bench 80 kg x 8', 'Bench 80 kg x 7', 'Squat 100 kg x 5', 'Squat 100 kg x 5', 'Deadlift 140 x 3', 'Pull-ups 12, 10, 8', 'Next week: +2.5 kg'].forEach((text, i) => {
    note(text, 0.47 - i * 0.185, 27, 2 + i, i === 6 ? { col: GOLD } : {});
    kit.line([[-0.4, 0.38 - i * 0.185, 0.062], [0.4, 0.38 - i * 0.185, 0.062]], 0.05, { a: 0.45 });
  });
  kit.line([[-0.16, -h / 2 + 0.09, 0.06], [0.16, -h / 2 + 0.09, 0.06]], 0.3, { a: 1.3, wide: 0.012 });
}

function clock(kit) {
  const font = `700 118px ${MONO}`;
  kit.slab(letters('04 45', 380, 120, font), [2.3, 0.726, 0.2], [0, 0, 0], { a: 1.2, d: 2 });
  kit.slab(letters(':', 380, 120, font), [2.3, 0.726, 0.2], [0, 0, 0], { group: 1, col: RED, a: 1.8, d: 3 });
  for (let i = 0; i < 60; i++) {
    const a = Math.PI / 2 - (i / 60) * TAU;
    const long = i % 5 ? 0.05 : 0.12;
    kit.line([[Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0], [Math.cos(a) * (1.4 - long), Math.sin(a) * (1.4 - long), 0]], 0.7, { group: 2, param: i / 60, a: 1.3, wide: 0.018 });
  }
  kit.add(1, (dot, i) => {
    const a = i * GOLDEN;
    const r = 1.52 + hash(i) ** 2 * 0.5;
    dot.x = Math.cos(a) * r; dot.y = Math.sin(a) * r; dot.z = (hash(i + 4) - 0.5) * 0.2;
  }, { group: 3, a: 0.5, solid: 0, size: 0.8 });
}

function logo(kit, { mark }) {
  kit.slab(mark, [2.5, 2.5, 0.34], [0, 0, 0], { col: RED, a: 1.35, d: 1.6, shade: (dot, cell) => { if (cell[3] < 0.9) dot.a *= 0.5; } });
  kit.add(0.8, (dot, i) => {
    const r = 1.55 + hash(i) * 0.5;
    dot.x = Math.cos(i * GOLDEN) * r; dot.z = Math.sin(i * GOLDEN) * r; dot.y = (hash(i + 8) - 0.5) * 0.3;
    dot.param = hash(i + 2);
  }, { group: 1, a: 0.8, solid: 0 });
}

function rocket(kit, { mark }) {
  const body = (u) => (u < 0.42 ? [0.27 * Math.sin((u / 0.42) * (Math.PI / 2)) ** 0.8, 1.15 - (u / 0.42) * 0.72] : [mix(0.27, 0.2, ((u - 0.42) / 0.58) ** 2), 0.43 - ((u - 0.42) / 0.58) * 1.2]);
  lathe(kit, 3.6, body, { a: 0.95, d: 2.2 });
  for (const y of [0.42, 0.36, -0.52, -0.74]) kit.ring([0, y, 0], y < -0.6 ? 0.205 : 0.262, y < -0.6 ? 0.215 : 0.274, 'y', { a: 1.6, d: 7 });
  kit.tube([0, -0.77, 0], [0, -0.95, 0], 0.11, 0.17, { a: 1, d: 2 });
  for (let k = 0; k < 4; k++) {
    kit.at({ turn: (k / 4) * TAU + 0.5 }, () => {
      const out = [[0.21, -0.2], [0.55, -0.75], [0.55, -1], [0.2, -0.76]];
      kit.line([...out, out[0]].map(([x, y]) => [x, y, 0]), 0.3, { col: RED, a: 1.6, wide: 0.014 });
      kit.add(0.42, (dot, i) => {
        const u = (i * 0.7548776662466927) % 1;
        const v = (i * 0.5698402909980532) % 1;
        dot.x = mix(0.21, 0.55, u);
        dot.y = mix(mix(-0.2, -0.75, u), mix(-0.76, -1, u), v);
        dot.z = i % 2 ? 0.012 : -0.012; dot.nz = i % 2 ? 1 : -1;
      }, { col: RED, a: 1.1 });
    });
  }
  // A window, and the mark below it.
  kit.at({ turn: 0.25 }, () => {
    kit.ring([0, 0.3, 0.275], 0.07, 0.095, 'z', { a: 2.2, d: 9 });
    kit.slab(mark, [0.34, 0.34, 0], [0, -0.05, 0.275], { col: RED, a: 2.2, d: 9, solid: 0 });
  });
  const random = (dot, i) => { dot.x = (hash(i) - 0.5) * 0.66; dot.z = (hash(i + 5) - 0.5) * 0.66; dot.y = hash(i + 9); dot.param = hash(i + 13); };
  kit.add(1.9, random, { group: 1, a: 0.75, solid: 0 });
  kit.add(4.4, random, { group: 2, a: 0.7, solid: 0 });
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
  kit.box([0, -0.25, 0], [1.05, 0.82, 0.4], { a: 0.95, d: 2, edge: 0.7 });
  const arch = Array.from({ length: 33 }, (_, i) => { const a = Math.PI * (1 - i / 32); return [Math.cos(a) * 0.33, 0.45 + Math.sin(a) * 0.33, 0]; });
  const bow = [[-0.33, 0.12, 0], ...arch, [0.33, 0.12, 0]];
  bow.slice(1).forEach((p, i) => kit.tube(bow[i], p, 0.075, 0.075, { group: 1, a: 1.15, d: 2.2 }));
  // Keyhole.
  kit.ring([0, -0.17, 0.205], 0.085, 0.1, 'z', { a: 2.6, col: CYAN, d: 10 });
  kit.ring([0, -0.17, 0.205], 0, 0.085, 'z', { a: 1.1, col: CYAN, d: 3 });
  kit.line([[-0.035, -0.26, 0.205], [-0.06, -0.47, 0.205], [0.06, -0.47, 0.205], [0.035, -0.26, 0.205]], 0.4, { a: 2.4, col: CYAN, wide: 0.01 });
  for (const [a, b] of geodesic(2)) kit.line([a, b].map((p) => p.map((x) => x * 1.28)), 0.045, { group: 2, col: CYAN, a: 0.9 });
  // Rings of ones and zeros.
  [1.0].forEach((r, k) => {
    const bits = letters(Array.from({ length: 48 }, (_, i) => (hash(i + k * 99) > 0.5 ? '1' : '0')).join(''), 1160, 34, `600 32px ${MONO}`);
    kit.add(1.15 + k * 0.4, (dot, i, n) => {
      const cell = bits[Math.floor(((i + 0.5) / n) * bits.length)];
      const a = cell[0] * TAU;
      dot.x = Math.sin(a) * r; dot.z = Math.cos(a) * r; dot.y = (0.5 - cell[1]) * 0.19 * r + (k ? 0.5 : -0.3);
    }, { group: k ? 5 : 3, a: 1.1, solid: 0, size: 0.8 });
  });
}

function network(kit) {
  const nodes = Array.from({ length: 54 }, (_, i) => {
    const up = 1 - (2 * (i + 0.5)) / 54;
    const s = Math.sqrt(1 - up * up);
    const r = i % 4 === 0 ? 0.55 : 1.05 + hash(i) * 0.25;
    return [Math.cos(i * GOLDEN) * s * r * 1.15, up * r * 0.95, Math.sin(i * GOLDEN) * s * r];
  });
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  nodes.forEach((p, i) => {
    const main = i % 4 === 0;
    kit.ball(p, main ? 0.075 : 0.042, { a: main ? 1.9 : 1.3, col: main ? CYAN : [1, 1, 1], param: hash(i), d: 9 });
    nodes.map((q, j) => [gap(p, q), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 4)
      .forEach(([, j]) => { if (j > i || hash(i * j) > 0.6) kit.line([p, nodes[j]], 0.035, { group: 1 + hash(i * 31 + j) * 8, a: 0.95 }); });
  });
}

function orb(kit) {
  kit.ball([0, 0, 0], 0.9, { a: 0.95, d: 1.4 });
  for (const [g, r] of [[1, 1.22], [2, 1.34], [3, 1.46]]) kit.ring([0, 0, 0], r, r + 0.012, 'y', { group: g, a: 0.9, d: 2.2 });
}

function hole(kit) {
  // The dark itself: dots that only hide what is behind them.
  kit.ball([0, 0, 0], 0.5, { a: 0, d: 1.2 });
  kit.add(13, (dot, i) => {
    const u = hash(i) ** 1.35;
    const r = mix(0.78, 2.35, u);
    dot.x = Math.cos(i * GOLDEN) * r; dot.z = Math.sin(i * GOLDEN) * r; dot.y = (hash(i + 3) - 0.5) * 0.05 * r;
    [dot.r, dot.g, dot.b] = u < 0.3 ? [1, mix(0.94, 0.72, u / 0.3), mix(0.82, 0.38, u / 0.3)] : [1, mix(0.72, 0.36, (u - 0.3) / 0.7), mix(0.38, 0.14, (u - 0.3) / 0.7)];
    dot.a = (0.35 + 0.75 * Math.abs(Math.sin(r * 17 + Math.sin(r * 41)))) * (1.25 - u);
    dot.size = 0.7 + 0.5 * hash(i + 6);
  }, { group: 1, solid: 0 });
  kit.add(3.6, (dot, i) => {
    const thin = i % 5 < 2;
    dot.x = hash(i) * TAU;
    dot.y = thin ? 0.555 + (hash(i + 2) - 0.5) * 0.02 : 0.6 + hash(i + 2) ** 2 * 0.42;
    dot.a = thin ? 1.7 : 0.85 * (1.1 - (dot.y - 0.6) / 0.42);
    if (!thin) [dot.r, dot.g, dot.b] = [1, 0.74, 0.44];
  }, { group: 2, col: [1, 0.93, 0.82], solid: 0 });
  kit.add(1.6, (dot, i) => { dot.y = (hash(i + 2) - 0.5); dot.param = hash(i); }, { group: 3, a: 0.7, solid: 0 });
}

export const SCENES = {
  face: { build: face, view: (p, t) => ({ yaw: 0.34 * Math.sin(t * 0.42), pitch: 0.05 * Math.sin(t * 0.31), dist: 4.25 - ramp(0.45, 1, p) * 1.2, follow: 0.5 }) },
  galaxy: { build: galaxy, view: (p, t) => ({ yaw: t * 0.03 + p * 0.9, pitch: mix(0.95, 0.32, ease(p)), roll: 0.25, dist: mix(4.9, 3.1, ease(p)) }) },
  earth: { build: earth, view: (p, t) => ({ yaw: LON - 1.5 * (1 - ramp(0.05, 0.6, p)) + 0.12 * Math.sin(t * 0.3), pitch: mix(0.25, 0.72, ramp(0.1, 0.65, p)), dist: mix(4.9, 3.9, ramp(0.2, 0.9, p)) }) },
  orbits: { build: orbits, view: (p, t) => ({ yaw: t * 0.05 + p * 0.8, pitch: mix(0.62, 0.24, ease(p)), roll: -0.12, dist: mix(8.8, 7, ease(p)) }) },
  candles: { build: candles, view: (p, t) => ({ yaw: mix(-0.75, 0.35, ease(p)) + 0.05 * Math.sin(t * 0.5), pitch: 0.16, dist: 4.9 }) },
  city: { build: city, view: (p, t) => ({ yaw: 0.5 + p * 1.1 + t * 0.04, pitch: mix(0.62, 0.3, ease(p)), dist: mix(5.6, 4.6, ease(p)), look: [0, -0.1, 0] }) },
  laptop: { build: laptop, view: (p, t) => ({ yaw: mix(0.62, 0.12, ease(p)) + 0.05 * Math.sin(t * 0.5), pitch: 0.27, dist: mix(4.6, 4, ease(p)), look: [0, -0.1, 0] }) },
  chart: { build: chart, view: (p, t) => ({ yaw: mix(0.12, -0.55, ease(p)) + 0.05 * Math.sin(t * 0.5), pitch: 0.24, dist: 4.1, look: [0, -0.05, 0] }) },
  bulb: { build: bulb, view: (p, t) => ({ yaw: 0.5 * Math.sin(t * 0.35), pitch: 0.06, dist: 4.7, look: [0, 0, 0] }) },
  phone: { build: phone, view: (p, t) => ({ yaw: mix(0.6, -0.4, ease(p)) + 0.07 * Math.sin(t * 0.6), pitch: 0.08, dist: 4.5 }) },
  clock: { build: clock, view: (p, t) => ({ yaw: mix(-0.6, 0.45, ease(p)) + 0.05 * Math.sin(t * 0.6), pitch: 0.06, dist: 5.7 }) },
  mark: { build: logo, view: (p, t) => ({ yaw: mix(-0.9, 0.5, ease(p)) + 0.1 * Math.sin(t * 0.5), pitch: 0.12, dist: 4.4 }) },
  rocket: { build: rocket, view: (p, t) => ({ yaw: 0.25 + 0.4 * Math.sin(t * 0.35), pitch: mix(-0.12, 0.1, p), dist: mix(6.9, 6.3, ease(p)), look: [0, mix(-0.65, -0.35, p), 0], travel: ramp(0.15, 0.7, p) }) },
  gym: { build: gym, bones: pose, view: (p, t) => {
    // Starts at the bar and pulls back until the whole gym is there.
    const back = ramp(0.28, 0.78, p);
    return { yaw: mix(-0.55, 0.42, ease(p)) + 0.05 * Math.sin(t * 0.3), pitch: mix(0.1, 0.36, back), dist: mix(2.1, 5.7, back), look: [mix(0.12, 0.42, back), mix(-0.2, -0.32, back), mix(0, -0.15, back)] };
  } },
  lock: { build: lock, view: (p, t) => ({ yaw: mix(-0.7, 0.4, ease(p)) + 0.08 * Math.sin(t * 0.4), pitch: 0.14, dist: 5.2 }) },
  network: { build: network, view: (p, t) => ({ yaw: t * 0.09 + p, pitch: 0.18, dist: mix(5.6, 4.8, ease(p)) }) },
  orb: { build: orb, view: (p, t) => ({ yaw: t * 0.12, pitch: 0.22, dist: 5.6, phone: 1.25 }) },
  hole: { build: hole, view: (p, t) => ({ yaw: 0.3 + t * 0.03, pitch: mix(0.5, 0.13, ease(p)), roll: -0.2, dist: mix(6.4, 5.1, ease(p)), phone: 1.35 }) },
};
export const NAMES = Object.keys(SCENES);

export function bake(name, assets, count) {
  const kit = new Kit();
  SCENES[name].build(kit, assets, count);
  return kit.bake(count);
}

/** Loads the three pictures the models are made from. */
export async function loadAssets() {
  const read = async (file) => {
    const image = new Image();
    image.src = new URL(`../data/${file}`, import.meta.url).href;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  };
  const [portrait, land, sign] = await Promise.all(['face.webp', 'land.png', 'mark.png'].map(read));
  const mark = cells(sign.width, sign.height, (x, y) => sign.data[(y * sign.width + x) * 4] / 255);
  return { portrait, land, mark };
}
