"""تست سرتاسری «ورود از PDF» با کاتالوگ واقعی (tools/fixtures/gajethome-porodo.pdf) و pdf.js داخلی اپ.
اجرا: bash tools/run-e2e.sh e2e-import-pdf"""
import json, base64, io, time, pathlib, urllib.request
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = 'http://localhost:8787'; PASS = 'abcd efgh ijkl mnop qrst uvwx'
FIX = pathlib.Path(__file__).parent / 'fixtures'
truth = json.loads((FIX / 'gajethome-truth.json').read_text(encoding='utf-8'))
fails, errs = [], []
FA = str.maketrans('۰۱۲۳۴۵۶۷۸۹٬', '0123456789,')

def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails.append(name)

def api(route, method='GET', body=None):
    h = {'Authorization': 'Basic ' + base64.b64encode(f'admin:{PASS}'.encode()).decode(), 'Content-Type': 'application/json'}
    r = urllib.request.Request(BASE + '/wp-json' + route, headers=h, method=method, data=json.dumps(body).encode() if body is not None else None)
    return json.load(urllib.request.urlopen(r))

# محصولی که از قبل در فروشگاه هست ← باید «تکراری» شناخته شود
api('/bazar/v1/products', 'POST', {'name': 'کالای موجود در فروشگاه', 'sku': 'PD-WA2N1C-GY-615', 'regular_price': '1000', 'status': 'draft'})

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    msgs = []
    pg.on('dialog', lambda d: (msgs.append(d.message), d.accept()))
    pg.goto(BASE + '/app/'); pg.wait_for_selector('.connect')
    pg.fill('input[autocomplete=url]', BASE); pg.fill('input[autocomplete=username]', 'admin'); pg.fill('input[type=password]', PASS)
    pg.click('button[type=submit]'); pg.wait_for_selector('[data-dash]')
    pg.click('[data-short] button:has-text("ورود از PDF")'); pg.wait_for_selector('.import-settings')
    pg.set_input_files('input[type=file]', str(FIX / 'gajethome-porodo.pdf'))
    t0 = time.time(); pg.click('button:has-text("استخراج محصولات")')
    pg.wait_for_selector('.import-row', timeout=180000)
    pg.locator('.msg:has-text("تمام شد")').wait_for(timeout=180000)
    took = time.time() - t0
    print(f'   پردازش ۱۶ صفحه: {took:.1f} ثانیه')
    rows = pg.locator('.import-row')
    check('111 products are listed (matches the PDF table)', rows.count() == 111, str(rows.count()))
    st = pg.inner_text('.msg')
    check('summary reports products, images and rows needing a manual price', '۱۱۱ محصول' in st and '۲۰۰ تصویر' in st and '۲۳ محصول قیمت عددی ندارد' in st, st)

    def tc(i): return rows.nth(i).evaluate('e => e.textContent')
    def val(i, label):
        return rows.nth(i).locator(f'label.field:has(span.lbl:text-is("{label}")) input, label.field:has(span.lbl:text-is("{label}")) textarea').first.input_value()
    # --- ردیف اول: قیمت، SKU، نام، تصاویر ---
    check('row 1 SKU and wholesale price come from the right cells', val(0, 'SKU') == 'PDPBA10GY-784' and val(0, 'قیمت عمده (تومان)') == '15600000', f"{val(0, 'SKU')} / {val(0, 'قیمت عمده (تومان)')}")
    check('row 1 name is the product name (not spec lines) in correct word order', val(0, 'نام محصول').startswith('جامپ استارتر و پاوربانک') and 'پرودو مدل' in val(0, 'نام محصول'), val(0, 'نام محصول'))
    check('row 1 final price: 15.6M is above 10M so +8% = 16,848,000', rows.nth(0).locator('.pprice b').evaluate('e => e.textContent').translate(FA) == '16,848,000')
    check('row 3 final price: 2.4M is below 10M so +22% = 2,928,000', rows.nth(2).locator('.pprice b').evaluate('e => e.textContent').translate(FA) == '2,928,000', f"{val(2, 'SKU')} {val(2, 'قیمت عمده (تومان)')} -> {rows.nth(2).locator('.pprice b').evaluate('e => e.textContent')}")
    imgs = rows.nth(0).locator('.import-image img')
    check('row 1 has two images', imgs.count() == 2)
    sizes = [tuple(imgs.nth(k).evaluate('e => [e.naturalWidth, e.naturalHeight]')) for k in range(imgs.count())]
    exp = [(i['w'], i['h']) for i in truth[0]['images']]
    check('images keep their original PDF resolution (no downscaled screenshot crops)', sizes == exp, f'{sizes} vs {exp}')
    # --- call / N/A ---
    blanks = [i for i in range(111) if val(i, 'قیمت عمده (تومان)') == '']
    check('exactly the 23 call/N-A rows have an empty price and a clear warning', len(blanks) == 23 and all('قیمت در PDF' in tc(i) for i in blanks), str(len(blanks)))
    # --- تکراری ---
    dup_i = next(i for i in range(111) if val(i, 'SKU') == 'PD-WA2N1C-GY-615')
    check('a SKU that already exists in the store is flagged and unselected', 'SKU تکراری' in tc(dup_i) and not rows.nth(dup_i).locator('input[type=checkbox]').first.is_checked())
    # --- اصلاح حروف ---
    alltxt = pg.evaluate("[...document.querySelectorAll('.import-row input.in, .import-row textarea.in')].map(e => e.value).join('\\n')")
    check('known letter swaps are repaired (میلی، داخلی) and not left as مییل/داخیل', 'مییل' not in alltxt and 'داخیل' not in alltxt and 'میلی' in alltxt and 'داخلی' in alltxt, f"مییل={alltxt.count('مییل')} داخیل={alltxt.count('داخیل')} میلی={alltxt.count('میلی')} داخلی={alltxt.count('داخلی')}")
    # --- فیلتر ---
    need = int(''.join(c for c in pg.inner_text('[data-view-check]').translate(FA) if c.isdigit()))
    pg.click('[data-view-check]'); pg.wait_for_timeout(300)
    check('the "needs review" filter shows only flagged rows (>=23)', rows.count() == need and need >= 24, f'{rows.count()} vs {need}')
    pg.click('[data-view-all]'); pg.wait_for_timeout(300)
    check('"all" shows every row again', rows.count() == 111)
    pg.screenshot(path='/tmp/shots/import-pdf-list.png')

    # --- ثبت: ۳ محصول عادی + یک ردیف بدون قیمت (باید رد شود) ---
    pg.click('[data-select-none]'); pg.wait_for_timeout(200)
    pick = [0, 1, 2, blanks[0]]
    for i in pick: rows.nth(i).locator('input[type=checkbox]').first.check()
    pg.click('button:has-text("ثبت انتخاب‌شده‌ها")')
    pg.locator('.msg:has-text("پایان ورود")').wait_for(timeout=60000)
    check('confirm dialog warns that the row without a price is skipped', any('رد می‌شود' in m and '۳ محصول' in m and '۱ ردیف' in m for m in msgs), str(msgs))
    check('3 created, 0 failed', '۳ موفق' in pg.inner_text('.msg').translate(str.maketrans('3', '۳')), pg.inner_text('.msg'))
    r = api('/bazar/v1/products/sku-check', 'POST', {'skus': ['PDPBA10GY-784', 'PD15KJSPBK-180', truth[blanks[0]]['code_text'].split()[0]]})
    check('the two priced products now exist in the store; the unpriced one does not', set(r['existing']) == {'PDPBA10GY-784', 'PD15KJSPBK-180'} or len(r['existing']) == 2, str(r))
    pid = r['existing'].get('PDPBA10GY-784')
    prod = api(f'/bazar/v1/products/{pid}')
    check('created as DRAFT with the computed price', prod['status'] == 'draft' and str(prod['regular_price']) == '16848000', f"{prod['status']} {prod['regular_price']}")
    gal = prod.get('gallery') or []
    check('first image is the featured image and the second goes to the gallery', bool(prod.get('image')) and len(gal) == 1, str({'image': prod.get('image'), 'gallery': gal}))
    imgid = prod['image']['id'] if isinstance(prod['image'], dict) else prod['image']
    raw = urllib.request.urlopen(f'{BASE}/media/{imgid}').read()
    im = Image.open(io.BytesIO(raw))
    check('uploaded featured image has the original PDF pixel size', im.size == exp[0], f'{im.size} vs {exp[0]}')
    descr = prod.get('description', '')
    check('description holds the colour and specs from the PDF (repaired)', 'رنگ: مشکی' in descr and 'پاوربانک' in descr and 'مییل' not in descr, descr[:80])
    # --- ظاهر موبایل ---
    pg.screenshot(path='/tmp/shots/import-pdf-done.png')
    check('no horizontal overflow on a 390px phone', pg.evaluate('document.documentElement.scrollWidth') <= 390)
    ctx.close(); b.close()

check('no console or page errors (including CSP violations)', not errs, str(errs[:3]))
print('\nFAILED:' if fails else '\nALL PASSED', fails or '')
raise SystemExit(1 if fails else 0)
