"""تست راهنمای متحرک «درخواست خرید» (قالب ۴٫۲۲) روی CSS و JS واقعی قالب.
PHP اجرا نمی‌شود؛ ولی خروجی HTML مستقیماً از همان دستورهای echo داخل inc/requests.php ساخته می‌شود (بدون نسخه‌ی تکراری).
اجرا: python3 tools/e2e-request-tour.py"""
import re, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'theme' / 'bazar'
SH = '/tmp/shots'
fails = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails.append(name)

php = (ROOT / 'inc' / 'requests.php').read_text(encoding='utf-8')
fn = php[php.index('function bazar_req_tour_markup'):]
fn = fn[:fn.index('\n}\n')]
m3 = re.search(r"\$third = \(\$o->get_billing_email\(\) === ''\)\s*\? '([^']+)'\s*: '([^']+)';", fn)
THIRD_NOEMAIL, THIRD_EMAIL = m3.group(1), m3.group(2)
parts = []
for line in fn.splitlines():
    m = re.match(r"\s*echo (.*);\s*$", line)
    if not m: continue
    expr = m.group(1)
    expr = re.sub(r"esc_attr\(\(int\) \$o->get_id\(\)\)", "'1001'", expr)
    expr = re.sub(r"esc_html\(\$o->get_order_number\(\)\)", "'1001'", expr)
    expr = re.sub(r"esc_html\(\$third\)", "'" + THIRD_EMAIL + "'", expr)
    # رشته‌های PHP تک‌نقل‌قولی را به هم می‌چسبانیم
    for lit in re.findall(r"'((?:[^'\\]|\\.)*)'", expr): parts.append(lit.replace("\\'", "'"))
markup = ''.join(parts)
css = (ROOT / 'style.css').read_text(encoding='utf-8')
js = (ROOT / 'assets' / 'request-tour.js').read_text(encoding='utf-8')

def page_html(order='1001'):
    body = markup.replace('data-order="1001"', f'data-order="{order}"')
    return f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>{css}</style></head><body><main><h1>سفارش دریافت شد</h1><p>درخواست خرید شما ثبت شد. بعد از بررسی موجودی، پیوند پرداخت در ایمیل یا واتساپ برایتان ارسال می‌شود و در بخش «حساب من ← سفارش‌ها» هم دیده می‌شود.</p></main>{body}<script>{js}</script></body></html>'

def open_page(ctx, order='1001', url='http://tour.test/thanks'):
    pg = ctx.new_page()
    pg.route('http://tour.test/**', lambda r: r.fulfill(status=200, content_type='text/html; charset=utf-8', body=page_html(order)))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.errs = errs
    return pg

check('markup built from the PHP source has the dialog, 3 steps and both buttons',
      all(k in markup for k in ['id="bz-rt"', 'role="dialog"', 'aria-modal="true"', 'bz-rt__ok', 'bz-rt__x']) and markup.count('<li') == 3 and 'hidden' in markup.split('>')[0])
check('markup is escaped through esc_* in PHP', "esc_attr((int) $o->get_id())" in php and 'esc_html($third)' in php and 'esc_html($o->get_order_number())' in php)
check('step 3 mentions WhatsApp for every customer, and email only when the customer has one', 'واتساپ' in THIRD_EMAIL and 'ایمیل' in THIRD_EMAIL and 'واتساپ' in THIRD_NOEMAIL and 'ایمیل' not in THIRD_NOEMAIL)
check('markup only prints for the purchase-request status', "get_status() !== BAZAR_REQ_STATUS) return;" in fn)

with sync_playwright() as p:
    b = p.chromium.launch()

    # --- موبایل ---
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = open_page(ctx)
    pg.wait_for_selector('#bz-rt.is-open', timeout=2000)
    check('overlay opens by itself and is not hidden', not pg.evaluate("document.getElementById('bz-rt').hidden"))
    pg.wait_for_timeout(400); pg.screenshot(path=f'{SH}/tour-1-start.png')
    pg.wait_for_timeout(2400); pg.screenshot(path=f'{SH}/tour-2-done.png')
    r = pg.evaluate("(() => { const c = document.querySelector('.bz-rt__card').getBoundingClientRect(); return {cx: c.x + c.width / 2, cy: c.y + c.height / 2, w: c.width, h: c.height, t: c.top, b: c.bottom}; })()")
    check('card is centered on a 390x844 phone', abs(r['cx'] - 195) < 2 and abs(r['cy'] - 422) < 3, str(r))
    check('card fits inside the viewport', r['t'] >= 0 and r['b'] <= 844 and r['w'] <= 390)
    check('check mark draws in (stroke-dashoffset reaches 0)', pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.bz-rt__check path')).strokeDashoffset) === 0 && parseFloat(getComputedStyle(document.querySelector('.bz-rt__check circle')).strokeDashoffset) === 0"))
    check('all 3 steps are visible after the staggered intro', pg.evaluate("[...document.querySelectorAll('.bz-rt__steps li')].every(li => getComputedStyle(li).opacity === '1')"))
    check('step states: done, now, pending', pg.evaluate("[...document.querySelectorAll('.bz-rt__steps li')].map(l => l.className).join('|')") == 'is-done|is-now|')
    check('focus moves into the dialog (the card, no heavy focus ring)', pg.evaluate("document.activeElement.className") == 'bz-rt__card')
    check('page scroll is locked while open', pg.evaluate("document.documentElement.classList.contains('bz-rt-lock')"))
    check('uses the theme variables (brand color on the check)', pg.evaluate("getComputedStyle(document.querySelector('.bz-rt__check path')).stroke") == 'rgb(35, 44, 110)')
    check('no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth') <= 390)
    pg.keyboard.press('Tab'); pg.keyboard.press('Tab')
    check('Tab reaches X then OK', pg.evaluate("document.activeElement.className") == 'bz-rt__ok')
    pg.keyboard.press('Tab')
    check('Tab from the last control wraps to the close button (focus trap)', pg.evaluate("document.activeElement.className") == 'bz-rt__x')
    pg.keyboard.press('Escape'); pg.wait_for_function("document.getElementById('bz-rt').hidden", timeout=2000)
    check('Escape closes it and unlocks scrolling', not pg.evaluate("document.documentElement.classList.contains('bz-rt-lock')"))
    pg.reload()
    pg.wait_for_timeout(600)
    check('after closing, a reload does not show it again for the same request', pg.evaluate("document.getElementById('bz-rt').hidden"))
    pg.close()

    pg = open_page(ctx, order='1002')
    pg.wait_for_selector('#bz-rt.is-open', timeout=2000)
    check('a different request shows it again', True)
    pg.click('#bz-rt', position={'x': 5, 'y': 5}); pg.wait_for_function("document.getElementById('bz-rt').hidden", timeout=2000)
    check('clicking the backdrop closes it', True)
    pg.close()

    pg = open_page(ctx, order='1003')
    pg.wait_for_selector('#bz-rt.is-open'); pg.click('.bz-rt__x'); pg.wait_for_function("document.getElementById('bz-rt').hidden", timeout=2000)
    check('the X button closes it', True)
    pg.close()
    ctx.close()

    # --- صفحه‌ی کوتاه و باریک ---
    ctx = b.new_context(viewport={'width': 320, 'height': 520})
    pg = open_page(ctx); pg.wait_for_selector('#bz-rt.is-open'); pg.wait_for_timeout(2500)
    ok_visible = pg.evaluate("(() => { const c = document.querySelector('.bz-rt__card'); return c.scrollHeight <= c.clientHeight + 1 || getComputedStyle(c).overflowY === 'auto'; })()")
    check('on a small 320x520 screen the card scrolls instead of being cut off', ok_visible and pg.evaluate('document.documentElement.scrollWidth') <= 320)
    ctx.close()

    # --- کاهش حرکت ---
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    pg = open_page(ctx); pg.wait_for_selector('#bz-rt.is-open')
    check('reduced motion: steps and check are shown instantly without animation',
          pg.evaluate("[...document.querySelectorAll('.bz-rt__steps li')].every(li => getComputedStyle(li).opacity === '1') && parseFloat(getComputedStyle(document.querySelector('.bz-rt__check path')).strokeDashoffset) === 0"))
    pg.keyboard.press('Escape'); pg.wait_for_function("document.getElementById('bz-rt').hidden", timeout=500)
    check('reduced motion: closes immediately', True)
    ctx.close()

    # --- بدون جاوااسکریپت ---
    ctx = b.new_context(java_script_enabled=False, viewport={'width': 390, 'height': 844})
    pg = open_page(ctx)
    check('without JavaScript the overlay stays hidden and the normal thank-you text remains', pg.evaluate("getComputedStyle(document.getElementById('bz-rt')).display") == 'none' and pg.locator('main p').is_visible())
    ctx.close()

    # --- دسکتاپ ---
    ctx = b.new_context(viewport={'width': 1280, 'height': 800})
    pg = open_page(ctx); pg.wait_for_selector('#bz-rt.is-open'); pg.wait_for_timeout(2500); pg.screenshot(path=f'{SH}/tour-3-desktop.png')
    r = pg.evaluate("(() => { const c = document.querySelector('.bz-rt__card').getBoundingClientRect(); return [c.x + c.width / 2, c.y + c.height / 2, c.width]; })()")
    check('desktop: centered, at most 420px wide', abs(r[0] - 640) < 2 and abs(r[1] - 400) < 3 and r[2] <= 421, str(r))
    ctx.close()
    b.close()

print('\nFAILED:' if fails else '\nALL PASSED', fails or '')
raise SystemExit(1 if fails else 0)
