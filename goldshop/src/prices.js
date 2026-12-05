/* Helpers for reading a price out of any JSON API response. */
'use strict';

// Path syntax: data.items[0].price or data.list[symbol=GOLD18].price
function getPath(obj, p) {
  if (!p) return obj;
  const tokens = String(p).match(/[^.[\]]+|\[[^\]]*\]/g) || [];
  let cur = obj;
  for (const tk of tokens) {
    if (cur == null) return undefined;
    if (tk[0] === '[') {
      const inner = tk.slice(1, -1).trim();
      if (/^\d+$/.test(inner)) cur = cur[+inner];
      else {
        const i = inner.indexOf('=');
        const k = inner.slice(0, i).trim(), v = inner.slice(i + 1).trim().replace(/^["']|["']$/g, '');
        const arr = Array.isArray(cur) ? cur : Object.values(cur);
        cur = arr.find(o => o && String(o[k]) === v);
      }
    } else cur = cur[tk];
  }
  return cur;
}

const parseHeaders = text => {
  const h = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) h[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return h;
};

module.exports = { getPath, parseHeaders };
