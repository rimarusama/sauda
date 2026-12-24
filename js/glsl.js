// Light, air and surfaces shared by everything in the city.
import { Vector2, Vector3, Matrix4 } from '../vendor/three.js';

// One set of values drives the whole city, so sky, glass, sea and streets always agree on the weather.
export const U = {
  uTime: { value: 0 }, uFlow: { value: 0 }, uNight: { value: 1 }, uWet: { value: 0 }, uWave: { value: .5 }, uHaze: { value: 1 }, uCloud: { value: .3 }, uFlash: { value: new Vector3() }, uGlow: { value: 1 },
  uSunDir: { value: new Vector3(.3, .2, 1).normalize() }, uSunCol: { value: new Vector3() }, uSun: { value: 1 }, uMoon: { value: 0 },
  uZen: { value: new Vector3() }, uHor: { value: new Vector3() }, uHorSun: { value: new Vector3() }, uAmb: { value: new Vector3() }, uSea: { value: new Vector3() },
  uShade: { value: null }, uShadeM: { value: new Matrix4() }, uShadeOn: { value: 0 }, uShadePass: { value: 0 },
  uMirror: { value: 0 }, uRes: { value: new Vector2(1, 1) }, uRich: { value: 1 },
};

export const COMMON = /* glsl */`
precision highp float;
uniform float uTime, uFlow, uNight, uWet, uWave, uHaze, uCloud, uGlow, uSun, uMoon, uMirror, uRich;
uniform vec3 uSunDir, uSunCol, uZen, uHor, uHorSun, uAmb, uSea, uFlash;
uniform vec2 uRes; uniform sampler2D uShade; uniform mat4 uShadeM; uniform float uShadeOn, uShadePass;
const vec3 LAMP = vec3(1., .62, .27);
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }

// the sky without clouds: also what glass, metal and water see
vec3 skyAt(vec3 d){
  float y = max(d.y, 0.), az = max(0., .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4)));
  vec3 c = mix(mix(uHor, uHorSun, pow(az, 2.2)), uZen, 1. - exp(-y * 3.6));
  float s = max(dot(d, uSunDir), 0.);
  c += uSunCol * uSun * (.05 * pow(s, 6.) + .22 * pow(s, 48.));
  // the city’s own glow hangs over the land side
  c += vec3(.105, .058, .052) * uNight * uGlow * exp(-y * 8.) * (.35 + .65 * (1. - smoothstep(-.6, .3, d.z)));
  return c + uFlash * (.25 + .5 * exp(-y * 2.));
}
vec3 air(vec3 c, vec3 w){                                             // distance and haze
  vec3 v = w - cameraPosition; float d = length(v); v /= d;
  float hgt = clamp(exp(-max(w.y, 0.) / 170.), .18, 1.);
  float f = 1. - exp(-d * uHaze * hgt * .00031);
  return mix(c, skyAt(normalize(vec3(v.x, .035, v.z))), f);
}
// how much sun reaches a point: long evening shadows, drawn once per season
float sunOn(vec3 n, vec3 w){
  float d = dot(n, uSunDir); if (d <= 0. || uSun < .01) return 0.;
  if (uShadeOn < .5) return d;
  vec4 q = uShadeM * vec4(w + n * 1.6, 1.); vec3 s = q.xyz * .5 + .5; if (s.x < .002 || s.x > .998 || s.y < .002 || s.y > .998) return d;
  float o = 1. / 2048., a = h21(w.xz * 9. + w.y) * 6.283, l = 0.; vec2 e = vec2(cos(a), sin(a)) * o * 1.1;
  for (int i = 0; i < 4; i++) { l += step(s.z - .0009, texture2D(uShade, s.xy + e).r); e = vec2(-e.y, e.x) * (i == 1 ? 1.9 : 1.); }
  return d * l * .25;
}
// daylight, sky light and the orange of the street, on a wall facing n
vec3 lightOn(vec3 n, vec3 w){
  vec3 l = uSunCol * uSun * sunOn(n, w) + (uAmb * (.62 + .38 * n.y) + skyAt(normalize(n + vec3(0., .25, 0.))) * .28) * mix(.62, 1., smoothstep(0., 30., w.y));
  l += LAMP * uNight * uGlow * (.62 * exp(-max(w.y - 5., 0.) / 11.) + .05 * exp(-w.y / 90.)) * (.55 + .45 * n.z * -sign(w.z + 9999.));
  return l + uFlash;
}
// what shiny things reflect: sky above, the lights around the bay at the horizon, water below
vec3 envAt(vec3 r){
  vec3 s = skyAt(vec3(r.x, abs(r.y), r.z));
  float b = r.y - .04, a = atan(r.x, r.z);
  s += LAMP * uNight * uGlow * .75 * exp(-b * b * 190.) * (.25 + .75 * vn(vec2(a * 26., 2.)) * vn(vec2(a * 7., 5.)) * 2.);
  return r.y < 0. ? mix(s * .55, uSea * 1.5, .35) : s;
}
`;

// ---- facades: walls with rooms behind the glass -------------------------------------------------
// vM = kind, cell width, cell height, extra.  Kinds: 0 glass wall · 1 plain wall · 2 metal · 3 light · 4 windows in a wall · 5 screen · 6 lit ribs
export const FACADE = /* glsl */`
uniform float uLit, uWarm, uSeed;
float bar(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }

vec3 roomLight(float k){ return k < uWarm ? mix(vec3(1., .46, .14), vec3(1., .66, .33), h11(k * 91.)) : mix(vec3(.62, .84, 1.), vec3(1., .88, .66), h11(k * 57.)); }

// what you see through one window. f: 0..1 across it, s: its size in metres
vec3 room(vec2 f, vec2 cell, vec2 s, vec3 V, vec3 N, float on, float px){
  float k = h21(cell + uSeed * 17.), k2 = h21(cell * 1.7 + 3.1);
  vec3 lamp = roomLight(k2);
  vec3 flat_ = lamp * (.16 + .75 * k * k);
  if (uMirror > .5 || uRich < .5 || px > .45) return flat_ * on;
  vec3 T = normalize(vec3(N.z, 0., -N.x)), B = cross(N, T);
  vec3 d = vec3(dot(V, T), dot(V, B), dot(V, -N)); d.z = max(d.z, .02);
  vec3 box = vec3(s, 4.5 + 3. * k), p = vec3(f * s, 0.);
  d.xy += 1e-4;
  vec3 e = max((box - p) / d, -p / d); e.z = box.z / d.z;
  float t = min(min(e.x, e.y), e.z); vec3 q = (p + d * t) / box;
  vec3 wall = mix(vec3(.86, .80, .70), mix(vec3(.55, .72, .74), vec3(.85, .56, .44), h11(k * 13.)), .55 * h11(k * 7.));
  vec3 c = wall * .62;                                                // side walls
  if (e.z <= e.x && e.z <= e.y) {                                     // back wall: shelves, a picture or a door
    c = wall * .85; float r = h11(k * 31.);
    if (r < .4) { vec2 g = q.xy * vec2(5., 5.); c = mix(c, vec3(h21(floor(g * vec2(3., 1.)) + cell), .3, .22) * .5, bar(q.x, .12, .88, .01) * bar(q.y, .1, .8, .01) * step(.18, fract(g.y))); }
    else if (r < .7) c = mix(c, vec3(.2, .35, .42) + .4 * h21(cell + 9.), bar(q.x, .3, .7, .01) * bar(q.y, .45, .78, .01));
    else c = mix(c, vec3(.28, .17, .1), bar(q.x, .6, .84, .01) * bar(q.y, -.1, .72, .01));
  } else if (e.y <= e.x) c = d.y > 0. ? vec3(1.) * (.75 + 2.2 * bar(q.x, .25, .75, .04) * bar(fract(q.z * 2.), .25, .75, .06)) : vec3(.34, .24, .17);
  // desks, plants and people stand halfway in
  float tm = box.z * (.3 + .2 * k) / d.z; vec2 m = p.xy + d.xy * tm;
  if (tm < t) {
    float who = h11(k * 71.), cx = s.x * (.3 + .4 * h11(k * 23.)), solid = 0.;
    if (who < .55) solid = step(m.y, 1.05) * step(abs(m.x - cx), .95);
    if (who < .32) solid = max(solid, step(length((m - vec2(cx, 1.55)) * vec2(1., .8)), .24) + step(length((m - vec2(cx, 1.12)) * vec2(.9, 1.)), .36));
    if (who > .8) solid = step(length((m - vec2(cx, 1.3)) * vec2(1., .75) + .1 * sin(m.yx * 21.)), .5) + step(abs(m.x - cx), .05) * step(m.y, 1.2);
    c = mix(c, mix(vec3(.10, .09, .10), vec3(.10, .2, .1), step(.8, who)), min(solid, 1.));
  }
  c *= lamp * (1.15 - .5 * q.z) * (.45 + 1.1 * k * k);
  float blind = step(.62, k2) * step(1. - .75 * h11(k * 3.), f.y);    // half-drawn blinds
  c = mix(c, lamp * .5 * (.8 + .2 * sin(f.y * s.y * 40.)), blind);
  return mix(c, flat_, smoothstep(.2, .45, px)) * on;
}
`;
