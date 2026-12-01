/* راهنمای متحرک بعد از ثبت درخواست خرید.
   فقط روی صفحه‌ی «سفارش دریافت شد» (وقتی سرور #bz-rt را چاپ کرده) و یک‌بار برای هر درخواست در همان نشست مرورگر. */
(function () {
  'use strict';
  var box = document.getElementById('bz-rt');
  if (!box) return;
  var key = 'bz-rt-' + (box.getAttribute('data-order') || '');
  try { if (sessionStorage.getItem(key)) return; } catch (e) {}

  var prev = document.activeElement;
  var card = box.querySelector('.bz-rt__card');
  var ok = box.querySelector('.bz-rt__ok');
  var x = box.querySelector('.bz-rt__x');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function onKey(e) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab' || !x || !ok) return;
    if (e.shiftKey && (document.activeElement === x || document.activeElement === card)) { e.preventDefault(); ok.focus(); }
    else if (!e.shiftKey && document.activeElement === ok) { e.preventDefault(); x.focus(); }
  }
  function finish() {
    box.hidden = true;
    document.documentElement.classList.remove('bz-rt-lock');
    if (prev && prev.focus) { try { prev.focus(); } catch (e) {} }
  }
  function close() {
    try { sessionStorage.setItem(key, '1'); } catch (e) {}
    document.removeEventListener('keydown', onKey);
    box.classList.remove('is-open');
    if (reduce) finish(); else setTimeout(finish, 360);
  }

  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  if (ok) ok.addEventListener('click', close);
  if (x) x.addEventListener('click', close);
  document.addEventListener('keydown', onKey);

  box.hidden = false;
  document.documentElement.classList.add('bz-rt-lock');
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { box.classList.add('is-open'); if (card) card.focus(); });
  });
})();
