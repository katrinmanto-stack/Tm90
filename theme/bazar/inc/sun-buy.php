<?php
defined('ABSPATH') || exit;
$discount = function_exists('bazar_pdp_save') ? bazar_pdp_save($p) : null;
?>
<div class="sp-buy" hidden role="region" aria-label="خرید محصول">
  <div class="sp-qty" role="group" aria-label="تعداد">
    <button type="button" aria-label="افزایش تعداد" data-step="1">+</button>
    <output aria-live="polite"></output>
    <button type="button" aria-label="کاهش تعداد" data-step="-1">−</button>
  </div>
  <button class="sp-add" type="button"><?php echo esc_html(bazar_or('atc_label','افزودن به سبد')); ?></button>
  <div class="sp-money" aria-live="polite">
    <span class="sp-off"><?php if ($discount) echo esc_html(($discount['range']?'تا ':'').number_format_i18n($discount['pct']).'٪'); ?></span>
    <span class="sp-value"><?php echo wp_kses_post($p->get_price_html()); ?></span>
  </div>
</div>
