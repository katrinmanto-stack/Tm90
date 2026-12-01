// شبیه‌ساز GET /bazar/v1/stats (قالب ۴٫۱۴+) — فقط برای تست اپ؛ داده‌ی ساختگی و قطعی (بدون تصادفی).
//   MOCK_STATS=off       → ۴۰۴ (قالب قدیمی)
//   MOCK_STATS=disabled  → ثبت آمار خاموش
export function statsApi() {
  return (route, method, inp, q) => {
    if (route !== '/bazar/v1/stats' || method !== 'GET') return null;
    const mode = process.env.MOCK_STATS || 'on';
    if (mode === 'off') return { code: 404, obj: { code: 'rest_no_route', message: 'No route was found matching the URL and request method.' } };
    const range = q.get('range') || '7', n = range === '30' ? 30 : range === 'today' ? 1 : 7;
    if (mode === 'disabled') return { code: 200, obj: { enabled: false, ready: true, range, currency: 'تومان', series: [], totals: {}, prev: {}, products: [] } };
    const day = 86400000, now = Date.now();
    const series = Array.from({ length: n }, (_, k) => {
      const i = n - 1 - k, dt = new Date(now - i * day), d = dt.toISOString().slice(0, 10);
      const wave = 1 + Math.sin((n - i) * 0.9) * 0.6;
      return { d, visitors: Math.round(40 * wave) + 10, views: Math.round(120 * wave) + 30, placed: k % 3 === 0 ? 0 : 1 + (k % 2), revenue: k % 3 === 0 ? 0 : Math.round(900000 * wave) };
    });
    const sum = (key) => series.reduce((a, s) => a + s[key], 0);
    const totals = { visitors: sum('visitors'), views: sum('views'), sessions: sum('visitors') + 12, adds: 18, checkouts: 9, placed: sum('placed'), paid: sum('placed') - 1, revenue: sum('revenue') };
    return { code: 200, obj: {
      enabled: true, ready: true, range, since: series[0].d, currency: 'تومان', series, totals, prev: { visitors: 30, views: 90, sessions: 40, placed: 1, revenue: 500000 },
      funnel: [{ k: 'sessions', n: totals.sessions }, { k: 'product', n: 60 }, { k: 'cart', n: 18 }, { k: 'checkout', n: 9 }, { k: 'placed', n: totals.placed }, { k: 'paid', n: totals.paid }],
      products: [{ id: 1, name: 'مانتو کتان سبک', url: 'http://localhost/p/1', views: 88, adds: 9 }, { id: 2, name: 'هندزفری بی‌سیم', url: 'http://localhost/p/2', views: 61, adds: 4 }, { id: 3, name: 'شال نخی طرح‌دار', url: 'http://localhost/p/3', views: 40, adds: 0 }],
      cats: [], refs: [], sources: { search: 30, social: 10, direct: 20, ref: 5 }, devices: { mobile: 40, tablet: 3, desktop: 22 }, searches: [],
    } };
  };
}
