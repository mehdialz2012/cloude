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
  const DEF = {
    shop: 'طلا و جواهر محمد علی‌زاده', addr: '', tel: '', foot: FOOT,
    profit: 7, tax: 2, melt: 1, usedBuy: 2, round: 1000, open: 0,
    man: { n: 0, u: 0, m: 0 },
    api: { every: 60, n: apiDef(), u: apiDef(), m: apiDef() },
    print: { silent: false, copies: 1, device: '' }
  };
  function merge(d, s) {
    if (d && typeof d === 'object' && !Array.isArray(d)) {
      const src = s && typeof s === 'object' && !Array.isArray(s) ? s : {}, o = {};
      for (const k of new Set([...Object.keys(d), ...Object.keys(src)])) o[k] = k in d ? merge(d[k], src[k]) : src[k];
      return o;
    }
    return s === undefined || s === null ? d : s;
  }

  let db = null, S = null, live = {}, lock = null, view = 'sale';
  const forms = [];

  /* ---------------- toast and dialogs ---------------- */
  let tt;
  function toast(m) {
    const el = $('toast');
    el.textContent = m;
    el.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => el.classList.remove('on'), 3400);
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

  /* ---------------- live prices ---------------- */
  // n, u and m come from the API or are typed in; b (second-hand buy) is the new-gold board price minus usedBuy %.
  const PK = { n: 'طلای نو ۱۸ عیار', b: 'خرید دست دوم', u: 'فروش دست دوم', m: 'آبشده ۷۵۰' };
  const AK = ['n', 'u', 'm'];
  const raw = k => (lock ? lock[k] : S.man[k] > 0 ? S.man[k] : (live[k] && live[k].v) || 0);
  const price = k => (k === 'b' ? Math.round(raw('n') * (1 - (+S.usedBuy || 0) / 100)) : raw(k));
  // The value of a gram of gold the shop holds, used for profit: the melted (750) price, else the new-gold price.
  const valueP = () => price('m') || price('n');
  const shown = {};
  function board() {
    $('board').innerHTML = Object.keys(PK).map(k => {
      const L = live[k] || {}, v = price(k);
      let st, cls = '', tip = 'کلیک: قیمت دستی';
      if (k === 'b') { st = fa(+S.usedBuy || 0, 2) + '٪ کمتر از قیمت طلای نو'; tip = 'کلیک: تغییر درصد'; }
      else if (lock) st = 'قفل شده تا ثبت برگه‌ی بعدی';
      else if (S.man[k] > 0) { st = 'قیمت دستی، برای قیمت زنده کلیک کنید'; cls = 'm'; }
      else if (L.v && L.ok) st = 'زنده، به‌روز ساعت ' + tS(L.t);
      else if (L.v) { st = 'به‌روز نشد؛ قیمت ساعت ' + tS(L.t) + (L.err ? '، ' + L.err : ''); cls = 'd'; }
      else if (!(S.api[k] && S.api[k].url)) { st = 'API ندارد؛ کلیک کنید و دستی بنویسید'; cls = 'd'; }
      else { st = (L.err || 'در انتظار قیمت…') + '، کلیک برای قیمت دستی'; cls = 'd'; }
      const fl = v && shown[k] && v !== shown[k];
      shown[k] = v;
      return `<button class="cell" data-k="${k}" title="${esc(st)} (${tip})"><span>${PK[k]}، هر گرم (تومان)</span><b class="${fl ? 'fl' : ''}">${v ? fa(v) : '—'}</b><i class="${cls}">${esc(st)}</i></button>`;
    }).join('');
  }
  $('board').onclick = async e => {
    const b = e.target.closest('.cell');
    if (!b) return;
    const k = b.dataset.k;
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
    const r = await ask({
      title: 'قیمت دستی، ' + PK[k],
      body: `<label>قیمت هر گرم (تومان)<input name="v" inputmode="numeric" dir="ltr" autocomplete="off" value="${S.man[k] || ''}"></label><p class="muted">خالی یا صفر یعنی دوباره قیمت زنده از API. قیمت دستی تا وقتی پاکش نکنید می‌ماند.</p>`,
      ok: 'ذخیره'
    });
    if (!r) return;
    S.man[k] = Math.max(0, Math.round(num(r.v)));
    if (await persist()) { toast(S.man[k] ? 'قیمت دستی ثبت شد.' : 'قیمت زنده برگشت.'); pricesChanged(); }
  };
  function syncLock() {
    $('lockBtn').setAttribute('aria-pressed', lock ? 'true' : 'false');
    $('lockBtn').textContent = lock ? 'قیمت‌ها قفل است، باز کردن' : 'قفل قیمت‌ها';
  }
  $('lockBtn').onclick = () => {
    lock = lock ? null : { n: price('n'), u: price('u'), m: price('m') };
    syncLock();
    pricesChanged();
  };
  function pricesChanged() {
    board();
    for (const f of forms) f.render();
    if ($('dc').open) renderContract();
    if (view === 'inst') renderInstList();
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
  // Draws a sheet into a preview box. The security layer is rebuilt only when the seed changes.
  function paint(el, doc, opt) {
    if (!el.dataset.fit) { el.dataset.fit = '1'; fitRo.observe(el); }
    const seed = doc.code || 'preview', ib = el.querySelector('.ib');
    if (ib && el.dataset.seed === seed) ib.innerHTML = Invoice.body(doc, S, opt);
    else { el.innerHTML = Invoice.sheet(doc, S, opt); el.dataset.seed = seed; }
  }

  let vDoc = null;
  function openViewer(doc, autoPrint) {
    vDoc = doc;
    $('dvT').textContent = doc.title + '، شماره ' + fy(doc.no) + (doc.void ? '، باطل‌شده' : '');
    if (!$('dv').open) $('dv').showModal();
    paint($('dvPv'), doc);
    $('dv').querySelector('.dvbody').scrollTop = 0;
    if (autoPrint) printDoc(doc);
  }
  async function printDoc(doc) {
    const r = await api.print({ html: Invoice.sheet(doc, S), silent: !!S.print.silent, copies: +S.print.copies || 1, deviceName: S.print.device || '' });
    if (r && r.ok) toast('برگه برای چاپ فرستاده شد.');
    else if (r && r.err && !/cancel/i.test(r.err)) toast('چاپ نشد: ' + r.err);
  }
  $('dvPrint').onclick = () => vDoc && printDoc(vDoc);
  $('dvPdf').onclick = async () => {
    if (!vDoc) return;
    const r = await api.pdf({ html: Invoice.sheet(vDoc, S), name: 'برگه-' + vDoc.no });
    if (r.ok) toast('PDF ذخیره شد.');
    else if (!r.canceled) toast('ذخیره نشد: ' + r.err);
  };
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
  // After a sheet is saved: unlock prices, refresh lists, show the sheet and print it.
  function saved(doc) {
    lock = null;
    syncLock();
    board();
    custListRefresh();
    itemNamesRefresh();
    for (const f of forms) f.render();
    if (view === 'inst') renderInstList();
    openViewer(doc, true);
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

  const custHtml = (p, title) => `<div class="card"><h3>${title}</h3>
    <div class="three"><label>کد ملی<input id="${p}Nid" list="custDL" inputmode="numeric" dir="ltr" autocomplete="off"></label>
    <label>تلفن همراه<input id="${p}Phone" inputmode="tel" dir="ltr" autocomplete="off" placeholder="09…"></label>
    <label>نام و نام خانوادگی<input id="${p}Name" autocomplete="off"></label></div>
    <p class="cst" id="${p}St"></p></div>`;

  // The customer fields of one form: national code finds the file, all three are required.
  function Cust(p, onChange) {
    const nid = $(p + 'Nid'), ph = $(p + 'Phone'), nm = $(p + 'Name'), st = $(p + 'St');
    let filled = '';
    const get = () => ({ nid: C.normNid(nid.value), phone: C.normPhone(ph.value), name: normFa(nm.value) });
    function status() {
      const c = get(), ex = custByNid(c.nid);
      let h;
      if (!c.nid) h = 'کد ملی را بنویسید؛ مشتری قبلی خودکار پیدا می‌شود. با نوشتن نام یا شماره در خانه‌ی کد ملی هم فهرست مشتریان می‌آید.';
      else if (c.nid.length !== 10) h = '<span class="err">کد ملی باید ۱۰ رقم باشد.</span>';
      else if (!C.validNid(c.nid)) h = '<span class="err">این کد ملی معتبر نیست؛ دوباره نگاه کنید.</span>';
      else if (ex) h = `مشتری قدیمی، ${fa(dealsOf(ex.id))} معامله، <button type="button" class="lnk" data-prof="${ex.id}">پرونده</button>`;
      else h = 'مشتری جدید؛ با ثبت برگه پرونده‌اش ساخته می‌شود.';
      if (c.phone && !C.validMobile(c.phone)) h += ' <span class="err">شماره همراه باید ۱۱ رقم و با ۰۹ باشد.</span>';
      st.innerHTML = h;
    }
    nid.addEventListener('input', () => {
      const c = custByNid(C.normNid(nid.value));
      if (c && c.id !== filled) { ph.value = c.phone; nm.value = c.name; filled = c.id; }
      if (!c) filled = '';
      status();
      onChange();
    });
    ph.addEventListener('input', () => {
      const v = C.normPhone(ph.value);
      if (!C.normNid(nid.value) && C.validMobile(v)) {
        const c = db.customers.find(x => x.phone === v);
        if (c) { nid.value = c.nid; if (!nm.value.trim()) nm.value = c.name; filled = c.id; }
      }
      status();
      onChange();
    });
    nm.addEventListener('input', () => { status(); onChange(); });
    st.addEventListener('click', e => { const b = e.target.closest('[data-prof]'); if (b) openProfile(b.dataset.prof); });
    return {
      get, status,
      set(c) {
        nid.value = c ? c.nid : ''; ph.value = c ? c.phone : ''; nm.value = c ? c.name : '';
        filled = c ? c.id || '' : '';
        status();
        onChange();
      },
      // Checks the fields before saving; returns the customer or null.
      async check() {
        const c = get();
        if (!c.nid) { toast('کد ملی خریدار لازم است.'); nid.focus(); return null; }
        if (!c.phone) { toast('شماره همراه لازم است.'); ph.focus(); return null; }
        if (!c.name) { toast('نام لازم است.'); nm.focus(); return null; }
        const bad = [];
        if (!C.validNid(c.nid)) bad.push(`کد ملی «${c.nid}» معتبر نیست.`);
        if (!C.validMobile(c.phone)) bad.push(`شماره همراه «${c.phone}» درست به نظر نمی‌رسد.`);
        if (bad.length && !(await ask({ title: 'با همین اطلاعات ثبت شود؟', body: `<p>${bad.map(esc).join('<br>')}</p><p class="muted">اگر مطمئنید درست است، ادامه دهید.</p>`, ok: 'بله، ثبت کن', cancel: 'برمی‌گردم درست کنم' }))) return null;
        return c;
      }
    };
  }

  /* ---------------- sheets for records ---------------- */
  const TITLES = { new: 'فاکتور فروش', 'used-buy': 'رسید خرید طلای دست دوم', 'used-sell': 'فاکتور فروش طلای دست دوم', 'melt-buy': 'رسید خرید طلای آبشده', 'melt-sell': 'فاکتور فروش طلای آبشده' };
  const kindOf = x => (x.type === 'new' ? 'new' : x.type + '-' + x.dir);
  function docTx(x) {
    const buy = x.dir === 'buy';
    const rows = x.type === 'new' ? x.items.map(it => ({ name: it.name, w: it.w, amount: it.amount }))
      : x.type === 'used' ? [{ name: x.desc || 'طلای دست دوم', w: x.w, amount: x.amount }]
        : [{ name: x.desc || 'طلای آبشده', sub: 'عیار ' + fa(x.ayar), w: x.w, amount: x.amount }];
    return { title: TITLES[kindOf(x)], no: x.no, t: x.t, code: x.code, cust: x.cust, whoLbl: buy ? 'فروشنده' : 'خریدار', rows, total: x.amount, totalLabel: buy ? 'مبلغ پرداختی به فروشنده' : 'جمع کل', void: x.void };
  }
  const INST_NOTE = 'بدهی به وزن طلا ثبت شده است. هر پرداخت به قیمت روز طلا حساب و از وزن بدهی کم می‌شود. طلا تا پایان پرداخت اقساط نزد فروشگاه می‌ماند و پس از تسویه به خریدار تحویل می‌شود.';
  // Installment state: the gold stays in the shop until the debt is paid and it is handed over.
  const dlvOf = c => (c.dlv || []).find(d => !d.void);
  const paidOf = c => sum(c.payments.filter(p => !p.void), p => p.amount);
  const piecesW = c => sum(c.items, it => it.w);
  const instState = c => (c.void ? 'void' : C.instRemain(c) > 0 ? 'open' : dlvOf(c) ? 'dlv' : 'ready');
  function docInst(c) {
    const down = c.payments.find(p => p.down && !p.void);
    const extra = [['بدهی به وزن طلا', fa(c.grams0, 3) + ' گرم']];
    if (down) extra.push(['پیش‌پرداخت', fa(down.amount) + ' تومان'], ['مانده بدهی پس از پیش‌پرداخت', fa(down.rem, 3) + ' گرم']);
    return { title: 'قرارداد فروش اقساطی', no: c.no, t: c.t, code: c.code, cust: c.cust, rows: c.items.map(it => ({ name: it.name, w: it.w, amount: it.amount })), total: c.amount0, totalLabel: 'مبلغ کل به قیمت روز قرارداد', extra, note: INST_NOTE + (c.note ? ' ' + c.note : ''), void: c.void };
  }
  function docPay(c, p) {
    return {
      title: 'رسید دریافت قسط', no: p.no, t: p.t, code: p.code, cust: c.cust, whoLbl: 'پرداخت‌کننده',
      rows: [{ name: 'قسط قرارداد اقساطی شماره ' + fy(c.no), sub: 'کسر از بدهی طلا', w: p.grams, amount: p.amount }],
      total: p.amount, totalLabel: 'مبلغ دریافتی',
      extra: [['بدهی پیش از این پرداخت', fa(p.before, 3) + ' گرم'], ['کسر شده با این پرداخت', fa(p.grams, 3) + ' گرم'], ['مانده بدهی', p.rem > 0 ? fa(p.rem, 3) + ' گرم' : 'تسویه شد']],
      void: p.void || c.void
    };
  }
  function docDeliver(c, d) {
    const paid = c.payments.filter(p => !p.void);
    return {
      title: 'رسید تحویل طلای قسطی', no: d.no, t: d.t, code: d.code, cust: c.cust, whoLbl: 'تحویل‌گیرنده',
      rows: c.items.map(it => ({ name: it.name, w: it.w, amount: null })),
      total: d.amount, totalLabel: 'جمع پرداخت‌ها',
      extra: [['قرارداد اقساطی', 'شماره ' + fy(c.no) + '، ' + dS(c.t)], ['پرداخت‌ها', fa(paid.length) + ' پرداخت'], ['بدهی', 'تسویه شد']],
      note: 'طلای بالا پس از تسویه‌ی کامل اقساط، سالم و کامل به خریدار تحویل داده شد.',
      void: d.void || c.void
    };
  }
  // key: tx:<id> | inst:<id> | pay:<contract id>:<payment id> | dlv:<contract id>:<handover id>
  function byKey(key) {
    const [k, a, b] = key.split(':');
    if (k === 'tx') { const x = db.tx.find(y => y.id === a); return x && { x, doc: docTx(x) }; }
    const c = db.inst.find(y => y.id === a);
    if (!c) return null;
    if (k === 'inst') return { c, doc: docInst(c) };
    if (k === 'dlv') { const d = (c.dlv || []).find(y => y.id === b); return d && { c, d, doc: docDeliver(c, d) }; }
    const p = c.payments.find(y => y.id === b);
    return p && { c, p, doc: docPay(c, p) };
  }
  const showKey = key => { const r = byKey(key); if (r) openViewer(r.doc, false); };

  /* ---------------- new gold: cash sale and installment contract ---------------- */
  function SaleForm(p, inst) {
    const host = $(inst ? 'instNew' : 'v-sale');
    const what = inst ? 'قرارداد' : 'فاکتور';
    host.innerHTML = `<div class="sale"><div>
      ${custHtml(p, 'خریدار')}
      <div class="card"><h3 id="${p}ItT">افزودن قطعه</h3>
        <label>شرح قطعه<input id="${p}IName" list="itemNames" autocomplete="off" placeholder="مثلاً انگشتر، گردنبند، النگو"></label>
        <div class="two">
          <label>وزن روی ترازو<div class="lcd"><input id="${p}IW" inputmode="decimal" placeholder="0.000" autocomplete="off"><span>گرم</span></div></label>
          <label>درصد اجرت این قطعه<div class="lcd"><input id="${p}IWage" inputmode="decimal" placeholder="0" autocomplete="off"><span>٪</span></div></label>
        </div>
        <label>اجرت بنکدار این قطعه ٪ <small class="muted">اختیاری؛ فقط برای حساب سود اجرت، چاپ نمی‌شود</small><input id="${p}IBw" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="0"></label>
        <p class="hint" id="${p}IHint"></p>
        <div class="row"><button class="pri" id="${p}Add">افزودن به ${what}</button><button class="ghost" id="${p}Cancel" hidden>انصراف از ویرایش</button></div>
      </div>
      ${inst ? `<div class="card"><h3>پیش‌پرداخت و توضیح</h3>
        <div class="two"><label>پیش‌پرداخت امروز (تومان)<input id="${p}Down" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="0"></label>
        <label>توضیح روی قرارداد<input id="${p}Note" autocomplete="off" placeholder="مثلاً قسط‌ها ماهانه"></label></div>
        <p class="hint" id="${p}DHint"></p></div>` : ''}
      <div class="row"><button class="pri big" id="${p}Save">ثبت ${what} و چاپ</button><button class="ghost" id="${p}Clear">${what} خالی</button></div>
    </div><div class="sticky"><div class="pv" id="${p}Pv"></div></div></div>`;

    const f = id => $(p + id);
    let items = [], ed = -1;
    const cust = Cust(p, () => render());
    const read = () => ({ name: normFa(f('IName').value) || 'قطعه طلا', w: num(f('IW').value), wage: num(f('IWage').value), bw: num(f('IBw').value), wageSet: f('IWage').value.trim() !== '' });

    function hint() {
      const it = read(), pr = price('n');
      if (!(it.w > 0)) { f('IHint').textContent = 'وزن را از ترازو بنویسید؛ مبلغ همین‌جا حساب می‌شود. این توضیح فقط روی صفحه است و چاپ نمی‌شود.'; return; }
      if (!it.wageSet) { f('IHint').textContent = 'درصد اجرت این قطعه را بنویسید (بدون اجرت: ۰).'; return; }
      const ew = C.effW(it.w, it.wage, S);
      f('IHint').innerHTML = `(وزن <b>${fa(it.w, 3)}</b> + اجرت ${fa(it.wage, 2)}٪ + ${fa(S.profit, 2)}٪ + ${fa(S.tax, 2)}٪) × قیمت گرم<br>= <b>${fa(ew, 3)}</b> گرم × ${pr ? fa(pr) : '—'} = <b>${pr ? fa(C.newAmount(it, pr, S)) + ' تومان' : 'قیمت ندارد'}</b>`;
    }
    const priced = pr => items.map(it => ({ ...it, amount: pr ? C.newAmount(it, pr, S) : 0 }));
    function contractOf(pr) {
      const its = priced(pr), w = sum(its, it => it.w);
      return { items: its, p0: pr, grams0: w, f: w ? C.instGrams0(its, S) / w : 1, amount0: sum(its, it => it.amount), payments: [] };
    }
    function downInfo(k, pr) {
      const down = Math.round(num(f('Down').value));
      if (!(down > 0) || !pr || !k.grams0) return { down: 0, g: 0, rem: k.grams0 };
      const g = C.payGrams(k, down, pr, S);
      return { down, g, rem: Math.max(0, k.grams0 - g) };
    }
    function doc() {
      const pr = price('n'), c = cust.get();
      if (!inst) {
        const rows = priced(pr);
        return { title: 'فاکتور فروش', no: db.meta.seq + 1, t: new Date(), cust: c, rows, total: sum(rows, r => r.amount) };
      }
      const k = contractOf(pr), d = downInfo(k, pr);
      const extra = items.length ? [['بدهی به وزن طلا', fa(k.grams0, 3) + ' گرم']] : [];
      if (d.down) extra.push(['پیش‌پرداخت', fa(d.down) + ' تومان'], ['مانده بدهی پس از پیش‌پرداخت', fa(d.rem, 3) + ' گرم']);
      const note = f('Note').value.trim();
      return { title: 'قرارداد فروش اقساطی', no: db.meta.seq + 1, t: new Date(), cust: c, rows: k.items, total: k.amount0, totalLabel: 'مبلغ کل به قیمت روز قرارداد', extra, note: INST_NOTE + (note ? ' ' + note : '') };
    }
    function render() {
      hint();
      if (inst) {
        const pr = price('n'), k = contractOf(pr), d = downInfo(k, pr);
        f('DHint').innerHTML = !items.length ? 'بدهی از وزن قطعه‌ها شروع می‌شود و هر پرداخت به قیمت روز از آن کم می‌شود.'
          : d.down ? `${fa(d.down)} تومان پیش‌پرداخت ← <b>${fa(d.g, 3)}</b> گرم کم می‌شود؛ بدهی می‌ماند <b>${fa(d.rem, 3)}</b> گرم.`
            : `بدهی اولیه: <b>${fa(k.grams0, 3)}</b> گرم طلا (معادل ${pr ? fa(k.amount0) : '—'} تومان امروز).`;
      }
      paint(f('Pv'), doc(), { edit: true, empty: 'هنوز قطعه‌ای اضافه نشده. وزن و اجرت را در فرم بنویسید.' });
    }
    function setItem(it) {
      f('IName').value = it ? it.name : '';
      f('IW').value = it ? it.w : '';
      f('IWage').value = it ? it.wage : '';
      f('IBw').value = it && it.bw ? it.bw : '';
    }
    function clearEd() {
      ed = -1;
      f('ItT').textContent = 'افزودن قطعه';
      f('Add').textContent = 'افزودن به ' + what;
      f('Cancel').hidden = true;
      setItem(null);
    }
    function add() {
      const it = read();
      if (!(it.w > 0)) { f('IHint').innerHTML = '<span class="err">وزن باید بیشتر از صفر باشد.</span>'; f('IW').focus(); return; }
      if (!it.wageSet) { f('IHint').innerHTML = '<span class="err">درصد اجرت را بنویسید (بدون اجرت: ۰).</span>'; f('IWage').focus(); return; }
      if (it.wage < 0 || it.wage > 300) { f('IHint').innerHTML = '<span class="err">درصد اجرت درست به نظر نمی‌رسد.</span>'; f('IWage').focus(); return; }
      if (it.bw < 0 || it.bw > 300) { f('IHint').innerHTML = '<span class="err">درصد اجرت بنکدار درست به نظر نمی‌رسد.</span>'; f('IBw').focus(); return; }
      const x = { name: it.name, w: it.w, wage: it.wage, bw: it.bw || 0 };
      if (ed >= 0) items[ed] = x; else items.push(x);
      clearEd();
      render();
      f('IName').focus();
    }
    function reset() {
      items = [];
      clearEd();
      if (inst) { f('Down').value = ''; f('Note').value = ''; }
      cust.set(null);
    }

    f('Add').onclick = add;
    f('Cancel').onclick = () => { clearEd(); render(); };
    for (const id of ['IName', 'IW', 'IWage', 'IBw']) {
      f(id).addEventListener('input', hint);
      f(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    }
    if (inst) for (const id of ['Down', 'Note']) f(id).addEventListener('input', render);
    f('Pv').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ed != null) {
        ed = +b.dataset.ed;
        setItem(items[ed]);
        f('ItT').textContent = 'ویرایش ردیف ' + fa(ed + 1);
        f('Add').textContent = 'ذخیره تغییرات ردیف';
        f('Cancel').hidden = false;
        hint();
        f('IW').focus();
      } else if (b.dataset.rm != null) {
        items.splice(+b.dataset.rm, 1);
        if (ed >= 0) clearEd();
        render();
      }
    });
    f('Clear').onclick = async () => {
      if (items.length && !(await ask({ title: what + ' خالی؟', body: '<p>قطعه‌ها و مشخصات خریدار پاک می‌شود.</p>', ok: 'پاک کن' }))) return;
      reset();
      f('Nid').focus();
    };
    f('Save').onclick = async () => {
      if (ed >= 0) return toast('اول ویرایش ردیف را ذخیره یا لغو کنید.');
      if (read().w > 0 && !items.length) return toast('قطعه را با دکمه‌ی «افزودن» به ' + what + ' اضافه کنید.');
      if (!items.length) return toast('اول دست‌کم یک قطعه اضافه کنید.');
      const pr = price('n');
      if (!pr) return toast('قیمت طلای نو در دسترس نیست. روی قیمت در تابلوی بالا کلیک کنید و دستی بنویسید.');
      const c = await cust.check();
      if (!c) return;
      const btn = f('Save');
      btn.disabled = true;
      try {
        const cu = upsertCust(c), set = { profit: S.profit, tax: S.tax, round: S.round }, vp = valueP();
        if (!inst) {
          const its = priced(pr), amount = sum(its, it => it.amount);
          const x = { id: uid(), type: 'new', cid: cu.id, cust: c, items: its, p: pr, vp, w: sum(its, it => it.w), amount, pf: C.saleProfit(its, pr, vp, set, amount), set };
          await stamp(x, c.nid, x.amount);
          db.tx.push(x);
          if (!(await persist())) return;
          reset();
          saved(docTx(x));
        } else {
          const k = contractOf(pr), d = downInfo(k, pr);
          if (d.down >= k.amount0) return toast('پیش‌پرداخت به اندازه‌ی کل مبلغ است؛ فاکتور نقدی صادر کنید.');
          const ct = { id: uid(), cid: cu.id, cust: c, ...k, note: f('Note').value.trim(), set };
          await stamp(ct, c.nid, ct.amount0);
          if (d.down) ct.payments.push({ id: uid(), no: ct.no, t: ct.t, code: ct.code, amount: d.down, p: pr, vp, grams: d.g, before: ct.grams0, rem: d.rem, down: true, pf: C.payProfit(ct, d.g, d.down, pr, vp) });
          db.inst.push(ct);
          if (!(await persist())) return;
          reset();
          saved(docInst(ct));
        }
      } finally { btn.disabled = false; }
    };

    const api_ = { render, setCust: c => cust.set(c), focus: () => f('IW').focus() };
    forms.push(api_);
    return api_;
  }

  /* ---------------- second-hand and melted gold ---------------- */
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
        ${melt ? `<div class="two"><label>عیار<input id="${p}Ayar" inputmode="numeric" dir="ltr" autocomplete="off" value="750"></label><label>سود، درصد وزن<input id="${p}Pct" inputmode="decimal" dir="ltr" autocomplete="off"></label></div>` : ''}
        <p class="hint" id="${p}Hint"></p></div>
      <div class="row"><button class="pri big" id="${p}Save">ثبت و چاپ</button><button class="ghost" id="${p}Clear">پاک کردن فرم</button></div>
    </div><div class="sticky"><div class="pv" id="${p}Pv"></div></div></div>`;

    const f = id => $(p + id);
    let dir = 'buy';
    // Second-hand gold is bought at the buy price and sold at the sell price; melted gold has one price.
    const pk = () => (melt ? 'm' : dir === 'buy' ? 'b' : 'u');
    const cust = Cust(p, () => render());
    if (melt) f('Pct').value = S.melt;
    function calc() {
      const w = num(f('W').value), pr = price(pk());
      if (!melt) return { w, pr, amount: pr ? C.usedAmount(w, pr, S) : 0 };
      const ayar = num(f('Ayar').value) || 750, pct = num(f('Pct').value);
      return { w, pr, ayar, pct, eff: C.meltEff(w, ayar, pct, dir), amount: pr ? C.meltAmount(w, ayar, pct, dir, pr, S) : 0 };
    }
    function doc() {
      const k = calc(), buy = dir === 'buy';
      const desc = normFa(f('Desc').value) || (melt ? 'طلای آبشده' : 'طلای دست دوم');
      return {
        title: TITLES[type + '-' + dir], no: db.meta.seq + 1, t: new Date(), cust: cust.get(), whoLbl: buy ? 'فروشنده' : 'خریدار',
        rows: k.w > 0 ? [{ name: desc, sub: melt ? 'عیار ' + fa(k.ayar) : '', w: k.w, amount: k.amount }] : [],
        total: k.w > 0 ? k.amount : 0, totalLabel: buy ? 'مبلغ پرداختی به فروشنده' : 'جمع کل'
      };
    }
    function render() {
      const k = calc();
      if (!(k.w > 0)) f('Hint').textContent = 'وزن را از ترازو بنویسید. این توضیح فقط روی صفحه است و چاپ نمی‌شود.';
      else if (!melt) f('Hint').innerHTML = `وزن <b>${fa(k.w, 3)}</b> گرم × ${dir === 'buy' ? `قیمت خرید دست دوم (طلای نو منهای ${fa(+S.usedBuy || 0, 2)}٪)` : 'قیمت فروش دست دوم'} ${k.pr ? fa(k.pr) : '—'} = <b>${k.pr ? fa(k.amount) + ' تومان' : 'قیمت ندارد'}</b>`;
      else f('Hint').innerHTML = `وزن ${fa(k.w, 3)} × (عیار ${fa(k.ayar)} ÷ ۷۵۰) ${dir === 'sell' ? '+' : '−'} ${fa(k.pct, 2)}٪ = <b>${fa(k.eff, 3)}</b> گرم ۷۵۰<br>× ${k.pr ? fa(k.pr) : '—'} = <b>${k.pr ? fa(k.amount) + ' تومان' : 'قیمت ندارد'}</b>`;
      paint(f('Pv'), doc(), { empty: 'وزن را در فرم بنویسید.' });
    }
    function reset() {
      f('W').value = ''; f('Desc').value = '';
      if (melt) { f('Ayar').value = 750; f('Pct').value = S.melt; }
      cust.set(null);
    }
    f('Dir').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      dir = b.dataset.d;
      for (const x of f('Dir').children) x.setAttribute('aria-pressed', x === b);
      render();
    };
    for (const id of melt ? ['Desc', 'W', 'Ayar', 'Pct'] : ['Desc', 'W']) f(id).addEventListener('input', render);
    f('Clear').onclick = () => { reset(); f('Nid').focus(); };
    f('Save').onclick = async () => {
      const k = calc();
      if (!(k.w > 0)) { toast('وزن را بنویسید.'); f('W').focus(); return; }
      if (!k.pr) return toast(`قیمت ${PK[pk()]} در دسترس نیست. روی ${pk() === 'b' ? 'قیمت طلای نو' : 'همین قیمت'} در تابلوی بالا کلیک کنید و دستی بنویسید.`);
      if (melt && (k.ayar < 300 || k.ayar > 1000)) { toast('عیار باید بین ۳۰۰ و ۱۰۰۰ باشد.'); f('Ayar').focus(); return; }
      const c = await cust.check();
      if (!c) return;
      const btn = f('Save');
      btn.disabled = true;
      try {
        const cu = upsertCust(c), desc = normFa(f('Desc').value), vp = valueP(), buy = dir === 'buy';
        const g = melt ? C.w750(k.w, k.ayar) : k.w;
        // Profit: the money received (or minus the money paid) against the value of the gold that left (or came in).
        const pf = C.tradeProfit(buy ? g : 0, buy ? 0 : g, buy ? -k.amount : k.amount, vp);
        const x = melt
          ? { id: uid(), type: 'melt', dir, cid: cu.id, cust: c, desc, w: k.w, ayar: k.ayar, pct: k.pct, w750: g, p: k.pr, vp, amount: k.amount, pf }
          : { id: uid(), type: 'used', dir, cid: cu.id, cust: c, desc, w: k.w, p: k.pr, vp, amount: k.amount, pf };
        await stamp(x, c.nid, x.amount);
        db.tx.push(x);
        if (!(await persist())) return;
        reset();
        saved(docTx(x));
      } finally { btn.disabled = false; }
    };
    const api_ = { render, setCust: c => cust.set(c), resetPct: () => { if (melt) { f('Pct').value = S.melt; render(); } } };
    forms.push(api_);
    return api_;
  }

  /* ---------------- installments ---------------- */
  let instMode = 'list';
  function instSeg(m) {
    instMode = m;
    for (const b of $('iSeg').children) b.setAttribute('aria-pressed', b.dataset.s === m);
    $('instList').hidden = m !== 'list';
    $('iFilt').hidden = m !== 'list';
    $('instNew').hidden = m !== 'new';
    if (m === 'list') renderInstList(); else instF.render();
  }
  $('iSeg').onclick = e => { const b = e.target.closest('button'); if (b) instSeg(b.dataset.s); };
  $('iQ').addEventListener('input', () => renderInstList());
  $('iSt').addEventListener('change', () => renderInstList());

  function renderInstList() {
    if (instMode !== 'list') return;
    const pr = price('n'), q = normFa($('iQ').value), qn = C.toEn(q).replace(/\D/g, ''), st = $('iSt').value;
    const open = db.inst.filter(c => instState(c) === 'open'), ready = db.inst.filter(c => instState(c) === 'ready');
    const held = db.inst.filter(c => ['open', 'ready'].includes(instState(c)));
    const today = C.dKey(new Date());
    const todayPays = db.inst.flatMap(c => (c.void ? [] : c.payments.filter(p => !p.void && C.dKey(p.t) === today)));
    let L = db.inst.slice().reverse().filter(c => st === 'all' || instState(c) === st);
    if (q) L = L.filter(c => c.cust.name.includes(q) || (qn && (c.cust.nid.includes(qn) || c.cust.phone.includes(qn) || String(c.no) === qn)));
    const ST = { void: 'باطل', ready: 'تسویه، آماده تحویل', dlv: 'تحویل شد' };
    const rows = L.map(c => {
      const rem = C.instRemain(c), state = instState(c), last = c.payments.filter(p => !p.void).slice(-1)[0];
      const act = state === 'open' ? '<button class="pri sm" data-pay="1">دریافت قسط</button>' : state === 'ready' ? '<button class="pri sm" data-dlv="1">تحویل طلا</button>' : '<button class="ghost sm">جزئیات</button>';
      return `<tr class="click${c.void ? ' void' : ''}" data-c="${c.id}"><td class="n">${fy(c.no)}</td><td class="n">${dS(c.t)}</td><td><b>${esc(c.cust.name)}</b><small class="ltr">${faD(c.cust.phone)}</small></td><td>${esc(c.items.map(it => it.name).join('، '))}</td><td class="n">${fa(c.grams0, 3)}</td><td class="n"><b class="${state === 'ready' ? 'pos' : ''}">${state === 'open' ? fa(rem, 3) : ST[state]}</b></td><td class="n">${state === 'open' && pr ? fa(C.payoff(c, pr, S)) : '—'}</td><td class="n">${last ? dS(last.t) : '—'}</td><td class="acts">${act}</td></tr>`;
    }).join('') || `<tr class="er"><td colspan="9">${db.inst.length ? 'قراردادی با این مشخصات نیست.' : 'هنوز قرارداد قسطی ثبت نشده. از «قرارداد قسطی جدید» شروع کنید.'}</td></tr>`;
    $('instList').innerHTML = `<div class="kpis">
      <div class="kpi hero"><span>طلب قسطی باز</span><b>${fa(sum(open, c => C.instRemain(c)), 3)} گرم</b><small>${fa(open.length)} قرارداد باز${pr ? '، به قیمت امروز ' + C.fm(sum(open, c => C.payoff(c, pr, S))) + ' تومان' : ''}</small></div>
      <div class="kpi"><span>طلای قسطی نزد مغازه</span><b>${fa(sum(held, piecesW), 3)} گرم</b><small>${fa(held.length)} قرارداد، تا تسویه و تحویل</small></div>
      <div class="kpi"><span>اقساط دریافتی امروز</span><b>${C.fm(sum(todayPays, p => p.amount))}</b><small>تومان، ${fa(todayPays.length)} پرداخت</small></div>
      <div class="kpi ${ready.length ? 'hero' : ''}"><span>آماده تحویل</span><b>${fa(ready.length)} قرارداد</b><small>${ready.length ? 'تسویه شده، طلا هنوز تحویل نشده' : 'قراردادی منتظر تحویل نیست'}</small></div></div>
      <div class="card"><div class="scroll"><table class="lt"><thead><tr><th>شماره</th><th>تاریخ</th><th>مشتری</th><th>قطعه</th><th>بدهی اولیه (گرم)</th><th>مانده (گرم)</th><th>ارزش مانده امروز</th><th>آخرین پرداخت</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  $('instList').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-c]');
    if (tr) openContract(tr.dataset.c, !!e.target.closest('[data-pay]'), !!e.target.closest('[data-dlv]'));
  });

  let curC = null;
  function openContract(id, focusPay, focusDlv) {
    curC = db.inst.find(c => c.id === id);
    if (!curC) return;
    renderContract();
    if (!$('dc').open) $('dc').showModal();
    if (focusPay && $('pAmt')) $('pAmt').focus();
    if (focusDlv && $('dlvSave')) $('dlvSave').focus();
  }
  $('dcClose').onclick = () => $('dc').close();
  function renderContract() {
    const c = curC, pr = price('n'), rem = C.instRemain(c), paid = c.payments.filter(p => !p.void);
    const keep = $('pAmt') ? $('pAmt').value : '';
    $('dcT').textContent = 'قرارداد اقساطی شماره ' + fy(c.no) + (c.void ? '، باطل‌شده' : '');
    const canPay = rem > 0 && !c.void, state = instState(c), dv = dlvOf(c);
    const pays = c.payments.slice().sort((a, b) => a.t.localeCompare(b.t)).map(p => `<tr class="${p.void ? 'void' : ''}"><td class="n">${dS(p.t)}، ${tS(p.t)}</td><td class="n">${fy(p.no)}${p.down ? ' <small>پیش‌پرداخت</small>' : ''}</td><td class="n">${fa(p.amount)}</td><td class="n">${fa(p.grams, 3)}</td><td class="n">${p.void ? 'باطل' : p.rem > 0 ? fa(p.rem, 3) : 'تسویه'}</td><td class="acts">${p.down ? '' : `<button class="ghost sm" data-show="pay:${c.id}:${p.id}">رسید</button>`}${!p.void && !c.void && !dv ? `<button class="ghost sm" data-vpay="${p.id}">ابطال</button>` : ''}</td></tr>`).join('') || '<tr class="er"><td colspan="6">هنوز پرداختی ثبت نشده.</td></tr>';
    $('dcBody').innerHTML = `<div class="prof"><div><h2>${esc(c.cust.name)}</h2><p>کد ملی <b class="ltr">${faD(c.cust.nid)}</b>، همراه <b class="ltr">${faD(c.cust.phone)}</b>، قرارداد ${dS(c.t)}</p><p>${esc(c.items.map(it => it.name + ' ' + fa(it.w, 3) + ' گرم').join('، '))}</p></div>
      <div class="row"><button class="ghost" data-show="inst:${c.id}">برگه‌ی قرارداد</button><button class="ghost" data-prof="${c.cid}">پرونده‌ی مشتری</button>${c.void || dv ? '' : '<button class="ghost" data-vinst="1">ابطال قرارداد</button>'}</div></div>
      <div class="kpis">
        <div class="kpi"><span>بدهی اولیه</span><b>${fa(c.grams0, 3)} گرم</b><small>${fa(c.amount0)} تومان در روز قرارداد</small></div>
        <div class="kpi"><span>پرداخت‌شده</span><b>${fa(C.instPaid(c), 3)} گرم</b><small>${fa(sum(paid, p => p.amount))} تومان در ${fa(paid.length)} پرداخت</small></div>
        <div class="kpi hero"><span>مانده بدهی</span><b>${c.void ? 'باطل' : rem ? fa(rem, 3) + ' گرم' : 'تسویه شد'}</b><small>${canPay ? (pr ? 'به قیمت امروز ' + fa(C.payoff(c, pr, S)) + ' تومان' : 'قیمت امروز در دسترس نیست') : state === 'ready' ? 'طلا آماده‌ی تحویل است' : dv ? 'طلا ' + dS(dv.t) + ' تحویل شد' : ''}</small></div>
        <div class="kpi"><span>ارزش هر گرم از این قطعه امروز</span><b>${pr ? fa(Math.round(C.instRate(c, pr))) : '—'}</b><small>تومان (فقط روی صفحه)</small></div>
      </div>
      ${canPay ? `<div class="card"><h3>دریافت قسط امروز</h3>
        <label>مبلغ دریافتی<div class="lcd"><input id="pAmt" inputmode="numeric" placeholder="0" autocomplete="off"><span>تومان</span></div></label>
        <p class="hint" id="pHint"></p>
        <div class="row"><button class="pri big" id="pSave">ثبت دریافت و چاپ رسید</button><button class="ghost" id="pAll"></button></div>
        <p class="muted">طلا تا تسویه‌ی کامل نزد مغازه می‌ماند.</p></div>` : ''}
      ${state === 'ready' ? `<div class="card"><h3>تحویل طلا به خریدار</h3>
        <p>بدهی تسویه شده است. ${esc(c.items.map(it => it.name + ' ' + fa(it.w, 3) + ' گرم').join('، '))} را به خریدار بدهید و تحویل را ثبت کنید؛ رسید تحویل برای امضای خریدار چاپ می‌شود.</p>
        <div class="row"><button class="pri big" id="dlvSave">ثبت تحویل و چاپ رسید</button></div></div>` : ''}
      ${dv ? `<div class="card"><h3>تحویل شد</h3><p>طلا ${dS(dv.t)}، ساعت ${tS(dv.t)} با رسید شماره ${fy(dv.no)} به خریدار تحویل داده شد.</p>
        <div class="row"><button class="ghost" data-show="dlv:${c.id}:${dv.id}">رسید تحویل</button><button class="ghost" data-vdlv="${dv.id}">ابطال رسید تحویل</button></div></div>` : ''}
      <div class="card"><h3>پرداخت‌ها</h3><div class="scroll"><table class="lt"><thead><tr><th>زمان</th><th>شماره</th><th>مبلغ (تومان)</th><th>کسر از بدهی (گرم)</th><th>مانده پس از آن (گرم)</th><th></th></tr></thead><tbody>${pays}</tbody></table></div></div>`;
    if (canPay) { $('pAmt').value = keep; payHint(); }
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
    $('pSave').disabled = true;
    const vp = valueP(), g = C.payGrams(c, amt, pr, S);
    const p = { id: uid(), amount: amt, p: pr, vp, grams: g, before: C.instRemain(c), pf: C.payProfit(c, g, amt, pr, vp) };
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
    if (b.dataset.vdlv) return voidDeliver(curC, (curC.dlv || []).find(d => d.id === b.dataset.vdlv));
    if (b.id === 'pAll') { $('pAmt').value = C.payoff(curC, price('n'), S) || ''; payHint(); $('pAmt').focus(); return; }
    if (b.dataset.show) return showKey(b.dataset.show);
    if (b.dataset.prof) { $('dc').close(); return openProfile(b.dataset.prof); }
    if (b.dataset.vinst) return voidContract(curC);
    if (b.dataset.vpay) return voidPay(curC, curC.payments.find(p => p.id === b.dataset.vpay));
  });

  /* ---------------- voiding ---------------- */
  const askVoid = what => ask({
    title: 'ابطال ' + what,
    body: '<label>دلیل ابطال<input name="why" autocomplete="off" placeholder="مثلاً اشتباه در وزن"></label><p class="muted">برگه‌ی باطل‌شده در پرونده می‌ماند، مهر «باطل شد» می‌خورد و از گزارش‌ها و حساب‌ها کنار می‌رود. این کار برگشت ندارد.</p>',
    ok: 'باطل کن', danger: true
  });
  const markVoid = (o, r) => Object.assign(o, { void: true, voidT: new Date().toISOString(), voidWhy: (r.why || '').trim() });
  async function afterVoid() {
    if (!(await persist())) return;
    toast('باطل شد.');
    if ($('dc').open && curC) renderContract();
    renderView();
  }
  async function voidTx(x) {
    const r = await askVoid(TITLES[kindOf(x)] + ' شماره ' + fy(x.no));
    if (!r) return;
    markVoid(x, r);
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
  function voidKey(key) {
    const r = byKey(key);
    if (!r) return;
    if (r.x) return voidTx(r.x);
    if (r.d) return voidDeliver(r.c, r.d);
    if (r.p) return voidPay(r.c, r.p);
    return voidContract(r.c);
  }

  /* ---------------- customers tab ---------------- */
  let profId = null;
  function custStats() {
    const m = new Map();
    const g = id => { if (!m.has(id)) m.set(id, { n: 0, last: '', debt: 0 }); return m.get(id); };
    for (const x of db.tx) if (!x.void) { const s = g(x.cid); s.n++; if (x.t > s.last) s.last = x.t; }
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
  function renderCustList() {
    const q = normFa($('cQ').value), qn = C.toEn(q).replace(/\D/g, ''), st = custStats();
    let L = db.customers.slice();
    if (q) L = L.filter(c => c.name.includes(q) || (qn && (c.nid.includes(qn) || c.phone.includes(qn))));
    const last = c => (st.get(c.id) || {}).last || c.t || '';
    L.sort((a, b) => last(b).localeCompare(last(a)));
    $('cCount').textContent = fa(L.length) + ' مشتری' + (L.length > 300 ? '، ۳۰۰ مورد اول نشان داده شده' : '');
    $('cBody').innerHTML = L.slice(0, 300).map(c => {
      const s = st.get(c.id) || { n: 0, debt: 0, last: '' };
      return `<tr class="click" data-id="${c.id}"><td><b>${esc(c.name)}</b></td><td class="n">${faD(c.nid)}</td><td class="n">${faD(c.phone)}</td><td class="n">${fa(s.n)}</td><td class="n">${s.last ? dS(s.last) : '—'}</td><td class="n">${s.debt > 0 ? fa(s.debt, 3) + ' گرم' : '—'}</td></tr>`;
    }).join('') || `<tr class="er"><td colspan="6">${q ? 'مشتری‌ای با این مشخصات پیدا نشد.' : 'هنوز مشتری‌ای ثبت نشده. با اولین برگه، پرونده‌ی مشتری خودکار ساخته می‌شود.'}</td></tr>`;
  }
  $('cQ').addEventListener('input', renderCustList);
  $('cBody').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) openProfile(tr.dataset.id); });

  const TAGC = { new: 's', inst: 's', pay: 'p', deliver: 'p', conv: 'p', 'used-buy': 'b', 'used-sell': 's', 'melt-buy': 'b', 'melt-sell': 's' };
  const tag = (k, v) => `<span class="tg ${v ? 'v' : TAGC[k]}">${C.KIND[k]}</span>`;
  function recordsOf(cid) {
    const R = [];
    for (const x of db.tx) if (x.cid === cid) R.push({ t: x.t, no: x.no, kind: kindOf(x), desc: x.type === 'new' ? x.items.map(i => i.name).join('، ') : (x.desc || '') + (x.type === 'melt' ? ' عیار ' + fa(x.ayar) : ''), w: x.w, amount: x.amount, void: x.void, key: 'tx:' + x.id });
    for (const c of db.inst) {
      if (c.cid !== cid) continue;
      const rem = C.instRemain(c), st = instState(c);
      R.push({ t: c.t, no: c.no, kind: 'inst', desc: c.items.map(i => i.name).join('، ') + (st === 'open' ? '، مانده ' + fa(rem, 3) + ' گرم' : st === 'ready' ? '، تسویه شد، آماده تحویل' : st === 'dlv' ? '، تحویل شد' : ''), w: c.grams0, amount: c.amount0, void: c.void, key: 'inst:' + c.id, cId: c.id });
      for (const p of c.payments) if (!p.down) R.push({ t: p.t, no: p.no, kind: 'pay', desc: 'قرارداد شماره ' + fy(c.no), w: p.grams, amount: p.amount, void: p.void || c.void, key: 'pay:' + c.id + ':' + p.id, fixed: !!dlvOf(c) });
      for (const d of c.dlv || []) R.push({ t: d.t, no: d.no, kind: 'deliver', desc: 'قرارداد شماره ' + fy(c.no) + '، ' + c.items.map(i => i.name).join('، '), w: piecesW(c), amount: d.amount, void: d.void || c.void, key: 'dlv:' + c.id + ':' + d.id });
    }
    return R.sort((a, b) => b.t.localeCompare(a.t));
  }
  function openProfile(id) {
    profId = id;
    if ($('dv').open) $('dv').close();
    show('cust');
  }
  function closeProfile() { profId = null; renderView(); }
  function renderProfile() {
    const c = custById(profId);
    if (!c) { profId = null; return renderCustList(); }
    const R = recordsOf(c.id), ok = R.filter(r => !r.void), pr = price('n');
    const bought = ok.filter(r => ['new', 'inst', 'used-sell', 'melt-sell'].includes(r.kind)), sold = ok.filter(r => r.kind.endsWith('-buy')), pays = ok.filter(r => r.kind === 'pay');
    const open = db.inst.filter(k => k.cid === c.id && instState(k) === 'open'), debt = sum(open, k => C.instRemain(k));
    const ready = db.inst.filter(k => k.cid === c.id && instState(k) === 'ready');
    const rows = R.map(r => `<tr class="${r.void ? 'void' : ''}"><td class="n">${dS(r.t)}<small>${tS(r.t)}</small></td><td class="n">${fy(r.no)}</td><td>${tag(r.kind, r.void)}</td><td>${esc(r.desc)}</td><td class="n">${fa(r.w, 3)}</td><td class="n">${fa(r.amount)}</td><td class="acts">${r.cId ? `<button class="ghost sm" data-ct="${r.cId}">قرارداد</button>` : `<button class="ghost sm" data-show="${r.key}">نمایش برگه</button>`}${r.void ? ' <small>باطل</small>' : r.kind === 'inst' || r.fixed ? '' : `<button class="ghost sm" data-void="${r.key}">ابطال</button>`}</td></tr>`).join('') || '<tr class="er"><td colspan="7">هنوز برگه‌ای برای این مشتری ثبت نشده.</td></tr>';
    $('custProf').innerHTML = `<div class="per"><button class="ghost" data-back="1">→ همه‌ی مشتریان</button></div>
      <div class="prof"><div><h2>${esc(c.name)}</h2><p>کد ملی <b class="ltr">${faD(c.nid)}</b>، همراه <b class="ltr">${faD(c.phone)}</b>، مشتری از ${dS(c.t)}</p></div>
      <div class="row"><button class="ghost" data-edit="1">ویرایش مشخصات</button></div></div>
      <div class="kpis">
        <div class="kpi"><span>خرید از مغازه</span><b>${fa(sum(bought, r => r.w), 3)} گرم</b><small>${C.fm(sum(bought, r => r.amount))} تومان، ${fa(bought.length)} برگه</small></div>
        <div class="kpi"><span>فروش به مغازه</span><b>${fa(sum(sold, r => r.w), 3)} گرم</b><small>${C.fm(sum(sold, r => r.amount))} تومان، ${fa(sold.length)} برگه</small></div>
        <div class="kpi ${debt ? 'hero' : ''}"><span>بدهی قسطی</span><b>${debt ? fa(debt, 3) + ' گرم' : 'ندارد'}</b><small>${debt ? (pr ? 'به قیمت امروز ' + C.fm(sum(open, k => C.payoff(k, pr, S))) + ' تومان' : '') + '، ' + fa(open.length) + ' قرارداد' : ready.length ? fa(ready.length) + ' قرارداد تسویه‌شده، طلا آماده تحویل' : ''}</small></div>
        <div class="kpi"><span>اقساط پرداخت‌شده</span><b>${C.fm(sum(pays, r => r.amount))}</b><small>تومان، ${fa(pays.length)} رسید</small></div>
      </div>
      <div class="card"><h3>معامله‌ی جدید برای این مشتری</h3><div class="row"><button class="pri" data-new="sale">فروش طلای نو</button><button class="ghost" data-new="used">دست دوم</button><button class="ghost" data-new="melt">آبشده</button><button class="ghost" data-new="inst">قرارداد قسطی</button></div></div>
      <div class="card"><h3>همه‌ی برگه‌ها <span class="muted">${fa(R.length)}</span></h3><div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>شماره</th><th>نوع</th><th>شرح</th><th>وزن (گرم)</th><th>مبلغ (تومان)</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  $('custProf').addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const c = custById(profId);
    if (b.dataset.back) return closeProfile();
    if (b.dataset.show) return showKey(b.dataset.show);
    if (b.dataset.ct) return openContract(b.dataset.ct);
    if (b.dataset.void) return voidKey(b.dataset.void);
    if (b.dataset.edit) return editCust(c);
    if (b.dataset.new) return newFor(b.dataset.new, c);
  });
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
    if (await persist()) { custListRefresh(); renderProfile(); toast('ذخیره شد.'); }
  }
  function newFor(kind, c) {
    const cc = { id: c.id, nid: c.nid, phone: c.phone, name: c.name };
    if (kind === 'inst') { show('inst'); instSeg('new'); instF.setCust(cc); return; }
    show(kind);
    ({ sale: saleF, used: usedF, melt: meltF })[kind].setCust(cc);
  }

  // Checks a printed sheet: its number and code must match what this shop signed.
  function findByNo(no) {
    for (const x of db.tx) if (x.no === no) return { key: 'tx:' + x.id, t: x.t, nid: x.cust.nid, amount: x.amount, code: x.code, doc: docTx(x) };
    for (const c of db.inst) {
      if (c.no === no) return { key: 'inst:' + c.id, t: c.t, nid: c.cust.nid, amount: c.amount0, code: c.code, doc: docInst(c) };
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
    const real = await api.sign({ no, t: f.t, nid: f.nid, amount: f.amount });
    if (real.replace('-', '') !== code || f.code !== real) { out.innerHTML = '<p class="err">✘ کد اعتبار با این شماره نمی‌خواند. برگه جعلی است یا کد اشتباه خوانده شده.</p>'; return; }
    const d = f.doc;
    out.innerHTML = `<p class="ok">✔ این برگه را همین مغازه صادر کرده است.</p>${d.void ? '<p class="err">اما این برگه باطل شده است.</p>' : ''}
      <p>${esc(d.title)}، ${esc(d.cust.name)}، ${dS(d.t)}<br>وزن ${fa(sum(d.rows, r => r.w), 3)} گرم، مبلغ ${fa(d.total)} تومان</p>
      <p class="muted">وزن و مبلغ روی کاغذ را با این‌ها مقایسه کنید.</p><div class="row"><button class="ghost" data-show="${f.key}">نمایش برگه‌ی اصلی</button></div>`;
  }
  $('vBtn').onclick = verify;
  for (const id of ['vNo', 'vCode']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') verify(); });
  $('vRes').addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (b) showKey(b.dataset.show); });

  /* ---------------- reports ---------------- */
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mStart = d => addD(d, 1 - C.jp(d).d);
  const inPer = (j, rj, per) => j.y === rj.y && (per === 'year' || j.m === rj.m) && (per !== 'day' || j.d === rj.d);
  const sg = (v, d = 2) => '<bdi dir="ltr">' + (v >= 0 ? '+' : '−') + fa(Math.abs(v), d) + '</bdi>';
  let RP = { per: 'day', ref: new Date() }, CB = [], geo = null, RE = [];
  const custOfEv = e => (e.kind === 'conv' ? { name: 'مغازه' } : e.contract ? e.contract.cust : e.ref.cust) || {};
  const keyOfEv = e => (e.kind === 'conv' ? '' : e.kind === 'pay' ? (e.ref.down ? 'inst:' + e.contract.id : 'pay:' + e.contract.id + ':' + e.ref.id)
    : e.kind === 'deliver' ? 'dlv:' + e.contract.id + ':' + e.ref.id : e.kind === 'inst' ? 'inst:' + e.ref.id : 'tx:' + e.ref.id);
  const descOfEv = e => {
    const x = e.ref;
    if (e.kind === 'pay') return (x.down ? 'پیش‌پرداخت ' : '') + 'قرارداد شماره ' + fy(e.contract.no);
    if (e.kind === 'deliver') return 'قرارداد شماره ' + fy(e.contract.no) + '، ' + e.contract.items.map(i => i.name).join('، ');
    if (e.kind === 'conv') return 'سود به آبشده' + (x.note ? '، ' + x.note : '');
    if (e.kind === 'new' || e.kind === 'inst') return x.items.map(i => i.name).join('، ');
    return (x.desc || '') + (x.type === 'melt' ? ' عیار ' + fa(x.ayar) : '');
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
    const held = db.inst.filter(c => ['open', 'ready'].includes(instState(c))), heldW = sum(held, piecesW);
    const wp = z.wage - z.bw;
    $('rFind').innerHTML = E.length ? `${esc(lbl)}: ${fa(z.out, 2)} گرم فروش، ${fa(z.in, 2)} گرم خرید، سود ${sgm(z.total)} تومان` : `${esc(lbl)}: معامله‌ای ثبت نشده`;
    const tile = ([c, a, b, d]) => `<div class="kpi ${c}"><span>${a}</span><b>${b}</b><small>${d}</small></div>`;
    const H = [
      ['hero', 'طلای اضافه‌شده', fa(z.cvG, 3) + ' گرم', z.cvN ? fa(z.cvN) + ' بار تبدیل سود به آبشده، ' + C.fm(z.cvA) + ' تومان' : 'با «تبدیل به آبشده» در کادر پایین اضافه می‌شود'],
      ['hero', 'سود کل', sgm(z.total) + ' <small>تومان</small>', pm ? '≈ ' + sg(z.total / pm, 3) + ' گرم آبشده به قیمت امروز' : 'مبلغ دریافتی منهای ارزش طلا'],
      ['hero', 'سود اجرت', sgm(wp) + ' <small>تومان</small>', 'اجرت ' + C.fm(z.wage) + ' منهای اجرت بنکدار ' + C.fm(z.bw)]
    ];
    const K = [
      ['', 'فروش طلای نو', fa(z.nW, 2) + ' گرم', C.fm(z.nA) + ' تومان، ' + fa(z.nN) + ' فاکتور'],
      ['', 'قرارداد قسطی', fa(z.iW, 2) + ' گرم', fa(z.iN) + ' قرارداد، ' + C.fm(z.iA) + ' تومان به قیمت روز'],
      ['', 'اقساط دریافتی', C.fm(z.payA) + ' <small>تومان</small>', fa(z.payG, 3) + ' گرم از بدهی‌ها کم شد'],
      ['', 'تحویل طلای قسطی', fa(z.dW, 2) + ' گرم', fa(z.dN) + ' تحویل پس از تسویه'],
      ['', 'دست دوم: خرید / فروش', fa(z.uB, 2) + ' / ' + fa(z.uS, 2) + ' گرم', C.fm(z.uBA) + ' / ' + C.fm(z.uSA) + ' تومان'],
      ['', 'آبشده ۷۵۰: خرید / فروش', fa(z.mB, 2) + ' / ' + fa(z.mS, 2) + ' گرم', C.fm(z.mBA) + ' / ' + C.fm(z.mSA) + ' تومان'],
      ['', 'تغییر موجودی طلا', `<span class="${dG >= 0 ? 'pos' : 'neg'}">${sg(dG)} گرم</span>`, 'موجودی فعلی <bdi dir="ltr">' + (stock < 0 ? '−' : '') + fa(Math.abs(stock), 2) + '</bdi> گرم' + (heldW ? '، شامل ' + fa(heldW, 2) + ' گرم طلای قسطی' : '')],
      ['', 'صندوق', `<span class="${z.cash >= 0 ? 'pos' : 'neg'}">${sgm(z.cash)}</span>`, 'تومان، دریافتی منهای پرداختی']
    ];
    $('kpis').innerHTML = `<div class="kpis k3">${H.map(tile).join('')}</div><div class="kpis">${K.map(tile).join('')}</div>`;
    renderConv();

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
    const round = z.other - z.pUsed - z.pMelt;
    const B = [
      ['اجرت فروش', z.wage], ['منهای اجرت بنکدار', -z.bw, 'in'], ['= سود اجرت', wp, 'in em'],
      ['درصد ثابت اول (' + fa(S.profit, 2) + '٪)', z.p7], ['درصد ثابت دوم (' + fa(S.tax, 2) + '٪)', z.p2],
      ['فرق قیمت طلای نو و آبشده', z.diff], ['خرید و فروش دست دوم', z.pUsed], ['خرید و فروش آبشده', z.pMelt]
    ];
    if (Math.abs(round) >= 1) B.push(['گرد کردن مبلغ‌ها', round]);
    $('howF').innerHTML = B.map(([a, v, c]) => `<div class="${c || ''}"><span>${esc(a)}</span><b>${sgf(v)}</b></div>`).join('') +
      `<div class="tot"><span>سود کل (تومان)</span><b>${sgf(z.total)}</b></div>` +
      `<div class="in"><span>از فروش نقدی</span><b>${sgf(z.pNew)}</b></div><div class="in"><span>از اقساط</span><b>${sgf(z.pInst)}</b></div>`;
    const ls = E.slice().reverse().find(e => e.kind === 'new' && e.ref.vp);
    $('howEx').innerHTML = 'سود هر فروش = مبلغ دریافتی منهای ارزش وزن طلا به قیمت آبشده‌ی همان لحظه. ' + (ls ? (() => {
      const x = ls.ref, eq = x.amount / x.vp;
      return `مثال، آخرین فاکتور این بازه: ${esc(x.items.map(i => i.name).join('، '))} ${fa(x.w, 3)} گرم، دریافتی ${C.fm(x.amount)} تومان = ${fa(eq, 3)} گرم آبشده ← سود <b class="pos">${fa(eq - x.w, 3)}</b> گرم، ${C.fm(x.pf.total)} تومان. `;
    })() : '') + 'در قسطی، سود هر پرداخت به نسبت وزنی که از بدهی کم می‌کند حساب می‌شود.';

    const rows = E.slice(-300).reverse();
    $('rCount').textContent = E.length > 300 ? `(۳۰۰ مورد آخر از ${fa(E.length)})` : `(${fa(E.length)} مورد)`;
    $('rBody').innerHTML = rows.map(e => {
      const k = keyOfEv(e), pf = e.pf.total;
      const pcell = e.kind === 'conv' ? `<small class="pos">+${fa(e.conv, 3)} گرم طلای اضافه</small>` : pf ? `<span class="${pf >= 0 ? 'pos' : 'neg'}">${sgf(pf)}</span>` : '—';
      return `<tr${k ? ` class="click" data-show="${k}"` : ''}><td class="n">${per === 'day' ? '' : dS(e.t) + '، '}${tS(e.t)}</td><td class="n">${e.no ? fy(e.no) : '—'}</td><td>${tag(e.kind)}</td><td>${esc(custOfEv(e).name || '')}<small>${esc(descOfEv(e))}</small></td><td class="n">${fa(e.w, 3)}</td><td class="n">${e.amount ? fa(e.amount) : '—'}</td><td class="n">${pcell}</td></tr>`;
    }).join('') || '<tr class="er"><td colspan="7">در این بازه معامله‌ای نیست.</td></tr>';
  }

  /* ---------------- profit to melted gold ---------------- */
  // The profit not yet turned into gold. When the owner buys melted gold with it, the grams bought
  // become "gold added". If that purchase was also entered in the melted tab, it must not count twice in stock.
  function renderConv() {
    const bal = C.unconverted(db), pm = price('m');
    const L = db.conv.slice().reverse().slice(0, 6);
    const tot = db.conv.filter(v => !v.void);
    $('convBox').innerHTML = `<div class="cardhd"><h3>سود تبدیل‌نشده به آبشده</h3><button class="pri" id="convBtn">تبدیل به آبشده</button></div>
      <p class="cbal"><b class="${Math.round(bal) >= 0 ? '' : 'neg'}">${sgf(bal)}</b> تومان${pm && bal > 0 ? `<span>≈ ${fa(bal / pm, 3)} گرم آبشده به قیمت امروز</span>` : ''}</p>
      <p class="muted">سود همه‌ی معامله‌ها تا امروز، منهای سودی که قبلاً به آبشده تبدیل کرده‌اید. وقتی با این پول آبشده خریدید، «تبدیل به آبشده» را بزنید و وزن آبشده را بنویسید؛ پس از تأیید شما همان وزن «طلای اضافه‌شده» حساب می‌شود. تا امروز: ${fa(sum(tot, v => v.grams), 3)} گرم از ${fa(tot.length)} تبدیل.</p>
      ${L.length ? `<div class="scroll"><table class="lt"><thead><tr><th>تاریخ</th><th>از سود (تومان)</th><th>آبشده (گرم)</th><th>توضیح</th><th></th></tr></thead><tbody>${L.map(v => `<tr class="${v.void ? 'void' : ''}"><td class="n">${dS(v.t)}، ${tS(v.t)}</td><td class="n">${fa(v.amount)}</td><td class="n">${fa(v.grams, 3)}</td><td>${esc(v.note || '')}${v.stock ? '' : ' <small>خرید در زبانه‌ی آبشده ثبت شده</small>'}</td><td class="acts">${v.void ? '<small>باطل</small>' : `<button class="ghost sm" data-vconv="${v.id}">ابطال</button>`}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }
  async function convert() {
    const bal = Math.max(0, Math.round(C.unconverted(db))), pm = price('m');
    const r = await ask({
      title: 'تبدیل سود به آبشده',
      body: `<p>سود تبدیل‌نشده: <b>${fa(bal)}</b> تومان${pm && bal ? '، به قیمت امروز ≈ ' + fa(bal / pm, 3) + ' گرم آبشده' : ''}</p>
        <label>وزن آبشده‌ی خریداری‌شده (گرم)<input name="grams" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="0.000"></label>
        <label>مبلغی از سود که برای آن دادید (تومان)<input name="amount" inputmode="numeric" dir="ltr" autocomplete="off" value="${bal || ''}"></label>
        <label class="chk"><input type="checkbox" name="rec"> خرید این آبشده را در زبانه‌ی «آبشده» هم ثبت کرده‌ام</label>
        <label>توضیح<input name="note" autocomplete="off" placeholder="مثلاً از بنکدار"></label>
        <p class="muted">با تأیید، این وزن به «طلای اضافه‌شده» افزوده و مبلغ از سود تبدیل‌نشده کم می‌شود. اگر خرید را در زبانه‌ی آبشده ثبت نکرده‌اید، وزن به موجودی اضافه و مبلغ از صندوق کم می‌شود.</p>`,
      ok: 'تأیید و ثبت'
    });
    if (!r) return;
    const grams = num(r.grams), amount = Math.round(num(r.amount));
    if (!(grams > 0 && grams < 10000)) return tell('ثبت نشد', '<p>وزن آبشده را درست بنویسید.</p>');
    if (!(amount > 0)) return tell('ثبت نشد', '<p>مبلغ را بنویسید.</p>');
    if (amount > bal && !(await ask({ title: 'مبلغ بیشتر از سود است', body: `<p>${fa(amount)} تومان از سود تبدیل‌نشده (${fa(bal)} تومان) بیشتر است. همین ثبت شود؟</p>`, ok: 'بله، ثبت کن' }))) return;
    // A typo in the grams shows up as a price per gram far from today's melted price.
    const each = amount / grams;
    if (pm && Math.abs(each / pm - 1) > 0.15 && !(await ask({ title: 'وزن و مبلغ را دوباره نگاه کنید', body: `<p>${fa(grams, 3)} گرم برای ${fa(amount)} تومان یعنی هر گرم ${fa(Math.round(each))} تومان، ولی قیمت آبشده‌ی امروز ${fa(pm)} تومان است.</p><p class="muted">اگر درست است، ثبت کنید.</p>`, ok: 'درست است، ثبت کن', cancel: 'برمی‌گردم' }))) return;
    const v = { id: uid(), t: new Date().toISOString(), amount, grams, stock: !r.rec, note: normFa(r.note) };
    db.conv.push(v);
    if (!(await persist())) { db.conv.pop(); return; }
    toast(fa(grams, 3) + ' گرم به طلای اضافه‌شده افزوده شد.');
    renderReports();
  }
  async function voidConv(v) {
    if (!v || v.void) return;
    const r = await askVoid('تبدیل سود ' + dS(v.t) + '، ' + fa(v.grams, 3) + ' گرم');
    if (!r) return;
    markVoid(v, r);
    await afterVoid();
  }
  $('convBox').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'convBtn') return convert();
    if (b.dataset.vconv) return voidConv(db.conv.find(v => v.id === b.dataset.vconv));
  });
  $('rBody').addEventListener('click', e => { const tr = e.target.closest('tr[data-show]'); if (tr) showKey(tr.dataset.show); });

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
    const head = ['تاریخ', 'ساعت', 'شماره', 'نوع', 'طرف معامله', 'کد ملی', 'تلفن همراه', 'شرح', 'وزن (گرم)', 'وزن ۷۵۰ ورودی/خروجی (گرم)', 'مبلغ (تومان)', 'سود (تومان)', 'سود اجرت (تومان)', 'طلای اضافه‌شده (گرم)', 'کد اعتبار'];
    const lines = [head.map(q).join(',')];
    for (const e of RE) {
      const cu = custOfEv(e), t = new Date(e.t);
      lines.push([C.dKey(t).replace(/-/g, '/'), String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'), e.no || '', C.KIND[e.kind], cu.name, txt(cu.nid), txt(cu.phone), descOfEv(e), (+e.w).toFixed(3), (e.in - e.out).toFixed(3), e.amount, Math.round(e.pf.total), Math.round(e.pf.wage - e.pf.bw), (+e.conv).toFixed(3), e.ref.code || ''].map((v, i) => (i === 5 || i === 6 ? v : q(v))).join(','));
    }
    const r = await api.csv({ csv: lines.join('\r\n'), name: 'گزارش-' + $('rLbl').textContent.replace(/[\\/:*?"<>|]/g, '-') });
    if (r.ok) toast('فایل ذخیره شد.');
    else if (!r.canceled) toast('ذخیره نشد: ' + r.err);
  };

  /* ---------------- settings ---------------- */
  const SF = [['sShop', 'shop'], ['sAddr', 'addr'], ['sTel', 'tel'], ['sFoot', 'foot'], ['sProfit', 'profit', 1], ['sTax', 'tax', 1], ['sMelt', 'melt', 1], ['sUsedBuy', 'usedBuy', 1], ['sRound', 'round', 1], ['sOpen', 'open', 1]];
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
    $('sEvery').value = S.api.every;
    $('sCopies').value = String(S.print.copies || 1);
    $('sSilent').value = S.print.silent ? '1' : '0';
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
    res.innerHTML = r.ok ? `<span class="ok">قیمت هر گرم: ${fa(r.v)} تومان</span>` : `<span class="err">${esc(r.err)}</span>`;
    raw.hidden = !r.raw;
    raw.textContent = r.raw || '';
  });
  $('sSave').onclick = async () => {
    const n = {};
    for (const [id, k, isNum] of SF) n[k] = isNum ? num($(id).value) : $(id).value.trim();
    if (!n.shop) n.shop = DEF.shop;
    if (!n.foot) n.foot = FOOT;
    if (n.profit < 0 || n.profit > 50 || n.tax < 0 || n.tax > 50 || n.melt < 0 || n.melt > 20 || n.usedBuy < 0 || n.usedBuy > 30) return tell('ذخیره نشد', '<p>درصدها درست به نظر نمی‌رسند (سود و مالیات بین ۰ تا ۵۰، آبشده بین ۰ تا ۲۰، خرید دست دوم بین ۰ تا ۳۰).</p>');
    Object.assign(S, n);
    S.api.every = Math.max(15, Math.round(num($('sEvery').value)) || 60);
    for (const d of $('apiBox').children) S.api[d.dataset.k] = readApi(d);
    S.print = { device: $('sPrinter').value, copies: +$('sCopies').value || 1, silent: $('sSilent').value === '1' };
    if (!(await persist())) return;
    await api.pricesRestart();
    applySettings();
    fillSettings();
    $('sMsg').textContent = 'ذخیره شد، ساعت ' + tS(new Date());
    toast('تنظیمات ذخیره شد.');
  };
  function applySettings() {
    $('shopName').textContent = S.shop;
    document.title = S.shop;
    for (const el of document.querySelectorAll('.pv')) el.dataset.seed = '';
    meltF.resetPct();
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
    if (r.ok) { useDb(r.db); fillSettings(); renderView(); toast('داده‌ها از پشتیبان بازگردانی شد.'); }
    else if (!r.canceled) tell('بازگردانی نشد', `<p>${esc(r.err)}</p>`);
  };
  $('bOpen').onclick = () => api.openData();

  /* ---------------- views ---------------- */
  const VIEWS = ['sale', 'used', 'melt', 'inst', 'cust', 'reports', 'setup'];
  function show(v) {
    if (!VIEWS.includes(v)) v = 'sale';
    view = v;
    for (const x of VIEWS) $('v-' + x).hidden = x !== v;
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.v === v);
    document.body.dataset.view = v;
    renderView();
    window.scrollTo(0, 0);
  }
  function renderView() {
    if (view === 'inst') instSeg(instMode);
    else if (view === 'cust') { $('custList').hidden = !!profId; $('custProf').hidden = !profId; if (profId) renderProfile(); else renderCustList(); }
    else if (view === 'reports') renderReports();
    else if (view === 'setup') { fillSettings(); loadPrinters(); }
    else for (const f of forms) f.render();
  }
  document.querySelector('.tabs').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.v === 'cust' && view === 'cust') profId = null;
    show(b.dataset.v);
  };
  function clock() {
    const t = new Date();
    $('today').textContent = C.dL(t);
    $('clock').textContent = 'ساعت ' + tS(t);
  }

  /* ---------------- start ---------------- */
  function useDb(d) {
    db = d;
    for (const k of ['customers', 'tx', 'inst', 'conv']) if (!Array.isArray(db[k])) db[k] = [];
    S = merge(DEF, db.settings);
    if (!String(S.foot || '').trim()) S.foot = FOOT;
    db.settings = S;
    lock = null;
    syncLock();
    custListRefresh();
    itemNamesRefresh();
    applySettings();
  }

  let saleF, instF, usedF, meltF;
  async function init() {
    const r = await api.load();
    db = r.db;
    S = merge(DEF, db.settings);
    live = r.live || {};
    $('dataDir').textContent = 'پوشه‌ی داده: ' + r.dir + '، نسخه‌ی برنامه ' + r.version;
    saleF = SaleForm('ns', false);
    usedF = TradeForm('used');
    meltF = TradeForm('melt');
    instF = SaleForm('ni', true);
    apiHtml();
    useDb(db);
    clock();
    setInterval(clock, 10000);
    show('sale');
    api.onPrices(v => { live = v || {}; pricesChanged(); });
    if (r.warn) tell('توجه', `<p>${esc(r.warn)}</p>`);
  }
  init().catch(e => {
    console.error(e);
    document.body.insertAdjacentHTML('afterbegin', `<p style="background:#b3261e;color:#fff;padding:12px;margin:0">خطا در شروع برنامه: ${esc(e.message)}</p>`);
  });
})();
