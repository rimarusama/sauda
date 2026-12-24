// node test/sim.test.mjs [runs] : plays whole funds with simple bots, checks the money never breaks, prints how each style does.
import assert from 'node:assert';
import * as S from '../js/sim.js';
import { EVENTS, BANK, cure } from '../js/events.js';

const runs = +process.argv[2] || 300, fund = +process.argv[3] || 1;
const ok = (s, why) => {
  for (const c of Object.values(s.co)) for (const k of ['rev', 'm', 'sq', 'g', 'debt']) assert(Number.isFinite(c[k]), `${why}: ${c.id}.${k} = ${c[k]}`);
  assert(Number.isFinite(s.cash) && s.cash > -1e-6, `${why}: cash ${s.cash}`);
  for (const r of Object.values(s.rivals)) assert(Number.isFinite(r.cash), `${why}: rival cash`);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `${why}: state must survive a save`);
};

function buy(s, id, turns, limit) {
  const c = s.co[id], debt = S.loan(s, c, Math.min(turns, S.maxTurns(s, c))).debt, a = S.openAuction(s, id, debt), top = Math.min(limit, S.canPay(s, a) * .98);
  let wait = 1, n = 0;
  if (a.sealed) S.seal(s, a, Math.max(1, Math.min(top, limit * .97)));
  while (!a.done && n++ < 5000) {
    if (a.lead !== 'you' && (wait -= .25) <= 0) { const p = S.nextBid(a); if (p <= top) S.bid(s, a, p); wait = .8; }
    S.tickAuction(s, a, .25);
  }
  assert(a.done, 'auction never ended');
  if (a.lead === 'you') { S.take(s, id, a.price, debt); return true; }
  if (a.lead) S.lost(s, id, a.lead, a.price);
  return false;
}
function sellIt(s, id) {
  const a = S.openSale(s, id); let n = 0;
  while (!a.done && n++ < 5000) { const e = S.tickAuction(s, a, .25); if (e?.type === 'call' && e.n === 2 && a.pushes < 1 && a.lead) S.push(s, a); }
  if (a.lead) S.sell(s, id, a.price, a.lead);
}
const now = s => s.cycle[s.q], next = s => s.cycle[s.q + 1];
const answer = (s, q, bold) => {
  if (q.e === 'partner') { s.partners.push(q.picks[0]); return; }
  if (q.e === 'seized') { S.seize(s, q.id); return; }
  const c = q.id && s.co[q.id]; if (q.id && c.owner !== 'you') return;
  const opts = S.eventOf(q).opts(s, c, q.x);
  if (q.e === 'bank') { const worthIt = S.equity(s, c) > cure(c) * .6; return S.choose(s, q, !opts[0].off && worthIt ? 0 : !opts[1].off ? 1 : 2); }
  if (q.e === 'offer') return S.choose(s, q, q.x.price > S.worth(s, c) * (bold ? 1.12 : 1) ? 0 : 1);
  S.choose(s, q, opts[0].off ? 1 : 0);
};
const improve = (s, c) => { for (const k of ['land', 'cut', 'ceo', 'grow', 'cut', 'grow']) { const p = S.projects(s, c).find(p => p.k === k); if (p && !p.off) S.start(s, c.id, k, 'cutter'); } };

const BOTS = {
  idle: () => {},
  'max debt, no work': s => { for (const id of Object.keys(s.sale)) if (s.cash > 40) buy(s, id, 9, S.street(s, s.co[id]) * 1.15); },
  beginner: s => {                                                   // sensible but not clever: 3x debt, does projects, sells after two years
    for (const c of S.mine(s)) if (s.q - c.buy.q >= 8) sellIt(s, c.id);
    for (const id of Object.keys(s.sale)) if (s.cash > 60 && S.mine(s).length < 4) buy(s, id, 3, S.street(s, s.co[id]) * 1.05);
    for (const c of S.mine(s)) improve(s, c);
  },
  sharp: s => {                                                      // reads the news, checks the books, sells into booms, keeps cash for the crunch
    const bad = next(s) === 'tight' || now(s) === 'tight' || next(s) === 'crunch';
    for (const c of S.mine(s)) if (s.q >= 21 || (now(s) === 'boom' && s.mood > 1.12 && s.q - c.buy.q >= 4) || (bad && s.q - c.buy.q >= 2 && (S.meta(c.id).cyc > .3 || s.mood > 1.02))) sellIt(s, c.id);
    for (const id of Object.keys(s.sale)) {
      const c = s.co[id], b = S.meta(id); if (s.cash < 40 || s.q > 20 || S.mine(s).length >= 5) continue;
      if (now(s) === 'tight' || (now(s) === 'boom' && b.cyc > .5)) continue;
      if (S.street(s, c) > s.cash * 5) continue;
      if (c.traits.some(t => !t.seen)) S.inspect(s, id);
      if (c.traits.some(t => t.k === 'cooked' || t.k === 'onebig')) continue;
      buy(s, id, b.cyc > .5 ? 2.5 : 4.2, S.worth(s, c) * (now(s) === 'crunch' || now(s) === 'recovery' ? 1.12 : 1.02));
    }
    for (const c of S.mine(s)) improve(s, c);
  },
  'steel and planes on max debt': s => { for (const id of Object.keys(s.sale)) if (S.meta(id).cyc > .55) buy(s, id, 9, S.street(s, s.co[id]) * 1.15); for (const c of S.mine(s)) improve(s, c); },
  'random clicking': s => {                                          // not a style, a stress test: touches every button in the game
    const r = () => S.rnd(s);
    for (const id of Object.keys(s.sale)) { if (r() < .4) { if (s.cash > S.accountantFee(s, s.co[id])) S.inspect(s, id); } if (r() < .5 && s.cash > 30) buy(s, id, r() * 7, S.street(s, s.co[id]) * (1 + r() * .4)); }
    const free = Object.values(s.co).filter(c => !c.owner && !s.sale[c.id]), f = free[Math.floor(r() * free.length)];
    if (f && r() < .15) { const p = S.askPrice(s, f), l = S.loan(s, f, S.maxTurns(s, f)); if (p <= S.canPay(s, l)) S.take(s, f.id, p, l.debt); }
    for (const c of S.mine(s)) {
      const all = S.projects(s, c).filter(p => !p.off), p = all[Math.floor(r() * all.length)];
      if (p) S.start(s, c.id, p.k, ['cutter', 'hunter', 'steady'][Math.floor(r() * 3)]);
      if (r() < .2 && S.cashOut(s, c) > 1) S.recap(s, c.id, S.cashOut(s, c) * r());
      if (r() < .2 && c.debt > 1) S.inject(s, c.id, Math.min(s.cash, c.debt) * r());
      if (r() < .12) sellIt(s, c.id); else if (r() < .15 && !S.canList(s, c)) S.list(s, c.id, Math.floor(r() * 3));
    }
  },
};

for (const [name, bot] of Object.entries(BOTS)) {
  const res = [], lost = []; let place1 = 0, deals = 0, riv = 0;
  for (let i = 0; i < runs; i++) {
    const s = S.newFund({ seed: 1000 + i * 77, no: fund });
    while (!s.over) { bot(s); ok(s, name); S.advance(s); while (s.queue.length) answer(s, s.queue.shift(), name === 'sharp'); ok(s, name + ' q' + s.q); }
    const r = S.score(s); res.push(r.times); place1 += r.place === 1; deals += s.exits.length; lost.push(s.exits.filter(x => x.how === 'seized').length);
    riv += r.table.filter(t => t.who !== 'you').reduce((a, t) => a + t.v, 0) / 3 / s.start;
  }
  res.sort((a, b) => a - b); const p = q => res[Math.floor(q * (runs - 1))].toFixed(2);
  console.log(name.padEnd(30), `median ${p(.5)}x  worst tenth ${p(.1)}x  best tenth ${p(.9)}x  first place ${(100 * place1 / runs).toFixed(0)}%  deals ${(deals / runs).toFixed(1)}  seized ${(lost.reduce((a, b) => a + b, 0) / runs).toFixed(1)}  rivals ${(riv / runs).toFixed(2)}x`);
}
