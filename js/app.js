import { press, evaluate, hasOperator, prettyExpr, isOp } from './calc.js';
import { createRateStore, shouldRefreshOnOpen, rateOf, convert } from './rates.js';
import { COMMON, nameOf, digitsOf, allCodes, matches } from './currencies.js';

{
  const STATE_KEY = 'fx:state';
  const $ = (id) => document.getElementById(id);
  const el = {
    fromCode: $('fromCode'), fromName: $('fromName'), toCode: $('toCode'), toName: $('toName'),
    fromBtn: $('fromBtn'), toBtn: $('toBtn'), expr: $('expr'), fromAmount: $('fromAmount'),
    toAmount: $('toAmount'), rate: $('rate'), status: $('status'), pad: $('pad'), swap: $('swap'),
    sheet: $('sheet'), sheetTitle: $('sheetTitle'), sheetClose: $('sheetClose'), search: $('search'),
    list: $('list'), install: $('install'),
  };

  // ---- 狀態 ----
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(STATE_KEY)) ?? {}; } catch { return {}; }
  })();
  const state = {
    from: saved.from ?? 'TWD',
    to: saved.to ?? 'JPY',
    expr: saved.expr ?? '1000',
    recent: Array.isArray(saved.recent) ? saved.recent : ['TWD', 'JPY'],
    justEvaluated: false,
    error: null,       // 抓取失敗訊息
    picking: null,     // 'from' | 'to'
  };
  const persist = () => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ from: state.from, to: state.to, expr: state.expr, recent: state.recent }));
    } catch { /* 無法儲存時照常運作 */ }
  };

  const store = createRateStore();

  // ---- 格式化 ----
  const fmt = (v, opts) => new Intl.NumberFormat('zh-TW', opts).format(v);
  const fmtMoney = (v, code) => {
    const d = digitsOf(code);
    if (v !== 0 && Math.abs(v) < 1) return fmt(v, { maximumSignificantDigits: 4 });
    return fmt(v, { minimumFractionDigits: 0, maximumFractionDigits: d });
  };
  const fmtRate = (k) => (k >= 1 ? fmt(k, { maximumFractionDigits: 4 }) : fmt(k, { maximumSignificantDigits: 5 }));
  const fmtTime = (t) => new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(t);
  const minus = (s) => s.replace(/^-/, '−');

  // 依字數縮放大字，避免長數字被截掉
  const fit = (node, text) => {
    const w = node.clientWidth || 320;
    const max = innerHeight < 700 ? 48 : 64;
    const size = Math.max(26, Math.min(max, w / (Math.max(text.length, 4) * 0.5)));
    node.style.setProperty('--size', size.toFixed(1) + 'px');
  };

  // ---- 畫面 ----
  function render() {
    const { from, to, expr } = state;
    el.fromCode.textContent = from;
    el.fromName.textContent = nameOf(from);
    el.toCode.textContent = to;
    el.toName.textContent = nameOf(to);
    el.fromBtn.setAttribute('aria-label', `換算前幣別：${nameOf(from)} ${from}，點選更換`);
    el.toBtn.setAttribute('aria-label', `換算後幣別：${nameOf(to)} ${to}，點選更換`);

    const r = evaluate(expr);
    const amount = expr === '' ? 0 : r.value;

    // 算式列：有運算子才顯示
    el.expr.replaceChildren();
    if (hasOperator(expr)) {
      const s = document.createElement('span');
      s.textContent = prettyExpr(expr);
      el.expr.append(s);
    }

    // 輸入金額
    let fromText;
    if (r.error) fromText = r.error;
    else if (expr === '') fromText = '0';
    else if (!hasOperator(expr)) fromText = prettyExpr(expr);
    else fromText = amount == null ? '0' : minus(fmt(amount, { maximumFractionDigits: 8 }));
    el.fromAmount.textContent = fromText;
    el.fromAmount.classList.toggle('typing', !r.error && !state.justEvaluated);
    fit(el.fromAmount, fromText);

    // 換算結果
    const cache = store.cache;
    const out = r.error ? null : convert(cache, amount ?? 0, from, to);
    const toText = out == null ? '—' : minus(fmtMoney(out, to));
    el.toAmount.textContent = toText;
    fit(el.toAmount, toText);

    // 匯率列
    const k = rateOf(cache, from, to);
    el.rate.replaceChildren();
    if (k != null) {
      el.rate.textContent = `1 ${from} = ${fmtRate(k)} ${to}`;
    } else if (store.busy) {
      el.rate.textContent = '正在取得匯率…';
    } else {
      el.rate.append('尚未取得匯率　');
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'retry';
      b.textContent = '重試';
      b.addEventListener('click', refresh);
      el.rate.append(b);
    }

    // 狀態列
    el.status.classList.toggle('warn', !!state.error);
    if (store.busy) el.status.textContent = '正在更新匯率…';
    else if (state.error && cache) el.status.textContent = `連不上網路，暫用 ${fmtTime(cache.updatedAt || cache.fetchedAt)} 的匯率`;
    else if (state.error) el.status.textContent = '無法取得匯率，請確認網路後重試';
    else if (cache) el.status.textContent = `匯率更新於 ${fmtTime(cache.updatedAt || cache.fetchedAt)}`;
    else el.status.textContent = '';
  }

  // ---- 匯率抓取（只在：開啟且超過一天、選擇幣別、手動重試） ----
  async function refresh() {
    const p = store.refresh();
    render();
    try {
      await p;
      state.error = null;
    } catch (err) {
      state.error = String(err?.message ?? err);
    }
    render();
  }

  const refreshIfStale = () => {
    if (shouldRefreshOnOpen(store.cache)) refresh();
  };

  // ---- 計算機 ----
  function key(k) {
    if (k === '=') {
      const r = evaluate(state.expr);
      if (r.value != null && hasOperator(state.expr)) {
        state.expr = minus(String(r.value));
        state.justEvaluated = true;
      }
    } else {
      const fresh = state.justEvaluated && (/^\d+$/.test(k) || k === '.');
      let e = fresh ? '' : state.expr;
      for (const c of k === '00' ? ['0', '0'] : [k]) e = press(e, c);
      state.expr = e;
      state.justEvaluated = false;
    }
    persist();
    render();
  }

  el.pad.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    navigator.vibrate?.(8);
    key(b.dataset.k);
  });

  // 實體鍵盤（桌機瀏覽器）
  const KEYMAP = { '+': '+', '-': '−', '*': '×', 'x': '×', '/': '÷', 'Enter': '=', '=': '=', 'Backspace': '⌫', 'Delete': 'AC', 'Escape': 'AC', '.': '.', ',': '.' };
  document.addEventListener('keydown', (e) => {
    if (el.sheet.open || e.ctrlKey || e.metaKey || e.altKey) return;
    // 焦點在按鈕上時，Enter / 空白鍵交給按鈕本身（例如 Tab 到「7」按 Enter 應輸入 7）
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('button')) return;
    const k = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key];
    if (!k) return;
    e.preventDefault();
    key(k);
  });

  // ---- 對調（不抓匯率） ----
  el.swap.addEventListener('click', () => {
    [state.from, state.to] = [state.to, state.from];
    el.swap.classList.toggle('spin');
    persist();
    render();
  });

  // ---- 幣別選單 ----
  function renderList() {
    const q = el.search.value;
    const current = state[state.picking];
    const codes = allCodes(store.cache?.rates ?? Object.fromEntries(COMMON.map((c) => [c, 1])));
    const item = (code) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.code = code;
      const c = document.createElement('span'); c.className = 'c'; c.textContent = code;
      const n = document.createElement('span'); n.className = 'n'; n.textContent = nameOf(code);
      b.append(c, n);
      if (code === current) {
        const s = document.createElement('span'); s.className = 'sel'; s.textContent = '目前';
        b.append(s);
        b.setAttribute('aria-current', 'true');
      }
      li.append(b);
      return li;
    };
    const label = (t) => {
      const li = document.createElement('li'); li.className = 'label'; li.textContent = t; return li;
    };

    const nodes = [];
    if (q.trim()) {
      const hits = codes.filter((c) => matches(c, q));
      if (hits.length) nodes.push(...hits.map(item));
      else {
        const li = document.createElement('li'); li.className = 'empty';
        li.textContent = `找不到「${q.trim()}」，試試輸入幣別代碼，例如 EUR`;
        nodes.push(li);
      }
    } else {
      const recent = state.recent.filter((c) => codes.includes(c)).slice(0, 5);
      if (recent.length) nodes.push(label('最近使用'), ...recent.map(item));
      nodes.push(label('所有幣別'), ...codes.map(item));
    }
    el.list.replaceChildren(...nodes);
  }

  function openSheet(which) {
    state.picking = which;
    el.sheetTitle.textContent = which === 'from' ? '換算前幣別' : '換算後幣別';
    el.search.value = '';
    renderList();
    el.sheet.showModal();
    el.list.scrollTop = 0;
    history.pushState({ sheet: true }, '');
  }

  function closeSheet() {
    if (el.sheet.open) el.sheet.close();
  }

  // 關閉時同步回退歷史，讓 Android 返回鍵行為一致
  el.sheet.addEventListener('close', () => {
    state.picking = null;
    if (history.state?.sheet) history.back();
  });
  window.addEventListener('popstate', () => closeSheet());

  function choose(code) {
    const side = state.picking;
    const other = side === 'from' ? 'to' : 'from';
    if (state[other] === code) state[other] = state[side]; // 選到另一邊的幣別就對調
    state[side] = code;
    state.recent = [code, ...state.recent.filter((c) => c !== code)].slice(0, 8);
    persist();
    closeSheet();
    render();
    refresh(); // 每次選幣別才抓一次匯率
  }

  el.fromBtn.addEventListener('click', () => openSheet('from'));
  el.toBtn.addEventListener('click', () => openSheet('to'));
  el.sheetClose.addEventListener('click', closeSheet);
  el.sheet.addEventListener('click', (e) => { if (e.target === el.sheet) closeSheet(); });
  el.search.addEventListener('input', renderList);
  el.list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-code]');
    if (b) choose(b.dataset.code);
  });
  el.search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const first = el.list.querySelector('button[data-code]');
    if (first) choose(first.dataset.code);
  });

  // ---- 安裝 ----
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvt = e;
    el.install.hidden = false;
  });
  el.install.addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice.catch(() => null);
    installEvt = null;
    el.install.hidden = true;
  });
  window.addEventListener('appinstalled', () => { el.install.hidden = true; });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // ---- 啟動 ----
  const ro = new ResizeObserver(() => render());
  ro.observe(el.fromAmount);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshIfStale(); // 從背景回到 App 也算開啟
  });
  render();
  refreshIfStale();
}
