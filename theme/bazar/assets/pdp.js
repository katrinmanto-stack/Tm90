/* صفحه‌ی محصول: تخفیف/سود برای محصول متغیر + فرم «وقتی موجود شد خبرم کن». وابسته به jQuery (ووکامرس خودش آن را می‌آورد). */
(function ($) {
  'use strict';
  var cfg = window.BAZAR_PDP || {}, d = document;
  var nf = (function () { try { return new Intl.NumberFormat(cfg.fa ? 'fa-IR' : 'en-US'); } catch (e) { return null; } })();
  function num(n) { n = Math.round(+n || 0); return nf ? nf.format(n) : String(n); }

  /* محصول متغیر: با انتخاب گزینه، درصد و سود همان گزینه نشان داده می‌شود (WooCommerce رویداد show_variation را می‌فرستد) */
  var box = d.querySelector('.pdp-save'), form = $('form.variations_form');
  if (box && form.length) {
    var pct = box.querySelector('.pdp-pct'), gain = box.querySelector('.pdp-gain');
    var init = { t: pct.textContent, g: gain.textContent, hidden: box.hidden };
    form.on('show_variation', function (e, v) {
      var reg = +(v && v.display_regular_price), pr = +(v && v.display_price);
      if (reg > 0 && pr > 0 && reg > pr) {
        pct.textContent = num(Math.round((reg - pr) / reg * 100)) + '٪ تخفیف';
        gain.textContent = num(reg - pr) + (cfg.cur ? ' ' + cfg.cur : '') + ' سود شما';
        box.hidden = false;
      } else { box.hidden = true; }
    });
    form.on('hide_variation reset_data', function () { pct.textContent = init.t; gain.textContent = init.g; box.hidden = init.hidden; });
  }

  /* توضیحات بلند روی موبایل کوتاه می‌شود با «نمایش بیشتر» */
  var panel = d.querySelector('.woocommerce-Tabs-panel--description, #tab-description'), LIMIT = 260;
  function clampDescription() {
    if (d.body.classList.contains("sg-style-sunrise") || !panel || panel.getAttribute('data-bz-more') || !window.matchMedia || !window.matchMedia('(max-width: 860px)').matches) return;
    if (panel.scrollHeight <= LIMIT + 80) return; // کوتاه است (یا تب پنهان است؛ بعد از باز شدن تب دوباره بررسی می‌شود)
    panel.setAttribute('data-bz-more', '1'); panel.classList.add('pdp-more'); panel.style.maxHeight = LIMIT + 'px';
    var btn = d.createElement('button');
    btn.type = 'button'; btn.className = 'pdp-more-btn'; btn.textContent = 'نمایش بیشتر'; btn.setAttribute('aria-expanded', 'false');
    panel.parentNode.insertBefore(btn, panel.nextSibling);
    btn.addEventListener('click', function () {
      var open = panel.classList.toggle('is-open');
      panel.style.maxHeight = open ? 'none' : LIMIT + 'px';
      btn.textContent = open ? 'نمایش کمتر' : 'نمایش بیشتر'; btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!open && panel.scrollIntoView) panel.scrollIntoView({ block: 'nearest' });
    });
  }
  clampDescription();
  window.addEventListener('load', clampDescription);
  $(d).on('click', '.wc-tabs a', function () { setTimeout(clampDescription, 80); });

  /* «وقتی موجود شد خبرم کن» */
  [].forEach.call(d.querySelectorAll('.pdp-notify'), function (f) {
    var inp = f.querySelector('input'), msg = f.querySelector('.pdp-notify-msg'), btn = f.querySelector('button'), busy = false;
    function say(t, k) { msg.textContent = t; msg.className = 'pdp-notify-msg' + (k ? ' ' + k : ''); }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var c = String(inp.value || '').trim();
      if (!c) { say('شماره موبایل یا ایمیل را وارد کنید.', 'err'); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
      inp.removeAttribute('aria-invalid'); busy = true; btn.disabled = true; say('در حال ثبت…', '');
      fetch(cfg.notify, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p: +f.getAttribute('data-pid'), c: c }), credentials: 'omit' })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: r.ok, j: null }; }); })
        .then(function (x) {
          if (x.ok) { say('ثبت شد؛ وقتی موجود شد خبرتان می‌کنیم.', 'ok'); inp.value = ''; f.classList.add('done'); }
          else say((x.j && x.j.message) || 'ثبت انجام نشد.', 'err');
        })
        .catch(function () { say('ارتباط با سرور برقرار نشد. دوباره امتحان کنید.', 'err'); })
        .then(function () { busy = false; btn.disabled = false; });
    });
  });
})(window.jQuery);
