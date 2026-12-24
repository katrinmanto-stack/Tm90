<footer class="ft">
  <div class="wrap ft-g">
    <div><a class="logo" href="<?php echo esc_url(home_url('/')); ?>"><?php bloginfo('name'); ?></a><p><?php echo esc_html(bazar_opt('about')); ?></p></div>
    <div><h3><?php echo esc_html(bazar_or('foot_quick_title', 'دسترسی سریع')); ?></h3><?php if (function_exists('bazar_nav_render')) bazar_nav_render('footer_items', 'footer'); else wp_nav_menu(['theme_location'=>'footer','container'=>false,'depth'=>1,'fallback_cb'=>'bazar_fallback_menu']); ?></div>
    <div><h3><?php echo esc_html(bazar_or('foot_cats_title', 'دسته‌ها')); ?></h3><ul>
      <?php foreach (bazar_top_cats(6) as $c) echo '<li><a href="'.esc_url(get_term_link($c)).'">'.esc_html($c->name).'</a></li>'; ?>
    </ul></div>
    <div><h3><?php echo esc_html(bazar_or('foot_contact_title', 'تماس با ما')); ?></h3><ul>
      <?php foreach (bazar_contacts() as $bz_c) echo '<li><a href="' . esc_url($bz_c['href']) . '"' . ($bz_c['ext'] ? ' rel="noopener"' : '') . '>' . esc_html($bz_c['label']) . '</a></li>'; ?>
    </ul></div>
  </div>
  <?php if (function_exists('bazar_badges_html')) echo bazar_badges_html(); ?>
  <?php $bz_cr = trim(bazar_opt('copyright')); ?>
  <div class="wrap ft-b"><?php echo $bz_cr !== '' ? esc_html($bz_cr) : '© ' . esc_html(date_i18n('Y')) . ' ' . esc_html(get_bloginfo('name')); ?></div>
</footer>
<?php if (bazar_on('tabbar_on')) : ?>
<?php $bz_acct = function_exists('is_account_page') && is_account_page(); ?>
<?php if (in_array(bazar_opt('studio_style'), ['sunrise','aftab94'], true)) : ?>
<nav class="tabbar sun-bar" aria-label="ناوبری سریع">
  <a href="<?php echo esc_url(home_url('/')); ?>" aria-label="خانه"<?php if(is_front_page()) echo ' aria-current="page"'; ?>><?php echo bazar_icon('home'); ?></a>
  <button type="button" data-sun-search aria-label="جستجوی محصولات"><?php echo bazar_icon('search'); ?></button>
  <button type="button" data-open="#drawer-cart" aria-label="سبد خرید"><span class="tb-ic"><?php echo bazar_icon('bag').bazar_cart_badge(); ?></span></button>
  <button type="button" data-open="#drawer-menu" aria-label="منو و دسته‌ها"><?php echo bazar_icon('grid'); ?></button>
  <a href="<?php echo esc_url(bazar_account_url()); ?>" aria-label="حساب من"<?php if($bz_acct) echo ' aria-current="page"'; ?>><?php echo bazar_icon('user'); ?></a>
</nav>
<?php elseif (bazar_opt('tabbar_style') === 'notch') : ?>
<nav class="tabbar is-notch" aria-label="ناوبری سریع">
  <a href="<?php echo esc_url(home_url('/')); ?>"<?php echo is_front_page() ? ' aria-current="page"' : ''; ?>><?php echo bazar_icon('home'); ?><?php echo esc_html(bazar_or('tab_home', 'خانه')); ?></a>
  <a href="<?php echo esc_url(function_exists('wc_get_page_permalink') ? wc_get_page_permalink('shop') : home_url('/')); ?>"<?php echo (function_exists('is_shop') && is_shop()) ? ' aria-current="page"' : ''; ?>><?php echo bazar_icon('bag'); ?><?php echo esc_html(bazar_or('tab_shop', 'فروشگاه')); ?></a>
  <span class="tb-mid"><button type="button" class="tb-cart" data-open="#drawer-cart" aria-label="<?php echo esc_attr(bazar_or('cart_label', 'سبد خرید')); ?>"><span class="tb-ic"><?php echo bazar_icon('bag').bazar_cart_badge(); ?></span></button></span>
  <button type="button" data-open="#drawer-menu"><?php echo bazar_icon('grid'); ?><?php echo esc_html(bazar_or('tab_cats', 'دسته‌ها')); ?></button>
  <a href="<?php echo esc_url(bazar_account_url()); ?>"<?php echo $bz_acct ? ' aria-current="page"' : ''; ?>><?php echo bazar_icon('user'); ?><?php echo esc_html(bazar_or('tab_account', 'حساب من')); ?></a>
</nav>
<?php else : ?>
<nav class="tabbar" aria-label="ناوبری سریع">
  <a href="<?php echo esc_url(home_url('/')); ?>"<?php echo is_front_page() ? ' aria-current="page"' : ''; ?>><?php echo bazar_icon('home'); ?><?php echo esc_html(bazar_or('tab_home', 'خانه')); ?></a>
  <button type="button" data-open="#drawer-menu"><?php echo bazar_icon('grid'); ?><?php echo esc_html(bazar_or('tab_cats', 'دسته‌ها')); ?></button>
  <button type="button" data-open="#drawer-cart"><span class="tb-ic"><?php echo bazar_icon('bag').bazar_cart_badge(); ?></span><?php echo esc_html(bazar_or('cart_label', 'سبد خرید')); ?></button>
  <a href="<?php echo esc_url(bazar_account_url()); ?>"<?php echo $bz_acct ? ' aria-current="page"' : ''; ?>><?php echo bazar_icon('user'); ?><?php echo esc_html(bazar_or('tab_account', 'حساب من')); ?></a>
</nav>
<?php endif; ?>
<?php endif; ?>
<?php wp_footer(); ?>
</body>
</html>
