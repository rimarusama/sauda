// What you see and press. The rules live in sim.js, the city in world.js.
import { createWorld } from './world.js';
import * as S from './sim.js';
import { COMPANIES, TRAITS, RIVALS, PARTNERS, CEOS, REGIMES } from './data.js';
import { snd } from './sound.js';

const $ = id => document.getElementById(id), { cr, meta } = S;
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = x => `${Math.round(x * 100)}%`, times = x => `${x.toFixed(x >= 10 ? 0 : 1)}x`, wait = ms => new Promise(r => setTimeout(r, calm ? Math.min(ms, 500) : ms)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, COLORS = ['#ffb020', '#2fd4e6', '#ff62a8', '#f4f6ff'];
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: play on without saving */ } } };

let G = null, W, A = null, open = null, busy = false, hovered = null, loanAt = {};
const prefs = { sound: true, gfx: 'auto', hints: {}, best: {}, ...store.get('sauda-prefs') };
const save = () => { if (G) store.set('sauda-save', G); }, savePrefs = () => store.set('sauda-prefs', prefs);
const flat = () => innerHeight <= 560 && innerWidth > innerHeight, narrow = () => innerWidth <= 760 && !flat();   // flat: a phone on its side
const colorOf = who => who === 'you' ? G.color : S.RIVAL[who]?.color || '#b4c4d8';
const nameOf = (who, a) => who === 'you' ? 'You' : S.RIVAL[who]?.short || (l => l[0].toUpperCase() + l.slice(1))(a?.bidders.find(b => b.who === who)?.label || String(who));

// ---------- the city shows the state of play ----------
function paint(now) {
  for (const c of Object.values(G.co)) {
    const o = c.owner === 'you' || S.RIVAL[c.owner] ? c.owner : null;
    W.owner(c.id, o && colorOf(o), o === 'you' ? 1 : .8); W.sale(c.id, G.sale[c.id] && c.owner !== 'you'); W.dark(c.id, c.dark > G.q);
    W.height(c.id, clamp((S.worth(G, c) / G.base[c.id]) ** .42, .74, 1.5), now);
  }
  document.documentElement.style.setProperty('--you', G.color); document.body.dataset.season = G.q % 4;
  hud(); tags();
}
let shown = 0, counting = 0;
function roll(v) {
  cancelAnimationFrame(counting); const from = shown || v, t0 = performance.now(), put = x => { shown = x; $('hudValue').innerHTML = `${cr(x)}<i>${times(x / G.start)}</i>`; };
  if (calm || window.__still || Math.abs(from - v) < 1) return put(v); const step = now => { const t = clamp((now - t0) / 700, 0, 1); put(from + (v - from) * (1 - (1 - t) ** 3)); if (t < 1 && G) counting = requestAnimationFrame(step); }; counting = requestAnimationFrame(step);
}
function hud() {
  const v = S.fundValue(G); $('hudName').textContent = G.name; roll(v); $('hudCash').textContent = `${cr(G.cash)} in cash`;
  const n = S.QUARTERS; $('necklace').firstElementChild.innerHTML = Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * 2 - 1; return `<circle cx="${6 + i * 228 / (n - 1)}" cy="${(narrow() ? 14 : 7 + 21 * (1 - t * t)).toFixed(1)}" r="${i === G.q ? 5 : i % 4 ? 2.6 : 3.6}" class="${i === G.q ? 'now' : i < G.q ? 'on' : ''}"/>`; }).join('');
  $('hudWhen').textContent = `${S.label(G.q)}, ${S.QUARTERS - G.q} left`;
  $('hudMood').innerHTML = narrow() ? `${S.regime(G).name}<br>RBI ${G.repo.toFixed(2)}%` : `${S.regime(G).name}<br>RBI rate ${G.repo.toFixed(2)}%`;
  const sale = Object.keys(G.sale).length, own = S.mine(G).length;
  const spare = own && G.used < S.slots(G) && S.mine(G).some(c => S.projects(G, c).some(p => !p.off && p.k !== 'land')) ? S.slots(G) - G.used : 0;
  $('next').innerHTML = `Next quarter${spare ? `<small>${spare} project${spare > 1 ? 's' : ''} unused</small>` : ''}`;
  $('tabSale').innerHTML = `For sale <i>${sale}</i>`; $('tabMine').innerHTML = `Yours <i>${own}</i>`;
}
const labels = {};
function tags() {
  for (const { id, name } of COMPANIES) {
    const c = G.co[id], el = labels[id], you = c.owner === 'you', sale = G.sale[id] && !you, riv = S.RIVAL[c.owner];
    el.className = `tag ${sale ? 'sale' : you ? 'you' : riv ? 'rival' : ''} ${you && S.strain(c) > .86 ? 'warn' : ''}`; el.style.setProperty('--c', sale ? '' : you ? G.color : riv ? riv.color : ''); if (!riv || sale || you) el.style.removeProperty('--c');
    el.innerHTML = `${name}<small>${sale ? `For sale, about ${cr(S.street(G, c))}` : you ? S.strain(c) > .86 ? 'Loan trouble' : `Your stake ${cr(S.equity(G, c))}` : riv ? riv.short : c.owner === 'public' ? 'On the stock market' : 'Not for sale'}</small>`;
    el.dataset.keep = sale || you ? 1 : '';
  }
}
function placeTags() {
  const show = G && !busy && !A && !open && $('card').hidden && $('title').hidden && W.mode === 'board'; let left = 0, right = 0; const w = innerWidth, h = innerHeight, used = [];
  for (const { id } of COMPANIES) {
    const el = labels[id], p = W.screen(id, 1.03); const on = !!(show && p.front && Math.abs(p.x) < 1.02 && (el.dataset.keep || hovered === id));
    if (show && G.sale[id] && G.co[id].owner !== 'you' && (!p.front || Math.abs(p.x) > 1)) W.towers[id].a < W.shot.lt ? left++ : right++;
    if (on) { const x = clamp((p.x * .5 + .5) * w, 74, w - 74), half = 78; const top = flat() ? 122 : 132; let y = Math.max((.5 - p.y * .5) * h - 16, top); for (const u of used) if (Math.abs(u.x - x) < half + u.half && Math.abs(u.y - y) < 48) y = u.y - 52 < top ? u.y + 52 : u.y - 52; used.push({ x, y, half }); el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
    if (el.hidden === on) el.hidden = !on;
  }
  for (const [el, n, t] of [[$('edgeL'), left, 'left'], [$('edgeR'), right, 'right']]) { if (el.hidden !== !n) el.hidden = !n; if (n && el.dataset.n !== String(n)) { el.dataset.n = n; el.textContent = `${n} for sale`; el.setAttribute('aria-label', `Look ${t}: ${n} for sale`); } }
}

// ---------- hints, once each ----------
let hintTimer = 0;
function hint(key, text, ms = 9000) { if (prefs.hints[key]) return; prefs.hints[key] = 1; savePrefs(); $('hint').textContent = text; $('hint').hidden = false; clearTimeout(hintTimer); hintTimer = setTimeout(() => { $('hint').hidden = true; }, ms); }
const noHint = () => { $('hint').hidden = true; };

// ---------- cards: a question or some news, one at a time ----------
function card(html, { big, color } = {}) {                            // resolves with the data-v of whatever was pressed
  return new Promise(done => {
    const c = $('card'); c.className = big ? 'big' : ''; c.innerHTML = `<div class="bands" ${color ? `style="--b:${color}"` : ''}></div>${html}`; c.hidden = $('veil').hidden = false; c.scrollTop = 0; W.blur(.85); noHint();
    c.onclick = e => { const b = e.target.closest('[data-v]'); if (!b || b.disabled) return; snd.play('tap'); c.hidden = $('veil').hidden = true; W.blur(0); done(b.dataset.v); };
    c.querySelector('[data-focus], .go, .alt')?.focus({ preventScroll: true });
  });
}
const go = (t, v = 'ok') => `<button class="go" data-v="${v}">${t}</button>`, alt = (t, v) => `<button class="alt" data-v="${v}">${t}</button>`;
const spark = h => { const lo = Math.min(...h) * .9, hi = Math.max(...h) * 1.03, p = h.map((v, i) => `${(i / (h.length - 1) * 300).toFixed(1)},${(44 - (v - lo) / (hi - lo || 1) * 40).toFixed(1)}`).join(' L'); return `<svg class="spark" viewBox="0 0 300 46" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M0,46 L${p} L300,46 Z"/><path d="M${p}"/></svg>`; };
const secret = t => { const d = TRAITS[t.k]; return t.seen ? `<div class="secret ${d.bad ? 'bad' : 'good'}"><b>${d.bad ? '!' : '+'}</b><span><strong style="font-stretch:100%">${d.name}.</strong> ${d.text}</span></div>` : '<div class="secret"><b>?</b><span>Something the seller hasn’t mentioned</span></div>'; };

// ---------- a company, up close ----------
const clear = () => narrow() ? W.slide(0, .56, .40) : W.slide(-$('sheet').offsetWidth / innerWidth, 0, 1);       // slide the picture out from behind the sheet
function show(id) {
  if (busy || A) return; open = id; noHint(); document.body.classList.add('sheet'); $('bar').hidden = true; draw();
  clear();
  W.look('tower', id, calm ? 0 : 1.3); snd.play('open');
  if (G.co[id].owner !== 'you') hint('sheet', 'A company’s price is its yearly profit times a number. Drag the slider to borrow part of it, then start bidding.', 9000);
}
function hide(silent) {
  if (!open) return; open = null; $('sheet').hidden = true; document.body.classList.remove('sheet'); $('bar').hidden = false; W.slide(0, 0, 1); if (!silent) W.board(calm ? 0 : 1.2);
}
function draw() { const c = G.co[open]; $('sheet').hidden = false; $('sheet').innerHTML = c.owner === 'you' ? owned(c) : target(c); $('sheet').scrollTop = 0; if (c.owner !== 'you') slide(); else for (const m of $('sheet').querySelectorAll('.meter')) m.style.setProperty('--w', `${m.clientWidth}px`); }
const head = (c, line, color) => `<header><h2>${meta(c.id).name}</h2><p>${line}</p><div class="bands" style="--b:${color}"></div></header><button class="x" data-do="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button>`;
const swings = cyc => cyc < .15 ? 'Barely noticed' : cyc < .5 ? 'Falls a little' : cyc < .75 ? 'Falls hard' : 'Collapses';
const sellers = { owner: 'For sale. The owner wants out', fund: 'For sale by a rival fund', distress: 'Forced sale. The bank wants its money' };

const sensible = (c, price) => { let t = S.maxTurns(G, c); while (t > .05 && (!S.outlook(G, c, t, price).survives || S.loan(G, c, t).share > .5)) t -= .05; return +Math.max(0, t).toFixed(2); };   // start the slider at the most that survives a crash
function target(c) {                                                  // something you might buy
  const b = meta(c.id), sale = G.sale[c.id], riv = S.RIVAL[c.owner], st = S.street(G, c), price = sale ? st : S.askPrice(G, c), blind = c.traits.some(t => !t.seen), fee = S.accountantFee(G, c);
  return head(c, sale ? sellers[sale.kind] : riv ? `Owned by ${riv.name}` : c.owner === 'public' ? 'Listed on the stock market' : `${b.sector}. Not for sale`, sale ? 'var(--ink)' : riv ? riv.color : 'var(--line)') + `
  <p>${b.blurb}</p>
  <div class="facts">
    <div><span>${sale ? 'Likely price' : 'Market value'}</span><strong>${cr(st)} <small>${times(S.multiple(G, c))} profit</small></strong></div>
    <div><span>Yearly profit (EBITDA)</span><strong>${cr(S.reported(c))}</strong></div>
    <div><span>Profit growth</span><strong>${pct(S.growth(c))} <small>a year</small></strong></div>
    <div><span>In a bad economy, profit</span><strong style="font-size:21px;line-height:1.3">${swings(b.cyc)}</strong></div>
    <div class="wide">${spark(c.hist)}</div>
  </div>
  <div class="secrets"><h3>What they’re not telling you</h3>${c.traits.map(secret).join('')}
    ${blind && (sale || !riv) ? `<button class="alt" data-do="inspect" ${G.cash < fee ? 'disabled' : ''}>Send in the accountants<small>Costs ${S.has(G, 'auditor') ? 'nothing' : cr(fee)}, finds everything</small></button>` : ''}</div>
  ${riv && !sale ? `<p class="note">${riv.note} When they want out, a searchlight comes on.</p>` : `
  <div class="loan"><h3>How much will you borrow?</h3><strong id="turns"></strong>
    <input type="range" id="lev" min="0" max="${S.maxTurns(G, c).toFixed(2)}" step="0.05" value="${loanAt[c.id] ??= sensible(c, price)}" aria-label="Loan, in years of profit">
    <p id="terms"></p>
    <div class="facts odds"><div><span>Left alone for three years</span><strong id="good"></strong></div><div><span>If the economy crashes</span><strong id="bad"></strong></div></div><p class="note" id="yours"></p></div>
  ${sale ? '' : `<p class="note">They weren’t planning to sell, so they want ${pct(price / st - 1)} over the market price. No auction.</p>`}
  <footer><button class="go" data-do="${sale ? 'bid' : 'ask'}" id="act"></button></footer>`}`;
}
function slide() {                                                    // the borrowing slider and what it means
  const el = $('lev'); if (!el) return;
  const c = G.co[open], sale = G.sale[open], t = +el.value, L = S.loan(G, c, t), max = +el.max, price = sale ? S.street(G, c) : S.askPrice(G, c), debt = Math.min(L.debt, price * .85), need = price * (1 + S.fee(G)) - debt; loanAt[open] = t;
  const at = share => { for (let x = 0; x <= max; x += .05) if (S.loan(G, c, x).share > share) return `${x / max * 100}%`; return '100%'; };
  el.style.setProperty('--safe', at(.42)); el.style.setProperty('--hot', at(.62));
  $('turns').innerHTML = t ? `${cr(L.debt)} <small>${times(t)} profit</small>` : 'Nothing';
  $('terms').innerHTML = !t ? 'All your own money. Nobody can take the company away.' : `The bank charges ${L.rate.toFixed(1)}%. Interest eats <b class="${L.share > .62 ? 'down' : L.share > .42 ? '' : 'up'}">${pct(L.share)} of its profit</b>.`;
  const o = S.outlook(G, c, t, price); $('good').textContent = `${o.good.toFixed(2)}x your money`; $('bad').textContent = o.survives ? 'You survive' : 'The bank steps in'; $('bad').className = o.survives ? 'up' : 'down';
  const enough = S.canPay(G, { debt: L.debt }) >= (sale ? price * .8 : price);
  $('yours').textContent = `You’d put in about ${cr(need)}, fees included, and you have ${cr(G.cash)}. The company repays the loan, not you.`;
  const b = $('act'); b.disabled = !enough || G.q >= S.QUARTERS; b.innerHTML = enough ? sale ? 'Start bidding' : `Buy it for ${cr(price)}` : 'You can’t afford it with this loan';
}
function owned(c) {                                                   // something you run
  const v = S.worth(G, c), eq = S.equity(G, c), t = S.turnsOf(c), x = (eq + c.buy.got) / c.buy.put, st = S.strain(c), left = S.slots(G) - G.used, out = S.cashOut(G, c), why = S.canList(G, c), sold = c.tried === G.q;
  const off = { team: 'Your team is busy until next quarter', running: 'Already under way', done: 'Done here', cash: 'Not enough cash' };
  return head(c, `Yours since ${S.label(c.buy.q)}`, 'var(--you)') + `
  <div class="facts"><div><span>Your stake</span><strong>${cr(eq)}</strong></div><div><span>For each rupee you put in</span><strong class="${x >= 1 ? 'up' : 'down'}">₹${x.toFixed(2)}</strong></div></div>
  <div><div class="stack" role="img" aria-label="Worth ${cr(v)}: ${cr(Math.max(0, c.debt))} loan, ${cr(eq)} yours">${c.debt > 0 ? `<div class="owe" style="flex:0 0 ${clamp(c.debt / v * 100, 4, 100)}%">Loan<br>${cr(c.debt)}</div>` : ''}<div class="own" style="flex:1 1 0">Yours<br>${cr(eq)}</div></div><small>Worth ${cr(v)}, ${times(S.multiple(G, c))} its profit</small></div>
  <div class="facts"><div><span>Yearly profit (EBITDA)</span><strong>${cr(S.profit(c))}</strong></div><div><span>Growth</span><strong>${pct(S.growth(c))} <small>a year</small></strong></div><div class="wide">${spark(c.hist)}</div></div>
  ${c.debt > 0 ? `<div><h3>Bank’s patience</h3><div class="meter" style="margin:7px 0"><i style="width:${clamp(st * 100, 3, 100)}%"></i></div><small>Owes ${times(t)} its profit at ${c.rateNow.toFixed(1)}%. ${st >= .86 ? '<b class="down">Close to breaking the loan rules.</b>' : `The bank steps in at ${times(c.cov)}, or if interest eats over 83% of profit.`}</small></div>` : '<small>No loan left. All of it is yours.</small>'}
  <div class="jobs"><h3>Improve it</h3><small>${left > 0 ? `Your team can start ${left} more project${left > 1 ? 's' : ''} this quarter.` : 'Your team is busy until next quarter.'}</small>
    ${S.projects(G, c).map(p => `<button class="job" data-do="job" data-k="${p.k}" ${p.off ? 'disabled' : ''}><b>${p.t}</b><small>${p.off ? off[p.off] : p.sub}</small></button>`).join('')}</div>
  <div class="jobs"><h3>Move money</h3>
    <button class="job" data-do="recap" ${out < S.profit(c) * .1 || c.recapped === G.q ? 'disabled' : ''}><b>Borrow more and pay yourself</b><small>${out < S.profit(c) * .1 ? 'Banks won’t lend any more against it' : `Up to ${cr(out)} into your fund. The company owes it`}</small></button>
    ${c.debt > 0 ? `<button class="job" data-do="inject" ${G.cash < 1 ? 'disabled' : ''}><b>Pay down its loan</b><small>Use your cash to make the bank happy</small></button>` : ''}</div>
  ${c.traits.length ? `<div class="secrets"><h3>What you found inside</h3>${c.traits.map(secret).join('')}</div>` : ''}
  <div class="jobs"><h3>Sell it</h3><button class="go" data-do="sell" ${sold ? 'disabled' : ''}>${sold ? 'Buyers will come back next quarter' : 'Hold an auction'}</button>
    <button class="job" data-do="list" ${why ? 'disabled' : ''}><b>List it on the stock market</b><small>${why || 'Name your price. 60% now, the rest in two quarters'}</small></button></div>`;
}
$('sheet').addEventListener('input', slide);
$('sheet').addEventListener('click', async e => {
  const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; const c = G.co[open], id = open, n = meta(id).name; snd.play('tap');
  if (b.dataset.do === 'close') hide();
  if (b.dataset.do === 'inspect') { S.inspect(G, id); save(); snd.play('paper'); draw(); hud(); }
  if (b.dataset.do === 'bid') war(id);
  if (b.dataset.do === 'ask') { const p = S.askPrice(G, c), L = S.loan(G, c, loanAt[id]); hide(true); won(id, p, L.debt); }
  if (b.dataset.do === 'sell') auctionOff(id);
  if (b.dataset.do === 'job') {
    const k = b.dataset.k; let boss;
    if (k === 'ceo') { boss = await card(`<h2>Who should run ${n}?</h2><div class="opts">${CEOS.map(o => alt(`${o.name}<small>${o.text}</small>`, o.id)).join('')}${alt('Keep the current boss', '')}</div>`); if (!boss) return; }
    const said = S.start(G, id, k, boss); save(); paint(); draw(); snd.play('work'); toast(said);
  }
  if (b.dataset.do === 'recap') { const most = S.cashOut(G, c), v = await card(`<h2>Pay yourself from ${n}</h2><p>The company borrows more and hands the cash to your fund. You take your money off the table. The company is left owing it.</p><div class="opts">${[1, .5].map(k => alt(`Take ${cr(most * k)}<small>Its loan becomes ${times((c.debt + most * k) / S.profit(c))} its profit</small>`, k)).join('')}${alt('Leave it', '')}</div>`); if (v) { S.recap(G, id, most * v); c.recapped = G.q; save(); paint(); draw(); snd.play('coins'); } }
  if (b.dataset.do === 'inject') { const most = Math.min(G.cash, c.debt), v = await card(`<h2>Pay down ${n}’s loan</h2><p>It owes ${cr(c.debt)}. You have ${cr(G.cash)}.</p><div class="opts">${[.25, .5, 1].map(k => alt(`Pay ${cr(most * k)}`, k)).join('')}${alt('Keep the cash', '')}</div>`); if (v) { S.inject(G, id, most * v); save(); paint(); draw(); snd.play('coins'); } }
  if (b.dataset.do === 'list') listing(id);
});
let toastTimer = 0;
function toast(t) { if (!t) return; $('hint').textContent = t; $('hint').hidden = false; clearTimeout(hintTimer); clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('hint').hidden = true; }, 5200); }

// ---------- a bidding war, buying or selling ----------
function stage(id) {
  hide(true); $('bar').hidden = true; $('hud').hidden = narrow(); document.body.classList.add('selling'); $('ring').hidden = false; ring();
  const h = $('ring').offsetHeight / innerHeight; W.slide(0, h * .88, .92 - h); W.look('auction', id, calm ? 0 : 1.7); snd.tempo(1);
}
function unstage() { if (A) W.bands(A.id, null); A = null; $('ring').hidden = true; for (const p of document.querySelectorAll('.pin')) p.remove(); document.body.classList.remove('selling'); $('hud').hidden = false; $('bar').hidden = false; W.slide(0, 0, 1); snd.tempo(0); }
const level = p => clamp((p - A.start * .88) / (Math.max(A.street * 1.32, A.price * 1.06) - A.start * .88), .03, .97);
function war(id) { const c = G.co[id]; A = S.openAuction(G, id, S.loan(G, c, loanAt[id]).debt); A.delay = A.sealed ? 1e9 : 1.9; stage(id); if (A.sealed) return hint('sealed', 'Everyone writes down one number. The highest wins and pays it, so a wild guess costs you.', 11000); hint('war', 'Bid until the price stops making sense, then walk away. Rivals who take longer to answer are close to quitting.', 11000); }
function auctionOff(id) { A = S.openSale(G, id); A.delay = 1.9; G.co[id].tried = G.q; stage(id); hint('sellwar', 'Let them fight. You can take the best offer at any moment.', 8000); }
function ring() {
  if (A.sealed && !A.done) return envelope();
  const a = A, sell = a.side === 'sell', you = a.lead === 'you', cap = S.canPay(G, a), nx = S.nextBid(a), jump = a.price + a.step * 4, c = G.co[a.id], over = a.price / a.street - 1, L = $('ring');
  L.style.setProperty('--lead', a.lead ? colorOf(a.lead) : 'var(--line)');
  const call = a.call === 1 ? 'Going once…' : a.call === 2 ? 'Going twice…' : a.delay > 0 ? `${a.bidders.length ? `${a.bidders.length} ${sell ? 'buyer' : 'rival'}${a.bidders.length > 1 ? 's' : ''} in the room` : 'Nobody else turned up'}` : you ? 'You’re in front' : a.lead ? `${nameOf(a.lead, a)} ${sell ? 'offers' : 'leads'}` : sell ? 'Waiting for the first offer' : 'Who will open?';
  L.innerHTML = `<div class="bands"></div><div class="price"><div><small>${sell ? 'Best offer for' : 'Price of'} ${meta(a.id).name}</small><strong>${a.lead || !sell ? cr(a.price) : '…'}</strong></div><div><div class="call ${a.call ? 'hot' : ''}">${call}</div><small>${sell ? a.lead ? `You’d keep ${cr(Math.max(0, a.price * (1 - S.fee(G)) - c.debt))}` : `Market says ${cr(a.street)}` : `${(a.price / S.reported(c)).toFixed(1)}x profit, ${Math.abs(over) < .005 ? 'the market price' : `${pct(Math.abs(over))} ${over > 0 ? 'over' : 'under'} market`}`}</small></div></div>
  <div class="who">${a.bidders.map(b => { const need = nx / b.max; return `<span class="${b.out ? 'out' : b.who === a.lead ? 'lead' : ''} ${!sell && S.has(G, 'reader') && !b.out && need > .94 ? 'near' : ''}" style="--c:${colorOf(b.who)}">${nameOf(b.who, a)}${!sell && S.has(G, 'reader') && !b.out && need > .94 ? ', nearly out' : ''}</span>`; }).join('')}${sell ? '' : `<span class="${you ? 'lead' : ''}" style="--c:${G.color}">You</span>`}</div>
  <div class="row">${sell
    ? `<button class="go" data-a="take" ${a.lead ? '' : 'disabled'}>Take ${a.lead ? cr(a.price) : 'an offer'}</button>${a.call === 2 && a.pushes < 2 ? '<button class="alt" data-a="push">Ask for more<small>They may walk away</small></button>' : ''}<button class="alt" data-a="off">Keep the company</button>`
    : `<button class="go" data-a="bid" ${you || nx > cap ? 'disabled' : ''}>${nx > cap ? 'Out of money' : `Bid ${cr(nx)}`}</button><button class="alt" data-a="jump" ${you || !a.lead || jump > cap ? 'disabled' : ''}>Jump to ${cr(jump)}<small>Might scare them off</small></button><button class="alt" data-a="walk" ${you ? 'disabled' : ''}>Walk away</button>`}</div>`;
  W.bands(a.id, a.bids.filter(b => !b.fell).map(b => ({ to: level(b.price), color: colorOf(b.who) })), a.lead ? level(a.price) : 0, a.lead ? colorOf(a.lead) : '#ffffff');
}
function envelope() {                                                 // a sealed bid: one slider, one chance
  const a = A, c = G.co[a.id], cap = S.canPay(G, a), lo = a.start, hi = Math.max(lo + a.step, Math.floor(Math.min(cap, a.street * 1.5) / a.step) * a.step), poor = cap < lo;
  $('ring').style.setProperty('--lead', G.color); $('ring').innerHTML = `<div class="bands"></div><div class="price"><div><small>Your sealed bid for ${meta(a.id).name}</small><strong id="mine"></strong></div><div><div class="call">Sealed bids</div><small id="vs"></small></div></div>
  <div class="who">${a.bidders.map(b => `<span style="--c:${colorOf(b.who)}">${nameOf(b.who, a)}</span>`).join('')}</div>
  <input type="range" id="secret" class="flat" min="${lo}" max="${hi}" step="${a.step}" value="${Math.min(hi, Math.round(a.street / a.step) * a.step)}" aria-label="Your bid" ${poor ? 'disabled' : ''}>
  <div class="row"><button class="go" data-a="seal" ${poor ? 'disabled' : ''}>${poor ? 'You can’t reach the minimum' : 'Seal it and send it'}</button><button class="alt" data-a="walk">Walk away</button></div>`;
  const show = () => { const p = +$('secret').value, over = p / a.street - 1; $('mine').textContent = cr(p); $('vs').textContent = `${(p / S.reported(c)).toFixed(1)}x profit, ${Math.abs(over) < .012 ? 'the market price' : `${pct(Math.abs(over))} ${over > 0 ? 'over' : 'under'} market`}`; W.bands(a.id, [{ to: level(p), color: G.color }], level(p), G.color); };
  $('secret').oninput = show; show();
}
async function reveal() {                                             // open them one by one, lowest first
  const a = A, all = S.seal(G, a, +$('secret').value), L = $('ring'); a.done = true; busy = true; L.querySelector('.row').remove(); L.querySelector('input').remove(); snd.play('paper'); await wait(700);
  for (let i = 0; i < all.length; i++) { if (i === all.length - 1) { L.querySelector('.call').textContent = 'And the highest…'; snd.play('call', 1); await wait(1300); }
    const b = all[i]; L.style.setProperty('--lead', colorOf(b.who)); $('mine').textContent = cr(b.price); L.querySelector('small').textContent = 'The envelope says'; L.querySelector('.call').textContent = nameOf(b.who, a); $('vs').textContent = `${(b.price / S.reported(G.co[a.id])).toFixed(1)}x profit`; W.bands(a.id, all.slice(0, i + 1).map(x => ({ to: level(x.price), color: colorOf(x.who) })), level(b.price), colorOf(b.who)); snd.play(b.who === 'you' ? 'you' : 'bid'); W.shake(.8); await wait(1150); }
  ended();
}
$('ring').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || !A || A.done) return; const a = A, k = b.dataset.a; noHint();
  if (k === 'bid' || k === 'jump') { S.bid(G, a, k === 'bid' ? S.nextBid(a) : a.price + a.step * 4); a.delay = 0; snd.play('you'); W.shake(k === 'jump' ? 1.6 : .7); ring(); }
  if (k === 'seal') return reveal();
  if (k === 'walk') { if (a.lead) { a.done = true; ended(); } else { unstage(); W.board(); } }
  if (k === 'take') { a.done = true; ended(); }
  if (k === 'push') { const ok = S.push(G, a); snd.play(ok ? 'bid' : 'out'); toast(ok ? 'They grumbled, and paid up.' : a.lead ? 'They walked. The next best offer still stands.' : 'They walked, and nobody else is left.'); if (!a.lead) { unstage(); W.board(); save(); } else ring(); }
  if (k === 'off') { unstage(); W.board(); save(); toast('You kept it. Buyers will come back next quarter.'); }
});
function war_(dt) {                                                   // runs every frame while a war is on
  if (A.delay > 0) { A.delay -= dt; if (A.delay <= 0) ring(); return pins(); }
  const e = S.tickAuction(G, A, dt); pins(); if (!e) return;
  if (e.type === 'bid') { snd.play('bid', A.bids.length); W.shake(.5); } if (e.type === 'out') snd.play('out'); if (e.type === 'call') snd.play('call', e.n);
  snd.tempo(1 + Math.min(1.2, A.bids.length * .07)); if (e.type === 'sold') return ended(); ring();
}
function pins() {                                                     // the market’s guess and your limit, marked on the building
  const marks = [['m', A.street, `Market says ${cr(A.street)}`]]; if (A.side === 'buy') marks.push(['c', S.canPay(G, A), `All you can pay, ${cr(S.canPay(G, A))}`]);
  for (const [k, p, t] of marks) { const id = 'pin' + k, on = p < A.street * 1.3; let el = $(id); if (!on) { el?.remove(); continue; } if (!el) { el = Object.assign(document.createElement('div'), { id, className: 'pin' }); $('labels').append(el); } if (el.textContent !== t) el.textContent = t;
    const s = W.screen(A.id, level(p)), tall = Math.abs(W.screen(A.id, 1).y - W.screen(A.id, 0).y) * innerHeight / 2; el.style.transform = `translate(${Math.min((s.x * .5 + .5) * innerWidth + tall * .13 + 48, innerWidth - el.offsetWidth - 8)}px, ${(.5 - s.y * .5) * innerHeight - 13}px)`; }
}
async function ended() {
  const a = A, c = G.co[a.id], n = meta(a.id).name; busy = true; if (!a.lead) { toast(a.side === 'buy' ? 'Nobody bid. It’s still for sale.' : 'No takers. You keep it.'); unstage(); W.board(); busy = false; return save(); }
  snd.play('sold'); snd.tempo(0); W.shake(2.4); W.bands(a.id, [{ to: 1, color: colorOf(a.lead) }], 1, colorOf(a.lead)); $('ring').hidden = true; await wait(900);
  if (a.side === 'sell') { const who = S.RIVAL[a.lead] ? a.lead : nameOf(a.lead, a); unstage(); return exited(S.sell(G, a.id, a.price, who)); }
  if (a.lead === 'you') { const last = [...a.bids].reverse().find(b => S.RIVAL[b.who])?.who; unstage(); return won(a.id, a.price, a.debt, last); }
  S.lost(G, a.id, a.lead, a.price); unstage(); save(); paint(); snd.play('lose');
  const over = a.price / a.street - 1; await card(`<h2>${nameOf(a.lead, a)} takes ${n}</h2><p>Sold for ${cr(a.price)}, ${over > .02 ? `${pct(over)} over the market price. Let them have it.` : over < -.02 ? `${pct(-over)} under the market price. That was a bargain.` : 'right at the market price.'}</p>${quip(a.lead, 'won')}${go('Back to the Drive')}`, { color: colorOf(a.lead) }); W.board(); busy = false;
}
async function won(id, price, debt, beaten) {
  busy = true; const c = G.co[id], n = meta(id).name, blind = c.traits.filter(t => !t.seen).length, found = S.take(G, id, price, debt); save(); paint(); W.look('tower', id, 1.6); W.fireworks(calm ? 0 : 5, G.color); snd.play('win');
  await wait(1500);
  await card(`<div class="shout" lang="hi">सौदा पक्का!</div><h2>${n} is yours</h2><p>You paid ${cr(price)}${S.fee(G) ? ' plus fees' : ''}: ${cr(c.buy.put)} from your fund, ${cr(c.debt)} from the bank.</p>${quip(beaten, 'lost')}${blind ? `<div class="secrets"><h3>Here’s what they didn’t tell you</h3>${found.map(secret).join('')}</div>` : ''}${go('Get to work')}`, { color: G.color });
  busy = false; show(id); hint('own', 'Now make it worth more. Pick two projects, then press Next quarter. Its profit pays down the loan while you wait.', 12000);
}
const quip = (who, k) => { const r = S.RIVAL[who]; return r ? `<p class="quip" style="--c:${r.color}">${r[k][Math.floor(Math.random() * r[k].length)]}<small>${r.name}</small></p>` : ''; };
const toy = (x, small) => { const lost = x.how === 'seized', n = meta(x.id).name; return `<div class="toy ${x.times < 1 ? 'lost' : ''}">${small ? '' : `<small>${lost ? 'A lesson, recorded' : 'This appears as a matter of record only'}</small>`}<h3>${n}</h3><hr><strong>${lost ? 'Lost' : cr(x.price)}</strong><span>${lost ? 'taken by the bank' : x.how === 'listing' ? 'listed on the stock market' : x.how === 'forced' ? 'sold in a hurry' : `sold to ${esc(S.RIVAL[x.buyer]?.name || x.buyer.replace(/^A /, 'a ').replace(/^An /, 'an '))}`}</span>${small ? '' : `<span>by ${esc(G.name)}</span>`}<span class="times">${x.times.toFixed(1)}x</span>${small ? '' : `<small>in ${x.q1 - x.q0 || 1} quarter${x.q1 - x.q0 > 1 ? 's' : ''}</small>`}</div>`; };
function bridge(x) {                                                  // where the money came from: the question every buyout interview asks
  const b = x.bridge, rows = [['Growing its profit', b.profit], ['A better price per rupee of profit', b.multiple], ['Paying off the loan', b.debt]], top = Math.max(...rows.map(r => Math.abs(r[1])), .1);
  return `<div class="bridge"><h3>Where the ${x.out >= x.inn ? 'gain' : 'loss'} came from</h3>${rows.map(([t, v]) => `<div class="${v < 0 ? 'neg' : ''}"><span style="text-align:left;font-weight:500">${t}</span><i style="width:${Math.max(1, Math.abs(v) / top * 100)}%"></i><span>${v >= 0 ? '+' : ''}${cr(v)}</span></div>`).join('')}</div>`;
}
async function exited(x) {
  busy = true; save(); paint(); W.look('tower', x.id, 1.4); if (x.times > 1.05 && !calm) W.fireworks(4, G.color); snd.play(x.times >= 1 ? 'coins' : 'lose'); await wait(1200);
  await card(`${toy(x)}<h2>${x.times >= 3 ? 'That’s one for the interview' : x.times >= 1.4 ? 'A good sale' : x.times >= 1.05 ? 'A small win' : x.times >= .97 ? 'You got your money back' : 'You lost money on this one'}</h2><p>You put in ${cr(x.inn)} and took out ${cr(x.out)}. ${x.times >= 1 && x.q1 - x.q0 > 0 ? `That’s ${pct(x.yearly)} a year.` : ''}</p>${bridge(x)}${go('Put it on the shelf')}`);
  W.board(); busy = false; save();
}
async function listing(id) {
  const c = G.co[id], n = meta(id).name, v = S.worth(G, c);
  const i = await card(`<h2>What’s ${n} worth to the public?</h2><p>You sell 60% on the day and the rest two quarters later, at whatever the price is then. Ask too much and nobody buys.</p><div class="opts">${S.LISTING.map((l, i) => alt(`${l.t}: ${cr(v * l.x * (S.has(G, 'listing') ? 1.08 : 1))}<small>${pct(S.listingOdds(G, i))} chance it sells</small>`, i)).join('')}${alt('Not today', '')}</div>`); if (i === '') return;
  hide(true); busy = true; W.look('auction', id, 1.4); snd.play('bell'); await wait(1700); const x = S.list(G, id, +i); save();
  if (!x) { snd.play('lose'); await card(`<h2>The listing failed</h2><p>Not enough people wanted shares at that price. The bankers still sent a bill for ${cr(v * .015)}, and you’ll have to wait two quarters to try again.</p>${go('Right')}`); W.board(); busy = false; return paint(); }
  toast(`The bell rang. Shares ${x.pop >= 0 ? 'rose' : 'fell'} ${pct(Math.abs(x.pop))} on day one.`); exited(x);
}

// ---------- three months pass ----------
const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];
async function next() {
  if (busy) return; busy = true; hide(true); noHint(); $('bar').hidden = true; snd.play('next'); const q0 = G.q % 4; W.slide(0, 0, 1); W.bay(calm ? 0 : 2.2);
  const rep = S.advance(G); save(); W.season(G.q, calm ? 0 : 4); const L = $('lapse'); L.hidden = false;
  for (let i = 0; i < 3; i++) { L.textContent = MONTHS[q0 * 3 + i]; await wait(1050); } snd.season(G.q % 4); paint(); L.innerHTML = `<div>${G.over ? 'Time’s up' : S.label(G.q)}</div>`; await wait(1000); L.hidden = true;
  if (G.over) return finale(rep);
  await report(rep); await letters(); busy = false; save(); paint(); $('bar').hidden = false; W.board();
  if (!S.mine(G).length && !G.stakes.length && G.cash < 18 * G.scale) { busy = true; await card(`<h2>The money’s gone</h2><p>There isn’t enough left to buy anything. Your investors have stopped answering your calls.</p>${go('See how it ended')}`); G.over = true; G.hist.push(G.cash); save(); return finale({ forced: [] }); }
  if (G.q === 1) hint('second', 'Swipe or drag to look along the Drive. Tap any tower to see what it’s worth.', 7000);
  if (S.regime(G).name === 'Boom' && S.mine(G).some(c => S.equity(G, c) > c.buy.put * 1.5)) hint('boom', 'Buyers are paying more than usual. If you’ve finished fixing something, this is the time to sell it.', 9000);
  if (S.regime(G).name === 'Rates rising') hint('tight', 'Rates are climbing and every loan gets dearer. A crunch often follows, so think about selling or paying loans down.', 10000);
  if (S.regime(G).name === 'Credit crunch') hint('crunch', 'Companies are cheap and nobody can borrow. If you kept cash, this is your moment.', 9000);
  if (G.q === S.QUARTERS - 3) hint('late', 'Three quarters left. Anything you still own at the end is sold in a hurry, at 8% less.', 9000);
}
async function report(rep) {
  const d = rep.now - rep.was, lines = rep.co.map(c => { const k = c.e / c.was - 1; return `<div><b>${meta(c.id).name}${c.strain > .86 ? ' <span class="down">loan trouble</span>' : ''}</b><span>Profit <span class="${k >= 0 ? 'up' : 'down'}">${k >= 0 ? '▲' : '▼'} ${pct(Math.abs(k))}</span>, stake ${c.d >= 0 ? '+' : ''}${cr(c.d)}</span></div>`; }).join('');
  snd.play(d >= 0 ? 'good' : 'bad');
  await card(`<h2>${S.label(G.q)}</h2><p>Your fund is worth ${cr(rep.now)}, <span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? 'up' : 'down'} ${cr(Math.abs(d))}</span> in three months.</p>${lines ? `<div class="lines">${lines}</div>` : ''}<div class="news">${G.news.map(n => `<p style="font-size:inherit">${n}</p>`).join('')}</div>${go('Carry on')}`);
}
async function letters() {                                            // the bank, surprises, new partners
  while (G.queue.length) {
    const q = G.queue[0], c = q.id && G.co[q.id];
    if (q.e === 'partner') {
      const p = await card(`<h2>A new year. Who joins the firm?</h2><div class="people">${q.picks.map(p => `<button class="person" data-v="${p}"><b>${PARTNERS[p].name}</b><small>${PARTNERS[p].job}</small><p>${PARTNERS[p].text}</p></button>`).join('')}</div>`, { big: true }); G.partners.push(p); if (p === 'rolodex' || p === 'auditor') S.market(G);
    } else if (q.id && c.owner !== 'you') { /* sold or lost meanwhile */
    } else if (q.e === 'seized') { const x = S.seize(G, q.id); G.queue.shift(); save(); paint(); await seized(x); continue;
    } else {
      const d = S.eventOf(q), opts = d.opts(G, c, q.x); if (q.id) { W.look('tower', q.id, 1.2); await wait(700); } snd.play(q.e === 'bank' ? 'alarm' : 'letter');
      const i = await card(`<h2>${d.title}</h2><p>${d.text(G, c, q.x)}</p><div class="opts">${opts.map((o, i) => `<button class="alt" data-v="${i}" ${o.off ? 'disabled' : ''}>${o.t}<small>${o.sub}</small></button>`).join('')}</div>`, { color: q.e === 'bank' ? '#ff5a3c' : '' }), r = S.choose(G, q, +i); G.queue.shift(); save(); paint();
      if (r.sold) { await exited(r.sold); busy = true; continue; } if (r.seized) { await seized(r.seized); continue; }
      await card(`<p style="font-size:21px;line-height:1.3">${r.text}</p>${go('Carry on')}`); continue;
    }
    G.queue.shift(); save();
  }
}
async function seized(x) { W.look('tower', x.id, 1); snd.play('dark'); await wait(1600); await card(`<h2>The bank has taken ${meta(x.id).name}</h2><p>The lights went off at noon. You had put in ${cr(x.inn)} and got ${cr(x.out)} back. Borrowing less would have saved it.</p>${go('Learn from it')}`, { color: '#ff5a3c' }); }

// ---------- the end of a fund ----------
async function finale(rep) {
  const r = S.score(G), good = r.times >= 2, best = [...G.exits].sort((a, b) => b.times - a.times), top = Math.max(r.times, r.table[0].v / G.start, r.index), won = r.place === 1; prefs.best[G.no] = Math.max(prefs.best[G.no] || 0, r.times); savePrefs(); save(); paint(); W.season(2, 3); W.bay(3); if (good && !calm) W.fireworks(14, G.color); snd.play(good ? 'win' : 'lose'); await wait(1800);
  const line = r.times < 1 ? 'Your investors lost money. They will bring it up at weddings.' : r.times < r.fd ? 'You worked for six years and lost to a fixed deposit.' : r.times < r.index ? 'You beat a fixed deposit. You didn’t beat the index.' : r.times < 3 ? 'You beat the index after six years of phone calls. That’s a real fund.' : r.times < 4.5 ? 'Investors are queueing up for your next one.' : 'They’ll be teaching this one in business schools.';
  const bars = [...r.table.map(t => ({ n: t.name, v: t.v / G.start, c: t.color, me: t.who === 'you' })), { n: 'The index at 12% a year', v: r.index, c: '#8d86a0' }, { n: 'A fixed deposit at 7%', v: r.fd, c: '#8d86a0' }].sort((a, b) => b.v - a.v);
  const v = await card(`<h2>${won ? 'First on Marine Drive' : `You turned ${cr(G.start)} into ${cr(G.cash)}`}</h2><p>${won ? `You turned ${cr(G.start)} into ${cr(G.cash)}. ` : ''}${line} That’s ${r.yearly < 0 ? 'a loss of ' : ''}${Math.abs(r.yearly * 100).toFixed(1)}% a year.</p>
  <div class="bars">${bars.map(b => `<div class="${b.me ? 'me' : ''}"><b>${esc(b.n)}</b><i style="width:${Math.max(1, b.v / top * 100)}%;--c:${b.c}"></i><span>${b.v.toFixed(1)}x</span></div>`).join('')}</div>
  ${S.lessons(G).length ? `<div class="news"><h3>What made the difference</h3>${S.lessons(G).map(l => `<p style="font-size:inherit">${l}</p>`).join('')}</div>` : ''}
  ${best.length ? `<h3>Your shelf</h3><div class="shelf">${best.map(x => toy(x, true)).join('')}</div>` : ''}${rep.forced?.length ? `<p class="note">${rep.forced.map(x => meta(x.id).name).join(', ')} went in a hurry, at 8% under the market.</p>` : ''}
  <div class="row">${good && G.no < 3 ? go(`Raise ${cr(S.newFund({ seed: 1, no: G.no + 1 }).start)} for your next fund`, 'up') : ''}${good && G.no < 3 ? alt('Play this fund again', 'again') : go('Play again', 'again')}${alt('Copy your result', 'copy')}</div>`, { big: true, color: G.color });
  if (v === 'copy') { try { await navigator.clipboard.writeText(`Sauda: I turned ${cr(G.start)} into ${cr(G.cash)} in six years (${r.times.toFixed(1)}x, ${(r.yearly * 100).toFixed(0)}% a year) and came ${['first', 'second', 'third', 'last'][r.place - 1]} on Marine Drive.`); toast('Copied. Paste it anywhere.'); } catch { toast('Your browser wouldn’t let the game copy that.'); } return finale(rep); }
  begin({ name: G.name, color: G.color, no: v === 'up' ? G.no + 1 : G.no });
}

// ---------- lists, menu, title ----------
document.querySelector('.tabs').addEventListener('click', async e => {
  const k = e.target.closest('[data-list]')?.dataset.list; if (!k || busy) return; snd.play('tap'); let html;
  if (k === 'table') { const r = S.score(G), t = [{ who: 'you', name: G.name, v: S.fundValue(G), color: G.color }, ...RIVALS.map(x => ({ who: x.id, name: x.name, v: S.rivalValue(G, x.id), color: x.color, note: x.note }))].sort((a, b) => b.v - a.v), top = t[0].v; html = `<h2>Who’s ahead</h2><div class="bars">${t.map(x => `<div class="${x.who === 'you' ? 'me' : ''}"><b>${esc(x.name)}</b><i style="width:${x.v / top * 100}%;--c:${x.color}"></i><span>${times(x.v / G.start)}</span></div>`).join('')}</div>${RIVALS.map(x => `<p class="note"><b style="color:${x.color}">${x.name}.</b> ${x.note}</p>`).join('')}${G.exits.length ? `<h3>Your shelf</h3><div class="shelf">${G.exits.map(x => toy(x, true)).join('')}</div>` : ''}${G.partners.length ? `<h3>Your partners</h3>${G.partners.map(p => `<p class="note"><b style="color:var(--ink)">${PARTNERS[p].name}.</b> ${PARTNERS[p].text}</p>`).join('')}` : ''}${alt('Close', '')}`; }
  else { const list = k === 'sale' ? Object.keys(G.sale).filter(id => G.co[id].owner !== 'you') : S.mine(G).map(c => c.id); html = `<h2>${k === 'sale' ? 'For sale this quarter' : 'What you own'}</h2>${list.length ? `<div class="opts">${list.map(id => { const c = G.co[id]; return alt(`${meta(id).name}<small>${k === 'sale' ? `${meta(id).sector}. About ${cr(S.street(G, c))}, ${times(S.multiple(G, c))} profit` : `Your stake ${cr(S.equity(G, c))}, loan ${cr(Math.max(0, c.debt))}`}</small>`, id); }).join('')}</div>` : `<p>${k === 'sale' ? 'Nothing right now. Try an owner who isn’t selling, or wait a quarter.' : 'Nothing yet. Look for a searchlight on the Drive.'}</p>`}${alt('Close', '')}`; }
  const id = await card(html); if (id) show(id);
});
const HOW = `<h2>How it works</h2><div class="how">${[['Buy', 'A searchlight means a company is for sale. The bank lends part of the price, and the company repays it.'], ['Fix', 'Your team runs two projects a quarter. Cut costs, push growth, change the boss or buy a small rival.'], ['Watch the loan', 'If profit falls too far, the bank takes the company and you lose everything you put in.'], ['Sell', 'Prices swing with the economy. Sell when buyers are excited, and keep some cash for when they’re not.'], ['Win', 'You have 24 quarters. Finish richer than three rival funds.']].map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join('')}</div>`;
$('menuBtn').addEventListener('click', menu); $('necklace').addEventListener('click', async () => { if (!busy) await card(`<h2>${S.regime(G).name}</h2><p>${S.regime(G).line}</p><div class="facts"><div><span>RBI rate</span><strong>${G.repo.toFixed(2)}%</strong></div><div><span>Banks lend up to</span><strong>${times(S.regime(G).lev + (S.has(G, 'banker') ? .75 : 0))} <small>profit</small></strong></div><div><span>Buyers pay</span><strong>${pct(G.mood)} <small>of normal</small></strong></div><div><span>Quarters left</span><strong>${S.QUARTERS - G.q}</strong></div></div>${G.news.some(n => n !== S.regime(G).line) ? `<div class="news">${G.news.filter(n => n !== S.regime(G).line).map(n => `<p style="font-size:inherit">${n}</p>`).join('')}</div>` : ''}${alt('Close', '')}`); });
async function menu() {
  if (A || busy) return; const v = await card(`<h2>Sauda</h2><div class="opts">${alt(`Sound is ${prefs.sound ? 'on' : 'off'}<small>${prefs.sound ? 'Turn it off' : 'Turn it on'}</small>`, 'sound')}${alt(`Graphics: ${prefs.gfx}<small>${{ auto: 'Adjusts itself. Press for high', high: 'Best picture. Press for light', light: 'Fastest. Press for auto' }[prefs.gfx]}</small>`, 'gfx')}${alt('How it works', 'how')}${alt('Start again<small>Ends this fund</small>', 'quit')}${go('Back to the Drive', '')}</div><claude-share></claude-share><p class="note">Companies, funds and people are made up. The way buyouts work isn’t.</p>`);
  if (v === 'sound') { prefs.sound = !prefs.sound; snd.toggle(prefs.sound); savePrefs(); return menu(); }
  if (v === 'gfx') { prefs.gfx = { auto: 'high', high: 'light', light: 'auto' }[prefs.gfx]; savePrefs(); graphics(); return menu(); }
  if (v === 'how') { await card(HOW + go('Got it')); return menu(); }
  if (v === 'quit' && await card(`<h2>End this fund?</h2><p>You’ll lose your progress in ${S.label(G.q)}.</p><div class="row">${alt('Keep playing', '')}${go('Start again', 'yes')}</div>`)) { G = null; store.set('sauda-save', null); titleScreen(); }
}
function titleScreen() {
  const s = store.get('sauda-save'), old = s?.v === 1 && !s.over ? s : null, name = s?.name || 'Marine Drive Capital', color = s?.color || COLORS[0], box = $('start');
  $('hud').hidden = $('bar').hidden = true; $('title').hidden = false; W.season(2); document.body.dataset.season = 2; W.slide(0, narrow() ? .16 : 0, 1); W.title(0); document.documentElement.style.setProperty('--you', color);
  box.innerHTML = `<div class="bands"></div>${old ? `<button class="go" id="cont">Carry on<small>${esc(old.name)}, ${S.label(old.q)}, ${cr(S.fundValue(old))}</small></button>` : ''}
  <label for="fname">Name your fund<input type="text" id="fname" maxlength="26" value="${esc(name)}" autocomplete="off" spellcheck="false"></label>
  <div><p style="font-size:15px;margin-bottom:6px">Your colour on the skyline</p><div class="swatches">${COLORS.map((c, i) => `<button style="--c:${c}" data-c="${c}" aria-label="${['Marigold', 'Sea blue', 'Pink', 'White'][i]}" aria-pressed="${c === color}"></button>`).join('')}</div></div>
  <button class="${old ? 'alt' : 'go'}" id="fresh">${old ? 'Start a new fund' : 'Start with ₹500 crore'}</button><p class="note">${prefs.best[1] ? `Your best so far: ${prefs.best[1].toFixed(1)}x in six years.` : 'You have six years. Turn it into as much as you can.'}</p>`;
  let pick = color; box.onclick = e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c) { pick = c; for (const b of box.querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', b.dataset.c === c); document.documentElement.style.setProperty('--you', c); snd.start(prefs.sound); snd.play('tap'); }
    if (e.target.closest('#cont')) { snd.start(prefs.sound); G = old; enter(); } if (e.target.closest('#fresh')) { snd.start(prefs.sound); begin({ name: $('fname').value.trim() || 'Marine Drive Capital', color: pick, no: 1 }); } };
}
function begin(o) { shown = 0; G = S.newFund({ ...o, seed: (Math.random() * 2 ** 31) | 0 }); loanAt = {}; save(); enter(true); }
async function enter(fresh) {
  busy = true; $('title').hidden = true; $('hud').hidden = false; W.season(G.q, calm ? 0 : 3.2); W.slide(0, 0, 1); paint(true); snd.season(G.q % 4); if (G.over) { busy = true; return finale({}); }
  if (fresh && !calm) { W.bay(0); W.panTo('dabba', 4.2); } else W.board(1); if (fresh) { W.panTo('dabba', calm ? 0 : 4.2); await wait(3300); }
  await letters(); busy = false; paint(); $('bar').hidden = false;
  if (fresh) hint('first', 'Three towers have searchlights: they’re for sale. Tap one to look inside.', 14000);
}

// ---------- pointer, keys, screen ----------
const pts = new Map(); let moved = 0, pinch = 0;
const canvas = $('city');
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; });
canvas.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse' && G && !busy && !A) { const id = W.pick(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (id !== hovered) { hovered = id; W.hover(id); canvas.style.cursor = id ? 'pointer' : 'grab'; } } return; }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) W.zoom((d - pinch) / 260); pinch = d; moved = 99; return; }
  moved += Math.abs(dx) + Math.abs(dy); if (moved > 7 && G && !busy) W.drag(dx / innerWidth * (narrow() ? .62 : 1.05));
});
const lift = e => { const was = pts.delete(e.pointerId); pinch = 0; if (!was || pts.size || moved > 7 || !G || busy || A || e.type === 'pointercancel') return; const id = W.pick(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (id && id !== open) { hide(true); show(id); } else if (open) hide(); };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) W.drag(-e.deltaX / 900); else W.zoom(-e.deltaY / 900); }, { passive: false });
$('labels').addEventListener('click', e => { const id = e.target.closest('.tag')?.dataset.id; if (id && !busy) show(id); });
const jumpTo = side => { const from = W.shot.lt, l = Object.keys(G.sale).filter(id => G.co[id].owner !== 'you').map(id => W.towers[id]).filter(t => side * (t.a - from) > .15).sort((a, b) => side * (a.a - b.a)); if (l[0]) W.panTo(l[0].id, calm ? 0 : 1.2); };
$('edgeL').onclick = () => jumpTo(-1); $('edgeR').onclick = () => jumpTo(1); $('next').onclick = next;
addEventListener('keydown', e => {
  if (e.target.matches('input[type=text]')) return; if (e.key === 'Escape') { if (open) hide(); else if (!$('card').hidden) $('card').querySelector('[data-v=""]')?.click(); }
  if (A && (e.key === ' ' || e.key === 'Enter') && !e.target.closest('button')) { e.preventDefault(); $('ring').querySelector('[data-a=bid], [data-a=take]')?.click(); }
  if (G && !busy && !A && !open && $('card').hidden && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) W.drag(e.key === 'ArrowLeft' ? .09 : -.09);
});

let dpr = 1, slow = 0, count = 0, low = false;
const cap = () => Math.min(devicePixelRatio || 1, narrow() ? 2 : 1.75, Math.sqrt((prefs.gfx === 'high' ? 5.5e6 : 3.4e6) / (innerWidth * innerHeight)));   // never more pixels than a mid-range chip can fill
function size() { W.resize(innerWidth, innerHeight, dpr); if (G) hud(); if (open) clear(); if (W.mode) W.aim(0); }
function graphics() { low = prefs.gfx === 'light'; W.setRich(!low); dpr = low ? Math.min(1, cap()) : Math.min(cap(), prefs.gfx === 'high' ? 2 : 1.5); slow = count = 0; size(); }
function pace(dt) {                                                   // on auto, trade sharpness for smoothness until it runs well
  if (prefs.gfx !== 'auto' || document.hidden) return; slow += dt; if (++count < 45) return; const ms = slow / count * 1000; slow = count = 0;
  if (ms > 27 && dpr > .7) { dpr = Math.max(.7, dpr * .84); size(); } else if (ms > 40 && !low) { low = true; W.setRich(false); size(); } else if (ms < 13 && dpr < cap()) { dpr = Math.min(cap(), dpr * 1.1); size(); }
}
let last = 0;
function tick(dt, real = dt) { W.step(dt); if (A && !A.done) war_(real); placeTags(); }                       // the auction clock keeps real time even when frames are slow
function loop(ms) { requestAnimationFrame(loop); const raw = (ms - last) / 1000; last = ms; tick(clamp(raw, 0, .05), clamp(raw, 0, .3)); W.draw(); if (raw < .25) pace(raw); }

async function boot(kept) {
  try {
    await Promise.all(['700 20px "Oleo Script"', '20px Bungee', '20px "Yatra One"', '20px Limelight', '20px Righteous', '20px "Rozha One"', '20px Baloo', '800 20px "Anek Latin"', '800 20px "Anek Hindi"'].map(f => document.fonts.load(f))).catch(() => {});
    await new Promise(r => setTimeout(r, 30)); W = createWorld(canvas, COMPANIES);
  } catch (e) { console.error(e); $('loading').textContent = 'This browser can’t draw the city. Sauda needs WebGL 2: try the latest Chrome, Edge, Firefox or Safari.'; return; }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); save(); card(`<h2>The picture crashed</h2><p>Your phone or computer took the graphics chip back. Your fund is saved. Reload the page to carry on.</p>`); });
  W.onBurst = v => snd.play('burst', v); W.onThunder = () => snd.play('thunder');
  for (const { id } of COMPANIES) { const el = document.createElement('button'); el.dataset.id = id; el.hidden = true; labels[id] = el; $('labels').append(el); }
  graphics(); addEventListener('resize', size); snd.on = prefs.sound; window.sauda = { W, S, get G() { return G; }, set G(g) { G = g; }, paint, show, next, get A() { return A; }, tick };
  if (kept?.G) { G = kept.G; enter(); } else titleScreen();
  if (!window.__still) requestAnimationFrame(loop);
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ G }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
