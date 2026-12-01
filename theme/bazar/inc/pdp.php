<?php
/**
 * صفحه‌ی محصول متقاعدکننده (قالب ۴٫۱۶):
 *  - زیر قیمت: «۲۵٪ تخفیف» و «۳٬۷۰۰٬۰۰۰ تومان سود شما» (محصول متغیر با انتخاب گزینه به‌روز می‌شود)
 *  - خط موجودی: «موجود در انبار» / «فقط N عدد مانده» / «ناموجود» / «پیش‌سفارش» (جای متن پیش‌فرض ووکامرس)
 *  - ناموجود: فرم «وقتی موجود شد خبرم کن» (شماره یا ایمیل) ← جدول bazar_notify ← فهرست در تب «آمار» اپ، با دکمه‌ی واتس‌اپ/پیامک
 *  - زیر دکمه‌ی خرید: ردیف اعتماد (همان «مزایای فروشگاه» صفحه‌ی اصلی؛ از اپ قابل ویرایش)
 * تنظیمات: pdp_modern (پیش‌فرض روشن)، pdp_trust_on. آستانه‌ی «فقط N عدد» همان card_low است.
 * GET/POST /bazar/v1/notify (مدیر): فهرست و «اطلاع دادم». POST /bazar/v1/notify (عمومی): ثبت درخواست.
 */
if (!defined('ABSPATH')) exit;

define('BAZAR_NOTIFY_DB', 1);

function bazar_pdp_on() { return function_exists('bazar_value') && (bool) bazar_value('pdp_modern'); }
function bazar_pdp_n($n) {
  return function_exists('bazar_fa_digits') && function_exists('bazar_fa_digits_on') && bazar_fa_digits_on() ? bazar_fa_digits($n) : (string) $n;
}
function bazar_pdp_money($amount) {
  return html_entity_decode(wp_strip_all_tags(wc_price($amount)), ENT_QUOTES, 'UTF-8');
}

add_filter('body_class', 'bazar_pdp_body_class');
function bazar_pdp_body_class($c) {
  if (bazar_pdp_on()) $c[] = 'bz-pdp';
  return $c;
}

/* ------------------------------------------------------------ تخفیف */

/** [pct, gain, range] یا null. gain به قیمت نمایشی (با مالیات طبق تنظیم ووکامرس) */
function bazar_pdp_save($p) {
  if (!($p instanceof WC_Product) || !$p->is_on_sale()) return null;
  if ($p->is_type('variable')) {
    $pc = function_exists('bazar_sale_percent') ? bazar_sale_percent($p) : 0;
    return $pc > 0 ? array('pct' => $pc, 'gain' => 0, 'range' => true) : null;
  }
  $reg  = (float) wc_get_price_to_display($p, array('price' => (float) $p->get_regular_price()));
  $sale = (float) wc_get_price_to_display($p);
  if ($reg > 0 && $sale > 0 && $sale < $reg) return array('pct' => (int) round(($reg - $sale) / $reg * 100), 'gain' => $reg - $sale, 'range' => false);
  return null;
}

add_action('woocommerce_single_product_summary', 'bazar_pdp_save_html', 11);
function bazar_pdp_save_html() {
  if (!bazar_pdp_on()) return;
  $p = isset($GLOBALS['product']) ? $GLOBALS['product'] : null;
  if (!($p instanceof WC_Product)) return;
  $s = bazar_pdp_save($p);
  $var = $p->is_type('variable');
  if (!$s && !$var) return;
  $pct = $s ? ($s['range'] ? 'تا ' : '') . bazar_pdp_n($s['pct']) . '٪ تخفیف' : '';
  $gain = ($s && $s['gain'] > 0) ? bazar_pdp_money($s['gain']) . ' سود شما' : '';
  echo '<div class="pdp-save"' . ($s ? '' : ' hidden') . '><span class="pdp-pct">' . esc_html($pct) . '</span><span class="pdp-gain">' . esc_html($gain) . '</span></div>';
}

/* ------------------------------------------------------------ موجودی */

/** متن پیش‌فرض ووکامرس برای محصول ساده/خارجی با خط خودمان جایگزین می‌شود (گزینه‌های محصول متغیر دست‌نخورده) */
add_filter('woocommerce_get_stock_html', 'bazar_pdp_hide_wc_stock', 20, 2);
function bazar_pdp_hide_wc_stock($html, $p = null) {
  if (!bazar_pdp_on() || !function_exists('is_product') || !is_product()) return $html;
  if ($p instanceof WC_Product && $p->is_type(array('simple', 'external')) && (int) $p->get_id() === (int) get_queried_object_id()) return '';
  return $html;
}

add_action('woocommerce_single_product_summary', 'bazar_pdp_stock_html', 25);
function bazar_pdp_stock_html() {
  if (!bazar_pdp_on()) return;
  $p = isset($GLOBALS['product']) ? $GLOBALS['product'] : null;
  if (!($p instanceof WC_Product) || $p->is_type('grouped')) return;
  if ($p->is_type('variable') && $p->is_in_stock()) return; // موجودی هر گزینه را ووکامرس بعد از انتخاب نشان می‌دهد
  if (!$p->is_in_stock()) {
    echo '<div class="pdp-stock is-out"><i></i>ناموجود</div>';
    bazar_pdp_notify_form($p);
    return;
  }
  if ($p->is_on_backorder()) { echo '<div class="pdp-stock is-back"><i></i>پیش‌سفارش (ارسال با تأخیر)</div>'; return; }
  $limit = function_exists('bazar_value') ? (int) bazar_value('card_low') : 0;
  $q = $p->managing_stock() ? (int) $p->get_stock_quantity() : 0;
  if ($limit > 0 && $q > 0 && $q <= $limit) echo '<div class="pdp-stock is-low"><i></i>' . esc_html('فقط ' . bazar_pdp_n($q) . ' عدد مانده؛ زودتر سفارش دهید') . '</div>';
  else echo '<div class="pdp-stock is-in"><i></i>موجود در انبار</div>';
}

function bazar_pdp_notify_form($p) {
  if ((int) get_option('bazar_notify_db', 0) < BAZAR_NOTIFY_DB) return;
  echo '<form class="pdp-notify" data-pid="' . (int) $p->get_id() . '" novalidate>'
     . '<label for="pdpn-c">وقتی موجود شد خبرم کن</label>'
     . '<div class="pdp-notify-row"><input id="pdpn-c" type="text" inputmode="tel" autocomplete="tel" maxlength="120" placeholder="شماره موبایل یا ایمیل">'
     . '<button type="submit" class="btn">ثبتم کن</button></div>'
     . '<p class="pdp-notify-msg" role="status" aria-live="polite"></p></form>';
}

/* ------------------------------------------------- پیام‌های ارسال و ضمانت */

add_action('woocommerce_single_product_summary', 'bazar_pdp_notes_html', 26);
function bazar_pdp_notes_html() {
  if (!bazar_pdp_on() || !function_exists('bazar_opt')) return;
  $lines = array_values(array_filter(array_map('trim', preg_split('/\r\n|\r|\n/', bazar_opt('pdp_notes')))));
  if (!$lines) return;
  $ck = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></svg>';
  $out = '';
  foreach (array_slice($lines, 0, 6) as $l) $out .= '<li>' . $ck . '<span>' . esc_html(mb_substr($l, 0, 120)) . '</span></li>';
  echo '<ul class="pdp-notes">' . $out . '</ul>';
}

/* --------------------------------------------- دکمه‌های ارتباطی (ticket) */

function bazar_pdp_contact_icon($k) {
  $d = array(
    'wa' => 'M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3zM9 8.6c.2 3.4 3 6.2 6.4 6.4l1.1-1.5-2.1-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2.1z',
    'tg' => 'M21 4L3 11l6 2.2L11 20l3-4.2 5 3.7zM9 13.2L17.5 7',
    'bl' => 'M6 4h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-5l-4 4v-4H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.6 10.6l2.4 2.4 4.4-4.6',
    'ig' => 'M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zM12 8a4 4 0 1 0 .01 0M17.3 6.7v.01',
  );
  return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' . (isset($d[$k]) ? $d[$k] : '') . '"/></svg>';
}

add_action('woocommerce_single_product_summary', 'bazar_pdp_contact_html', 38);
function bazar_pdp_contact_html() {
  if (!bazar_pdp_on() || !(function_exists('bazar_value') && (bool) bazar_value('pdp_contact_on')) || !function_exists('bazar_opt')) return;
  $p = isset($GLOBALS['product']) ? $GLOBALS['product'] : null;
  if (!($p instanceof WC_Product)) return;
  $items = array();
  $wa = bazar_opt('whatsapp');
  if ($wa !== '' && function_exists('bazar_wa_url') && ($u = bazar_wa_url($wa)) !== '') {
    $items[] = array('wa', 'ارتباط در واتس‌اپ', $u . '?text=' . rawurlencode('سلام، درباره‌ی «' . $p->get_name() . '» سؤال دارم: ' . get_permalink($p->get_id())));
  }
  foreach (array(array('tg', 'telegram', 'ارتباط در تلگرام'), array('bl', 'bale', 'ارتباط در بله'), array('ig', 'instagram', 'ارتباط در اینستاگرام')) as $r) {
    $u = bazar_opt($r[1]);
    if ($u !== '') $items[] = array($r[0], $r[2], $u);
  }
  if (!$items) return;
  $out = '';
  foreach ($items as $it) {
    $out .= '<a class="pdp-ct ' . $it[0] . '" href="' . esc_url($it[2]) . '" target="_blank" rel="noopener"><span class="ib">' . bazar_pdp_contact_icon($it[0]) . '</span><span class="t">' . esc_html($it[1]) . '</span></a>';
  }
  echo '<div class="pdp-contact"><h3>پرسش دارید؟ همین حالا بپرسید</h3><div class="pdp-contact-grid">' . $out . '</div></div>';
}

/* ------------------------------------------------------------ اعتماد */

function bazar_pdp_icon($k) {
  $p = array(
    'truck'   => 'M3 6h11v9H3zM14 9h4l3 3v3h-7M7 18a1.7 1.7 0 1 0 0-.01M17 18a1.7 1.7 0 1 0 0-.01',
    'shield'  => 'M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6zM8.5 12l2.5 2.5L16 9.5',
    'lock'    => 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    'headset' => 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3zM20 19c0 1.5-2 2-5 2',
  );
  $d = isset($p[$k]) ? $p[$k] : '';
  return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' . $d . '"/></svg>';
}

add_action('woocommerce_single_product_summary', 'bazar_pdp_trust_html', 36);
function bazar_pdp_trust_html() {
  if (!bazar_pdp_on() || !(function_exists('bazar_value') && (bool) bazar_value('pdp_trust_on')) || !function_exists('bazar_benefits')) return;
  $icons = array('truck', 'shield', 'lock', 'headset');
  $out = '';
  $i = 0;
  foreach (bazar_benefits() as $b) {
    if ($i >= 4) break;
    $out .= '<li>' . bazar_pdp_icon($icons[$i]) . '<span><b>' . esc_html($b[0]) . '</b>' . ($b[1] !== '' ? '<small>' . esc_html($b[1]) . '</small>' : '') . '</span></li>';
    $i++;
  }
  if ($out !== '') echo '<ul class="pdp-trust">' . $out . '</ul>';
}

/* ------------------------------------------------------- اسکریپت صفحه */

add_action('wp_enqueue_scripts', 'bazar_pdp_assets', 35);
function bazar_pdp_assets() {
  if (!bazar_pdp_on() || !function_exists('is_product') || !is_product()) return;
  wp_enqueue_script('bazar-pdp', get_template_directory_uri() . '/assets/pdp.js', array('jquery'), BAZAR_V, true);
  $cur = function_exists('get_woocommerce_currency_symbol') ? html_entity_decode(get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8') : '';
  wp_localize_script('bazar-pdp', 'BAZAR_PDP', array(
    'cur' => $cur, 'fa' => function_exists('bazar_fa_digits_on') && bazar_fa_digits_on() ? 1 : 0,
    'notify' => esc_url_raw(rest_url('bazar/v1/notify')),
  ));
}

/* --------------------------------------------------- «خبرم کن»: جدول و API */

add_action('init', 'bazar_notify_install');
function bazar_notify_install() {
  if (!bazar_pdp_on() || (int) get_option('bazar_notify_db', 0) >= BAZAR_NOTIFY_DB) return;
  if (get_transient('bazar_notify_install_try')) return;
  set_transient('bazar_notify_install_try', 1, HOUR_IN_SECONDS);
  global $wpdb;
  require_once ABSPATH . 'wp-admin/includes/upgrade.php';
  $t = $wpdb->prefix . 'bazar_notify';
  dbDelta("CREATE TABLE $t (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  product_id bigint(20) unsigned NOT NULL,
  contact varchar(120) NOT NULL,
  created datetime NOT NULL,
  PRIMARY KEY  (id),
  KEY product_id (product_id)
) " . $wpdb->get_charset_collate() . ';');
  if ($wpdb->get_var("SHOW TABLES LIKE '" . esc_sql($t) . "'") === $t) update_option('bazar_notify_db', BAZAR_NOTIFY_DB, true);
}

add_action('rest_api_init', 'bazar_notify_routes');
function bazar_notify_routes() {
  register_rest_route('bazar/v1', '/notify', array(
    array('methods' => 'POST', 'callback' => 'bazar_notify_add', 'permission_callback' => '__return_true'),
    array('methods' => 'GET', 'callback' => 'bazar_notify_list', 'permission_callback' => 'bazar_notify_can'),
  ));
  register_rest_route('bazar/v1', '/notify/done', array('methods' => 'POST', 'callback' => 'bazar_notify_done', 'permission_callback' => 'bazar_notify_can'));
}
function bazar_notify_can() { return current_user_can('manage_options') || current_user_can('manage_woocommerce'); }

/** شماره‌ی تماس یا ایمیل معتبر ← مقدار پاک‌شده، وگرنه '' */
function bazar_notify_clean($c) {
  $c = trim(sanitize_text_field((string) $c));
  if ($c === '') return '';
  if (is_email($c)) return strtolower($c);
  $n = function_exists('bazar_wa_clean') ? bazar_wa_clean($c) : preg_replace('/\D+/', '', $c);
  $digits = strlen(preg_replace('/\D+/', '', $n));
  return ($digits >= 10 && $digits <= 15) ? $n : '';
}

function bazar_notify_add($req) {
  if (!bazar_pdp_on() || (int) get_option('bazar_notify_db', 0) < BAZAR_NOTIFY_DB) return new WP_Error('bazar_off', 'ثبت درخواست فعال نیست.', array('status' => 503));
  $in = $req->get_json_params();
  if (!is_array($in)) return new WP_Error('bazar_bad_request', 'درخواست نامعتبر است.', array('status' => 400));
  $pid = isset($in['p']) ? absint($in['p']) : 0;
  $p = $pid ? wc_get_product($pid) : null;
  if (!$p || $p->get_status() !== 'publish') return new WP_Error('bazar_not_found', 'محصول پیدا نشد.', array('status' => 404));
  $c = bazar_notify_clean(isset($in['c']) ? $in['c'] : '');
  if ($c === '') return new WP_Error('bazar_bad_contact', 'شماره‌ی موبایل یا ایمیل را درست وارد کنید.', array('status' => 400));

  $ip = '';
  foreach (array('HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR') as $k) {
    if (!empty($_SERVER[$k])) { $parts = explode(',', (string) $_SERVER[$k]); $ip = trim($parts[0]); break; }
  }
  $rk = 'bzn_' . substr(md5($ip . current_time('Y-m-d')), 0, 12);
  $n = (int) get_transient($rk);
  if ($n >= 8) return new WP_Error('bazar_rate', 'تعداد درخواست‌ها زیاد شد؛ بعداً دوباره امتحان کنید.', array('status' => 429));
  set_transient($rk, $n + 1, DAY_IN_SECONDS);

  global $wpdb;
  $wpdb->suppress_errors(true);
  $t = $wpdb->prefix . 'bazar_notify';
  $has = $wpdb->get_var($wpdb->prepare("SELECT id FROM $t WHERE product_id = %d AND contact = %s LIMIT 1", $pid, $c));
  if (!$has) $wpdb->insert($t, array('product_id' => $pid, 'contact' => $c, 'created' => current_time('mysql')), array('%d', '%s', '%s'));
  return rest_ensure_response(array('ok' => true));
}

function bazar_notify_list() {
  global $wpdb;
  $out = array('items' => array(), 'total' => 0);
  if ((int) get_option('bazar_notify_db', 0) < BAZAR_NOTIFY_DB) return rest_ensure_response($out);
  $wpdb->suppress_errors(true);
  $t = $wpdb->prefix . 'bazar_notify';
  $rows = (array) $wpdb->get_results("SELECT id, product_id, contact, created FROM $t ORDER BY created ASC LIMIT 1000", ARRAY_A);
  $by = array();
  foreach ($rows as $r) {
    $pid = (int) $r['product_id'];
    if (!isset($by[$pid])) {
      $p = wc_get_product($pid);
      if (!$p) continue;
      $by[$pid] = array(
        'product'  => array('id' => $pid, 'name' => html_entity_decode(wp_strip_all_tags($p->get_name()), ENT_QUOTES, 'UTF-8'), 'url' => get_permalink($pid), 'in_stock' => (bool) $p->is_in_stock(),
                            'qty' => $p->managing_stock() ? (int) $p->get_stock_quantity() : null),
        'contacts' => array(),
      );
    }
    $by[$pid]['contacts'][] = array('id' => (int) $r['id'], 'c' => (string) $r['contact'], 't' => (int) strtotime($r['created']));
    $out['total']++;
  }
  $items = array_values($by);
  usort($items, function ($a, $b) { // اول محصول‌هایی که دوباره موجود شده‌اند (وقت خبردادن)، بعد پرمتقاضی‌ها
    if ($a['product']['in_stock'] !== $b['product']['in_stock']) return $a['product']['in_stock'] ? -1 : 1;
    return count($b['contacts']) - count($a['contacts']);
  });
  $out['items'] = $items;
  return rest_ensure_response($out);
}

function bazar_notify_done($req) {
  global $wpdb;
  $in = $req->get_json_params();
  $ids = is_array($in) && isset($in['ids']) && is_array($in['ids']) ? array_values(array_filter(array_map('absint', $in['ids']))) : array();
  if (!$ids) return new WP_Error('bazar_bad_request', 'شناسه‌ای داده نشد.', array('status' => 400));
  $ids = array_slice($ids, 0, 200);
  $t = $wpdb->prefix . 'bazar_notify';
  $wpdb->query("DELETE FROM $t WHERE id IN (" . implode(',', $ids) . ')');
  return rest_ensure_response(array('ok' => true, 'removed' => count($ids)));
}

/** درخواست‌های بیش از ۱۸۰ روز پیش پاک می‌شود */
add_action('bazar_stats_purge', 'bazar_notify_purge');
function bazar_notify_purge() {
  global $wpdb;
  $wpdb->suppress_errors(true);
  $wpdb->query($wpdb->prepare('DELETE FROM ' . $wpdb->prefix . 'bazar_notify WHERE created < %s', gmdate('Y-m-d H:i:s', time() - 180 * DAY_IN_SECONDS)));
}
