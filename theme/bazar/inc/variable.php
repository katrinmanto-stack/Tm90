<?php
/**
 * محصول متغیر (چندرنگ/چندسایز) برای اپ — قالب ۴٫۱۹. فقط CRUD ووکامرس.
 *
 * خواندن  : GET /products/{id} ← attributes (ویژگی‌های دارای تنوع) و variations (قیمت، تخفیف، موجودی، SKU، تصویر، فعال/غیرفعال)
 * نوشتن   : POST /products/{id} با
 *   type: "variable"           تبدیل محصول ساده به متغیر (یا ساخت محصول متغیر هنگام ایجاد)
 *   attributes: [{key?, name, options:[...], remove?}]   فقط ویژگی‌های سفارشی (مثل «رنگ»)؛ ویژگی‌های عمومی (pa_*) دست‌نخورده می‌مانند
 *   variations: [{id?, attrs:{key:value}, regular_price, sale_price, sku, manage_stock, stock_quantity, stock_status, image, enabled, delete?}]
 *   generate: true, defaults: {regular_price, sale_price, stock_quantity}   ساخت همه‌ی ترکیب‌های ساخته‌نشده
 * سقف: ۱۰۰ تنوع، ۸ ویژگی، ۳۰ گزینه برای هر ویژگی.
 */
if (!defined('ABSPATH')) exit;

define('BAZAR_VAR_MAX', 100);

/** ویژگی‌های محصول: key همان کلیدی است که ووکامرس برای مقدار تنوع‌ها به کار می‌برد (pa_color یا نام سفارشی پاک‌شده) */
function bazar_var_attr_list($p) {
  $out = array();
  foreach ($p->get_attributes() as $key => $a) {
    if (!($a instanceof WC_Product_Attribute)) continue;
    $opts = array();
    if ($a->is_taxonomy()) {
      $label = wc_attribute_label($a->get_name());
      foreach ((array) $a->get_terms() as $t) {
        if (is_object($t)) $opts[] = array('value' => (string) $t->slug, 'label' => (string) $t->name);
      }
    } else {
      $label = (string) $a->get_name();
      foreach ((array) $a->get_options() as $o) $opts[] = array('value' => (string) $o, 'label' => (string) $o);
    }
    $out[] = array('key' => (string) $key, 'name' => (string) $label, 'taxonomy' => (bool) $a->is_taxonomy(), 'variation' => (bool) $a->get_variation(), 'options' => $opts);
  }
  return $out;
}

function bazar_var_variations($p) {
  $out = array();
  foreach ((array) $p->get_children() as $vid) {
    $v = wc_get_product($vid);
    if (!($v instanceof WC_Product_Variation)) continue;
    $ms = $v->get_manage_stock('edit');
    $attrs = array();
    foreach ((array) $v->get_attributes('edit') as $k => $val) $attrs[(string) $k] = (string) $val;
    $out[] = array(
      'id' => (int) $vid,
      'sku' => (string) $v->get_sku('edit'),
      'regular_price' => (string) $v->get_regular_price('edit'),
      'sale_price' => (string) $v->get_sale_price('edit'),
      'manage_stock' => $ms === true,
      'parent_stock' => $ms === 'parent',
      'stock_quantity' => $v->get_stock_quantity('edit'),
      'stock_status' => (string) $v->get_stock_status('edit'),
      'enabled' => $v->get_status('edit') === 'publish',
      'image' => bazar_prod_img($v->get_image_id('edit')),
      'attrs' => (object) $attrs,
    );
  }
  return $out;
}

/** فیلدهای اضافه‌ی پاسخ محصول متغیر (در فهرست فقط شمار و بازه‌ی قیمت) */
function bazar_var_extend($out, $p, $full) {
  if (!($p instanceof WC_Product) || !$p->is_type('variable')) return $out;
  $out['variations_count'] = count((array) $p->get_children());
  $out['price_min'] = (string) $p->get_variation_price('min');
  $out['price_max'] = (string) $p->get_variation_price('max');
  if ($full) {
    $out['attributes'] = bazar_var_attr_list($p);
    $out['variations'] = bazar_var_variations($p);
  }
  return $out;
}

/** محصول ساده را متغیر می‌کند و شیء تازه را برمی‌گرداند */
function bazar_var_convert($p) {
  $id = (int) $p->get_id();
  wp_set_object_terms($id, 'variable', 'product_type');
  clean_post_cache($id);
  if (function_exists('wc_delete_product_transients')) wc_delete_product_transients($id);
  $n = wc_get_product($id);
  if (!$n || !$n->is_type('variable')) return new WP_Error('bazar_save_failed', 'تبدیل به محصول متغیر انجام نشد.', array('status' => 500));
  return $n;
}

function bazar_var_clean_options($opts) {
  $out = array();
  foreach ((array) $opts as $o) {
    $o = trim(str_replace('|', '/', sanitize_text_field((string) $o))); // «|» جداکننده‌ی گزینه‌ها در ذخیره‌ی ووکامرس است
    $o = mb_substr($o, 0, 40);
    if ($o !== '' && !in_array($o, $out, true)) $out[] = $o;
    if (count($out) >= 30) break;
  }
  return $out;
}

/** مقدارهای استفاده‌شده‌ی هر ویژگی در تنوع‌های فعلی: [key => [value => true]] */
function bazar_var_used($p) {
  $used = array();
  foreach ((array) $p->get_children() as $vid) {
    $v = wc_get_product($vid);
    if (!($v instanceof WC_Product_Variation)) continue;
    foreach ((array) $v->get_attributes('edit') as $k => $val) if ((string) $val !== '') $used[(string) $k][(string) $val] = true;
  }
  return $used;
}

/**
 * ویژگی‌های سفارشی را اعمال می‌کند (قبل از ذخیره‌ی محصول). ویژگی‌های عمومی دست نمی‌خورند.
 * true یا WP_Error
 */
function bazar_var_apply_attributes($p, $list) {
  if (!is_array($list)) return true;
  $cur = array();
  foreach ($p->get_attributes() as $key => $a) if ($a instanceof WC_Product_Attribute) $cur[(string) $key] = $a;
  $used = $p->get_id() ? bazar_var_used($p) : array();
  $names = array();
  foreach ($cur as $a) $names[] = mb_strtolower($a->is_taxonomy() ? wc_attribute_label($a->get_name()) : $a->get_name());

  foreach (array_slice($list, 0, 8) as $it) {
    if (!is_array($it)) continue;
    $key = isset($it['key']) ? (string) $it['key'] : '';
    if ($key !== '' && isset($cur[$key])) {
      $a = $cur[$key];
      if ($a->is_taxonomy()) continue; // ویژگی عمومی: گزینه‌هایش را در پیشخوان وردپرس ویرایش کنید
      if (!empty($it['remove'])) {
        if (!empty($used[$key])) return new WP_Error('bazar_bad_request', 'ویژگی «' . $a->get_name() . '» در تنوع‌ها استفاده شده؛ اول آن تنوع‌ها را حذف کنید.', array('status' => 400));
        unset($cur[$key]);
        continue;
      }
      $opts = bazar_var_clean_options(isset($it['options']) ? $it['options'] : array());
      if (!$opts) return new WP_Error('bazar_bad_request', 'ویژگی «' . $a->get_name() . '» باید حداقل یک گزینه داشته باشد.', array('status' => 400));
      if (!empty($used[$key])) {
        foreach (array_keys($used[$key]) as $val) {
          if (!in_array((string) $val, $opts, true)) return new WP_Error('bazar_bad_request', 'گزینه‌ی «' . $val . '» در تنوع‌ها استفاده شده؛ اول آن تنوع را حذف کنید.', array('status' => 400));
        }
      }
      $a->set_options($opts);
      continue;
    }
    if (!empty($it['remove'])) continue;
    $name = isset($it['name']) ? mb_substr(trim(sanitize_text_field((string) $it['name'])), 0, 40) : '';
    $opts = bazar_var_clean_options(isset($it['options']) ? $it['options'] : array());
    if ($name === '' || !$opts) return new WP_Error('bazar_bad_request', 'برای ویژگی تازه نام (مثلاً «رنگ») و حداقل یک گزینه لازم است.', array('status' => 400));
    if (in_array(mb_strtolower($name), $names, true)) return new WP_Error('bazar_bad_request', 'ویژگی «' . $name . '» از قبل وجود دارد.', array('status' => 400));
    $a = new WC_Product_Attribute();
    $a->set_id(0);
    $a->set_name($name);
    $a->set_options($opts);
    $a->set_visible(true);
    $a->set_variation(true);
    $cur['__new' . count($cur)] = $a;
    $names[] = mb_strtolower($name);
  }
  $pos = 0;
  $final = array();
  foreach ($cur as $a) { $a->set_position($pos++); $final[] = $a; }
  $p->set_attributes($final);
  return true;
}

/* ---------------------------------------------------------------- تنوع‌ها */

function bazar_var_allowed($p) {
  $allowed = array();
  foreach (bazar_var_attr_list($p) as $a) {
    if (!$a['variation']) continue;
    $vals = array();
    foreach ($a['options'] as $o) $vals[] = (string) $o['value'];
    $allowed[$a['key']] = $vals;
  }
  return $allowed;
}

function bazar_var_sig($map, $keys) {
  $m = array();
  foreach ($keys as $k) $m[$k] = isset($map[$k]) ? (string) $map[$k] : '';
  ksort($m);
  return md5(wp_json_encode($m));
}

/** مقدارهای یک تنوع را روی شیء می‌نشاند. true یا WP_Error */
function bazar_var_fill($v, $it, $allowed, $is_new) {
  if (isset($it['attrs']) && is_array($it['attrs'])) {
    $map = array();
    foreach ($allowed as $k => $vals) {
      $x = isset($it['attrs'][$k]) ? trim((string) $it['attrs'][$k]) : '';
      if ($x !== '' && !in_array($x, $vals, true)) return new WP_Error('bazar_bad_request', 'گزینه‌ی «' . $x . '» برای این ویژگی تعریف نشده.', array('status' => 400));
      if ($x === '' && $is_new) return new WP_Error('bazar_bad_request', 'برای تنوع تازه همه‌ی ویژگی‌ها را انتخاب کنید.', array('status' => 400));
      $map[$k] = $x;
    }
    $v->set_attributes($map);
  } elseif ($is_new) {
    return new WP_Error('bazar_bad_request', 'برای تنوع تازه گزینه‌ها را مشخص کنید.', array('status' => 400));
  }
  foreach (array('regular_price' => 'قیمت', 'sale_price' => 'قیمت با تخفیف') as $f => $lbl) {
    if (!array_key_exists($f, $it)) continue;
    $x = bazar_prod_price($it[$f]);
    if ($x === false) return new WP_Error('bazar_bad_request', $lbl . ' معتبر نیست؛ فقط عدد وارد کنید.', array('status' => 400));
    if ($f === 'regular_price') $v->set_regular_price($x); else $v->set_sale_price($x);
  }
  $reg = (string) $v->get_regular_price('edit');
  $sale = (string) $v->get_sale_price('edit');
  if ($sale !== '' && ($reg === '' || (float) $sale >= (float) $reg)) return new WP_Error('bazar_bad_request', 'قیمت با تخفیف باید کمتر از قیمت اصلی باشد.', array('status' => 400));
  if (isset($it['sku'])) $v->set_sku(wc_clean((string) $it['sku']));
  if (array_key_exists('manage_stock', $it)) $v->set_manage_stock(!empty($it['manage_stock']));
  if ($v->get_manage_stock('edit') === true) {
    if (isset($it['stock_quantity'])) $v->set_stock_quantity((int) bazar_prod_digits($it['stock_quantity']));
  } elseif (isset($it['stock_status']) && in_array($it['stock_status'], array('instock', 'outofstock', 'onbackorder'), true)) {
    $v->set_stock_status($it['stock_status']);
  }
  if (array_key_exists('image', $it)) $v->set_image_id(bazar_prod_attachment($it['image']));
  if (array_key_exists('enabled', $it)) $v->set_status(!empty($it['enabled']) ? 'publish' : 'private');
  return true;
}

/** ساخت/ویرایش/حذف تنوع‌ها و ساخت همه‌ی ترکیب‌ها؛ بعد از ذخیره‌ی محصول والد صدا زده می‌شود. true یا WP_Error */
function bazar_var_apply_variations($p, $in) {
  $has = isset($in['variations']) && is_array($in['variations']);
  $gen = !empty($in['generate']);
  if (!$has && !$gen) return true;
  $pid = (int) $p->get_id();
  $allowed = bazar_var_allowed($p);
  $keys = array_keys($allowed);
  $children = array_map('intval', (array) $p->get_children());
  try {
    if ($has) {
      foreach (array_slice($in['variations'], 0, BAZAR_VAR_MAX) as $it) {
        if (!is_array($it)) continue;
        $id = isset($it['id']) ? (int) $it['id'] : 0;
        if ($id) {
          if (!in_array($id, $children, true)) return new WP_Error('bazar_not_found', 'تنوع پیدا نشد.', array('status' => 404));
          $v = wc_get_product($id);
          if (!($v instanceof WC_Product_Variation)) continue;
          if (!empty($it['delete'])) { $v->delete(true); continue; }
          $new = false;
        } else {
          if (!$keys) return new WP_Error('bazar_bad_request', 'اول یک ویژگی (مثل رنگ) با چند گزینه تعریف کنید.', array('status' => 400));
          $v = new WC_Product_Variation();
          $v->set_parent_id($pid);
          $v->set_status('publish');
          $new = true;
        }
        $r = bazar_var_fill($v, $it, $allowed, $new);
        if (is_wp_error($r)) return $r;
        if ($new) { // ترکیب تکراری ممنوع
          $sig = bazar_var_sig($v->get_attributes('edit'), $keys);
          foreach ($children as $cid) {
            $o = wc_get_product($cid);
            if ($o instanceof WC_Product_Variation && bazar_var_sig($o->get_attributes('edit'), $keys) === $sig) return new WP_Error('bazar_bad_request', 'این ترکیب قبلاً ساخته شده است.', array('status' => 400));
          }
        }
        $v->save();
        if ($new) $children[] = (int) $v->get_id();
      }
    }
    if ($gen) {
      if (!$keys) return new WP_Error('bazar_bad_request', 'اول یک ویژگی (مثل رنگ) با چند گزینه تعریف کنید.', array('status' => 400));
      $exist = array();
      foreach ($children as $cid) {
        $o = wc_get_product($cid);
        if ($o instanceof WC_Product_Variation) $exist[bazar_var_sig($o->get_attributes('edit'), $keys)] = true;
      }
      $combos = array(array());
      foreach ($allowed as $k => $vals) {
        $next = array();
        foreach ($combos as $c) foreach ($vals as $x) { $c2 = $c; $c2[$k] = $x; $next[] = $c2; }
        $combos = $next;
        if (count($combos) > 500) break;
      }
      $defaults = isset($in['defaults']) && is_array($in['defaults']) ? $in['defaults'] : array();
      $made = 0;
      foreach ($combos as $c) {
        if (isset($exist[bazar_var_sig($c, $keys)])) continue;
        if (count($children) + $made >= BAZAR_VAR_MAX) return new WP_Error('bazar_bad_request', 'حداکثر ' . BAZAR_VAR_MAX . ' تنوع برای یک محصول مجاز است؛ گزینه‌ها را کمتر کنید.', array('status' => 400));
        $v = new WC_Product_Variation();
        $v->set_parent_id($pid);
        $v->set_status('publish');
        $item = array('attrs' => $c);
        foreach (array('regular_price', 'sale_price') as $f) if (array_key_exists($f, $defaults)) $item[$f] = $defaults[$f];
        if (isset($defaults['stock_quantity']) && $defaults['stock_quantity'] !== '') { $item['manage_stock'] = true; $item['stock_quantity'] = $defaults['stock_quantity']; }
        $r = bazar_var_fill($v, $item, $allowed, true);
        if (is_wp_error($r)) return $r;
        $v->save();
        $made++;
      }
    }
    WC_Product_Variable::sync($pid);
    if (function_exists('wc_delete_product_transients')) wc_delete_product_transients($pid);
  } catch (Throwable $e) {
    return new WP_Error('bazar_save_failed', $e->getMessage(), array('status' => 400));
  }
  return true;
}
