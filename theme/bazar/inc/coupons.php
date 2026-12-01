<?php
/**
 * کوپن‌های تخفیف از اپ — namespace: bazar/v1
 *
 * GET    /coupons          فهرست (status=active|expired|exhausted|draft، search، page)؛ ۲۰ تا در هر صفحه
 * POST   /coupons          ساخت کوپن
 * GET    /coupons/{id}     جزئیات
 * POST   /coupons/{id}     ویرایش (PUT و PATCH هم)
 * DELETE /coupons/{id}     انتقال به زباله‌دان (قابل بازگردانی از پیشخوان)
 *
 * فقط از WC_Coupon خود ووکامرس استفاده می‌شود. دسترسی: edit_shop_coupons (حذف: delete_shop_coupons).
 * نوع تخفیف: percent (درصدی) یا fixed_cart (مبلغ ثابت روی کل سبد).
 */
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', 'bazar_cpn_routes');
function bazar_cpn_routes() {
  $ns = 'bazar/v1';
  register_rest_route($ns, '/coupons', array(
    array('methods' => 'GET',  'callback' => 'bazar_cpn_rest_list',   'permission_callback' => 'bazar_cpn_can'),
    array('methods' => 'POST', 'callback' => 'bazar_cpn_rest_create', 'permission_callback' => 'bazar_cpn_can'),
  ));
  register_rest_route($ns, '/coupons/(?P<id>\\d+)', array(
    array('methods' => 'GET',              'callback' => 'bazar_cpn_rest_get',    'permission_callback' => 'bazar_cpn_can'),
    array('methods' => 'POST, PUT, PATCH', 'callback' => 'bazar_cpn_rest_update', 'permission_callback' => 'bazar_cpn_can'),
    array('methods' => 'DELETE',           'callback' => 'bazar_cpn_rest_delete', 'permission_callback' => 'bazar_cpn_can_delete'),
  ));
}

function bazar_cpn_can() {
  return class_exists('WC_Coupon') && current_user_can('edit_shop_coupons');
}
function bazar_cpn_can_delete() {
  return class_exists('WC_Coupon') && current_user_can('delete_shop_coupons');
}

function bazar_cpn_body($req) {
  $in = $req->get_json_params();
  if (!is_array($in)) $in = $req->get_params();
  return is_array($in) ? $in : array();
}

function bazar_cpn_err($msg, $status = 400, $code = 'bazar_bad_request') {
  return new WP_Error($code, $msg, array('status' => $status));
}

function bazar_cpn_get($id) {
  $id = (int) $id;
  if ($id <= 0 || get_post_type($id) !== 'shop_coupon') return null;
  $c = new WC_Coupon($id);
  return $c->get_id() ? $c : null;
}

function bazar_cpn_num($v) {
  $v = is_scalar($v) ? (string) $v : '';
  if (function_exists('bazar_prod_digits')) $v = bazar_prod_digits($v);
  $v = str_replace(array(',', '٬', '،', ' '), '', $v);
  return $v;
}

/* ------------------------------------------------------------ نمایش */

function bazar_cpn_state($c) {
  if ($c->get_status() !== 'publish') return 'draft';
  $exp = $c->get_date_expires();
  if ($exp && (int) $exp->getTimestamp() < time()) return 'expired';
  $limit = (int) $c->get_usage_limit();
  if ($limit > 0 && (int) $c->get_usage_count() >= $limit) return 'exhausted';
  return 'active';
}

function bazar_cpn_present($c) {
  $exp = $c->get_date_expires();
  $created = $c->get_date_created();
  return array(
    'id'                  => (int) $c->get_id(),
    'code'                => (string) $c->get_code(),
    'description'         => (string) $c->get_description(),
    'type'                => (string) $c->get_discount_type(),
    'amount'              => (string) $c->get_amount(),
    'free_shipping'       => (bool) $c->get_free_shipping(),
    'expires'             => $exp ? $exp->date('Y-m-d') : '',
    'expires_ts'          => $exp ? (int) $exp->getTimestamp() : 0,
    'usage_limit'         => (int) $c->get_usage_limit(),
    'usage_limit_per_user' => (int) $c->get_usage_limit_per_user(),
    'usage_count'         => (int) $c->get_usage_count(),
    'minimum_amount'      => (string) $c->get_minimum_amount(),
    'maximum_amount'      => (string) $c->get_maximum_amount(),
    'individual_use'      => (bool) $c->get_individual_use(),
    'exclude_sale_items'  => (bool) $c->get_exclude_sale_items(),
    'status'              => (string) $c->get_status(),
    'state'               => bazar_cpn_state($c),
    'created_ts'          => $created ? (int) $created->getTimestamp() : 0,
  );
}

/* ------------------------------------------------------------ فهرست */

function bazar_cpn_rest_list($req) {
  $page = max(1, (int) $req->get_param('page'));
  $want = (string) $req->get_param('status');
  $args = array(
    'post_type' => 'shop_coupon', 'post_status' => array('publish', 'draft', 'pending', 'future'),
    'posts_per_page' => 100, 'paged' => 1, 'orderby' => 'date', 'order' => 'DESC', 'fields' => 'ids',
  );
  $s = trim((string) $req->get_param('search'));
  if ($s !== '') $args['s'] = mb_substr($s, 0, 60);

  // وضعیت (منقضی/تمام‌شده) از روی داده‌ی کوپن محاسبه می‌شود؛ پس تا ۱۰۰۰ کوپن اخیر بررسی و در PHP صفحه‌بندی می‌شود.
  $ids = array();
  for ($p = 1; $p <= 10; $p++) {
    $args['paged'] = $p;
    $q = new WP_Query($args);
    foreach ($q->posts as $id) $ids[] = (int) $id;
    if ($p >= (int) $q->max_num_pages) break;
  }
  $rows = array();
  $counts = array('active' => 0, 'expired' => 0, 'exhausted' => 0, 'draft' => 0);
  foreach ($ids as $id) {
    $c = bazar_cpn_get($id);
    if (!$c) continue;
    $r = bazar_cpn_present($c);
    if (isset($counts[$r['state']])) $counts[$r['state']]++;
    if ($want !== '' && isset($counts[$want]) && $r['state'] !== $want) continue;
    $rows[] = $r;
  }
  $total = count($rows);
  return rest_ensure_response(array(
    'items' => array_slice($rows, ($page - 1) * 20, 20), 'total' => $total,
    'pages' => (int) ceil($total / 20), 'page' => $page, 'counts' => $counts,
  ));
}

function bazar_cpn_rest_get($req) {
  $c = bazar_cpn_get($req['id']);
  if (!$c) return bazar_cpn_err('کوپن پیدا نشد.', 404, 'bazar_not_found');
  return rest_ensure_response(bazar_cpn_present($c));
}

/* ------------------------------------------------------------ ساخت و ویرایش */

/** مقادیر ورودی را اعتبارسنجی و روی کوپن می‌گذارد؛ WP_Error یا true. */
function bazar_cpn_apply($c, $in, $creating) {
  $exclude = $creating ? 0 : (int) $c->get_id();

  if ($creating || isset($in['code'])) {
    $code = function_exists('wc_format_coupon_code') ? wc_format_coupon_code(sanitize_text_field((string) (isset($in['code']) ? $in['code'] : ''))) : '';
    if ($code === '') return bazar_cpn_err('کد کوپن الزامی است.');
    if (mb_strlen($code) > 40) return bazar_cpn_err('کد کوپن حداکثر ۴۰ نویسه باشد.');
    if (wc_get_coupon_id_by_code($code, $exclude)) return bazar_cpn_err('این کد قبلاً استفاده شده است.', 409, 'bazar_conflict');
    $c->set_code($code);
  }

  $type = $c->get_discount_type();
  if ($creating || isset($in['type'])) {
    $type = isset($in['type']) ? (string) $in['type'] : 'percent';
    if (!in_array($type, array('percent', 'fixed_cart'), true)) return bazar_cpn_err('نوع تخفیف باید «درصدی» یا «مبلغ ثابت» باشد.');
    $c->set_discount_type($type);
  }

  if ($creating || isset($in['amount'])) {
    $amount = bazar_cpn_num(isset($in['amount']) ? $in['amount'] : '');
    if ($amount === '' || !is_numeric($amount) || (float) $amount <= 0) return bazar_cpn_err('مقدار تخفیف باید بیشتر از صفر باشد.');
    if ($type === 'percent' && (float) $amount > 100) return bazar_cpn_err('تخفیف درصدی نمی‌تواند بیشتر از ۱۰۰ باشد.');
    $c->set_amount(wc_format_decimal($amount));
  }

  if (isset($in['expires'])) {
    $d = trim((string) $in['expires']);
    if ($d === '') {
      $c->set_date_expires(null);
    } else {
      if (!preg_match('/^\\d{4}-\\d{2}-\\d{2}$/', $d) || strtotime($d) === false) return bazar_cpn_err('تاریخ انقضا نامعتبر است (فرمت YYYY-MM-DD).');
      $c->set_date_expires($d);
    }
  }

  foreach (array('usage_limit' => 'set_usage_limit', 'usage_limit_per_user' => 'set_usage_limit_per_user') as $k => $setter) {
    if (!isset($in[$k])) continue;
    $n = bazar_cpn_num($in[$k]);
    if ($n === '') $n = '0';
    if (!ctype_digit($n) || strlen($n) > 9) return bazar_cpn_err('محدودیت استفاده باید عدد صحیح و نامنفی باشد.');
    $c->$setter((int) $n);
  }

  foreach (array('minimum_amount' => 'set_minimum_amount', 'maximum_amount' => 'set_maximum_amount') as $k => $setter) {
    if (!isset($in[$k])) continue;
    $n = bazar_cpn_num($in[$k]);
    if ($n !== '' && (!is_numeric($n) || (float) $n < 0)) return bazar_cpn_err('حداقل و حداکثر مبلغ سفارش باید عدد نامنفی باشد.');
    $c->$setter($n === '' ? '' : wc_format_decimal($n));
  }
  $min = (float) $c->get_minimum_amount();
  $max = (float) $c->get_maximum_amount();
  if ($min > 0 && $max > 0 && $max < $min) return bazar_cpn_err('حداکثر مبلغ سفارش نمی‌تواند کمتر از حداقل باشد.');

  if (isset($in['free_shipping']))      $c->set_free_shipping(!empty($in['free_shipping']));
  if (isset($in['individual_use']))     $c->set_individual_use(!empty($in['individual_use']));
  if (isset($in['exclude_sale_items'])) $c->set_exclude_sale_items(!empty($in['exclude_sale_items']));
  if (isset($in['description']))        $c->set_description(sanitize_textarea_field(mb_substr((string) $in['description'], 0, 200)));
  if (isset($in['status'])) {
    $st = (string) $in['status'];
    if (!in_array($st, array('publish', 'draft'), true)) return bazar_cpn_err('وضعیت کوپن باید publish یا draft باشد.');
    $c->set_status($st);
  } elseif ($creating) {
    $c->set_status('publish');
  }
  return true;
}

function bazar_cpn_save($c) {
  try {
    $c->save();
  } catch (Throwable $e) {
    return bazar_cpn_err($e->getMessage(), 400, 'bazar_save_failed');
  }
  return null;
}

function bazar_cpn_rest_create($req) {
  $c  = new WC_Coupon();
  $ok = bazar_cpn_apply($c, bazar_cpn_body($req), true);
  if (is_wp_error($ok)) return $ok;
  $err = bazar_cpn_save($c);
  if ($err) return $err;
  $fresh = bazar_cpn_get($c->get_id());
  $res = rest_ensure_response(bazar_cpn_present($fresh ? $fresh : $c));
  $res->set_status(201);
  return $res;
}

function bazar_cpn_rest_update($req) {
  $c = bazar_cpn_get($req['id']);
  if (!$c) return bazar_cpn_err('کوپن پیدا نشد.', 404, 'bazar_not_found');
  $ok = bazar_cpn_apply($c, bazar_cpn_body($req), false);
  if (is_wp_error($ok)) return $ok;
  $err = bazar_cpn_save($c);
  if ($err) return $err;
  $fresh = bazar_cpn_get($c->get_id());
  return rest_ensure_response(bazar_cpn_present($fresh ? $fresh : $c));
}

function bazar_cpn_rest_delete($req) {
  $c = bazar_cpn_get($req['id']);
  if (!$c) return bazar_cpn_err('کوپن پیدا نشد.', 404, 'bazar_not_found');
  $id = (int) $c->get_id();
  if (!wp_trash_post($id)) return bazar_cpn_err('حذف کوپن انجام نشد.', 400, 'bazar_save_failed');
  return rest_ensure_response(array('id' => $id, 'deleted' => true));
}
