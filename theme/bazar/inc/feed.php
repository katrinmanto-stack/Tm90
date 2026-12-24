<?php
/**
 * خلاصه‌ی داشبورد و فید اعلان‌ها — namespace: bazar/v1
 *
 * GET /dashboard   شمارنده‌ها: محصولات (کل، منتشرشده، پیش‌نویس، ناموجود، موجودی کم)، مشتریان، دیدگاه‌های تأییدنشده، کوپن‌های فعال
 * GET /feed        رویدادهای اخیر فروشگاه (سفارش جدید، دیدگاه تأییدنشده، موجودی کم/تمام‌شده)؛ ?limit=۱ تا ۵۰ (پیش‌فرض ۴۰)
 *
 * فید جدول جدیدی نمی‌سازد: هر مورد از داده‌ی واقعی ووکامرس/وردپرس خوانده می‌شود. «خوانده‌شدن» در خود اپ نگه‌داری می‌شود
 * (هر مورد شناسه‌ی پایدار دارد: o-۱۰۰۱، r-۱۲، s-۵۵). دسترسی: manage_woocommerce.
 */
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', 'bazar_feed_routes');
function bazar_feed_routes() {
  $ns = 'bazar/v1';
  register_rest_route($ns, '/dashboard', array(
    'methods' => 'GET', 'callback' => 'bazar_feed_rest_dashboard', 'permission_callback' => 'bazar_feed_can',
  ));
  register_rest_route($ns, '/feed', array(
    'methods' => 'GET', 'callback' => 'bazar_feed_rest_feed', 'permission_callback' => 'bazar_feed_can',
  ));
}

function bazar_feed_can() {
  return function_exists('wc_get_orders') && current_user_can('manage_woocommerce');
}

function bazar_feed_low_threshold() {
  return (int)sg91_config()['threshold'];
}

/** تعداد محصولات با شرط متا؛ فقط found_posts خوانده می‌شود. */
function bazar_feed_count_products($meta_query) {
  $q = new WP_Query(array(
    'post_type' => 'product', 'post_status' => 'publish', 'fields' => 'ids',
    'posts_per_page' => 1, 'meta_query' => $meta_query,
  ));
  return (int) $q->found_posts;
}

function bazar_feed_low_query() {
  return array(
    'relation' => 'AND',
    array('key' => '_manage_stock', 'value' => 'yes'),
    array('key' => '_stock', 'value' => bazar_feed_low_threshold(), 'compare' => '<=', 'type' => 'NUMERIC'),
    array('key' => '_stock', 'value' => 0, 'compare' => '>', 'type' => 'NUMERIC'),
  );
}

function bazar_feed_rest_dashboard() {
  $pc = wp_count_posts('product');
  $publish = isset($pc->publish) ? (int) $pc->publish : 0;
  $draft   = isset($pc->draft) ? (int) $pc->draft : 0;
  $private = isset($pc->private) ? (int) $pc->private : 0;

  $cu = new WP_User_Query(array('role' => 'customer', 'fields' => 'ID', 'number' => 1, 'count_total' => true));
  $cn = new WP_User_Query(array(
    'role' => 'customer', 'fields' => 'ID', 'number' => 1, 'count_total' => true,
    'date_query' => array(array('after' => gmdate('Y-m-d H:i:s', time() - 30 * DAY_IN_SECONDS), 'column' => 'user_registered')),
  ));

  $hold = (int) get_comments(array('post_type' => 'product', 'type' => 'review', 'parent' => 0, 'status' => 'hold', 'count' => true));

  $coupons = 0;
  if (post_type_exists('shop_coupon')) {
    $cp = wp_count_posts('shop_coupon');
    $coupons = isset($cp->publish) ? (int) $cp->publish : 0; // منقضی‌ها هم شمرده می‌شوند؛ وضعیت دقیق در /coupons است
  }

  return rest_ensure_response(array(
    'products' => array(
      'total'        => $publish + $draft + $private,
      'publish'      => $publish,
      'draft'        => $draft,
      'out_of_stock' => bazar_feed_count_products(array(array('key' => '_stock_status', 'value' => 'outofstock'))),
      'low_stock'    => bazar_feed_count_products(bazar_feed_low_query()),
    ),
    'customers' => array('total' => (int) $cu->get_total(), 'new_30d' => (int) $cn->get_total()),
    'reviews'   => array('hold' => $hold),
    'coupons'   => array('published' => $coupons),
    'currency'  => function_exists('get_woocommerce_currency_symbol') ? html_entity_decode(get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8') : '',
  ));
}

/* ------------------------------------------------------------ فید */

function bazar_feed_fmt_money($v) {
  return number_format_i18n((float) $v, 0);
}

function bazar_feed_orders(&$items) {
  $labels = wc_get_order_statuses();
  $orders = wc_get_orders(array('limit' => 15, 'orderby' => 'modified', 'order' => 'DESC', 'status' => array_keys($labels)));
  foreach ((array) $orders as $o) {
    if (!($o instanceof WC_Order)) continue;
    $d = $o->get_date_modified()?:$o->get_date_created();
    if (!$d) continue;
    $st = $o->get_status();
    $name = trim($o->get_billing_first_name() . ' ' . $o->get_billing_last_name());
    $items[] = array(
      'id'    => 'o-' . $o->get_id().'-'.$st,
      'type'  => 'order',
      'ts'    => (int) $d->getTimestamp(),
      'title' => 'سفارش ' . $o->get_order_number() . ($name !== '' ? ' · ' . $name : ''),
      'sub'   => (isset($labels['wc-' . $st]) ? $labels['wc-' . $st] : $st) . ' · ' . bazar_feed_fmt_money($o->get_total()),
      'level' => in_array($st, array('processing', 'on-hold', 'bazar-request'), true) ? 'action' : 'info',
      'ref'   => array('tab' => 'orders', 'id' => (int) $o->get_id()),
    );
  }
}

function bazar_feed_reviews(&$items) {
  if (!current_user_can('moderate_comments')) return;
  $rows = get_comments(array('post_type' => 'product', 'type' => 'review', 'parent' => 0, 'status' => 'hold', 'number' => 10, 'orderby' => 'comment_date_gmt', 'order' => 'DESC'));
  foreach ((array) $rows as $c) {
    $pid = (int) $c->comment_post_ID;
    $items[] = array(
      'id'    => 'r-' . (int) $c->comment_ID,
      'type'  => 'review',
      'ts'    => (int) strtotime($c->comment_date_gmt . ' UTC'),
      'title' => 'دیدگاه تأییدنشده روی «' . html_entity_decode(wp_strip_all_tags(get_the_title($pid)), ENT_QUOTES, 'UTF-8') . '»',
      'sub'   => (string) $c->comment_author,
      'level' => 'action',
      'ref'   => array('tab' => 'reviews', 'id' => (int) $c->comment_ID),
    );
  }
}

function bazar_feed_stock(&$items) {
  if (!current_user_can('edit_products')) return;
  $groups = array(
    array('q' => array(array('key' => '_stock_status', 'value' => 'outofstock')), 'label' => 'ناموجود شد'),
    array('q' => bazar_feed_low_query(), 'label' => 'موجودی کم'),
  );
  foreach ($groups as $g) {
    $q = new WP_Query(array(
      'post_type' => 'product', 'post_status' => 'publish', 'posts_per_page' => 8,
      'orderby' => 'modified', 'order' => 'DESC', 'meta_query' => $g['q'], 'no_found_rows' => true,
    ));
    foreach ($q->posts as $post) {
      $items[] = array(
        'id'    => get_post_meta($post->ID,'_sg91_event',true)?:('s-' . (int) $post->ID . '-' . ($g['label'] === 'ناموجود شد' ? 'o' : 'l')),
        'type'  => 'stock',
        'ts'    => (int) strtotime($post->post_modified_gmt . ' UTC'),
        'title' => $g['label'] . ': ' . html_entity_decode(wp_strip_all_tags($post->post_title), ENT_QUOTES, 'UTF-8'),
        'sub'   => '',
        'level' => 'warn',
        'ref'   => array('tab' => 'products', 'id' => (int) $post->ID),
      );
    }
  }
}

function bazar_feed_rest_feed($req) {
  $limit = (int) $req->get_param('limit');
  if ($limit < 1 || $limit > 50) $limit = 40;
  $items = array();
  bazar_feed_orders($items);
  bazar_feed_reviews($items);
  bazar_feed_stock($items);
  sg91_feed($items);
  $config=sg91_config();$quiet=sg91_quiet($config,wp_date('H:i'));$types=bazar_push_types();
  foreach($items as &$row){
    $row['notify']=!empty($types[$row['type']])&&$row['level']!=='info'&&!$quiet
        &&!sg91_quiet($config,wp_date('H:i',$row['ts']));
  }
  unset($row);
  usort($items, function ($a, $b) { return $b['ts'] - $a['ts']; });
  return rest_ensure_response(array('items' => array_slice($items, 0, $limit), 'now' => time(),'protocol'=>92,'sound'=>$config['sound']));
}
