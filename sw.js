// 本站檔案網路優先、離線用快取；匯率 API 不經 Service Worker 快取（由 App 自行以 localStorage 管理）
const VERSION = 'fx-v5';
const SHELL = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/calc.js', 'js/rates.js', 'js/currencies.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
];
const FONT_CACHE = 'fx-fonts';

self.addEventListener('install', (e) => {
  // cache: 'reload' 略過瀏覽器 HTTP 快取（GitHub Pages 會快取 10 分鐘），確保存進的是最新檔
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  // Google Fonts：先用快取，背景更新
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(async (c) => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // 其他網域（匯率 API）直接走網路
  if (url.origin !== self.location.origin) return;

  // 本站檔案：網路優先（向伺服器驗證是否有新版，未變更時回 304 很快），成功就更新快取；
  // 離線或網路超過 3 秒沒回應才用快取，導覽請求沒有快取時回傳首頁
  const fresh = fetch(url.href, { cache: 'no-cache' }).then(async (r) => {
    if (r.ok) await (await caches.open(VERSION)).put(e.request, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    try {
      return await Promise.race([fresh, new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000))]);
    } catch {
      const hit = (await caches.match(e.request, { ignoreSearch: true }))
        ?? (e.request.mode === 'navigate' ? await caches.match('index.html') : undefined);
      return hit ?? fresh;
    }
  })());
});
