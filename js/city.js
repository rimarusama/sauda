// Builds the city around the bay: ground, sea, sky, traffic, trees, weather. Returns meshes; world.js moves the camera and draws.
import * as T from '../vendor/three.js';
import { U, COMMON, FACADE } from './glsl.js';
import { Geo, deco, wall, metal, light, glass, punched, rect } from './towers.js';

export const R0 = 520, RT = 652, SPAN = 1.95;                         // sea wall, tower line, how far the land bends round (radians either side)
export const polar = (a, r, y = 0) => new T.Vector3(r * Math.sin(a), y, -r * Math.cos(a));
let seed = 11; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, span = (a, b) => a + (b - a) * rand();
const GY = 3.2;                                                       // street level above the water

const mat = (vertexShader, fragmentShader, uniforms = {}, o = {}) => new T.ShaderMaterial({ vertexShader: COMMON + vertexShader, fragmentShader: COMMON + fragmentShader, uniforms: { ...U, ...uniforms }, ...o });
const glow = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };

// ---------- buildings, cars, trees, lamps: one material ----------
const VERT = /* glsl */`
attribute vec2 aUv; attribute vec3 aCol; attribute vec4 aMat;
varying vec3 vW, vN, vC; varying vec2 vUv; varying vec4 vM; varying float vY, vK;
uniform float uGrow, uLift;
#ifdef TINT
attribute vec4 aTint;
#endif
#ifdef DRIVE
attribute vec4 aCar;                                                  // lane radius, start angle, speed, scale
#endif
void main(){
  vec3 p = position, n = normal; vM = aMat; vC = aCol; vK = 0.;
  p.y *= uGrow; n.y /= uGrow; vY = p.y + uLift; vUv = vec2(aUv.x, aUv.y * uGrow);
  mat4 m = modelMatrix;
  #ifdef TINT
  if (aCol.r > .985 && aCol.g > .985) vC = aTint.rgb;
  vK = aTint.a;
  #endif
  #ifdef DRIVE
  float a = mod(aCar.y + aCar.z * uFlow / aCar.x + ${SPAN.toFixed(3)}, ${(SPAN * 2).toFixed(3)}) - ${SPAN.toFixed(3)}, h = aCar.z > 0. ? 1. : -1.;
  vec3 out_ = vec3(sin(a), 0., -cos(a)), along = vec3(cos(a), 0., sin(a)) * h;
  p *= aCar.w; vec4 w = vec4(out_ * aCar.x + along * p.z + cross(vec3(0., 1., 0.), along) * p.x + vec3(0., p.y + ${GY.toFixed(1)}, 0.), 1.);
  vN = normalize(along * n.z + cross(vec3(0., 1., 0.), along) * n.x + vec3(0., n.y, 0.));
  #else
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(p, 1.);
  #ifdef WIND
  float s = smoothstep(2., 11., p.y); w.xz += s * s * (.35 + uWave * .8) * vec2(sin(uTime * 1.3 + w.x * .05 + p.y * .2), cos(uTime * 1.1 + w.z * .06)) * (1. + .6 * sin(uTime * 3.1 + position.x * 2.));
  #endif
  vN = normalize(mat3(m) * n);
  #endif
  vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = FACADE + /* glsl */`
varying vec3 vW, vN, vC; varying vec2 vUv; varying vec4 vM; varying float vY, vK;
uniform vec4 uOwn; uniform float uH, uDark, uPick, uBandOn, uLevel; uniform vec3 uEdge; uniform sampler2D uBand;
void main(){
  if (uShadePass > .5) { gl_FragColor = vec4(1.); return; }
  if (uMirror > .5 && vW.y < .05) discard;
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN) * (gl_FrontFacing ? 1. : -1.), L = lightOn(N, vW), c = vec3(0.), e = vec3(0.), R = reflect(V, N);
  float kind = floor(vM.x + .5), fres = pow(1. - clamp(-dot(V, N), 0., 1.), 5.), win = 0., k = 0.;
  if (kind == 0. || kind == 4.) {
    vec2 g = vM.yz, q = vUv / g, cell = floor(q), f = fract(q), w = fwidth(q); float px = max(w.x, w.y), far = smoothstep(.45, 1.05, px);
    vec2 lo = kind == 0. ? vec2(.035, .17) : vec2(.5 - vM.w * .5, .24), hi = kind == 0. ? vec2(.965, .985) : vec2(.5 + vM.w * .5, .84);
    w = max(w * .75, .004);
    win = mix(bar(f.x, lo.x, hi.x, w.x) * bar(f.y, lo.y, hi.y, w.y), (hi.x - lo.x) * (hi.y - lo.y), far);
    cell += floor(vK * 97.);
    k = mix(h21(cell + uSeed * 31.7), h11(cell.y * 1.31 + uSeed * 9. + vK), .38);
    float on = mix(step(k, uLit), uLit, far);
    vec2 in_ = clamp((f - lo) / (hi - lo), 0., 1.);
    e = room(in_, cell, (hi - lo) * g, V, N, on, px);
    // each pane sits at a slightly different angle, so reflections break up the way they do on real towers
    vec3 r = envAt(reflect(V, normalize(N + (vec3(h22(cell + 5.), h11(cell.x + cell.y * 7.)) - .5) * (kind == 0. ? .05 : .03))));
    float F = mix(kind == 0. ? .20 : .08, 1., fres);
    vec3 tint = kind == 0. ? mix(vec3(1.), vC, .5) : vec3(1.);
    e *= tint * (1. - F) * win * mix(.35, 1.5, uNight);
    c = vC * (kind == 0. ? .34 : .66) * L * (1. - .35 * bar(f.y, hi.y - .06, hi.y + .02, .02 + w.y) * (1. - far));
    c = mix(c, r * F * tint + vC * L * .035, win);
  } else if (kind == 1.) {
    c = vC * L * (.86 + .14 * vn(vW.xy * .7 + vW.z)) * .72;
    c += vM.w * (envAt(R) * (.05 + .7 * fres) + uSunCol * uSun * pow(max(dot(R, uSunDir), 0.), 70.) * .7);
  } else if (kind == 2.) {
    c = vC * (envAt(R) * (.85 + .5 * fres) + L * .22) + uSunCol * uSun * pow(max(dot(R, uSunDir), 0.), 40.) * .5;
  } else if (kind == 3.) {
    float b = vM.z, p = 1.;
    if (b == 1.) p = .72 + .28 * vn(vec2(uTime * 2.2, vW.y * .12 + uSeed));
    if (b == 2.) p = .8 + .3 * sin(uTime * .8 + vW.y * .7 + vW.x * .3);
    if (b == 3.) p = smoothstep(.55, .6, fract(uTime * .45 + uSeed)) * 1.6 + .03;
    if (b == 4.) p = .35 + 1.1 * step(.5, fract(uTime * 1.2 + floor(vW.y * .4 + vW.x * .48) * .5));
    e = vC * vM.y * p * mix(.5, 1., uNight);
  } else if (kind == 5.) {
    vec2 q = floor(vUv / 1.3); float w = vn(q * vec2(.16, .3) + vec2(uTime * .7, -uTime * .25)), s = step(.52, fract(q.y * .071 + w * 1.4 + uTime * .06));
    e = mix(vC * .12, mix(vC, vec3(1., .5, .9), w), s) * (.5 + .7 * h21(q + floor(uTime * 3.))) * bar(fract(vUv.x / 1.3), .1, .9, .1) * bar(fract(vUv.y / 1.3), .1, .9, .1) * 1.6;
  }
  if (kind == 1. || kind == 2. || kind == 4.) c += vC * vC * LAMP * uNight * uGlow * (.55 * exp(-max(uH - vY, 0.) / 30.)) * (1. - uOwn.a) * (.35 + .65 * max(0., 1. - N.y)) * (1. - win);
  // colours of ownership: lamps at the foot and the crown, and a tint in every lit window
  float wash = uOwn.a * (1.05 * exp(-vY / 20.) + .75 * exp(-max(uH - vY, 0.) / 13.)) * (1. - .8 * abs(N.y));
  c += uOwn.rgb * wash * (.2 + vC * .6);
  if (kind != 3.) e = mix(e, uOwn.rgb * lum(e) * 1.9, .42 * uOwn.a);
  if (uBandOn > .001) {                                               // a bidding war: the price climbs the building in the leader’s colour
    vec4 b = texture2D(uBand, vec2(clamp(vY / uH, 0., 1.), .5)); float a = b.a * uBandOn;
    e = mix(e * mix(1., .22, uBandOn), b.rgb * (win * (.7 + 1.5 * k) + .10), a);
    c = mix(c * mix(1., .55, uBandOn), c * .4 + b.rgb * .11, a);
    e += uEdge * 3.2 * uBandOn * exp(-abs(vY - uLevel) * .85);
  }
  c += uPick * vec3(1., .95, .85) * (.03 + .5 * fres);
  e *= 1. - uDark; c *= 1. - .55 * uDark;
  gl_FragColor = vec4(air(c + e, vW), 1.);
}`;
export const facade = (o = {}, defines = {}, side = T.FrontSide) => mat(VERT, FRAG, {
  uLit: { value: .5 }, uWarm: { value: .55 }, uSeed: { value: 0 }, uGrow: { value: 1 }, uLift: { value: 0 }, uH: { value: 9999 }, uOwn: { value: new T.Vector4() }, uDark: { value: 0 }, uPick: { value: 0 },
  uBandOn: { value: 0 }, uLevel: { value: 0 }, uEdge: { value: new T.Vector3() }, uBand: { value: null }, ...o }, { defines, side });

const hillAt = (a, r) => 66 * Math.exp(-(((a + 2.08) / .21) ** 2) - ((r - 860) / 300) ** 2);

// ---------- everything behind the front row ----------
function backCity(rich) {
  const box = new T.InstancedBufferGeometry(), b = new T.BoxGeometry(1, 1, 1); b.translate(0, .5, 0); box.index = b.index; for (const k of ['position', 'normal']) box.setAttribute(k, b.attributes[k]);
  const P = [], S = [], C = [], red = [], roofs = [];
  const pal = ['#8f8a86', '#a79a8a', '#7d8794', '#9a8f9b', '#b3a08c', '#6f7c86', '#a88c80', '#8b9a94'].map(c => new T.Color(c));
  const put = (a, r, w, h, d, y = 0) => { const p = polar(a, r); P.push(p.x, y + GY, p.z, rand()); S.push(w, h, d, -a); const c = pal[Math.floor(rand() * 8)], k = span(.8, 1.15); C.push(c.r * k, c.g * k, c.b * k); if (h > 105) red.push(p.x, y + h + GY + 2, p.z); if (h < 95 && r < 1100) roofs.push([a, r, y + h + GY, Math.min(w, d)]); };
  for (const [r, lo, hi] of [[588, 12, 26], [628, 16, 38], [658, 20, 48], [686, 22, 52]]) for (let a = -SPAN; a < SPAN; a += span(21, 27) / r) {
    const near = Math.abs(((a / .1835) % 1 + 1) % 1 - .5) * .1835 * r; if (Math.abs(a) < 1.64 ? near < 46 || (r < 600 && near < 78) : r < 600 && a > -1.8) continue; if (rand() < .16) continue;
    put(a, r + span(-3, 3), span(15, 20), span(lo, hi), span(15, 19), Math.max(0, hillAt(a, r) - 2));
  }
  for (let r = 730, row = 0; r < 2700; r += 30 + row * 1.5, row++) {
    const step = (30 + row * 1.2) / r;
    for (let a = -SPAN - .25; a < SPAN + .25; a += step * span(.8, 1.35)) {
      if (rand() < .16) continue;
      const cluster = Math.pow(.5 + .5 * Math.sin(a * 5.3 + 1.1) * Math.sin(a * 2.1 + r * .0021), 2.2), tall = rand();
      let h = span(14, 34) + row * .5; if (tall > .82 - cluster * .25) h = span(50, 95) + cluster * 70; if (tall > .972 - cluster * .03) h = span(110, 190) + cluster * 60;
      if (row < 3) h = Math.min(h, 62); if (row > 14 && h < 42) continue;
      const hill = hillAt(a, r); if (hill > 12) { if (rand() < .45) continue; h = Math.min(h, span(18, 60)); }
      put(a, r + span(-7, 7), span(15, 25) + row * .3, h, span(15, 24) + row * .2, Math.max(0, hill - 4));
    }
  }
  box.setAttribute('aP', new T.InstancedBufferAttribute(new Float32Array(P), 4)); box.setAttribute('aS', new T.InstancedBufferAttribute(new Float32Array(S), 4)); box.setAttribute('aC', new T.InstancedBufferAttribute(new Float32Array(C), 3));
  box.instanceCount = P.length / 4;
  const m = new T.Mesh(box, mat(/* glsl */`
attribute vec4 aP, aS; attribute vec3 aC; varying vec3 vW, vN, vC; varying vec2 vUv; varying vec3 vK;
void main(){
  float s = sin(aS.w), c = cos(aS.w); vec3 p = position * aS.xyz, n = normal;
  if (position.y > .5 && fract(aP.w * 7.) > .72) p.xz *= .8;          // some taper
  vUv = vec2(abs(n.x) > .5 ? p.z : p.x, p.y); vK = vec3(aP.w, aS.y, n.y);
  p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); vN = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
  vW = p + aP.xyz; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`, /* glsl */`
varying vec3 vW, vN, vC; varying vec2 vUv; varying vec3 vK; uniform float uLit;
void main(){
  if (uShadePass > .5) { gl_FragColor = vec4(1.); return; }
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN), L = lightOn(N, vW), c = vC * .6 * L, e = vec3(0.); float s = vK.x;
  if (vK.z < .5) {
    float st = fract(s * 5.3); bool gl = st > .78; vec2 g = gl ? vec2(3.2, 3.8) : st > .5 && st < .62 ? vec2(2.6, 3.4) : vec2(3. + s * 1.6, 3.3), q = vUv / g + 40., cell = floor(q), f = fract(q), w = fwidth(q); float px = max(w.x, w.y), far = smoothstep(.4, 1., px);
    vec2 lo = vec2(.24, .28), hi = vec2(.76, .82);                      // plain windows, ribbons, tall strips, balconies or all glass
    if (gl) { lo = vec2(.05, .2); hi = vec2(.95, .97); } else if (st > .62) { lo = vec2(.08, .18); hi = vec2(.92, .78); c *= mix(1. - .5 * (1. - smoothstep(.10, .18, abs(f.y - .5) - .32)) , 1., far); c *= 1. + .5 * smoothstep(.86, .9, f.y) * (1. - far); } else if (st > .5) { lo = vec2(.3, .04); hi = vec2(.74, .97); } else if (st > .3) { lo = vec2(.02, .36); hi = vec2(.985, .80); }
    w = max(w * .75, .01);
    float win = mix((smoothstep(lo.x - w.x, lo.x + w.x, f.x) - smoothstep(hi.x - w.x, hi.x + w.x, f.x)) * (smoothstep(lo.y - w.y, lo.y + w.y, f.y) - smoothstep(hi.y - w.y, hi.y + w.y, f.y)), (hi.x - lo.x) * (hi.y - lo.y), far);
    float lit = uLit * (.35 + .9 * h11(s * 33.)), k = h21(cell + s * 211.), on = mix(step(k, lit), lit, far), t = h21(cell * 1.3 + s * 57.);
    vec3 warm = mix(vec3(1., .58, .25), gl ? vec3(.8, .92, 1.) : vec3(1., .8, .55), mix(t, .4, far));
    float F = mix(gl ? .2 : .06, 1., pow(1. - max(-dot(V, N), 0.), 5.));
    c = mix(c, envAt(reflect(V, N)) * F, win); e = warm * on * win * (.10 + .55 * fract(k * 9.) * fract(k * 9.)) * mix(.15, 1., uNight);
    if (h11(s * 91.) > .965) e += mix(vec3(1., .25, .3), vec3(.3, .7, 1.), step(.5, fract(s * 13.))) * (1. - smoothstep(0., 5., abs(vUv.y - vK.y + 5.))) * uNight * .9;
  } else c *= .55;
  gl_FragColor = vec4(air(c + e, vW), 1.);
}`, { uLit: { value: .5 } })); m.frustumCulled = false;
  const k = new Geo(), tank = wall('#1c1d20', .3), hut = wall('#8f867b'); k.box(4.4, 3, 3.6, hut, -3, 0, -2); for (const [x, z] of [[2.4, 2], [4.4, 1.4]]) k.at(x, .9, z).lathe([[.9, 0], [.9, 1.7], [.3, 2.1]], 9, tank).disc(.3, 2.1, tank, 9).up().box(2, .9, 2, hut, x, 0, z);
  return { mesh: m, red, roofs: inst(k.build(), facade(), roofs, (o, [a, r, y, w]) => { o.position.copy(polar(a, r, y)); o.rotation.y = -a + Math.floor(rand() * 4) * 1.57; o.scale.setScalar(w / 17); }) };
}

// ---------- street: promenade, kerbs, lanes, pools of lamplight ----------
export const LAMPS = 66, LAMP_STEP = SPAN * 2 / LAMPS;
function ground() {
  const pos = [], ix = [], rs = [R0, R0 + .01, R0 + 1.3, R0 + 1.31, 545, 590, 625, 660, 700, 750, 800, 860, 920, 990, 1070, 1160, 1300, 1900, 2800, 3600], ys = [-3, GY + .95, GY + .95, GY], N = 260;
  for (let i = 0; i <= N; i++) { const a = -SPAN - .4 + (SPAN * 2 + .8) * i / N; rs.forEach((r, j) => { const p = polar(a, r, ys[j] ?? GY + (r > 560 ? hillAt(a, r) : 0)); pos.push(p.x, p.y, p.z); }); }
  const m = rs.length; for (let i = 0; i < N; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(ix.reverse()); 
  const mesh = new T.Mesh(g, mat(/* glsl */`varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, /* glsl */`
varying vec3 vW;
float on(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
void main(){
  if (uMirror > .5 && vW.y < .05) discard;
  float r = length(vW.xz), a = atan(vW.x, -vW.z), s = a * 545., w = fwidth(r) * .7 + .01, ws = fwidth(s) * .7 + .01;
  vec3 V = vW - cameraPosition; float d = length(V); V /= d;
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (N.y < 0.) N = -N; bool side = N.y < .5; if (side) N = normalize(vec3(-vW.x, 0., -vW.z));
  vec3 c = vec3(.055, .056, .06) * (.8 + .4 * vn(vW.xz * 1.7)); float shine = .25;                       // asphalt
  float walk = step(r, 531.) + on(r, 556.5, 566., w);
  if (r < 531. || (r > 556.5 && r < 566.)) {
    vec2 q = vec2(s, r) / 1.2; float k = h21(floor(q)); vec2 f = fract(q);
    vec3 tile = mix(vec3(.30, .25, .22), vec3(.40, .36, .32), step(.5, fract((floor(q.x) + floor(q.y)) * .5))) * (.85 + .3 * k);
    c = tile * mix(1., .7, (1. - on(f.x, .04, .96, fwidth(q.x)) * on(f.y, .04, .96, fwidth(q.y))) * (1. - smoothstep(30., 120., d))); shine = .35;
  }
  if (r < 521.32) { c = vec3(.42, .39, .35) * (.8 + .3 * vn(vec2(s * .6, vW.y * 2.))); if (side) c *= mix(.35, 1., smoothstep(0., 3.6, vW.y)); }
  float kerb = on(r, 530.7, 531.3, w) + on(r, 556.3, 556.9, w) + on(r, 543., 543.35, w) + on(r, 544.65, 545., w);
  c = mix(c, mix(vec3(.02), vec3(.85, .55, .05), step(.5, fract(s / 3.2))), min(kerb, 1.));               // black and yellow, as everywhere in Mumbai
  if (r > 543.35 && r < 544.65) c = vec3(.05, .11, .04) * (.6 + .8 * vn(vW.xz * 3.));
  float dash = (on(r, 534.9, 535.1, w) + on(r, 539.1, 539.3, w) + on(r, 548.8, 549., w) + on(r, 552.8, 553., w)) * on(fract(s / 9.), 0., .45, ws / 9.);
  c = mix(c, vec3(.62), dash * .8);
  float za = abs(fract(a / .33 + .5) - .5) * .33 * 545.; if (za < 3. && ((r > 531.6 && r < 542.8) || (r > 545.2 && r < 556.))) c = mix(c, vec3(.6), on(fract(r / 1.3), .1, .6, w));
  if (r > 566.) c = mix(vec3(.10, .095, .09), vec3(.05, .055, .06), step(612., r)) * (.8 + .4 * vn(vW.xz * .3));
  float ta = (floor(a / .1835) + .5) * .1835, td = abs(ta) < 1.6 ? length(vW.xz - vec2(sin(ta), -cos(ta)) * ${RT}.) : 999.;  // each tower stands on a paved circle
  if (r > 566. && td < 44.) { float an = atan(vW.x - sin(ta) * ${RT}., vW.z + cos(ta) * ${RT}.); vec3 pv = mix(vec3(.34, .30, .26), vec3(.22, .21, .21), step(.5, fract(td / 5.))) * (.88 + .12 * step(.5, fract(an * 7.64))); c = mix(pv, c, smoothstep(43., 44., td)); }
  float lane = on(r, 600., 612., w) + on(r, 698., 710., w); if (r > 566. && td > 44.) c = mix(c * vec3(.75, .95, .62), vec3(.05), min(lane, 1.));
  if (vW.y > 5.5 && r > 566.) c = mix(vec3(.05, .10, .035), vec3(.10, .15, .05), vn(vW.xz * .09)) * (.6 + .7 * vn(vW.xz * .5));
  vec3 l = lightOn(N, vW) * (r > 566. ? .8 : .62), col = c * l;
  col += c * LAMP * 1.6 * uNight * uGlow * (1. - smoothstep(18., 46., td));
  // each lamp throws a pool, and a streak towards you when the road is wet
  vec3 R = reflect(V, N); float st = ${LAMP_STEP.toFixed(6)}, la = (floor(a / st) + .5) * st, pool = 0., spec = 0.;
  for (int i = -1; i <= 1; i++) { float x = la + float(i) * st; for (int j = 0; j < 4; j++) { vec3 P = vec3(sin(x), 0., -cos(x)) * (j == 0 ? 533. : j == 1 ? 551. : j == 2 ? 606. : 704.) + vec3(0., 12.4, 0.), D = P - vW; float dd = dot(D, D); D /= sqrt(dd); pool += 90. * max(dot(N, D), 0.) / (dd + 20.); spec += pow(max(dot(R, D), 0.), mix(40., 320., uWet)) * 900. / (dd + 900.); } }
  col += c * LAMP * pool * 1.15 * uNight * uGlow;
  col += LAMP * spec * uNight * uGlow * mix(.035, 1.1, uWet) * (side ? 0. : 1.);
  if (!side) { float F = pow(1. - max(-dot(V, N), 0.), 5.); col = mix(col, envAt(R), F * mix(.1, .75, uWet)); col *= 1. - .25 * uWet; }
  gl_FragColor = vec4(air(col, vW), 1.);
}`)); mesh.frustumCulled = false; return mesh;
}

// ---------- the bay ----------
function waveMap(renderer) {                                          // one tileable patch of ripples, drawn once
  const t = new T.WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false });
  t.texture.anisotropy = 8;
  const s = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.RawShaderMaterial({ vertexShader: 'attribute vec3 position; varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: /* glsl */`
precision highp float; varying vec2 v;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p, float m){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(mod(i, m)), h(mod(i + vec2(1,0), m)), f.x), mix(h(mod(i + vec2(0,1), m)), h(mod(i + 1., m)), f.x), f.y); }
float H(vec2 p){ float a = 0., w = .5, m = 6.; for (int i = 0; i < 6; i++) { float x = n(p * m + float(i) * 7., m); a += w * (1. - abs(x * 2. - 1.)); m *= 2.; w *= .52; } return a; }
void main(){ float e = 1. / 512.; float c = H(v); vec2 g = vec2(H(v + vec2(e, 0.)) - c, H(v + vec2(0., e)) - c) / e; gl_FragColor = vec4(g * .045 + .5, c, 1.); }` }));
  s.add(q); renderer.setRenderTarget(t); renderer.render(s, new T.Camera()); renderer.setRenderTarget(null); return t.texture;
}
function sea(renderer, refl) {
  const g = new T.PlaneGeometry(18000, 18000); g.rotateX(-Math.PI / 2);
  const m = new T.Mesh(g, mat('varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }', /* glsl */`
varying vec3 vW; uniform sampler2D uRefl, uRip;
vec2 rip(vec2 p){ return texture2D(uRip, p).xy - .5; }
void main(){
  vec2 p = vW.xz; float d = length(vW - cameraPosition); vec3 V = (vW - cameraPosition) / d;
  float amp = mix(.5, 1.7, uWave), t = uTime;
  vec2 g = rip(p / 96. + t * vec2(.006, .004)) * 1.1 + rip(p.yx / 41. - t * vec2(.012, -.007)) * .8 + rip(p / 15. + t * vec2(-.02, .025)) * .55 + rip(p.yx / 5.1 + t * vec2(.05, .03)) * .3;
  g *= amp;
  if (uWet > .01) { vec2 q = p * .55, i = floor(q); vec2 o = h22(i) * .6 + .2; float a = fract(uTime * 1.6 + h21(i)), l = length(fract(q) - o), w = (1. - smoothstep(0., .06, abs(l - a * .4))) * (1. - a); g += normalize(fract(q) - o + 1e-4) * w * uWet * 1.1 * (1. - smoothstep(40., 260., d)); }
  vec3 N = normalize(vec3(-g.x, 1.9, -g.y));
  float F = .025 + .975 * pow(1. - max(dot(-V, N), 0.), 5.); F = mix(F, .55, smoothstep(300., 2500., d) * .3);
  // tilt of the water moves the reflection, mostly up and down: that’s what stretches every lamp into a streak
  vec2 fw = normalize(V.xz), rt = vec2(-fw.y, fw.x), tilt = vec2(dot(N.xz, rt), dot(N.xz, fw)), s = gl_FragCoord.xy / uRes; s.y = 1. - s.y;
  float rough = amp * (.018 + .030 * smoothstep(60., 1400., d)), j = h21(gl_FragCoord.xy + fract(uTime) * 61.); vec3 r = vec3(0.); float tw = 0.;
  for (int i = 0; i < 9; i++) { float k = (float(i) + j) / 9. * 2. - 1., wt = exp(-k * k * 2.2); vec2 q = s + tilt * vec2(.045, .16) + vec2(k * rough * .10 * sin(float(i) * 2.4), k * rough * 2.6); r += texture2D(uRefl, clamp(q, .002, .998)).rgb * wt; tw += wt; }
  r /= tw;
  vec3 deep = uSea * (uAmb * 1.6 + uSunCol * uSun * .10 + .05 + uFlash * .5), c = mix(deep, r, clamp(F * 1.15, 0., 1.));
  c += r * .10;
  c += uSunCol * uSun * pow(max(dot(reflect(V, normalize(vec3(-g.x, 1.4, -g.y))), uSunDir), 0.), 180.) * 5.;
  float shore = 512. - length(p), f = vn(p * .35 + t * .25) * vn(p * .9 - t * .3);                       // foam where the bay meets the tetrapods
  float foam = (1. - smoothstep(0., 26. + 24. * uWave, shore + 5. * sin(t * .7 + atan(p.x, -p.y) * 60.))) * smoothstep(.16, .5, f + .12 * uWave) + smoothstep(.62, .8, vn(p * .045 + t * .05) * vn(p * .4 - t * .2) * 1.7) * smoothstep(.55, 1., uWave) * .5;
  c = mix(c, vec3(.75) * (uAmb * 1.1 + uSunCol * uSun * .3 + LAMP * .30 * uNight * (1. - smoothstep(0., 60., shore)) + uFlash), clamp(foam, 0., .85));
  gl_FragColor = vec4(mix(air(c, vW), skyAt(normalize(vec3(V.x, .02, V.z))), smoothstep(1800., 5200., d)), 1.);
}`, { uRefl: { value: refl }, uRip: { value: waveMap(renderer) } }));
  m.frustumCulled = false; return m;
}

// ---------- sky ----------
function sky() {
  const m = new T.Mesh(new T.PlaneGeometry(2, 2), mat('varying vec3 vD; uniform mat4 uInv; void main(){ vec4 a = uInv * vec4(position.xy, 1., 1.); vD = a.xyz / a.w - cameraPosition; gl_Position = vec4(position.xy, .99999, 1.); }', /* glsl */`
varying vec3 vD;
void main(){
  vec3 d = normalize(vD); if (d.y < -.02 && uMirror < .5) d.y = -.02;
  vec3 c = skyAt(d); float y = max(d.y, 0.), clear = smoothstep(.02, .3, y) * (1. - uCloud);
  float s = dot(d, uSunDir); c += uSunCol * uSun * (smoothstep(.99955, .99975, s) * 9. + .5 * pow(max(s, 0.), 900.));
  if (uNight > .3) {                                                  // stars
    vec3 q = d * 190.; vec2 g = vec2(atan(q.x, q.z) * 90., asin(d.y) * 90.), i = floor(g); float k = h21(i);
    float st = step(.965, k) * (1. - smoothstep(0., .12, length(fract(g) - .3 - .4 * h22(i)))) * (.4 + .6 * sin(uTime * (1. + 3. * k) + k * 90.) * .5 + .5);
    c += vec3(.8, .87, 1.) * st * clear * (uNight - .3) * 1.1;
  }
  if (uMoon > .01) {
    vec3 M = normalize(vec3(.42, .36, -.84)), r = normalize(cross(M, vec3(0., 1., 0.))), u = cross(r, M); float a = dot(d, M); vec2 q = vec2(dot(d, r), dot(d, u)) * 46.;
    float disc = (1. - smoothstep(.94, 1., length(q))); vec3 mo = vec3(1., .95, .84) * (.8 - .35 * fbm(q * 1.7 + 3.)) * 1.5;
    c = mix(c, mo, disc * uMoon * step(0., a)); c += vec3(.30, .33, .42) * uMoon * (.5 * pow(max(a, 0.), 260.) + .12 * pow(max(a, 0.), 30.));
  }
  if (y > .004) {                                                     // two decks of cloud, lit from the sun’s side
    vec2 q = d.xz / (y + .09) * .85 + uFlow * vec2(.0011, .0006); float wisp = fbm(q * 2.6) * .7, n = fbm(q * 1.3 + wisp), k = smoothstep(1. - uCloud * 1.02, 1.28 - uCloud * .62, n + .22);
    float lit = clamp((fbm(q * 1.3 + normalize(uSunDir.xz) * .22 + wisp) - n) * -2.2 + .5, 0., 1.);
    vec3 base = mix(uHor, uZen, .45) * mix(.75, .55, uCloud) + uAmb * .10, edge = mix(uHorSun, uSunCol * .55, .5 * uSun) * uSun + base * mix(2.1, 1.25, uSun);
    vec3 cl = mix(base * mix(.55, 1., uSun), edge, lit * (.75 + .25 * uSun)) + vec3(.10, .062, .035) * uNight * uGlow * exp(-y * 3.) + uFlash * (.4 + 1.3 * smoothstep(.45, .8, vn(q * .9 + 7.)));
    c = mix(c, cl, k * smoothstep(.0, .10, y) * .93);
  }
  gl_FragColor = vec4(c, 1.);
}`, { uInv: { value: new T.Matrix4() } }, { depthWrite: false, depthTest: true }));
  m.frustumCulled = false; m.renderOrder = -10;
  m.onBeforeRender = (r, s, cam) => { m.material.uniforms.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); };
  return m;
}

// ---------- soft points of light: lamps, beacons, headlights ----------
export function glows(list, extra = {}) {                             // list: [x, y, z, size in metres, r, g, b, blink]
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(l => l.slice(0, 3)), 3)); g.setAttribute('aS', new T.Float32BufferAttribute(list.flatMap(l => [l[3], l[7] || 0]), 2)); g.setAttribute('aCol', new T.Float32BufferAttribute(list.flatMap(l => l.slice(4, 7)), 3));
  const m = new T.Points(g, mat(/* glsl */`attribute vec2 aS; attribute vec3 aCol; varying vec3 vC; varying float vA;
void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; float px = aS.x * abs(projectionMatrix[1][1]) * uRes.y * .5 / gl_Position.w; float b = aS.y > 0. ? smoothstep(.55, .62, fract(uTime * .45 + aS.y)) : 1.;
  vA = min(1., px / 2.6); gl_PointSize = clamp(px, 2.6, 150.); vC = aCol * b * uNight * mix(1., .55, clamp(gl_Position.w * uHaze / 3200., 0., 1.)); }`, /* glsl */`varying vec3 vC; varying float vA;
void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = exp(-r * r * 9.) + .30 * exp(-r * r * 60.) * 6. + .10 * max(0., 1. - r); gl_FragColor = vec4(vC * a * vA * (1. - smoothstep(.7, 1., r)), 1.); }`, {}, { ...glow, ...extra }));
  m.frustumCulled = false; return m;
}

const inst = (geo, material, list, fn) => { const m = new T.InstancedMesh(geo, material, list.length), o = new T.Object3D(); list.forEach((x, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); fn(o, x, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; return m; };
const tints = (m, list) => m.geometry.setAttribute('aTint', new T.InstancedBufferAttribute(new Float32Array(list.flat()), 4));
const hex = (c, k = 0) => { const q = new T.Color(c); return [q.r, q.g, q.b, k]; };

// ---------- street furniture and traffic ----------
function lamps() {
  const g = new Geo(), P = metal('#8d9196');
  g.tube([[0, 0, 0], [0, 9, 0], [0, 11.6, .5], [0, 12.6, 2], [0, 12.7, 3.6]], t => .17 - .08 * t, P, { seg: 6 }); g.box(.5, .22, 1.3, P, 0, 12.55, 3.9); g.box(.42, .06, 1.1, light('#ffb05a', 9), 0, 12.48, 3.9); g.lathe([[.34, 0], [.34, .7], [.2, 1]], 8, P);
  const at = [], pts = []; for (let i = 0; i < LAMPS; i++) for (const [r, flip] of [[529.2, 0], [555, 1]]) { const a = -SPAN + (i + .5) * LAMP_STEP; at.push([a, r, flip]); const p = polar(a, r + (flip ? -3.9 : 3.9), GY + 12.4); pts.push([p.x, p.y, p.z, flip ? 9 : 13, 2.3, 1.25, .48]); }
  return [inst(g.build(), facade(), at, (o, [a, r, f]) => { o.position.copy(polar(a, r, GY)); o.rotation.y = -a + (f ? 0 : Math.PI); }), glows(pts)];
}
function palms() {
  const g = new Geo(), bark = wall('#6d5744'), leaf = ['#3f7a38', '#4d8c3f', '#356b33'].map(c => wall(c));
  g.tube([[0, 0, 0], [.25, 3, .1], [.3, 6, .15], [.1, 9.2, 0]], t => .26 - .1 * t, bark, { seg: 7 });
  for (let i = 0; i < 13; i++) { const a = i * 2.4, up = i % 3 === 0 ? 1.5 : i % 3 === 1 ? .7 : 0, L = 3.9, n = 6, s = leaf[i % 3], rows = [];
    for (let j = 0; j <= n; j++) { const t = j / n, r = L * t, y = 9.2 + up * t * 2 - 2.9 * t * t, w = .62 * Math.sin(Math.PI * (.08 + .86 * t)); rows.push([r, y, w]); }
    for (let j = 0; j < n; j++) for (const k of [-1, 1]) { const q = [rows[j], rows[j + 1]].flatMap(([r, y, w]) => [[r, y, 0], [r, y - .28, k * w]]).map(([r, y, w]) => new T.Vector3(r * Math.sin(a) + w * Math.cos(a), y, r * Math.cos(a) - w * Math.sin(a)));
      const nn = new T.Vector3(Math.sin(a) * .3, 1, Math.cos(a) * .3).normalize(), o = [q[0], q[1], q[3], q[2]].map(p => g.v(p, nn, 0, 0, s)); g.i.push(o[0], o[1], o[2], o[0], o[2], o[3]); } }
  const at = []; for (let i = 0; i < LAMPS; i++) { const a = -SPAN + i * LAMP_STEP; if (i % 6) at.push([a + span(-.003, .003), 527.4]); if (i % 3 === 1) at.push([a + .012, 559.5]); }
  return inst(g.build(), facade({}, { WIND: 1 }, T.DoubleSide), at, (o, [a, r]) => { o.position.copy(polar(a, r, GY)); o.rotation.y = rand() * 6; o.scale.setScalar(span(.85, 1.25)); });
}
function trees() {                                                    // rain trees and gulmohars along the inner streets
  const g = new Geo(), bark = wall('#4a3b2e'), W = wall('#ffffff'); g.tube([[0, 0, 0], [.2, 2.4, 0], [-.3, 4.4, .3]], t => .42 - .16 * t, bark, { seg: 6 });
  for (const [x, y, z, r] of [[0, 6.6, 0, 3], [2.4, 5.8, .8, 2.2], [-2.3, 6, -.7, 2.3], [.4, 5.6, -2.4, 2.1], [-.6, 5.5, 2.4, 2]]) { const k = g.p.length; g.ball(r, x, y, z, W, 8); for (let i = k; i < g.p.length; i += 3) { const n = Math.sin(g.p[i] * 2.1 + z) * Math.cos(g.p[i + 2] * 2.6) * Math.sin(g.p[i + 1] * 2.9 + x) * .42; g.p[i] += g.n[i] * n; g.p[i + 1] = y + (g.p[i + 1] - y) * .72 + n * .5; g.p[i + 2] += g.n[i + 2] * n; } }
  const at = []; for (let a = -SPAN; a < SPAN; a += .0125) for (const r of [569.5, 598, 614, 694, 714]) { const near = Math.abs(((a / .1835) % 1 + 1) % 1 - .5) * .1835 * r; if (rand() < .42 || (r === 569.5 && near < 22) || (r > 600 && r < 700 && near < 44 && Math.abs(near - 40) > 5)) continue; at.push([a + span(-.003, .003), r]); }
  const cols = ['#2f5a2b', '#3c6b30', '#27502c', '#4a7434', '#335f2a', '#b5432a'], m = inst(g.build(), facade({}, { TINT: 1, WIND: 1 }), at, (o, [a, r]) => { o.position.copy(polar(a, r, GY)); o.rotation.y = rand() * 6; o.scale.setScalar(span(.75, 1.35)); });
  tints(m, at.map(() => hex(cols[rand() < .07 ? 5 : Math.floor(rand() * 5)]))); return m;
}
function tetrapods() {                                                // the concrete jacks along the sea wall
  const g = new Geo(), C = wall('#8d8a84'), d = [[0, 1, 0], [.94, -.33, 0], [-.47, -.33, .82], [-.47, -.33, -.82]]; for (const q of d) g.tube([[0, 0, 0], q.map(x => x * 1.7), q.map(x => x * 1.86)], t => t < .4 ? .62 : t < .9 ? .44 : .02, C, { seg: 6 });
  const at = []; for (let a = -SPAN; a < SPAN; a += .0048) for (let k = 0; k < 2; k++) at.push([a + span(-.0015, .0015), 518.4 - k * 2.6 + span(-.7, .7), 1.9 - k * 1.25 + span(-.3, .4)]);
  return inst(g.build(), facade(), at, (o, [a, r, y]) => { o.position.copy(polar(a, r, y)); o.rotation.set(rand() * 6, rand() * 6, rand() * 6); o.scale.setScalar(span(.95, 1.35)); });
}
function people() {                                                   // sitting on the wall, looking at the sea, as they do every evening
  const g = new Geo(), W = wall('#ffffff'); g.lathe([[.17, 0], [.24, .3], [.2, .62], [.08, .7]], 8, W).ball(.13, 0, .84, 0, wall('#6b4632'), 6).box(.3, .16, .5, wall('#2b2d38'), 0, -.02, .3);
  const at = []; for (let i = 0; i < 420; i++) { const a = span(-SPAN, SPAN), pair = rand() < .6; at.push([a, 520.6, GY + 1]); if (pair) at.push([a + .0011, 520.6, GY + 1]); }
  const cols = ['#d1495b', '#edae49', '#f5f0e6', '#3b6fb6', '#4b9c7d', '#7b4b94', '#e07a3f', '#2d3142'], m = inst(g.build(), facade({}, { TINT: 1 }), at, (o, [a, r, y]) => { o.position.copy(polar(a, r, y)); o.rotation.y = -a + span(-.4, .4); o.scale.setScalar(span(1, 1.15)); });
  tints(m, at.map(() => hex(cols[Math.floor(rand() * 8)]))); return m;
}
function decoRow(gaps) {
  const cols = ['#f2dfa8', '#f6cdb8', '#cfe5d4', '#f7e9cf', '#c5dfe6', '#f3bfae', '#e8d5ea', '#fbe3a0'], slots = [[], [], [], [], []];
  for (let i = 0; i <= gaps.length; i++) { const a = i === 0 ? gaps[0] - .1835 : i === gaps.length ? gaps[i - 1] + .1835 : null, mid = a ?? (gaps[i - 1] + gaps[i]) / 2; for (const s of [-1, 1]) slots[Math.floor(rand() * 5)].push([mid + s * .0272, 582 + span(-2, 2), hex(cols[Math.floor(rand() * 8)], rand())]); }
  return slots.map((l, v) => { const m = inst(deco(v), facade({ uWarm: { value: .85 }, uLit: { value: .5 } }, { TINT: 1 }), l, (o, [a, r]) => { o.position.copy(polar(a, r, GY)); o.rotation.y = -a; }); tints(m, l.map(x => x[2])); return m; });
}
function traffic(rich) {
  const body = (g, paint, roof) => { g.loft([{ y: .32, pts: rect(1.72, 4.1, .35, 2) }, { y: .62, pts: rect(1.82, 4.25, .4, 2) }, { y: .98, pts: rect(1.7, 4.1, .4, 2) }], paint).cap(rect(1.7, 4.1, .4, 2), .98, paint); g.at(0, 0, -.25).loft([{ y: .96, pts: rect(1.62, 2.5, .3, 2) }, { y: 1.46, pts: rect(1.3, 1.7, .3, 2) }], wall('#14181e', 1)).cap(rect(1.3, 1.7, .3, 2), 1.46, roof).up();
    for (const x of [-.6, .6]) { g.box(.36, .16, .06, light('#fff1d0', 8), x, .62, 2.08); g.box(.34, .14, .06, light('#ff2015', 5), x, .66, -2.1); } for (const x of [-.8, .8]) for (const z of [-1.3, 1.3]) g.box(.2, .62, .62, wall('#0c0d0f'), x, 0, z); return g.build(); };
  const taxi = body(new Geo(), wall('#17181a', 1), wall('#f4b400', 1)), car = body(new Geo(), wall('#ffffff', 1), wall('#ffffff', 1)), b = new Geo(), red = wall('#c9252b', .6);
  b.prism(rect(2.5, 9.6), .4, 4.4, punched('#c9252b', .88, 1.6, 2), wall('#a81f25', .5)); b.box(2.56, .16, 9.66, wall('#f2e6cf'), 0, 2.32, 0); for (const x of [-.9, .9]) { b.box(.4, .2, .06, light('#fff1d0', 8), x, .8, 4.8); b.box(.4, .2, .06, light('#ff2015', 5), x, .8, -4.82); } b.box(1.6, .4, .06, light('#ffb347', 3), 0, 3.95, 4.82);
  const lanes = [[533.2, 1, 13], [537, 1, 17], [540.9, 1, 20], [547, -1, 20], [550.9, -1, 17], [554.6, -1, 12]], N = rich ? 236 : 130, kinds = [[], [], []], all = [];
  for (let i = 0; i < N; i++) { const [r, d, v] = lanes[i % 6], a = -SPAN + SPAN * 2 * ((i / N + rand() * .018) % 1), k = i % 6 === 0 || i % 6 === 5 ? (rand() < .22 ? 2 : 0) : rand() < .35 ? 0 : 1, c = [r, a, d * v, 1]; kinds[k].push(c); all.push(c); }
  const paint = ['#f2f2f0', '#c8ccd0', '#2a2d33', '#8d1f28', '#1f3f77', '#d9d5c8', '#e9e9e9', '#5b636d'];
  const make = (geo, list, defs) => { const m = new T.InstancedMesh(geo, facade({}, { DRIVE: 1, ...defs }), list.length); geo.setAttribute('aCar', new T.InstancedBufferAttribute(new Float32Array(list.flat()), 4)); m.frustumCulled = false; return m; };
  const cars = make(car, kinds[1], { TINT: 1 }); tints(cars, kinds[1].map(() => hex(paint[Math.floor(rand() * 8)])));
  // headlights and tail lights: what traffic looks like from across the bay
  const q = new T.InstancedBufferGeometry(), pq = new T.PlaneGeometry(1, 1); q.index = pq.index; q.setAttribute('position', pq.attributes.position); q.setAttribute('aCar', new T.InstancedBufferAttribute(new Float32Array(all.flatMap(c => [...c, ...c])), 4)); q.setAttribute('aEnd', new T.InstancedBufferAttribute(new Float32Array(all.flatMap(() => [1, -1])), 1)); q.instanceCount = all.length * 2;
  const halo = new T.Mesh(q, mat(/* glsl */`attribute vec4 aCar; attribute float aEnd; varying vec2 vP; varying vec3 vC;
void main(){ float a = mod(aCar.y + aCar.z * uFlow / aCar.x + ${SPAN.toFixed(3)}, ${(SPAN * 2).toFixed(3)}) - ${SPAN.toFixed(3)}, h = aCar.z > 0. ? 1. : -1.; vec3 o = vec3(sin(a), 0., -cos(a)), al = vec3(cos(a), 0., sin(a)) * h;
  vec4 v = viewMatrix * vec4(o * aCar.x + al * aEnd * 2.2 + vec3(0., ${(GY + .75).toFixed(2)}, 0.), 1.); float face = max(0., dot(normalize(cameraPosition - (o * aCar.x)), al * aEnd)); float d = -v.z;
  vP = position.xy * 2.; float s = max(aEnd > 0. ? 4.2 : 2.4, d * .0052); v.xy += position.xy * s * vec2(1.3, 1.); gl_Position = projectionMatrix * v; vC = (aEnd > 0. ? vec3(1.5, 1.25, .9) : vec3(1.3, .10, .05)) * (.14 + .86 * face) * uNight * (aEnd > 0. ? .85 : .8); }`,
    'varying vec2 vP; varying vec3 vC; void main(){ float r = length(vP); gl_FragColor = vec4(vC * (exp(-r * r * 7.) + .5 * exp(-r * r * 60.)) * (1. - smoothstep(.6, 1., r)), 1.); }', {}, glow)); halo.frustumCulled = false;
  const pools = new T.Mesh(q.clone(), mat(/* glsl */`attribute vec4 aCar; attribute float aEnd; varying vec2 vP; varying vec3 vC;
void main(){ float a = mod(aCar.y + aCar.z * uFlow / aCar.x + ${SPAN.toFixed(3)}, ${(SPAN * 2).toFixed(3)}) - ${SPAN.toFixed(3)}, h = aCar.z > 0. ? 1. : -1.; vec3 o = vec3(sin(a), 0., -cos(a)), al = vec3(cos(a), 0., sin(a)) * h; vP = position.xy * 2.; float L = aEnd > 0. ? 13. : 4.;
  gl_Position = projectionMatrix * viewMatrix * vec4(o * aCar.x + al * aEnd * (2.2 + L * (.5 + position.y)) + cross(vec3(0., 1., 0.), al) * position.x * (aEnd > 0. ? 5.5 : 3.) + vec3(0., ${(GY + .06).toFixed(2)}, 0.), 1.); vC = (aEnd > 0. ? vec3(.30, .25, .17) : vec3(.28, .02, .01)) * uNight * (1. + uWet); }`,
    'varying vec2 vP; varying vec3 vC; void main(){ float r = length(vP * vec2(1., .9)); gl_FragColor = vec4(vC * (1. - smoothstep(0., 1., r)) * (1. - smoothstep(-.6, 1., vP.y)), 1.); }', {}, { ...glow, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); pools.frustumCulled = false;
  const bus = make(b.build(), kinds[2]); bus.material.uniforms.uLit.value = 1; bus.material.uniforms.uWarm.value = 1;
  return { solid: [make(taxi, kinds[0]), cars, bus], halo, pools };
}
function boats() {
  const g = new Geo(), hull = wall('#2e5f8a', .3), n = 14, P = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [1.7 * Math.sin(a) * (1 - .35 * Math.max(0, Math.cos(a))), 6 * Math.cos(a)]; });
  g.loft([{ y: -.4, pts: P.map(([x, z]) => [x * .6, z * .8]) }, { y: 1.3, pts: P }], hull, { smooth: true }).cap(P.map(([x, z]) => [x * .9, z * .95]), 1.0, wall('#8a6a48')); g.hoop(1, .09, wall('#f2b632'), 0, 0, 0, true); g.box(1.7, 1.5, 2, wall('#e9e2d2'), 0, 1, -2.6); g.box(1.9, .15, 2.3, wall('#c9252b'), 0, 2.5, -2.6); g.tube([[0, 1, 1], [0, 6.4, .6]], .09, wall('#5a4634'), { seg: 5 }); g.ball(.26, 0, 5.4, .65, light('#ffd28a', 7), 8);
  const at = [[-60, 300, .5], [150, 330, 2.2], [-250, 210, 1.2], [30, 160, 4], [290, 120, .2], [-120, 60, 2.9], [220, -90, 1], [-330, -20, 5.2], [90, 420, 3.3]];
  return [inst(g.build(), facade(), at, (o, [x, r, h]) => { o.position.set(x, 0, -r); o.rotation.y = h; }), glows(at.map(([x, r]) => [x, 5.4, -r, 7, 1.3, .85, .4]))];
}
function rain() {
  const N = 5200, q = new T.InstancedBufferGeometry(), p = new T.PlaneGeometry(1, 1); q.index = p.index; q.setAttribute('position', p.attributes.position); q.setAttribute('aR', new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: N * 4 }, () => rand())), 4)); q.instanceCount = N;
  const m = new T.Mesh(q, mat(/* glsl */`attribute vec4 aR; varying float vA; varying vec2 vP;
void main(){ vec3 box = vec3(90., 60., 90.), c = cameraPosition; vec3 w = aR.xyz * box; w.y -= uTime * (48. + 14. * aR.w); w.x += uTime * 7.; w = mod(w - c, box) - box * .5 + c; vec3 dir = normalize(vec3(.13, -1., 0.)), to = normalize(c - w), s = normalize(cross(dir, to)); float d = length(c - w);
  vec3 q = w + dir * position.y * (1.3 + aR.w) + s * position.x * max(.018, d * .0011); vP = position.xy * 2.; vA = uWet * smoothstep(2., 9., d) * (1. - smoothstep(22., 46., d)); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    'varying float vA; varying vec2 vP; void main(){ gl_FragColor = vec4((uAmb * .8 + LAMP * .10 * uNight + uFlash * .6) * vA * (1. - abs(vP.x)) * (1. - vP.y * vP.y) * .55, 1.); }', {}, glow)); m.frustumCulled = false; return m;
}
function spray() {                                                    // monsoon waves breaking over the sea wall
  const S = 54, N = 95, pos = [], at = []; for (let i = 0; i < S; i++) { const a = span(-1.8, 1.8), b = rand(), c = rand(); for (let k = 0; k < N; k++) { pos.push(rand(), rand(), rand()); at.push(a, b, c); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(at, 3));
  const m = new T.Points(g, mat(/* glsl */`attribute vec3 aS; varying float vA;
void main(){ float beat = 3.2 + 3. * aS.y, t = fract(uTime / beat + aS.z * 5.) * beat - position.x * .22, big = .45 + .75 * fract(aS.z * 13. + floor(uTime / beat + aS.z * 5.) * .37); vec3 in_ = vec3(sin(aS.x), 0., -cos(aS.x)), al = vec3(cos(aS.x), 0., sin(aS.x));
  vec3 p = in_ * 517.5 + vec3(0., 2.2, 0.) + al * (position.x - .5) * 15. + (in_ * mix(-2.5, 6., position.y) + al * (position.y - .5) * 7. + vec3(0., mix(7., 17., position.z) * big, 0.)) * t - vec3(0., 8.4, 0.) * t * t;
  vA = step(0., t) * (1. - smoothstep(.15, 1.9 * big, t)) * smoothstep(.7, 1., uWave) * .42; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.5 + 2.1 * max(t, 0.) * position.x) * abs(projectionMatrix[1][1]) * uRes.y * .5 / gl_Position.w, 1., 90.); if (vA < .004) gl_Position = vec4(2., 2., 2., 1.); }`,
    'varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4((uAmb * 1.5 + LAMP * .34 * uNight + uFlash * .6) * vA * exp(-r * r * 3.) * (1. - smoothstep(.6, 1., r)), 1.); }', {}, glow)); m.frustumCulled = false; return m;
}
function gulls() {                                                    // small flocks over the bay, mornings and evenings
  const pos = [], b = []; for (let f = 0; f < 5; f++) for (let i = 0; i < 11; i++) { const r = [f + rand() * .9, rand(), rand()]; for (const s of [-1, 1]) for (const q of [[0, .55], [0, -.5], [1, -.15]]) { pos.push(q[0] * s, q[0], q[1]); b.push(...r); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new T.Float32BufferAttribute(b, 3));
  const m = new T.Mesh(g, mat(/* glsl */`attribute vec3 aB; void main(){ float f = floor(aB.x), k = fract(aB.x), t = uTime * (.030 + .006 * f) * (mod(f, 2.) < .5 ? 1. : -1.) + f * 1.7 + k * .05, way = mod(f, 2.) < .5 ? 1. : -1.; float a = sin(t) * 1.3, da = cos(t) * way, r = 330. + 30. * f + 34. * aB.y;
  vec3 c = vec3(sin(a) * r, 34. + 9. * f + 16. * aB.z + 4. * sin(uTime * .5 + aB.y * 9.), -cos(a) * r), fw = normalize(vec3(cos(a) * da, 0., sin(a) * da) + 1e-4), rt = vec3(-fw.z, 0., fw.x); float flap = sin(uTime * (6. + 3. * aB.y) + aB.z * 20.) * smoothstep(-.3, .5, sin(uTime * .7 + aB.y * 6.)); float s = 3.6 * (1. - smoothstep(.7, .85, uNight)) * (1. - uWet);
  vec3 p = c + s * (rt * position.x * (1. - .15 * abs(flap)) + vec3(0., position.y * (.25 + .6 * flap), 0.) + fw * position.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    'void main(){ gl_FragColor = vec4(uAmb * .35 + skyAt(vec3(0., .05, -1.)) * .10, 1.); }', {}, { side: T.DoubleSide })); m.frustumCulled = false; return m;
}
export const BURSTS = 7;
function fireworks() {
  const N = 230, L = 5, pos = [], a = [], id = []; for (let b = 0; b < BURSTS; b++) for (let i = 0; i < N; i++) { const z = rand() * 2 - 1, q = rand() * 6.283, s = Math.sqrt(1 - z * z), k = rand(); for (let l = 0; l < L; l++) { pos.push(s * Math.cos(q), z, s * Math.sin(q)); a.push(k, l / L); id.push(b); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(a, 2)); g.setAttribute('aB', new T.Float32BufferAttribute(id, 1));
  const m = new T.Points(g, mat(/* glsl */`attribute vec2 aK; attribute float aB; uniform vec4 uB[${BURSTS}], uBC[${BURSTS}]; varying vec3 vC;
void main(){ int b = int(aB + .5); vec4 B = uB[b], C = uBC[b]; float t = uTime - B.w - aK.y * .16, kind = floor(C.w), R = 34. + 22. * fract(C.w); vec3 p; float I = 0., s = 1.6;
  if (t < 0.) { float u = 1. + t / 1.1; p = vec3(B.x, mix(${GY}, B.y, 1. - (1. - u) * (1. - u)), B.z) + position * .4 - vec3(0., aK.x * 180. * (1. - u), 0.); s = .7; I = u > 0. && aK.x < .10 && B.w > 0. ? .5 * (1. - aK.x * 9.) : 0.; }
  else { vec3 d = position * (kind == 1. ? mix(.92, 1., aK.x) : mix(.45, 1., sqrt(aK.x))); if (kind == 2.) d = normalize(vec3(position.x, position.y * .12, position.z)) * mix(.9, 1., aK.x); float e = 1. - exp(-t * 2.3); p = B.xyz + d * R * e + vec3(0., -1., 0.) * (kind == 3. ? 5. : 3.2) * t * t; float life = kind == 3. ? 3.4 : 2.3; I = max(0., 1. - t / life); I *= I * (1. - aK.y) * (1. + 1.4 * step(.5, fract(t * 9. + aK.x * 30.)) * smoothstep(.8, 1.6, t)) * 2.4; s = kind == 3. ? 1.3 : 1.6; }
  vec3 col = mix(vec3(1., .9, .7), C.rgb, smoothstep(0., .35, t)); vC = col * I; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; if (I <= .003) gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = clamp(s * abs(projectionMatrix[1][1]) * uRes.y * .5 / gl_Position.w * 1.7, 2., 26.); }`,
    'varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * (exp(-r * r * 5.) + 1.4 * exp(-r * r * 30.)) * (1. - smoothstep(.7, 1., r)), 1.); }', { uB: { value: Array.from({ length: BURSTS }, () => new T.Vector4(0, 0, 0, -99)) }, uBC: { value: Array.from({ length: BURSTS }, () => new T.Vector4(1, 1, 1, 0)) } }, glow));
  m.frustumCulled = false; return m;
}
// steam, sparks and searchlights belong to single towers but share a material
export function plume(kind) {                                         // 0 steam · 1 sparks
  const N = kind ? 90 : 46, g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: N * 3 }, () => rand()), 3));
  const m = new T.Points(g, mat(/* glsl */`uniform float uKind; varying float vA; varying vec3 vC;
void main(){ float t = fract(position.x + uTime * (uKind > .5 ? .34 : .075)), a = position.y * 6.283; vec3 p = uKind > .5 ? vec3(sin(a) * 9. * t * position.z, 26. * t - 24. * t * t, cos(a) * 9. * t * position.z) : vec3(sin(a) * (7. + 9. * t) * position.z + 14. * t * t, 44. * t, cos(a) * (7. + 9. * t) * position.z);
  vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float s = uKind > .5 ? .9 : 11. + 20. * t; gl_PointSize = clamp(s * abs(projectionMatrix[1][1]) * uRes.y * .5 / gl_Position.w, 1.5, 220.); vA = uKind > .5 ? (1. - t) * 2.5 : smoothstep(0., .15, t) * (1. - t) * .085; vC = uKind > .5 ? vec3(1., .5, .16) : uAmb * 1.2 + LAMP * .55 * uNight + uSunCol * uSun * .25; }`,
    'uniform float uKind; varying float vA; varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * vA * exp(-r * r * (uKind > .5 ? 6. : 3.)) * (1. - smoothstep(.5, 1., r)), 1.); }', { uKind: { value: kind } }, glow)); m.frustumCulled = false; return m;
}
const cone = new T.CylinderGeometry(1, .06, 1, 28, 1, true); cone.translate(0, .5, 0);
export function beam(color, len, wide, power = 1) {
  const m = new T.Mesh(cone, mat('varying vec3 vN, vW; varying float vT; void main(){ vT = position.y; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(position.x, 0., position.z)); gl_Position = projectionMatrix * viewMatrix * w; }',
    'varying vec3 vN, vW; varying float vT; uniform vec3 uC; uniform float uP; void main(){ float f = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(uC * uP * pow(f, 2.2) * pow(max(1. - vT, 0.), 1.6) * (.35 + .65 * uNight), 1.); }', { uC: { value: new T.Vector3(...hex(color).slice(0, 3)) }, uP: { value: power } }, { ...glow, side: T.DoubleSide }));
  m.scale.set(wide, len, wide); m.frustumCulled = false; return m;
}

export function buildCity(renderer, scene, refl, angles, rich) {
  const back = backCity(rich), row = decoRow(angles), cars = traffic(rich), wet = rain(), fw = fireworks(), [poles, halos] = lamps(), [hulls, lanterns] = boats(), sk = sky(), water = sea(renderer, refl), road = ground();
  const red = []; for (let i = 0; i < back.red.length; i += 3) red.push([back.red[i], back.red[i + 1], back.red[i + 2], 6, 1.6, .10, .06, .1 + (i * .137) % .9]);
  const inner = []; for (let i = 0; i < LAMPS; i++) for (const r of [606, 704]) { const p = polar(-SPAN + (i + .5) * LAMP_STEP, r, GY + 9); inner.push([p.x, p.y, p.z, 6.5, 1.5, .85, .33]); }
  const small = [back.roofs, trees(), tetrapods(), people(), gulls(), spray()];             // too small to matter in the water
  scene.add(sk, road, glows(inner), back.mesh, ...small, ...row, poles, palms(), ...cars.solid, hulls, water, cars.pools, cars.halo, halos, lanterns, glows(red), fw, wet);
  const lit = [back.mesh.material.uniforms.uLit, ...row.map(m => m.material.uniforms.uLit)];
  return { water, wet, fw, lit, small, soft: scene.children.filter(o => o.isPoints || (o.material?.blending === T.AdditiveBlending)).concat(sk, water) };
}
