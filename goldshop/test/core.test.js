const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');

const S = { profit: 7, tax: 2, melt: 1, round: 1000 };

test('number parsing accepts Persian and Arabic digits and separators', () => {
  assert.equal(C.num('۵٫۱۸'), 5.18);
  assert.equal(C.num('٥٫٢'), 5.2);
  assert.equal(C.num('۱۲٬۳۴۵٬۰۰۰'), 12345000);
  assert.equal(C.num('5/18'), 5.18);
  assert.equal(C.num(''), 0);
  assert.equal(C.num('abc'), 0);
});

test('number to Persian words', () => {
  assert.equal(C.words(0), 'صفر');
  assert.equal(C.words(15), 'پانزده');
  assert.equal(C.words(1205), 'یک هزار و دویست و پنج');
  assert.equal(C.words(225068000), 'دویست و بیست و پنج میلیون و شصت و هشت هزار');
});

test('Jalali date of a known day', () => {
  // 21 March 2026 is 1 Farvardin 1405; 4 December 2026 is 13 Azar 1405.
  assert.deepEqual(C.jp(new Date(2026, 2, 21, 12)), { y: 1405, m: 1, d: 1 });
  assert.deepEqual(C.jp(new Date(2026, 11, 4, 12)), { y: 1405, m: 9, d: 13 });
  assert.equal(C.dKey(new Date(2026, 11, 4, 12)), '1405-09-13');
});

test('national code checksum', () => {
  assert.equal(C.validNid('0084575948'), true);
  assert.equal(C.validNid('۰۰۸۴۵۷۵۹۴۸'), true);
  assert.equal(C.validNid('0084575947'), false);
  assert.equal(C.validNid('1111111111'), false);
  assert.equal(C.validNid('12345'), false);
});

test('mobile number normalisation', () => {
  assert.equal(C.normPhone('+98 912 555 0147'), '09125550147');
  assert.equal(C.normPhone('۰۹۱۲۵۵۵۰۱۴۷'), '09125550147');
  assert.equal(C.validMobile('9125550147'), true);
  assert.equal(C.validMobile('0212555014'), false);
});

test('new gold: (weight + wage% + 7% + 2%) x gram price', () => {
  // 5.18 g, wage 15% -> 5.18 x 1.24 = 6.4232 g; at 11,041,000 -> 70,918,551 -> rounded to 1000
  const it = { w: 5.18, wage: 15 };
  assert.ok(Math.abs(C.effW(5.18, 15, S) - 6.4232) < 1e-9);
  assert.equal(C.newAmount(it, 11041000, S), 70919000);
});

test('second-hand and melted gold', () => {
  assert.equal(C.usedAmount(6.4, 10655000, S), 68192000);
  // 20.5 g at 740 -> 20.2267 g of 750; sell adds 1% -> 20.4289 g
  assert.ok(Math.abs(C.meltEff(20.5, 740, 1, 'sell') - 20.5 * 740 / 750 * 1.01) < 1e-9);
  assert.ok(Math.abs(C.meltEff(20.5, 740, 1, 'buy') - 20.5 * 740 / 750 * 0.99) < 1e-9);
  assert.equal(C.meltAmount(20.5, 740, 1, 'sell', 10931000, S), Math.round(20.5 * 740 / 750 * 1.01 * 10931000 / 1000) * 1000);
});

test('installment debt is kept in grams and shrinks at the day price', () => {
  const items = [{ w: 10, wage: 11 }]; // 10 g x 1.20 = 12 g of debt
  const c = { grams0: C.instGrams0(items, S), payments: [] };
  assert.ok(Math.abs(c.grams0 - 12) < 1e-9);
  // pays 20,000,000 when gold is 10,000,000 a gram -> 2 g cleared
  c.payments.push({ amount: 20e6, p: 10e6, grams: C.payGrams(c, 20e6, 10e6, S) });
  assert.ok(Math.abs(C.instRemain(c) - 10) < 1e-9);
  // price rises to 12,500,000: the same money clears fewer grams
  c.payments.push({ amount: 20e6, p: 12.5e6, grams: C.payGrams(c, 20e6, 12.5e6, S) });
  assert.ok(Math.abs(C.instRemain(c) - 8.4) < 1e-9);
  // payoff today at 12,500,000 = 8.4 x 12.5M = 105,000,000
  assert.equal(C.payoff(c, 12.5e6, S), 105000000);
  // paying the payoff clears everything, even with rounding
  c.payments.push({ amount: 105e6, p: 12.5e6, grams: C.payGrams(c, 105e6, 12.5e6, S) });
  assert.equal(C.instRemain(c), 0);
  // a voided payment no longer counts
  c.payments[2].void = true;
  assert.ok(Math.abs(C.instRemain(c) - 8.4) < 1e-9);
});

test('installment debt in grams of the piece: 5.18 g with 15% wage', () => {
  // the piece costs (5.18 g x 1.24) x price; the debt is the piece's own 5.18 g
  const items = [{ w: 5.18, wage: 15 }];
  const c = { grams0: 5.18, f: C.instGrams0(items, S) / 5.18, payments: [] };
  assert.ok(Math.abs(c.f - 1.24) < 1e-9);
  const p = 11041000;
  // full payoff equals the cash price, rounded up to 1,000
  assert.equal(C.payoff(c, p, S), Math.ceil(5.18 * 1.24 * p / 1000) * 1000);
  // paying a quarter of the cash price clears a quarter of the weight
  const g = C.payGrams(c, 5.18 * 1.24 * p / 4, p, S);
  assert.ok(Math.abs(g - 5.18 / 4) < 1e-9);
});

test('Persian digits keep leading zeros', () => {
  assert.equal(C.faD('0084575948'), '۰۰۸۴۵۷۵۹۴۸');
});

test('profit of a sale is the money received minus the same weight of melted gold', () => {
  // the user's example: a 2 g bangle paid 40,000,000 when melted gold is 40M / 2.3 a gram
  const vp = 40e6 / 2.3;
  const z = C.saleProfit([{ w: 2, wage: 20, bw: 8 }], 16e6, vp, S, 40e6);
  assert.ok(Math.abs(z.total - (40e6 - 2 * vp)) < 1e-6);
  assert.ok(Math.abs(z.total / vp - 0.3) < 1e-9); // 0.3 g of melted gold
  assert.ok(Math.abs(z.wage - 2 * 0.20 * 16e6) < 1e-6);
  assert.ok(Math.abs(z.bw - 2 * 0.08 * 16e6) < 1e-6);
  assert.ok(Math.abs(z.p7 - 2 * 0.07 * 16e6) < 1e-6 && Math.abs(z.p2 - 2 * 0.02 * 16e6) < 1e-6);
  // the parts add up to the total
  assert.ok(Math.abs(z.wage + z.p7 + z.p2 + z.diff + z.other - z.total) < 1e-6);
});

test('trade profit values gold at the melted price', () => {
  // buying 10 g second-hand at 2% under a board price equal to the melted price earns 2%
  const vp = 10e6, paid = 10 * 0.98 * vp;
  assert.ok(Math.abs(C.tradeProfit(10, 0, -paid, vp).total - 0.02 * 10 * vp) < 1e-6);
  // selling 5 g at 10.5M earns the gap
  assert.ok(Math.abs(C.tradeProfit(0, 5, 52.5e6, vp).total - 2.5e6) < 1e-6);
});

test('report events and totals', () => {
  const pf = t => ({ ...C.ZP(), total: t, other: t });
  const db = {
    tx: [
      { type: 'new', t: '2026-12-01T10:00:00Z', w: 10, amount: 120e6, pf: { ...C.ZP(), total: 15e6, wage: 9e6, bw: 3e6, other: 6e6 } },
      { type: 'used', dir: 'buy', t: '2026-12-01T11:00:00Z', w: 5, amount: 50e6, pf: pf(1e6) },
      { type: 'melt', dir: 'sell', t: '2026-12-01T12:00:00Z', w: 20, w750: 20, amount: 202e6, pf: pf(2e6) },
      { type: 'new', t: '2026-12-01T13:00:00Z', w: 3, amount: 1, void: true, pf: pf(99) }
    ],
    inst: [{ t: '2026-12-02T10:00:00Z', items: [{ w: 4, wage: 10 }], amount0: 47e6, grams0: 4, f: 1.19,
      payments: [{ t: '2026-12-02T10:00:00Z', amount: 10e6, grams: 1, pf: pf(1.5e6) }], dlv: [{ t: '2026-12-08T10:00:00Z', no: 8, void: true }, { t: '2026-12-09T10:00:00Z', no: 9 }] }],
    conv: [{ t: '2026-12-03T10:00:00Z', amount: 12e6, grams: 0.9, stock: true }, { t: '2026-12-03T11:00:00Z', amount: 1e6, grams: 0.1, stock: false }]
  };
  const z = C.aggregate(C.events(db));
  assert.equal(z.nN, 1);
  assert.equal(z.iN, 1);
  // the installment gold leaves stock at the handover, not at the contract
  assert.equal(z.out, 10 + 20 + 4);
  assert.equal(z.dW, 4);
  assert.ok(Math.abs(z.in - (5 + 0.9)) < 1e-9);
  assert.equal(z.cash, 120e6 - 50e6 + 202e6 + 10e6 - 12e6);
  assert.equal(z.total, 15e6 + 1e6 + 2e6 + 1.5e6);
  assert.equal(z.wage - z.bw, 6e6);
  assert.ok(Math.abs(z.cvG - 1) < 1e-9);
  assert.equal(C.unconverted(db), 19.5e6 - 13e6);
  const z1 = C.aggregate(C.events({ ...db, inst: [{ ...db.inst[0], dlv: [] }] }));
  assert.equal(z1.out, 10 + 20);
});

test('verification code format', () => {
  const code = C.codeFromHex('a3f09c11d2e4b5c6f7a8');
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(C.signText({ no: 12, t: '2026-12-01T10:00:00.000Z', nid: '۰۰۸۴۵۷۵۹۴۸', amount: 1000.4 }), '12|2026-12-01T10:00:00.000Z|0084575948|1000');
});

test('exchange: new pieces sold, old gold taken in, on one invoice', () => {
  const s = { profit: 7, tax: 2, round: 1000 }, p = 11e6, vp = 10.9e6, pe = p * 0.99;
  const items = [{ name: 'النگو', w: 5, wage: 12, bw: 6 }];
  const out = C.newAmount(items[0], p, s), inn = C.usedAmount(4, pe, s);
  const z = C.exchProfit(items, p, vp, s, out, 4, inn);
  // profit = (money for the new gold − its value) + (value of the old gold − what it was credited)
  assert.ok(Math.abs(z.total - ((out - 5 * vp) + (4 * vp - inn))) < 1e-6);
  assert.ok(Math.abs(z.trade - (4 * vp - inn)) < 1e-6);
  assert.ok(Math.abs(z.wage + z.p7 + z.p2 + z.diff + z.trade + z.other - z.total) < 1e-6);
});

test('purchases paid later and colleague accounts', () => {
  const x = { type: 'used', dir: 'buy', t: '2026-12-01T10:00:00Z', w: 5, amount: 50e6, paid0: 20e6, pays: [{ t: '2026-12-03T10:00:00Z', amount: 10e6 }, { t: '2026-12-03T11:00:00Z', amount: 5e6, void: true }] };
  assert.equal(C.txDue(x), 20e6);
  assert.equal(C.txDue({ ...x, paid0: undefined }), 0);
  const e1 = C.ledgerEntry('getGoods', { w: 10, wage: 5, wm: 0 });
  assert.ok(Math.abs(e1.g + 10.5) < 1e-9);
  assert.equal(e1.gin, 10);
  const e2 = C.ledgerEntry('payForGold', { w: 2, price: 10e6 });
  assert.deepEqual([e2.g, e2.cash], [2, -20e6]);
  const db = {
    tx: [x, { type: 'new', t: '2026-12-02T10:00:00Z', w: 3, amount: 40e6, coins: [{ n: 2, amount: 6e6 }] },
      { type: 'exch', t: '2026-12-02T11:00:00Z', w: 5, wIn: 4, amount: 25e6 }],
    peers: [{ id: 'p1', name: 'بنکدار' }],
    ledger: [{ pid: 'p1', t: '2026-12-04T10:00:00Z', ...e1 }, { pid: 'p1', t: '2026-12-04T11:00:00Z', ...e2 }]
  };
  const z = C.aggregate(C.events(db));
  assert.equal(z.cash, -20e6 - 10e6 + 40e6 + 25e6 - 20e6);
  assert.equal(z.out, 3 + 5);
  assert.equal(z.in, 5 + 4 + 10);
  assert.deepEqual([z.cN, z.cA, z.xN, z.upA], [2, 6e6, 1, 10e6]);
  const b = C.peerBalance(db, 'p1');
  assert.ok(Math.abs(b.g - (-10.5 + 2)) < 1e-9);
});
