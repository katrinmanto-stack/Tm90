<?php
/**
 * مشتریان و CRM از اپ — namespace: bazar/v1
 *
 * GET /customers/summary   کل مشتریان ثبت‌نام‌شده، جدید ۳۰ روز اخیر، قانون «مشتری مهم»
 * GET /customers           فهرست (type=registered|guest، search، orderby=date|spent|orders، page)؛ ۲۰ تا در هر صفحه
 * GET /customers/{id}      جزئیات مشتری ثبت‌نام‌شده + ۱۰ سفارش اخیر
 *
 * ورود: Application Passwords. دسترسی: manage_woocommerce (مدیر و مدیر فروشگاه).
 * مشتری مهمان از روی سفارش‌ها (ایمیل صورتحساب) جمع می‌شود و فقط همان اطلاعاتی را دارد که مدیر در خود سفارش‌ها می‌بیند؛
 * چیزی خارج از سفارش‌ها خوانده نمی‌شود. حداکثر ۵۰۰ سفارش اخیر بررسی می‌شود (در پاسخ: truncated).
 * مرتب‌سازی بر پایه‌ی خرید/تعداد سفارش روی حداکثر ۳۰۰ مشتری انجام می‌شود تا سنگین نشود.
 */
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', 'bazar_cus_routes');
function bazar_cus_routes() {
  $ns = 'bazar/v1';
  register_rest_route($ns, '/customers/summary', array(
    'methods' => 'GET', 'callback' => 'bazar_cus_rest_summary', 'permission_callback' => 'bazar_cus_can',
  ));
  register_rest_route($ns, '/customers', array(
    'methods' => 'GET', 'callback' => 'bazar_cus_rest_list', 'permission_callback' => 'bazar_cus_can',
  ));
  register_rest_route($ns, '/customers/(?P<id>\\d+)', array(
    'methods' => 'GET', 'callback' => 'bazar_cus_rest_get', 'permission_callback' => 'bazar_cus_can',
  ));
}

function bazar_cus_can() {
  return function_exists('wc_get_orders') && class_exists('WC_Customer') && current_user_can('manage_woocommerce');
}

/** قانون «مشتری مهم»: سفارش‌های زیاد یا خرید کل بالا (با فیلتر bazar_cus_vip_rule قابل تغییر). */
function bazar_cus_vip_rule() {
  $rule = array('orders' => 3, 'spent' => 10000000);
  $rule = apply_filters('bazar_cus_vip_rule', $rule);
  return array('orders' => max(1, (int) $rule['orders']), 'spent' => max(0, (float) $rule['spent']));
}

function bazar_cus_is_vip($spent, $count) {
  $r = bazar_cus_vip_rule();
  return ((int) $count >= $r['orders']) || ($r['spent'] > 0 && (float) $spent >= $r['spent']);
}

function bazar_cus_paid_statuses() {
  return array('processing', 'completed', 'on-hold');
}

function bazar_cus_counted_statuses() {
  $all = array_keys(wc_get_order_statuses());
  return array_values(array_diff($all, array('wc-cancelled', 'wc-failed', 'wc-refunded', 'wc-checkout-draft')));
}

function bazar_cus_ts($order) {
  if (!($order instanceof WC_Order)) return 0;
  $d = $order->get_date_created();
  return $d ? (int) $d->getTimestamp() : 0;
}

function bazar_cus_search_term($req) {
  $s = trim((string) $req->get_param('search'));
  if ($s === '') return '';
  if (function_exists('bazar_prod_digits')) $s = bazar_prod_digits($s);
  return mb_substr($s, 0, 60);
}

/* ------------------------------------------------------------ خلاصه */

function bazar_cus_rest_summary() {
  $all = new WP_User_Query(array('role' => 'customer', 'fields' => 'ID', 'number' => 1, 'count_total' => true));
  $new = new WP_User_Query(array(
    'role' => 'customer', 'fields' => 'ID', 'number' => 1, 'count_total' => true,
    'date_query' => array(array('after' => gmdate('Y-m-d H:i:s', time() - 30 * DAY_IN_SECONDS), 'column' => 'user_registered')),
  ));
  return rest_ensure_response(array(
    'registered' => (int) $all->get_total(),
    'new_30d'    => (int) $new->get_total(),
    'vip_rule'   => bazar_cus_vip_rule(),
    'currency'   => function_exists('get_woocommerce_currency_symbol') ? html_entity_decode(get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8') : '',
  ));
}

/* ------------------------------------------------------------ فهرست */

function bazar_cus_row_registered($u) {
  $id = (int) $u->ID;
  $c  = new WC_Customer($id);
  $name = trim($c->get_first_name() . ' ' . $c->get_last_name());
  if ($name === '') $name = (string) $u->display_name;
  $spent = (float) wc_get_customer_total_spent($id);
  $count = (int) wc_get_customer_order_count($id);
  $last  = wc_get_customer_last_order($id);
  return array(
    'id'            => $id,
    'type'          => 'registered',
    'name'          => $name,
    'email'         => (string) $u->user_email,
    'phone'         => (string) $c->get_billing_phone(),
    'city'          => (string) $c->get_billing_city(),
    'orders_count'  => $count,
    'total_spent'   => (string) round($spent),
    'last_order_ts' => bazar_cus_ts($last),
    'registered_ts' => (int) strtotime($u->user_registered . ' UTC'),
    'vip'           => bazar_cus_is_vip($spent, $count),
  );
}

function bazar_cus_list_registered($req, $page) {
  $s       = bazar_cus_search_term($req);
  $orderby = (string) $req->get_param('orderby');
  $args = array('role' => 'customer', 'fields' => 'all', 'count_total' => true);
  if ($s !== '') {
    $args['search']         = '*' . esc_sql($s) . '*';
    $args['search_columns'] = array('user_login', 'user_email', 'display_name', 'user_nicename');
  }

  if ($orderby === 'spent' || $orderby === 'orders') {
    // مرتب‌سازی بر پایه‌ی خرید: پنجره‌ی ۳۰۰ مشتری، مرتب‌سازی در PHP
    $args['number']  = 300;
    $args['orderby'] = 'registered';
    $args['order']   = 'DESC';
    $q = new WP_User_Query($args);
    $rows = array();
    foreach ((array) $q->get_results() as $u) $rows[] = bazar_cus_row_registered($u);
    $key = $orderby === 'spent' ? 'total_spent' : 'orders_count';
    usort($rows, function ($a, $b) use ($key) {
      $x = (float) $a[$key]; $y = (float) $b[$key];
      if ($x === $y) return 0;
      return ($x < $y) ? 1 : -1;
    });
    $total = count($rows);
    $items = array_slice($rows, ($page - 1) * 20, 20);
    return array('items' => $items, 'total' => $total, 'pages' => (int) ceil($total / 20), 'page' => $page);
  }

  $args['number']  = 20;
  $args['paged']   = $page;
  $args['orderby'] = 'registered';
  $args['order']   = 'DESC';
  $q = new WP_User_Query($args);
  $items = array();
  foreach ((array) $q->get_results() as $u) $items[] = bazar_cus_row_registered($u);
  $total = (int) $q->get_total();
  return array('items' => $items, 'total' => $total, 'pages' => (int) ceil($total / 20), 'page' => $page);
}

function bazar_cus_list_guests($req, $page) {
  $s = mb_strtolower(bazar_cus_search_term($req));
  $limit = 500;
  $orders = wc_get_orders(array(
    'limit' => $limit, 'orderby' => 'date', 'order' => 'DESC', 'status' => bazar_cus_counted_statuses(),
  ));
  $paid = bazar_cus_paid_statuses();
  $map = array();
  foreach ((array) $orders as $o) {
    if (!($o instanceof WC_Order)) continue;
    if ((int) $o->get_customer_id() > 0) continue; // فقط مهمان‌ها
    $email = mb_strtolower(trim((string) $o->get_billing_email()));
    $phone = trim((string) $o->get_billing_phone());
    $key = $email !== '' ? 'e:' . $email : ($phone !== '' ? 'p:' . $phone : '');
    if ($key === '') continue;
    $name = trim($o->get_billing_first_name() . ' ' . $o->get_billing_last_name());
    if (!isset($map[$key])) {
      $map[$key] = array(
        'id' => 0, 'type' => 'guest', 'key' => md5($key), 'name' => $name, 'email' => $email, 'phone' => $phone,
        'city' => (string) $o->get_billing_city(), 'orders_count' => 0, 'total_spent' => 0, 'last_order_ts' => 0,
        'registered_ts' => 0, 'vip' => false,
      );
    }
    $map[$key]['orders_count']++;
    if (in_array($o->get_status(), $paid, true)) $map[$key]['total_spent'] += (float) $o->get_total();
    $ts = bazar_cus_ts($o);
    if ($ts > $map[$key]['last_order_ts']) $map[$key]['last_order_ts'] = $ts;
    if ($map[$key]['name'] === '' && $name !== '') $map[$key]['name'] = $name;
  }
  $rows = array();
  foreach ($map as $r) {
    if ($s !== '') {
      $hay = mb_strtolower($r['name'] . ' ' . $r['email'] . ' ' . $r['phone']);
      if (mb_strpos($hay, $s) === false) continue;
    }
    $r['total_spent'] = (string) round($r['total_spent']);
    $r['vip'] = bazar_cus_is_vip($r['total_spent'], $r['orders_count']);
    $rows[] = $r;
  }
  usort($rows, function ($a, $b) { return $b['last_order_ts'] - $a['last_order_ts']; });
  $total = count($rows);
  return array(
    'items' => array_slice($rows, ($page - 1) * 20, 20), 'total' => $total,
    'pages' => (int) ceil($total / 20), 'page' => $page, 'truncated' => count((array) $orders) >= $limit,
  );
}

function bazar_cus_rest_list($req) {
  $page = max(1, (int) $req->get_param('page'));
  $type = (string) $req->get_param('type');
  $out  = ($type === 'guest') ? bazar_cus_list_guests($req, $page) : bazar_cus_list_registered($req, $page);
  return rest_ensure_response($out);
}

/* ------------------------------------------------------------ جزئیات */

function bazar_cus_rest_get($req) {
  $id = (int) $req['id'];
  $u  = $id > 0 ? get_userdata($id) : false;
  if (!$u || !user_can($u, 'read') || in_array('administrator', (array) $u->roles, true)) {
    return new WP_Error('bazar_not_found', 'مشتری پیدا نشد.', array('status' => 404));
  }
  $row = bazar_cus_row_registered($u);
  $c   = new WC_Customer($id);
  $row['billing'] = array(
    'address' => trim($c->get_billing_address_1() . ' ' . $c->get_billing_address_2()),
    'city'    => (string) $c->get_billing_city(),
    'state'   => (string) $c->get_billing_state(),
    'postcode' => (string) $c->get_billing_postcode(),
  );
  $recent = wc_get_orders(array('customer_id' => $id, 'limit' => 10, 'orderby' => 'date', 'order' => 'DESC'));
  $labels = wc_get_order_statuses();
  $row['orders'] = array();
  foreach ((array) $recent as $o) {
    if (!($o instanceof WC_Order)) continue;
    $row['orders'][] = array(
      'id' => (int) $o->get_id(), 'number' => (string) $o->get_order_number(), 'status' => $o->get_status(),
      'status_label' => isset($labels['wc-' . $o->get_status()]) ? $labels['wc-' . $o->get_status()] : $o->get_status(),
      'total' => (string) $o->get_total(), 'currency' => html_entity_decode(get_woocommerce_currency_symbol($o->get_currency()), ENT_QUOTES, 'UTF-8'),
      'ts' => bazar_cus_ts($o),
    );
  }
  return rest_ensure_response($row);
}
