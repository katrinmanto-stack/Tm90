"""ساخت داده‌ی مرجع برای تست ورود از PDF (فقط یک‌بار؛ خروجی در tools/fixtures/gajethome-truth.json ذخیره و کامیت می‌شود).
مرجع عمداً مستقل از الگوریتم اپ است: مرز ردیف‌ها از خطوط جدول، تصاویر از شیء‌های PDF و نام فارسی از لایه‌ی متن pdfminer."""
import pdfplumber, re, json, pathlib
PDF = pathlib.Path(__file__).parent / 'fixtures' / 'gajethome-porodo.pdf'
PRICE = re.compile(r'^(\d{1,3}(?:\.\d{3})+|\d{3,9}|call|N/A)$')
FA = re.compile(r'[\u0600-\u06FF]')
def fa_tokens(lines):
    out = []
    for l in lines:
        if not FA.search(l): continue
        rev = l[::-1]  # لایه‌ی متن این PDF فارسی را معکوس نگه می‌دارد؛ برعکس‌کردن خط ترتیب منطقی می‌دهد
        out += [t for t in re.split(r'[\s:؛،,()/|]+', rev) if FA.search(t) and not re.search(r'[\d۰-۹]', t)]
    return out
pdf = pdfplumber.open(PDF)
rows = []
for pi, page in enumerate(pdf.pages, 1):
    words = page.extract_words()
    prices = sorted([w for w in words if w['x1'] < 79 and w['top'] > 60 and PRICE.match(w['text'])], key=lambda w: w['top'])
    rules = sorted({round(e['top'], 1) for e in page.edges if e['orientation'] == 'h' and e['x0'] <= 80 and e['x1'] >= 235})
    merged = []
    for y in rules:
        if not merged or y - merged[-1] > 1.5: merged.append(y)
    for k, w in enumerate(prices):
        cy = (w['top'] + w['bottom']) / 2
        above = [y for y in merged if y <= cy]; below = [y for y in merged if y >= cy]
        top = above[-1] if above else None; bot = below[0] if below else None
        reliable = top is not None and bot is not None and 55 <= bot - top <= 95
        if not reliable: top, bot = cy - 36.4, cy + 36.4
        def cell(x0, x1):
            return [l for l in (page.crop((x0, top + 0.5, x1, bot - 0.5)).extract_text() or '').split('\n') if l.strip()]
        code = [x for x in words if 387 <= x['x0'] <= 453 and top <= (x['top'] + x['bottom']) / 2 <= bot]
        ims = sorted([im for im in page.images if top <= (im['top'] + im['bottom']) / 2 <= bot and 78 <= im['x0'] <= 241], key=lambda im: -im['x0'])
        rows.append({
            'page': pi, 'y': round(cy, 1), 'band': [round(top, 1), round(bot, 1)], 'band_reliable': reliable,
            'price_text': w['text'], 'price': int(w['text'].replace('.', '')) if w['text'][0].isdigit() else None,
            'code_text': ' '.join(x['text'] for x in sorted(code, key=lambda x: (round(x['top']), -x['x0']))),
            'name_fa': fa_tokens(cell(454, 553)), 'specs_fa': fa_tokens(cell(241, 320)),
            'images': [{'col': 1 if im['x0'] < 160 else 2, 'w': im['srcsize'][0], 'h': im['srcsize'][1]} for im in ims],
        })
out = pathlib.Path(__file__).parent / 'fixtures' / 'gajethome-truth.json'
out.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding='utf-8')
rel = sum(r['band_reliable'] for r in rows)
print(f'rows={len(rows)} reliable_bands={rel} numeric_prices={sum(r["price"] is not None for r in rows)} call_or_na={sum(r["price"] is None for r in rows)}')
print('images per row:', {n: sum(len(r["images"]) == n for r in rows) for n in (0, 1, 2, 3)})
