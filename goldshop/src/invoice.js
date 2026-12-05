/* Builds the A5 invoice/receipt sheet used both for the on-screen preview and for printing.
   doc = { title, no, t, code, whoLbl, cust:{name,nid,phone}, rows:[{name,sub,w,amount}],
           total, totalLabel, extra:[[label,value]], note, void } */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'), require('./guilloche.js'));
  else root.Invoice = factory(root.Core, root.Guilloche);
})(typeof self !== 'undefined' ? self : this, function (C, G) {
  'use strict';
  const esc = C.esc, fa = C.fa;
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
    const ed = !!opt.edit;
    const rows = doc.rows.length
      ? doc.rows.map((r, i) => `<tr><td class="c">${fa(i + 1)}</td><td>${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</td><td class="n">${fa(r.w, 3)}</td><td class="n">${r.amount == null ? '—' : fa(r.amount)}</td>${ed ? `<td class="noprint n"><button class="rb" data-ed="${i}">ویرایش</button><button class="rb" data-rm="${i}">حذف</button></td>` : ''}</tr>`).join('')
      : `<tr class="er"><td colspan="${ed ? 5 : 4}">${esc(opt.empty || 'هنوز ردیفی اضافه نشده.')}</td></tr>`;
    const contact = [S.addr ? `<p>${esc(S.addr)}</p>` : '', S.tel ? `<p>تلفن: <span class="ltr">${esc(C.faD(S.tel))}</span></p>` : ''].join('') || '<p class="miss">نشانی و تلفن را در تنظیمات بنویسید.</p>';
    const who = doc.whoLbl || 'خریدار';
    return `<header class="ih"><div><h1>${esc(S.shop)}</h1>${contact}</div><div class="dt"><b>${esc(doc.title)}</b><span>شماره ${doc.no ? C.fy(doc.no) : '—'}</span><span>${C.dS(doc.t)}، ساعت ${C.tS(doc.t)}</span></div></header>` +
      `<div class="ic"><div><span>${esc(who)}</span><b>${esc(doc.cust.name) || '—'}</b></div><div><span>کد ملی</span><b class="ltr">${esc(C.faD(doc.cust.nid)) || '—'}</b></div><div><span>تلفن همراه</span><b class="ltr">${esc(C.faD(doc.cust.phone)) || '—'}</b></div></div>` +
      `<table class="it"><thead><tr><th class="c">ردیف</th><th>شرح</th><th>وزن (گرم)</th><th>مبلغ (تومان)</th>${ed ? '<th class="noprint"></th>' : ''}</tr></thead><tbody>${rows}</tbody></table>` +
      `<div class="itot"><span>${esc(doc.totalLabel || 'جمع کل')}</span><b>${fa(doc.total)} <small>تومان</small></b></div>` +
      `<p class="iw">به حروف: ${C.words(doc.total)} تومان</p>` +
      (doc.extra && doc.extra.length ? `<dl class="ix">${doc.extra.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : '') +
      (doc.note ? `<p class="inote2">${esc(doc.note)}</p>` : '') +
      `<div class="inote">${esc(S.foot)}</div>` +
      `<div class="isig"><div>امضا و مهر فروشگاه</div><div>امضای ${esc(who)}</div></div>` +
      `<div class="icode"><div><span>کد اعتبار</span><b class="ltr">${doc.code ? esc(doc.code) : 'پس از ثبت'}</b></div><p>اصالت این برگه را با شماره و کد اعتبار در فروشگاه استعلام کنید.</p></div>` +
      (doc.void ? '<div class="void-stamp">باطل شد</div>' : '');
  }

  // Each sheet on a page gets its own clip ids, so several sheets can share a document.
  let n = 0;
  const sheet = (doc, S, opt) => `<div class="sheet"><div class="sec">${sec(doc.code || 'preview', S.shop).replace(/__U__/g, '-' + (++n))}</div><div class="ib">${body(doc, S, opt)}</div></div>`;

  return { body, sheet, sec };
});
