/* پرداخت مرحله‌ای (چک‌اوت کلاسیک ووکامرس): ۱ مشخصات تماس ← ۲ آدرس و کد پستی ← ۳ مرور و پرداخت.
   فقط نمایش را عوض می‌کند: همه‌ی فیلدها همان فیلدهای ووکامرس‌اند و در همان فرم ارسال می‌شوند (افزونه‌های شهر/درگاه دست‌نخورده).
   اگر ساختار کلاسیک پیدا نشود (چک‌اوت بلوکی، صفحه‌ی پرداخت سفارش و ...) هیچ کاری نمی‌کند. */
(function ($) {
  'use strict';
  var d = document, form = d.querySelector('form.checkout');
  if (!$ || !form || !d.getElementById('customer_details') || !d.getElementById('order_review') || form.classList.contains('bz-wiz')) return;

  var T = ['مشخصات تماس', 'آدرس تحویل', 'مرور و پرداخت'], S = ['مشخصات', 'آدرس', 'پرداخت'];
  var MSG = { req: 'این فیلد الزامی است.', mail: 'ایمیل را درست وارد کنید.', tel: 'شماره‌ی تماس را درست وارد کنید.' };
  var IDENT = /^billing_(first_name|last_name|company|phone|whatsapp|email)_field$/, OPT = /optin|mailpoet|newsletter/i;
  var now = 1, reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FA = '۰۱۲۳۴۵۶۷۸۹', AR = '٠١٢٣٤٥٦٧٨٩';

  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fa(n) { return String(n).replace(/\d/g, function (c) { return FA.charAt(+c); }); }
  function latin(s) { return String(s).replace(/[۰-۹]/g, function (c) { return FA.indexOf(c); }).replace(/[٠-٩]/g, function (c) { return AR.indexOf(c); }); }
  function tag(e, n) { if (e && e.nodeType === 1) e.setAttribute('data-bz-step', n); }
  function sig(e) { return (e.id || '') + ' ' + (e.className && e.className.baseVal === undefined ? e.className : ''); }

  /* ---- هر قطعه‌ی فرم را به یک مرحله نسبت می‌دهیم (با نشانه‌ی data-bz-step؛ پنهان‌کردن با CSS است، نه حذف) ---- */
  function classify() {
    var cd = d.getElementById('customer_details');
    [].forEach.call(cd.querySelectorAll('.woocommerce-billing-fields__field-wrapper > *'), function (r) {
      tag(r, IDENT.test(r.id) || OPT.test(sig(r)) ? 1 : 2);
    });
    var cols = cd.querySelectorAll('.col-1, .col-2'); cols = cols.length ? [].slice.call(cols) : [cd];
    cols.forEach(function (col) {
      [].forEach.call(col.children, function (c) {
        if (c.classList.contains('woocommerce-billing-fields')) {
          [].forEach.call(c.children, function (x) {
            if (x.tagName === 'H3' || x.classList.contains('woocommerce-billing-fields__field-wrapper')) return;
            tag(x, x.classList.contains('woocommerce-account-fields') || OPT.test(sig(x)) ? 1 : 2);
          });
        } else tag(c, OPT.test(sig(c)) ? 1 : 2);
      });
    });
    tag(d.getElementById('order_review_heading'), 3); tag(d.getElementById('order_review'), 3);
  }

  /* ---- رابط: نوار مراحل، عنوان، خلاصه، دکمه‌ها ---- */
  var bar = el('ol', 'bz-steps'), title = el('h2', 'bz-title'), sum = el('div', 'bz-sum'), nav = el('div', 'bz-nav');
  title.tabIndex = -1; title.setAttribute('aria-live', 'polite');
  S.forEach(function (s, i) {
    var li = el('li'), b = el('button'), n = el('b', null, fa(i + 1)), t = el('span', null, s);
    b.type = 'button'; b.setAttribute('data-go', i + 1); b.appendChild(n); b.appendChild(t); li.appendChild(b); bar.appendChild(li);
  });
  var prev = el('button', 'bz-prev', 'بازگشت'), next = el('button', 'bz-next', 'ادامه');
  prev.type = 'button'; next.type = 'button'; nav.appendChild(prev); nav.appendChild(next);
  var cd = d.getElementById('customer_details'), heading = d.getElementById('order_review_heading') || d.getElementById('order_review');
  cd.parentNode.insertBefore(bar, cd); cd.parentNode.insertBefore(title, cd);
  heading.parentNode.insertBefore(sum, heading); heading.parentNode.insertBefore(nav, heading);

  function byId(id) { return d.getElementById(id); }
  function text(id) {
    var e = byId(id); if (!e) return '';
    if (e.tagName === 'SELECT') { var o = e.options[e.selectedIndex]; return o && o.value ? o.text.trim() : ''; }
    return String(e.value || '').trim();
  }
  function line(label, value, step) {
    var r = el('div', 'bz-sum-row'), t = el('div'), b = el('button', 'bz-edit', 'ویرایش');
    t.appendChild(el('small', null, label)); t.appendChild(el('span', null, value || '—'));
    b.type = 'button'; b.setAttribute('data-go', step); r.appendChild(t); r.appendChild(b); return r;
  }
  function buildSummary() {
    var other = byId('ship-to-different-address-checkbox') && byId('ship-to-different-address-checkbox').checked, p = other ? 'shipping_' : 'billing_';
    var who = (text('billing_first_name') + ' ' + text('billing_last_name')).trim(), contact = [text('billing_phone'), text('billing_whatsapp') ? 'واتس‌اپ ' + text('billing_whatsapp') : '', text('billing_email')].filter(Boolean).join('، ');
    var addr = [text(p + 'state'), text(p + 'city'), text(p + 'address_1'), text(p + 'address_2')].filter(Boolean).join('، '), pc = text(p + 'postcode');
    sum.textContent = '';
    sum.appendChild(line('مشخصات', [who, contact].filter(Boolean).join(' — '), 1));
    sum.appendChild(line('آدرس تحویل', addr + (pc ? '، کد پستی ' + pc : ''), 2));
  }

  /* ---- اعتبارسنجی هر مرحله (فقط فیلدهای همان مرحله که ووکامرس پنهانشان نکرده) ---- */
  function wcHidden(e) { for (; e && e !== form; e = e.parentElement) if (e.style && e.style.display === 'none') return true; return false; }
  function mark(row, msg) {
    var old = row.querySelector('.bz-err'); if (old) old.remove();
    row.classList.remove('bz-bad');
    if (!msg) return;
    row.classList.add('bz-bad', 'woocommerce-invalid', 'woocommerce-invalid-required-field');
    var s = el('span', 'bz-err', msg); s.setAttribute('role', 'alert'); row.appendChild(s);
  }
  function check(n) {
    var first = null;
    [].forEach.call(form.querySelectorAll('.form-row'), function (row) {
      var host = row.closest('[data-bz-step]'); if (!host || +host.getAttribute('data-bz-step') !== n || wcHidden(row)) return;
      var c = row.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea');
      if (!c || c.disabled) return;
      var v = String(c.value || '').trim(), m = '', k = row.className;
      if (/validate-required/.test(k) && !v) m = MSG.req;
      else if (v && /validate-email/.test(k) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) m = MSG.mail;
      else if (v && /validate-phone/.test(k) && latin(v).replace(/\D/g, '').length < 7) m = MSG.tel;
      mark(row, m); if (m && !first) first = c;
    });
    return first;
  }
  form.addEventListener('input', function (e) { var r = e.target.closest && e.target.closest('.bz-bad'); if (r) mark(r, ''); });
  form.addEventListener('change', function (e) { var r = e.target.closest && e.target.closest('.bz-bad'); if (r) mark(r, ''); });

  /* ---- رفتن به یک مرحله ---- */
  function go(n, o) {
    o = o || {}; n = Math.max(1, Math.min(3, n)); now = n;
    form.setAttribute('data-bz-now', n);
    [].forEach.call(bar.children, function (li, i) {
      li.className = i + 1 === n ? 'is-now' : (i + 1 < n ? 'is-done' : '');
      var b = li.firstChild; b.disabled = i + 1 >= n; if (i + 1 === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    title.textContent = T[n - 1];
    if (n === 3) buildSummary();
    if (o.push && window.history && history.pushState) history.pushState({ bzStep: n }, '');
    if (!o.silent) {
      bar.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
      try { title.focus({ preventScroll: true }); } catch (e) { /* مرورگر قدیمی */ }
    }
  }
  function forward() { var bad = check(now); if (bad) { bad.focus(); return false; } go(now + 1, { push: true }); return true; }

  next.addEventListener('click', forward);
  prev.addEventListener('click', function () { go(now - 1, { push: true }); });
  form.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-go]'); if (!g || !form.contains(g) || g.disabled) return;
    var n = +g.getAttribute('data-go'); if (n < now) go(n, { push: true });
  });
  /* Enter داخل فیلدها نباید سفارش را ثبت کند؛ فقط مرحله‌ی بعد */
  form.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || now >= 3) return;
    var t = e.target; if (!t || !/^(INPUT|SELECT)$/.test(t.tagName) || /^(submit|button)$/.test(t.type)) return;
    e.preventDefault(); forward();
  });
  /* خط دفاعی: ثبت سفارش فقط در مرحله‌ی ۳ (ووکامرس قبل از ارسال این رویداد را می‌فرستد؛ false = لغو) */
  $(form).on('checkout_place_order', function () { if (now !== 3) { forward(); return false; } });
  /* خطای سمت سرور (مثلاً کد پستی نامعتبر): برگرد به اولین مرحله‌ای که فیلد ایرادداری دارد */
  $(d.body).on('checkout_error', function () {
    var min = 4, add = function (e) { var h = e && e.closest('[data-bz-step]'); if (h) min = Math.min(min, +h.getAttribute('data-bz-step')); };
    [].forEach.call(form.querySelectorAll('.woocommerce-error li[data-id]'), function (li) { add(byId(li.getAttribute('data-id'))); });
    if (min === 4) [].forEach.call(form.querySelectorAll('.woocommerce-invalid'), add);
    if (min < 4 && min < now) go(min);
  });
  window.addEventListener('popstate', function (e) { var n = e.state && e.state.bzStep; if (n) go(n, { silent: true }); });

  /* ---- شروع ---- */
  form.classList.add('bz-wiz'); classify();
  if (window.MutationObserver) {
    var pend = 0;
    new MutationObserver(function () { if (!pend) pend = requestAnimationFrame(function () { pend = 0; classify(); }); }).observe(cd, { childList: true, subtree: true });
  }
  try { history.replaceState(Object.assign({}, history.state || {}, { bzStep: 1 }), ''); } catch (e) { /* بدون history */ }
  go(1, { silent: true });
})(window.jQuery);
