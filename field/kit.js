// Builds things out of dots. A kit collects surfaces and lines, each with a weight, and
// `bake` spreads the wanted number of dots over them, so the same model works with
// 40,000 dots on a phone and 120,000 on a desktop.
//
// Units are free, y points up and z points at the viewer.

const TAU = Math.PI * 2;
const GOLDEN = 2.399963229728653;
export const WHITE = [1, 1, 1];
/** Dots per unit of area above which a surface turns into a blur. */
const CROWDED = 11000;

/** Repeatable noise in 0..1. */
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
// Two sequences that fill a square evenly without looking like a grid.
const even1 = (i) => (i * 0.7548776662466927 + 0.5) % 1;
const even2 = (i) => (i * 0.5698402909980532 + 0.5) % 1;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};

export class Kit {
  parts = [];
  place = null;

  /** Everything added inside `build` is scaled, turned around y and moved. */
  at({ x = 0, y = 0, z = 0, turn = 0, scale = 1 }, build) {
    const outer = this.place;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const here = (d) => {
      const px = d.x * scale;
      const pz = d.z * scale;
      d.x = px * c + pz * s + x;
      d.z = -px * s + pz * c + z;
      d.y = d.y * scale + y;
      const nx = d.nx;
      d.nx = nx * c + d.nz * s;
      d.nz = -nx * s + d.nz * c;
      outer?.(d);
    };
    this.place = here;
    this.grow = (this.grow ?? 1) * scale;
    build();
    this.grow /= scale;
    this.place = outer;
  }

  /**
   * `weight` is the dots' share, normally the area. Options: `col`, `a` brightness, `size`,
   * `group` and `param` for the shader, `solid` hides what is behind, `d` density.
   * `param` may be a function of the dot's running number.
   */
  add(weight, put, { col = WHITE, a = 1, size = 1, group = 0, param = 0, solid = 1, d = 1 } = {}, fixed = false) {
    const scale = fixed ? 1 : (this.grow ?? 1) ** 2;
    this.parts.push({ weight: weight * d * scale, place: this.place, fill(dot, i, n) {
      dot.r = col[0]; dot.g = col[1]; dot.b = col[2];
      dot.a = a; dot.size = size; dot.group = group; dot.solid = solid;
      dot.nx = dot.ny = dot.nz = 0;
      dot.param = typeof param === 'function' ? param(i, n) : param;
      put(dot, i, n);
    } });
    return this;
  }

  /** A box around `x, y, z`. About a third of the dots draw its edges. */
  box([x, y, z], [w, h, t], o = {}) {
    const areas = [w * h, w * h, w * t, w * t, h * t, h * t];
    const total = areas.reduce((a, b) => a + b, 0);
    this.add(total, (dot, i, n) => {
      let at = ((i + 0.5) / n) * total;
      let face = 0;
      while (face < 5 && at > areas[face]) at -= areas[face++];
      const u = even1(i) - 0.5;
      const v = even2(i) - 0.5;
      const side = face % 2 ? -1 : 1;
      if (face < 2) { dot.x = u * w; dot.y = v * h; dot.z = (side * t) / 2; dot.nz = side; }
      else if (face < 4) { dot.x = u * w; dot.y = (side * h) / 2; dot.z = v * t; dot.ny = side; }
      else { dot.x = (side * w) / 2; dot.y = u * h; dot.z = v * t; dot.nx = side; }
      dot.x += x; dot.y += y; dot.z += z;
    }, o);
    const { edge = 0.5, ...rest } = o;
    if (!edge) return this;
    const length = 4 * (w + h + t);
    this.add(length * edge * 0.055 / (this.grow ?? 1), (dot, i, n) => {
      let at = ((i + 0.5) / n) * length;
      const sizes = [w, h, t];
      let axis = 0;
      while (axis < 2 && at > sizes[axis] * 4) at -= sizes[axis++] * 4;
      const corner = Math.min(3, Math.floor(at / sizes[axis]));
      const along = (at / sizes[axis] - corner - 0.5) * sizes[axis];
      const p = [0, 0, 0];
      p[axis] = along;
      p[(axis + 1) % 3] = ((corner & 1) - 0.5) * sizes[(axis + 1) % 3];
      p[(axis + 2) % 3] = ((corner >> 1) - 0.5) * sizes[(axis + 2) % 3];
      dot.x = p[0] + x; dot.y = p[1] + y; dot.z = p[2] + z;
    }, { ...rest, a: (rest.a ?? 1) * 1.5, solid: 0 });
    return this;
  }

  /** A tube or cone from `a` to `b`, with closed ends when `caps`. */
  tube(a, b, ra, rb = ra, o = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const length = Math.hypot(...d);
    const way = unit(d);
    const e1 = unit(cross(way, Math.abs(way[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const e2 = cross(way, e1);
    const ring = (dot, u, angle, r, n) => {
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      dot.x = a[0] + d[0] * u + (e1[0] * c + e2[0] * s) * r;
      dot.y = a[1] + d[1] * u + (e1[1] * c + e2[1] * s) * r;
      dot.z = a[2] + d[2] * u + (e1[2] * c + e2[2] * s) * r;
      dot.nx = n ? way[0] * n : e1[0] * c + e2[0] * s;
      dot.ny = n ? way[1] * n : e1[1] * c + e2[1] * s;
      dot.nz = n ? way[2] * n : e1[2] * c + e2[2] * s;
    };
    const { caps = false, ...rest } = o;
    this.add(Math.PI * (ra + rb) * length, (dot, i) => {
      const u = even1(i);
      ring(dot, u, even2(i) * TAU, ra + (rb - ra) * u, 0);
    }, rest);
    if (caps) for (const [u, r, n] of [[0, ra, -1], [1, rb, 1]]) {
      this.add(Math.PI * r * r, (dot, i, count) => ring(dot, u, i * GOLDEN, Math.sqrt((i + 0.5) / count) * r, n), rest);
      this.add(TAU * r * 0.05 / (this.grow ?? 1), (dot, i, count) => {
        ring(dot, u, (i / count) * TAU, r, n);
        dot.nx = dot.ny = dot.nz = 0;
      }, { ...rest, a: (rest.a ?? 1) * 1.5, solid: 0 });
    }
    return this;
  }

  /** A ball, squashed by `stretch`. */
  ball([x, y, z], r, o = {}, stretch = [1, 1, 1]) {
    return this.add(2 * TAU * r * r * ((stretch[0] + stretch[1] + stretch[2]) / 3) ** 2, (dot, i, n) => {
      const up = 1 - (2 * (i + 0.5)) / n;
      const s = Math.sqrt(1 - up * up);
      dot.nx = Math.cos(i * GOLDEN) * s;
      dot.ny = up;
      dot.nz = Math.sin(i * GOLDEN) * s;
      dot.x = x + dot.nx * r * stretch[0];
      dot.y = y + dot.ny * r * stretch[1];
      dot.z = z + dot.nz * r * stretch[2];
    }, o);
  }

  /** A flat ring around `axis` ('x', 'y' or 'z'), from `inner` to `outer`. */
  ring([x, y, z], inner, outer, axis = 'y', o = {}) {
    return this.add(Math.PI * (outer * outer - inner * inner) + 0.02 * outer, (dot, i, n) => {
      const r = Math.sqrt(inner * inner + ((i + 0.5) / n) * (outer * outer - inner * inner));
      const c = Math.cos(i * GOLDEN) * r;
      const s = Math.sin(i * GOLDEN) * r;
      dot.x = x + (axis === 'x' ? 0 : c);
      dot.y = y + (axis === 'y' ? 0 : axis === 'x' ? c : s);
      dot.z = z + (axis === 'z' ? 0 : s);
      if (axis === 'x') dot.nx = 1; else if (axis === 'y') dot.ny = 1; else dot.nz = 1;
    }, { solid: 0, ...o });
  }

  /** A line through `points`. `weight` is dots per length; `param` runs 0..1 along it. */
  line(points, weight, o = {}) {
    const steps = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1], (p[2] ?? 0) - (points[i][2] ?? 0)));
    const total = steps.reduce((a, b) => a + b, 0);
    const wide = o.wide ?? 0;
    return this.add((total * weight * 0.26) / (this.grow ?? 1), (dot, i, n) => {
      const share = (i + 0.5) / n;
      let at = share * total;
      let k = 0;
      while (k < steps.length - 1 && at > steps[k]) at -= steps[k++];
      const u = at / (steps[k] || 1);
      const [a, b] = [points[k], points[k + 1]];
      dot.x = a[0] + (b[0] - a[0]) * u + (hash(i * 3) - 0.5) * wide;
      dot.y = a[1] + (b[1] - a[1]) * u + (hash(i * 5 + 1) - 0.5) * wide;
      dot.z = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * u + (hash(i * 7 + 2) - 0.5) * wide;
      if (o.param === undefined) dot.param = share;
    }, { solid: 0, ...o });
  }

  /**
   * A flat picture given extra depth: `cells` is a list of [x, y, edge] in 0..1, already
   * filled in; `size` the width and height it gets, `depth` how thick it is.
   */
  slab(cells, [w, h, depth], [x, y, z] = [0, 0, 0], o = {}) {
    const edges = cells.filter((cell) => cell[2]);
    const share = cells.length / (cells.across * cells.down);
    const flat = (front) => (dot, i, n) => {
      const cell = cells[Math.floor(((i + 0.5) / n) * cells.length)];
      dot.x = x + (cell[0] - 0.5 + (hash(i) - 0.5) / cells.across) * w;
      dot.y = y + (0.5 - cell[1] + (hash(i + 9) - 0.5) / cells.down) * h;
      dot.z = z + (front * depth) / 2;
      dot.nz = front;
      if (o.shade) o.shade(dot, cell);
    };
    this.add(w * h * share, flat(1), o);
    if (depth) {
      this.add(w * h * share * 0.5, flat(-1), o);
      this.add(2 * (w + h) * depth * 1.6, (dot, i, n) => {
        const cell = edges[Math.floor(((i + 0.5) / n) * edges.length)];
        dot.x = x + (cell[0] - 0.5) * w;
        dot.y = y + (0.5 - cell[1]) * h;
        dot.z = z + (even1(i) - 0.5) * depth;
        if (o.shade) o.shade(dot, cell);
      }, { ...o, solid: 0, a: (o.a ?? 1) * 0.8 });
    }
    return this;
  }

  /** The finished dots, `count` of them, sorted so that neighbours travel together. */
  bake(count, order = (d) => d.y) {
    let total = this.parts.reduce((sum, part) => sum + part.weight, 0);
    // A small model doesn't need every dot. The rest hang around it as dust, or its lines
    // would melt together.
    const spare = count / CROWDED - total;
    if (spare > 0) {
      this.place = null;
      this.add(spare, (dot, i) => {
        const r = 2.1 + 5 * hash(i) ** 1.4;
        const up = (hash(i + 0.3) * 2 - 1) * 0.8;
        const s = Math.sqrt(1 - up * up);
        dot.x = Math.cos(i * GOLDEN) * s * r;
        dot.y = up * r * 0.8;
        dot.z = Math.sin(i * GOLDEN) * s * r;
        dot.a = 0.15 + 0.5 * hash(i + 0.7) ** 4;
      }, { group: 99, solid: 0, size: 0.75 }, true);
      total += spare;
    }
    const shares = this.parts.map((part) => (part.weight / total) * count);
    const counts = shares.map(Math.floor);
    let left = count - counts.reduce((a, b) => a + b, 0);
    for (const [i] of shares.map((s, i) => [i, s % 1]).sort((a, b) => b[1] - a[1])) if (left-- > 0) counts[i]++;
    const spots = new Float32Array(count * 6);
    const looks = new Uint8Array(count * 8);
    const keys = new Float32Array(count);
    const dot = {};
    const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    let at = 0;
    this.parts.forEach((part, p) => {
      for (let i = 0; i < counts[p]; i++, at++) {
        part.fill(dot, i, counts[p]);
        part.place?.(dot);
        spots.set([dot.x, dot.y, dot.z, dot.group, dot.param, dot.size], at * 6);
        looks.set([byte(dot.nx * 0.5 + 0.5), byte(dot.ny * 0.5 + 0.5), byte(dot.nz * 0.5 + 0.5), byte(dot.solid),
          byte(dot.r), byte(dot.g), byte(dot.b), byte(dot.a / 4)], at * 8);
        keys[at] = order(dot) + hash(at) * 0.45;
      }
    });
    const turn = Uint32Array.from(keys, (_, i) => i).sort((a, b) => keys[a] - keys[b]);
    const data = new ArrayBuffer(count * 32);
    const f = new Float32Array(data);
    const b = new Uint8Array(data);
    turn.forEach((from, to) => {
      f.set(spots.subarray(from * 6, from * 6 + 6), to * 8);
      b.set(looks.subarray(from * 8, from * 8 + 8), to * 32 + 24);
    });
    return data;
  }
}

/** The filled cells of a picture: [x, y, on an edge, how bright]. */
export function cells(width, height, bright) {
  const out = [];
  const on = (x, y) => x >= 0 && y >= 0 && x < width && y < height && bright(x, y) > 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!on(x, y)) continue;
    const edge = !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1);
    out.push([(x + 0.5) / width, (y + 0.5) / height, edge, bright(x, y)]);
  }
  return Object.assign(out, { across: width, down: height });
}

/** Text as cells. */
export function letters(text, width, height, font) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2);
  const { data } = ctx.getImageData(0, 0, width, height);
  return cells(width, height, (x, y) => (data[(y * width + x) * 4 + 3] > 127 ? 1 : 0));
}
