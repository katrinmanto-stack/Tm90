import './prizes96.js';
import { h, $, mount, toast, debounce } from './dom.js';
import { icon } from './icons.js';
import { loadConn, saveConn, clearConn, connect, call, uploadImage } from './api.js';
import { renderField, presetsBlock, paletteStrip } from './fields.js';
import { builder9,studio9 } from './studio9.js';
import { resetCategories95,openEdit, invalidate9, mountProducts, saveCurrent, isDirty, startNewProduct, startPdfImport } from './products.js';
import { mountOrders, startOrderWatch, reloadOrders, isOrderDirty, presetOrders, openOrder } from './orders.js';
import { mountStats } from './stats.js';
import { mountDashboard, refreshDashboard } from './dashboard.js';
import { timer92,stop92 } from './watch92.js';
import { syncBg,disableBg } from './bgcheck.js';
import { openNotifications, openNotifySettings, refreshBell } from './notify.js';
const openStudio=(...args)=>import('./photo.js').then(m=>m.openStudio(...args)).catch(e=>toast(e.message,'bad'));

import { historyPanel } from './management.js';
const APP_VERSION = '10.0.0-beta.1';
function showHistory() {
  if (S.busy || isDirty() || isOrderDirty()) return toast('ابتدا ویرایش جاری را تمام کنید.', 'warn');
  historyPanel(prodCtx(), values => {
    if (dirtyKeys().length && !confirm('نسخهٔ انتخابی جایگزین پیش‌نویس فعلی شود؟')) return;
    S.values = clone(S.base);
    for (const key of Object.keys(S.base)) {
      if (Object.prototype.hasOwnProperty.call(values, key)) S.values[key] = values[key];
    }
    setTab('look');
    if (dirtyKeys().length) reviewChanges();
    else toast('این نسخه با تنظیمات فعلی یکسان است.');
  });
}
const root = $('#app');
const clone = (x) => JSON.parse(JSON.stringify(x));
import { same, reconcile } from './changes.js';
const wide = () => matchMedia('(min-width:1000px)').matches;

const S = {
  conn: null, schema: null, fields: new Map(), base: {}, values: {}, site: {},
  group: null, tab: 'home', busy: false, previewOpen: false, device: 'mobile', previewUrl: '', previewTimer: 0, install: null,
};

/* ================= کمکی‌های وضعیت ================= */
const dirtyKeys = () => Object.keys(S.values).filter((k) => !same(S.values[k], S.base[k]));
function payload(keys) {
  const o = {};
  for (const k of keys) { const f = S.fields.get(k); const v = S.values[k]; o[k] = f && f.type === 'image' ? (v && v.id) || 0
    : f && f.type === 'banners' ? (v || []).filter((b) => b.img && b.img.id).map((b) => ({ img: b.img.id, link: b.link, alt: b.alt, on: b.on }))
    : v; }
  return o;
}
function setSchemaAndValues(schema, values, site) {
  S.schema = schema; S.fields = new Map(schema.fields.map((f) => [f.key, f]));
  S.base = clone(values); S.values = clone(values); S.site = site || S.site;
  if (!S.group || !schema.groups.some((g) => g.id === S.group)) S.group = schema.groups[0].id;
}
function setValue(key, v) {
  S.values[key] = v;
  updateBar();
  if (key.startsWith('color_')) refreshColorExtras();
  schedulePreview();
}

/* ================= صفحه‌ی اتصال ================= */
function viewConnect(prefill = {}, error = '') {
  const site = h('input', { class: 'in ltr', dir: 'ltr', type: 'text', inputmode: 'url', placeholder: 'https://sungold.ir', autocomplete: 'url', required: true });
  const user = h('input', { class: 'in ltr', dir: 'ltr', type: 'text', placeholder: 'admin', autocomplete: 'username', required: true });
  const pass = h('input', { class: 'in ltr', dir: 'ltr', type: 'password', placeholder: 'xxxx xxxx xxxx xxxx xxxx xxxx', autocomplete: 'current-password', required: true });
  site.value = prefill.site || ''; user.value = prefill.user || '';
  let recent=[];
  try{recent=JSON.parse(localStorage.getItem('sg91.profiles')||'[]').filter(p=>p&&typeof p.site==='string'&&typeof p.user==='string').slice(0,6)}catch{recent=[]}
  const msg = h('div', { class: 'msg bad', role: 'alert', hidden: !error }, error);
  const btn = h('button', { class: 'btn primary lg', type: 'submit' }, 'اتصال به فروشگاه');
  const lab = (t, el) => h('label', { class: 'field' }, h('span', { class: 'lbl' }, t), el);

  const form = h('form', { class: 'card connect', novalidate: true },
    h('h1', {}, 'اتصال به فروشگاه'),
    h('p', { class: 'sub' }, 'آدرس سایت و رمز برنامه‌ی وردپرس را وارد کنید. رمز فقط روی همین دستگاه ذخیره می‌شود.'),
    recent.length?h('div',{class:'ops-nav'},recent.map(p=>h('button',{type:'button',class:'btn ghost sm',onclick:()=>{site.value=p.site;user.value=p.user;pass.value='';pass.focus()}},p.site+' · '+p.user)),
      h('button',{class:'btn ghost sm',type:'button',onclick:()=>{try{localStorage.removeItem('sg91.profiles')}catch{}viewConnect() }},'پاک کردن فهرست')):null,
    lab('آدرس سایت', site), lab('نام کاربری مدیر', user), lab('رمز برنامه (Application Password)', pass), msg, btn,
    h('details', { class: 'how' },
      h('summary', {}, 'رمز برنامه را از کجا بسازم؟'),
      h('ol', {},
        h('li', {}, 'وارد پیشخوان وردپرس شوید: کاربران ← پروفایل شما.'),
        h('li', {}, 'پایین صفحه، بخش «رمزهای عبور برنامه» را پیدا کنید و نامی مثل Sungold App بنویسید.'),
        h('li', {}, 'روی «افزودن» بزنید و رمز نمایش‌داده‌شده را همین‌جا بچسبانید.')),
      h('p', { class: 'help' }, 'سایت باید HTTPS داشته باشد و قالب بازار (نسخه‌ی ۴) فعال باشد.')));

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); msg.hidden = true; btn.disabled = true; btn.classList.add('busy'); btn.textContent = 'در حال اتصال…';
    try {
      const { conn, ping, data } = await connect(site.value, user.value, pass.value);
      const schema = await call(conn, '/bazar/v1/schema');
      saveConn(conn); S.conn = conn;
      try{localStorage.setItem('sg91.profiles',JSON.stringify([{site:conn.site,user:conn.user},...recent.filter(p=>p.site!==conn.site||p.user!==conn.user)].slice(0,6)))}catch{}
      setSchemaAndValues(schema, data.values, { name: ping.name, version: ping.version, url: conn.site, woocommerce: ping.woocommerce, nav_defaults: (data.site && data.site.nav_defaults) || [] });
      viewMain();
    } catch (err) {
      msg.textContent = err.message; msg.hidden = false;
    } finally { btn.disabled = false; btn.classList.remove('busy'); btn.textContent = 'اتصال به فروشگاه'; }
  });

  mount(root, h('div', { class: 'welcome' },
    h('img',{src:'icons/icon-192.png',class:'sg-welcome-art',width:88,height:88,alt:''}),
    h('div', { class: 'welcome-t' }, h('b', {}, 'Sungold'), h('span', {}, 'پنل مدیریت فروشگاه')), form));
}

/* ================= صفحه‌ی اصلی اپ ================= */
let frame, pvbox, pvwrap, pvstate, colorExtras;

function viewMain() {
  const appbar = h('header', { class: 'appbar' },
    h('img',{src:'icons/icon-192.png',class:'sg-brandmark',width:34,height:34,alt:''}),
    h('div', { class: 'ttl' }, h('b', {}, S.site.name || 'Sungold'), h('small', { id: 'sub' }, TITLES[S.tab] || '')),
    h('button', { class: 'iconbtn light bell', type: 'button', 'data-bell': '', onclick: () => openNotifications(notifyCtx()), 'aria-label': 'اعلان‌ها' }, icon('bell')),
    h('button', { class: 'iconbtn light', type: 'button', onclick: openSettings, 'aria-label': 'تنظیمات اتصال' }, icon('gear')));

  frame = h('iframe', { id: 'pvframe', title: 'پیش‌نمایش سایت', sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups', referrerpolicy: 'no-referrer' });
  frame.addEventListener('load', () => setPvState(''));
  pvwrap = h('div', { id: 'pvwrap', class: 'pvwrap' }, frame);
  pvstate = h('div', { class: 'pv-state', role: 'status' });
  pvbox = h('div', { id: 'pvbox', class: 'pvbox' }, pvwrap, pvstate);
  new ResizeObserver(fit).observe(pvbox);

  const dev = (name, label, ic) => h('button', { type: 'button', 'data-dev': name, class: S.device === name ? 'on' : '', 'aria-label': label,
    onclick: () => { S.device = name; document.querySelectorAll('[data-dev]').forEach((b) => b.classList.toggle('on', b.dataset.dev === name)); fit(); } }, icon(ic, 20));
  const pane = h('section', { class: 'pane', id: 'pane', 'aria-label': 'پیش‌نمایش' },
    h('div', { class: 'pane-h' },
      h('b', {}, 'پیش‌نمایش زنده'),
      h('div', { class: 'seg tiny' }, dev('mobile', 'موبایل', 'phone'), dev('desktop', 'دسکتاپ', 'monitor'), dev('both','هم‌زمان','layout')),
      h('div', { class: 'pane-a' },
        h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'بازخوانی', onclick: () => schedulePreview(true) }, icon('refresh', 20)),
        h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'باز کردن در تب جدید', onclick: () => S.previewUrl && window.open(S.previewUrl, '_blank', 'noopener') }, icon('external', 20)),
        h('button', { class: 'iconbtn only-narrow', type: 'button', 'aria-label': 'بستن', onclick: closePreview }, icon('close', 20)))),
    pvbox,
    h('p', { class: 'pane-f' }, 'اگر پیش‌نمایش خالی ماند، سایت نمایش در فریم را مسدود کرده؛ از دکمه‌ی «باز کردن در تب جدید» استفاده کنید.'));

  mount(root,
    h('div', { class: 'shell' },
      h('div', { class: 'col' }, appbar, h('nav', { class: 'groups', id: 'groups', 'aria-label': 'بخش‌های تنظیمات' }), h('main', { class: 'form', id: 'form' })),
      pane),
    h('div', { class: 'bar', id: 'bar' }), dockNav());
  drawGroups(); renderForm(); updateBar();
  if (fullTab(S.tab)) setTab(S.tab); else if (wide()) schedulePreview(true);
  watchOrders(); startNotify();
}

/* ---------- تب‌های اصلی: ظاهر قالب | محصولات ---------- */
const prodCtx = () => ({ profile91:JSON.stringify([S.conn.site,S.conn.user]), badge: (n) => setOrderBadge(n), call: (route, opts) => call(S.conn, route, opts), upload: (f) => uploadImage(S.conn, f), toast, studio: (file, onUse) => openStudio({ toast }, file, { onUse }), siteName: S.site.name, siteUrl: S.site.url, woocommerce: S.site.woocommerce !== false });
const TITLES = { home: 'داشبورد', orders: 'سفارش‌ها', products: 'محصولات', look: 'ظاهر فروشگاه', banners: 'بنرها', stats: 'آمار بازدید' };
const MORE = ['look', 'banners', 'stats'];
function dockNav() {
  const t = (id, label, ic) => h('button', { type: 'button', 'data-tab': id, class: S.tab === id ? 'on' : '', 'aria-current': S.tab === id ? 'page' : 'false', onclick: () => setTab(id) }, icon(ic, 24), label);
  return h('nav', { class: 'dock', 'aria-label': 'بخش‌های اپ' },
    t('home', 'داشبورد', 'dashboard'), t('orders', 'سفارش‌ها', 'receipt'), t('products', 'محصولات', 'box'),
    h('button', { type: 'button', 'data-more': '', class: MORE.includes(S.tab) ? 'on' : '', 'aria-haspopup': 'dialog', onclick: openMore }, icon('more', 24), 'بیشتر'));
}
function openMore() {
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', esc); sheet.remove(); };
  const row = (attrs, ic, title, sub, go) => h('button', { type: 'button', ...attrs, onclick: go },
    h('span', { class: 'mi' }, icon(ic, 20)), h('span', { class: 'mt' }, h('b', {}, title), h('small', {}, sub)), h('span', { class: 'chev' }, icon('back', 18)));
  const tab = (id, ic, title, sub) => row({ 'data-tab': id }, ic, title, sub, () => { close(); setTab(id); });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'بخش‌های بیشتر', onclick: (e) => { if (e.target === sheet) close(); } },
    h('div', { class: 'sheet-c card' },
      h('div', { class: 'sheet-h' }, h('h2', {}, 'بیشتر'), h('button', { class: 'iconbtn', type: 'button', onclick: close, 'aria-label': 'بستن' }, icon('close'))),
      h('div', { class: 'menu' },
        row({}, 'palette', 'صفحه‌ساز خانه', 'چیدمان و نمایش بخش‌ها', () => {
          close(); S.group='home'; setTab('look');
          requestAnimationFrame(()=>document.querySelector('[data-key="home_sections"]')?.scrollIntoView({block:'center'}));
        }),
        row({}, 'undo', 'تاریخچه و بازیابی', 'مرور ۱۰ نسخهٔ اخیر ظاهر', () => { close(); showHistory(); }),
        tab('look', 'palette', 'ظاهر فروشگاه', 'رنگ، فونت، هدر، فوتر و منوها'),
        tab('banners', 'image', 'بنرها', 'اسلایدر و بنرهای صفحه‌ی اصلی'),
        tab('stats', 'chart', 'آمار بازدید', 'بازدید، سبد خرید و منابع ورود'),
        row({ 'data-notify-settings': '' }, 'bell', 'تنظیمات اعلان', 'دریافت مستقیم، ساعات سکوت و صدای فروش', () => { close(); openNotifySettings(notifyCtx()); }),
        row({ 'data-settings': '' }, 'gear', 'اتصال و ابزارها', S.conn.site.replace(/^https?:\/\//, ''), () => { close(); openSettings(); }))));
  document.addEventListener('keydown', esc);
  document.body.append(sheet);
}
/* پرش از داشبورد به بخش‌ها: وضعیت سفارش، یک سفارش مشخص، یا «محصول جدید / ورود از PDF» */
function navigate(tab, o = {}) {
  if (tab === 'orders') presetOrders({ status: o.status || '' });
  setTab(tab);
  if (tab === 'orders' && o.id) openOrder(o.id);
  if (tab === 'products') { if (o.action === 'new') startNewProduct(); else if (o.action === 'import') startPdfImport(); }
}
function syncTabs() {
  document.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === S.tab; b.classList.toggle('on', on); if (b.closest('.dock')) b.setAttribute('aria-current', on ? 'page' : 'false'); });
  const more = document.querySelector('[data-more]'); if (more) more.classList.toggle('on', MORE.includes(S.tab));
  const sub = $('#sub'); if (sub) sub.textContent = TITLES[S.tab] || '';
}
const fullTab = (t) => t === 'home' || t === 'products' || t === 'orders' || t === 'stats';
function tools9(mode){
 if(S.busy||isDirty()||isOrderDirty())return toast('اول ویرایش جاری را تمام کنید.','warn');
 if(mode==='wheel'||mode==='prizes'){
  S.group='engage';setTab('look');
  const box=document.querySelector('.p96-box');
  if(mode==='prizes'&&box)box.querySelector('.p96-main')?.click();
  else document.querySelector('[data-key="wheel_on"]')?.scrollIntoView({block:'center'});
  return
 }
 if(mode==='build'){S.group='home';setTab('look');return}
 if(mode==='view'){window.open(S.conn.site,'_blank','noopener');return}
 if(mode==='story'&&(!S.fields.has('sg8_stories')||!S.fields.has('sg8_ids')))return toast('قالب فروشگاه را به‌روز کنید.','warn');
 const account=S.conn;
 studio9({...prodCtx(),call:(route,opts)=>call(account,route,opts),ids:S.values.sg8_ids,go:navigate,
   edit:id=>{if(S.conn!==account||isDirty())return;setTab('products');openEdit(id)},
   invalidate:invalidate9,
   stage:ids=>{
    if(S.conn!==account)return;
    S.group='home';setValue('sg8_ids',ids.join(','));setValue('sg8_stories',true);
    setTab('look');toast('فهرست در پیش‌نویس است. برای ویدئو تنظیم نمایش رسانه را هم بررسی کنید.');
   }
 },mode);
}
const dashCtx = () => ({ ...prodCtx(), go: navigate,tools9,history:showHistory,resetCats:resetCategories95,fields:S.schema.fields,
 jump:f=>{
  if(S.busy||isDirty()||isOrderDirty())return toast('ویرایش جاری را تمام کنید.','warn');
  S.group=f.group;setTab('look');
  requestAnimationFrame(()=>{
    const target=[...document.querySelectorAll('[data-key]')].find(x=>x.dataset.key===f.key);
    if(target){target.scrollIntoView({block:'center'});target.animate?.([{background:'#f7dc9f'},{background:'transparent'}],1300)}
  });
 },alerts:()=>openNotifySettings(notifyCtx()) });
/* ---- اعلان‌ها: مرکز اعلان و پایش مستقیم ---- */
const notifyCtx = () => ({ ...prodCtx(), conn: S.conn, go: navigate, open: openTarget });
function openTarget(ref) {
  if(isDirty()||isOrderDirty()||S.busy)return toast('ابتدا ویرایش جاری را تمام کنید. اعلان در مرکز اعلان‌هاست.','warn');
  if(ref?.tab==='home')return setTab('home');
  if (ref && ref.tab === 'orders') navigate('orders', { id: ref.id });
  else if(ref?.tab==='products'){navigate('products');if(+ref.id)openEdit(+ref.id)}
  else if (ref && ref.tab === 'reviews') {
    toast('مدیریت دیدگاه‌ها فعلاً در پیشخوان وردپرس باز می‌شود.');
    window.open(S.conn.site + '/wp-admin/edit-comments.php?comment_status=moderated', '_blank', 'noopener');
  }
}
let bellTimer;
function startNotify() {
  bellTimer?.();
  if (S.site.woocommerce === false) return;
  syncBg(S.conn);
  bellTimer=timer92(notifyCtx(),refreshBell);
  refreshBell(notifyCtx());

}
function setTab(t) {
  document.body.classList.remove('dark9');
  S.tab = t;
  if (t === 'banners') S.group = 'home';
  const shell = $('.shell'); if (shell) shell.classList.toggle('mode-products', fullTab(t));
  document.body.classList.toggle('pmode', fullTab(t));
  const bar = $('#bar'); if (bar) bar.hidden = fullTab(t);
  syncTabs();
  if (t !== 'banners') window.scrollTo({ top: 0 });
  const panel9=h('div',{class:'tab9'});
  if(fullTab(t))$('#form').replaceChildren(panel9);
  if (t === 'home') mountDashboard(panel9, dashCtx());
  else if (t === 'products') mountProducts(panel9, prodCtx());
  else if (t === 'orders') mountOrders(panel9, prodCtx());
  else if (t === 'stats') mountStats(panel9, prodCtx());
  else {
    drawGroups(); renderForm(); updateBar(); schedulePreview(true);
    if (t === 'banners') requestAnimationFrame(() => { const el = $('.field[data-key=banners]'); if (el) { const top = el.getBoundingClientRect().top + scrollY - 130; window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); } });
  }
}

function drawGroups() {
  $('#groups').replaceChildren(...S.schema.groups.map((g) => h('button', {
    type: 'button', class: 'chip' + (g.id === S.group ? ' on' : ''), 'aria-current': g.id === S.group ? 'true' : null,
    onclick: () => { S.group = g.id; if (S.tab === 'banners') { S.tab = 'look'; syncTabs(); } drawGroups(); renderForm(); window.scrollTo({ top: 0 }); },
  }, icon(g.icon, 18), g.label)));
}

function renderForm() {
  const ctx = { toast, upload: (file) => uploadImage(S.conn, file), navDefaults: () => S.site.nav_defaults || [] };
  const fields = S.schema.fields.filter((f) => f.group === S.group);
  const out = [];
  let card = null;
  const openCard = (title) => { card = h('section', { class: 'card' }, title ? h('h2', {}, title) : null); out.push(card); };
  openCard(null);

  if (S.group === 'home') {
    card.append(builder9(S,(key,value)=>{setValue(key,value);renderForm()},key=>{
      if(key==='history')return showHistory();
      if(key==='previous95'){
        let prev;
        try{prev=localStorage.getItem('sg95-last:'+JSON.stringify([S.conn.site,S.conn.user]))}catch{}
        if(S.values.studio_style!==S.base.studio_style)prev=S.base.studio_style;
        if(!prev||!S.fields.get('studio_style')?.options.some(([k])=>k===prev))return toast('روی این دستگاه طرح قبلی ثبت نشده. تاریخچه را بررسی کنید.','warn');
        setValue('studio_style',prev);renderForm();return;
      }
      if(key==='preview')return wide()?schedulePreview(true):openPreview();
      const f=document.querySelector('[data-key="'+key+'"]');
      if(f)f.scrollIntoView({block:'center',behavior:'smooth'});else toast('تنظیم در این نسخه موجود نیست.','warn');
    }));
    const key='sg-design:'+S.conn.site+':'+S.conn.user;
    let plans=[];try{const local=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(local))plans=local.filter(p=>p&&p.values&&typeof p.values==='object')}catch{}
    card.append(h('h2',{},'طرح‌های این دستگاه'),h('div',{class:'ops-nav'},
      h('button',{class:'btn sm',onclick:()=>{
        const name=prompt('نام طرح جدید');
        if(!name?.trim())return;
        const values=Object.fromEntries(fields.map(f=>[f.key,S.values[f.key]]));
        try{localStorage.setItem(key,JSON.stringify([{name,values},...plans].slice(0,6)));renderForm()}catch{toast('فضای ذخیره‌سازی در دسترس نیست.','warn')}
      }},'ذخیره طرح'),plans.map(plan=>h('button',{class:'btn ghost sm',onclick:()=>{
        if(!confirm('طرح در پیش‌نویس خانه بارگذاری شود؟'))return;
        for(const f of fields)if(f.key in plan.values)S.values[f.key]=clone(plan.values[f.key]);
        renderForm();updateBar();schedulePreview(true);
      }},plan.name))));
  }
  if (S.group === 'colors') {
    const presets = presetsBlock(S.schema.presets || [], () => S.values, (colors) => {
      Object.entries(colors).forEach(([k, v]) => { S.values[k] = v; });
      S.stamp = (S.stamp || 0) + 1; updateBar(); renderForm(); schedulePreview();
    });
    colorExtras = { presets, strip: paletteStrip(S.values) };
    card.append(h('h2', {}, 'پالت‌های آماده'), presets.el);
    openCard('رنگ‌ها');
  }

  for (const f of fields) {
    if(f.key==='studio_style')continue;
    if (f.section && !(S.group === 'colors' && f.section === 'رنگ‌ها')) openCard(f.section);
    if(f.key==='wheel_prizes'){
      const account=S.conn;
      const editor=globalThis.SGPrizes96.editor({
        read:()=>S.values[f.key],
        write:v=>setValue(f.key,v),
        search:(search,page)=>call(account,'/bazar/v1/products',{query:{search,page,status:'publish'}})
      });
      if(editor.root.querySelector('button')){card.append(editor.root);continue}
    }
    card.append(renderField(f, S.values[f.key], (v) => setValue(f.key, v), ctx));
    if (S.group === 'colors' && f.key === 'color_sale') {
      card.append(h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'پالت نهایی (خودکار هماهنگ می‌شود)'), colorExtras.strip,
        h('p', { class: 'help' }, 'از این ۴ رنگ، بقیه‌ی رنگ‌ها (روشن، تیره، پس‌زمینه و …) به‌طوری ساخته می‌شوند که متن همیشه خوانا بماند.')));
    }
  }
  if (S.group === 'brand' && S.site.woocommerce === false) {
    out.push(h('div', { class: 'msg warn' }, 'ووکامرس روی این سایت فعال نیست؛ بخش‌های محصول در سایت نمایش داده نمی‌شوند.'));
  }
  $('#form').replaceChildren(...out.filter((el) => el.children.length > 0 || el.textContent.trim())); // کارت خالی نشان نده
}

function refreshColorExtras() {
  if (!colorExtras || S.group !== 'colors') return;
  const next = paletteStrip(S.values);
  colorExtras.strip.replaceWith(next); colorExtras.strip = next;
  colorExtras.presets.redraw();
}

/* ================= نوار پایین ================= */
function updateBar() {
  const n = dirtyKeys().length;
  const bar = $('#bar'); if (!bar) return;
  bar.classList.toggle('dirty', n > 0);
  bar.replaceChildren(
    h('div', { class: 'bar-s' }, n ? h('span', { class: 'dot' }) : icon('check', 18), n ? `${n} تغییر ذخیره‌نشده` : 'همه‌چیز ذخیره و منتشر است'),
    h('div', { class: 'bar-a' },
      h('button', { type: 'button', class: 'btn ghost only-narrow', onclick: openPreview }, icon('eye', 18), 'پیش‌نمایش'),
      n ? h('button', { type: 'button', class: 'btn ghost', onclick: () => reviewChanges(), disabled: S.busy }, 'مرور') : null,
      h('button', { type: 'button', class: 'btn primary' + (S.busy ? ' busy' : ''), disabled: !n || S.busy, onclick: save }, S.busy ? 'در حال ذخیره…' : 'ذخیره و انتشار')));
}

function undo() { S.values = clone(S.base); updateBar(); renderForm(); schedulePreview(true); }

function reviewChanges(conflicts = []) {
  const dialog = h('dialog', { class: 'change-review', 'aria-label': 'مرور تغییرات' });
  const close = () => dialog.close();
  const describe = value => {
    if (typeof value === 'boolean') return value ? 'فعال' : 'غیرفعال';
    if (value && typeof value === 'object') return JSON.stringify(value, null, 2);
    return String(value ?? '') || 'خالی';
  };
  function draw() {
    const keys = dirtyKeys();
    if (!keys.length) return close();
    dialog.replaceChildren(
      h('div', { class: 'sheet-h' }, h('h2', {}, 'مرور تغییرات'), h('button', { class: 'btn', onclick: close }, 'بستن')),
      conflicts.length ? h('p', {}, 'سایت تغییر کرده است. انتشار بعدی مقادیر پیشنهادی شما را جایگزین می‌کند.') : '',
      ...keys.map(key => h('section', {},
        h('strong', {}, S.fields.get(key)?.label || key),
        conflicts.includes(key) ? h('b', {}, ' • تغییر در سایت') : null,
        h('small', {}, 'روی سایت'), h('pre', { dir: 'auto' }, describe(S.base[key])),
        h('small', {}, 'پیشنهاد شما'), h('pre', { dir: 'auto' }, describe(S.values[key])),
        h('button', { class: 'btn ghost', onclick: () => {
          S.values[key] = clone(S.base[key]); renderForm(); updateBar(); schedulePreview(true); draw();
        } }, 'بازگردانی این مورد'))),
      h('button', { class: 'btn danger', onclick: () => {
        if (confirm('تمام تغییرات منتشرنشده بازگردانی شوند؟')) { close(); undo(); }
      } }, 'بازگردانی همه'));
  }
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  draw();
}

async function save() {
  if (document.querySelector('.change-review[open]')) return;
  const keys = dirtyKeys(); if (!keys.length || S.busy) return;
  if(keys.includes('studio_blocks') && S.values.studio_blocks.some(r=>r.on&&((r.from&&r.until&&r.from>=r.until)||(r.kind==='products'&&!/[1-9۱-۹١-٩]/.test(r.ids||'')))))return toast('زمان شروع و پایان یا شناسهٔ محصولات بخش سفارشی را بررسی کنید.','warn');
  const sent = clone(S.values);
  const expected = Object.fromEntries(keys.map(k => [k, S.base[k]]));
  S.busy = true; updateBar();
  try {
    const r = await call(S.conn, '/bazar/v1/settings', { method: 'POST', body: { values: payload(keys), expected } });
    S.values = reconcile(sent, S.values, r.values, r.unknown);
    if(keys.includes('studio_style') && S.base.studio_style && S.base.studio_style!==r.values.studio_style){
      try{localStorage.setItem('sg95-last:'+JSON.stringify([S.conn.site,S.conn.user]),S.base.studio_style)}catch{}
    }
    S.base = clone(r.values);
    (r.notes || []).forEach((n) => toast(n.message, 'warn'));
    if (r.unknown?.length) toast('بعضی فیلدها در قالب پشتیبانی نمی‌شوند.', 'warn');
    else if (!(r.notes || []).length) toast('تغییرات ذخیره و روی سایت منتشر شد' + (r.purged && r.purged.length ? ' (کش پاک شد)' : ''), 'ok');
    renderForm(); schedulePreview(true);
  } catch (e) {
    if (e.code === 'bazar_settings_conflict' && e.data?.values) {
      S.values = reconcile(sent, S.values, e.data.values, keys);
      S.base = clone(e.data.values);
      renderForm(); schedulePreview(true);
      reviewChanges(e.data.keys);
    } else fail(e);
  } finally { S.busy = false; updateBar(); }
}

function fail(e) {
  toast(e.message || 'خطای ناشناخته', 'bad');
  if (e.status === 401 || e.status === 403) openSettings();
}

/* ================= پیش‌نمایش ================= */
const previewVisible = () => wide() || S.previewOpen;
function openPreview() { S.previewOpen = true; $('#pane').classList.add('open'); document.body.classList.add('lock'); schedulePreview(true); requestAnimationFrame(fit); }
function closePreview() { S.previewOpen = false; $('#pane').classList.remove('open'); document.body.classList.remove('lock'); }
function setPvState(t) { if (!pvstate) return; pvstate.textContent = t; pvstate.classList.toggle('show', !!t); }

function schedulePreview(now) {
  clearTimeout(S.previewTimer);
  if (fullTab(S.tab) || !previewVisible()) return;
  S.previewTimer = setTimeout(refreshPreview, now ? 0 : 900);
}
let previewRun95=0;
async function refreshPreview() {
  const requestId=++previewRun95,profile=S.conn;
  if (!previewVisible() || !frame) return;
  setPvState('در حال ساخت پیش‌نمایش…');
  try {
    const r = await call(S.conn, '/bazar/v1/preview', { method: 'POST', body: { values: payload(dirtyKeys()), path: '/' } });
    if(requestId!==previewRun95||profile!==S.conn||fullTab(S.tab))return;
    S.previewUrl = r.url; frame.src = r.url;
    if($('#pvsecond'))$('#pvsecond').src=r.url;
    setTimeout(() => setPvState(''), 15000);
  } catch (e) { setPvState(''); fail(e); }
}
function fit() {
  if (!pvbox || !pvwrap) return;
  const fw = S.device === 'mobile' ? 390 : 1280;
  const bw = pvbox.clientWidth - 24, bh = pvbox.clientHeight - 24;
  if (bw <= 0 || bh <= 0) return;
  let other=$('#pvsecond');
  if(S.device==='both'){
    if(!other){
      other=frame.cloneNode(false);other.id='pvsecond';other.title='نمای هم‌زمان موبایل';
      pvwrap.append(other);
    }
    const ratio=Math.min(1,bw/1690);
    Object.assign(pvwrap.style,{width:1690*ratio+'px',height:bh+'px'});
    for(const [f,width,left] of [[frame,1280,0],[other,390,1300]]){
      Object.assign(f.style,{position:'absolute',top:'0',left:left*ratio+'px',right:'auto',border:'0',width:width+'px',height:bh/ratio+'px',transformOrigin:'top left',transform:'scale('+ratio+')'});
    }
    return;
  }
  if(other){other.remove();frame.removeAttribute('style')}
  const sc = Math.min(1, bw / fw);
  pvwrap.style.width = fw * sc + 'px'; pvwrap.style.height = bh + 'px';
  frame.style.width = fw + 'px'; frame.style.height = bh / sc + 'px'; frame.style.transform = `scale(${sc})`;
}
matchMedia('(min-width:1000px)').addEventListener('change', () => { closePreview(); if (S.schema) schedulePreview(true); });

/* ================= تنظیمات اتصال ================= */
function openSettings() {
  const close = () => sheet.remove();
  const row = (k, v) => h('div', { class: 'kv' }, h('span', {}, k), h('b', { dir: 'ltr' }, v || '—'));
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'تنظیمات اتصال', onclick: (e) => { if (e.target === sheet) close(); } },
    h('div', { class: 'sheet-c card' },
      h('div', { class: 'sheet-h' }, h('h2', {}, 'اتصال و ابزارها'), h('button', { class: 'iconbtn', type: 'button', onclick: close, 'aria-label': 'بستن' }, icon('close'))),
      row('سایت', S.conn.site), row('کاربر', S.conn.user), row('نسخه‌ی قالب', S.site.version), row('نسخه‌ی اپ', APP_VERSION),
      h('button',{class:'btn ghost',type:'button',onclick:()=>{
        try{localStorage.setItem('sg91.layout.'+JSON.stringify([S.conn.site,S.conn.user]),JSON.stringify({time:Date.now(),values:S.values}));toast('یک نسخه از تنظیمات و پیش‌نویس ظاهر روی دستگاه ذخیره شد.','ok')}catch{toast('فضای ذخیره‌سازی دستگاه کافی نیست.','bad')}
      }},'پشتیبان محلی ظاهر'),
      h('button',{class:'btn ghost',type:'button',onclick:()=>{
        try{
         const b=JSON.parse(localStorage.getItem('sg91.layout.'+JSON.stringify([S.conn.site,S.conn.user]))||'null');
         if(!b?.values)return toast('هنوز پشتیبان محلی ندارید.','warn');
         if(S.busy||isDirty()||isOrderDirty())return toast('ویرایش جاری را تمام کنید.','warn');
         if(!confirm('پیش‌نویس ظاهر با نسخهٔ '+new Date(b.time).toLocaleString('fa-IR')+' جایگزین شود؟'))return;
         for(const k of Object.keys(S.base))if(Object.prototype.hasOwnProperty.call(b.values,k))S.values[k]=b.values[k];
         close();setTab('look');if(dirtyKeys().length)reviewChanges();
        }catch{toast('پشتیبان قابل خواندن نیست.','bad')}
      }},'بازیابی در پیش‌نویس'),
      S.install ? h('button', { class: 'btn', type: 'button', onclick: async () => { S.install.prompt(); await S.install.userChoice; S.install = null; close(); } }, icon('download', 18), 'نصب اپ روی دستگاه') : null,
      h('button', { class: 'btn danger', type: 'button', onclick: async () => {
        if (!confirm('همه‌ی تنظیمات ظاهری قالب به حالت پیش‌فرض برمی‌گردد (نام سایت و لوگو دست‌نخورده می‌مانند). ادامه می‌دهید؟')) return;
        try { const r = await call(S.conn, '/bazar/v1/settings/reset', { method: 'POST' }); S.base = clone(r.values); S.values = clone(r.values); renderForm(); updateBar(); schedulePreview(true); toast('به پیش‌فرض برگشت', 'ok'); close(); } catch (e) { fail(e); }
      } }, icon('undo', 18), 'بازنشانی تنظیمات قالب'),
      h('button', { class: 'btn ghost', type: 'button', onclick: async () => { if ((dirtyKeys().length||isDirty()||isOrderDirty()) && !confirm('تغییرات ذخیره‌نشده از بین می‌رود. قطع اتصال؟')) return; bellTimer?.();await Promise.allSettled([disableBg(),stop92()]); clearConn(); location.reload(); } }, icon('logout', 18), 'قطع اتصال')));
  document.body.append(sheet);
}

/* ================= سفارش‌های تازه: شمارنده‌ی روی تب + پیام ================= */
function setOrderBadge(n) {
  const b = document.querySelector('[data-tab=orders]'); if (!b) return;
  let el = b.querySelector('.tbadge');
  if (!n) { if (el) el.remove(); return; }
  if (!el) { el = h('b', { class: 'tbadge', 'aria-label': 'سفارش در انتظار پردازش' }); b.append(el); }
  el.textContent = n > 99 ? '۹۹+' : new Intl.NumberFormat('fa-IR').format(n);
}
function watchOrders() {
  if (S.stopWatch) { S.stopWatch(); S.stopWatch = null; }
  if (S.site.woocommerce === false) return;
  S.stopWatch = startOrderWatch((route, opts) => call(S.conn, route, opts), {
    onCount: setOrderBadge,
    onNew: (i) => { refreshBell(notifyCtx(),true); if (S.tab === 'orders') reloadOrders(); else if (S.tab === 'home') refreshDashboard(); },
  });
}

/* ================= راه‌اندازی ================= */
async function boot() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.install = e; });
  addEventListener('beforeunload', (e) => { if (S.schema && (dirtyKeys().length || isDirty() || isOrderDirty())) { e.preventDefault(); e.returnValue = ''; } });
  addEventListener('keydown', (e) => { if (!document.querySelector('dialog[open]') && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && S.schema) { e.preventDefault(); if (S.tab === 'products') saveCurrent(); else if (!fullTab(S.tab)) save(); } });

  const c = loadConn();
  if (!c) return viewConnect();
  mount(root, h('div', { class: 'loading' }, h('div', { class: 'spin' }), 'در حال اتصال…'));
  try {
    S.conn = c;
    const [schema, data, ping] = await Promise.all([
      call(c, '/bazar/v1/schema'), call(c, '/bazar/v1/settings'), call(c, '/bazar/v1/ping', { auth: false }).catch(() => ({})),
    ]);
    setSchemaAndValues(schema, data.values, { name: (data.site && data.site.name) || ping.name, version: (data.site && data.site.version) || ping.version, url: c.site, woocommerce: ping.woocommerce, nav_defaults: (data.site && data.site.nav_defaults) || [] });
    viewMain();
  } catch (e) {
    S.conn = null;
    viewConnect({ site: c.site, user: c.user }, e.message);
  }
}
boot();
