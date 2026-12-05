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
  // Gold the shop gains on a new sale: weight x (wage% + profit%). The second % is not profit.
  const newExtra = (it, s) => it.w * (it.wage + s.profit) / 100;
  // Second-hand: weight x second-hand gram price.
  const usedAmount = (w, p, s) => rnd(w * p, s.round);
  // Melted gold: weight converted to 750, plus pct% when selling, minus pct% when buying.
  const w750 = (w, ayar) => w * ayar / 750;
  const meltEff = (w, ayar, pct, dir) => w750(w, ayar) * (1 + (dir === 'sell' ? 1 : -1) * pct / 100);
  const meltAmount = (w, ayar, pct, dir, p, s) => rnd(meltEff(w, ayar, pct, dir) * p, s.round);
  const meltExtra = (w, ayar, pct) => w750(w, ayar) * pct / 100;

  /* ---------- installments (debt kept in grams) ---------- */
  // The debt starts as the gram-equivalent of the sale price: the same effective weight as a cash sale.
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

  /* ---------- events for reports ---------- */
  // Flattens transactions, installment sales and installment payments into one event list.
  // out/in are grams leaving/entering the shop (750 basis), cash is toman (+ received, − paid).
  function events(db) {
    const E = [];
    for (const x of db.tx || []) {
      if (x.void) continue;
      const sell = x.type === 'new' || x.dir === 'sell';
      const g = x.type === 'melt' ? x.w750 : x.w;
      E.push({ kind: x.type === 'new' ? 'new' : x.type + '-' + x.dir, t: x.t, no: x.no, ref: x, cid: x.cid, out: sell ? g : 0, in: sell ? 0 : g, cash: sell ? x.amount : -x.amount, amount: x.amount, w: x.w, extra: x.extra || 0 });
    }
    for (const c of db.inst || []) {
      if (c.void) continue;
      const w = c.items.reduce((a, it) => a + it.w, 0);
      E.push({ kind: 'inst', t: c.t, no: c.no, ref: c, cid: c.cid, out: w, in: 0, cash: 0, amount: c.amount0, w, extra: c.extra || 0 });
      for (const p of c.payments || []) {
        if (p.void) continue;
        E.push({ kind: 'pay', t: p.t, no: p.no, ref: p, contract: c, cid: c.cid, out: 0, in: 0, cash: p.amount, amount: p.amount, w: p.grams, extra: 0, grams: p.grams });
      }
    }
    E.sort((a, b) => new Date(a.t) - new Date(b.t));
    return E;
  }

  function aggregate(E) {
    const z = { ex: 0, out: 0, in: 0, cash: 0, nW: 0, nA: 0, nN: 0, iW: 0, iN: 0, payA: 0, payG: 0, uB: 0, uS: 0, uBA: 0, uSA: 0, mB: 0, mS: 0, mBA: 0, mSA: 0, n: E.length };
    for (const e of E) {
      z.ex += e.extra; z.out += e.out; z.in += e.in; z.cash += e.cash;
      switch (e.kind) {
        case 'new': z.nW += e.w; z.nA += e.amount; z.nN++; break;
        case 'inst': z.iW += e.w; z.iN++; break;
        case 'pay': z.payA += e.amount; z.payG += e.grams; break;
        case 'used-buy': z.uB += e.w; z.uBA += e.amount; break;
        case 'used-sell': z.uS += e.w; z.uSA += e.amount; break;
        case 'melt-buy': z.mB += e.out + e.in; z.mBA += e.amount; break;
        case 'melt-sell': z.mS += e.out + e.in; z.mSA += e.amount; break;
      }
    }
    return z;
  }

  const KIND = {
    new: 'فروش طلای نو', inst: 'فروش قسطی', pay: 'دریافت قسط',
    'used-buy': 'خرید دست دوم', 'used-sell': 'فروش دست دوم',
    'melt-buy': 'خرید آبشده', 'melt-sell': 'فروش آبشده'
  };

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
    toEn, num, fa, fy, f2, faD, fm, esc, words, MN, WD, jp, dS, tS, dL, dKey,
    normNid, normPhone, validNid, validMobile,
    rnd, effW, newAmount, newExtra, usedAmount, w750, meltEff, meltAmount, meltExtra,
    instGrams0, instPaid, instRemain, instRate, payoff, payGrams,
    events, aggregate, KIND, signText, codeFromHex
  };
});
