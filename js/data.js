// Everything you can read or buy in Sauda. Money is in ₹ crore, growth and margins are yearly fractions.
// Every company, fund and person here is made up.

// eb: yearly profit before interest and tax (EBITDA) · m: margin · g: growth · cyc: how hard it swings with the economy (0-1)
// capex: share of profit spent on upkeep · x: normal price as a multiple of profit
export const COMPANIES = [
  { id: 'goti',      name: 'Goti Soda',        sector: 'Soft drinks',    eb: 18, m: .16, g: .09, cyc: .25, capex: .22, x: 9.0,  tags: ['food', 'festive'],  blurb: 'Soda with a marble in the neck. Half the country’s childhood.' },
  { id: 'dabba',     name: 'Dabba Logistics',  sector: 'Deliveries',     eb: 22, m: .11, g: .1, cyc: .45, capex: .32, x: 8.0,  tags: ['workers'],          blurb: 'Started with lunchboxes. Now it moves everything else too.' },
  { id: 'dawai',     name: 'Dawai Pharma',     sector: 'Medicines',      eb: 48, m: .24, g: .07, cyc: .08, capex: .24, x: 10.0, tags: ['export', 'plant'],  blurb: 'Copies of medicines whose patents ran out. Dull, steady, profitable.' },
  { id: 'loha',      name: 'Loha Steel',       sector: 'Steel',          eb: 70, m: .15, g: .02, cyc: 1.0, capex: .36, x: 5.0,  tags: ['plant', 'workers'], blurb: 'Two blast furnaces and a great many opinions about China.' },
  { id: 'kulhad',    name: 'Kulhad Cafés',     sector: 'Cafés',          eb: 14, m: .14, g: .13, cyc: .45, capex: .36, x: 9.5,  tags: ['food'],             blurb: '240 outlets selling chai in clay cups. The cups cost more than the chai.' },
  { id: 'kabootar',  name: 'Kabootar Telecom', sector: 'Mobile network', eb: 65, m: .35, g: .03, cyc: .15, capex: .46, x: 6.0,  tags: ['tech'],             blurb: '6 crore customers, and a mast on every hill they could rent.' },
  { id: 'chakki',    name: 'Chakki Foods',     sector: 'Packaged food',  eb: 34, m: .13, g: .07, cyc: .08, capex: .18, x: 9.5,  tags: ['food', 'plant'],    blurb: 'Atta, biscuits, namkeen. People eat in good years and bad.' },
  { id: 'sitara',    name: 'Sitara Pictures',  sector: 'Films',          eb: 26, m: .18, g: .05, cyc: .60, capex: .15, x: 7.0,  tags: ['festive'],          blurb: 'Makes eleven films a year. Two of them pay for the other nine.' },
  { id: 'imarat',    name: 'Imarat Cement',    sector: 'Cement',         eb: 60, m: .20, g: .04, cyc: .80, capex: .36, x: 7.0,  tags: ['plant', 'workers'], blurb: 'If it’s grey and in Maharashtra, they probably poured it.' },
  { id: 'jugaad',    name: 'Jugaad Software',  sector: 'IT services',    eb: 40, m: .22, g: .09, cyc: .40, capex: .08, x: 11.0, tags: ['export', 'tech'],   blurb: '4,000 engineers fixing other people’s software overnight.' },
  { id: 'jhumka',    name: 'Jhumka Jewels',    sector: 'Jewellery',      eb: 30, m: .08, g: .07, cyc: .60, capex: .12, x: 7.5,  tags: ['festive'],          blurb: '88 showrooms. Half the year’s sales happen in six weeks.' },
  { id: 'bijli',     name: 'Bijli Power',      sector: 'Electricity',    eb: 80, m: .32, g: .02, cyc: .06, capex: .32, x: 6.5,  tags: ['plant'],            blurb: 'Nine power stations on 25-year contracts. Nobody cancels electricity.' },
  { id: 'toofan',    name: 'Toofan Motors',    sector: 'Two-wheelers',   eb: 52, m: .12, g: .05, cyc: .70, capex: .30, x: 7.0,  tags: ['plant', 'workers'], blurb: 'Scooters and bikes for first jobs and first dates.' },
  { id: 'resham',    name: 'Resham Textiles',  sector: 'Textiles',       eb: 24, m: .12, g: .02, cyc: .70, capex: .26, x: 5.0,  tags: ['export', 'workers'], blurb: 'Spins yarn for shirts sold in Milan. Lives and dies by the rupee.' },
  { id: 'kesar',     name: 'Kesar Hospitals',  sector: 'Hospitals',      eb: 38, m: .21, g: .085, cyc: .05, capex: .36, x: 11.0, tags: ['workers'],          blurb: 'Seven hospitals, 1,900 beds, one very strict founder.' },
  { id: 'pushpak',   name: 'Pushpak Air',      sector: 'Airline',        eb: 45, m: .08, g: .08, cyc: 1.0, capex: .42, x: 5.5,  tags: ['import', 'workers'], blurb: '31 planes, all leased. Full flights, thin profits.' },
  { id: 'rangoli',   name: 'Rangoli Paints',   sector: 'Paints',         eb: 44, m: .18, g: .07, cyc: .30, capex: .14, x: 10.5, tags: ['plant', 'festive'], blurb: '1,800 shades, of which people buy six.' },
  { id: 'pathshala', name: 'Pathshala Books',  sector: 'Education',      eb: 12, m: .15, g: .11, cyc: .12, capex: .08, x: 8.0,  tags: ['tech'],             blurb: 'Guidebooks for every exam. Demand goes up every April.' },
];

// Facts a seller won’t mention. Accountants find them before you buy; otherwise you find out after.
export const TRAITS = {
  cooked:  { bad: 1, name: 'Cooked books',       text: 'Real profit is 17% lower than reported.' },
  onebig:  { bad: 1, name: 'One big customer',   text: 'A single customer buys a quarter of everything. They could leave any quarter.' },
  oldkit:  { bad: 1, name: 'Worn-out machines',  text: 'New machines are needed within a year. The bill is about four months’ profit.' },
  union:   { bad: 1, name: 'Angry union',        text: 'Any cost cutting here will probably start a strike.' },
  fat:     { bad: 0, name: 'Cousins on payroll', text: 'The founder’s relatives fill three floors. Cutting costs works twice as well.' },
  land:    { bad: 0, name: 'Forgotten land',     text: 'An empty plot in the city that nobody put a price on. You can sell it.' },
  cheap:   { bad: 0, name: 'Priced too low',     text: 'Customers would happily pay more. Profit jumps 12% once you own it.' },
  unpaid:  { bad: 1, name: 'Unpaid bills',       text: 'Some big customers will never pay. Writing that off costs about three months’ profit.' },
  loyal:   { bad: 0, name: 'Loyal customers',    text: 'People keep buying in bad years. A crash hurts it half as much.' },
  gem:     { bad: 0, name: 'Secret project',     text: 'The lab has something good. Growth picks up within a year.' },
};

export const RIVALS = [
  { id: 'blackbuck', name: 'Blackbuck Capital', short: 'Blackbuck', color: '#f03e56', keen: 1.11, spread: .07, fever: .016, note: 'Hates losing. Overpays to beat you.',
    won: ['“Never wanted anything less. Same time next quarter?”', '“You blinked.”', '“I’d have gone to double.”'], lost: ['“Enjoy it. I hear the roof leaks.”', '“That price. Honestly.”', '“Fine. I’m buying something bigger.”'] },
  { id: 'oldfort',   name: 'Old Fort Partners', short: 'Old Fort',  color: '#2fbf71', keen: 1.02, spread: .06, fever: 0,    note: 'Patient. Only pays up for a bargain.',
    won: ['“We’re rather pleased.”', '“One simply waits.”', '“Sensible price. Sensible company.”'], lost: ['“At that price, you’re welcome to it.”', '“We’ll be here when you need to sell.”', '“Brave.”'] },
  { id: 'neelkanth', name: 'Neelkanth Global',  short: 'Neelkanth', color: '#9d70ff', keen: 1.07, spread: .09, fever: .004, note: 'New York money. Hard to read.',
    won: ['“New York is delighted.”', '“We’ll circle back.”', '“That was fun. Was that fun?”'], lost: ['“New York will want to know who you are.”', '“We had a call. We dropped off.”', '“Congratulations. Genuinely. Mostly.”'] },
];

// Buyers who turn up only when you sell.
export const STRATEGICS = ['a Japanese group', 'an old family business house', 'a Gulf wealth fund', 'a listed rival', 'a German family company', 'a Korean conglomerate'];

export const PARTNERS = {
  banker:    { name: 'Farida Contractor',   job: 'Ex-banker',         text: 'Banks lend you 0.75x more, at half a point less.' },
  auditor:   { name: 'Nandini Rao',         job: 'Forensic auditor',  text: 'You see every hidden fact, free, before you bid.' },
  factory:   { name: 'Balwinder Gill',      job: 'Factory boss',      text: 'Cost cuts lift profit by half as much again.' },
  brand:     { name: 'Tara D’Souza',        job: 'Brand builder',     text: 'Growth pushes cost a third less and last two quarters longer.' },
  reader:    { name: 'Iqbal Merchant',      job: 'Poker player',      text: 'In a bidding war, you see how close each rival is to quitting.' },
  rolodex:   { name: 'Mrs Kapadia',         job: 'Knows everyone',    text: 'One more company comes up for sale every quarter.' },
  listing:   { name: 'Rohan Shetty',        job: 'Market man',        text: 'You can list a company of any size, and investors pay 8% more.' },
  stitcher:  { name: 'Lakshmi Iyer',        job: 'Merger specialist', text: 'Buying small rivals takes no team time and never goes wrong.' },
  lawyer:    { name: 'Advocate Sen',        job: 'Crisis lawyer',     text: 'Banks wait two extra quarters before they take a company.' },
  associate: { name: 'Three keen juniors',  job: 'Never sleep',       text: 'Your team can run one more project every quarter.' },
  treasurer: { name: 'Harish Bhai',         job: 'Treasurer',         text: 'Cash you haven’t invested earns 11% a year instead of 6%.' },
  pinto:     { name: 'Old Mr Pinto',        job: 'Seen it all',       text: 'He tells you what the economy will do two quarters from now.' },
  haggler:   { name: 'Meher Irani',         job: 'Fee fighter',       text: 'You stop paying the 2% fees, buying and selling.' },
  charmer:   { name: 'Zoya Khan',           job: 'Charmer',           text: 'Owners who aren’t selling ask 10% extra instead of 28%.' },
};

// lev: how many years of profit banks will lend · mood: what buyers pay vs normal · dem: yearly push on demand · rate: repo move per quarter
export const REGIMES = {
  calm:     { name: 'Steady',        lev: 4.5, mood: 1.00, dem: 0,     rate: 0,    line: 'Markets are quiet. Prices are fair and banks are friendly.',                       hint: 'The index moved 0.1% today. Traders went home early.' },
  boom:     { name: 'Boom',          lev: 5.75, mood: 1.17, dem: .05,  rate: .12,  line: 'Money is everywhere. Buyers pay up and banks lend to anyone.',                     hint: 'Mutual funds took in a record amount last month.' },
  tight:    { name: 'Rates rising',  lev: 3.75, mood: .93, dem: -.03,  rate: .5,   line: 'The RBI is raising rates. Loans cost more and buyers are careful.',                hint: 'Vegetable prices are up 14%. The RBI governor looked unhappy on television.' },
  crunch:   { name: 'Credit crunch', lev: 2.5, mood: .74,  dem: -.16,  rate: .1,   line: 'Credit crunch. Banks have stopped lending and prices have dropped.',               hint: 'Two big lenders missed payments this week. Everyone calls it a one-off.' },
  recovery: { name: 'Recovery',      lev: 4.0, mood: .92,  dem: .07,   rate: -.45, line: 'The worst is over. Prices are still low and banks are slowly coming back.',        hint: 'The RBI cut rates on a Sunday. It never does that.' },
};

// what Mr Pinto says when he looks two quarters ahead
export const PINTO = { calm: 'Mr Pinto expects a dull six months. He is bringing a book.', boom: 'Mr Pinto says money will be everywhere in six months. He is having his suit let out.', tight: 'Mr Pinto expects rates to climb within six months. He has cancelled his newspaper.', crunch: 'Mr Pinto sees a crash within six months. He has moved his savings into a biscuit tin.', recovery: 'Mr Pinto says the worst will be over in six months. He has ordered a new umbrella.' };

export const CEOS = [
  { id: 'cutter', name: 'Turnaround boss', text: 'Profit up 6%. Growth slows by 1 point.' },
  { id: 'hunter', name: 'Growth hunter',   text: 'Growth up 3 points for good. Profits get bumpier.' },
  { id: 'steady', name: 'Safe hands',      text: 'Bad years hurt this company half as much.' },
];

// Shown when nothing else is happening, so the city feels lived in.
export const CHATTER = [
  'A fishing boat has won a race against a yacht. The yacht wants a recount.',
  'The Queen’s Necklace has one lamp out. Eleven committees are looking into it.',
  'Somebody proposed at the Air India end of the Drive. Traffic applauded.',
  'Vada pav prices are up one rupee. The Finance Ministry declined to comment.',
  'A crow has been arrested at the stock exchange. It had better returns than most.',
  'The last Irani café on the Drive has raised the price of bun maska.',
  'A whale was seen off Marine Drive. The BMC has asked it for a permit.',
  'Coastal Road traffic “moving”, police confirm.',
  'Local train doors stayed open today, as is traditional.',
  'Mumbai flat, 180 sq ft, sea view if you lean: ₹2.4 crore.',
  'India won. Nobody did any work after lunch.',
  'Pigeons have taken over the 14th floor of a Nariman Point office.',
  'A dabbawala delivered 40 lunches in the rain and apologised for the damp one.',
  'Alphonso prices have become a talking point at board meetings.',
  'A builder has named his new tower “Sea Breeze”. It faces a flyover.',
];
