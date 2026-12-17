"""پیمایش همه‌ی صفحه‌های اپ و جست‌وجوی خرابی‌های ظاهری: متن «null / undefined / NaN / [object»، خطای کنسول و سرریز افقی.
اجرا: bash tools/run-e2e.sh e2e-sanity"""
import re
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8787'; PASS = 'abcd efgh ijkl mnop qrst uvwx'
BAD = re.compile(r'(?<![\w\u0600-\u06FF])(null|undefined|NaN|\[object)(?![\w\u0600-\u06FF])')
fails, errs, seen = [], [], []

def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails.append(name)

def scan(pg, name, width=390):
    pg.wait_for_timeout(350)
    txt = pg.evaluate("document.body.innerText")
    m = BAD.search(txt)
    ov = pg.evaluate('document.documentElement.scrollWidth')
    seen.append(name)
    check(f'[{name}] no null/undefined/NaN text', not m, (txt[max(0, m.start() - 40): m.end() + 40].replace('\n', ' ') if m else ''))
    check(f'[{name}] no horizontal overflow', ov <= width, f'scrollWidth={ov}')

def connect(ctx, width=390):
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE + '/app/'); pg.wait_for_selector('.connect')
    scan(pg, 'connect screen', width)
    pg.fill('input[autocomplete=url]', BASE); pg.fill('input[autocomplete=username]', 'admin'); pg.fill('input[type=password]', PASS)
    pg.click('button[type=submit]'); pg.wait_for_selector('[data-dash]'); pg.wait_for_timeout(900)
    return pg

def more(pg, tab):
    pg.click('[data-more]'); pg.click(f'.menu [data-tab={tab}]')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    pg = connect(ctx)
    scan(pg, 'dashboard')
    for k in ('today', 'month'):
        pg.click(f'[data-range={k}]'); scan(pg, f'dashboard {k}')
    pg.click('[data-bell]'); pg.wait_for_selector('[data-nc-list] :is(.msg,[data-nid])'); scan(pg, 'notification center'); pg.keyboard.press('Escape')
    pg.click('[data-more]'); scan(pg, 'more menu'); pg.click('[data-notify-settings]'); pg.wait_for_selector('[data-ns-site]'); pg.wait_for_timeout(500); scan(pg, 'notification settings'); pg.keyboard.press('Escape')
    pg.click('.appbar [aria-label="تنظیمات اتصال"]'); pg.wait_for_selector('.sheet'); scan(pg, 'connection settings'); pg.keyboard.press('Escape'); pg.reload(); pg.wait_for_selector('[data-dash]')

    # --- سفارش‌ها: لیست و جزئیات هر سفارش ---
    pg.click('.dock [data-tab=orders]'); pg.wait_for_selector('.orow'); scan(pg, 'orders list')
    n = pg.locator('.orow').count()
    for i in range(min(n, 6)):
        pg.reload(); pg.wait_for_selector('[data-dash]'); pg.click('.dock [data-tab=orders]'); pg.wait_for_selector('.orow')
        pg.locator('.orow').nth(i).click(); pg.wait_for_selector('.oitems'); scan(pg, f'order detail #{i + 1}')
    # --- محصولات ---
    pg.reload(); pg.wait_for_selector('[data-dash]'); pg.click('.dock [data-tab=products]'); pg.wait_for_selector('.prow'); scan(pg, 'products list')
    m = pg.locator('.prow').count()
    for i in range(min(m, 5)):
        pg.reload(); pg.wait_for_selector('[data-dash]'); pg.click('.dock [data-tab=products]'); pg.wait_for_selector('.prow')
        pg.locator('.prow').nth(i).click(); pg.wait_for_selector('#pbar'); pg.wait_for_timeout(500); scan(pg, f'product edit #{i + 1}')
    pg.reload(); pg.wait_for_selector('[data-dash]'); pg.click('[data-short] button:has-text("محصول جدید")'); pg.wait_for_selector('#pbar'); scan(pg, 'new product')
    pg.reload(); pg.wait_for_selector('[data-dash]'); pg.click('[data-short] button:has-text("ورود از PDF")'); pg.wait_for_selector('.import-settings'); scan(pg, 'pdf import')
    # --- بیشتر: ظاهر، بنرها، آمار ---
    pg.reload(); pg.wait_for_selector('[data-dash]'); more(pg, 'look'); pg.wait_for_selector('#groups .chip')
    groups = pg.locator('#groups .chip').count()
    for i in range(groups):
        pg.locator('#groups .chip').nth(i).click(); pg.wait_for_timeout(250); scan(pg, f'look group {i + 1}/{groups}')
    more(pg, 'banners'); pg.wait_for_timeout(500); scan(pg, 'banners')
    more(pg, 'stats'); pg.wait_for_timeout(900); scan(pg, 'stats')
    ctx.close()

    # --- اندروید ساختگی: تنظیمات اعلان با Push و پس‌زمینه ---
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.add_init_script("window.Capacitor={isNativePlatform:()=>true,registerPlugin:(n)=>({checkPermissions:async()=>({receive:'granted',notifications:'granted'}),requestPermissions:async()=>({receive:'granted',notifications:'granted'}),register:async()=>{},unregister:async()=>{},createChannel:async()=>{},addListener:async()=>({remove(){}}),dispatchEvent:async()=>({})})}")
    pg = connect(ctx)
    pg.click('[data-more]'); pg.click('[data-notify-settings]'); pg.wait_for_selector('[data-ns-bg-toggle]'); pg.wait_for_timeout(500); scan(pg, 'notification settings (native)')
    ctx.close()

    # --- اندازه‌های کوچک‌تر و بزرگ‌تر ---
    for w in (320, 360, 430):
        c = b.new_context(viewport={'width': w, 'height': 800}); q = connect(c, w); scan(q, f'dashboard @{w}', w)
        q.click('.dock [data-tab=orders]'); q.wait_for_selector('.orow'); scan(q, f'orders @{w}', w)
        q.click('.dock [data-tab=products]'); q.wait_for_selector('.prow'); scan(q, f'products @{w}', w); c.close()
    b.close()

print('screens scanned:', len(seen))
check('no console or page errors on any screen', not errs, str(errs[:3]))
print('\nFAILED:' if fails else '\nALL PASSED', fails or '')
raise SystemExit(1 if fails else 0)
