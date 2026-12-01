/* اصلاحات صفحه‌ی پرداخت و حساب من: لیست شهر + متن‌های انگلیسی. وابسته به jQuery (ووکامرس خودش آن را بارگذاری می‌کند). */
(function ($) {
  if (!$) return;

  /* استان از قبل پر شده (ذخیره‌ی مشتری یا پرکردن خودکار مرورگر) ولی فهرست شهر خالی مانده:
     افزونه‌ی شهر فقط به رویداد change استان گوش می‌دهد؛ آن را دوباره می‌فرستیم. حداکثر ۳ بار برای هر فیلد، تا حلقه نشود. */
  function poke() {
    $('select[id$="_state"]').each(function () {
      var $s = $(this), v = $s.val();
      if (!v) return;
      var $city = $('#' + this.id.replace(/_state$/, '_city'));
      if (!$city.length || !$city.is('select')) return;
      var tries = +($s.data('bzTries') || 0);
      if ($city.find('option').length > 1 || tries >= 3) return;
      $s.data('bzTries', tries + 1).trigger('change');
    });
  }
  $(poke);
  setTimeout(poke, 500); setTimeout(poke, 1500);
  $(document.body).on('updated_checkout country_to_state_changed', function () { setTimeout(poke, 80); });

  /* متن‌های انگلیسی که افزونه‌ها در دیتابیس ذخیره کرده‌اند (ترجمه‌ی gettext آن‌ها را نمی‌گیرد): فقط تطابق دقیق، فقط در فرم پرداخت */
  var map = (window.BAZAR_FIX && window.BAZAR_FIX.strings) || {};
  function translate(root) {
    var w = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, null), n, hits = [];
    while ((n = w.nextNode())) { var t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (map[t]) hits.push([n, map[t]]); }
    hits.forEach(function (h) { h[0].nodeValue = h[1]; });
  }
  var form = document.querySelector('form.checkout, form.woocommerce-checkout, .woocommerce-address-fields');
  if (form) {
    translate(form);
    if (window.MutationObserver) new MutationObserver(function () { translate(form); }).observe(form, { childList: true, subtree: true });
  }
})(window.jQuery);
