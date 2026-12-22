// Runs the dots: keeps their state on the graphics card, moves the camera and draws.
// The page talks to it through `show(scene, progress, side, room)` and `excite(amount)`.

import { bake, NAMES, SCENES } from './scenes.js';
import { BONES } from './gym.js';
import * as shaders from './shaders.js';

const FLOATS = 16; // per dot: place + size, speed + solid, tint, facing
const LENS = 1 / Math.tan((36 * Math.PI) / 360);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Field {
  /** Null when the browser can't do it; the page works without. */
  static create(canvas, assets, options) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    return gl ? new Field(canvas, gl, assets, options) : null;
  }

  constructor(canvas, gl, assets, { count, calm }) {
    Object.assign(this, { canvas, gl, assets, count, calm });
    this.models = new Map();
    this.scene = null;
    this.t = 0;
    this.changedAt = 0;
    this.want = { name: null, progress: 0, side: 0, room: 0.5 };
    this.progress = 0;
    this.energy = 0;
    this.wind = 0;
    this.travel = 0;
    this.speed = 0;
    this.pointer = { inside: 0, touch: 0, moved: 0, nx: 0, ny: 0, tx: 0, ty: 0 };
    this.shocks = [];
    this.camera = null;
    this.quality = 1;
    this.slow = 0;
    this.front = 0;
    this.hdr = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

    this.programs = {
      move: this.program(shaders.move(NAMES, BONES), shaders.nothing, ['outPlace', 'outSpeed', 'outTint', 'outFacing']),
      dot: this.program(shaders.dot, shaders.spark),
      star: this.program(shaders.star, shaders.starlight),
      soften: this.program(shaders.full, shaders.soften),
      finish: this.program(shaders.full, shaders.finish),
    };
    // Everything starts as a wide cloud around the camera.
    const cloud = new Float32Array(count * FLOATS);
    for (let i = 0; i < count; i++) {
      const up = Math.random() * 2 - 1;
      const s = Math.sqrt(1 - up * up);
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 7;
      cloud.set([Math.cos(a) * s * r, up * r, Math.sin(a) * s * r, 1, 0, 0, 0, 0, 1, 1, 1, 0], i * FLOATS);
    }
    this.states = [0, 1].map(() => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, cloud, gl.DYNAMIC_COPY);
      const draw = gl.createVertexArray();
      gl.bindVertexArray(draw);
      this.bindState(buffer);
      const feedback = gl.createTransformFeedback();
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      return { buffer, draw, feedback };
    });
    this.empty = gl.createVertexArray();
    gl.bindVertexArray(null);
    this.resize();
  }

  program(vertex, fragment, out) {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    if (out) gl.transformFeedbackVaryings(program, out, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(program, i).name.replace('[0]', '');
      at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }

  bindState(buffer) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
    }
  }

  /** Builds a scene's model once and hands it to the graphics card. */
  model(name) {
    let model = this.models.get(name);
    if (model) return model;
    const { gl } = this;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, bake(name, this.assets, this.count), gl.STATIC_DRAW);
    model = this.states.map((state) => {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      this.bindState(state.buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      [[4, 3, gl.FLOAT, false, 0], [5, 3, gl.FLOAT, false, 12], [6, 4, gl.UNSIGNED_BYTE, true, 24], [7, 4, gl.UNSIGNED_BYTE, true, 28]].forEach(([i, size, type, norm, offset]) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, type, norm, 32, offset);
      });
      return array;
    });
    gl.bindVertexArray(null);
    this.models.set(name, model);
    return model;
  }

  /** Builds the other scenes while nothing else is going on. */
  prepare(names) {
    const next = names.find((name) => !this.models.has(name));
    if (!next) return;
    const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 120));
    idle(() => {
      this.model(next);
      setTimeout(() => this.prepare(names), 40);
    }, { timeout: 1500 });
  }

  resize() {
    const { gl, canvas } = this;
    this.width = canvas.clientWidth || innerWidth;
    this.height = canvas.clientHeight || innerHeight;
    this.ratio = Math.min(devicePixelRatio || 1, 2) * this.quality;
    canvas.width = Math.round(this.width * this.ratio);
    canvas.height = Math.round(this.height * this.ratio);
    for (const target of Object.values(this.targets ?? {})) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.frame);
      if (target.depth) gl.deleteRenderbuffer(target.depth);
    }
    const make = (part, deep) => {
      const w = Math.max(2, Math.round(canvas.width * part));
      const h = Math.max(2, Math.round(canvas.height * part));
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      let depth = null;
      if (deep) {
        depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      }
      return { texture, frame, depth, w, h };
    };
    this.targets = { sharp: make(1, true), nearA: make(0.25), nearB: make(0.25), wideA: make(0.0625), wideB: make(0.0625) };
    if (this.calm) this.still();
  }

  show(name, progress, side, room = 0.5) {
    Object.assign(this.want, { name, progress, side, room: clamp(room, 0.24, 0.7) });
  }

  /** The assistant is working or somebody types: the orb wakes up. */
  excite(amount) {
    this.energy = Math.min(1.3, this.energy + amount);
  }

  point(x, y) {
    this.pointer.tx = (x / this.width) * 2 - 1;
    this.pointer.ty = 1 - (y / this.height) * 2;
    if (!this.pointer.on) { this.pointer.nx = this.pointer.tx; this.pointer.ny = this.pointer.ty; }
    this.pointer.on = true;
    this.pointer.moved = this.t;
  }

  leave() {
    this.pointer.on = false;
  }

  /** A click sends a shell through the dots. */
  shock(x, y) {
    if (!this.camera) return;
    const ray = this.ray((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    this.shocks = [...this.shocks, { ray, start: this.t }].slice(-3);
  }

  ray(nx, ny) {
    const { right, up, ahead, shift } = this.camera;
    const x = (nx - shift[0]) / (LENS / (this.width / this.height));
    const y = (ny - shift[1]) / LENS;
    const v = [0, 1, 2].map((i) => ahead[i] + right[i] * x + up[i] * y);
    const l = Math.hypot(...v);
    return v.map((c) => c / l);
  }

  /** Eases the camera towards what the scene asks for. */
  look(dt) {
    const { want, pointer, progress, t } = this;
    const aspect = this.width / this.height;
    const tall = aspect < 0.95;
    const view = SCENES[want.name].view(progress, this.calm ? 8 : t);
    const follow = view.follow ?? 0.28;
    const { look = [0, 0, 0], roll = 0, travel = 0 } = view;
    // On a wide screen the text takes one side; on a phone the object sits above it.
    const aside = tall ? 0 : clamp(0.29 + 0.1 * aspect, 0.36, 0.5) * want.side;
    const { room } = want;
    const lift = tall ? 0.94 - room : 0;
    // Far enough away to fit beside the text, or between the header and the text.
    const fit = tall ? Math.max(clamp(0.78 / aspect, 1, 1.8) * (view.phone ?? 1), 0.8 / room) : clamp(1.7 / aspect, 1, 1.5);
    const goal = [
      view.yaw + (this.calm ? 0 : pointer.nx * follow * pointer.inside),
      view.pitch - (this.calm ? 0 : pointer.ny * follow * 0.6 * pointer.inside),
      view.dist * fit, roll, ...look, aside, lift, travel,
    ];
    if (!this.at || this.calm) this.at = goal.slice();
    if (this.at.fresh === undefined && !this.calm) { this.at[2] *= 2.4; this.at.fresh = false; }
    // Take the short way around.
    const turnBy = goal[0] - this.at[0];
    if (Math.abs(turnBy) > Math.PI) this.at[0] += Math.round(turnBy / (Math.PI * 2)) * Math.PI * 2;
    const pull = 1 - Math.exp(-dt * 2.6);
    for (let i = 0; i < goal.length; i++) this.at[i] += (goal[i] - this.at[i]) * pull;
    const [yaw, pitch, dist, tip, lx, ly, lz, sx, sy] = this.at;
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const flat = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const high = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
    const [c, s] = [Math.cos(tip), Math.sin(tip)];
    const right = flat.map((v, i) => v * c + high[i] * s);
    const up = high.map((v, i) => v * c - flat[i] * s);
    const place = [lx + back[0] * dist, ly + back[1] * dist, lz + back[2] * dist];
    this.camera = { right, up, ahead: back.map((v) => -v), place, dist, shift: [sx, sy], aspect };
  }

  step(dt) {
    const { gl, want } = this;
    const { program, at } = this.programs.move;
    const { right, up, ahead, place, dist } = this.camera;
    const [from, to] = [this.states[this.front], this.states[1 - this.front]];
    gl.useProgram(program);
    gl.uniform1i(at.scene, NAMES.indexOf(want.name));
    const t = this.calm ? 8 : this.t;
    for (const [name, value] of Object.entries({ t, dt, age: this.calm ? 9 : this.t - this.changedAt, progress: this.progress, energy: this.energy, still: this.calm ? 1 : 0, wind: this.wind, touch: this.pointer.touch, reach: dist }))
      if (at[name]) gl.uniform1f(at[name], value);
    for (const [name, value] of Object.entries({ camRight: right, camUp: up, camAhead: ahead, camAt: place, ray: this.ray(this.pointer.nx, this.pointer.ny) }))
      if (at[name]) gl.uniform3fv(at[name], value);
    const shocks = new Float32Array(12).fill(9);
    this.shocks.forEach(({ ray, start }, i) => shocks.set([...ray, this.t - start], i * 4));
    gl.uniform4fv(at.shocks, shocks);
    const pose = SCENES[want.name].bones;
    if (pose) gl.uniform4fv(at.bones, pose(t));
    gl.bindVertexArray(this.model(want.name)[this.front]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, to.feedback);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.endTransformFeedback();
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.disable(gl.RASTERIZER_DISCARD);
    this.front = 1 - this.front;
    return from;
  }

  draw() {
    const { gl, targets, programs } = this;
    const { right, up, ahead, place, dist, shift, aspect } = this.camera;
    const [near, far] = [0.05, 60];
    const view = [right[0], up[0], -ahead[0], 0, right[1], up[1], -ahead[1], 0, right[2], up[2], -ahead[2], 0,
      ...[right, up, ahead].map((v, i) => (i === 2 ? 1 : -1) * (v[0] * place[0] + v[1] * place[1] + v[2] * place[2])), 1];
    const lens = [LENS / aspect, 0, 0, 0, 0, LENS, 0, 0, -shift[0], -shift[1], (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];

    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.sharp.frame);
    gl.viewport(0, 0, targets.sharp.w, targets.sharp.h);
    gl.clearColor(0, 0, 0, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.bindVertexArray(this.states[this.front].draw);
    gl.useProgram(programs.dot.program);
    const at = programs.dot.at;
    gl.uniformMatrix4fv(at.view, false, view);
    gl.uniformMatrix4fv(at.lens, false, lens);
    gl.uniform3fv(at.camAt, place);
    const light = [0, 1, 2].map((i) => right[i] * (-0.5 + this.pointer.nx * this.pointer.inside) + up[i] * (0.65 + this.pointer.ny * 0.5 * this.pointer.inside) - ahead[i] * 0.75);
    const long = Math.hypot(...light);
    gl.uniform3fv(at.light, light.map((v) => v / long));
    gl.uniform1f(at.reach, dist);
    const fewer = (120000 / this.count) ** 0.4;
    gl.uniform1f(at.gain, fewer ** -1.4);
    // The photo is an even grid: on a coarse screen its dots must overlap or it shows stripes.
    gl.uniform1f(at.least, this.want.name === 'face' && this.ratio < 1.6 ? 2.6 : 1);
    gl.uniform1f(at.scale, 2.05 * this.ratio * dist * fewer * clamp(this.height / 900, 0.8, 1.35));
    // First only the depth of solid things, so that they hide what is behind them.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.colorMask(false, false, false, false);
    gl.uniform1f(at.mask, 1);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.colorMask(true, true, true, true);
    gl.depthMask(false);
    gl.uniform1f(at.mask, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, this.count);

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.empty);
    gl.useProgram(programs.star.program);
    gl.uniform1f(programs.star.at.aspect, aspect);
    gl.uniform1f(programs.star.at.travel, this.travel);
    gl.uniform1f(programs.star.at.stretch, Math.min(0.12, this.speed * 0.07));
    gl.uniform2f(programs.star.at.sway, Math.sin(this.at[0]) * 0.6, this.at[1] * 0.6);
    gl.drawArrays(gl.LINES, 0, 1800);
    gl.disable(gl.BLEND);

    const blur = programs.soften;
    gl.useProgram(blur.program);
    const pass = (from, to, x, y) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
      gl.viewport(0, 0, to.w, to.h);
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform2f(blur.at.step1, x / to.w, y / to.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(blur.at.from, 0);
    pass(targets.sharp, targets.nearA, 1, 0);
    pass(targets.nearA, targets.nearB, 0, 1);
    pass(targets.nearB, targets.wideA, 1.4, 0);
    pass(targets.wideA, targets.wideB, 0, 1.4);
    pass(targets.wideB, targets.wideA, 2.4, 0);
    pass(targets.wideA, targets.wideB, 0, 2.4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(programs.finish.program);
    ['sharp', 'near', 'wide'].forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, targets[{ sharp: 'sharp', near: 'nearB', wide: 'wideB' }[name]].texture);
      gl.uniform1i(programs.finish.at[name], i);
    });
    gl.uniform1f(programs.finish.at.seed, this.calm ? 0 : Math.random());
    const tall = aspect < 0.95;
    gl.uniform1f(programs.finish.at.side, tall ? 0 : clamp(this.at[7] / 0.3, -1, 1));
    gl.uniform1f(programs.finish.at.low, tall ? 1 : 0);
    // Where the text starts, counted from the bottom.
    gl.uniform1f(programs.finish.at.line, this.at[8] + 0.06);
    gl.uniform1f(programs.finish.at.split, this.calm ? 0 : Math.min(0.012, this.speed * 0.006));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  enter() {
    const { want } = this;
    if (want.name !== this.scene) {
      this.model(want.name);
      this.scene = want.name;
      this.changedAt = this.t;
      this.progress = want.progress;
      return true;
    }
    return false;
  }

  frame(now) {
    if (!this.want.name) return;
    const passed = this.last ? (now - this.last) / 1000 : 0.016;
    this.last = now;
    this.watch(passed);
    const dt = Math.min(passed, 1 / 30);
    this.t += dt;
    this.enter();
    const { pointer } = this;
    this.progress += (this.want.progress - this.progress) * (1 - Math.exp(-dt * 4));
    pointer.inside += ((pointer.on ? 1 : 0) - pointer.inside) * (1 - Math.exp(-dt * 5));
    // A pointer that rests lets the dots close again.
    const busy = pointer.on && this.t - pointer.moved < 0.5 ? 1 : 0;
    pointer.touch += (busy - pointer.touch) * (1 - Math.exp(-dt * (busy ? 8 : 2)));
    pointer.nx += (pointer.tx - pointer.nx) * (1 - Math.exp(-dt * 9));
    pointer.ny += (pointer.ty - pointer.ny) * (1 - Math.exp(-dt * 9));
    this.energy *= Math.exp(-dt * 1.3);
    this.shocks = this.shocks.filter(({ start }) => this.t - start < 1.6);
    this.look(dt);
    // Changing scenes is a jump through the stars.
    const age = this.t - this.changedAt;
    const jump = 1.1 * Math.exp(-(((age - 0.45) / 0.38) ** 2)) + this.at[9] * 0.7;
    this.speed += (jump - this.speed) * (1 - Math.exp(-dt * 6));
    this.travel += dt * (0.012 + this.speed * 0.5);
    // Two short steps keep the springs steady.
    this.step(dt / 2);
    this.step(dt / 2);
    this.draw();
  }

  /** One picture without motion, for people who asked for that. */
  still() {
    if (!this.want.name) return;
    this.enter();
    this.progress = this.want.progress;
    this.look(0);
    this.step(0.016);
    this.draw();
  }

  /** Fewer pixels when the computer can't keep up. */
  watch(passed) {
    if (passed > 0.25) return;
    this.slow += ((passed > 0.024 ? 1 : 0) - this.slow) * 0.02;
    if (this.slow > 0.6 && this.quality > 0.5) {
      this.quality -= 0.17;
      this.slow = 0;
      this.resize();
    }
  }
}
