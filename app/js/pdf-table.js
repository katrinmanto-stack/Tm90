/* استخراج جدول کاتالوگ «گجت هوم» (چیدمان ثابت، ۹ ستون راست‌به‌چپ).
   به‌جای حدس‌زدن از خطوط متن، هر ردیف را از «ستون قیمت» پیدا می‌کنیم و هر سلول (نام، مشخصات، کد، رنگ، موجودی) را از
   ستون خودش می‌خوانیم؛ تصاویر هم همان شیء‌های اصلی داخل PDF با کیفیت اصلی‌اند و بر اساس مرکزشان به ردیف خودشان وصل می‌شوند.
   این فایل DOM ندارد (به‌جز imageToBlob)، تا در Node با PDF واقعی تست شود. مختصات همه از بالای صفحه و بر حسب pt است. */

const BASE_W = 612; // عرض صفحه‌ی مرجع
export const COLS = {
  price: [0, 78], img1: [78, 159.5], img2: [159.5, 241], specs: [241, 320], color: [320, 354],
  stock: [354, 387], code: [387, 453.5], name: [453.5, 553.5], cat: [553.5, 600],
};
const PRICE_RE = /^(\d{1,3}(?:\.\d{3})+|\d{3,9}|call|N\/A)$/i;
const FA_RE = /[\u0600-\u06FF]/;
const toLatinDigits = (s) => String(s ?? '').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/* ---------------- خواندن صفحه از pdf.js ---------------- */

/** متن‌ها و تصاویر یک صفحه‌ی pdf.js؛ OPS همان pdfjs.OPS است. */
export async function readPage(page, OPS) {
  const [vx0, , , vy1] = page.view;
  const W = page.view[2] - vx0, H = vy1 - page.view[1];
  const tc = await page.getTextContent();
  const items = [];
  for (const it of tc.items) {
    const s = String(it.str ?? '').trim();
    if (!s) continue;
    const h = it.height || Math.abs(it.transform[3]) || 8;
    const x = it.transform[4] - vx0, w = it.width || 0, base = vy1 - it.transform[5];
    items.push({ s, x, w, cx: x + w / 2, base, cy: base - h * 0.3 });
  }
  const images = [];
  const ops = await page.getOperatorList();
  const stack = []; let m = [1, 0, 0, 1, 0, 0];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const f = ops.fnArray[i], a = ops.argsArray[i];
    if (f === OPS.save) stack.push(m.slice());
    else if (f === OPS.restore) m = stack.pop() || m;
    else if (f === OPS.transform) m = mul(m, a);
    else if (f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject) {
      let img = a[0];
      if (typeof img === 'string') img = await new Promise((res) => { try { page.objs.get(img, res); } catch { res(null); } });
      if (!img || !img.width || !img.height) continue;
      const xs = [0, 1, 0, 1].map((u, k) => m[0] * u + m[2] * [0, 0, 1, 1][k] + m[4] - vx0);
      const ys = [0, 1, 0, 1].map((u, k) => vy1 - (m[1] * u + m[3] * [0, 0, 1, 1][k] + m[5]));
      images.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), w: img.width, h: img.height, kind: img.kind, data: img.data || null, bitmap: img.bitmap || null });
    }
  }
  return { W, H, items, images };
}

/* ---------------- ابزار متن ---------------- */

function clusterLines(items, tol) {
  const sorted = [...items].sort((a, b) => a.base - b.base), lines = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(it.base - last.base) <= tol) { last.items.push(it); last.base = (last.base + it.base) / 2; } else lines.push({ base: it.base, items: [it] });
  }
  return lines;
}
// فارسی راست‌به‌چپ، لاتین چپ‌به‌راست؛ تکه‌های لاتین/عدد داخل جمله‌ی فارسی همان‌جا که چاپ شده‌اند می‌مانند.
const lineText = (items) => {
  const rtl = items.some((it) => FA_RE.test(it.s));
  return [...items].sort((a, b) => (rtl ? b.cx - a.cx : a.x - b.x)).map((it) => it.s).join(' ')
    .replace(/\s+([:؛،,)])/g, '$1').replace(/([(])\s+/g, '$1').replace(/\s+/g, ' ').trim();
};
function cellLines(items, col, band, s) {
  const [c0, c1] = COLS[col].map((v) => v * s);
  const sel = items.filter((it) => it.cx >= c0 && it.cx < c1 && it.cy >= band[0] && it.cy < band[1]);
  return clusterLines(sel, 3.2 * s).map((l) => lineText(l.items)).filter(Boolean);
}

/** SKU(ها) از سلول «کد محصول». خط شکسته با «-» به خط بعد وصل می‌شود؛ چند کد با «|» یا فاصله جدا می‌شوند. */
export function parseCodes(lines) {
  let text = '';
  for (const l of lines) text += (text && !/-$/.test(text) ? ' ' : '') + l.trim();
  // «PD-HDPRJAN-BK 326-» چاپ دوطرفه‌ی «PD-HDPRJAN-BK-326» است
  text = text.replace(/([A-Za-z0-9]) +(\d+)-(?=\s|$)/g, '$1-$2').replace(/-\s+(?=[A-Za-z0-9])/g, '-');
  const tokens = text.split(/[\s|]+/).map((t) => t.replace(/^[-/]+|[-/]+$/g, '')).filter((t) => /[A-Za-z0-9]/.test(t) && t.length >= 3);
  const uniq = [...new Set(tokens)];
  return { sku: uniq[0] || '', alt: uniq.slice(1) };
}

/* ---------------- اصلاح متن فارسی ----------------
   لایه‌ی متن PDFهای این تأمین‌کننده دو جابه‌جایی منظم دارد: «لا» به‌صورت «ال» (اعلام ← اعالم) و «لی» به‌صورت «یل»
   (داخلی ← داخیل، میلی ← مییل). تشخیص عمومی بدون واژه‌نامه امن نیست («حالت»، «اتصال»، «استیل» درست‌اند)،
   پس فقط واژه‌های شناخته‌شده اصلاح می‌شوند؛ بقیه دست‌نخورده می‌مانند و کاربر در پیش‌نمایش ویرایش می‌کند. */
const Z = '\u200c';
const FIXES = [
  [/مییل(?=[\u0600-\u06FF])/g, 'میلی' + Z], [/مییل/g, 'میلی'],
  ['بینالملیل', 'بین' + Z + 'المللی'], ['داخیل', 'داخلی'], ['مخمیل', 'مخملی'], ['ذغایل', 'ذغالی'],
  ['اعالمشده', 'اعلام' + Z + 'شده'], ['اعالم', 'اعلام'], ['طوالنیمدت', 'طولانی' + Z + 'مدت'], ['طوالنی', 'طولانی'],
  ['اطالعات', 'اطلاعات'], ['اتصاالت', 'اتصالات'], ['اصالح', 'اصلاح'], ['اختالل', 'اختلال'], ['فوالد', 'فولاد'],
  ['پالستیک', 'پلاستیک'], ['فالنل', 'فلانل'], ['مالیم', 'ملایم'], ['کامال', 'کاملا'], ['طالیی', 'طلایی'], ['سوالر', 'سولار'],
  ['الیفاستایل', 'لایف' + Z + 'استایل'], ['الیتنینگ', 'لایتنینگ'], ['الستیک', 'لاستیک'], ['والگ', 'ولاگ'],
  // رنگ‌ها (ستون رنگ): «کی» به‌صورت «یک» و چند غلط املایی خود کاتالوگ
  ['مشیک', 'مشکی'], ['خایک', 'خاکی'], ['نقره ایی', 'نقره' + Z + 'ای'], ['هلو یی', 'هلویی'], ['نار نجی', 'نارنجی'],
  [/(^|[^\u0600-\u06FF])ابی(?![\u0600-\u06FF])/g, '$1آبی'],
  [/(^|[^\u0600-\u06FF])باال(?![\u0600-\u06FF])/g, '$1بالا'], [/(^|[^\u0600-\u06FF])الیف(?![\u0600-\u06FF])/g, '$1لایف'],
  [/(^|[^\u0600-\u06FF])الیو(?![\u0600-\u06FF])/g, '$1لایو'],
];
export function repairPersian(text) {
  let t = String(text ?? '');
  for (const [from, to] of FIXES) t = typeof from === 'string' ? t.split(from).join(to) : t.replace(from, to);
  return t;
}

/* ---------------- ردیف‌ها ---------------- */

function findAnchors(items, s) {
  const [p0, p1] = COLS.price.map((v) => v * s);
  const sel = items.filter((it) => it.cx >= p0 && it.cx < p1);
  return clusterLines(sel, 3 * s).map((l) => {
    const raw = toLatinDigits(l.items.sort((a, b) => a.x - b.x).map((it) => it.s).join('')).replace(/\s+/g, '');
    return PRICE_RE.test(raw) ? { y: median(l.items.map((it) => it.cy)), raw } : null;
  }).filter(Boolean);
}

/** ردیف‌های یک صفحه + تصاویر داخل هر ردیف. نام و مشخصات «خام»اند؛ اصلاح حروف با repairPersian جدا انجام می‌شود. */
export function parsePage(data, pageNo) {
  const s = data.W / BASE_W;
  const anchors = findAnchors(data.items, s);
  if (!anchors.length) return [];
  const gaps = anchors.slice(1).map((a, k) => a.y - anchors[k].y);
  const rowH = gaps.length ? Math.min(Math.max(median(gaps), 55 * s), 95 * s) : 72.7 * s;
  return anchors.map((a, k) => {
    const top = k > 0 ? (anchors[k - 1].y + a.y) / 2 : a.y - rowH / 2;
    const bottom = k + 1 < anchors.length ? (a.y + anchors[k + 1].y) / 2 : a.y + rowH / 2;
    const band = [top, bottom];
    const codes = parseCodes(cellLines(data.items, 'code', band, s));
    const warnings = [];
    let wholesale = '';
    if (/^\d/.test(a.raw)) {
      wholesale = Number(a.raw.replace(/\./g, ''));
      if (wholesale < 10000) warnings.push('قیمت کمتر از ۱۰ هزار تومان است؛ مطمئن شوید درست است.');
    } else warnings.push(`قیمت در PDF «${a.raw}» است؛ قیمت را دستی وارد کنید.`);
    if (!codes.sku) warnings.push('کد محصول در PDF پیدا نشد.');
    if (codes.alt.length) warnings.push('چند کد در سلول بود؛ اولی انتخاب شد: ' + codes.alt.join('، '));
    const nameLines = cellLines(data.items, 'name', band, s);
    const spec = cellLines(data.items, 'specs', band, s);
    const color = cellLines(data.items, 'color', band, s).join(' ');
    const stock = cellLines(data.items, 'stock', band, s).join(' ');
    // تصاویر: مرکز تصویر داخل ردیف و داخل یکی از دو ستون عکس؛ ستون راست (کنار مشخصات) تصویر اول است
    const imgs = data.images.filter((im) => {
      const cy = (im.y0 + im.y1) / 2, cx = (im.x0 + im.x1) / 2;
      return cy >= top && cy < bottom && cx >= COLS.img1[0] * s && cx < COLS.img2[1] * s;
    }).map((im) => ({ ...im, col: (im.x0 + im.x1) / 2 < COLS.img2[0] * s ? 1 : 2 })).sort((x, y) => y.col - x.col);
    return {
      page: pageNo, name: nameLines.join(' '), sku: codes.sku, wholesale, priceText: a.raw, color, stock,
      description: [color ? `رنگ: ${color}` : '', ...spec].filter(Boolean).join('\n'),
      images: imgs, warning: warnings.join(' · '), band,
      raw: [`نام: ${nameLines.join(' ')}`, `کد: ${codes.sku}${codes.alt.length ? ' | ' + codes.alt.join(' | ') : ''}`, `رنگ: ${color}`, `موجودی: ${stock}`, `قیمت: ${a.raw}`, 'مشخصات:', ...spec].join('\n'),
    };
  });
}

/** آیا صفحه‌ی اول شبیه کاتالوگ گجت‌هوم است؟ (سرستون‌های جدول) */
export function looksLikeCatalog(data) {
  const top = data.items.filter((it) => it.cy < 200).map((it) => it.s).join(' ');
  return top.includes('قیمت') && top.includes('مشخصات');
}

/* ---------------- تصویر → فایل ---------------- */

/** داده‌ی خام pdf.js (RGB/RGBA/خاکستری ۱بیتی یا bitmap) را به PNG (اگر شفاف) یا JPEG با کیفیت اصلی تبدیل می‌کند. فقط مرورگر. */
export async function imageToBlob(img) {
  const c = document.createElement('canvas'); c.width = img.w; c.height = img.h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  let hasAlpha = false;
  if (img.bitmap) ctx.drawImage(img.bitmap, 0, 0);
  else if (img.data) {
    const n = img.w * img.h, rgba = new Uint8ClampedArray(n * 4), d = img.data;
    if (img.kind === 3) { rgba.set(d.subarray ? d.subarray(0, n * 4) : d); }
    else if (img.kind === 2) { for (let i = 0, j = 0; i < n; i++, j += 3) { rgba[i * 4] = d[j]; rgba[i * 4 + 1] = d[j + 1]; rgba[i * 4 + 2] = d[j + 2]; rgba[i * 4 + 3] = 255; } }
    else { const rowBytes = (img.w + 7) >> 3; for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) { const v = (d[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; const k = (y * img.w + x) * 4; rgba[k] = rgba[k + 1] = rgba[k + 2] = v; rgba[k + 3] = 255; } }
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { hasAlpha = true; break; }
    ctx.putImageData(new ImageData(rgba, img.w, img.h), 0, 0);
  } else return null;
  const type = hasAlpha ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((res) => c.toBlob(res, type, 0.95));
  return blob ? { blob, type, ext: hasAlpha ? 'png' : 'jpg' } : null;
}
