/* 게이트 제로 — PWA 설치/오프라인 지원
   Capacitor 앱(WebView) 안에서는 서비스워커를 쓰지 않습니다.
   앱은 파일을 직접 들고 있어 오프라인에서도 열리고, 캐시가 남으면 업데이트가 꼬이기 때문입니다.
   v3.2.0 — 새 서비스워커가 페이지를 넘겨받으면(controllerchange) 한 번만 자동 새로고침해
   “구버전 코드가 계속 돌며 멈추는” 상황을 없앤다. */
(function () {
  'use strict';

  var Cap = window.Capacitor;
  var isNative = !!(Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform());
  if (isNative) return;

  if (!('serviceWorker' in navigator)) return;

  var RELOAD_KEY = 'gz_sw_reload';
  var hadController = !!navigator.serviceWorker.controller;
  var wasReloaded = false;
  try {
    wasReloaded = sessionStorage.getItem(RELOAD_KEY) === '1';
    if (wasReloaded) sessionStorage.removeItem(RELOAD_KEY);   // 이번 로드가 자동 새로고침의 결과라면 표시를 지운다
  } catch (e) {}

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    /* 첫 설치(clients.claim)일 때는 새로고침하지 않는다. 업데이트로 컨트롤러가 바뀐 경우에만 1회 */
    if (!hadController || wasReloaded) return;
    try {
      if (sessionStorage.getItem(RELOAD_KEY) === '1') return;
      sessionStorage.setItem(RELOAD_KEY, '1');
    } catch (e) {}
    try { window.location.reload(); } catch (e2) {}
  });

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).then(function (reg) {
      try { reg.update(); } catch (e) {}
    }).catch(function (err) {
      console.warn('[PWA] 서비스워커 등록 실패', err);
    });

    /* 앱이 다시 보일 때마다 서비스워커 업데이트를 확인한다 (다음 실행부터 최신 코드) */
    try {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg && reg.update) reg.update();
        }).catch(function () {});
      });
    } catch (e3) {}
  });

  // 홈 화면에 추가 배너를 직접 띄우고 싶을 때 사용할 수 있도록 보관
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__deferredInstallPrompt = e;
  });
})();
