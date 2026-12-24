// Service worker: پوسته‌ی اپ را کش می‌کند تا سریع و آفلاین‌پذیر باز شود. درخواست‌های API هرگز کش نمی‌شوند.
const CACHE = 'sungold-shell-v93-1';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js','js/festival93.js','js/studio9.js', 'js/stats.js', 'js/ledger.js','js/office8.js', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'js/changes.js', 'js/management.js', 'js/variations.js', 'js/import-pdf.js', 'fonts/Vazirmatn-Variable.woff2', 'js/api.js', 'js/dom.js', 'js/fields.js', 'js/icons.js', 'js/color.js', 'js/products.js', 'js/orders.js', 'js/dashboard.js', 'js/pdf-table.js', 'js/watch92.js', 'js/bgcheck.js', 'js/notify.js', 'js/seo.js', 'js/matting.js','js/matte-worker.js', 'js/grabcut.js', 'js/maxflow.js', 'js/photo.js', 'studio-ai.html', 'manifest.webmanifest', 'icons/icon.svg'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('sungold-shell-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const assets = new Set(SHELL.map(path => new URL(path, self.registration.scope).href));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !assets.has(request.url) || request.headers.has('Authorization')) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(request) || Response.error();
  }));
});
