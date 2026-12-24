/* داشبورد مدیریتی (اپ ۳٫۰): فقط داده‌ی واقعی فروشگاه؛ چیزی ساخته یا حدس زده نمی‌شود.
   هر بخش مستقل بارگیری می‌شود تا خطای یکی بقیه را خراب نکند.
   منابع: /orders/stats، /orders/meta، /orders، /products، و (قالب ۴٫۱۴+) /stats برای نمودار و محصولات پربازدید. */
const office8=ctx=>import('./office8.js').then(m=>m.office8(ctx)).catch(e=>ctx.toast(e.message,'bad'));
import { customers, performancePanel, finance, campaigns } from './management.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const nf = new Intl.NumberFormat('fa-IR');
const num = (v) => nf.format(Math.round(+v || 0));
const pf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 });
const dayFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long' });
const rtf = new Intl.RelativeTimeFormat('fa', { numeric: 'auto' });
const reduce = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const SVG = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e; };

const RANGES = [['today', 'امروز'], ['week', '۷ روز'], ['month', '۳۰ روز']];
const RLBL = { today: 'خالص سفارش‌های پرداخت‌شده امروز', week: 'خالص سفارش‌های پرداخت‌شده ۷ روز اخیر', month: 'خالص سفارش‌های پرداخت‌شده ۳۰ روز اخیر' };
const SERIES = { today: '7', week: '7', month: '30' };

const D = {
  range: 'week', ord: null, ordErr: null, meta: null, pend: [], total: null, drafts: null,
  stats: null, statsErr: null, statsRange: '', loading: false, at: 0, shown: 0,
};
let host = null, C = null;

export function mountDashboard(el, ctx) {
  host = el; C = ctx;
  draw();
  if (!D.at || Date.now() - D.at > 45000) load();
}
export function refreshDashboard() { D.at = 0; D.statsRange=''; if (host && host.isConnected) load(); }

const safe = (route) => C.call(route).then((v) => ({ v }), (e) => ({ e }));

async function load() {
  if (D.loading || !C) return;
  D.loading = true; if (!D.ord && !D.ordErr) draw();
  if (C.woocommerce !== false) {
    const [os, om, pr, dr] = await Promise.all([
      safe('/bazar/v1/orders/stats'), safe('/bazar/v1/orders/meta'), safe('/bazar/v1/products?count_only=1'), safe('/bazar/v1/products?status=draft&count_only=1'),
    ]);
    D.ord = os.v || null; D.ordErr = os.e || null; D.meta = om.v || null;
    D.total = pr.v ? pr.v.total : null; D.drafts = dr.v ? dr.v.total : null;
    const cnt = (k) => (D.meta && D.meta.counts && D.meta.counts[k]) || 0;
    const lists = [];
    if (cnt('processing')) lists.push(safe('/bazar/v1/orders?status=processing'));
    if (cnt('bazar-request')) lists.push(safe('/bazar/v1/orders?status=bazar-request'));
    const got = await Promise.all(lists);
    D.pend = got.flatMap((g) => (g.v && g.v.items) || []).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 4);
  }
  D.at = Date.now(); D.loading = false; draw();
  loadSeries();
}

async function loadSeries() {
  if(D.ord?.series){D.stats={...D.stats,enabled:true,ready:true,series:D.ord.series};draw()}
  const r = SERIES[D.range];
  if (D.statsRange === r && (D.stats || D.statsErr)) return;
  const res = await safe('/bazar/v1/stats?range=' + r);
  if(SERIES[D.range]!==r)return;
  D.stats = D.ord?.series?{...res.v,enabled:true,ready:true,series:D.ord.series}:(res.v||null); D.statsErr = res.e || null; D.statsRange = r; draw();
}

/* ---------- ابزارها ---------- */
const friendly = (e) => (e && e.status === 404 ? 'آمار فروش به قالب بازار نسخه‌ی ۴٫۷ یا بالاتر نیاز دارد.' : e && e.status === 403 ? 'این کاربر اجازه‌ی دیدن آمار فروش را ندارد (نقش «مدیر» یا «مدیر فروشگاه» لازم است).' : (e && e.message) || 'دریافت آمار فروش انجام نشد.');
const cur = () => (D.ord && D.ord.currency) || (D.meta && D.meta.currency) || 'تومان';
const ago = (ts) => {
  const s = Math.max(0, Math.round(Date.now() / 1000 - ts));
  if (s < 60) return 'لحظاتی پیش';
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
};
function countUp(el, to, from) {
  if (reduce() || from === to) { el.textContent = num(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 650), e = 1 - (1 - k) ** 3;
    el.textContent = num(from + (to - from) * e);
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function smooth(pts) { // خم نرم از نقطه‌ها (Catmull-Rom → Bézier)
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const f = (v) => v.toFixed(1);
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}

/* ---------- بخش‌ها ---------- */
function chart() {
  const d = D.ord?.series?D.ord:D.stats; if(!d?.series)return null;
  const n = D.range === 'month' ? 30 : 7;
  const ser = (d.series || []).slice(-n), vals = ser.map((s) => +s.revenue || 0);
  if (ser.length < 2 || !vals.some((v) => v > 0)) return null;
  const W = 320, H = 96, top = 10, bot = 8, max = Math.max(...vals);
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * W, H - bot - (v / max) * (H - top - bot)]);
  const line = smooth(pts);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'dchart', role: 'img', 'aria-label': 'نمودار فروش روزانه' });
  const defs = sv('defs'), g = sv('linearGradient', { id: 'dgold', x1: 0, y1: 0, x2: 0, y2: 1 });
  g.append(sv('stop', { offset: 0, 'stop-color': '#72f7bf', 'stop-opacity': 0.3 }), sv('stop', { offset: 1, 'stop-color': '#72f7bf', 'stop-opacity': 0 }));
  defs.append(g);
  svg.append(defs, sv('path', { class: 'area', d: `${line}L${W},${H}L0,${H}Z` }), sv('path', { class: 'line', d: line, pathLength: 1 }));
  return svg;
}

function hero(after) {
  const kids = [];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'بازه‌ی زمانی' }, RANGES.map(([k, l]) => h('button', {
    type: 'button', 'data-range': k, class: D.range === k ? 'on' : '', 'aria-pressed': String(D.range === k),
    onclick: () => { if (D.range === k) return; D.range = k; draw(); if (SERIES[k] !== D.statsRange) loadSeries(); },
  }, l)));
  kids.push(seg);
  if (!D.ord && !D.ordErr) {
    kids.push(h('div', { class: 'sk', style: { height: '18px', width: '110px' } }), h('div', { class: 'sk', style: { height: '42px', width: '200px' } }), h('div', { class: 'sk', style: { height: '16px', width: '160px' } }));
    return h('section', { class: 'dhero', 'aria-busy': 'true' }, h('div', { class: 'dhero-top' }, kids), h('div', { style: { height: '20px' } }));
  }
  if (D.ordErr) return h('section', { class: 'dhero' }, h('div', { class: 'dhero-top' }, kids, h('div', { class: 'msg bad', role: 'alert', style: { margin: '0' } }, friendly(D.ordErr))), h('div', { style: { height: '16px' } }));
  const a = D.ord[D.range] || { count: 0, revenue: 0 };
  const b = h('b', { 'data-hero': '' }, num(a.revenue));
  after.push(() => { countUp(b, +a.revenue || 0, D.shown); D.shown = +a.revenue || 0; });
  kids.push(
    h('div', { class: 'dhero-lbl' }, RLBL[D.range]),
    h('div', { class: 'dhero-num' }, b, h('span', {}, cur())),
    h('div', { class: 'dhero-sub' },
      h('span', {}, h('b', {}, num(a.count)), ' سفارش'),
      a.count > 0 ? h('span', {}, 'میانگین هر سفارش ', h('b', {}, num(a.revenue / a.count))) : null));
  const c = D.range==='today'?null:chart();
  const out = [h('div', { class: 'dhero-top' }, kids)];
  if(c){
    const series=(D.ord?.series||D.stats.series).slice(D.range==='week'?-7:-30);
    const summary=h('output',{class:'point9'});
    const slider=h('input',{type:'range',min:0,max:series.length-1,value:series.length-1,dir:'ltr','aria-label':'روز نمودار فروش'});
    const day=()=>{const x=series[Number(slider.value)];summary.textContent=x.d+' · '+num(x.revenue)+' '+cur();slider.setAttribute('aria-valuetext',summary.textContent)};
    slider.oninput=day;day();
    c.onclick=e=>{const box=c.getBoundingClientRect();slider.value=String(Math.round((e.clientX-box.left)/box.width*(series.length-1)));day()};
    out.push(c,h('div',{class:'slider9'},slider,summary));
  }
  if (D.ord.truncated) out.push(h('p', { class: 'dnote' }, 'تعداد سفارش‌ها زیاد است؛ این آمار تقریبی است.'));
  else if (!c) out.push(h('div', { style: { height: '16px' } }));
  return h('section', { class: 'dhero' }, out);
}

function attention() {
  const cnt = (k) => (D.meta && D.meta.counts && D.meta.counts[k]) || 0;
  const rows = [];
  const add = (hot, ic, title, sub, n, go) => rows.push(h('button', { type: 'button', class: 'drow' + (hot ? ' hot' : ''), onclick: go },
    h('span', { class: 'mi' }, icon(ic, 20)), h('span', { class: 'mt' }, h('b', {}, title), h('small', {}, sub)),
    h('span', { class: 'dpill' }, num(n)), h('span', { class: 'chev' }, icon('back', 18))));
  if (cnt('bazar-request')) add(true, 'send', 'درخواست خرید', 'منتظر تأیید یا رد شما', cnt('bazar-request'), () => C.go('orders', { status: 'bazar-request' }));
  if (cnt('processing')) add(true, 'receipt', 'سفارش در حال پردازش', 'آماده‌ی بسته‌بندی و ارسال', cnt('processing'), () => C.go('orders', { status: 'processing' }));
  if (cnt('on-hold')) add(false, 'clock', 'سفارش در انتظار بررسی', 'پرداخت یا موجودی هنوز تأیید نشده', cnt('on-hold'), () => C.go('orders', { status: 'on-hold' }));
  if (D.drafts) add(false, 'file', 'محصول پیش‌نویس', 'هنوز در فروشگاه منتشر نشده', D.drafts, () => C.go('products'));
  return [
    h('div', { class: 'dsec' }, h('h2', {}, 'نیازمند رسیدگی')),
    rows.length ? h('div', { class: 'dgroup', 'data-attn': '' }, rows)
      : h('div', { class: 'dgroup' }, h('div', { class: 'dok' }, icon('check', 20), 'همه‌چیز مرتب است؛ موردی برای رسیدگی نیست.')),
  ];
}

function shortcuts() {
  const wc = C.woocommerce !== false;
  const items = [
    wc ? ['plus', 'محصول جدید', () => C.go('products', { action: 'new' })] : null,
    wc ? ['file', 'ورود از PDF', () => C.go('products', { action: 'import' })] : null,
    wc ? ['receipt', 'سفارش‌ها', () => C.go('orders')] : null,
    ['palette', 'ظاهر قالب', () => C.go('look')],
  ].filter(Boolean);
  return h('div', { class: 'dshort', 'data-short': '' }, items.map(([ic, l, go]) => h('button', { type: 'button', onclick: go }, h('span', { class: 'mi' }, icon(ic, 24)), l)));
}

function latest() {
  if (!D.pend.length) return null;
  return [
    h('div', { class: 'dsec' }, h('h2', {}, 'آخرین سفارش‌های در انتظار'), h('button', { type: 'button', class: 'dlink', onclick: () => C.go('orders') }, 'همه‌ی سفارش‌ها')),
    h('div', { class: 'dgroup', 'data-latest': '' }, D.pend.map((o) => h('button', { type: 'button', class: 'drow', 'data-oid': o.id, onclick: () => C.go('orders', { id: o.id }) },
      h('span', { class: 'mi' }, icon('receipt', 20)),
      h('span', { class: 'mt' }, h('b', {}, o.customer || ('سفارش ' + num(o.id))), h('small', {}, `#${num(o.id)} · ${num(o.items_count)} کالا · ${ago(o.ts)}`)),
      h('span', { class: 'dv' }, num(o.total), h('small', {}, o.currency || cur())),
      h('span', { class: 'chev' }, icon('back', 18))))),
  ];
}

function tiles() {
  const tile = (ic, label, val, em, go) => h('button', { type: 'button', class: 'dtile', onclick: go }, icon(ic, 22), h('small', {}, label), h('b', {}, val), em ? h('em', {}, em) : null);
  const out = [];
  if (C.woocommerce !== false && D.total != null) out.push(tile('box', 'محصولات', num(D.total), D.drafts==null?'تعداد پیش‌نویس در دسترس نیست':D.drafts ? `${num(D.drafts)} پیش‌نویس` : 'بدون پیش‌نویس', () => C.go('products')));
  if (D.ord) out.push(tile('bag', 'سفارش‌های امروز', num(D.ord.today.count), D.ord.today.revenue ? `${num(D.ord.today.revenue)} ${cur()}` : 'هنوز فروشی ثبت نشده', () => C.go('orders')));
  const t = D.stats && D.stats.enabled && D.stats.ready ? D.stats.totals : null;
  if (t) {
    out.push(tile('eye', 'بازدیدکننده', num(t.visitors), `${num(t.views)} بازدید صفحه`, () => C.go('stats')));
    const conv = t.sessions > 0 ? (t.placed / t.sessions) * 100 : 0;
    out.push(tile('trend', 'نرخ تبدیل', pf.format(conv) + '٪', `${num(t.placed)} سفارش از ${num(t.sessions)} بازدید`, () => C.go('stats')));
  }
  return out.length ? [h('div', { class: 'dsec' }, h('h2', {}, 'نگاه کلی فروشگاه')), h('div', { class: 'dtiles', 'data-tiles': '' }, out)] : null;
}

function top() {
  const d = D.stats;
  if (D.statsErr) {
    const msg = D.statsErr.status === 404 ? 'برای نمودار فروش و محصولات پربازدید، قالب بازار را به نسخه‌ی ۴٫۱۴ یا بالاتر به‌روز کنید.' : D.statsErr.status === 403 ? null : 'آمار بازدید فعلاً دریافت نشد؛ بعداً دوباره تلاش کنید.';
    return msg ? h('div', { class: 'dhint', role: 'note', 'data-hint': '' }, msg) : null;
  }
  if (!d) return null;
  if (!d.enabled) return h('div', { class: 'dhint', role: 'note', 'data-hint': '' }, 'ثبت آمار بازدید خاموش است. از «بیشتر ← ظاهر فروشگاه ← آمار بازدید» روشنش کنید تا نمودار و محصولات پربازدید اینجا بیایند.');
  if (!d.ready) return h('div', { class: 'dhint', role: 'note', 'data-hint': '' }, 'جدول آمار هنوز ساخته نشده؛ یک بار سایت را (بدون ورود مدیر) باز کنید و داشبورد را تازه کنید.');
  const ps = (d.products || []).slice(0, 5);
  if (!ps.length) return null;
  return [
    h('div', { class: 'dsec' }, h('h2', {}, 'محصولات پربازدید'), h('button', { type: 'button', class: 'dlink', onclick: () => C.go('stats') }, 'آمار کامل')),
    h('div', { class: 'dcard', 'data-top': '' }, h('div', { class: 'slist' }, ps.map((p, i) => h('div', { class: 'srow' },
      h('span', { class: 'srank' }, num(i + 1)),
      h('div', { class: 'sname' }, h('a', { href: p.url, target: '_blank', rel: 'noopener' }, p.name), h('small', {}, `${num(p.views)} بازدید · ${num(p.adds)} افزودن به سبد`)))))),
  ];
}

function draw() {
  if (!host || !host.isConnected) return;
  const after = [];
  const wc = C.woocommerce !== false;
  try{document.body.classList.toggle('dark9',localStorage.getItem('sg9-night')==='1')}catch{}
  const head = h('div', { class: 'dgreet' },
    h('div', {}, h('h1', {}, dayFmt.format(new Date()))),
    h('button',{type:'button',class:'iconbtn','aria-label':'روشنایی داشبورد',onclick:()=>{
      const active=document.body.classList.toggle('dark9');try{localStorage.setItem('sg9-night',active?'1':'0')}catch{}
    }},'◐'),
    h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'تازه‌سازی داشبورد', onclick: refreshDashboard }, icon('refresh', 20)));
  const body = wc
    ? [hero(after),h('div',{class:'dshort quick9'},[['build','palette','صفحه‌ساز'],['story','image','استوری'],['helper','wand','سان‌یار'],['view','store','فروشگاه']].map(([key,ic,label])=>h('button',{type:'button',onclick:()=>C.tools9(key)},h('span',{class:'mi'},icon(ic,23)),label))), h('div',{class:'ops-nav dash-actions'},
        h('button',{class:'btn',onclick:()=>import('./festival93.js').then(m=>m.festival93(C)).catch(e=>C.toast(e.message,'bad'))},'🎁 جشنواره و گردونه'),
        h('button',{class:'btn',onclick:C.alerts},icon('bell',18),'تنظیم اعلان‌ها'),
        h('button',{class:'btn',onclick:()=>performancePanel(C)},icon('chart',18),'سود و موجودی'),
        h('button',{class:'btn',onclick:()=>customers(C)},icon('bag',18),'مشتریان'),
        h('button',{class:'btn',onclick:()=>office8(C)},icon('store',18),'ابزارهای فروشگاه'),
        h('button',{class:'btn',onclick:()=>finance(C)},icon('chart',18),'دفتر مالی'),
        h('button',{class:'btn',onclick:()=>campaigns(C)},icon('store',18),'کمپین تخفیف')), ...attention(), shortcuts(), ...(latest() || []), ...(tiles() || []), ...[].concat(top() || [])]
    : [h('div', { class: 'msg warn' }, 'ووکامرس روی این سایت فعال نیست؛ آمار فروش و سفارش‌ها در دسترس نیست.'), shortcuts()];
  host.replaceChildren(h('div', { class: 'dash', 'data-dash': '' }, head, ...body.filter(Boolean)));
  after.forEach((fn) => fn());
}
