<?php if (!defined('ABSPATH')) exit; ?>
<div class="shop_table woocommerce-checkout-review-order-table">
  <div class="order-list">
  <?php do_action('woocommerce_review_order_before_cart_contents');
  foreach (WC()->cart->get_cart() as $key => $item) :
    $p = apply_filters('woocommerce_cart_item_product', $item['data'], $item, $key);
    if (!$p || !$p->exists() || $item['quantity'] <= 0 || !apply_filters('woocommerce_checkout_cart_item_visible', true, $item, $key)) continue; ?>
    <div class="item"><div class="item-icon"><?php echo $p->get_image('thumbnail'); ?></div>
      <div><strong><?php echo wp_kses_post(apply_filters('woocommerce_cart_item_name', $p->get_name(), $item, $key)); ?></strong><small><?php echo (int) $item['quantity']; ?> × <?php echo wp_kses_post(WC()->cart->get_product_price($p)); ?></small><?php echo wc_get_formatted_cart_item_data($item); ?></div>
      <b class="price"><?php echo wp_kses_post(apply_filters('woocommerce_cart_item_subtotal', WC()->cart->get_product_subtotal($p, $item['quantity']), $item, $key)); ?></b></div>
  <?php endforeach; do_action('woocommerce_review_order_after_cart_contents'); ?>
  </div>
  <div class="totals">
    <div class="total-row"><span>جمع جزء</span><b><?php wc_cart_totals_subtotal_html(); ?></b></div>
    <?php foreach (WC()->cart->get_coupons() as $coupon) : ?>
      <div class="total-row discount"><span><?php wc_cart_totals_coupon_label($coupon); ?></span><b><?php wc_cart_totals_coupon_html($coupon); ?></b></div>
    <?php endforeach; if (WC()->cart->needs_shipping() && WC()->cart->show_shipping()) : ?>
      <table class="bz-ship"><tbody><?php do_action('woocommerce_review_order_before_shipping'); wc_cart_totals_shipping_html(); do_action('woocommerce_review_order_after_shipping'); ?></tbody></table>
    <?php endif; foreach (WC()->cart->get_fees() as $fee) : ?>
      <div class="total-row"><span><?php echo esc_html($fee->name); ?></span><b><?php wc_cart_totals_fee_html($fee); ?></b></div>
    <?php endforeach; if (wc_tax_enabled() && !WC()->cart->display_prices_including_tax()) : ?>
      <div class="total-row"><span><?php echo esc_html(WC()->countries->tax_or_vat()); ?></span><b><?php wc_cart_totals_taxes_total_html(); ?></b></div>
    <?php endif; do_action('woocommerce_review_order_before_order_total'); ?>
    <div class="total-row final"><span>مبلغ قابل پرداخت</span><b><?php wc_cart_totals_order_total_html(); ?></b></div>
    <?php do_action('woocommerce_review_order_after_order_total'); ?>
  </div>
</div>
