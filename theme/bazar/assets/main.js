(function () {
  var d = document, b = d.body, last = null;
  function closeAll() {
    b.classList.remove('has-drawer');
    d.querySelectorAll('.drawer.open').forEach(function (e) { e.classList.remove('open'); e.setAttribute('aria-hidden', 'true'); });
    if (last && last.focus) last.focus(); last = null;
  }
  function openDrawer(sel) {
    var t = d.querySelector(sel); if (!t) return;
    var prev = d.activeElement; closeAll(); last = prev; t.classList.add('open'); t.setAttribute('aria-hidden', 'false'); b.classList.add('has-drawer');
    var f = t.querySelector('button,a'); if (f) f.focus();
  }
  function selectTab(btn) {
    var bar = btn.parentNode;
    bar.querySelectorAll('[role=tab]').forEach(function (t) {
      var on = t === btn; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
      var p = d.getElementById(t.getAttribute('aria-controls')); if (p) p.hidden = !on;
    });
  }
  d.addEventListener('click', function (e) {
    var t = e.target.closest('[data-open]');
    if (t) { e.preventDefault(); openDrawer(t.getAttribute('data-open')); return; }
    if (e.target.closest('[data-close]') || e.target.classList.contains('overlay')) { closeAll(); return; }
    var tab = e.target.closest('[role=tab]'); if (tab) { selectTab(tab); return; }
    var go = e.target.closest('[data-tab-go]');
    if (go) { var g = d.getElementById(go.getAttribute('data-tab-go')); if (g) selectTab(g); return; }
    var ar = e.target.closest('[data-slide]');
    if (ar) {
      var s = d.querySelector('.bazar-banners'); if (!s || s.classList.contains('is-mosaic')) return;
      var rtl = getComputedStyle(s).direction === 'rtl' ? -1 : 1;
      s.scrollBy({ left: (+ar.getAttribute('data-slide')) * s.clientWidth * rtl, behavior: 'smooth' });
    }
  });
  d.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeAll(); return; }
    var dr = d.querySelector('.drawer.open');
    if (e.key === 'Tab' && dr) {
      var f = dr.querySelectorAll('a[href],button:not([disabled]),input,select,textarea'); if (!f.length) return;
      var first = f[0], end = f[f.length - 1];
      if (e.shiftKey && d.activeElement === first) { e.preventDefault(); end.focus(); }
      else if (!e.shiftKey && d.activeElement === end) { e.preventDefault(); first.focus(); }
      else if (!dr.contains(d.activeElement)) { e.preventDefault(); first.focus(); }
      return;
    }
    var tb = e.target.closest && e.target.closest('[role=tab]');
    if (tb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      var tabs = [].slice.call(tb.parentNode.querySelectorAll('[role=tab]')), rtl = getComputedStyle(tb.parentNode).direction === 'rtl';
      var step = (e.key === 'ArrowRight') === !rtl ? 1 : -1;
      var nx = tabs[(tabs.indexOf(tb) + step + tabs.length) % tabs.length]; e.preventDefault(); nx.focus(); selectTab(nx);
    }
  });
  if (window.jQuery) { jQuery(b).on('added_to_cart', function () { openDrawer('#drawer-cart'); }); }

  // سایه‌ی هدر هنگام اسکرول
  var hd = d.querySelector('.hd');
  if (hd) {
    var stuck = false, chk = function () { var s = window.scrollY > 8; if (s !== stuck) { stuck = s; hd.classList.toggle('is-stuck', s); } };
    window.addEventListener('scroll', chk, { passive: true }); chk();
  }

  // نقطه‌های اسلایدر بنر (در راست‌چین هم درست کار می‌کند)
  var sl = d.querySelector('.bazar-banners');
  if (sl && sl.children.length > 1 && !sl.classList.contains('is-mosaic')) {
    var dots = d.createElement('div'), raf;
    dots.className = 'hero-dots'; dots.setAttribute('aria-hidden', 'true');
    [].forEach.call(sl.children, function (_, i) { var s = d.createElement('span'); if (!i) s.className = 'on'; dots.appendChild(s); });
    sl.parentNode.appendChild(dots);
    sl.addEventListener('scroll', function () {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        var n = Math.round(Math.abs(sl.scrollLeft) / sl.clientWidth);
        [].forEach.call(dots.children, function (s, k) { s.className = k === n ? 'on' : ''; });
      });
    }, { passive: true });
  }

  // نوار افزودن به سبد در صفحه محصول
  var bar = d.querySelector('.satc'), form = d.querySelector('form.cart');
  if (bar && form && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      var r = en[0].boundingClientRect; bar.hidden = en[0].isIntersecting || r.top > 0;
    }).observe(form);
    bar.querySelector('[data-atc]').addEventListener('click', function () {
      var btn = form.querySelector('.single_add_to_cart_button');
      if (btn && !btn.disabled && !btn.classList.contains('disabled')) btn.click(); else form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  // ظهور نرم بخش‌های پایین صفحه هنگام اسکرول (فقط وقتی «جلوه‌ها» روشن باشد؛ بدون جاوااسکریپت همه‌چیز دیده می‌شود)
  if (b.classList.contains('bz-fx') && 'IntersectionObserver' in window && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    var blocks = [].slice.call(d.querySelectorAll('main > section, main > .wrap, .feat, .ft-g')).filter(function (el) { return el.getBoundingClientRect().top > innerHeight * 0.92; });
    var io = new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    blocks.forEach(function (el) { el.classList.add('rv'); io.observe(el); });
    setTimeout(function () { blocks.forEach(function (el) { el.classList.add('in'); }); }, 6000);
  }
})();

/* دکمه‌ی شناور موبایل: با اسکرول به پایین کنار می‌رود، با اسکرول به بالا یا ایستادن (۱٫۴ ثانیه) برمی‌گردد */
(function () {
  var f = document.querySelector('.fab'); if (!f) return;
  var last = window.pageYOffset, t = 0;
  window.addEventListener('scroll', function () {
    var y = window.pageYOffset; if (Math.abs(y - last) < 6) return;
    f.classList.toggle('fab-away', y > last && y > 120); last = y;
    clearTimeout(t); t = setTimeout(function () { f.classList.remove('fab-away'); }, 1400);
  }, { passive: true });
})();

/* شمارش معکوس بنر تخفیف */
document.querySelectorAll('[data-cd-end]').forEach(function (box) {
  var lang = box.getAttribute('data-cd-fa') === '1' ? 'fa-IR' : 'en';
  function tick() {
    var left = Math.floor(box.getAttribute('data-cd-end') - Date.now() / 1000);
    if (left <= 0) { box.hidden = true; return; }
    box.innerHTML = [[left / 86400, 'روز'], [(left % 86400) / 3600, 'ساعت'], [(left % 3600) / 60, 'دقیقه'], [left % 60, 'ثانیه']]
      .map(function (p) { return '<span><b>' + Math.floor(p[0]).toLocaleString(lang, { minimumIntegerDigits: 2 }) + '</b><small>' + p[1] + '</small></span>'; }).join('');
    setTimeout(tick, 1000);
  }
  tick();
});

/* گردونه‌ی شانس */
(function () {
  var fab = document.querySelector('.bz-wfab'), m = document.querySelector('.bz-wm');
  if (!fab || !m) return;
  var form = m.querySelector('.bz-wform'), msg = m.querySelector('.bz-wmsg'), rot = m.querySelector('.bz-wrot'), key = 'bz_wheel_win';
  function show(w) {
    form.hidden = true;
    msg.textContent = 'جایزه‌ی شما: ' + w.label + ' | کد: ' + w.code;
    var a = document.createElement('a'), cart = m.getAttribute('data-cart');
    a.className = 'btn'; a.textContent = 'اعمال در سبد خرید';
    a.href = cart + (cart.indexOf('?') < 0 ? '?' : '&') + 'bz_coupon=' + encodeURIComponent(w.code);
    msg.append(document.createElement('br'), a);
  }
  try { var s = JSON.parse(localStorage.getItem(key)); if (s && s.expires * 1000 > Date.now()) show(s); } catch (e) {}
  fab.onclick = function () { m.showModal(); };
  form.onsubmit = function (e) {
    e.preventDefault();
    var b = form.querySelector('button'); b.disabled = true; msg.textContent = '';
    fetch(m.getAttribute('data-spin'), { method: 'POST', body: new FormData(form) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.message); return d; }); })
      .then(function (d) {
        form.hidden = true;
        rot.style.transform = 'rotate(' + (1800 - d.index * d.step) + 'deg)';
        setTimeout(function () {
          if (!d.code) { msg.textContent = 'این بار جایزه‌ای نبود.'; return; }
          try { localStorage.setItem(key, JSON.stringify(d)); } catch (e) {}
          show(d);
        }, 4000);
      })
      .catch(function (err) { b.disabled = false; msg.textContent = err.message || 'خطا در اتصال'; });
  };
})();

/* جستجوی زنده و نمای سریع */
(function () {
  var ui = document.getElementById('bz-ui');
  if (!ui) return;
  var rest = ui.getAttribute('data-rest'), qv = ui.querySelector('dialog'), body = qv.querySelector('div');
  function api(path, q) {
    return fetch(rest + path + (rest.indexOf('?') < 0 ? '?' : '&') + q).then(function (r) { if (!r.ok) throw 0; return r.json(); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-qv]');
    if (b) {
      body.textContent = 'در حال بارگذاری…'; qv.showModal();
      api('quick-view', 'id=' + b.getAttribute('data-qv')).then(function (d) { body.innerHTML = d.html; }).catch(function () { body.textContent = 'بارگذاری نشد.'; });
    } else if (qv.open && e.target.closest('.ajax_add_to_cart')) setTimeout(function () { qv.close(); }, 0);
  });
  if (ui.getAttribute('data-live') !== '1') return;
  document.querySelectorAll('form.search').forEach(function (f) {
    var inp = f.querySelector('input[type=search]'), box = document.createElement('div'), t, n = 0;
    box.className = 'bz-sdrop'; box.hidden = true; f.appendChild(box); inp.setAttribute('autocomplete', 'off');
    inp.addEventListener('input', function () {
      clearTimeout(t);
      var q = inp.value.trim(), id = ++n;
      if (q.length < 2) { box.hidden = true; return; }
      t = setTimeout(function () {
        api('live-search', 'q=' + encodeURIComponent(q)).then(function (d) { if (id === n) { box.innerHTML = d.html; box.hidden = false; } }).catch(function () {});
      }, 300);
    });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Escape') box.hidden = true; });
    document.addEventListener('click', function (e) { if (!f.contains(e.target)) box.hidden = true; });
  });
})();

/* پوسته‌ی طلایی */
(function () {
  var root = document.documentElement;
  document.querySelectorAll('.bz-theme').forEach(function (b) {
    b.onclick = function () {
      var dark = root.getAttribute('data-theme') !== 'dark';
      if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
      try { localStorage.setItem('bz_theme', dark ? 'dark' : 'light'); } catch (e) {}
    };
  });
  if (!document.body.classList.contains('bz-gold')) return;
  var bar = document.createElement('div'), off = document.createElement('div');
  bar.className = 'bz-progress'; off.className = 'bz-offline';
  off.textContent = 'اتصال اینترنت قطع است'; off.hidden = navigator.onLine;
  document.body.append(bar, off);
  addEventListener('online', function () { off.hidden = true; });
  addEventListener('offline', function () { off.hidden = false; });
  addEventListener('scroll', function () {
    var h = root.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (h > 0 ? scrollY / h : 0) + ')';
  }, { passive: true });
})();

/* افکت‌های پوسته‌ی طلایی: هیرو WebGL، کاغذرنگی، شمارنده‌ی آمار */
(function () {
  if (!document.body.classList.contains('bz-gold')) return;
  var calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  window.addEventListener('load', function () {
    if (!window.jQuery) return;
    window.jQuery(document.body).on('added_to_cart', function (e, fragments, hash, btn) {
      if (navigator.vibrate) navigator.vibrate([10, 40, 10]);
      if (calm || !document.body.animate) return;
      var r = btn && btn[0] && btn[0].getBoundingClientRect();
      var x = r && r.width ? r.left + r.width / 2 : innerWidth / 2, y = r && r.width ? r.top : innerHeight - 100;
      for (var i = 0; i < 30; i++) {
        var s = document.createElement('i'), a = Math.random() * 6.28, d = 50 + Math.random() * 110;
        s.style.cssText = 'position:fixed;z-index:10001;width:8px;height:5px;pointer-events:none;left:' + x + 'px;top:' + y + 'px;background:' + ['#F6B93B', '#4A5BC4', '#D63F2E', '#22C55E'][i % 4];
        document.body.appendChild(s);
        s.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * d + 'px,' + (Math.sin(a) * d + 130) + 'px) rotate(' + a * 200 + 'deg)', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = s.remove.bind(s);
      }
    });
  });

  var io = new IntersectionObserver(function (list) {
    list.forEach(function (en) {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      var el = en.target, txt = el.textContent, start = performance.now();
      var n = +txt.replace(/[۰-۹]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); }).replace(/[,٬\s]/g, '');
      if (!n || calm) return;
      var lang = /[۰-۹]/.test(txt) ? 'fa-IR' : 'en';
      requestAnimationFrame(function tick(now) {
        var p = Math.max(0, Math.min(1, (now - start) / 1500));
        el.textContent = p < 1 ? Math.floor(n * (1 - Math.pow(1 - p, 3))).toLocaleString(lang) : txt;
        if (p < 1) requestAnimationFrame(tick);
      });
    });
  }, { threshold: 0.5 });
  document.querySelectorAll('.bz-stat b').forEach(function (b) { io.observe(b); });

  var box = document.querySelector('.hero-fb');
  if (!box || calm) return;
  var cv = document.createElement('canvas'), gl = cv.getContext('webgl', { antialias: false });
  if (!gl) return;
  var prog = gl.createProgram();
  [[gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}'],
   [gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform float t;uniform vec3 a,b,c;void main(){vec2 u=v;u.x+=sin(t*.3+u.y*4.)*.12;u.y+=cos(t*.4+u.x*3.)*.12;float d=length(u-.5);vec3 col=mix(a,b,sin(d*8.-t*.6)*.5+.5);gl_FragColor=vec4(mix(col,c,pow(max(0.,1.-d),3.)*.4),1.);}']]
    .forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); gl.attachShader(prog, s); });
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var css = getComputedStyle(document.documentElement);
  [['a', '--brand-d', '#171E52'], ['b', '--brand', '#232C6E'], ['c', '--accent', '#F6B93B']].forEach(function (u) {
    var h = css.getPropertyValue(u[1]).trim();
    if (!/^#[0-9a-f]{6}$/i.test(h)) h = u[2];
    gl.uniform3fv(gl.getUniformLocation(prog, u[0]), [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }));
  });
  if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
  box.style.isolation = 'isolate';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;border-radius:inherit';
  box.prepend(cv);
  var time = gl.getUniformLocation(prog, 't'), seen = true;
  new IntersectionObserver(function (l) { seen = l[0].isIntersecting; }).observe(cv);
  requestAnimationFrame(function frame(now) {
    if (seen) {
      var w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform1f(time, now / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    requestAnimationFrame(frame);
  });
})();

/* صفحه‌ی پرداخت */
(function () {
  if (!document.body.classList.contains('bz-steps')) return;
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-copy]');
    if (c && navigator.clipboard) navigator.clipboard.writeText(c.getAttribute('data-copy')).then(function () { c.textContent = 'کپی شد'; });
  });
  var f = document.querySelector('form.checkout'), head = document.querySelector('.bz-cohd');
  if (!f || !head || !f.querySelector('#customer_details')) return;
  var first = ['billing_first_name_field', 'billing_phone_field', 'billing_email_field'], step = 1;
  f.querySelectorAll('#customer_details .form-row').forEach(function (r) { r.classList.add(first.indexOf(r.id) > -1 ? 'bz-s1' : 'bz-s2'); });
  f.querySelectorAll('.woocommerce-shipping-fields, .woocommerce-additional-fields').forEach(function (x) { x.classList.add('bz-s2'); });
  f.querySelectorAll('#order_review').forEach(function (x) { x.classList.add('bz-s3'); });
  var email = f.querySelector('#billing_email_field');
  if (email && !email.classList.contains('validate-required')) {
    var d = document.createElement('details');
    d.className = 'more bz-s1'; d.innerHTML = '<summary>افزودن ایمیل (اختیاری)</summary>';
    email.parentNode.appendChild(d); d.appendChild(email);
    d.open = !!email.querySelector('input').value;
  }
  var bar = document.createElement('ol'), title = document.createElement('h1'), nav = document.createElement('nav');
  bar.className = 'steps'; title.className = 'bz-title'; nav.className = 'bz-stepnav';
  bar.innerHTML = ['مشخصات', 'آدرس', 'پرداخت'].map(function (n, i) { return '<li><button type="button" data-go="' + (i + 1) + '"><b>' + '۱۲۳'[i] + '</b><span>' + n + '</span></button></li>'; }).join('');
  nav.innerHTML = '<a class="cart">بازگشت به سبد</a><button type="button" class="prev">بازگشت</button><button type="button" class="next">ادامه</button>';
  nav.firstChild.href = head.getAttribute('data-cart');
  f.prepend(bar, title); f.appendChild(nav);
  var prev = nav.children[1], next = nav.children[2];
  function go(n) {
    step = n; f.setAttribute('data-step', n);
    title.textContent = ['مشخصات تماس', 'آدرس تحویل', 'پرداخت'][n - 1];
    [].forEach.call(bar.children, function (li, i) {
      li.className = i + 1 === n ? 'current' : i + 1 < n ? 'done' : '';
      li.firstChild.disabled = i + 1 >= n;
    });
    prev.hidden = n === 1; next.hidden = n === 3;
  }
  bar.onclick = function (e) { var b = e.target.closest('[data-go]'); if (b && !b.disabled) go(+b.getAttribute('data-go')); };
  prev.onclick = function () { go(step - 1); };
  next.onclick = function () {
    var bad = null;
    f.querySelectorAll('.bz-s' + step + '.validate-required').forEach(function (r) {
      if (!r.offsetParent) return;
      var el = r.querySelector('input, select, textarea'), ok = !el || el.value.trim() !== '';
      r.classList.toggle('woocommerce-invalid', !ok);
      if (!ok && !bad) bad = el;
    });
    if (bad) { bad.focus(); return; }
    go(step + 1); f.scrollIntoView();
  };
  go(1);
})();
