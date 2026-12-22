/**
 * dullegil 서비스 워커.
 * - 앱 화면 파일(HTML · JS · CSS · 아이콘)을 캐시해 오프라인 현장에서도 즉시 열린다.
 * - 지도 자료(geo-v1)와 둘레길 트랙 자료(trail-v1)는 각 스토어(Cache Storage)가 SHA-16 무결성 검증과 함께 관리한다.
 * - 새 index.html을 저장하면 가장 최신 빌드 표시(YYYYMMDDvN) 2개만 남기고 옛 번들을 정리한다.
 */
const CACHE = 'dullegil-v1';
const FONT_CSS = 'https://fonts.googleapis.com';
const FONT_FILES = 'https://fonts.gstatic.com';
const TAG = /\/assets\/.+-(\d{8})v(\d+)-[^/]+$/;

async function sweepBuilds() {
  const cc = await caches.open(CACHE);
  const keys = await cc.keys();
  const tagOf = (k) => {
    const m = TAG.exec(new URL(k.url).pathname);
    return m ? Number(m[1]) * 1000 + Number(m[2]) : null;
  };
  const tags = [...new Set(keys.map(tagOf).filter((t) => t !== null))].sort((a, b) => b - a);
  const keep = new Set(tags.slice(0, 2));
  await Promise.all(keys.filter((k) => tagOf(k) !== null && !keep.has(tagOf(k))).map((k) => cc.delete(k)));
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('dullegil-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  const own = u.origin === location.origin;
  if (!own && u.origin !== FONT_CSS && u.origin !== FONT_FILES) return;

  const keep = (p) => e.waitUntil(p.catch(() => {}));
  const store = (res) => {
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone();
      const html = own && (req.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('/index.html'));
      keep(caches.open(CACHE).then((cc) => cc.put(req, copy)).then(() => (html ? sweepBuilds() : undefined)));
    }
    return res;
  };

  if (u.origin === FONT_FILES) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(store)));
    return;
  }
  e.respondWith(
    fetch(req)
      .then(store)
      .catch(() =>
        caches
          .match(req, { ignoreVary: true })
          .then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html', { ignoreVary: true }) : undefined))
          .then((r) => r || (req.mode === 'navigate' ? caches.match('./', { ignoreVary: true }) : undefined))
          .then((r) => r || Response.error()),
      ),
  );
});
