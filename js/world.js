// Draws the city: towers, seasons, camera moves, reflections and the final grade.
import * as T from '../vendor/three.js';
import { U, COMMON } from './glsl.js';
import { Geo, TOWERS } from './towers.js';
import { buildCity, facade, beam, plume, polar, RT, BURSTS, glows } from './city.js';

const col = c => { if (c.length === 3) return new T.Vector3(...c); const q = new T.Color(c); return new T.Vector3(q.r, q.g, q.b); }, mix = (a, b, t) => a + (b - a) * t, ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

// Four quarters, four skies. Sun directions: +z is the open sea to the west, so evenings light the towers from the front.
const SEASONS = [
  { sun: [1, .23, .50],   sunCol: [5.6, 2.7, .95],  suns: 1,  moon: 0, zen: [.012, .060, .24], hor: [.13, .20, .40], horSun: [1.3, .50, .14], amb: [.07, .12, .27], sea: [.005, .040, .075], night: .72, haze: .50, cloud: .24, wet: 0, wave: .45, glow: .9, exp: .92, lit: .56, tint: [1.01, 1, .99] },   // summer evening
  { sun: [.2, .5, 1],     sunCol: [.5, .55, .6],    suns: 0,  moon: 0, zen: '#33434c', hor: '#74898d', horSun: '#8ea09c', amb: [.20, .26, .29], sea: '#17383a', night: .68, haze: 1.5, cloud: .95, wet: 1, wave: 1, glow: .95, exp: 1.02, lit: .58, tint: [.95, 1.01, 1.03] },  // monsoon
  { sun: [-.6, -.25, 1],  sunCol: [0, 0, 0],        suns: 0,  moon: 1, zen: '#050f36', hor: '#1f3778', horSun: '#2b3b80', amb: [.05, .065, .14], sea: '#071c2e', night: 1, haze: .55, cloud: .16, wet: 0, wave: .3, glow: 1.1, exp: 1.2, lit: .66, tint: [1.02, 1, 1] },       // Diwali night
  { sun: [-.5, .11, -1],  sunCol: [3.6, 1.5, .60],  suns: 1,  moon: 0, zen: [.030, .13, .36],  hor: [.22, .28, .44], horSun: [1.1, .48, .22], amb: [.08, .14, .28], sea: [.010, .060, .10],  night: .62, haze: .80, cloud: .18, wet: 0, wave: .22, glow: .85, exp: .90, lit: .50, tint: [1.02, .99, 1.01] },  // winter dawn
].map(s => ({ ...s, sun: new T.Vector3(...s.sun).normalize(), sunCol: new T.Vector3(...s.sunCol), amb: new T.Vector3(...s.amb), tint: new T.Vector3(...s.tint), zen: col(s.zen), hor: col(s.hor), horSun: col(s.horSun), sea: col(s.sea) }));
const KEYS = ['night', 'haze', 'cloud', 'wet', 'wave', 'glow', 'exp', 'lit', 'suns', 'moon'], VECS = ['sun', 'sunCol', 'zen', 'hor', 'horSun', 'amb', 'sea', 'tint'];

const QUAD = 'varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

export function createWorld(canvas, companies, { quality = 'high' } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
  renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
  const rich = quality !== 'low', half = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  const main = new T.WebGLRenderTarget(4, 4, { ...half, samples: rich ? 4 : 0 }), refl = new T.WebGLRenderTarget(4, 4, half), mips = Array.from({ length: 6 }, () => new T.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false })), ups = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false }));
  U.uRich.value = rich ? 1 : 0;

  const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 1, 12000), mirror = new T.PerspectiveCamera(), S = new T.Matrix4().makeScale(1, -1, 1);
  mirror.matrixAutoUpdate = mirror.matrixWorldAutoUpdate = false;

  // ---- the eighteen towers ----
  const angles = companies.map((_, i) => (i - (companies.length - 1) / 2) * .1835), towers = {};
  const defs = companies.map(c => { const g = new Geo(); return { g, ...TOWERS[c.id](g) }; }), signs = signSheet(companies, defs);
  companies.forEach((c, i) => {
    const def = defs[i], g = def.g, group = new T.Group(), a = angles[i], m = facade({ uSeed: { value: i * 3.7 + 1 }, uWarm: { value: .3 + .4 * ((i * 7) % 5) / 5 }, uH: { value: def.H }, uGrow: { value: 1 }, uBand: { value: bandTexture() } }, {}, T.FrontSide);
    const mesh = new T.Mesh(g.build(), m); group.add(mesh); group.position.copy(polar(a, RT, 3.2)); group.rotation.y = -a; mesh.frustumCulled = false;
    const t = towers[c.id] = { id: c.id, a, i, H: def.H, group, mesh, u: m.uniforms, grow: 1, growTo: 1, spin: [], own: 0, ownTo: 0, dark: 0, darkTo: 0, pick: 0, pickTo: 0, band: 0, bandTo: 0, sale: 0, saleTo: 0, top: def.H };
    const still = m.clone(); still.uniforms = { ...m.uniforms, uGrow: { value: 1 }, uLift: { value: 0 } };           // turning parts keep their shape while the tower grows
    for (const s of def.spin || []) { const mm = new T.Mesh(s.geo.build(), still); mm.position.set(...s.at); mm.frustumCulled = false; group.add(mm); t.spin.push({ m: mm, ...s }); }
    t.sign = signMesh(signs, i, def.sign); group.add(t.sign);
    if (def.steam || def.sparks) { const p = plume(def.steam ? 0 : 1); p.position.set(...(def.steam || def.sparks)); group.add(p); t.plume = p; }
    if (def.beams) t.beams = def.beams.map((b, k) => { const q = beam('#ffe7b0', 210, 13, .16); q.position.set(...b); group.add(q); return { q, k }; });
    if (def.arcs) { t.arc = arcMesh(); t.arc.position.set(8, 177, 0); group.add(t.arc); }
    if (def.pulse) { t.rings = [0, 1, 2].map(k => { const r = pulseRing(k); r.position.set(...def.pulse); group.add(r); return r; }); }
    t.flag = beam('#fff3d6', 340, 9, 0); t.flag.position.set(0, def.H - 2, 0); group.add(t.flag);                   // the searchlight that says “for sale”
    scene.add(group);
  });
  const city = buildCity(renderer, scene, refl.texture, angles, rich);

  // ---- shadows: the sun hardly moves within a season, so its view of the city is drawn once and kept ----
  const shade = new T.WebGLRenderTarget(2048, 2048, { depthTexture: new T.DepthTexture(2048, 2048, T.UnsignedIntType) }), sunCam = new T.OrthographicCamera(-1500, 1500, 760, -760, 1, 6000), blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  let shadeAge = 99; const softBits = () => [...city.soft, ...Object.values(towers).flatMap(t => t.group.children.filter(o => o.material.transparent))];
  function shadows() {
    if (U.uSun.value < .02) { U.uShadeOn.value = 0; return; }
    const c = new T.Vector3(0, 0, -520); sunCam.position.copy(U.uSunDir.value).multiplyScalar(2600).add(c); sunCam.lookAt(c); sunCam.updateMatrixWorld(); sunCam.updateProjectionMatrix();
    const hide = softBits().filter(o => o.visible); for (const o of hide) o.visible = false;
    U.uShadeOn.value = 0; U.uShadePass.value = 1; U.uShade.value = blank; renderer.setRenderTarget(shade); renderer.clear(); renderer.render(scene, sunCam); U.uShadePass.value = 0;
    for (const o of hide) o.visible = true;
    U.uShade.value = shade.depthTexture; U.uShadeM.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse); U.uShadeOn.value = 1;
  }
  U.uShade.value = blank;

  // ---- drawing ----
  const post = new T.Scene(), eye = new T.Camera(), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; post.add(quad);
  const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(post, eye); };
  const raw = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: QUAD, fragmentShader: 'precision highp float; varying vec2 v;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const down = raw(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c = texture2D(t, v + o * px).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); return c / (1. + first * dot(c, vec3(.3)) * .25); }
void main(){ vec3 a = s(vec2(-2,2)), b = s(vec2(0,2)), c = s(vec2(2,2)), d = s(vec2(-2,0)), e = s(vec2(0)), f = s(vec2(2,0)), g = s(vec2(-2,-2)), h = s(vec2(0,-2)), i = s(vec2(2,-2)), j = s(vec2(-1,1)), k = s(vec2(1,1)), l = s(vec2(-1,-1)), m = s(vec2(1,-1));
  gl_FragColor = vec4(e * .125 + (a + c + g + i) * .03125 + (b + d + f + h) * .0625 + (j + k + l + m) * .125, 1.); }`, { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
  const up = raw(`uniform sampler2D t, u; uniform vec2 px; uniform float w; vec3 s(vec2 o){ return texture2D(t, v + o * px).rgb; }
void main(){ vec3 c = s(vec2(0)) * 4. + (s(vec2(-1,0)) + s(vec2(1,0)) + s(vec2(0,-1)) + s(vec2(0,1))) * 2. + s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1)); gl_FragColor = vec4(texture2D(u, v).rgb + c / 16. * w, 1.); }`, { t: { value: null }, u: { value: null }, px: { value: new T.Vector2() }, w: { value: 1 } });
  const grade = raw(`uniform sampler2D t, b, soft; uniform float exposure, bloom, blur, time, fade; uniform vec3 tint; uniform vec2 res;
vec3 aces(vec3 c){ c = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c, 0., 1.); }
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){ vec2 q = v - .5; float r2 = dot(q, q);
  vec3 c = vec3(texture2D(t, v + q * r2 * .006).r, texture2D(t, v).g, texture2D(t, v - q * r2 * .006).b);
  if (any(isnan(c)) || any(isinf(c))) c = vec3(9., 0., 9.);
  c = mix(c, texture2D(soft, v).rgb, blur);
  c = mix(c, texture2D(b, v).rgb / 5.4, bloom);
  c *= exposure * tint * (1. - .55 * smoothstep(.18, .75, r2 * 1.35));
  c = aces(c * 1.35); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.10);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (h(gl_FragCoord.xy + fract(time) * 91.) - .5) * .022;
  gl_FragColor = vec4(c * fade, 1.); }`, { t: { value: main.texture }, b: { value: ups[0].texture }, soft: { value: mips[2].texture }, exposure: { value: 1 }, bloom: { value: .16 }, blur: { value: 0 }, time: U.uTime, fade: { value: 1 }, tint: { value: new T.Vector3(1, 1, 1) }, res: { value: new T.Vector2() } });

  let W = 0, HH = 0, full = rich, reflScale = rich ? .5 : .34;
  function resize(w, h, dpr) {
    W = Math.max(2, Math.round(w * dpr)); HH = Math.max(2, Math.round(h * dpr)); renderer.setPixelRatio(1); renderer.setSize(W, HH, false);
    main.setSize(W, HH); refl.setSize(Math.ceil(W * reflScale), Math.ceil(HH * reflScale));
    let a = W, b = HH; mips.forEach((m, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); if (i < 5) ups[i].setSize(a, b); });
    cam.aspect = W / HH;
  }

  // ---- camera: every shot is a handful of numbers, and we glide between them ----
  // th: angle around the bay · r: distance from the centre (negative = far side) · h: height · at: look-at [angle, radius, height] · sx, sy: slide the picture sideways to clear the panels
  const shot = { th: 0, r: -120, h: 34, lt: 0, lr: RT, lh: 62, fov: 40, sx: 0, sy: 0 }, from = { ...shot }, to = { ...shot }; let k = 1, dur = 1, shake = 0;
  const portrait = () => cam.aspect < .8;
  const go = (s, secs = 1.6) => { Object.assign(from, shot); Object.assign(to, s); k = 0; dur = secs; if (!secs) { Object.assign(shot, to); k = 1; } };
  let view = { sx: 0, sy: 0 }, room = 1, pan = 0, dolly = 0, orbit = 0, mode = 'board', focusId = null;
  const boardShot = () => ({ th: pan, r: mix(-150, 260, dolly), h: mix(portrait() ? 46 : 36, 24, dolly), lt: pan, lr: RT, lh: portrait() ? mix(78, 80, dolly) : mix(66, 70, dolly), fov: portrait() ? 46 : 38, ...view });
  const towerShot = (t, near = 1) => { const H = t.top * t.growTo, fov = 38, fit = (portrait() ? 1.42 : 1.36) / room, d = Math.max(150, H * fit / 2 / Math.tan(fov * Math.PI / 360) * (portrait() ? 1.05 : 1)) * near, side = t.a + (orbit || .10); return { th: side, r: RT - d, h: H * .34 + 8, lt: t.a, lr: RT, lh: H * .5 + 3, fov, ...view }; };
  const shots = {
    board: boardShot,
    tower: () => towerShot(towers[focusId]),
    auction: () => { const t = towers[focusId], H = t.top * t.growTo; return { th: t.a - .05 + orbit, r: RT - Math.max(185, H * 1.2) * (portrait() ? 1.12 : 1) * Math.min(1.7, .3 + .7 / room), h: 13, lt: t.a, lr: RT, lh: H * .47, fov: portrait() ? 54 : 48, ...view }; },
    bay: () => ({ th: -.12, r: portrait() ? -980 : -760, h: portrait() ? 330 : 215, lt: 0, lr: 330, lh: portrait() ? 10 : 34, fov: portrait() ? 48 : 40, ...view }),
    title: () => ({ th: .30, r: portrait() ? -300 : -210, h: 17, lt: portrait() ? .02 : -.06, lr: RT, lh: portrait() ? 96 : 84, fov: portrait() ? 58 : 44, ...view }),
  };
  const aim = secs => go(shots[mode](), secs);

  function place(t) {
    const a = shot.th + Math.sin(t * (mode === 'title' ? .05 : .11)) * (mode === 'title' ? .06 : .0035), p = polar(a, shot.r, shot.h + Math.sin(t * .23) * .5), q = polar(shot.lt, shot.lr, shot.lh);
    if (shake > .001) { p.x += (Math.random() - .5) * shake; p.y += (Math.random() - .5) * shake; }
    cam.position.copy(p); cam.fov = shot.fov; cam.lookAt(q); cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] -= shot.sx; cam.projectionMatrix.elements[9] -= shot.sy;                             // lens shift: keeps verticals vertical
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
  }

  // ---- seasons ----
  const now = {}; for (const k of KEYS) now[k] = 0; for (const k of VECS) now[k] = new T.Vector3();
  let sFrom = SEASONS[0], sTo = SEASONS[0], sk = 1, sDur = 1, rush = 0;
  const snap = () => { const o = {}; for (const k of KEYS) o[k] = now[k]; for (const k of VECS) o[k] = now[k].clone(); return o; };
  function weather(dt) {
    sk = Math.min(1, sk + dt / sDur); const t = ease(sk);
    for (const k of KEYS) now[k] = mix(sFrom[k], sTo[k], t);
    for (const k of VECS) now[k].lerpVectors(sFrom[k], sTo[k], t);
    if (sk < 1) { const dip = Math.sin(Math.PI * t); now.night = Math.min(1, now.night + dip * .5); now.sun.y -= dip * .25; }      // the sun goes down and comes up again as months pass
    U.uSunDir.value.copy(now.sun).normalize(); U.uSunCol.value.copy(now.sunCol); U.uZen.value.copy(now.zen); U.uHor.value.copy(now.hor); U.uHorSun.value.copy(now.horSun); U.uAmb.value.copy(now.amb); U.uSea.value.copy(now.sea);
    U.uSun.value = now.suns * ease(U.uSunDir.value.y * 12 + .4); U.uNight.value = now.night; U.uHaze.value = now.haze; U.uCloud.value = now.cloud; U.uWet.value = now.wet; U.uWave.value = now.wave; U.uGlow.value = now.glow; U.uMoon.value = now.moon;
    grade.uniforms.exposure.value = now.exp; grade.uniforms.tint.value.copy(now.tint); for (const l of city.lit) l.value = now.lit * .85; city.wet.visible = now.wet > .02;
  }

  // ---- fireworks and lightning ----
  let nextBurst = 0, festive = 0, bolt = 0, nextBolt = 4, slot = 0; const flash = new T.Vector3();
  const FW = ['#ffd36b', '#ff5a7a', '#6be3ff', '#b58bff', '#7dff9a', '#ff9a3c', '#ffffff'].map(col);
  function burst(p, c, kind = Math.floor(Math.random() * 4)) { const u = city.fw.material.uniforms, i = slot++ % BURSTS; u.uB.value[i].set(p.x, p.y, p.z, U.uTime.value + 1.1); u.uBC.value[i].set(c.x, c.y, c.z, kind + Math.random() * .99); }
  function sky(dt, t) {
    flash.multiplyScalar(Math.exp(-dt * 5));
    if (now.wet > .6 && (nextBolt -= dt) < 0) { nextBolt = 5 + Math.random() * 11; bolt = 1; flash.set(1.1, 1.25, 1.5).multiplyScalar(.5 + Math.random() * .8); api.onThunder?.(); }
    if ((festive > 0 || (now.moon > .8 && sk >= 1 && mode !== 'auction')) && (nextBurst -= dt) < 0) {
      nextBurst = festive > 0 ? .28 + Math.random() * .3 : 1.8 + Math.random() * 4;
      const a = festive > 0 && focusId ? towers[focusId].a + (Math.random() - .5) * .34 : shot.lt + (Math.random() - .5) * 1.1, c = FW[Math.floor(Math.random() * 7)];
      burst(polar(a, 470 + Math.random() * 260, 130 + Math.random() * 110), festive > 0 && Math.random() < .5 && festiveCol ? festiveCol : c); api.onBurst?.(festive > 0 ? 1 : .35); flash.add(c.clone().multiplyScalar(.10));
    }
    festive = Math.max(0, festive - dt); U.uFlash.value.copy(flash);
  }
  let festiveCol = null;

  // ---- one frame ----
  let T0 = 0, blurTo = 0;
  const near = (a, b, dt, s = 5) => a + (b - a) * (1 - Math.exp(-dt * s));
  function step(dt) {
    T0 += dt; U.uTime.value = T0; U.uFlow.value += dt * (1 + rush * 16); rush = near(rush, sk < 1 ? 1 : 0, dt, 3); shake *= Math.exp(-dt * 6);
    if (k < 1) { k = Math.min(1, k + dt / dur); const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; for (const q in to) shot[q] = mix(from[q], to[q], e); }
    weather(dt); sky(dt, T0);
    for (const t of Object.values(towers)) {
      t.grow = near(t.grow, t.growTo, dt, 1.4); t.own = near(t.own, t.ownTo, dt, 2.5); t.dark = near(t.dark, t.darkTo, dt, 2); t.pick = near(t.pick, t.pickTo, dt, 9); t.band = near(t.band, t.bandTo, dt, 4); t.sale = near(t.sale, t.saleTo, dt, 3); t.level = near(t.level || 0, t.levelTo || 0, dt, 7);
      const u = t.u; u.uGrow.value = t.grow; u.uH.value = t.H * t.grow; u.uOwn.value.w = t.own; u.uDark.value = t.dark; u.uPick.value = t.pick; u.uBandOn.value = t.band; u.uLit.value = now.lit; u.uLevel.value = t.level * t.H * t.grow;
      for (const s of t.spin) { s.m.position.y = s.at[1] * t.grow; s.m.material.uniforms.uLift.value = s.m.position.y; s.m.rotation[s.axis] += dt * s.speed * (1 - t.dark); }
      if (t.plume) { t.plume.position.y = t.H * t.grow; t.plume.visible = t.dark < .5; }
      if (t.beams) for (const { q, k } of t.beams) { q.rotation.z = (k ? -1 : 1) * (.32 + .22 * Math.sin(T0 * .35 + k)); q.rotation.x = .18 * Math.cos(T0 * .27 + k * 2); q.position.y = 62 * t.grow; q.visible = t.dark < .5; }
      if (t.arc) { t.arc.position.y = 177 * t.grow; t.arc.visible = t.dark < .5 && Math.sin(T0 * 2.1) + Math.sin(T0 * 5.3) > .4; }
      if (t.rings) for (const r of t.rings) { const f = (T0 * .22 + r.userData.k / 3) % 1; r.scale.setScalar(18 + 60 * f); r.material.uniforms.uA.value = (1 - f) * .22 * (1 - t.dark); r.position.y = 148 * t.grow; }
      t.flag.position.y = t.H * t.grow - 2; t.flag.visible = t.sale > .02; t.flag.material.uniforms.uP.value = t.sale * (.34 + .10 * Math.sin(T0 * 2.4 + t.i)) / (.4 + .6 * now.night); t.flag.rotation.z = .035 * Math.sin(T0 * .6 + t.i); t.flag.rotation.x = .035 * Math.cos(T0 * .5 + t.i);
      t.sign.material.uniforms.uOn.value = (1 - t.dark) * mix(.55, 1, now.night); t.sign.position.y = t.sign.userData.y * t.grow;
    }
    grade.uniforms.blur.value = near(grade.uniforms.blur.value, blurTo, dt, 5); grade.uniforms.bloom.value = mix(.10, .19, now.night);
    place(T0);
  }
  function draw() {
    renderer.info.reset(); if (shadeAge++ > (sk < 1 ? 8 : 900)) { shadeAge = 0; shadows(); }
    mirror.matrixWorld.multiplyMatrices(S, cam.matrixWorld); mirror.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, S); mirror.projectionMatrix.copy(cam.projectionMatrix); for (const i of [1, 5, 9, 13]) mirror.projectionMatrix.elements[i] *= -1; mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    U.uMirror.value = 1; U.uRes.value.set(refl.width, refl.height); city.water.visible = false; const wetWas = city.wet.visible; city.wet.visible = false; for (const o of city.small) o.visible = false; renderer.setRenderTarget(refl); renderer.clear(); renderer.render(scene, mirror);
    U.uMirror.value = 0; U.uRes.value.set(W, HH); city.water.visible = true; city.wet.visible = wetWas; for (const o of city.small) o.visible = full || o === city.small[1]; renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, cam);
    let src = main; for (let i = 0; i < 6; i++) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; pass(down, mips[i]); src = mips[i]; }
    for (let i = 4; i >= 0; i--) { up.uniforms.t.value = src.texture; up.uniforms.u.value = mips[i].texture; up.uniforms.px.value.set(1 / src.width, 1 / src.height); up.uniforms.w.value = 1; pass(up, ups[i]); src = ups[i]; }
    pass(grade, null);
  }

  // ---- what the game calls ----
  const ray = new T.Raycaster(), v2 = new T.Vector2(), boxes = Object.fromEntries(Object.values(towers).map(t => [t.id, t.mesh.geometry.boundingBox])), inv = new T.Matrix4(), hit = new T.Vector3(), pt = new T.Vector3();
  const api = {
    towers, renderer, resize, draw, step, shot, city, now, SEASONS, rts: { refl, main },
    season(q, secs = 0) { shadeAge = 9999; sFrom = secs ? snap() : SEASONS[q % 4]; sTo = SEASONS[q % 4]; sk = secs ? 0 : 1; sDur = secs || 1; if (!secs) weather(0); },
    slide(sx, sy, free = 1) { view = { sx, sy }; room = free; },      // which part of the screen is free of panels, before the next shot
    aim: secs => aim(secs),
    setRich(on) { U.uRich.value = on ? 1 : 0; full = on; main.dispose(); main.samples = on ? 4 : 0; reflScale = on ? .5 : .34; },
    board(secs = 1.6) { mode = 'board'; if (focusId) pan = towers[focusId].a; focusId = null; dolly = 0; orbit = 0; aim(secs); },
    look(m, id, secs = 1.6) { mode = m; if (id !== undefined) focusId = id; orbit = 0; aim(secs); },
    bay(secs = 2.4) { mode = 'bay'; aim(secs); }, title(secs = 0) { mode = 'title'; aim(secs); },
    drag(dx) { if (mode === 'board') { pan = T.MathUtils.clamp(pan - dx * 1.15, -1.62, 1.62); Object.assign(shot, boardShot()); Object.assign(to, shot); k = 1; } else if (mode === 'tower' || mode === 'auction') { orbit = T.MathUtils.clamp((orbit || (mode === 'tower' ? .10 : 0)) - dx * .5, -.42, .42); Object.assign(shot, shots[mode]()); k = 1; } },
    zoom(d) { if (mode !== 'board') return; dolly = T.MathUtils.clamp(dolly + d, 0, 1); Object.assign(shot, boardShot()); k = 1; },
    panTo(id, secs = 1.2) { pan = towers[id].a; mode = 'board'; focusId = null; aim(secs); },
    get mode() { return mode; }, get focus() { return focusId; }, get busy() { return k < 1 || sk < 1; },
    owner(id, color, on = 1) { const t = towers[id]; if (color) t.u.uOwn.value.set(...col(color).toArray(), t.own); t.ownTo = color ? on : 0; },
    sale(id, on) { towers[id].saleTo = on ? 1 : 0; }, dark(id, on) { towers[id].darkTo = on ? 1 : 0; },
    height(id, g, now_) { const t = towers[id]; t.growTo = g; if (now_) t.grow = g; },
    hover(id) { for (const t of Object.values(towers)) t.pickTo = t.id === id ? 1 : 0; },
    bands(id, list, level, edge) {                                    // list: [{ to: 0..1, color }] from the ground up; null turns it off
      const t = towers[id]; if (!list) { t.bandTo = 0; return; }
      const d = t.u.uBand.value.image.data; for (let i = 0; i < 128; i++) { const y = (i + .5) / 128, b = list.find(b => y <= b.to), c = b && col(b.color); d[i * 4] = c ? c.x * 255 : 0; d[i * 4 + 1] = c ? c.y * 255 : 0; d[i * 4 + 2] = c ? c.z * 255 : 0; d[i * 4 + 3] = c ? 255 : 0; }
      t.u.uBand.value.needsUpdate = true; t.bandTo = 1; t.levelTo = level; if (edge) t.u.uEdge.value.copy(col(edge));
    },
    fireworks(secs, color) { festive = secs; nextBurst = 0; festiveCol = color ? col(color) : null; },
    shake(x) { shake = x; }, blur(x) { blurTo = x; }, fade(x) { grade.uniforms.fade.value = x; },
    pick(x, y) {                                                      // x, y in -1..1
      ray.setFromCamera(v2.set(x, y), cam); let best = null, bd = 1e9;
      for (const t of Object.values(towers)) { inv.copy(t.group.matrixWorld).invert(); const r = ray.ray.clone().applyMatrix4(inv), h = r.intersectBox(boxes[t.id], hit); if (h) { const d = h.distanceTo(r.origin); if (d < bd) { bd = d; best = t.id; } } }
      return best;
    },
    screen(id, y = 1) { const t = towers[id]; pt.copy(t.group.position); pt.y += t.H * t.grow * y; const z = pt.clone().applyMatrix4(cam.matrixWorldInverse).z; pt.project(cam); return { x: pt.x, y: pt.y, front: z < 0, near: Math.abs(pt.x) }; },
  };
  weather(0); aim(0);
  return api;
}

// ---------- small parts ----------
function bandTexture() { const t = new T.DataTexture(new Uint8Array(128 * 4), 128, 1, T.RGBAFormat); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t; }
const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
function arcMesh() {
  const g = new T.BufferGeometry(), p = []; for (let s = 0; s < 3; s++) for (let i = 0; i < 24; i++) for (const e of [i, i + 1]) for (const w of [-1, 1]) p.push(e / 24, w, s);
  const ix = []; for (let q = 0; q < 72; q++) { const a = q * 4; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: COMMON + 'varying float vW; void main(){ float t = position.x, s = floor(uTime * 14.) + position.z * 7.; vec3 p = vec3((t - .5) * 26., 9. * sin(t * 3.14) + (h11(floor(t * 23.) + s * 3.1) - .5) * 7. * sin(t * 3.14), (h11(floor(t * 23.) + s * 7.7) - .5) * 6.); vW = position.y; vec4 v = modelViewMatrix * vec4(p, 1.); v.y += position.y * .45; gl_Position = projectionMatrix * v; }', fragmentShader: COMMON + 'varying float vW; void main(){ gl_FragColor = vec4(vec3(.45, .65, 1.) * 1.6 * max(0., 1. - vW * vW), 1.); }', uniforms: U, side: T.DoubleSide, ...add }));
  m.frustumCulled = false; return m;
}
function pulseRing(k) {
  const g = new T.TorusGeometry(1, .012, 6, 72); g.rotateX(Math.PI / 2);
  const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uA; void main(){ gl_FragColor = vec4(vec3(.45, .85, 1.) * uA * 2., 1.); }', uniforms: { uA: { value: 0 } }, ...add })); m.userData.k = k; m.frustumCulled = false; return m;
}
function signSheet(companies, defs) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 2304; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
  companies.forEach((co, i) => {
    const s = defs[i].sign, cx = (i % 2) * 1024 + 512, cy = Math.floor(i / 2) * 256 + 128, text = s.up ? co.name.toUpperCase() : co.name, fam = s.font === 'Anek' ? '"Anek Latin"' : `"${s.font}"`;
    const set = px => { x.font = `${s.font === 'Anek' ? `800 ${px}px` : s.font === 'Oleo Script' ? `700 ${px}px` : `400 ${px}px`} ${fam}, sans-serif`; if (s.wd) x.fontStretch = s.wd >= 112 ? 'expanded' : s.wd <= 88 ? 'condensed' : 'normal'; };
    set(150); const w = x.measureText(text).width; set(Math.min(178, 150 * 960 / w)); x.lineJoin = 'round'; s.aspect = Math.min(1000, x.measureText(text).width + 34) / 1024;
    x.strokeStyle = 'rgba(0,255,0,1)'; x.lineWidth = 9; x.globalCompositeOperation = 'lighter'; x.strokeText(text, cx, cy + 6);             // green: the lit tube around the letters
    x.fillStyle = 'rgb(255,0,0)'; x.fillText(text, cx, cy + 6);                                                                          // red: the letter faces
    x.globalCompositeOperation = 'source-over';
  });
  const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t;
}
function signMesh(tex, i, s) {
  const asp = s.aspect, w = s.w, h = w / (4 * asp), n = s.R ? 24 : 1, pos = [], uv = [], qv = [], ix = [], u0 = (i % 2) * .5 + .25, v1 = 1 - (Math.floor(i / 2) * 256 + 128) / 2304;
  for (let k = 0; k <= n; k++) { const t = k / n - .5; for (const y of [-1, 1]) { if (s.R) { const a = t * w / s.R; pos.push(s.R * Math.sin(a), y * h / 2, s.R * Math.cos(a)); } else pos.push(t * w, y * h / 2, 0); uv.push(u0 + t * .5 * asp, v1 + y * 128 / 2304); qv.push(t, y * .5); } if (k < n) { const a = k * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aQ', new T.Float32BufferAttribute(qv, 2)); g.setIndex(ix);
  const c = col(s.c), m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: COMMON + 'attribute vec2 aQ; varying vec2 vU, vQ; varying vec3 vW; void main(){ vU = uv; vQ = aQ; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: COMMON + 'varying vec2 vU; varying vec3 vW; uniform sampler2D uT; uniform vec3 uC; uniform float uOn, uS, uPlate, uInk; varying vec2 vQ; void main(){ vec4 t = texture2D(uT, vU); float face = t.r, tube = max(0., t.g - t.r * .6); vec2 pq = abs(vQ) * 2.; float plate = uPlate * (1. - smoothstep(.985, 1., pq.x)) * (1. - smoothstep(.78, .80, pq.y)); if (max(max(face, tube), plate) < .03) discard; float f = .93 + .07 * step(.06, fract(sin(floor(uTime * 11.) + uS) * 43.7)); vec3 e = uInk > .5 ? uC * (.55 + .5 * uNight) * face : mix(uC, vec3(1.), .30) * face * 1.7 + uC * tube * 2.6; if (uInk > .5) tube = 0.; if (uInk > .5 && face < .05) discard; gl_FragColor = vec4(air(e * uOn * f + vec3(.012, .013, .018), vW), max(plate * .9, max(face, tube))); }',
    uniforms: { ...U, uT: { value: tex }, uC: { value: c }, uOn: { value: 1 }, uS: { value: i }, uPlate: { value: s.bare ? 0 : 1 }, uInk: { value: s.ink || 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.position.set(s.x || 0, s.y, s.z || 0); m.rotation.y = s.ry || 0; m.userData.y = s.y; m.frustumCulled = false; return m;
}
