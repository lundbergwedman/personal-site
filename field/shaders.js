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
layout(location=2) in vec4 inTint;    // r g b, brightness
layout(location=3) in vec4 inFacing;
layout(location=4) in vec3 spot;
layout(location=5) in vec3 meta;      // group, param, size
layout(location=6) in vec4 facing;    // normal, solid
layout(location=7) in vec4 tint;
out vec4 outPlace; out vec4 outSpeed; out vec4 outTint; out vec4 outFacing;

uniform int scene;
uniform float t, dt, age, progress, energy, still, wind;
uniform vec3 camRight, camUp, camAhead, camAt;
uniform vec3 ray;          // the pointer, as a direction from the camera
uniform float touch;       // how much the pointer matters
uniform vec4 shocks[3];    // direction from the camera, age
uniform vec4 bones[${bones}];
uniform float reach;       // the scene's distance to the camera

vec3 curl(vec3 p) {
  return vec3(
    sin(p.y * 1.7 + t * .6) + cos(p.z * 2.3 - t * .4),
    sin(p.z * 1.9 + t * .5) + cos(p.x * 2.1 + t * .7),
    sin(p.x * 1.6 - t * .6) + cos(p.y * 2.4 + t * .3)) * .5;
}
float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// Set by dots that run in a loop: they jump back to the start instead of springing there.
float loops = 0.;
void belong(inout vec3 p, inout vec3 n, inout vec4 c, inout float size, inout float solid) {
  float g = meta.x, h = meta.y;
  float r = rand(float(gl_VertexID));
  if (g == 99.) { p.xz *= turn(t * .02); c.a *= .7 + .5 * sin(t * (.6 + r) + r * 80.); return; }
  if (scene == FACE) {
    if (g < .5) {
      p *= 1. + .006 * sin(t * 1.3);
      // A light sweeps over the face now and then.
      float sweep = p.y * .8 + p.x * .5 - mod(t * .55, 5.) + 2.2;
      c.a *= 1. + 1.1 * exp(-sweep * sweep * 40.);
      // On the way out it comes apart from the edge.
      float loose = ease((progress - .5) * 2.6 - r * .5 - (1. - smoothstep(.2, 1.3, length(p.xy))) * .5);
      p += (curl(p * 1.5 + r) + vec3(0, .7, .4)) * loose * 1.1;
      solid *= step(loose, .02);
    } else {
      p.xz *= turn(t * (g < 1.5 ? .25 : -.16));
      p.xy *= turn(.42); p.y -= .42; p.z -= .3;
      c.a *= (.6 + .4 * sin(t * 2. + r * 60.)) * (p.z > -.3 ? smoothstep(.45, 1., abs(p.x)) : 1.);
    }
  } else if (scene == GALAXY) {
    float d = length(p.xz);
    p.xz *= turn(t * .07);
    p.y += .02 * sin(d * 9. - t * 1.2);
    c.a *= .7 + .6 * sin(t * (1. + 3. * r) + r * 90.) * step(.7, r);
  } else if (scene == EARTH) {
    if (g == 1.) { loops = 1.; float beat = fract(t * .5 + h); vec3 o = normalize(p); vec3 e = normalize(cross(o, vec3(0, 1, 0))); vec3 f = cross(o, e);
      float a = r * 6.2832; p = o * (1.012 + beat * .02) + (e * cos(a) + f * sin(a)) * beat * .26; c.a *= (1. - beat) * 1.6; }
    if (g == 2.) { c.a *= 1. + .4 * sin(t * 4.); }
    if (g == 3.) { p.xz *= turn(t * .22); }
    if (g == 4.) { float a = t * .8 + h; p = vec3(p.xy, p.z); p.xz *= turn(t * .8); p.xy *= turn(.5); }
  } else if (scene == ORBITS) {
    if (g > 0. && g < 20.) {
      // Planet g circles the sun; its own shape is stored around zero.
      float away = .55 + g * .33 + (g > 4.5 ? .35 : 0.);
      float a = t * .5 / sqrt(away * away * away) + g * 2.1;
      p += vec3(cos(a), 0, sin(a)) * away;
    } else if (g == 0.) {
      p *= 1. + .035 * sin(t * 2. + p.y * 9. + p.x * 7.);
      c.a *= .85 + .3 * sin(t * 3. + r * 40.);
    } else if (g == 21.) { p.xz *= turn(t * .1); }
  } else if (scene == CANDLES) {
    if (g < 90.) {
      float up = ease(age * 1.1 - g * .035);
      p.y = mix(-.75, p.y, up);
      if (g > 26.5) p.y += .07 * sin(t * 2.7) + .04 * sin(t * 6.1);
    } else if (g == 90.) {
      float run = exp(-pow((h - fract(t * .22)) * 14., 2.));
      c.a *= .7 + 1.3 * run; size *= 1. + .8 * run;
      c.a *= step(h, age * .5);
    }
  } else if (scene == CITY) {
    if (g < 90.) {
      float up = ease(age * .9 - g * .012);
      p.y = mix(-.6, p.y, up);
      if (h > .5) c.a *= step(.35, fract(r * 7. + floor(t * .4 + r * 9.) * .37));
    } else if (g == 90.) { loops = 1.; p.x = mod(p.x + 1.7 + t * h, 3.4) - 1.7; c.a *= step(1., age); }
    else if (g == 91.) { loops = 1.; p.z = mod(p.z + 1.7 + t * h, 3.4) - 1.7; c.a *= step(1., age); }
  } else if (scene == LAPTOP || scene == CHART) {
    if (g == 1.) {
      // The lines are typed, dot by dot, up from the keyboard.
      float typed = ease((mod(age, 14.) * .16 - h) * 14.);
      p = mix(vec3(p.x * .8, -.55, .45), p, typed);
      c.a *= typed;
    } else if (g == 2.) { c.a *= step(.5, fract(t * 1.4)) * 1.4; }
    else if (g >= 10.) {
      float up = ease(age * .8 - (g - 10.) * .07);
      p.y = mix(-.35, p.y, up);
      p.z += .02 * sin(t * 1.5 + g);
      c.a *= .75 + .25 * sin(t * 3. + p.y * 30.);
    }
  } else if (scene == BULB) {
    // It flickers, catches, and never quite stays on.
    float lit = step(.35, fract(sin(floor(t * 9.)) * 43.7)) * ease(age * .7) ;
    lit = mix(lit, .5 + .5 * sin(t * 1.4), ease(age * .3));
    if (g == 1.) { c.a *= .3 + 3. * lit; size *= 1. + lit * .4; }
    if (g == 2.) { loops = 1.; float beat = fract(h + t * .22); p *= .72 + beat * .75; c.a *= lit * (1. - beat) * 1.5; }
    if (g == 0.) c.a *= .7 + .5 * lit;
  } else if (scene == PHONE) {
    if (g >= 1. && g < 20.) {
      float typed = ease((age * .42 - (g - 1.) * .13 - h * .2) * 6.);
      p.z += (1. - typed) * .9; p.x += (1. - typed) * .5 * (r - .5); c.a *= typed;
    }
  } else if (scene == CLOCK) {
    if (g == 1.) c.a *= .25 + step(.5, fract(t));
    if (g == 2.) { float on = exp(-pow(fract(h - fract(t / 6.) ) * 7., 2.)); c.a *= .35 + 2.5 * on; p.xy *= 1. + .03 * on; }
    if (g == 3.) p.xy *= turn(-t * .15);
  } else if (scene == MARK) {
    if (g < .5) { float sweep = p.x + p.y * .4 - mod(t * 1.1, 4.5) + 2.; c.a *= 1. + 1.6 * exp(-sweep * sweep * 22.); p.z *= 1. + .4 * energy; }
    else { p.xz *= turn(t * (.3 + .2 * h)); p.y += .06 * sin(t + h * 40.); }
  } else if (scene == ROCKET) {
    float lift = ease(age * .4);
    vec3 shake = vec3(sin(t * 47.), cos(t * 53.), sin(t * 41.)) * .006;
    if (g < .5) p += shake;
    else if (g == 1.) {
      loops = 1.; float go = fract(h + t * 1.5);
      float wide = .05 + .16 * go;
      p = vec3(p.x * wide * 3., -.95 - go * 1.15, p.z * wide * 3.) + curl(p * 4. + t * 5.) * go * .07 + shake;
      c.rgb = mix(vec3(1., .95, .8), vec3(1., .32, .06), go); c.a *= (1. - go) * (1.2 + go) * lift; size *= 1. + go;
    } else {
      loops = 1.; float go = fract(h + t * .28);
      float a = r * 6.2832;
      p = vec3(cos(a), 0, sin(a)) * (.1 + go * 1.7) + vec3(0, -1.75 + .35 * go * go + .12 * sin(r * 50. + go * 6.), 0) + curl(p * 3. + go * 3.) * .16 * go;
      c.a *= (1. - go) * go * 3.; size *= 1. + 1.2 * go;
    }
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
    c.a *= mix(1., .8 + .5 * sin(t * 2. + p.x * 5.), step(4., g) * step(g, 5.));
  } else if (scene == LOCK) {
    if (g == 1.) p.y += .3 * (1. - ease((age - 1.1) * 5.));
    if (g == 2.) { float wave = p.y * 1.2 - mod(t * .9, 4.) + 2.; c.a *= .3 + 2.2 * exp(-wave * wave * 9.); p *= 1. + .4 * (1. - ease(age - .6)); }
    if (g >= 3.) { p.xz *= turn(t * (g - 4.) * .3 + g); }
  } else if (scene == NETWORK) {
    if (g == 0.) { c.a *= .8 + .5 * sin(t * 2. + h * 30.); }
    else { float run = fract(h - t * .35 + g * .37); c.a *= .35 + 3. * exp(-pow((run - .5) * 9., 2.)); }
  } else if (scene == ORB) {
    vec3 o = normalize(p);
    float wave = sin(o.x * 5. + t * 1.3) * sin(o.y * 6. - t * 1.7) * sin(o.z * 5. + t);
    float quick = sin(o.x * 13. + t * 7.) * sin(o.y * 15. - t * 8.) * sin(o.z * 12. + t * 6.);
    if (g < .5) { p *= 1. + wave * (.1 + .16 * energy) + quick * .22 * energy; c.a *= .8 + wave * .7 + energy * .7;
      c.rgb = mix(c.rgb, mix(vec3(.5, .75, 1.), vec3(.85, .55, 1.), .5 + .5 * o.y), .25 + .5 * energy); }
    else { p.xz *= turn(t * (.3 + energy) * (g < 1.5 ? 1. : -1.)); p.yz *= turn(g * 1.1); }
  } else if (scene == HOLE) {
    if (g == 1.) {
      float d = length(p.xz);
      p.xz *= turn(-t * .9 / (d * sqrt(d)));
      p.y += .012 * sin(t * 2. + r * 70.);
      // The side that comes towards you is brighter.
      vec3 going = normalize(cross(vec3(0, 1, 0), p));
      c.a *= 1. + .75 * dot(going, camRight);
    } else if (g == 2.) {
      // Light bent around the hole: always seen from the front.
      float a = p.x + t * .25; float d = p.y;
      p = (camRight * cos(a) + camUp * sin(a)) * d;
      c.a *= 1. - .55 * cos(a);
    } else if (g == 3.) {
      loops = 1.; float go = fract(h + t * .08);
      float d = mix(3.2, .55, pow(go, .6)); float a = r * 6.2832 * 3. + 2.6 / d + t * .1;
      p = vec3(cos(a) * d, p.y * d * .22, sin(a) * d); c.a *= go * 1.2;
    }
  }
}

void main() {
  float id = float(gl_VertexID);
  float r = rand(id + .5);
  vec3 p = spot, n = facing.xyz * 2. - 1.;
  if (dot(n, n) < .3) n = vec3(0);
  vec4 c = vec4(tint.rgb, tint.a * 4.);
  float size = meta.z, solid = facing.a;
  belong(p, n, c, size, solid);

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
  outTint = mix(inTint, c, blend);
  // Dots glow while they travel.
  if (still > .5) { at = p; v = vec3(0); outTint = c; blend = 1.; }
  outPlace = vec4(at, mix(inPlace.w, size, blend));
  outSpeed = vec4(v, mix(inSpeed.w, solid * step(.75, grip) , still > .5 ? 1. : 1. - exp(-dt * 5.)));
  outFacing = vec4(mix(inFacing.xyz, n, blend), 0.);
}`;

export const nothing = `#version 300 es
precision highp float; out vec4 o; void main() { o = vec4(0); }`;

export const dot = `${COMMON}
layout(location=0) in vec4 inPlace;
layout(location=1) in vec4 inSpeed;
layout(location=2) in vec4 inTint;
layout(location=3) in vec4 inFacing;
uniform mat4 view, lens;
uniform vec3 camAt, light;
uniform float scale, reach, mask, gain;
out vec4 tint;
void main() {
  vec4 at = view * vec4(inPlace.xyz, 1.);
  float away = -at.z;
  vec3 n = inFacing.xyz;
  float surface = step(.3, dot(n, n)) * smoothstep(.5, .95, inSpeed.w);
  vec3 look = normalize(camAt - inPlace.xyz);
  float front = dot(normalize(n + 1e-5), look);
  if (mask > .5) at.z -= .035 * reach / 4.;
  gl_Position = lens * at;
  // Out of focus is larger and fainter.
  float blur = clamp(abs(away - reach) / reach - .3, 0., 1.6) * 1.5;
  float px = inPlace.w * scale / away;
  float big = px * (1. + blur);
  gl_PointSize = max(big, 1.);
  float glow = inTint.a / ((1. + blur) * (1. + blur * .6)) * min(1., big * big);
  glow *= gain;
  float speed = length(inSpeed.xyz) / reach;
  glow *= 1. + min(speed * .5, .8);
  float shade = .32 + .85 * max(0., dot(n, light)) + .32 * pow(1. - max(front, 0.), 3.);
  glow *= mix(1., shade * smoothstep(-.12, .18, front), surface);
  glow *= smoothstep(.12, .5, away / reach * 2.) * (1. - smoothstep(2.4, 5., away / reach));
  tint = vec4(inTint.rgb * glow, 1.);
  if (mask > .5) {
    gl_PointSize = max(px * 3.4, 3.);
    if (surface < .5 || front < -.1) gl_Position = vec4(2., 2., 2., 1.);
  } else if (glow < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;

export const spark = `#version 300 es
precision highp float;
in vec4 tint; uniform float mask; out vec4 o;
void main() {
  float d = length(gl_PointCoord - .5);
  if (d > .5) discard;
  o = mask > .5 ? vec4(0) : vec4(tint.rgb * smoothstep(.5, .28, d), 1.);
}`;

// Far stars: short lines that stretch when you travel.
export const star = `${COMMON}
uniform float aspect, travel, stretch, tilt;
uniform vec2 sway;
out float fade;
void main() {
  float id = float(gl_VertexID / 2), end = float(gl_VertexID % 2);
  vec3 p = vec3(rand(id) * 2. - 1., rand(id + 71.) * 2. - 1., rand(id + 173.));
  float z = fract(p.z - travel) + end * (.0012 + stretch);
  vec2 at = (p.xy * 1.3 + sway * .25) / (z * 1.6 + .08);
  gl_Position = vec4(at.x / max(aspect, 1.) * 1.2, at.y * min(aspect, 1.) * 1.2, 0., 1.);
  fade = smoothstep(1., .5, fract(p.z - travel)) * smoothstep(0., .08, fract(p.z - travel)) * (.25 + .75 * rand(id + 7.)) * (1. - end * .7);
}`;
export const starlight = `#version 300 es
precision highp float; in float fade; uniform float stretch; out vec4 o;
void main() { o = vec4(vec3(.85, .9, 1.) * fade * (.55 + stretch * 6.), 1.); }`;

export const full = `#version 300 es
out vec2 uv;
void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
export const soften = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D from; uniform vec2 step1; out vec4 o;
void main() {
  vec3 c = texture(from, uv).rgb * .2270270;
  c += (texture(from, uv + step1 * 1.3846).rgb + texture(from, uv - step1 * 1.3846).rgb) * .3162162;
  c += (texture(from, uv + step1 * 3.2308).rgb + texture(from, uv - step1 * 3.2308).rgb) * .0702703;
  o = vec4(c, 1.);
}`;
export const finish = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D sharp, near, wide; uniform float seed, split, side, low; out vec4 o;
void main() {
  vec2 away = uv - .5;
  vec3 c = texture(sharp, uv).rgb;
  if (split > .0005) { c.r = texture(sharp, uv + away * split).r; c.b = texture(sharp, uv - away * split).b; }
  c += texture(near, uv).rgb * .42 + texture(wide, uv).rgb * .5;
  c *= 1. - dot(away, away) * .7;
  // Quieter where the text is.
  float read = side > 0. ? smoothstep(.3, .5, uv.x) : 1. - smoothstep(.5, .7, uv.x);
  c *= mix(1., .1 + .9 * read, abs(side));
  c *= mix(1., .14 + .86 * smoothstep(.2, .52, uv.y), low);
  c = 1. - exp(-c * 1.25);
  float grain = fract(sin(dot(uv + seed, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  o = vec4(c + vec3(.0196) + grain / 200., 1.);
}`;
