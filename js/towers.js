// The skyline. Every company gets a building shaped like what it sells.
// Local axes: x right, y up, +z faces the bay. Units are metres.
import { BufferGeometry, Float32BufferAttribute, Color, Matrix4, Vector3, ShapeUtils, Vector2, Euler, Quaternion } from '../vendor/three.js';

const V = (x, y, z) => new Vector3(x, y, z), TAU = Math.PI * 2;
const lin = {}; const rgb = c => lin[c] ??= new Color(c);

// surface kinds, read by the facade shader
export const glass = (c, gw = 3, gh = 3.7) => ({ k: 0, c, gw, gh, x: 0 });
export const wall = (c, gloss = 0) => ({ k: 1, c, gw: 1, gh: 1, x: gloss });
export const metal = c => ({ k: 2, c, gw: 1, gh: 1, x: 0 });
export const light = (c, power = 2, beat = 0) => ({ k: 3, c, gw: power, gh: beat, x: 0 });
export const punched = (c, wide = .64, gw = 3.2, gh = 3.5) => ({ k: 4, c, gw, gh, x: wide });
export const screen = c => ({ k: 5, c, gw: 1, gh: 1, x: 0 });

// outlines run left to right across the front, then around the back
export const rect = (w, d, r = 0, n = 5) => {
  if (!r) return [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
  const out = [], put = (cx, cz, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.sin(a), cz + r * Math.cos(a)]); } };
  put(w / 2 - r, d / 2 - r, 0); put(w / 2 - r, -d / 2 + r, Math.PI / 2); put(-w / 2 + r, -d / 2 + r, Math.PI); put(-w / 2 + r, d / 2 - r, Math.PI * 1.5);
  return out;
};
const ring = (r, n) => Array.from({ length: n }, (_, i) => [r * Math.sin(TAU * i / n), r * Math.cos(TAU * i / n)]);

export class Geo {
  p = []; n = []; u = []; c = []; m = []; i = []; M = new Matrix4(); stack = [];
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { this.stack.push(this.M.clone()); this.M.multiply(new Matrix4().compose(V(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), V(s, s, s))); return this; }
  up() { this.M = this.stack.pop(); return this; }
  v(p, n, u, w, s) {
    const q = p.clone().applyMatrix4(this.M), m = n.clone().transformDirection(this.M), c = rgb(s.c);
    this.p.push(q.x, q.y, q.z); this.n.push(m.x, m.y, m.z); this.u.push(u, w); this.c.push(c.r, c.g, c.b); this.m.push(s.k, s.gw, s.gh, s.x);
    return this.p.length / 3 - 1;
  }
  // walls through a stack of outlines. rings: [{ y, pts }]. smooth: rounded walls share normals
  loft(rings, s, { smooth = false, mat, seam = true } = {}) {
    const N = rings[0].pts.length, at = (r, i) => V(r.pts[(i + N) % N][0], r.y, r.pts[(i + N) % N][1]), y0 = rings[0].y;
    const wide = rings.reduce((a, b) => (len(a.pts) > len(b.pts) ? a : b)), edge = i => at(wide, i).distanceTo(at(wide, i + 1));
    const us = [0]; let whole = 0;
    for (let i = 0; i < N; i++) { const g = s.gw, e = edge(i); whole += e; us.push(us[i] + (smooth ? e : Math.max(1, Math.round(e / g)) * g)); }
    if (smooth) { const k = Math.max(3, Math.round(whole / s.gw)) * s.gw / whole; for (let i = 0; i <= N; i++) us[i] *= k; }
    const nor = (j, i) => {
      const a = rings[Math.max(0, j - 1)], b = rings[Math.min(rings.length - 1, j + 1)], T = at(rings[j], i + 1).sub(at(rings[j], i - 1));
      if (T.lengthSq() < 1e-6) return V(0, b.y >= a.y ? 1 : -1, 0);
      return T.cross(at(b, i).sub(at(a, i))).normalize();
    };
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) {
      const A = rings[j], B = rings[j + 1], a = at(A, i), b = at(A, i + 1), c = at(B, i + 1), d = at(B, i), m = mat ? mat(j, i) : s;
      let na, nb, nc, nd;
      if (smooth) { na = nor(j, i); nb = nor(j, i + 1); nc = nor(j + 1, i + 1); nd = nor(j + 1, i); }
      else { const T = b.clone().sub(a); na = nb = nc = nd = (T.lengthSq() < 1e-6 ? c.clone().sub(d) : T).cross(d.clone().sub(a)).normalize(); }
      const k = this.v(a, na, us[i], A.y - y0, m); this.v(b, nb, us[i + 1], A.y - y0, m); this.v(c, nc, us[i + 1], B.y - y0, m); this.v(d, nd, us[i], B.y - y0, m);
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    return this;
  }
  cap(pts, y, s, down = false) {
    const flat = pts.map(p => new Vector2(p[0], -p[1])), tri = ShapeUtils.triangulateShape(flat, []), n = V(0, down ? -1 : 1, 0), k = this.p.length / 3;
    for (const p of pts) this.v(V(p[0], y, p[1]), n, p[0], p[1], s);
    const ccw = ShapeUtils.area(flat) > 0;
    for (const t of tri) { const o = ccw !== down ? t : [t[0], t[2], t[1]]; this.i.push(k + o[0], k + o[1], k + o[2]); }
    return this;
  }
  prism(pts, y0, y1, s, top = wall('#5d5a58'), smooth = false) { this.loft([{ y: y0, pts }, { y: y1, pts }], s, { smooth }); if (top) this.cap(pts, y1, top); return this; }
  box(w, h, d, s, x = 0, y = 0, z = 0, ry = 0) { this.at(x, y, z, ry).prism(rect(w, d), 0, h, s, s); return this.cap(rect(w, d), 0, s, true).up(); }
  lathe(profile, seg, s, opt) { return this.loft(profile.map(([r, y]) => ({ y, pts: ring(Math.max(r, .001), seg) })), s, { smooth: true, ...opt }); }
  ball(r, x, y, z, s, seg = 20) { this.at(x, y, z); const n = Math.ceil(seg / 2); this.lathe(Array.from({ length: n + 1 }, (_, i) => [r * Math.sin(Math.PI * i / n), -r * Math.cos(Math.PI * i / n)]), seg, s); return this.up(); }
  disc(r, y, s, seg = 40, down) { return this.cap(ring(r, seg), y, s, down); }
  tube(path, r, s, { closed = false, seg = 8 } = {}) {
    const n = path.length, P = path.map(p => V(...p)), dir = i => { const a = closed ? P[(i - 1 + n) % n] : P[Math.max(0, i - 1)], b = closed ? P[(i + 1) % n] : P[Math.min(n - 1, i + 1)]; return b.clone().sub(a).normalize(); };
    let side = V(0, 1, 0).cross(dir(0)); if (side.lengthSq() < .01) side = V(1, 0, 0); side.normalize();
    const base = this.p.length / 3, m = closed ? n + 1 : n;
    for (let j = 0; j < m; j++) {
      const i = j % n, d = dir(i); side.sub(d.clone().multiplyScalar(side.dot(d))).normalize(); const o = d.clone().cross(side), rr = typeof r === 'function' ? r(j / (m - 1)) : r;
      for (let k = 0; k <= seg; k++) { const a = TAU * k / seg, q = side.clone().multiplyScalar(Math.cos(a)).add(o.clone().multiplyScalar(Math.sin(a))); this.v(P[i].clone().add(q.clone().multiplyScalar(rr)), q, k / seg, j, s); }
    }
    for (let j = 0; j < m - 1; j++) for (let k = 0; k < seg; k++) { const a = base + j * (seg + 1) + k, b = a + seg + 1; this.i.push(a, a + 1, b + 1, a, b + 1, b); }
    return this;
  }
  hoop(R, r, s, x, y, z, flat = false, seg = 48) { return this.tube(Array.from({ length: seg }, (_, i) => { const a = TAU * i / seg; return flat ? [x + R * Math.sin(a), y, z + R * Math.cos(a)] : [x + R * Math.sin(a), y + R * Math.cos(a), z]; }), r, s, { closed: true }); }
  // a flat shape drawn face-on, given thickness
  slab(shape, depth, face, side, y = 0) {
    const flat = shape.map(p => new Vector2(...p)), tri = ShapeUtils.triangulateShape(flat, []), ccw = ShapeUtils.area(flat) > 0;
    for (const f of [1, -1]) {
      const k = this.p.length / 3; for (const p of shape) this.v(V(p[0], p[1] + y, f * depth / 2), V(0, 0, f), p[0] * f + 60, p[1], face);
      for (const t of tri) { const o = ccw === (f > 0) ? t : [t[0], t[2], t[1]]; this.i.push(k + o[0], k + o[1], k + o[2]); }
    }
    const S = ccw ? shape : [...shape].reverse();
    S.forEach((a, i) => { const b = S[(i + 1) % S.length], n = V(b[1] - a[1], a[0] - b[0], 0).normalize(), k = this.p.length / 3, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.v(V(a[0], a[1] + y, depth / 2), n, 0, a[1], side); this.v(V(b[0], b[1] + y, depth / 2), n, 0, b[1], side); this.v(V(b[0], b[1] + y, -depth / 2), n, depth, b[1], side); this.v(V(a[0], a[1] + y, -depth / 2), n, depth, a[1], side);
      this.i.push(k, k + 2, k + 1, k, k + 3, k + 2); });
    return this;
  }
  build() {
    const g = new BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['aUv', this.u, 2], ['aCol', this.c, 3], ['aMat', this.m, 4]]) g.setAttribute(k, new Float32BufferAttribute(a, n));
    g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
const len = pts => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const ROOF = wall('#6b6763'), DARK = wall('#23262b');

// each returns { H, spin?: [{ geo, at, axis, speed }], sign, steam?, beams?, arcs?, pulse? }
export const TOWERS = {
  goti(g) {                                                           // a codd-neck soda bottle, marble and all
    const G = glass('#8fe0c4', 2.9, 3.6), rim = wall('#d9fff0', 1);
    g.lathe([[19, 0], [22, 5], [22, 33]], 48, G); g.lathe([[22, 57], [22, 72], [21, 79], [18, 87], [13.4, 95], [9.6, 101]], 48, G);
    g.lathe([[22, 33], [23.2, 34], [23.2, 56], [22, 57]], 48, wall('#fff6e2', .4));
    g.hoop(23.4, .5, light('#ff5a3c', 2.4), 0, 35, 0, true); g.hoop(23.4, .5, light('#ff5a3c', 2.4), 0, 55, 0, true);
    g.lathe([[9.6, 101], [7.6, 103.5], [7.6, 105], [9, 107]], 32, rim); g.disc(9, 107, rim);
    for (let i = 0; i < 14; i++) { const a = TAU * i / 14, P = [[9, 107], [11.8, 111], [12.3, 116], [11.8, 121], [8.6, 125]].map(([r, y]) => [r * Math.sin(a), y, r * Math.cos(a)]); g.tube(P, .42, rim, { seg: 6 }); }
    g.ball(8.3, 0, 116, 0, light('#3df0d0', 2.2, 2), 28);
    g.lathe([[8.6, 125], [7.8, 128], [7.8, 139]], 32, G); g.lathe([[7.8, 139], [10.2, 139.6], [10.6, 142], [10.2, 146], [8.6, 146.6]], 32, rim); g.disc(8.6, 146.6, rim);
    return { H: 147, sign: { font: 'Oleo Script', c: '#e3170f', w: 36, y: 45, R: 23.8, bare: 1, ink: 1 } };
  },
  dabba(g) {                                                          // a four-tier tiffin
    const M = metal('#dfe5ea');
    for (let i = 0; i < 4; i++) { const y = i * 29; g.lathe([[23, y], [24, y + 2.4], [24, y + 25]], 48, punched('#c3cbd2', .8, 3, 4.5)); g.lathe([[24, y + 25], [25.6, y + 25.8], [25.6, y + 28.4], [23, y + 29]], 48, M); }
    g.lathe([[23, 116], [25.4, 117], [25.4, 119], [23, 123], [16, 127], [7, 129], [0, 129.4]], 48, M);
    for (const s of [-1, 1]) { g.tube([[s * 28, 3, 0], [s * 28, 126, 0]], 1.4, M); for (let i = 0; i < 4; i++) g.box(5, 6, 5, M, s * 26.8, i * 29 + 23, 0); }
    g.tube(Array.from({ length: 21 }, (_, i) => { const a = Math.PI * i / 20; return [-28 * Math.cos(a), 126 + 22 * Math.sin(a), 0]; }), t => 1.4 + 1.6 * Math.max(0, 1 - Math.abs(t - .5) * 5), M);
    for (let i = 0; i < 4; i++) g.hoop(25.9, .35, light('#ffc36b', 1.6), 0, i * 29 + 27.1, 0, true);
    return { H: 148, sign: { font: 'Bungee', c: '#ffcf4d', w: 38, y: 72, R: 26 } };
  },
  dawai(g) {                                                          // a capsule
    const at = [[15, 0], [18.8, 5], [20.6, 11], [21, 17]];
    g.lathe([...at, [21, 74]], 48, punched('#f4f1ea', .97, 3.4, 4.1)); g.lathe([[21, 74], [21.7, 74.4], [21.7, 77], [21, 77.4]], 48, metal('#e8ecef'));
    g.lathe([[21, 77.4], [21, 126]], 48, punched('#ef5a4c', .97, 3.4, 4.1)); g.lathe([[21, 126], [20.4, 132], [18.4, 138], [15, 143.4], [10, 147.4], [5, 149.4], [0, 150]], 48, wall('#ef5a4c', 1));
    return { H: 150, sign: { font: 'Anek', c: '#ffffff', w: 32, y: 129.6, R: 21.6, wd: 118, bare: 1 } };
  },
  loha(g) {                                                           // an I-beam with the furnace still on
    const I = [[-24, 18], [24, 18], [24, 9.5], [5, 9.5], [5, -9.5], [24, -9.5], [24, -18], [-24, -18], [-24, -9.5], [-5, -9.5], [-5, 9.5], [-24, 9.5]];
    g.at(0, 0, 0, Math.PI / 2); g.prism(I, 0, 158, punched('#a8442b', .72, 3.2, 4), metal('#7d5a4d'));
    for (const x of [-6.1, 6.1]) for (const z of [-8.4, 8.4]) g.box(1.3, 156, 1.3, light('#ff6414', 3, 1), x, 1, z);
    for (let y = 26; y < 158; y += 26) g.prism(I.map(([x, z]) => [x * 1.015, z * 1.02]), y, y + 1.6, metal('#6f3a2a'), metal('#6f3a2a'));
    g.box(26, 7, 13, DARK, 0, 158, 0); g.box(23, .6, 10, light('#ffa52e', 4.5, 1), 0, 165.2, 0);
    g.up();
    return { H: 166, sparks: [0, 166, 0], sign: { font: 'Anek', c: '#ff7a2a', w: 35, y: 143, z: 24.6, wd: 125, up: 1 } };
  },
  kulhad(g) {                                                         // a clay cup of chai
    const C = punched('#b9633c', .5, 3.6, 4.6);
    g.lathe([[17, 0], [18.3, 8], [20, 30], [22, 58], [24, 82]], 48, C); g.lathe([[24, 82], [25.4, 83], [25.2, 85.4], [25.6, 87.6], [25.2, 90], [26, 92.4], [27, 104], [27.8, 107], [27.4, 109], [25.8, 109.4], [25, 107], [24.4, 101]], 48, wall('#c46f46'));
    g.disc(24.6, 101, light('#b9662f', .75), 48); g.hoop(20.4, .4, light('#ffb15e', 1.6), 0, 30, 0, true);
    return { H: 109, steam: [0, 108, 0], sign: { font: 'Yatra One', c: '#fff0cf', w: 34, y: 95.6, R: 27, bare: 1 } };
  },
  kabootar(g) {                                                       // a mast with a view
    g.prism(rect(46, 36, 6), 0, 15, glass('#c8d6e6', 3.3, 5), ROOF, false); g.lathe([[8, 15], [5.6, 34], [4.3, 80], [4, 150]], 24, wall('#dfe3e6'));
    g.lathe([[4, 131], [15, 138], [18.6, 143]], 40, metal('#cdd6df')); g.lathe([[18.6, 143], [19.6, 151]], 40, glass('#bfe3ff', 2.6, 4)); g.lathe([[19.6, 151], [17, 154.5], [5, 158], [3.4, 168]], 40, metal('#cdd6df'));
    g.lathe([[3.4, 168], [9.6, 172]], 32, metal('#cdd6df')); g.lathe([[9.6, 172], [10.2, 178]], 32, glass('#bfe3ff', 2.4, 3)); g.lathe([[10.2, 178], [2.2, 182]], 32, metal('#cdd6df'));
    for (let i = 0; i < 6; i++) g.lathe([[1.9 - i * .25, 182 + i * 8], [1.65 - i * .25, 190 + i * 8]], 12, wall(i % 2 ? '#f5f5f5' : '#e23b34'));
    g.ball(1.5, 0, 231, 0, light('#ff2a20', 7, 3), 12);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; g.at(5 * Math.sin(a), 112 + i * 4, 5 * Math.cos(a), a, -.25).lathe([[.5, 0], [2.2, 1.1], [3.2, 2.4]], 16, wall('#fafafa')).up(); }
    return { H: 232, pulse: [0, 148, 0], sign: { font: 'Anek', c: '#6fd0ff', w: 40, y: 20, z: 17, wd: 100 } };
  },
  chakki(g) {                                                         // millstones, the top one still turning
    const st = punched('#b3aa99', .34, 3.4, 5.6); let y = 0; const spin = new Geo();
    [[0, 0], [4, 2], [-3.5, -2], [2.5, 3]].forEach(([x, z], i) => { g.at(x, 0, z); g.lathe([[22.6, y], [24.6, y + 1.8], [24.6, y + 18.2], [22.6, y + 20]], 48, st); g.disc(22.6, y + 20, wall('#9c9484'), 48); if (i) g.disc(22.6, y, wall('#6d675c'), 48, true); g.up(); g.lathe([[17, y + 20], [17, y + 24.5]], 40, glass('#ffd9a0', 2.6, 4.5)); y += 24.5; });
    spin.lathe([[22.6, 0], [24.6, 1.8], [24.6, 14], [22.6, 16]], 48, st).disc(22.6, 16, wall('#a89f8e'), 48).disc(22.6, 0, wall('#6d675c'), 48, true);
    for (let i = 0; i < 12; i++) spin.at(0, 16, 0, TAU * i / 12).box(1.1, .5, 15, wall('#756e61'), 0, 0, 13.5).up();
    spin.lathe([[4.5, 16.2], [4.5, 17]], 24, DARK).disc(4.5, 17, light('#ffbe6a', 1.2), 24); spin.at(16, 16, 0).lathe([[1.6, 0], [1.3, 15], [1.9, 17], [0, 18]], 14, wall('#8a5a35')).up();
    return { H: y + 33, spin: [{ geo: spin, at: [0, y, 0], axis: 'y', speed: .22 }], sign: { font: 'Baloo', c: '#ffdc7a', w: 40, y: 59, x: -3.5, z: -2, R: 25.6 } };
  },
  sitara(g) {                                                         // a picture palace
    const C = c => punched(c, .52, 3.4, 4.4), red = wall('#b5282f'), bands = (w, d, r, y0, y1) => { for (let y = y0; y <= y1; y += 4.4) g.prism(rect(w + 1.6, d + 1.6, r + .8), y, y + .7, red, red, false); };
    [[60, 38, 9, 0, 26.4], [46, 32, 8, 26.4, 61.6], [31, 26, 7, 61.6, 88], [17, 17, 5, 88, 101.2]].forEach(([w, d, r, a, b], i) => { g.prism(rect(w, d, r), a, b, C('#efdfb8'), wall('#d8c79f')); if (i < 3) bands(w, d, r, b - 4.4, b); });
    for (let i = -3; i <= 3; i++) g.box(1.5, 34 - Math.abs(i) * 5, 2, wall('#f5e8c8'), i * 4.2, 27, 17);
    g.box(4.6, 72, 11, red, 0, 20, 21); for (const s of [-1, 1]) for (let y = 22; y < 91; y += 2.5) g.ball(.55, s * 2.6, y, 26.2, light('#ffd67a', 4, 4), 6);
    g.box(44, 2.2, 12, red, 0, 8, 24); for (let x = -21; x <= 21; x += 2.1) g.ball(.5, x, 8, 30.1, light('#ffe6a8', 4, 4), 6); g.box(41, 6.2, .6, light('#fff0cf', .55), 0, 10.6, 28);
    const star = Array.from({ length: 10 }, (_, i) => { const a = TAU * i / 10, r = i % 2 ? 4.2 : 10.5; return [r * Math.sin(a), r * Math.cos(a) + 112]; }); g.slab(star, 2.6, light('#ffcf52', 2.6, 2), light('#ff9d2e', 2)); g.box(1, 6, 1, metal('#ccc'), 0, 101, 0);
    return { H: 122, beams: [[-19, 62, 6], [19, 62, 6]], sign: { font: 'Limelight', c: '#ff4a3a', w: 38, y: 13.6, z: 28.7, up: 1, bare: 1 } };
  },
  imarat(g) {                                                         // raw concrete, never quite finished
    const crane = new Geo(), con = ['#a7a198', '#b7b0a5', '#98938b']; let y = 0;
    for (let i = 0; i < 8; i++) { const w = i % 2 ? 30 : 44, d = i % 2 ? 40 : 28, h = 14.5; g.at((i * 7 % 5 - 2) * 1.8, 0, (i * 3 % 5 - 2) * 1.5); g.prism(rect(w, d), y, y + h, punched(con[i % 3], .58, 4.2, 4.8), wall('#8d887f')); g.cap(rect(w, d), y, wall('#6e6a63'), true); g.prism(rect(w + 1.4, d + 1.4), y + h - 1.2, y + h, wall('#8d877d'), wall('#8d877d')); g.up(); y += h + (i < 7 ? 1.6 : 0); if (i < 7) g.prism(rect(22, 20), y - 1.6, y, wall('#5b5751'), null); }
    for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) g.box(.35, 5, .35, metal('#a5603a'), -16 + i * 5.2, y, -10 + j * 9);
    const Y = wall('#f2b632'); for (const [a, b] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) g.box(.42, 34, .42, Y, 8 + a, y, -4 + b); for (let k = 0; k < 11; k++) g.box(2.5, .3, 2.5, Y, 8, y + 1 + k * 3, -4);
    crane.box(3.4, 3, 3.4, Y, 0, -1, 0).box(56, .5, .5, Y, 16, 2.6, -1).box(56, .5, .5, Y, 16, 2.6, 1).box(50, .5, .5, Y, 14, 4.6, 0).box(7, 4, 3, wall('#77736c'), -13, 0, 0); for (let k = 0; k < 14; k++) crane.box(.3, 2.2, 2.2, Y, -8 + k * 3.8, 2.6, 0);
    crane.box(.16, 24, .16, DARK, 34, -21, 0).box(5, 2.4, 2.4, wall('#c7c1b6'), 34, -23.4, 0).ball(.8, 43.5, 3.8, 0, light('#ff2a20', 7, 3), 10).ball(.7, 0, 5.6, 0, light('#ff2a20', 7, 3), 10);
    return { H: y + 40, spin: [{ geo: crane, at: [8, y + 34, -4], axis: 'y', speed: .06 }], sign: { font: 'Anek', c: '#ffe08a', w: 38, y: 88, z: 21.4, wd: 88, up: 1 } };
  },
  jugaad(g) {                                                         // server racks, stacked by eye
    let y = 0; [[0, 0, 0], [3, .22, 1], [-3, -.16, 2], [2, .3, 0], [-2, -.05, 1], [1, .42, 2]].forEach(([x, a, k], i) => {
      const s = 34 - i * 1.4, h = 25, led = light(['#35d6ff', '#8f7bff', '#ff62b4'][k], 2.4); g.at(x, y, -x * .6, a);
      g.prism(rect(s, s), 0, h, i === 3 ? screen('#48c8ff') : glass(['#6f8fd6', '#7a83d8', '#5fa3d0'][k], 2.8, 3.6), DARK); if (i) g.cap(rect(s, s), 0, DARK, true);
      for (const [px, pz] of rect(s + .5, s + .5)) g.box(.55, h, .55, led, px, 0, pz); for (const e of [0, h]) { g.box(s, .5, .5, led, 0, e, s / 2 + .2); g.box(.5, .5, s, led, s / 2 + .2, e, 0); g.box(.5, .5, s, led, -s / 2 - .2, e, 0); }
      g.up(); y += h + 1.5; g.prism(rect(20, 20), y - 1.5, y, DARK, null);
    });
    for (let i = 0; i < 4; i++) g.tube([[-6 + i * 4, y, -3], [-6 + i * 4, y + 9 + i * 3, -3]], .22, metal('#ddd'), { seg: 5 });
    return { H: y + 4, sign: { font: 'Righteous', c: '#7fe9ff', w: 30, y: 39, x: 6.8, z: 14.9, ry: .22, up: 1 } };
  },
  jhumka(g) {                                                         // an earring big enough to see from the sea
    const gold = metal('#f3c258'), G = glass('#f2d08a', 2.6, 3.6);
    g.lathe([[17, 0], [14, 6], [12.4, 20], [12, 60], [12.6, 92]], 40, G); g.lathe([[12, 92], [27, 91.4], [27.6, 93]], 48, gold); g.disc(27, 91.3, light('#ffc46a', 1.5), 48, true);
    g.lathe([[27.6, 93], [28, 97]], 48, gold); g.lathe([[28, 97], [27, 107], [23.4, 118], [17, 127]], 48, punched('#eab54c', .42, 3.4, 4)); g.lathe([[17, 127], [9, 132.4], [5, 134]], 40, gold);
    g.hoop(28.3, .8, light('#ff4f7a', 2), 0, 97.4, 0, true); g.hoop(23.7, .6, light('#ff4f7a', 2), 0, 118.2, 0, true);
    for (let i = 0; i < 30; i++) { const a = TAU * i / 30, l = i % 2 ? 5 : 3; g.tube([[26.6 * Math.sin(a), 91.4, 26.6 * Math.cos(a)], [26.6 * Math.sin(a), 91.4 - l, 26.6 * Math.cos(a)]], .16, gold, { seg: 4 }); g.ball(1.45, 26.6 * Math.sin(a), 90 - l, 26.6 * Math.cos(a), light('#ffe6c4', 1.8), 10); }
    g.ball(5, 0, 138, 0, gold, 20); g.lathe([[2, 142.6], [8.6, 144], [6.4, 149], [2, 151.4]], 28, gold); g.hoop(6.4, .9, gold, 0, 159, 0);
    return { H: 166, sign: { font: 'Rozha One', c: '#ffd98a', w: 28, y: 52, R: 13.6 } };
  },
  bijli(g) {                                                          // the bolt itself
    const B = [[-24, 0], [2, 0], [27, 104], [7.5, 104], [22, 176], [-6, 176], [-23, 78], [-6, 78]];
    g.slab(B, 20, glass('#8aa7c9', 3, 3.9), metal('#40516a')); for (const z of [-10.4, 10.4]) g.tube(B.map(([x, y]) => [x, y, z]), .75, light('#ffe14a', 3.4, 1), { closed: true, seg: 6 });
    return { H: 178, arcs: [[8, 177, 0], [16, 177, 0]], sign: { font: 'Anek', c: '#fff27a', w: 21, y: 91, x: 1, z: 11, wd: 84 } };
  },
  toofan(g) {                                                         // a front wheel the size of a building
    const w = new Geo(), chrome = metal('#eef2f5');
    g.prism(rect(38, 24, 5), 0, 92, glass('#d9a09a', 3, 3.7), ROOF); for (let y = 18; y < 92; y += 18.5) g.prism(rect(39, 25, 5.4), y, y + 1.1, wall('#c8332b', 1), wall('#c8332b'));
    for (const z of [-8.6, 8.6]) { g.tube([[-13, 90, z], [0, 126, z]], 1.7, chrome); g.tube([[13, 90, z], [0, 126, z]], 1.7, chrome); } g.tube([[0, 126, -9.4], [0, 126, 9.4]], 2.4, chrome);
    w.hoop(29, 3.8, wall('#1d1f24'), 0, 0, 0, false, 64).hoop(25, .9, light('#ff4436', 3), 0, 0, 1.6, false, 64).hoop(25, .9, light('#ff4436', 3), 0, 0, -1.6, false, 64).hoop(24, 1.2, chrome, 0, 0, 0, false, 64);
    for (let i = 0; i < 20; i++) { const a = TAU * i / 20, b = a + (i % 2 ? .3 : -.3); w.tube([[4 * Math.sin(b), 4 * Math.cos(b), i % 2 ? 2.4 : -2.4], [24 * Math.sin(a), 24 * Math.cos(a), 0]], .3, chrome, { seg: 5 }); }
    w.at(0, 0, -4, 0, Math.PI / 2).lathe([[0, 0], [4.6, .01], [4.6, 8], [0, 8.01]], 24, chrome).up();
    return { H: 159, spin: [{ geo: w, at: [0, 126, 0], axis: 'z', speed: -.35 }], sign: { font: 'Bungee', c: '#ff6a5c', w: 35, y: 64.5, z: 13.2 } };
  },
  resham(g) {                                                         // yarn, twisted on its spool
    const wood = wall('#c08a50', .4), silk = ['#e0408f', '#ff86bf', '#b02a86', '#ff9d5c'], P = rect(33, 33, 6, 4), n = 40, rings = [];
    for (let j = 0; j <= n; j++) { const t = j / n, a = t * 1.9, s = 1 - .1 * Math.sin(t * Math.PI); rings.push({ y: 7 + t * 138, pts: P.map(([x, z]) => [(x * Math.cos(a) + z * Math.sin(a)) * s, (z * Math.cos(a) - x * Math.sin(a)) * s]) }); }
    g.lathe([[23, 0], [25, 1], [25, 6], [23, 7]], 48, wood).disc(23, 7, wood, 48); g.loft(rings, glass('#fff', 2.1, 5.2), { smooth: true, mat: (j, i) => glass(silk[Math.floor(i / 5) % 4], 2.1, 5.2) });
    g.lathe([[21, 145], [24, 146], [24, 151], [21, 152]], 48, wood).disc(21, 145, wood, 48, true).disc(21, 152, wood, 48); g.lathe([[5, 152], [5, 158], [3.6, 159]], 20, wood).disc(3.6, 159, wood, 20);
    g.hoop(25.3, .5, light('#ff7ab8', 2.2), 0, 6.2, 0, true); g.hoop(24.3, .5, light('#ff7ab8', 2.2), 0, 146.4, 0, true);
    return { H: 159, sign: { font: 'Rozha One', c: '#ffb3d6', w: 36, y: 13, R: 25.9 } };
  },
  kesar(g) {                                                          // a cross in plan, a crocus on top
    const a = 8.5, b = 23, P = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]], W = wall('#a05fe0', .6), cross = light('#ff3b3b', 2.6);
    g.prism(P, 0, 104, punched('#f6f2ee', .8, 3.3, 3.9), wall('#d9d4cf')); g.lathe([[13, 104], [15, 107], [15, 109]], 40, wall('#efe9e4')).disc(15, 109, wall('#8fbf7a'), 40);
    for (let k = 0; k < 6; k++) { const n = 8, m = 6, rows = []; g.at(0, 0, 0, TAU * k / 6 + (k % 2) * .06);
      for (let j = 0; j <= n; j++) { const t = j / n, w = 9.4 * Math.sin(Math.PI * (.12 + .88 * t) ** .8) ** .7 * (t > .98 ? .05 : 1), r = 7 + 14 * Math.sin(t * 1.9) * (k % 2 ? .86 : 1.05), y = 108 + 33 * t ** .92; rows.push(Array.from({ length: m + 1 }, (_, i) => { const u = i / m * 2 - 1; return V(u * w, y - 1.2 * u * u, r - 2.6 * u * u); })); }
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], nn = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize(), o = q.map(p => g.v(p, nn, 0, 0, W)); g.i.push(o[0], o[1], o[2], o[0], o[2], o[3], o[0], o[2], o[1], o[0], o[3], o[2]); }
      g.tube([...rows.map(r => r[0].toArray()), ...rows.slice().reverse().map(r => r[m].toArray())], .32, light('#d49bff', 2), { seg: 5 }); g.up(); }
    for (let k = 0; k < 3; k++) { const q = TAU * k / 3; g.tube(Array.from({ length: 7 }, (_, i) => [i * i * .16 * Math.sin(q), 109 + i * 5.4, i * i * .16 * Math.cos(q)]), t => .7 + 1.1 * t ** 4, light('#ff7a1c', 3.4, 1), { seg: 7 }); }
    g.box(4.2, 13, .8, cross, 0, 84, 23.4).box(13, 4.2, .8, cross, 0, 88.4, 23.4);
    return { H: 143, sign: { font: 'Anek', c: '#ff9a4d', w: 40, y: 14, z: 25.4, wd: 100, up: 1 } };
  },
  pushpak(g) {                                                        // a tail fin
    const n = 26, foil = [], rings = []; for (let i = 0; i < n; i++) { const t = i / n, a = TAU * t; const x = Math.cos(a - Math.PI) * .5, th = .5 * Math.sin(a) * (1 - .55 * (x + .5)); foil.push([x, th]); }
    for (let j = 0; j <= 28; j++) { const t = j / 28, c = 52 - 25 * t, w = 15 - 8 * t, x = 27 * t ** 1.05 - 6; rings.push({ y: t * 166, pts: foil.map(([a, b]) => [a * c + x, b * w]) }); }
    const col = j => { const t = j / 28; return t > .56 && t < .63 ? '#ff8a2a' : t >= .63 ? '#2f49c9' : '#f3f5f7'; };
    g.at(0, 0, 0, -.35).loft(rings, glass('#f3f5f7', 3, 3.8), { smooth: true, mat: j => (j / 28 > .56 ? punched(col(j), .3, 3, 3.8) : glass('#f3f5f7', 3, 3.8)) }).cap(rings[28].pts, 166, wall('#2f49c9')); g.ball(1, 21, 167.6, 0, light('#ff2a20', 7, 3), 10); g.up();
    return { H: 168, sign: { font: 'Righteous', c: '#ffa352', w: 34, y: 60, x: 2.6, z: 9.6, ry: -.31 } };
  },
  rangoli(g) {                                                        // a tin of paint, badly opened
    const cols = ['#ff4d8d', '#ffb81c', '#18b7c9', '#ff6a2b', '#7a5cff'], M = metal('#d9dee2');
    g.lathe([[21.4, 0], [22, 2], [22, 128]], 60, punched('#f7f4ee', .74, 3.5, 4)); g.lathe([[22, 128], [24.4, 129], [24.4, 133], [22.6, 134], [21.4, 131]], 60, M); g.disc(21.6, 131, wall('#ff4d8d', 1), 60);
    const fall = [64, 38, 86, 30, 56, 98, 42, 72, 34, 80, 48, 90, 36, 60, 44]; fall.forEach((L, i) => { const a0 = TAU * i / 15, rows = [], hw = .17 + .035 * (i * 7 % 3), n = 14, m = 6, s = wall(cols[i % 5], 1);
      for (let j = 0; j <= n; j++) { const t = j / n, e = t > .82 ? Math.sqrt(Math.max(0, 1 - ((t - .82) / .18) ** 2)) : 1, w = hw * (1.25 - .45 * Math.min(1, t * 3) + (t > .7 ? .16 : 0)) * e; rows.push(Array.from({ length: m + 1 }, (_, k) => { const u = k / m * 2 - 1, r = 22.15 + 1.25 * Math.sqrt(Math.max(0, 1 - u * u)) * (t > .7 ? 1.5 : 1), a = a0 + u * w; return [V(r * Math.sin(a), 129.6 - t * L, r * Math.cos(a)), V(Math.sin(a + u * .5), 0, Math.cos(a + u * .5))]; })); }
      for (let j = 0; j < n; j++) for (let k = 0; k < m; k++) { const o = [rows[j + 1][k], rows[j + 1][k + 1], rows[j][k + 1], rows[j][k]].map(([p, nn]) => g.v(p, nn, 0, 0, s)); g.i.push(o[0], o[1], o[2], o[0], o[2], o[3]); } });
    g.tube(Array.from({ length: 25 }, (_, i) => { const a = Math.PI * i / 24; return [-24.6 * Math.cos(a), 128 + 24 * Math.sin(a), 7 * Math.sin(a)]; }), .55, M, { seg: 6 });
    return { H: 153, sign: { font: 'Baloo', c: '#ff4d8d', w: 38, y: 17, R: 22.9 } };
  },
  pathshala(g) {                                                      // set texts, and a cap for passing them
    const cov = ['#1f7a8c', '#d1495b', '#edae49', '#3b6fb6', '#7b4b94', '#e4572e']; let y = 0;
    cov.forEach((c, i) => { const w = 46 - i * 2, d = 33 - i, h = 15.5 + (i * 5 % 3) * 1.6, C = wall(c, .5); g.at((i % 2 ? 2 : -2), 0, 0, [0, .17, -.12, .24, -.2, .08][i]);
      g.prism(rect(w, d), y, y + 1.3, C, C).cap(rect(w, d), y, C, true).prism(rect(w, d), y + h - 1.3, y + h, C, C).cap(rect(w, d), y + h - 1.3, C, true); g.at(1.6, 0, 0).prism(rect(w - 4, d - 3), y + 1.3, y + h - 1.3, punched('#f7edd6', .985, 3.4, 3.2), null).up();
      g.at(-w / 2, 0, 0).loft([{ y, pts: rect(2.6, d, 1.2) }, { y: y + h, pts: rect(2.6, d, 1.2) }], C, { smooth: true }).cap(rect(2.6, d, 1.2), y + h, C).up(); g.up(); y += h; });
    g.box(3.2, y - 6, .4, light('#ff3d3d', 1.3), 12, 6, 17.6);
    g.lathe([[9, y], [10, y + 7]], 28, DARK); g.at(0, y + 7, 0, .78).box(31, 1.3, 31, wall('#1a1c22', .6)).up(); g.ball(1.2, 0, y + 9, 0, light('#ffcc4a', 2), 10); g.tube([[0, y + 8.6, 0], [18, y + 8.7, 8], [19, y + 6, 8.6], [19, y - 4, 8.6]], .35, light('#ffcc4a', 2), { seg: 5 }); g.lathe([[1.6, y - 9], [1, y - 4]], 10, light('#ffcc4a', 1.6), {});
    return { H: y + 10, sign: { font: 'Baloo', c: '#ffffff', w: 29, y: 24.5, x: -3.6, z: 18.1, ry: .17 } };
  },
};

// Marine Drive’s own buildings: five floors of rounded balconies and optimism
export function deco(v) {
  const g = new Geo(), W = [26, 30, 23, 28, 25][v], D = 20, F = [5, 6, 5, 7, 6][v], fh = 3.7, R = [7, 4, 9, 6, 3][v], body = punched('#ffffff', .56, 3.1, fh), trim = wall('#fff7e6'), top = F * fh + 1;
  g.prism(rect(W, D, R, 6), 0, top, body, wall('#b9aea0'));
  for (let f = 1; f <= F; f++) g.prism(rect(W + 1.5, D + 1.5, R + .7, 6), f * fh + .1, f * fh + .55, trim, trim);
  if (v % 2 === 0) { const tw = v === 2 ? 6 : 4.6; g.box(tw, top + 7, 5, trim, 0, 0, D / 2 - 1.4); g.box(tw * .6, top + 10, 4, trim, 0, 0, D / 2 - 1.4); g.box(.5, top + 5, .5, light('#ffd9a0', 1.6), 0, 6, D / 2 + 1.3); }
  else for (const s of [-1, 1]) g.box(1.6, top + 3.4, 2.4, trim, s * W * .22, 0, D / 2 + .2);
  g.prism(rect(W - 6, D - 6, 3), top, top + 1.2, trim, wall('#a79c8e')); g.lathe([[1.5, top + 1.2], [1.5, top + 3.6], [.3, top + 4]], 10, wall('#2a2b2e')); g.at(5, 0, -3).lathe([[1.5, top + 1.2], [1.5, top + 3.6], [.3, top + 4]], 10, wall('#2a2b2e')).up();
  if (v === 1 || v === 3) g.tube([[0, top, 2], [0, top + 9, 2]], .12, trim, { seg: 4 });
  return g.build();
}
