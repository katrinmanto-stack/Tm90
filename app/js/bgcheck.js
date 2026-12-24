/* بررسی خودکار در پس‌زمینه بدون Firebase: اندروید هر ~۱۵ دقیقه اسکریپت runners/check.js را اجرا می‌کند
   (افزونه‌ی رسمی @capacitor/background-runner)؛ آن اسکریپت فید سایت را می‌خواند و اعلان محلی می‌دهد.
   اینجا فقط روشن/خاموش‌کردن و رساندن اطلاعات اتصال به آن اسکریپت است. */
const KEY = 'sungold.bg.v1';
const LABEL = 'store.sungold.admin.check';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* حافظه پر/بسته */ } };

const cap = () => window.Capacitor;
export const bgSupported = () => { const c = cap(); return !!(c && c.isNativePlatform && c.isNativePlatform() && c.registerPlugin); };
let plugin = null;
const P = () => (plugin || (plugin = cap().registerPlugin('BackgroundRunner')));
const send = (event, details) => P().dispatchEvent({ label: LABEL, event, details: details || {} });
const creds = (c) => ({ site: c.site, user: c.user, pass: c.pass, restStyle: c.restStyle || '' });

/** { supported, available, enabled, permission } */
export async function bgState() {
  if (!bgSupported()) return { supported: false, available: false, enabled: false, permission: 'unsupported' };
  let permission = 'unknown';
  try { permission = (await P().checkPermissions()).notifications; } catch { return { supported: true, available: false, enabled: false, permission }; }
  return { supported: true, available: true, enabled: !!load().enabled && permission === 'granted', permission };
}

export async function enableBg(conn) {
  if (!bgSupported()) return { ok: false, message: 'بررسی پس‌زمینه فقط داخل اپ اندروید (APK) کار می‌کند.' };
  let perm;
  try { perm = (await P().requestPermissions({ apis: ['notifications'] })).notifications; }
  catch { return { ok: false, message: 'افزونه‌ی پس‌زمینه در این نسخه‌ی اپ نیست؛ APK جدید را بسازید.' }; }
  if (perm !== 'granted') { save({ ...load(), enabled: false }); return { ok: false, message: 'اجازه‌ی اعلان داده نشد. از تنظیمات گوشی ← برنامه‌ها ← Sungold ← اعلان‌ها روشنش کنید.' }; }
  try { await send('saveCreds', creds(conn)); }
  catch { return { ok: false, message: 'اطلاعات اتصال به بخش پس‌زمینه نرسید؛ دوباره تلاش کنید.' }; }
  save({ ...load(), enabled: true });
  return { ok: true, message: 'روشن شد. اندروید هر حدود ۱۵ دقیقه سفارش‌ها را چک می‌کند.' };
}

export async function disableBg() {
  save({ ...load(), enabled: false, lastSeen: '' });
  if (bgSupported()) { try { await send('clearCreds'); } catch {return {ok:false,message:'توقف بررسی دوره‌ای تأیید نشد.'}} }
  return { ok: true, message: 'بررسی پس‌زمینه خاموش شد.' };
}

/** هر بار که اپ باز می‌شود (اگر روشن بود): اطلاعات اتصال را تازه می‌کنیم (مثلاً بعد از تغییر رمز). */
export async function syncBg(conn) {
  if (!bgSupported() || !load().enabled) return;
  try { await send('saveCreds', creds(conn)); } catch { /* افزونه نیست */ }
}

/** اپ باز است و کاربر این موارد را می‌بیند؛ اسکریپت پس‌زمینه برایشان اعلان نمی‌دهد. */
export async function bgMarkSeen(ids) {
  if (!bgSupported() || !load().enabled || !ids || !ids.length) return;
  const sig = ids.join('|');
  const st = load();
  if (st.lastSeen === sig) return;
  try { await send('markSeen', { ids }); save({ ...st, lastSeen: sig }); } catch { /* ignore */ }
}

export const localTest91=()=>send('test91',{});
