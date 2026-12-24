<?php
/** شمارش معکوس، ارسال رایگان و تکمیل سبد خرید (۴٫۲۶) */
if (!defined('ABSPATH')) exit;

function bazar_promo_timer_html() {
  $raw = trim(bazar_opt('promo_end'));
  if (function_exists('bazar_en_digits')) $raw = bazar_en_digits($raw);
  if ($raw === '') return '';
  $dt = date_create($raw, wp_timezone());
  if (!$dt || $dt->getTimestamp() <= time()) return '';
  $fa = function_exists('bazar_fa_digits_on') && bazar_fa_digits_on();
  return '<div class="bz-cd" data-cd-end="' . (int) $dt->getTimestamp() . '" data-cd-fa="' . ($fa ? 1 : 0) . '" aria-label="زمان باقی‌مانده"></div>';
}

function bazar_free_ship_goal() {
  $v = bazar_opt('free_ship_min');
  if (function_exists('bazar_en_digits')) $v = bazar_en_digits($v);
  return (int) preg_replace('/\D+/', '', $v);
}

function bazar_cart_upsell_html($rem) {
  if (!bazar_on('upsell_cart_on') || !function_exists('wc_get_products')) return '';
  $in_cart = array();
  foreach (WC()->cart->get_cart() as $item) $in_cart[] = (int) $item['product_id'];
  $pool = wc_get_products(array(
    'status' => 'publish', 'stock_status' => 'instock', 'type' => 'simple', 'limit' => 12,
    'meta_key' => 'total_sales', 'orderby' => array('meta_value_num' => 'DESC'), 'exclude' => $in_cart,
  ));
  $rows = '';
  $n = 0;
  foreach ($pool as $p) {
    $price = (float) $p->get_price();
    if ($price <= 0 || !$p->is_purchasable() || ($rem > 0 && $price > $rem * 1.4)) continue;
    $ajax = is_cart() ? '' : ' add_to_cart_button ajax_add_to_cart';
    $rows .= '<div class="bz-up-i">' . $p->get_image('thumbnail')
      . '<div class="bz-up-t"><a href="' . esc_url($p->get_permalink()) . '">' . esc_html($p->get_name()) . '</a><span>' . wp_kses_post($p->get_price_html()) . '</span></div>'
      . '<a href="' . esc_url($p->add_to_cart_url()) . '" data-quantity="1" data-product_id="' . (int) $p->get_id() . '" class="button bz-up-add' . $ajax . '">افزودن</a></div>';
    if (++$n === 2) break;
  }
  return $rows ? '<div class="bz-upsell"><small class="bz-upsell-h">تکمیل سبد خرید</small>' . $rows . '</div>' : '';
}

function bazar_free_ship_bar() {
  if (!function_exists('WC') || !WC()->cart || WC()->cart->is_empty()) return;
  $goal = bazar_free_ship_goal();
  $rem = 0;
  if ($goal > 0 && bazar_on('free_ship_apply') && WC()->cart->needs_shipping()) {
    $sub = (float) WC()->cart->get_displayed_subtotal();
    $rem = max(0, $goal - $sub);
    $msg = $rem > 0 ? 'فقط <b>' . wc_price($rem) . '</b> تا ارسال <b>رایگان</b> مانده است.' : 'به حد نصاب ارسال رایگان رسیدید. روش‌های قابل انتخاب را در تسویه‌حساب بررسی کنید.';
    echo '<div class="bz-fship' . ($rem > 0 ? '' : ' is-done') . '"><p>' . wp_kses_post($msg) . '</p><div class="bz-fship-tr"><i style="width:' . min(100, (int) round($sub / $goal * 100)) . '%"></i></div></div>';
    if ($rem <= 0) return;
  }
  echo bazar_cart_upsell_html($rem);
}
add_action('woocommerce_widget_shopping_cart_before_buttons', 'bazar_free_ship_bar', 5);
add_action('woocommerce_before_cart_table', 'bazar_free_ship_bar', 5);

/* پرچم داخل بسته، کش نرخ‌های ارسال ووکامرس را هم تازه می‌کند. */
add_filter('woocommerce_cart_shipping_packages', function ($packages) {
  $goal = bazar_free_ship_goal();
  $free = ($goal > 0 && bazar_on('free_ship_apply') && (float) WC()->cart->get_displayed_subtotal() >= $goal)
    || (function_exists('bazar_wheel_has_free_ship') && bazar_wheel_has_free_ship());
  foreach ($packages as $k => $package) $packages[$k]['bz_free'] = $free ? 1 : 0;
  return $packages;
});

/* فقط ارزان‌ترین روش پولی رایگان می‌شود؛ پیک یا ارسال ویژه پولی می‌ماند. */
add_filter('woocommerce_package_rates', function ($rates, $package) {
  if (empty($package['bz_free'])) return $rates;
  $best = null;
  foreach ($rates as $id => $rate) {
    if ((float) $rate->cost > 0 && ($best === null || (float) $rate->cost < (float) $rates[$best]->cost)) $best = $id;
  }
  if ($best !== null) { $rates[$best]->cost = 0; $rates[$best]->taxes = array(); }
  return $rates;
}, 99, 2);
