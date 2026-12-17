// شبیه‌ساز GET /feed و مسیرهای /push/* (قالب ۴٫۲۱ و ۴٫۲۳) — فقط برای تست اپ؛ داده‌ی ساختگی و حالت در حافظه.
//   MOCK_FEED=off → /feed پاسخ ۴۰۴ می‌دهد (قالب قدیمی)
const state = { devices: [], sa: null, types: { order: true, review: true }, tests: 0 };
export function pushApi() {
  return (route, method, inp, q) => {
    const now = Math.floor(Date.now() / 1000);
    if (route === '/bazar/v1/feed' && method === 'GET') {
      if (process.env.MOCK_FEED === 'off') return { code: 404, obj: { code: 'rest_no_route', message: 'No route' } };
      return { code: 200, obj: { now, items: [
        { id: 'o-1002', type: 'order', ts: now - 300, title: 'سفارش ۱۰۰۲ · علی رضایی', sub: 'در انتظار بررسی · ۱٬۴۵۰٬۰۰۰', level: 'info', ref: { tab: 'orders', id: 1002 } },
        { id: 'o-1001', type: 'order', ts: now - 3 * 3600, title: 'سفارش ۱۰۰۱ · مریم احمدی', sub: 'در حال انجام · ۱٬۴۶۲٬۰۰۰', level: 'action', ref: { tab: 'orders', id: 1001 } },
        { id: 'r-12', type: 'review', ts: now - 5 * 3600, title: 'دیدگاه تأییدنشده روی «مانتو کتان سبک»', sub: 'سارا', level: 'action', ref: { tab: 'reviews', id: 12 } },
        { id: 's-3-l', type: 'stock', ts: now - 86400 * 2, title: 'موجودی کم: پاوربانک کوچک', sub: '', level: 'warn', ref: { tab: 'products', id: 3 } },
      ] } };
    }
    if (!route.startsWith('/bazar/v1/push/')) return null;
    const r = route.slice('/bazar/v1/push/'.length);
    if (r === 'status' && method === 'GET') return { code: 200, obj: { configured: !!state.sa, project_id: state.sa ? state.sa.project_id : '', devices: state.devices.length, types: state.types, can_config: true } };
    if (r === 'register' && method === 'POST') {
      const t = inp && inp.token;
      if (typeof t !== 'string' || t.length < 50) return { code: 400, obj: { code: 'bazar_bad_request', message: 'توکن دستگاه نامعتبر است.' } };
      state.devices = [t, ...state.devices.filter((x) => x !== t)].slice(0, 10);
      return { code: 200, obj: { registered: true, devices: state.devices.length } };
    }
    if (r === 'unregister' && method === 'POST') { state.devices = state.devices.filter((x) => x !== (inp && inp.token)); return { code: 200, obj: { unregistered: true, devices: state.devices.length } }; }
    if (r === 'config' && method === 'POST') {
      if (inp && inp.clear) { state.sa = null; return { code: 200, obj: { configured: false } }; }
      if (inp && inp.types) state.types = { order: !!inp.types.order, review: !!inp.types.review };
      if (inp && inp.service_account !== undefined) {
        let sa; try { sa = typeof inp.service_account === 'string' ? JSON.parse(inp.service_account) : inp.service_account; } catch { sa = null; }
        if (!sa || !sa.project_id || !sa.client_email || !String(sa.private_key || '').includes('BEGIN PRIVATE KEY')) return { code: 400, obj: { code: 'bazar_bad_request', message: 'فایل JSON حساب سرویس (Service Account) معتبر نیست.' } };
        state.sa = { project_id: sa.project_id };
      }
      return { code: 200, obj: { configured: !!state.sa, project_id: state.sa ? state.sa.project_id : '', types: state.types } };
    }
    if (r === 'test' && method === 'POST') {
      if (!state.sa) return { code: 409, obj: { code: 'bazar_not_configured', message: 'ابتدا کلید Firebase را در تنظیمات اعلان ثبت کنید.' } };
      if (!state.devices.length) return { code: 409, obj: { code: 'bazar_no_device', message: 'هیچ دستگاهی برای شما ثبت نشده است.' } };
      state.tests++;
      return { code: 200, obj: { results: state.devices.map((d) => ({ device: d.slice(0, 6) + '…' + d.slice(-4), ok: true, code: 200, error: '' })) } };
    }
    return { code: 404, obj: { code: 'rest_no_route', message: 'No route' } };
  };
}
