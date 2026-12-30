// Builds things out of dots. Every dot is the same size and stands one `pitch` from the
// next, in rows that follow the shape: that is what makes a round thing look round.
//
// Units are free, y points up and z points at the viewer.

const TAU = Math.PI * 2;
const GOLDEN = 2.399963229728653;

/** Repeatable noise in 0..1. */
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};
/** `n` places from one end to the other of a side of length `size`, both ends included. */
const across = (size, pitch) => {
  if (size < pitch * 0.6) return [0];
  const n = Math.max(1, Math.round(size / pitch));
  return Array.from({ length: n + 1 }, (_, i) => (i / n - 0.5) * size);
};

export class Kit {
  dots = [];
  place = null;
  grow = 1;

  constructor(pitch) {
    this.whole = pitch;
  }

  /** The distance between dots, in the units of what is being built. */
  get pitch() {
    return this.whole / this.grow;
  }

  /** Everything added inside `build` is scaled, turned around y and moved. */
  at({ x = 0, y = 0, z = 0, turn = 0, scale = 1 }, build) {
    const outer = this.place;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    this.place = (d) => {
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
    this.grow *= scale;
    build();
    this.grow /= scale;
    this.place = outer;
  }

  /**
   * `n` dots, each placed by `put(dot, i, n)`. Options: `a` how black, `size` (1 is the
   * normal dot), `group` and `param` for the shader, `solid` hides what is behind.
   * `param` may be a function of the dot's running number.
   */
  put(n, put, { a = 1, size = 1, group = 0, param = 0, solid = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      const dot = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, a, size, group, solid, param: typeof param === 'function' ? param(i, n) : param };
      put(dot, i, n);
      this.place?.(dot);
      this.dots.push(dot);
    }
    return this;
  }

  /** As many dots as fit on `area`. */
  fill(area, put, o) {
    return this.put(Math.max(1, Math.round(area / this.pitch ** 2)), put, o);
  }

  box([x, y, z], size, o = {}) {
    const sides = size.map((length) => across(length, this.pitch));
    for (let axis = 0; axis < 3; axis++) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      if (sides[u].length < 2 || sides[v].length < 2) continue;
      for (const side of [-1, 1]) {
        this.put(sides[u].length * sides[v].length, (dot, i) => {
          const p = [0, 0, 0];
          const n = [0, 0, 0];
          p[axis] = (side * size[axis]) / 2;
          p[u] = sides[u][i % sides[u].length];
          p[v] = sides[v][Math.floor(i / sides[u].length)];
          n[axis] = side;
          dot.x = p[0] + x; dot.y = p[1] + y; dot.z = p[2] + z;
          [dot.nx, dot.ny, dot.nz] = n;
        }, o);
      }
    }
    return this;
  }

  /** Turned on a lathe around y: `profile` is a list of [radius, height], from the top down. */
  lathe(profile, o = {}, place = (dot) => dot) {
    for (let k = 0; k < profile.length - 1; k++) {
      const [[r0, y0], [r1, y1]] = [profile[k], profile[k + 1]];
      const long = Math.hypot(r1 - r0, y1 - y0);
      this.rest = (this.rest ?? 0) + long;
      while (this.rest >= this.pitch) {
        this.rest -= this.pitch;
        const u = 1 - this.rest / long;
        const r = Math.max(0, r0 + (r1 - r0) * u);
        const n = Math.max(1, Math.round((TAU * r) / this.pitch));
        this.put(n, (dot, i) => {
          const c = Math.cos((i / n) * TAU);
          const s = Math.sin((i / n) * TAU);
          dot.x = c * r; dot.z = s * r; dot.y = y0 + (y1 - y0) * u;
          const out = (y0 - y1) / long;
          dot.nx = c * out; dot.nz = s * out; dot.ny = (r1 - r0) / long;
          place(dot);
        }, o);
      }
    }
    this.rest = 0;
    return this;
  }

  /** A tube or cone from `a` to `b`, with closed ends when `caps`. */
  tube(a, b, ra, rb = ra, { caps = false, ...o } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const length = Math.hypot(...d);
    if (Math.max(ra, rb) < this.pitch * 0.4) return this.line([a, b], o);
    const way = unit(d);
    const e1 = unit(cross(way, Math.abs(way[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const e2 = cross(way, e1);
    const ring = (along, r, n) => {
      const count = Math.max(1, Math.round((TAU * r) / this.pitch));
      this.put(count, (dot, i) => {
        const c = Math.cos((i / count) * TAU);
        const s = Math.sin((i / count) * TAU);
        const out = e1.map((v, k) => v * c + e2[k] * s);
        [dot.x, dot.y, dot.z] = out.map((v, k) => a[k] + way[k] * along + v * r);
        [dot.nx, dot.ny, dot.nz] = n ? way.map((v) => v * n) : out;
      }, o);
    };
    for (const u of across(length, this.pitch)) ring(u + length / 2, ra + (rb - ra) * (u / length + 0.5), 0);
    if (caps) for (const [along, r, n] of [[0, ra, -1], [length, rb, 1]])
      for (let at = r - this.pitch; at > -this.pitch * 0.4; at -= this.pitch) ring(along, Math.max(0, at), n);
    return this;
  }

  /** A ball, squashed by `stretch`. */
  ball([x, y, z], r, o = {}, stretch = [1, 1, 1]) {
    return this.fill(2 * TAU * r * r * ((stretch[0] + stretch[1] + stretch[2]) / 3) ** 2, (dot, i, n) => {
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
    for (const u of across(outer - inner, this.pitch)) {
      const r = u + (inner + outer) / 2;
      this.put(Math.max(1, Math.round((TAU * r) / this.pitch)), (dot, i, n) => {
        const c = Math.cos((i / n) * TAU) * r;
        const s = Math.sin((i / n) * TAU) * r;
        dot.x = x + (axis === 'x' ? 0 : c);
        dot.y = y + (axis === 'y' ? 0 : axis === 'x' ? c : s);
        dot.z = z + (axis === 'z' ? 0 : s);
      }, { solid: 0, ...o });
    }
    return this;
  }

  /** A row of dots through `points`; `param` runs 0..1 along it. */
  line(points, o = {}) {
    const steps = points.slice(1).map((p, i) => Math.hypot(...p.map((v, k) => v - points[i][k])));
    const total = steps.reduce((a, b) => a + b, 0);
    return this.put(Math.max(2, Math.round(total / this.pitch) + 1), (dot, i, n) => {
      const share = i / (n - 1);
      let at = share * total;
      let k = 0;
      while (k < steps.length - 1 && at > steps[k]) at -= steps[k++];
      const u = Math.min(1, at / (steps[k] || 1));
      [dot.x, dot.y, dot.z] = points[k].map((v, c) => v + (points[k + 1][c] - v) * u);
      if (o.param === undefined) dot.param = share;
    }, { solid: 0, ...o });
  }

  /** A flat picture `w` wide and `h` high, given `depth`. `on(x, y)`, in 0..1, says what is filled, and how black. */
  slab(on, [w, h, depth], [x, y, z] = [0, 0, 0], o = {}) {
    const [xs, ys] = [across(w, this.pitch), across(h, this.pitch)];
    const step = [this.pitch / w, this.pitch / h];
    const spots = [];
    for (const v of ys) for (const u of xs) {
      const [a, b] = [u / w + 0.5, 0.5 - v / h];
      const black = Number(on(a, b));
      if (black) spots.push([u, v, black, ![[-1, 0], [1, 0], [0, -1], [0, 1]].every(([i, j]) => on(a + i * step[0], b + j * step[1]))]);
    }
    const layer = (list, at, n, more) => this.put(list.length, (dot, i) => {
      dot.x = x + list[i][0]; dot.y = y + list[i][1]; dot.z = z + at; dot.nz = n; dot.a *= list[i][2];
    }, { ...o, ...more });
    layer(spots, depth / 2, 1);
    if (depth) {
      layer(spots, -depth / 2, -1);
      for (const at of across(depth, this.pitch).slice(1, -1)) layer(spots.filter((spot) => spot[3]), at, 0, { solid: 0, a: 0.85 });
    }
    return this;
  }

  /**
   * The finished dots, `count` of them, sorted so that neighbours travel together. The ones
   * the model has no use for wait unseen around it, except a few that drift by.
   * Null when the model needs more than there are.
   */
  bake(count) {
    const { dots } = this;
    if (dots.length > count) return null;
    this.place = null;
    const spare = count - dots.length;
    this.put(spare, (dot, i) => {
      const r = 1.9 + 3 * hash(i);
      const up = (hash(i + 0.3) * 2 - 1) * 0.8;
      const s = Math.sqrt(1 - up * up);
      dot.x = Math.cos(i * GOLDEN) * s * r;
      dot.y = up * r * 0.8;
      dot.z = Math.sin(i * GOLDEN) * s * r;
      dot.a = i < 90 ? 0.15 + 0.4 * hash(i + 0.7) : 0;
    }, { group: 99, solid: 0, size: 0.8 });
    const keys = dots.map((dot, i) => dot.y + hash(i) * 0.45);
    const order = Uint32Array.from(keys, (_, i) => i).sort((a, b) => keys[a] - keys[b]);
    const data = new ArrayBuffer(count * 32);
    const f = new Float32Array(data);
    const b = new Uint8Array(data);
    const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    order.forEach((from, to) => {
      const { x, y, z, group, param, size, a, nx, ny, nz, solid } = dots[from];
      f.set([x, y, z, group, param, size, a], to * 8);
      b.set([byte(nx * 0.5 + 0.5), byte(ny * 0.5 + 0.5), byte(nz * 0.5 + 0.5), byte(solid)], to * 32 + 28);
    });
    return data;
  }
}

/** A picture as a question: is there something at x, y (0..1)? */
export const picture = (width, height, filled) => (x, y) =>
  x >= 0 && y >= 0 && x < 1 && y < 1 && filled(Math.floor(x * width), Math.floor(y * height));

/** Text as a picture. */
export function letters(text, width, height, font) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2);
  const { data } = ctx.getImageData(0, 0, width, height);
  return picture(width, height, (x, y) => data[(y * width + x) * 4 + 3] > 127);
}
