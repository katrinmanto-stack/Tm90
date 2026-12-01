<?php
/**
 * کارت محصول مدرن (قالب ۴٫۱۲): نشان درصد تخفیف، «فقط N عدد مانده»، «ناموجود»، برچسب دسته،
 * و (با CSS) دکمه‌ی سبد پایین کارت کنار قیمت. تنظیم «card_modern» (پیش‌فرض روشن) کلاس bz-card-modern را به body می‌دهد؛
 * خاموش = کارت قبلی. هیچ‌چیز روی قیمت و سفارش اثر ندارد.
 */
if (!defined('ABSPATH')) exit;

function bazar_card_on() { return function_exists('bazar_value') && (bool) bazar_value('card_modern'); }

function bazar_card_num($n) {
  return function_exists('bazar_fa_digits') && function_exists('bazar_fa_digits_on') && bazar_fa_digits_on() ? bazar_fa_digits($n) : (string) $n;
}

add_filter('body_class', 'bazar_card_body_class');
function bazar_card_body_class($c) {
  if (bazar_card_on()) $c[] = 'bz-card-modern';
  return $c;
}

/** بیشینه‌ی درصد تخفیف یک محصول (۰ = نامشخص). */
function bazar_sale_percent($p) {
  if (!($p instanceof WC_Product) || !$p->is_on_sale()) return 0;
  $best = 0;
  if ($p->is_type('variable')) {
    $prices = $p->get_variation_prices(true);
    $reg  = isset($prices['regular_price']) && is_array($prices['regular_price']) ? $prices['regular_price'] : array();
    $sale = isset($prices['sale_price']) && is_array($prices['sale_price']) ? $prices['sale_price'] : array();
    foreach ($sale as $id => $sp) {
      $rp = isset($reg[$id]) ? (float) $reg[$id] : 0;
      if ($rp > 0 && (float) $sp > 0 && (float) $sp < $rp) $best = max($best, round(($rp - (float) $sp) / $rp * 100));
    }
  } else {
    $rp = (float) $p->get_regular_price();
    $sp = (float) $p->get_sale_price();
    if ($rp > 0 && $sp > 0 && $sp < $rp) $best = round(($rp - $sp) / $rp * 100);
  }
  return (int) $best;
}

add_filter('woocommerce_sale_flash', 'bazar_card_sale_flash', 20, 3);
function bazar_card_sale_flash($html, $post = null, $product = null) {
  if (!bazar_card_on()) return $html;
  $p = $product instanceof WC_Product ? $product : (isset($GLOBALS['product']) ? $GLOBALS['product'] : null);
  $pc = bazar_sale_percent($p);
  if ($pc < 1) return $html;
  return '<span class="onsale">' . esc_html(bazar_card_num($pc) . '٪ تخفیف') . '</span>';
}

/** نشان‌های موجودی روی تصویر (بعد از تصویر و نشان تخفیف) */
add_action('woocommerce_before_shop_loop_item_title', 'bazar_card_flags', 11);
function bazar_card_flags() {
  if (!bazar_card_on()) return;
  $p = isset($GLOBALS['product']) ? $GLOBALS['product'] : null;
  if (!($p instanceof WC_Product)) return;
  if (!$p->is_in_stock()) { echo '<span class="pcard-flag is-out">ناموجود</span>'; return; }
  $limit = function_exists('bazar_value') ? (int) bazar_value('card_low') : 0;
  if ($limit < 1 || !$p->managing_stock()) return;
  $q = (int) $p->get_stock_quantity();
  if ($q > 0 && $q <= $limit) echo '<span class="pcard-flag is-low">' . esc_html('فقط ' . bazar_card_num($q) . ' عدد مانده') . '</span>';
}

/** برچسب کوچک دسته بالای عنوان */
add_action('woocommerce_shop_loop_item_title', 'bazar_card_cat', 5);
function bazar_card_cat() {
  if (!bazar_card_on()) return;
  $p = isset($GLOBALS['product']) ? $GLOBALS['product'] : null;
  if (!($p instanceof WC_Product)) return;
  $terms = get_the_terms($p->get_id(), 'product_cat');
  if (!is_array($terms)) return;
  foreach ($terms as $t) {
    if (is_object($t) && $t->slug !== 'uncategorized') { echo '<span class="pcard-cat">' . esc_html($t->name) . '</span>'; return; }
  }
}

/**
 * آیکن دکمه‌ی سبد: SVG داخل خود دکمه (مثل قلب)، نه CSS با آدرس داده. افزونه‌های بهینه‌ساز CSS، کش و CSP گاهی آیکن‌های ::before را خراب می‌کنند.
 * چهار آیکن داخل دکمه است و CSS فقط یکی را نشان می‌دهد: سبد (افزودن)، فلش (انتخاب گزینه/مشاهده)، چرخان (در حال افزودن)، تیک (اضافه شد).
 */
function bazar_card_icons() {
  $a = 'class="bz-i bz-i-%s" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  return '<svg ' . sprintf($a, 'bag') . '><path d="M6 8h12l1 13H5zM9 8V6a3 3 0 0 1 6 0v2M12 12v5M9.5 14.5h5"/></svg>'
       . '<svg ' . sprintf($a, 'arrow') . '><path d="M14 6l-6 6 6 6"/></svg>'
       . '<svg ' . sprintf($a, 'check') . '><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
       . '<svg ' . sprintf($a, 'spin') . '><path d="M12 3a9 9 0 1 0 9 9"/></svg>';
}

add_filter('woocommerce_loop_add_to_cart_link', 'bazar_card_btn_icons', 20, 3);
function bazar_card_btn_icons($html, $product = null, $args = array()) {
  if (!bazar_card_on() || !is_string($html) || strpos($html, 'bz-i') !== false) return $html;
  return preg_replace_callback('/<a\b[^>]*>/', function ($m) { return $m[0] . bazar_card_icons(); }, $html, 1);
}
