/* 게이트 제로 — 오프라인 캐시 (PWA 전용)
   내용을 바꿀 때는 CACHE 이름의 버전을 올리세요. 그러지 않으면 예전 페이지가 계속 보입니다.
   v3.1.3 — network-first(cache: 'no-store') 로 전환: 온라인일 때는 항상 새 페이지를 받고,
   오프라인일 때만 캐시로 폴백한다. 구버전 index.html 이 캐시에 남아 “게임이 멈춘 옛 코드”가
   계속 도는 일을 막는다. */
const CACHE = 'gate-zero-v3.1.3-pace';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './pwa.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  /* 모든 같은-출처 요청: 네트워크 우선(HTTP 캐시도 무시) → 성공하면 캐시 갱신, 실패(오프라인) 시 캐시 폴백 */
  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })
        .then((hit) => hit || caches.match('./index.html')))
  );
});
