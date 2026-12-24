<?php
get_header();
$wc      = function_exists('wc_get_page_id');
$cats    = bazar_top_cats(12);
$shop    = bazar_shop_url();
$banners = function_exists('bazar_banners_html') ? bazar_banners_html() : '';
$order   = bazar_home_order();
$sunrise = in_array(bazar_opt('studio_style'), ['sunrise','aftab94'], true);
$show_deals = $sunrise && $wc && in_array('featured',$order,true);
$deals_slot = 'featured';
if ($show_deals && $cats && in_array('categories',$order,true) && array_search('categories',$order,true)<array_search('featured',$order,true)) $deals_slot='categories';

// متن‌های هیرو (قابل‌تنظیم از اپ)
$hero_title = bazar_or('hero_title', 'استایل خودت را پیدا کن');
$hero_text  = bazar_or('hero_text', 'لباس زنانه، اکسسوری و گجت‌های منتخب؛ با ارسال سریع و ضمانت اصالت کالا.');
$hero_b1    = bazar_or('hero_btn1', 'مشاهده فروشگاه');
$hero_b1u   = bazar_or('hero_btn1_url', $shop);
$hero_b2    = bazar_or('hero_btn2', 'پیشنهادهای ویژه');
$hero_b2u   = bazar_or('hero_btn2_url', $sunrise && !$show_deals ? $shop : '#featured');
$is_gold    = (bazar_opt('hero_style') === 'gold') && !$banners;

// تعداد و عنوان‌ها
$feat_n   = max(4, min(16, (int) bazar_or('featured_count', '8')));
$feat_ttl = bazar_or('featured_title', 'محصولات ویژه');
$rows_n   = max(1, min(4, (int) bazar_or('rows_count', '3')));

// Category art is only used when the merchant has not provided a thumbnail.
function bazar_category_glyph($name) {
  $paths = [
    'لباس|پوشاک|پیراهن|تیشرت|مانتو' => 'M24 10l-16 8 6 13 7-4-2 28h26l-2-28 7 4 6-13-16-8C39 21 25 21 24 10ZM24 10Q32 14 40 10M20 49h24',
    'کیف' => 'M13 21h38l5 33H8zM23 27V16a9 9 0 0 1 18 0v11M11 33q21 13 42 0M28 37v6h8v-6',
    'اکسسوری|جواهر|طلا|زیور' => 'M7 23l12-12h26l12 12-25 31zM7 23h50M19 11l-1 12 14 31 14-31-1-12M18 23l14-12 14 12',
    'ساعت' => 'M22 17l2-12h16l2 12M22 47l2 12h16l2-12M50 32a18 18 0 1 1-36 0 18 18 0 1 1 36 0ZM32 21v11l8 5M54 29v6',
    'هدفون|صوت|هندزفری' => 'M9 35v-4a23 23 0 0 1 46 0v4M14 30h6v24h-6q-7 0-7-8v-8q0-8 7-8ZM50 30h-6v24h6q7 0 7-8v-8q0-8-7-8ZM15 25q17-24 34 0',
    'عطر|ادکلن|آرایشی' => 'M14 23h36v29l-4 5H18l-4-5zM26 23v-7h12v7M22 7h20v9H22zM23 32h18v15H23zM28 39h8',
    'عینک' => 'M5 30h22v6a11 11 0 0 1-22 0zM37 30h22v6a11 11 0 0 1-22 0ZM27 34q5-4 10 0M5 30l8-14h7M59 30l-8-14h-7M11 35l-1 4M43 35l-1 4',
    'کفش|کتانی' => 'M6 22q10 10 20-2l14 12q5 4 13 4 6 0 6 8v5H6zM6 43h53M32 25l-5 6M38 31l-4 5M7 31q9 0 13 11',
    'گجت|موبایل|تلفن' => 'M21 6h22q5 0 5 5v42q0 5-5 5H21q-5 0-5-5V11q0-5 5-5ZM27 12h10M29 51h6M23 36l14-14M32 36l8-8',
  ];
  $path = 'M8 19l24-12 24 12v27L32 58 8 46zM8 19l24 12 24-12M32 31v27M20 13l24 12v10';
  foreach ($paths as $pattern => $drawing) {
    if (preg_match('/'.$pattern.'/u', $name)) { $path = $drawing; break; }
  }
  return '<svg class="category-mark" aria-hidden="true" viewBox="0 0 64 64" stroke="currentColor" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="'.esc_attr($path).'"/></svg>';
}

function bazar_tile($t, $cls = '') {
  $img = bazar_term_img($t, 'medium_large');
  echo '<a class="tile'.($img ? ' has-img' : ' '.$cls).'" href="'.esc_url(get_term_link($t)).'"'.($img ? ' style="background-image:url('.esc_url($img).')"' : '').'>'.($img ? '' : bazar_category_glyph($t->name)).'<b>'.esc_html($t->name).'</b><span>'.esc_html(bazar_or('tile_sub', 'مشاهده محصولات')).'</span></a>';
}
?>
<main id="bz-main" tabindex="-1" class="storefront-v5">
<h1 class="sr-only"><?php bloginfo('name'); ?> | <?php bloginfo('description'); ?></h1>
<?php if (function_exists("bazar_customer_links")) bazar_customer_links(); ?>
<?php do_action('sg8_top'); bazar_studio_at('top'); foreach ($order as $sec) : ?>
<?php if ($sec === 'hero') : ?>
<?php $custom95=function_exists('bz95_show') && bz95_show(bz95_style(),$shop); ?>
<?php if ($custom95 && !$banners) : ?>
<?php elseif ($banners && function_exists('bazar_banners_is_mosaic') && bazar_banners_is_mosaic()) : ?>
<section class="wrap bz-mosaic" aria-label="بنرها"><?php echo $banners; ?></section>
<?php else : ?>
<section class="wrap hero<?php echo $cats ? '' : ' hero-solo'; ?><?php echo $is_gold ? ' hero-gold' : ''; ?>" aria-label="معرفی">
  <div class="hero-main<?php echo $is_gold ? ' is-gold' : ''; ?>">
    <?php if ($banners) : echo $banners; ?>
      <button class="arr arr-p" data-slide="-1" aria-label="قبلی"><?php echo bazar_icon('arrow'); ?></button>
      <button class="arr arr-n" data-slide="1" aria-label="بعدی"><?php echo bazar_icon('arrow'); ?></button>
    <?php else : ?>
      <div class="hero-fb">
        <div class="hero-fb-t">
          <h2><?php echo esc_html($hero_title); ?></h2>
          <p><?php echo esc_html($hero_text); ?></p>
          <div class="row">
            <a class="btn btn-a" href="<?php echo esc_url($hero_b1u); ?>"><?php echo esc_html($hero_b1); ?></a>
            <a class="btn btn-o" href="<?php echo esc_url($hero_b2u); ?>"><?php echo esc_html($hero_b2); ?></a>
          </div>
        </div>
        <img class="shop-art" src="<?php echo esc_url(get_template_directory_uri() . '/assets/atelier.svg'); ?>" width="460" height="440" alt="" fetchpriority="high">
      </div>
    <?php endif; ?>
  </div>
  <?php if ($cats) : ?><div class="hero-side">
    <?php bazar_tile($cats[0], 't-accent'); if (isset($cats[1])) bazar_tile($cats[1], 't-soft'); ?>
  </div><?php endif; ?>
</section>
<?php endif; ?>

<?php endif; ?>

<?php if ($show_deals && $sec === $deals_slot) :
  $deals = do_shortcode('[sale_products limit="'.$feat_n.'" columns="4"]'); ?>
<?php if (bazar_opt('studio_style') !== 'aftab94' || strpos($deals,'<li')!==false) : ?>
<section id="featured" class="sun-sale sun-rail" aria-labelledby="sun-sale-title">
  <div class="wrap">
    <h2 id="sun-sale-title"><span aria-hidden="true">٪</span><strong><?php echo esc_html(bazar_or('tab_sale','تخفیف‌دار')); ?><small><?php echo esc_html($feat_ttl); ?></small></strong></h2>
    <?php if (strpos($deals,'<li')!==false) : ?>
      <div class="sun-track" tabindex="0" role="region" aria-label="محصولات تخفیف‌دار"><?php echo $deals; ?></div>
    <?php else : ?><p><?php echo esc_html(bazar_or('sale_empty','فعلاً محصول تخفیف‌داری نداریم.')); ?></p><?php endif; ?>
  </div>
</section>
<?php else : ?><div id="featured" style="scroll-margin-top:125px"></div><?php endif; endif; ?>
<?php if ($sec === 'categories' && $cats) : ?>
<?php if ($sunrise) : ?><div class="sun-categories"><div class="wrap sun-head"><h2>دسته‌بندی‌ها</h2><a href="<?php echo esc_url($shop); ?>">همه محصولات ←</a></div><?php endif; ?>
<section class="wrap cats" aria-label="دسته‌بندی‌ها">
  <?php foreach ($cats as $c) : $img = bazar_term_img($c, 'woocommerce_thumbnail'); ?>
    <a class="cat" href="<?php echo esc_url(get_term_link($c)); ?>"><span class="cat-i"<?php echo $img ? ' style="background-image:url('.esc_url($img).')"' : ''; ?>><?php echo $img ? '' : bazar_category_glyph($c->name); ?></span><?php echo esc_html($c->name); ?></a>
  <?php endforeach; ?>
</section>
<?php if ($sunrise) : ?></div><?php endif; ?>
<?php endif; ?>

<?php if ($sec === 'categories' && function_exists('bazar_bento_html')) echo bazar_bento_html(!in_array('hero',$order,true)||array_search('categories',$order,true)<array_search('hero',$order,true)); ?>
<?php if ($sec === 'featured' && $wc) : ?>
<?php if ($sunrise) : ?>
<section class="sun-best sun-rail" aria-labelledby="sun-best-title">
  <div class="wrap">
    <div class="sun-sign">
      <h2 id="sun-best-title"><?php echo esc_html(bazar_or('tab_best','پرفروش‌ها')); ?></h2>
      <span lang="en" dir="ltr">Best Sellers</span>
      <button type="button" data-sun-next aria-label="مشاهدهٔ محصولات بعدی" hidden><?php echo bazar_icon('arrow'); ?></button>
    </div>
    <div class="sun-track" tabindex="0" role="region" aria-labelledby="sun-best-title"><?php echo do_shortcode('[best_selling_products limit="'.$feat_n.'" columns="4"]'); ?></div>
  </div>
</section>
<section class="wrap category-rail"><div class="sh"><h2><?php echo esc_html(bazar_or('tab_new','جدیدترین')); ?></h2><a href="<?php echo esc_url($shop); ?>"><?php echo esc_html(bazar_or('see_all','مشاهده همه')); ?></a></div>
  <?php echo do_shortcode('[products limit="'.$feat_n.'" columns="4" orderby="date" order="DESC"]'); ?>
</section>
<?php else : ?>
<section class="wrap" id="featured" data-sec="featured">
  <div class="sh"><h2><?php echo esc_html($feat_ttl); ?></h2>
    <div class="tabs" role="tablist">
      <button role="tab" id="tab-new" aria-controls="p-new" aria-selected="true"><?php echo esc_html(bazar_or('tab_new', 'جدیدترین')); ?></button>
      <button role="tab" id="tab-best" aria-controls="p-best" aria-selected="false"><?php echo esc_html(bazar_or('tab_best', 'پرفروش‌ها')); ?></button>
      <button role="tab" id="tab-sale" aria-controls="p-sale" aria-selected="false"><?php echo esc_html(bazar_or('tab_sale', 'تخفیف‌دار')); ?></button>
    </div>
  </div>
  <div id="p-new" role="tabpanel" aria-labelledby="tab-new"><?php echo do_shortcode('[products limit="'.$feat_n.'" columns="4" orderby="date" order="DESC"]'); ?></div>
  <?php if(bazar_is_preview()): ?>
  <div id="p-best" role="tabpanel" aria-labelledby="tab-best" hidden><?php echo do_shortcode('[best_selling_products limit="'.$feat_n.'" columns="4"]'); ?></div>
  <div id="p-sale" role="tabpanel" aria-labelledby="tab-sale" hidden><?php $s = do_shortcode('[sale_products limit="'.$feat_n.'" columns="4"]'); echo $s ? $s : '<p>' . esc_html(bazar_or('sale_empty', 'فعلاً محصول تخفیف‌داری نداریم.')) . '</p>'; ?></div>
  <?php else: foreach(['best','sale'] as $tab): ?>
  <div hidden id="p-<?php echo $tab; ?>" role="tabpanel" aria-labelledby="tab-<?php echo $tab; ?>" data-sg81-tab="<?php echo $tab; ?>" data-url="<?php echo esc_url(admin_url('admin-ajax.php')); ?>"></div>
  <?php endforeach; endif; ?>
</section>
<?php endif; ?>

<?php endif; ?>
<?php if ($sec === 'promo' && $wc) : ?>
<section class="wrap promo">
  <div><h2><?php echo esc_html(bazar_or('promo_title', 'تخفیف‌های ویژه را از دست نده')); ?></h2><p><?php echo esc_html(bazar_or('promo_text', 'محصولات تخفیف‌دار را یک‌جا ببین و سریع‌تر انتخاب کن.')); ?></p><?php if (function_exists('bazar_promo_timer_html')) echo bazar_promo_timer_html(); ?></div>
  <a class="btn" href="<?php echo esc_url($sunrise && !$show_deals ? $shop : '#featured'); ?>"<?php if (!$sunrise) echo ' data-tab-go="tab-sale"'; ?>><?php echo esc_html(bazar_or('promo_btn', 'مشاهده تخفیف‌ها')); ?></a>
</section>
<?php endif; ?>

<?php if ($sec === 'rows' && $wc) : ?>
<?php foreach (array_slice($cats, 0, $rows_n) as $c) : ?>
<section class="wrap category-rail">
  <div class="sh"><h2><?php echo esc_html($c->name); ?></h2><a href="<?php echo esc_url(get_term_link($c)); ?>"><?php echo esc_html(bazar_or('see_all', 'مشاهده همه')); ?></a></div>
  <?php echo do_shortcode('[products category="'.esc_attr($c->slug).'" limit="4" columns="4"]'); ?>
</section>
<?php endforeach; ?>
<?php endif; ?>

<?php if ($sec === 'benefits') : ?>
<section class="wrap feat" aria-label="مزایا">
  <?php $bz_icons = array('truck', 'shield', 'card', 'chat'); ?>
  <?php foreach (bazar_benefits() as $i => $b) : ?>
  <div><?php echo bazar_icon($bz_icons[$i % 4]); ?><p><b><?php echo esc_html($b[0]); ?></b><span><?php echo esc_html($b[1]); ?></span></p></div>
  <?php endforeach; ?>
</section>
<?php endif; ?>

<?php bazar_studio_at($sec); endforeach; bazar_studio_at('bottom'); do_action('sg8_bottom'); ?>
    
<?php if (!$wc) : ?>
<section class="wrap"><p>برای نمایش محصولات، افزونه ووکامرس را نصب و فعال کنید.</p></section>
<?php endif; ?>
</main>
<?php get_footer(); ?>
