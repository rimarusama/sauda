// Things that happen to you. Each event names a company you own (or none) and offers choices.
// `do` changes the game and returns the line that tells you what came of it.
import { rnd, profit, worth, cr, has, meta, RIVAL } from './sim.js';

const cost = (c, share) => profit(c) * share;                      // a bill paid by the company: it lands on its loan
const pay = (c, amt) => { c.debt += amt; };
const fx = (c, k, n, o) => c.fx.push({ k, n, ...o });
const tag = (...t) => (s, c) => t.some(x => meta(c.id).tags.includes(x));
const name = c => meta(c.id).name;

export const EVENTS = {
  strike: { w: 1, ok: tag('workers'), title: 'The night shift has walked out',
    text: (s, c) => `Workers at ${name(c)} want 12% more pay. Nothing is moving.`,
    opts: (s, c) => [
      { t: 'Pay them', sub: 'Profit falls 5% for good', do: () => { c.m *= .95; return 'Work restarted within the hour.'; } },
      { t: 'Sit it out', sub: 'Half the time they give up. Otherwise sales drop 8%', do: () => rnd(s) < .5 ? 'They came back on Thursday. Same pay, worse mood.' : (c.rev *= .92, 'It lasted five weeks. Customers went elsewhere.') },
    ] },
  viral: { w: 1, ok: tag('food'), title: 'There is a lizard in the video',
    text: (s, c) => `It’s next to a ${name(c)} product, and 40 lakh people have watched it.`,
    opts: (s, c) => [
      { t: 'Recall everything', sub: `Costs ${cr(cost(c, .14))}. People forgive you`, do: () => { pay(c, cost(c, .14)); fx(c, 'trust', 4, { g: .02 }); return 'Expensive week. The newspapers called it “responsible”.'; } },
      { t: 'Say it’s fake', sub: 'If it isn’t, sales fall 13%', do: () => rnd(s) < .45 ? 'It really was fake. The man who filmed it has apologised.' : (c.rev *= .87, 'It wasn’t fake. There were two lizards.') },
    ] },
  bigorder: { w: 1, ok: () => true, title: 'A very large order, with a catch',
    text: (s, c) => `A supermarket chain will buy far more from ${name(c)} if it drops its prices.`,
    opts: (s, c) => [
      { t: 'Take the order', sub: 'Sales up 15%, profit per rupee down 7%', do: () => { c.rev *= 1.15; c.m *= .93; return 'The lorries are already queuing.'; } },
      { t: 'Hold the price', sub: 'Nothing changes', do: () => 'They bought from someone cheaper.' },
    ] },
  poach: { w: 1, ok: (s, c) => c.ceo && c.ceo !== 'gone', title: 'Blackbuck wants your CEO',
    text: (s, c) => `They have offered the head of ${name(c)} double the salary and a bigger car.`,
    opts: (s, c) => [
      { t: 'Match the offer', sub: `Costs ${cr(cost(c, .07))}`, do: () => { pay(c, cost(c, .07)); return 'He’s staying. He kept the brochure for the car.'; } },
      { t: 'Wish them well', sub: 'Growth drops 4 points for a year', do: () => { fx(c, 'no boss', 4, { g: -.04 }); c.ceo = 'gone'; return 'The farewell cake cost ₹1,800.'; } },
    ] },
  fire: { w: .8, ok: () => true, title: 'A warehouse burned down',
    text: (s, c) => `It belonged to ${name(c)}. Nobody was hurt. Insurance covers half.`,
    opts: (s, c) => [
      { t: 'Build a bigger one', sub: `Costs ${cr(cost(c, .24))}. Growth up 4 points for 6 quarters`, do: () => { pay(c, cost(c, .24)); fx(c, 'new warehouse', 6, { g: .04 }); return 'The new one has a canteen and a sprinkler.'; } },
      { t: 'Patch it up', sub: `Costs ${cr(cost(c, .1))}`, do: () => { pay(c, cost(c, .1)); return 'It’s standing. Nobody leans on it.'; } },
    ] },
  hackers: { w: .8, ok: tag('tech', 'export', 'workers'), title: 'The computers are locked',
    text: (s, c) => `Hackers have ${name(c)}’s files and want ${cr(cost(c, .16))}.`,
    opts: (s, c) => [
      { t: 'Rebuild from backups', sub: 'Sales drop 4% while it’s down', do: () => { c.rev *= .96; return 'Eleven days, nine pizzas, one backup that worked.'; } },
      { t: 'Pay them', sub: `Costs ${cr(cost(c, .16))}. They usually keep their word`, do: () => { pay(c, cost(c, .16)); return rnd(s) < .75 ? 'The files came back with a customer satisfaction survey.' : (c.rev *= .95, 'They took the money and kept the files.'); } },
    ] },
  cricket: { w: 1, ok: tag('food', 'festive', 'tech'), title: 'A cricket team needs a shirt sponsor',
    text: (s, c) => `Two months on every TV in India, with ${name(c)} across the front.`,
    opts: (s, c) => [
      { t: 'Sign the cheque', sub: `Costs ${cr(cost(c, .18))}. Growth up 7 points for a year`, do: () => { pay(c, cost(c, .18)); fx(c, 'cricket', 4, { g: .07 }); return 'They came sixth. The shirts sold out.'; } },
      { t: 'Watch from home', sub: 'Nothing changes', do: () => 'A mattress company took the slot.' },
    ] },
  offer: { w: 1.5, ok: (s, c) => s.q - c.buy.q >= 3, title: 'Someone wants to buy you out',
    setup: (s, c) => ({ price: worth(s, c) * (.94 + rnd(s) * .3) }),
    text: (s, c, x) => `No auction, no fuss: ${cr(x.price)} for ${name(c)}, today. The market would say about ${cr(worth(s, c))}.`,
    opts: (s, c, x) => [
      { t: `Sell for ${cr(x.price)}`, sub: `You keep ${cr(Math.max(0, x.price - c.debt))} after the loan`, sell: x.price, do: () => '' },
      { t: 'Not for sale', sub: 'Keep the company', do: () => 'They said they’d be back. They always say that.' },
    ] },
  milk: { w: 1, ok: tag('food', 'plant'), title: 'Raw materials just got 20% dearer',
    text: (s, c) => `${name(c)} can put its prices up, or swallow it and hope.`,
    opts: (s, c) => [
      { t: 'Raise prices', sub: 'Sales fall 4%', do: () => { c.rev *= .96; return 'Some customers grumbled. Most paid.'; } },
      { t: 'Swallow it', sub: 'Profit down 3% a quarter for three quarters', do: () => { fx(c, 'dear inputs', 3, { m: -.03 }); return 'Customers never noticed. Your accountant did.'; } },
    ] },
  copycat: { w: 1, ok: (s, c) => meta(c.id).g > .06, title: 'A start-up is copying you, at a loss',
    text: (s, c) => `It has ₹200 crore of someone else’s money and ${name(c)}’s exact menu.`,
    opts: (s, c) => [
      { t: 'Buy them', sub: `Costs ${cr(cost(c, .4))}. Growth up 5 points for 6 quarters`, do: () => { pay(c, cost(c, .4)); fx(c, 'bought copycat', 6, { g: .05 }); return 'The founders are now “advisers”. They are 24.'; } },
      { t: 'Fight on price', sub: 'Profit down 3% a quarter for a year, then they’re gone', do: () => { fx(c, 'price war', 4, { m: -.03 }); fx(c, 'won the war', 6, { g: .03, wait: 4 }); return 'It’s going to be a cheap year for customers.'; } },
      { t: 'Ignore them', sub: 'Growth down 5 points for a year', do: () => { fx(c, 'copycat', 4, { g: -.05 }); return 'They have a very good app.'; } },
    ] },
  solar: { w: .9, ok: tag('plant'), title: 'The bank likes sunshine',
    text: (s, c) => `It will cut ${name(c)}’s interest rate by 1.2 points if the roofs go solar.`,
    opts: (s, c) => [
      { t: 'Put up the panels', sub: `Costs ${cr(cost(c, .12))}`, do: () => { pay(c, cost(c, .12)); c.spread -= 1.2; return 'The pigeons are furious.'; } },
      { t: 'Leave the roofs alone', sub: 'Nothing changes', do: () => 'The bank sent the brochure again.' },
    ] },
  hedge: { w: 1.4, fund: 1, ok: s => s.fixed <= s.q && Object.values(s.co).some(c => c.owner === 'you' && c.debt > 0), title: 'Fix your interest rates?',
    text: s => `The RBI rate is ${s.repo.toFixed(2)}%. Your bank will freeze it for all your loans for two years, whatever happens.`,
    opts: s => { const fee = Object.values(s.co).reduce((a, c) => a + (c.owner === 'you' ? Math.max(0, c.debt) : 0), 0) * .012; return [
      { t: 'Fix them', sub: `Costs you ${cr(fee)} now`, off: s.cash < fee, do: () => { s.cash -= fee; s.fixed = s.q + 8; s.fixedAt = s.repo; return 'Whatever the RBI does now is someone else’s problem.'; } },
      { t: 'Let them float', sub: 'You pay whatever the rate becomes', do: () => 'The banker nodded slowly, like someone who has seen this before.' },
    ]; } },
  festive: { w: 1.6, ok: (s, c) => s.q % 4 === 2 && meta(c.id).tags.includes('festive'), title: 'Diwali orders are double last year’s',
    text: (s, c) => `${name(c)} can stock up on credit, or sell what it has.`,
    opts: (s, c) => [
      { t: 'Fill the shelves', sub: `Costs ${cr(cost(c, .15))}. Sales up 9%, unless people stay home`, do: () => { pay(c, cost(c, .15)); return rnd(s) < (s.mood > .85 ? .85 : .45) ? (c.rev *= 1.09, 'Sold out by Dhanteras.') : 'The shelves are still full. Merry Christmas.'; } },
      { t: 'Sell what we have', sub: 'Sales up 2%', do: () => { c.rev *= 1.02; return 'Gone in a week. Customers left hungry for more.'; } },
    ] },
  inspector: { w: 1, ok: (s, c) => ['dawai', 'kesar', 'chakki', 'goti', 'rangoli'].includes(c.id), title: 'The inspector found something',
    text: (s, c) => `One ${name(c)} site failed its check. She will be back in a month.`,
    opts: (s, c) => [
      { t: 'Close it and fix it', sub: 'Sales drop 5%, then growth up 2 points for a year', do: () => { c.rev *= .95; fx(c, 'clean site', 4, { g: .02 }); return 'It smells of fresh paint and nobody’s worried.'; } },
      { t: 'Argue with her', sub: 'One time in two it works. Otherwise sales drop 12%', do: () => rnd(s) < .5 ? 'She agreed the rule was unclear.' : (c.rev *= .88, 'She did not agree the rule was unclear.') },
    ] },
  synergy: { w: 1.3, fund: 1, ok: s => Object.values(s.co).filter(c => c.owner === 'you' && !c.shared).length >= 2, title: 'Two of yours could share a roof',
    setup: s => { const [a, b] = Object.values(s.co).filter(c => c.owner === 'you' && !c.shared).sort(() => rnd(s) - .5); return { a: a.id, b: b.id }; },
    text: (s, c, x) => `${meta(x.a).name} and ${meta(x.b).name} buy the same trucks, software and tea. Joining those teams saves money.`,
    opts: (s, c, x) => { const A = s.co[x.a], B = s.co[x.b], bill = (profit(A) + profit(B)) * .06; return [
      { t: 'Join the teams', sub: `Costs ${cr(bill)}. Profit up 5% at both`, do: () => { for (const k of [A, B]) { k.debt += bill / 2; k.m *= 1.05; k.shared = 1; } return 'They now share a tea budget. There have been emails about it.'; } },
      { t: 'Keep them apart', sub: 'Easier to sell one later', do: () => 'Each keeps its own tea.' },
    ]; } },
  rent: { w: .9, ok: () => true, title: 'The landlord has noticed the view',
    text: (s, c) => `${name(c)}’s head office rent is about to double. There’s cheaper space in Navi Mumbai.`,
    opts: (s, c) => [
      { t: 'Stay by the sea', sub: 'Profit falls 3% for good', do: () => { c.m *= .97; return 'The view is excellent. It had better be.'; } },
      { t: 'Move to Navi Mumbai', sub: 'Growth down 3 points for a year while everyone finds the bus', do: () => { fx(c, 'moving', 4, { g: -.03 }); return 'Three people have resigned. One has bought a flat there.'; } },
    ] },
  award: { w: .8, ok: () => true, title: 'You’ve won an award',
    text: (s, c) => `A magazine will name ${name(c)} its Company of the Year. There’s a small fee.`,
    opts: (s, c) => [
      { t: 'Pay for the trophy', sub: `Costs ${cr(cost(c, .04))}. Growth up 2 points for a year`, do: () => { pay(c, cost(c, .04)); fx(c, 'award', 4, { g: .02 }); return 'It’s on the website. It looks heavier in photographs.'; } },
      { t: 'Decline with dignity', sub: 'Nothing changes', do: () => 'The award has gone to a company that also paid.' },
    ] },
  founder: { w: .9, ok: (s, c) => s.q - c.buy.q >= 2, title: 'The founder wants to help',
    text: (s, c) => `He sold you ${name(c)}, got bored, and would like his desk back. Customers do love him.`,
    opts: (s, c) => [
      { t: 'Give him a desk', sub: 'Growth up 4 points for a year. Profit falls 4%', do: () => { fx(c, 'founder back', 4, { g: .04 }); c.m *= .96; return 'He has rehired his driver, his cook and his nephew.'; } },
      { t: 'Send a fruit basket', sub: 'Nothing changes', do: () => 'He sent it back with notes.' },
    ] },
  rupee: { w: 1.2, ok: tag('export'), title: 'The rupee has slipped again',
    text: (s, c) => `${name(c)} earns in dollars, so this is good news. How good is up to you.`,
    opts: (s, c) => [
      { t: 'Lock in today’s rate', sub: 'Sales up 5%', do: () => { c.rev *= 1.05; return 'Done by lunch. The treasurer slept that night.'; } },
      { t: 'Wait for a better one', sub: 'Half the time sales rise 11%. Otherwise they fall 4%', do: () => rnd(s) < .5 ? (c.rev *= 1.11, 'It slipped further. You look like a genius.') : (c.rev *= .96, 'It bounced back. You look like everyone else.') },
    ] },
  fuel: { w: 1.6, ok: tag('import'), title: 'Fuel prices are twitching',
    text: (s, c) => `${name(c)} can buy a year’s fuel at today’s price, or keep paying as it goes.`,
    opts: (s, c) => [
      { t: 'Buy the year', sub: `Costs ${cr(cost(c, .1))}`, do: () => { pay(c, cost(c, .1)); return 'Whatever happens in the Gulf, the tanks are paid for.'; } },
      { t: 'Pay as we go', sub: 'Half the time nothing happens. Otherwise profit drops 14%', do: () => rnd(s) < .5 ? 'Prices drifted down. Nobody will ever thank you.' : (c.m *= .86, 'A tanker got stuck somewhere important.') },
    ] },
  tax: { w: 1, ok: () => true, title: 'The tax office has a question',
    text: (s, c) => `It’s about ${name(c)}, from three years before you bought it.`,
    opts: (s, c) => [
      { t: 'Settle quietly', sub: `Costs ${cr(cost(c, .09))}`, do: () => { pay(c, cost(c, .09)); return 'They sent a receipt and, somehow, another question.'; } },
      { t: 'Fight it', sub: `Three times in five you win. Otherwise it costs ${cr(cost(c, .2))}`, do: () => rnd(s) < .6 ? 'The file had been lost since 2024.' : (pay(c, cost(c, .2)), 'The file had been found.') },
    ] },
  dubai: { w: 1, ok: (s, c) => meta(c.id).g > .05 && c.id !== 'bijli', title: 'Dubai is calling',
    text: (s, c) => `A partner there wants to open ${name(c)} in six malls.`,
    opts: (s, c) => [
      { t: 'Go', sub: `Costs ${cr(cost(c, .3))}. Seven times in ten growth is up 6 points for 6 quarters`, do: () => { pay(c, cost(c, .3)); if (rnd(s) < .7) { fx(c, 'Dubai', 6, { g: .06 }); return 'There’s a queue. There’s air conditioning for the queue.'; } return 'The partner has moved to Lisbon. So has the money.'; } },
      { t: 'Stay home', sub: 'Nothing changes', do: () => 'The partner has called someone else already.' },
    ] },
  whistle: { w: 1, ok: tag('workers', 'plant'), title: 'An email from “a well-wisher”',
    text: (s, c) => `Stock at ${name(c)} is walking out of the back gate, it says. No name, several capital letters.`,
    opts: (s, c) => [
      { t: 'Look into it', sub: `Costs ${cr(cost(c, .04))}. Usually finds something`, do: () => { pay(c, cost(c, .04)); return rnd(s) < .7 ? (c.m *= 1.05, 'It was the night manager, and a very large van. Profit is up 5%.') : 'Nothing. Somebody just doesn’t like the night manager.'; } },
      { t: 'Ignore it', sub: 'If it’s true, profit falls 5%', do: () => rnd(s) < .6 ? (c.m *= .95, 'It was true. There’s a second van now.') : 'It was the night manager’s brother-in-law, being difficult.' },
    ] },
  heat: { w: 1.8, ok: (s, c) => s.q % 4 === 0 && ['goti', 'bijli', 'chakki'].includes(c.id), title: 'It’s 46 degrees outside',
    text: (s, c) => `People will buy anything cold and anything that makes things cold. ${name(c)} can run double shifts.`,
    opts: (s, c) => [
      { t: 'Run all night', sub: `Costs ${cr(cost(c, .07))}. Sales up 8%`, do: () => { pay(c, cost(c, .07)); c.rev *= 1.08; return 'The factory was hotter than the street. Everyone got ice cream.'; } },
      { t: 'Keep normal hours', sub: 'Sales up 2%', do: () => { c.rev *= 1.02; return 'You ran out by Thursday.'; } },
    ] },
  flood: { w: 1.6, ok: (s, c) => s.q % 4 === 1 && (tag('workers', 'plant')(s, c)), title: 'The warehouse is under water',
    text: (s, c) => `Two days of rain, one blocked drain, and ${name(c)}’s stock is floating.`,
    opts: (s, c) => [
      { t: 'Hire pumps tonight', sub: `Costs ${cr(cost(c, .09))}`, do: () => { pay(c, cost(c, .09)); return 'Dry by morning. The pump man now has a new motorbike.'; } },
      { t: 'Wait for the sun', sub: 'Sales drop 5%', do: () => { c.rev *= .95; return 'The sun came on Saturday. The fish have been relocated.'; } },
    ] },
  star: { w: .8, ok: tag('food', 'festive', 'import'), title: 'A film star has a proposal',
    text: (s, c) => `She will be the face of ${name(c)} for a fee and a seat at every launch.`,
    opts: (s, c) => [
      { t: 'Sign her', sub: `Costs ${cr(cost(c, .12))}. Usually growth up 6 points for a year`, do: () => { pay(c, cost(c, .12)); if (rnd(s) < .8) { fx(c, 'film star', 4, { g: .06 }); return 'Her fans have bought everything, including the display models.'; } return 'Her film flopped the same Friday. Nobody noticed the ads.'; } },
      { t: 'Politely decline', sub: 'Nothing changes', do: () => 'She’s now the face of a cement company.' },
    ] },
};

// The bank’s letter. Not random: it comes when a company you own breaks its loan rules.
export const BANK = {
  title: 'The bank is calling in its loan',
  text: (s, c) => `${name(c)} earns too little for what it owes. Fix it now or the bank takes the company.`,
  opts: (s, c) => {
    const need = cure(c), lose = `You lose the whole company, and the ${cr(Math.max(0, c.buy.put - c.buy.got))} you still have in it`;
    return [
      { t: `Put in ${cr(need)}`, sub: 'From your fund’s cash. The bank backs off', off: s.cash < need, do: () => { s.cash -= need; c.debt -= need; c.buy.put += need; c.breach = 0; return 'The bank says it was never worried.'; } },
      { t: 'Ask for time', sub: has(s, 'lawyer') ? 'Advocate Sen gets you two more quarters' : `Costs ${cr(c.debt * .015)}, added to the loan. One more quarter`, off: c.begged >= (has(s, 'lawyer') ? 3 : 1), do: () => { if (!has(s, 'lawyer')) c.debt *= 1.015; c.begged++; c.grace = has(s, 'lawyer') ? 2 : 1; return 'You have until the next letter.'; } },
      { t: 'Hand over the keys', sub: lose, seize: 1, do: () => '' },
    ];
  },
};
export const cure = c => Math.max(0, c.debt - profit(c) * c.cov * .82, c.debt - profit(c) / 1.45 / (c.rateNow / 100));
export { RIVAL };
