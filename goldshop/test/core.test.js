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
  assert.ok(Math.abs(C.newExtra(it, S) - 5.18 * 0.22) < 1e-9);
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

test('report events and totals', () => {
  const db = {
    tx: [
      { type: 'new', t: '2026-12-01T10:00:00Z', w: 10, amount: 120e6, extra: 1.8 },
      { type: 'used', dir: 'buy', t: '2026-12-01T11:00:00Z', w: 5, amount: 50e6 },
      { type: 'melt', dir: 'sell', t: '2026-12-01T12:00:00Z', w: 20, w750: 20, amount: 202e6, extra: 0.2 },
      { type: 'new', t: '2026-12-01T13:00:00Z', w: 3, amount: 1, void: true }
    ],
    inst: [{ t: '2026-12-02T10:00:00Z', items: [{ w: 4, wage: 10 }], amount0: 47e6, grams0: 4.76, extra: 0.68,
      payments: [{ t: '2026-12-02T10:00:00Z', amount: 10e6, grams: 1 }] }]
  };
  const z = C.aggregate(C.events(db));
  assert.equal(z.nN, 1);
  assert.equal(z.out, 10 + 20 + 4);
  assert.equal(z.in, 5);
  assert.equal(z.cash, 120e6 - 50e6 + 202e6 + 10e6);
  assert.ok(Math.abs(z.ex - (1.8 + 0.2 + 0.68)) < 1e-9);
  assert.equal(z.payG, 1);
});

test('verification code format', () => {
  const code = C.codeFromHex('a3f09c11d2e4b5c6f7a8');
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(C.signText({ no: 12, t: '2026-12-01T10:00:00.000Z', nid: '۰۰۸۴۵۷۵۹۴۸', amount: 1000.4 }), '12|2026-12-01T10:00:00.000Z|0084575948|1000');
});
