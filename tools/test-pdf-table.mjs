// تست استخراج‌گر جدول کاتالوگ روی PDF واقعی (tools/fixtures) با داده‌ی مرجع مستقل (make-pdf-truth.py).
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { readPage, parsePage, looksLikeCatalog, repairPersian } from '../app/js/pdf-table.js';

const root = new URL('./fixtures/', import.meta.url);
const truth = JSON.parse(fs.readFileSync(new URL('gajethome-truth.json', root), 'utf8'));
const pdfjs = await import('file://' + (process.env.PDFJS || '/opt/npm-tools/node_modules/pdfjs-dist/legacy/build/pdf.mjs'));
const pdf = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(new URL('gajethome-porodo.pdf', root))), useSystemFonts: true, verbosity: 0 }).promise;

const rows = []; let formatOk = false;
for (let p = 1; p <= pdf.numPages; p++) {
  const data = await readPage(await pdf.getPage(p), pdfjs.OPS);
  if (p === 1) formatOk = looksLikeCatalog(data);
  rows.push(...parsePage(data, p));
}
const FA = /[\u0600-\u06FF]/;
const faTokens = (s) => s.split(/[\s:؛،,()/|]+/).filter((t) => FA.test(t) && !/[\d۰-۹]/.test(t));
const sub = (a, b) => { const m = new Map(); for (const c of b) m.set(c, (m.get(c) || 0) + 1); for (const c of a) { if (!m.get(c)) return false; m.set(c, m.get(c) - 1); } return true; };
// علائم عربی (٪، ً، ؟ …) را کنار می‌گذاریم؛ دو استخراج‌گر در آن‌ها فرق دارند
const clean = (s) => s.replace(/[\u0600-\u061F\u064B-\u065F\u066A-\u066D\u06D4]/g, '');
// نسبت حروف مرجع که در متن ما دیده می‌شود (طولانی‌ترین زیردنباله، با برنامه‌ریزی پویا روی رشته‌های کوتاه)
function lcsRatio(a, b) {
  if (!b.length) return 1;
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) { const cur = [0]; for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; }
  return prev[b.length] / b.length;
}
const normSku = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').split('');

let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };
const bad = { price: [], sku: [], img: [], name: [], specs: [] }; const specStats = [];

truth.forEach((tr, i) => {
  const r = rows[i]; if (!r) return;
  if ((r.wholesale === '' ? null : r.wholesale) !== tr.price) bad.price.push([i, tr.price_text, r.wholesale]);
  if (!sub(normSku(r.sku), normSku(tr.code_text)) || r.sku.length < 3) bad.sku.push([i, tr.code_text, r.sku]);
  const ok = r.images.length === tr.images.length && r.images.every((im, k) => im.col === tr.images[k].col && im.w === tr.images[k].w && im.h === tr.images[k].h && im.data);
  if (!ok) bad.img.push([i, tr.images.map((x) => x.col + ':' + x.w), r.images.map((x) => x.col + ':' + x.w)]);
  // ترتیب حروف فارسی بدون فاصله مقایسه می‌شود (pdfminer و pdf.js در فاصله‌ی بین تکه‌های هم‌خط فرق دارند، نه در ترتیب)
  const nm = faTokens(r.name).join(''), tn = tr.name_fa.join(''); if (nm !== tn) bad.name.push([i, tn, nm]);
  // مشخصات: متن بلند بعضی ردیف‌ها از سلول بیرون می‌زند و مرجع (برش با مختصات) آن را به ردیف همسایه می‌دهد؛ پس مرجع را
  // «ردیف قبل + خودش + ردیف بعد» می‌گیریم و می‌خواهیم متن ما کامل داخل آن باشد و حداقل ۸۵٪ متن مرجع همان ردیف را بپوشاند.
  const sp = clean(faTokens(r.description.replace(/^رنگ:.*\n?/, '')).join(''));
  const around = clean([truth[i - 1], tr, truth[i + 1]].filter(Boolean).map((q) => q.specs_fa.join('')).join('|'));
  const own = clean(tr.specs_fa.join(''));
  const cover = own.length ? lcsRatio(sp, own) : 1;          // چه کسری از متن مرجع همین ردیف را داریم
  const inside = sp.length ? lcsRatio(own + around.replace(/\|/g, ''), sp) : 1; // چه کسری از متن ما در مرجع (و همسایه‌ها) هست
  specStats.push([cover, inside]);
  if (inside < 0.9 || cover < 0.75) bad.specs.push([i, `پوشش ${cover.toFixed(2)} / داخل مرجع ${inside.toFixed(2)}`, sp.slice(0, 40)]);
});
console.log(`ردیف‌ها: ${rows.length}/${truth.length} | قالب شناخته شد: ${formatOk}`);
for (const k of Object.keys(bad)) console.log(`  ناهماهنگ ${k}: ${bad[k].length}`, bad[k].slice(0, 3).map((x) => JSON.stringify(x)).join(' ; '));

await t('صفحه‌ی اول به‌عنوان کاتالوگ گجت‌هوم شناخته می‌شود', () => assert.equal(formatOk, true));
await t('تعداد ردیف هر صفحه با مرجع برابر است (۱۱۱ محصول)', () => {
  assert.equal(rows.length, truth.length);
  const by = (a) => a.reduce((m, x) => ((m[x.page] = (m[x.page] || 0) + 1), m), {});
  assert.deepEqual(by(rows), by(truth));
});
await t('قیمت: همه‌ی ۸۸ قیمت عددی دقیق؛ ۲۳ مورد call/N/A خالی با هشدار', () => {
  assert.deepEqual(bad.price, []);
  const blanks = rows.filter((r) => r.wholesale === ''); assert.equal(blanks.length, 23);
  assert.ok(blanks.every((r) => /قیمت در PDF/.test(r.warning)));
});
await t('SKU: همه‌ی ردیف‌ها کد معتبر دارند و از سلول کد همان ردیف‌اند', () => assert.deepEqual(bad.sku, []));
await t('تصاویر: تعداد، ستون و اندازه‌ی اصلی هر ردیف با مرجع برابر؛ اولی ستون راست', () => {
  assert.deepEqual(bad.img, []);
  assert.equal(rows.filter((r) => r.images.length === 2).length, 89); assert.equal(rows.filter((r) => r.images.length === 1).length, 22);
  assert.ok(rows.every((r) => r.images.length < 2 || r.images[0].col === 2));
});
await t('هیچ تصویری به دو محصول وصل نشده و هیچ تصویر ردیفی گم نشده', () => {
  const seen = new Set(); let total = 0;
  for (const r of rows) for (const im of r.images) { const k = `${r.page}:${Math.round(im.x0)}:${Math.round(im.y0)}`; assert.ok(!seen.has(k), 'تکراری ' + k); seen.add(k); total++; }
  assert.equal(total, truth.reduce((a, x) => a + x.images.length, 0));
});
await t('نام: ترتیب حروف فارسی هر ردیف با لایه‌ی متن PDF (اصلاح‌شده) یکی است', () => assert.deepEqual(bad.name, []));
await t('مشخصات: متن هر ردیف داخل مرجع است و دست‌کم ۷۵٪ مرجع همان ردیف را می‌پوشاند', () => {
  assert.deepEqual(bad.specs, []);
  const avg = (k) => specStats.reduce((a, s) => a + s[k], 0) / specStats.length;
  console.log(`   میانگین پوشش ${avg(0).toFixed(3)} | میانگین «داخل مرجع» ${avg(1).toFixed(3)}`);
  assert.ok(avg(0) > 0.95 && avg(1) > 0.97);
});
await t('اصلاح حروف جابه‌جا: واژه‌های شناخته‌شده درست و واژه‌های سالم دست‌نخورده', () => {
  const Z = '\u200c';
  const cases = {
    'ظرفیت ۱۰ مییلآمپرساعت': 'ظرفیت ۱۰ میلی' + Z + 'آمپرساعت', 'مییل آمپر': 'میلی آمپر', 'کابل داخیل': 'کابل داخلی', 'اعالمشده': 'اعلام' + Z + 'شده',
    'رنگ: مشیک / سبز / نار نجی': 'رنگ: مشکی / سبز / نارنجی', 'خایک': 'خاکی', 'ابی / صورتی': 'آبی / صورتی', 'نقره ایی': 'نقره' + Z + 'ای',
    'طوالنی': 'طولانی', 'فوالد ضد زنگ': 'فولاد ضد زنگ', 'باال': 'بالا', 'الیف استایل': 'لایف استایل', 'سوالر': 'سولار', 'بینالملیل': 'بین' + Z + 'المللی',
    // واژه‌های سالم نباید تغییر کنند
    'حالت اتصال دیجیتال استیل موبایل قالب بالش پاسکال یخچال بزرگسال اورجینال فوقالعاده کیلوپاسکال': 'حالت اتصال دیجیتال استیل موبایل قالب بالش پاسکال یخچال بزرگسال اورجینال فوقالعاده کیلوپاسکال',
  };
  for (const [a, b] of Object.entries(cases)) assert.equal(repairPersian(a), b, a);
  assert.equal(repairPersian('کابل داخیل و کابل داخیل ۵ و مییل و مییل'), 'کابل داخلی و کابل داخلی ۵ و میلی و میلی', 'همه‌ی تکرارها');
  assert.equal(repairPersian(repairPersian('مییلآمپر داخیل')), repairPersian('مییلآمپر داخیل'), 'idempotent');
});
console.log(`\n${n} tests passed`);
