// Every sound is made here, from noise and sine waves; there are no recordings.
// Each season plays its own raga, the way they go with hours and rains: Yaman for the evening, Megh for the monsoon, Durga at night, Ahir Bhairav at dawn.
let ac, bus, music, fx, sea, verb, noise, rainGain, next = 0, timer = 0, season = 0, beat = 0, tala = { at: 0, i: 0, x: 0 }, phrase = 0, drone = 0, extra = 0;
const strings = {}, SA = 146.83, RAGA = [[0, 2, 4, 6, 7, 9, 11], [0, 2, 5, 7, 10], [0, 2, 5, 7, 9], [0, 1, 4, 5, 7, 9, 10]], R = Math.random, hz = n => SA * 2 ** (n / 12);

function string(f, secs, keep, soft) {                                // a plucked string (Karplus-Strong)
  const sr = ac.sampleRate, N = Math.round(sr / f + .5), b = ac.createBuffer(1, sr * secs, sr), d = b.getChannelData(0), line = new Float32Array(N); let p = 0, low = 0;
  for (let i = 0; i < N; i++) { low += (R() * 2 - 1 - low) * soft; line[i] = low; }
  const mean = line.reduce((a, x) => a + x, 0) / N; for (let i = 0; i < N; i++) line[i] -= mean;
  for (let i = 0; i < d.length; i++) { const q = (p + 1) % N, y = line[p]; line[p] = (line[p] * .5 + line[q] * .5) * keep; d[i] = y; p = q; }
  let top = 0; for (const x of d) top = Math.max(top, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, (d.length - i) / 4000) / top;
  b.tune = f / (sr / (N - .5));                                       // a whole number of samples is slightly off pitch, so playback makes up the difference
  return b;
}
const chain = (node, v, wet, to) => { const g = ac.createGain(); g.gain.value = v; node.connect(g); g.connect(to || fx); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); } return g; };
function pluck(n, t, v, to = music, wet = .7, name = 'santoor') { for (const cents of name === 'santoor' ? [-3, 4] : [0]) { const s = ac.createBufferSource(), o = n >= 18 ? 24 : n >= 6 ? 12 : 0; s.buffer = strings[name + (name === 'santoor' ? o : '')]; s.playbackRate.value = s.buffer.tune * 2 ** ((n - (name === 'santoor' ? o : 0) + cents / 100) / 12); chain(s, v, wet, to); s.start(t); } }
function tone(f, { t = 0, a = .003, d = .2, v = .2, type = 'sine', to = 0, wet = .15, out } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + .012 + t; o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(1e-4, at); g.gain.exponentialRampToValueAtTime(1, at + a); g.gain.exponentialRampToValueAtTime(1e-4, at + a + d); o.connect(g); chain(g, v, wet, out); o.start(at); o.stop(at + a + d + .02);
}
function hiss({ t = 0, a = .003, d = .1, v = .2, f = 2000, to = 0, q = .8, type = 'bandpass', wet = .1, out } = {}) {
  const s = ac.createBufferSource(), k = ac.createBiquadFilter(), g = ac.createGain(), at = ac.currentTime + .012 + t; s.buffer = noise; s.loop = true; k.type = type; k.Q.value = q; k.frequency.setValueAtTime(f, at); if (to) k.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(1e-4, at); g.gain.exponentialRampToValueAtTime(1, at + a); g.gain.exponentialRampToValueAtTime(1e-4, at + a + d); s.connect(k).connect(g); chain(g, v, wet, out); s.start(at, R() * 1.5); s.stop(at + a + d + .02);
}

// ---------- tabla: a bidding war has a pulse, and it quickens with the price ----------
const NA = (t, v = 1) => { tone(415, { t, d: .16, v: .16 * v, wet: .12 }); tone(830, { t, d: .10, v: .09 * v }); tone(1245, { t, d: .06, v: .05 * v }); hiss({ t, d: .018, v: .20 * v, f: 3200, q: .6 }); };
const TIN = (t, v = 1) => { tone(311, { t, d: .42, v: .15 * v, wet: .25 }); tone(622, { t, d: .22, v: .05 * v }); hiss({ t, d: .012, v: .09 * v, f: 2400 }); };
const GE = (t, v = 1) => { tone(82, { t, d: .34, v: .30 * v, to: 118, wet: .08 }); tone(150, { t, d: .06, v: .12 * v, to: 90 }); };
const KE = (t, v = 1) => hiss({ t, d: .05, v: .22 * v, f: 520, q: .9 });
const KEHERWA = [[NA, GE], [GE], [NA], [TIN], [NA], [KE], [TIN, GE], [NA]];

function pump() {                                                     // schedules a little ahead of the clock
  const now = ac.currentTime, ahead = now + next;
  while (tala.x && tala.at < ahead) { const s = tala.i++ % 8; for (const k of KEHERWA[s]) k(Math.max(0, tala.at - now), (s % 4 ? .62 : 1) * (.85 + R() * .2)); if (tala.x > 1.5 && R() < .35) NA(Math.max(0, tala.at - now) + .11 / tala.x, .35); tala.at += .31 / tala.x; }
  while (drone < ahead) { [-5, 0, 0, -12].forEach((n, i) => pluck(n, Math.max(now, drone) + i * 1.05, i === 3 ? .15 : .11, music, .5, 'tanpura')); drone = Math.max(now, drone) + 4.6; }
  while (phrase < ahead) {                                            // a short phrase, a longer silence
    const r = RAGA[season], notes = 3 + Math.floor(R() * 5), step = .34 + R() * .16; let i = r.length + Math.floor(R() * r.length), t = Math.max(now, phrase) + .1;
    if (!tala.x) for (let k = 0; k < notes; k++) { const last = k === notes - 1; if (last) i = r.length * (i > r.length * 1.4 ? 2 : 1); const n = r[((i % r.length) + r.length) % r.length] + 12 * Math.floor(i / r.length); pluck(n, t, (.10 + R() * .05) * (last ? 1.2 : 1)); if (R() < .16) pluck(n, t + step * .5, .05); t += step * (R() < .25 ? 2 : 1); i += R() < .8 ? (R() < .5 ? 1 : -1) : (R() < .5 ? 2 : -2); i = Math.max(r.length - 2, Math.min(r.length * 2 + 3, i)); }
    phrase = t + 2.5 + R() * 5;
  }
  while (extra < ahead) {                                             // the city: a far-off horn, a koel at first light
    const t = Math.max(0, extra - now); if (season === 3 || season === 0 && R() < .4) for (let k = 0; k < 3; k++) { tone(820 + k * 50, { t: t + k * .72, a: .05, d: .16, v: .012, to: 1010 + k * 60, wet: 1.6, out: sea }); tone(1150 + k * 60, { t: t + k * .72 + .22, a: .05, d: .30, v: .016, to: 1290 + k * 60, wet: 1.6, out: sea }); }
    else for (const f of [392, 494]) for (const q of R() < .5 ? [0] : [0, .28]) tone(f, { t: t + q, a: .02, d: .16, v: .008, type: 'square', wet: 1.8, out: sea });
    extra = Math.max(now, extra) + 9 + R() * 16;
  }
}

const S = {
  tap: () => { tone(1100, { d: .05, v: .18, to: 760 }); hiss({ d: .012, v: .14, f: 4200 }); },
  open: () => { hiss({ a: .06, d: .24, v: .15, f: 500, to: 2600, q: 1.1 }); tone(hz(12), { d: .25, v: .09 }); },
  paper: () => { for (let i = 0; i < 7; i++) hiss({ t: i * .05 + R() * .03, d: .035, v: .24, f: 3000 + R() * 3000, q: 1.4 }); tone(hz(19), { t: .35, d: .5, v: .05, wet: .5 }); },
  work: () => { for (const t of [0, .15, .3]) { tone(210 + t * 260, { t, d: .07, v: .20, to: 150 }); hiss({ t, d: .025, v: .16, f: 1500 }); } },
  coins: () => { for (let i = 0; i < 12; i++) { const t = i * .055 + R() * .04; tone(2300 + R() * 2600, { t, d: .20, v: .07, wet: .3 }); tone(5200 + R() * 1500, { t, d: .07, v: .035 }); } },
  you: () => { pluck(12 + RAGA[season][Math.min(6, beat % RAGA[season].length)], ac.currentTime, .34, fx, .5); hiss({ d: .03, v: .13, f: 1900 }); beat++; },
  bid: () => { tone(196, { d: .20, v: .8, type: 'triangle', to: 174 }); tone(392, { d: .10, v: .26 }); hiss({ d: .03, v: .5, f: 900 }); },
  out: () => { tone(330, { d: .14, v: .20, type: 'triangle', wet: .4 }); tone(247, { t: .13, d: .30, v: .20, type: 'triangle', wet: .4 }); },
  call: n => { for (const [f, v] of [[1244, .20], [2490, .09], [3720, .04]]) tone(f, { d: .9, v, wet: .6 }); GE(0, .9); if (n > 1) GE(.18, 1); },
  sold: () => { for (const t of [0, .19]) { tone(165, { t, d: .10, v: .5, to: 92 }); hiss({ t, d: .05, v: .55, f: 1100, q: .5, wet: .4 }); } for (let k = 0; k < 3; k++) { const t = .5 + k * .42; NA(t, .9); NA(t + .14, .7); NA(t + .28, 1); GE(t + .28, 1); } },
  win: () => { const r = RAGA[season], n = r.length; beat = 0; for (let i = 0; i < 15; i++) pluck(r[i % n] + 12 * Math.floor(i / n) + 7 * 0, ac.currentTime + i * .062, .13 + i * .005, fx, .8); for (const k of [0, 7, 12, 16 + (r.includes(4) ? 0 : 1)]) pluck(k + 12, ac.currentTime + 1.02, .2, fx, 1); for (const t of [0, .5, 1.02]) GE(t, 1); hiss({ t: .9, a: .12, d: 1.3, v: .05, f: 7000, type: 'highpass' }); },
  lose: () => [7, 5, 3, 0].forEach((k, i) => pluck(k, ac.currentTime + i * .24, .22, fx, .8)),
  good: () => { pluck(12, ac.currentTime, .2, fx, .7); pluck(19, ac.currentTime + .13, .2, fx, .7); pluck(24, ac.currentTime + .26, .2, fx, .7); },
  bad: () => { pluck(8, ac.currentTime, .2, fx, .7); pluck(1, ac.currentTime + .2, .22, fx, .7); },
  letter: () => { S.paper(); pluck(12, ac.currentTime + .3, .15, fx, .8); },
  alarm: () => { for (const t of [0, .34, .68]) { tone(98, { t, a: .02, d: .27, v: .40, type: 'sawtooth', wet: .3 }); tone(104, { t, a: .02, d: .27, v: .30, type: 'sawtooth' }); } },
  dark: () => { tone(230, { a: .02, d: 1.5, v: .16, type: 'sawtooth', to: 34, wet: .5 }); for (let i = 0; i < 5; i++) hiss({ t: i * .16, d: .05, v: .26, f: 380, q: .8, wet: .5 }); tone(52, { t: .9, d: 1.3, v: .45, to: 36 }); },
  next: () => { hiss({ a: 2.6, d: 1.3, v: .17, f: 240, to: 5200, q: .7, wet: .5 }); for (let i = 0; i < 12; i++) hiss({ t: i * .31, d: .02, v: .06 + i * .006, f: i % 2 ? 2400 : 3100, q: 5 }); for (const k of [0, 7, 12]) tone(hz(k), { a: 2.4, d: 1.5, v: .05, type: 'triangle', wet: .8 }); },
  bell: () => { for (const [k, d, v] of [[1, 4, .20], [2.02, 3, .13], [2.74, 2.4, .10], [3.9, 1.6, .07], [5.4, 1, .05]]) for (const t of [0, .5, 1]) tone(620 * k, { t, d: d * .7, v, wet: .6 }); },
  burst: v => { const t = R() * .1; tone(92, { t, d: .5, v: .5 * v, to: 40, wet: .8 }); hiss({ t, d: .35, v: .42 * v, f: 700, q: .4, wet: .9 }); for (let i = 0; i < 9 * v; i++) hiss({ t: t + .35 + R() * .9, d: .02, v: .10 * v, f: 3000 + R() * 4000, wet: .6 }); },
  thunder: () => { hiss({ t: .35, a: .05, d: 3.4, v: 1.6, f: 190, to: 60, q: .5, type: 'lowpass', wet: .8 }); hiss({ t: .3, d: .5, v: .5, f: 480, to: 120, q: .4, wet: .8 }); hiss({ t: 1.2, a: .3, d: 2.6, v: 1.0, f: 110, type: 'lowpass', wet: .8 }); },
};

export const snd = {
  on: true,
  start(on = this.on, ctx) {                                          // browsers only allow sound after a press
    this.on = on; if (ac) { ac.resume?.(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!ctx && !AC) return; ac = ctx || new AC();
    const sr = ac.sampleRate, squash = ac.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; squash.release.value = .22; bus = ac.createGain(); bus.gain.value = on ? .9 : 0; const floor = ac.createBiquadFilter(); floor.type = 'highpass'; floor.frequency.value = 32; squash.connect(floor).connect(bus).connect(ac.destination);
    noise = ac.createBuffer(1, sr * 3, sr); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    const room = ac.createBuffer(2, sr * 2.4, sr); for (const c of [0, 1]) { const x = room.getChannelData(c); let low = 0; for (let i = 0; i < x.length; i++) { const t = i / sr; low += (R() * 2 - 1 - low) * (.55 * Math.exp(-t * 1.6) + .05); x[i] = low * Math.exp(-t * 3.1) * Math.min(1, t * 90); } }
    verb = ac.createConvolver(); verb.buffer = room; verb.connect(squash); for (const k of ['m', 'f', 's']) { const g = ac.createGain(); g.connect(squash); if (k === 'm') (music = g).gain.value = .62; if (k === 'f') (fx = g).gain.value = .8; if (k === 's') (sea = g).gain.value = 1; }
    for (const o of [0, 12, 24]) strings['santoor' + o] = string(hz(o), 2.8, .9965 - o * .00002, .75); strings.tanpura = string(hz(0), 5, .9988, .35);
    // the sea: two bands of noise, breathing at different speeds; rain sits on top in the monsoon
    for (const [f, q, v, rate] of [[260, .5, .055, .11], [900, .4, .020, .083], [2600, .5, .007, .137]]) { const s = ac.createBufferSource(), k = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), a = ac.createGain(); s.buffer = noise; s.loop = true; k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; g.gain.value = v; l.frequency.value = rate; a.gain.value = v * .6; l.connect(a).connect(g.gain); s.connect(k).connect(g).connect(sea); s.start(0, R() * 2); l.start(); }
    rainGain = ac.createGain(); rainGain.gain.value = 0; rainGain.connect(sea); for (const [type, f, v] of [['highpass', 3800, .030], ['bandpass', 1300, .035]]) { const s = ac.createBufferSource(), k = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; k.type = type; k.frequency.value = f; g.gain.value = v; s.connect(k).connect(g).connect(rainGain); s.start(0, R() * 2); }
    drone = phrase = ac.currentTime + .4; extra = ac.currentTime + 6; this.season(season); next = .7; if (!ctx) { timer = setInterval(() => { if (ac.state === 'running') pump(); }, 220); document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume()); } 
  },
  render(secs) { next = secs; pump(); },                              // for test/sound.html: lay out a stretch of music at once
  play(name, v) { if (ac && this.on && ac.state !== 'suspended' || ac?.startRendering) S[name]?.(v); },
  season(q) { season = q; if (rainGain) rainGain.gain.setTargetAtTime(q === 1 ? 1 : 0, ac.currentTime, 1.2); },
  tempo(x) { if (!ac) return; if (x && !tala.x) { tala.at = ac.currentTime + .25; tala.i = 0; beat = 0; } tala.x = x; music.gain.setTargetAtTime(x ? .30 : .62, ac.currentTime, .4); },
  toggle(on) { this.on = on; if (!ac && on) this.start(true); bus?.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, .05); },
};
