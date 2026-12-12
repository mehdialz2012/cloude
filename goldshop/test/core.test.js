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
  // Second-hand sold to a customer: no wage, 7% and 2% on the second-hand price: 3 x 1.09 x 10,650,000.
  assert.equal(C.usedSellAmount(3, 10650000, S), 34826000);
  const up = C.usedSellProfit(3, 10650000, 10000000, S, 34826000);
  assert.equal(Math.round(up.total), 4826000);
  assert.equal(Math.round(up.p7), 2236500);
  assert.equal(Math.round(up.p2), 639000);
  assert.equal(Math.round(up.trade), 4826000 - 2236500 - 639000);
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
  const z0 = C.saleProfit([{ w: 2, wage: 20 }], 16e6, vp, S, 40e6);
  assert.ok(Math.abs(z0.total - (40e6 - 2 * vp)) < 1e-6);
  assert.ok(Math.abs(z0.total / vp - 0.3) < 1e-9); // 0.3 g of melted gold
  // the wholesaler's wage is paid to the wholesaler: it comes off the profit
  const z = C.saleProfit([{ w: 2, wage: 20, bw: 8 }], 16e6, vp, S, 40e6);
  assert.ok(Math.abs(z.bw - 2 * 0.08 * 16e6) < 1e-6);
  assert.ok(Math.abs(z.total - (40e6 - 2 * vp - z.bw)) < 1e-6);
  assert.ok(Math.abs(z.wage - 2 * 0.20 * 16e6) < 1e-6);
  assert.ok(Math.abs(z.p7 - 2 * 0.07 * 16e6) < 1e-6 && Math.abs(z.p2 - 2 * 0.02 * 16e6) < 1e-6);
  // the parts add up to the total: wage profit (wage − wholesaler's wage), the percentages, price gap, rounding
  assert.ok(Math.abs((z.wage - z.bw) + z.p7 + z.p2 + z.diff + z.other - z.total) < 1e-6);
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
  // profit = (money for the new gold − its value − the wholesaler's wage) + (value of the old gold − what it was credited)
  assert.ok(Math.abs(z.total - ((out - 5 * vp - 5 * 0.06 * p) + (4 * vp - inn))) < 1e-6);
  assert.ok(Math.abs(z.trade - (4 * vp - inn)) < 1e-6);
  assert.ok(Math.abs(z.wage - z.bw + z.p7 + z.p2 + z.diff + z.trade + z.other - z.total) < 1e-6);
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

test('Jalali dates: conversion back from the calendar, month steps, typed dates', () => {
  // every day from 1395 to 1415 converts back to itself
  let t = C.fromJ(1395, 1, 1);
  for (let i = 0; i < 365 * 20 + 5; i++) {
    const j = C.jp(t);
    const back = C.fromJ(j.y, j.m, j.d);
    assert.equal(C.dKey(back), C.dKey(t));
    t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12);
  }
  // Esfand has 30 days only in leap years
  for (let y = 1395; y < 1415; y++) {
    const lastEsfand = C.jp(new Date(C.fromJ(y + 1, 1, 1).getTime() - 864e5)).d;
    assert.equal(C.monthLen(y, 12), lastEsfand, 'esfand ' + y);
  }
  assert.equal(C.dS(C.addMonthsJ(C.fromJ(1405, 6, 31), 1)), '۱۴۰۵/۰۷/۳۰');
  assert.equal(C.dS(C.addMonthsJ(C.fromJ(1405, 11, 15), 3)), '۱۴۰۶/۰۲/۱۵');
  assert.equal(C.dS(C.parseJ('۱۴۰۳/۱۲/۳۰')), '۱۴۰۳/۱۲/۳۰');
  assert.equal(C.parseJ('1405/12/30'), null);
  assert.equal(C.parseJ('1405/13/01'), null);
  assert.equal(C.daysBetween(C.fromJ(1405, 9, 1), C.fromJ(1405, 9, 20)), 19);
});

test('money the shop owes: purchases, coin purchases, exchanges with money back', () => {
  const ex = { type: 'exch', t: '2026-12-02T11:00:00Z', w: 2, wIn: 5, amount: -30e6, paid0: 10e6, pays: [{ t: '2026-12-04T10:00:00Z', amount: 5e6 }] };
  assert.equal(C.owed(ex), 30e6);
  assert.equal(C.txDue(ex), 15e6);
  assert.equal(C.txDue({ ...ex, amount: 30e6 }), 0);
  const cb = { type: 'coin', dir: 'buy', t: '2026-12-03T10:00:00Z', amount: 60e6, coins: [{ name: 'ربع', n: 2, price: 30e6, amount: 60e6 }] };
  assert.equal(C.txDue(cb), 0);
  const z = C.aggregate(C.events({ tx: [ex, cb] }));
  assert.equal(z.cash, -10e6 - 5e6 - 60e6);
  assert.deepEqual([z.cbN, z.cbA, z.upA], [2, 60e6, 5e6]);
});

test('coin stock, average price and coin profit', () => {
  const db = { tx: [
    { type: 'coin', dir: 'buy', t: '2026-12-01T10:00:00Z', coins: [{ name: 'ربع', n: 2, price: 30e6, amount: 60e6 }] },
    { type: 'new', t: '2026-12-02T10:00:00Z', coins: [{ name: 'ربع', n: 1, price: 33e6, amount: 33e6 }] },
    { type: 'coin', dir: 'buy', t: '2026-12-03T10:00:00Z', coins: [{ name: 'ربع', n: 3, price: 32e6, amount: 96e6 }] },
    { type: 'coin', dir: 'buy', t: '2026-12-03T11:00:00Z', void: true, coins: [{ name: 'ربع', n: 9, price: 1, amount: 9 }] }
  ] };
  const b = C.coinBook(db, { 'ربع': { n: 1, cost: 28e6 }, 'نیم': { n: 2 } })['ربع'];
  // 1 at 28M + 2 at 30M = 3 at 29.333M; 1 sold; then 3 at 32M: (2 × 29.333 + 3 × 32) / 5
  assert.equal(b.n, 5);
  assert.ok(Math.abs(b.avg - (2 * (28e6 + 60e6) / 3 + 96e6) / 5) < 1e-3);
  const z = C.coinProfit([{ n: 2, amount: 70e6, cost: 32e6 }, { n: 1, amount: 9e6, cost: null }]);
  assert.equal(z.total, 6e6);
  assert.equal(z.coin, 6e6);
});

test('coins sold in the coin tab: stock, cash, totals and profit', () => {
  const sell = { type: 'coin', dir: 'sell', t: '2026-12-04T10:00:00Z', amount: 66e6, pm: { pos: 66e6 },
    coins: [{ name: 'ربع', n: 2, price: 33e6, amount: 66e6, cost: 30e6 }] };
  sell.pf = C.coinProfit(sell.coins);
  const db = { tx: [
    { type: 'coin', dir: 'buy', t: '2026-12-01T10:00:00Z', amount: 90e6, coins: [{ name: 'ربع', n: 3, price: 30e6, amount: 90e6 }] },
    sell,
    { type: 'new', t: '2026-12-05T10:00:00Z', w: 2, amount: 50e6, items: [], coins: [{ name: 'ربع', n: 1, price: 34e6, amount: 34e6, cost: 30e6 }],
      pf: C.addZ({ ...C.ZP(), total: 3e6, wage: 3e6 }, C.coinProfit([{ n: 1, amount: 34e6, cost: 30e6 }])) }
  ] };
  assert.equal(C.coinBook(db, {})['ربع'].n, 0);
  assert.equal(C.owed(sell), 0);
  const E = C.events(db), z = C.aggregate(E);
  assert.equal(E[1].kind, 'coin-sell');
  assert.equal(E[1].cash, 66e6);
  assert.deepEqual([z.cN, z.cA, z.cbN, z.cbA, z.cnA], [3, 100e6, 3, 90e6, 34e6]);
  // coin profit is counted once, whether the coin was sold in the coin tab or in an old sale
  assert.deepEqual([z.pCoin, z.pNew, z.coin, z.total], [10e6, 3e6, 10e6, 13e6]);
  assert.equal(z.pm.pos.in, 66e6);
  assert.equal(C.KIND['coin-sell'], 'فروش سکه');
});

test('payment methods split the cash of each movement', () => {
  assert.deepEqual(C.pmOf({ pos: 70, card: 20 }, 100), { cash: 10, pos: 70, card: 20, chq: 0 });
  assert.deepEqual(C.pmOf(undefined, -50), { cash: -50, pos: 0, card: 0, chq: 0 });
  assert.deepEqual(C.pmOf({ pos: 80 }, -50), { cash: 0, pos: -50, card: 0, chq: 0 });
  const db = { tx: [
    { type: 'new', t: '2026-12-02T10:00:00Z', w: 1, amount: 100, pm: { pos: 60 } },
    { type: 'used', dir: 'buy', t: '2026-12-02T11:00:00Z', w: 1, amount: 40, pm: { card: 40 } }
  ] };
  const z = C.aggregate(C.events(db));
  assert.deepEqual([z.pm.cash.in, z.pm.pos.in, z.pm.card.out, z.pm.cash.out], [40, 60, 40, 0]);
});

test('next installment date, message text, scale lines', () => {
  const c = { t: C.fromJ(1405, 9, 1).toISOString(), every: 1, payments: [] };
  assert.equal(C.dS(C.nextDue(c)), '۱۴۰۵/۱۰/۰۱');
  c.payments.push({ t: C.fromJ(1405, 10, 5).toISOString(), amount: 1 });
  assert.equal(C.dS(C.nextDue(c)), '۱۴۰۵/۱۱/۰۵');
  c.next = C.fromJ(1405, 11, 20).toISOString();
  assert.equal(C.dS(C.nextDue(c)), '۱۴۰۵/۱۱/۲۰');
  assert.equal(C.nextDue({ ...c, every: 0 }), null);
  assert.equal(C.fillTpl('{نام} عزیز، مانده {مانده} گرم {x}', { 'نام': 'سارا', 'مانده': '۲' }), 'سارا عزیز، مانده ۲ گرم {x}');
  assert.deepEqual(C.parseScale('ST,GS,+0012.345 g'), { w: 12.345, stable: true });
  assert.deepEqual(C.parseScale('US,GS,+0012.300 g'), { w: 12.3, stable: false });
  assert.deepEqual(C.parseScale('N     +    5.67 g'), { w: 5.67, stable: true });
  assert.deepEqual(C.parseScale('  10.00 ct'), { w: 2, stable: true });
  assert.equal(C.parseScale('OK'), null);
});

test('gold account: grams for money, colleague purchase, melt sale, balance and stock', () => {
  // 10,000,000 toman at 11,000,000 a gram plus a 1% fee: 0.900 g (rounded down to the milligram).
  const pc = 11e6 * 1.01, g = C.goldGrams(10e6, pc);
  assert.equal(g, 0.9);
  assert.equal(C.goldGrams(0, pc), 0);
  const d = C.goldDep(10e6, g, 11e6, true, 10.9e6);
  assert.equal(d.cost, 9.9e6);
  assert.equal(d.pf.total, 0.1e6);
  // From the shop's own melted gold the gold given is valued at the melted price.
  assert.equal(Math.round(C.goldDep(10e6, g, 11e6, false, 10e6).pf.total), 1e6);
  const r = C.ledgerEntry('meltDebt', { w: g, price: 11e6 });
  assert.deepEqual([r.m, r.gin, r.cash], [-9.9e6, 0.9, 0]);
  assert.deepEqual([C.ledgerEntry('meltCash', { w: 2, price: 5 }).cash, C.ledgerEntry('meltCash', { w: 2, price: 5 }).m], [-10, 0]);
  const db = {
    tx: [
      { type: 'gold', dir: 'dep', cid: 'a', t: '2026-12-01T10:00:00Z', w: g, amount: 10e6, pf: d.pf, pm: { card: 10e6 } },
      { type: 'gold', dir: 'dep', cid: 'a', t: '2026-12-02T10:00:00Z', w: 0.5, amount: 5.5e6, pf: C.ZP() },
      { type: 'gold', dir: 'dep', cid: 'b', t: '2026-12-02T11:00:00Z', w: 1, amount: 11e6, pf: C.ZP(), void: true },
      { type: 'gold', dir: 'out', cid: 'a', t: '2026-12-03T10:00:00Z', w: 1 }
    ],
    peers: [{ id: 'p', name: 'بنکدار' }],
    ledger: [{ pid: 'p', t: '2026-12-01T10:00:00Z', type: 'meltDebt', ...r }]
  };
  assert.equal(C.goldBal(db, 'a'), 0.4);
  assert.equal(C.goldBal(db, 'b'), 0);
  assert.equal(C.goldBal(db), 0.4);
  const E = C.events(db), z = C.aggregate(E);
  assert.deepEqual([z.gdN, z.gdA, z.gdG, z.goN, z.goG], [2, 15.5e6, 1.4, 1, 1]);
  // Counted as a melt sale, with its profit; gold enters from the colleague and leaves at the handover.
  assert.deepEqual([z.mS, z.mSA, z.pMelt, z.total], [1.4, 15.5e6, 0.1e6, 0.1e6]);
  assert.deepEqual([+z.in.toFixed(3), z.out, z.cash, z.pm.card.in], [0.9, 1, 15.5e6, 10e6]);
  assert.equal(C.KIND['gold-dep'], 'واریز حساب طلایی');
  assert.equal(C.peerBalance(db, 'p').m, -9.9e6);
});

test('mazaneh: one mesghal of 705 to one gram of 750, and back to the thousand', () => {
  assert.equal(C.MZ, 4.3318);
  assert.equal(Math.round(C.mzGram(45e6)), 10388291);
  assert.equal(C.mzGram(0), 0);
  assert.equal(C.gramMz(10388291), 45e6);
  assert.equal(C.gramMz(10388000), 44999000);
  assert.equal(C.gramMz(0), 0);
  // A melted purchase from a colleague priced by مظنه costs weight × مظنه ÷ 4.3318.
  const p = C.mzGram(43318000);
  assert.equal(p, 10e6);
  assert.equal(C.ledgerEntry('meltDebt', { w: 2.5, price: p }).m, -25e6);
});

test('profit converted to melted gold bought from a colleague: stock and money through the ledger, not twice', () => {
  const pf = C.tradeProfit(0, 0, 30e6, 10e6);
  const e = { id: 'e1', pid: 'p', t: '2026-12-05T10:00:00Z', type: 'meltCash', v: { w: 2, price: 10e6 }, ...C.ledgerEntry('meltCash', { w: 2, price: 10e6 }), conv: 'v1' };
  const db = {
    tx: [{ type: 'used', dir: 'sell', cid: 'a', t: '2026-12-04T10:00:00Z', w: 3, amount: 60e6, pf }],
    peers: [{ id: 'p', name: 'همکار' }],
    ledger: [e],
    conv: [{ id: 'v1', t: '2026-12-05T10:00:00Z', amount: 20e6, grams: 2, stock: false, src: 'p', lid: 'e1' }]
  };
  const z = C.aggregate(C.events(db));
  assert.deepEqual([z.cvG, z.cvA, z.cvN], [2, 20e6, 1]);
  assert.equal(z.in, 2);
  assert.equal(z.cash, 60e6 - 20e6);
  assert.equal(C.unconverted(db), 10e6);
  // Bought on credit: no money leaves, the colleague's money account owes it instead.
  db.ledger[0] = { ...e, type: 'meltDebt', ...C.ledgerEntry('meltDebt', { w: 2, price: 10e6 }) };
  const z2 = C.aggregate(C.events(db));
  assert.deepEqual([z2.in, z2.cash, C.peerBalance(db, 'p').m], [2, 60e6, -20e6]);
});

test('another colleague pays or receives for the shop: both accounts change, stock and cash do not', () => {
  // Gold: B hands 10 g to A for us. A is paid; we now owe B the 10 g.
  let r = C.viaEntries('giveGold', { w: 10 });
  assert.deepEqual([r.a.g, r.a.gout, r.b.g, r.b.gin, r.type], [10, 0, -10, 0, 'viaPay']);
  // Money: B pays A 5,000,000 for us.
  r = C.viaEntries('giveMoney', { amt: 5e6 });
  assert.deepEqual([r.a.m, r.a.cash, r.b.m, r.b.cash], [5e6, 0, -5e6, 0]);
  // Gold owed to A settled in money by B: A's gold account is paid, B's money account is owed.
  r = C.viaEntries('payForGold', { w: 2, price: 10e6 });
  assert.deepEqual([r.a.g, r.a.m, r.b.g, r.b.m], [2, 0, 0, -20e6]);
  // The other way: A's gold for us is received by B, so B now owes it to us.
  r = C.viaEntries('getGold', { w: 3 });
  assert.deepEqual([r.a.g, r.b.g, r.type], [-3, 3, 'viaGet']);
  r = C.viaEntries('getMoney', { amt: 1e6 });
  assert.deepEqual([r.a.m, r.b.m], [-1e6, 1e6]);
  r = C.viaEntries('getForGold', { w: 1, price: 10e6 });
  assert.deepEqual([r.a.g, r.b.m], [-1, 10e6]);
  assert.equal(C.ledgerEntry('viaPay', { g: -10, m: 0 }).g, -10);
  assert.ok(C.LEDGER.viaPay.hidden && C.LEDGER.viaGet.hidden);
  // In a ledger: goods from A, paid half by the shop and half by B.
  const g = C.ledgerEntry('getGoods', { w: 20, wage: 0, wm: 0 }), half = C.viaEntries('giveGold', { w: 10 });
  const db = { tx: [], inst: [], conv: [], peers: [{ id: 'A' }, { id: 'B' }], ledger: [
    { id: '1', pid: 'A', t: '2026-12-01T09:00:00Z', type: 'getGoods', v: { w: 20 }, ...g },
    { id: '2', pid: 'A', t: '2026-12-01T09:10:00Z', type: 'giveGold', v: { w: 10 }, ...C.ledgerEntry('giveGold', { w: 10 }) },
    { id: '3', pid: 'A', t: '2026-12-01T09:20:00Z', type: 'giveGold', v: { w: 10 }, ...half.a, by: 'B', link: '4' },
    { id: '4', pid: 'B', t: '2026-12-01T09:20:00Z', type: 'viaPay', v: { w: 10, of: 'giveGold', g: half.b.g, m: half.b.m }, ...half.b, for: 'A', link: '3' }
  ] };
  assert.deepEqual(C.peerBalance(db, 'A'), { g: 0, m: 0 });
  assert.deepEqual(C.peerBalance(db, 'B'), { g: -10, m: 0 });
  const z = C.aggregate(C.events(db));
  assert.deepEqual([z.in, z.out, z.cash], [20, 10, 0]);
});

test('melted gold traded with a colleague: sold too, not handed over yet, profit against the board', () => {
  // Bought and left with the seller: the colleague holds the gold for us, our stock does not change.
  const b = C.ledgerEntry('meltDebt', { w: 5, price: 10e6, nd: true });
  assert.deepEqual([b.g, b.m, b.gin], [5, -50e6, 0]);
  // Sold and left in the shop: we hold the gold for the colleague.
  const s = C.ledgerEntry('meltSellCash', { w: 2, price: 10.1e6, nd: true });
  assert.deepEqual([s.g, s.cash, s.gout], [-2, 20.2e6, 0]);
  const s2 = C.ledgerEntry('meltSellDebt', { w: 2, price: 10.1e6 });
  assert.deepEqual([s2.g, s2.m, s2.gout], [0, 20.2e6, 2]);
  // nd only applies to melted gold trades.
  assert.equal(C.ledgerEntry('getGoods', { w: 1, nd: true }).gin, 1);
  // Profit: money against the gold's value at the board's melted price.
  assert.equal(C.peerProfit('meltSellCash', { w: 2, price: 10.1e6 }, 10e6).total, 0.2e6);
  assert.equal(C.peerProfit('meltDebt', { w: 5, price: 10e6 }, 10.05e6).total, 0.25e6);
  assert.equal(C.peerProfit('giveGold', { w: 5 }, 10e6).total, 0);
  // A later handover against the trade: what is left to hand over, and the stock only then.
  const e = { id: 'n', pid: 'p', t: '2026-12-02T10:00:00Z', type: 'meltDebt', v: { w: 5, price: 10e6, nd: true }, ...b, pf: C.peerProfit('meltDebt', { w: 5, price: 10e6 }, 10e6) };
  const d1 = { id: 'd1', pid: 'p', t: '2026-12-03T10:00:00Z', type: 'getGold', v: { w: 3 }, ...C.ledgerEntry('getGold', { w: 3 }), dof: 'n' };
  const db = { tx: [], inst: [], conv: [], peers: [{ id: 'p' }], ledger: [e, d1] };
  assert.equal(C.ndLeft(db, e), 2);
  assert.deepEqual(C.peerBalance(db, 'p'), { g: 2, m: -50e6 });
  d1.void = true;
  assert.equal(C.ndLeft(db, e), 5);
  d1.void = false;
  const z = C.aggregate(C.events(db));
  assert.deepEqual([z.in, z.qB, z.qBA, z.pMelt], [3, 5, 50e6, 0]);
});

test('gold the buyer leaves in the shop: used gold as custody, melted gold into the gold account', () => {
  const pf = C.tradeProfit(0, 1.5, 16.5e6, 10.9e6);
  const x = { id: 'm1', type: 'melt', dir: 'sell', cid: 'c', no: 5, t: '2026-12-01T10:00:00Z', w: 1.5, ayar: 750, w750: 1.5, amount: 16.5e6, pf, keep: true };
  const u = { id: 'u1', type: 'used', dir: 'sell', cid: 'c', no: 6, t: '2026-12-01T11:00:00Z', w: 2, amount: 21e6, pf: C.ZP(), keep: true };
  const db = { tx: [x, u], inst: [], ledger: [], conv: [], peers: [] };
  assert.ok(!C.isKept(x) && C.inGold(x) && C.isKept(u) && !C.inGold(u));
  assert.equal(C.keptW(db), 2);
  assert.equal(C.keptW(db, 'c'), 2);
  assert.equal(C.goldBal(db, 'c'), 1.5);
  let z = C.aggregate(C.events(db));
  assert.deepEqual([z.out, z.mS, z.uS, z.kpN, z.kpW, z.mkN, z.mkG, z.cash, z.total], [0, 1.5, 2, 1, 2, 1, 1.5, 37.5e6, pf.total]);
  // Part of the melted gold handed over from the gold account: it leaves stock then.
  db.tx.push({ id: 'g1', type: 'gold', dir: 'out', cid: 'c', no: 7, t: '2026-12-03T10:00:00Z', w: 0.5 });
  assert.equal(C.goldBal(db, 'c'), 1);
  assert.equal(C.goldLines(db, 'c').length, 2);
  z = C.aggregate(C.events(db));
  assert.deepEqual([z.out, z.goN, z.goG], [0.5, 1, 0.5]);
  // The used gold handed over with its handover receipt.
  u.dlv = [{ id: 'k', no: 8, t: '2026-12-04T10:00:00Z' }];
  assert.ok(!C.isKept(u));
  assert.equal(C.keptW(db), 0);
  z = C.aggregate(C.events(db));
  assert.deepEqual([z.out, z.kN, z.kW], [2.5, 1, 2]);
  assert.equal(C.KIND['keep-out'], 'تحویل امانت');
  u.dlv[0].void = true;
  assert.equal(C.keptW(db), 2);
  // A melted gold sale handed over in one piece before 1.7 stays out of the gold account.
  const old = { id: 'm0', type: 'melt', dir: 'sell', cid: 'c', no: 2, t: '2026-11-01T10:00:00Z', w: 1, ayar: 750, w750: 1, amount: 1e7, pf: C.ZP(), keep: true, dlv: [{ id: 'k0', no: 3, t: '2026-11-02T10:00:00Z' }] };
  db.tx.push(old);
  assert.ok(!C.inGold(old));
  assert.equal(C.goldBal(db, 'c'), 1);
});

test('credit on a new gold sale: cash on the day, receipts later, what is still owed', () => {
  const x = { id: 'n1', type: 'new', cid: 'c', no: 9, t: '2026-12-05T10:00:00Z', w: 3, amount: 60e6, got0: 20e6, rcv: [], pf: C.ZP() };
  const db = { tx: [x], inst: [], ledger: [], conv: [], peers: [] };
  assert.equal(C.custDue(x), 40e6);
  let z = C.aggregate(C.events(db));
  assert.deepEqual([z.cash, z.nA, z.crG, z.crGN, z.out], [20e6, 60e6, 40e6, 1, 3]);
  x.rcv.push({ id: 'r1', t: '2026-12-08T10:00:00Z', amount: 15e6, pm: { card: 15e6 } });
  assert.equal(C.custPaid(x), 35e6);
  assert.equal(C.custDue(x), 25e6);
  z = C.aggregate(C.events(db));
  assert.deepEqual([z.cash, z.crA, z.crN, z.pm.card.in], [35e6, 15e6, 1, 15e6]);
  assert.equal(C.KIND.crcv, 'دریافت نسیه');
  x.rcv[0].void = true;
  assert.equal(C.custDue(x), 40e6);
  // A sale paid in full has nothing owed.
  assert.equal(C.custDue({ type: 'new', amount: 5e6 }), 0);
  x.void = true;
  assert.equal(C.custDue(x), 0);
});

test('stock count: the difference changes the stock only when it was applied', () => {
  const db = { tx: [], inst: [], ledger: [], conv: [], peers: [], counts: [
    { id: 'k1', t: '2026-12-06T10:00:00Z', w: 98.5, calc: 100, adj: true },
    { id: 'k2', t: '2026-12-07T10:00:00Z', w: 101, calc: 100, adj: false },
    { id: 'k3', t: '2026-12-08T10:00:00Z', w: 99, calc: 98.5, adj: true }
  ] };
  const E = C.events(db), z = C.aggregate(E);
  assert.equal(E.length, 2);
  assert.deepEqual([z.out, z.in, z.ctN, z.ctOut, z.ctIn], [1.5, 0.5, 2, 1.5, 0.5]);
  db.counts[0].void = true;
  assert.equal(C.aggregate(C.events(db)).out, 0);
  assert.equal(C.KIND.count, 'شمارش موجودی');
});

test('used gold given to a colleague: counted at 745, priced at the board price of new gold', () => {
  // 10 g x 745 / 750 = 9.933 g of 750; at 11,000,000 a gram -> 109,266,667 owed to the shop.
  const r = C.ledgerEntry('giveUsed', { w: 10, ayar: 745, bp: 11000000 });
  assert.deepEqual([r.m, r.g, r.gout, r.cash], [109266667, 0, 10, 0]);
  const g = C.ledgerEntry('giveUsed', { w: 10, ayar: 745, bp: 11000000, asGold: true });
  assert.deepEqual([g.m, g.g, g.gout], [0, 9.933, 10]);
  // Profit against the melted value of the 10 g given.
  assert.equal(Math.round(C.peerProfit('giveUsed', { w: 10, ayar: 745, bp: 11000000 }, 10000000).total), 9266667);
  // Shown in reports at its value.
  const db = { tx: [], inst: [], conv: [], ledger: [{ id: 'e', pid: 'p', t: '2026-01-01T10:00:00Z', type: 'giveUsed', v: { w: 10, ayar: 745, bp: 11000000 }, ...r }] };
  const ev = C.events(db).find(e => e.kind === 'peer');
  assert.deepEqual([ev.amount, ev.out], [109266667, 10]);
});

test('gold bought from a customer and passed on to a melted-gold dealer: the dealer pays the customer, the shop keeps 1%', () => {
  // 10 g used at 745 and a board price of 11,000,000: the dealer's value 109,266,667; the customer gets 99% of it.
  const S0 = { round: 0 };
  const f = C.fatePeer(10, 745, 11000000, 1, S0);
  assert.deepEqual([f.V, f.A, f.m, f.pf.total], [109266667, 108174000, 1092667, 1092667]);
  // Melted gold: grams of 750 at the melted price, the same sum as a normal melted gold purchase.
  const m = C.fatePeer(5, 750, 10000000, 1, S0);
  assert.equal(m.A, C.meltAmount(5, 750, 1, 'buy', 10000000, S0));
  // The sheet: the shop pays nothing (the dealer does), the gold passes straight through.
  const x = { id: 'x', type: 'used', dir: 'buy', no: 1, t: '2026-01-01T10:00:00Z', cid: 'c', w: 10, amount: f.A, by: 'p', fate: 'peer', pf: f.pf };
  assert.deepEqual([C.owed(x), C.paidNow(x), C.txDue(x)], [0, 0, 0]);
  const v = { w: 10, m: f.m, V: f.V, paid: f.A };
  const db = { tx: [x], inst: [], conv: [], ledger: [{ id: 'e', pid: 'p', t: x.t, type: 'takeFrom', v, ...C.ledgerEntry('takeFrom', v), gid: 'x' }] };
  const E = C.events(db), z = C.aggregate(E);
  assert.deepEqual([z.in - z.out, z.cash, z.total], [0, 0, 1092667]);
  assert.deepEqual(C.peerBalance(db, 'p'), { g: 0, m: 1092667 });
  assert.equal(E.find(e => e.kind === 'peer').amount, 109266667);
  // To a کیفی: grams of 750 owed to the shop.
  assert.equal(C.fateG(10, 745), 9.933);
});
