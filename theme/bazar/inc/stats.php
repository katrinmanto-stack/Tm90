<?php
/**
 * آمار بازدید فروشگاه (قالب ۴٫۱۴) — بدون کوکی، بدون ذخیره‌ی IP یا نشانی صفحه، سازگار با کش صفحه.
 *
 * جریان: assets/stats.js بعد از بارگذاری صفحه یک پیام کوچک به POST /bazar/v1/hit می‌فرستد (نوع صفحه، شناسه‌ی محصول/دسته،
 * منبع ورود، عرض صفحه). سرور فقط شمارنده‌های روزانه را زیاد می‌کند (جدول bazar_stats). بازدیدکننده‌ی یکتا با یک «هش» روزانه
 * از IP+مرورگر+نمک سایت شمرده می‌شود که فقط ۲ روز نگه داشته می‌شود (جدول bazar_stats_v) و قابل برگشت به IP نیست.
 * «افزودن به سبد» از هوک ووکامرس سمت سرور شمرده می‌شود. سفارش‌ها و درآمد هنگام گزارش از خود ووکامرس خوانده می‌شوند.
 *
 * GET /bazar/v1/stats?range=today|7|30   (فقط مدیر/مدیر فروشگاه)
 * تنظیم: «stats_on» (پیش‌فرض روشن). ربات‌ها، مدیران و پیش‌نمایش اپ شمرده نمی‌شوند.
 */
if (!defined('ABSPATH')) exit;

define('BAZAR_STATS_DB', 1);

function bazar_stats_on() { return function_exists('bazar_value') && (bool) bazar_value('stats_on'); }
function bazar_stats_table($n) { global $wpdb; return $wpdb->prefix . $n; }
function bazar_stats_can() { return current_user_can('manage_options') || current_user_can('manage_woocommerce'); }

/** الگوهای تشخیص (در tools/test-stats-classify.py با نمونه‌های واقعی تست می‌شوند) */
function bazar_stats_rx() {
  return array(
    'bot'    => '/bot\b|\bbot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|httpclient|java\/|go-http|ahrefs|semrush|mj12|bingpreview|facebookexternalhit/i',
    'search' => '/(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu|ecosia|startpage|brave|neshan)\./i',
    'social' => '/instagram|facebook|twitter|telegram|whatsapp|linkedin|pinterest|youtube|youtu\.be|aparat|eitaa|rubika|bale\.ai|ble\.ir|(^|\.)t\.me$|(^|\.)wa\.me$|(^|\.)t\.co$|(^|\.)x\.com$/i',
  );
}

/* --------------------------------------------------------------- جدول‌ها */

add_action('init', 'bazar_stats_install');
function bazar_stats_install() {
  if (!bazar_stats_on() || (int) get_option('bazar_stats_db', 0) >= BAZAR_STATS_DB) return;
  if (get_transient('bazar_stats_install_try')) return; // اگر ساخت جدول ممکن نیست، ساعتی یک بار تلاش
  set_transient('bazar_stats_install_try', 1, HOUR_IN_SECONDS);
  global $wpdb;
  require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  $c = $wpdb->get_charset_collate();
  $t = bazar_stats_table('bazar_stats');
  $v = bazar_stats_table('bazar_stats_v');
  dbDelta("CREATE TABLE $t (
  day date NOT NULL,
  k varchar(16) NOT NULL,
  v varchar(80) NOT NULL DEFAULT '',
  n bigint(20) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (day,k,v)
) $c;");
  dbDelta("CREATE TABLE $v (
  day date NOT NULL,
  h char(16) NOT NULL,
  PRIMARY KEY  (day,h)
) $c;");
  if ($wpdb->get_var("SHOW TABLES LIKE '" . esc_sql($t) . "'") === $t) update_option('bazar_stats_db', BAZAR_STATS_DB, true);
}

add_action('init', 'bazar_stats_schedule');
function bazar_stats_schedule() {
  if (bazar_stats_on() && !wp_next_scheduled('bazar_stats_purge')) wp_schedule_event(time() + 600, 'daily', 'bazar_stats_purge');
}
add_action('bazar_stats_purge', 'bazar_stats_purge_run');
function bazar_stats_purge_run() {
  global $wpdb;
  $wpdb->suppress_errors(true);
  $today = current_time('Y-m-d');
  $wpdb->query($wpdb->prepare('DELETE FROM ' . bazar_stats_table('bazar_stats_v') . ' WHERE day < %s', gmdate('Y-m-d', strtotime($today . ' -2 days'))));
  $wpdb->query($wpdb->prepare('DELETE FROM ' . bazar_stats_table('bazar_stats') . ' WHERE day < %s', gmdate('Y-m-d', strtotime($today . ' -400 days'))));
}

/* -------------------------------------------------------------- ابزارها */

function bazar_stats_is_bot($ua) {
  if ($ua === '') return true;
  $rx = bazar_stats_rx();
  return (bool) preg_match($rx['bot'], $ua);
}

function bazar_stats_ip() {
  foreach (array('HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR') as $k) {
    if (!empty($_SERVER[$k])) { $parts = explode(',', (string) $_SERVER[$k]); return trim($parts[0]); }
  }
  return '';
}

/** (کلاس منبع، برچسب) از آدرس ارجاع‌دهنده و utm_source */
function bazar_stats_source($ref, $utm) {
  $rx = bazar_stats_rx();
  $host = '';
  if ($ref !== '') {
    $h = wp_parse_url($ref, PHP_URL_HOST);
    if (is_string($h)) $host = strtolower(preg_replace('/^www\./', '', $h));
  }
  $own = wp_parse_url(home_url(), PHP_URL_HOST);
  $own = is_string($own) ? strtolower(preg_replace('/^www\./', '', $own)) : '';
  if ($host !== '' && $host === $own) $host = ''; // ارجاع داخلی = مستقیم
  $probe = $host !== '' ? $host : strtolower($utm);
  if ($probe === '') return array('direct', '');
  $label = $host !== '' ? $host : 'utm:' . $utm;
  if (preg_match($rx['search'], $probe . '.')) return array('search', $label);
  if (preg_match($rx['social'], $probe)) return array('social', $label);
  return array('ref', $label);
}

function bazar_stats_device($w) {
  $w = (int) $w;
  if ($w <= 0) return 'desktop';
  return $w < 768 ? 'mobile' : ($w < 1100 ? 'tablet' : 'desktop');
}

function bazar_stats_inc($day, $k, $v = '', $n = 1) {
  global $wpdb;
  $wpdb->query($wpdb->prepare('INSERT INTO ' . bazar_stats_table('bazar_stats') . ' (day,k,v,n) VALUES (%s,%s,%s,%d) ON DUPLICATE KEY UPDATE n = n + %d', $day, $k, mb_substr((string) $v, 0, 80), $n, $n));
}

function bazar_stats_skip_user() {
  return is_user_logged_in() && current_user_can('edit_posts');
}

/* -------------------------------------------------------------- ثبت بازدید */

add_action('rest_api_init', 'bazar_stats_routes');
function bazar_stats_routes() {
  register_rest_route('bazar/v1', '/hit', array('methods' => 'POST', 'callback' => 'bazar_stats_hit', 'permission_callback' => '__return_true'));
  register_rest_route('bazar/v1', '/stats', array('methods' => 'GET', 'callback' => 'bazar_stats_report', 'permission_callback' => 'bazar_stats_can'));
}

function bazar_stats_hit($req) {
  $done = new WP_REST_Response(null, 204);
  if (!bazar_stats_on() || (int) get_option('bazar_stats_db', 0) < BAZAR_STATS_DB) return $done;
  if (bazar_stats_skip_user()) return $done;
  $ua = isset($_SERVER['HTTP_USER_AGENT']) ? substr((string) $_SERVER['HTTP_USER_AGENT'], 0, 300) : '';
  if (bazar_stats_is_bot($ua)) return $done;
  $in = $req->get_json_params();
  if (!is_array($in)) return $done;

  $types = array('home', 'shop', 'product', 'cat', 'search', 'cart', 'checkout', 'thanks', 'page', 'post', 'other');
  $t  = isset($in['t']) ? sanitize_key($in['t']) : 'other';
  if (!in_array($t, $types, true)) $t = 'other';
  $id = isset($in['i']) ? absint($in['i']) : 0;
  $day = current_time('Y-m-d');
  $h = substr(hash('sha256', $day . '|' . bazar_stats_ip() . '|' . $ua . '|' . wp_salt('auth')), 0, 16);

  if (wp_using_ext_object_cache()) { // سقف ۹۰ ثبت در دقیقه برای هر بازدیدکننده (جلوگیری از باد کردن آمار)
    $rk = 'bzh_' . substr($h, 0, 12);
    $c = (int) get_transient($rk);
    if ($c >= 90) return $done;
    set_transient($rk, $c + 1, MINUTE_IN_SECONDS);
  }

  global $wpdb;
  $wpdb->suppress_errors(true);
  bazar_stats_inc($day, 'views');
  bazar_stats_inc($day, 'type', $t);
  if ($t === 'product' && $id) bazar_stats_inc($day, 'prod', (string) $id);
  if ($t === 'cat' && $id) bazar_stats_inc($day, 'cat', (string) $id);
  if ($t === 'checkout') bazar_stats_inc($day, 'co');
  if ($t === 'search' && !empty($in['s'])) {
    $q = mb_strtolower(trim(sanitize_text_field((string) $in['s'])));
    $q = mb_substr($q, 0, 60);
    if ($q !== '') bazar_stats_inc($day, 'q', $q);
  }
  $wpdb->query($wpdb->prepare('INSERT IGNORE INTO ' . bazar_stats_table('bazar_stats_v') . ' (day,h) VALUES (%s,%s)', $day, $h));
  if ((int) $wpdb->rows_affected === 1) bazar_stats_inc($day, 'visitors');

  if (!empty($in['f'])) { // اولین صفحه‌ی یک نشست: منبع و دستگاه
    bazar_stats_inc($day, 'sessions');
    bazar_stats_inc($day, 'dev', bazar_stats_device(isset($in['w']) ? $in['w'] : 0));
    $ref = isset($in['r']) ? esc_url_raw(substr((string) $in['r'], 0, 300)) : '';
    $utm = isset($in['u']) ? sanitize_text_field(substr((string) $in['u'], 0, 30)) : '';
    $s = bazar_stats_source($ref, $utm);
    bazar_stats_inc($day, 'src', $s[0]);
    if ($s[1] !== '') bazar_stats_inc($day, 'ref', $s[1]);
  }
  return $done;
}

/** افزودن به سبد (سمت سرور؛ با کش صفحه هم درست شمرده می‌شود) */
add_action('woocommerce_add_to_cart', 'bazar_stats_cart', 10, 2);
function bazar_stats_cart($key, $product_id) {
  if (!bazar_stats_on() || (int) get_option('bazar_stats_db', 0) < BAZAR_STATS_DB || bazar_stats_skip_user()) return;
  $ua = isset($_SERVER['HTTP_USER_AGENT']) ? (string) $_SERVER['HTTP_USER_AGENT'] : '';
  if (bazar_stats_is_bot($ua)) return;
  global $wpdb;
  $wpdb->suppress_errors(true);
  $day = current_time('Y-m-d');
  bazar_stats_inc($day, 'cart');
  bazar_stats_inc($day, 'cartp', (string) absint($product_id));
}

/* --------------------------------------------------- اسکریپت سمت بازدیدکننده */

add_action('wp_enqueue_scripts', 'bazar_stats_assets', 40);
function bazar_stats_assets() {
  if (!bazar_stats_on() || is_admin() || is_customize_preview() || is_preview() || bazar_stats_skip_user()) return;
  if (function_exists('bazar_is_preview') && bazar_is_preview()) return;
  $t = 'other'; $i = 0; $s = '';
  if (is_front_page() || is_home()) $t = 'home';
  elseif (function_exists('is_product') && is_product()) { $t = 'product'; $i = (int) get_queried_object_id(); }
  elseif (function_exists('is_product_category') && is_product_category()) { $t = 'cat'; $i = (int) get_queried_object_id(); }
  elseif (function_exists('is_shop') && is_shop()) $t = 'shop';
  elseif (is_search()) { $t = 'search'; $s = (string) get_search_query(); }
  elseif (function_exists('is_cart') && is_cart()) $t = 'cart';
  elseif (function_exists('is_checkout') && is_checkout()) $t = (function_exists('is_wc_endpoint_url') && is_wc_endpoint_url('order-received')) ? 'thanks' : 'checkout';
  elseif (is_singular('post')) $t = 'post';
  elseif (is_page()) $t = 'page';
  wp_enqueue_script('bazar-stats', get_template_directory_uri() . '/assets/stats.js', array(), BAZAR_V, true);
  wp_localize_script('bazar-stats', 'BAZAR_HIT', array('url' => esc_url_raw(rest_url('bazar/v1/hit')), 't' => $t, 'i' => $i, 's' => $s));
}

/* ------------------------------------------------------------- گزارش */

/** سفارش‌های بازه به تفکیک روز: [day => [placed, paid, revenue]] (کش ۵ دقیقه‌ای) */
function sg81_order_net($o){
  if($o->get_currency()!==get_woocommerce_currency()||!in_array($o->get_status(),['processing','completed','refunded'],true))return null;
  if($o->get_status()==='refunded')return 0.0;
  return max(0,(float)$o->get_total()-(float)$o->get_total_refunded());
}
function sg81_refresh_sales(){
  update_option('sg81_sales_version',wp_generate_uuid4(),false);
}
foreach(['woocommerce_update_order','woocommerce_new_order','woocommerce_delete_order','woocommerce_trash_order','woocommerce_untrash_order','woocommerce_order_refunded','woocommerce_refund_deleted','woocommerce_order_status_changed'] as $hook)
  add_action($hook,'sg81_refresh_sales',99,0);
function bazar_stats_orders($from,$to){
  if(!function_exists('wc_get_orders'))return [];
  $key='sg81_daily_'.md5(implode('|',[$from,$to,get_woocommerce_currency(),wp_timezone_string(),get_option('sg81_sales_version','0')]));
  $cached=get_transient($key);
  if(is_array($cached))return $cached;
  $a=new DateTimeImmutable($from.' 00:00:00',wp_timezone());
  $b=new DateTimeImmutable($to.' 23:59:59',wp_timezone());
  $out=[];
  for($page=1;;$page++){
    $orders=wc_get_orders(['type'=>'shop_order','status'=>array_keys(wc_get_order_statuses()),
      'limit'=>100,'page'=>$page,'orderby'=>'ID','order'=>'DESC',
      'date_created'=>$a->getTimestamp().'...'.$b->getTimestamp()]);
    foreach($orders as $o){
      if(!$o->get_date_created()||$o->get_currency()!==get_woocommerce_currency()||in_array($o->get_status(),['cancelled','failed','refunded','trash','checkout-draft'],true))continue;
      $day=wp_date('Y-m-d',$o->get_date_created()->getTimestamp());
      if(!isset($out[$day]))$out[$day]=['placed'=>0,'paid'=>0,'revenue'=>0];
      $out[$day]['placed']++;
      $net=sg81_order_net($o);
      if($net!==null){$out[$day]['paid']++;$out[$day]['revenue']+=$net;}
    }
    if(count($orders)<100)break;
  }
  set_transient($key,$out,60);
  return $out;
}

function bazar_stats_days($from, $to) {
  $out = array();
  for ($d = strtotime($from . ' 12:00:00 UTC'), $end = strtotime($to . ' 12:00:00 UTC'); $d <= $end; $d += DAY_IN_SECONDS) $out[] = gmdate('Y-m-d', $d);
  return $out;
}

function bazar_stats_sum($daily, $orders, $days) {
  $t = array('views' => 0, 'visitors' => 0, 'sessions' => 0, 'cart' => 0, 'checkout' => 0, 'placed' => 0, 'paid' => 0, 'revenue' => 0);
  $map = array('views' => 'views', 'visitors' => 'visitors', 'sessions' => 'sessions', 'cart' => 'cart', 'checkout' => 'co');
  foreach ($days as $d) {
    foreach ($map as $out => $k) if (isset($daily[$d][$k])) $t[$out] += (int) $daily[$d][$k];
    if (isset($orders[$d])) { $t['placed'] += $orders[$d]['placed']; $t['paid'] += $orders[$d]['paid']; $t['revenue'] += $orders[$d]['revenue']; }
  }
  $t['revenue'] = round($t['revenue'],2);
  return $t;
}

function bazar_stats_top($list, $limit) {
  arsort($list);
  return array_slice($list, 0, $limit, true);
}

function bazar_stats_report($req) {
  global $wpdb;
  $range = sanitize_key((string) $req->get_param('range'));
  $n = $range === 'today' ? 1 : ($range === '30' ? 30 : 7);
  $today = current_time('Y-m-d');
  $from  = gmdate('Y-m-d', strtotime($today . ' 12:00:00 UTC') - ($n - 1) * DAY_IN_SECONDS);
  $pto   = gmdate('Y-m-d', strtotime($from . ' 12:00:00 UTC') - DAY_IN_SECONDS);
  $pfrom = gmdate('Y-m-d', strtotime($pto . ' 12:00:00 UTC') - ($n - 1) * DAY_IN_SECONDS);
  $sn    = max($n, 7);
  $sfrom = gmdate('Y-m-d', strtotime($today . ' 12:00:00 UTC') - ($sn - 1) * DAY_IN_SECONDS);
  $lo    = min($pfrom, $sfrom);

  $out = array(
    'enabled' => bazar_stats_on(), 'ready' => (int) get_option('bazar_stats_db', 0) >= BAZAR_STATS_DB, 'range' => $n === 1 ? 'today' : (string) $n, 'days' => $n,
    'since' => '', 'today' => $today,
    'currency' => function_exists('get_woocommerce_currency_symbol') ? html_entity_decode(get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8') : '',
  );
  $rows = array();
  if ($out['ready']) {
    $wpdb->suppress_errors(true);
    $T = bazar_stats_table('bazar_stats');
    $rows = (array) $wpdb->get_results($wpdb->prepare("SELECT day,k,v,n FROM $T WHERE day BETWEEN %s AND %s", $lo, $today), ARRAY_A);
    $since = $wpdb->get_var("SELECT MIN(day) FROM $T");
    $out['since'] = is_string($since) ? $since : '';
  }
  $daily = array(); $prod = array(); $adds = array(); $cats = array(); $src = array(); $refs = array(); $dev = array(); $qs = array(); $types = array();
  $cur = array_flip(bazar_stats_days($from, $today));
  foreach ($rows as $r) {
    $d = $r['day']; $k = $r['k']; $v = (string) $r['v']; $c = (int) $r['n'];
    if (!isset($daily[$d])) $daily[$d] = array();
    if ($v === '' || in_array($k, array('views', 'visitors', 'sessions', 'cart', 'co'), true)) { $daily[$d][$k] = (isset($daily[$d][$k]) ? $daily[$d][$k] : 0) + $c; continue; }
    if (!isset($cur[$d])) continue; // فهرست‌ها فقط برای بازه‌ی جاری
    switch ($k) {
      case 'prod':  $prod[$v]  = (isset($prod[$v]) ? $prod[$v] : 0) + $c; break;
      case 'cartp': $adds[$v]  = (isset($adds[$v]) ? $adds[$v] : 0) + $c; break;
      case 'cat':   $cats[$v]  = (isset($cats[$v]) ? $cats[$v] : 0) + $c; break;
      case 'src':   $src[$v]   = (isset($src[$v]) ? $src[$v] : 0) + $c; break;
      case 'ref':   $refs[$v]  = (isset($refs[$v]) ? $refs[$v] : 0) + $c; break;
      case 'dev':   $dev[$v]   = (isset($dev[$v]) ? $dev[$v] : 0) + $c; break;
      case 'q':     $qs[$v]    = (isset($qs[$v]) ? $qs[$v] : 0) + $c; break;
      case 'type':  $types[$v] = (isset($types[$v]) ? $types[$v] : 0) + $c; break;
    }
  }
  $orders = bazar_stats_orders($lo, $today);
  $curDays = bazar_stats_days($from, $today);
  $out['totals'] = bazar_stats_sum($daily, $orders, $curDays);
  $out['prev']   = bazar_stats_sum($daily, $orders, bazar_stats_days($pfrom, $pto));
  $out['series'] = array();
  foreach (bazar_stats_days($sfrom, $today) as $d) {
    $o = isset($orders[$d]) ? $orders[$d] : array('placed' => 0, 'paid' => 0, 'revenue' => 0);
    $out['series'][] = array(
      'd' => $d,
      'views'    => isset($daily[$d]['views']) ? (int) $daily[$d]['views'] : 0,
      'visitors' => isset($daily[$d]['visitors']) ? (int) $daily[$d]['visitors'] : 0,
      'placed'   => (int) $o['placed'], 'paid' => (int) $o['paid'], 'revenue' => round($o['revenue'],2),
    );
  }
  $t = $out['totals'];
  $out['funnel'] = array(
    array('k' => 'sessions', 'n' => (int) $t['sessions']),
    array('k' => 'product',  'n' => (int) (isset($types['product']) ? $types['product'] : 0)),
    array('k' => 'cart',     'n' => (int) $t['cart']),
    array('k' => 'checkout', 'n' => (int) $t['checkout']),
    array('k' => 'placed',   'n' => (int) $t['placed']),
    array('k' => 'paid',     'n' => (int) $t['paid']),
  );
  $out['products'] = array();
  foreach (bazar_stats_top($prod, 8) as $id => $views) {
    $p = get_post((int) $id);
    if (!$p) continue;
    $out['products'][] = array('id' => (int) $id, 'name' => html_entity_decode(wp_strip_all_tags(get_the_title($p)), ENT_QUOTES, 'UTF-8'), 'views' => (int) $views, 'adds' => (int) (isset($adds[$id]) ? $adds[$id] : 0), 'url' => get_permalink($p));
  }
  $out['cats'] = array();
  foreach (bazar_stats_top($cats, 5) as $id => $views) {
    $term = get_term((int) $id, 'product_cat');
    if ($term && !is_wp_error($term)) $out['cats'][] = array('id' => (int) $id, 'name' => $term->name, 'views' => (int) $views);
  }
  $out['sources'] = array('direct' => (int) (isset($src['direct']) ? $src['direct'] : 0), 'search' => (int) (isset($src['search']) ? $src['search'] : 0), 'social' => (int) (isset($src['social']) ? $src['social'] : 0), 'ref' => (int) (isset($src['ref']) ? $src['ref'] : 0));
  $out['refs'] = array();
  foreach (bazar_stats_top($refs, 6) as $h => $c) $out['refs'][] = array('host' => (string) $h, 'n' => (int) $c);
  $out['devices'] = array('mobile' => (int) (isset($dev['mobile']) ? $dev['mobile'] : 0), 'tablet' => (int) (isset($dev['tablet']) ? $dev['tablet'] : 0), 'desktop' => (int) (isset($dev['desktop']) ? $dev['desktop'] : 0));
  $out['searches'] = array();
  foreach (bazar_stats_top($qs, 8) as $q => $c) $out['searches'][] = array('q' => (string) $q, 'n' => (int) $c);
  return rest_ensure_response($out);
}
