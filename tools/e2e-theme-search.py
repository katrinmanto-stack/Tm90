"""تست چیدمان قالب فروشگاه با کلاس‌های body وردپرس (بازتولید باگ صفحه‌ی نتایج جستجو).
وردپرس روی صفحه‌ی جستجو به <body> کلاس «search» می‌دهد؛ انتخابگر خام .search در style.css (برای فرم جستجوی هدر)
کل صفحه را فرم جستجو می‌کرد (display:flex، گوشه‌ی ۹۹۹px). این تست مطمئن می‌شود هیچ کلاس body چیدمان را خراب نمی‌کند.
HTML از ساختار واقعی header.php / footer.php / woocommerce.php ساخته شده و CSS همان style.css قالب است.
اجرا: python3 tools/e2e-theme-search.py"""
import pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'theme' / 'bazar'
CSS = (ROOT / 'style.css').read_text(encoding='utf-8')
SHOT = '/tmp/shots'
fails = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails.append(name)

IC = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/></svg>'
def card(i):
    return (f'<li class="product type-product"><a class="woocommerce-LoopProduct-link" href="#"><span class="onsale">٪ تخفیف</span>'
            f'<img width="300" height="300" alt="" src="data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'300\' height=\'300\'><rect width=\'300\' height=\'300\' fill=\'%23ddd\'/></svg>">'
            f'<h2 class="woocommerce-loop-product__title">ویدیو پروژکتور مینی {i}</h2><span class="price"><span class="woocommerce-Price-amount amount">۳٬۵۰۰٬۰۰۰ تومان</span></span></a>'
            f'<a class="button add_to_cart_button" href="#">افزودن</a></li>')
def page(body_class):
    return f'''<!doctype html><html lang="fa-IR" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>{CSS}</style></head>
<body class="{body_class}">
<header class="hd"><div class="wrap hd-main"><button class="ico menu-btn" data-open="#drawer-menu" aria-label="منو">{IC}</button><a class="logo" href="#">SUNGOLD STORE</a>
<form class="search" role="search" action="/"><input type="search" name="s" placeholder="جستجوی محصول…" value="مینی"><input type="hidden" name="post_type" value="product"><button type="submit" aria-label="جستجو">{IC}</button></form>
<div class="hd-act"><a class="ico" href="#">{IC}</a><button class="ico" data-open="#drawer-cart">{IC}</button></div></div>
<nav class="catbar"><div class="wrap"><div class="primary-nav"><ul><li><a href="#">خانه</a></li><li><a href="#">فروشگاه</a></li></ul></div></div></nav></header>
<aside id="drawer-menu" class="drawer" aria-hidden="true"><div class="drawer-h"><h2>دسته‌ها</h2><button class="ico" data-close>{IC}</button></div></aside>
<aside id="drawer-cart" class="drawer drawer-end" aria-hidden="true"><div class="drawer-h"><h2>سبد خرید</h2><button class="ico" data-close>{IC}</button></div></aside><div class="overlay"></div>
<main class="wrap content"><div><div class="woocommerce"><header class="woocommerce-products-header"><h1 class="woocommerce-products-header__title page-title">نتایج جستجو برای: «مینی»</h1></header>
<p class="woocommerce-result-count">نمایش همه ۱۱ نتیجه</p>
<ul class="products columns-4">{''.join(card(i) for i in range(1, 12))}</ul></div></div></main>
<footer class="ft"><div class="wrap ft-g"><div><a class="logo" href="#">SUNGOLD STORE</a><p>لباس زنانه، گجت‌های مدرن و ضمانت اصالت</p></div><div><h3>دسترسی سریع</h3><ul><li><a href="#">فروشگاه</a></li><li><a href="#">سبد خرید</a></li></ul></div><div><h3>تماس با ما</h3><ul><li><a href="#">واتساپ</a></li></ul></div></div><div class="wrap ft-b">© ۲۰۲۶</div></footer>
<nav class="tabbar" aria-label="ناوبری سریع"><a href="#" aria-current="page">{IC}خانه</a><a href="#">{IC}فروشگاه</a><button type="button">{IC}دسته‌ها</button><a href="#">{IC}حساب من</a></nav>
</body></html>'''

# کلاس‌های body که وردپرس/ووکامرس روی صفحه‌های مختلف می‌گذارند
CLASSES = {
    'search results': 'search search-results woocommerce woocommerce-page rtl',
    'search no results': 'search search-no-results rtl',
    'home': 'home page-template page rtl', 'blog': 'blog rtl', 'shop archive': 'archive post-type-archive post-type-archive-product woocommerce woocommerce-page rtl',
    'category': 'archive tax-product_cat woocommerce woocommerce-page rtl', 'product': 'single single-product postid-5 woocommerce woocommerce-page rtl',
    'page': 'page page-id-2 rtl', 'cart': 'page woocommerce-cart woocommerce-page rtl', 'checkout': 'page woocommerce-checkout woocommerce-page rtl',
    '404': 'error404 rtl', 'paged': 'archive paged paged-2 rtl', 'author/date/tag': 'author date tag attachment rtl', 'logged in': 'logged-in admin-bar customize-support wp-custom-logo rtl',
}

with sync_playwright() as p:
    b = p.chromium.launch()
    for width in (360, 1280):
        for label, cls in CLASSES.items():
            ctx = b.new_context(viewport={'width': width, 'height': 800}, device_scale_factor=1)
            pg = ctx.new_page(); pg.set_content(page(cls)); pg.wait_for_timeout(150)
            m = pg.evaluate("""() => {
              const q = (s) => document.querySelector(s), r = (e) => e.getBoundingClientRect(), cs = (e) => getComputedStyle(e);
              const hd = r(q('header.hd')), mn = r(q('main')), ft = r(q('footer.ft')), cards = [...document.querySelectorAll('ul.products li.product')].map(r);
              const sf = q('header.hd form.search');
              return { display: cs(document.body).display, radius: cs(document.body).borderRadius, bw: cs(document.body).borderTopWidth,
                       sw: document.documentElement.scrollWidth, hdTop: hd.top, mainTop: mn.top, mainBottom: mn.bottom, ftTop: ft.top, mainW: mn.width,
                       c0: cards[0] ? cards[0].width : 0, cEdge: cards.length ? Math.max(...cards.map(c => c.right)) : 0,
                       sfDisplay: cs(sf).display, sfRadius: cs(sf).borderRadius, sfMax: cs(sf).maxWidth };
            }""")
            ok = (m['display'] == 'block' and m['radius'] == '0px' and m['bw'] == '0px' and m['sw'] <= width and m['hdTop'] < 120 and m['mainTop'] >= m['hdTop'] and m['ftTop'] >= m['mainBottom'] - 1
                  and m['mainW'] >= width * 0.9 and m['c0'] >= (130 if width == 360 else 150) and m['cEdge'] <= width + 1)
            check(f'[{width}px] body.{cls.split()[0]}… ({label}): page layout intact', ok, str({k: m[k] for k in ('display', 'radius', 'sw', 'hdTop', 'mainW', 'c0')}))
            check(f'[{width}px] ({label}): header search form keeps its own pill style', m['sfDisplay'] == 'flex' and m['sfRadius'] != '0px')
            if label == 'search results' and width == 360: pg.screenshot(path=f'{SHOT}/theme-search-{"fixed" if not fails else "broken"}.png', full_page=False)
            ctx.close()
    b.close()
print('\nFAILED:' if fails else '\nALL PASSED', len(fails) or '')
raise SystemExit(1 if fails else 0)
