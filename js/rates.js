// 匯率：抓取、快取、過期判斷。只存一份以 USD 為基準的資料，任意兩幣交叉換算。

export const CACHE_KEY = 'fx:rates';
export const DAY_MS = 24 * 60 * 60 * 1000;

export const SOURCES = [
  {
    name: 'ExchangeRate-API',
    url: 'https://open.er-api.com/v6/latest/USD',
    parse(j) {
      if (j.result !== 'success' || !j.rates) throw new Error('bad payload');
      return { rates: j.rates, updatedAt: j.time_last_update_unix * 1000 };
    },
  },
  {
    name: 'fawazahmed0/currency-api',
    url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
    parse(j) {
      if (!j.usd) throw new Error('bad payload');
      const rates = {};
      for (const [k, v] of Object.entries(j.usd)) {
        if (/^[a-z]{3}$/.test(k) && v > 0) rates[k.toUpperCase()] = v;
      }
      return { rates, updatedAt: Date.parse(j.date + 'T00:00:00Z') };
    },
  },
];

/** 開啟 App 時是否需要更新：沒有快取，或距上次抓取已滿一天 */
export function shouldRefreshOnOpen(cache, now = Date.now()) {
  if (!cache || !cache.rates || typeof cache.fetchedAt !== 'number') return true;
  return now - cache.fetchedAt >= DAY_MS;
}

/** 依序嘗試各來源，回傳可存入快取的物件 */
export async function fetchRates(fetchImpl = fetch, now = () => Date.now()) {
  let lastErr;
  for (const s of SOURCES) {
    try {
      const res = await fetchImpl(s.url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const { rates, updatedAt } = s.parse(await res.json());
      if (!rates.TWD && !rates.USD) throw new Error('missing rates');
      rates.USD = 1;
      return { base: 'USD', rates, updatedAt, fetchedAt: now(), source: s.name };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('no source');
}

/** from → to 的匯率；缺資料回傳 null */
export function rateOf(cache, from, to) {
  const r = cache?.rates;
  if (!r || !r[from] || !r[to]) return null;
  return r[to] / r[from];
}

export function convert(cache, amount, from, to) {
  const k = rateOf(cache, from, to);
  return k == null || amount == null ? null : amount * k;
}

export function loadCache(storage = globalThis.localStorage) {
  try {
    const c = JSON.parse(storage.getItem(CACHE_KEY));
    return c && c.rates ? c : null;
  } catch {
    return null;
  }
}

export function saveCache(cache, storage = globalThis.localStorage) {
  try { storage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* 無痕模式等 */ }
}

/**
 * 建立抓取器：同時間多次呼叫只會送出一個請求（in-flight 去重）。
 */
export function createRateStore({ fetchImpl = fetch, storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  let cache = loadCache(storage);
  let inflight = null;
  return {
    get cache() { return cache; },
    refresh() {
      if (inflight) return inflight;
      inflight = fetchRates(fetchImpl, now)
        .then((c) => { cache = c; saveCache(c, storage); return c; })
        .finally(() => { inflight = null; });
      return inflight;
    },
    get busy() { return !!inflight; },
  };
}
