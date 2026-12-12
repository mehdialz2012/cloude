/* Web demo only: a browser stand-in for the Electron bridge (preload.js), so the same app runs in a page.
   Data stays in this browser (localStorage when the page may use it, otherwise until the page is closed).
   It starts with sample customers, sheets and prices. Printing, files and live APIs need the Windows app. */
(() => {
  'use strict';
  const C = window.Core;
  const KEY = 'zar-demo-9';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch {} }
  };
  const hex = a => [...a].map(b => b.toString(16).padStart(2, '0')).join('');
  let secret = store.get(KEY + '-secret');
  if (!secret) { secret = hex(crypto.getRandomValues(new Uint8Array(32))); store.set(KEY + '-secret', secret); }

  // The verification code: HMAC-SHA256 like the Windows app, with a simple fallback if Web Crypto is missing.
  async function mac(text) {
    try {
      const enc = new TextEncoder();
      const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      return hex(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(text))));
    } catch {
      const s = secret + '|' + text;
      let h = 0x811c9dc5, out = '';
      for (let r = 0; r < 4; r++) { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + r; h = Math.imul(h, 16777619) >>> 0; } out += h.toString(16).padStart(8, '0'); }
      return out;
    }
  }
  const sign = async d => C.codeFromHex(await mac(C.signText(d)));

  /* ---------- sample prices: today's board, and a gentle drift back in time ---------- */
  const BASE = { n: 11041000, u: 10650000, m: 10931000 };
  const pricesAgo = d => {
    const f = 1 - 0.0035 * d + 0.002 * Math.sin(d * 1.7) * (d > 0 ? 1 : 0);
    const r = v => Math.round(v * f / 1000) * 1000;
    return { n: r(BASE.n), u: r(BASE.u), m: r(BASE.m) };
  };
  const now = () => new Date().toISOString();
  const cur = { ...BASE };
  const live = () => Object.fromEntries(Object.keys(cur).map(k => [k, { v: cur[k], t: now(), ok: true }]));
  const subs = [];
  setInterval(() => {
    const f = 1 + (Math.random() - 0.5) * 0.002;
    for (const k of Object.keys(cur)) cur[k] = Math.round(cur[k] * f / 1000) * 1000;
    const v = live();
    for (const cb of subs) cb(v);
  }, 30000);

  /* ---------- sample data, built with the app's own formulas ---------- */
  const nid = b => { let s = 0; for (let i = 0; i < 9; i++) s += +b[i] * (10 - i); const r = s % 11; return b + (r < 2 ? r : 11 - r); };
  const PEOPLE = [
    ['مریم احمدی', '127894563', '09121458832'], ['رضا کریمی', '045632178', '09353217764'], ['زهرا موسوی', '159753468', '09147720915'],
    ['علی حسینی', '273648195', '09381196420'], ['فاطمه رضایی', '361528947', '09126604187'], ['حمید نوری', '498216735', '09179932051']
  ];
  async function seed() {
    const S = { profit: 7, tax: 2, melt: 1, usedBuy: 2, exch: 1, round: 1000 }, set = { profit: 7, tax: 2, round: 1000 };
    const coinOpen = { 'ربع سکه': { n: 6, cost: 27200000 }, 'نیم سکه': { n: 3, cost: 53800000 }, 'سکه تمام بهار آزادی': { n: 1, cost: 104500000 } };
    const db = { meta: { version: 1, seq: 0, created: now() }, settings: { open: 850, cash0: 120000000, coinOpen }, customers: [], tx: [], inst: [], conv: [], peers: [], ledger: [], closes: [], smsLog: [] };
    let n = 0;
    const id = () => Date.now().toString(36) + (++n).toString(36) + Math.random().toString(36).slice(2, 6);
    const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
    const at = (d, h, m) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, m, 0, 0); return t; };
    // Today's sheets are a little before now, so they never sit in the future.
    const ago = (min, k) => { const t = new Date(Date.now() - min * 60000), s = new Date(); s.setHours(0, 5 + k, 0, 0); return t < s ? s : t; };
    const dayOf = t => Math.round((new Date().setHours(12, 0, 0, 0) - new Date(t).setHours(12, 0, 0, 0)) / 864e5);
    const who = i => {
      const [name, b, phone] = PEOPLE[i], c = { nid: nid(b), phone, name };
      let x = db.customers.find(y => y.nid === c.nid);
      if (!x) { x = { id: id(), ...c, t: null }; db.customers.push(x); }
      return { x, c };
    };
    const stamp = async (rec, t, nidv, amount) => {
      rec.no = ++db.meta.seq;
      rec.t = t.toISOString();
      rec.code = await sign({ no: rec.no, t: rec.t, nid: nidv, amount });
    };
    const seen = (x, t) => { if (!x.t || x.t > t.toISOString()) x.t = t.toISOString(); };
    // How a customer paid: 'pos' / 'card' for the whole amount, or { pos: 30000000 } with the rest in cash.
    const pmv = (pm, amount) => (!pm ? undefined : typeof pm === 'string' ? { [pm]: Math.abs(amount) } : pm);
    const priced = (items, p) => items.map(([name, w, wage, bw]) => { const it = { name, w, wage, bw }; return { ...it, amount: C.newAmount(it, p, S) }; });

    // got0: on credit (نسیه), only this much received on the day; the rest comes in later receipts.
    async function sale(t, i, items, pm, got0) {
      const pr = pricesAgo(dayOf(t)), { x, c } = who(i), its = priced(items, pr.n), amount = sum(its, it => it.amount);
      const r = { id: id(), type: 'new', cid: x.id, cust: c, items: its, p: pr.n, vp: pr.m, w: sum(its, it => it.w), amount, pf: C.saleProfit(its, pr.n, pr.m, set, amount), set, pm: pmv(pm, got0 == null ? amount : got0) };
      if (got0 != null) { r.got0 = got0; r.rcv = []; }
      await stamp(r, t, c.nid, amount); seen(x, t); db.tx.push(r);
      return r;
    }
    function receive(t, r, amount, note, pm) { r.rcv.push({ id: id(), t: t.toISOString(), amount, note, pm: pmv(pm, amount) }); }
    // Coins sold in the coin tab: each keeps the average purchase price of its kind, for the profit.
    async function coinSell(t, i, coins, pm) {
      const { x, c } = who(i), book = C.coinBook(db, coinOpen);
      const cs = coins.map(([name, k, price]) => ({ name, n: k, price, amount: k * price, cost: book[name] && book[name].avg != null ? Math.round(book[name].avg) : null }));
      const amount = sum(cs, k => k.amount);
      const r = { id: id(), type: 'coin', dir: 'sell', cid: x.id, cust: c, coins: cs, w: 0, amount, pm: pmv(pm, amount), pf: C.coinProfit(cs) };
      await stamp(r, t, c.nid, amount); seen(x, t); db.tx.push(r);
    }
    async function coinBuy(t, i, coins, pm, paid0) {
      const { x, c } = who(i), cs = coins.map(([name, k, price]) => ({ name, n: k, price, amount: k * price })), amount = sum(cs, k => k.amount);
      const r = { id: id(), type: 'coin', dir: 'buy', cid: x.id, cust: c, coins: cs, w: 0, amount, pm: pmv(pm, paid0 == null ? amount : paid0) };
      if (paid0 != null) { r.paid0 = paid0; r.pays = []; }
      await stamp(r, t, c.nid, amount); seen(x, t); db.tx.push(r);
      return r;
    }
    async function used(t, i, dir, desc, w, paid0, pm, keep) {
      const pr = pricesAgo(dayOf(t)), { x, c } = who(i), buy = dir === 'buy';
      const p = buy ? Math.round(pr.n * (1 - S.usedBuy / 100)) : pr.u, amount = buy ? C.usedAmount(w, p, S) : C.usedSellAmount(w, p, S);
      const pf = buy ? C.tradeProfit(w, 0, -amount, pr.m) : C.usedSellProfit(w, p, pr.m, S, amount);
      const r = { id: id(), type: 'used', dir, cid: x.id, cust: c, desc, w, p, vp: pr.m, amount, pf, pm: pmv(pm, paid0 == null ? amount : paid0) };
      if (!buy) r.set = { profit: S.profit, tax: S.tax };
      if (paid0 != null) { r.paid0 = paid0; r.pays = []; }
      if (keep && !buy) r.keep = true;
      await stamp(r, t, c.nid, amount); seen(x, t); db.tx.push(r);
      return r;
    }
    function payLater(t, r, amount, note, pm) { r.pays.push({ id: id(), t: t.toISOString(), amount, note, pm: pmv(pm, amount) }); }
    async function exch(t, i, items, olds) {
      const pr = pricesAgo(dayOf(t)), { x, c } = who(i), its = priced(items, pr.n), pe = Math.round(pr.n * (1 - S.exch / 100));
      const O = olds.map(([name, w]) => ({ name, w, amount: C.usedAmount(w, pe, S) }));
      const aOut = sum(its, it => it.amount), aIn = sum(O, o => o.amount), wIn = sum(O, o => o.w);
      const r = { id: id(), type: 'exch', cid: x.id, cust: c, items: its, olds: O, p: pr.n, pe, xpct: S.exch, set, w: sum(its, it => it.w), wIn, amountOut: aOut, amountIn: aIn, amount: aOut - aIn, vp: pr.m, pf: C.exchProfit(its, pr.n, pr.m, set, aOut, wIn, aIn) };
      await stamp(r, t, c.nid, r.amount); seen(x, t); db.tx.push(r);
    }
    function peer(name, kind, phone, note, t) {
      const p = { id: id(), name, kind, phone, note, t: t.toISOString() };
      db.peers.push(p);
      return p;
    }
    function ledger(t, p, type, v, note, pm, o = {}) {
      const e = o.by ? C.viaEntries(type, v).a : C.ledgerEntry(type, v);
      const r = { id: id(), pid: p.id, t: t.toISOString(), type, v, ...e, note: note || '' };
      if (!o.by && e.cash) r.pm = pmv(pm, e.cash);
      if (o.dof) r.dof = o.dof.id;
      if (C.MELT_TR.includes(type) || type === 'giveUsed') { r.vp = pricesAgo(dayOf(t)).m; r.pf = C.peerProfit(type, v, r.vp); }
      db.ledger.push(r);
      // Another colleague paid (or received) for the shop: the same amount in that colleague's account.
      if (o.by) {
        const x = C.viaEntries(type, v), b = { id: id(), pid: o.by.id, t: r.t, type: x.type, v: { ...v, of: type, g: x.b.g, m: x.b.m }, ...x.b, note: r.note, for: p.id, link: r.id };
        r.by = o.by.id; r.link = b.id;
        db.ledger.push(b);
      }
      return r;
    }
    // Gold account: money in, melted gold bought from a colleague at the day's asked مظنه, kept for the customer.
    // The customer pays the colleague's gram price plus the shop's melted-gold margin (1%).
    async function goldDep(t, i, amount, mz, pr0, later, pm, nd) {
      const { x, c } = who(i), vp = pricesAgo(dayOf(t)).m, p = C.mzGram(mz), pc = p * (1 + S.melt / 100), g = C.goldGrams(amount, pc), d = C.goldDep(amount, g, p, !!pr0, vp);
      const r = { id: id(), type: 'gold', dir: 'dep', cid: x.id, cust: c, w: g, amount, p, mz, pct: S.melt, pc, src: pr0 ? pr0.id : '', cost: d.cost, vp, pf: d.pf, pm: pmv(pm, amount) };
      await stamp(r, t, c.nid, amount); seen(x, t);
      if (pr0) {
        const type = later ? 'meltDebt' : 'meltCash', v = { w: g, price: p, mz, ...(nd ? { nd: true } : {}) }, e = C.ledgerEntry(type, v);
        if (nd) r.nd = true;
        const le = { id: id(), pid: pr0.id, t: r.t, type, v, ...e, note: 'حساب طلایی ' + c.name + '، رسید شماره ' + C.fy(r.no), gid: r.id };
        if (!later) le.pm = pmv('card', e.cash);
        db.ledger.push(le); r.lid = le.id; r.later = later;
      }
      db.tx.push(r);
    }
    async function goldOut(t, i, w, note) {
      const { x, c } = who(i), r = { id: id(), type: 'gold', dir: 'out', cid: x.id, cust: c, w, note };
      await stamp(r, t, c.nid, 0); seen(x, t); db.tx.push(r);
    }
    async function melt(t, i, dir, w, ayar, pm, keep) {
      const pr = pricesAgo(dayOf(t)), { x, c } = who(i), buy = dir === 'buy', g = C.w750(w, ayar);
      const amount = C.meltAmount(w, ayar, S.melt, dir, pr.m, S);
      const r = { id: id(), type: 'melt', dir, cid: x.id, cust: c, desc: 'طلای آبشده', w, ayar, pct: S.melt, w750: g, p: pr.m, vp: pr.m, amount, pf: C.tradeProfit(buy ? g : 0, buy ? 0 : g, buy ? -amount : amount, pr.m), pm: pmv(pm, amount) };
      if (keep && !buy) r.keep = true;
      await stamp(r, t, c.nid, amount); seen(x, t); db.tx.push(r);
      return r;
    }
    // Gold bought from a customer and passed on: to a کیفی (grams owed at 745) or to a dealer who pays the customer.
    async function passOn(t, i, type, desc, w, fate, pr0) {
      const pr = pricesAgo(dayOf(t)), { x, c } = who(i), melt = type === 'melt', ayar = melt ? 750 : S.peerAyar || 745;
      const base = melt ? pr.m : pr.n, g3 = Math.round(C.w750(w, melt ? 750 : 750) * 1000) / 1000;
      let r, e;
      if (fate === 'peer') {
        const fp = C.fatePeer(w, ayar, base, S.melt, S);
        r = { id: id(), type, dir: 'buy', cid: x.id, cust: c, desc, w, ...(melt ? { ayar: 750, pct: S.melt, w750: w, p: pr.m } : { p: Math.round(fp.A / w) }), vp: pr.m, amount: fp.A, pf: fp.pf, fate, fp: pr0.id, by: pr0.id, V: fp.V, fpct: S.melt, fbp: base, ...(melt ? {} : { fay: ayar }) };
        await stamp(r, t, c.nid, r.amount);
        const v = { w: melt ? g3 : w, m: fp.m, V: fp.V, paid: fp.A };
        e = { id: id(), pid: pr0.id, t: r.t, type: 'takeFrom', v, ...C.ledgerEntry('takeFrom', v) };
      } else {
        const p = melt ? pr.m : Math.round(pr.n * (1 - S.usedBuy / 100)), amount = melt ? C.meltAmount(w, 750, S.melt, 'buy', pr.m, S) : C.usedAmount(w, p, S), gw = melt ? C.w750(w, 750) : w;
        r = { id: id(), type, dir: 'buy', cid: x.id, cust: c, desc, w, ...(melt ? { ayar: 750, pct: S.melt, w750: w } : {}), p, vp: pr.m, amount, pf: C.tradeProfit(gw, 0, -amount, pr.m), pm: pmv('cash', amount), fate, fp: pr0.id };
        await stamp(r, t, c.nid, r.amount);
        const tt = melt ? 'giveGold' : 'giveUsed', v = melt ? { w: g3 } : { w, ayar, bp: pr.n, asGold: true };
        e = { id: id(), pid: pr0.id, t: r.t, type: tt, v, ...C.ledgerEntry(tt, v) };
        if (!melt) { e.vp = pr.m; e.pf = C.peerProfit(tt, v, pr.m); }
      }
      Object.assign(e, { note: (melt ? 'رسید خرید طلای آبشده' : 'رسید خرید طلای دست دوم') + ' شماره ' + C.fy(r.no) + '، ' + c.name, gid: r.id });
      r.lid = e.id; seen(x, t); db.tx.push(r); db.ledger.push(e);
      return r;
    }
    // Melted gold sold to a customer from a colleague's stock, at the colleague's price plus the margin.
    async function meltFrom(t, i, w, mz, pr0, later, keep, nd) {
      const pr = pricesAgo(dayOf(t)), { x, c } = who(i), pc = C.mzGram(mz), amount = C.meltAmount(w, 750, S.melt, 'sell', pc, S), cost = Math.round(w * pc);
      const r = { id: id(), type: 'melt', dir: 'sell', cid: x.id, cust: c, desc: 'طلای آبشده', w, ayar: 750, pct: S.melt, w750: w, p: pc, vp: pr.m, amount, pf: C.tradeProfit(0, 0, amount - cost, pr.m), pm: pmv('card', amount), src: pr0.id, pc, cost, mz, later, ...(keep ? { keep: true } : {}), ...(keep && nd ? { nd: true } : {}) };
      await stamp(r, t, c.nid, amount);
      const tt = later ? 'meltDebt' : 'meltCash', v = { w, price: pc, mz, ...(r.nd ? { nd: true } : {}) }, e = { id: id(), pid: pr0.id, t: r.t, type: tt, v, ...C.ledgerEntry(tt, v), note: 'فاکتور فروش طلای آبشده شماره ' + C.fy(r.no) + '، ' + c.name, gid: r.id };
      if (!later) e.pm = pmv('card', e.cash);
      r.lid = e.id; seen(x, t); db.tx.push(r); db.ledger.push(e);
      return r;
    }
    async function contract(t, i, items, down, note, o = {}) {
      const pr = pricesAgo(dayOf(t)), { x, c } = who(i), its = priced(items, pr.n), w = sum(its, it => it.w);
      const ct = { id: id(), cid: x.id, cust: c, items: its, p0: pr.n, grams0: w, f: C.instGrams0(its, S) / w, amount0: sum(its, it => it.amount), payments: [], note, set, every: o.every == null ? 1 : o.every };
      if (o.next) ct.next = o.next.toISOString();
      await stamp(ct, t, c.nid, ct.amount0); seen(x, t);
      ct.items = ct.items.map(it => ({ ...it, p: pr.n, t: ct.t }));
      const g = C.payGrams(ct, down, pr.n, S);
      ct.payments.push({ id: id(), no: ct.no, t: ct.t, code: ct.code, amount: down, p: pr.n, vp: pr.m, grams: g, before: ct.grams0, rem: Math.max(0, ct.grams0 - g), down: true, pf: C.payProfit(ct, g, down, pr.n, pr.m), pm: pmv(o.pm, down) });
      db.inst.push(ct);
      return ct;
    }
    async function pay(t, ct, amt, pm) {
      const pr = pricesAgo(dayOf(t));
      if (amt === 'all') amt = C.payoff(ct, pr.n, S);
      const g = C.payGrams(ct, amt, pr.n, S);
      const p = { id: id(), amount: amt, p: pr.n, vp: pr.m, grams: g, before: C.instRemain(ct), pf: C.payProfit(ct, g, amt, pr.n, pr.m), pm: pmv(pm, amt) };
      await stamp(p, t, ct.cust.nid, amt);
      ct.payments.push(p);
      p.rem = C.instRemain(ct);
      if (!p.rem) ct.closed = p.t;
    }
    async function deliver(t, ct) {
      const d = { id: id(), amount: sum(ct.payments.filter(p => !p.void), p => p.amount) };
      await stamp(d, t, ct.cust.nid, d.amount);
      ct.dlv = [d];
    }
    // Profit turned into melted gold: bought from a colleague (recorded in their account too) or paid from the drawer.
    function convert(t, grams, note, o = {}) {
      const mz = o.mz || 0, p = mz ? C.mzGram(mz) : pricesAgo(dayOf(t)).m;
      const v = { id: id(), t: t.toISOString(), amount: Math.round(grams * p), grams, p, stock: !o.peer, note };
      if (mz) v.mz = mz;
      if (o.peer) {
        const type = o.later ? 'meltDebt' : 'meltCash', lv = { w: grams, price: p, ...(mz ? { mz } : {}) }, e = C.ledgerEntry(type, lv);
        const le = { id: id(), pid: o.peer.id, t: v.t, type, v: lv, ...e, note: 'تبدیل سود به آبشده' + (note ? '، ' + note : ''), conv: v.id };
        if (!o.later) le.pm = pmv(o.pm || 'card', e.cash);
        db.ledger.push(le);
        Object.assign(v, { src: o.peer.id, later: !!o.later, lid: le.id });
      } else if (o.pm) v.pm = pmv(o.pm, v.amount);
      db.conv.push(v);
    }

    await sale(at(19, 10, 40), 0, [['انگشتر', 3.12, 18, 10]]);
    await used(at(17, 12, 15), 1, 'buy', 'النگوی شکسته', 7.85);
    // This one's first installment was due two days ago and is not paid: it shows as late.
    const c1 = await contract(at(15, 11, 5), 2, [['نیم‌ست', 12.4, 14, 8]], 60000000, 'اقساط ماهانه', { next: at(2, 12, 0), pm: 'card' });
    await sale(at(14, 17, 30), 3, [['زنجیر', 6.3, 9, 5], ['پلاک', 1.45, 20, 12]], 'pos');
    await coinBuy(at(13, 11, 0), 5, [['ربع سکه', 2, 27600000]]);
    const c2 = await contract(at(13, 16, 20), 0, [['حلقه', 2.9, 12, 7]], 10000000, '');
    await melt(at(12, 13, 20), 4, 'buy', 25.6, 740, 'card');
    const c3 = await contract(at(11, 10, 10), 5, [['گوشواره', 4.2, 16, 9]], 15000000, 'دو قسط');
    await sale(at(10, 16, 45), 1, [['دستبند', 5.18, 15, 9]], { pos: 30000000 });
    const c4 = await contract(at(10, 12, 30), 1, [['گردنبند', 7.6, 13, 7]], 40000000, '', { pm: 'pos' });
    await pay(at(8, 11, 30), c3, 20000000);
    await used(at(7, 18, 10), 0, 'sell', 'انگشتر دست دوم', 2.35);
    await pay(at(6, 10, 25), c1, 40000000, 'card');
    await sale(at(6, 12, 40), 3, [['آویز', 1.8, 15, 8]]);
    await coinSell(at(6, 12, 45), 3, [['ربع سکه', 2, 28500000]]);
    const k1 = await coinBuy(at(5, 11, 20), 4, [['نیم سکه', 1, 54500000], ['ربع سکه', 1, 27900000]], 'card', 50000000);
    await pay(at(5, 15, 40), c3, 'all', 'pos');
    // Melted gold bought and left in the shop: it goes into her gold account; 2 g handed over two days later (below).
    await melt(at(4, 10, 40), 2, 'sell', 3, 750, 'card', true);
    await deliver(at(4, 12, 50), c3);
    await exch(at(4, 16, 30), 1, [['النگو', 9.6, 12, 7]], [['النگوی کهنه', 8.2], ['انگشتر کهنه', 1.9]]);
    await sale(at(3, 14, 0), 4, [['گردنبند', 8.75, 13, 7]], 'card');
    await coinSell(at(3, 14, 3), 4, [['نیم سکه', 1, 56000000]], 'card');
    payLater(at(3, 14, 5), k1, 32400000, 'از مبلغ فاکتور', '');
    await pay(at(3, 17, 15), c2, 'all');
    const u1 = await used(at(3, 17, 50), 4, 'buy', 'سرویس کهنه', 14.3, 80000000);
    await melt(at(2, 11, 15), 3, 'sell', 12, 750, 'card');
    await goldOut(at(2, 16, 20), 2, 2, 'بخشی از آبشده‌ی خریده');
    payLater(at(1, 10, 15), u1, 50000000, '', 'card');
    // Bought and still kept in the shop.
    await used(at(1, 11, 30), 5, 'sell', 'دستبند دست دوم', 4.6, null, 'pos', true);
    await sale(at(1, 17, 5), 2, [['انگشتر نگین‌دار', 3.42, 18, 10]]);
    // On credit: part paid on the day, a receipt later, the rest still owed.
    const cr1 = await sale(at(6, 13, 20), 1, [['دستبند', 6.1, 16, 9]], 'card', 40000000);
    receive(at(2, 12, 40), cr1, 15000000, '', 'cash');
    await coinSell(at(1, 17, 8), 2, [['ربع سکه', 1, 28800000]]);
    await sale(ago(150, 0), 5, [['النگو', 2, 12, 6]]);
    await used(ago(95, 1), 3, 'buy', 'گوشواره‌ی شکسته', 3.1);
    await used(ago(60, 2), 5, 'buy', 'زنجیر پاره', 4.05, 20000000);
    await exch(ago(45, 3), 0, [['انگشتر', 2.6, 18, 10]], [['حلقه کهنه', 2.1]]);
    await pay(ago(30, 4), c4, 25000000, 'pos');
    await sale(ago(20, 5), 0, [['پلاک', 1.2, 20, 12]], 'card');
    // A customer with her own percentage, and two colleagues with their accounts.
    db.customers.find(x => x.nid === nid(PEOPLE[3][1])).pct = { profit: 5 };
    const b1 = peer('بنکداری طلوع', 'بنکدار', '02155667788', 'بازار بزرگ، سرای طلا', at(20, 9, 0));
    const b2 = peer('طلافروشی امید', 'همکار', '09121119988', '', at(18, 9, 0));
    ledger(at(18, 10, 0), b1, 'open', { g: -20, m: 0 }, 'مانده از قبل');
    ledger(at(12, 11, 0), b1, 'getGoods', { w: 64.5, wage: 3, wm: 4500000 }, 'فاکتور ۲۱۴');
    ledger(at(9, 12, 10), b1, 'giveGold', { w: 4 }, 'آبشده');
    ledger(at(5, 13, 0), b1, 'payForGold', { w: 30, price: pricesAgo(5).m }, '', 'card');
    ledger(at(5, 13, 5), b1, 'giveMoney', { amt: 4500000 }, 'اجرت فاکتور ۲۱۴');
    ledger(at(8, 16, 0), b2, 'giveGoods', { w: 6.2, wage: 0, wm: 0 }, 'امانی');
    ledger(at(2, 17, 30), b2, 'getForGold', { w: 2.7, price: pricesAgo(2).m }, 'تسویه‌ی بخشی از جنس امانی');
    // A کیفی brings goods; the gold paid in two parts and the rial wage in money.
    const b3 = peer('کیفی صادقی', 'کیفی', '09173334455', 'هر دو هفته یک بار', at(9, 9, 0));
    ledger(at(6, 15, 0), b3, 'getGoods', { w: 18.4, wage: 4, wm: 1800000 }, 'گوشواره و پلاک');
    ledger(at(6, 15, 10), b3, 'giveGold', { w: 9.5 }, 'آبشده');
    ledger(at(6, 15, 12), b3, 'giveGold', { w: 9.636 }, 'بقیه‌ی طلا');
    ledger(at(4, 11, 0), b3, 'giveMoney', { amt: 1800000 }, 'اجرت', 'card');
    // Melted gold bought from the colleague and left with him, 4 g handed over so far; some sold to the کیفی, kept here.
    const pm2 = pricesAgo(3).m, m2 = ledger(at(3, 12, 0), b2, 'meltDebt', { w: 10, price: pm2, mz: C.gramMz(pm2), nd: true }, '');
    ledger(at(1, 12, 30), b2, 'getGold', { w: 4 }, 'تحویل آبشده‌ی خرید ' + C.dS(m2.t), '', { dof: m2 });
    const pm3 = Math.round(pricesAgo(1).m * 1.008);
    ledger(at(1, 16, 0), b3, 'meltSellDebt', { w: 2.5, price: pm3, mz: C.gramMz(pm3), nd: true }, 'تحویل در مراجعه‌ی بعد');
    // Used gold given to the کیفی: counted at 745, at the board price of new gold, owed as money.
    ledger(at(2, 15, 0), b3, 'giveUsed', { w: 6.4, ayar: 745, bp: pricesAgo(2).n }, 'النگوی شکسته');
    // Gold bought from customers and passed straight on: used gold to the کیفی and to the dealer, melted gold to the dealer;
    // and melted gold sold from the dealer's stock, left in the buyer's gold account and with the dealer.
    await passOn(ago(3, 7), 2, 'used', 'زنجیر پاره', 7.8, 'kifi', b3);
    await passOn(ago(2, 8), 4, 'used', 'النگو', 12.4, 'peer', b2);
    await passOn(ago(1, 9), 3, 'melt', 'طلای آبشده', 4.2, 'peer', b2);
    await meltFrom(ago(0, 10), 5, 1.5, C.gramMz(pricesAgo(0).m * 1.003), b2, true, true, true);
    // Profit turned into melted gold twice: bought from the wholesaler on account, and once paid from the drawer.
    convert(at(7, 11, 0), 3, '', { peer: b1, later: true, mz: C.gramMz(pricesAgo(7).m) });
    convert(at(3, 18, 30), 1, 'از بازار', { pm: 'cash' });
    // Three gold account deposits today and one handover.
    const mzg = C.gramMz(pricesAgo(0).m * 1.004);
    await goldDep(ago(16, 6), 1, 20000000, mzg, b1, true, 'card');
    await goldDep(ago(12, 7), 4, 8000000, mzg, b2, false);
    await goldDep(ago(8, 8), 1, 5000000, mzg, b1, true, 'pos', true);
    await goldOut(ago(4, 9), 4, 0.3, 'آبشده');
    db.settings.goldLast = { d: C.dKey(new Date()), p: C.mzGram(mzg), mz: mzg, pid: b1.id };
    // The coin form remembers the last sale price of each kind of coin.
    db.settings.coinLast = {};
    for (const x of db.tx) if (x.type === 'coin' && x.dir === 'sell') for (const k of x.coins) db.settings.coinLast[k.name] = k.price;
    // Yesterday's cash count, 50,000 short, like the drawer in the reports tab would record it.
    const cashOf = e => (e.cash ? C.pmOf(e.pm, e.cash).cash : 0), y0 = at(1, 0, 0), y1 = at(0, 0, 0), E = C.events(db);
    const open = 120000000 + sum(E.filter(e => new Date(e.t) < y0), cashOf), T = E.filter(e => new Date(e.t) >= y0 && new Date(e.t) < y1).map(cashOf);
    const exp = Math.round(open + sum(T, v => v));
    // Last week's stock count: 0.12 g short, written down without correcting the stock.
    const k0 = at(7, 20, 0), kc = Math.round((850 + sum(E.filter(e => new Date(e.t) < k0), e => e.in - e.out)) * 1000) / 1000;
    db.counts = [{ id: id(), t: k0.toISOString(), w: Math.round((kc - 0.12) * 1000) / 1000, calc: kc, adj: false, note: 'شمارش هفتگی' }];
    db.closes.push({ id: id(), day: C.dKey(y0), t: at(1, 20, 30).toISOString(), open: Math.round(open), expected: exp, counted: exp - 50000, diff: -50000, note: 'شمارش آخر شب' });
    return db;
  }
  const isDb = d => d && d.meta && Array.isArray(d.tx) && Array.isArray(d.customers) && Array.isArray(d.inst);

  const NOPRINT = 'این نسخه‌ی نمایشی در مرورگر است و چاپ نمی‌کند؛ برنامه‌ی ویندوز همین برگه را روی کاغذ A5 چاپ می‌کند.';
  const NOFILE = 'در نسخه‌ی نمایشی مرورگر فایل ذخیره یا باز نمی‌شود؛ در برنامه‌ی ویندوز کار می‌کند.';
  const no = err => async () => ({ ok: false, err });
  // A short note at the foot of the page, for buttons that only work in the Windows app.
  let noteT = 0;
  const note = text => {
    let el = document.querySelector('.demonote');
    if (!el) { el = document.createElement('div'); el.className = 'demonote'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = text; el.hidden = false;
    clearTimeout(noteT); noteT = setTimeout(() => { el.hidden = true; }, 5000);
  };
  // The manager PIN: kept as a salted SHA-256 hash in this browser, never in the data.
  const PINK = KEY + '-pin';
  const pinHash = async (pin, salt) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '|' + pin))));
  const pinRec = () => { try { return JSON.parse(store.get(PINK)); } catch { return null; } };
  const pinOk = async pin => { const r = pinRec(); return !r || (await pinHash(pin, r.salt)) === r.hash; };
  window.api = {
    async load() {
      let db = null;
      try { db = JSON.parse(store.get(KEY)); } catch {}
      if (!isDb(db)) { db = await seed(); store.set(KEY, JSON.stringify(db)); }
      return { db, dir: 'همین مرورگر (نسخه‌ی نمایشی)', version: '1.8.1', warn: '', live: live(), hasPin: !!pinRec(), b2: null };
    },
    async save(db) { store.set(KEY, JSON.stringify(db)); return { ok: true }; },
    sign,
    print: no(NOPRINT), pdf: no(NOFILE), backup: no(NOFILE), restore: no(NOFILE), csv: no(NOFILE),
    printers: async () => [],
    openData() {},
    pricesRestart: async () => {},
    pricesTest: no('نسخه‌ی نمایشی به اینترنت وصل نمی‌شود؛ در برنامه‌ی ویندوز همین دکمه API را آزمایش می‌کند.'),
    onPrices(cb) { subs.push(cb); },
    async pinCheck(pin) { return (await pinOk(pin)) ? { ok: true } : { ok: false, err: 'رمز درست نیست.' }; },
    async pinSet(o) {
      if (pinRec() && !(await pinOk(o.old || ''))) return { ok: false, err: 'رمز فعلی درست نیست.' };
      if (!o.pin) store.del(PINK);
      else { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); store.set(PINK, JSON.stringify({ salt, hash: await pinHash(o.pin, salt) })); }
      return { ok: true, has: !!o.pin };
    },
    async backup2Pick() { note('در نسخه‌ی نمایشی پوشه انتخاب نمی‌شود؛ در برنامه‌ی ویندوز پوشه‌ی Google Drive یا فلش را انتخاب می‌کنید.'); return { ok: false, canceled: true }; },
    backup2Run: async () => ({ ok: false, t: now(), err: NOFILE }),
    sms: no('نسخه‌ی نمایشی پیامک نمی‌فرستد؛ در برنامه‌ی ویندوز با پنل پیامک شما فرستاده می‌شود.'),
    scaleAsk: async () => {},
    onScalePort() {}
  };

  /* ---------- a small note on the page, with a reset ---------- */
  const st = document.createElement('style');
  st.textContent = `.demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 12px;background:#f3dfa6;color:#3a2a12;padding:4px 12px;font-size:13.5px;line-height:1.5;text-align:center}
.demo button{flex:none;min-height:32px;padding:2px 12px;border-radius:8px;border:1px solid #b8892d;background:#fff8e6;color:#3a2a12;font:inherit;font-weight:700;cursor:pointer}
.demo button:focus-visible{outline:3px solid #b8892d;outline-offset:2px}
.demonote{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:60;max-width:min(560px,90vw);background:#3a2a12;color:#fff8e6;padding:10px 16px;border-radius:10px;font-size:14px;line-height:1.6;box-shadow:0 6px 20px rgba(0,0,0,.25)}
@media(max-width:900px){.sale{grid-template-columns:minmax(0,1fr)}.sticky{position:static}.board{grid-template-columns:repeat(2,minmax(0,1fr))}.three{grid-template-columns:minmax(0,1fr)}.three label:last-child{grid-column:auto}}
@media(max-width:600px){.kpis,.kpis.k3{grid-template-columns:minmax(0,1fr)}}`;
  document.head.appendChild(st);
  const bar = document.createElement('div');
  bar.className = 'demo';
  bar.setAttribute('role', 'note');
  bar.innerHTML = '<span>نسخه‌ی نمایشی: مشتری‌ها، برگه‌ها و قیمت‌ها نمونه‌اند و فقط در همین مرورگر می‌مانند. چاپ، پیامک، ترازو و پشتیبان فقط در برنامه‌ی ویندوز.</span><button type="button">شروع دوباره</button>';
  const btn = bar.querySelector('button');
  btn.onclick = () => {
    if (btn.dataset.sure) { store.del(KEY); store.del(PINK); location.reload(); return; }
    btn.dataset.sure = '1';
    btn.textContent = 'همه پاک شود؟ دوباره بزنید';
    setTimeout(() => { delete btn.dataset.sure; btn.textContent = 'شروع دوباره'; }, 4000);
  };
  document.body.prepend(bar);
})();
