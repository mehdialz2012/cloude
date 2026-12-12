/* The app window: sale forms, customers, installments, reports and settings.
   The data file lives in the main process; this window keeps a copy in `db` and saves it after every change. */
(() => {
  'use strict';
  const C = window.Core, api = window.api;
  const $ = id => document.getElementById(id);
  const { esc, fa, fy, faD, num, dS, tS } = C;
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const normFa = s => String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim();

  /* ---------------- settings ---------------- */
  const FOOT = 'در صورت به امانت گذاشتن طلا در این مغازه، مسئولیت بلایای طبیعی و سرقت بر عهده خریدار می‌باشد.';
  const apiDef = () => ({ url: '', headers: '', path: '', unit: 'toman', kind: 'gram', mul: 1 });
  const SMS_SHEET = '{shop}\n{title} شماره {no}\n{name} عزیز، مبلغ {amount} تومان\n{date}\nکد اعتبار: {code}';
  const SMS_DUE = '{name} عزیز، قسط قرارداد شماره {no} از تاریخ {due} سررسید شده است. مانده‌ی بدهی {rem} گرم طلاست.\n{shop}';
  const DEF = {
    shop: 'طلا و جواهر فرانسه', addr: 'نی‌ریز، فلکه اصلی شهر، پاساژ طلای گلدسنتر', tel: '', foot: FOOT,
    profit: 7, tax: 2, melt: 1, usedBuy: 2, exch: 1, peerAyar: 745, round: 1000, open: 0, cash0: 0, pmDef: 'cash', lockMin: 15,
    man: { n: 0, u: 0, m: 0 }, manT: {}, manMz: 0,
    api: { every: 60, n: apiDef(), u: apiDef(), m: apiDef() },
    print: { silent: false, copies: 2, device: '', auto: false },
    coinLast: {}, coinOpen: {}, goldLast: {}, convLast: {}, backup2: '',
    scale: { on: false, baud: 9600, cmd: '', port: '', vid: 0, pid: 0 },
    sms: { provider: '', key: '', line: '', url: '', auto: false, tplSheet: SMS_SHEET, tplDue: SMS_DUE }
  };
  function merge(d, s) {
    if (d && typeof d === 'object' && !Array.isArray(d)) {
      const src = s && typeof s === 'object' && !Array.isArray(s) ? s : {}, o = {};
      for (const k of new Set([...Object.keys(d), ...Object.keys(src)])) o[k] = k in d ? merge(d[k], src[k]) : src[k];
      return o;
    }
    return s === undefined || s === null ? d : s;
  }

  let db = null, S = null, live = {}, lock = null, lockT = 0, view = 'sale';
  const forms = [];
  const nowIso = () => new Date().toISOString();

  /* ---------------- toast and dialogs ---------------- */
  let tt;
  // A short message at the bottom; with acts ([label, fn] pairs) it carries buttons and stays longer.
  function toast(m, acts) {
    const el = $('toast');
    el.textContent = m;
    el.classList.toggle('act', !!(acts && acts.length));
    for (const [l, fn] of acts || []) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ghost sm'; b.textContent = l;
      b.onclick = () => { el.classList.remove('on'); fn(); };
      el.append(b);
    }
    el.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => el.classList.remove('on'), acts && acts.length ? 9000 : 3400);
  }

  // A small modal form. Resolves to the values of its named fields on OK, or null.
  function ask({ title, body = '', ok = 'تأیید', cancel = 'انصراف', danger = false }) {
    const d = $('dlg');
    $('dlgT').textContent = title;
    $('dlgB').innerHTML = body;
    $('dlgOk').textContent = ok;
    $('dlgOk').className = danger ? 'pri danger' : 'pri';
    $('dlgNo').textContent = cancel;
    $('dlgNo').hidden = !cancel;
    d.returnValue = '';
    d.showModal();
    const first = $('dlgB').querySelector('input,select,textarea');
    (first || $('dlgOk')).focus();
    if (first && first.select) first.select();
    return new Promise(res => {
      d.addEventListener('close', () => {
        if (d.returnValue !== 'ok') return res(null);
        const o = {};
        for (const el of $('dlgB').querySelectorAll('[name]')) o[el.name] = el.type === 'checkbox' ? el.checked : el.value;
        res(o);
      }, { once: true });
    });
  }
  const tell = (title, html) => ask({ title, body: html, ok: 'باشه', cancel: '' });
  // ask() with fields that work together: wire(body) runs once the dialog is open (to link fields, show hints).
  function askLive(opts, wire) {
    const r = ask(opts);
    wire($('dlgB'));
    return r;
  }

  /* ---------------- مظنه: the melted price by the mesghal ---------------- */
  // A مظنه field and a gram-price field side by side; typing in one fills the other.
  const mzHtml = (mzName, pName, mzLbl = 'مظنه (تومان)', pLbl = 'یا قیمت هر گرم ۷۵۰ (تومان)', byId) => {
    const at = n => (byId ? `id="${n}"` : `name="${n}"`);
    return `<div class="two"><label>${mzLbl}<input ${at(mzName)} inputmode="numeric" dir="ltr" autocomplete="off"></label><label>${pLbl}<input ${at(pName)} inputmode="numeric" dir="ltr" autocomplete="off"></label></div>`;
  };
  // get() is the gram price (from the مظنه when that was typed) and the مظنه if it was typed.
  function mzLink(mzEl, pEl, onChange = () => {}) {
    let src = 'p';
    mzEl.addEventListener('input', () => { src = 'mz'; const mz = num(mzEl.value); pEl.value = mz > 0 ? Math.round(C.mzGram(mz)) : ''; onChange(); });
    pEl.addEventListener('input', () => { src = 'p'; const p = num(pEl.value); mzEl.value = p > 0 ? C.gramMz(p) : ''; onChange(); });
    return {
      get() {
        const mz = Math.round(num(mzEl.value)), p = Math.round(num(pEl.value));
        return src === 'mz' && mz > 0 ? { p: C.mzGram(mz), mz } : { p: p > 0 ? p : 0, mz: 0 };
      },
      set(p, mz) {
        src = mz > 0 ? 'mz' : 'p';
        pEl.value = p > 0 ? Math.round(p) : mz > 0 ? Math.round(C.mzGram(mz)) : '';
        mzEl.value = mz > 0 ? mz : p > 0 ? C.gramMz(p) : '';
      }
    };
  }
  // The مظنه of a record's price for the screen: as typed, else worked out.
  const mzOf = (p, mz) => (mz > 0 ? mz : C.gramMz(p));

  /* ---------------- manager PIN ---------------- */
  // With a PIN set, voiding, prices, percentages, reports and settings ask for it once, then stay
  // open for a few minutes. Without a PIN nothing is locked.
  let hasPin = false, mgrUntil = 0;
  const lockMs = () => Math.max(1, +S.lockMin || 15) * 60e3;
  const mgrOpen = () => !hasPin || Date.now() < mgrUntil;
  async function guard() {
    if (mgrOpen()) { if (hasPin) mgrUntil = Date.now() + lockMs(); return true; }
    const r = await ask({
      title: 'رمز مدیر',
      body: `<label>رمز مدیر<input name="pin" type="password" inputmode="numeric" dir="ltr" autocomplete="off"></label><p class="muted">این کار رمز مدیر می‌خواهد. پس از آن تا ${fa(+S.lockMin || 15)} دقیقه دوباره پرسیده نمی‌شود.</p>`,
      ok: 'باز کن'
    });
    if (!r) return false;
    const v = await api.pinCheck(C.toEn(r.pin || '').trim());
    if (!v || !v.ok) { await tell('باز نشد', `<p>${esc((v && v.err) || 'رمز درست نیست.')}</p>`); return false; }
    mgrUntil = Date.now() + lockMs();
    syncMgr();
    return true;
  }
  // Fields only the manager changes are read-only while locked, with a small "unlock" link beside them.
  function syncMgr() {
    const open = mgrOpen();
    const b = $('mgrBtn');
    b.hidden = !hasPin;
    b.setAttribute('aria-pressed', open ? 'true' : 'false');
    b.textContent = open ? 'مدیر: باز، قفل کن' : 'مدیر: قفل';
    for (const el of document.querySelectorAll('[data-mgr]')) {
      if (el.type === 'checkbox') el.disabled = !open;
      else { el.readOnly = !open; el.tabIndex = open ? 0 : -1; }
    }
    for (const el of document.querySelectorAll('[data-unlock]')) el.hidden = open;
  }
  function mgrLock() {
    mgrUntil = 0;
    syncMgr();
    if (['reports', 'setup'].includes(view)) show('cust');
  }
  $('mgrBtn').onclick = async () => { if (mgrOpen()) { mgrLock(); toast('حالت مدیر قفل شد.'); } else if (await guard()) toast('حالت مدیر باز شد.'); };
  document.addEventListener('click', async e => { const b = e.target.closest('[data-unlock]'); if (b) { e.preventDefault(); await guard(); } });

  /* ---------------- live prices ---------------- */
  // n, u and m come from the API or are typed in; b (second-hand buy) is the new-gold board price minus usedBuy %.
  const PK = { n: 'طلای نو ۱۸ عیار', b: 'خرید دست دوم', u: 'فروش دست دوم', m: 'آبشده ۷۵۰' };
  const AK = ['n', 'u', 'm'];
  const raw = k => (lock ? lock[k] : S.man[k] > 0 ? S.man[k] : (live[k] && live[k].v) || 0);
  const price = k => (k === 'b' ? Math.round(raw('n') * (1 - (+S.usedBuy || 0) / 100)) : raw(k));
  // The value of a gram of gold the shop holds, used for profit: the melted (750) price, else the new-gold price.
  const valueP = () => price('m') || price('n');
  // The مظنه of the melted price in use: as it was typed or as the API sent it, else worked out from the gram price.
  const mzTyped = () => { const mz = lock ? lock.mz : S.man.m > 0 ? S.manMz : (live.m || {}).mz; return price('m') && mz > 0 ? mz : 0; };
  const mzNow = () => mzTyped() || C.gramMz(price('m'));
  const shown = {};
  function board() {
    $('board').innerHTML = Object.keys(PK).map(k => {
      const L = live[k] || {}, v = price(k);
      let st, cls = '', tip = 'کلیک: قیمت دستی';
      if (k === 'b') { st = fa(+S.usedBuy || 0, 2) + '٪ کمتر از قیمت طلای نو'; tip = 'کلیک: تغییر درصد'; }
      else if (lock) st = 'قفل شده از ساعت ' + tS(lockT) + ' تا ثبت برگه‌ی بعدی';
      else if (S.man[k] > 0) { st = 'قیمت دستی' + (S.manT[k] ? ' ساعت ' + tS(S.manT[k]) : '') + '، فقط برای امروز'; cls = 'm'; }
      else if (L.v && L.ok) st = 'زنده، به‌روز ساعت ' + tS(L.t);
      else if (L.v) { st = 'به‌روز نشد؛ قیمت ساعت ' + tS(L.t) + (L.err ? '، ' + L.err : ''); cls = 'd'; }
      else if (!(S.api[k] && S.api[k].url)) { st = 'API ندارد؛ کلیک کنید و دستی بنویسید'; cls = 'd'; }
      else { st = (L.err || 'در انتظار قیمت…') + '، کلیک برای قیمت دستی'; cls = 'd'; }
      // A price that moved flashes green or red for a moment, with an arrow.
      const mv = v && shown[k] && v !== shown[k] ? (v > shown[k] ? 'up' : 'dn') : '';
      shown[k] = v;
      const lb = k === 'm' && v ? `${PK[k]}، هر گرم · مظنه ${fa(mzNow())}` : PK[k] + '، هر گرم (تومان)';
      return `<button class="cell${mv ? ' ' + mv : ''}" data-k="${k}" title="${esc(st)} (${tip})"><span>${lb}</span><b>${v ? fa(v) : '—'}${mv ? `<em class="arr">${mv === 'up' ? '▲' : '▼'}</em>` : ''}</b><i class="${cls}">${esc(st)}</i></button>`;
    }).join('');
  }
  $('board').onclick = async e => {
    const b = e.target.closest('.cell');
    if (!b) return;
    const k = b.dataset.k;
    if (!(await guard())) return;
    if (k === 'b') {
      const r = await ask({
        title: 'قیمت خرید طلای دست دوم',
        body: `<label>چند درصد کمتر از قیمت طلای نو (تابلو)؟<input name="v" inputmode="decimal" dir="ltr" autocomplete="off" value="${S.usedBuy}"></label><p class="muted">قیمت خرید دست دوم = قیمت طلای نو × (۱۰۰ − این درصد) ÷ ۱۰۰. قیمت فروش دست دوم جداست و از API یا دستی می‌آید.</p>`,
        ok: 'ذخیره'
      });
      if (!r) return;
      const v = num(r.v);
      if (!(v >= 0 && v <= 30)) return toast('درصد باید بین ۰ و ۳۰ باشد.');
      S.usedBuy = v;
      if (await persist()) { toast('درصد خرید دست دوم ذخیره شد.'); pricesChanged(); }
      return;
    }
    const melt = k === 'm', note = '<p class="muted">خالی یا صفر یعنی دوباره قیمت زنده از API. قیمت دستی فقط برای امروز است و فردا صبح پاک می‌شود تا با قیمت کهنه فاکتور صادر نشود.</p>';
    let link = null;
    const r = await askLive({
      title: 'قیمت دستی، ' + PK[k],
      body: melt ? `${mzHtml('mz', 'v', 'مظنه (تومان)', 'یا قیمت هر گرم ۷۵۰ (تومان)')}<p class="muted">قیمت هر گرم = مظنه ÷ ۴٫۳۳۱۸. هر کدام را بنویسید، دیگری حساب می‌شود.</p>${note}`
        : `<label>قیمت هر گرم (تومان)<input name="v" inputmode="numeric" dir="ltr" autocomplete="off" value="${S.man[k] || ''}"></label>${note}`,
      ok: 'ذخیره'
    }, B => { if (melt) { link = mzLink(B.querySelector('[name=mz]'), B.querySelector('[name=v]')); link.set(S.man.m, S.manMz); } });
    if (!r) return;
    if (melt) {
      const g = link.get();
      S.man.m = Math.max(0, Math.round(g.p));
      S.manMz = S.man.m ? g.mz : 0;
    } else S.man[k] = Math.max(0, Math.round(num(r.v)));
    S.manT[k] = S.man[k] ? nowIso() : undefined;
    if (await persist()) { toast(S.man[k] ? 'قیمت دستی برای امروز ثبت شد.' : 'قیمت زنده برگشت.'); pricesChanged(); }
  };
  // Manual prices last for the day they were typed. Old ones are cleared at start and at midnight.
  async function expireManual(atStart) {
    const today = C.dKey(new Date()), gone = [];
    for (const k of AK) {
      if (!(S.man[k] > 0)) continue;
      if (!S.manT[k]) { S.manT[k] = nowIso(); continue; } // typed before this version: counts from now
      if (C.dKey(S.manT[k]) !== today) { gone.push(PK[k]); S.man[k] = 0; S.manT[k] = undefined; if (k === 'm') S.manMz = 0; }
    }
    if (!gone.length) return;
    await persist();
    pricesChanged();
    const msg = 'قیمت دستی دیروز پاک شد: ' + gone.join('، ') + '. قیمت امروز را روی تابلوی بالا بنویسید.';
    if (atStart) tell('قیمت‌های دیروز پاک شد', `<p>${esc(msg)}</p>`); else toast(msg);
  }
  // Before a sheet is saved: is the price it uses current? Warns about a live price that has not
  // updated for a while, or prices locked long ago. Resolves true to go on.
  async function priceCheck(keys) {
    const P = [], now = Date.now(), maxAge = Math.max(15 * 60e3, 3 * (+S.api.every || 60) * 1000);
    for (const k of keys) {
      if (lock) { if (now - lockT > 15 * 60e3) P.push(`قیمت‌ها از ساعت ${tS(lockT)} قفل است.`); break; }
      if (S.man[k] > 0) continue;
      const L = live[k];
      if (L && L.v && L.t && (!L.ok || now - new Date(L.t) > maxAge)) P.push(`${PK[k]}: قیمت زنده از ساعت ${tS(L.t)} به‌روز نشده${L.err ? ' (' + L.err + ')' : ''}.`);
    }
    if (!P.length) return true;
    return !!(await ask({ title: 'قیمت به‌روز نیست', body: `<p>${P.map(esc).join('<br>')}</p><p class="muted">اگر قیمت روی تابلو درست است، ثبت کنید. وگرنه روی قیمت کلیک کنید و قیمت امروز را بنویسید.</p>`, ok: 'قیمت درست است، ثبت کن', cancel: 'برمی‌گردم' }));
  }
  function syncLock() {
    $('lockBtn').setAttribute('aria-pressed', lock ? 'true' : 'false');
    $('lockBtn').textContent = lock ? 'قیمت‌ها قفل است، باز کردن' : 'قفل قیمت‌ها';
  }
  $('lockBtn').onclick = () => {
    lock = lock ? null : { n: price('n'), u: price('u'), m: price('m'), mz: mzTyped() };
    lockT = Date.now();
    syncLock();
    pricesChanged();
  };
  function pricesChanged() {
    board();
    for (const f of forms) f.render();
    if ($('dc').open) renderContract();
    // Values at today's price in the open lists.
    if (view === 'cust' && !profId && openTab === 'inst') renderInstList();
    if (view === 'cust' && profId && deal === 'inst') renderInstMine();
  }

  /* ---------------- sheets on screen ---------------- */
  // Sheets are scaled to fit their box: the width, and the screen height so the whole page shows.
  const SHEET_PX = 148 / 25.4 * 96, SHEET_H = 210 / 25.4 * 96;
  function fit(el) {
    const w = el.clientWidth;
    if (!w) return;
    const h = el.id === 'dvPv' ? window.innerHeight - 140 : window.innerHeight - 24;
    el.style.setProperty('--z', Math.min(1.2, w / SHEET_PX, Math.max(0.72, h / SHEET_H)).toFixed(4));
  }
  const fitRo = new ResizeObserver(es => { for (const e of es) fit(e.target); });
  window.addEventListener('resize', () => { for (const el of document.querySelectorAll('.pv')) fit(el); });
  // Draws a sheet into a preview box, its writing made small enough to stay inside the frame.
  // The security layer is rebuilt only when the seed changes.
  function paint(el, doc, opt) {
    if (!el.dataset.fit) { el.dataset.fit = '1'; fitRo.observe(el); }
    el._pv = [doc, opt];
    opt = Object.assign({}, opt, fitOf(doc, opt));
    const seed = doc.code || 'preview', ib = el.querySelector('.ib');
    if (ib && el.dataset.seed === seed) ib.innerHTML = Invoice.body(doc, S, opt);
    else { el.innerHTML = Invoice.sheet(doc, S, opt); el.dataset.seed = seed; }
  }

  // The writing is measured on an unscaled copy off screen (without the security layer, which does not move it).
  // The print window measures again on its own, so paper is right even if the screen differs a little.
  const fitBox = document.createElement('div');
  fitBox.style.cssText = 'position:fixed;left:-4000px;top:0;visibility:hidden;pointer-events:none';
  document.body.append(fitBox);
  function fitOf(doc, opt) {
    fitBox.innerHTML = `<div class="sheet"><div class="ib">${Invoice.body(doc, S, opt)}</div></div>`;
    const f = Invoice.fit(fitBox.firstElementChild) || { k: 1, tight: false };
    fitBox.innerHTML = '';
    return f;
  }

  // A statement (doc.stmt) runs over as many plain A5 pages as it needs; every other sheet is one page.
  let vDoc = null;
  const htmlOf = (doc, opt) => (doc.stmt ? Invoice.statement(doc, S, opt) : Invoice.sheet(doc, S, opt));
  function openViewer(doc, autoPrint) {
    vDoc = doc;
    $('dvT').textContent = doc.stmt || doc.day ? doc.title + '، ' + doc.cust.name : doc.title + '، شماره ' + fy(doc.no) + (doc.void ? '، باطل‌شده' : '');
    $('dvSms').hidden = !!doc.stmt || !!doc.day || doc.total == null || !smsOn() || !C.validMobile((doc.cust || {}).phone || '');
    if (!$('dv').open) $('dv').showModal();
    $('dvPv').dataset.seed = '';
    if (doc.stmt) { if (!$('dvPv').dataset.fit) { $('dvPv').dataset.fit = '1'; fitRo.observe($('dvPv')); } $('dvPv').innerHTML = htmlOf(doc, {}); }
    else paint($('dvPv'), doc, {});
    $('dv').querySelector('.dvbody').scrollTop = 0;
    if (autoPrint) printDoc(doc);
  }
  // Each copy is printed whole with its own label: the customer's copy and the shop's.
  function copyLabels(doc) {
    const n = Math.max(1, Math.min(3, Math.round(+S.print.copies) || 1));
    return n === 1 ? [''] : ['نسخه‌ی ' + (doc.whoLbl || 'خریدار'), 'نسخه‌ی فروشگاه', 'نسخه‌ی بایگانی'].slice(0, n);
  }
  async function printDoc(doc) {
    const html = copyLabels(doc).map(l => htmlOf(doc, l ? { copy: l } : {})).join('');
    const r = await api.print({ html, silent: !!S.print.silent, copies: 1, deviceName: S.print.device || '' });
    if (r && r.ok) toast('برگه برای چاپ فرستاده شد.');
    else if (r && r.err && !/cancel/i.test(r.err)) toast('چاپ نشد: ' + r.err);
  }
  $('dvPrint').onclick = () => vDoc && printDoc(vDoc);
  $('dvPdf').onclick = async () => {
    if (!vDoc) return;
    const r = await api.pdf({ html: htmlOf(vDoc, {}), name: (vDoc.stmt ? 'صورت‌حساب-' + vDoc.cust.name : vDoc.day ? 'حساب-روز-' + vDoc.cust.name : 'برگه-' + vDoc.no).replace(/[\\/:*?"<>|]/g, '-') });
    if (r.ok) toast('PDF ذخیره شد.');
    else if (!r.canceled) toast('ذخیره نشد: ' + r.err);
  };
  $('dvSms').onclick = () => vDoc && smsSheet(vDoc, false);
  $('dvClose').onclick = () => $('dv').close();

  /* ---------------- saving ---------------- */
  // Gives a record its number, time and verification code (signed in the main process).
  async function stamp(rec, nid, amount) {
    rec.no = ++db.meta.seq;
    rec.t = new Date().toISOString();
    rec.code = await api.sign({ no: rec.no, t: rec.t, nid, amount });
  }
  async function persist() {
    db.settings = S;
    let r;
    try { r = await api.save(db); } catch (e) { r = { ok: false, err: e.message }; }
    if (r && r.ok) return true;
    await tell('ذخیره نشد', `<p>${esc((r && r.err) || 'خطای ناشناخته')}</p><p class="muted">دوباره امتحان کنید. اگر تکرار شد، برنامه را ببندید و دوباره باز کنید.</p>`);
    return false;
  }
  // After a sheet is saved: unlock prices and refresh lists. It is printed only when asked: all of the
  // customer's sheets of the day on one invoice («چاپ حساب امروز»), or this one alone. A setting prints each at once.
  function saved(doc, cid) {
    lock = null;
    syncLock();
    board();
    custListRefresh();
    itemNamesRefresh();
    renderView();
    if (S.print.auto) openViewer(doc, true);
    else {
      const c = custById(cid) || custByNid((doc.cust || {}).nid);
      toast(doc.title + ' شماره ' + fy(doc.no) + ' ثبت شد.', [['چاپ همین برگه', () => openViewer(doc, true)], ...(c ? [['چاپ حساب امروز', () => printDay(c)]] : [])]);
    }
    if (smsOn() && S.sms.auto && doc.total != null && C.validMobile((doc.cust || {}).phone || '')) smsSheet(doc, true);
  }

  /* ---------------- one invoice for a customer's day ---------------- */
  // Every sheet of one customer on one day, on one paper: what they bought (+), what they sold to the shop (−),
  // handovers (weight only), and payments made that day on older sheets. Each sheet keeps its own number and
  // code, listed at the bottom, so any one of them can still be checked.
  const sameDay = (t, d) => !!t && C.dKey(new Date(t)) === C.dKey(d);
  function dayParts(cid, d) {
    const P = [], on = t => sameDay(t, d);
    const part = (o, rows) => P.push({ ...o, rows: rows.map(r => ({ ...r, sub: [r.sub, (o.short || o.title) + ' ' + fy(o.no)].filter(Boolean).join('، ') })) });
    for (const x of db.tx) {
      if (x.cid !== cid || x.void) continue;
      if (on(x.t)) {
        const k = kindOf(x), title = TITLES[k], base = { no: x.no, t: x.t, code: x.code, title, x };
        if (x.type === 'exch') part({ ...base, val: x.amountOut - x.amountIn }, [...x.items.map(it => ({ name: it.name, sub: AY, w: null, amount: it.amount })), ...x.olds.map(o => ({ name: o.name, sub: withAy('طلای دریافتی'), w: null, amount: o.amount, neg: true }))]);
        else if (x.type === 'gold') part({ ...base, val: x.dir === 'dep' ? x.amount : 0 }, x.dir === 'dep' ? [{ name: 'طلای آبشده برای حساب طلایی', w: x.w, amount: x.amount }] : [{ name: x.note || 'طلای آبشده', sub: 'تحویل از حساب طلایی', w: x.w, amount: null }]);
        else {
          const buy = x.dir === 'buy', rows = docTx(x).rows.map(r => ({ ...r, neg: buy }));
          part({ ...base, val: buy ? -x.amount : x.amount }, rows);
        }
      } else {
        // Money for an older sheet, paid or received today.
        for (const p of x.pays || []) if (!p.void && on(p.t)) part({ no: x.no, t: p.t, code: x.code, title: 'پرداخت بقیه‌ی پول', short: 'برگه', val: -p.amount, x }, [{ name: 'پرداخت بقیه‌ی پول به مشتری', w: null, amount: p.amount, neg: true }]);
        for (const p of x.rcv || []) if (!p.void && on(p.t)) part({ no: x.no, t: p.t, code: x.code, title: 'دریافت نسیه', short: 'فاکتور', val: p.amount, x }, [{ name: 'دریافت از بدهی نسیه', w: null, amount: p.amount }]);
      }
      for (const dv of x.keep ? x.dlv || [] : []) if (!dv.void && on(dv.t)) part({ no: dv.no, t: dv.t, code: dv.code, title: 'رسید تحویل طلا', val: 0 }, [{ name: x.desc || 'طلای امانت', sub: (x.type === 'melt' ? 'عیار ' + fa(x.ayar) + '، ' : AY + '، ') + 'تحویل امانت', w: x.w, amount: null }]);
    }
    for (const c of db.inst) {
      if (c.cid !== cid || c.void) continue;
      if (on(c.t)) {
        const down = c.payments.find(p => p.down && !p.void);
        part({ no: c.no, t: c.t, code: c.code, title: 'قرارداد اقساطی', val: down ? down.amount : 0, inst: c.p0 || (c.items[0] && c.items[0].p) },
          [...c.items.map(it => ({ name: it.name, sub: withAy('فروش قسطی'), w: it.w, amount: null })), ...(down ? [{ name: 'پیش‌پرداخت قرارداد', w: down.grams || null, amount: down.amount }] : [])]);
      }
      for (const p of c.payments) if (!p.down && !p.void && on(p.t)) part({ no: p.no, t: p.t, code: p.code, title: 'رسید قسط', val: p.amount, inst: p.p }, [{ name: 'قسط قرارداد ' + fy(c.no), w: p.grams, amount: p.amount }]);
      for (const dv of c.dlv || []) if (!dv.void && on(dv.t)) part({ no: dv.no, t: dv.t, code: dv.code, title: 'رسید تحویل طلا', val: 0 }, c.items.map(it => ({ name: it.name, sub: withAy('تحویل طلای قسطی'), w: it.w, amount: null })));
    }
    return P.sort((a, b) => String(a.t).localeCompare(String(b.t)));
  }
  const dayCount = (cid, d = new Date()) => dayParts(cid, d).length;
  function docDay(c, d = new Date()) {
    const P = dayParts(c.id, d), rows = P.flatMap(p => p.rows);
    const plus = sum(P.filter(p => p.val > 0), p => p.val), minus = sum(P.filter(p => p.val < 0), p => -p.val), net = plus - minus;
    const X = P.map(p => p.x).filter((x, i, a) => x && a.indexOf(x) === i && sameDay(x.t, d));
    const cd = sum(X, C.custDue), due = sum(X, C.txDue);
    const extra = [];
    if (cd) extra.push(['مانده‌ی بدهی مشتری (نسیه)', fa(cd) + ' تومان']);
    if (due) extra.push(['مانده‌ی طلب مشتری از فروشگاه', fa(due) + ' تومان']);
    const kept = X.filter(x => x.keep && !x.void && !keepDlv(x));
    // The gold prices of the day's sheets; a price that changed during the day names its sheet.
    const pl = [];
    for (const p of P) {
      const lines = p.x && sameDay(p.x.t, d) ? pricesOf(p.x) : p.inst ? [['قیمت هر گرم طلای ۱۸ عیار', toman(p.inst)]] : [];
      for (const [a, b] of lines) if (!pl.some(q => q[0] === a && q[1] === b)) pl.push([a, b, p.no]);
    }
    const prices = pl.map(([a, b, no]) => [pl.filter(q => q[0] === a).length > 1 ? a + ' (برگه ' + fy(no) + ')' : a, b]);
    if (kept.length) extra.push(['نزد فروشگاه', kept.map(x => (x.type === 'melt' ? 'حساب طلایی ' : 'امانت ') + fa(x.type === 'melt' ? x.w750 : x.w, 3) + ' گرم').join('، ')]);
    return {
      title: 'فاکتور حساب روز', sub: C.dL(d), noText: P.length ? 'برگه‌ها ' + P.map(p => fy(p.no)).join('، ') : 'بدون برگه', t: d, cust: c, whoLbl: 'مشتری', rows, prices,
      sums: plus && minus ? [['جمع خرید مشتری', fa(plus) + ' تومان'], ['منهای جمع فروش مشتری به فروشگاه', fa(minus) + ' تومان']] : [],
      total: Math.abs(net), totalLabel: net >= 0 ? 'جمع کل، پرداختی مشتری' : 'جمع کل، پرداختی به مشتری', extra,
      table: { title: 'برگه‌های این فاکتور، هر کدام با کد اعتبار خودش', head: ['شماره', 'برگه', 'مبلغ (تومان)', 'کد اعتبار'], rows: P.map(p => [fy(p.no), p.title, p.val ? fa(Math.abs(p.val)) : '—', p.code || '—']) },
      codeNote: 'اصالت هر برگه را با شماره و کد اعتبار آن (جدول بالا) در فروشگاه استعلام کنید.',
      code: P.map(p => p.code).join('|') || 'day', day: true
    };
  }
  // Prints today's invoice of the customer whose file is open (or shows why it cannot).
  function printDay(c) {
    if (!c) return;
    if (!dayCount(c.id)) return toast('امروز برگه‌ای برای ' + c.name + ' ثبت نشده است.');
    openViewer(docDay(c), true);
  }

  /* ---------------- text messages ---------------- */
  const smsOn = () => !!(S.sms && S.sms.provider);
  // Sends one message and keeps it in the log (the last 500).
  async function smsSend(to, text, tag) {
    let r;
    try { r = await api.sms({ to, text }); } catch (e) { r = { ok: false, err: e.message }; }
    db.smsLog = [...(db.smsLog || []), { t: nowIso(), to, text, tag: tag || '', ok: !!(r && r.ok), err: (r && r.err) || '' }].slice(-500);
    await persist();
    return r || { ok: false, err: 'پاسخی نیامد' };
  }
  const smsVars = d => ({ shop: S.shop, title: d.title, no: fy(d.no), name: d.cust.name, amount: fa(d.total), date: dS(d.t), code: d.code || '' });
  async function smsSheet(doc, auto) {
    const r = await smsSend(doc.cust.phone, C.fillTpl(S.sms.tplSheet || SMS_SHEET, smsVars(doc)), 'برگه ' + doc.no);
    if (r.ok) toast('پیامک برای ' + doc.cust.name + ' فرستاده شد.');
    else toast((auto ? 'پیامک خودکار فرستاده نشد: ' : 'پیامک فرستاده نشد: ') + r.err);
    if ($('dvSms')) $('dvSms').blur();
  }
  // The reminder for an installment that is due.
  async function smsRemind(c) {
    const due = C.nextDue(c);
    const text = C.fillTpl(S.sms.tplDue || SMS_DUE, { shop: S.shop, name: c.cust.name, no: fy(c.no), due: due ? dS(due) : '', rem: fa(C.instRemain(c), 3), payoff: fa(C.payoff(c, price('n'), S)) });
    const r = await smsSend(c.cust.phone, text, 'یادآوری قسط ' + c.no);
    (c.rem = c.rem || []).push({ t: nowIso(), ok: r.ok });
    if (c.rem.length > 20) c.rem = c.rem.slice(-20);
    await persist();
    return r;
  }

  /* ---------------- customers ---------------- */
  const custById = id => db.customers.find(c => c.id === id);
  const custByNid = nid => (nid ? db.customers.find(c => c.nid === nid) : null);
  const dealsOf = id => db.tx.filter(x => x.cid === id && !x.void).length + db.inst.filter(c => c.cid === id && !c.void).length;
  function upsertCust(c) {
    let x = custByNid(c.nid);
    if (x) { x.name = c.name; x.phone = c.phone; }
    else { x = { id: uid(), nid: c.nid, name: c.name, phone: c.phone, t: new Date().toISOString() }; db.customers.push(x); }
    return x;
  }
  function custListRefresh() {
    $('custDL').innerHTML = db.customers.map(c => `<option value="${esc(c.nid)}" label="${esc(c.name + '، ' + c.phone)}"></option>`).join('');
  }
  function itemNamesRefresh() {
    const names = new Set(['انگشتر', 'انگشتر نگین‌دار', 'حلقه', 'گردنبند', 'زنجیر', 'دستبند', 'النگو', 'گوشواره', 'پلاک', 'آویز', 'سرویس', 'نیم‌ست']);
    for (const x of db.tx.slice(-400)) for (const it of x.items || []) names.add(it.name);
    $('itemNames').innerHTML = [...names].map(n => `<option value="${esc(n)}"></option>`).join('');
  }
  // Customers whose name, national code or mobile contains the text typed.
  function findCust(q, max = 8) {
    q = normFa(q);
    const qn = C.toEn(q).replace(/\D/g, '');
    if (!q) return [];
    return db.customers.filter(c => c.name.includes(q) || (qn && (c.nid.includes(qn) || c.phone.includes(qn)))).slice(0, max);
  }

  // Every form lives in a customer's file, which sets the customer: the fields stay out of sight and
  // the card shows only the percentages of the sheet (hidden too where a form has none).
  const custHtml = (p, title) => `<div class="card ccard"><div class="cfields" hidden><div class="cardhd"><h3>${title}</h3>
      <div class="csearch"><input id="${p}Find" class="search sm" placeholder="جستجوی مشتری: نام، کد ملی یا همراه" autocomplete="off" aria-label="جستجوی مشتری"><div class="cdrop" id="${p}Drop" hidden></div></div></div>
    <div class="three"><label>کد ملی<input id="${p}Nid" list="custDL" inputmode="numeric" dir="ltr" autocomplete="off"></label>
    <label>تلفن همراه<input id="${p}Phone" inputmode="tel" dir="ltr" autocomplete="off" placeholder="09…"></label>
    <label>نام و نام خانوادگی<input id="${p}Name" autocomplete="off"></label></div>
    <p class="cst" id="${p}St"></p></div>
    <h3>درصدهای این برگه</h3><div class="pctbox" id="${p}PctBox"></div></div>`;

  // The customer fields of one form: national code finds the file, all three are required.
  // onWho(customer or null) runs when the form starts or stops being about a known customer.
  function Cust(p, onChange, onWho = () => {}) {
    const nid = $(p + 'Nid'), ph = $(p + 'Phone'), nm = $(p + 'Name'), st = $(p + 'St'), fd = $(p + 'Find'), dd = $(p + 'Drop');
    let filled = '';
    const fill = c => { if ((c ? c.id : '') !== filled) { filled = c ? c.id : ''; onWho(c || null); } };
    const get = () => ({ nid: C.normNid(nid.value), phone: C.normPhone(ph.value), name: normFa(nm.value) });
    function status() {
      const c = get(), ex = custByNid(c.nid);
      let h;
      if (!c.nid) h = 'کد ملی را بنویسید یا مشتری قبلی را با جستجوی بالا پیدا کنید.';
      else if (c.nid.length !== 10) h = '<span class="err">کد ملی باید ۱۰ رقم باشد.</span>';
      else if (!C.validNid(c.nid)) h = '<span class="err">این کد ملی معتبر نیست؛ دوباره نگاه کنید.</span>';
      else if (ex) h = `مشتری قدیمی، ${fa(dealsOf(ex.id))} معامله، <button type="button" class="lnk" data-prof="${ex.id}">پرونده</button>`;
      else h = 'مشتری جدید؛ با ثبت برگه پرونده‌اش ساخته می‌شود.';
      if (c.phone && !C.validMobile(c.phone)) h += ' <span class="err">شماره همراه باید ۱۱ رقم و با ۰۹ باشد.</span>';
      st.innerHTML = h;
    }
    nid.addEventListener('input', () => {
      const c = custByNid(C.normNid(nid.value));
      if (c && c.id !== filled) { ph.value = c.phone; nm.value = c.name; }
      fill(c);
      status();
      onChange();
    });
    ph.addEventListener('input', () => {
      const v = C.normPhone(ph.value);
      if (!C.normNid(nid.value) && C.validMobile(v)) {
        const c = db.customers.find(x => x.phone === v);
        if (c) { nid.value = c.nid; if (!nm.value.trim()) nm.value = c.name; fill(c); }
      }
      status();
      onChange();
    });
    nm.addEventListener('input', () => { status(); onChange(); });
    st.addEventListener('click', e => { const b = e.target.closest('[data-prof]'); if (b) openProfile(b.dataset.prof); });
    // Search by name, national code or mobile; Enter takes the first match.
    fd.addEventListener('input', () => {
      if (!fd.value.trim()) { dd.hidden = true; return; }
      const L = findCust(fd.value);
      dd.innerHTML = L.map(c => `<button type="button" data-id="${c.id}"><b>${esc(c.name)}</b><small>${faD(c.nid)}، ${faD(c.phone)}</small></button>`).join('') || '<p>مشتری‌ای با این مشخصات نیست.</p>';
      dd.hidden = false;
    });
    fd.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); const b = dd.querySelector('button'); if (b) b.click(); }
      if (e.key === 'Escape') dd.hidden = true;
    });
    fd.addEventListener('blur', () => setTimeout(() => { dd.hidden = true; }, 160));
    dd.addEventListener('mousedown', e => e.preventDefault());
    dd.addEventListener('click', e => {
      const b = e.target.closest('button[data-id]');
      if (!b) return;
      fd.value = '';
      dd.hidden = true;
      self.set(custById(b.dataset.id));
      nm.focus();
    });
    const self = {
      get, status,
      // While a contract is edited its customer stays fixed.
      lock(on) {
        for (const el of [nid, ph, nm]) el.readOnly = !!on;
        fd.closest('.csearch').hidden = !!on;
      },
      set(c) {
        nid.value = c ? c.nid : ''; ph.value = c ? c.phone : ''; nm.value = c ? c.name : '';
        fill(c ? custById(c.id) || custByNid(c.nid) || null : null);
        status();
        onChange();
      },
      // Checks the fields before saving; returns the customer or null.
      async check() {
        const c = get();
        if (!c.nid) { toast('کد ملی لازم است.'); nid.focus(); return null; }
        if (!c.phone) { toast('شماره همراه لازم است.'); ph.focus(); return null; }
        if (!c.name) { toast('نام لازم است.'); nm.focus(); return null; }
        const bad = [];
        if (!C.validNid(c.nid)) bad.push(`کد ملی «${c.nid}» معتبر نیست.`);
        if (!C.validMobile(c.phone)) bad.push(`شماره همراه «${c.phone}» درست به نظر نمی‌رسد.`);
        if (bad.length && !(await ask({ title: 'با همین اطلاعات ثبت شود؟', body: `<p>${bad.map(esc).join('<br>')}</p><p class="muted">اگر مطمئنید درست است، ادامه دهید.</p>`, ok: 'بله، ثبت کن', cancel: 'برمی‌گردم درست کنم' }))) return null;
        return c;
      }
    };
    return self;
  }

  /* ---------------- percentages: the shop's, or a customer's own ---------------- */
  // melt is the shop's margin on melted gold: added when selling (and in the gold account), taken off when buying.
  const PCTL = { profit: 'سود فروش', tax: 'مالیات', usedBuy: 'کسر خرید دست دوم', melt: 'سود آبشده', exch: 'کسر معاوضه' };
  function Pct(p, keys, onChange) {
    const box = $(p + 'PctBox');
    box.innerHTML = `<div class="pcts">${keys.map(k => `<label>${PCTL[k]} ٪<input id="${p}P_${k}" inputmode="decimal" dir="ltr" autocomplete="off" data-mgr></label>`).join('')}</div>
      <div class="pcrow"><span class="muted" id="${p}PHint"></span><button type="button" class="lnk" data-unlock hidden>تغییر درصد (رمز مدیر)</button></div>`;
    const inp = k => $(p + 'P_' + k);
    const get = () => {
      const o = {};
      for (const k of keys) { const v = inp(k).value.trim(), n = num(v); o[k] = v === '' || !isFinite(n) ? +S[k] : n; }
      return o;
    };
    let base = {};
    function hint() {
      const g = get(), ch = keys.filter(k => g[k] !== (base[k] != null ? base[k] : +S[k])), own = keys.filter(k => base[k] != null && base[k] !== +S[k]);
      $(p + 'PHint').textContent = ch.length ? 'تغییر فقط برای همین برگه است. برای همیشه‌ی این مشتری: «درصدهای ویژه» بالای پرونده.'
        : own.length ? 'درصدهای ویژه‌ی این مشتری، از پرونده‌اش.' : 'درصدهای پیش‌فرض فروشگاه.';
    }
    function set(o) {
      base = o || {};
      for (const k of keys) inp(k).value = o && o[k] != null ? o[k] : S[k];
      hint();
    }
    for (const k of keys) inp(k).addEventListener('input', () => { hint(); onChange(); });
    set(null);
    return {
      get, set,
      load: c => set(c && c.pct),
      show: on => { box.hidden = !on; },
      // Only these percentages are shown (used gold: the buy discount when buying, 7% and 2% when selling).
      only: list => { box.hidden = !list.length; for (const k of keys) inp(k).closest('label').hidden = !list.includes(k); }
    };
  }

  /* ---------------- sheets for records ---------------- */
  const TITLES = { new: 'فاکتور فروش', exch: 'فاکتور معاوضه', 'used-buy': 'رسید خرید طلای دست دوم', 'used-sell': 'فاکتور فروش طلای دست دوم', 'melt-buy': 'رسید خرید طلای آبشده', 'melt-sell': 'فاکتور فروش طلای آبشده', 'coin-buy': 'رسید خرید سکه', 'coin-sell': 'فاکتور فروش سکه', 'gold-dep': 'رسید واریز حساب طلایی', 'gold-out': 'رسید تحویل طلا' };
  const kindOf = x => (x.type === 'new' || x.type === 'exch' ? x.type : x.type + '-' + x.dir);
  // New and second-hand gold rows say they are 18 carat; melted gold rows give their own fineness.
  const AY = 'عیار ' + fa(750), withAy = s => [AY, s].filter(Boolean).join('، ');
  const toman = v => fa(v) + ' تومان';
  // The gold price a sheet was made at, printed under the customer's details.
  function pricesOf(x) {
    if (!x || !x.p) return [];
    if (x.type === 'new' || x.type === 'exch') return [['قیمت هر گرم طلای ۱۸ عیار', toman(x.p)]];
    if (x.type === 'used') return [[x.dir === 'buy' ? 'قیمت خرید هر گرم طلای ۱۸ عیار' : 'قیمت هر گرم طلای دست دوم', toman(x.p)]];
    // Melted gold: what the customer pays or gets for each gram of 750, so the shop's margin and costs stay off the sheet.
    if (x.type === 'melt') { const g = x.w750 || C.w750(x.w, x.ayar); return g > 0 && x.amount ? [['قیمت هر گرم آبشده‌ی ۷۵۰', toman(Math.round(x.amount / g))]] : []; }
    return [];
  }
  const coinRow = c => ({ name: c.name, sub: fa(c.n) + ' عدد' + (c.n > 1 && c.price ? '، هر عدد ' + fa(c.price) : ''), w: null, amount: c.amount });
  // How a sum was paid, e.g. «کارتخوان» or «کارتخوان ۵۰٬۰۰۰٬۰۰۰، نقد ۱۰٬۰۰۰٬۰۰۰».
  function pmText(pm, amount) {
    const m = C.pmOf(pm, Math.abs(amount) || 1), parts = Object.keys(C.PM).filter(k => m[k]);
    if (!amount || parts.length < 2) return C.PM[parts[0] || 'cash'];
    return parts.map(k => C.PM[k] + ' ' + fa(Math.abs(m[k]))).join('، ');
  }
  // What the shop owes on a sheet (a purchase, or an exchange where the old gold is worth more),
  // paid on the day or partly later: the sheet lists the payments and what is still owed.
  function laterPays(x) {
    const later = (x.pays || []).filter(p => !p.void);
    const exch = x.type === 'exch', who = exch ? 'مشتری' : 'فروشنده';
    if (x.by) return { totalLabel: 'مبلغ پرداختی به فروشنده' };
    if (x.paid0 == null && !later.length) return exch ? { extra: [['روش پرداخت به مشتری', pmText(x.pm, x.amount)]] } : { totalLabel: 'مبلغ پرداختی به فروشنده', extra: [['روش پرداخت', pmText(x.pm, x.amount)]] };
    const P = [{ t: x.t, amount: C.paidNow(x), note: exch ? 'روز معاوضه' : 'روز خرید', pm: x.pm }, ...later].filter(p => p.amount > 0);
    const due = C.txDue(x);
    return {
      ...(exch ? {} : { totalLabel: 'مبلغ خرید' }),
      extra: [['پرداخت‌شده به ' + who, fa(C.txPaid(x)) + ' تومان'], ['مانده‌ی طلب ' + who, due ? fa(due) + ' تومان' : 'تسویه شد']],
      table: P.length ? { title: 'پرداخت‌ها به ' + who, head: ['تاریخ', 'مبلغ (تومان)', 'روش', 'توضیح'], rows: P.map(p => [dS(p.t) + '، ' + tS(p.t), fa(p.amount), pmText(p.pm, p.amount), p.note || '']) } : null
    };
  }
  // A new gold sale paid in part (credit): the invoice lists what the buyer paid and what is left.
  function creditPays(x) {
    const P = [{ t: x.t, amount: C.gotNow(x), note: 'روز خرید', pm: x.pm }, ...(x.rcv || []).filter(p => !p.void)].filter(p => p.amount > 0);
    const due = C.custDue(x);
    return {
      extra: [['پرداخت‌شده‌ی خریدار', fa(C.custPaid(x)) + ' تومان'], ['مانده‌ی بدهی خریدار (نسیه)', due ? fa(due) + ' تومان' : 'تسویه شد']],
      table: P.length ? { title: 'پرداخت‌های خریدار', head: ['تاریخ', 'مبلغ (تومان)', 'روش', 'توضیح'], rows: P.map(p => [dS(p.t) + '، ' + tS(p.t), fa(p.amount), pmText(p.pm, p.amount), p.note || '']) } : null
    };
  }
  function docExch(x) {
    const net = x.amount;
    const d = {
      title: TITLES.exch, no: x.no, t: x.t, code: x.code, cust: x.cust, whoLbl: 'مشتری', noW: true, prices: pricesOf(x),
      rows: [...x.items.map(it => ({ name: it.name, sub: AY, w: it.w, amount: it.amount })), ...x.olds.map(o => ({ name: o.name, sub: withAy('طلای دریافتی از مشتری'), w: o.w, amount: o.amount, neg: true }))],
      sums: [['جمع طلای نو', fa(x.amountOut) + ' تومان'], ['منهای ارزش طلای دریافتی از مشتری', fa(x.amountIn) + ' تومان']],
      total: Math.abs(net), totalLabel: net >= 0 ? 'مابه‌التفاوت، پرداختی مشتری' : 'مابه‌التفاوت، پرداختی به مشتری', void: x.void
    };
    if (net > 0) d.extra = [['روش پرداخت', pmText(x.pm, net)]];
    return net < 0 ? Object.assign(d, laterPays(x)) : d;
  }
  // A gold account's balance just before record x: that customer's earlier records, voided ones left out.
  const goldBefore = x => C.goldBal({ tx: db.tx.filter(y => y.cid === x.cid && y.no < x.no) }, x.cid);
  const GOLD_NOTE = 'این طلا به نام صاحب حساب نزد فروشگاه نگه داشته می‌شود و هر زمان بخواهد، با همین وزن به او تحویل داده می‌شود.';
  // The receipt of a deposit (money in, grams credited) or of a handover (grams out, no money).
  // The colleague the gold was bought from and the shop's fee are not printed.
  function docGold(x, before) {
    const b0 = before != null ? before : goldBefore(x), dep = x.dir === 'dep', b1 = b0 + (dep ? x.w : -x.w);
    const gs = v => fa(Math.max(0, v), 3) + ' گرم';
    const d = { title: TITLES['gold-' + x.dir], no: x.no, t: x.t, code: x.code, cust: x.cust, whoLbl: 'صاحب حساب', void: x.void };
    if (dep) return Object.assign(d, {
      rows: x.w > 0 ? [{ name: 'طلای آبشده برای حساب طلایی', sub: 'هر گرم ' + fa(Math.round(x.pc)) + ' تومان', w: x.w, amount: x.amount }] : [],
      total: x.amount, totalLabel: 'مبلغ پرداختی',
      extra: x.w > 0 ? [['مانده‌ی حساب پیش از این واریز', gs(b0)], ['افزوده با این واریز', gs(x.w)], ['مانده‌ی حساب طلایی', gs(b1)], ['روش پرداخت', pmText(x.pm, x.amount)]] : [],
      note: GOLD_NOTE
    });
    return Object.assign(d, {
      sub: 'از حساب طلایی', whoLbl: 'تحویل‌گیرنده',
      rows: x.w > 0 ? [{ name: x.note || 'طلای آبشده', sub: 'تحویل از حساب طلایی', w: x.w, amount: null }] : [],
      total: null,
      extra: x.w > 0 ? [['مانده‌ی حساب پیش از تحویل', gs(b0)], ['تحویل‌شده', gs(x.w)], ['مانده‌ی حساب طلایی', gs(b1)]] : [],
      note: 'طلای بالا از حساب طلایی صاحب حساب، سالم و کامل به او تحویل داده شد.'
    });
  }
  const KEEP_NOTE = 'این طلا به درخواست خریدار به امانت نزد فروشگاه می‌ماند و با ارائه‌ی همین برگه و امضای رسید تحویل، به او داده می‌شود.';
  const keepDlv = x => (x.dlv || []).find(d => !d.void);
  // The receipt of gold the buyer had left in the shop, handed over now. No sum: the sale was paid.
  function docKeepOut(x, d) {
    const melt = x.type === 'melt';
    return {
      title: 'رسید تحویل طلا', sub: 'امانت نزد فروشگاه', no: d.no, t: d.t, code: d.code, cust: x.cust, whoLbl: 'تحویل‌گیرنده',
      rows: [{ name: x.desc || (melt ? 'طلای آبشده' : 'طلای دست دوم'), sub: melt ? 'عیار ' + fa(x.ayar) : AY, w: x.w, amount: null }],
      total: null,
      extra: [['برگه‌ی خرید', TITLES[kindOf(x)] + '، شماره ' + fy(x.no)], ['تاریخ خرید و امانت', dS(x.t)]],
      note: 'طلای بالا که خریدار با برگه‌ی شماره ' + fy(x.no) + ' خرید و به امانت نزد فروشگاه گذاشت، سالم و کامل به او تحویل داده شد.',
      void: d.void || x.void
    };
  }
  function docTx(x) {
    if (x.type === 'exch') return docExch(x);
    if (x.type === 'gold') return docGold(x);
    const buy = x.dir === 'buy';
    const rows = x.type === 'new' ? [...x.items.map(it => ({ name: it.name, sub: AY, w: it.w, amount: it.amount })), ...(x.coins || []).map(coinRow)]
      : x.type === 'coin' ? x.coins.map(coinRow)
        : x.type === 'used' ? [{ name: x.desc || 'طلای دست دوم', sub: AY, w: x.w, amount: x.amount }]
          : [{ name: x.desc || 'طلای آبشده', sub: 'عیار ' + fa(x.ayar), w: x.w, amount: x.amount }];
    const d = { title: TITLES[kindOf(x)], no: x.no, t: x.t, code: x.code, cust: x.cust, whoLbl: buy ? 'فروشنده' : 'خریدار', rows, prices: pricesOf(x), total: x.amount, totalLabel: 'جمع کل', void: x.void };
    if (buy) return Object.assign(d, laterPays(x));
    if (x.got0 != null) return Object.assign(d, creditPays(x));
    d.extra = [['روش پرداخت', pmText(x.pm, x.amount)]];
    if (x.keep) {
      const dv = keepDlv(x), mg = x.type === 'melt' && !dv;
      d.extra.push(['تحویل طلا', dv ? 'تحویل شد ' + dS(dv.t) + '، رسید شماره ' + fy(dv.no) : mg ? 'نزد فروشگاه، در حساب طلایی خریدار' : 'امانت نزد فروشگاه']);
      d.note = mg ? GOLD_NOTE : KEEP_NOTE;
    }
    return d;
  }
  const INST_NOTE = 'بدهی به وزن طلا ثبت شده است. هر پرداخت به قیمت روز طلا حساب و از وزن بدهی کم می‌شود. طلا تا پایان پرداخت اقساط نزد فروشگاه می‌ماند و پس از تسویه به خریدار تحویل می‌شود.';
  // Installment state: the gold stays in the shop until the debt is paid and it is handed over.
  const dlvOf = c => (c.dlv || []).find(d => !d.void);
  const paidOf = c => sum(c.payments.filter(p => !p.void), p => p.amount);
  const piecesW = c => sum(c.items, it => it.w);
  const instState = c => (c.void ? 'void' : C.instRemain(c) > 0 ? 'open' : dlvOf(c) ? 'dlv' : 'ready');
  const everyTxt = n => (n === 1 ? 'ماهانه' : 'هر ' + fa(n) + ' ماه');
  // Days past the next installment date (negative: days left), or null when no schedule is set.
  const lateDays = c => { const d = instState(c) === 'open' && C.nextDue(c); return d ? C.daysBetween(d, new Date()) : null; };
  const dueTxt = c => {
    const d = instState(c) === 'open' && C.nextDue(c);
    if (!d) return '';
    const n = C.daysBetween(d, new Date());
    return dS(d) + (n > 0 ? '، ' + fa(n) + ' روز گذشته' : n === 0 ? '، امروز' : '، ' + fa(-n) + ' روز دیگر');
  };
  // The contract as it stands today: its pieces, every payment so far and what is left. Printable at any stage.
  function docInst(c) {
    const P = c.payments.filter(p => !p.void).sort((a, b) => String(a.t).localeCompare(String(b.t)));
    const rem = C.instRemain(c), pr = price('n'), dv = dlvOf(c), now = new Date();
    const extra = [['کل بدهی به وزن طلا', fa(c.grams0, 3) + ' گرم']];
    if (P.length) extra.push(['پرداخت‌شده', fa(sum(P, p => p.amount)) + ' تومان، ' + fa(sum(P, p => p.grams), 3) + ' گرم'], ['مانده بدهی', rem > 0 ? fa(rem, 3) + ' گرم' : 'تسویه شد']);
    if (rem > 0 && pr && !c.void && (P.length || c.tv)) extra.push(['ارزش مانده به قیمت ' + dS(now), fa(C.payoff(c, pr, S)) + ' تومان']);
    const nd = rem > 0 && !c.void && C.nextDue(c);
    if (nd) extra.push(['قسط بعدی (' + everyTxt(c.every) + ')', dS(nd)]);
    if (c.tv) extra.push(['آخرین ویرایش قرارداد', dS(c.tv) + '، ساعت ' + tS(c.tv)]);
    if (dv) extra.push(['تحویل طلا به خریدار', dS(dv.t)]);
    const table = P.length ? {
      title: 'پرداخت‌ها', head: ['تاریخ', 'شماره رسید', 'مبلغ (تومان)', 'کسر از بدهی (گرم)'],
      rows: P.slice(-6).map(p => [dS(p.t), p.down ? 'پیش‌پرداخت' : fy(p.no), fa(p.amount), fa(p.grams, 3)]),
      more: P.length > 6 ? fa(P.length - 6) + ' پرداخت قدیمی‌تر در پرونده ثبت است.' : ''
    } : null;
    return {
      title: 'قرارداد فروش اقساطی', no: c.no, t: c.t, code: c.code, cust: c.cust,
      rows: c.items.map(it => ({ name: it.name, sub: withAy(it.t && dS(it.t) !== dS(c.t) ? 'افزوده‌شده ' + dS(it.t) : ''), w: it.w, amount: it.amount })),
      prices: (c.p0 || (c.items[0] && c.items[0].p)) ? [['قیمت هر گرم طلای ۱۸ عیار، روز قرارداد', toman(c.p0 || c.items[0].p)]] : [],
      total: c.amount0, totalLabel: c.tv ? 'مبلغ قطعه‌ها به قیمت روز ثبت هر قطعه' : 'مبلغ کل به قیمت روز قرارداد',
      extra, table, note: INST_NOTE + (c.note ? ' ' + c.note : ''), void: c.void
    };
  }
  function docPay(c, p) {
    return {
      title: 'رسید دریافت قسط', no: p.no, t: p.t, code: p.code, cust: c.cust, whoLbl: 'پرداخت‌کننده', prices: p.p ? [['قیمت هر گرم طلای ۱۸ عیار، روز پرداخت', toman(p.p)]] : [],
      rows: [{ name: 'قسط قرارداد اقساطی شماره ' + fy(c.no), sub: 'کسر از بدهی طلا', w: p.grams, amount: p.amount }],
      total: p.amount, totalLabel: 'مبلغ دریافتی',
      extra: [['بدهی پیش از این پرداخت', fa(p.before, 3) + ' گرم'], ['کسر شده با این پرداخت', fa(p.grams, 3) + ' گرم'], ['مانده بدهی', p.rem > 0 ? fa(p.rem, 3) + ' گرم' : 'تسویه شد'], ['روش پرداخت', pmText(p.pm, p.amount)]],
      void: p.void || c.void
    };
  }
  function docDeliver(c, d) {
    const paid = c.payments.filter(p => !p.void);
    return {
      title: 'رسید تحویل طلا', sub: 'قرارداد اقساطی', no: d.no, t: d.t, code: d.code, cust: c.cust, whoLbl: 'تحویل‌گیرنده',
      rows: c.items.map(it => ({ name: it.name, sub: AY, w: it.w, amount: null })),
      total: d.amount, totalLabel: 'جمع پرداخت‌ها',
      extra: [['قرارداد اقساطی', 'شماره ' + fy(c.no) + '، ' + dS(c.t)], ['پرداخت‌ها', fa(paid.length) + ' پرداخت'], ['بدهی', 'تسویه شد']],
      note: 'طلای بالا پس از تسویه‌ی کامل اقساط، سالم و کامل به خریدار تحویل داده شد.',
      void: d.void || c.void
    };
  }
  // key: tx:<id> | up:<purchase id>:<payment id> | rc:<sale id>:<credit receipt> | kdl:<sale id>:<handover> | inst:<id> | pay:<contract>:<payment> | dlv:<contract>:<handover>
  function byKey(key) {
    const [k, a, b] = key.split(':');
    if (k === 'tx' || k === 'up' || k === 'kdl' || k === 'rc') {
      const x = db.tx.find(y => y.id === a);
      if (!x) return null;
      if (k === 'tx') return { x, doc: docTx(x) };
      if (k === 'kdl') { const d = (x.dlv || []).find(y => y.id === b); return d && { x, kd: d, doc: docKeepOut(x, d) }; }
      if (k === 'rc') { const rc = (x.rcv || []).find(y => y.id === b); return rc && { x, rc, doc: docTx(x) }; }
      const up = (x.pays || []).find(y => y.id === b);
      return up && { x, up, doc: docTx(x) };
    }
    const c = db.inst.find(y => y.id === a);
    if (!c) return null;
    if (k === 'inst') return { c, doc: docInst(c) };
    if (k === 'dlv') { const d = (c.dlv || []).find(y => y.id === b); return d && { c, d, doc: docDeliver(c, d) }; }
    const p = c.payments.find(y => y.id === b);
    return p && { c, p, doc: docPay(c, p) };
  }
  const showKey = key => { const r = byKey(key); if (r) openViewer(r.doc, false); };

  /* ---------------- payment method ---------------- */
  // Cash, card reader, card transfer, cheque, or several. Stored as undefined (cash) or the sums by method.
  const pmOpts = () => Object.entries(C.PM).map(([k, v]) => `<option value="${k}"${k === S.pmDef ? ' selected' : ''}>${v}</option>`).join('') + '<option value="mix">چند روش</option>';
  const pmSplit = (named, p) => `<div class="pmsplit" hidden>${['pos', 'card', 'chq'].map(k => `<label>${C.PM[k]} (تومان)<input ${named ? `name="pm_${k}"` : `id="${p}Pm_${k}"`} data-pm="${k}" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="0"></label>`).join('')}<p class="muted">بقیه‌ی مبلغ نقد حساب می‌شود.</p></div>`;
  const pmHtml = (p, label) => `<div class="pmw"><label>${label}<select id="${p}PmSel" data-pmsel>${pmOpts()}</select></label>${pmSplit(false, p)}</div>`;
  const pmAskHtml = (label = 'روش پرداخت') => `<div class="pmw"><label>${label}<select name="pm" data-pmsel>${pmOpts()}</select></label>${pmSplit(true)}</div>`;
  document.addEventListener('change', e => {
    const s = e.target.closest('[data-pmsel]');
    if (s) s.closest('.pmw').querySelector('.pmsplit').hidden = s.value !== 'mix';
  });
  function pmFromVals(v, amount) {
    const a = Math.abs(Math.round(amount || 0));
    if (!a || !v.pm || v.pm === 'cash') return undefined;
    if (v.pm !== 'mix') return { [v.pm]: a };
    const o = {};
    for (const k of ['pos', 'card', 'chq']) { const n = Math.round(num(v['pm_' + k])); if (n > 0) o[k] = n; }
    return Object.keys(o).length ? o : undefined;
  }
  const pmSplitSum = v => sum(['pos', 'card', 'chq'], k => Math.max(0, Math.round(num(v['pm_' + k])) || 0));
  const pmErr = (v, amount) => (v.pm === 'mix' && pmSplitSum(v) > Math.abs(amount) ? `جمع روش‌های پرداخت (${fa(pmSplitSum(v))} تومان) از مبلغ (${fa(Math.abs(amount))} تومان) بیشتر است.` : '');
  function PayM(p, onChange = () => {}) {
    const sel = $(p + 'PmSel'), box = sel.closest('.pmw');
    const vals = () => { const v = { pm: sel.value }; for (const el of box.querySelectorAll('[data-pm]')) v['pm_' + el.dataset.pm] = el.value; return v; };
    sel.addEventListener('change', onChange);
    box.addEventListener('input', onChange);
    return {
      get: amount => pmFromVals(vals(), amount),
      err: amount => pmErr(vals(), amount),
      text: amount => pmText(pmFromVals(vals(), amount), amount),
      show: on => { box.hidden = !on; },
      reset() { sel.value = C.PM[S.pmDef] ? S.pmDef : 'cash'; for (const el of box.querySelectorAll('[data-pm]')) el.value = ''; box.querySelector('.pmsplit').hidden = true; }
    };
  }

  /* ---------------- money the shop still owes, paid days later ---------------- */
  const dueHtml = (p, who) => `<div class="cardhd"><span class="muted" id="${p}DueSum"></span>
      <div class="row"><input id="${p}DQ" class="search sm" placeholder="جستجو: نام، همراه یا شماره برگه" autocomplete="off" aria-label="جستجو در برگه‌ها"><select id="${p}DSt" aria-label="کدام برگه‌ها"><option value="due">مانده‌دار</option><option value="all">همه</option></select></div></div>
      <p class="muted">خرید دست دوم، آبشده و سکه، و مابه‌التفاوت معاوضه که پولش را بعداً می‌دهید. روز پرداخت «ثبت پرداخت» را بزنید؛ پرداخت در برگه‌ی اصلی همان معامله می‌آید.</p>
      <div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>شماره</th><th>${who}</th><th>شرح</th><th>مبلغ (تومان)</th><th>پرداخت‌شده</th><th>مانده</th><th></th></tr></thead><tbody id="${p}DBody"></tbody></table></div>`;
  function DueList(p, pick, descOf) {
    const f = id => $(p + id);
    function render() {
      const q = normFa(f('DQ').value), qn = C.toEn(q).replace(/\D/g, ''), all = f('DSt').value === 'all';
      const B = db.tx.filter(x => !x.void && C.owed(x) > 0 && pick(x)), open = B.filter(x => C.txDue(x) > 0);
      let L = (all ? B : open).slice().reverse();
      if (q) L = L.filter(x => x.cust.name.includes(q) || descOf(x).includes(q) || (qn && (x.cust.phone.includes(qn) || x.cust.nid.includes(qn) || String(x.no) === qn)));
      f('DueSum').textContent = open.length ? `مانده‌ی کل ${fa(sum(open, C.txDue))} تومان به ${fa(new Set(open.map(x => x.cid)).size)} مشتری` : 'طلب پرداخت‌نشده‌ای نیست';
      f('DBody').innerHTML = L.slice(0, 200).map(x => {
        const due = C.txDue(x);
        return `<tr><td class="n">${dS(x.t)}</td><td class="n">${fy(x.no)}</td><td><b>${esc(x.cust.name)}</b><small class="ltr">${faD(x.cust.phone)}</small></td><td>${esc(descOf(x))}</td><td class="n">${fa(C.owed(x))}</td><td class="n">${fa(C.txPaid(x))}</td><td class="n"><b class="${due ? 'neg' : ''}">${due ? fa(due) : 'تسویه'}</b></td><td class="acts">${due ? `<button class="pri sm" data-upay="${x.id}">ثبت پرداخت</button>` : ''}<button class="ghost sm" data-show="tx:${x.id}">برگه</button></td></tr>`;
      }).join('') || `<tr class="er"><td colspan="8">${q ? 'برگه‌ای با این مشخصات نیست.' : all ? 'هنوز برگه‌ای ثبت نشده.' : 'همه پولشان را گرفته‌اند.'}</td></tr>`;
    }
    f('DQ').addEventListener('input', render);
    f('DSt').addEventListener('change', render);
    f('DBody').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.show) return showKey(b.dataset.show);
      if (b.dataset.upay) return payDue(db.tx.find(x => x.id === b.dataset.upay));
    });
    return { render };
  }

  /* ---------------- item editor shared by the sale, installment and exchange forms ---------------- */
  const itemCard = (p, title) => `<div class="card"><h3 id="${p}ItT">${title}</h3>
        <label>شرح قطعه<input id="${p}IName" list="itemNames" autocomplete="off" placeholder="مثلاً انگشتر، گردنبند، النگو"></label>
        <div class="two">
          <label>وزن روی ترازو<div class="lcd"><input id="${p}IW" inputmode="decimal" placeholder="0.000" autocomplete="off"><span>گرم</span></div></label>
          <label>درصد اجرت این قطعه<div class="lcd"><input id="${p}IWage" inputmode="decimal" placeholder="0" autocomplete="off"><span>٪</span></div></label>
        </div>
        <label>اجرت بنکدار این قطعه ٪ <small class="muted">اختیاری؛ فقط برای حساب سود اجرت، چاپ نمی‌شود</small><input id="${p}IBw" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="0"></label>
        <p class="hint" id="${p}IHint"></p>
        <div class="row"><button class="pri" id="${p}Add">افزودن</button><button class="ghost" id="${p}Cancel" hidden>انصراف از ویرایش</button></div>
      </div>`;
  const readItem = f => ({ name: normFa(f('IName').value) || 'قطعه طلا', w: num(f('IW').value), wage: num(f('IWage').value), bw: num(f('IBw').value), wageSet: f('IWage').value.trim() !== '' });
  // Checks a piece before it goes on the sheet; returns an error message or ''.
  function itemErr(it, f) {
    if (!(it.w > 0)) { f('IW').focus(); return 'وزن باید بیشتر از صفر باشد.'; }
    if (!it.wageSet) { f('IWage').focus(); return 'درصد اجرت را بنویسید (بدون اجرت: ۰).'; }
    if (it.wage < 0 || it.wage > 300) { f('IWage').focus(); return 'درصد اجرت درست به نظر نمی‌رسد.'; }
    if (it.bw < 0 || it.bw > 300) { f('IBw').focus(); return 'درصد اجرت بنکدار درست به نظر نمی‌رسد.'; }
    return '';
  }
  function itemHint(f, s, pr) {
    const it = readItem(f);
    if (!(it.w > 0)) { f('IHint').textContent = 'وزن را از ترازو بنویسید؛ مبلغ همین‌جا حساب می‌شود. این توضیح فقط روی صفحه است و چاپ نمی‌شود.'; return; }
    if (!it.wageSet) { f('IHint').textContent = 'درصد اجرت این قطعه را بنویسید (بدون اجرت: ۰).'; return; }
    f('IHint').innerHTML = `(وزن <b>${fa(it.w, 3)}</b> + اجرت ${fa(it.wage, 2)}٪ + ${fa(s.profit, 2)}٪ + ${fa(s.tax, 2)}٪) × قیمت گرم<br>= <b>${fa(C.effW(it.w, it.wage, s), 3)}</b> گرم × ${pr ? fa(pr) : '—'} = <b>${pr ? fa(C.newAmount(it, pr, s)) + ' تومان' : 'قیمت ندارد'}</b>`;
  }
  const setItem = (f, it) => { f('IName').value = it ? it.name : ''; f('IW').value = it ? it.w : ''; f('IWage').value = it ? it.wage : ''; f('IBw').value = it && it.bw ? it.bw : ''; };

  /* ---------------- new gold: cash sale and installment contract ---------------- */
  function SaleForm(p, inst) {
    const host = $(inst ? 'instNew' : 'v-sale');
    const what = inst ? 'قرارداد' : 'فاکتور';
    host.innerHTML = `<div class="sale"><div>
      ${inst ? `<div class="card edbar" id="${p}EdBar" hidden><div class="cardhd"><h3 id="${p}EdT"></h3><button class="ghost" id="${p}EdStop">انصراف از ویرایش</button></div>
        <p class="muted">قطعه اضافه یا کم کنید، یا وزن و اجرت را درست کنید. پرداخت‌های قبلی سر جایشان می‌مانند و مانده‌ی بدهی دوباره حساب می‌شود. قطعه‌ی تازه به قیمت امروز ثبت می‌شود.</p>
        <p class="pcnote" id="${p}EdPct"></p></div>
        <div class="card notice" id="${p}Merge" hidden></div>` : ''}
      ${custHtml(p, 'خریدار')}
      ${itemCard(p, 'افزودن قطعه طلا')}
      ${inst ? `<div class="card"><h3>پیش‌پرداخت و قسط‌ها</h3>
        <div class="two"><label id="${p}DownL">پیش‌پرداخت امروز (تومان)<input id="${p}Down" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="0"></label>
        <label>توضیح روی قرارداد<input id="${p}Note" autocomplete="off" placeholder="اختیاری"></label></div>
        <div class="two" id="${p}Sched"><label>قسط‌ها<select id="${p}Every"><option value="1">ماهانه</option><option value="2">هر ۲ ماه</option><option value="3">هر ۳ ماه</option><option value="0">بدون سررسید</option></select></label>
        <label>سررسید اولین قسط<input id="${p}Next" dir="ltr" autocomplete="off" placeholder="خالی: یک دوره بعد"></label></div>
        ${pmHtml(p, 'روش پیش‌پرداخت')}
        <p class="hint" id="${p}DHint"></p></div>` : `<div class="card"><h3>پرداخت</h3>
        <label>دریافت امروز از مشتری (تومان)<input id="${p}Got" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="خالی یعنی کل مبلغ"></label>
        ${pmHtml(p, 'روش پرداخت مشتری')}
        <p class="hint" id="${p}GHint"></p></div>`}
      <div class="row"><button class="pri big" id="${p}Save">ثبت ${what}</button><button class="ghost" id="${p}Clear">${what} خالی</button></div>
    </div><div class="sticky"><div class="pv" id="${p}Pv"></div></div></div>`;

    const f = id => $(p + id);
    let items = [], ed = null, editC = null;
    const pct = Pct(p, ['profit', 'tax'], () => render());
    const cust = Cust(p, () => render(), c => { if (!editC) pct.load(c); mergeHint(c); });
    const pm = PayM(p, () => render());
    // A contract keeps the percentages of the day it was made; pieces added later use them too.
    const ctSet = c => c.set || { profit: +S.profit, tax: +S.tax, round: S.round };
    const ps = () => (editC ? { ...S, ...ctSet(editC) } : { ...S, ...pct.get() });
    const setOf = () => { if (editC) return { ...ctSet(editC) }; const g = pct.get(); return { profit: g.profit, tax: g.tax, round: S.round }; };
    // The first installment date: typed (Jalali), or one period after today.
    function sched() {
      const every = +f('Every').value || 0, s = f('Next').value.trim();
      if (!every) return { every: 0 };
      if (!s) return { every, first: C.addMonthsJ(new Date(), every) };
      const d = C.parseJ(s);
      return d ? { every, first: d, next: d.toISOString() } : { every, bad: true };
    }
    // A piece keeps the price of the day it was added (installment edits); new pieces take today's.
    const priced = pr => items.map(it => ({ ...it, amount: it.p || pr ? C.newAmount(it, it.p || pr, ps()) : 0 }));
    function contractOf(pr) {
      const its = priced(pr), w = sum(its, it => it.w);
      return { items: its, p0: editC ? editC.p0 : pr, grams0: w, f: w ? C.instGrams0(its, ps()) / w : 1, amount0: sum(its, it => it.amount), set: setOf() };
    }
    function downInfo(k, pr) {
      const down = editC ? 0 : Math.round(num(f('Down').value));
      if (!(down > 0) || !pr || !k.grams0) return { down: 0, g: 0, rem: k.grams0 };
      const g = C.payGrams(k, down, pr, S);
      return { down, g, rem: Math.max(0, k.grams0 - g) };
    }
    const rowsOf = pr => priced(pr).map((it, i) => ({ name: it.name, sub: withAy(editC && it.t && dS(it.t) !== dS(editC.t) ? 'افزوده‌شده ' + dS(it.t) : ''), w: it.w, amount: it.amount, key: 'g' + i }));
    // A cash sale paid in part today: the rest is credit (نسیه), received later on the same invoice.
    const gotToday = total => { const v = inst ? '' : f('Got').value.trim(); return v === '' ? total : Math.min(total, Math.max(0, Math.round(num(v)))); };
    function doc() {
      const pr = price('n'), c = cust.get();
      if (!inst) {
        const rows = rowsOf(pr), total = sum(rows, r => r.amount || 0), got = gotToday(total), d = { title: TITLES.new, no: db.meta.seq + 1, t: new Date(), cust: c, rows, total, prices: pricesOf({ type: 'new', p: pr }) };
        return total && got < total ? Object.assign(d, creditPays({ t: d.t, amount: total, got0: got, rcv: [], pm: pm.get(got) })) : d;
      }
      const k = contractOf(pr), d = downInfo(k, pr);
      const tmp = { ...(editC || { no: db.meta.seq + 1, t: new Date().toISOString(), payments: [] }), ...k, cust: c, note: f('Note').value.trim(), code: '' };
      if (editC) tmp.tv = new Date().toISOString();
      else { const s = sched(); tmp.every = s.every; tmp.next = s.next; }
      if (!editC && d.down) tmp.payments = [{ amount: d.down, grams: d.g, t: tmp.t, down: true }];
      const out = docInst(tmp);
      out.rows = rowsOf(pr);
      return out;
    }
    function render() {
      itemHint(f, ps(), price('n'));
      if (inst) {
        const pr = price('n'), k = contractOf(pr), d = downInfo(k, pr);
        if (editC) {
          const paidG = C.instPaid(editC), left = k.grams0 - paidG;
          f('DHint').innerHTML = `کل بدهی پس از ذخیره <b>${fa(k.grams0, 3)}</b> گرم؛ تا حالا ${fa(paidG, 3)} گرم پرداخت شده؛ مانده <b>${left > -0.0005 ? fa(Math.max(0, left), 3) + ' گرم' : '<span class="err">کمتر از پرداخت‌شده‌ها</span>'}</b>.`;
        } else {
          const s = sched();
          f('DHint').innerHTML = (!items.length ? 'بدهی از وزن قطعه‌ها شروع می‌شود. پیش‌پرداخت به قیمت امروز و هر قسط به قیمت روز پرداخت از آن کم می‌شود.'
            : d.down ? `${fa(d.down)} تومان پیش‌پرداخت به قیمت امروز ← <b>${fa(d.g, 3)}</b> گرم کم می‌شود؛ بدهی می‌ماند <b>${fa(d.rem, 3)}</b> گرم.`
              : `بدهی اولیه: <b>${fa(k.grams0, 3)}</b> گرم طلا (معادل ${price('n') ? fa(k.amount0) : '—'} تومان امروز).`) +
            '<br>' + (s.bad ? '<span class="err">تاریخ سررسید را مثل ۱۴۰۵/۱۱/۱۵ بنویسید.</span>' : s.every ? `قسط‌ها ${everyTxt(s.every)}، اولین سررسید <b>${dS(s.first)}</b>.` : 'بدون سررسید؛ یادآوری قسط نمی‌شود.') +
            (d.down ? '<br>روش پیش‌پرداخت: ' + esc(pm.text(d.down)) : '');
        }
      }
      else {
        const total = sum(priced(price('n')), it => it.amount), got = gotToday(total);
        f('GHint').innerHTML = !total ? 'اگر مشتری همه‌ی پول را امروز نمی‌دهد، مبلغ امروز را بنویسید؛ بقیه نسیه می‌شود.'
          : got < total ? `جمع فاکتور ${fa(total)} تومان؛ امروز ${fa(got)} تومان.<br><b>${fa(total - got)}</b> تومان نسیه می‌ماند و در «کارهای باز ← نسیه» و پرونده‌ی مشتری می‌آید.`
            : `جمع فاکتور ${fa(total)} تومان، همه امروز؛ ${esc(pm.text(total))}.`;
      }
      paint(f('Pv'), doc(), { edit: true, empty: 'هنوز قطعه‌ای اضافه نشده. وزن و اجرت را در فرم بنویسید.' });
    }
    function clearEd() {
      ed = null;
      f('ItT').textContent = 'افزودن قطعه طلا';
      f('Add').textContent = 'افزودن به ' + what;
      f('Cancel').hidden = true;
      setItem(f, null);
    }
    function add() {
      const it = readItem(f), err = itemErr(it, f);
      if (err) { f('IHint').innerHTML = `<span class="err">${err}</span>`; return; }
      const x = { name: it.name, w: it.w, wage: it.wage, bw: it.bw || 0 };
      if (ed) items[ed.i] = { ...items[ed.i], ...x }; else items.push(x);
      clearEd();
      render();
      f('IName').focus();
    }
    function reset() {
      items = [];
      clearEd();
      if (inst) { f('Down').value = ''; f('Note').value = ''; f('Every').value = '1'; f('Next').value = ''; } else f('Got').value = '';
      pm.reset();
      cust.set(fileCust());
      pct.load(fileCust());
      mergeHint(fileCust());
    }
    // Installment contracts are edited in this same form. The customer and the percentages stay
    // as they were when the contract was made; the tab says which contract is open.
    function edit(c) {
      editC = c;
      items = c.items.map(it => ({ name: it.name, w: it.w, wage: it.wage, bw: it.bw || 0, p: it.p || c.p0, t: it.t || c.t }));
      clearEd();
      cust.set(custById(c.cid) || { id: c.cid, ...c.cust });
      cust.lock(true);
      pct.show(false);
      const s = ctSet(c);
      f('EdPct').textContent = `سود ${fa(s.profit, 2)}٪ و مالیات ${fa(s.tax, 2)}٪ از روز قرارداد ثابت است و برای قطعه‌های تازه هم همین حساب می‌شود. پیش‌پرداخت به قیمت روز قرارداد ثبت شده و هر قسط به قیمت روز پرداخت کم می‌شود.`;
      f('Note').value = c.note || '';
      f('Down').value = '';
      f('EdBar').hidden = false;
      f('EdT').textContent = 'ویرایش قرارداد شماره ' + fy(c.no) + '، ' + c.cust.name;
      for (const id of ['DownL', 'Sched', 'PmSel']) (id === 'PmSel' ? f(id).closest('.pmw') : f(id)).hidden = true;
      f('Merge').hidden = true;
      f('Save').textContent = 'ذخیره‌ی تغییرات قرارداد';
      f('Clear').hidden = true;
      render();
    }
    function stopEdit() {
      editC = null;
      cust.lock(false);
      pct.show(true);
      f('EdBar').hidden = true;
      for (const id of ['DownL', 'Sched', 'PmSel']) (id === 'PmSel' ? f(id).closest('.pmw') : f(id)).hidden = false;
      f('Save').textContent = 'ثبت قرارداد';
      f('Clear').hidden = false;
      reset();
    }
    // One contract per customer is easier to follow: offer to add the pieces to an open one.
    function mergeHint(cu) {
      if (!inst) return;
      const open = !editC && cu ? db.inst.filter(k => k.cid === cu.id && ['open', 'ready'].includes(instState(k))) : [];
      f('Merge').hidden = !open.length;
      f('Merge').innerHTML = open.map(k => `<p>این مشتری قرارداد باز شماره ${fy(k.no)} دارد (${esc(k.items.map(i => i.name).join('، '))}، مانده ${fa(C.instRemain(k), 3)} گرم). به‌جای قرارداد تازه، قطعه‌ها را به همان قرارداد اضافه کنید.</p><div class="row"><button class="pri" data-merge="${k.id}">افزودن به قرارداد شماره ${fy(k.no)}</button></div>`).join('');
    }
    async function saveEdit(c, cu, pr) {
      const k = contractOf(pr), ct = editC, now = new Date().toISOString(), paidG = C.instPaid(ct);
      if (dlvOf(ct)) return tell('ذخیره نشد', '<p>طلای این قرارداد تحویل شده است. اول رسید تحویل را باطل کنید.</p>');
      if (k.grams0 + 0.0005 < paidG) return tell('ذخیره نشد', `<p>وزن قطعه‌ها (${fa(k.grams0, 3)} گرم) از وزنی که تا حالا پرداخت شده (${fa(paidG, 3)} گرم) کمتر است.</p>`);
      if (!ct.vers) ct.vers = [{ t: ct.t, nid: ct.cust.nid, amount: ct.amount0, code: ct.code }];
      Object.assign(ct, { cid: cu.id, cust: c, items: k.items.map(it => ({ ...it, p: it.p || pr, t: it.t || now })), grams0: k.grams0, f: k.f, amount0: k.amount0, set: k.set, note: f('Note').value.trim() });
      // Each edit gets its own verification code; codes printed before it still verify as earlier versions.
      const v = { t: now, nid: c.nid, amount: ct.amount0 };
      v.code = await api.sign({ no: ct.no, t: v.t, nid: v.nid, amount: v.amount });
      ct.vers.push(v);
      ct.code = v.code;
      ct.tv = now;
      if (C.instRemain(ct) > 0) delete ct.closed; else if (!ct.closed) ct.closed = now;
      if (!(await persist())) return;
      stopEdit();
      saved(docInst(ct));
    }

    f('Add').onclick = add;
    f('Cancel').onclick = () => { clearEd(); render(); };
    for (const id of ['IName', 'IW', 'IWage', 'IBw']) {
      f(id).addEventListener('input', () => itemHint(f, ps(), price('n')));
      f(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    }
    if (!inst) f('Got').addEventListener('input', render);
    if (inst) {
      for (const id of ['Down', 'Note']) f(id).addEventListener('input', render);
      f('EdStop').onclick = () => { stopEdit(); render(); if (view === 'cust' && profId) renderInstMine(); };
      f('Merge').onclick = e => {
        const b = e.target.closest('[data-merge]');
        if (!b) return;
        const fresh = items.slice();
        edit(db.inst.find(x => x.id === b.dataset.merge));
        items.push(...fresh.map(it => ({ name: it.name, w: it.w, wage: it.wage, bw: it.bw })));
        render();
      };
    }
    f('Pv').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const key = b.dataset.ed ?? b.dataset.rm;
      if (key == null) return;
      const i = +key.slice(1);
      if (b.dataset.rm != null) { items.splice(i, 1); if (ed) clearEd(); render(); return; }
      ed = { i };
      setItem(f, items[i]);
      f('ItT').textContent = 'ویرایش ردیف ' + fa(i + 1);
      f('Add').textContent = 'ذخیره تغییرات ردیف';
      f('Cancel').hidden = false;
      itemHint(f, ps(), price('n'));
      f('IW').focus();
    });
    f('Clear').onclick = async () => {
      if (items.length && !(await ask({ title: what + ' خالی؟', body: '<p>قطعه‌ها و مشخصات خریدار پاک می‌شود.</p>', ok: 'پاک کن' }))) return;
      reset();
    };
    f('Save').onclick = async () => {
      if (ed) return toast('اول ویرایش ردیف را ذخیره یا لغو کنید.');
      if (readItem(f).w > 0 && !items.length) return toast('قطعه را با دکمه‌ی «افزودن» به ' + what + ' اضافه کنید.');
      if (!items.length) return toast('اول دست‌کم یک قطعه اضافه کنید.');
      const pr = price('n');
      if (items.some(it => !it.p) && !pr) return toast('قیمت طلای نو در دسترس نیست. روی قیمت در تابلوی بالا کلیک کنید و دستی بنویسید.');
      const s0 = inst && !editC ? sched() : null;
      if (s0 && s0.bad) { toast('تاریخ سررسید اولین قسط را مثل ۱۴۰۵/۱۱/۱۵ بنویسید.'); f('Next').focus(); return; }
      if (s0 && s0.next && new Date(s0.next) <= new Date()) { toast('سررسید اولین قسط باید بعد از امروز باشد.'); f('Next').focus(); return; }
      const payNow = inst ? (editC ? 0 : downInfo(contractOf(pr), pr).down) : gotToday(sum(priced(pr), it => it.amount));
      const pe = payNow ? pm.err(payNow) : '';
      if (pe) return toast(pe);
      if (items.some(it => !it.p) && !(await priceCheck(['n']))) return;
      const c = await cust.check();
      if (!c) return;
      const btn = f('Save');
      btn.disabled = true;
      try {
        const cu = upsertCust(c), set = setOf(), vp = valueP();
        if (!inst) {
          const its = priced(pr), amount = sum(its, it => it.amount);
          const got = gotToday(amount);
          const x = { id: uid(), type: 'new', cid: cu.id, cust: c, items: its, p: pr, vp, w: sum(its, it => it.w), amount, pf: C.saleProfit(its, pr, vp, set, amount), set, pm: pm.get(got) };
          if (got < amount) { x.got0 = got; x.rcv = []; }
          await stamp(x, c.nid, x.amount);
          db.tx.push(x);
          if (!(await persist())) return;
          reset();
          saved(docTx(x));
        } else if (editC) {
          await saveEdit(c, cu, pr);
        } else {
          const k = contractOf(pr), d = downInfo(k, pr);
          if (d.down >= k.amount0) return toast('پیش‌پرداخت به اندازه‌ی کل مبلغ است؛ فاکتور نقدی صادر کنید.');
          const ct = { id: uid(), cid: cu.id, cust: c, ...k, note: f('Note').value.trim(), payments: [], every: s0.every };
          if (s0.next) ct.next = s0.next;
          await stamp(ct, c.nid, ct.amount0);
          ct.items = ct.items.map(it => ({ ...it, p: pr, t: ct.t }));
          if (d.down) ct.payments.push({ id: uid(), no: ct.no, t: ct.t, code: ct.code, amount: d.down, p: pr, vp, grams: d.g, before: ct.grams0, rem: d.rem, down: true, pf: C.payProfit(ct, d.g, d.down, pr, vp), pm: pm.get(d.down) });
          db.inst.push(ct);
          if (!(await persist())) return;
          reset();
          saved(docInst(ct));
        }
      } finally { btn.disabled = false; }
    };

    const self = {
      render, setCust: c => cust.set(c), focus: () => f('IW').focus(),
      reset: () => (editC ? stopEdit() : reset()), dirty: () => !!(items.length || editC),
      edit: inst ? edit : null,
      editing: () => editC,
      reloadPct: () => { if (!editC) pct.load(custByNid(cust.get().nid)); }
    };
    forms.push(self);
    return self;
  }

  /* ---------------- exchange: old gold for new, on one invoice ---------------- */
  function ExchForm() {
    const p = 'xc', host = $('v-exch');
    host.innerHTML = `<div class="sale"><div>
      ${custHtml(p, 'مشتری')}
      <div class="card"><h3 id="${p}OT">طلای کهنه‌ی مشتری</h3>
        <label>شرح<input id="${p}OName" list="itemNames" autocomplete="off" placeholder="مثلاً النگوی کهنه"></label>
        <label>وزن روی ترازو<div class="lcd"><input id="${p}OW" inputmode="decimal" placeholder="0.000" autocomplete="off"><span>گرم</span></div></label>
        <p class="hint" id="${p}OHint"></p>
        <div class="row"><button class="pri" id="${p}OAdd">افزودن طلای کهنه</button><button class="ghost" id="${p}OCancel" hidden>انصراف از ویرایش</button></div></div>
      ${itemCard(p, 'طلای نو برای مشتری')}
      <div class="card"><h3>پرداخت مابه‌التفاوت</h3>
        ${pmHtml(p, 'روش پرداخت')}
        <label id="${p}PaidL" hidden>پرداخت امروز به مشتری (تومان)<input id="${p}Paid" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="خالی یعنی کل مبلغ"></label>
        <p class="hint" id="${p}NHint"></p></div>
      <div class="row"><button class="pri big" id="${p}Save">ثبت معاوضه</button><button class="ghost" id="${p}Clear">فاکتور خالی</button></div>
    </div><div class="sticky"><div class="pv" id="${p}Pv"></div></div></div>`;
    const f = id => $(p + id);
    let news = [], olds = [], ed = null;
    const pct = Pct(p, ['exch', 'profit', 'tax'], () => render());
    const cust = Cust(p, () => render(), c => pct.load(c));
    const pm = PayM(p, () => render());
    // When the old gold is worth more, the shop pays the difference: all today, or part now and the rest later.
    const paidToday = owe => { const v = f('Paid').value.trim(); return v === '' ? owe : Math.min(owe, Math.max(0, Math.round(num(v)))); };
    const ps = () => ({ ...S, ...pct.get() });
    // Old gold is taken at the exchange price: the board price less the exchange percentage.
    const pe = () => { const n = price('n'); return n ? Math.round(n * (1 - pct.get().exch / 100)) : 0; };
    const pricedNew = pr => news.map(it => ({ ...it, amount: pr ? C.newAmount(it, pr, ps()) : 0 }));
    const pricedOld = () => { const e = pe(); return olds.map(o => ({ ...o, amount: e ? C.usedAmount(o.w, e, S) : 0 })); };
    function doc() {
      const pr = price('n'), N = pricedNew(pr), O = pricedOld(), aOut = sum(N, x => x.amount), aIn = sum(O, x => x.amount), net = aOut - aIn;
      const x = { type: 'exch', no: db.meta.seq + 1, t: new Date(), cust: cust.get(), items: N, olds: O, p: pr, amountOut: aOut, amountIn: aIn, amount: net, pm: pm.get(net) };
      if (net < 0 && N.length && O.length) { const pd = paidToday(-net); if (pd < -net) { x.paid0 = pd; x.pm = pm.get(pd); } }
      const d = docExch(x);
      d.rows = [...N.map((it, i) => ({ name: it.name, sub: AY, w: it.w, amount: it.amount, key: 'n' + i })), ...O.map((o, i) => ({ name: o.name, sub: withAy('طلای دریافتی از مشتری'), w: o.w, amount: o.amount, neg: true, key: 'o' + i }))];
      if (!N.length && !O.length) { d.sums = []; d.extra = []; d.table = null; }
      return d;
    }
    function payHintX() {
      const pr = price('n'), net = sum(pricedNew(pr), x => x.amount) - sum(pricedOld(), x => x.amount), owe = net < 0 && news.length && olds.length;
      f('PaidL').hidden = !owe;
      if (!news.length || !olds.length || !pr) { f('NHint').textContent = 'وقتی طلای کهنه و نو هر دو اضافه شد، مابه‌التفاوت این‌جا حساب می‌شود.'; return; }
      if (!owe) { f('NHint').innerHTML = net ? `مشتری <b>${fa(net)}</b> تومان می‌پردازد.` : 'مابه‌التفاوتی نیست.'; return; }
      const pd = paidToday(-net);
      f('NHint').innerHTML = `مغازه <b>${fa(-net)}</b> تومان به مشتری می‌دهد.` + (pd < -net ? `<br>پرداخت امروز ${fa(pd)} تومان؛ <b>${fa(-net - pd)}</b> تومان بعداً با «پرداخت به مشتری» در برگه‌های پایین پرونده ثبت می‌شود.` : '');
    }
    function oldHint() {
      const w = num(f('OW').value), e = pe();
      f('OHint').innerHTML = w > 0 ? `وزن <b>${fa(w, 3)}</b> گرم × قیمت معاوضه (قیمت تابلو منهای ${fa(pct.get().exch, 2)}٪) ${e ? fa(e) : '—'} = <b>${e ? fa(C.usedAmount(w, e, S)) + ' تومان' : 'قیمت ندارد'}</b>`
        : `طلای کهنه به قیمت معاوضه حساب می‌شود: قیمت تابلو منهای ${fa(pct.get().exch, 2)}٪ = ${e ? fa(e) + ' تومان هر گرم' : '—'}. فقط روی صفحه، چاپ نمی‌شود.`;
    }
    function render() {
      itemHint(f, ps(), price('n'));
      oldHint();
      payHintX();
      paint(f('Pv'), doc(), { edit: true, empty: 'طلای کهنه‌ی مشتری و طلای نو را در فرم اضافه کنید.' });
    }
    function clearEd() {
      ed = null;
      f('ItT').textContent = 'طلای نو برای مشتری'; f('Add').textContent = 'افزودن طلای نو'; f('Cancel').hidden = true; setItem(f, null);
      f('OT').textContent = 'طلای کهنه‌ی مشتری'; f('OAdd').textContent = 'افزودن طلای کهنه'; f('OCancel').hidden = true; f('OName').value = ''; f('OW').value = '';
    }
    function addNew() {
      const it = readItem(f), err = itemErr(it, f);
      if (err) { f('IHint').innerHTML = `<span class="err">${err}</span>`; return; }
      const x = { name: it.name, w: it.w, wage: it.wage, bw: it.bw || 0 };
      if (ed && ed.k === 'n') news[ed.i] = x; else news.push(x);
      clearEd(); render(); f('IName').focus();
    }
    function addOld() {
      const w = num(f('OW').value);
      if (!(w > 0)) { f('OHint').innerHTML = '<span class="err">وزن طلای کهنه را بنویسید.</span>'; f('OW').focus(); return; }
      const o = { name: normFa(f('OName').value) || 'طلای کهنه', w };
      if (ed && ed.k === 'o') olds[ed.i] = o; else olds.push(o);
      clearEd(); render(); f('OName').focus();
    }
    function reset() { news = []; olds = []; clearEd(); f('Paid').value = ''; pm.reset(); cust.set(fileCust()); pct.load(fileCust()); }
    f('Paid').addEventListener('input', render);
    f('Add').onclick = addNew;
    f('Cancel').onclick = () => { clearEd(); render(); };
    f('OAdd').onclick = addOld;
    f('OCancel').onclick = () => { clearEd(); render(); };
    for (const id of ['IName', 'IW', 'IWage', 'IBw']) {
      f(id).addEventListener('input', () => itemHint(f, ps(), price('n')));
      f(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addNew(); } });
    }
    for (const id of ['OName', 'OW']) {
      f(id).addEventListener('input', oldHint);
      f(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addOld(); } });
    }
    f('Pv').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const key = b.dataset.ed ?? b.dataset.rm;
      if (key == null) return;
      const k = key[0], i = +key.slice(1);
      if (b.dataset.rm != null) { (k === 'n' ? news : olds).splice(i, 1); if (ed) clearEd(); render(); return; }
      ed = { k, i };
      if (k === 'n') { setItem(f, news[i]); f('ItT').textContent = 'ویرایش طلای نو'; f('Add').textContent = 'ذخیره تغییرات'; f('Cancel').hidden = false; f('IW').focus(); }
      else { f('OName').value = olds[i].name; f('OW').value = olds[i].w; f('OT').textContent = 'ویرایش طلای کهنه'; f('OAdd').textContent = 'ذخیره تغییرات'; f('OCancel').hidden = false; f('OW').focus(); }
    });
    f('Clear').onclick = async () => {
      if ((news.length || olds.length) && !(await ask({ title: 'فاکتور معاوضه خالی؟', body: '<p>طلای کهنه، طلای نو و مشخصات مشتری پاک می‌شود.</p>', ok: 'پاک کن' }))) return;
      reset();
    };
    f('Save').onclick = async () => {
      if (ed) return toast('اول ویرایش ردیف را ذخیره یا لغو کنید.');
      if (!olds.length) return toast('طلای کهنه‌ی مشتری را اضافه کنید. اگر فقط فروش است، از زیرسربرگ «طلای نو» استفاده کنید.');
      if (!news.length) return toast('طلای نو را اضافه کنید. اگر فقط خرید است، از زیرسربرگ «دست دوم» استفاده کنید.');
      const pr = price('n');
      if (!pr) return toast('قیمت طلای نو در دسترس نیست. روی قیمت در تابلوی بالا کلیک کنید و دستی بنویسید.');
      const net0 = sum(pricedNew(pr), x => x.amount) - sum(pricedOld(), x => x.amount), now0 = net0 < 0 ? paidToday(-net0) : net0;
      const pe0 = now0 ? pm.err(now0) : '';
      if (pe0) return toast(pe0);
      if (!(await priceCheck(['n']))) return;
      const c = await cust.check();
      if (!c) return;
      const btn = f('Save');
      btn.disabled = true;
      try {
        const cu = upsertCust(c), g = pct.get(), set = { profit: g.profit, tax: g.tax, round: S.round }, vp = valueP();
        const N = pricedNew(pr), O = pricedOld(), aOut = sum(N, x => x.amount), aIn = sum(O, x => x.amount), wIn = sum(O, x => x.w), net = aOut - aIn;
        const x = { id: uid(), type: 'exch', cid: cu.id, cust: c, items: N, olds: O, p: pr, pe: pe(), xpct: g.exch, set, w: sum(N, it => it.w), wIn, amountOut: aOut, amountIn: aIn, amount: net, vp, pf: C.exchProfit(N, pr, vp, set, aOut, wIn, aIn) };
        const today = net < 0 ? paidToday(-net) : net;
        x.pm = pm.get(today);
        if (net < 0 && today < -net) { x.paid0 = today; x.pays = []; }
        await stamp(x, c.nid, x.amount);
        db.tx.push(x);
        if (!(await persist())) return;
        reset();
        saved(docTx(x));
      } finally { btn.disabled = false; }
    };
    const self = { render, reset, dirty: () => !!(news.length || olds.length), setCust: c => cust.set(c), reloadPct: () => pct.load(custByNid(cust.get().nid)) };
    forms.push(self);
    return self;
  }

  /* ---------------- second-hand and melted gold ---------------- */
  // Where gold bought from a customer goes, and (melted gold sold) where it comes from:
  // the choice is made on the sheet itself; the colleague's account changes with it.
  const FATE_L = { shop: 'در مغازه می‌ماند', kifi: 'به کیفی', peer: 'به همکار آبشده‌کار' };
  function TradeForm(type) {
    const melt = type === 'melt', p = melt ? 'ml' : 'us';
    const host = $('v-' + type);
    host.innerHTML = `<div class="sale"><div>
      <div class="card"><h3>${melt ? 'طلای آبشده' : 'طلای دست دوم'}</h3>
        <div class="seg" id="${p}Dir"><button data-d="buy" aria-pressed="true">خرید از مشتری</button><button data-d="sell" aria-pressed="false">فروش به مشتری</button></div></div>
      ${custHtml(p, 'طرف معامله')}
      <div class="card"><h3>وزن</h3>
        <label>شرح<input id="${p}Desc" ${melt ? '' : 'list="itemNames"'} autocomplete="off" placeholder="${melt ? 'طلای آبشده' : 'مثلاً النگوی شکسته'}"></label>
        <label>وزن روی ترازو<div class="lcd"><input id="${p}W" inputmode="decimal" placeholder="0.000" autocomplete="off"><span>گرم</span></div></label>
        ${melt ? `<label>عیار<input id="${p}Ayar" inputmode="numeric" dir="ltr" autocomplete="off" value="750"></label>` : ''}</div>
      <div class="card" id="${p}FateC"><h3>این طلا کجا می‌رود؟</h3>
        <div class="seg" id="${p}Fate">${Object.entries(FATE_L).map(([k, l]) => `<button data-f="${k}" aria-pressed="${k === 'shop'}">${l}</button>`).join('')}</div>
        <label id="${p}FPeerL" hidden><span id="${p}FPeerT"></span><select id="${p}FPeer"></select></label></div>
      ${melt ? `<div class="card" id="${p}SrcC" hidden><h3>این آبشده از کجا می‌آید؟</h3>
        <div class="seg" id="${p}Src"><button data-s="shop" aria-pressed="true">از موجودی مغازه</button><button data-s="peer" aria-pressed="false">خرید از همکار</button></div>
        <div id="${p}SrcP" hidden>
          <label>همکار<select id="${p}SPeer"></select></label>
          ${mzHtml(p + 'SMz', p + 'SP', 'مظنه‌ی همکار، استعلام امروز (تومان)', 'یا قیمت هر گرم ۷۵۰ همکار (تومان)', true)}
          <div class="seg" id="${p}SLater"><button data-l="1" aria-pressed="true">پول همکار بعداً، به حسابش</button><button data-l="0" aria-pressed="false">پول همکار همین حالا</button></div>
          <div id="${p}SKPmW" hidden>${pmHtml(p + 'k', 'روش پرداخت به همکار')}</div></div></div>` : ''}
      <div class="card"><h3 id="${p}PayT">پرداخت</h3>
        <label id="${p}PaidL">پرداخت امروز به فروشنده (تومان)<input id="${p}Paid" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="خالی یعنی کل مبلغ"></label>
        <div id="${p}KeepW" hidden><span class="lbl">تحویل طلا</span><div class="seg" id="${p}Keep"><button data-k="0" aria-pressed="true">به مشتری تحویل شد</button><button data-k="1" aria-pressed="false">${melt ? 'در حساب طلایی مشتری بماند' : 'امانت در مغازه می‌ماند'}</button></div></div>
        ${melt ? `<div id="${p}SNdW" hidden><span class="lbl">آبشده‌ی خریده از همکار</span><div class="seg" id="${p}SNd"><button data-n="0" aria-pressed="true">تحویل گرفتم</button><button data-n="1" aria-pressed="false">نزد همکار ماند</button></div></div>` : ''}
        ${pmHtml(p, 'روش پرداخت')}
        <p class="muted" id="${p}ByNote" hidden></p></div>
      <p class="hint" id="${p}Hint"></p>
      <div class="row"><button class="pri big" id="${p}Save">ثبت</button><button class="ghost" id="${p}Clear">پاک کردن فرم</button></div>
    </div><div class="sticky"><div class="pv" id="${p}Pv"></div></div></div>`;

    const f = id => $(p + id);
    let dir = 'buy', keep = false, fate = 'shop', src = 'shop', sLater = true, sNd = false, peerKey = null, spSel = null;
    const fpSel = { kifi: null, peer: null };
    const pct = Pct(p, melt ? ['melt'] : ['usedBuy', 'profit', 'tax', 'melt'], () => render());
    const cust = Cust(p, () => render(), c => pct.load(c));
    const pm = PayM(p, () => render());
    const kpm = melt ? PayM(p + 'k', () => render()) : null;
    const slink = melt ? mzLink(f('SMz'), f('SP'), () => render()) : null;
    // The colleague lists follow the colleagues tab. A کیفی is offered first for «به کیفی», a colleague for the others.
    function syncPeers() {
      const key = db.peers.map(x => x.id + x.name + x.kind).join('|');
      if (key !== peerKey) {
        peerKey = key;
        const opts = db.peers.map(x => `<option value="${x.id}">${esc(x.name)}${x.kind ? ' (' + esc(x.kind) + ')' : ''}</option>`).join('');
        f('FPeer').innerHTML = opts;
        if (melt) f('SPeer').innerHTML = opts;
      }
      const has = (sel, v) => !!v && [...sel.options].some(o => o.value === v);
      const pref = kifi => (db.peers.find(x => (x.kind === 'کیفی') === kifi) || db.peers[0] || {}).id || '';
      if (fate !== 'shop') f('FPeer').value = has(f('FPeer'), fpSel[fate]) ? fpSel[fate] : pref(fate === 'kifi');
      if (melt) f('SPeer').value = has(f('SPeer'), spSel) ? spSel : pref(false);
    }
    function calc() {
      const w = num(f('W').value), g = pct.get(), buy = dir === 'buy';
      const fp = buy && fate !== 'shop' ? f('FPeer').value : '';
      const r = { w, buy, fate: fp ? fate : 'shop', fp };
      if (!melt) {
        const n = price('n');
        // To a melted-gold dealer: the dealer's price for it (at 745 and the board price), less the shop's margin.
        if (r.fate === 'peer') {
          const ayar = +S.peerAyar || 745, fpk = n && w > 0 ? C.fatePeer(w, ayar, n, g.melt, S) : null;
          return { ...r, pr: n, ayar, pct: g.melt, fpk, amount: fpk ? fpk.A : 0 };
        }
        const pr = buy ? (n ? Math.round(n * (1 - g.usedBuy / 100)) : 0) : price('u');
        // Selling: no wage, but the shop's profit% and second% on the second-hand price, like new gold.
        const set = { profit: g.profit, tax: g.tax, round: S.round };
        return { ...r, pr, set, amount: !pr ? 0 : buy ? C.usedAmount(w, pr, S) : C.usedSellAmount(w, pr, set) };
      }
      const ayar = num(f('Ayar').value) || 750, pc = g.melt;
      // Sold from a colleague's melted gold: at the colleague's gram price plus the shop's margin.
      const sp = !buy && src === 'peer' ? slink.get() : null, spid = sp ? f('SPeer').value : '';
      const pr = sp ? sp.p : price('m');
      const o = { ...r, pr, ayar, pct: pc, eff: C.meltEff(w, ayar, pc, dir), amount: pr ? C.meltAmount(w, ayar, pc, dir, pr, S) : 0 };
      if (r.fate === 'peer' && pr && w > 0) { o.fpk = C.fatePeer(w, ayar, pr, pc, S); o.amount = o.fpk.A; }
      if (sp) Object.assign(o, { src: spid, smz: sp.mz, cost: Math.round(C.w750(w, ayar) * pr) });
      return o;
    }
    // What is paid to the seller today: the whole amount unless a smaller sum is typed; nothing when a colleague pays.
    const paidToday = k => { if (k.fate === 'peer') return 0; const v = f('Paid').value.trim(); return dir !== 'buy' || v === '' ? k.amount : Math.min(k.amount, Math.max(0, Math.round(num(v)))); };
    function doc() {
      const k = calc(), buy = dir === 'buy';
      const desc = normFa(f('Desc').value) || (melt ? 'طلای آبشده' : 'طلای دست دوم');
      const d = {
        title: TITLES[type + '-' + dir], no: db.meta.seq + 1, t: new Date(), cust: cust.get(), whoLbl: buy ? 'فروشنده' : 'خریدار',
        rows: k.w > 0 ? [{ name: desc, sub: melt ? 'عیار ' + fa(k.ayar) : AY, w: k.w, amount: k.amount }] : [],
        prices: k.w > 0 ? pricesOf({ type, dir, w: k.w, ayar: k.ayar, amount: k.amount, p: !melt && k.fate === 'peer' ? Math.round(k.amount / k.w) : k.pr }) : [],
        total: k.w > 0 ? k.amount : 0, totalLabel: 'جمع کل'
      };
      const pd = paidToday(k);
      if (buy) Object.assign(d, laterPays({ t: d.t, dir, amount: d.total, paid0: k.w > 0 && pd < k.amount && k.fate !== 'peer' ? pd : undefined, pays: [], pm: pm.get(pd), by: k.fate === 'peer' ? k.fp : undefined }));
      else if (k.w > 0) {
        d.extra = [['روش پرداخت', pm.text(k.amount)]];
        if (keep) { d.extra.push(['تحویل طلا', melt ? 'نزد فروشگاه، در حساب طلایی خریدار' : 'امانت نزد فروشگاه']); d.note = melt ? GOLD_NOTE : KEEP_NOTE; }
      }
      return d;
    }
    // The working out, on screen only: the sum, then what happens to the colleague's account and to the shop.
    function hintHtml(k) {
      const buy = dir === 'buy', h = [], who = k.fp ? esc(peerName(k.fp)) : '';
      if (!(k.w > 0)) return 'وزن را از ترازو بنویسید. این توضیح فقط روی صفحه است و چاپ نمی‌شود.';
      if (buy && fate !== 'shop' && !k.fp) h.push('<span class="err">هنوز همکار یا کیفی‌ای ثبت نشده. اول در سربرگ «همکاران» اضافه کنید.</span>');
      if (k.fate === 'peer') {
        if (!k.fpk) return h.concat(`قیمت ${melt ? PK.m : PK.n} در دسترس نیست. روی آن در تابلوی بالا کلیک کنید و دستی بنویسید.`).join('<br>');
        const g7 = C.w750(k.w, k.ayar);
        h.push(`ارزش نزد ${who}: ${fa(k.w, 3)} گرم × عیار ${fa(k.ayar)} ÷ ۷۵۰ = ${fa(g7, 3)} گرم × ${melt ? 'قیمت آبشده' : 'قیمت طلای نو'} ${fa(k.pr)} = <b>${fa(k.fpk.V)}</b> تومان`);
        h.push(`منهای ${fa(k.pct, 2)}٪ سود مغازه = <b>${fa(k.fpk.A)}</b> تومان، که ${who} به فروشنده می‌دهد.`);
        h.push(`<b>${fa(k.fpk.m)}</b> تومان سود مغازه، طلب ما از ${who}. صندوق و موجودی مغازه تغییر نمی‌کند.`);
        return h.join('<br>');
      }
      if (!melt && !buy) h.push(`(وزن ${fa(k.w, 3)} + ${fa(k.set.profit, 2)}٪ سود + ${fa(k.set.tax, 2)}٪ مالیات) = <b>${fa(C.effW(k.w, 0, k.set), 3)}</b> گرم، بدون اجرت<br>× قیمت فروش دست دوم ${k.pr ? fa(k.pr) : '—'} = <b>${k.pr ? fa(k.amount) + ' تومان' : 'قیمت ندارد'}</b>`);
      else if (!melt) h.push(`وزن <b>${fa(k.w, 3)}</b> گرم × قیمت خرید دست دوم (طلای نو منهای ${fa(pct.get().usedBuy, 2)}٪) ${k.pr ? fa(k.pr) : '—'} = <b>${k.pr ? fa(k.amount) + ' تومان' : 'قیمت ندارد'}</b>`);
      else if (k.src != null) h.push(k.pr ? `${slink.get().mz ? `مظنه‌ی همکار ${fa(slink.get().mz)} ÷ ۴٫۳۳۱۸ = هر گرم ${fa(Math.round(k.pr))}؛ ` : ''}وزن ${fa(k.w, 3)} × (عیار ${fa(k.ayar)} ÷ ۷۵۰) + ${fa(k.pct, 2)}٪ سود = <b>${fa(k.eff, 3)}</b> گرم × ${fa(Math.round(k.pr))} = <b>${fa(k.amount)} تومان</b>`
        : 'مظنه یا قیمت هر گرم آبشده را از همکار بپرسید و بنویسید.');
      else h.push(`وزن ${fa(k.w, 3)} × (عیار ${fa(k.ayar)} ÷ ۷۵۰) ${dir === 'sell' ? '+' : '−'} ${fa(k.pct, 2)}٪ سود = <b>${fa(k.eff, 3)}</b> گرم ۷۵۰<br>× ${k.pr ? fa(k.pr) + ` (هر گرم؛ مظنه ${fa(mzNow())})` : '—'} = <b>${k.pr ? fa(k.amount) + ' تومان' : 'قیمت ندارد'}</b>`);
      if (buy && k.amount) { const pd = paidToday(k); if (pd < k.amount) h.push(`امروز ${fa(pd)} تومان پرداخت می‌شود؛ <b>${fa(k.amount - pd)}</b> تومان طلب فروشنده می‌ماند (در «کارهای باز»).`); }
      if (k.fate === 'kifi') {
        const g7 = C.fateG(k.w, melt ? k.ayar : +S.peerAyar || 745);
        h.push(melt ? `به ${who}: <b>${fa(g7, 3)}</b> گرم ۷۵۰ طلب طلای ما از ${who}، که با جنس نو صاف می‌شود.`
          : `به ${who}: ${fa(k.w, 3)} گرم × عیار ${fa(+S.peerAyar || 745)} ÷ ۷۵۰ = <b>${fa(g7, 3)}</b> گرم ۷۵۰ طلب طلای ما از ${who}، که با جنس نو صاف می‌شود.`);
        const n = price('n'), vp = valueP();
        if (k.amount && vp) h.push(`<span class="muted">سود ${sgf(melt ? C.w750(k.w, k.ayar) * vp - k.amount : C.usedAt({ w: k.w, ayar: +S.peerAyar || 745 }) * (n || vp) - k.amount)} تومان؛ چاپ نمی‌شود</span>`);
      }
      if (k.src) {
        const w7 = C.w750(k.w, k.ayar);
        if (k.pr) h.push(`خرید از ${esc(peerName(k.src))}: ${fa(w7, 3)} گرم × ${fa(Math.round(k.pr))} = <b>${fa(k.cost)}</b> تومان، ${sLater ? 'بدهی ما به همکار' : 'همین حالا به همکار پرداخت می‌شود'}${keep && sNd ? '؛ آبشده نزد همکار می‌ماند' : ''}. <span class="muted">سود ${sgf(k.amount - k.cost)} تومان؛ چاپ نمی‌شود</span>`);
        const pm0 = price('m');
        if (k.pr && pm0 && Math.abs(k.pr - pm0) / pm0 > 0.15) h.push('<span class="err">قیمت همکار با قیمت آبشده‌ی تابلو خیلی فرق دارد؛ دوباره نگاه کنید.</span>');
      }
      if (!buy && keep) h.push(melt ? `${fa(C.w750(k.w, k.ayar), 3)} گرم ۷۵۰ به حساب طلایی مشتری اضافه می‌شود. تحویل از زیرسربرگ «حساب طلایی»، یک‌جا یا بخش‌بخش.`
        : 'طلا امانت نزد مغازه می‌ماند و تا تحویل جزو موجودی است. تحویل با «تحویل امانت» در پایین پرونده.');
      return h.join('<br>');
    }
    function render() {
      syncPeers();
      const k = calc(), buy = dir === 'buy', byPeer = k.fate === 'peer';
      pct.only(melt ? ['melt'] : buy ? (fate === 'peer' ? ['melt'] : ['usedBuy']) : ['profit', 'tax']);
      f('FateC').hidden = !buy;
      for (const b of f('Fate').children) b.setAttribute('aria-pressed', String(b.dataset.f === fate));
      f('FPeerL').hidden = fate === 'shop';
      f('FPeerT').textContent = fate === 'kifi' ? 'کدام کیفی؟' : 'کدام همکار؟';
      f('PayT').textContent = buy ? 'پرداخت به فروشنده' : 'دریافت و تحویل';
      f('PaidL').hidden = !buy || byPeer;
      pm.show(!byPeer);
      f('ByNote').hidden = !byPeer;
      if (byPeer) f('ByNote').textContent = 'پول فروشنده را ' + peerName(k.fp) + ' مستقیم به او می‌دهد. نام همکار روی رسید چاپ نمی‌شود.';
      f('KeepW').hidden = buy;
      if (melt) {
        f('SrcC').hidden = buy;
        for (const b of f('Src').children) b.setAttribute('aria-pressed', String(b.dataset.s === src));
        f('SrcP').hidden = src !== 'peer';
        for (const b of f('SLater').children) b.setAttribute('aria-pressed', String((b.dataset.l === '1') === sLater));
        for (const b of f('SNd').children) b.setAttribute('aria-pressed', String((b.dataset.n === '1') === sNd));
        f('SNdW').hidden = buy || src !== 'peer' || !keep;
        f('SKPmW').hidden = sLater;
      }
      f('Hint').innerHTML = hintHtml(k);
      paint(f('Pv'), doc(), { empty: 'وزن را در فرم بنویسید.' });
    }
    const setKeep = v => { keep = v; for (const x of f('Keep').children) x.setAttribute('aria-pressed', String(x.dataset.k === (v ? '1' : '0'))); };
    function reset() {
      f('W').value = ''; f('Desc').value = ''; f('Paid').value = '';
      if (melt) { f('Ayar').value = 750; src = 'shop'; sNd = false; kpm.reset(); }
      fate = 'shop';
      setKeep(false);
      pm.reset();
      cust.set(fileCust());
      pct.load(fileCust());
    }
    const seg = (id, fn) => { f(id).onclick = e => { const b = e.target.closest('button'); if (b) { fn(b); render(); } }; };
    seg('Dir', b => { dir = b.dataset.d; for (const x of f('Dir').children) x.setAttribute('aria-pressed', String(x === b)); });
    seg('Keep', b => setKeep(b.dataset.k === '1'));
    seg('Fate', b => { fate = b.dataset.f; });
    f('FPeer').addEventListener('change', () => { if (fate !== 'shop') fpSel[fate] = f('FPeer').value; render(); });
    if (melt) {
      seg('Src', b => { src = b.dataset.s; });
      seg('SLater', b => { sLater = b.dataset.l === '1'; });
      seg('SNd', b => { sNd = b.dataset.n === '1'; });
      f('SPeer').addEventListener('change', () => { spSel = f('SPeer').value; render(); });
    }
    for (const id of melt ? ['Desc', 'W', 'Ayar', 'Paid'] : ['Desc', 'W', 'Paid']) f(id).addEventListener('input', render);
    f('Clear').onclick = () => { reset(); render(); };
    f('Save').onclick = async () => {
      const k = calc(), buy = dir === 'buy';
      if (!(k.w > 0)) { toast('وزن را بنویسید.'); f('W').focus(); return; }
      if (buy && fate !== 'shop' && !k.fp) return toast('همکار یا کیفی را انتخاب کنید. اگر نیست، اول در سربرگ «همکاران» اضافه کنید.');
      if (k.src === '') return toast('همکاری را که آبشده را از او می‌خرید انتخاب کنید. اگر نیست، اول در سربرگ «همکاران» اضافه کنید.');
      if (k.src != null && !k.pr) { toast('مظنه یا قیمت هر گرم همکار را بنویسید.'); f('SMz').focus(); return; }
      if (!k.pr) return toast(`قیمت ${melt ? PK.m : dir === 'buy' ? PK.b : PK.u} در دسترس نیست. روی ${!melt && dir === 'buy' ? 'قیمت طلای نو' : 'همین قیمت'} در تابلوی بالا کلیک کنید و دستی بنویسید.`);
      if (melt && (k.ayar < 300 || k.ayar > 1000)) { toast('عیار باید بین ۳۰۰ و ۱۰۰۰ باشد.'); f('Ayar').focus(); return; }
      const pe0 = (k.fate === 'peer' ? '' : pm.err(paidToday(k))) || (k.src && !sLater ? kpm.err(k.cost) : '');
      if (pe0) return toast(pe0);
      if (!(await priceCheck(k.src ? [] : [melt ? 'm' : dir === 'buy' ? 'n' : 'u']))) return;
      const pm0 = price('m');
      if (k.src && pm0 && Math.abs(k.pr - pm0) / pm0 > 0.15 && !(await ask({ title: 'قیمت درست است؟', body: `<p>قیمت همکار هر گرم ${fa(Math.round(k.pr))} تومان نوشته شده، ولی آبشده‌ی تابلو هر گرم ${fa(pm0)} تومان است.</p>`, ok: 'درست است، ثبت کن', cancel: 'برمی‌گردم' }))) return;
      const c = await cust.check();
      if (!c) return;
      const btn = f('Save');
      btn.disabled = true;
      try {
        const cu = upsertCust(c), desc = normFa(f('Desc').value), vp = valueP();
        const g = melt ? C.w750(k.w, k.ayar) : k.w;
        // Profit: the money received (or minus the money paid) against the value of the gold that left (or came in).
        // Passed on to a dealer, it is the shop's margin; sold from a colleague's gold, the price less the colleague's.
        const pf = k.fate === 'peer' ? k.fpk.pf : k.src ? C.tradeProfit(0, 0, k.amount - k.cost, vp)
          : !melt && !buy ? C.usedSellProfit(k.w, k.pr, vp, k.set, k.amount) : C.tradeProfit(buy ? g : 0, buy ? 0 : g, buy ? -k.amount : k.amount, vp);
        const x = melt
          ? { id: uid(), type: 'melt', dir, cid: cu.id, cust: c, desc, w: k.w, ayar: k.ayar, pct: k.pct, w750: g, p: k.pr, vp, amount: k.amount, pf }
          : { id: uid(), type: 'used', dir, cid: cu.id, cust: c, desc, w: k.w, p: k.fate === 'peer' ? Math.round(k.amount / k.w) : k.pr, vp, amount: k.amount, pf, ...(buy ? {} : { set: { profit: k.set.profit, tax: k.set.tax } }) };
        const pd = paidToday(k);
        if (buy && k.fate !== 'peer' && pd < k.amount) { x.paid0 = pd; x.pays = []; }
        if (!buy && keep) x.keep = true;
        if (k.fate !== 'peer') x.pm = pm.get(pd);
        if (k.fate !== 'shop') {
          Object.assign(x, { fate: k.fate, fp: k.fp });
          if (k.fate === 'peer') Object.assign(x, { by: k.fp, V: k.fpk.V, fpct: k.pct, fbp: k.pr, ...(melt ? {} : { fay: k.ayar }) });
        }
        if (k.src) Object.assign(x, { src: k.src, pc: k.pr, cost: k.cost, later: sLater, ...(k.smz ? { mz: k.smz } : {}), ...(keep && sNd ? { nd: true } : {}) });
        await stamp(x, c.nid, x.amount);
        // The colleague's side, linked to the sheet: voiding the sheet voids it too.
        const note = TITLES[kindOf(x)] + ' شماره ' + fy(x.no) + '، ' + c.name, g3 = Math.round(g * 1000) / 1000;
        let e = null;
        if (x.fate === 'kifi') {
          const t = melt ? 'giveGold' : 'giveUsed', v = melt ? { w: g3 } : { w: k.w, ayar: +S.peerAyar || 745, bp: price('n'), asGold: true };
          e = { id: uid(), pid: k.fp, t: x.t, type: t, v, ...C.ledgerEntry(t, v), note, gid: x.id };
          if (!melt) { e.vp = vp; e.pf = C.peerProfit(t, v, vp); }
        } else if (x.fate === 'peer') {
          const v = { w: melt ? g3 : k.w, m: k.fpk.m, V: k.fpk.V, paid: k.fpk.A };
          e = { id: uid(), pid: k.fp, t: x.t, type: 'takeFrom', v, ...C.ledgerEntry('takeFrom', v), note, gid: x.id };
        } else if (x.src) {
          const t = sLater ? 'meltDebt' : 'meltCash', v = { w: g3, price: k.pr, ...(k.smz ? { mz: k.smz } : {}), ...(x.nd ? { nd: true } : {}) };
          e = { id: uid(), pid: x.src, t: x.t, type: t, v, ...C.ledgerEntry(t, v), note, gid: x.id };
          if (!sLater) e.pm = kpm.get(e.cash);
        }
        if (e) { x.lid = e.id; db.ledger.push(e); }
        db.tx.push(x);
        if (!(await persist())) { db.tx.pop(); if (e) db.ledger.pop(); return; }
        reset();
        saved(docTx(x));
      } finally { btn.disabled = false; }
    };
    const self = { render, reset, dirty: () => num(f('W').value) > 0, setCust: c => cust.set(c), reloadPct: () => pct.load(custByNid(cust.get().nid)) };
    forms.push(self);
    return self;
  }

  /* ---------------- coins: bought from and sold to customers, kept in stock ---------------- */
  let coinF = null;
  function CoinForm() {
    const p = 'cb', host = $('v-coins');
    host.innerHTML = `<div class="sale"><div>
      <div class="card"><h3>سکه</h3>
        <div class="seg" id="${p}Dir"><button data-d="buy" aria-pressed="true">خرید از مشتری</button><button data-d="sell" aria-pressed="false">فروش به مشتری</button></div></div>
      ${custHtml(p, 'طرف معامله')}
      <div class="card"><h3 id="${p}CnT"></h3>
        <div class="three"><label>نوع سکه<input id="${p}CName" list="coinNames" autocomplete="off" placeholder="مثلاً تمام بهار آزادی"></label>
        <label>تعداد<input id="${p}CN" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="1"></label>
        <label><span id="${p}CPL"></span><input id="${p}CP" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="دستی"></label></div>
        <p class="hint" id="${p}CHint"></p>
        <div class="row"><button class="pri" id="${p}CAdd"></button><button class="ghost" id="${p}CCancel" hidden>انصراف از ویرایش</button></div></div>
      <div class="card"><h3 id="${p}PayT"></h3>
        <label id="${p}PaidL">پرداخت امروز به فروشنده (تومان)<input id="${p}Paid" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="خالی یعنی کل مبلغ"></label>
        ${pmHtml(p, 'روش پرداخت')}
        <p class="hint" id="${p}Hint"></p></div>
      <div class="row"><button class="pri big" id="${p}Save"></button><button class="ghost" id="${p}Clear"></button></div>
    </div><div class="sticky"><div class="pv" id="${p}Pv"></div></div></div>`;
    const f = id => $(p + id);
    f('PctBox').hidden = true;
    let coins = [], ed = null, dir = 'buy';
    const sell = () => dir === 'sell';
    const what = () => (sell() ? 'فاکتور' : 'رسید');
    const cust = Cust(p, () => render());
    const pm = PayM(p, () => render());
    const amt = c => Math.round(c.n * c.price);
    const total = () => sum(coins, amt);
    const paidToday = () => { const v = f('Paid').value.trim(), a = total(); return sell() || v === '' ? a : Math.min(a, Math.max(0, Math.round(num(v)))); };
    // Stock of one kind of coin, less what is already on this sheet (except the row being edited).
    function stockOf(name) {
      const b = name && C.coinBook(db, S.coinOpen)[name];
      if (!b) return null;
      const onSheet = sell() ? sum(coins.filter((c, i) => c.name === name && !(ed && ed.i === i)), c => c.n) : 0;
      return { n: b.n - onSheet, avg: b.avg };
    }
    function doc() {
      const a = total(), pd = paidToday();
      const d = { title: TITLES['coin-' + dir], no: db.meta.seq + 1, t: new Date(), cust: cust.get(), whoLbl: sell() ? 'خریدار' : 'فروشنده', rows: coins.map((c, i) => ({ ...coinRow({ ...c, amount: amt(c) }), key: 'c' + i })), total: a, totalLabel: 'جمع کل' };
      if (!coins.length) return d;
      return sell() ? Object.assign(d, { extra: [['روش پرداخت', pm.text(a)]] }) : Object.assign(d, laterPays({ t: d.t, dir: 'buy', amount: a, paid0: pd < a ? pd : undefined, pays: [], pm: pm.get(pd) }));
    }
    function hint() {
      const n = Math.round(num(f('CN').value) || 1), pc = Math.round(num(f('CP').value)), name = normFa(f('CName').value), st = stockOf(name);
      let h = pc > 0 ? `${fa(n)} عدد × ${fa(pc)} = <b>${fa(n * pc)} تومان</b>` : sell() ? 'قیمت فروش دستی نوشته می‌شود؛ قیمت آخرین فروش هر سکه یادآوری می‌شود.' : 'قیمت خرید را دستی بنویسید.';
      if (st) {
        h += `<br>موجودی ${esc(name)}: ${fa(st.n)} عدد${st.avg ? '، میانگین خرید ' + fa(Math.round(st.avg)) + ' تومان' : ''}`;
        if (sell() && st.n < n) h += ' <span class="err">(کمتر از تعداد فروش)</span>';
        if (sell() && pc > 0 && st.avg) h += `<br>سود این ردیف حدود <b class="${pc >= st.avg ? 'pos' : 'neg'}">${sgf(n * (pc - st.avg))}</b> تومان؛ چاپ نمی‌شود.`;
      } else if (sell() && name) h += '<br><span class="err">از این سکه موجودی ثبت نشده؛ سودش حساب نمی‌شود.</span>';
      f('CHint').innerHTML = h;
    }
    // Labels that follow the mode: buying from a customer, or selling to one.
    function labels() {
      for (const b of f('Dir').children) b.setAttribute('aria-pressed', b.dataset.d === dir);
      f('CPL').textContent = sell() ? 'قیمت فروش هر عدد (تومان)' : 'قیمت خرید هر عدد (تومان)';
      f('PayT').textContent = sell() ? 'پرداخت مشتری' : 'پرداخت به فروشنده';
      f('PaidL').hidden = sell();
      f('Save').textContent = sell() ? 'ثبت فروش' : 'ثبت خرید';
      f('Clear').textContent = what() + ' خالی';
      if (!ed) { f('CnT').textContent = sell() ? 'فروش سکه به مشتری' : 'خرید سکه از مشتری'; f('CAdd').textContent = 'افزودن به ' + what(); }
    }
    function render() {
      labels();
      hint();
      const a = total(), pd = paidToday();
      f('Hint').innerHTML = !coins.length ? (sell() ? 'سکه‌ها را به فاکتور اضافه کنید. از موجودی کم می‌شود و سودش با میانگین قیمت خرید حساب می‌شود.' : 'سکه‌ها را به رسید اضافه کنید. سکه به موجودی اضافه می‌شود و سودش موقع فروش حساب می‌شود.')
        : sell() ? `جمع فروش <b>${fa(a)}</b> تومان؛ ${esc(pm.text(a))}.`
          : `جمع خرید <b>${fa(a)}</b> تومان.` + (pd < a ? ` امروز ${fa(pd)} تومان پرداخت می‌شود؛ <b>${fa(a - pd)}</b> تومان طلب فروشنده می‌ماند (در «کارهای باز»).` : '');
      paint(f('Pv'), doc(), { edit: true, empty: 'سکه‌ای اضافه نشده. نوع، تعداد و قیمت را در فرم بنویسید.' });
    }
    function clearEd() {
      ed = null;
      f('CCancel').hidden = true;
      f('CName').value = ''; f('CN').value = ''; f('CP').value = '';
      labels();
    }
    function add() {
      const name = normFa(f('CName').value) || 'سکه', n = Math.round(num(f('CN').value) || 1), pc = Math.round(num(f('CP').value));
      if (!(n > 0)) { f('CHint').innerHTML = '<span class="err">تعداد را بنویسید.</span>'; f('CN').focus(); return; }
      if (!(pc > 0)) { f('CHint').innerHTML = `<span class="err">قیمت ${sell() ? 'فروش' : 'خرید'} هر عدد را بنویسید.</span>`; f('CP').focus(); return; }
      const c = { name, n, price: pc };
      if (ed) coins[ed.i] = c; else coins.push(c);
      clearEd(); render(); f('CName').focus();
    }
    function reset() { coins = []; clearEd(); f('Paid').value = ''; pm.reset(); cust.set(fileCust()); }
    f('Dir').onclick = async e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.d === dir) return;
      if (coins.length && !(await ask({ title: b.dataset.d === 'sell' ? 'رفتن به فروش سکه؟' : 'رفتن به خرید سکه؟', body: `<p>سکه‌های این ${what()} پاک می‌شود.</p>`, ok: 'برو' }))) return;
      dir = b.dataset.d;
      coins = []; clearEd(); f('Paid').value = '';
      render();
    };
    f('CAdd').onclick = add;
    f('CCancel').onclick = () => { clearEd(); render(); };
    f('CName').addEventListener('input', () => {
      const last = sell() && (S.coinLast || {})[normFa(f('CName').value)];
      if (last && !f('CP').value) f('CP').value = last;
      hint();
    });
    for (const id of ['CN', 'CP']) {
      f(id).addEventListener('input', hint);
      f(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    }
    f('Paid').addEventListener('input', render);
    f('Pv').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || (b.dataset.ed == null && b.dataset.rm == null)) return;
      const i = +(b.dataset.ed ?? b.dataset.rm).slice(1);
      if (b.dataset.rm != null) { coins.splice(i, 1); if (ed) clearEd(); render(); return; }
      ed = { i };
      const c = coins[i];
      f('CName').value = c.name; f('CN').value = c.n; f('CP').value = c.price;
      f('CnT').textContent = 'ویرایش ردیف ' + fa(i + 1); f('CAdd').textContent = 'ذخیره تغییرات'; f('CCancel').hidden = false;
      hint(); f('CN').focus();
    });
    f('Clear').onclick = async () => {
      if (coins.length && !(await ask({ title: what() + ' خالی؟', body: `<p>سکه‌ها و مشخصات ${sell() ? 'خریدار' : 'فروشنده'} پاک می‌شود.</p>`, ok: 'پاک کن' }))) return;
      reset();
    };
    f('Save').onclick = async () => {
      if (ed) return toast('اول ویرایش ردیف را ذخیره یا لغو کنید.');
      if (!coins.length) return toast('اول سکه را با «افزودن به ' + what() + '» اضافه کنید.');
      const pe0 = pm.err(paidToday());
      if (pe0) return toast(pe0);
      const c = await cust.check();
      if (!c) return;
      const btn = f('Save');
      btn.disabled = true;
      try {
        const cu = upsertCust(c), a = total(), pd = paidToday();
        let x;
        if (sell()) {
          // Each coin keeps the average purchase price of its kind at the moment of sale; profit is the difference.
          const book = C.coinBook(db, S.coinOpen);
          const cs = coins.map(k => ({ ...k, amount: amt(k), cost: book[k.name] && book[k.name].avg != null ? Math.round(book[k.name].avg) : null }));
          x = { id: uid(), type: 'coin', dir: 'sell', cid: cu.id, cust: c, coins: cs, w: 0, amount: a, pm: pm.get(a), pf: C.coinProfit(cs) };
          S.coinLast = { ...(S.coinLast || {}), ...Object.fromEntries(cs.map(k => [k.name, k.price])) };
        } else {
          x = { id: uid(), type: 'coin', dir: 'buy', cid: cu.id, cust: c, coins: coins.map(k => ({ ...k, amount: amt(k) })), w: 0, amount: a, pm: pm.get(pd) };
          if (pd < a) { x.paid0 = pd; x.pays = []; }
        }
        await stamp(x, c.nid, x.amount);
        db.tx.push(x);
        if (!(await persist())) return;
        reset();
        saved(docTx(x));
      } finally { btn.disabled = false; }
    };
    const self = { render, reset, dirty: () => !!coins.length, setCust: c => cust.set(c) };
    forms.push(self);
    return self;
  }

  /* ---------------- coin stock (in reports) ---------------- */
  function renderCoinStock() {
    const B = C.coinBook(db, S.coinOpen), names = Object.keys(B).filter(k => B[k].n || B[k].bought || B[k].sold).sort((a, b) => B[b].n - B[a].n);
    const val = n => (S.coinLast || {})[n];
    $('coinBox').innerHTML = `<div class="cardhd"><h3>موجودی سکه <span class="muted">${fa(sum(names, k => Math.max(0, B[k].n)))} عدد</span></h3><button class="ghost" id="coinOpenBtn">موجودی اول سکه</button></div>
      <div class="scroll"><table class="lt"><thead><tr><th>نوع سکه</th><th>موجودی (عدد)</th><th>میانگین خرید (تومان)</th><th>آخرین قیمت فروش</th><th>خریده</th><th>فروخته</th></tr></thead><tbody>${names.map(k => `<tr><td><b>${esc(k)}</b></td><td class="n"><b class="${B[k].n < 0 ? 'neg' : ''}">${fa(B[k].n)}</b></td><td class="n">${B[k].avg ? fa(Math.round(B[k].avg)) : '—'}</td><td class="n">${val(k) ? fa(val(k)) : '—'}</td><td class="n">${fa(B[k].bought)}</td><td class="n">${fa(B[k].sold)}</td></tr>`).join('') || '<tr class="er"><td colspan="6">هنوز سکه‌ای خرید یا فروش نشده. اگر از قبل سکه دارید، «موجودی اول سکه» را بزنید.</td></tr>'}</tbody></table></div>
      <p class="muted">سود سکه = قیمت فروش منهای میانگین قیمت خرید. موجودی منفی یعنی بیشتر از خرید ثبت‌شده فروخته‌اید؛ موجودی اول را درست کنید.</p>`;
  }
  $('coinBox').addEventListener('click', e => { if (e.target.closest('#coinOpenBtn')) coinOpen(); });
  // Coins the shop had before it started using the program, with what they cost.
  async function coinOpen() {
    if (!(await guard())) return;
    const B = C.coinBook(db, {}), O = S.coinOpen || {};
    const names = [...new Set([...[...$('coinNames').options].map(o => o.value), ...Object.keys(O), ...Object.keys(B)])];
    const r = await ask({
      title: 'موجودی اول سکه',
      body: `<p class="muted">تعداد سکه‌هایی که از قبل داشتید و قیمت خرید هر عدد. خانه‌ی خالی یعنی صفر.</p>
        <div class="cogrid"><b>نوع سکه</b><b>تعداد</b><b>قیمت خرید هر عدد</b>${names.map((n, i) => `<span>${esc(n)}</span><input name="n${i}" inputmode="numeric" dir="ltr" autocomplete="off" value="${O[n] ? O[n].n : ''}"><input name="c${i}" inputmode="numeric" dir="ltr" autocomplete="off" value="${O[n] && O[n].cost ? O[n].cost : ''}">`).join('')}
        <input name="xn" placeholder="نوع دیگر" autocomplete="off"><input name="xc" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="تعداد"><input name="xp" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="قیمت"></div>`,
      ok: 'ذخیره'
    });
    if (!r) return;
    const o = {};
    names.forEach((n, i) => { const k = Math.round(num(r['n' + i])); if (k > 0) o[n] = { n: k, cost: Math.round(num(r['c' + i])) || 0 }; });
    const xn = normFa(r.xn), xk = Math.round(num(r.xc));
    if (xn && xk > 0) o[xn] = { n: xk, cost: Math.round(num(r.xp)) || 0 };
    S.coinOpen = o;
    if (await persist()) { toast('موجودی اول سکه ذخیره شد.'); renderView(); }
  }

  /* ---------------- gold account: money in, melted gold kept for the customer ---------------- */
  // The customer pays; melted gold at the price asked from a colleague that day is credited to their account.
  // The gold is bought from that colleague (entered in the colleague's account by itself) or taken from the
  // shop's own melted gold, and counts as a sale of melted gold. It stays in the shop until it is handed over.
  const peerName = id => (db.peers.find(x => x.id === id) || {}).name || 'همکار';
  let goldF = null;
  function GoldForm() {
    const p = 'gd', host = $('v-gold');
    host.innerHTML = `<div class="sale"><div>
      <div class="card"><h3>حساب طلایی</h3>
        <div class="seg" id="${p}Dir"><button data-d="dep" aria-pressed="true">واریز و خرید طلا</button><button data-d="out" aria-pressed="false">تحویل طلا به مشتری</button></div>
        <p class="muted" id="${p}Intro"></p></div>
      ${custHtml(p, 'صاحب حساب')}
      <div class="card" id="${p}DepC"><h3>واریز</h3>
        <div class="two"><label>مبلغ پرداختی مشتری (تومان)<input id="${p}Amt" inputmode="numeric" dir="ltr" autocomplete="off"></label>
        <label>یا وزن آبشده (گرم)<input id="${p}G" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="0.000"></label></div>
        ${mzHtml(p + 'Mz', p + 'P', 'مظنه‌ی آبشده، استعلام امروز (تومان)', 'یا قیمت هر گرم ۷۵۰ (تومان)', true)}
        <label>آبشده از کدام همکار خریده می‌شود؟<select id="${p}Peer"></select></label>
        <div class="seg" id="${p}Later"><button data-l="1" aria-pressed="true">پول همکار بعداً، به حسابش</button><button data-l="0" aria-pressed="false">پول همکار همین حالا</button></div>
        <div class="seg" id="${p}Nd"><button data-n="0" aria-pressed="true">آبشده را تحویل گرفتم</button><button data-n="1" aria-pressed="false">آبشده نزد همکار ماند</button></div>
        <div id="${p}KPmW">${pmHtml('gk', 'روش پرداخت به همکار')}</div>
        ${pmHtml(p, 'روش پرداخت مشتری')}</div>
      <div class="card" id="${p}OutC" hidden><h3>تحویل</h3>
        <label>وزن تحویلی<div class="lcd"><input id="${p}W" inputmode="decimal" placeholder="0.000" autocomplete="off"><span>گرم</span></div></label>
        <div class="row"><button type="button" class="ghost sm" id="${p}All">همه‌ی مانده</button></div>
        <label>شرح<input id="${p}Note" autocomplete="off" placeholder="مثلاً آبشده یا شمش"></label></div>
      <p class="hint" id="${p}Hint"></p>
      <div class="row"><button class="pri big" id="${p}Save">ثبت واریز</button><button class="ghost" id="${p}Clear">پاک کردن فرم</button></div>
    </div><div class="sticky"><div class="pv" id="${p}Pv"></div></div></div>`;
    const f = id => $(p + id);
    let dir = 'dep', later = true, nd = false, typed = 'amt', peerSel = null, peerKey = null;
    const pct = Pct(p, ['melt'], () => render());
    const plink = mzLink(f('Mz'), f('P'), () => render());
    const cust = Cust(p, () => render(), c => pct.load(c));
    const pm = PayM(p, () => render()), kpm = PayM('gk', () => render());
    const known = () => custByNid(cust.get().nid);
    const bal = () => { const c = known(); return c ? C.goldBal(db, c.id) : 0; };
    const gw = v => Math.round(num(v) * 1000) / 1000;
    // The colleague list follows the colleagues tab; the last colleague used is picked first.
    function syncPeers() {
      const key = db.peers.map(x => x.id + x.name + x.kind).join('|');
      if (key !== peerKey) {
        peerKey = key;
        f('Peer').innerHTML = db.peers.map(x => `<option value="${x.id}">${esc(x.name)}${x.kind ? ' (' + esc(x.kind) + ')' : ''}</option>`).join('') + '<option value="">از آبشده‌ی موجود خود مغازه</option>';
      }
      const has = v => v != null && [...f('Peer').options].some(o => o.value === v), gl = S.goldLast || {};
      f('Peer').value = has(peerSel) ? peerSel : has(gl.pid) ? gl.pid : f('Peer').options[0].value;
    }
    function calc() {
      const pr = plink.get(), P = pr.p, fee = pct.get().melt, pc = P * (1 + fee / 100);
      let amount, g;
      if (typed === 'g') { g = gw(f('G').value); amount = g > 0 && pc ? C.rnd(g * pc, S.round) : 0; }
      else { amount = Math.round(num(f('Amt').value)) || 0; g = C.goldGrams(amount, pc); }
      const pid = f('Peer').value, vp = valueP() || P;
      return { P, mz: pr.mz, fee, pc, amount, g: g > 0 ? g : 0, pid, vp, ...C.goldDep(amount, g > 0 ? g : 0, P, !!pid, vp) };
    }
    function doc() {
      const c = cust.get(), b0 = bal(), base = { no: db.meta.seq + 1, t: new Date(), cust: c };
      if (dir === 'dep') { const k = calc(); return docGold({ ...base, dir: 'dep', w: k.g, amount: k.g ? k.amount : 0, pc: k.pc, pm: pm.get(k.amount) }, b0); }
      const w = gw(f('W').value);
      return docGold({ ...base, dir: 'out', w: w > 0 ? w : 0, note: normFa(f('Note').value) }, b0);
    }
    function render() {
      syncPeers();
      const dep = dir === 'dep', pid = f('Peer').value, c = known(), b0 = bal(), h = [], pm0 = price('m');
      for (const b of f('Dir').children) b.setAttribute('aria-pressed', b.dataset.d === dir);
      for (const b of f('Later').children) b.setAttribute('aria-pressed', (b.dataset.l === '1') === later);
      for (const b of f('Nd').children) b.setAttribute('aria-pressed', (b.dataset.n === '1') === nd);
      f('DepC').hidden = !dep; f('OutC').hidden = dep; pct.show(dep);
      f('Later').hidden = !pid; f('Nd').hidden = !pid; f('KPmW').hidden = !pid || later;
      f('Intro').textContent = dep ? 'مشتری پول می‌دهد و به همان اندازه آبشده در حسابش ثبت می‌شود. طلا نزد مغازه می‌ماند تا هر وقت خواست تحویل بگیرد.'
        : 'طلای حساب مشتری، همه یا بخشی از آن، به خودش تحویل داده و از حسابش کم می‌شود. آبشده‌ای که مشتری خرید و در مغازه گذاشت هم در همین حساب است.';
      f('Save').textContent = dep ? 'ثبت واریز' : 'ثبت تحویل';
      if (c) h.push(`مانده‌ی حساب طلایی ${esc(c.name)}: <b>${fa(b0, 3)}</b> گرم`);
      if (dep) {
        const k = calc();
        f('G').placeholder = typed === 'amt' && k.g ? k.g.toFixed(3) : '0.000';
        f('Amt').placeholder = typed === 'g' && k.amount ? String(k.amount) : '';
        if (!k.P) h.push('مظنه یا قیمت هر گرم آبشده را از همکار بپرسید و بنویسید.' + (pm0 ? ` آبشده‌ی تابلو: مظنه ${fa(mzNow())}، هر گرم ${fa(pm0)} تومان.` : ''));
        else if (!k.g) h.push((k.mz ? `مظنه ${fa(k.mz)} ÷ ۴٫۳۳۱۸ = هر گرم ${fa(Math.round(k.P))} تومان. ` : '') + 'مبلغ پرداختی مشتری یا وزن آبشده را بنویسید.');
        else {
          // Three lines: the sum, the customer's account, the colleague (or the shop's own stock).
          h.push((k.mz ? `مظنه ${fa(k.mz)} ÷ ۴٫۳۳۱۸ = هر گرم ${fa(Math.round(k.P))}؛ ` : '') + `${fa(k.amount)} تومان ÷ ${k.fee ? `(${fa(Math.round(k.P))} + ${fa(k.fee, 2)}٪ سود)` : fa(Math.round(k.P))} = <b>${fa(k.g, 3)}</b> گرم آبشده`);
          h.push(`حساب طلایی مشتری: مانده می‌شود <b>${fa(b0 + k.g, 3)}</b> گرم. <span class="muted">سود ${sgf(k.pf.total)} تومان، چاپ نمی‌شود</span>`);
          h.push(pid ? `خرید از ${esc(peerName(pid))}: ${later ? `بدهی ما ${fa(k.cost)} تومان` : `${fa(k.cost)} تومان همین حالا`}، آبشده ${nd ? '<b>نزد همکار ماند</b> (با «تحویل» در صفحه‌ی همکار به موجودی می‌آید)' : 'تحویل گرفته شد'}.`
            : 'از آبشده‌ی موجود خود مغازه برداشته می‌شود.');
          if (pm0 && Math.abs(k.P - pm0) / pm0 > 0.15) h.push('<span class="err">این قیمت با قیمت آبشده‌ی تابلو خیلی فرق دارد؛ دوباره نگاه کنید.</span>');
        }
        if (!db.peers.length) h.push('<span class="muted">برای خرید از همکار، اول همکار را در سربرگ «همکاران» اضافه کنید.</span>');
      } else {
        const w = gw(f('W').value);
        if (!c || !(b0 > 0)) h.push('<span class="err">حساب طلایی این مشتری مانده‌ای ندارد.</span>');
        else if (w > b0 + 0.0005) h.push(`<span class="err">وزن تحویلی از مانده‌ی حساب (${fa(b0, 3)} گرم) بیشتر است.</span>`);
        else if (w > 0) h.push(`پس از تحویل، مانده‌ی حساب می‌شود <b>${fa(b0 - w, 3)}</b> گرم.`);
        else h.push('وزن تحویلی را بنویسید.');
      }
      f('Hint').innerHTML = h.join('<br>');
      paint(f('Pv'), doc(), { empty: dep ? 'مبلغ و قیمت هر گرم را در فرم بنویسید.' : 'وزن تحویلی را در فرم بنویسید.' });
    }
    function reset() {
      for (const id of ['Amt', 'G', 'W', 'Note']) f(id).value = '';
      typed = 'amt'; peerSel = null; nd = false;
      const gl = S.goldLast || {};
      if (gl.d === C.dKey(new Date()) && gl.p) plink.set(gl.p, gl.mz); else plink.set(0, 0);
      pm.reset(); kpm.reset();
      cust.set(fileCust());
      pct.load(fileCust());
    }
    const seg = (id, fn) => { f(id).onclick = e => { const b = e.target.closest('button'); if (b) { fn(b); render(); } }; };
    seg('Dir', b => { dir = b.dataset.d; });
    seg('Later', b => { later = b.dataset.l === '1'; });
    seg('Nd', b => { nd = b.dataset.n === '1'; });
    f('Amt').addEventListener('input', () => { typed = 'amt'; f('G').value = ''; render(); });
    f('G').addEventListener('input', () => { typed = 'g'; f('Amt').value = ''; render(); });
    for (const id of ['W', 'Note']) f(id).addEventListener('input', render);
    f('Peer').addEventListener('change', () => { peerSel = f('Peer').value; render(); });
    f('All').onclick = () => { f('W').value = Math.max(0, bal()).toFixed(3); render(); };
    f('Clear').onclick = () => { reset(); };
    f('Save').onclick = async () => {
      const dep = dir === 'dep', k = dep ? calc() : null, w = gw(f('W').value);
      if (dep) {
        if (!k.P) { toast('مظنه یا قیمت هر گرم آبشده را بنویسید.'); f('Mz').focus(); return; }
        if (!k.g) { toast('مبلغ پرداختی مشتری یا وزن آبشده را بنویسید.'); f(typed === 'g' ? 'G' : 'Amt').focus(); return; }
        const pe0 = pm.err(k.amount) || (k.pid && !later ? kpm.err(k.cost) : '');
        if (pe0) return toast(pe0);
        const pm0 = price('m');
        if (pm0 && Math.abs(k.P - pm0) / pm0 > 0.15 && !(await ask({ title: 'قیمت درست است؟', body: `<p>${k.mz ? 'مظنه ' + fa(k.mz) + '، یعنی ' : ''}هر گرم ${fa(Math.round(k.P))} تومان نوشته شده، ولی آبشده‌ی تابلو هر گرم ${fa(pm0)} تومان (مظنه ${fa(mzNow())}) است.</p>`, ok: 'بله، درست است', cancel: 'برمی‌گردم' }))) return;
      } else {
        if (!known()) return toast('این مشتری حساب طلایی ندارد.');
        if (!(w > 0)) { toast('وزن تحویلی را بنویسید.'); f('W').focus(); return; }
        if (w > bal() + 0.0005) return toast(`وزن تحویلی از مانده‌ی حساب (${fa(bal(), 3)} گرم) بیشتر است.`);
      }
      const c = await cust.check();
      if (!c) return;
      const btn = f('Save');
      btn.disabled = true;
      try {
        const cu = upsertCust(c);
        let x, e = null;
        if (dep) {
          x = { id: uid(), type: 'gold', dir: 'dep', cid: cu.id, cust: c, w: k.g, amount: k.amount, p: k.P, pct: k.fee, pc: k.pc, src: k.pid, cost: k.cost, vp: k.vp, pf: k.pf, pm: pm.get(k.amount) };
          if (k.mz) x.mz = k.mz;
          if (k.pid) { x.later = later; if (nd) x.nd = true; }
          await stamp(x, c.nid, x.amount);
          if (k.pid) {
            const type = later ? 'meltDebt' : 'meltCash', v = { w: k.g, price: k.P, ...(k.mz ? { mz: k.mz } : {}), ...(nd ? { nd: true } : {}) };
            e = { id: uid(), pid: k.pid, t: x.t, type, v, ...C.ledgerEntry(type, v), note: 'حساب طلایی ' + c.name + '، رسید شماره ' + fy(x.no), gid: x.id };
            if (!later) e.pm = kpm.get(e.cash);
            x.lid = e.id;
            db.ledger.push(e);
          }
          S.goldLast = { d: C.dKey(new Date()), p: k.P, mz: k.mz, pid: k.pid };
        } else {
          x = { id: uid(), type: 'gold', dir: 'out', cid: cu.id, cust: c, w, note: normFa(f('Note').value) };
          await stamp(x, c.nid, 0);
        }
        db.tx.push(x);
        if (!(await persist())) { db.tx.pop(); if (e) db.ledger.pop(); return; }
        reset();
        saved(docTx(x));
      } finally { btn.disabled = false; }
    };
    const self = { render, reset, dirty: () => !!(f('Amt').value.trim() || f('G').value.trim() || f('W').value.trim()), setCust: c => { cust.set(c); }, reloadPct: () => pct.load(custByNid(cust.get().nid)) };
    forms.push(self);
    const gl = S.goldLast || {};
    if (gl.d === C.dKey(new Date()) && gl.p) plink.set(gl.p, gl.mz);
    return self;
  }
  // Every deposit and handover of one gold account, with the balance after each.
  function goldStatement(c) {
    const L = C.goldLines(db, c.id).sort((a, b) => a.x.no - b.x.no);
    let g = 0;
    const rows = L.map(({ x, g: d }) => {
      g += d;
      const what = x.type === 'melt' ? 'خرید آبشده' + (x.ayar !== 750 ? '، عیار ' + fa(x.ayar) : '') : x.dir === 'dep' ? 'واریز، هر گرم ' + fa(Math.round(x.pc)) + ' تومان' : 'تحویل' + (x.note ? '، ' + x.note : '');
      return [dS(x.t), fy(x.no), what, d > 0 ? fa(x.amount) : '', (d > 0 ? '+' : '−') + fa(Math.abs(d), 3), fa(g, 3)];
    });
    const D = L.filter(l => l.g > 0).map(l => l.x), O = L.filter(l => l.g < 0).map(l => l.x);
    return {
      stmt: true, title: 'صورت‌حساب حساب طلایی', cust: c, whoLbl: 'صاحب حساب', t: new Date(), wide: [2],
      head: ['تاریخ', 'شماره', 'شرح', 'مبلغ (تومان)', 'گرم', 'مانده (گرم)'], rows,
      totals: [['مانده‌ی حساب طلایی', fa(Math.max(0, g), 3) + ' گرم'], ['جمع واریز و خرید', fa(sum(D, x => x.amount)) + ' تومان، ' + fa(sum(D, x => x.w750 || x.w), 3) + ' گرم، ' + fa(D.length) + ' بار'], ['جمع تحویل‌ها', fa(sum(O, x => x.w), 3) + ' گرم، ' + fa(O.length) + ' بار']],
      note: GOLD_NOTE
    };
  }

  // Pays the rest of what the shop owes on a sheet, days later; the payment shows on the original sheet.
  async function payDue(x) {
    if (!x) return;
    const due = C.txDue(x);
    if (!due) return toast('این برگه تسویه شده است.');
    const what = x.type === 'exch' ? 'مابه‌التفاوت معاوضه' : 'مبلغ خرید';
    const r = await ask({
      title: 'پرداخت به ' + x.cust.name + '، برگه‌ی شماره ' + fy(x.no),
      body: `<p>${what} ${fa(C.owed(x))} تومان، پرداخت‌شده ${fa(C.txPaid(x))} تومان، مانده <b>${fa(due)}</b> تومان.</p>
        <label>مبلغی که امروز پرداخت کردید (تومان)<input name="amt" inputmode="numeric" dir="ltr" autocomplete="off" value="${due}"></label>
        ${pmAskHtml()}
        <label>توضیح<input name="note" autocomplete="off" placeholder="اختیاری، مثلاً شماره کارت"></label>`,
      ok: 'ثبت پرداخت'
    });
    if (!r) return;
    const amt = Math.round(num(r.amt));
    if (!(amt > 0)) return tell('ثبت نشد', '<p>مبلغ را بنویسید.</p>');
    if (amt > due) return tell('ثبت نشد', `<p>مبلغ از مانده (${fa(due)} تومان) بیشتر است.</p>`);
    const pe0 = pmErr(r, amt);
    if (pe0) return tell('ثبت نشد', `<p>${esc(pe0)}</p>`);
    (x.pays = x.pays || []).push({ id: uid(), t: nowIso(), amount: amt, note: normFa(r.note), pm: pmFromVals(r, amt) });
    if (!(await persist())) { x.pays.pop(); return; }
    toast('پرداخت ثبت شد و در برگه‌ی اصلی آمد.');
    renderView();
    openViewer(docTx(x), false);
  }

  /* ---------------- installments ---------------- */
  // A contract's row: in the shop's list (with the customer's name) and in the customer's file (without).
  const IST = { void: 'باطل', ready: 'تسویه، آماده تحویل', dlv: 'تحویل شد' };
  const instHead = who => `<thead><tr><th>شماره</th><th>تاریخ</th>${who ? '<th>مشتری</th>' : ''}<th>قطعه</th><th>مانده (گرم)</th><th>ارزش مانده امروز</th><th>آخرین پرداخت</th><th>قسط بعدی</th><th></th></tr></thead>`;
  function instRow(c, who, pr) {
    const rem = C.instRemain(c), state = instState(c), last = c.payments.filter(p => !p.void).slice(-1)[0], ld = lateDays(c);
    const act = state === 'open' ? '<button class="pri sm" data-pay="1">دریافت قسط</button>' : state === 'ready' ? '<button class="pri sm" data-dlv="1">تحویل طلا</button>' : '<button class="ghost sm">جزئیات</button>';
    return `<tr class="click${c.void ? ' void' : ''}" data-c="${c.id}"><td class="n">${fy(c.no)}</td><td class="n">${dS(c.t)}</td>${who ? `<td><b>${esc(c.cust.name)}</b><small class="ltr">${faD(c.cust.phone)}</small></td>` : ''}<td>${esc(c.items.map(it => it.name).join('، '))}${c.tv ? '<small>ویرایش ' + dS(c.tv) + '</small>' : ''}</td><td class="n"><b class="${state === 'ready' ? 'pos' : ''}">${state === 'open' ? fa(rem, 3) : IST[state]}</b></td><td class="n">${state === 'open' && pr ? fa(C.payoff(c, pr, S)) : '—'}</td><td class="n">${last ? dS(last.t) : '—'}</td><td class="n">${ld == null ? '—' : `<span class="${ld > 0 ? 'neg' : ''}">${dS(C.nextDue(c))}</span><small class="${ld > 0 ? 'neg' : ''}">${ld > 0 ? fa(ld) + ' روز گذشته' : ld === 0 ? 'امروز' : fa(-ld) + ' روز دیگر'}</small>`}</td><td class="acts">${act}</td></tr>`;
  }
  $('iQ').addEventListener('input', () => renderInstList());
  $('iSt').addEventListener('change', () => renderInstList());

  // Every contract of the shop, on the home page under «کارهای باز».
  function renderInstList() {
    const pr = price('n'), q = normFa($('iQ').value), qn = C.toEn(q).replace(/\D/g, ''), st = $('iSt').value;
    const open = db.inst.filter(c => instState(c) === 'open'), ready = db.inst.filter(c => instState(c) === 'ready');
    const held = db.inst.filter(c => ['open', 'ready'].includes(instState(c)));
    const today = C.dKey(new Date());
    const todayPays = db.inst.flatMap(c => (c.void ? [] : c.payments.filter(p => !p.void && C.dKey(p.t) === today)));
    const late = open.filter(c => lateDays(c) > 0);
    let L = db.inst.slice().reverse().filter(c => st === 'all' || (st === 'late' ? lateDays(c) > 0 : instState(c) === st));
    if (st === 'late') L.sort((a, b) => lateDays(b) - lateDays(a));
    if (q) L = L.filter(c => c.cust.name.includes(q) || c.items.some(it => it.name.includes(q)) || (qn && (c.cust.nid.includes(qn) || c.cust.phone.includes(qn) || String(c.no) === qn)));
    const rows = L.map(c => instRow(c, true, pr)).join('') || `<tr class="er"><td colspan="9">${st === 'late' && !q ? 'قسط عقب‌افتاده‌ای نیست.' : db.inst.length ? 'قراردادی با این مشخصات نیست.' : 'هنوز قرارداد قسطی ثبت نشده. قرارداد تازه در پرونده‌ی مشتری، زیرسربرگ «قسطی» ثبت می‌شود.'}</td></tr>`;
    $('instList').innerHTML = `<div class="kpis">
      <div class="kpi hero"><span>طلب قسطی باز</span><b>${fa(sum(open, c => C.instRemain(c)), 3)} گرم</b><small>${fa(open.length)} قرارداد باز${pr ? '، به قیمت امروز ' + C.fm(sum(open, c => C.payoff(c, pr, S))) + ' تومان' : ''}</small></div>
      <div class="kpi ${late.length ? 'warn' : ''}"><span>قسط عقب‌افتاده</span><b class="${late.length ? 'neg' : ''}">${fa(late.length)} قرارداد</b><small>${late.length ? `<button class="lnk" data-late="1">نمایش</button>${smsOn() ? ' · <button class="lnk" data-remall="1">یادآوری پیامکی به همه</button>' : ''}` : 'همه سر وقت'}</small></div>
      <div class="kpi"><span>طلای قسطی نزد مغازه</span><b>${fa(sum(held, piecesW), 3)} گرم</b><small>${fa(held.length)} قرارداد؛ امروز ${fa(todayPays.length)} قسط، ${C.fm(sum(todayPays, p => p.amount))} تومان</small></div>
      <div class="kpi ${ready.length ? 'hero' : ''}"><span>آماده تحویل</span><b>${fa(ready.length)} قرارداد</b><small>${ready.length ? 'تسویه شده، طلا هنوز تحویل نشده' : 'قراردادی منتظر تحویل نیست'}</small></div></div>
      <div class="scroll"><table class="lt">${instHead(true)}<tbody>${rows}</tbody></table></div>`;
  }
  // Reminds every customer whose installment is late, one message each.
  async function remindAll() {
    const L = db.inst.filter(c => lateDays(c) > 0 && C.validMobile(c.cust.phone));
    if (!L.length) return toast('شماره همراه درستی برای یادآوری نیست.');
    if (!(await ask({ title: 'یادآوری پیامکی', body: `<p>به ${fa(L.length)} مشتری که قسطشان عقب افتاده پیامک یادآوری فرستاده شود؟</p><p class="muted">${esc(L.map(c => c.cust.name).join('، '))}</p>`, ok: 'بفرست' }))) return;
    let ok = 0;
    const bad = [];
    for (const c of L) { const r = await smsRemind(c); if (r.ok) ok++; else bad.push(c.cust.name + ': ' + r.err); }
    await tell('یادآوری فرستاده شد', `<p>${fa(ok)} پیامک فرستاده شد.</p>${bad.length ? `<p class="err">${bad.map(esc).join('<br>')}</p>` : ''}`);
  }
  const contractClick = e => {
    const tr = e.target.closest('tr[data-c]');
    if (tr) openContract(tr.dataset.c, !!e.target.closest('[data-pay]'), !!e.target.closest('[data-dlv]'));
  };
  $('instList').addEventListener('click', e => {
    if (e.target.closest('[data-late]')) { $('iSt').value = 'late'; return renderInstList(); }
    if (e.target.closest('[data-remall]')) return remindAll();
    contractClick(e);
  });
  // This customer's contracts, above the form for a new one: one open contract is easier to follow.
  function renderInstMine() {
    const c = fileCust();
    if (!c) return;
    const L = db.inst.filter(k => k.cid === c.id).slice().reverse(), pr = price('n'), ed = instF.editing();
    $('instMine').innerHTML = (L.length ? `<div class="card"><h3>قراردادهای این مشتری <span class="muted">${fa(L.length)}</span></h3>
      <div class="scroll"><table class="lt">${instHead(false)}<tbody>${L.map(k => instRow(k, false, pr)).join('')}</tbody></table></div>
      <p class="muted">روی قرارداد بزنید: دریافت قسط، چاپ با وضعیت امروز، ویرایش یا تحویل طلا.</p></div>` : '')
      + (ed ? '' : `<h2 class="t sect">قرارداد قسطی جدید</h2>`);
  }
  $('instMine').addEventListener('click', contractClick);

  let curC = null;
  function openContract(id, focusPay, focusDlv) {
    curC = db.inst.find(c => c.id === id);
    if (!curC) return;
    renderContract();
    if (!$('dc').open) $('dc').showModal();
    if (focusPay && $('pAmt')) $('pAmt').focus();
    if (focusDlv && $('dlvSave')) $('dlvSave').focus();
  }
  // The contract opens in the installment form, with its pieces, to add, remove or correct them.
  async function editContract(c) {
    if (dlvOf(c)) return tell('ویرایش ممکن نیست', '<p>طلای این قرارداد تحویل شده است. اول رسید تحویل را باطل کنید.</p>');
    if (!(await guard())) return;
    if ($('dc').open) $('dc').close();
    if (!(await openProfile(c.cid, 'inst'))) return;
    instF.edit(c);
    renderInstMine();
    $('instNew').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('dcClose').onclick = () => $('dc').close();
  function renderContract() {
    const c = curC, pr = price('n'), rem = C.instRemain(c), paid = c.payments.filter(p => !p.void);
    const keep = $('pAmt') ? $('pAmt').value : '', keepPm = $('pPmSel') ? [$('pPmSel').value, ...[...$('dcBody').querySelectorAll('[data-pm]')].map(e => e.value)] : null;
    $('dcT').textContent = 'قرارداد اقساطی شماره ' + fy(c.no) + (c.void ? '، باطل‌شده' : '');
    const canPay = rem > 0 && !c.void, state = instState(c), dv = dlvOf(c);
    const pays = c.payments.slice().sort((a, b) => a.t.localeCompare(b.t)).map(p => `<tr class="${p.void ? 'void' : ''}"><td class="n">${dS(p.t)}، ${tS(p.t)}</td><td class="n">${fy(p.no)}${p.down ? ' <small>پیش‌پرداخت</small>' : ''}</td><td class="n">${fa(p.amount)}</td><td class="n">${fa(p.grams, 3)}</td><td class="n">${p.void ? 'باطل' : p.rem > 0 ? fa(p.rem, 3) : 'تسویه'}</td><td class="acts">${p.down ? '' : `<button class="ghost sm" data-show="pay:${c.id}:${p.id}">رسید</button>`}${!p.void && !c.void && !dv ? `<button class="ghost sm" data-vpay="${p.id}">ابطال</button>` : ''}</td></tr>`).join('') || '<tr class="er"><td colspan="6">هنوز پرداختی ثبت نشده.</td></tr>';
    $('dcBody').innerHTML = `<div class="prof"><div><h2>${esc(c.cust.name)}</h2><p>کد ملی <b class="ltr">${faD(c.cust.nid)}</b>، همراه <b class="ltr">${faD(c.cust.phone)}</b>، قرارداد ${dS(c.t)}${c.tv ? '، آخرین ویرایش ' + dS(c.tv) : ''}</p><p>${esc(c.items.map(it => it.name + ' ' + fa(it.w, 3) + ' گرم').join('، '))}</p></div>
      <div class="row"><button class="pri" data-print="1">چاپ قرارداد با وضعیت امروز</button>${c.void || dv ? '' : '<button class="ghost" data-edit="1">ویرایش قرارداد</button>'}<button class="ghost" data-prof="${c.cid}">پرونده‌ی مشتری</button>${c.void || dv ? '' : '<button class="ghost" data-vinst="1">ابطال قرارداد</button>'}</div></div>
      <div class="kpis">
        <div class="kpi"><span>کل بدهی</span><b>${fa(c.grams0, 3)} گرم</b><small>${fa(c.amount0)} تومان به قیمت روز ثبت</small></div>
        <div class="kpi"><span>پرداخت‌شده</span><b>${fa(C.instPaid(c), 3)} گرم</b><small>${fa(sum(paid, p => p.amount))} تومان در ${fa(paid.length)} پرداخت</small></div>
        <div class="kpi hero"><span>مانده بدهی</span><b>${c.void ? 'باطل' : rem ? fa(rem, 3) + ' گرم' : 'تسویه شد'}</b><small>${canPay ? (pr ? 'به قیمت امروز ' + fa(C.payoff(c, pr, S)) + ' تومان' : 'قیمت امروز در دسترس نیست') : state === 'ready' ? 'طلا آماده‌ی تحویل است' : dv ? 'طلا ' + dS(dv.t) + ' تحویل شد' : ''}</small></div>
        <div class="kpi ${lateDays(c) > 0 ? 'warn' : ''}"><span>قسط بعدی</span><b class="${lateDays(c) > 0 ? 'neg' : ''}">${canPay ? (C.nextDue(c) ? dS(C.nextDue(c)) : 'بدون سررسید') : '—'}</b><small>${canPay ? (c.every ? esc(everyTxt(c.every)) + (lateDays(c) > 0 ? '، ' + fa(lateDays(c)) + ' روز گذشته' : '') : '') + ` <button class="lnk" data-due="1">تغییر</button>${smsOn() && c.every && C.validMobile(c.cust.phone) ? ' · <button class="lnk" data-remind="1">یادآوری پیامکی</button>' : ''}` : ''}${(c.rem || []).length ? '<br>آخرین یادآوری ' + dS(c.rem[c.rem.length - 1].t) : ''}</small></div>
      </div>
      ${canPay ? `<div class="card"><h3>دریافت قسط امروز</h3>
        <label>مبلغ دریافتی<div class="lcd"><input id="pAmt" inputmode="numeric" placeholder="0" autocomplete="off"><span>تومان</span></div></label>
        ${pmHtml('p', 'روش پرداخت')}
        <p class="hint" id="pHint"></p>
        <div class="row"><button class="pri big" id="pSave">ثبت دریافت قسط</button><button class="ghost" id="pAll"></button></div>
        <p class="muted">طلا تا تسویه‌ی کامل نزد مغازه می‌ماند.</p></div>` : ''}
      ${state === 'ready' ? `<div class="card"><h3>تحویل طلا به خریدار</h3>
        <p>بدهی تسویه شده است. ${esc(c.items.map(it => it.name + ' ' + fa(it.w, 3) + ' گرم').join('، '))} را به خریدار بدهید و تحویل را ثبت کنید؛ رسید تحویل برای امضای خریدار چاپ می‌شود.</p>
        <div class="row"><button class="pri big" id="dlvSave">ثبت تحویل</button></div></div>` : ''}
      ${dv ? `<div class="card"><h3>تحویل شد</h3><p>طلا ${dS(dv.t)}، ساعت ${tS(dv.t)} با رسید شماره ${fy(dv.no)} به خریدار تحویل داده شد.</p>
        <div class="row"><button class="ghost" data-show="dlv:${c.id}:${dv.id}">رسید تحویل</button><button class="ghost" data-vdlv="${dv.id}">ابطال رسید تحویل</button></div></div>` : ''}
      <div class="card"><h3>پرداخت‌ها</h3><div class="scroll"><table class="lt"><thead><tr><th>زمان</th><th>شماره</th><th>مبلغ (تومان)</th><th>کسر از بدهی (گرم)</th><th>مانده پس از آن (گرم)</th><th></th></tr></thead><tbody>${pays}</tbody></table></div></div>`;
    if (canPay) {
      $('pAmt').value = keep;
      if (keepPm) { $('pPmSel').value = keepPm[0]; [...$('dcBody').querySelectorAll('[data-pm]')].forEach((e, i) => { e.value = keepPm[i + 1] || ''; }); $('dcBody').querySelector('.pmsplit').hidden = keepPm[0] !== 'mix'; }
      payHint();
    }
  }
  // The installment schedule: how often, and the next date (set by hand, e.g. when the customer asks for time).
  async function changeDue(c) {
    const nd = C.nextDue(c);
    const r = await ask({
      title: 'سررسید قسط‌های قرارداد شماره ' + fy(c.no),
      body: `<label>قسط‌ها<select name="every">${[[1, 'ماهانه'], [2, 'هر ۲ ماه'], [3, 'هر ۳ ماه'], [0, 'بدون سررسید']].map(([v, l]) => `<option value="${v}"${(c.every || 0) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>تاریخ قسط بعدی<input name="next" dir="ltr" autocomplete="off" value="${nd ? C.toEn(dS(nd)) : ''}" placeholder="۱۴۰۵/۱۱/۱۵"></label>
        <p class="muted">بعد از هر پرداخت، قسط بعدی یک دوره بعد از همان پرداخت حساب می‌شود.</p>`,
      ok: 'ذخیره'
    });
    if (!r) return;
    const every = +r.every || 0;
    let next;
    if (every && String(r.next || '').trim()) {
      const d = C.parseJ(r.next);
      if (!d) return tell('ذخیره نشد', '<p>تاریخ را مثل ۱۴۰۵/۱۱/۱۵ بنویسید.</p>');
      const last = c.payments.filter(p => !p.void).reduce((a, p) => (p.t > a ? p.t : a), c.t);
      if (C.dKey(d) <= C.dKey(last)) return tell('ذخیره نشد', `<p>تاریخ قسط بعدی باید بعد از آخرین پرداخت یا روز قرارداد (${dS(last)}) باشد.</p>`);
      next = d.toISOString();
    }
    c.every = every;
    if (next) c.next = next; else delete c.next;
    if (await persist()) { toast('سررسید ذخیره شد.'); renderContract(); renderInstList(); }
  }
  function payHint() {
    const el = $('pHint');
    if (!el) return;
    const c = curC, pr = price('n'), amt = Math.round(num($('pAmt').value)), rem = C.instRemain(c), po = C.payoff(c, pr, S);
    $('pAll').textContent = pr ? 'تسویه کامل: ' + fa(po) + ' تومان' : 'تسویه کامل';
    if (!pr) { el.innerHTML = '<span class="err">قیمت طلای نو در دسترس نیست؛ روی تابلوی قیمت کلیک کنید و دستی بنویسید.</span>'; return; }
    if (!(amt > 0)) { el.textContent = 'مبلغی را که مشتری امروز می‌دهد بنویسید.'; return; }
    const g = C.payGrams(c, Math.min(amt, po), pr, S);
    el.innerHTML = `${fa(amt)} تومان، ${C.words(amt)} تومان<br>به قیمت امروز <b>${fa(g, 3)}</b> گرم از بدهی کم می‌شود؛ مانده: <b>${amt >= po ? 'تسویه' : fa(rem - g, 3) + ' گرم'}</b>` +
      (amt > po ? `<br><span class="err">بیشتر از کل مانده است؛ فقط ${fa(po)} تومان ثبت می‌شود.</span>` : '');
  }
  async function savePay() {
    const c = curC, pr = price('n');
    let amt = Math.round(num($('pAmt').value));
    if (!pr) return toast('قیمت طلای نو در دسترس نیست.');
    if (!(amt > 0)) { toast('مبلغ را بنویسید.'); $('pAmt').focus(); return; }
    const po = C.payoff(c, pr, S);
    if (amt > po) {
      if (!(await ask({ title: 'مبلغ بیشتر از بدهی است', body: `<p>کل مانده به قیمت امروز ${fa(po)} تومان است. همین مبلغ ثبت و قرارداد تسویه شود؟</p>`, ok: 'بله، تسویه کن' }))) return;
      amt = po;
    }
    const pmv = PayM('p');
    const pe0 = pmv.err(amt);
    if (pe0) return toast(pe0);
    if (!(await priceCheck(['n']))) return;
    $('pSave').disabled = true;
    const vp = valueP(), g = C.payGrams(c, amt, pr, S);
    const p = { id: uid(), amount: amt, p: pr, vp, grams: g, before: C.instRemain(c), pf: C.payProfit(c, g, amt, pr, vp), pm: pmv.get(amt) };
    await stamp(p, c.cust.nid, amt);
    c.payments.push(p);
    p.rem = C.instRemain(c);
    if (!p.rem) c.closed = p.t;
    if (!(await persist())) { if ($('pSave')) $('pSave').disabled = false; return; }
    if ($('pAmt')) $('pAmt').value = '';
    renderContract();
    saved(docPay(c, p));
  }
  // Hands the paid-off gold to the buyer: it leaves the shop's stock now, with a receipt to sign.
  async function saveDeliver() {
    const c = curC;
    if (instState(c) !== 'ready') return;
    if (!(await ask({ title: 'تحویل طلای قرارداد شماره ' + fy(c.no), body: `<p>${esc(c.items.map(it => it.name + ' ' + fa(it.w, 3) + ' گرم').join('، '))}</p><p>به ${esc(c.cust.name)} تحویل داده می‌شود و از موجودی مغازه کم می‌شود.</p>`, ok: 'تحویل دادم، ثبت کن' }))) return;
    $('dlvSave').disabled = true;
    const d = { id: uid(), amount: paidOf(c) };
    await stamp(d, c.cust.nid, d.amount);
    (c.dlv = c.dlv || []).push(d);
    if (!(await persist())) { c.dlv.pop(); if ($('dlvSave')) $('dlvSave').disabled = false; return; }
    renderContract();
    saved(docDeliver(c, d));
  }
  $('dcBody').addEventListener('input', e => { if (e.target.id === 'pAmt') payHint(); });
  $('dcBody').addEventListener('keydown', e => { if (e.target.id === 'pAmt' && e.key === 'Enter') { e.preventDefault(); savePay(); } });
  $('dcBody').addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'pSave') return savePay();
    if (b.id === 'dlvSave') return saveDeliver();
    if (b.dataset.print) return openViewer(docInst(curC), true);
    if (b.dataset.edit) return editContract(curC);
    if (b.dataset.vdlv) return voidDeliver(curC, (curC.dlv || []).find(d => d.id === b.dataset.vdlv));
    if (b.id === 'pAll') { $('pAmt').value = C.payoff(curC, price('n'), S) || ''; payHint(); $('pAmt').focus(); return; }
    if (b.dataset.show) return showKey(b.dataset.show);
    if (b.dataset.prof) { $('dc').close(); return openProfile(b.dataset.prof); }
    if (b.dataset.vinst) return voidContract(curC);
    if (b.dataset.vpay) return voidPay(curC, curC.payments.find(p => p.id === b.dataset.vpay));
    if (b.dataset.due) return changeDue(curC);
    if (b.dataset.remind) {
      b.disabled = true;
      const r = await smsRemind(curC);
      toast(r.ok ? 'یادآوری برای ' + curC.cust.name + ' فرستاده شد.' : 'پیامک فرستاده نشد: ' + r.err);
      return renderContract();
    }
  });

  /* ---------------- voiding ---------------- */
  const askVoid = async what => (!(await guard()) ? null : ask({
    title: 'ابطال ' + what,
    body: '<label>دلیل ابطال<input name="why" autocomplete="off" placeholder="مثلاً اشتباه در وزن"></label><p class="muted">برگه‌ی باطل‌شده در پرونده می‌ماند، مهر «باطل شد» می‌خورد و از گزارش‌ها و حساب‌ها کنار می‌رود. این کار برگشت ندارد.</p>',
    ok: 'باطل کن', danger: true
  }));
  const markVoid = (o, r) => Object.assign(o, { void: true, voidT: new Date().toISOString(), voidWhy: (r.why || '').trim() });
  async function afterVoid() {
    if (!(await persist())) return;
    toast('باطل شد.');
    if ($('dc').open && curC) renderContract();
    renderView();
  }
  async function voidTx(x) {
    if (x.type === 'gold' && x.dir === 'dep' && C.goldBal(db, x.cid) - x.w < -0.0005) return tell('ابطال ممکن نیست', '<p>بخشی از طلای این واریز به مشتری تحویل داده شده است. اول رسید تحویل را باطل کنید.</p>');
    if (x.keep && keepDlv(x)) return tell('ابطال ممکن نیست', '<p>امانت این برگه تحویل شده است. اول رسید تحویل امانت را باطل کنید.</p>');
    if (C.inGold(x) && C.goldBal(db, x.cid) - x.w750 < -0.0005) return tell('ابطال ممکن نیست', '<p>بخشی از طلای حساب طلایی این مشتری تحویل داده شده است. اول رسید تحویل را باطل کنید.</p>');
    if ((x.rcv || []).some(p => !p.void)) return tell('ابطال ممکن نیست', '<p>برای نسیه‌ی این فاکتور دریافت ثبت شده است. اول دریافت‌ها را باطل کنید.</p>');
    const le = x.lid && db.ledger.find(e => e.id === x.lid && !e.void);
    if (ndBusy(le)) return tell('ابطال ممکن نیست', ND_FIRST);
    const r = await askVoid(TITLES[kindOf(x)] + ' شماره ' + fy(x.no) + (le ? '، و ثبت همراه آن در حساب ' + peerName(le.pid) : ''));
    if (!r) return;
    markVoid(x, r);
    if (le) markVoid(le, r);
    await afterVoid();
  }
  const DLV_FIRST = '<p>طلای این قرارداد تحویل شده است. اول رسید تحویل را باطل کنید.</p>';
  async function voidContract(c) {
    if (dlvOf(c)) return tell('ابطال ممکن نیست', DLV_FIRST);
    if (c.payments.some(p => !p.void && !p.down)) return tell('ابطال ممکن نیست', '<p>این قرارداد قسط ثبت‌شده دارد. اول رسیدهای قسط را باطل کنید.</p>');
    const r = await askVoid('قرارداد اقساطی شماره ' + fy(c.no));
    if (!r) return;
    markVoid(c, r);
    await afterVoid();
  }
  async function voidPay(c, p) {
    if (!p) return;
    if (dlvOf(c)) return tell('ابطال ممکن نیست', DLV_FIRST);
    const r = await askVoid(p.down ? 'پیش‌پرداخت قرارداد شماره ' + fy(c.no) : 'رسید قسط شماره ' + fy(p.no));
    if (!r) return;
    markVoid(p, r);
    if (C.instRemain(c) > 0) delete c.closed;
    await afterVoid();
  }
  // Voiding a handover puts the gold back in the shop's stock; the contract is ready to hand over again.
  async function voidDeliver(c, d) {
    if (!d || d.void) return;
    const r = await askVoid('رسید تحویل شماره ' + fy(d.no));
    if (!r) return;
    markVoid(d, r);
    await afterVoid();
  }
  // Voiding the handover of kept gold puts it back in the shop's stock, kept for the buyer again.
  async function voidKeepOut(x, d) {
    if (!d || d.void) return;
    const r = await askVoid('رسید تحویل امانت شماره ' + fy(d.no));
    if (!r) return;
    markVoid(d, r);
    await afterVoid();
  }
  // Gold the buyer left in the shop, handed over now: a receipt with its own number and code, for the buyer to sign.
  async function deliverKeep(x) {
    if (!C.isKept(x)) return;
    const melt = x.type === 'melt';
    if (!(await ask({ title: 'تحویل امانت، برگه‌ی شماره ' + fy(x.no), body: `<p>${esc(x.desc || (melt ? 'طلای آبشده' : 'طلای دست دوم'))}، <b>${fa(x.w, 3)}</b> گرم${melt ? '، عیار ' + fa(x.ayar) : ''}</p><p>به ${esc(x.cust.name)} تحویل داده می‌شود و از موجودی مغازه کم می‌شود. رسید تحویل برای امضای خریدار چاپ می‌شود.</p>`, ok: 'تحویل دادم، ثبت کن' }))) return;
    const d = { id: uid() };
    await stamp(d, x.cust.nid, 0);
    (x.dlv = x.dlv || []).push(d);
    if (!(await persist())) { x.dlv.pop(); return; }
    renderView();
    saved(docKeepOut(x, d));
  }
  // A later payment to a seller entered by mistake; the purchase itself stays.
  async function voidUpay(x, up) {
    if (!up || up.void) return;
    const r = await askVoid('پرداخت ' + fa(up.amount) + ' تومانی به ' + x.cust.name + ' (' + dS(up.t) + ')');
    if (!r) return;
    markVoid(up, r);
    await afterVoid();
  }
  // A credit receipt entered by mistake; the sale itself stays.
  async function voidRcv(x, rc) {
    if (!rc || rc.void) return;
    const r = await askVoid('دریافت ' + fa(rc.amount) + ' تومانی از ' + x.cust.name + ' (' + dS(rc.t) + ')');
    if (!r) return;
    markVoid(rc, r);
    await afterVoid();
  }
  function voidKey(key) {
    const r = byKey(key);
    if (!r) return;
    if (r.up) return voidUpay(r.x, r.up);
    if (r.rc) return voidRcv(r.x, r.rc);
    if (r.kd) return voidKeepOut(r.x, r.kd);
    if (r.x) return voidTx(r.x);
    if (r.d) return voidDeliver(r.c, r.d);
    if (r.p) return voidPay(r.c, r.p);
    return voidContract(r.c);
  }

  /* ---------------- customers: the home page and each customer's file ---------------- */
  // The home page finds a customer (or makes a new one) and lists the shop's open items. Every deal is
  // made inside the customer's file, under the sub-tab of its kind, with the customer already set.
  let profId = null, formCid = null, deal = 'sale', openTab = 'inst';
  const DEALS = ['sale', 'exch', 'used', 'melt', 'coins', 'inst', 'gold'];
  // The customer the forms are filled for: the file open now, or the last one opened.
  const fileCust = () => (formCid ? custById(formCid) || null : null);
  function custStats() {
    const m = new Map();
    const g = id => { if (!m.has(id)) m.set(id, { n: 0, last: '', debt: 0, gold: 0, due: 0, kept: 0, cred: 0 }); return m.get(id); };
    for (const x of db.tx) {
      if (x.void) continue;
      const s = g(x.cid);
      s.n++;
      if (x.t > s.last) s.last = x.t;
      if (C.isKept(x)) s.kept += x.w;
      s.due += C.txDue(x);
      s.cred += C.custDue(x);
    }
    for (const l of C.goldLines(db)) g(l.x.cid).gold += l.g;
    for (const c of db.inst) {
      if (c.void) continue;
      const s = g(c.cid);
      s.n++;
      if (c.t > s.last) s.last = c.t;
      s.debt += C.instRemain(c);
      for (const p of c.payments) if (!p.void && p.t > s.last) s.last = p.t;
    }
    return m;
  }
  // A customer's open accounts in a few words: what they owe the shop, and what the shop holds or owes them.
  const openBits = s => [s.debt > 0 ? 'بدهی قسطی ' + fa(s.debt, 3) + ' گرم' : '', s.cred > 0 ? 'بدهی نسیه ' + C.fm(s.cred) + ' تومان' : '',
    s.gold > 0.0005 ? 'حساب طلایی ' + fa(s.gold, 3) + ' گرم' : '', s.kept > 0.0005 ? 'امانت ' + fa(s.kept, 3) + ' گرم' : '', s.due > 0 ? 'طلب از مغازه ' + C.fm(s.due) + ' تومان' : ''].filter(Boolean);
  function custMatches() {
    const q = normFa($('cQ').value), qn = C.toEn(q).replace(/\D/g, '');
    return q ? db.customers.filter(c => c.name.includes(q) || (qn && (c.nid.includes(qn) || c.phone.includes(qn)))) : db.customers.slice();
  }
  function renderCustList() {
    const q = normFa($('cQ').value), st = custStats(), L = custMatches();
    const last = c => (st.get(c.id) || {}).last || c.t || '';
    L.sort((a, b) => last(b).localeCompare(last(a)));
    $('cCount').textContent = q ? fa(L.length) + ' مشتری پیدا شد' + (L.length === 1 ? '؛ Enter پرونده را باز می‌کند' : '') : fa(L.length) + ' مشتری' + (L.length > 300 ? '، ۳۰۰ مورد آخر نشان داده شده' : '');
    $('cBody').innerHTML = L.slice(0, 300).map(c => {
      const ob = openBits(st.get(c.id) || { n: 0, debt: 0, gold: 0, due: 0, kept: 0, cred: 0 }), s = st.get(c.id) || { n: 0, last: '' };
      return `<tr class="click" data-id="${c.id}"><td><b>${esc(c.name)}</b></td><td class="n">${faD(c.nid)}</td><td class="n">${faD(c.phone)}</td><td class="n">${fa(s.n)}</td><td class="n">${s.last ? dS(s.last) : '—'}</td><td class="ob">${ob.length ? ob.map(t => `<small>${t}</small>`).join('') : '—'}</td></tr>`;
    }).join('') || `<tr class="er"><td colspan="6">${q ? 'مشتری‌ای با این مشخصات پیدا نشد. اگر مشتری تازه است، «+ مشتری جدید» را بزنید.' : 'هنوز مشتری‌ای ثبت نشده. «+ مشتری جدید» را بزنید.'}</td></tr>`;
  }
  $('cQ').addEventListener('input', renderCustList);
  $('cQ').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const L = custMatches(), q = $('cQ').value.trim();
    if (q && L.length === 1) return openProfile(L[0].id);
    if (q && !L.length) return newCust(q);
  });
  $('cBody').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openProfile(tr.dataset.id); });
  $('cNew').onclick = () => newCust($('cQ').value);
  // A new customer's file: national code, name and mobile, printed on every sheet.
  async function newCust(q = '') {
    const t = normFa(q), d = C.toEn(t).replace(/\D/g, ''), txt = /\d/.test(C.toEn(t)) ? '' : t;
    const r = await ask({
      title: 'مشتری جدید',
      body: `<label>کد ملی<input name="nid" inputmode="numeric" dir="ltr" autocomplete="off" value="${d.length === 10 ? d : ''}"></label>
        <label>نام و نام خانوادگی<input name="name" autocomplete="off" value="${esc(txt)}"></label>
        <label>تلفن همراه<input name="phone" inputmode="tel" dir="ltr" autocomplete="off" placeholder="09…" value="${d.length === 11 && d.startsWith('09') ? d : ''}"></label>
        <p class="muted">هر سه لازم است و روی همه‌ی برگه‌ها چاپ می‌شود.</p>`,
      ok: 'ساختن پرونده'
    });
    if (!r) return;
    const n = { nid: C.normNid(r.nid || ''), name: normFa(r.name || ''), phone: C.normPhone(r.phone || '') };
    if (!n.nid || !n.name || !n.phone) return tell('پرونده ساخته نشد', '<p>کد ملی، نام و تلفن همراه هر سه لازم است.</p>');
    const ex = custByNid(n.nid);
    if (ex) { toast('این کد ملی پرونده دارد: ' + ex.name); return openProfile(ex.id); }
    const bad = [];
    if (!C.validNid(n.nid)) bad.push(`کد ملی «${n.nid}» معتبر نیست.`);
    if (!C.validMobile(n.phone)) bad.push(`شماره همراه «${n.phone}» درست به نظر نمی‌رسد.`);
    if (bad.length && !(await ask({ title: 'با همین اطلاعات ساخته شود؟', body: `<p>${bad.map(esc).join('<br>')}</p><p class="muted">اگر مطمئنید درست است، ادامه دهید.</p>`, ok: 'بله، بساز', cancel: 'برمی‌گردم' }))) return;
    const c = upsertCust(n);
    if (!(await persist())) { db.customers.pop(); return; }
    custListRefresh();
    $('cQ').value = '';
    openProfile(c.id);
  }

  /* ---- open items of the whole shop, on the home page ---- */
  // Used gold left in the shop by its buyer, not handed over yet (melted gold goes into the gold account).
  const keptTx = cid => db.tx.filter(x => C.isKept(x) && (cid == null || x.cid === cid)).sort((a, b) => a.no - b.no);
  const keepDesc = x => (x.desc || (x.type === 'melt' ? 'طلای آبشده' : 'طلای دست دوم')) + (x.type === 'melt' ? '، عیار ' + fa(x.ayar) : '');
  function renderKeepList() {
    const K = keptTx();
    $('keepBody').innerHTML = K.map(x => `<tr class="click" data-id="${x.cid}"><td><b>${esc(x.cust.name)}</b><small>${dS(x.t)}</small></td><td class="n">${fy(x.no)}</td><td>${esc(keepDesc(x))}</td><td class="n">${fa(x.w, 3)}</td><td class="acts"><button class="pri sm" data-kout="${x.id}">تحویل امانت</button></td></tr>`).join('')
      || '<tr class="er"><td colspan="5">امانتی نزد مغازه نیست.</td></tr>';
  }
  $('keepBody').addEventListener('click', e => {
    const b = e.target.closest('[data-kout]');
    if (b) return deliverKeep(db.tx.find(x => x.id === b.dataset.kout));
    const tr = e.target.closest('tr[data-id]');
    if (tr) openProfile(tr.dataset.id);
  });
  // Money the shop still owes customers, in one list: purchases, coin purchases and exchanges.
  const dueDesc = x => (x.type === 'exch' ? 'مابه‌التفاوت معاوضه' : x.type === 'coin' ? 'خرید سکه: ' + x.coins.map(c => fa(c.n) + ' ' + c.name).join('، ')
    : (x.type === 'melt' ? 'خرید آبشده' : 'خرید دست دوم') + (x.desc ? '، ' + x.desc : '') + '، ' + fa(x.w, 3) + ' گرم');
  $('o-due').innerHTML = dueHtml('od', 'مشتری');
  const dueAll = DueList('od', () => true, dueDesc);
  // Credit (نسیه): new gold sales the customer pays in part later.
  $('o-credit').innerHTML = `<div class="cardhd"><span class="muted" id="crSum"></span><div class="row"><input id="crQ" class="search sm" placeholder="جستجو: نام، همراه یا شماره فاکتور" autocomplete="off" aria-label="جستجو در نسیه‌ها"><select id="crSt" aria-label="کدام فاکتورها"><option value="due">مانده‌دار</option><option value="all">همه</option></select></div></div>
    <p class="muted">فروش طلای نو که مشتری بخشی از پولش را بعداً می‌دهد. روز دریافت «ثبت دریافت» را بزنید؛ دریافت در فاکتور اصلی می‌آید.</p>
    <div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>شماره</th><th>مشتری</th><th>شرح</th><th>مبلغ فاکتور</th><th>دریافت‌شده</th><th>مانده</th><th></th></tr></thead><tbody id="crBody"></tbody></table></div>`;
  const itemsTxt = x => (x.items || []).map(i => i.name).join('، ');
  function renderCredit() {
    const q = normFa($('crQ').value), qn = C.toEn(q).replace(/\D/g, ''), all = $('crSt').value === 'all';
    const B = db.tx.filter(x => !x.void && x.type === 'new' && x.got0 != null), open = B.filter(x => C.custDue(x) > 0);
    let L = (all ? B : open).slice().reverse();
    if (q) L = L.filter(x => x.cust.name.includes(q) || itemsTxt(x).includes(q) || (qn && (x.cust.phone.includes(qn) || x.cust.nid.includes(qn) || String(x.no) === qn)));
    $('crSum').textContent = open.length ? `مانده‌ی کل ${fa(sum(open, C.custDue))} تومان از ${fa(new Set(open.map(x => x.cid)).size)} مشتری` : 'نسیه‌ی پرداخت‌نشده‌ای نیست';
    $('crBody').innerHTML = L.slice(0, 200).map(x => {
      const due = C.custDue(x);
      return `<tr><td class="n">${dS(x.t)}</td><td class="n">${fy(x.no)}</td><td><b>${esc(x.cust.name)}</b><small class="ltr">${faD(x.cust.phone)}</small></td><td>${esc(itemsTxt(x))}</td><td class="n">${fa(x.amount)}</td><td class="n">${fa(C.custPaid(x))}</td><td class="n"><b class="${due ? 'neg' : ''}">${due ? fa(due) : 'تسویه'}</b></td><td class="acts">${due ? `<button class="pri sm" data-rcv="${x.id}">ثبت دریافت</button>` : ''}<button class="ghost sm" data-show="tx:${x.id}">فاکتور</button></td></tr>`;
    }).join('') || `<tr class="er"><td colspan="8">${q ? 'فاکتوری با این مشخصات نیست.' : all ? 'هنوز فروش نسیه‌ای ثبت نشده.' : 'همه‌ی نسیه‌ها دریافت شده.'}</td></tr>`;
  }
  $('crQ').addEventListener('input', renderCredit);
  $('crSt').addEventListener('change', renderCredit);
  $('crBody').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.show) return showKey(b.dataset.show);
    if (b.dataset.rcv) return recvCredit(db.tx.find(x => x.id === b.dataset.rcv));
  });
  // Every gold account: deposits, melted gold bought and left in the shop, handovers.
  $('o-gold').innerHTML = `<div class="kpis k3" id="gaKpis"></div>
    <div class="cardhd"><span class="muted" id="gaCount"></span><input id="gaQ" class="search sm" placeholder="جستجو: نام، کد ملی یا همراه" autocomplete="off" aria-label="جستجوی حساب طلایی"></div>
    <div class="scroll"><table class="lt"><thead><tr><th>صاحب حساب</th><th>همراه</th><th>مانده (گرم)</th><th>جمع پرداخت مشتری (تومان)</th><th>آخرین ثبت</th><th></th></tr></thead><tbody id="gaBody"></tbody></table></div>`;
  function goldAccounts() {
    const A = new Map();
    for (const l of C.goldLines(db)) {
      const a = A.get(l.x.cid) || { g: 0, dep: 0, last: '' };
      a.g += l.g;
      if (l.g > 0) a.dep += l.x.amount;
      if (l.x.t > a.last) a.last = l.x.t;
      A.set(l.x.cid, a);
    }
    return [...A.entries()].map(([cid, a]) => ({ c: custById(cid), ...a })).filter(r => r.c);
  }
  function renderGoldList() {
    const q = normFa($('gaQ').value), qn = C.toEn(q).replace(/\D/g, ''), today = C.dKey(new Date());
    let L = goldAccounts();
    const T = db.tx.filter(x => !x.void && C.dKey(x.t) === today && ((x.type === 'gold' && x.dir === 'dep') || C.inGold(x))), ndG = goldNd();
    $('gaKpis').innerHTML = `<div class="kpi hero"><span>طلای حساب‌ها نزد مغازه</span><b>${fa(C.goldBal(db), 3)} گرم</b><small>${fa(L.filter(r => r.g > 0.0005).length)} حساب با مانده${ndG > 0.0005 ? '؛ ' + fa(ndG, 3) + ' گرم آن هنوز نزد همکاران' : ''}</small></div>
      <div class="kpi"><span>واریز امروز</span><b>${C.fm(sum(T, x => x.amount))}</b><small>تومان، ${fa(sum(T, x => x.w750 || x.w), 3)} گرم، ${fa(T.length)} برگه</small></div>
      <div class="kpi"><span>جمع پرداخت همه‌ی حساب‌ها</span><b>${C.fm(sum(L, r => r.dep))}</b><small>تومان</small></div>`;
    if (q) L = L.filter(r => r.c.name.includes(q) || (qn && (r.c.nid.includes(qn) || r.c.phone.includes(qn))));
    L.sort((a, b) => b.last.localeCompare(a.last));
    $('gaCount').textContent = fa(L.length) + ' حساب؛ روی هر ردیف بزنید تا حساب طلایی مشتری باز شود.';
    $('gaBody').innerHTML = L.slice(0, 300).map(r => `<tr class="click" data-cid="${r.c.id}"><td><b>${esc(r.c.name)}</b></td><td class="n">${faD(r.c.phone)}</td><td class="n"><b>${fa(Math.max(0, r.g), 3)}</b></td><td class="n">${fa(r.dep)}</td><td class="n">${dS(r.last)}</td><td class="acts"><button class="ghost sm" data-gstmt="${r.c.id}">صورت‌حساب</button></td></tr>`).join('')
      || `<tr class="er"><td colspan="6">${q ? 'حسابی با این مشخصات نیست.' : 'هنوز حساب طلایی باز نشده. واریز در پرونده‌ی مشتری، زیرسربرگ «حساب طلایی».'}</td></tr>`;
  }
  $('gaQ').addEventListener('input', renderGoldList);
  $('gaBody').addEventListener('click', e => {
    const s = e.target.closest('[data-gstmt]');
    if (s) return openViewer(goldStatement(custById(s.dataset.gstmt)), false);
    const tr = e.target.closest('tr[data-cid]');
    if (tr) openProfile(tr.dataset.cid, 'gold');
  });
  function renderOpen() {
    const N = {
      inst: db.inst.filter(c => ['open', 'ready'].includes(instState(c))).length,
      keep: keptTx().length,
      due: db.tx.filter(x => C.txDue(x) > 0).length,
      credit: db.tx.filter(x => C.custDue(x) > 0).length,
      gold: goldAccounts().filter(r => r.g > 0.0005).length
    };
    for (const b of $('oSeg').children) {
      b.setAttribute('aria-pressed', b.dataset.o === openTab);
      $('oN-' + b.dataset.o).textContent = N[b.dataset.o] ? fa(N[b.dataset.o]) : '';
    }
    for (const k of Object.keys(N)) $('o-' + k).hidden = k !== openTab;
    ({ inst: renderInstList, keep: renderKeepList, due: () => dueAll.render(), credit: renderCredit, gold: renderGoldList })[openTab]();
  }
  $('oSeg').onclick = e => { const b = e.target.closest('button'); if (b) { openTab = b.dataset.o; renderOpen(); } };

  /* ---- one customer's file ---- */
  const TAGC = { new: 's', exch: 's', inst: 's', pay: 'p', deliver: 'p', conv: 'p', upay: 'b', crcv: 'p', peer: 'p', 'used-buy': 'b', 'used-sell': 's', 'melt-buy': 'b', 'melt-sell': 's', 'coin-buy': 'b', 'coin-sell': 's', 'gold-dep': 's', 'gold-out': 'p', 'keep-out': 'p', count: 'p' };
  const tag = (k, v) => `<span class="tg ${v ? 'v' : TAGC[k]}">${C.KIND[k]}</span>`;
  // Where a purchase went on to (کیفی or dealer), or where melted gold sold came from.
  const fateTxt = x => (x.fate === 'kifi' ? '، به کیفی ' + peerName(x.fp) : x.fate === 'peer' ? '، به ' + peerName(x.fp) + '، پرداخت توسط او' : '')
    + (x.src && x.type === 'melt' ? '، از ' + peerName(x.src) + (x.nd ? '، نزد همکار' : '') : '');
  function recordsOf(cid) {
    const R = [];
    for (const x of db.tx) {
      if (x.cid !== cid) continue;
      const due = C.txDue(x), cd = C.custDue(x);
      const desc = x.type === 'gold' ? (x.dir === 'dep' ? 'هر گرم ' + fa(Math.round(x.pc)) + ' تومان' : x.note || 'طلای آبشده') : (x.type === 'new' || x.type === 'coin' ? [...(x.items || []).map(i => i.name), ...(x.coins || []).map(c => fa(c.n) + ' ' + c.name)].join('، ')
        : x.type === 'exch' ? x.olds.map(o => o.name).join('، ') + ' ← ' + x.items.map(i => i.name).join('، ') + (x.amount < 0 ? '، مابه‌التفاوت به مشتری' : '')
          : (x.desc || '') + (x.type === 'melt' ? ' عیار ' + fa(x.ayar) : '') + fateTxt(x)) + (due ? '، طلب از مغازه ' + fa(due) + ' تومان' : '')
        + (x.got0 != null ? (cd ? '، نسیه: مانده ' + fa(cd) + ' تومان' : '، نسیه تسویه شد') : '')
        + (x.keep ? (keepDlv(x) ? '، امانت تحویل شد' : x.type === 'melt' ? '، در حساب طلایی ماند' : '، امانت نزد مغازه') : '');
      R.push({ t: x.t, no: x.no, kind: kindOf(x), desc, w: x.type === 'coin' ? null : x.w, amount: x.amount == null ? null : Math.abs(x.amount), void: x.void, key: 'tx:' + x.id, x, kout: C.isKept(x), due, cd, fixed: !!(x.keep && keepDlv(x)) });
      for (const up of x.pays || []) R.push({ t: up.t, no: x.no, kind: 'upay', desc: 'بابت برگه‌ی شماره ' + fy(x.no) + (up.note ? '، ' + up.note : ''), w: null, amount: up.amount, void: up.void || x.void, key: 'up:' + x.id + ':' + up.id });
      for (const rc of x.rcv || []) R.push({ t: rc.t, no: x.no, kind: 'crcv', desc: 'بابت فاکتور شماره ' + fy(x.no) + (rc.note ? '، ' + rc.note : ''), w: null, amount: rc.amount, void: rc.void || x.void, key: 'rc:' + x.id + ':' + rc.id });
      for (const d of x.keep ? x.dlv || [] : []) R.push({ t: d.t, no: d.no, kind: 'keep-out', desc: 'برگه‌ی شماره ' + fy(x.no) + '، ' + keepDesc(x), w: x.w, amount: null, void: d.void || x.void, key: 'kdl:' + x.id + ':' + d.id });
    }
    for (const c of db.inst) {
      if (c.cid !== cid) continue;
      const rem = C.instRemain(c), st = instState(c);
      R.push({ t: c.t, no: c.no, kind: 'inst', desc: c.items.map(i => i.name).join('، ') + (st === 'open' ? '، مانده ' + fa(rem, 3) + ' گرم' : st === 'ready' ? '، تسویه شد، آماده تحویل' : st === 'dlv' ? '، تحویل شد' : ''), w: c.grams0, amount: c.amount0, void: c.void, key: 'inst:' + c.id, cId: c.id });
      for (const p of c.payments) if (!p.down) R.push({ t: p.t, no: p.no, kind: 'pay', desc: 'قرارداد شماره ' + fy(c.no), w: p.grams, amount: p.amount, void: p.void || c.void, key: 'pay:' + c.id + ':' + p.id, fixed: !!dlvOf(c) });
      for (const d of c.dlv || []) R.push({ t: d.t, no: d.no, kind: 'deliver', desc: 'قرارداد شماره ' + fy(c.no) + '، ' + c.items.map(i => i.name).join('، '), w: piecesW(c), amount: d.amount, void: d.void || c.void, key: 'dlv:' + c.id + ':' + d.id });
    }
    return R.sort((a, b) => b.t.localeCompare(a.t));
  }
  // Opens a customer's file, optionally on one deal. A sheet started for another customer and not
  // saved is cleared, after asking.
  async function openProfile(id, d) {
    if ($('dv').open) $('dv').close();
    if (id !== formCid) {
      const old = fileCust();
      if (old && forms.some(f => f.dirty())) {
        if (!(await ask({ title: 'برگه‌ی نیمه‌کاره پاک شود؟', body: `<p>برگه‌ای که برای ${esc(old.name)} شروع کرده بودید ثبت نشده و پاک می‌شود.</p>`, ok: 'پاک کن و برو', cancel: 'برمی‌گردم' }))) return false;
      }
      formCid = id;
      for (const f of forms) f.reset();
    }
    profId = id;
    if (d) deal = d;
    show('cust');
    return true;
  }
  function closeProfile() { profId = null; renderView(); }
  function renderProfile() {
    if (!custById(profId)) { profId = null; return renderView(); }
    renderProfHead();
    showDeal(deal);
    renderProfRecs();
  }
  function renderProfHead() {
    const c = custById(profId), R = recordsOf(c.id), ok = R.filter(r => !r.void), pr = price('n');
    const bought = ok.filter(r => ['new', 'inst', 'used-sell', 'melt-sell', 'coin-sell', 'gold-dep'].includes(r.kind)), sold = ok.filter(r => r.kind.endsWith('-buy'));
    const ex = ok.filter(r => r.kind === 'exch').map(r => r.x);
    const bW = sum(bought, r => r.w || 0) + sum(ex, x => x.w), bA = sum(bought, r => r.amount) + sum(ex, x => x.amountOut);
    const sW = sum(sold, r => r.w || 0) + sum(ex, x => x.wIn), sA = sum(sold, r => r.amount) + sum(ex, x => x.amountIn);
    const pc = Object.keys(c.pct || {}).filter(k => PCTL[k]);
    const open = db.inst.filter(k => k.cid === c.id && instState(k) === 'open'), debt = sum(open, k => C.instRemain(k));
    const ready = db.inst.filter(k => k.cid === c.id && instState(k) === 'ready');
    const mine = db.tx.filter(x => x.cid === c.id), cred = sum(mine, C.custDue), dues = sum(mine, C.txDue);
    const gB = C.goldBal(db, c.id), kW = sum(keptTx(c.id), x => x.w), dn = dayCount(c.id);
    const owes = [debt ? 'قسطی ' + fa(debt, 3) + ' گرم' + (pr ? ' (امروز ' + C.fm(sum(open, k => C.payoff(k, pr, S))) + ' تومان)' : '') : '', cred ? 'نسیه ' + fa(cred) + ' تومان' : ''].filter(Boolean);
    const holds = [gB > 0.0005 ? 'حساب طلایی ' + fa(gB, 3) + ' گرم' : '', kW > 0.0005 ? 'امانت ' + fa(kW, 3) + ' گرم' : '', dues ? 'طلب پول ' + fa(dues) + ' تومان' : ''].filter(Boolean);
    $('profHead').innerHTML = `<div class="per"><button class="ghost" data-back="1">→ همه‌ی مشتریان</button></div>
      <div class="prof"><div><h2>${esc(c.name)}</h2><p>کد ملی <b class="ltr">${faD(c.nid)}</b>، همراه <b class="ltr">${faD(c.phone)}</b>، مشتری از ${dS(c.t)}</p></div>
      <div class="row"><button class="pri" data-day="1" ${dn ? '' : 'disabled'} title="همه‌ی برگه‌های امروز این مشتری روی یک فاکتور">چاپ حساب امروز${dn ? ' (' + fa(dn) + ' برگه)' : ''}</button><button class="ghost" data-stmt="1">صورت‌حساب</button><button class="ghost" data-edit="1">ویرایش مشخصات</button><button class="ghost" data-pct="1">درصدهای ویژه</button></div></div>
      ${pc.length ? `<p class="pcnote">درصد ویژه‌ی این مشتری: ${pc.map(k => PCTL[k] + ' <b>' + fa(c.pct[k], 2) + '٪</b>').join('، ')}. در برگه‌ها خودکار گذاشته می‌شود.</p>` : ''}
      <div class="kpis">
        <div class="kpi"><span>خرید از مغازه</span><b>${fa(bW, 3)} گرم</b><small>${C.fm(bA)} تومان، ${fa(bought.length + ex.length)} برگه</small></div>
        <div class="kpi"><span>فروش به مغازه</span><b>${fa(sW, 3)} گرم</b><small>${C.fm(sA)} تومان، ${fa(sold.length + ex.length)} برگه</small></div>
        <div class="kpi ${owes.length ? 'warn' : ''}"><span>بدهی مشتری به مغازه</span><b>${owes.length ? esc(owes[0].split(' (')[0]) : 'ندارد'}</b><small>${owes.length ? esc(owes.join('، ')) : ready.length ? fa(ready.length) + ' قرارداد تسویه‌شده، طلا آماده تحویل' : 'قسط و نسیه‌ای باز نیست'}</small></div>
        <div class="kpi ${holds.length ? 'hero' : ''}"><span>نزد مغازه برای مشتری</span><b>${holds.length ? esc(holds[0]) : 'چیزی نیست'}</b><small>${holds.length ? esc(holds.join('، ')) : 'حساب طلایی، امانت و طلب پولی ندارد'}</small></div>
      </div>`;
  }
  function renderProfRecs() {
    const c = custById(profId), R = recordsOf(c.id), K = keptTx(c.id);
    const btns = r => (r.kout ? `<button class="pri sm" data-kout="${r.x.id}">تحویل امانت</button>` : '') + (r.due ? `<button class="pri sm" data-upay="${r.x.id}">پرداخت به مشتری</button>` : '') + (r.cd ? `<button class="pri sm" data-rcv="${r.x.id}">دریافت نسیه</button>` : '')
      + (r.cId ? `<button class="ghost sm" data-ct="${r.cId}">قرارداد</button>` : `<button class="ghost sm" data-show="${r.key}">نمایش برگه</button>`) + (r.void ? ' <small>باطل</small>' : r.kind === 'inst' || r.fixed ? '' : `<button class="ghost sm" data-void="${r.key}">ابطال</button>`);
    const rows = R.map(r => `<tr class="${r.void ? 'void' : ''}"><td class="n">${dS(r.t)}<small>${tS(r.t)}</small></td><td class="n">${fy(r.no)}</td><td>${tag(r.kind, r.void)}</td><td>${esc(r.desc)}</td><td class="n">${r.w == null ? '—' : fa(r.w, 3)}</td><td class="n">${r.amount == null ? '—' : fa(r.amount)}</td><td class="acts">${r.void ? btns({ ...r, kout: false, due: 0, cd: 0 }) : btns(r)}</td></tr>`).join('') || '<tr class="er"><td colspan="7">هنوز برگه‌ای برای این مشتری ثبت نشده. از زیرسربرگ‌های بالا شروع کنید.</td></tr>';
    $('profRecs').innerHTML = (K.length ? `<div class="card mt"><h3>امانت نزد مغازه <span class="muted">${fa(K.length)} برگه، ${fa(sum(K, x => x.w), 3)} گرم</span></h3><div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>شماره</th><th>شرح</th><th>وزن (گرم)</th><th></th></tr></thead><tbody>${K.map(x => `<tr><td class="n">${dS(x.t)}</td><td class="n">${fy(x.no)}</td><td>${esc(keepDesc(x))}</td><td class="n">${fa(x.w, 3)}</td><td class="acts"><button class="ghost sm" data-show="tx:${x.id}">برگه</button><button class="pri sm" data-kout="${x.id}">تحویل امانت</button></td></tr>`).join('')}</tbody></table></div>
        <p class="muted">طلای دست دومی که مشتری خرید و در مغازه گذاشت. «تحویل امانت» رسید تحویل را برای امضای مشتری چاپ می‌کند و طلا از موجودی کم می‌شود.</p></div>` : '')
      + `<div class="card mt"><h3>همه‌ی برگه‌های این مشتری <span class="muted">${fa(R.length)}</span></h3><div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>شماره</th><th>نوع</th><th>شرح</th><th>وزن (گرم)</th><th>مبلغ (تومان)</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  async function profClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const c = custById(profId);
    if (b.dataset.back) return closeProfile();
    if (b.dataset.show) return showKey(b.dataset.show);
    if (b.dataset.ct) return openContract(b.dataset.ct);
    if (b.dataset.void) return voidKey(b.dataset.void);
    if (b.dataset.edit) return editCust(c);
    if (b.dataset.pct) return editPct(c);
    if (b.dataset.stmt) return openViewer(custStatement(c), false);
    if (b.dataset.day) return printDay(c);
    if (b.dataset.kout) return deliverKeep(db.tx.find(x => x.id === b.dataset.kout));
    if (b.dataset.upay) return payDue(db.tx.find(x => x.id === b.dataset.upay));
    if (b.dataset.rcv) return recvCredit(db.tx.find(x => x.id === b.dataset.rcv));
  }
  $('profHead').addEventListener('click', profClick);
  $('profRecs').addEventListener('click', profClick);
  // The deal sub-tabs of the file: one form at a time, the customer already set.
  function showDeal(d) {
    if (!DEALS.includes(d)) d = 'sale';
    const sec = $('v-' + d), moved = d !== deal || sec.hidden;
    deal = d;
    for (const k of DEALS) $('v-' + k).hidden = k !== d;
    for (const b of $('dealTabs').querySelectorAll('button')) b.setAttribute('aria-selected', b.dataset.d === d);
    moveInk();
    if (moved) enter(sec);
    if (d === 'inst') { renderInstMine(); instF.render(); } else ({ sale: saleF, exch: exchF, used: usedF, melt: meltF, coins: coinF, gold: goldF })[d].render();
  }
  $('dealTabs').onclick = e => { const b = e.target.closest('button[data-d]'); if (b) showDeal(b.dataset.d); };
  // A customer's own percentages; an empty field means the shop's default.
  async function editPct(c) {
    if (!(await guard())) return;
    const r = await ask({
      title: 'درصدهای ویژه‌ی ' + c.name,
      body: `<div class="two">${Object.keys(PCTL).map(k => `<label>${PCTL[k]} ٪<input name="${k}" inputmode="decimal" dir="ltr" autocomplete="off" value="${c.pct && c.pct[k] != null ? c.pct[k] : ''}" placeholder="${S[k]}"></label>`).join('')}</div><p class="muted">خانه‌ی خالی یعنی همان درصد پیش‌فرض فروشگاه (کم‌رنگ نوشته شده). این درصدها در همه‌ی برگه‌های این مشتری خودکار گذاشته می‌شود. تغییر درصد داخل یک برگه فقط برای همان برگه است.</p>`,
      ok: 'ذخیره'
    });
    if (!r) return;
    const o = {};
    for (const k of Object.keys(PCTL)) {
      const v = String(r[k] || '').trim();
      if (v === '') continue;
      const n = num(v);
      if (!(n >= 0 && n <= 100)) return tell('ذخیره نشد', `<p>${PCTL[k]} باید بین ۰ و ۱۰۰ باشد.</p>`);
      if (n !== +S[k]) o[k] = n;
    }
    if (Object.keys(o).length) c.pct = o; else delete c.pct;
    if (!(await persist())) return;
    for (const f of forms) if (f.reloadPct) f.reloadPct();
    renderView();
    toast('درصدهای ویژه ذخیره شد.');
  }
  async function editCust(c) {
    const r = await ask({
      title: 'ویرایش مشخصات مشتری',
      body: `<label>نام و نام خانوادگی<input name="name" autocomplete="off" value="${esc(c.name)}"></label><label>تلفن همراه<input name="phone" dir="ltr" autocomplete="off" value="${esc(c.phone)}"></label><label>کد ملی<input name="nid" dir="ltr" autocomplete="off" value="${esc(c.nid)}"></label><p class="muted">برگه‌هایی که قبلاً صادر شده با همان مشخصات قبلی می‌مانند.</p>`,
      ok: 'ذخیره'
    });
    if (!r) return;
    const n = { name: normFa(r.name), phone: C.normPhone(r.phone), nid: C.normNid(r.nid) };
    if (!n.name || !n.phone || !n.nid) return tell('ذخیره نشد', '<p>نام، تلفن همراه و کد ملی هر سه لازم است.</p>');
    if (n.nid !== c.nid && custByNid(n.nid)) return tell('ذخیره نشد', '<p>مشتری دیگری با این کد ملی پرونده دارد.</p>');
    if ((!C.validNid(n.nid) || !C.validMobile(n.phone)) && !(await ask({ title: 'با همین اطلاعات ذخیره شود؟', body: '<p>کد ملی یا شماره همراه درست به نظر نمی‌رسد.</p>', ok: 'بله، ذخیره کن' }))) return;
    Object.assign(c, n);
    if (!(await persist())) return;
    custListRefresh();
    // The forms keep what was typed; only the customer's details on them change.
    if (formCid === c.id) for (const f of forms) f.setCust(c);
    renderView();
    toast('ذخیره شد.');
  }
  async function newFor(kind, c) {
    if (!(await openProfile(c.id, kind))) return;
    if (kind === 'inst' && instF.editing()) toast('اول ویرایش قرارداد را تمام یا لغو کنید.');
  }
  // A later payment received for a credit sale; it shows on the original invoice.
  async function recvCredit(x) {
    if (!x) return;
    const due = C.custDue(x);
    if (!due) return toast('نسیه‌ی این فاکتور تسویه شده است.');
    const r = await ask({
      title: 'دریافت نسیه از ' + x.cust.name + '، فاکتور شماره ' + fy(x.no),
      body: `<p>مبلغ فاکتور ${fa(x.amount)} تومان، دریافت‌شده ${fa(C.custPaid(x))} تومان، مانده <b>${fa(due)}</b> تومان.</p>
        <label>مبلغی که امروز گرفتید (تومان)<input name="amt" inputmode="numeric" dir="ltr" autocomplete="off" value="${due}"></label>
        ${pmAskHtml()}
        <label>توضیح<input name="note" autocomplete="off" placeholder="اختیاری"></label>`,
      ok: 'ثبت دریافت'
    });
    if (!r) return;
    const amt = Math.round(num(r.amt));
    if (!(amt > 0)) return tell('ثبت نشد', '<p>مبلغ را بنویسید.</p>');
    if (amt > due) return tell('ثبت نشد', `<p>مبلغ از مانده (${fa(due)} تومان) بیشتر است.</p>`);
    const pe0 = pmErr(r, amt);
    if (pe0) return tell('ثبت نشد', `<p>${esc(pe0)}</p>`);
    (x.rcv = x.rcv || []).push({ id: uid(), t: nowIso(), amount: amt, note: normFa(r.note), pm: pmFromVals(r, amt) });
    if (!(await persist())) { x.rcv.pop(); return; }
    toast('دریافت ثبت شد و در فاکتور اصلی آمد.');
    renderView();
    openViewer(docTx(x), false);
  }

  /* ---------------- statements: every record with one customer or colleague, on A5 pages ---------------- */
  function custStatement(c) {
    const R = recordsOf(c.id).filter(r => !r.void).reverse();
    const open = db.inst.filter(k => k.cid === c.id && instState(k) === 'open'), dues = sum(db.tx.filter(x => x.cid === c.id), C.txDue);
    const rows = R.map(r => [dS(r.t), r.no ? fy(r.no) : '', C.KIND[r.kind], r.desc, r.w == null ? '' : fa(r.w, 3), r.amount == null ? '' : fa(r.amount)]);
    const totals = [['تعداد برگه‌ها', fa(R.length)]], gB = C.goldBal(db, c.id), K = keptTx(c.id);
    if (gB > 0.0005) totals.push(['حساب طلایی نزد مغازه', fa(gB, 3) + ' گرم آبشده']);
    if (K.length) totals.push(['امانت نزد مغازه', fa(sum(K, x => x.w), 3) + ' گرم در ' + fa(K.length) + ' برگه (شماره ' + K.map(x => fy(x.no)).join('، ') + ')']);
    if (open.length) totals.push(['بدهی قسطی مشتری', fa(sum(open, k => C.instRemain(k)), 3) + ' گرم طلا در ' + fa(open.length) + ' قرارداد']);
    if (dues) totals.push(['طلب مشتری از مغازه', fa(dues) + ' تومان']);
    if (!open.length && !dues && !K.length && !(gB > 0.0005)) totals.push(['حساب', 'بدهی، طلب و امانتی باز نیست']);
    return { stmt: true, title: 'صورت‌حساب مشتری', cust: c, whoLbl: 'مشتری', t: new Date(), head: ['تاریخ', 'شماره', 'نوع', 'شرح', 'وزن (گرم)', 'مبلغ (تومان)'], rows, totals, wide: [3] };
  }
  function peerStatement(p) {
    const E = db.ledger.filter(e => e.pid === p.id && !e.void).sort((a, b) => a.t.localeCompare(b.t));
    let g = 0, m = 0;
    const word = (v, d) => (Math.abs(v) < (d ? 0.0005 : 1) ? 'تسویه' : (v > 0 ? 'طلب ما ' : 'بدهی ما ') + fa(Math.abs(v), d));
    const rows = E.map(e => { g += e.g; m += e.m; return [dS(e.t), C.LEDGER[e.type].label + '، ' + ledgerDesc(e), e.g ? sgTxt(e.g, 3) : '', e.m ? sgTxt(e.m) : '', word(g, 3), word(m, 0)]; });
    const b = C.peerBalance(db, p.id), lbl = (v, u, d) => (Math.abs(v) < (d ? 0.0005 : 1) ? 'تسویه' : (v > 0 ? 'طلب ما ' : 'بدهی ما ') + fa(Math.abs(v), d) + ' ' + u);
    return {
      stmt: true, title: 'صورت‌حساب ' + (p.kind || 'همکار'), cust: { name: p.name, phone: p.phone || '', nid: '' }, whoLbl: p.kind || 'همکار', t: new Date(),
      head: ['تاریخ', 'شرح', 'طلا (گرم)', 'پول (تومان)', 'مانده طلا', 'مانده پول'], rows,
      totals: [['مانده‌ی حساب طلا', lbl(b.g, 'گرم', 3)], ['مانده‌ی حساب پول', lbl(b.m, 'تومان', 0)]],
      note: 'در ستون‌های طلا و پول، + یعنی به نفع مغازه و − یعنی به نفع ' + (p.kind || 'همکار') + '. «طلب ما» یعنی ' + (p.kind || 'همکار') + ' به این مغازه بدهکار است.', wide: [1]
    };
  }
  const sgTxt = (v, d = 0) => (Math.abs(v) < 0.5 / 10 ** d ? fa(0) : (v < 0 ? '−' : '+') + fa(Math.abs(v), d));

  // Checks a printed sheet: its number and code must match what this shop signed.
  function findByNo(no) {
    for (const x of db.tx) {
      if (x.no === no) return { key: 'tx:' + x.id, t: x.t, nid: x.cust.nid, amount: x.amount, code: x.code, doc: docTx(x), x };
      for (const d of x.dlv || []) if (d.no === no) return { key: 'kdl:' + x.id + ':' + d.id, t: d.t, nid: x.cust.nid, amount: 0, code: d.code, doc: docKeepOut(x, d) };
    }
    for (const c of db.inst) {
      if (c.no === no) return { key: 'inst:' + c.id, vers: c.vers || [{ t: c.t, nid: c.cust.nid, amount: c.amount0, code: c.code }], doc: docInst(c) };
      for (const d of c.dlv || []) if (d.no === no) return { key: 'dlv:' + c.id + ':' + d.id, t: d.t, nid: c.cust.nid, amount: d.amount, code: d.code, doc: docDeliver(c, d) };
      for (const p of c.payments) if (p.no === no && !p.down) return { key: 'pay:' + c.id + ':' + p.id, t: p.t, nid: c.cust.nid, amount: p.amount, code: p.code, doc: docPay(c, p) };
    }
    return null;
  }
  async function verify() {
    const no = Math.round(num($('vNo').value)), code = C.toEn($('vCode').value).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const out = $('vRes');
    if (!no || code.length !== 8) { out.innerHTML = '<p class="err">شماره و کد ۸ حرفی را کامل بنویسید.</p>'; return; }
    const f = findByNo(no);
    if (!f) { out.innerHTML = '<p class="err">✘ برگه‌ای با این شماره در این مغازه صادر نشده.</p>'; return; }
    // An edited contract keeps every version: a copy printed before the edit still checks, as an earlier version.
    const V = f.vers || [{ t: f.t, nid: f.nid, amount: f.amount, code: f.code }];
    const vi = V.findIndex(v => (v.code || '').replace('-', '') === code);
    const v = V[vi];
    const real = v && (await api.sign({ no, t: v.t, nid: v.nid, amount: v.amount }));
    if (!v || real !== v.code) { out.innerHTML = '<p class="err">✘ کد اعتبار با این شماره نمی‌خواند. برگه جعلی است یا کد اشتباه خوانده شده.</p>'; return; }
    const d = f.doc, old = vi < V.length - 1;
    out.innerHTML = `<p class="ok">✔ این برگه را همین مغازه صادر کرده است.</p>${d.void ? '<p class="err">اما این برگه باطل شده است.</p>' : ''}
      ${old ? `<p class="err">این نسخه‌ی قدیمی قرارداد است (چاپ ${dS(v.t)}، مبلغ ${fa(v.amount)} تومان). قرارداد بعداً ویرایش شده؛ آخرین نسخه: ${dS(V[V.length - 1].t)}.</p>` : ''}
      <p>${esc(d.title)}، ${esc(d.cust.name)}، ${dS(d.t)}<br>وزن ${fa(sum(d.rows.filter(r => !r.neg), r => r.w || 0), 3)} گرم${d.total == null ? '' : '، مبلغ ' + fa(d.total) + ' تومان'}</p>
      ${f.x && C.inGold(f.x) && !d.void ? '<p>طلای این برگه نزد فروشگاه، در حساب طلایی خریدار ثبت شده است.</p>' : ''}
      ${f.x && f.x.keep && f.x.type !== 'melt' && !d.void ? (keepDlv(f.x) ? `<p>امانت این برگه ${dS(keepDlv(f.x).t)} با رسید شماره ${fy(keepDlv(f.x).no)} تحویل شده است.</p>` : '<p><b>امانت:</b> طلای این برگه هنوز نزد فروشگاه است و تحویل نشده.</p>') : ''}
      <p class="muted">${d.total == null ? 'وزن روی کاغذ را با این مقایسه کنید.' : 'وزن و مبلغ روی کاغذ را با این‌ها مقایسه کنید.'}</p><div class="row"><button class="ghost" data-show="${f.key}">نمایش برگه‌ی اصلی</button></div>`;
  }
  $('vBtn').onclick = verify;
  for (const id of ['vNo', 'vCode']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') verify(); });
  $('vRes').addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (b) showKey(b.dataset.show); });

  /* ---------------- colleagues and wholesalers ---------------- */
  // Each colleague has a gold account (grams) and a money account (toman); + means they owe the shop.
  let peerId = null;
  const LF = {
    w: ['وزن (گرم)', 'decimal'], wage: ['اجرت ٪ (به طلا)', 'decimal'], wm: ['اجرت ریالی (تومان)', 'numeric'],
    amt: ['مبلغ (تومان)', 'numeric'], price: ['یا قیمت هر گرم ۷۵۰ (تومان)', 'numeric'], mz: ['مظنه (تومان)', 'numeric'],
    ayar: ['عیار حساب همکار', 'numeric'], bp: ['قیمت هر گرم (تابلو، طلای نو)', 'numeric'],
    g: ['مانده‌ی طلا (گرم)، طلب ما مثبت، بدهی ما منفی', 'decimal'], m: ['مانده‌ی پول (تومان)، طلب ما مثبت، بدهی ما منفی', 'numeric']
  };
  const balG = g => (Math.abs(g) < 0.0005 ? '<span class="muted">تسویه</span>' : `<span class="${g > 0 ? 'pos' : 'neg'}">${g > 0 ? 'طلب ما' : 'بدهی ما'} ${fa(Math.abs(g), 3)} گرم</span>`);
  const balM = m => (Math.abs(m) < 1 ? '<span class="muted">تسویه</span>' : `<span class="${m > 0 ? 'pos' : 'neg'}">${m > 0 ? 'طلب ما' : 'بدهی ما'} ${fa(Math.abs(m))} تومان</span>`);
  // A change to a colleague's account: green when it is in the shop's favour, red when in the colleague's.
  const chgG = g => (Math.abs(g) < 0.0005 ? '—' : `<span class="${g > 0 ? 'pos' : 'neg'}">${fa(Math.abs(g), 3)}</span>`);
  const chgT = m => { const r = Math.round(m); return r ? `<span class="${r > 0 ? 'pos' : 'neg'}">${fa(Math.abs(r))}</span>` : '—'; };
  // A balance in words: «طلب ما …» or «بدهی ما …», short for the table.
  const balS = (v, d) => (Math.abs(v) < (d ? 0.0005 : 1) ? '<span class="muted">تسویه</span>' : `<span class="${v > 0 ? 'pos' : 'neg'}">${v > 0 ? 'طلب ما' : 'بدهی ما'} ${fa(Math.abs(v), d)}</span>`);
  function renderPeers() {
    const host = $('v-peers');
    if (!host.dataset.ok) {
      host.dataset.ok = '1';
      host.innerHTML = `<div id="peerList"><div class="kpis" id="pKpis"></div>
        <div class="card"><div class="cardhd"><h3>همکاران، بنکداران و کیفی‌ها <span class="muted" id="pCount"></span></h3>
        <div class="row"><input id="pQ" class="search" placeholder="جستجو: نام یا تلفن" autocomplete="off" aria-label="جستجوی همکار"><button class="pri" id="pAdd">افزودن همکار، بنکدار یا کیفی</button></div></div>
        <div class="scroll"><table class="lt"><thead><tr><th>نام</th><th>نوع</th><th>تلفن</th><th>حساب طلا</th><th>حساب پول</th><th>آخرین ثبت</th></tr></thead><tbody id="pBody"></tbody></table></div></div></div>
        <div id="peerProf" hidden></div>`;
      $('pQ').addEventListener('input', renderPeerList);
      $('pAdd').onclick = () => editPeer(null);
      $('pBody').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) { peerId = tr.dataset.id; renderPeers(); } });
      $('peerProf').addEventListener('click', peerClick);
      $('peerProf').addEventListener('input', e => { if (e.target.closest('#lgForm')) ledgerHint(); });
      $('peerProf').addEventListener('change', e => { if (e.target.id === 'lgType' || e.target.id === 'lgFor') ledgerFields(); else if (e.target.id === 'lgPay' || e.target.id === 'lgAs') ledgerHint(); });
    }
    const p = peerId && db.peers.find(x => x.id === peerId);
    if (!p) peerId = null;
    $('peerList').hidden = !!p;
    $('peerProf').hidden = !p;
    if (p) renderPeer(p); else renderPeerList();
  }
  function renderPeerList() {
    const q = normFa($('pQ').value), qn = C.toEn(q).replace(/\D/g, '');
    const B = new Map(db.peers.map(p => [p.id, C.peerBalance(db, p.id)]));
    const last = new Map();
    for (const e of db.ledger) if (!e.void && e.t > (last.get(e.pid) || '')) last.set(e.pid, e.t);
    let L = db.peers.slice();
    if (q) L = L.filter(p => p.name.includes(q) || (p.note || '').includes(q) || (qn && (p.phone || '').includes(qn)));
    L.sort((a, b) => (last.get(b.id) || b.t).localeCompare(last.get(a.id) || a.t));
    const tot = [...B.values()], pos = k => sum(tot, b => Math.max(0, b[k])), neg = k => sum(tot, b => Math.max(0, -b[k]));
    $('pKpis').innerHTML = `<div class="kpi"><span>طلب طلای ما از همکاران</span><b class="pos">${fa(pos('g'), 3)} گرم</b><small>جمع حساب‌های طلبکار</small></div>
      <div class="kpi"><span>بدهی طلای ما به همکاران</span><b class="neg">${fa(neg('g'), 3)} گرم</b><small>جمع حساب‌های بدهکار</small></div>
      <div class="kpi"><span>طلب پولی ما</span><b class="pos">${C.fm(pos('m'))}</b><small>تومان</small></div>
      <div class="kpi"><span>بدهی پولی ما</span><b class="neg">${C.fm(neg('m'))}</b><small>تومان</small></div>`;
    $('pCount').textContent = fa(L.length) + ' نفر';
    $('pBody').innerHTML = L.map(p => {
      const b = B.get(p.id), t = last.get(p.id);
      return `<tr class="click" data-id="${p.id}"><td><b>${esc(p.name)}</b>${p.note ? `<small>${esc(p.note)}</small>` : ''}</td><td>${esc(p.kind)}</td><td class="n">${p.phone ? faD(p.phone) : '—'}</td><td>${balG(b.g)}</td><td>${balM(b.m)}</td><td class="n">${t ? dS(t) : '—'}</td></tr>`;
    }).join('') || `<tr class="er"><td colspan="6">${q ? 'همکاری با این مشخصات نیست.' : 'هنوز همکار یا بنکداری اضافه نشده. با دکمه‌ی «افزودن همکار یا بنکدار» شروع کنید.'}</td></tr>`;
  }
  function renderPeer(p) {
    const E = db.ledger.filter(e => e.pid === p.id).sort((a, b) => a.t.localeCompare(b.t));
    let g = 0, m = 0;
    const rows = E.map(e => {
      if (!e.void) { g += e.g; m += e.m; }
      const other = e.by || e.for, left = C.ndLeft(db, e);
      const acts = [e.gid ? `<button class="ghost sm" data-show="tx:${e.gid}">برگه</button>` : '', other && !e.void ? `<button class="ghost sm" data-peer="${other}">${esc(peerName(other))}</button>` : '',
        left > 0.0005 ? `<button class="pri sm" data-ldlv="${e.id}">تحویل</button>` : '', e.void ? '' : `<button class="ghost sm" data-lvoid="${e.id}">ابطال</button>`].join('');
      return `<tr class="${e.void ? 'void' : ''}"><td class="n">${dS(e.t)}<small>${tS(e.t)}</small></td><td>${esc(C.LEDGER[e.type].label)}</td><td title="${esc(ledgerDesc(e, true))}">${esc(ledgerDesc(e))}</td><td class="n">${chgG(e.g)}</td><td class="n">${chgT(e.m)}</td><td class="n">${e.void ? 'باطل' : balS(g, 3)}</td><td class="n">${e.void ? '' : balS(m, 0)}</td><td class="acts">${acts}</td></tr>`;
    }).reverse().join('') || '<tr class="er"><td colspan="8">هنوز چیزی در حساب این همکار ثبت نشده.</td></tr>';
    const nd = E.filter(e => C.ndLeft(db, e) > 0.0005);
    const b = C.peerBalance(db, p.id);
    $('peerProf').innerHTML = `<div class="per"><button class="ghost" data-pback="1">→ همه‌ی همکاران</button></div>
      <div class="prof"><div><h2>${esc(p.name)} <small class="muted">${esc(p.kind)}</small></h2><p>${p.phone ? 'تلفن <b class="ltr">' + faD(p.phone) + '</b>، ' : ''}از ${dS(p.t)}${p.note ? '، ' + esc(p.note) : ''}</p></div>
      <div class="row"><button class="pri" data-pstmt="1">صورت‌حساب</button><button class="ghost" data-pedit="1">ویرایش مشخصات</button></div></div>
      <p class="psum">${peerSum(p, b)}</p>
      <div class="kpis k2"><div class="kpi"><span>حساب طلا</span><b>${balG(b.g)}</b><small>به گرم طلای ۱۸ عیار${nd.length ? '، شامل آبشده‌ی تحویل‌نشده' : ''}</small></div>
      <div class="kpi"><span>حساب پول</span><b>${balM(b.m)}</b><small>تومان</small></div></div>
      ${nd.length ? `<p class="pcnote">آبشده‌ی تحویل‌نشده: ${nd.map(e => (C.MELT_IN.includes(e.type) ? 'نزد همکار ' : 'نزد ما ') + '<b>' + fa(C.ndLeft(db, e), 3) + '</b> گرم (' + (C.MELT_IN.includes(e.type) ? 'خرید ' : 'فروش ') + dS(e.t) + ')').join('، ')}. با دکمه‌ی «تحویل» در گردش حساب ثبت کنید.</p>` : ''}
      <div class="card" id="lgPick"><h3>ثبت در حساب</h3>
        <p class="muted">طلای کارکرده و آبشده‌ای که از مشتری می‌خرید یا به مشتری می‌فروشید، وقتی در برگه‌ی مشتری این همکار را انتخاب کنید، خودکار اینجا ثبت می‌شود. برای کارهای دیگر یکی را بزنید:</p>
        <div class="lgbtns">${LGG.map(([g, L]) => `<div><span class="lbl">${g}</span><div class="row">${L.map(k => `<button class="ghost" data-lgk="${k}">${LGL[k]}</button>`).join('')}</div></div>`).join('')}</div></div>
      <div class="card" id="lgForm" hidden><div class="cardhd"><h3 id="lgTitle"></h3><button class="ghost sm" data-lgx="1">بستن</button></div>
        <select id="lgType" hidden>${LG9.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
        <div class="two"><label id="lgForL" hidden>بابت<select id="lgFor"><option value="money">حساب پول</option><option value="gold">تسویه‌ی ریالی طلا (پول به‌جای طلا)</option></select></label>
        <label id="lgPayL" hidden>پول<select id="lgPay"><option value="later">بعداً، به حساب همکار</option><option value="now">همان روز پرداخت شد</option></select></label></div>
        <div class="three" id="lgF"></div>
        <div class="two"><label id="lgDlL" hidden>تحویل آبشده<select id="lgDl"><option value="1"></option><option value="0"></option></select></label>
        <label id="lgAsL" hidden>طلب ما<select id="lgAs"><option value="m">پول، به قیمت تابلو</option><option value="g">طلا، به گرم ۷۵۰</option></select></label></div>
        ${pmHtml('lg', 'روش پرداخت')}
        <label>توضیح<input id="lgNote" autocomplete="off" placeholder="مثلاً شماره فاکتور بنکدار"></label>
        <p class="hint" id="lgHint"></p>
        <div class="row"><button class="pri big" id="lgSave">ثبت در حساب</button><button class="ghost" data-lgx="1">انصراف</button></div></div>
      <div class="card"><h3>گردش حساب <span class="muted">${fa(E.length)}</span></h3><div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>نوع</th><th>جزئیات</th><th>طلا (گرم)</th><th>پول (تومان)</th><th>مانده طلا</th><th>مانده پول</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="muted">در ستون‌های طلا و پول، سبز یعنی به نفع مغازه (طلب ما بیشتر یا بدهی ما کمتر) و قرمز یعنی به نفع همکار. برای جزئیات بیشتر، نشانگر را روی شرح نگه دارید.</p></div>`;
    ledgerFields();
  }
  // The fields of one kind of entry. A price per gram comes with its مظنه; either one may be typed.
  let lgLink = null;
  // Nine kinds to choose from; with «پول» (later or the same day) and «بابت» (money, or money instead of gold)
  // they give the thirteen kinds the account keeps.
  const LG9 = [['getGoods', 'دریافت جنس از همکار'], ['giveGoods', 'دادن جنس به همکار'], ['giveUsed', 'دادن طلای کارکرده به همکار'], ['meltBuy', 'خرید آبشده از همکار'], ['meltSell', 'فروش آبشده به همکار'],
    ['giveGold', 'دادن طلا یا آبشده'], ['getGold', 'دریافت طلا یا آبشده'], ['giveMoney', 'پرداخت پول'], ['getMoney', 'دریافت پول'], ['open', 'مانده‌ی اول حساب']];
  const LGL = Object.fromEntries(LG9);
  const LGG = [['معامله‌ی آبشده و کارکرده', ['meltBuy', 'meltSell', 'giveUsed']], ['جنس نو', ['getGoods', 'giveGoods']],
    ['تسویه‌ی طلا و پول', ['giveGold', 'getGold', 'giveMoney', 'getMoney']], ['شروع حساب', ['open']]];
  // The account in one sentence: who owes whom, in gold and in money.
  function peerSum(p, b) {
    const n = esc(p.name), g = Math.abs(b.g) >= 0.0005 ? b.g : 0, m = Math.abs(b.m) >= 1 ? b.m : 0;
    if (!g && !m) return `حساب ${n} تسویه است.`;
    const part = (v, u, d) => `<b>${fa(Math.abs(v), d)}</b> ${u}`;
    const to = [g > 0 ? part(g, 'گرم طلا', 3) : '', m > 0 ? part(m, 'تومان', 0) : ''].filter(Boolean), from = [g < 0 ? part(g, 'گرم طلا', 3) : '', m < 0 ? part(m, 'تومان', 0) : ''].filter(Boolean);
    return [to.length ? `<span class="pos">${n} ${to.join(' و ')} به ما بدهکار است.</span>` : '', from.length ? `<span class="neg">ما ${from.join(' و ')} به ${n} بدهکاریم.</span>` : ''].filter(Boolean).join(' ');
  }
  function lgType() {
    const k = $('lgType').value, later = $('lgPay').value === 'later', gold = $('lgFor').value === 'gold';
    return k === 'meltBuy' ? (later ? 'meltDebt' : 'meltCash') : k === 'meltSell' ? (later ? 'meltSellDebt' : 'meltSellCash')
      : k === 'giveMoney' ? (gold ? 'payForGold' : 'giveMoney') : k === 'getMoney' ? (gold ? 'getForGold' : 'getMoney') : k;
  }
  const amtOf = e => Math.round(((e.v || {}).w || 0) * ((e.v || {}).price || 0));
  // One colleague entry in words: how much, who paid for whom, and what is still to hand over.
  // full adds what the short one leaves out: the mazaneh, the payment method, what a payment by another was for.
  function ledgerDesc(e, full) {
    const v = e.v || {}, d = [];
    if (e.type === 'viaPay' || e.type === 'viaGet') d.push((e.type === 'viaPay' ? 'به ' : 'از ') + peerName(e.for) + ' از طرف مغازه' + (full ? '، بابت «' + ((C.LEDGER[v.of] || {}).label || '') + '»' : ''));
    if (e.type === 'giveUsed') d.push(fa(v.w, 3) + ' گرم کارکرده، عیار ' + fa(v.ayar || 745) + ' = ' + fa(C.usedAt(v), 3) + ' گرم ۷۵۰' + (v.asGold ? '، به حساب طلا' : ' × ' + fa(v.bp) + ' = ' + fa(Math.round(C.usedAt(v) * v.bp)) + ' تومان'));
    else if (e.type === 'takeFrom') d.push(fa(v.w, 3) + ' گرم، ارزش ' + fa(v.V) + ' تومان؛ ' + fa(v.paid) + ' تومان به فروشنده داد، سود ما ' + fa(v.m) + ' تومان');
    else if (v.price) d.push(fa(v.w, 3) + ' گرم × ' + fa(Math.round(v.price)) + ' = ' + fa(amtOf(e)) + ' تومان' + (full && v.mz ? '، مظنه ' + fa(v.mz) : ''));
    else if (v.w) d.push(fa(v.w, 3) + ' گرم');
    if (v.wage) d.push('اجرت ' + fa(v.wage, 2) + '٪');
    if (v.wm) d.push('اجرت ' + fa(v.wm) + ' تومان');
    if (v.amt) d.push(fa(v.amt) + ' تومان');
    if (e.by) d.push((C.VIA_GIVE.includes(e.type) ? 'پرداخت توسط ' : 'دریافت توسط ') + peerName(e.by));
    if (v.nd) {
      const left = C.ndLeft(db, e), where = C.MELT_IN.includes(e.type) ? 'نزد همکار' : 'نزد ما';
      d.push(e.void ? 'تحویل‌نشده بود' : left < 0.0005 ? 'بعداً تحویل شد' : left > v.w - 0.0005 ? 'تحویل نشده، ' + where : fa(left, 3) + ' گرم هنوز ' + where);
    }
    if (e.dof) { const o = db.ledger.find(x => x.id === e.dof); if (o) d.push('تحویل آبشده‌ی ' + (C.MELT_IN.includes(o.type) ? 'خرید ' : 'فروش ') + dS(o.t)); }
    if (e.conv && !(e.note || '').includes('تبدیل سود')) d.push('تبدیل سود به آبشده');
    if (full && e.pm && e.cash) d.push(pmText(e.pm, e.cash));
    if (e.note && !(e.dof && e.note.startsWith('تحویل آبشده'))) d.push(e.note);
    return d.join('، ');
  }
  // The same, short, for the reports list (weight and sum have their own columns there).
  const ledgerShort = e => [(C.LEDGER[e.type] || {}).label, e.for ? (e.type === 'viaPay' ? 'به ' : 'از ') + peerName(e.for) : '', e.by ? 'توسط ' + peerName(e.by) : '',
    e.v && e.v.nd ? (C.ndLeft(db, e) > 0.0005 ? 'تحویل نشده' : 'بعداً تحویل شد') : '', e.note].filter(Boolean).join('، ');
  // Another colleague paying (or receiving) for the shop, when one is picked.
  const lgBy = () => '';
  function ledgerFields() {
    const k = $('lgType').value;
    $('lgForL').hidden = k !== 'giveMoney' && k !== 'getMoney';
    $('lgPayL').hidden = k !== 'meltBuy' && k !== 'meltSell';
    const t = lgType(), d = C.LEDGER[t], buy = C.MELT_IN.includes(t);
    $('lgF').innerHTML = d.f.flatMap(k => (k === 'price' ? ['mz', 'price'] : [k])).map(k => `<label>${LF[k][0]}<input data-lf="${k}" inputmode="${LF[k][1]}" dir="ltr" autocomplete="off"></label>`).join('');
    const q = k => $('lgF').querySelector(`[data-lf=${k}]`);
    lgLink = d.f.includes('price') ? mzLink(q('mz'), q('price')) : null;
    if (lgLink) lgLink.set(valueP(), mzTyped());
    $('lgDlL').hidden = !C.MELT_TR.includes(t);
    $('lgDl').options[0].text = buy ? 'همین حالا تحویل گرفتم' : 'همین حالا تحویل دادم';
    $('lgDl').options[1].text = buy ? 'تحویل نشده؛ نزد همکار می‌ماند' : 'تحویل نشده؛ نزد ما می‌ماند';
    $('lgDl').value = '1';
    // Used gold to a colleague: their fineness (745 unless changed in settings) and today's board price.
    $('lgAsL').hidden = t !== 'giveUsed';
    $('lgAs').value = 'm';
    if (t === 'giveUsed') { q('ayar').value = S.peerAyar || 745; q('bp').value = price('n') || ''; }
    ledgerHint();
  }
  const ledgerVals = () => {
    const v = {};
    for (const el of $('lgF').querySelectorAll('[data-lf]')) if (el.dataset.lf !== 'mz') v[el.dataset.lf] = num(el.value) || 0;
    if (lgLink) { const g = lgLink.get(); v.price = g.p; if (g.mz) v.mz = g.mz; }
    if (!$('lgDlL').hidden && $('lgDl').value === '0') v.nd = true;
    if (!$('lgAsL').hidden && $('lgAs').value === 'g') v.asGold = true;
    return v;
  };
  // What the entry does to this colleague's account, with another colleague paying when one is picked.
  const lgEntry = (t, v, by) => (by ? C.viaEntries(t, v).a : C.ledgerEntry(t, v));
  // Three short lines: the sum, what it does to the account(s), what it does to the shop's stock and cash.
  function ledgerHint() {
    const t = lgType(), v = ledgerVals(), by = lgBy(), r = lgEntry(t, v, by), b = C.peerBalance(db, peerId), buy = C.MELT_IN.includes(t);
    $('lgPmSel').closest('.pmw').hidden = !C.ledgerEntry(t, { w: 1, price: 1, amt: 1 }).cash || !!by;
    const L1 = [], L2 = [], L3 = [];
    if (v.price && v.w > 0) L1.push((v.mz ? `مظنه ${fa(v.mz)} ÷ ۴٫۳۳۱۸ = هر گرم ${fa(Math.round(v.price))}؛ ` : '') + `${fa(v.w, 3)} گرم × ${fa(Math.round(v.price))} = <b>${fa(Math.round(v.w * v.price))}</b> تومان`);
    else if (v.mz) L1.push(`مظنه ${fa(v.mz)} ÷ ۴٫۳۳۱۸ = هر گرم ${fa(Math.round(v.price))} تومان`);
    if (t === 'giveUsed' && v.w > 0) {
      const g7 = C.usedAt(v);
      L1.push(`${fa(v.w, 3)} گرم × عیار ${fa(v.ayar || 745)} ÷ ۷۵۰ = <b>${fa(g7, 3)}</b> گرم ۷۵۰` + (v.bp > 0 ? ` × قیمت تابلو ${fa(v.bp)} = <b>${fa(Math.round(g7 * v.bp))}</b> تومان` : ''));
      if (v.bp > 0 && price('m')) L1.push(`<span class="muted">سود ${sgf(C.peerProfit(t, v, price('m')).total)} تومان در برابر آبشده‌ی تابلو؛ چاپ نمی‌شود</span>`);
    }
    if (C.MELT_TR.includes(t) && v.w > 0 && v.price > 0 && price('m')) L1.push(`<span class="muted">سود ${sgf(C.peerProfit(t, v, price('m')).total)} تومان در برابر آبشده‌ی تابلو؛ چاپ نمی‌شود</span>`);
    const acct = (name, x, bb) => [x.g ? `طلا مانده می‌شود ${balG(bb.g + x.g)}` : '', x.m ? `پول مانده می‌شود ${balM(bb.m + x.m)}` : ''].filter(Boolean).join('، ');
    if (r.g || r.m) L2.push(`حساب ${esc(peerName(peerId))}: ${acct('', r, b)}`);
    if (by) { const x = C.viaEntries(t, v).b, bb = C.peerBalance(db, by); if (x.g || x.m) L2.push(`حساب ${esc(peerName(by))}: ${acct('', x, bb)}`); }
    if (by) L3.push('موجودی و صندوق مغازه تغییر نمی‌کند.');
    else {
      if (v.nd && v.w > 0) L3.push(buy ? `آبشده نزد همکار می‌ماند؛ با «تحویل» به موجودی اضافه می‌شود.` : `آبشده نزد ما می‌ماند؛ با «تحویل» از موجودی کم می‌شود.`);
      const st = [r.gin ? `موجودی +${fa(r.gin, 3)} گرم` : '', r.gout ? `موجودی −${fa(r.gout, 3)} گرم` : '', r.cash ? `صندوق ${sgf(r.cash)} تومان` : ''].filter(Boolean);
      if (st.length) L3.push(st.join('، ') + '.');
    }
    const h = [L1.join('؛ '), L2.join('؛ '), L3.join(' ')].filter(Boolean);
    $('lgHint').innerHTML = h.join('<br>') || 'مقدارها را بنویسید؛ اثرش بر حساب همین‌جا نشان داده می‌شود.';
  }
  // The second half of a payment made (or money received) by another colleague for the shop.
  function viaPair(e, t, v, by) {
    const x = C.viaEntries(t, v), eb = { id: uid(), pid: by, t: e.t, type: x.type, v: { ...v, of: t, g: x.b.g, m: x.b.m }, ...x.b, note: e.note, for: e.pid, link: e.id };
    e.by = by; e.link = eb.id;
    return eb;
  }
  async function saveLedger() {
    const t = lgType(), v = ledgerVals(), by = lgBy(), r = lgEntry(t, v, by);
    if (!r.g && !r.m && !r.cash && !r.gin && !r.gout) return toast('مقدار را بنویسید.');
    if (C.LEDGER[t].f.includes('w') && !(v.w > 0)) return toast('وزن را بنویسید.');
    if (C.LEDGER[t].f.includes('price') && !(v.price > 0)) return toast('قیمت هر گرم را بنویسید.');
    if (t === 'giveUsed' && !(v.bp > 0)) return toast('قیمت تابلو (طلای نو) را بنویسید.');
    if (t === 'giveUsed' && !(v.ayar >= 600 && v.ayar <= 1000)) return toast('عیار باید بین ۶۰۰ و ۱۰۰۰ باشد.');
    const pmv = PayM('lg'), pe0 = r.cash ? pmv.err(r.cash) : '';
    if (pe0) return toast(pe0);
    const e = { id: uid(), pid: peerId, t: nowIso(), type: t, v, ...r, note: normFa($('lgNote').value) };
    if (r.cash) e.pm = pmv.get(r.cash);
    // A melted gold trade is valued against the board's melted price, like a trade with a customer.
    // (Melted gold bought with the shop's profit is entered with «تبدیل به آبشده» in reports.)
    if (C.MELT_TR.includes(t)) { e.vp = price('m') || v.price; e.pf = C.peerProfit(t, v, e.vp); }
    if (t === 'giveUsed') { e.vp = price('m') || v.bp; e.pf = C.peerProfit(t, v, e.vp); }
    const add = [e];
    if (by) add.push(viaPair(e, t, v, by));
    db.ledger.push(...add);
    if (!(await persist())) { db.ledger.splice(-add.length); return; }
    toast('در حساب ' + peerName(peerId) + ' ثبت شد.');
    renderPeer(db.peers.find(x => x.id === peerId));
  }
  // Melted gold bought or sold earlier and handed over now (all or part), by the shop or by another colleague.
  async function deliverNd(e) {
    const left = C.ndLeft(db, e), buy = C.MELT_IN.includes(e.type);
    const r = await ask({
      title: buy ? 'تحویل گرفتن آبشده از ' + peerName(e.pid) : 'تحویل دادن آبشده به ' + peerName(e.pid),
      body: `<p>${buy ? 'خرید' : 'فروش'} ${dS(e.t)}: ${fa(e.v.w, 3)} گرم؛ تحویل‌نشده <b>${fa(left, 3)}</b> گرم.</p>
        <label>وزن تحویل (گرم)<input name="w" inputmode="decimal" dir="ltr" autocomplete="off" value="${left}"></label>
        <label>توضیح<input name="note" autocomplete="off" placeholder="اختیاری"></label>
        <p class="muted">${buy ? 'با تحویل، این وزن به موجودی مغازه اضافه می‌شود' : 'با تحویل، این وزن از موجودی مغازه کم می‌شود'}. اگر کمتر از مانده بنویسید، بقیه تحویل‌نشده می‌ماند.</p>`,
      ok: 'ثبت تحویل'
    });
    if (!r) return;
    const w = Math.round(num(r.w) * 1000) / 1000, by = '';
    if (!(w > 0)) return tell('ثبت نشد', '<p>وزن تحویل را بنویسید.</p>');
    if (w > left + 0.0005) return tell('ثبت نشد', `<p>وزن از مانده‌ی تحویل‌نشده (${fa(left, 3)} گرم) بیشتر است.</p>`);
    const type = buy ? 'getGold' : 'giveGold', v = { w };
    const d = { id: uid(), pid: e.pid, t: nowIso(), type, v, ...lgEntry(type, v, by), note: normFa('تحویل آبشده‌ی ' + (buy ? 'خرید ' : 'فروش ') + dS(e.t) + (r.note ? '، ' + r.note : '')), dof: e.id };
    const add = [d];
    if (by) add.push(viaPair(d, type, v, by));
    db.ledger.push(...add);
    if (!(await persist())) { db.ledger.splice(-add.length); return; }
    toast('تحویل ' + fa(w, 3) + ' گرم ثبت شد.');
    renderPeers();
  }
  // A melted gold trade not handed over, with handovers already made against it.
  const ndBusy = e => !!(e && e.v && e.v.nd && db.ledger.some(d => d.dof === e.id && !d.void));
  // Gold account gold bought from colleagues and not handed over to the shop yet.
  const goldNd = () => sum(db.ledger.filter(e => e.gid && C.MELT_IN.includes(e.type)), e => C.ndLeft(db, e));
  const ND_FIRST = '<p>بخشی از این آبشده تحویل شده است. اول ثبت‌های تحویل آن را در حساب همکار باطل کنید.</p>';
  async function editPeer(p) {
    const r = await ask({
      title: p ? 'ویرایش همکار' : 'همکار، بنکدار یا کیفی جدید',
      body: `<label>نام<input name="name" autocomplete="off" value="${p ? esc(p.name) : ''}"></label>
        <label>نوع<select name="kind">${['همکار', 'بنکدار', 'کیفی'].map(k => `<option${p && p.kind === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
        <label>تلفن<input name="phone" dir="ltr" inputmode="tel" autocomplete="off" value="${p ? esc(p.phone || '') : ''}"></label>
        <label>توضیح<input name="note" autocomplete="off" value="${p ? esc(p.note || '') : ''}" placeholder="مثلاً نام مغازه یا بازار"></label>`,
      ok: 'ذخیره'
    });
    if (!r) return;
    const n = { name: normFa(r.name), kind: r.kind, phone: C.toEn(r.phone).replace(/[^\d+]/g, ''), note: normFa(r.note) };
    if (!n.name) return tell('ذخیره نشد', '<p>نام لازم است.</p>');
    if (p) Object.assign(p, n); else { p = { id: uid(), t: new Date().toISOString(), ...n }; db.peers.push(p); }
    if (!(await persist())) return;
    peerId = p.id;
    renderPeers();
    toast('ذخیره شد.');
  }
  async function peerClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const p = db.peers.find(x => x.id === peerId);
    if (b.dataset.pback) { peerId = null; return renderPeers(); }
    if (b.dataset.pedit) return editPeer(p);
    if (b.dataset.pstmt) return openViewer(peerStatement(p), false);
    if (b.dataset.show) return showKey(b.dataset.show);
    if (b.dataset.peer) { peerId = b.dataset.peer; return renderPeers(); }
    if (b.dataset.ldlv) return deliverNd(db.ledger.find(y => y.id === b.dataset.ldlv));
    if (b.id === 'lgSave') return saveLedger();
    if (b.dataset.lgk) {
      $('lgType').value = b.dataset.lgk;
      $('lgFor').value = 'money'; $('lgPay').value = 'later';
      $('lgTitle').textContent = LGL[b.dataset.lgk];
      $('lgForm').hidden = false; $('lgPick').hidden = true;
      $('lgNote').value = '';
      ledgerFields();
      const i = $('lgF').querySelector('input');
      if (i) i.focus();
      return;
    }
    if (b.dataset.lgx) { $('lgForm').hidden = true; $('lgPick').hidden = false; return; }
    if (b.dataset.lvoid) {
      const x = db.ledger.find(y => y.id === b.dataset.lvoid);
      if (ndBusy(x)) return tell('ابطال ممکن نیست', ND_FIRST);
      // An entry made by a gold account deposit, or by a profit conversion, is voided together with it.
      const gx = x.gid && db.tx.find(y => y.id === x.gid && !y.void);
      if (gx) {
        if (!(await ask({ title: 'این ثبت از برگه‌ی مشتری آمده', body: `<p>با ابطال آن، ${esc(TITLES[kindOf(gx)])} شماره ${fy(gx.no)} (${esc(gx.cust.name)}) هم باطل می‌شود.</p>`, ok: 'ادامه' }))) return;
        return voidTx(gx);
      }
      const cv = x.conv && db.conv.find(y => y.id === x.conv && !y.void);
      if (cv) {
        if (!(await ask({ title: 'این خرید، تبدیل سود به آبشده هم هست', body: `<p>با ابطال آن، تبدیل سود ${dS(cv.t)} (${fa(cv.grams, 3)} گرم آبشده‌ی خریده‌شده با سود) هم باطل می‌شود.</p>`, ok: 'ادامه' }))) return;
        return voidConv(cv);
      }
      // Paid (or received) by another colleague: the entry in that colleague's account goes with it.
      const lk = x.link && db.ledger.find(y => y.id === x.link && !y.void);
      const r = await askVoid('ثبت «' + C.LEDGER[x.type].label + '» در حساب ' + p.name + (lk ? '، و ثبت همراه آن در حساب ' + peerName(lk.pid) : ''));
      if (!r) return;
      markVoid(x, r);
      if (lk) markVoid(lk, r);
      if (await persist()) { toast('باطل شد.'); renderPeer(p); }
    }
  }

  /* ---------------- reports ---------------- */
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mStart = d => addD(d, 1 - C.jp(d).d);
  const inPer = (j, rj, per) => j.y === rj.y && (per === 'year' || j.m === rj.m) && (per !== 'day' || j.d === rj.d);
  const sg = (v, d = 2) => '<bdi dir="ltr">' + (v >= 0 ? '+' : '−') + fa(Math.abs(v), d) + '</bdi>';
  let RP = { per: 'day', ref: new Date() }, CB = [], geo = null, RE = [];
  const custOfEv = e => (e.kind === 'conv' ? { name: 'مغازه' } : e.kind === 'peer' ? { name: (e.peer.name || '') + (e.peer.kind ? ' (' + e.peer.kind + ')' : '') }
    : e.contract ? e.contract.cust : e.tx ? e.tx.cust : e.ref.cust) || {};
  const keyOfEv = e => (e.kind === 'conv' || e.kind === 'peer' ? '' : e.kind === 'upay' ? 'up:' + e.tx.id + ':' + e.ref.id : e.kind === 'keep-out' ? 'kdl:' + e.tx.id + ':' + e.ref.id
    : e.kind === 'pay' ? (e.ref.down ? 'inst:' + e.contract.id : 'pay:' + e.contract.id + ':' + e.ref.id)
      : e.kind === 'deliver' ? 'dlv:' + e.contract.id + ':' + e.ref.id : e.kind === 'inst' ? 'inst:' + e.ref.id : 'tx:' + e.ref.id);
  const descOfEv = e => {
    const x = e.ref;
    if (e.kind === 'pay') return (x.down ? 'پیش‌پرداخت ' : '') + 'قرارداد شماره ' + fy(e.contract.no);
    if (e.kind === 'deliver') return 'قرارداد شماره ' + fy(e.contract.no) + '، ' + e.contract.items.map(i => i.name).join('، ');
    if (e.kind === 'conv') return 'سود به آبشده' + (x.src ? '، خرید از ' + peerName(x.src) : '') + (x.note ? '، ' + x.note : '');
    if (e.kind === 'upay') return 'بابت رسید خرید شماره ' + fy(e.tx.no) + (x.note ? '، ' + x.note : '');
    if (e.kind === 'keep-out') return 'برگه‌ی شماره ' + fy(e.tx.no) + '، ' + keepDesc(e.tx);
    if (e.kind === 'peer') return ledgerShort(x);
    if (e.kind === 'exch') return x.olds.map(o => o.name).join('، ') + ' ← ' + x.items.map(i => i.name).join('، ');
    if (e.kind === 'new' || e.kind === 'coin-buy' || e.kind === 'coin-sell') return [...(x.items || []).map(i => i.name), ...(x.coins || []).map(c => fa(c.n) + ' ' + c.name)].join('، ');
    if (e.kind === 'inst') return x.items.map(i => i.name).join('، ');
    if (e.kind === 'gold-dep') return 'حساب طلایی، ' + fa(x.w, 3) + ' گرم، ' + (x.src ? 'خرید از ' + peerName(x.src) : 'از موجودی مغازه');
    if (e.kind === 'gold-out') return 'تحویل از حساب طلایی' + (x.note ? '، ' + x.note : '');
    return (x.desc || '') + (x.type === 'melt' ? ' عیار ' + fa(x.ayar) : '') + (x.keep ? (x.type === 'melt' ? '، در حساب طلایی' : '، امانت') : '') + fateTxt(x);
  };
  // Signed toman, short form (12.3 million).
  // The number stays left-to-right with its sign; the word (million) follows it in the right-to-left text.
  const sgm = v => { const r = Math.round(v), [n, u] = C.fm(Math.abs(r)).split(' '); return `<bdi dir="ltr">${r < 0 ? '−' : ''}${n}</bdi>${u ? ' ' + u : ''}`; };
  const sgf = v => { const r = Math.round(v); return `<bdi dir="ltr">${r < 0 ? '−' : ''}${fa(Math.abs(r))}</bdi>`; };

  function renderReports() {
    const per = RP.per, rj = C.jp(RP.ref), all = C.events(db);
    for (const e of all) { e.j = C.jp(e.t); e.h = new Date(e.t).getHours(); }
    const E = all.filter(e => inPer(e.j, rj, per));
    RE = E;
    const lbl = per === 'day' ? C.dL(RP.ref) : per === 'month' ? C.MN[rj.m - 1] + ' ' + fy(rj.y) : 'سال ' + fy(rj.y);
    $('rLbl').textContent = lbl;
    $('rNx').disabled = inPer(C.jp(new Date()), rj, per);
    for (const b of $('rSeg').children) b.setAttribute('aria-pressed', b.dataset.per === per);
    const z = C.aggregate(E), stock = (+S.open || 0) + sum(all, e => e.in - e.out), dG = z.in - z.out, pm = valueP();
    const held = db.inst.filter(c => ['open', 'ready'].includes(instState(c))), heldW = sum(held, piecesW), goldW = C.goldBal(db), keptW = C.keptW(db);
    // Melted gold traded with colleagues and not handed over yet: with them for us, or with us for them.
    const ndIn = sum(db.ledger.filter(e => C.MELT_IN.includes(e.type)), e => C.ndLeft(db, e)), ndOut = sum(db.ledger.filter(e => C.MELT_OUT.includes(e.type)), e => C.ndLeft(db, e));
    // Gold account gold bought from a colleague and still with them is the customers', but not in the shop yet.
    const ndGold = goldNd(), goldIn = Math.max(0, goldW - ndGold);
    const wp = z.wage - z.bw, dues = sum(db.tx, C.txDue), credit = sum(db.tx, C.custDue);
    const cb = C.coinBook(db, S.coinOpen), coinN = sum(Object.values(cb), b => Math.max(0, b.n));
    $('rFind').innerHTML = E.length ? `${esc(lbl)}: ${fa(z.out, 2)} گرم فروش، ${fa(z.in, 2)} گرم خرید، سود ${sgm(z.total)} تومان` : `${esc(lbl)}: معامله‌ای ثبت نشده`;
    const tile = ([c, a, b, d]) => `<div class="kpi ${c}"><span>${a}</span><b>${b}</b><small>${d}</small></div>`;
    const H = [
      ['hero', 'آبشده‌ی خریده‌شده با سود', fa(z.cvG, 3) + ' گرم', z.cvN ? fa(z.cvN) + ' بار تبدیل سود به آبشده، ' + C.fm(z.cvA) + ' تومان' : 'با «تبدیل به آبشده» در کادر پایین اضافه می‌شود'],
      ['hero', 'سود کل', sgm(z.total) + ' <small>تومان</small>', pm ? '≈ ' + sg(z.total / pm, 3) + ' گرم آبشده به قیمت امروز' : 'مبلغ دریافتی منهای ارزش طلا و اجرت بنکدار'],
      ['hero', 'سود اجرت', sgm(wp) + ' <small>تومان</small>', 'اجرت ' + C.fm(z.wage) + ' منهای اجرت بنکدار ' + C.fm(z.bw)]
    ];
    const K = [
      ['', 'فروش طلای نو', fa(z.nW, 2) + ' گرم', C.fm(z.nA - z.cnA) + ' تومان، ' + fa(z.nN) + ' فاکتور'],
      ['', 'سکه: فروش / خرید', fa(z.cN) + ' / ' + fa(z.cbN) + ' عدد', (z.cN || z.cbN ? C.fm(z.cA) + ' / ' + C.fm(z.cbA) + ' تومان، ' : '') + 'موجودی ' + fa(coinN) + ' عدد'],
      ['', 'معاوضه: نو داده / کهنه گرفته', fa(z.xW, 2) + ' / ' + fa(z.xI, 2) + ' گرم', fa(z.xN) + ' فاکتور، مابه‌التفاوت ' + sgm(z.xA) + ' تومان'],
      ['', 'قرارداد قسطی', fa(z.iW, 2) + ' گرم', fa(z.iN) + ' قرارداد، ' + C.fm(z.iA) + ' تومان به قیمت روز'],
      ['', 'اقساط دریافتی', C.fm(z.payA) + ' <small>تومان</small>', fa(z.payG, 3) + ' گرم از بدهی‌ها کم شد'],
      ['', 'تحویل طلای قسطی', fa(z.dW, 2) + ' گرم', fa(z.dN) + ' تحویل پس از تسویه'],
      ['', 'امانت دست دوم نزد مغازه', fa(keptW, 2) + ' گرم', fa(keptTx().length) + ' برگه؛ این بازه ' + fa(z.kpN) + ' فروش امانی، ' + fa(z.kN) + ' تحویل (' + fa(z.kW, 2) + ' گرم)'],
      [credit ? 'warn' : '', 'نسیه‌ی طلای نو: داده / دریافت', C.fm(z.crG) + ' / ' + C.fm(z.crA) + ' <small>تومان</small>', fa(z.crGN) + ' فاکتور نسیه، ' + fa(z.crN) + ' دریافت؛ ' + (credit ? 'مانده‌ی کل تا امروز ' + C.fm(credit) + ' تومان' : 'نسیه‌ی پرداخت‌نشده‌ای نیست')],
      ['', 'دست دوم: خرید / فروش', fa(z.uB, 2) + ' / ' + fa(z.uS, 2) + ' گرم', C.fm(z.uBA) + ' / ' + C.fm(z.uSA) + ' تومان'],
      ['', 'آبشده ۷۵۰: خرید / فروش', fa(z.mB, 2) + ' / ' + fa(z.mS, 2) + ' گرم', C.fm(z.mBA) + ' / ' + C.fm(z.mSA) + ' تومان' + (z.gdN ? '، فروش شامل حساب طلایی' : '')],
      ['', 'حساب طلایی: واریز / تحویل', fa(z.gdG + z.mkG, 3) + ' / ' + fa(z.goG, 3) + ' گرم', C.fm(z.gdA) + ' تومان، ' + fa(z.gdN) + ' واریز' + (z.mkN ? '، ' + fa(z.mkN) + ' خرید آبشده که در حساب ماند' : '') + '؛ مانده‌ی حساب‌ها ' + fa(goldW, 3) + ' گرم' + (ndGold > 0.0005 ? '، ' + fa(ndGold, 3) + ' گرم آن هنوز نزد همکاران' : '')],
      [dues ? 'warn' : '', 'پرداخت بعدی به فروشندگان', C.fm(z.upA) + ' <small>تومان</small>', fa(z.upN) + ' پرداخت؛ ' + (dues ? 'مانده‌ی پرداخت‌نشده تا امروز ' + C.fm(dues) + ' تومان' : 'طلب پرداخت‌نشده‌ای نیست')],
      ['', 'همکاران: طلای ورودی / خروجی', fa(z.prIn, 2) + ' / ' + fa(z.prOut, 2) + ' گرم', fa(z.prN) + ' ثبت' + (z.qB || z.qS ? '؛ آبشده: خرید ' + fa(z.qB, 2) + ' / فروش ' + fa(z.qS, 2) + ' گرم' : '') + (ndIn > 0.0005 || ndOut > 0.0005 ? '؛ تحویل‌نشده: نزد همکاران ' + fa(ndIn, 2) + '، نزد ما ' + fa(ndOut, 2) + ' گرم' : '')],
      ['', 'تغییر موجودی طلا', `<span class="${dG >= 0 ? 'pos' : 'neg'}">${sg(dG)} گرم</span>`, 'موجودی فعلی <bdi dir="ltr">' + (stock < 0 ? '−' : '') + fa(Math.abs(stock), 2) + '</bdi> گرم' + (heldW || goldIn > 0.0005 || keptW || ndOut > 0.0005 ? '، شامل ' + [heldW ? fa(heldW, 2) + ' گرم طلای قسطی' : '', goldIn > 0.0005 ? fa(goldIn, 2) + ' گرم حساب طلایی' : '', keptW ? fa(keptW, 2) + ' گرم امانت مشتریان' : '', ndOut > 0.0005 ? fa(ndOut, 2) + ' گرم آبشده‌ی فروخته به همکاران' : ''].filter(Boolean).join(' و ') : '')],
      ['', 'دریافتی منهای پرداختی', `<span class="${z.cash >= 0 ? 'pos' : 'neg'}">${sgm(z.cash)}</span>`, 'تومان، همه‌ی روش‌ها؛ نقد جدا در کادر صندوق']
    ];
    $('kpis').innerHTML = `<div class="kpis k3">${H.map(tile).join('')}</div><div class="kpis">${K.map(tile).join('')}</div>`;
    renderConv();
    renderCash(z, all, per);
    renderCount(stock);
    renderCoinStock();

    if (per === 'day') CB = Array.from({ length: 15 }, (_, i) => ({ k: fa(i + 8), f: 'ساعت ' + fa(i + 8), s: 0, b: 0, a: 0 }));
    else if (per === 'month') CB = Array.from({ length: rj.m <= 6 ? 31 : 30 }, (_, i) => ({ k: fa(i + 1), f: fa(i + 1) + ' ' + C.MN[rj.m - 1], s: 0, b: 0, a: 0 }));
    else CB = C.MN.map(m => ({ k: m, sh: m.slice(0, 3), f: m + ' ' + fy(rj.y), s: 0, b: 0, a: 0 }));
    for (const e of E) {
      const b = CB[per === 'day' ? Math.min(14, Math.max(0, e.h - 8)) : per === 'month' ? e.j.d - 1 : e.j.m - 1];
      if (!b) continue;
      b.s += e.out; b.b += e.in;
      if (e.out) b.a += e.amount;
    }
    draw();

    // Where the profit came from. The parts add up to the total.
    // The wholesaler's wage is paid to the wholesaler, so it comes off the wage before profit.
    const xOld = z.trade - z.pUsed - z.pMelt;
    const B = [
      ['اجرت فروش', z.wage, 'in'], ['منهای اجرت بنکدار', -z.bw, 'in'], ['سود اجرت', wp, 'em'],
      ['درصد ثابت اول (سود فروش)', z.p7], ['درصد ثابت دوم (مالیات)', z.p2],
      ['فرق قیمت طلای نو و آبشده', z.diff], ['خرید و فروش دست دوم', z.pUsed], ['خرید و فروش آبشده', z.pMelt]
    ];
    if (Math.abs(xOld) >= 1) B.push(['طلای کهنه‌ی معاوضه', xOld]);
    if (Math.abs(z.coin) >= 1) B.push(['سود سکه', z.coin]);
    if (Math.abs(z.other) >= 1) B.push(['گرد کردن مبلغ‌ها', z.other]);
    $('howF').innerHTML = B.map(([a, v, c]) => `<div class="${c || ''}"><span>${esc(a)}</span><b>${sgf(v)}</b></div>`).join('') +
      `<div class="tot"><span>سود کل (تومان)</span><b>${sgf(z.total)}</b></div>` +
      `<div class="in"><span>از فروش نقدی</span><b>${sgf(z.pNew)}</b></div>${z.xN ? `<div class="in"><span>از معاوضه</span><b>${sgf(z.pExch)}</b></div>` : ''}<div class="in"><span>از اقساط</span><b>${sgf(z.pInst)}</b></div>${Math.abs(z.pCoin) >= 1 ? `<div class="in"><span>از سکه</span><b>${sgf(z.pCoin)}</b></div>` : ''}`;
    const ls = E.slice().reverse().find(e => e.kind === 'new' && e.ref.vp);
    $('howEx').innerHTML = 'سود هر فروش = مبلغ دریافتی منهای ارزش وزن طلا به قیمت آبشده‌ی همان لحظه، منهای اجرت بنکدار. ' + (ls && ls.ref.items.length ? (() => {
      const x = ls.ref, ga = sum(x.items, i => i.amount), eq = ga / x.vp, bw = x.pf.bw || 0;
      return `مثال، آخرین فاکتور این بازه: ${esc(x.items.map(i => i.name).join('، '))} ${fa(x.w, 3)} گرم، دریافتی ${C.fm(ga)} تومان = ${fa(eq, 3)} گرم آبشده${bw ? '، منهای اجرت بنکدار ' + fa(bw / x.vp, 3) + ' گرم' : ''} ← سود <b class="pos">${fa(eq - x.w - bw / x.vp, 3)}</b> گرم، ${C.fm(x.pf.total - (x.pf.coin || 0))} تومان. `;
    })() : '') + 'در قسطی، سود هر پرداخت به نسبت وزنی که از بدهی کم می‌کند حساب می‌شود. سود سکه = قیمت فروش منهای میانگین قیمت خرید.';

    renderRTable();
  }
  // The list of records in the period, with its own search.
  function renderRTable() {
    const per = RP.per, q = normFa($('rQ').value), qn = C.toEn(q).replace(/\D/g, '');
    let F = RE;
    if (q) F = F.filter(e => { const cu = custOfEv(e); return (cu.name || '').includes(q) || descOfEv(e).includes(q) || C.KIND[e.kind].includes(q) || (qn && ((cu.nid || '').includes(qn) || (cu.phone || '').includes(qn) || String(e.no) === qn)); });
    const rows = F.slice(-300).reverse();
    $('rCount').textContent = F.length > 300 ? `(۳۰۰ مورد آخر از ${fa(F.length)})` : `(${fa(F.length)} مورد${q ? ' از ' + fa(RE.length) : ''})`;
    $('rBody').innerHTML = rows.map(e => {
      const k = keyOfEv(e), pk = e.kind === 'peer' ? e.ref.pid : e.kind === 'conv' && e.ref.src ? e.ref.src : '', pf = e.pf.total;
      const pcell = e.kind === 'conv' ? `<small class="pos">+${fa(e.conv, 3)} گرم طلای اضافه</small>` : pf ? `<span class="${pf >= 0 ? 'pos' : 'neg'}">${sgf(pf)}</span>` : '—';
      return `<tr${k ? ` class="click" data-show="${k}"` : pk ? ` class="click" data-peer="${pk}"` : ''}><td class="n">${per === 'day' ? '' : dS(e.t) + '، '}${tS(e.t)}</td><td class="n">${e.no ? fy(e.no) : '—'}</td><td>${tag(e.kind)}</td><td>${esc(custOfEv(e).name || '')}<small>${esc(descOfEv(e))}</small></td><td class="n">${e.w ? fa(e.w, 3) : '—'}</td><td class="n">${e.amount ? fa(e.amount) : '—'}</td><td class="n">${pcell}</td></tr>`;
    }).join('') || `<tr class="er"><td colspan="7">${q ? 'موردی با این جستجو نیست.' : 'در این بازه معامله‌ای نیست.'}</td></tr>`;
  }

  /* ---------------- cash drawer ---------------- */
  // Money in and out by method for the period. For one day also the drawer: the cash that should be
  // in it (the last count before this day, plus cash in, minus cash out) against what is counted.
  const cashPart = e => (e.cash ? C.pmOf(e.pm, e.cash).cash : 0);
  function drawer(all, ref) {
    const day = C.dKey(ref), d0 = new Date(ref); d0.setHours(0, 0, 0, 0);
    const d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
    const closes = (db.closes || []).filter(x => !x.void).sort((a, b) => a.t.localeCompare(b.t));
    const prev = closes.filter(x => x.day < day).pop(), from = prev ? new Date(prev.t) : null;
    const open = (prev ? prev.counted : +S.cash0 || 0) + sum(all.filter(e => e.cash && new Date(e.t) < d0 && (!from || new Date(e.t) > from)), cashPart);
    const T = all.filter(e => e.cash && new Date(e.t) >= d0 && new Date(e.t) < d1).map(cashPart);
    const cin = sum(T.filter(v => v > 0), v => v), cout = -sum(T.filter(v => v < 0), v => v);
    return { day, open, cin, cout, exp: open + cin - cout, last: closes.filter(x => x.day === day).pop(), end: d1 };
  }
  const diffTxt = d => (Math.abs(d) < 1 ? '<b class="pos">درست است</b>' : d < 0 ? `<b class="neg">${fa(-d)} تومان کسری</b>` : `<b class="neg">${fa(d)} تومان اضافه</b>`);
  function renderCash(z, all, per) {
    const tbl = `<table class="lt"><thead><tr><th>روش</th><th>دریافت (تومان)</th><th>پرداخت (تومان)</th><th>خالص</th></tr></thead><tbody>${Object.keys(C.PM).map(k => `<tr><td>${C.PM[k]}</td><td class="n">${fa(z.pm[k].in)}</td><td class="n">${fa(z.pm[k].out)}</td><td class="n">${sgf(z.pm[k].in - z.pm[k].out)}</td></tr>`).join('')}</tbody></table>`;
    if (per !== 'day') { $('cashBox').innerHTML = `<h3>دریافت و پرداخت به تفکیک روش</h3><div class="scroll">${tbl}</div>`; return; }
    const D = drawer(all, RP.ref);
    $('cashBox').innerHTML = `<h3>صندوق ${esc(C.dL(RP.ref))}</h3><div class="cashg"><div class="scroll">${tbl}</div>
      <div class="drawer"><dl><dt>موجودی اول صندوق</dt><dd>${sgf(D.open)}</dd><dt>دریافت نقدی</dt><dd>+${fa(D.cin)}</dd><dt>پرداخت نقدی</dt><dd>−${fa(D.cout)}</dd><dt class="em">نقدی که باید در صندوق باشد</dt><dd class="em">${sgf(D.exp)}</dd></dl>
      ${D.last ? `<p class="muted">بسته شد ساعت ${tS(D.last.t)}: شمارش ${fa(D.last.counted)} تومان، ${diffTxt(D.last.diff)}${D.last.note ? '، ' + esc(D.last.note) : ''}</p>` : ''}
      <div class="two"><label>شمارش صندوق (تومان)<input id="ccCount" inputmode="numeric" dir="ltr" autocomplete="off"></label><label>توضیح<input id="ccNote" autocomplete="off" placeholder="اختیاری"></label></div>
      <p class="hint" id="ccHint">پول صندوق را بشمارید و بنویسید؛ کسری یا اضافه همین‌جا نشان داده می‌شود.</p>
      <div class="row"><button class="pri" id="ccSave">ثبت بستن صندوق</button></div></div></div>`;
  }
  $('cashBox').addEventListener('input', e => {
    if (e.target.id !== 'ccCount') return;
    const v = $('ccCount').value.trim(), D = drawer(C.events(db), RP.ref);
    $('ccHint').innerHTML = v === '' ? 'پول صندوق را بشمارید و بنویسید.' : 'نسبت به حساب: ' + diffTxt(Math.round(num(v)) - D.exp);
  });
  $('cashBox').addEventListener('click', async e => {
    if (e.target.id !== 'ccSave') return;
    const v = $('ccCount').value.trim();
    if (v === '') { toast('پول صندوق را بشمارید و بنویسید.'); $('ccCount').focus(); return; }
    const D = drawer(C.events(db), RP.ref), counted = Math.round(num(v)), today = D.day === C.dKey(new Date());
    // A day closed afterwards is closed at its end, so the next day starts from this count.
    const t = today ? nowIso() : new Date(D.end - 1000).toISOString();
    const x = { id: uid(), day: D.day, t, open: Math.round(D.open), expected: Math.round(D.exp), counted, diff: counted - Math.round(D.exp), note: normFa($('ccNote').value) };
    db.closes = [...(db.closes || []), x];
    if (!(await persist())) { db.closes.pop(); return; }
    toast('بستن صندوق ثبت شد: ' + (Math.abs(x.diff) < 1 ? 'درست است.' : x.diff < 0 ? fa(-x.diff) + ' تومان کسری.' : fa(x.diff) + ' تومان اضافه.'));
    renderReports();
  });

  /* ---------------- gold stock count ---------------- */
  // Like closing the drawer: the gold in the shop is weighed and compared with the stock the program
  // keeps. The difference is recorded, and when asked the program's stock is set to the weight found.
  const gDiff = d => (Math.abs(d) < 0.0005 ? 'درست است' : d < 0 ? fa(-d, 3) + ' گرم کسری' : fa(d, 3) + ' گرم اضافه');
  let stockCalc = 0;
  function renderCount(stock) {
    stockCalc = Math.round(stock * 1000) / 1000;
    const L = db.counts.slice().reverse().slice(0, 6);
    $('countBox').innerHTML = `<h3>شمارش موجودی طلا</h3><div class="cashg"><div class="drawer">
      <dl><dt class="em">موجودی طبق برنامه</dt><dd class="em">${fa(stockCalc, 3)} گرم</dd></dl>
      <div class="two"><label>وزن واقعی طلای مغازه (گرم)<input id="ktW" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="0.000"></label><label>توضیح<input id="ktNote" autocomplete="off" placeholder="اختیاری"></label></div>
      <label class="chk"><input type="checkbox" id="ktAdj"> موجودی برنامه با همین وزن اصلاح شود</label>
      <p class="hint" id="ktHint">همه‌ی طلای مغازه را وزن کنید و بنویسید (آبشده به وزن ۷۵۰). طلای قسطی، حساب طلایی و امانت مشتریان هم جزو موجودی است.</p>
      <div class="row"><button class="pri" id="ktSave">ثبت شمارش</button></div></div>
      <div class="scroll">${L.length ? `<table class="lt"><thead><tr><th>تاریخ</th><th>وزن واقعی</th><th>طبق برنامه</th><th>نتیجه</th><th></th></tr></thead><tbody>${L.map(k => `<tr class="${k.void ? 'void' : ''}"><td class="n">${dS(k.t)}، ${tS(k.t)}</td><td class="n">${fa(k.w, 3)}</td><td class="n">${fa(k.calc, 3)}</td><td>${gDiff(k.w - k.calc)}${k.adj ? '<small>موجودی اصلاح شد</small>' : ''}${k.note ? '<small>' + esc(k.note) + '</small>' : ''}</td><td class="acts">${k.void ? '<small>باطل</small>' : `<button class="ghost sm" data-vcount="${k.id}">ابطال</button>`}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">هنوز شمارشی ثبت نشده.</p>'}</div></div>`;
  }
  $('countBox').addEventListener('input', e => {
    if (e.target.id !== 'ktW') return;
    const v = $('ktW').value.trim();
    $('ktHint').innerHTML = v === '' ? 'همه‌ی طلای مغازه را وزن کنید و بنویسید.' : 'نسبت به برنامه: <b>' + gDiff(Math.round(num(v) * 1000) / 1000 - stockCalc) + '</b>';
  });
  $('countBox').addEventListener('click', async e => {
    const vb = e.target.closest('[data-vcount]');
    if (vb) {
      const k = db.counts.find(x => x.id === vb.dataset.vcount);
      const r = k && (await askVoid('شمارش موجودی ' + dS(k.t) + (k.adj ? '، و اصلاح موجودی همراه آن' : '')));
      if (!r) return;
      markVoid(k, r);
      if (await persist()) { toast('باطل شد.'); renderReports(); }
      return;
    }
    if (e.target.id !== 'ktSave') return;
    const v = $('ktW').value.trim(), w = Math.round(num(v) * 1000) / 1000;
    if (v === '' || !(w >= 0)) { toast('وزن واقعی طلای مغازه را بنویسید.'); $('ktW').focus(); return; }
    const k = { id: uid(), t: nowIso(), w, calc: stockCalc, adj: $('ktAdj').checked, note: normFa($('ktNote').value) };
    db.counts.push(k);
    if (!(await persist())) { db.counts.pop(); return; }
    toast('شمارش ثبت شد: ' + gDiff(w - k.calc) + (k.adj && Math.abs(w - k.calc) >= 0.0005 ? '؛ موجودی اصلاح شد.' : '.'));
    renderReports();
  });

  /* ---------------- profit to melted gold ---------------- */
  // The profit not yet turned into gold. When the owner buys melted gold with it, the grams bought
  // become "gold added". If that purchase was also entered in the melted tab, it must not count twice in stock.
  function renderConv() {
    const bal = C.unconverted(db), pm = price('m');
    const L = db.conv.slice().reverse().slice(0, 6);
    const tot = db.conv.filter(v => !v.void);
    $('convBox').innerHTML = `<div class="cardhd"><h3>سودی که هنوز آبشده نشده</h3><button class="pri" id="convBtn">تبدیل به آبشده</button></div>
      <p class="cbal"><b class="${Math.round(bal) >= 0 ? '' : 'neg'}">${sgf(bal)}</b> تومان${pm && bal > 0 ? `<span>≈ ${fa(bal / pm, 3)} گرم آبشده به قیمت امروز</span>` : ''}</p>
      <p class="muted">سود همه‌ی معامله‌ها تا امروز، منهای سودی که قبلاً به آبشده تبدیل کرده‌اید. وقتی با این پول آبشده خریدید، «تبدیل به آبشده» را بزنید، همکار و وزن و مظنه را بنویسید؛ خرید در حساب همان همکار هم ثبت می‌شود و پس از تأیید شما همان وزن «آبشده‌ی خریده‌شده با سود» حساب می‌شود. تا امروز: ${fa(sum(tot, v => v.grams), 3)} گرم از ${fa(tot.length)} تبدیل.</p>
      ${L.length ? `<div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>آبشده (گرم)</th><th>از سود (تومان)</th><th>خرید از</th><th>توضیح</th><th></th></tr></thead><tbody>${L.map(v => `<tr class="${v.void ? 'void' : ''}"><td class="n">${dS(v.t)}، ${tS(v.t)}</td><td class="n">${fa(v.grams, 3)}</td><td class="n">${fa(v.amount)}</td><td>${v.src ? `<button class="lnk" data-peer="${v.src}">${esc(peerName(v.src))}</button><small>${v.later ? 'پول بعداً، به حسابش' : 'پول همان روز'}${v.nd ? '؛ آبشده نزد همکار' : ''}</small>` : v.stock ? 'پول از صندوق' : '<small>خرید جای دیگر ثبت شده</small>'}</td><td>${esc(v.note || '')}${v.mz ? `<small>مظنه ${fa(v.mz)}</small>` : ''}</td><td class="acts">${v.void ? '<small>باطل</small>' : `<button class="ghost sm" data-vconv="${v.id}">ابطال</button>`}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }
  const openPeer = id => { peerId = id; show('peers'); };
  // The owner buys melted gold with the profit: from a colleague (entered in that colleague's account, paid
  // now or owed), from someone else with money from the drawer, or a purchase already entered elsewhere.
  async function convert() {
    const bal = Math.max(0, Math.round(C.unconverted(db))), pm0 = price('m'), cl = S.convLast || {};
    const has = v => v === 'cash' || v === 'rec' || db.peers.some(x => x.id === v);
    const src0 = has(cl.src) ? cl.src : db.peers.length ? db.peers[0].id : 'cash';
    let link = null;
    const r = await askLive({
      title: 'تبدیل سود به آبشده',
      body: `<p>سودی که هنوز آبشده نشده: <b>${fa(bal)}</b> تومان${pm0 && bal ? '، به قیمت امروز ≈ ' + fa(bal / pm0, 3) + ' گرم آبشده' : ''}</p>
        <label>آبشده را از کجا خریدید؟<select name="src">${db.peers.map(x => `<option value="${x.id}"${x.id === src0 ? ' selected' : ''}>${esc(x.name)}${x.kind ? ' (' + esc(x.kind) + ')' : ''}</option>`).join('')}
          <option value="cash"${src0 === 'cash' ? ' selected' : ''}>از کس دیگری؛ پول از صندوق</option><option value="rec"${src0 === 'rec' ? ' selected' : ''}>خریدش را قبلاً جای دیگری ثبت کرده‌ام</option></select></label>
        <div class="two"><label>وزن آبشده‌ی خریداری‌شده (گرم)<input name="grams" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="0.000"></label><label>مبلغ (تومان)<input name="amount" dir="ltr" readonly tabindex="-1" placeholder="وزن × قیمت هر گرم"></label></div>
        ${mzHtml('mz', 'p')}
        <div class="two" data-w="later"><label>پول همکار<select name="later"><option value="1"${cl.later === false ? '' : ' selected'}>بعداً، به حساب همکار</option><option value="0"${cl.later === false ? ' selected' : ''}>همین حالا پرداخت شد</option></select></label>
        <label>آبشده<select name="nd"><option value="0">تحویل گرفتم</option><option value="1">نزد همکار ماند</option></select></label></div>
        <div data-w="pm">${pmAskHtml('روش پرداخت')}</div>
        <label>توضیح<input name="note" autocomplete="off" placeholder="اختیاری"></label>
        <p class="hint" data-h></p>`,
      ok: 'تأیید و ثبت'
    }, B => {
      const q = n => B.querySelector(`[name=${n}]`), w = n => B.querySelector(`[data-w=${n}]`);
      const upd = () => {
        const src = q('src').value, peer = src !== 'cash' && src !== 'rec', later = q('later').value === '1', nd = q('nd').value === '1';
        const g = Math.round(num(q('grams').value) * 1000) / 1000, pr = link.get(), amount = g > 0 && pr.p > 0 ? Math.round(g * pr.p) : 0;
        q('amount').value = amount ? fa(amount) : '';
        w('later').hidden = !peer;
        w('pm').hidden = peer ? later : src !== 'cash';
        const h = [];
        if (!db.peers.length) h.push('برای ثبت در حساب همکار، اول همکار را در سربرگ «همکاران» اضافه کنید.');
        if (pr.mz) h.push(`مظنه ${fa(pr.mz)} ÷ ۴٫۳۳۱۸ = هر گرم ${fa(Math.round(pr.p))} تومان`);
        if (!amount) h.push('وزن آبشده و مظنه (یا قیمت هر گرم) را بنویسید.');
        else {
          h.push(`${fa(g, 3)} گرم × ${fa(Math.round(pr.p))} = <b>${fa(amount)}</b> تومان؛ این وزن «آبشده‌ی خریده‌شده با سود» حساب و مبلغ از سود تبدیل‌نشده کم می‌شود.`);
          h.push(peer ? `در حساب ${esc(peerName(src))}: ${fa(g, 3)} گرم آبشده ${nd ? '<b>نزد همکار ماند</b> (طلب طلای ما؛ موجودی با «تحویل» اضافه می‌شود)' : 'دریافت شد'}، ${later ? `<b>${fa(amount)}</b> تومان بدهی ما` : `${fa(amount)} تومان پرداخت همین حالا`}.`
            : src === 'cash' ? `${fa(g, 3)} گرم به موجودی اضافه و ${fa(amount)} تومان از صندوق کم می‌شود.` : 'موجودی و صندوق تغییر نمی‌کند، چون خرید جای دیگری ثبت شده است.');
          if (amount > bal) h.push(`<span class="err">از سودی که هنوز آبشده نشده (${fa(bal)} تومان) بیشتر است.</span>`);
        }
        B.querySelector('[data-h]').innerHTML = h.join('<br>');
      };
      link = mzLink(q('mz'), q('p'));
      link.set(pm0, mzTyped());
      for (const el of B.querySelectorAll('input,select')) { el.addEventListener('input', upd); el.addEventListener('change', upd); }
      upd();
      q('grams').focus();
    });
    if (!r) return;
    const src = r.src, peer = src !== 'cash' && src !== 'rec', later = peer && r.later === '1', nd = peer && r.nd === '1';
    const grams = Math.round(num(r.grams) * 1000) / 1000, pr = link.get(), amount = Math.round(grams * pr.p);
    if (!(grams > 0 && grams < 10000)) return tell('ثبت نشد', '<p>وزن آبشده را درست بنویسید.</p>');
    if (!(pr.p > 0)) return tell('ثبت نشد', '<p>مظنه یا قیمت هر گرم را بنویسید.</p>');
    if (amount > bal && !(await ask({ title: 'مبلغ بیشتر از سود است', body: `<p>${fa(amount)} تومان از سودی که هنوز آبشده نشده (${fa(bal)} تومان) بیشتر است. همین ثبت شود؟</p>`, ok: 'بله، ثبت کن' }))) return;
    // A typo in the price shows up as a price far from today's melted price.
    if (pm0 && Math.abs(pr.p / pm0 - 1) > 0.15 && !(await ask({ title: 'قیمت را دوباره نگاه کنید', body: `<p>هر گرم ${fa(Math.round(pr.p))} تومان نوشته شده، ولی آبشده‌ی امروز هر گرم ${fa(pm0)} تومان (مظنه ${fa(mzNow())}) است.</p><p class="muted">اگر درست است، ثبت کنید.</p>`, ok: 'درست است، ثبت کن', cancel: 'برمی‌گردم' }))) return;
    const paidNow = peer ? !later : src === 'cash', pe0 = paidNow ? pmErr(r, amount) : '';
    if (pe0) return tell('ثبت نشد', `<p>${esc(pe0)}</p>`);
    const v = { id: uid(), t: nowIso(), amount, grams, p: pr.p, stock: src === 'cash', note: normFa(r.note) };
    if (pr.mz) v.mz = pr.mz;
    let e = null;
    if (peer) {
      const type = later ? 'meltDebt' : 'meltCash', lv = { w: grams, price: pr.p, ...(pr.mz ? { mz: pr.mz } : {}), ...(nd ? { nd: true } : {}) };
      e = { id: uid(), pid: src, t: v.t, type, v: lv, ...C.ledgerEntry(type, lv), note: 'تبدیل سود به آبشده' + (v.note ? '، ' + v.note : ''), conv: v.id };
      if (!later) e.pm = pmFromVals(r, e.cash);
      Object.assign(v, { src, later, lid: e.id });
      if (nd) v.nd = true;
      db.ledger.push(e);
    } else if (src === 'cash') v.pm = pmFromVals(r, amount);
    db.conv.push(v);
    S.convLast = { src, later: peer ? later : cl.later };
    if (!(await persist())) { db.conv.pop(); if (e) db.ledger.pop(); return; }
    toast(fa(grams, 3) + ' گرم به «آبشده‌ی خریده‌شده با سود» افزوده شد' + (peer ? ' و در حساب ' + peerName(src) + ' ثبت شد.' : '.'));
    renderReports();
  }
  // A conversion bought from a colleague is voided with its entry in that colleague's account.
  async function voidConv(v) {
    if (!v || v.void) return;
    const le = v.lid && db.ledger.find(e => e.id === v.lid && !e.void);
    if (ndBusy(le)) return tell('ابطال ممکن نیست', ND_FIRST);
    const r = await askVoid('تبدیل سود ' + dS(v.t) + '، ' + fa(v.grams, 3) + ' گرم' + (le ? '، و خرید آن در حساب ' + peerName(le.pid) : ''));
    if (!r) return;
    markVoid(v, r);
    if (le) markVoid(le, r);
    await afterVoid();
  }
  $('convBox').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'convBtn') return convert();
    if (b.dataset.vconv) return voidConv(db.conv.find(v => v.id === b.dataset.vconv));
    if (b.dataset.peer) return openPeer(b.dataset.peer);
  });
  $('rBody').addEventListener('click', e => { const tr = e.target.closest('tr'); if (tr && tr.dataset.show) showKey(tr.dataset.show); else if (tr && tr.dataset.peer) openPeer(tr.dataset.peer); });
  $('rQ').addEventListener('input', renderRTable);

  const nice = v => { const e = 10 ** Math.floor(Math.log10(v / 2)), f = v / 2 / e, s = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10; return s * e * 2; };
  const sv = $('chart'), tip = $('tip');
  const bar = (x, y, w, h, up) => {
    const r = Math.min(3, w / 2, h);
    return up ? `<path class="bs" d="M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z"/>`
      : `<path class="bb" d="M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z"/>`;
  };
  function draw() {
    const W = sv.clientWidth, H = sv.clientHeight;
    if (!W || !H || !CB.length) return;
    const m = { t: 12, b: 28, l: 46, r: 4 }, pw = W - m.l - m.r, ph = H - m.t - m.b, n = CB.length, bw = pw / n, y0 = m.t + ph / 2;
    let mx = 0;
    for (const b of CB) mx = Math.max(mx, b.s, b.b);
    const top = nice(mx || 1), k = ph / 2 / top, X = i => m.l + pw - (i + 1) * bw;
    geo = { m, pw, bw, W };
    let g = `<rect class="hl" x="0" y="${m.t}" width="${bw}" height="${ph}" visibility="hidden"/>`;
    for (const v of [top, top / 2, -top / 2, -top]) { const y = y0 - v * k; g += `<line class="gl" x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}"/><text x="${m.l - 8}" y="${y + 4}" text-anchor="end">${fa(Math.abs(v), 1)}</text>`; }
    const bwid = Math.max(2, Math.min(30, bw * 0.62)), sh = CB[0].sh && bw < 64, lw = CB[0].sh ? (sh ? 30 : 62) : 20, step = Math.max(1, Math.ceil(lw / bw));
    CB.forEach((b, i) => {
      const cx = X(i) + bw / 2, x = cx - bwid / 2;
      if (b.s > 0) { const h = Math.max(1, b.s * k - 1); g += bar(x, y0 - 1 - h, bwid, h, true); }
      if (b.b > 0) { const h = Math.max(1, b.b * k - 1); g += bar(x, y0 + 1, bwid, h, false); }
      if (i % step === 0) g += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${sh ? b.sh : b.k}</text>`;
    });
    g += `<line class="zl" x1="${m.l}" x2="${W - m.r}" y1="${y0}" y2="${y0}"/><text x="${m.l - 8}" y="${y0 + 4}" text-anchor="end">۰</text>`;
    sv.innerHTML = g;
  }
  new ResizeObserver(draw).observe(sv);
  sv.addEventListener('pointermove', ev => {
    if (!geo) return;
    const r = sv.getBoundingClientRect(), x = ev.clientX - r.left, { m, pw, bw, W } = geo, i = Math.floor((m.l + pw - x) / bw), hl = sv.querySelector('.hl');
    if (x < m.l || i < 0 || i >= CB.length) { tip.hidden = true; if (hl) hl.setAttribute('visibility', 'hidden'); return; }
    const b = CB[i];
    hl.setAttribute('x', m.l + pw - (i + 1) * bw);
    hl.setAttribute('visibility', 'visible');
    tip.innerHTML = `<b>${esc(b.f)}</b><br>فروش: ${fa(b.s, 2)} گرم، ${C.fm(b.a)} تومان<br>خرید: ${fa(b.b, 2)} گرم`;
    tip.hidden = false;
    tip.style.left = Math.min(Math.max(x, 90), W - 90) + 'px';
  });
  sv.addEventListener('pointerleave', () => { tip.hidden = true; const hl = sv.querySelector('.hl'); if (hl) hl.setAttribute('visibility', 'hidden'); });
  $('rSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; RP.per = b.dataset.per; renderReports(); };
  const shift = dir => {
    let r = RP.ref;
    if (RP.per === 'day') r = addD(r, dir);
    else if (RP.per === 'month') r = dir < 0 ? mStart(addD(mStart(r), -1)) : mStart(addD(mStart(r), 32));
    else r = addD(mStart(r), 14 + dir * 365);
    RP.ref = r > new Date() ? new Date() : r;
    renderReports();
  };
  $('rPv').onclick = () => shift(-1);
  $('rNx').onclick = () => shift(1);
  $('rToday').onclick = () => { RP.ref = new Date(); renderReports(); };
  $('rCsv').onclick = async () => {
    const q = v => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const txt = v => '="' + String(v || '') + '"'; // keeps leading zeros in Excel
    const head = ['تاریخ', 'ساعت', 'شماره', 'نوع', 'طرف معامله', 'کد ملی', 'تلفن همراه', 'شرح', 'وزن (گرم)', 'وزن ۷۵۰ ورودی/خروجی (گرم)', 'مبلغ (تومان)', 'دریافت/پرداخت (تومان)', 'روش پرداخت', 'سود (تومان)', 'سود اجرت (تومان)', 'طلای اضافه‌شده (گرم)', 'کد اعتبار'];
    const lines = [head.map(q).join(',')];
    for (const e of RE) {
      const cu = custOfEv(e), t = new Date(e.t);
      lines.push([C.dKey(t).replace(/-/g, '/'), String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'), e.no || '', C.KIND[e.kind], cu.name, txt(cu.nid), txt(cu.phone), descOfEv(e), (+e.w).toFixed(3), (e.in - e.out).toFixed(3), e.amount, Math.round(e.cash), e.cash ? pmText(e.pm, e.cash) : '', Math.round(e.pf.total), Math.round(e.pf.wage - e.pf.bw), (+e.conv).toFixed(3), e.ref.code || ''].map((v, i) => (i === 5 || i === 6 ? v : q(v))).join(','));
    }
    const r = await api.csv({ csv: lines.join('\r\n'), name: 'گزارش-' + $('rLbl').textContent.replace(/[\\/:*?"<>|]/g, '-') });
    if (r.ok) toast('فایل ذخیره شد.');
    else if (!r.canceled) toast('ذخیره نشد: ' + r.err);
  };

  /* ---------------- settings ---------------- */
  const SF = [['sShop', 'shop'], ['sAddr', 'addr'], ['sTel', 'tel'], ['sFoot', 'foot'], ['sProfit', 'profit', 1], ['sTax', 'tax', 1], ['sMelt', 'melt', 1], ['sUsedBuy', 'usedBuy', 1], ['sExch', 'exch', 1], ['sPeerAyar', 'peerAyar', 1], ['sRound', 'round', 1], ['sOpen', 'open', 1], ['sCash0', 'cash0', 1], ['sPmDef', 'pmDef'], ['sLockMin', 'lockMin', 1]];
  const SMSF = [['smProv', 'provider'], ['smKey', 'key'], ['smLine', 'line'], ['smUrl', 'url'], ['smTpl1', 'tplSheet'], ['smTpl2', 'tplDue']];
  let b2 = null;
  function b2Status() {
    const dir = S.backup2;
    $('b2St').innerHTML = !dir ? 'خاموش. یک پوشه‌ی دوم انتخاب کنید (مثلاً پوشه‌ی Google Drive یا فلش) تا هر روز خودکار در آن هم پشتیبان گرفته شود.'
      : `پوشه: <b class="ltr">${esc(dir)}</b><br>` + (!b2 || !b2.t ? 'هنوز پشتیبانی گرفته نشده.' : b2.ok ? `<span class="ok">آخرین پشتیبان ${dS(b2.t)}، ساعت ${tS(b2.t)}</span>` : `<span class="err">پشتیبان گرفته نشد (${dS(b2.t)}، ساعت ${tS(b2.t)}): ${esc(b2.err)}</span>`);
    $('b2Run').hidden = $('b2Off').hidden = !dir;
  }
  function pinStatus() {
    $('pinSt').innerHTML = hasPin ? '<span class="ok">رمز مدیر گذاشته شده است.</span> ابطال برگه، تغییر قیمت و درصد، گزارش و تنظیمات رمز می‌خواهد.' : 'رمز مدیر گذاشته نشده؛ همه‌ی کارها بدون رمز باز است.';
    $('pinOldL').hidden = !hasPin;
    $('pinSave').textContent = hasPin ? 'تغییر رمز' : 'گذاشتن رمز';
    $('pinDel').hidden = !hasPin;
  }
  function smsLogHtml() {
    const L = (db.smsLog || []).slice(-5).reverse();
    $('smLog').innerHTML = L.length ? 'آخرین پیامک‌ها:<br>' + L.map(x => `${dS(x.t)} ${tS(x.t)}، ${esc(faD(x.to))}، ${esc(x.tag || '')}: ${x.ok ? '<span class="ok">فرستاده شد</span>' : '<span class="err">' + esc(x.err) + '</span>'}`).join('<br>') : '';
  }
  function apiHtml() {
    $('apiBox').innerHTML = AK.map(k => `<details class="api" data-k="${k}"><summary>${PK[k]}<span data-st></span></summary><div>
      <label>آدرس (URL)<input class="code" data-f="url" dir="ltr" autocomplete="off" placeholder="https://…"></label>
      <label>هدرها، هر خط «نام: مقدار» (مثلاً کلید API)<textarea class="code" data-f="headers" dir="ltr" rows="2"></textarea></label>
      <label>مسیر عدد قیمت در پاسخ<input class="code" data-f="path" dir="ltr" autocomplete="off" placeholder="data.price  یا  data.items[symbol=GOLD18].price"></label>
      <div class="three"><label>واحد<select data-f="unit"><option value="toman">تومان</option><option value="rial">ریال</option></select></label>
      <label>این عدد قیمتِ<select data-f="kind"><option value="gram">یک گرم ۱۸ عیار</option><option value="mesghal">یک مثقال (مظنه)</option></select></label>
      <label>ضریب<input class="code" data-f="mul" dir="ltr" inputmode="decimal" autocomplete="off"></label></div>
      <div class="row"><button type="button" class="ghost sm" data-test="1">آزمایش همین حالا</button><span data-res class="muted"></span></div>
      <pre class="raw" hidden></pre></div></details>`).join('');
  }
  const readApi = d => { const o = {}; for (const el of d.querySelectorAll('[data-f]')) o[el.dataset.f] = el.dataset.f === 'mul' ? num(el.value) || 1 : el.value.trim(); return o; };
  function fillSettings() {
    for (const [id, k] of SF) $(id).value = S[k] ?? '';
    for (const [id, k] of SMSF) $(id).value = S.sms[k] ?? '';
    $('smAuto').checked = !!S.sms.auto;
    $('smUrlL').hidden = S.sms.provider !== 'url';
    $('scOn').checked = !!S.scale.on;
    $('scBaud').value = String(S.scale.baud || 9600);
    $('scCmd').value = S.scale.cmd || '';
    $('sEvery').value = S.api.every;
    $('sCopies').value = String(S.print.copies || 2);
    $('sSilent').value = S.print.silent ? '1' : '0';
    $('sAuto').value = S.print.auto ? '1' : '0';
    for (const id of ['pinOld', 'pinNew', 'pinNew2']) $(id).value = '';
    b2Status();
    pinStatus();
    scaleUi();
    smsLogHtml();
    for (const d of $('apiBox').children) {
      const c = S.api[d.dataset.k] || apiDef();
      for (const el of d.querySelectorAll('[data-f]')) el.value = c[el.dataset.f] ?? '';
      d.querySelector('[data-st]').textContent = c.url ? 'وصل است' : 'تنظیم نشده';
    }
  }
  async function loadPrinters() {
    let list = [];
    try { list = await api.printers(); } catch {}
    const cur = S.print.device || '';
    $('sPrinter').innerHTML = '<option value="">چاپگر پیش‌فرض ویندوز</option>' + list.map(p => `<option value="${esc(p.name)}">${esc(p.display)}${p.isDefault ? ' (پیش‌فرض)' : ''}</option>`).join('') +
      (cur && !list.some(p => p.name === cur) ? `<option value="${esc(cur)}">${esc(cur)} (پیدا نشد)</option>` : '');
    $('sPrinter').value = cur;
  }
  $('apiBox').addEventListener('click', async e => {
    const b = e.target.closest('[data-test]');
    if (!b) return;
    const d = b.closest('details'), res = d.querySelector('[data-res]'), raw = d.querySelector('pre.raw');
    res.textContent = 'در حال گرفتن…';
    b.disabled = true;
    const r = await api.pricesTest(readApi(d));
    b.disabled = false;
    res.innerHTML = r.ok ? `<span class="ok">${r.mz ? 'مظنه ' + fa(r.mz) + '، ' : ''}قیمت هر گرم: ${fa(r.v)} تومان</span>` : `<span class="err">${esc(r.err)}</span>`;
    raw.hidden = !r.raw;
    raw.textContent = r.raw || '';
  });
  $('sSave').onclick = async () => {
    const n = {};
    for (const [id, k, isNum] of SF) n[k] = isNum ? num($(id).value) : $(id).value.trim();
    if (!n.shop) n.shop = DEF.shop;
    if (!n.foot) n.foot = FOOT;
    if (n.profit < 0 || n.profit > 50 || n.tax < 0 || n.tax > 50 || n.melt < 0 || n.melt > 20 || n.usedBuy < 0 || n.usedBuy > 30 || n.exch < 0 || n.exch > 20) return tell('ذخیره نشد', '<p>درصدها درست به نظر نمی‌رسند (سود و مالیات بین ۰ تا ۵۰، سود آبشده و معاوضه بین ۰ تا ۲۰، خرید دست دوم بین ۰ تا ۳۰).</p>');
    if (!(n.peerAyar >= 600 && n.peerAyar <= 1000)) n.peerAyar = 745;
    if (!C.PM[n.pmDef]) n.pmDef = 'cash';
    if (!(n.lockMin > 0)) n.lockMin = 15;
    Object.assign(S, n);
    S.api.every = Math.max(15, Math.round(num($('sEvery').value)) || 60);
    for (const d of $('apiBox').children) S.api[d.dataset.k] = readApi(d);
    S.print = { device: $('sPrinter').value, copies: +$('sCopies').value || 2, silent: $('sSilent').value === '1', auto: $('sAuto').value === '1' };
    for (const [id, k] of SMSF) S.sms[k] = $(id).value.trim();
    if (!S.sms.tplSheet) S.sms.tplSheet = SMS_SHEET;
    if (!S.sms.tplDue) S.sms.tplDue = SMS_DUE;
    S.sms.auto = $('smAuto').checked;
    const scOn = $('scOn').checked;
    Object.assign(S.scale, { on: scOn, baud: +$('scBaud').value || 9600, cmd: $('scCmd').value });
    if (!(await persist())) return;
    await api.pricesRestart();
    if (!scOn && SC.port) await scaleClose();
    applySettings();
    fillSettings();
    if (scOn) scaleAuto();
    $('sMsg').textContent = 'ذخیره شد، ساعت ' + tS(new Date());
    toast('تنظیمات ذخیره شد.');
  };
  $('smProv').addEventListener('change', () => { $('smUrlL').hidden = $('smProv').value !== 'url'; });
  $('smTest').onclick = async () => {
    const to = C.normPhone($('smTo').value);
    if (!C.validMobile(to)) { $('smRes').innerHTML = '<span class="err">شماره همراه را درست بنویسید.</span>'; return; }
    if (!$('smProv').value) { $('smRes').innerHTML = '<span class="err">اول پنل پیامک را انتخاب و تنظیمات را ذخیره کنید.</span>'; return; }
    $('smRes').textContent = 'در حال فرستادن…';
    const r = await smsSend(to, 'پیامک آزمایشی ' + S.shop, 'آزمایش');
    $('smRes').innerHTML = r.ok ? '<span class="ok">فرستاده شد.</span>' : `<span class="err">${esc(r.err)}</span>`;
    smsLogHtml();
  };
  // The manager PIN: set, changed or removed here; the main process keeps only its hash.
  $('pinSave').onclick = async () => {
    const pin = C.toEn($('pinNew').value).trim(), pin2 = C.toEn($('pinNew2').value).trim();
    if (!/^\d{4,12}$/.test(pin)) return tell('ذخیره نشد', '<p>رمز باید ۴ تا ۱۲ رقم باشد.</p>');
    if (pin !== pin2) return tell('ذخیره نشد', '<p>رمز و تکرارش یکی نیست.</p>');
    const r = await api.pinSet({ old: C.toEn($('pinOld').value).trim(), pin });
    if (!r.ok) return tell('ذخیره نشد', `<p>${esc(r.err)}</p>`);
    hasPin = true;
    mgrUntil = Date.now() + lockMs();
    syncMgr(); pinStatus();
    for (const id of ['pinOld', 'pinNew', 'pinNew2']) $(id).value = '';
    tell('رمز مدیر ذخیره شد', '<p>رمز را جایی امن یادداشت کنید. بدون آن، تنظیمات و گزارش باز نمی‌شود.</p>');
  };
  $('pinDel').onclick = async () => {
    if (!(await ask({ title: 'برداشتن رمز مدیر', body: '<label>رمز فعلی<input name="old" type="password" inputmode="numeric" dir="ltr" autocomplete="off"></label><p class="muted">بعد از آن همه‌ی کارها بدون رمز باز است.</p>', ok: 'بردار', danger: true }).then(async v => {
      if (!v) return false;
      const r = await api.pinSet({ old: C.toEn(v.old || '').trim(), pin: '' });
      if (!r.ok) { await tell('برداشته نشد', `<p>${esc(r.err)}</p>`); return false; }
      return true;
    }))) return;
    hasPin = false;
    syncMgr(); pinStatus();
    toast('رمز مدیر برداشته شد.');
  };
  // A second automatic backup, to a folder chosen here.
  $('b2Pick').onclick = async () => {
    const r = await api.backup2Pick();
    if (!r.ok) return;
    S.backup2 = r.dir;
    if (!(await persist())) return;
    b2 = await api.backup2Run();
    b2Status();
    toast(b2.ok ? 'پشتیبان خودکار در این پوشه گرفته شد.' : 'پشتیبان گرفته نشد: ' + b2.err);
  };
  $('b2Run').onclick = async () => { b2 = await api.backup2Run(); b2Status(); toast(b2.ok ? 'پشتیبان گرفته شد.' : 'پشتیبان گرفته نشد: ' + b2.err); };
  $('b2Off').onclick = async () => { S.backup2 = ''; if (await persist()) { b2Status(); toast('پشتیبان خودکار دوم خاموش شد.'); } };
  $('scConnect').onclick = () => scaleConnect(true);
  function applySettings() {
    $('shopName').textContent = S.shop;
    document.title = S.shop;
    for (const el of document.querySelectorAll('.pv')) el.dataset.seed = '';
    for (const f of forms) if (f.reloadPct) f.reloadPct();
    board();
    for (const f of forms) f.render();
  }
  $('bSave').onclick = async () => {
    const r = await api.backup();
    if (r.ok) toast('پشتیبان ذخیره شد: ' + r.file);
    else if (!r.canceled) tell('پشتیبان ذخیره نشد', `<p>${esc(r.err)}</p>`);
  };
  $('bRestore').onclick = async () => {
    if (!(await ask({ title: 'بازگردانی از پشتیبان', body: '<p>همه‌ی داده‌های فعلی با فایل پشتیبان جایگزین می‌شود. یک نسخه از داده‌های فعلی هم در پوشه‌ی داده کنار گذاشته می‌شود.</p>', ok: 'انتخاب فایل پشتیبان', danger: true }))) return;
    const r = await api.restore();
    if (r.ok) { hasPin = !!r.hasPin; useDb(r.db); fillSettings(); renderView(); toast('داده‌ها از پشتیبان بازگردانی شد.'); }
    else if (!r.canceled) tell('بازگردانی نشد', `<p>${esc(r.err)}</p>`);
  };
  $('bOpen').onclick = () => api.openData();

  /* ---------------- scale ---------------- */
  // A scale on a serial or USB port, read with Web Serial. The weight shows in the header; the ⚖ button
  // in a weight field, or F8, writes it there. Lines are read with Core.parseScale.
  const SC = { port: null, reader: null, w: null, stable: false, t: 0, timer: null };
  let lastW = null;
  function scaleUi() {
    const b = $('scaleBtn'), fresh = SC.port && SC.w != null && Date.now() - SC.t < 5000;
    b.hidden = !S.scale.on;
    b.textContent = !SC.port ? 'ترازو: وصل نیست' : fresh ? 'ترازو: ' + fa(SC.w, 3) + ' گرم' + (SC.stable ? '' : ' …') : 'ترازو: منتظر وزن';
    b.setAttribute('aria-pressed', fresh ? 'true' : 'false');
    for (const x of document.querySelectorAll('.sbtn')) x.hidden = !S.scale.on;
    if ($('scSt')) $('scSt').textContent = SC.port ? 'وصل است' + (S.scale.port ? '، درگاه ' + S.scale.port : '') + (SC.w != null ? '، آخرین وزن ' + fa(SC.w, 3) + ' گرم' : '') : 'وصل نیست';
  }
  async function scaleOpen(port) {
    await port.open({ baudRate: +S.scale.baud || 9600 });
    SC.port = port;
    const info = port.getInfo ? port.getInfo() : {};
    if (info.usbVendorId) { S.scale.vid = info.usbVendorId; S.scale.pid = info.usbProductId; }
    scaleRead(port);
    clearInterval(SC.timer);
    if (S.scale.cmd) SC.timer = setInterval(scalePoll, 700);
    scaleUi();
  }
  async function scaleRead(port) {
    const dec = new TextDecoder();
    let buf = '';
    while (port.readable && SC.port === port) {
      const reader = port.readable.getReader();
      SC.reader = reader;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split(/[\r\n]+/);
          buf = lines.pop().slice(-200);
          for (const l of lines) { const r = C.parseScale(l); if (r) Object.assign(SC, { w: r.w, stable: r.stable, t: Date.now() }); }
          scaleUi();
        }
      } catch { break; } finally { reader.releaseLock(); }
    }
    if (SC.port === port) { SC.port = null; clearInterval(SC.timer); scaleUi(); }
  }
  // Some scales send the weight only when asked; the command is typed in the settings (\r and \n allowed).
  async function scalePoll() {
    if (!SC.port || !SC.port.writable || !S.scale.cmd) return;
    const cmd = S.scale.cmd.replace(/\\r/g, '\r').replace(/\\n/g, '\n');
    const w = SC.port.writable.getWriter();
    try { await w.write(new TextEncoder().encode(/[\r\n]/.test(cmd) ? cmd : cmd + '\r\n')); } catch {} finally { w.releaseLock(); }
  }
  async function scaleClose() {
    const p = SC.port;
    SC.port = null;
    clearInterval(SC.timer);
    try { if (SC.reader) await SC.reader.cancel(); } catch {}
    try { if (p) await p.close(); } catch {}
    scaleUi();
  }
  async function scaleConnect(choose) {
    if (!navigator.serial) return toast('خواندن ترازو در این نسخه ممکن نیست.');
    await scaleClose();
    try {
      await api.scaleAsk(!!choose || !S.scale.port);
      await scaleOpen(await navigator.serial.requestPort());
      await persist();
      toast('ترازو وصل شد.');
    } catch (e) {
      toast(/NotFound|No port/i.test(String(e && (e.name + e.message))) ? 'درگاهی انتخاب نشد.' : 'ترازو وصل نشد: ' + (e && e.message));
    }
    scaleUi();
  }
  // At start: the port used last time, if Windows still lists it.
  async function scaleAuto() {
    if (!S.scale.on || !navigator.serial || SC.port) return scaleUi();
    try {
      const ports = await navigator.serial.getPorts();
      const want = ports.find(p => { const i = p.getInfo(); return S.scale.vid && i.usbVendorId === S.scale.vid && i.usbProductId === S.scale.pid; }) || (ports.length === 1 ? ports[0] : null);
      if (want) await scaleOpen(want);
    } catch {}
    scaleUi();
  }
  function fillWeight(inp) {
    if (!inp) return toast('اول روی خانه‌ی وزن کلیک کنید.');
    if (!SC.port) return toast('ترازو وصل نیست؛ روی «ترازو» بالای صفحه کلیک کنید.');
    if (SC.w == null || Date.now() - SC.t > 5000) return toast('وزنی از ترازو نیامد.');
    if (!SC.stable) toast('وزن هنوز ثابت نشده بود؛ دوباره نگاه کنید.');
    inp.value = SC.w.toFixed(3);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.focus();
  }
  const isWeight = el => el && el.tagName === 'INPUT' && el.placeholder === '0.000' && !!el.closest('.lcd');
  function addScaleBtns() {
    for (const l of document.querySelectorAll('.lcd')) {
      if (!isWeight(l.querySelector('input')) || l.querySelector('.sbtn')) continue;
      l.insertAdjacentHTML('beforeend', '<button type="button" class="sbtn" data-scale title="وزن از ترازو (F8)" aria-label="وزن از ترازو" hidden>⚖</button>');
    }
  }
  document.addEventListener('focusin', e => { if (isWeight(e.target)) lastW = e.target; });
  document.addEventListener('click', e => { const b = e.target.closest('[data-scale]'); if (b) fillWeight(b.closest('.lcd').querySelector('input')); });
  document.addEventListener('keydown', e => { if (e.key === 'F8' && S.scale.on) { e.preventDefault(); fillWeight(isWeight(document.activeElement) ? document.activeElement : lastW); } });
  $('scaleBtn').onclick = () => (SC.port ? fillWeight(lastW) : scaleConnect(false));
  api.onScalePort(v => { S.scale.port = v; });

  /* ---------------- views ---------------- */
  // Four tabs: customers (with every deal inside a customer's file), colleagues, reports, settings.
  const VIEWS = ['cust', 'peers', 'reports', 'setup'];
  // The short entrance of a page or a deal form.
  function enter(sec) {
    sec.classList.remove('enter');
    void sec.offsetWidth;
    sec.classList.add('enter');
    clearTimeout(sec.enterT);
    sec.enterT = setTimeout(() => sec.classList.remove('enter'), 900);
  }
  let shownView = '';
  function show(v) {
    if (!VIEWS.includes(v)) v = 'cust';
    view = v;
    for (const x of VIEWS) $('v-' + x).hidden = x !== v;
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.v === v);
    document.body.dataset.view = v;
    const now = v + (v === 'cust' ? ':' + (profId || '') : '');
    if (now !== shownView) { enter($('v-' + v)); window.scrollTo(0, 0); }
    shownView = now;
    renderView();
    moveInk();
  }
  // The light markers under the selected tab and the selected deal, which slide from one to the next.
  function moveInk() {
    for (const [sel, id] of [['.tabs button[aria-selected=true]', 'tabInk'], ['#dealTabs button[aria-selected=true]', 'dealInk']]) {
      const b = document.querySelector(sel), ink = $(id);
      if (!b || !ink || !b.offsetWidth) continue;
      ink.style.width = b.offsetWidth + 'px';
      ink.style.transform = `translateX(${b.offsetLeft}px)`;
    }
  }
  window.addEventListener('resize', moveInk);
  function renderView() {
    if (view === 'cust') { $('custList').hidden = !!profId; $('custProf').hidden = !profId; if (profId) renderProfile(); else { renderCustList(); renderOpen(); } }
    else if (view === 'reports') renderReports();
    else if (view === 'peers') renderPeers();
    else if (view === 'setup') { fillSettings(); loadPrinters(); }
  }
  document.querySelector('.tabs').onclick = async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (['reports', 'setup'].includes(b.dataset.v) && !(await guard())) return;
    if (b.dataset.v === 'cust' && view === 'cust') profId = null;
    show(b.dataset.v);
  };
  let clockDay = '';
  function clock() {
    const t = new Date();
    $('today').textContent = C.dL(t);
    $('clock').textContent = 'ساعت ' + tS(t);
    if (clockDay && clockDay !== C.dKey(t)) expireManual(false);
    clockDay = C.dKey(t);
    if (hasPin && mgrUntil && Date.now() >= mgrUntil) { mgrLock(); toast('حالت مدیر خودکار قفل شد.'); }
    if (S.scale.on) scaleUi();
  }

  /* ---------------- start ---------------- */
  // A data file from an older version may lack some lists.
  const fillLists = d => { for (const k of ['customers', 'tx', 'inst', 'conv', 'peers', 'ledger', 'closes', 'counts', 'smsLog']) if (!Array.isArray(d[k])) d[k] = []; };
  function useDb(d) {
    db = d;
    fillLists(db);
    S = merge(DEF, db.settings);
    if (!String(S.foot || '').trim()) S.foot = FOOT;
    for (const k of ['tplSheet', 'tplDue']) if (!String(S.sms[k] || '').trim()) S.sms[k] = DEF.sms[k];
    // Version 1.3: the shop's name and address, once, unless they were already changed by hand.
    if (!S.named) {
      if (!String(S.shop || '').trim() || S.shop === 'طلا و جواهر محمد علی‌زاده') S.shop = DEF.shop;
      if (!String(S.addr || '').trim()) S.addr = DEF.addr;
      S.named = 1;
    }
    db.settings = S;
    lock = null;
    syncLock();
    custListRefresh();
    itemNamesRefresh();
    applySettings();
    syncMgr();
  }

  let saleF, instF, usedF, meltF, exchF;
  async function init() {
    const r = await api.load();
    db = r.db;
    fillLists(db);
    S = merge(DEF, db.settings);
    live = r.live || {};
    hasPin = !!r.hasPin;
    b2 = r.b2 || null;
    $('dataDir').textContent = 'پوشه‌ی داده: ' + r.dir + '، نسخه‌ی برنامه ' + r.version;
    saleF = SaleForm('ns', false);
    exchF = ExchForm();
    usedF = TradeForm('used');
    meltF = TradeForm('melt');
    coinF = CoinForm();
    goldF = GoldForm();
    instF = SaleForm('ni', true);
    apiHtml();
    addScaleBtns();
    useDb(db);
    clock();
    setInterval(clock, 10000);
    show('cust');
    document.fonts.ready.then(() => {
      moveInk();
      requestAnimationFrame(() => document.body.classList.add('ready'));
      // Sheets drawn before the fonts arrived were measured with the wrong letters.
      for (const el of document.querySelectorAll('.pv')) if (el._pv && el.querySelector('.iz')) paint(el, ...el._pv);
    });
    api.onPrices(v => { live = v || {}; pricesChanged(); });
    if (r.warn) await tell('توجه', `<p>${esc(r.warn)}</p>`);
    await expireManual(true);
    if (S.backup2 && b2 && b2.ok === false) toast('پشتیبان خودکار دوم گرفته نشد: ' + b2.err);
    scaleAuto();
  }
  init().catch(e => {
    console.error(e);
    document.body.insertAdjacentHTML('afterbegin', `<p style="background:#b3261e;color:#fff;padding:12px;margin:0">خطا در شروع برنامه: ${esc(e.message)}</p>`);
  });
})();
