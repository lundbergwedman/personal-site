// The dots live on the graphics card. `move` runs once per dot and frame: it works out
// where the dot belongs in the current scene and pulls it there with a spring. `dot`
// draws it. Scene numbers come from scenes.js.

const COMMON = `#version 300 es
precision highp float;
float rand(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
`;

export const move = (names, bones) => `${COMMON}
${names.map((name, i) => `const int ${name.toUpperCase()} = ${i};`).join('\n')}
layout(location=0) in vec4 inPlace;   // x y z, size
layout(location=1) in vec4 inSpeed;   // x y z, solid
layout(location=2) in vec4 inFacing;  // normal, how black
layout(location=3) in vec3 spot;
layout(location=4) in vec4 meta;      // group, param, size, how black
layout(location=5) in vec4 facing;    // normal, solid
out vec4 outPlace; out vec4 outSpeed; out vec4 outFacing;

uniform int scene;
uniform float t, dt, age, progress, energy, still, wind;
uniform vec3 camRight, camUp, camAhead, camAt;
uniform vec3 ray;          // the pointer, as a direction from the camera
uniform float touch;       // how much the pointer matters
uniform vec4 shocks[3];    // direction from the camera, age
uniform vec4 bones[${bones}];
uniform float reach;       // the scene's distance to the camera
uniform float side;        // 1 with the text on the left, -1 on the right, 0 above it

vec3 curl(vec3 p) {
  return vec3(
    sin(p.y * 1.7 + t * .6) + cos(p.z * 2.3 - t * .4),
    sin(p.z * 1.9 + t * .5) + cos(p.x * 2.1 + t * .7),
    sin(p.x * 1.6 - t * .6) + cos(p.y * 2.4 + t * .3)) * .5;
}
float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// The voice ball: sound comes in at two places and runs over the surface as rings.
float swell(vec3 p, float own) {
  vec3 a = normalize(vec3(.55 * cos(t * .23 + own), .55 * sin(t * .31 + own * 2.), .6));
  vec3 b = normalize(vec3(-.5 * cos(t * .19 + own), -.7 * sin(t * .27 + 1.), .5));
  float d = distance(p, a), e = distance(p, b);
  return exp(-d * .6) * cos(d * 9.5 - t * 1.9) + exp(-e * .6) * cos(e * 9.5 - t * 1.6 + 1.);
}
void liquid(inout vec3 p, inout vec3 n, float r, float amp, float own) {
  vec3 o = normalize(p), u = normalize(cross(o, abs(o.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), w = cross(o, u);
  const float e = .02;
  vec3 ou = normalize(o + u * e), ow = normalize(o + w * e);
  p = o * (.92 + amp * .5 * swell(o, own));
  vec3 pu = ou * (.92 + amp * .5 * swell(ou, own)), pw = ow * (.92 + amp * .5 * swell(ow, own));
  n = normalize(cross(pu - p, pw - p));
  if (dot(n, o) < 0.) n = -n;
  p *= r;
}
// Set by dots that run in a loop: they jump back to the start instead of springing there.
float loops = 0.;
void belong(inout vec3 p, inout vec3 n, inout float ink) {
  float g = meta.x, h = meta.y;
  float r = rand(float(gl_VertexID));
  if (g == 99.) { p.xz *= turn(t * .02); ink *= .7 + .5 * sin(t * (.6 + r) + r * 80.); return; }
  if (g == 98.) {
    // Loose dots that leave the ball, to the side the text is on, and go out on the way.
    loops = 1.; float go = fract(h + t * .035 * (.6 + .8 * r));
    p = p * (1. - go * .5) - camRight * side * go * go * 2.6 + (curl(p * 2. + r) * .5 + camUp * (r - .5)) * go;
    ink *= smoothstep(0., .06, go) * (1. - go) * (.35 + .65 * r);
    return;
  }
  if (scene == FACE) {
    p.z += .012 * sin(t * 1.1 + p.y * 2.);
    // Its shoulder on the text's side never quite holds together: dots leave it, drift off and
    // go out. On the way out all of it lets go.
    float edge = smoothstep(-.31, -.91, p.x) * smoothstep(.19, -.47, p.y) * .92;
    if (h < edge) {
      loops = 1.;
      float go = fract(rand(float(gl_VertexID) + 9.) + t * .02), far = pow(go, 1.7);
      p.x -= (.02 + far) * 1.25;
      p.y += (r - .5) * 1.78 * (.06 + .55 * far) + .02 * sin(t * .8 + r * 40.);
      ink *= (1. - .72 * far) * smoothstep(0., .05, go) * smoothstep(1., .9, go);
    }
    ink *= 1.24 * smoothstep(-1.29, -1.12, p.y);
    float loose = ease((progress - .5) * 2.6 - r * .5 - (1. - smoothstep(.2, 1.3, length(p.xy))) * .5);
    p += (curl(p * 1.5 + r) + vec3(0, .7, .4)) * loose * 1.1;
  } else if (scene == SEA) {
    // Three swells and the rings of something that has just touched it.
    vec2 q = p.xz; vec2 slope = vec2(0); float up = 0.;
    vec2 ways[3] = vec2[3](vec2(1.5, .7), vec2(-.9, 1.9), vec2(2.6, -1.7));
    for (int i = 0; i < 3; i++) {
      float f = float(i); float a = dot(q, ways[i]) * 1.15 + t * (.55 + .22 * f); float big = .13 / (1. + f * .55);
      up += sin(a) * big; slope += cos(a) * big * 1.15 * ways[i];
    }
    vec2 o = q - vec2(.5 * sin(t * .21), .4 * cos(t * .17)); float d = length(o) + 1e-3;
    float fall = exp(-d * .8) * .15;
    up += cos(d * 9. - t * 2.6) * fall;
    slope += (-sin(d * 9. - t * 2.6) * 9. - cos(d * 9. - t * 2.6) * 1.1) * fall * o / d;
    p.y = up * 1.25; n = normalize(vec3(-slope.x * 1.7, 1., -slope.y * 1.7));
  } else if (scene == EARTH) {
    if (g == 0.) ink *= .17;
    else if (g == 1.) p *= 1.012;
    else if (g == 2.) ink *= ease(age - .8);
    else {
      loops = 1.; float ring = floor(h * 3. - 1e-4); float beat = fract(t * .28 + ring / 3.); float a = fract(h * 3.) * 6.2832;
      vec3 o = normalize(p), e = normalize(cross(o, vec3(0, 1, 0))), f = cross(o, e);
      p = normalize(o + (e * cos(a) + f * sin(a)) * beat * .42) * 1.03; ink *= (1. - beat);
    }
  } else if (scene == CELLS) {
    float k = g >= 10. ? g - 10. : g;
    float a = k * 2.4 + t * (.16 + .02 * k), far = (1.02 + .13 * k) * (1. + .05 * sin(t * .7 + k * 2.));
    vec3 there = vec3(cos(a) * far, sin(k * 2.3 + t * .3) * .55, sin(a) * far) * ease(age * .7 - k * .1);
    if (g >= 10.) {
      // What still holds them together.
      vec3 bow = cross(normalize(there + 1e-4), vec3(0, 1, 0)) * sin(h * 3.1416) * .1 * sin(t * .9 + k);
      p = there * h + bow; ink *= smoothstep(.5, .62, h * far) * .8;
    } else { liquid(p, n, h, .10, k * 1.7); p += k > 0. ? there : vec3(0); }
  } else if (scene == CANDLES) {
    if (g < 90.) {
      float up = ease(age * 1.1 - g * .05);
      p.y = mix(-.75, p.y, up);
      if (g > 18.5) p.y += .07 * sin(t * 2.7) + .04 * sin(t * 6.1);
    } else if (g == 90.) ink *= step(h, age * .5) * (.45 + .55 * exp(-pow((h - fract(t * .22)) * 9., 2.)));
  } else if (scene == CITY) {
    if (g < 90.) p.y = mix(-.6, p.y, ease(age * .9 - g * .014));
    else if (g == 90.) { loops = 1.; p.x = mod(p.x + 1.7 + t * h, 3.4) - 1.7; ink *= step(1., age); }
    else { loops = 1.; p.z = mod(p.z + 1.7 + t * h, 3.4) - 1.7; ink *= step(1., age); }
  } else if (scene == LAPTOP || scene == CHART) {
    if (g == 1.) {
      // The lines are typed, dot by dot, up from the keyboard.
      float typed = ease((mod(age, 14.) * .16 - h) * 14.);
      p = mix(vec3(p.x * .8, -.55, .45), p, typed);
      ink *= typed;
    } else if (g >= 10.) {
      p.y = mix(-.35, p.y, ease(age * .8 - (g - 10.) * .07));
      p.y += (p.y + .35) * .04 * sin(t * 1.3 + g);
    }
  } else if (scene == BULB) {
    // It flickers, catches, and never quite stays on.
    float lit = step(.35, fract(sin(floor(t * 9.)) * 43.7)) * ease(age * .7);
    lit = mix(lit, .6 + .4 * sin(t * 1.4), ease(age * .3));
    if (g == 1.) ink *= .3 + .7 * lit;
    if (g == 2.) { loops = 1.; float beat = fract(h + t * .16); vec3 way = p - vec3(0, .3, 0); p = vec3(0, .3, 0) + way * (.78 + beat * .85); ink *= lit * (1. - beat) * smoothstep(0., .08, beat); }
    if (g == 3.) ink *= .55 + .45 * pow(1. - abs(dot(normalize(vec3(p.x, p.y - .3, p.z)), camAhead)), 1.5);
  } else if (scene == PHONE) {
    if (g >= 1.) {
      float typed = ease((age * .42 - (g - 1.) * .13 - h * .2) * 6.);
      p.z += (1. - typed) * .9; p.x += (1. - typed) * .5 * (r - .5); ink *= typed;
    }
  } else if (scene == CLOCK) {
    if (g == 1.) ink *= step(.5, fract(t));
    if (g == 2.) { float on = exp(-pow(fract(h - fract(t / 6.)) * 5., 2.)); ink *= .25 + .75 * on; p.xy *= 1. + .05 * on; }
  } else if (scene == TRIO) {
    float a = g == 1. ? .4 * sin(t * .5) : g == 2. ? .2 * sin(t * .4 + 1.) : .22 * sin(t * .45 + 2.);
    if (g == 2.) { p.xy *= turn(-.42); n.xy *= turn(-.42); a -= .45; }
    if (g == 1.) { p.yz *= turn(.32); n.yz *= turn(.32); }
    if (g == 4.) { a = .22 * sin(t * .45 + 2.); ink *= .55 + .45 * sin(t * 1.7 + p.x * 9.); }
    p.xz *= turn(a); n.xz *= turn(a);
    vec3 there = g == 1. ? vec3(-.68, .55, 0) : g == 2. ? vec3(.02, -.72, .1) : vec3(.72, .62, 0);
    p += there + vec3(0, .035 * sin(t * .9 + g * 2.), 0);
  } else if (scene == MARK) {
    if (g < .5) { float wave = p.x * .8 + p.y * .5; p.z += .06 * sin(wave * 3. - t * 1.6); }
    else { p.xz *= turn(t * (.2 + .15 * h)); p.y += .06 * sin(t + h * 40.); }
  } else if (scene == GYM) {
    if (g >= 200.) p += bones[int(g) - 200].xyz;
    else if (g >= 100.) {
      int i = int(g) - 100;
      vec3 a = bones[i * 2].xyz, way = bones[i * 2 + 1].xyz - a;
      vec3 d = normalize(way);
      vec3 e1 = normalize(cross(d, vec3(1, 0, 0)));
      vec3 e2 = cross(d, e1);
      n = e1 * n.y + e2 * n.z + d * n.x;
      p = a + way * p.x + e1 * p.y + e2 * p.z;
    } else if (g == 1.) { loops = 1.; p.z = mod(p.z - h - t * 1.1, .62) - .31 + h; }
    else if (g == 2.) { float a = .12 * sin(t * 1.6); p.xy = turn(a) * (p.xy - vec2(h, .45)) + vec2(h, .45); }
  } else if (scene == LOCK) {
    if (g == 1.) p.y += .3 * (1. - ease((age - 1.1) * 5.));
    if (g == 2.) { float wave = p.y * 1.2 - mod(t * .9, 4.) + 2.; ink *= .3 + .7 * exp(-wave * wave * 5.); p.xz *= turn(t * .08); p *= 1. + .4 * (1. - ease(age - .6)); }
  } else if (scene == NETWORK) {
    if (g > 0.) { float run = fract(h - t * .3 + g * .37); ink *= .25 + .75 * exp(-pow((run - .5) * 6., 2.)); }
  } else if (scene == ORB) {
    liquid(p, n, 1., .16 + .16 * energy, 0.);
  } else if (scene == RING) {
    // The app's ribbon: it twists on its way round and the voice runs along it. Whole waves, so it closes.
    float a = p.x, s = p.y;
    float twist = a * 1.5 + t * .5;
    if (a > 3.14159 * 2.) a -= 3.14159 * 2.;
    float wave = sin(a * 3. - t * 1.2) * .5 + sin(a * 5. + t * 1.7) * .32 + sin(a * 2. + t * .7) * .18;
    float voice = .55 + .35 * sin(t * .8);
    float R = 1.2 + wave * (.05 + .16 * voice) + s * cos(twist) * .62;
    p = vec3(cos(a) * R, sin(a) * R, sin(twist) * s * .62 + .1 * wave);
    ink *= .18 + .82 * pow(clamp(sin(twist) * s + .5, 0., 1.), 1.6);
  }
}

void main() {
  float id = float(gl_VertexID);
  float r = rand(id + .5);
  vec3 p = spot, n = facing.xyz * 2. - 1.;
  if (dot(n, n) < .3) n = vec3(0);
  float ink = meta.w;
  belong(p, n, ink);

  vec3 at = inPlace.xyz, v = inSpeed.xyz;
  // Each dot sets off at its own moment, drifts, and is then pulled in harder and harder.
  float own = age - r * .7;
  float grip = smoothstep(0., 1.35, own);
  float k = mix(1.5, 95., grip * grip);
  vec3 gap = p - at;
  vec3 force = gap * k - v * 2. * sqrt(k) * mix(.55, .95, grip);
  float loose = (1. - grip) * step(-1., age);
  force += curl(at * 1.6 / reach * 4. + r * .6) * loose * reach * 1.9;
  force += cross(vec3(0, 1, 0), at) * loose * 1.6;
  force += at * smoothstep(.35, 0., age) * (2. + 9. * r);
  force += curl(at * 3. + id) * wind * reach;
  // The pointer parts the dots; a click sends a shell through them.
  vec3 from = at - camAt;
  float along = dot(from, ray);
  vec3 off = from - ray * along;
  float far = length(off) / reach;
  force += (off / (length(off) + 1e-4)) * exp(-far * far * 260.) * touch * reach * (6. + k * .026);
  for (int i = 0; i < 3; i++) {
    float old = shocks[i].w;
    if (old > 1.6) continue;
    vec3 o = from - shocks[i].xyz * dot(from, shocks[i].xyz);
    float d = length(o) / reach - old * .75;
    force += (normalize(o + 1e-4) * 1.0 + curl(at * 5.) * .5 - camAhead * .5) * exp(-d * d * 260.) * (1. - old / 1.6) * reach * 95.;
  }
  v += force * dt;
  at += v * dt;
  if (loops > .5) { float held = smoothstep(.8, 1., grip); at = mix(at, p, held); v *= 1. - held; }
  float blend = 1. - exp(-dt * mix(1.6, 7., grip));
  float shown = mix(inFacing.w, ink, blend);
  if (still > .5) { at = p; v = vec3(0); shown = ink; blend = 1.; }
  outPlace = vec4(at, mix(inPlace.w, meta.z, blend));
  outSpeed = vec4(v, mix(inSpeed.w, facing.a * step(.75, grip) , still > .5 ? 1. : 1. - exp(-dt * 5.)));
  outFacing = vec4(mix(inFacing.xyz, n, blend), shown);
}`;

export const nothing = `#version 300 es
precision highp float; out vec4 o; void main() { o = vec4(0); }`;

export const dot = `${COMMON}
layout(location=0) in vec4 inPlace;
layout(location=1) in vec4 inSpeed;
layout(location=2) in vec4 inFacing;
uniform mat4 view, lens;
uniform vec3 camAt, light;
uniform float scale;       // pixels for one unit at one unit's distance
uniform float grain;       // how far apart the dots stand
uniform float reach, mask;
out float ink; out float wide;
void main() {
  vec4 at = view * vec4(inPlace.xyz, 1.);
  float away = -at.z;
  vec3 n = inFacing.xyz;
  float surface = step(.3, dot(n, n)) * smoothstep(.5, .95, inSpeed.w);
  float front = dot(normalize(n + 1e-5), normalize(camAt - inPlace.xyz));
  if (mask > .5) at.z -= grain * 2.2;
  gl_Position = lens * at;
  // Every dot is the same size. Only the distance to the camera makes it smaller.
  float px = grain * scale / away;
  wide = px * .74 * inPlace.w;
  // Thinner than a pixel: fainter instead.
  ink = inFacing.w * min(1., wide * wide / 1.2);
  wide = max(wide, 1.1);
  gl_PointSize = wide + 1.;
  // The light falls in from the upper left, so the far side is the blackest.
  float shade = .2 + .8 * smoothstep(.1, .74, .5 - .54 * dot(n, light));
  ink *= mix(1., shade * smoothstep(-.1, .16, front), surface);
  float near = clamp(.5 + (reach - away) * .5, 0., 1.);
  ink *= (.62 + .38 * near) * smoothstep(.12, .4, away / reach) * (1. - smoothstep(1.7, 3., away / reach));
  if (mask > .5) {
    gl_PointSize = px * 1.9;
    if (surface < .5 || front < -.1) gl_Position = vec4(2., 2., 2., 1.);
  } else if (ink < .012) gl_Position = vec4(2., 2., 2., 1.);
}`;

export const print = `#version 300 es
precision highp float;
in float ink; in float wide; uniform float mask; out vec4 o;
void main() {
  float d = length(gl_PointCoord - .5) * (wide + 1.);
  if (mask > .5) { if (length(gl_PointCoord - .5) > .5) discard; o = vec4(0); return; }
  float cover = clamp(wide * .5 + .5 - d, 0., 1.);
  if (cover <= 0.) discard;
  o = vec4(0., 0., 0., min(ink, 1.) * cover);
}`;

// Loose dots in the room around the scene. They drift, and hurry when the scene changes.
export const dust = `${COMMON}
uniform float aspect, travel, size;
uniform vec2 sway;
out float ink; out float wide;
void main() {
  float id = float(gl_VertexID);
  float z = fract(rand(id + 173.) - travel);
  vec2 at = ((vec2(rand(id), rand(id + 71.)) * 2. - 1.) * 1.3 + sway * .25) / (z * 1.6 + .3);
  gl_Position = vec4(at.x / max(aspect, 1.) * 1.2, at.y * min(aspect, 1.) * 1.2, 0., 1.);
  wide = size * mix(1., .45, z);
  gl_PointSize = wide + 1.;
  ink = smoothstep(1., .6, z) * smoothstep(0., .15, z) * (.08 + .34 * rand(id + 7.));
}`;

export const full = `#version 300 es
out vec2 uv;
void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
/** Ink on a wall. `sheet` holds how much of the wall is still bare. */
export const finish = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D sheet; uniform float seed, side, low, line; out vec4 o;
void main() {
  float ink = 1. - texture(sheet, uv).r;
  // Next to nothing where the text is.
  float read = side > 0. ? smoothstep(.34, .58, uv.x) : 1. - smoothstep(.36, .56, uv.x);
  ink *= mix(1., .05 + .95 * read, abs(side));
  ink *= mix(1., .06 + .94 * smoothstep(line - .07, line + .1, uv.y), low);
  vec2 from = (uv - vec2(.55, .62)) / vec2(.6, .95);
  vec3 wall = mix(vec3(226., 223., 224.), vec3(239., 237., 237.), exp(-dot(from, from))) / 255.;
  float noise = fract(sin(dot(uv + seed, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  o = vec4(mix(wall, vec3(12., 13., 17.) / 255., ink) + noise / 255., 1.);
}`;
