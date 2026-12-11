/* Builds the A5 invoice/receipt sheet used both for the on-screen preview and for printing.
   doc = { title, no, t, code, whoLbl, cust:{name,nid,phone}, rows:[{name,sub,w,amount,neg,key}],
           sums:[[label,value]], total, totalLabel, extra:[[label,value]], table:{title,head,rows,more}, note, void }
   A row's w or amount may be null (shown as a dash); neg rows are subtracted (old gold in an exchange).
   opt = { edit, empty, copy (a label such as «نسخه‌ی خریدار») } */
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
      ? doc.rows.map((r, i) => `<tr${r.neg ? ' class="neg"' : ''}><td class="c">${fa(i + 1)}</td><td>${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</td><td class="n">${r.w == null ? '—' : fa(r.w, 3)}</td><td class="n">${r.amount == null ? '—' : r.neg ? `<bdi dir="ltr">−&#8239;${fa(r.amount)}</bdi>` : fa(r.amount)}</td>${ed ? `<td class="noprint n"><button class="rb" data-ed="${r.key ?? i}">ویرایش</button><button class="rb" data-rm="${r.key ?? i}">حذف</button></td>` : ''}</tr>`).join('')
      : `<tr class="er"><td colspan="${ed ? 5 : 4}">${esc(opt.empty || 'هنوز ردیفی اضافه نشده.')}</td></tr>`;
    const contact = [S.addr ? `<p>${esc(S.addr)}</p>` : '', S.tel ? `<p>تلفن: <span class="ltr">${esc(C.faD(S.tel))}</span></p>` : ''].join('') || '<p class="miss">نشانی و تلفن را در تنظیمات بنویسید.</p>';
    const who = doc.whoLbl || 'خریدار';
    // Long sheets (a contract with its payments) get tighter spacing so they stay on one A5 page.
    const load = doc.rows.length + (doc.extra || []).length + (doc.sums || []).length + (doc.table && doc.table.rows.length ? doc.table.rows.length + 2 : 0) + (doc.note ? 2 : 0);
    return (load > 9 ? '<i class="dz" hidden></i>' : '') + `<header class="ih"><div><h1>${esc(S.shop)}</h1>${contact}</div><div class="dt">${opt.copy ? `<span class="icopy">${esc(opt.copy)}</span>` : ''}<b>${esc(doc.title)}</b><span>شماره ${doc.no ? C.fy(doc.no) : '—'}</span><span>${C.dS(doc.t)}، ساعت ${C.tS(doc.t)}</span></div></header>` +
      `<div class="ic"><div><span>${esc(who)}</span><b>${esc(doc.cust.name) || '—'}</b></div><div><span>کد ملی</span><b class="ltr">${esc(C.faD(doc.cust.nid)) || '—'}</b></div><div><span>تلفن همراه</span><b class="ltr">${esc(C.faD(doc.cust.phone)) || '—'}</b></div></div>` +
      `<table class="it"><thead><tr><th class="c">ردیف</th><th>شرح</th><th>وزن (گرم)</th><th>مبلغ (تومان)</th>${ed ? '<th class="noprint"></th>' : ''}</tr></thead><tbody>${rows}</tbody></table>` +
      (doc.sums && doc.sums.length ? `<div class="isum">${doc.sums.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>` : '') +
      `<div class="itot"><span>${esc(doc.totalLabel || 'جمع کل')}</span><b>${fa(doc.total)} <small>تومان</small></b></div>` +
      `<p class="iw">به حروف: ${C.words(doc.total)} تومان</p>` +
      (doc.extra && doc.extra.length ? `<dl class="ix">${doc.extra.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : '') +
      (doc.table && doc.table.rows.length ? `<div class="ipt"><h4>${esc(doc.table.title)}</h4><table><thead><tr>${doc.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${doc.table.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${doc.table.more ? `<p>${esc(doc.table.more)}</p>` : ''}</div>` : '') +
      (doc.note ? `<p class="inote2">${esc(doc.note)}</p>` : '') +
      `<div class="inote">${esc(S.foot)}</div>` +
      `<div class="isig"><div>امضا و مهر فروشگاه</div><div>امضای ${esc(who)}</div></div>` +
      `<div class="icode"><div><span>کد اعتبار</span><b class="ltr">${doc.code ? esc(doc.code) : 'پس از ثبت'}</b></div><p>اصالت این برگه را با شماره و کد اعتبار در فروشگاه استعلام کنید.</p></div>` +
      (doc.void ? '<div class="void-stamp">باطل شد</div>' : '');
  }

  // Each sheet on a page gets its own clip ids, so several sheets can share a document.
  let n = 0;
  // opt.zoom (below 1) shrinks the writing so a long sheet still fits on one page; the page itself keeps its size.
  const sheet = (doc, S, opt) => {
    const z = opt && opt.zoom > 0 && opt.zoom < 1 ? opt.zoom : 0;
    return `<div class="sheet"><div class="sec">${sec(doc.code || 'preview', S.shop).replace(/__U__/g, '-' + (++n))}</div><div class="ib"${z ? ` style="zoom:${z};min-height:${(210 / z).toFixed(2)}mm"` : ''}>${body(doc, S, opt)}</div></div>`;
  };

  return { body, sheet, sec };
});
