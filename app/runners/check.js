/* بررسی خودکار سفارش‌ها در پس‌زمینه (Capacitor Background Runner) — بدون Firebase.
   اندروید این اسکریپت را هر ~۱۵ دقیقه (حداقل فاصله‌ی سیستم) اجرا می‌کند؛ فید سایت را می‌خواند و برای مورد تازه اعلان محلی می‌دهد.
   این محیط DOM و localStorage ندارد: اطلاعات اتصال از خود اپ با رویداد saveCreds می‌رسد و در CapacitorKV می‌ماند.
   رویدادها: saveCreds | clearCreds | markSeen | checkFeed */

var SEEN_MAX = 300;

function kvGet(k) {
  try { var r = CapacitorKV.get(k); return r && typeof r === 'object' ? r.value : r; } catch (e) { return null; }
}
function kvSet(k, v) { CapacitorKV.set(k, v); }
function kvDel(k) { try { CapacitorKV.remove(k); } catch (e) { /* نبود */ } }
function readJson(k, d) { try { var v = kvGet(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }

// این محیط btoa/TextEncoder تضمین‌شده ندارد؛ Base64 خودمان (UTF-8) برای هدر Basic.
function b64(str) {
  var bytes = [];
  var s = unescape(encodeURIComponent(str));
  for (var i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', out = '';
  for (var j = 0; j < bytes.length; j += 3) {
    var a = bytes[j], b = bytes[j + 1], c = bytes[j + 2];
    out += A[a >> 2] + A[((a & 3) << 4) | ((b || 0) >> 4)] + (b === undefined ? '=' : A[((b & 15) << 2) | ((c || 0) >> 6)]) + (c === undefined ? '=' : A[c & 63]);
  }
  return out;
}

function feedUrl(c) {
  var q = 'limit=40';
  return c.restStyle === 'plain' ? c.site + '/?rest_route=/bazar/v1/feed&' + q : c.site + '/wp-json/bazar/v1/feed?' + q;
}

function hash(s) { // شناسه‌ی عددی پایدار برای اعلان (هم‌یک مورد → هم‌یک اعلان)
  var h = 0;
  for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; }
  return Math.abs(h) % 2000000000;
}

function notify(list) {
  CapacitorNotifications.schedule(list.map(function (n) {
    return { id: n.id, title: n.title, body: n.body, scheduleAt: new Date(Date.now() + 800) };
  }));
}

/** هسته‌ی بررسی؛ جدا از رویداد تا در Node هم تست شود. */
async function checkFeed() {
  var c = readJson('creds', null);
  if (!c || !c.site || !c.user || !c.pass) return 'no-creds';
  var res = await fetch(feedUrl(c), { headers: { Accept: 'application/json', Authorization: 'Basic ' + b64(c.user + ':' + c.pass) } });
  if (!res.ok) return 'http-' + res.status;
  var data = await res.json();
  if(kvGet('creds')!==JSON.stringify(c))return 'connection-changed';
  var items = (data && data.items) || [];
  var seen = readJson('seen', null);
  var ids = items.map(function (i) { return i.id; });

  if (seen === null) { // اولین اجرا: فقط وضعیت فعلی را می‌شناسیم، اعلان نمی‌دهیم (جلوگیری از سیل اعلان)
    kvSet('seen', JSON.stringify(ids.slice(0, SEEN_MAX)));
    return 'seeded';
  }
  var known = {};
  seen.forEach(function (id) { known[id] = 1; });
  var fresh = items.filter(function (i) { return !known[i.id] && (typeof i.notify==='boolean'?i.notify:(i.type === 'review' || (i.type === 'order' && i.level === 'action'))); });

  if (fresh.length === 1 || fresh.length === 2 || fresh.length === 3) {
    notify(fresh.map(function (i) {
      return { id: hash(i.id), title: i.type === 'review' ? 'دیدگاه جدید' : i.type==='order'?'سفارش جدید':i.title, body: i.type==='review'||i.type==='order'?i.title + (i.sub ? ' — ' + i.sub : ''):(i.sub||'سان‌گلد') };
    }));
  } else if (fresh.length > 3) {
    notify([{ id: hash('summary-' + fresh[0].id), title: fresh.length + ' مورد جدید', body: 'برای دیدن جزئیات مرکز اعلان‌ها را باز کنید.' }]);
  }
  var merged = ids.concat(seen.filter(function (id) { return ids.indexOf(id) === -1; })).slice(0, SEEN_MAX);
  kvSet('seen', JSON.stringify(merged));
  return fresh.length ? 'notified-' + fresh.length : 'none';
}

addEventListener('test91',function(resolve,reject){
 try{notify([{id:91551,title:'سان‌گلد',body:'آزمایش اعلان محلی گوشی'}]);resolve()}catch(e){reject(e)}
});
addEventListener('checkFeed', function (resolve, reject) {
  checkFeed().then(function () { resolve(); }, function (e) { reject(e); });
});
addEventListener('saveCreds', function (resolve, reject, args) {
  try {
    if (!args || !args.site || !args.user || !args.pass) throw new Error('creds');
    var old=readJson('creds',null);
    if(old&&(old.site!==args.site.replace(/\/+$/,'')||old.user!==args.user))kvDel('seen');
    kvSet('creds', JSON.stringify({ site: String(args.site).replace(/\/+$/, ''), user: String(args.user), pass: String(args.pass), restStyle: args.restStyle === 'plain' ? 'plain' : '' }));
    resolve();
  } catch (e) { reject(e); }
});
addEventListener('clearCreds', function (resolve) { kvDel('creds'); kvDel('seen'); resolve(); });
addEventListener('markSeen', function (resolve, reject, args) { // اپ باز است و کاربر این موارد را دیده؛ دوباره اعلان نده
  try {
    var add = (args && args.ids) || [];
    var seen = readJson('seen', []);
    var merged = add.concat(seen.filter(function (id) { return add.indexOf(id) === -1; })).slice(0, SEEN_MAX);
    kvSet('seen', JSON.stringify(merged));
    resolve();
  } catch (e) { reject(e); }
});

if (typeof module !== 'undefined' && module.exports) module.exports = { checkFeed: checkFeed, b64: b64, hash: hash };
