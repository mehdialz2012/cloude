/* Core logic of the gold shop app: formulas, dates, validation, reports.
   Pure functions only, so it runs in the app window and in Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- numbers and text ---------- */
  const FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';
  const toEn = s => String(s ?? '').replace(/[۰-۹]/g, d => FA.indexOf(d)).replace(/[٠-٩]/g, d => AR.indexOf(d));
  const num = v => {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const s = toEn(v).replace(/[٬,،\s]/g, '').replace(/[٫/]/g, '.');
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
  };
  const fa = (n, d = 0) => Number(n || 0).toLocaleString('fa-IR', { maximumFractionDigits: d });
  const fy = n => Number(n || 0).toLocaleString('fa-IR', { useGrouping: false });
  const f2 = n => Number(n).toLocaleString('fa-IR', { minimumIntegerDigits: 2, useGrouping: false });
  // Persian digits in a string, keeping leading zeros (national code, phone).
  const faD = s => String(s ?? '').replace(/\d/g, d => FA[d]);
  const fm = v => { const a = Math.abs(v); return a >= 1e9 ? fa(v / 1e9, 2) + ' میلیارد' : a >= 1e6 ? fa(v / 1e6, 1) + ' میلیون' : fa(v); };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const W1 = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
  const W10 = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
  const W2 = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
  const W3 = ['', 'یکصد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
  const WS = ['', 'هزار', 'میلیون', 'میلیارد', 'هزار میلیارد'];
  const w3 = n => {
    const p = [], h = Math.floor(n / 100), r = n % 100;
    if (h) p.push(W3[h]);
    if (r >= 10 && r < 20) p.push(W10[r - 10]);
    else { if (r >= 20) p.push(W2[Math.floor(r / 10)]); if (r % 10) p.push(W1[r % 10]); }
    return p.join(' و ');
  };
  const words = n => {
    n = Math.round(Math.abs(n));
    if (!n) return 'صفر';
    const g = []; let i = 0;
    while (n > 0 && i < WS.length) { const c = n % 1000; if (c) g.unshift(w3(c) + (WS[i] ? ' ' + WS[i] : '')); n = Math.floor(n / 1000); i++; }
    return g.join(' و ');
  };

  /* ---------- Jalali dates ---------- */
  const MN = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const WD = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const JP = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' });
  const jp = d => { const o = {}; for (const p of JP.formatToParts(new Date(d))) o[p.type] = p.value; return { y: +o.year, m: +o.month, d: +o.day }; };
  const dS = t => { const j = jp(t); return fy(j.y) + '/' + f2(j.m) + '/' + f2(j.d); };
  const tS = t => { t = new Date(t); return f2(t.getHours()) + ':' + f2(t.getMinutes()); };
  const dL = t => { t = new Date(t); const j = jp(t); return WD[t.getDay()] + ' ' + fa(j.d) + ' ' + MN[j.m - 1] + ' ' + fy(j.y); };
  const dKey = t => { const j = jp(t); return j.y + '-' + String(j.m).padStart(2, '0') + '-' + String(j.d).padStart(2, '0'); };
  // Jalali to Gregorian (the jalaali-js algorithm); the tests check it against the calendar above.
  const div = (a, b) => ~~(a / b), mod = (a, b) => a - ~~(a / b) * b;
  const BRK = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function jalCal(jy) {
    const gy = jy + 621;
    let leapJ = -14, jp0 = BRK[0], jump = 0;
    for (let i = 1; i < BRK.length; i++) {
      const jm = BRK[i];
      jump = jm - jp0;
      if (jy < jm) break;
      leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp0 = jm;
    }
    let n = jy - jp0;
    leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    const march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    let leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap, gy, march };
  }
  const g2d = (gy, gm, gd) => {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  };
  const d2g = jdn => {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gd = div(mod(i, 153), 5) + 1, gm = mod(div(i, 153), 12) + 1, gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy, gm, gd };
  };
  const monthLen = (y, m) => (m <= 6 ? 31 : m <= 11 ? 30 : jalCal(y).leap === 0 ? 30 : 29);
  // The day y/m/d of the Jalali calendar, at noon local time.
  const fromJ = (y, m, d) => { const r = jalCal(y), g = d2g(g2d(r.gy, 3, r.march) + (m - 1) * 31 - div(m, 7) * (m - 7) + d - 1); return new Date(g.gy, g.gm - 1, g.gd, 12); };
  // Same day k Jalali months later (the last day of the month when it is shorter).
  const addMonthsJ = (t, k) => {
    const j = jp(t), mm = j.m - 1 + k, y = j.y + Math.floor(mm / 12), m = ((mm % 12) + 12) % 12 + 1;
    return fromJ(y, m, Math.min(j.d, monthLen(y, m)));
  };
  // Reads a typed Jalali date such as ۱۴۰۵/۱۰/۲۰; null when it is not a real date.
  const parseJ = s => {
    const p = toEn(s).trim().split(/[\/\-.\s]+/).map(Number);
    if (p.length !== 3 || p.some(x => !Number.isInteger(x))) return null;
    let [y, m, d] = p;
    if (y < 100) y += 1400;
    if (y < 1300 || y > 1500 || m < 1 || m > 12 || d < 1 || d > monthLen(y, m)) return null;
    return fromJ(y, m, d);
  };
  // Whole days from a to b, by calendar day.
  const daysBetween = (a, b) => Math.round((new Date(b).setHours(12, 0, 0, 0) - new Date(a).setHours(12, 0, 0, 0)) / 864e5);

  /* ---------- validation ---------- */
  const normNid = s => toEn(s).replace(/\D/g, '');
  const normPhone = s => {
    s = toEn(s).replace(/[\s\-()]/g, '');
    if (s.startsWith('+98')) s = '0' + s.slice(3);
    else if (s.startsWith('0098')) s = '0' + s.slice(4);
    else if (s.startsWith('98') && s.length === 12) s = '0' + s.slice(2);
    else if (s.startsWith('9') && s.length === 10) s = '0' + s;
    return s;
  };
  const validNid = s => {
    s = normNid(s);
    if (!/^\d{10}$/.test(s) || /^(\d)\1{9}$/.test(s)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += +s[i] * (10 - i);
    const r = sum % 11, c = +s[9];
    return r < 2 ? c === r : c === 11 - r;
  };
  const validMobile = s => /^09\d{9}$/.test(normPhone(s));

  /* ---------- formulas ---------- */
  // Rounds a toman amount to the shop's rounding step (0 = whole toman).
  const rnd = (v, step) => (step > 0 ? Math.round(v / step) * step : Math.round(v));
  // New gold: (weight + wage% + profit% + second%) x gram price.
  const effW = (w, wage, s) => w * (1 + (wage + s.profit + s.tax) / 100);
  const newAmount = (it, p, s) => rnd(effW(it.w, it.wage, s) * p, s.round);
  // Second-hand: weight x second-hand gram price.
  const usedAmount = (w, p, s) => rnd(w * p, s.round);
  // Second-hand sold to a customer: no wage, but the shop's profit% and second% like new gold.
  const usedSellAmount = (w, p, s) => rnd(effW(w, 0, s) * p, s.round);
  // Melted gold: weight converted to 750, plus pct% when selling, minus pct% when buying.
  const w750 = (w, ayar) => w * ayar / 750;
  const meltEff = (w, ayar, pct, dir) => w750(w, ayar) * (1 + (dir === 'sell' ? 1 : -1) * pct / 100);
  const meltAmount = (w, ayar, pct, dir, p, s) => rnd(meltEff(w, ayar, pct, dir) * p, s.round);
  // Melted gold is quoted as مظنه, the price of one mesghal of 705 gold: one gram of 750 costs مظنه ÷ 4.3318.
  const MZ = 4.3318;
  const mzGram = mz => (mz > 0 ? mz / MZ : 0);
  // The مظنه of a gram price, to the thousand toman (as the market quotes it).
  const gramMz = p => (p > 0 ? Math.round(p * MZ / 1000) * 1000 : 0);

  /* ---------- installments (debt kept in grams) ---------- */
  // Effective weight of the pieces (with wage and the fixed percentages), as in a cash sale.
  const instGrams0 = (items, s) => items.reduce((a, it) => a + effW(it.w, it.wage, s), 0);
  const instPaid = c => (c.payments || []).filter(x => !x.void).reduce((a, x) => a + x.grams, 0);
  const instRemain = c => { const r = c.grams0 - instPaid(c); return r < 0.0005 ? 0 : r; };
  // The debt is kept in grams of the piece itself (c.grams0 = its weight). c.f is the
  // contract's factor (weight with wage, profit and tax ÷ weight), so one gram of debt
  // costs price × f toman on the day it is paid.
  const instRate = (c, p) => p * (c.f || 1);
  // Toman needed today to clear the remaining grams, rounded up to the rounding step.
  const payoff = (c, p, s) => { const r = instRemain(c); if (!r || !p) return 0; const st = s.round > 0 ? s.round : 1; return Math.ceil(r * instRate(c, p) / st) * st; };
  // Grams a payment clears at today's price (never more than what is left).
  const payGrams = (c, amount, p, s) => {
    if (!p) return 0;
    const r = instRemain(c);
    return amount >= payoff(c, p, s) ? r : Math.min(amount / instRate(c, p), r);
  };

  /* ---------- profit ---------- */
  // Profit is measured against melted gold: money and gold the shop received, minus money and
  // gold it gave, with gold valued at vp (the melted-gold price per gram at that moment).
  const ZP = () => ({ total: 0, wage: 0, bw: 0, p7: 0, p2: 0, diff: 0, trade: 0, coin: 0, other: 0 });
  const addZ = (a, b) => { const z = ZP(); for (const k of Object.keys(z)) z[k] = (a[k] || 0) + (b[k] || 0); return z; };
  // Selling pieces of new gold for `amount` at board price p. The profit is split into the wage
  // less the wholesaler's wage (bw, paid to the wholesaler, so not the shop's), the shop's two
  // fixed percentages, the gap between the board price and the melted price, and rounding.
  function saleProfit(items, p, vp, s, amount) {
    const z = ZP();
    let w = 0;
    for (const it of items) {
      w += it.w;
      z.wage += it.w * it.wage / 100 * p;
      z.bw += it.w * (it.bw || 0) / 100 * p;
      z.p7 += it.w * s.profit / 100 * p;
      z.p2 += it.w * s.tax / 100 * p;
    }
    z.diff = w * (p - vp);
    z.total = amount - w * vp - z.bw;
    z.other = z.total - (z.wage - z.bw) - z.p7 - z.p2 - z.diff;
    return z;
  }
  // An installment payment that clears g grams of the pieces earns that share of the sale's profit.
  function payProfit(c, g, amount, p, vp) {
    const W = c.items.reduce((a, it) => a + it.w, 0) || 1;
    return saleProfit(c.items.map(it => ({ ...it, w: it.w * g / W })), p, vp, c.set || { profit: 0, tax: 0 }, amount);
  }
  // Buying or selling gold by weight: cash is + received / − paid.
  const tradeProfit = (gIn, gOut, cash, vp) => { const z = ZP(); z.total = z.trade = cash + (gIn - gOut) * vp; return z; };
  // Second-hand sold to a customer at gram price p with the two percentages: those show as p7 and p2,
  // the rest of the money against the gold's value at vp as trade.
  function usedSellProfit(w, p, vp, s, amount) {
    const z = tradeProfit(0, w, amount, vp);
    z.p7 = w * s.profit / 100 * p; z.p2 = w * s.tax / 100 * p; z.trade = z.total - z.p7 - z.p2;
    return z;
  }
  // Exchange: new pieces sold as in a sale, old gold taken in at the exchange price, on one invoice.
  const exchProfit = (items, p, vp, s, amountOut, wIn, amountIn) => addZ(saleProfit(items, p, vp, s, amountOut), tradeProfit(wIn, 0, -amountIn, vp));
  // Gold account: the customer pays `amount` for g grams of melted gold that the shop keeps for them.
  // Bought from a colleague at p a gram (cost), the profit is the money less that cost; taken from the
  // shop's own melted gold, it is the money less the gold's value at vp.
  const goldGrams = (amount, pc) => (pc > 0 && amount > 0 ? Math.floor(amount / pc * 1000 + 1e-6) / 1000 : 0);
  function goldDep(amount, g, p, fromPeer, vp) {
    const cost = fromPeer ? Math.round(g * p) : 0;
    return { cost, pf: fromPeer ? tradeProfit(0, 0, amount - cost, vp) : tradeProfit(0, g, amount, vp) };
  }
  // Gold bought from a customer can go straight on to a colleague (its «fate»):
  //  kifi: the shop pays the customer as usual and the کیفی owes the shop grams of 750 for it, made good later in
  //        new pieces. Used gold is counted at the colleague's fineness (745), melted gold at its own.
  //  peer: a melted-gold dealer takes the gold at its value V (its grams of 750 at the board price of new gold for
  //        used gold, at the melted price for melted gold), pays the customer V less the shop's margin (1%)
  //        straight away, and owes the shop that margin. The shop's cash and stock do not change.
  const fateG = (w, ayar) => Math.round(w * ayar / 750 * 1000) / 1000;
  function fatePeer(w, ayar, price, pct, s) {
    const V = Math.round(w * ayar / 750 * price), A = rnd(V * (1 - pct / 100), s.round);
    return { V, A, m: V - A, pf: tradeProfit(0, 0, V - A, 0) };
  }
  // A sale the customer left in the shop, not handed over yet (one-piece handover receipt not made).
  const notOut = x => !!(x && x.keep && !x.void && !(x.dlv || []).some(d => !d.void));
  // Used gold left in the shop by its buyer (امانت). Melted gold left in the shop goes into the
  // buyer's gold account instead (see inGold), so it is handed over from there, in part if wanted.
  const isKept = x => notOut(x) && x.type !== 'melt';
  const inGold = x => notOut(x) && x.type === 'melt';
  // Grams of used gold kept for customers (one customer when cid is given): still in the shop's stock.
  const keptW = (db, cid) => Math.round((db.tx || []).filter(x => isKept(x) && (cid == null || x.cid === cid)).reduce((a, x) => a + x.w, 0) * 1000) / 1000;
  // What makes up a gold account: deposits (+), melted gold bought and left in the shop (+), handovers (−).
  const goldLines = (db, cid) => (db.tx || []).filter(x => (cid == null || x.cid === cid) && ((x.type === 'gold' && !x.void) || inGold(x)))
    .map(x => ({ x, g: x.type === 'melt' ? x.w750 : x.dir === 'dep' ? x.w : -x.w }));
  // A customer's gold account balance in grams of 750 (all customers when cid is null).
  const goldBal = (db, cid) => Math.round(goldLines(db, cid).reduce((a, l) => a + l.g, 0) * 1000) / 1000;
  // Coins sold: price minus the average price they were bought at (no profit counted when that is unknown).
  const coinProfit = coins => { const z = ZP(); for (const c of coins || []) if (c.cost != null) z.coin += c.amount - c.cost * c.n; z.total = z.coin; return z; };

  /* ---------- coin stock ---------- */
  // Count and average purchase price of each coin type: opening stock, purchases, minus coins sold.
  function coinBook(db, open) {
    const B = {};
    const g = name => (B[name] = B[name] || { n: 0, avg: null, bought: 0, sold: 0 });
    for (const [name, o] of Object.entries(open || {})) { const b = g(name); b.n = +o.n || 0; b.avg = o.cost > 0 ? +o.cost : null; }
    const tx = (db.tx || []).filter(x => !x.void && x.coins && x.coins.length).sort((a, b) => String(a.t).localeCompare(String(b.t)));
    for (const x of tx) {
      for (const c of x.coins) {
        const b = g(c.name);
        if (x.type === 'coin' && x.dir === 'buy') {
          const n0 = Math.max(0, b.n);
          b.avg = b.avg == null || !n0 ? c.price : (n0 * b.avg + c.n * c.price) / (n0 + c.n);
          b.n += c.n; b.bought += c.n;
        } else { b.n -= c.n; b.sold += c.n; }
      }
    }
    return B;
  }

  /* ---------- money the shop owes ---------- */
  // What the shop pays for a sheet: a purchase, or an exchange where the old gold is worth more.
  // Nothing when a colleague took the gold and paid the customer for the shop (x.by).
  // It can be paid in part on the day (paid0) and the rest later (pays).
  const owed = x => (x.by ? 0 : x.dir === 'buy' ? x.amount : x.type === 'exch' && x.amount < 0 ? -x.amount : 0);
  const paidNow = x => (x.paid0 == null ? owed(x) : x.paid0);
  const txPaid = x => paidNow(x) + (x.pays || []).filter(p => !p.void).reduce((a, p) => a + p.amount, 0);
  const txDue = x => (x.void || !owed(x) ? 0 : Math.max(0, owed(x) - txPaid(x)));
  // Credit (نسیه): a new gold sale the customer paid in part (got0); the rest comes later (rcv).
  const gotNow = x => (x.got0 == null ? x.amount : x.got0);
  const custPaid = x => gotNow(x) + (x.rcv || []).filter(p => !p.void).reduce((a, p) => a + p.amount, 0);
  const custDue = x => (x.void || x.got0 == null ? 0 : Math.max(0, x.amount - custPaid(x)));

  /* ---------- payment methods ---------- */
  const PM = { cash: 'نقد', pos: 'کارتخوان', card: 'کارت به کارت', chq: 'چک' };
  // The money of one movement split by method, signed like cash. A movement without a split is cash.
  function pmOf(pm, cash) {
    const o = { cash: 0, pos: 0, card: 0, chq: 0 };
    if (!cash) return o;
    const sg = cash < 0 ? -1 : 1;
    let left = Math.abs(cash);
    for (const k of ['pos', 'card', 'chq']) { const v = Math.min(left, Math.max(0, +(pm && pm[k]) || 0)); if (v) o[k] = sg * v; left -= v; }
    if (left) o.cash = sg * left;
    return o;
  }

  /* ---------- colleagues and wholesalers ---------- */
  // Each entry changes the balance with the colleague (g grams, m toman; + = they owe the shop)
  // and moves gold or cash in or out of the shop. wage is a percentage of the weight, in gold.
  // viaPay / viaGet are made by the app only: another colleague paid (or received) for the shop.
  const usedAt = v => (v.w || 0) * (v.ayar || 745) / 750;
  const LEDGER = {
    getGoods: { label: 'دریافت جنس از همکار', f: ['w', 'wage', 'wm'], calc: v => ({ g: -v.w * (1 + v.wage / 100), m: -v.wm, gin: v.w }) },
    giveGoods: { label: 'دادن جنس به همکار', f: ['w', 'wage', 'wm'], calc: v => ({ g: v.w * (1 + v.wage / 100), m: v.wm, gout: v.w }) },
    // Used gold given to a colleague, who counts it at a lower fineness (745) and takes it at the board price
    // of new gold: owed to the shop as money (the default) or, when v.asGold, as grams of 750.
    giveUsed: { label: 'دادن طلای کارکرده به همکار', f: ['w', 'ayar', 'bp'], calc: v => (v.asGold ? { g: Math.round(usedAt(v) * 1000) / 1000, gout: v.w } : { m: Math.round(usedAt(v) * v.bp), gout: v.w }) },
    getGold: { label: 'دریافت طلا یا آبشده', f: ['w'], calc: v => ({ g: -v.w, gin: v.w }) },
    giveGold: { label: 'دادن طلا یا آبشده', f: ['w'], calc: v => ({ g: v.w, gout: v.w }) },
    meltDebt: { label: 'خرید آبشده، پول بعداً', f: ['w', 'price'], calc: v => ({ m: -Math.round(v.w * v.price), gin: v.w }) },
    meltCash: { label: 'خرید آبشده، پول همان روز', f: ['w', 'price'], calc: v => ({ cash: -Math.round(v.w * v.price), gin: v.w }) },
    meltSellDebt: { label: 'فروش آبشده، پول بعداً', f: ['w', 'price'], calc: v => ({ m: Math.round(v.w * v.price), gout: v.w }) },
    meltSellCash: { label: 'فروش آبشده، پول همان روز', f: ['w', 'price'], calc: v => ({ cash: Math.round(v.w * v.price), gout: v.w }) },
    getMoney: { label: 'دریافت پول', f: ['amt'], calc: v => ({ m: -v.amt, cash: v.amt }) },
    giveMoney: { label: 'پرداخت پول', f: ['amt'], calc: v => ({ m: v.amt, cash: -v.amt }) },
    payForGold: { label: 'پرداخت پول بابت طلا (تسویه‌ی ریالی)', f: ['w', 'price'], calc: v => ({ g: v.w, cash: -Math.round(v.w * v.price) }) },
    getForGold: { label: 'دریافت پول بابت طلا (تسویه‌ی ریالی)', f: ['w', 'price'], calc: v => ({ g: -v.w, cash: Math.round(v.w * v.price) }) },
    open: { label: 'مانده‌ی اول حساب', f: ['g', 'm'], calc: v => ({ g: v.g, m: v.m }) },
    // Made by a purchase from a customer only: the colleague took the gold (v.w grams out of the shop's stock),
    // paid the customer v.paid for the shop and owes the shop the margin v.m.
    takeFrom: { label: 'طلای خریده از مشتری، به همکار', f: [], hidden: true, calc: v => ({ m: v.m, gout: v.w }) },
    viaPay: { label: 'پرداخت از طرف ما', f: [], hidden: true, calc: v => ({ g: v.g, m: v.m }) },
    viaGet: { label: 'دریافت از طرف ما', f: [], hidden: true, calc: v => ({ g: v.g, m: v.m }) }
  };
  const MELT_IN = ['meltDebt', 'meltCash'], MELT_OUT = ['meltSellDebt', 'meltSellCash'], MELT_TR = [...MELT_IN, ...MELT_OUT];
  // Payments to a colleague and money or gold received from one: these may be made by another colleague.
  const VIA_GIVE = ['giveGold', 'giveMoney', 'payForGold'], VIA_GET = ['getGold', 'getMoney', 'getForGold'], VIA = [...VIA_GIVE, ...VIA_GET];
  // v.nd: melted gold bought or sold but not handed over yet. It stays with the seller, so the
  // grams go on the gold balance (the seller holds them for the buyer) instead of the shop's stock.
  function ledgerEntry(type, v) {
    const d = LEDGER[type], vals = { w: 0, wage: 0, wm: 0, amt: 0, price: 0, g: 0, m: 0, ...v };
    const r = { g: 0, m: 0, gin: 0, gout: 0, cash: 0, ...d.calc(vals) };
    if (vals.nd && MELT_TR.includes(type)) { r.g += r.gin - r.gout; r.gin = 0; r.gout = 0; }
    return r;
  }
  // Another colleague pays (or receives) for the shop: the colleague paid gets the usual change to
  // their balance (a), the one who paid takes over what the shop would have handed over (b).
  // Neither touches the shop's stock or cash.
  function viaEntries(type, v) {
    const r = ledgerEntry(type, v);
    return {
      a: { g: r.g, m: r.m, gin: 0, gout: 0, cash: 0 },
      b: { g: Math.round((r.gin - r.gout) * 1000) / 1000, m: r.cash, gin: 0, gout: 0, cash: 0 },
      type: VIA_GIVE.includes(type) ? 'viaPay' : 'viaGet'
    };
  }
  // Melted gold traded with a colleague, valued like any trade: money against the gold's value at vp
  // (the board's melted price). Whether it was handed over yet does not change the profit.
  function peerProfit(type, v, vp) {
    if (type === 'giveUsed' && vp > 0) return tradeProfit(0, v.w, Math.round(usedAt(v) * v.bp), vp);
    if (!MELT_TR.includes(type) || !(vp > 0)) return ZP();
    const amount = Math.round(v.w * v.price), buy = MELT_IN.includes(type);
    return buy ? tradeProfit(v.w, 0, -amount, vp) : tradeProfit(0, v.w, amount, vp);
  }
  // Grams of a not-delivered melted gold trade still to hand over: its weight less the handovers made against it.
  const ndLeft = (db, e) => (!e || e.void || !(e.v && e.v.nd) ? 0
    : Math.max(0, Math.round((e.v.w - (db.ledger || []).filter(d => d.dof === e.id && !d.void).reduce((a, d) => a + (d.v.w || 0), 0)) * 1000) / 1000));
  const peerBalance = (db, pid) => (db.ledger || []).filter(e => e.pid === pid && !e.void).reduce((a, e) => ({ g: a.g + e.g, m: a.m + e.m }), { g: 0, m: 0 });

  /* ---------- events for reports ---------- */
  // Flattens sales, purchases and later payments to sellers, exchanges, installment contracts,
  // payments and handovers, colleague entries and profit conversions into one event list.
  // out/in are grams leaving/entering the shop (750 basis), cash is toman (+ received, − paid),
  // pf is the profit, conv the grams of gold added.
  function events(db) {
    const E = [], Z = ZP();
    const ev = o => E.push({ out: 0, in: 0, cash: 0, amount: 0, w: 0, pf: Z, conv: 0, ...o });
    for (const x of db.tx || []) {
      if (x.void) continue;
      if (x.type === 'exch') {
        ev({ kind: 'exch', t: x.t, no: x.no, ref: x, cid: x.cid, out: x.w, in: x.wIn, cash: x.amount >= 0 ? x.amount : -paidNow(x), amount: x.amount, w: x.w, pf: x.pf || Z, pm: x.pm });
      } else if (x.type === 'gold') {
        // The gold stays in the shop for the customer: it leaves stock only when it is handed over.
        if (x.dir === 'dep') ev({ kind: 'gold-dep', t: x.t, no: x.no, ref: x, cid: x.cid, cash: x.amount, amount: x.amount, w: x.w, pf: x.pf || Z, pm: x.pm });
        else ev({ kind: 'gold-out', t: x.t, no: x.no, ref: x, cid: x.cid, out: x.w, w: x.w });
      } else if (x.type === 'coin') {
        const sell = x.dir === 'sell';
        ev({ kind: sell ? 'coin-sell' : 'coin-buy', t: x.t, no: x.no, ref: x, cid: x.cid, cash: sell ? x.amount : -paidNow(x), amount: x.amount, w: 0, pf: x.pf || Z, pm: x.pm });
      } else {
        const sell = x.type === 'new' || x.dir === 'sell';
        const g = x.type === 'melt' ? x.w750 : x.w, kept = sell && x.keep;
        // Gold left in the shop by the buyer (امانت) leaves stock only when it is handed over.
        ev({ kind: x.type === 'new' ? 'new' : x.type + '-' + x.dir, t: x.t, no: x.no, ref: x, cid: x.cid, out: sell && !kept ? g : 0, in: sell ? 0 : g, cash: sell ? gotNow(x) : -paidNow(x), amount: x.amount, w: x.w, pf: x.pf || Z, pm: x.pm });
        if (kept) for (const d of x.dlv || []) if (!d.void) ev({ kind: 'keep-out', t: d.t, no: d.no, ref: d, tx: x, cid: x.cid, out: g, w: x.w });
      }
      for (const p of x.pays || []) if (!p.void) ev({ kind: 'upay', t: p.t, no: 0, ref: p, tx: x, cid: x.cid, cash: -p.amount, amount: p.amount, pm: p.pm });
      for (const p of x.rcv || []) if (!p.void) ev({ kind: 'crcv', t: p.t, no: 0, ref: p, tx: x, cid: x.cid, cash: p.amount, amount: p.amount, pm: p.pm });
    }
    for (const c of db.inst || []) {
      if (c.void) continue;
      const w = c.items.reduce((a, it) => a + it.w, 0);
      // The gold stays in the shop until the debt is cleared: it leaves stock at the handover.
      ev({ kind: 'inst', t: c.t, no: c.no, ref: c, cid: c.cid, amount: c.amount0, w });
      for (const p of c.payments || []) {
        if (p.void) continue;
        ev({ kind: 'pay', t: p.t, no: p.no, ref: p, contract: c, cid: c.cid, cash: p.amount, amount: p.amount, w: p.grams, grams: p.grams, pf: p.pf || Z, pm: p.pm });
      }
      for (const d of c.dlv || []) if (!d.void) ev({ kind: 'deliver', t: d.t, no: d.no, ref: d, contract: c, cid: c.cid, out: w, w });
    }
    const peers = new Map((db.peers || []).map(p => [p.id, p]));
    for (const e of db.ledger || []) {
      if (e.void) continue;
      // The sum shown: a melted gold trade's price, otherwise the money that moved (the shop's, or the colleague's who paid for it).
      const ev0 = e.v || {}, amount = MELT_TR.includes(e.type) ? Math.round((ev0.w || 0) * (ev0.price || 0)) : e.type === 'giveUsed' ? Math.round(usedAt(ev0) * (ev0.bp || 0)) : e.type === 'takeFrom' ? ev0.V || 0 : Math.abs(e.cash) || (e.by || e.type === 'viaPay' || e.type === 'viaGet' ? Math.abs(e.m) : 0);
      ev({ kind: 'peer', t: e.t, no: 0, ref: e, peer: peers.get(e.pid) || {}, cid: null, in: e.gin, out: e.gout, cash: e.cash, amount, w: e.gin || e.gout || Math.abs(e.g) || ev0.w || 0, pf: e.pf || Z, pm: e.pm });
    }
    // A stock count that corrected the stock: the difference enters (surplus) or leaves (shortage).
    for (const k of db.counts || []) {
      if (k.void || !k.adj) continue;
      const d = Math.round((k.w - k.calc) * 1000) / 1000;
      if (d) ev({ kind: 'count', t: k.t, no: 0, ref: k, cid: null, in: d > 0 ? d : 0, out: d < 0 ? -d : 0, w: Math.abs(d) });
    }
    for (const v of db.conv || []) {
      if (v.void) continue;
      ev({ kind: 'conv', t: v.t, no: 0, ref: v, cid: null, in: v.stock ? v.grams : 0, cash: v.stock ? -v.amount : 0, amount: v.amount, w: v.grams, conv: v.grams, pm: v.pm });
    }
    E.sort((a, b) => new Date(a.t) - new Date(b.t));
    return E;
  }

  function aggregate(E) {
    const z = {
      out: 0, in: 0, cash: 0, n: E.length, nW: 0, nA: 0, nN: 0, cN: 0, cA: 0, iW: 0, iA: 0, iN: 0, payA: 0, payG: 0, dW: 0, dN: 0,
      uB: 0, uS: 0, uBA: 0, uSA: 0, mB: 0, mS: 0, mBA: 0, mSA: 0, upA: 0, upN: 0, xN: 0, xW: 0, xI: 0, xA: 0, prIn: 0, prOut: 0, prN: 0,
      cbN: 0, cbA: 0, cnA: 0, gdN: 0, gdA: 0, gdG: 0, goN: 0, goG: 0, cvG: 0, cvA: 0, cvN: 0, pNew: 0, pInst: 0, pUsed: 0, pMelt: 0, pExch: 0, pCoin: 0,
      kN: 0, kW: 0, kpN: 0, kpW: 0, qB: 0, qS: 0, qBA: 0, qSA: 0, crA: 0, crN: 0, crG: 0, crGN: 0, ctN: 0, ctIn: 0, ctOut: 0, mkN: 0, mkG: 0, ...ZP(),
      pm: { cash: { in: 0, out: 0 }, pos: { in: 0, out: 0 }, card: { in: 0, out: 0 }, chq: { in: 0, out: 0 } }
    };
    for (const e of E) {
      z.out += e.out; z.in += e.in; z.cash += e.cash;
      if (e.cash) { const m = pmOf(e.pm, e.cash); for (const k of Object.keys(m)) { if (m[k] > 0) z.pm[k].in += m[k]; else z.pm[k].out -= m[k]; } }
      for (const k of Object.keys(e.pf)) z[k] += e.pf[k];
      switch (e.kind) {
        case 'new': {
          // Sales from before coins had their own tab may carry coins too.
          const cp = e.pf.coin || 0;
          z.nW += e.w; z.nA += e.amount; z.nN++; z.pNew += e.pf.total - cp; z.pCoin += cp;
          if (e.ref.got0 != null && e.amount > e.ref.got0) { z.crG += e.amount - e.ref.got0; z.crGN++; }
          for (const c of e.ref.coins || []) { z.cN += c.n; z.cA += c.amount; z.cnA += c.amount; }
          break;
        }
        case 'coin-sell': for (const c of e.ref.coins || []) { z.cN += c.n; z.cA += c.amount; } z.pCoin += e.pf.total; break;
        case 'exch': z.xN++; z.xW += e.out; z.xI += e.in; z.xA += e.amount; z.pExch += e.pf.total; break;
        case 'inst': z.iW += e.w; z.iA += e.amount; z.iN++; break;
        case 'pay': z.payA += e.amount; z.payG += e.grams; z.pInst += e.pf.total; break;
        case 'deliver': z.dW += e.w; z.dN++; break;
        case 'used-buy': z.uB += e.w; z.uBA += e.amount; z.pUsed += e.pf.total; break;
        case 'used-sell': z.uS += e.w; z.uSA += e.amount; z.pUsed += e.pf.total; if (e.ref.keep) { z.kpN++; z.kpW += e.w; } break;
        case 'melt-buy': z.mB += e.in; z.mBA += e.amount; z.pMelt += e.pf.total; break;
        // Melted gold left in the shop by its buyer goes into the buyer's gold account.
        case 'melt-sell': z.mS += e.ref.w750; z.mSA += e.amount; z.pMelt += e.pf.total; if (e.ref.keep) { z.mkN++; z.mkG += e.ref.w750; } break;
        case 'keep-out': z.kN++; z.kW += e.out; break;
        // A gold account deposit is also a sale of melted gold to the customer.
        case 'gold-dep': z.gdN++; z.gdA += e.amount; z.gdG += e.w; z.mS += e.w; z.mSA += e.amount; z.pMelt += e.pf.total; break;
        case 'gold-out': z.goN++; z.goG += e.w; break;
        case 'upay': z.upA += e.amount; z.upN++; break;
        case 'crcv': z.crA += e.amount; z.crN++; break;
        case 'count': z.ctN++; z.ctIn += e.in; z.ctOut += e.out; break;
        case 'coin-buy': for (const c of e.ref.coins || []) { z.cbN += c.n; z.cbA += c.amount; } break;
        case 'peer': {
          z.prIn += e.in; z.prOut += e.out; z.prN++;
          const t = e.ref.type, w = (e.ref.v && e.ref.v.w) || 0, a = e.amount;
          if (MELT_IN.includes(t)) { z.qB += w; z.qBA += a; } else if (MELT_OUT.includes(t)) { z.qS += w; z.qSA += a; }
          z.pMelt += e.pf.total;
          break;
        }
        case 'conv': z.cvG += e.conv; z.cvA += e.amount; z.cvN++; break;
      }
    }
    return z;
  }

  // Profit not yet turned into melted gold: all profit so far minus what was converted.
  const unconverted = db => events(db).reduce((a, e) => a + e.pf.total - (e.kind === 'conv' ? e.amount : 0), 0);

  const KIND = {
    new: 'فروش طلای نو', exch: 'معاوضه', inst: 'فروش قسطی', pay: 'دریافت قسط',
    'used-buy': 'خرید دست دوم', 'used-sell': 'فروش دست دوم',
    'melt-buy': 'خرید آبشده', 'melt-sell': 'فروش آبشده', upay: 'پرداخت بعدی', 'coin-buy': 'خرید سکه', 'coin-sell': 'فروش سکه',
    deliver: 'تحویل طلای قسطی', 'gold-dep': 'واریز حساب طلایی', 'gold-out': 'تحویل از حساب طلایی', peer: 'حساب همکار', conv: 'تبدیل سود به آبشده',
    'keep-out': 'تحویل امانت', crcv: 'دریافت نسیه', count: 'شمارش موجودی'
  };

  /* ---------- installment due date ---------- */
  // Next installment: `every` months after the last payment (or the contract), unless a date was set by hand.
  function nextDue(c) {
    if (!c.every) return null;
    const P = (c.payments || []).filter(p => !p.void);
    const last = P.reduce((a, p) => (p.t > a ? p.t : a), c.t);
    const set = c.next && c.next > last ? new Date(c.next) : null;
    return set || addMonthsJ(last, c.every);
  }

  /* ---------- text messages ---------- */
  // Fills {name} placeholders; unknown ones are left as they are.
  const fillTpl = (tpl, v) => String(tpl || '').replace(/\{([^{}]+)\}/g, (m, k) => (v[k.trim()] != null ? String(v[k.trim()]) : m));

  /* ---------- scale ---------- */
  // Reads a weight from one line a digital scale sends, such as "ST,GS,+0012.345 g" or "N  +  12.35 g".
  function parseScale(line) {
    const s = toEn(line);
    const nums = s.match(/[-+]?\s*\d+(?:[.,]\d+)?/g);
    if (!nums) return null;
    const pick = nums.find(n => /[.,]/.test(n)) || nums[0];
    let w = parseFloat(pick.replace(/\s/g, '').replace(',', '.'));
    if (!isFinite(w)) return null;
    if (/\bct\b/i.test(s)) w *= 0.2;
    else if (/\bkg\b/i.test(s)) w *= 1000;
    return { w: Math.round(w * 1000) / 1000, stable: !/\bUS\b|unst|\?/i.test(s) };
  }

  /* ---------- verification code ---------- */
  // The text that gets signed (HMAC in the main process) to make an invoice's verification code.
  const signText = d => [d.no, new Date(d.t).toISOString(), normNid(d.nid), Math.round(d.amount || 0)].join('|');
  const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  // Turns a hex digest into an 8-letter code like ABCD-EF23.
  const codeFromHex = hex => {
    let out = '';
    for (let i = 0; i < 8; i++) out += ALPH[parseInt(hex.substr(i * 2, 2), 16) % 32];
    return out.slice(0, 4) + '-' + out.slice(4);
  };

  return {
    toEn, num, fa, fy, f2, faD, fm, esc, words, MN, WD, jp, dS, tS, dL, dKey, fromJ, addMonthsJ, parseJ, monthLen, daysBetween,
    normNid, normPhone, validNid, validMobile,
    rnd, effW, newAmount, usedAmount, usedSellAmount, usedSellProfit, w750, meltEff, meltAmount, MZ, mzGram, gramMz,
    instGrams0, instPaid, instRemain, instRate, payoff, payGrams,
    ZP, addZ, saleProfit, payProfit, tradeProfit, exchProfit, coinProfit, goldGrams, goldDep, fateG, fatePeer, goldBal, goldLines, isKept, inGold, keptW, coinBook, owed, paidNow, txPaid, txDue, gotNow, custPaid, custDue, PM, pmOf,
    LEDGER, usedAt, ledgerEntry, peerBalance, MELT_IN, MELT_OUT, MELT_TR, VIA, VIA_GIVE, VIA_GET, viaEntries, peerProfit, ndLeft, nextDue, fillTpl, parseScale,
    events, aggregate, unconverted, KIND, signText, codeFromHex
  };
});
