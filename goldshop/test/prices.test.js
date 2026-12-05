const test = require('node:test');
const assert = require('node:assert/strict');
const { getPath, parseHeaders } = require('../src/prices.js');

test('reads nested values, indexes and filtered array items', () => {
  const d = { data: { gold: [{ symbol: 'IR_GOLD_18K', price: '11,041,000' }, { symbol: 'IR_GOLD_24K', price: 14700000 }] }, list: [5, 6] };
  assert.equal(getPath(d, 'data.gold[symbol=IR_GOLD_18K].price'), '11,041,000');
  assert.equal(getPath(d, 'data.gold[1].price'), 14700000);
  assert.equal(getPath(d, 'list[0]'), 5);
  assert.equal(getPath([{ k: 'a', v: 1 }], '[k=a].v'), 1);
  assert.equal(getPath(d, 'data.nothing.price'), undefined);
  assert.equal(getPath(42, ''), 42);
});

test('parses header lines', () => {
  assert.deepEqual(parseHeaders('Authorization: Bearer x:y\n\nX-Key:  abc '), { Authorization: 'Bearer x:y', 'X-Key': 'abc' });
});
