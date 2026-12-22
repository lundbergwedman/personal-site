// The gym: a room in metres, and three people in it. The people are limbs hung on bones;
// the bones are worked out here for every frame and the shader hangs the dots on them.

import { hash, letters } from './kit.js';

const TAU = Math.PI * 2;
/** Metres to scene units, and where the floor is. */
const S = 0.42;
const FLOOR = -0.62;
const LIMBS = 12;
const PEOPLE = 3;
const BARS = PEOPLE * LIMBS * 2;
export const BONES = BARS + 4;

const RED = [1, 0.25, 0.36];
const STEEL = [0.86, 0.92, 1];
const WARM = [1, 0.82, 0.6];

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, u) => a + (b - a) * u;

/** Where the knee or elbow goes between `a` and `c`, bending towards `way`. */
function bend(a, c, first, second, way) {
  const line = sub(c, a);
  const far = Math.min(Math.hypot(...line), first + second - 0.001);
  const dir = times(line, 1 / (Math.hypot(...line) || 1));
  const along = (first * first - second * second + far * far) / (2 * far);
  const out = sub(way, times(dir, dot(way, dir)));
  const up = Math.sqrt(Math.max(0, first * first - along * along)) / (Math.hypot(...out) || 1);
  return add(add(a, times(dir, along)), times(out, up));
}

function squat(s) {
  const hip = [0, 0.94 - s * 0.46, -0.02 - s * 0.32];
  const lean = 0.07 + s * 0.62;
  const chest = add(hip, [0, Math.cos(lean) * 0.52, Math.sin(lean) * 0.52]);
  const bar = add(chest, [0, 0.01, -0.12]);
  const limbs = [[hip, chest], [chest, add(chest, [0, 0.33, 0.08 + s * 0.05])]];
  const sides = [-1, 1];
  const shoulder = sides.map((x) => add(chest, [x * 0.2, -0.03, 0]));
  const hand = sides.map((x) => add(bar, [x * 0.43, 0, 0]));
  const elbow = sides.map((x, i) => bend(shoulder[i], hand[i], 0.3, 0.27, [x * 0.3, -1, -0.5]));
  const top = sides.map((x) => add(hip, [x * 0.1, 0, 0]));
  const ankle = sides.map((x) => [x * 0.2, 0.09, -0.02]);
  const knee = sides.map((x, i) => bend(top[i], ankle[i], 0.45, 0.44, [x * 0.45, 0, 1]));
  for (const i of [0, 1]) limbs.push([shoulder[i], elbow[i]]);
  for (const i of [0, 1]) limbs.push([elbow[i], hand[i]]);
  for (const i of [0, 1]) limbs.push([top[i], knee[i]]);
  for (const i of [0, 1]) limbs.push([knee[i], ankle[i]]);
  for (const i of [0, 1]) limbs.push([add(ankle[i], [0, -0.04, -0.06]), add(ankle[i], [sides[i] * 0.05, -0.05, 0.19])]);
  return { limbs, bar };
}

function run(phase) {
  const hip = [0, 1.1 + 0.035 * Math.cos(phase * 2), 0];
  const chest = add(hip, [0, 0.51, 0.08]);
  const limbs = [[hip, chest], [chest, add(chest, [0, 0.33, 0.05])]];
  const swing = (from, length, angle) => add(from, [0, -Math.cos(angle) * length, Math.sin(angle) * length]);
  const parts = [-1, 1].map((x) => {
    const beat = phase + (x > 0 ? Math.PI : 0);
    const thigh = 0.22 + 0.68 * Math.sin(beat);
    const flex = 0.3 + 0.95 * Math.max(0, Math.sin(beat - 1.9));
    const top = add(hip, [x * 0.09, 0, 0]);
    const knee = swing(top, 0.44, thigh);
    const ankle = swing(knee, 0.43, thigh - flex);
    const shoulder = add(chest, [x * 0.2, -0.03, 0]);
    const arm = -0.75 * Math.sin(beat);
    const elbow = swing(shoulder, 0.29, arm);
    return { shoulder, elbow, hand: swing(elbow, 0.26, arm + 1.6), top, knee, ankle, toe: swing(ankle, 0.2, thigh - flex + 1.45) };
  });
  for (const [a, b] of [['shoulder', 'elbow'], ['elbow', 'hand'], ['top', 'knee'], ['knee', 'ankle'], ['ankle', 'toe']])
    for (const part of parts) limbs.push([part[a], part[b]]);
  return { limbs };
}

function press(s) {
  const hip = [0, 0.55, 0.28];
  const chest = [0, 0.57, -0.24];
  const bar = [0, mix(0.72, 1.1, s), mix(-0.12, -0.24, s)];
  const limbs = [[hip, chest], [chest, [0, 0.56, -0.56]]];
  const sides = [-1, 1];
  const shoulder = sides.map((x) => add(chest, [x * 0.2, 0.02, 0.02]));
  const hand = sides.map((x) => add(bar, [x * 0.36, 0, 0]));
  const elbow = sides.map((x, i) => bend(shoulder[i], hand[i], 0.3, 0.27, [x * 0.8, -1, 0.35]));
  const top = sides.map((x) => add(hip, [x * 0.11, 0, 0]));
  const ankle = sides.map((x) => [x * 0.3, 0.09, 0.6]);
  const knee = sides.map((x, i) => bend(top[i], ankle[i], 0.44, 0.44, [x * 0.2, 0.6, 1]));
  for (const i of [0, 1]) limbs.push([shoulder[i], elbow[i]]);
  for (const i of [0, 1]) limbs.push([elbow[i], hand[i]]);
  for (const i of [0, 1]) limbs.push([top[i], knee[i]]);
  for (const i of [0, 1]) limbs.push([knee[i], ankle[i]]);
  for (const i of [0, 1]) limbs.push([add(ankle[i], [0, -0.04, -0.06]), add(ankle[i], [sides[i] * 0.05, -0.05, 0.19])]);
  return { limbs, bar };
}

const SPOTS = [[0, 0, 0], [2.35, 0, 0.75], [-2.3, 0, 0.35]];
const rep = (t, seconds) => {
  // Down slowly, up fast, a breath at the top.
  const u = (t / seconds) % 1;
  const ease = (x) => x * x * (3 - 2 * x);
  return u < 0.42 ? ease(u / 0.42) : u < 0.5 ? 1 : u < 0.78 ? 1 - ease((u - 0.5) / 0.28) : 0;
};

const bones = new Float32Array(BONES * 4);
/** All bones for the moment `t`. */
export function pose(t) {
  const people = [squat(rep(t, 3.6)), run(t * 8.4), press(1 - rep(t + 1.2, 3))];
  const put = (i, p, at) => bones.set([(p[0] + at[0]) * S, (p[1] + at[1]) * S + FLOOR, (p[2] + at[2]) * S, 0], i * 4);
  people.forEach(({ limbs, bar }, k) => {
    limbs.forEach(([a, b], i) => {
      put((k * LIMBS + i) * 2, a, SPOTS[k]);
      put((k * LIMBS + i) * 2 + 1, b, SPOTS[k]);
    });
    if (bar) put(BARS + k, bar, SPOTS[k]);
  });
  return bones;
}

function person(kit, k, d) {
  // Length, then half width and half depth from one end to the other, then the swell in between.
  const shapes = [
    [0.52, [0.145, 0.205], [0.095, 0.125], -0.015], null,
    ...Array(2).fill([0.3, [0.062, 0.045], [0.062, 0.045], 0.014]),
    ...Array(2).fill([0.27, [0.046, 0.03], [0.046, 0.03], 0.008]),
    ...Array(2).fill([0.45, [0.092, 0.06], [0.1, 0.062], 0.012]),
    ...Array(2).fill([0.44, [0.056, 0.036], [0.056, 0.036], 0.018]),
    ...Array(2).fill([0.25, [0.045, 0.04], [0.04, 0.022], 0.006]),
  ];
  shapes.forEach((shape, i) => {
    const o = { group: 100 + k * LIMBS + i, a: 1.15, d };
    if (!shape) {
      // Neck and head.
      kit.add(2.2 * 0.11 * 0.3 * S * S * 3, (dot, n, count) => {
        const up = 1 - (2 * (n + 0.5)) / count;
        const s = Math.sqrt(1 - up * up);
        const c = Math.cos(n * 2.3999632);
        const w = Math.sin(n * 2.3999632);
        const neck = n % 9 === 0;
        dot.x = neck ? 0.05 + hash(n) * 0.35 : 0.64 + up * 0.38;
        dot.y = c * (neck ? 0.05 : s * 0.105) * S;
        dot.z = w * (neck ? 0.05 : s * 0.085) * S;
        dot.nx = neck ? 0 : up; dot.ny = c * (neck ? 1 : s); dot.nz = w * (neck ? 1 : s);
      }, o, true);
      return;
    }
    const [length, wide, deep, swell] = shape;
    kit.add(TAU * (wide[0] + wide[1]) * 0.5 * (length + 0.08) * S * S, (dot, n) => {
      const u = ((n * 0.7548776662466927 + 0.5) % 1) * 1.16 - 0.08;
      const angle = ((n * 0.5698402909980532) % 1) * TAU;
      const inside = Math.max(0, Math.min(1, u));
      const over = Math.max(0, u - 1, -u) / 0.08;
      const round = Math.sqrt(Math.max(0, 1 - over * over));
      const puff = swell * Math.sin(Math.PI * Math.min(1, inside * 1.25));
      const w = (mix(wide[0], wide[1], inside) + puff) * round;
      const h = (mix(deep[0], deep[1], inside) + puff) * round;
      dot.x = u;
      dot.y = Math.cos(angle) * h * S;
      dot.z = Math.sin(angle) * w * S;
      dot.nx = over * Math.sign(u - 0.5);
      dot.ny = Math.cos(angle) * round;
      dot.nz = Math.sin(angle) * round;
    }, o, true);
  });
}

/** An Olympic bar along x around the origin. */
function barbell(kit, plates, o) {
  kit.tube([-1.08, 0, 0], [1.08, 0, 0], 0.016, 0.016, { ...o, col: STEEL, a: 1.4, d: 3 });
  for (const side of [-1, 1]) {
    let x = 0.72;
    for (const [r, w, col] of plates) {
      kit.tube([side * x, 0, 0], [side * (x + w), 0, 0], r, r, { ...o, col, caps: true, d: 1.6, a: 1.2 });
      kit.ring([side * (x + w + 0.004), 0, 0], r * 0.62, r * 0.66, 'x', { ...o, a: 1.8, d: 3 });
      x += w + 0.012;
    }
    kit.tube([side * x, 0, 0], [side * (x + 0.2), 0, 0], 0.026, 0.026, { ...o, col: STEEL, d: 2 });
  }
}

export function gym(kit, { mark }) {
  person(kit, 0, 5.5);
  person(kit, 1, 3.2);
  person(kit, 2, 3.2);
  const frame = { col: STEEL, a: 0.85, d: 0.9 };
  const pad = { a: 0.75, d: 0.9 };
  kit.at({ scale: S }, () => {
    barbell(kit, [[0.225, 0.05, RED], [0.225, 0.05, RED], [0.17, 0.035, [1, 1, 1]]], { group: 200 + BARS });
    barbell(kit, [[0.225, 0.05, RED], [0.17, 0.035, [1, 1, 1]]], { group: 200 + BARS + 2 });
  });
  kit.at({ y: FLOOR, scale: S }, () => {
    // Floor: a grid of dots, brighter under the rack.
    kit.add(26, (dot, i, n) => {
      const across = Math.ceil(Math.sqrt(n * (9.6 / 7)));
      const down = Math.ceil(n / across);
      dot.x = ((i % across) / across - 0.5) * 9.6;
      dot.z = (Math.floor(i / across) / down - 0.5) * 7;
      dot.y = 0;
      dot.a *= 0.3 + 0.9 * Math.exp(-(dot.x ** 2 + dot.z ** 2) * 0.5);
    }, { a: 0.5, solid: 0, d: 0.35 });
    // The platform and the rack around it.
    kit.box([0, 0.01, 0], [2.6, 0.02, 1.9], { a: 0.35, d: 0.25, edge: 1.2 });
    for (const x of [-0.62, 0.62]) {
      for (const z of [-0.62, 0.5]) kit.box([x, 1.13, z], [0.07, 2.26, 0.07], frame);
      kit.box([x, 2.24, -0.06], [0.07, 0.07, 1.1], frame);
      kit.box([x, 0.06, -0.06], [0.07, 0.07, 1.1], frame);
      kit.box([x, 0.55, -0.06], [0.04, 0.04, 1.05], { ...frame, col: RED, a: 1.2 });
    }
    kit.box([0, 2.24, -0.62], [1.2, 0.07, 0.07], frame);
    kit.tube([-0.6, 2.24, 0.5], [0.6, 2.24, 0.5], 0.018, 0.018, frame);

    // Bench press.
    kit.at({ x: SPOTS[2][0], z: SPOTS[2][2] }, () => {
      kit.box([0, 0.42, -0.1], [0.3, 0.08, 1.25], pad);
      kit.box([0, 0.2, 0.4], [0.07, 0.38, 0.07], frame);
      kit.box([0, 0.2, -0.5], [0.07, 0.38, 0.07], frame);
      for (const x of [-0.52, 0.52]) kit.box([x, 0.56, -0.5], [0.06, 1.12, 0.06], frame);
      kit.box([0, 0.05, -0.5], [1.1, 0.06, 0.06], frame);
    });

    // Treadmill.
    kit.at({ x: SPOTS[1][0], z: SPOTS[1][2] }, () => {
      kit.box([0, 0.08, 0], [0.76, 0.14, 1.75], { ...pad, a: 0.6 });
      for (const x of [-0.36, 0.36]) {
        kit.tube([x, 0.15, 0.75], [x, 1.2, 0.92], 0.025, 0.025, frame);
        kit.tube([x, 1.02, 0.86], [x, 1.02, 0.3], 0.018, 0.018, frame);
      }
      kit.box([0, 1.28, 0.93], [0.76, 0.26, 0.05], { ...frame, a: 1.2 });
      kit.line(Array.from({ length: 12 }, (_, i) => [0.2 * Math.sin(i * 1.4), 1.25 + 0.05 * Math.sin(i * 2.1), 0.9]), 0.05, { col: RED, a: 2 });
    });
    // Belt: `param` is where its middle ends up.
    for (let i = 0; i < 8; i++) kit.line([[SPOTS[1][0] - 0.3, 0.165, SPOTS[1][2] - 0.7 + i * 0.18], [SPOTS[1][0] + 0.3, 0.165, SPOTS[1][2] - 0.7 + i * 0.18]], 0.12, { group: 1, param: SPOTS[1][2] * S, a: 1 });

    // Dumbbells on three shelves.
    kit.at({ x: 2.9, z: -2.2, turn: -0.35 }, () => {
      for (const x of [-1.1, 1.1]) kit.box([x, 0.55, 0], [0.06, 1.1, 0.4], frame);
      [0.28, 0.62, 0.96].forEach((y, row) => {
        kit.box([0, y, 0], [2.2, 0.03, 0.34], { ...frame, d: 0.5 });
        for (let i = 0; i < 8; i++) {
          const x = -0.94 + i * 0.27;
          const r = 0.045 + (i + (2 - row) * 5) * 0.0024;
          for (const z of [-0.1, 0.1]) kit.tube([x, y + 0.03 + r, z - 0.045], [x, y + 0.03 + r, z + 0.045], r, r, { caps: true, a: 1.1, d: 1.5, col: i % 3 ? [1, 1, 1] : RED });
          kit.tube([x, y + 0.03 + r, -0.06], [x, y + 0.03 + r, 0.06], 0.014, 0.014, { col: STEEL, d: 2 });
        }
      });
    });

    // Cable tower with its stack.
    kit.at({ x: -3.2, z: -2, turn: 0.45 }, () => {
      for (const x of [-0.75, 0.75]) {
        for (const z of [-0.12, 0.12]) kit.box([x, 1.15, z], [0.05, 2.3, 0.05], frame);
        for (let i = 0; i < 11; i++) kit.box([x, 0.16 + i * 0.075, 0], [0.26, 0.06, 0.17], { ...pad, a: i < 6 ? 1.1 : 0.7 });
        kit.line([[x, 0.98, 0], [x, 2.24, 0], [x * 0.5, 1.2, 0.35]], 0.05, { a: 1.1 });
        kit.tube([x * 0.5 - 0.06, 1.2, 0.35], [x * 0.5 + 0.06, 1.2, 0.35], 0.018, 0.018, { d: 3 });
      }
      kit.box([0, 2.28, 0], [1.6, 0.07, 0.3], frame);
    });

    // Plate tree.
    kit.at({ x: 1.35, z: -2.35 }, () => {
      kit.box([0, 0.6, 0], [0.07, 1.2, 0.07], frame);
      [[0.35, 0.225], [0.72, 0.19], [1.06, 0.14]].forEach(([y, r], row) => {
        for (const side of [-1, 1]) for (let i = 0; i < 3 - (row > 1); i++)
          kit.tube([side * (0.08 + i * 0.055), y, 0], [side * (0.12 + i * 0.055), y, 0], r, r, { caps: true, col: i === 1 ? RED : [1, 1, 1] });
      });
    });

    // Kettlebells.
    for (let i = 0; i < 5; i++) {
      const r = 0.085 + i * 0.013;
      const x = -1.75 + i * 0.36;
      kit.ball([x, r, 1.75], r, { a: 1.1, d: 1.5 });
      kit.line(Array.from({ length: 9 }, (_, n) => [x + Math.cos((n / 8) * Math.PI) * r * 0.72, r * 1.7 + Math.sin((n / 8) * Math.PI) * r * 0.95, 1.75]), 0.12, { a: 1.4, wide: 0.025, col: RED });
    }

    // Heavy bag on its chain.
    kit.tube([-4.1, 0.75, 0.9], [-4.1, 1.75, 0.9], 0.18, 0.18, { caps: true, group: 2, param: -4.1 * S, a: 1, d: 1.3 });
    kit.line([[-4.1, 1.75, 0.9], [-4.1, 2.5, 0.9]], 0.05, { group: 2, param: -4.1 * S });

    // Back wall: the mark and a clock that still says 04:45.
    kit.line([[-4.4, 0, -3.1], [-4.4, 2.75, -3.1], [4.4, 2.75, -3.1], [4.4, 0, -3.1], [-4.4, 0, -3.1]], 0.09, { a: 0.8 });
    kit.slab(mark, [1.35, 1.35, 0.06], [-0.55, 1.75, -3.05], { col: RED, a: 1.5, d: 1.6, solid: 0 });
    kit.slab(letters('04:45', 130, 40, '700 38px ui-monospace, Menlo, monospace'), [1.2, 0.37, 0], [1.5, 2.15, -3.05], { a: 1.8, d: 3, solid: 0 });
    // Lights.
    for (const x of [-2.6, 0, 2.6]) kit.line([[x, 2.75, -1.9], [x, 2.75, 1.5]], 0.17, { col: WARM, a: 2.2, group: 4, wide: 0.05 });
  });
}
