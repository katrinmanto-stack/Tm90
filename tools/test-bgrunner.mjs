// تست منطق بررسی پس‌زمینه (app/runners/check.js) با محیط ساختگی Capacitor Background Runner.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };

const handlers = {}; const kvm = new Map(); let sent = []; let calls = []; let feed = { items: [] }; let status = 200; let boom = false;
globalThis.addEventListener = (name, fn) => { handlers[name] = fn; };
globalThis.CapacitorKV = { get: (k) => (kvm.has(k) ? { value: kvm.get(k) } : { value: null }), set: (k, v) => kvm.set(k, v), remove: (k) => kvm.delete(k) };
globalThis.CapacitorNotifications = { schedule: (l) => { sent.push(...l); } };
globalThis.fetch = async (url, opt) => { calls.push({ url, opt }); if (boom) throw new Error('network'); return { ok: status === 200, status, json: async () => feed }; };
// اسکریپت ساده است (نه ماژول)؛ مثل خود Runner داخل یک محیط جدا و با ابزارهای ساختگی اجرا می‌شود
const box = { exports: {} };
vm.runInContext(fs.readFileSync(new URL('../app/runners/check.js', import.meta.url), 'utf8'), vm.createContext({
  addEventListener: globalThis.addEventListener, CapacitorKV: globalThis.CapacitorKV, CapacitorNotifications: globalThis.CapacitorNotifications, fetch: globalThis.fetch, module: box, Date, JSON,
}));
const mod = box.exports;

const fire = (ev, args) => new Promise((res) => { handlers[ev]((v) => res({ ok: true, v }), (e) => res({ ok: false, e }), args); });
const creds = { site: 'https://shop.example/', user: 'مدیر', pass: 'abcd efgh', restStyle: '' };
const order = (id, level = 'action', sub = 'در حال انجام · ۱٬۰۰۰') => ({ id: 'o-' + id, type: 'order', ts: 1, title: `سفارش ${id} · علی`, sub, level, ref: { tab: 'orders', id } });
const reset = () => { kvm.clear(); sent = []; calls = []; feed = { items: [] }; status = 200; boom = false; };

await t('Base64 با رشته‌ی فارسی و لاتین برابر Buffer است', () => {
  for (const s of ['admin:abcd', 'مدیر:رمز سخت ۱۲۳', 'a', 'ab', 'abc', '']) assert.equal(mod.b64(s), Buffer.from(s, 'utf8').toString('base64'), s);
});
await t('hash پایدار و کوچک‌تر از ۲^۳۱', () => { assert.equal(mod.hash('o-1001'), mod.hash('o-1001')); assert.ok(mod.hash('o-1001') < 2 ** 31 && mod.hash('x') >= 0); assert.notEqual(mod.hash('o-1'), mod.hash('o-2')); });

await t('بدون اطلاعات اتصال: نه درخواستی، نه اعلان', async () => {
  reset(); assert.equal(await mod.checkFeed(), 'no-creds'); assert.equal(calls.length, 0); assert.equal(sent.length, 0);
});
await t('saveCreds نامعتبر رد می‌شود و چیزی ذخیره نمی‌شود', async () => {
  reset(); const r = await fire('saveCreds', { site: 'https://a', user: 'u' }); assert.equal(r.ok, false); assert.equal(kvm.has('creds'), false);
});
await t('اولین اجرا فقط می‌شناسد و اعلان نمی‌دهد', async () => {
  reset(); await fire('saveCreds', creds); feed = { items: [order(1002), order(1001)] };
  assert.equal(await mod.checkFeed(), 'seeded'); assert.equal(sent.length, 0); assert.deepEqual(JSON.parse(kvm.get('seen')), ['o-1002', 'o-1001']);
});
await t('هدر Basic درست و آدرس wp-json (اسلش آخر حذف می‌شود)', async () => {
  const c = calls[0]; assert.equal(c.url, 'https://shop.example/wp-json/bazar/v1/feed?limit=40');
  assert.equal(c.opt.headers.Authorization, 'Basic ' + Buffer.from('مدیر:abcd efgh', 'utf8').toString('base64'));
});
await t('سفارش تازه ← یک اعلان؛ اجرای دوباره ← تکراری نه', async () => {
  feed = { items: [order(1003), order(1002), order(1001)] };
  assert.equal(await mod.checkFeed(), 'notified-1'); assert.equal(sent.length, 1);
  assert.equal(sent[0].title, 'سفارش جدید'); assert.ok(sent[0].body.includes('سفارش 1003 · علی') && sent[0].body.includes('در حال انجام'));
  assert.ok(sent[0].scheduleAt instanceof Date && Number.isInteger(sent[0].id));
  assert.equal(await mod.checkFeed(), 'none'); assert.equal(sent.length, 1);
});
await t('سفارش سطح info (مثلاً تکمیل‌شده)، موجودی و … اعلان نمی‌دهند', async () => {
  feed = { items: [order(1004, 'info', 'تکمیل‌شده'), { id: 's-9-l', type: 'stock', ts: 1, title: 'موجودی کم', sub: '', level: 'warn', ref: {} }, order(1003), order(1002), order(1001)] };
  assert.equal(await mod.checkFeed(), 'none'); assert.equal(sent.length, 1);
});
await t('دیدگاه تأییدنشده ← «دیدگاه جدید»', async () => {
  feed = { items: [{ id: 'r-12', type: 'review', ts: 1, title: 'دیدگاه تأییدنشده روی «مانتو»', sub: 'سارا', level: 'action', ref: {} }, ...feed.items] };
  assert.equal(await mod.checkFeed(), 'notified-1'); assert.equal(sent.at(-1).title, 'دیدگاه جدید');
});
await t('بیش از ۳ مورد تازه ← فقط یک اعلان خلاصه', async () => {
  const before = sent.length; feed = { items: [order(1010), order(1009), order(1008), order(1007), ...feed.items] };
  assert.equal(await mod.checkFeed(), 'notified-4'); assert.equal(sent.length, before + 1); assert.ok(sent.at(-1).title.startsWith('4 '));
});
await t('markSeen: مواردی که کاربر داخل اپ دیده اعلان نمی‌دهند', async () => {
  const before = sent.length; await fire('markSeen', { ids: ['o-1020'] }); feed = { items: [order(1020), ...feed.items] };
  assert.equal(await mod.checkFeed(), 'none'); assert.equal(sent.length, before);
});
await t('خطای HTTP (۴۰۱): اعلان نه، وضعیت دیده‌شده‌ها دست‌نخورده', async () => {
  const seenBefore = kvm.get('seen'), before = sent.length; status = 401; feed = { items: [order(1030)] };
  assert.equal(await mod.checkFeed(), 'http-401'); assert.equal(sent.length, before); assert.equal(kvm.get('seen'), seenBefore); status = 200;
});
await t('قطع شبکه: رویداد reject می‌شود، اعلان نمی‌دهد و کرش نمی‌کند', async () => {
  const before = sent.length; boom = true; const r = await fire('checkFeed'); boom = false;
  assert.equal(r.ok, false); assert.equal(sent.length, before);
});
await t('سبک plain آدرس rest_route می‌سازد', async () => {
  reset(); await fire('saveCreds', { ...creds, restStyle: 'plain' }); await mod.checkFeed();
  assert.equal(calls[0].url, 'https://shop.example/?rest_route=/bazar/v1/feed&limit=40');
});
await t('فهرست دیده‌شده‌ها حداکثر ۳۰۰ می‌ماند', async () => {
  reset(); await fire('saveCreds', creds); feed = { items: [order(1)] }; await mod.checkFeed();
  await fire('markSeen', { ids: Array.from({ length: 500 }, (_, i) => 'x-' + i) }); assert.equal(JSON.parse(kvm.get('seen')).length, 300);
});
await t('clearCreds: اطلاعات و دیده‌شده‌ها پاک می‌شود و بررسی متوقف است', async () => {
  reset(); await fire('saveCreds', creds); await fire('clearCreds'); assert.equal(kvm.has('creds'), false); assert.equal(kvm.has('seen'), false);
  assert.equal(await mod.checkFeed(), 'no-creds'); assert.equal(calls.length, 0);
});
console.log(`\n${n} tests passed`);
