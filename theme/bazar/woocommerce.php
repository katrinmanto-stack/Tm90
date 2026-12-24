<?php get_header(); $side = (is_shop() || is_product_taxonomy()) && is_active_sidebar('shop'); ?>
<main id="bz-main" tabindex="-1" class="wrap content<?php echo $side ? ' has-side' : ''; ?>">
  <?php if ($side) : ?><aside><?php dynamic_sidebar('shop'); ?></aside><?php endif; ?>
  <div><?php if (is_product() && in_array(bazar_opt('studio_style'), ['sunrise','aftab94'], true)) woocommerce_breadcrumb(['delimiter'=>' ‹ ']); woocommerce_content(); ?></div>
</main>
<?php get_footer(); ?>
