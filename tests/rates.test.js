import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRefreshOnOpen, fetchRates, rateOf, convert, createRateStore, DAY_MS, SOURCES } from '../js/rates.js';

const H = 60 * 60 * 1000;
const cache = { base: 'USD', rates: { USD: 1, TWD: 32, JPY: 155 }, fetchedAt: 0 };

test('開啟時：無快取或滿一天才更新', () => {
  assert.equal(shouldRefreshOnOpen(null, 0), true);
  assert.equal(shouldRefreshOnOpen(cache, 23 * H), false);
  assert.equal(shouldRefreshOnOpen(cache, 25 * H), true);
  assert.equal(shouldRefreshOnOpen(cache, DAY_MS), true);
});

test('交叉匯率', () => {
  assert.equal(rateOf(cache, 'TWD', 'JPY'), 155 / 32);
  assert.equal(convert(cache, 3200, 'TWD', 'USD'), 100);
  assert.equal(rateOf(cache, 'TWD', 'XXX'), null);
});

const json = (body, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body });

test('主來源成功', async () => {
  const c = await fetchRates(async () => json({ result: 'success', time_last_update_unix: 100, rates: { USD: 1, TWD: 32 } }), () => 5);
  assert.equal(c.source, SOURCES[0].name);
  assert.equal(c.rates.TWD, 32);
  assert.equal(c.fetchedAt, 5);
  assert.equal(c.updatedAt, 100000);
});

test('主來源失敗時改用備援', async () => {
  const calls = [];
  const c = await fetchRates(async (url) => {
    calls.push(url);
    if (url === SOURCES[0].url) return json({}, false);
    return json({ date: '2026-12-10', usd: { twd: 32, jpy: 155, btc: 0.00001, '1inch': 20 } });
  });
  assert.equal(calls.length, 2);
  assert.equal(c.source, SOURCES[1].name);
  assert.deepEqual(Object.keys(c.rates).sort(), ['BTC', 'JPY', 'TWD', 'USD']);
});

test('全部失敗會丟出錯誤', async () => {
  await assert.rejects(fetchRates(async () => { throw new Error('offline'); }));
});

test('同時多次 refresh 只送一個請求，並寫入快取', async () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let n = 0;
  const store = createRateStore({
    storage,
    fetchImpl: async () => { n++; return json({ result: 'success', time_last_update_unix: 1, rates: { USD: 1, TWD: 32 } }); },
  });
  await Promise.all([store.refresh(), store.refresh(), store.refresh()]);
  assert.equal(n, 1);
  assert.equal(JSON.parse(mem.get('fx:rates')).rates.TWD, 32);
  await store.refresh();
  assert.equal(n, 2);
});
