/* Builds the A5 invoice/receipt sheet used both for the on-screen preview and for printing.
   doc = { title, sub (what the sheet is for, under the title), no, t, code, whoLbl, cust:{name,nid,phone}, rows:[{name,sub,w,amount,neg,key}],
           sums:[[label,value]], total (null: no total, as on a handover receipt), totalLabel, extra:[[label,value]], table:{title,head,rows,more}, note, void }
   A row's w or amount may be null (shown as a dash); neg rows are subtracted (old gold in an exchange).
   opt = { edit, empty, copy (a label such as «نسخه‌ی خریدار»), k, tight (from fit) } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'), require('./guilloche.js'));
  else root.Invoice = factory(root.Core, root.Guilloche);
})(typeof self !== 'undefined' ? self : this, function (C, G) {
  'use strict';
  const esc = C.esc, fa = C.fa;
  const brand = (S, contact) => `<div><h1>${esc(S.shop)}</h1>${contact}</div>`;
  const cache = new Map();

  // The security layer is costly to build, so it is cached per seed and shop name.
  function sec(seed, shop) {
    const key = seed + '|' + shop;
    if (!cache.has(key)) {
      if (cache.size > 40) cache.clear();
      cache.set(key, G.sheet(seed, { text: esc(shop), uid: '__U__' }));
    }
    return cache.get(key);
  }

  function body(doc, S, opt) {
    opt = opt || {};
    const ed = !!opt.edit, noW = !!doc.noW;
    const rows = doc.rows.length
      ? doc.rows.map((r, i) => `<tr${r.neg ? ' class="neg"' : ''}><td class="c">${fa(i + 1)}</td><td>${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</td>${noW ? '' : `<td class="n">${r.w == null ? '—' : fa(r.w, 3)}</td>`}<td class="n">${r.amount == null ? '—' : r.neg ? `<bdi dir="ltr">−&#8239;${fa(r.amount)}</bdi>` : fa(r.amount)}</td>${ed ? `<td class="noprint n"><button class="rb" data-ed="${r.key ?? i}">ویرایش</button><button class="rb" data-rm="${r.key ?? i}">حذف</button></td>` : ''}</tr>`).join('')
      : `<tr class="er"><td colspan="${(ed ? 5 : 4) - (noW ? 1 : 0)}">${esc(opt.empty || 'هنوز ردیفی اضافه نشده.')}</td></tr>`;
    const contact = [S.addr ? `<p>${esc(S.addr)}</p>` : '', S.tel ? `<p>تلفن: <span class="ltr">${esc(C.faD(S.tel))}</span></p>` : ''].join('') || '<p class="miss">نشانی و تلفن را در تنظیمات بنویسید.</p>';
    const who = doc.whoLbl || 'خریدار';
    const k = opt.k > 0 && opt.k < 1 ? +opt.k : 0;
    return `<div class="iz${opt.tight ? ' tight' : ''}"${k ? ` style="--k:${k}"` : ''}>` + `<header class="ih">${brand(S, contact)}<div class="dt">${opt.copy ? `<span class="icopy">${esc(opt.copy)}</span>` : ''}<b>${esc(doc.title)}</b>${doc.sub ? `<span class="isub">${esc(doc.sub)}</span>` : ''}<span>${doc.noText ? esc(doc.noText) : 'شماره ' + (doc.no ? C.fy(doc.no) : '—')}</span><span>${C.dS(doc.t)}، ساعت ${C.tS(doc.t)}</span></div></header>` +
      `<div class="ic"><div><span>${esc(who)}</span><b>${esc(doc.cust.name) || '—'}</b></div><div><span>کد ملی</span><b class="ltr">${esc(C.faD(doc.cust.nid)) || '—'}</b></div><div><span>تلفن همراه</span><b class="ltr">${esc(C.faD(doc.cust.phone)) || '—'}</b></div></div>` +
      (doc.prices && doc.prices.length ? `<div class="ipr">${doc.prices.map(([a, b]) => `<span>${esc(a)}: <b>${esc(b)}</b></span>`).join('')}</div>` : '') +
      `<table class="it"><thead><tr><th class="c">ردیف</th><th>شرح</th>${noW ? '' : '<th>وزن (گرم)</th>'}<th>مبلغ (تومان)</th>${ed ? '<th class="noprint"></th>' : ''}</tr></thead><tbody>${rows}</tbody></table>` +
      (doc.sums && doc.sums.length ? `<div class="isum">${doc.sums.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>` : '') +
      (doc.total == null ? '' : `<div class="itot"><span>${esc(doc.totalLabel || 'جمع کل')}</span><b>${fa(doc.total)} <small>تومان</small></b></div>` +
        `<p class="iw">به حروف: ${C.words(doc.total)} تومان</p>`) +
      (doc.extra && doc.extra.length ? `<dl class="ix">${doc.extra.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : '') +
      (doc.table && doc.table.rows.length ? `<div class="ipt"><h4>${esc(doc.table.title)}</h4><table><thead><tr>${doc.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${doc.table.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${doc.table.more ? `<p>${esc(doc.table.more)}</p>` : ''}</div>` : '') +
      (doc.note ? `<p class="inote2">${esc(doc.note)}</p>` : '') +
      `<div class="inote">${esc(S.foot)}</div>` +
      `<div class="isig"><div>امضا و مهر فروشگاه</div><div>امضای ${esc(who)}</div></div>` +
      (doc.codeNote ? `<div class="icode"><p>${esc(doc.codeNote)}</p></div>` : `<div class="icode"><div><span>کد اعتبار</span><b class="ltr">${doc.code ? esc(doc.code) : 'پس از ثبت'}</b></div><p>اصالت این برگه را با شماره و کد اعتبار در فروشگاه استعلام کنید.</p></div>`) + `</div>` +
      (doc.void ? '<div class="void-stamp">باطل شد</div>' : '');
  }

  // Each sheet on a page gets its own clip ids, so several sheets can share a document.
  let n = 0;
  const sheet = (doc, S, opt) => `<div class="sheet"><div class="sec">${sec(doc.code || 'preview', S.shop).replace(/__U__/g, '-' + (++n))}</div><div class="ib">${body(doc, S, opt)}</div></div>`;

  // Makes an invoice's writing fit inside the frame. At 12pt it usually does; when it does not, the spacing
  // is tightened first, and then all of the writing is drawn smaller (--k), down to 45%.
  // el is a .sheet in a document, drawn at its real size (not inside a scaled preview). Returns { k, tight }.
  function fit(el, min) {
    const iz = el && el.querySelector('.iz');
    if (!iz) return null;
    min = min || 0.45;
    const cs = getComputedStyle(iz.parentElement), pad = p => parseFloat(cs[p]) || 0;
    const parts = [iz, ...iz.querySelectorAll('*')].filter(e => !e.closest('.noprint'));
    // Something is out when its box crosses the writing area, or its text runs past its own box.
    const out = () => {
      const s = el.getBoundingClientRect();
      const L = s.left + pad('paddingLeft') - 0.5, R = s.right - pad('paddingRight') + 0.5, B = s.bottom - pad('paddingBottom') + 0.5;
      return parts.some(e => {
        const r = e.getBoundingClientRect();
        if (!r.width && !r.height) return false;
        return r.left < L || r.right > R || r.bottom > B || (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1);
      });
    };
    const set = (k, tight) => { iz.style.setProperty('--k', String(k)); iz.classList.toggle('tight', tight); return !out(); };
    if (set(1, false)) return { k: 1, tight: false };
    if (set(1, true)) return { k: 1, tight: true };
    if (!set(min, true)) return { k: min, tight: true };
    let lo = min, hi = 1;
    for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (set(m, true)) lo = m; else hi = m; }
    const k = Math.floor(lo * 100) / 100;
    set(k, true);
    return { k, tight: true };
  }

  // A statement: a long list on plain A5 pages (no security background), with the totals on the last page.
  // doc = { title, t, cust, whoLbl, head:[...], rows:[[...]], totals:[[label,value]], note, wide:[column index] }
  // Every cell stays on one line, so each page holds a fixed number of rows.
  const PER = 22;
  function statement(doc, S, opt) {
    opt = opt || {};
    const chunks = [];
    for (let i = 0; i < doc.rows.length; i += PER) chunks.push(doc.rows.slice(i, i + PER));
    if (!chunks.length) chunks.push([]);
    if (chunks[chunks.length - 1].length > PER - 9) chunks.push([]);
    const n = chunks.length, wide = new Set(doc.wide || []), who = doc.whoLbl || 'طرف حساب';
    const contact = [S.addr ? `<p>${esc(S.addr)}</p>` : '', S.tel ? `<p>تلفن: <span class="ltr">${esc(C.faD(S.tel))}</span></p>` : ''].join('');
    // Each narrow column is as wide as its longest value, so dates and amounts are never cut;
    // the description column takes what is left. A very wide set of numbers shrinks the font instead.
    const len = v => String(v == null ? '' : v).length;
    const ems = doc.head.map((h, i) => wide.has(i) ? 0 : Math.max(len(h) * 0.5, ...doc.rows.map(r => len(r[i]) * 0.58)) + 1);
    const fixed = ems.reduce((a, b) => a + b, 0), room = 124 / (7.6 * 0.3528);
    const pt = Math.max(5.8, Math.min(7.6, 7.6 * (room - 12) / (fixed || 1)));
    const cols = ems.map((e, i) => wide.has(i) ? '<col>' : `<col style="width:${e.toFixed(2)}em">`).join('');
    const isNum = v => /^[+−-]?[۰-۹0-9٬٫,./]+$/.test(String(v));
    const td = (c, i) => wide.has(i) ? `<td title="${esc(c)}">${esc(c)}</td>` : `<td${isNum(c) ? ' class="n"' : ''}>${esc(c)}</td>`;
    const table = rows => `<table class="stt" style="font-size:${pt.toFixed(2)}pt"><colgroup>${cols}</colgroup><thead><tr>${doc.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(td).join('')}</tr>`).join('') || `<tr><td colspan="${doc.head.length}" class="er">چیزی ثبت نشده.</td></tr>`}</tbody></table>`;
    return chunks.map((rows, pi) => `<div class="sheet st"><div class="ib">` +
      `<header class="ih">${brand(S, contact)}<div class="dt">${opt.copy ? `<span class="icopy">${esc(opt.copy)}</span>` : ''}<b>${esc(doc.title)}</b>${doc.sub ? `<span class="isub">${esc(doc.sub)}</span>` : ''}<span>تهیه ${C.dS(doc.t)}، ساعت ${C.tS(doc.t)}</span><span>صفحه ${fa(pi + 1)} از ${fa(n)}</span></div></header>` +
      `<div class="ic"><div><span>${esc(who)}</span><b>${esc(doc.cust.name) || '—'}</b></div><div><span>کد ملی</span><b class="ltr">${esc(C.faD(doc.cust.nid || '')) || '—'}</b></div><div><span>تلفن</span><b class="ltr">${esc(C.faD(doc.cust.phone || '')) || '—'}</b></div></div>` +
      (rows.length || pi === 0 ? table(rows) : '') +
      (pi === n - 1
        ? `<dl class="ix">${doc.totals.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>${doc.note ? `<p class="inote2">${esc(doc.note)}</p>` : ''}<div class="isig"><div>امضا و مهر فروشگاه</div><div>امضای ${esc(who)}</div></div>`
        : '<p class="stmore">ادامه در صفحه‌ی بعد</p>') +
      `</div></div>`).join('');
  }

  return { body, sheet, sec, statement, fit };
});
