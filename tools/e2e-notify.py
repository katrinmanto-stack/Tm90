"""تست سرتاسری مرکز اعلان داخل اپ و ثبت Push (با Capacitor ساختگی).
اجرا: bash tools/run-e2e.sh e2e-notify e2e-notify-off   (حالت off = قالب بدون /feed با NOTIFY_MODE=off)"""
import os, json, base64, urllib.request
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8787'; PASS = 'abcd efgh ijkl mnop qrst uvwx'
MODE = os.environ.get('NOTIFY_MODE', 'on')
fails, errs = [], []
FA = str.maketrans('۰۱۲۳۴۵۶۷۸۹', '0123456789')

def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails.append(name)

def api(route, method='GET'):
    h = {'Authorization': 'Basic ' + base64.b64encode(f'admin:{PASS}'.encode()).decode()}
    return json.load(urllib.request.urlopen(urllib.request.Request(BASE + '/wp-json' + route, headers=h, method=method)))

SA = json.dumps({'type': 'service_account', 'project_id': 'sungold-test', 'client_email': 'x@sungold-test.iam.gserviceaccount.com', 'private_key': '-----BEGIN PRIVATE KEY-----\nMIIfake\n-----END PRIVATE KEY-----\n'})

FAKE_CAP = """
(() => {
  const L = {}; window.__log = [];
  window.__perm = localStorage.getItem('__fakeperm') || 'prompt'; // مثل گوشی واقعی: مجوز بین اجراها می‌ماند
  window.__emit = (ev, p) => (L[ev] || []).forEach((f) => f(p));
  window.__bg = []; window.__bgperm = localStorage.getItem('__bgperm') || 'prompt';
  const BG = {
    checkPermissions: async () => ({ notifications: window.__bgperm }),
    requestPermissions: async (o) => { window.__bg.push('perm:' + ((o && o.apis) || []).join(',')); window.__bgperm = window.__deny ? 'denied' : 'granted'; localStorage.setItem('__bgperm', window.__bgperm); return { notifications: window.__bgperm }; },
    dispatchEvent: async (o) => { window.__bg.push(o.event + ':' + JSON.stringify(o.details || {}) + '@' + o.label); return {}; },
  };
  window.Capacitor = { isNativePlatform: () => true, registerPlugin: (n) => n === 'BackgroundRunner' ? BG : n !== 'PushNotifications' ? {} : ({
    checkPermissions: async () => ({ receive: window.__perm }),
    requestPermissions: async () => { window.__log.push('ask'); window.__perm = window.__deny ? 'denied' : 'granted'; localStorage.setItem('__fakeperm', window.__perm); return { receive: window.__perm }; },
    register: async () => { window.__log.push('register'); setTimeout(() => window.__emit('registration', { value: 'dev' + 'A'.repeat(40) + ':' + 'b'.repeat(40) }), 30); },
    unregister: async () => { window.__log.push('unregister'); },
    createChannel: async (c) => { window.__log.push('channel:' + c.id); },
    addListener: async (ev, fn) => { (L[ev] = L[ev] || []).push(fn); return { remove() {} }; },
  }) };
})();
"""

def connect(pg):
    pg.goto(BASE + '/app/'); pg.wait_for_selector('.connect')
    pg.fill('input[autocomplete=url]', BASE); pg.fill('input[autocomplete=username]', 'admin'); pg.fill('input[type=password]', PASS)
    pg.click('button[type=submit]'); pg.wait_for_selector('[data-dash]')

with sync_playwright() as p:
    b = p.chromium.launch()

    # ====================== مرورگر معمولی (بدون Capacitor) ======================
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    connect(pg); pg.wait_for_timeout(500)
    check('bell button is in the app bar', pg.locator('[data-bell]').count() == 1)

    if MODE == 'off':
        check('no unread badge when /feed is missing', pg.locator('.bellbadge').count() == 0)
        pg.click('[data-bell]'); pg.wait_for_selector('[data-nc-list] .msg')
        check('bell explains the theme must be 4.21+ (no fake data)', '۴٫۲۱' in pg.inner_text('[data-nc-list]') and pg.locator('[data-nid]').count() == 0)
        pg.keyboard.press('Escape'); pg.wait_for_selector('.sheet', state='detached', timeout=2000)
        check('Escape closes the center', pg.locator('.sheet').count() == 0)
        pg.screenshot(path='/tmp/shots/notify-off.png')
    else:
        pg.wait_for_selector('.bellbadge')
        check('unread badge counts the 4 feed items', pg.inner_text('.bellbadge').translate(FA) == '4')
        pg.click('[data-bell]'); pg.wait_for_selector('[data-nid]')
        check('center lists all 4 real items', pg.locator('[data-nid]').count() == 4)
        check('unread items have a dot', pg.locator('.ncdot').count() == 4)
        check('items are grouped by day', pg.locator('.ncday').count() >= 1)
        pg.screenshot(path='/tmp/shots/notify-center.png')
        pg.click('[data-nid=o-1002]'); pg.wait_for_selector('.oitems')
        check('tapping an order opens that order', '1002' in pg.inner_text('#form').translate(FA) and pg.inner_text('#sub').strip() in ('سفارش‌ها',))
        check('tapped item becomes read (badge 3)', pg.inner_text('.bellbadge').translate(FA) == '3')
        # دیدگاه ← پیشخوان وردپرس
        pg.evaluate("window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; 0")
        pg.click('[data-bell]'); pg.wait_for_selector('[data-nid]'); pg.click('[data-nid=r-12]')
        opened = pg.evaluate('window.__opened')
        check('a review opens the WordPress comments screen (moderated)', len(opened) == 1 and 'edit-comments.php?comment_status=moderated' in opened[0], str(opened))
        pg.click('[data-bell]'); pg.wait_for_selector('[data-nid]')
        pg.click('[data-nc-all]'); pg.wait_for_selector('.bellbadge', state='detached', timeout=3000)
        check('"mark all read" clears the badge and the dots', pg.locator('.ncdot').count() == 0)
        pg.keyboard.press('Escape')
        pg.reload(); pg.wait_for_selector('[data-dash]'); pg.wait_for_timeout(800)
        check('read state survives a reload', pg.locator('.bellbadge').count() == 0)

        # --- تنظیمات (مرورگر = بدون Push) ---
        pg.click('[data-more]'); pg.click('[data-notify-settings]'); pg.wait_for_selector('[data-ns-device]')
        check('browser: tells the user push works only in the Android app', 'اندروید' in pg.inner_text('[data-ns-device]') and pg.locator('[data-ns-toggle]').count() == 0)
        check('browser: background check says it needs the Android app', 'اندروید' in pg.inner_text('[data-ns-bg]') and pg.locator('[data-ns-bg-toggle]').count() == 0)
        pg.wait_for_selector('[data-ns-conf]')
        check('site section shows Firebase is not configured', 'تنظیم نشده' in pg.inner_text('[data-ns-conf]'))
        pg.set_input_files('[data-ns-file]', files=[{'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'{"hello":1}'}])
        pg.wait_for_selector('[data-ns-out] .msg.bad')
        check('an invalid key file is rejected with a clear message', 'معتبر نیست' in pg.inner_text('[data-ns-out]'))
        pg.set_input_files('[data-ns-file]', files=[{'name': 'key.json', 'mimeType': 'application/json', 'buffer': SA.encode()}])
        pg.wait_for_selector("[data-ns-conf]:has-text('sungold-test')", timeout=4000)
        check('a valid key file connects Firebase (project shown, key never shown)', 'sungold-test' in pg.inner_text('[data-ns-conf]') and 'PRIVATE' not in pg.inner_text('.sheet'))
        pg.click('[data-ns-type=review]'); pg.wait_for_timeout(300)
        check('event toggles are saved on the site', api('/bazar/v1/push/status')['types']['review'] is False)
        pg.click('[data-ns-clear]'); pg.wait_for_selector("[data-ns-conf]:has-text('تنظیم نشده')", timeout=4000)
        check('the key can be removed', api('/bazar/v1/push/status')['configured'] is False)
        pg.screenshot(path='/tmp/shots/notify-settings.png')
        ctx.close()

        # ====================== Capacitor ساختگی (داخل APK) ======================
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        ctx.add_init_script(FAKE_CAP)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
        connect(pg)
        for _ in range(50):
            if 'register' in pg.evaluate('window.__log'): break
            pg.wait_for_timeout(100)
        log = pg.evaluate('window.__log')
        check('native: notification channel "orders" is created', 'channel:orders' in log)
        check('native: permission is asked once on first launch, then registered', log.count('ask') == 1 and 'register' in log, str(log))
        pg.wait_for_timeout(500)
        check('native: device token reached the site (/push/register)', api('/bazar/v1/push/status')['devices'] == 1)
        pg.evaluate("window.__log.length = 0"); pg.reload(); pg.wait_for_selector('[data-dash]'); pg.wait_for_timeout(800)
        log2 = pg.evaluate('window.__log')
        check('native: second launch does not ask again but re-registers silently', 'ask' not in log2 and 'register' in log2, str(log2))
        # پیام وقتی اپ بازِ روشن است
        pg.evaluate("window.__emit('pushNotificationReceived', { title: 'سفارش جدید', body: '#1003 · سارا', data: { type: 'order', id: '1003' } })")
        pg.wait_for_selector('#toast.show')
        check('foreground push shows a toast with title and body', 'سفارش جدید' in pg.inner_text('#toast') and '1003' in pg.inner_text('#toast').translate(FA))
        # کلیک روی اعلان سیستم
        pg.evaluate("window.__emit('pushNotificationActionPerformed', { notification: { data: { type: 'order', id: '1001' } } })")
        pg.wait_for_selector('.oitems')
        check('tapping a system notification opens that order', '1001' in pg.inner_text('#form').translate(FA))
        # تنظیمات
        pg.click('.dock [data-tab=home]'); pg.click('[data-more]'); pg.click('[data-notify-settings]'); pg.wait_for_selector('[data-ns-toggle]')
        check('settings show notifications are on', 'روشن است' in pg.inner_text('[data-ns-state]'))
        pg.click('[data-ns-test]'); pg.wait_for_selector('[data-ns-out] .msg.bad')
        check('test push without a Firebase key explains what is missing', 'کلید Firebase' in pg.inner_text('[data-ns-out]'))
        pg.set_input_files('[data-ns-file]', files=[{'name': 'key.json', 'mimeType': 'application/json', 'buffer': SA.encode()}])
        pg.wait_for_selector("[data-ns-conf]:has-text('sungold-test')", timeout=4000)
        pg.click('[data-ns-test]'); pg.wait_for_selector('[data-ns-out] .msg.ok')
        check('test push reports it was sent to 1 device', '۱ دستگاه' in pg.inner_text('[data-ns-out]'), pg.inner_text('[data-ns-out]'))
        check('native: background check starts off', 'خاموش' in pg.inner_text('[data-ns-bg-state]'))
        pg.click('[data-ns-bg-toggle]'); pg.wait_for_selector("[data-ns-bg-state]:has-text('روشن')", timeout=4000)
        check('settings sheet has no stray "null" text', 'null' not in pg.inner_text('.sheet'))
        check('settings buttons are full width and do not overlap', pg.evaluate("(() => { const r = [...document.querySelectorAll('.sheet .btn')].map(b => b.getBoundingClientRect()); return r.every((a, i) => i === 0 || a.top >= r[i - 1].bottom - 1); })()"))
        pg.screenshot(path='/tmp/shots/notify-bg.png')
        bg = pg.evaluate('window.__bg')
        check('native: turning it on asks notification permission only', 'perm:notifications' in bg, str(bg))
        creds = [e for e in bg if e.startswith('saveCreds:')]
        check('native: the runner receives site, user and password (not the page)', len(creds) == 1 and BASE in creds[0] and '"user":"admin"' in creds[0] and PASS in creds[0] and creds[0].endswith('@store.sungold.admin.check'), str(creds))
        pg.keyboard.press('Escape'); pg.click('[data-bell]'); pg.wait_for_selector('[data-nid]'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        seen = [e for e in pg.evaluate('window.__bg') if e.startswith('markSeen:')]
        check('native: ids shown in the app are marked as seen for the runner', len(seen) >= 1 and 'o-1002' in seen[-1], str(seen))
        pg.screenshot(path='/tmp/shots/notify-native.png')
        pg.reload(); pg.wait_for_selector('[data-dash]'); pg.wait_for_timeout(800)
        check('native: after relaunch credentials are refreshed in the runner', len([e for e in pg.evaluate('window.__bg') if e.startswith('saveCreds:')]) >= 1)
        pg.click('[data-more]'); pg.click('[data-notify-settings]'); pg.wait_for_selector('[data-ns-bg-toggle]')
        pg.click('[data-ns-bg-toggle]'); pg.wait_for_selector("[data-ns-bg-state]:has-text('خاموش')", timeout=4000)
        check('native: turning it off clears the runner', any(e.startswith('clearCreds:') for e in pg.evaluate('window.__bg')))
        pg.reload(); pg.wait_for_selector('[data-dash]'); pg.wait_for_timeout(800)
        check('native: when off, nothing is sent to the runner after relaunch', not any(e.startswith(('saveCreds:', 'markSeen:')) for e in pg.evaluate('window.__bg')))
        pg.click('[data-more]'); pg.click('[data-notify-settings]'); pg.wait_for_selector('[data-ns-toggle]')
        pg.click('[data-ns-toggle]'); pg.wait_for_selector("[data-ns-state]:has-text('خاموش')", timeout=4000)
        check('turning off unregisters the device on the site', api('/bazar/v1/push/status')['devices'] == 0 and 'unregister' in pg.evaluate('window.__log'))
        ctx.close()

        # اجازه رد شود
        ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script(FAKE_CAP + "; window.__deny = true;")
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        connect(pg); pg.wait_for_timeout(800)
        pg.click('[data-more]'); pg.click('[data-notify-settings]'); pg.wait_for_selector('[data-ns-toggle]')
        check('denied permission is explained with the phone-settings path', 'خاموش' in pg.inner_text('[data-ns-state]') or 'بسته' in pg.inner_text('[data-ns-state]'))
        pg.click('[data-ns-toggle]'); pg.wait_for_selector('[data-ns-out] .msg.bad')
        pg.click('[data-ns-bg-toggle]'); pg.wait_for_selector('[data-ns-out] .msg.bad')
        check('background check: denied permission shows how to fix it and stays off', 'تنظیمات گوشی' in pg.inner_text('[data-ns-out]') and not any(e.startswith('saveCreds:') for e in pg.evaluate('window.__bg')))
        check('asking again after denial shows how to enable it in Android settings', 'تنظیمات گوشی' in pg.inner_text('[data-ns-out]'))
        ctx.close()

    # ====================== اندازه‌های موبایل ======================
    for w in (320, 360, 430):
        c2 = b.new_context(viewport={'width': w, 'height': 760}); q = c2.new_page(); connect(q); q.wait_for_timeout(500)
        ok = q.evaluate("(() => { const a = document.querySelector('.appbar').getBoundingClientRect(); return a.width <= innerWidth && [...document.querySelectorAll('.appbar button')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }); })()")
        check(f'{w}px: app bar buttons (bell + settings) fit', ok and q.evaluate('document.documentElement.scrollWidth') <= w)
        c2.close()
    b.close()

check('no JS errors', not errs, str(errs[:3]))
print('\nFAILED:' if fails else '\nALL PASSED', fails or '')
raise SystemExit(1 if fails else 0)
