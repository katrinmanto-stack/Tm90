<?php
/**
 * دسته‌بندی، ویرایش گروهی و کپی محصول از اپ — namespace: bazar/v1
 *
 * GET    /categories                 درخت دسته‌ها (id، name، slug، parent، depth، count)
 * POST   /categories                 ساخت: {name, slug?, parent?, description?}
 * POST   /categories/{id}            ویرایش (PUT و PATCH هم)
 * DELETE /categories/{id}            حذف (محصولاتش به دسته‌ی پیش‌فرض می‌روند؛ دسته‌ی پیش‌فرض حذف نمی‌شود)
 * POST   /products/bulk              {ids:[…≤۱۰۰], action, value}
 *            action: price_percent | status | category_add | category_set | stock_status | trash
 * POST   /products/{id}/duplicate    کپی محصول (پیش‌نویس)؛ پاسخ: {id}
 * POST   /products/sku-check         {skus:[…≤۵۰۰]} ← {existing:{SKU: شناسه}} (فقط SKUهایی که از قبل در فروشگاه هستند؛ برای ورود از PDF)
 *
 * دسترسی: دسته‌ها manage_product_terms، محصولات edit_products (حذف: delete_products) و برای هر محصول edit_post.
 * ویرایش گروهی هیچ محصولی را نیمه‌کاره رها نمی‌کند: خروجی فهرست done و skipped (با دلیل) است.
 */
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', 'bazar_cat_routes');
function bazar_cat_routes() {
  $ns = 'bazar/v1';
  register_rest_route($ns, '/categories', array(
    array('methods' => 'GET',  'callback' => 'bazar_cat_rest_list',   'permission_callback' => 'bazar_cat_can_view'),
    array('methods' => 'POST', 'callback' => 'bazar_cat_rest_create', 'permission_callback' => 'bazar_cat_can_terms'),
  ));
  register_rest_route($ns, '/categories/(?P<id>\\d+)', array(
    array('methods' => 'POST, PUT, PATCH', 'callback' => 'bazar_cat_rest_update', 'permission_callback' => 'bazar_cat_can_terms'),
    array('methods' => 'DELETE',           'callback' => 'bazar_cat_rest_delete', 'permission_callback' => 'bazar_cat_can_terms'),
  ));
  register_rest_route($ns, '/products/bulk', array(
    'methods' => 'POST', 'callback' => 'bazar_cat_rest_bulk', 'permission_callback' => 'bazar_cat_can_products',
  ));
  register_rest_route($ns, '/products/sku-check', array(
    'methods' => 'POST', 'callback' => 'bazar_cat_rest_sku_check', 'permission_callback' => 'bazar_cat_can_products',
  ));
  register_rest_route($ns, '/products/(?P<id>\\d+)/duplicate', array(
    'methods' => 'POST', 'callback' => 'bazar_cat_rest_duplicate', 'permission_callback' => 'bazar_cat_can_products',
  ));
}

function bazar_cat_can_view()     { return taxonomy_exists('product_cat') && current_user_can('edit_products'); }
function bazar_cat_can_terms()    { return taxonomy_exists('product_cat') && current_user_can('manage_product_terms'); }
function bazar_cat_can_products() { return function_exists('wc_get_product') && current_user_can('edit_products'); }

function bazar_cat_err($msg, $status = 400, $code = 'bazar_bad_request') {
  return new WP_Error($code, $msg, array('status' => $status));
}

function bazar_cat_body($req) {
  $in = $req->get_json_params();
  if (!is_array($in)) $in = $req->get_params();
  return is_array($in) ? $in : array();
}

/* ------------------------------------------------------------ دسته‌ها */

function bazar_cat_present($t, $depth) {
  return array(
    'id' => (int) $t->term_id, 'name' => html_entity_decode((string) $t->name, ENT_QUOTES, 'UTF-8'), 'slug' => (string) $t->slug,
    'parent' => (int) $t->parent, 'depth' => (int) $depth, 'count' => (int) $t->count,
    'description' => wp_strip_all_tags((string) $t->description),
  );
}

function bazar_cat_tree($terms, $parent, $depth, &$out) {
  foreach ($terms as $t) {
    if ((int) $t->parent !== (int) $parent) continue;
    $out[] = bazar_cat_present($t, $depth);
    if ($depth < 6) bazar_cat_tree($terms, $t->term_id, $depth + 1, $out);
  }
}

function bazar_cat_rest_list() {
  $terms = get_terms(array('taxonomy' => 'product_cat', 'hide_empty' => false, 'orderby' => 'name', 'order' => 'ASC'));
  if (is_wp_error($terms)) return bazar_cat_err($terms->get_error_message(), 500, 'bazar_server_error');
  $out = array();
  bazar_cat_tree($terms, 0, 0, $out);
  return rest_ensure_response(array('items' => $out, 'default_id' => (int) get_option('default_product_cat', 0)));
}

function bazar_cat_clean_name($v) {
  return trim(sanitize_text_field(mb_substr((string) $v, 0, 80)));
}

function bazar_cat_rest_create($req) {
  $in   = bazar_cat_body($req);
  $name = bazar_cat_clean_name(isset($in['name']) ? $in['name'] : '');
  if ($name === '') return bazar_cat_err('نام دسته الزامی است.');
  $parent = isset($in['parent']) ? (int) $in['parent'] : 0;
  if ($parent > 0 && !term_exists($parent, 'product_cat')) return bazar_cat_err('دسته‌ی والد پیدا نشد.');
  $args = array('parent' => max(0, $parent));
  if (!empty($in['slug']))        $args['slug'] = sanitize_title((string) $in['slug']);
  if (isset($in['description']))  $args['description'] = sanitize_textarea_field(mb_substr((string) $in['description'], 0, 500));
  $res = wp_insert_term($name, 'product_cat', $args);
  if (is_wp_error($res)) return bazar_cat_err($res->get_error_message(), 400, 'bazar_save_failed');
  $t = get_term((int) $res['term_id'], 'product_cat');
  $r = rest_ensure_response(bazar_cat_present($t, 0));
  $r->set_status(201);
  return $r;
}

function bazar_cat_rest_update($req) {
  $id = (int) $req['id'];
  $t  = get_term($id, 'product_cat');
  if (!$t || is_wp_error($t)) return bazar_cat_err('دسته پیدا نشد.', 404, 'bazar_not_found');
  $in   = bazar_cat_body($req);
  $args = array();
  if (isset($in['name'])) {
    $name = bazar_cat_clean_name($in['name']);
    if ($name === '') return bazar_cat_err('نام دسته نمی‌تواند خالی باشد.');
    $args['name'] = $name;
  }
  if (isset($in['slug']) && $in['slug'] !== '') $args['slug'] = sanitize_title((string) $in['slug']);
  if (isset($in['description'])) $args['description'] = sanitize_textarea_field(mb_substr((string) $in['description'], 0, 500));
  if (isset($in['parent'])) {
    $parent = max(0, (int) $in['parent']);
    if ($parent === $id) return bazar_cat_err('یک دسته نمی‌تواند والد خودش باشد.');
    if ($parent > 0 && !term_exists($parent, 'product_cat')) return bazar_cat_err('دسته‌ی والد پیدا نشد.');
    if ($parent > 0 && term_is_ancestor_of($id, $parent, 'product_cat')) return bazar_cat_err('والد نمی‌تواند زیردسته‌ی همین دسته باشد.');
    $args['parent'] = $parent;
  }
  if (!$args) return bazar_cat_err('چیزی برای ویرایش ارسال نشده است.');
  $res = wp_update_term($id, 'product_cat', $args);
  if (is_wp_error($res)) return bazar_cat_err($res->get_error_message(), 400, 'bazar_save_failed');
  return rest_ensure_response(bazar_cat_present(get_term($id, 'product_cat'), 0));
}

function bazar_cat_rest_delete($req) {
  $id = (int) $req['id'];
  $t  = get_term($id, 'product_cat');
  if (!$t || is_wp_error($t)) return bazar_cat_err('دسته پیدا نشد.', 404, 'bazar_not_found');
  if ($id === (int) get_option('default_product_cat', 0)) return bazar_cat_err('دسته‌ی پیش‌فرض حذف نمی‌شود.', 400, 'bazar_protected');
  $res = wp_delete_term($id, 'product_cat');
  if (is_wp_error($res) || !$res) return bazar_cat_err('حذف دسته انجام نشد.', 400, 'bazar_save_failed');
  return rest_ensure_response(array('id' => $id, 'deleted' => true));
}

/* ------------------------------------------------------------ ویرایش گروهی */

function bazar_cat_bulk_one($p, $action, $value) {
  // خروجی: null = انجام شد؛ رشته = دلیل رد شدن
  switch ($action) {
    case 'price_percent':
      if (!$p->is_type('simple') && !$p->is_type('external')) return 'محصول متغیر یا گروهی است؛ قیمت از فرم خودش تغییر کند.';
      $old = (float) $p->get_regular_price();
      if ($old <= 0) return 'قیمت عادی ندارد.';
      $new = round($old * (1 + ((float) $value) / 100), function_exists('wc_get_price_decimals') ? wc_get_price_decimals() : 0);
      if ($new <= 0) return 'قیمت جدید صفر یا منفی می‌شود.';
      $p->set_regular_price(wc_format_decimal($new));
      $sale = (string) $p->get_sale_price();
      if ($sale !== '' && (float) $sale >= $new) $p->set_sale_price('');
      $p->save();
      return null;
    case 'status':
      $p->set_status((string) $value);
      $p->save();
      return null;
    case 'category_add':
    case 'category_set':
      $ids = $action === 'category_add' ? array_merge((array) $p->get_category_ids(), array((int) $value)) : array((int) $value);
      $p->set_category_ids(array_values(array_unique(array_map('intval', $ids))));
      $p->save();
      return null;
    case 'stock_status':
      if ($p->get_manage_stock()) return 'موجودی این محصول با تعداد مدیریت می‌شود.';
      $p->set_stock_status((string) $value);
      $p->save();
      return null;
    case 'trash':
      $p->delete(false);
      return null;
  }
  return 'عملیات ناشناخته است.';
}

function bazar_cat_rest_bulk($req) {
  $in  = bazar_cat_body($req);
  $ids = isset($in['ids']) && is_array($in['ids']) ? array_values(array_unique(array_filter(array_map('intval', $in['ids'])))) : array();
  if (!$ids) return bazar_cat_err('هیچ محصولی انتخاب نشده است.');
  if (count($ids) > 100) return bazar_cat_err('در هر بار حداکثر ۱۰۰ محصول.');
  $action = isset($in['action']) ? (string) $in['action'] : '';
  $value  = isset($in['value']) ? $in['value'] : '';

  switch ($action) {
    case 'price_percent':
      if (!is_numeric($value) || (float) $value < -90 || (float) $value > 500 || (float) $value == 0) return bazar_cat_err('درصد تغییر قیمت باید غیر صفر و بین ‎-۹۰ تا ۵۰۰ باشد.');
      break;
    case 'status':
      if (!in_array((string) $value, array('publish', 'draft', 'private'), true)) return bazar_cat_err('وضعیت باید publish، draft یا private باشد.');
      break;
    case 'category_add':
    case 'category_set':
      if ((int) $value <= 0 || !term_exists((int) $value, 'product_cat')) return bazar_cat_err('دسته پیدا نشد.');
      break;
    case 'stock_status':
      if (!in_array((string) $value, array('instock', 'outofstock', 'onbackorder'), true)) return bazar_cat_err('وضعیت موجودی نامعتبر است.');
      break;
    case 'trash':
      if (!current_user_can('delete_products')) return bazar_cat_err('اجازه‌ی حذف محصول را ندارید.', 403, 'bazar_forbidden');
      break;
    default:
      return bazar_cat_err('عملیات گروهی ناشناخته است.');
  }

  $done = array();
  $skipped = array();
  foreach ($ids as $id) {
    if (get_post_type($id) !== 'product') { $skipped[] = array('id' => $id, 'reason' => 'محصول پیدا نشد.'); continue; }
    if (!current_user_can('edit_post', $id)) { $skipped[] = array('id' => $id, 'reason' => 'اجازه‌ی ویرایش ندارید.'); continue; }
    $p = wc_get_product($id);
    if (!$p) { $skipped[] = array('id' => $id, 'reason' => 'محصول پیدا نشد.'); continue; }
    try {
      $why = bazar_cat_bulk_one($p, $action, $value);
    } catch (Throwable $e) {
      $why = $e->getMessage();
    }
    if ($why === null) $done[] = $id; else $skipped[] = array('id' => $id, 'reason' => $why);
  }
  return rest_ensure_response(array('done' => $done, 'skipped' => $skipped));
}

/* ------------------------------------------------------------ کپی محصول */

function bazar_cat_rest_duplicate($req) {
  $id = (int) $req['id'];
  if (get_post_type($id) !== 'product' || !current_user_can('edit_post', $id)) return bazar_cat_err('محصول پیدا نشد.', 404, 'bazar_not_found');
  $p = wc_get_product($id);
  if (!$p) return bazar_cat_err('محصول پیدا نشد.', 404, 'bazar_not_found');
  if (!class_exists('WC_Admin_Duplicate_Product') && defined('WC_ABSPATH')) {
    $f = WC_ABSPATH . 'includes/admin/class-wc-admin-duplicate-product.php';
    if (is_readable($f)) include_once $f;
  }
  if (!class_exists('WC_Admin_Duplicate_Product')) return bazar_cat_err('کپی محصول در این نسخه‌ی ووکامرس در دسترس نیست.', 501, 'bazar_unsupported');
  try {
    $dup = new WC_Admin_Duplicate_Product();
    $new = $dup->product_duplicate($p);
  } catch (Throwable $e) {
    return bazar_cat_err($e->getMessage(), 400, 'bazar_save_failed');
  }
  if (!$new || !is_object($new) || !$new->get_id()) return bazar_cat_err('کپی محصول انجام نشد.', 400, 'bazar_save_failed');
  $r = rest_ensure_response(array('id' => (int) $new->get_id(), 'source' => $id));
  $r->set_status(201);
  return $r;
}

/* ------------------------------------------------------------ بررسی دسته‌ای SKU */

function bazar_cat_rest_sku_check($req) {
  $in   = bazar_cat_body($req);
  $skus = isset($in['skus']) && is_array($in['skus']) ? $in['skus'] : array();
  if (count($skus) > 500) return bazar_cat_err('در هر بار حداکثر ۵۰۰ SKU.');
  $out = array();
  foreach ($skus as $s) {
    $s = trim((string) $s);
    if ($s === '' || strlen($s) > 100) continue;
    $id = wc_get_product_id_by_sku($s);
    if ($id) $out[$s] = (int) $id;
  }
  return rest_ensure_response(array('existing' => (object) $out));
}
