"""تست سرتاسری داشبورد و ناوبری پایین (اپ ۳٫۰).
اجرا: bash tools/run-e2e.sh e2e-dashboard e2e-dashboard-off
(حالت «off» = قالب قدیمی بدون مسیر /stats؛ با MOCK_STATS=off و DASH_MODE=off)"""
import json, base64, os, urllib.request
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8787'; PASS = 'abcd efgh ijkl mnop qrst uvwx'; SH = '/tmp/shots'
MODE = os.environ.get('DASH_MODE', 'on')
fails, errs = [], []
FA = str.maketrans('۰۱۲۳۴۵۶۷۸۹٬٫', '0123456789,.')

def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails.append(name)

def api(route, method='GET'):
    h = {'Authorization': 'Basic ' + base64.b64encode(f'admin:{PASS}'.encode()).decode()}
    r = urllib.request.Request(BASE + '/wp-json' + route, headers=h, method=method, data=b'{}' if method == 'POST' else None)
    return json.load(urllib.request.urlopen(r))

def n(text):  # «۳٬۵۱۲٬۰۰۰» → 3512000
    t = text.translate(FA).replace(',', '').strip()
    digits = ''.join(c for c in t if c.isdigit() or c == '.')
    return float(digits) if digits else None

def connect(pg):
    pg.goto(BASE + '/app/'); pg.wait_for_selector('.connect')
    pg.fill('input[autocomplete=url]', BASE); pg.fill('input[autocomplete=username]', 'admin'); pg.fill('input[type=password]', PASS)
    pg.click('button[type=submit]'); pg.wait_for_selector('[data-dash]')

def settled(pg, ms=900): pg.wait_for_timeout(ms)  # پایان انیمیشن شمارش

truth_stats = api('/bazar/v1/orders/stats'); truth_meta = api('/bazar/v1/orders/meta')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    connect(pg)

    # --- قاب اصلی ---
    check('the first screen after connecting is the dashboard', pg.locator('[data-dash]').count() == 1 and pg.inner_text('#sub').strip() == 'داشبورد')
    check('dock has home, orders, products + more', pg.locator('.dock [data-tab]').count() == 3 and pg.locator('[data-more]').count() == 1)
    check('home is the active dock tab', 'on' in (pg.get_attribute('.dock [data-tab=home]', 'class') or ''))
    check('old top tabs are gone', pg.locator('.apptabs').count() == 0)
    check('no horizontal overflow at 390px', pg.evaluate('document.documentElement.scrollWidth') <= 390)
    check('light identity: page background is cream/white, not navy', pg.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(251, 248, 242)')

    # --- اعداد باید با API واقعی برابر باشند (نه ساختگی) ---
    settled(pg)
    check('hero shows the real 7-day revenue from /orders/stats', n(pg.inner_text('[data-hero]')) == truth_stats['week']['revenue'], f"{pg.inner_text('[data-hero]')} vs {truth_stats['week']['revenue']}")
    for key, label in [('today', 'today'), ('month', '30-day')]:
        pg.click(f'[data-range={key}]'); settled(pg)
        check(f'hero follows the range switch ({label})', n(pg.inner_text('[data-hero]')) == truth_stats[key]['revenue'], f"{pg.inner_text('[data-hero]')} vs {truth_stats[key]['revenue']}")
    pg.click('[data-range=week]'); settled(pg)

    # --- نیازمند رسیدگی: شمارنده‌ها از /orders/meta ---
    counts = truth_meta['counts']
    pills = pg.eval_on_selector_all('[data-attn] .drow', "rows => rows.map(r => [r.querySelector('.mt b').textContent, r.querySelector('.dpill').textContent])")
    byname = {a: n(c) for a, c in pills}
    check('processing row count matches /orders/meta', byname.get('سفارش در حال پردازش') == counts.get('processing', 0), str(pills))
    check('on-hold row count matches /orders/meta', byname.get('سفارش در انتظار بررسی') == counts.get('on-hold', 0), str(pills))
    check('no row is shown for a zero count', all(v for v in byname.values()))

    # --- تایل‌ها ---
    check('products tile shows the real total', n(pg.inner_text('[data-tiles] .dtile:first-child b')) == api('/bazar/v1/products')['total'])
    check('today-orders tile matches /orders/stats', n(pg.inner_text('[data-tiles] .dtile:nth-child(2) b')) == truth_stats['today']['count'])

    if MODE == 'on':
        check('sales chart is drawn from /stats series', pg.locator('.dchart .line').count() == 1 and pg.locator('.dchart .area').count() == 1)
        check('visitors + conversion tiles appear with /stats', pg.locator('[data-tiles] .dtile').count() == 4)
        check('top products list shows 3 rows', pg.locator('[data-top] .srow').count() == 3)
        check('no "theme update" hint when /stats works', pg.locator('[data-hint]').count() == 0)
        pg.click('[data-range=month]'); pg.wait_for_function("document.querySelectorAll('.dchart .line').length === 1"); settled(pg, 300)
        pts = pg.evaluate("document.querySelector('.dchart .line').getAttribute('d').split('C').length - 1")
        check('30-day range draws 29 curve segments', pts == 29, str(pts))
        pg.click('[data-range=week]'); settled(pg, 300)
    else:
        check('chart is hidden when /stats is missing (no fake data)', pg.locator('.dchart').count() == 0)
        check('hint tells the admin to update the theme (4.14+)', pg.locator('[data-hint]').count() == 1 and '۴٫۱۴' in pg.inner_text('[data-hint]'))
        check('only products + today-orders tiles without /stats', pg.locator('[data-tiles] .dtile').count() == 2)
        check('no top-products block without /stats', pg.locator('[data-top]').count() == 0)
    pg.screenshot(path=f'{SH}/dash-{MODE}.png')

    # --- پرش‌ها ---
    pg.click('[data-attn] .drow:has-text("در حال پردازش")'); pg.wait_for_selector('.orow')
    rows = pg.locator('.orow').count()
    check('processing row opens the orders tab filtered to processing', rows == counts.get('processing', 0) and pg.inner_text('#sub').strip() == 'سفارش‌ها', f'{rows} rows')
    pg.click('.dock [data-tab=home]'); pg.wait_for_selector('[data-dash]')
    first = pg.locator('[data-latest] .drow').first
    oid = first.get_attribute('data-oid'); first.click()
    pg.wait_for_selector('.oitems')
    check('latest-order row opens that order', f'#{int(oid)}'.translate(str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')) in pg.inner_text('#form') or oid in pg.inner_text('#form'))
    pg.click('.dock [data-tab=home]'); pg.wait_for_selector('[data-dash]')
    pg.click('[data-short] button:has-text("محصول جدید")'); pg.wait_for_selector('#pbar')
    check('"new product" shortcut opens an empty product form', 'محصول جدید' in pg.inner_text('#form h2'))
    pg.click('.dock [data-tab=home]'); pg.wait_for_selector('[data-dash]')
    pg.click('[data-short] button:has-text("ورود از PDF")'); pg.wait_for_selector('.import-settings')
    check('"import from PDF" shortcut opens the importer', pg.locator('.import-settings').count() == 1)
    pg.click('.dock [data-tab=home]'); pg.wait_for_selector('[data-dash]')

    # --- منوی «بیشتر» ---
    pg.click('[data-more]'); pg.wait_for_selector('.menu')
    check('more sheet lists look, banners, stats, notification settings and connection', pg.locator('.menu button').count() == 5)
    pg.keyboard.press('Escape'); pg.wait_for_selector('.sheet', state='detached', timeout=2000)
    check('Escape closes the more sheet', pg.locator('.sheet').count() == 0)
    pg.click('[data-more]'); pg.click('.menu [data-tab=stats]'); pg.wait_for_selector('.dock [data-more].on')
    check('stats opens from more and "more" stays highlighted', pg.inner_text('#sub').strip() == 'آمار بازدید')
    pg.click('[data-more]'); pg.click('.menu [data-tab=look]'); pg.wait_for_selector('#groups .chip')
    check('look settings still work and the save bar sits above the dock', pg.evaluate("document.querySelector('#bar').getBoundingClientRect().bottom <= document.querySelector('.dock').getBoundingClientRect().top + 1"))
    pg.click('.dock [data-tab=home]'); pg.wait_for_selector('[data-dash]')

    # --- سفارش تازه → داشبورد خودش تازه می‌شود ---
    before = n(pg.inner_text('[data-attn] .drow.hot .dpill'))
    api('/__mock/new-order', 'POST')
    pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")  # بازگشت کاربر به اپ، مثل تست سفارش‌ها
    try:
        pg.wait_for_function("b => { const e = document.querySelector('[data-attn] .drow.hot .dpill'); return e && parseInt(e.textContent.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))) > b; }", arg=before, timeout=8000)
        check('a new order refreshes the dashboard automatically', True)
    except Exception as e:
        check('a new order refreshes the dashboard automatically', False, str(e)[:120])
    ctx.close()

    # --- اندازه‌های مختلف موبایل ---
    for w in (320, 360, 430):
        c2 = b.new_context(viewport={'width': w, 'height': 800}); q = c2.new_page(); connect(q); q.wait_for_timeout(500)
        sw = q.evaluate('document.documentElement.scrollWidth')
        clip = q.evaluate("[...document.querySelectorAll('.dock button')].some(b => b.scrollWidth > b.clientWidth + 1)")
        check(f'{w}px: no horizontal scroll and dock labels not clipped', sw <= w and not clip, f'scrollWidth={sw} clip={clip}')
        c2.close()

    # --- دسکتاپ ---
    c3 = b.new_context(viewport={'width': 1280, 'height': 800}); d = c3.new_page(); connect(d); d.wait_for_timeout(800)
    check('desktop: dock is limited to the content column', d.evaluate("document.querySelector('.dock').getBoundingClientRect().width") <= 800)
    d.screenshot(path=f'{SH}/dash-{MODE}-desktop.png'); c3.close()

    # --- امنیت: مسیرهای داشبورد بدون احراز هویت بسته‌اند ---
    try:
        urllib.request.urlopen(BASE + '/wp-json/bazar/v1/orders/stats'); anon = False
    except urllib.error.HTTPError as e:
        anon = e.code == 401
    check('dashboard data routes reject anonymous requests', anon)
    b.close()

print('console/page errors:', errs if errs else 'none')
check('no JS errors', not errs, str(errs))
print('\nFAILED:' if fails else '\nALL PASSED', fails or '')
raise SystemExit(1 if fails else 0)
