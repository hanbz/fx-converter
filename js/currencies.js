// 常用幣別（顯示順序）與中文名稱

export const COMMON = [
  'TWD', 'JPY', 'USD', 'EUR', 'KRW', 'CNY', 'HKD', 'GBP', 'AUD', 'SGD',
  'THB', 'VND', 'MYR', 'PHP', 'IDR', 'CAD', 'NZD', 'CHF', 'MOP',
];

// 常用幣別的慣用中文名，其餘由 Intl.DisplayNames 補上
const NAMES = {
  TWD: '新台幣', JPY: '日圓', USD: '美元', EUR: '歐元', KRW: '韓元',
  CNY: '人民幣', HKD: '港幣', GBP: '英鎊', AUD: '澳幣', SGD: '新加坡幣',
  THB: '泰銖', VND: '越南盾', MYR: '馬來西亞令吉', PHP: '菲律賓披索',
  IDR: '印尼盾', CAD: '加拿大幣', NZD: '紐西蘭幣', CHF: '瑞士法郎', MOP: '澳門幣',
};

let dn = null;
try { dn = new Intl.DisplayNames(['zh-Hant-TW', 'zh-Hant'], { type: 'currency' }); } catch { /* 舊瀏覽器 */ }

export function nameOf(code) {
  if (NAMES[code]) return NAMES[code];
  try {
    const n = dn?.of(code);
    if (n && n !== code) return n;
  } catch { /* 無效代碼 */ }
  return code;
}

/** 小數位數：依 ISO 4217（JPY、KRW 為 0）；結果快取，避免每次按鍵都建立格式器 */
const digits = new Map();
export function digitsOf(code) {
  if (!digits.has(code)) {
    let d = 2;
    try {
      d = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
    } catch { /* 無效代碼用 2 位 */ }
    digits.set(code, d);
  }
  return digits.get(code);
}

/** 幣別清單：常用在前，其餘依代碼排序；只保留瀏覽器認得的法定貨幣 */
export function allCodes(rates) {
  const known = typeof Intl.supportedValuesOf === 'function' ? new Set(Intl.supportedValuesOf('currency')) : null;
  const rest = Object.keys(rates ?? {})
    .filter((c) => /^[A-Z]{3}$/.test(c) && !COMMON.includes(c) && (!known || known.has(c)))
    .sort();
  return [...COMMON, ...rest];
}

export function matches(code, q) {
  if (!q) return true;
  const s = q.trim().toLowerCase();
  return code.toLowerCase().includes(s) || nameOf(code).toLowerCase().includes(s);
}
