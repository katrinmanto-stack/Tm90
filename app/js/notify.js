/* مرکز اعلان داخل اپ + تنظیمات اعلان.
   فهرست از GET /bazar/v1/feed (داده‌ی واقعی سفارش/دیدگاه/موجودی؛ قالب ۴٫۲۱+) خوانده می‌شود؛
   «خوانده‌شدن» فقط روی همین دستگاه نگه داشته می‌شود. */
import { h } from './dom.js';
import { icon } from './icons.js';
import { pushState, enablePush, disablePush } from './push.js';
import { bgState, enableBg, disableBg, bgMarkSeen } from './bgcheck.js';

const RKEY = 'sungold.read.v1';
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
export async function refreshBell(ctx) {
  try {
    const r = await ctx.call('/bazar/v1/feed', { query: { limit: 40 } });
    cache = (r && r.items) || [];
    bgMarkSeen(cache.map((i) => i.id));
  } catch { cache = []; }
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
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', esc); sheet.remove(); };
  const list = h('div', { 'data-nc-list': '' }, h('div', { class: 'sk', style: { height: '64px', margin: '8px 0' } }), h('div', { class: 'sk', style: { height: '64px', margin: '8px 0' } }));
  const markAll = h('button', { type: 'button', class: 'dlink', 'data-nc-all': '', onclick: () => { const s = readSet(); cache.forEach((i) => s.add(i.id)); saveRead(s); draw(); refreshBell(ctx); } }, 'همه خوانده شد');
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'مرکز اعلان', onclick: (e) => { if (e.target === sheet) close(); } },
    h('div', { class: 'sheet-c card' },
      h('div', { class: 'sheet-h' }, h('h2', {}, 'اعلان‌ها'), h('span', { style: { marginInlineStart: 'auto' } }, markAll),
        h('button', { class: 'iconbtn', type: 'button', 'data-nc-settings': '', 'aria-label': 'تنظیمات اعلان', onclick: () => { close(); openNotifySettings(ctx); } }, icon('gear')),
        h('button', { class: 'iconbtn', type: 'button', onclick: close, 'aria-label': 'بستن' }, icon('close'))),
      list));
  document.addEventListener('keydown', esc);
  document.body.append(sheet);

  function open(item) {
    const s = readSet(); s.add(item.id); saveRead(s); refreshBell(ctx);
    close(); ctx.open(item.ref || {}, item);
  }
  function draw(err) {
    if (err) { list.replaceChildren(h('div', { class: 'msg bad', role: 'alert' }, friendly(err))); return; }
    if (!cache.length) { list.replaceChildren(h('div', { class: 'dok', style: { color: 'var(--mut)' } }, icon('check', 20), 'اعلانی نیست.')); return; }
    const seen = readSet(), groups = {};
    cache.forEach((i) => { (groups[dayKey(i.ts)] = groups[dayKey(i.ts)] || []).push(i); });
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
    try { const r = await ctx.call('/bazar/v1/feed', { query: { limit: 40 } }); cache = (r && r.items) || []; draw(); }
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
      dev, bg, site, out));
  document.addEventListener('keydown', esc);
  document.body.append(sheet);
  const say = (m, kind) => out.replaceChildren(...(m ? [h('div', { class: 'msg ' + (kind || ''), role: kind === 'bad' ? 'alert' : 'status' }, m)] : []));

  async function drawDevice() {
    const s = await pushState();
    if (!s.supported) { dev.replaceChildren(h('div', { class: 'msg warn' }, 'اعلان لحظه‌ای فقط داخل اپ اندروید (APK) کار می‌کند. در مرورگر فقط شمارنده‌ی داخل اپ فعال است.')); return; }
    const label = s.enabled ? 'روشن است' : s.permission === 'denied' ? 'در تنظیمات گوشی بسته شده' : 'خاموش است';
    dev.replaceChildren(...[
      h('div', { class: 'kv' }, h('span', {}, 'اعلان روی این گوشی'), h('b', { 'data-ns-state': '' }, label)),
      s.error ? h('div', { class: 'msg bad', role: 'alert' }, s.error) : null,
      h('button', { class: 'btn' + (s.enabled ? '' : ' primary'), type: 'button', 'data-ns-toggle': '', onclick: async () => { const r = s.enabled ? await disablePush() : await enablePush(); say(r.message, r.ok ? 'ok' : 'bad'); setTimeout(drawDevice, 600); drawSite(); } }, icon('chat', 18), s.enabled ? 'خاموش کردن' : 'روشن کردن'),
      s.enabled ? h('button', { class: 'btn', type: 'button', 'data-ns-test': '', onclick: test }, icon('send', 18), 'ارسال اعلان آزمایشی') : null].filter(Boolean));
  }
  async function drawBg() {
    const s = await bgState();
    const head = h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'بررسی خودکار در پس‌زمینه (بدون Firebase)'));
    if (!s.supported) { bg.replaceChildren(head, h('div', { class: 'msg warn' }, 'این گزینه فقط داخل اپ اندروید (APK) کار می‌کند.')); return; }
    if (!s.available) { bg.replaceChildren(head, h('div', { class: 'msg warn' }, 'افزونه‌ی پس‌زمینه در این نسخه‌ی اپ نیست؛ APK جدید را بسازید.')); return; }
    bg.replaceChildren(head,
      h('div', { class: 'kv' }, h('span', {}, 'وضعیت'), h('b', { 'data-ns-bg-state': '' }, s.enabled ? 'روشن است' : s.permission === 'denied' ? 'در تنظیمات گوشی بسته شده' : 'خاموش است')),
      h('button', { class: 'btn' + (s.enabled ? '' : ' primary'), type: 'button', 'data-ns-bg-toggle': '', onclick: async () => { const r = s.enabled ? await disableBg() : await enableBg(ctx.conn); say(r.message, r.ok ? 'ok' : 'bad'); drawBg(); } }, icon('clock', 18), s.enabled ? 'خاموش کردن' : 'روشن کردن'),
      h('p', { class: 'help' }, 'اپ خودش هر حدود ۱۵ دقیقه سفارش و دیدگاه تازه را از سایت می‌خواند و اعلان می‌دهد؛ لحظه‌ای نیست و اندروید ممکن است دیرتر اجرا کند.'),
      h('p', { class: 'help' }, 'برای دقت بیشتر: اپ را از «بهینه‌سازی باتری» خارج کنید و در گوشی‌های شیائومی، سامسونگ و هوآوی در برنامه‌های اخیر قفلش کنید. اگر Firebase را وصل کرده‌اید، به این گزینه نیازی ندارید.'));
  }
  async function test() {
    say('در حال ارسال…');
    try {
      const r = await ctx.call('/bazar/v1/push/test', { method: 'POST', body: {} });
      const rs = (r && r.results) || [];
      const ok = rs.filter((x) => x.ok).length;
      say(ok === rs.length ? `اعلان آزمایشی به ${nf.format(ok)} دستگاه رفت؛ باید همین الان برسد.` : rs.map((x) => `${x.device}: ${x.ok ? 'رفت' : x.error}`).join(' | '), ok === rs.length ? 'ok' : 'bad');
    } catch (e) { say(e.message || 'ارسال انجام نشد.', 'bad'); }
  }
  async function drawSite() {
    let st;
    try { st = await ctx.call('/bazar/v1/push/status'); }
    catch (e) { site.replaceChildren(h('div', { class: 'msg warn' }, e.status === 404 ? 'سمت سایت به قالب بازار نسخه‌ی ۴٫۲۳ یا بالاتر نیاز دارد.' : (e.message || 'وضعیت سایت خوانده نشد.'))); return; }
    const kids = [h('div', { class: 'kv' }, h('span', {}, 'Firebase روی سایت'), h('b', { 'data-ns-conf': '' }, st.configured ? ('متصل · ' + st.project_id) : 'تنظیم نشده')),
      h('div', { class: 'kv' }, h('span', {}, 'دستگاه‌های ثبت‌شده‌ی شما'), h('b', {}, nf.format(st.devices || 0)))];
    if (st.can_config) {
      const typeBtn = (k, label) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', 'data-ns-type': k, ...(st.types && st.types[k] ? { checked: true } : {}), onchange: async (e) => { try { await ctx.call('/bazar/v1/push/config', { method: 'POST', body: { types: { ...st.types, [k]: e.target.checked } } }); st.types[k] = e.target.checked; say('ذخیره شد.', 'ok'); } catch (er) { e.target.checked = !e.target.checked; say(er.message, 'bad'); } } }), h('span', { class: 'sw' }), h('span', {}, label));
      kids.push(h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'چه رویدادهایی اعلان بدهند؟'), typeBtn('order', 'سفارش و درخواست خرید'), typeBtn('review', 'دیدگاه تأییدنشده')));
      const file = h('input', { type: 'file', accept: 'application/json,.json', 'data-ns-file': '', hidden: true, onchange: async (e) => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        say('در حال بررسی کلید…');
        try { const txt = await f.text(); await ctx.call('/bazar/v1/push/config', { method: 'POST', body: { service_account: txt } }); say('کلید Firebase ثبت شد. حالا «ارسال اعلان آزمایشی» را بزنید.', 'ok'); drawSite(); }
        catch (er) { say(er.message || 'کلید پذیرفته نشد.', 'bad'); }
        e.target.value = '';
      } });
      kids.push(file, h('button', { class: 'btn', type: 'button', 'data-ns-pick': '', onclick: () => file.click() }, icon('file', 18), st.configured ? 'جایگزینی فایل کلید (JSON)' : 'انتخاب فایل کلید Firebase (JSON)'));
      if (st.configured) kids.push(h('button', { class: 'btn danger', type: 'button', 'data-ns-clear': '', onclick: async () => { if (!confirm('کلید Firebase از سایت پاک می‌شود و اعلان‌ها قطع می‌شود. ادامه می‌دهید؟')) return; try { await ctx.call('/bazar/v1/push/config', { method: 'POST', body: { clear: true } }); say('کلید پاک شد.', 'ok'); drawSite(); } catch (er) { say(er.message, 'bad'); } } }, icon('trash', 18), 'پاک کردن کلید'));
    } else if (!st.configured) kids.push(h('div', { class: 'msg warn' }, 'کلید Firebase را فقط «مدیر کل» وردپرس می‌تواند ثبت کند.'));
    site.replaceChildren(...kids.filter(Boolean));
  }
  drawDevice(); drawBg(); drawSite();
}
