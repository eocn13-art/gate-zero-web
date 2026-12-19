/* ══════════════════════════════════════════════════════════════════
   게이트 제로 — 네이티브 브리지 (Capacitor 앱 전용)

   하는 일
   · 보상형 광고(AdMob)를 띄우고, 시청을 끝냈을 때만 보상을 준다.
   · 인앱결제(Google Play Billing)를 호출하고, 결제가 승인됐을 때만 보상을 준다.

   게임 페이지(index.html)는 이 파일이 만든 window.DungeonBreakerNative 를 본다.
   이 객체가 없으면(미니앱·PWA·일반 브라우저) 게임이 자체 시뮬레이션으로 동작한다.

   ※ 설정은 아래 두 값만 바꾸면 된다.
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) {
    return; // 웹/미니앱에서는 아무 것도 하지 않는다
  }

  /* ── ① 광고 설정 ─────────────────────────────────────────────── */
  // 구글 AdMob 계정 > 앱 '게이트 제로' 에서 발급받은 실제 ID
  //  · 앱 ID       : ca-app-pub-2054433056588649~8206260559  → AndroidManifest.xml 의 APPLICATION_ID
  //  · 보상형 단위 : ca-app-pub-2054433056588649/8103841285  → 아래 AD_UNIT_REWARDED
  var ADMOB_APP_ID = 'ca-app-pub-2054433056588649~8206260559';
  var AD_UNIT_REWARDED = 'ca-app-pub-2054433056588649/8103841285';

  // 실제 출시 전에는 false 로 바꾸세요. true 면 항상 '구글 테스트 광고'만 나오고
  // 내 광고 단위의 수익·노출이 잡히지 않습니다. (개발 중 자기 계정 정지 방지)
  var AD_TESTING = true;

  /* ── ② 인앱 상품 목록 (Play Console에 등록한 ID와 같아야 함) ────── */
  //  비소모성: 한 번 구매하면 영구 적용 / 소모성: 여러 번 구매 가능
  //  v2.3 — 부담 없는 소과금(₩1,100 ~ ₩2,200) 2종 추가
  var PRODUCT_IDS = ['starter_pack', 'ad_free_pass', 'hunter_pass', 'gem_100', 'gem_300', 'gem_800',
                     'first_pack_1100', 'weekly_pass_2200'];
  var NON_CONSUMABLE = { starter_pack: true, ad_free_pass: true, hunter_pass: true, first_pack_1100: true };

  var platform = (function () {
    try { return Cap.getPlatform() === 'ios' ? 'ios' : 'android'; } catch (e) { return 'android'; }
  })();

  /* ══════════════════ 보상형 광고 ══════════════════ */
  var AdMob = (Cap.Plugins && Cap.Plugins.AdMob) || null;
  var adReady = false;
  var adInit = false;       // AdMob SDK 초기화 완료 여부
  var adInitTries = 0;
  var adPending = null;   // { ok, fail }

  // SDK 초기화 — 광고 요청 전에 한 번 필요하다. (실패해도 게임은 계속 동작)
  function initAds() {
    if (!AdMob) return Promise.resolve(false);
    if (adInit) return Promise.resolve(true);
    return AdMob.initialize({ initializeForTesting: AD_TESTING })
      .then(function () {
        adInit = true;
        console.info('[Ad] SDK 초기화 완료');
        prepareAd();
        return true;
      })
      .catch(function (err) {
        adInitTries += 1;
        console.warn('[Ad] SDK 초기화 실패(' + adInitTries + '회)', err);
        // 네이티브 뷰가 준비되기 전에는 실패할 수 있다 → 잠시 후 몇 번만 다시 시도
        if (adInitTries < 5) setTimeout(initAds, 2000);
        return false;
      });
  }

  function prepareAd() {
    if (!AdMob) return Promise.resolve(false);
    return AdMob.prepareRewardVideoAd({ adId: AD_UNIT_REWARDED, isTesting: AD_TESTING })
      .then(function () { adReady = true; return true; })
      .catch(function (err) {
        adReady = false;
        console.warn('[Ad] 준비 실패', err);
        return false;
      });
  }

  function settle(kind, arg) {
    var p = adPending;
    adPending = null;
    if (p && typeof p[kind] === 'function') {
      try { p[kind](arg); } catch (e) { console.error('[Ad] 콜백 오류', e); }
    }
  }

  function showRewardedAd(onReward, onFail) {
    if (!AdMob) {
      console.warn('[Ad] AdMob 플러그인이 없습니다. npx cap sync 를 확인하세요.');
      if (onFail) onFail(new Error('AdMob plugin missing'));
      return;
    }
    if (adPending) return; // 이미 광고가 떠 있음
    adPending = { ok: onReward, fail: onFail };

    (function run() {
      var ready = adInit ? Promise.resolve(true) : initAds();
      ready.then(function (ok) {
        if (!ok) { settle('fail', new Error('광고 초기화 실패')); return; }
        return (adReady ? Promise.resolve(true) : prepareAd()).then(function (loaded) {
          if (!loaded) { settle('fail', new Error('광고를 불러오지 못했습니다')); return; }
          return AdMob.showRewardVideoAd().catch(function (err) {
            adReady = false;
            settle('fail', err);
          });
        });
      });
    })();
  }

  if (AdMob) {
    // 보상 지급은 이 이벤트에서만 일어난다 (Dismissed 로 지급하지 말 것)
    AdMob.addListener('rewarded', function () {
      settle('ok');
      adReady = false;
      setTimeout(prepareAd, 800);   // 다음 광고 미리 준비
    });
    AdMob.addListener('rewardedFailedToShow', function (err) {
      adReady = false;
      settle('fail', err);
    });
    AdMob.addListener('failedToLoad', function (err) { console.warn('[Ad] 로드 실패', err); });
    initAds();
  }

  /* ══════════════════ 인앱결제 ══════════════════ */
  var iap = { store: null, mod: null, ready: false, pending: null, error: null };

  function initIAP() {
    // www/vendor/cdv-purchase.js 는 tools/setup-iap-vendor.py 가 만들어 주는 파일입니다.
    import('./vendor/cdv-purchase.js')
      .then(function (mod) {
        var store = mod.store;
        var Platform = mod.Platform;
        var ProductType = mod.ProductType;
        var storePlatform = platform === 'ios' ? Platform.APPLE_APPSTORE : Platform.GOOGLE_PLAY;

        iap.mod = mod;
        iap.store = store;
        iap.storePlatform = storePlatform;

        store.register(PRODUCT_IDS.map(function (id) {
          return {
            id: id,
            // 패스·스타터팩은 한 번만 사는 상품, 다이아는 반복 구매(소모성)
            type: NON_CONSUMABLE[id] ? ProductType.NON_CONSUMABLE : ProductType.CONSUMABLE,
            platform: storePlatform
          };
        }));

        store.when().approved(function (tx) {
          var id = tx && tx.products && tx.products[0] && tx.products[0].id;
          // 앱을 다시 켤 때 이미 지급한 거래가 다시 올라온다 → isAcknowledged 로 걸러낸다
          if (!tx.isAcknowledged && iap.pending && iap.pending.id === id) {
            var ok = iap.pending.ok;
            iap.pending = null;
            try { ok(); } catch (e) { console.error('[IAP] 지급 오류', e); }
          }
          return tx.finish();
        });

        return store.initialize([storePlatform]).then(function () {
          iap.ready = true;
          console.info('[IAP] 준비 완료 · 상품 ' + PRODUCT_IDS.join(', '));
        });
      })
      .catch(function (err) {
        iap.error = err;
        console.warn('[IAP] 초기화 실패(인앱결제 없이 동작):', err && err.message ? err.message : err);
      });
  }

  function purchase(productId, onSuccess, onFail) {
    if (!iap.ready) {
      var msg = iap.error ? '인앱결제 초기화 실패' : '인앱결제 준비 중입니다. 잠시 후 다시 시도해 주세요.';
      console.warn('[IAP] ' + msg);
      if (onFail) onFail(new Error(msg));
      return;
    }
    if (iap.pending) return;

    (function run() {
      iap.store.get(productId, iap.storePlatform)
        .then(function (product) {
          if (!product) {
            if (onFail) onFail(new Error('상품을 찾을 수 없습니다: ' + productId));
            return;
          }
          iap.pending = { id: productId, ok: onSuccess };
          return iap.store.order(product).then(function (err) {
            if (err) {   // 사용자가 취소했거나 결제 실패
              iap.pending = null;
              if (onFail) onFail(err);
            }
          });
        })
        .catch(function (err) {
          iap.pending = null;
          if (onFail) onFail(err);
        });
    })();
  }

  initIAP();

  /* ══════════════════ 게임 페이지가 쓰는 인터페이스 ══════════════════ */
  window.DungeonBreakerNative = {
    platform: platform,
    admobAppId: ADMOB_APP_ID,
    rewardedUnitId: AD_UNIT_REWARDED,
    testing: AD_TESTING,
    products: PRODUCT_IDS.slice(),
    showRewardedAd: showRewardedAd,
    purchase: purchase,
    readiness: function () { return { ads: !!AdMob, adInit: adInit, iap: iap.ready, iapError: iap.error ? String(iap.error) : null }; }
  };

  console.info('[Native] 게이트 제로 브리지 준비 · platform=' + platform +
    ' · 광고ID=' + AD_UNIT_REWARDED + (AD_TESTING ? ' (테스트 모드)' : ' (실제 광고)'));
})();
