/* اعلان لحظه‌ای (Push) روی اندروید با Firebase Cloud Messaging.
   فقط داخل APK (Capacitor) کار می‌کند؛ در مرورگر/PWA همه‌ی توابع بی‌اثر و پیام راهنما برمی‌گردانند.
   افزونه‌ی @capacitor/push-notifications سمت بومی نصب است؛ اینجا فقط با registerPlugin به آن وصل می‌شویم (بدون باندلر). */
const KEY = 'sungold.push.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* حافظه پر/بسته */ } };

const cap = () => window.Capacitor;
export const pushSupported = () => { const c = cap(); return !!(c && c.isNativePlatform && c.isNativePlatform() && c.registerPlugin); };

let plugin = null, wired = false, ctxRef = null;
const P = () => (plugin || (plugin = cap().registerPlugin('PushNotifications')));

/** وضعیت برای نمایش: { supported, enabled, permission, token, error } */
export async function pushState() {
  const st = load();
  if (!pushSupported()) return { supported: false, enabled: false, permission: 'unsupported', token: '', error: '' };
  let permission = 'unknown';
  try { permission = (await P().checkPermissions()).receive; } catch { /* افزونه نصب نیست */ }
  return { supported: true, enabled: !!st.enabled && permission === 'granted', permission, token: st.token || '', error: st.error || '' };
}

async function sendToken(token) {
  const st = load();
  try {
    await ctxRef.call('/bazar/v1/push/register', { method: 'POST', body: { token } });
    save({ ...st, token, error: '' });
  } catch (e) {
    save({ ...st, token, error: 'ثبت دستگاه روی سایت انجام نشد: ' + (e && e.message ? e.message : '') });
  }
}

function wire() {
  if (wired) return; wired = true;
  const p = P();
  p.addListener('registration', (t) => { if (t && t.value) sendToken(t.value); });
  p.addListener('registrationError', (e) => save({ ...load(), error: 'ثبت در Firebase ناموفق بود: ' + ((e && e.error) || 'نامشخص') }));
  // اپ باز است: پیام کوتاه + تازه‌سازی شمارنده‌ها
  p.addListener('pushNotificationReceived', (n) => {
    ctxRef.toast([n && n.title, n && n.body].filter(Boolean).join(' — ') || 'اعلان تازه', 'ok');
    if (ctxRef.onReceive) ctxRef.onReceive(n && n.data ? n.data : {});
  });
  // کاربر روی اعلان زد (اپ بسته یا در پس‌زمینه بود)
  p.addListener('pushNotificationActionPerformed', (a) => {
    const d = a && a.notification && a.notification.data ? a.notification.data : {};
    if (ctxRef.onOpen) ctxRef.onOpen(d);
  });
}

/** راه‌اندازی بعد از ورود. ctx: { call, toast, onReceive(data), onOpen(data) } */
export async function initPush(ctx) {
  ctxRef = ctx;
  if (!pushSupported()) return;
  try { wire(); } catch { return; }
  try { await P().createChannel({ id: 'orders', name: 'سفارش‌ها و دیدگاه‌ها', description: 'سفارش جدید، درخواست خرید و دیدگاه', importance: 4, visibility: 1, vibration: true }); } catch { /* اندروید قدیمی */ }
  const st = load();
  let perm = 'unknown';
  try { perm = (await P().checkPermissions()).receive; } catch { return; }
  if (perm === 'granted' && st.enabled !== false) { save({ ...st, enabled: true }); try { await P().register(); } catch { /* خطا از رویداد می‌آید */ } return; }
  // اولین بار بعد از نصب: یک‌بار اجازه می‌پرسیم؛ بعد از آن فقط از «تنظیمات اعلان»
  if ((perm === 'prompt' || perm === 'prompt-with-rationale') && !st.asked) { save({ ...st, asked: true }); await enablePush(); }
}

export async function enablePush() {
  if (!pushSupported()) return { ok: false, message: 'اعلان لحظه‌ای فقط داخل اپ اندروید (APK) کار می‌کند.' };
  wire();
  let perm;
  try { perm = (await P().requestPermissions()).receive; } catch (e) { return { ok: false, message: 'افزونه‌ی اعلان در این نسخه‌ی اپ نصب نیست؛ APK جدید را بسازید.' }; }
  if (perm !== 'granted') { save({ ...load(), enabled: false }); return { ok: false, message: 'اجازه‌ی اعلان داده نشد. از تنظیمات گوشی ← برنامه‌ها ← Sungold ← اعلان‌ها روشنش کنید.' }; }
  save({ ...load(), enabled: true, error: '' });
  try { await P().register(); } catch (e) { return { ok: false, message: 'ثبت در Firebase انجام نشد. فایل google-services.json در ساخت APK قرار گرفته؟' }; }
  return { ok: true, message: 'اعلان‌ها فعال شد.' };
}

export async function disablePush() {
  const st = load();
  if (st.token && ctxRef) { try { await ctxRef.call('/bazar/v1/push/unregister', { method: 'POST', body: { token: st.token } }); } catch { /* بعداً خودش پاک می‌شود */ } }
  save({ ...st, enabled: false, token: '' });
  if (pushSupported()) { try { await P().unregister(); } catch { /* مهم نیست */ } }
  return { ok: true, message: 'اعلان‌ها روی این دستگاه خاموش شد.' };
}
