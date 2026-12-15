/* 게이트 제로 — PWA 설치/오프라인 지원
   Capacitor 앱(WebView) 안에서는 서비스워커를 쓰지 않습니다.
   앱은 파일을 직접 들고 있어 오프라인에서도 열리고, 캐시가 남으면 업데이트가 꼬이기 때문입니다. */
(function () {
  'use strict';

  var Cap = window.Capacitor;
  var isNative = !!(Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform());
  if (isNative) return;

  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function (err) {
      console.warn('[PWA] 서비스워커 등록 실패', err);
    });
  });

  // 홈 화면에 추가 배너를 직접 띄우고 싶을 때 사용할 수 있도록 보관
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__deferredInstallPrompt = e;
  });
})();
