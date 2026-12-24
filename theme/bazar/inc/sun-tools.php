<?php defined('ABSPATH') || exit; ?>
<nav class="sp-tools" aria-label="دسترسی سریع محصول">
  <div>
    <a class="sp-back" href="<?php echo esc_url(bazar_shop_url() ?: home_url('/')); ?>" aria-label="بازگشت"><?php echo bazar_icon('arrow'); ?></a>
    <button type="button" data-open="#drawer-menu" aria-label="منو"><?php echo bazar_icon('menu'); ?></button>
  </div>
  <div class="sp-actions">
    <button type="button" data-open="#drawer-cart" aria-label="سبد خرید"><?php echo bazar_icon('bag').bazar_cart_badge(); ?></button>
    <?php if(bazar_on('wish_on') && function_exists('bazar_x_icon')) : ?>
    <button class="sp-first" type="button" data-wish="<?php echo (int)get_queried_object_id(); ?>" aria-pressed="false" aria-label="علاقه‌مندی"><?php echo bazar_x_icon('heart'); ?></button>
    <?php endif; ?>
    <details class="sp-first"><summary aria-label="گزینه‌های بیشتر">⋮</summary>
      <div>
        <a href="<?php echo esc_url(bazar_account_url()); ?>">حساب من</a>
        <a href="<?php echo esc_url(home_url('/')); ?>">صفحه اصلی</a>
        <?php if(bazar_on('share_on')) : ?><button type="button" data-share data-title="<?php echo esc_attr(get_the_title(get_queried_object_id())); ?>" data-url="<?php echo esc_url(get_permalink(get_queried_object_id())); ?>">اشتراک‌گذاری</button><?php endif; ?>
        <?php if(bazar_on('wish_on')) : ?><button type="button" data-open="#drawer-lists" data-lists-tab="wish">علاقه‌مندی‌ها</button><?php endif; ?>
      </div>
    </details>
    <a class="sp-later" href="<?php echo esc_url(bazar_account_url()); ?>" aria-label="حساب من"><?php echo bazar_icon('user'); ?></a>
    <button class="sp-later" type="button" aria-expanded="false" aria-controls="sp-search" aria-label="جستجو"><?php echo bazar_icon('search'); ?></button>
  </div>
  <form hidden id="sp-search" action="<?php echo esc_url(home_url('/')); ?>" role="search">
    <input required type="search" name="s" aria-label="جستجوی محصولات" placeholder="جستجوی محصول…">
    <input type="hidden" name="post_type" value="product">
    <button type="submit">جستجو</button>
  </form>
</nav>
