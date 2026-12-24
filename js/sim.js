// The rules of Sauda. No screen, no clock: every random number comes from state.seed, so a save replays the same.
import { COMPANIES, TRAITS, RIVALS, STRATEGICS, PARTNERS, REGIMES, CHATTER, PINTO } from './data.js';
import { EVENTS, BANK } from './events.js';

export const QUARTERS = 24;
const META = Object.fromEntries(COMPANIES.map(c => [c.id, c]));
export const meta = id => META[id];
export const RIVAL = Object.fromEntries(RIVALS.map(r => [r.id, r]));

export function rnd(s) {                                            // mulberry32
  s.seed = (s.seed + 0x6D2B79F5) | 0;
  let t = Math.imul(s.seed ^ s.seed >>> 15, 1 | s.seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const between = (s, a, b) => a + (b - a) * rnd(s);
const pick = (s, list) => list[Math.floor(rnd(s) * list.length)];
const bell = s => (rnd(s) + rnd(s) + rnd(s) + rnd(s) - 2) / .577;    // roughly normal, never past ±3.5
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const cr = x => { const a = Math.abs(x), t = a >= 100 ? Math.round(a).toLocaleString('en-IN') : a >= 10 ? a.toFixed(0) : a.toFixed(1); return `${x < 0 && +t.replace(/,/g, '') ? '−' : ''}₹${t}\u00a0Cr`; };
export const has = (s, p) => s.partners.includes(p);
export const mine = s => Object.values(s.co).filter(c => c.owner === 'you');
export const regime = (s, q = s.q) => REGIMES[s.cycle[Math.min(q, s.cycle.length - 1)]];
export const label = q => `Q${q % 4 + 1} FY${28 + Math.floor(q / 4)}`;

// ---------- what a company earns and what it’s worth ----------
export const profit = c => c.rev * c.m * c.sq;
const loyal = c => c.traits.some(t => t.k === 'loyal');
const hidden = (c, k) => c.traits.some(t => t.k === k && !t.seen);
export const reported = c => profit(c) * (hidden(c, 'cooked') ? 1 / .83 : 1);
export const growth = c => c.g + c.fx.reduce((a, f) => a + (f.wait > 0 ? 0 : f.g || 0), 0);
export const multiple = (s, c) => c.x * clamp(1 + 1.5 * (growth(c) - meta(c.id).g), .75, 1.3) * s.mood ** (.75 + .5 * meta(c.id).cyc);
export const worth = (s, c) => profit(c) * multiple(s, c);
export const street = (s, c) => reported(c) * multiple(s, c);        // what it looks worth from outside
export const equity = (s, c) => Math.max(0, worth(s, c) - c.debt);
export const fundValue = s => s.cash + mine(s).reduce((a, c) => a + equity(s, c), 0) + s.stakes.reduce((a, k) => a + stakeValue(s, k), 0);
export const rivalValue = (s, id) => s.rivals[id].cash + Object.values(s.co).reduce((a, c) => a + (c.owner === id ? equity(s, c) : 0), 0);
const stakeValue = (s, k) => k.part * worth(s, s.co[k.id]);

// ---------- borrowing ----------
export const maxTurns = (s, c) => clamp(regime(s).lev - .9 * meta(c.id).cyc + (meta(c.id).cyc < .1 ? .5 : 0) + (has(s, 'banker') ? .75 : 0), 1.5, 7);
export const spreadFor = (s, c, turns) => 2.3 + .6 * Math.max(0, turns - 2) ** 1.3 + .9 * meta(c.id).cyc + (s.cycle[s.q] === 'crunch' ? 1.2 : 0) - (has(s, 'banker') ? .5 : 0);
export const baseRate = s => s.fixed > s.q ? s.fixedAt : s.repo;
const covenant = turns => Math.max(3, turns * 1.2 + .6);
export function loan(s, c, turns) {                                  // the numbers behind the borrowing slider
  const e = reported(c), debt = e * turns, rate = baseRate(s) + spreadFor(s, c, turns), interest = debt * rate / 100;
  return { debt, rate, interest, cover: interest ? e / interest : 99, share: interest / e };
}
export const turnsOf = c => c.debt / profit(c);
export const strain = c => c.debt <= 0 ? 0 : Math.max(turnsOf(c) / c.cov, 1.2 * c.debt * c.rateNow / 100 / profit(c)); // 1 = the bank calls

// what a loan of this size could do: three quiet years, and one crash
export function outlook(s, c, turns, price) {
  const b = meta(c.id), l = loan(s, c, turns), debt0 = Math.min(l.debt, price * LTV), put = price * (1 + fee(s)) - debt0, e0 = reported(c), g = growth(c); let e = e0, d = debt0;
  for (let i = 0; i < 12; i++) { d -= spare(e, d, l.rate, b, g) / 4; e *= 1 + g / 4; }
  const dem = REGIMES.crunch.dem * (b.cyc + .12) * 2.1 * (loyal(c) && !hidden(c, 'loyal') ? .5 : 1), low = e0 * (1 + dem * .6) * clamp(1 + dem * 1.1, .6, 1.12), left = debt0 * 1.03;
  return { good: Math.max(0, e * price / e0 * (1 - fee(s)) - d) / put, survives: left <= 0 || Math.max(left / low / covenant(debt0 / e0), 1.2 * left * (l.rate + .7) / 100 / low) < 1 };
}
const spare = (e, debt, rate, b, g) => { const interest = debt * (debt > 0 ? rate : 5) / 100; return e - interest - Math.max(0, e * .86 - interest) * .25 - e * b.capex - Math.max(0, g) * 1.7 * e; };   // cash left after interest, tax, upkeep and the stock that growth needs

// ---------- a new fund ----------
export function newFund({ seed, name = 'Marine Drive Capital', color = '#ffb020', no = 1 }) {
  const scale = [1, 3, 9][Math.min(no, 3) - 1];
  const s = { v: 1, seed: seed | 0, no, scale, name, color, q: 0, cash: 500 * scale, start: 500 * scale, repo: 6, mood: 1, fixed: 0, fixedAt: 6,
    cycle: [], co: {}, sale: {}, rivals: {}, partners: [], used: 0, exits: [], stakes: [], hist: [], rhist: {}, news: [], queue: [], recent: [], over: false };
  const len = { calm: [2, 4], boom: [4, 6], tight: [2, 3], crunch: [2, 3], recovery: [3, 4] }, order = Object.keys(len);
  for (let i = rnd(s) < .75 ? 0 : 1; s.cycle.length <= QUARTERS + 1; i++) {
    const k = order[i % 5];
    for (let n = Math.floor(between(s, len[k][0], len[k][1] + 1)); n > 0; n--) s.cycle.push(k);
  }
  for (const b of COMPANIES) {
    const pool = Object.keys(TRAITS).filter(k => k !== 'union' || b.tags.includes('workers')).filter(k => k !== 'oldkit' || b.tags.includes('plant'));
    const traits = [pick(s, pool)];
    if (rnd(s) < .55) { const t = pick(s, pool); if (t !== traits[0]) traits.push(t); }
    const e = b.eb * scale * between(s, .85, 1.18);
    const c = s.co[b.id] = { id: b.id, rev: e / b.m, m: b.m, sq: 1, g: b.g * between(s, .85, 1.15), x: b.x, debt: 0, spread: 0, rateNow: 0, cov: 9, owner: null,
      fx: [], traits: traits.map(k => ({ k, seen: 0 })), cuts: 0, grows: 0, bolts: 0, ceo: '', breach: 0, begged: 0, grace: 0, shared: 0, buy: null, hist: [] };
    let h = e; for (let i = 0; i < 8; i++) { c.hist.unshift(h); h /= 1 + c.g / 4 + bell(s) * .04 * b.cyc; }
  }
  for (const r of RIVALS) { s.rivals[r.id] = { cash: 500 * scale }; s.rhist[r.id] = [500 * scale]; }
  // each rival already owns something, so the skyline starts with four colours in play
  for (const [r, id] of [['blackbuck', 'toofan'], ['oldfort', 'bijli'], ['neelkanth', 'rangoli']]) rivalBuys(s, r, id, worth(s, s.co[id]));
  for (const id of ['goti', 'pathshala', 'dabba']) s.sale[id] = { kind: 'owner', till: 2 };  // three you can afford on day one
  s.co.goti.traits = [{ k: 'cheap', seen: 0 }];
  s.base = Object.fromEntries(Object.values(s.co).map(c => [c.id, worth(s, c)]));               // towers grow and shrink against this
  s.hist.push(s.start);
  s.news = [regime(s).line];
  return s;
}

// ---------- buying ----------
const interested = (s, c) => RIVALS.filter(r => c.owner !== r.id && s.rivals[r.id].cash > .3 * worth(s, c));
const nice = x => { const p = 10 ** Math.max(0, Math.floor(Math.log10(x))); return [1, 2, 5, 10].map(k => k * p).reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a); };
export const fee = s => has(s, 'haggler') ? 0 : .02;                 // lawyers, bankers and stamp duty, both ways
const LTV = .85;                                                     // no bank covers more than this share of the price
export const canPay = (s, a) => Math.min((s.cash + a.debt) / (1 + fee(s)), s.cash / (1 + fee(s) - LTV));

export function openAuction(s, id, debt) {
  const c = s.co[id], v = worth(s, c), st = street(s, c), kind = s.sale[id]?.kind;
  // one to three rivals turn up: other funds if they have the cash, otherwise an industry buyer
  const n = s.q === 0 ? 1 : 1 + (rnd(s) < .75) + (rnd(s) < .4) - (rnd(s) < .1), room = hidden(c, 'cooked') ? 1.1 : 1;
  const bidders = interested(s, c).filter(() => rnd(s) < .8).sort(() => rnd(s) - .5).slice(0, n).map(r => ({ who: r.id, max:
    Math.min(v * room * r.keen * (s.q === 0 ? .93 : 1) * (1 + bell(s) * r.spread), s.rivals[r.id].cash * .95 + 4.3 * reported(c)) }));
  const names = [...STRATEGICS].sort(() => rnd(s) - .5);
  while (bidders.length < n) bidders.push({ who: 'x' + bidders.length, label: names.pop(), max: v * room * (1.02 + bell(s) * .08) });
  for (const b of bidders) Object.assign(b, { top: b.max * 1.08, out: false, wait: between(s, .9, 2.2) });
  const base = kind === 'distress' ? .7 : bidders.length ? .85 : .98;
  const step = nice(st * .025), start = Math.round(st * base / step) * step;
  const sealed = s.q > 0 && (kind === 'distress' || rnd(s) < .22);    // some sellers want one secret number from everybody
  return { side: 'buy', id, debt, step, start, price: start, lead: '', bidders, quiet: 0, call: 0, bids: [], done: false, street: st, sealed };
}
export function seal(s, a, price) {                                  // open the envelopes: lowest first
  const all = [...a.bidders.map(b => ({ who: b.who, price: Math.max(a.start, Math.round(b.max * between(s, .86, .985) / a.step) * a.step) })), { who: 'you', price }].sort((x, y) => x.price - y.price || (x.who === 'you' ? -1 : 1));
  a.done = true; a.bids = all; a.price = all.at(-1).price; a.lead = all.at(-1).who; return all;
}
function place(a, who, price) { a.price = price; a.lead = who; a.quiet = 0; a.call = 0; a.bids.push({ who, price }); }
export const nextBid = a => a.lead ? a.price + a.step : a.price;

export function bid(s, a, price) {                                   // you raise
  const jump = a.lead && price >= a.price + 3 * a.step;
  for (const b of a.bidders) if (!b.out) {
    if (b.who === a.lead) b.max = Math.min(b.top, b.max * (1 + (RIVAL[b.who]?.fever || 0)));
    if (jump && rnd(s) < .25) b.max *= .95;                          // a big jump rattles people
    b.wait = think(s, b, price + a.step);
  }
  place(a, 'you', price);
}
const think = (s, b, need) => between(s, .7, 1.5) + 2.3 * Math.min(1, need / b.max) ** 9;   // they slow down near their limit: that’s the tell

export function tickAuction(s, a, dt) {                              // returns what just happened, for the screen and the sound
  if (a.done) return null;
  a.quiet += dt;
  for (const b of a.bidders) if (!b.out && b.who !== a.lead) {
    b.wait -= dt;
    if (b.wait > 0) continue;
    const need = nextBid(a);
    if (need > b.max) { b.out = true; return { type: 'out', who: b.who }; }
    place(a, b.who, need);
    for (const o of a.bidders) if (o !== b) o.wait = think(s, o, nextBid(a));
    return { type: 'bid', who: b.who };
  }
  const live = a.bidders.some(b => !b.out && b.who !== a.lead), gap = a.lead ? (live || a.side === 'buy' && a.lead !== 'you' ? 2.3 : 1.15) : 3.5;
  if (a.quiet > gap * (a.call + 1)) {
    if (a.call < 2) { a.call++; return { type: 'call', n: a.call }; }
    a.done = true; return { type: 'sold', who: a.lead };
  }
  return null;
}
export function take(s, id, price, debt) {                           // you now own it
  debt = Math.min(debt, price * LTV);
  const c = s.co[id], seller = c.owner, turns = debt / reported(c);
  if (RIVAL[seller]) s.rivals[seller].cash += Math.max(0, price - c.debt);
  const e = profit(c), eq = price * (1 + fee(s)) - debt;
  s.cash -= eq;
  Object.assign(c, { owner: 'you', debt, spread: spreadFor(s, c, turns), cov: covenant(turns), breach: 0, begged: 0, grace: 0, shared: 0, cuts: 0, grows: 0, bolts: 0, ceo: '', fx: c.fx.filter(f => f.wait),
    buy: { q: s.q, price, debt, e, x: price / e, put: eq, got: 0 } });
  c.rateNow = baseRate(s) + c.spread;
  delete s.sale[id];
  const found = c.traits.filter(t => !t.seen); for (const t of c.traits) { t.seen = 1; arrive(s, c, t); }
  return found;
}
function arrive(s, c, t) {                                           // hidden facts start to bite (or pay) once you own the place
  if (t.on) return; t.on = 1;
  if (t.k === 'cheap') c.m *= 1.12;
  if (t.k === 'gem') c.fx.push({ k: 'secret project', n: 8, g: .06, wait: 2 });
  if (t.k === 'unpaid') c.fx.push({ k: 'unpaid bills', n: 1, bill: .25, wait: 1 });
  if (t.k === 'oldkit') c.fx.push({ k: 'new machines', n: 1, bill: .33, wait: 2 });
}
export const accountantFee = (s, c) => Math.max(.5 * s.scale, street(s, c) * .006);
export function inspect(s, id) { const c = s.co[id]; if (!has(s, 'auditor')) s.cash -= accountantFee(s, c); for (const t of c.traits) t.seen = 1; }
export const askPrice = (s, c) => street(s, c) * (has(s, 'charmer') ? 1.10 : 1.28);     // for owners who weren’t selling

// ---------- running what you own ----------
export const slots = s => 2 + (has(s, 'associate') ? 1 : 0);
const running = (c, k) => c.fx.some(f => f.k === k && !(f.wait > 0));
export function projects(s, c) {                                     // what your team could do here, and what it would mean
  const e = profit(c), cutBy = [.08, .04, .02][Math.min(c.cuts, 2)] * (c.traits.some(t => t.k === 'fat') && !c.cuts ? 2 : 1) * (has(s, 'factory') ? 1.5 : 1);
  const growCost = e * .30 * (has(s, 'brand') ? .67 : 1), growBy = .05 * [1, .8, .6, .4][Math.min(c.grows, 3)], growFor = has(s, 'brand') ? 8 : 6;
  const small = e * (.22 + .05 * c.bolts), smallX = 6 * s.mood, boltPrice = small * smallX, busy = s.used >= slots(s);
  const list = [
    { k: 'cut', t: 'Cut costs', sub: `Profit up ${Math.round(cutBy * 100)}% over two quarters. Growth dips for a year${c.traits.some(t => t.k === 'union') ? '. Strike likely' : ''}`, off: busy ? 'team' : running(c, 'cut') ? 'running' : '', by: cutBy },
    { k: 'grow', t: 'Push growth', sub: `Costs ${cr(growCost)}, added to its loan. Growth up ${(growBy * 100).toFixed(1).replace('.0', '')} points for ${growFor} quarters`, off: busy ? 'team' : running(c, 'grow') ? 'running' : '', cost: growCost, by: growBy, n: growFor },
    { k: 'ceo', t: 'Hire a new boss', sub: `Costs ${cr(e * .12)}. You choose from three`, off: busy ? 'team' : c.ceo ? 'done' : '', cost: e * .12 },
    { k: 'bolt', t: 'Buy a small rival', sub: `${cr(boltPrice)} at ${smallX.toFixed(1)}x profit: ${cr(boltPrice * .4)} from you, the rest borrowed. Yours is valued at ${multiple(s, c).toFixed(1)}x`, off: busy && !has(s, 'stitcher') ? 'team' : c.bolts >= 2 ? 'done' : s.cash < boltPrice * .4 ? 'cash' : '', cost: boltPrice, add: small, x: smallX },
  ];
  const land = c.traits.find(t => t.k === 'land' && t.seen && !t.sold);
  if (land) list.push({ k: 'land', t: 'Sell the empty land', sub: `Brings in ${cr(c.buy.price * .11)}, used to pay down its loan. Takes no team time`, off: '', add: c.buy.price * .11 });
  return list;
}
export function start(s, id, k, ceo) {                               // begin a project; returns what to tell the player
  const c = s.co[id], p = projects(s, c).find(p => p.k === k), n = meta(id).name;
  if (p.off) return '';
  if (k !== 'land' && !(k === 'bolt' && has(s, 'stitcher'))) s.used++;
  if (k === 'cut') {
    c.fx.push({ k: 'cut', n: 2, m: p.by / 2 }, { k: 'after cuts', n: 4, g: -.035 }); c.cuts++;
    if (c.traits.some(t => t.k === 'union') && rnd(s) < .65) { c.rev *= .94; return `The union at ${n} walked out for three weeks. Sales fell 6%.`; }
    return `${n} is trimming. Profit rises over two quarters.`;
  }
  if (k === 'grow') { c.debt += p.cost; c.fx.push({ k: 'grow', n: p.n, g: p.by }); c.grows++; return `${n} is hiring, advertising and opening up new cities.`; }
  if (k === 'ceo') {
    c.debt += p.cost; c.ceo = ceo;
    if (ceo === 'cutter') { c.m *= 1.06; c.g -= .01; } if (ceo === 'hunter') c.g += .03;
    return `${n} has a new boss. The old one got a clock.`;
  }
  if (k === 'bolt') {
    s.cash -= p.cost * .4; c.buy.put += p.cost * .4; c.debt += p.cost * .6; c.bolts++;
    c.rev += p.add / (c.m * c.sq);
    if (!has(s, 'stitcher') && rnd(s) < .28) { c.fx.push({ k: 'messy merger', n: 2, m: -.04 }); return `${n} bought its rival, and the two teams hate each other. Profit dips for two quarters.`; }
    return `${n} bought its smaller rival. Customers barely noticed.`;
  }
  c.debt -= p.add; c.traits.find(t => t.k === 'land').sold = 1; return `A builder paid ${cr(p.add)} for the plot. ${n}’s loan just got smaller.`;
}
export const cashOut = (s, c) => Math.max(0, profit(c) * maxTurns(s, c) * .95 - c.debt);
export function recap(s, id, amt) {                                  // borrow more against it and pay yourself
  const c = s.co[id]; c.debt += amt; s.cash += amt; c.buy.got += amt;
  const t = turnsOf(c); c.cov = covenant(t); c.spread = Math.max(c.spread, spreadFor(s, c, t)); c.rateNow = baseRate(s) + c.spread; c.begged = 0;
}
export function inject(s, id, amt) { const c = s.co[id]; s.cash -= amt; c.debt -= amt; c.buy.put += amt; if (strain(c) < 1) c.breach = 0; }

// ---------- selling ----------
export function openSale(s, id) {
  const c = s.co[id], v = worth(s, c), bidders = interested(s, c).filter(() => rnd(s) < .75).map(r => ({ who: r.id, max: v * r.keen * (1 + bell(s) * .06) }));
  const n = 1 + (rnd(s) < .6 ? 1 : 0) + (bidders.length ? 0 : 1), names = [...STRATEGICS].sort(() => rnd(s) - .5);
  for (let i = 0; i < n; i++) bidders.push({ who: 'x' + i, label: names[i], max: v * (.99 + bell(s) * .07) });
  for (const b of bidders) Object.assign(b, { top: b.max, out: false, wait: between(s, .8, 2.4) });
  const step = nice(v * .022), start = Math.round(v * .78 / step) * step;
  return { side: 'sell', id, debt: 0, step, start, price: start, lead: '', bidders, quiet: 0, call: 0, bids: [], done: false, street: v, pushes: 0 };
}
export function push(s, a) {                                         // “Going twice…” and you ask for more anyway
  const b = a.bidders.find(b => b.who === a.lead), want = a.price + a.step * 2;
  a.pushes++;
  if (want <= b.max || rnd(s) < .3) { place(a, a.lead, want); return true; }
  b.out = true;                                                      // walked. Back to whoever was second
  const back = [...a.bids].reverse().find(x => x.who !== a.lead);
  a.lead = back ? back.who : ''; a.price = back ? back.price : Math.round(a.price * .9); a.bids.push({ who: a.lead, price: a.price, fell: 1 }); a.quiet = 0; a.call = 1;
  return false;
}
export function sell(s, id, price, buyer, how = 'auction') {
  const c = s.co[id], net = price * (1 - fee(s)), back = Math.max(0, net - c.debt), b = c.buy;
  s.cash += back;
  const got = b.got + back, qs = Math.max(1, s.q - b.q), e = profit(c);
  const x = { id, how, buyer, q0: b.q, q1: s.q, inn: b.put, out: got, back, times: got / b.put, yearly: (got / b.put) ** (4 / qs) - 1, price,
    bridge: { profit: (e - b.e) * b.x, multiple: (price / e - b.x) * e, debt: b.debt - c.debt + b.got - (b.put - (b.price - b.debt)) } };
  s.exits.push(x);
  release(s, c, RIVAL[buyer] ? buyer : null, price);
  return x;
}
function release(s, c, to, price) {
  delete s.sale[c.id];
  Object.assign(c, { owner: null, debt: 0, buy: null, breach: 0, shared: 0, fx: c.fx.filter(f => !f.bill) });
  if (to) rivalBuys(s, to, c.id, price);
  s.recent.push(c.id);
}
export const canList = (s, c) => s.q - c.buy.q < 2 ? 'Own it for two quarters first' : s.mood < .9 ? 'Nobody buys new shares in a market like this' : profit(c) < 30 * s.scale && !has(s, 'listing') ? `Needs ${cr(30 * s.scale)} of yearly profit` : c.pulled > s.q ? 'Investors remember last time. Wait a little' : '';
export const LISTING = [{ t: 'Careful', x: .92 }, { t: 'Confident', x: 1.02 }, { t: 'Bold', x: 1.12 }];
export const listingOdds = (s, i) => clamp([1.02, .8, .44][i] + (s.mood - 1) * [.4, 1.1, 1.8][i], .05, .97);
export function list(s, id, i) {                                     // sell 60% to the public now, the rest two quarters later
  const c = s.co[id];
  if (rnd(s) > listingOdds(s, i)) { c.debt += worth(s, c) * .015; c.pulled = s.q + 2; return null; }
  const v = worth(s, c), price = v * LISTING[i].x * (has(s, 'listing') ? 1.08 : 1), pop = .12 - .10 * i + bell(s) * .05;
  const x = sell(s, id, price, 'the public', 'listing'), held = x.back * .4;
  s.cash -= held;                                                    // 40% stays locked in shares and moves with the company
  s.stakes.push({ id, part: held * (1 + pop) / v, till: s.q + 2, held, exit: s.exits.length - 1 });
  s.co[id].owner = 'public';
  return { ...x, pop };
}

// ---------- the other funds ----------
function rivalBuys(s, r, id, price) {
  const c = s.co[id], e = profit(c), debt = Math.min(price * .58, e * Math.min(4.6, maxTurns(s, c)));
  s.rivals[r].cash -= price * 1.02 - debt;
  Object.assign(c, { owner: r, debt, spread: spreadFor(s, c, debt / e), cov: covenant(debt / e), breach: 0, since: s.q, fx: [] });
  delete s.sale[id];
}
export function lost(s, id, who, price) {                            // someone else won it
  const c = s.co[id]; if (RIVAL[c.owner]) s.rivals[c.owner].cash += Math.max(0, price - c.debt);
  if (RIVAL[who]) rivalBuys(s, who, id, price); else release(s, c, null);
}

// ---------- three months pass ----------
export function advance(s) {
  const was = fundValue(s), before = Object.fromEntries(mine(s).map(c => [c.id, { e: profit(c), eq: equity(s, c) }])), rep = { was, news: [], rivals: [] };
  s.idle = (s.idle || 0) + s.cash / Math.max(1, was); s.q++; s.used = 0; s.recent = s.recent.slice(-4);
  const R = regime(s), turned = s.cycle[s.q] !== s.cycle[s.q - 1];
  s.repo = clamp(s.repo + R.rate + bell(s) * .05, 4.25, 9.5); s.repo = Math.round(s.repo * 4) / 4;
  s.mood = clamp(s.mood + (R.mood - s.mood) * .6 + bell(s) * .015, .65, 1.3);
  s.cash *= 1 + (has(s, 'treasurer') ? .11 : .06) / 4;
  for (const c of Object.values(s.co)) live(s, c, R, rep);
  for (const k of s.stakes.filter(k => k.till <= s.q)) settle(s, k, rep);
  s.stakes = s.stakes.filter(k => k.till > s.q);
  rivalsMove(s, rep);
  if (turned) rep.news.push(R.line); else if (s.cycle[s.q + 1] !== s.cycle[s.q]) rep.news.push(regime(s, s.q + 1).hint); else rep.news.push(pick(s, CHATTER));
  if (has(s, 'pinto') && s.cycle[s.q + 2]) rep.news.push(PINTO[s.cycle[s.q + 2]]);
  s.news = [...rep.news, ...rep.rivals];
  if (s.q >= QUARTERS) return finish(s, rep);
  // letters from the bank come first, then at most one surprise
  s.queue = [];
  for (const c of mine(s)) if (strain(c) >= 1) { if (c.grace > 0) { c.grace--; continue; } c.breach++; s.queue.push({ e: c.breach > 1 && c.begged ? 'seized' : 'bank', id: c.id }); } else c.breach = 0;
  const ev = surprise(s); if (ev) s.queue.push(ev);
  if (s.q % 4 === 0) s.queue.push({ e: 'partner', picks: partnerPicks(s) });
  market(s);
  s.hist.push(fundValue(s)); for (const r of RIVALS) s.rhist[r.id].push(rivalValue(s, r.id));
  rep.now = fundValue(s);
  rep.co = mine(s).map(c => ({ id: c.id, e: profit(c), was: before[c.id].e, d: equity(s, c) - before[c.id].eq, strain: strain(c) }));
  return rep;
}
function live(s, c, R, rep) {
  const b = meta(c.id), soft = (c.ceo === 'steady' ? .5 : 1) * (loyal(c) ? .5 : 1), shock = R.dem * (b.cyc + .12) * 2.1 * (R.dem < 0 ? soft : 1);
  for (const f of c.fx) { if (f.wait > 0) { f.wait--; continue; } if (f.m) c.m *= 1 + f.m; if (f.bill) c.debt += profit(c) * f.bill; f.n--; }
  c.rev *= 1 + (growth(c) + shock) / 4 + bell(s) * (.008 + .022 * b.cyc) * (c.ceo === 'hunter' ? 1.5 : 1);
  c.sq += (clamp(1 + shock * 1.1, .6, 1.12) - c.sq) * .5;            // fixed costs: profit falls faster than sales
  c.fx = c.fx.filter(f => f.n > 0);
  c.g += (b.g * .9 - c.g) * .02;
  if (c.owner === 'you' && c.traits.some(t => t.k === 'onebig' && !t.gone) && rnd(s) < .09) { c.traits.find(t => t.k === 'onebig').gone = 1; c.rev *= .8; rep.news.push(`${b.name}’s biggest customer has left. Sales are down 20%.`); }
  if (c.owner && RIVAL[c.owner]) c.m *= 1.007;
  const e = profit(c);
  if (c.owner && c.owner !== 'public') {
    c.rateNow = (c.owner === 'you' ? baseRate(s) : s.repo) + c.spread;
    c.debt -= spare(e, c.debt, c.rateNow, b, growth(c)) / 4;         // whatever is left pays down the loan
  }
  c.hist.push(e); if (c.hist.length > 16) c.hist.shift();
}
function settle(s, k, rep) {
  const v = Math.max(0, stakeValue(s, k)), x = s.exits[k.exit];
  s.cash += v; x.out += v - k.held; x.times = x.out / x.inn;
  rep.news.push(`You sold the last of your ${meta(k.id).name} shares for ${cr(v)}.`);
}
function rivalsMove(s, rep) {
  for (const r of RIVALS) {
    const f = s.rivals[r.id]; f.cash *= 1.015;
    for (const c of Object.values(s.co).filter(c => c.owner === r.id && !s.sale[c.id])) {
      if (strain(c) > 1.12 && rnd(s) < .5) { s.sale[c.id] = { kind: 'distress', till: s.q + 2 }; rep.rivals.push(`${r.name} is in trouble with its bank and has to sell ${meta(c.id).name}.`); }
      else if (s.q - c.since >= 6 && s.mood > .95 && rnd(s) < .25) { s.sale[c.id] = { kind: 'fund', till: s.q + 2 }; rep.rivals.push(`${r.name} has put ${meta(c.id).name} up for sale.`); }
    }
  }
  for (const [id, o] of Object.entries(s.sale)) {
    const c = s.co[id], takers = interested(s, c).filter(r => s.rivals[r.id].cash > .45 * worth(s, c) + .1 * s.start);
    if (takers.length && rnd(s) < (s.mood > 1 ? .5 : .3)) { const r = pick(s, takers); const p = worth(s, c) * (o.kind === 'distress' ? .8 : between(s, .95, 1.06)); lost(s, id, r.id, p); rep.rivals.push(`${r.name} bought ${meta(id).name} for ${cr(p)}.`); }
    else if (o.till <= s.q) { if (o.kind === 'distress' && RIVAL[c.owner]) { s.rivals[c.owner].cash += Math.max(0, worth(s, c) * .7 - c.debt); release(s, c, null); } delete s.sale[id]; }
  }
}
export function market(s) {                                          // who’s for sale this quarter
  const want = 3 + (has(s, 'rolodex') ? 1 : 0) + (s.cycle[s.q] === 'crunch' ? 1 : 0);
  const free = Object.values(s.co).filter(c => (!c.owner || c.owner === 'public' && rnd(s) < .15) && !s.sale[c.id] && !s.recent.includes(c.id));
  // at least one that you could actually afford
  const can = c => street(s, c) < s.cash * .9 + loan(s, c, maxTurns(s, c)).debt;
  while (Object.keys(s.sale).length < want && free.length) {
    const ok = Object.keys(s.sale).some(id => can(s.co[id])) ? free : free.filter(can), c = pick(s, ok.length ? ok : free);
    free.splice(free.indexOf(c), 1);
    s.sale[c.id] = { kind: s.cycle[s.q] === 'crunch' && rnd(s) < .6 ? 'distress' : 'owner', till: s.q + 2 };
    if (has(s, 'auditor')) for (const t of c.traits) t.seen = 1;
    s.recent.push(c.id);
  }
  if (has(s, 'auditor')) for (const id of Object.keys(s.sale)) for (const t of s.co[id].traits) t.seen = 1;
}
function surprise(s) {
  const own = mine(s); if (!own.length || rnd(s) > .5 + .08 * own.length) return null;
  const all = []; s.seenEv ??= [];
  for (const [e, d] of Object.entries(EVENTS)) if (!s.seenEv.includes(e)) for (const c of d.fund ? [null] : own) if (d.ok(s, c)) all.push({ e, id: c?.id, w: d.w / (d.fund ? 1 : own.length) });
  let t = rnd(s) * all.reduce((a, x) => a + x.w, 0);
  const x = all.find(x => (t -= x.w) <= 0); if (!x) return null;
  s.seenEv = [...s.seenEv, x.e].slice(-7);
  return { e: x.e, id: x.id, x: EVENTS[x.e].setup?.(s, x.id && s.co[x.id]) };
}
export function partnerPicks(s) { const left = Object.keys(PARTNERS).filter(p => !has(s, p)); return left.sort(() => rnd(s) - .5).slice(0, 3); }
export const eventOf = q => q.e === 'bank' ? BANK : EVENTS[q.e];
export function choose(s, q, i) {                                    // answer an event; returns { text, sold, seized }
  const c = q.id && s.co[q.id], o = eventOf(q).opts(s, c, q.x)[i];
  if (o.sell) return { sold: sell(s, q.id, o.sell, 'a private buyer', 'offer') };
  if (o.seize) return { seized: seize(s, q.id) };
  return { text: o.do() };
}
export function seize(s, id) {
  const c = s.co[id], b = c.buy, x = { id, how: 'seized', buyer: 'the bank', q0: b.q, q1: s.q, inn: b.put, out: b.got, times: b.got / b.put, yearly: -1, price: 0, bridge: null };
  s.exits.push(x); release(s, c, null); c.rev *= .92; c.dark = s.q + 2; return x;
}
function finish(s, rep) {                                            // time’s up: whatever you still hold goes at a discount
  rep.forced = mine(s).map(c => sell(s, c.id, worth(s, c) * .92, 'whoever would take it', 'forced'));
  for (const k of s.stakes) settle(s, k, rep); s.stakes = [];
  s.over = true; s.queue = []; s.hist.push(s.cash);
  for (const r of RIVALS) s.rhist[r.id].push(rivalValue(s, r.id));
  rep.now = s.cash; rep.co = [];
  return rep;
}
export function lessons(s) {                                         // what made the difference, for the last screen
  const out = [], n = id => meta(id).name, at = q => s.cycle[Math.min(q, s.cycle.length - 1)], idle = s.idle / Math.max(1, s.q), real = s.exits.filter(x => x.how !== 'forced' && x.how !== 'seized'), best = [...s.exits].sort((a, b) => b.out - b.inn - a.out + a.inn)[0];
  if (best && best.out > best.inn && best.bridge) { const b = best.bridge, k = Object.keys(b).reduce((x, y) => b[y] > b[x] ? y : x); out.push(`${n(best.id)} made you the most, ${cr(best.out - best.inn)}. ${{ profit: 'Mostly because you grew its profit.', multiple: 'Mostly because you sold when buyers were paying more.', debt: 'Mostly because its profit paid off the loan.' }[k]}`); }
  const gone = s.exits.filter(x => x.how === 'seized'); if (gone.length) out.push(`The bank took ${gone.map(x => n(x.id)).join(' and ')}. That cost you ${cr(gone.reduce((a, x) => a + x.inn - x.out, 0))}.`);
  const high = real.filter(x => at(x.q1) === 'boom'), low = real.filter(x => at(x.q1) === 'crunch'); if (low.length) out.push(`You sold ${low.map(x => n(x.id)).join(' and ')} in the credit crunch, when buyers paid about a quarter less.`); else if (high.length > 1) out.push(`You sold ${high.length} companies in a boom, when buyers paid about 17% extra.`);
  const cheap = s.exits.filter(x => ['crunch', 'recovery'].includes(at(x.q0)) && x.times > 1.5); if (cheap.length) out.push(`You bought ${cheap.map(x => n(x.id)).join(' and ')} when nobody else wanted to. It paid.`);
  if (idle > .4) out.push(`On average, ${Math.round(idle * 100)}% of your fund sat in the bank earning ${has(s, 'treasurer') ? 11 : 6}%.`);
  return out.slice(0, 4);
}
export function score(s) {
  const times = s.cash / s.start, yearly = times ** (4 / QUARTERS) - 1;
  const table = [{ who: 'you', name: s.name, v: s.cash, color: s.color }, ...RIVALS.map(r => ({ who: r.id, name: r.name, v: rivalValue(s, r.id), color: r.color }))].sort((a, b) => b.v - a.v);
  return { times, yearly, table, place: table.findIndex(t => t.who === 'you') + 1, fd: 1.07 ** 6, index: 1.12 ** 6 };
}
