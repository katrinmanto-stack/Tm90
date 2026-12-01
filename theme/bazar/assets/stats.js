/* آمار بازدید: یک پیام کوچک به سرور (بدون کوکی، بدون ذخیره‌ی نشانی صفحه). با کش صفحه هم کار می‌کند. */
(function () {
  'use strict';
  var cfg = window.BAZAR_HIT;
  if (!cfg || !cfg.url) return;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return;          // احترام به «ردیابی نکن»
  var cl = document.body.classList;
  if (cl.contains('logged-in') && cl.contains('admin-bar')) return;                 // مدیران شمرده نشوند
  try { if (window.self !== window.top) return; } catch (e) { return; }              // داخل iframe (پیش‌نمایش اپ)
  if (/[?&]bazar_preview=/.test(location.search)) return;

  var ss = null; try { ss = window.sessionStorage; } catch (e) { ss = null; }
  var key = 'bz:l:' + location.pathname + '|' + (cfg.s || ''), now = Date.now();
  if (ss) { var last = +ss.getItem(key) || 0; if (now - last < 20000) return; ss.setItem(key, String(now)); } // بارگذاری مجدد پشت‌سرهم
  var first = 1; if (ss) { first = ss.getItem('bz:s') ? 0 : 1; if (first) ss.setItem('bz:s', '1'); }

  var m = location.search.match(/[?&]utm_source=([^&#]*)/), u = '';
  if (m) { try { u = decodeURIComponent(m[1]); } catch (e) { u = ''; } }
  var body = JSON.stringify({ t: cfg.t || 'other', i: +cfg.i || 0, s: cfg.s || '', r: (document.referrer || '').slice(0, 300), u: String(u).slice(0, 30), w: window.innerWidth || 0, f: first });

  function send() {
    if (navigator.sendBeacon) {
      try { if (navigator.sendBeacon(cfg.url, new Blob([body], { type: 'application/json' }))) return; } catch (e) { /* fetch */ }
    }
    try { fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true, credentials: 'omit' }); } catch (e) { /* ساکت */ }
  }
  if (document.visibilityState === 'prerender') document.addEventListener('visibilitychange', send, { once: true }); else send();
})();
