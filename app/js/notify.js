/* مرکز اعلان داخل اپ + تنظیمات اعلان.
   فهرست از GET /bazar/v1/feed (داده‌ی واقعی سفارش/دیدگاه/موجودی؛ قالب ۴٫۲۱+) خوانده می‌شود؛
   «خوانده‌شدن» فقط روی همین دستگاه نگه داشته می‌شود. */
import { h } from './dom.js';
import { icon } from './icons.js';
import { modes92,active92 } from './watch92.js';
import { bgState,bgMarkSeen } from './bgcheck.js';

let RKEY='sungold.read.v1',initialized=false;
function scope91(ctx){
 const k='sungold.read.v91:'+ctx.conn.site+'|'+ctx.conn.user;
 if(RKEY!==k){RKEY=k;cache=[];initialized=false}
}
const readSet = () => { try { return new Set(JSON.parse(localStorage.getItem(RKEY)) || []); } catch { return new Set(); } };
const saveRead = (s) => { try { localStorage.setItem(RKEY, JSON.stringify([...s].slice(-400))); } catch { /* پر است */ } };
const nf = new Intl.NumberFormat('fa-IR');
const rtf = new Intl.RelativeTimeFormat('fa', { numeric: 'auto' });
const ago = (ts) => {
  const s = Math.max(0, Math.round(Date.now() / 1000 - ts));
  if (s < 60) return 'لحظاتی پیش';
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
};
const ICON = { order: 'receipt', review: 'chat', stock: 'box' };
const friendly = (e) => (e && e.status === 404 ? 'مرکز اعلان به قالب بازار نسخه‌ی ۴٫۲۱ یا بالاتر نیاز دارد.' : e && e.status === 403 ? 'این کاربر اجازه‌ی دیدن اعلان‌ها را ندارد.' : (e && e.message) || 'دریافت اعلان‌ها انجام نشد.');

let cache = [];
/** تعداد اعلان خوانده‌نشده؛ نشانک زنگ را هم به‌روز می‌کند. */
export async function refreshBell(ctx,announce=false) {
  scope91(ctx);
  try {
    const r = await ctx.call('/bazar/v1/feed', { query: { limit: 40 } });
    const old=new Set(cache.map(i=>i.id));
    cache=(r&&r.items)||[];
    if(initialized&&announce&&!document.hidden){
      const fresh=cache.filter(i=>!old.has(i.id)&&(i.notify===true||(i.notify==null&&i.level==='action')));
      if(fresh.length&&!(await active92()).running)ctx.toast(fresh.length===1?fresh[0].title:nf.format(fresh.length)+' اعلان جدید','ok');
    }
    initialized=true;
    if(!document.hidden&&announce)bgMarkSeen(cache.map(i=>i.id));
  } catch {return null}
  const seen = readSet();
  const n = cache.filter((i) => !seen.has(i.id)).length;
  const bell = document.querySelector('[data-bell]');
  if (bell) {
    let b = bell.querySelector('.bellbadge');
    if (!n) { if (b) b.remove(); } else {
      if (!b) { b = h('b', { class: 'bellbadge', 'aria-hidden': 'true' }); bell.append(b); }
      b.textContent = n > 99 ? '۹۹+' : nf.format(n);
    }
    bell.setAttribute('aria-label', n ? `اعلان‌ها، ${nf.format(n)} خوانده‌نشده` : 'اعلان‌ها');
  }
  return n;
}

const dayKey = (ts) => { const d = new Date(ts * 1000), t = new Date(); const diff = Math.floor((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000); return diff <= 0 ? 'امروز' : diff === 1 ? 'دیروز' : 'قدیمی‌تر'; };

export function openNotifications(ctx) {
  scope91(ctx);
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', esc); sheet.remove(); };
  const list = h('div', { 'data-nc-list': '' }, h('div', { class: 'sk', style: { height: '64px', margin: '8px 0' } }), h('div', { class: 'sk', style: { height: '64px', margin: '8px 0' } }));
  let selected='all';
  const filters=h('div',{class:'pick91'});
  const choices={all:'همه',new:'خوانده‌نشده',order:'سفارش',stock:'انبار',review:'دیدگاه',other:'سایر'};
  function tabs(){
   filters.replaceChildren(...Object.entries(choices).map(([id,title])=>h('button',{type:'button','aria-pressed':String(selected===id),onclick:()=>{selected=id;draw()}},title)));
  }
  const markAll = h('button', { type: 'button', class: 'dlink', 'data-nc-all': '', onclick: () => { const s = readSet(); cache.forEach((i) => s.add(i.id)); saveRead(s); draw(); refreshBell(ctx); } }, 'همه خوانده شد');
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'مرکز اعلان', onclick: (e) => { if (e.target === sheet) close(); } },
    h('div', { class: 'sheet-c card' },
      h('div', { class: 'sheet-h' }, h('h2', {}, 'اعلان‌ها'), h('span', { style: { marginInlineStart: 'auto' } }, markAll),
        h('button', { class: 'iconbtn', type: 'button', 'data-nc-settings': '', 'aria-label': 'تنظیمات اعلان', onclick: () => { close(); openNotifySettings(ctx); } }, icon('gear')),
        h('button', { class: 'iconbtn', type: 'button', onclick: close, 'aria-label': 'بستن' }, icon('close'))),
      filters,list));
  document.addEventListener('keydown', esc);
  document.body.append(sheet);

  function open(item) {
    const s = readSet(); s.add(item.id); saveRead(s); refreshBell(ctx);
    close(); ctx.open(item.ref || {}, item);
  }
  function draw(err) {
    tabs();
    if (err) { list.replaceChildren(h('div', { class: 'msg bad', role: 'alert' }, friendly(err))); return; }
    if (!cache.length) { list.replaceChildren(h('div', { class: 'dok', style: { color: 'var(--mut)' } }, icon('check', 20), 'اعلانی نیست.')); return; }
    const seen = readSet(), groups = {};
    const visible=cache.filter(i=>selected==='all'||(selected==='new'?!seen.has(i.id):selected==='order'?i.ref?.tab==='orders':selected==='other'?i.ref?.tab!=='orders'&&!['review','stock'].includes(i.type):i.type===selected));
    if(!visible.length){list.replaceChildren(h('p',{class:'help'},'در این بخش اعلانی نیست.'));return}
    visible.forEach((i) => { (groups[dayKey(i.ts)] = groups[dayKey(i.ts)] || []).push(i); });
    const out = [];
    ['امروز', 'دیروز', 'قدیمی‌تر'].forEach((g) => {
      if (!groups[g]) return;
      out.push(h('div', { class: 'ncday' }, g));
      out.push(h('div', { class: 'dgroup', style: { margin: '0 0 12px' } }, groups[g].map((i) => {
        const unread = !seen.has(i.id);
        return h('button', { type: 'button', class: 'drow' + (i.level === 'action' ? ' hot' : '') + (unread ? ' unread' : ''), 'data-nid': i.id, onclick: () => open(i) },
          h('span', { class: 'mi' }, icon(ICON[i.type] || 'alert', 20)),
          h('span', { class: 'mt' }, h('b', {}, i.title), i.sub ? h('small', {}, i.sub) : null),
          h('span', { class: 'dv' }, h('small', {}, ago(i.ts))),
          unread ? h('span', { class: 'ncdot', 'aria-label': 'خوانده‌نشده' }) : null);
      })));
    });
    list.replaceChildren(...out);
  }
  (async () => {
    try { const r = await ctx.call('/bazar/v1/feed', { query: { limit: 40 } }); cache = (r && r.items) || []; bgMarkSeen(cache.map(i=>i.id));draw(); }
    catch (e) { draw(e); }
    refreshBell(ctx);
  })();
}

/* ---------------- تنظیمات اعلان ---------------- */
export function openNotifySettings(ctx) {
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', esc); sheet.remove(); };
  const dev = h('div', { 'data-ns-device': '' });
  const bg = h('div', { 'data-ns-bg': '' });
  const site = h('div', { 'data-ns-site': '' });
  const out = h('div', { 'data-ns-out': '', 'aria-live': 'polite' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'تنظیمات اعلان', onclick: (e) => { if (e.target === sheet) close(); } },
    h('div', { class: 'sheet-c card' },
      h('div', { class: 'sheet-h' }, h('h2', {}, 'تنظیمات اعلان'), h('button', { class: 'iconbtn', type: 'button', onclick: close, 'aria-label': 'بستن' }, icon('close'))),
      dev, site, out));
  document.addEventListener('keydown', esc);
  document.body.append(sheet);
  const say = (m, kind) => out.replaceChildren(...(m ? [h('div', { class: 'msg ' + (kind || ''), role: kind === 'bad' ? 'alert' : 'status' }, m)] : []));

  async function drawSite() {
    let st;
    try { st = await ctx.call('/bazar/v1/push/status'); }
    catch (e) { site.replaceChildren(h('div', { class: 'msg warn' }, e.status === 404 ? 'سمت سایت به قالب بازار نسخه‌ی ۴٫۲۳ یا بالاتر نیاز دارد.' : (e.message || 'وضعیت سایت خوانده نشد.'))); return; }
    const kids=[];if(st.configured)kids.push(h('p',{class:'help'},'این پنل از دریافت مستقیم استفاده می‌کند. تنظیم قدیمی ارسال Firebase برای دستگاه‌های قبلی روی سایت باقی مانده است.'));
    if (st.can_config) {
      const typeBtn = (k, label) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', 'data-ns-type': k, ...(st.types && st.types[k] ? { checked: true } : {}), onchange: async (e) => { const toggles=site.querySelectorAll('[data-ns-type]');toggles.forEach(x=>x.disabled=true);try { await ctx.call('/bazar/v1/push/config', { method: 'POST', body: { types: st.alerts91?{[k]:e.target.checked}:{ ...st.types, [k]: e.target.checked } } }); st.types[k] = e.target.checked; say('ذخیره شد.', 'ok'); } catch (er) { e.target.checked = !e.target.checked; say(er.message, 'bad'); }finally{toggles.forEach(x=>x.disabled=false)} } }), h('span', { class: 'sw' }), h('span', {}, label));
      kids.push(h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'چه رویدادهایی اعلان بدهند؟'), typeBtn('order', 'سفارش و درخواست خرید'), typeBtn('review', 'دیدگاه تأییدنشده'),...(st.alerts91?Object.entries(labels91).map(([k,label])=>typeBtn(k,label)):[])));
      if(st.alerts91)kids.push(alertForm91(ctx,st,say,drawSite));
    }
    site.replaceChildren(...kids.filter(Boolean));
  }
  modes92(ctx,dev,say);drawSite();
}
const labels91={failed:'پرداخت ناموفق',cancelled:'لغو سفارش',refund:'بازپرداخت کامل یا جزئی',return:'درخواست مرجوعی',stock:'اتمام یا کاهش موجودی',daily:'گزارش فروش روز قبل',late:'سفارش پردازشی بدون کد رهگیری',cart:'سبد دارای یادآوری مشتری',trade:'فعال‌سازی فرم همکاری و خرید عمده برای اعضا و اعلان آن'};
function alertForm91(ctx,st,say,refresh){
 const a=st.alerts91,fields={},box=h('div',{class:'alert91'});
 const add=(k,label,type,limits={})=>{
   const ctrl=h('input',{class:'in',type,value:a[k],...limits});fields[k]=ctrl;
   box.append(h('label',{},label,ctrl));
 };
 box.append(h('h3',{},'تنظیمات مشترک مدیران'),h('p',{class:'help'},'زمان فروشگاه · '+st.zone+' · '+(st.quiet?'ساعات سکوت فعال است':'خارج از ساعات سکوت')));
 add('start','آغاز سکوت','time');add('end','پایان سکوت','time');
 box.append(h('p',{class:'help'},'برای غیرفعال کردن سکوت هر دو زمان را پاک کنید. اعلان‌های این بازه فقط در مرکز اعلان باقی می‌مانند.'));
 add('daily','زمان گزارش روز قبل','time',{required:true});
 add('hours','حداقل ساعت بدون کد رهگیری','number',{min:1,max:720,required:true});
 add('threshold','حد موجودی کم','number',{min:0,max:9999,required:true});
 fields.sound=h('select',{class:'in'},[['default','صدای پیش‌فرض'],['sale','آهنگ فروش برای سفارش پردازشی'],['silent','کانال کم‌صدا']].map(([value,label])=>h('option',{value,selected:value===a.sound},label)));
 box.append(h('label',{},'صدای حالت فعال اندروید',fields.sound),h('p',{class:'help'},'تنظیم کانال گوشی اولویت دارد. صدا برای بررسی دوره‌ای تغییر نمی‌کند.'));
 const save=h('button',{class:'btn primary',type:'button',onclick:async()=>{
   if(!Object.values(fields).every(x=>x.reportValidity()))return;
   const data=Object.fromEntries(Object.entries(fields).map(([k,x])=>[k,x.type==='number'?x.valueAsNumber:x.value]));
   if(Boolean(data.start)!==Boolean(data.end))return say('هر دو ساعت سکوت را تعیین یا هر دو را پاک کنید.','bad');
   save.disabled=true;
   try{await ctx.call('/bazar/v1/push/config',{method:'POST',body:{alerts91:data}});say('تنظیمات فروشگاه ذخیره شد.','ok');await refresh()}
   catch(e){say(e.message,'bad')}finally{save.disabled=false}
 }},'ذخیره زمان و صدا');
 box.append(save);return box;
}
