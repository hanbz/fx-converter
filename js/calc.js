// 四則運算：自訂鍵盤輸入 + 不使用 eval 的解析器（shunting-yard）

export const OPS = ['+', '−', '×', '÷'];
const PREC = { '+': 1, '−': 1, '×': 2, '÷': 2 };
const MAX_DIGITS = 15;

export const isOp = (c) => OPS.includes(c);

/** 依按鍵更新算式字串，回傳新字串 */
export function press(expr, key) {
  const last = expr.at(-1) ?? '';
  const num = currentNumber(expr);

  if (key === 'AC') return '';
  if (key === '⌫') return expr.slice(0, -1);

  if (isOp(key)) {
    if (expr === '') return key === '−' ? '−' : '';     // 允許開頭負號
    if (expr === '−') return key === '−' ? '−' : '';
    if (isOp(last)) return expr.slice(0, -1) + key;      // 連按運算子：取代
    if (last === '.') return expr.slice(0, -1) + key;
    return expr + key;
  }

  if (key === '.') {
    if (num.includes('.')) return expr;
    if (num === '' || num === '−') return expr + '0.';
    return expr + '.';
  }

  if (/^\d$/.test(key)) {
    if (num.replace(/[^\d]/g, '').length >= MAX_DIGITS) return expr;
    if (num === '0') return expr.slice(0, -1) + key;     // 去掉前導 0
    if (num === '−0') return expr.slice(0, -1) + key;
    return expr + key;
  }
  return expr;
}

/** 算式最後一段數字（可能含開頭負號） */
export function currentNumber(expr) {
  const m = expr.match(/(?:^−)?[\d.]*$/);
  return m ? m[0] : '';
}

export function tokenize(expr) {
  const out = [];
  let i = 0;
  while (i < expr.length) {
    const c = expr[i];
    const neg = c === '−' && (out.length === 0 || isOp(out.at(-1)));
    if (/[\d.]/.test(c) || neg) {
      let j = i + 1;
      while (j < expr.length && /[\d.]/.test(expr[j])) j++;
      const s = expr.slice(neg ? i + 1 : i, j);
      if (s === '' || s === '.') throw new Error('incomplete');
      out.push((neg ? -1 : 1) * parseFloat(s));
      i = j;
    } else if (isOp(c)) {
      out.push(c);
      i++;
    } else {
      throw new Error('bad char');
    }
  }
  return out;
}

/**
 * 計算算式。尾端若是運算子或小數點會先去掉，方便即時預覽。
 * 回傳 { value } 或 { error }；空字串回傳 { value: null }。
 */
export function evaluate(expr) {
  let e = expr;
  while (e && (isOp(e.at(-1)) || e.at(-1) === '.')) e = e.slice(0, -1);
  if (e === '') return { value: null };

  let tokens;
  try { tokens = tokenize(e); } catch { return { value: null }; }

  const nums = [];
  const ops = [];
  const apply = () => {
    const b = nums.pop(), a = nums.pop(), op = ops.pop();
    if (op === '÷' && b === 0) throw new Error('div0');
    nums.push(op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b);
  };

  try {
    for (const t of tokens) {
      if (typeof t === 'number') nums.push(t);
      else {
        while (ops.length && PREC[ops.at(-1)] >= PREC[t]) apply();
        ops.push(t);
      }
    }
    while (ops.length) apply();
  } catch (err) {
    if (err.message === 'div0') return { error: '無法除以 0' };
    return { value: null };
  }

  const v = nums[0];
  if (!Number.isFinite(v)) return { error: '數字超出範圍' };
  return { value: tidy(v) };
}

/** 修掉浮點誤差，例如 0.1+0.2 */
export function tidy(v) {
  return v === 0 ? 0 : Number(v.toPrecision(12));
}

export const hasOperator = (expr) => /[+×÷]|.−/.test(expr);

/** 把算式加上千分位，讓長數字好讀 */
export function prettyExpr(expr) {
  return expr.replace(/\d+(\.\d*)?/g, (m) => {
    const [i, d] = m.split('.');
    const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return d === undefined ? g : `${g}.${d}`;
  });
}
