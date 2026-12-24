<?php
/** ۴٫۲۸: جستجوی زنده، نمای سریع، عکس دوم، جدول مشخصات، فیلتر سریع، بنتو. */
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', function () {
  foreach (array('live-search' => 'bazar_ui_search', 'quick-view' => 'bazar_ui_quick') as $route => $cb)
    register_rest_route('bazar/v1', '/' . $route, array('methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => $cb));
});

function bazar_ui_search($req) {
  $q = mb_substr(sanitize_text_field((string) $req->get_param('q')),0,80);
  if (!bazar_on('vis_live_search') || mb_strlen($q) < 2 || !function_exists('wc_get_product')) return array('html' => '');
  $ids = get_posts(array('post_type' => 'product', 'post_status' => 'publish', 'has_password' => false, 's' => $q, 'posts_per_page' => 6, 'fields' => 'ids',
    'tax_query' => array(array('taxonomy' => 'product_visibility', 'field' => 'name', 'terms' => 'exclude-from-search', 'operator' => 'NOT IN'))));
  $ids = apply_filters('sg8_matches', $ids, $q);
  $html = '';
  foreach ($ids as $id) {
    if (!($p = wc_get_product($id))) continue;
    $html .= '<a class="bz-sd-item" href="' . esc_url($p->get_permalink()) . '">' . $p->get_image('thumbnail') . '<span><b>' . esc_html($p->get_name()) . '</b><br><small>' . wp_kses_post($p->get_price_html()) . '</small></span></a>';
  }
  return array('html' => $html ? $html : '<p class="bz-sd-item">محصولی پیدا نشد.</p>');
}

function bazar_ui_quick($req) {
  $p = function_exists('wc_get_product') ? wc_get_product((int) $req->get_param('id')) : null;
  if (!bazar_on('vis_quick_view') || !$p || $p->get_status() !== 'publish' || !$p->is_visible() || post_password_required($p->get_id()))
    return new WP_Error('bazar_qv', 'محصول در دسترس نیست.', array('status' => 404));
  $add = '';
  if ($p->is_type('simple') && $p->is_purchasable() && $p->is_in_stock())
    $add = '<a class="btn add_to_cart_button ajax_add_to_cart" data-quantity="1" data-product_id="' . $p->get_id() . '" href="' . esc_url(add_query_arg('add-to-cart', $p->get_id(), $p->get_permalink())) . '">افزودن به سبد</a> ';
  return array('html' => $p->get_image('woocommerce_single') . '<h3>' . esc_html($p->get_name()) . '</h3><div>' . wp_kses_post($p->get_price_html()) . '</div>'
    . '<p>' . esc_html(wp_trim_words(wp_strip_all_tags($p->get_short_description()), 35)) . '</p>' . $add
    . '<a href="' . esc_url($p->get_permalink()) . '">مشاهده‌ی کامل محصول</a>');
}

add_action('woocommerce_before_shop_loop_item_title', function () {
  global $product;
  if (!bazar_on('vis_hover_img') || !$product) return;
  $g = $product->get_gallery_image_ids();
  if ($g) echo wp_get_attachment_image($g[0], 'woocommerce_thumbnail', false, array('class' => 'bz-img2', 'alt' => '', 'loading'=>'lazy', 'fetchpriority'=>'low', 'decoding'=>'async'));
}, 12);

add_action('woocommerce_after_shop_loop_item', function () {
  global $product;
  if (bazar_on('vis_quick_view') && $product) echo '<button type="button" class="pcard-qv" data-qv="' . (int) $product->get_id() . '" aria-label="نمای سریع">' . bazar_icon('eye') . '</button>';
}, 20);

add_filter('the_content', function ($html) {
  if (!function_exists('is_product') || !is_product() || !bazar_on('vis_specs_table')) return $html;
  return preg_replace_callback('~<p>(.*?)</p>~su', function ($m) {
    $lines = preg_split('~<br\s*/?>~', $m[1]);
    if (count($lines) < 2) return $m[0];
    $rows = '';
    foreach ($lines as $line) {
      if (!preg_match('~^\s*([^:<>]{2,40}):(?!//)\s*(.+?)\s*$~su', $line, $x)) return $m[0];
      $rows .= '<div class="bz-spec"><dt>' . $x[1] . '</dt><dd>' . $x[2] . '</dd></div>';
    }
    return '<dl class="bz-specs">' . $rows . '</dl>';
  }, $html);
}, 20);

add_action('woocommerce_before_shop_loop', function () {
  if (!bazar_on('vis_quick_filters')) return;
  $base = remove_query_arg(array('orderby', 'bz_sale', 'bz_stock'), get_pagenum_link(1, false));
  $any = isset($_GET['orderby']) || isset($_GET['bz_sale']) || isset($_GET['bz_stock']);
  $chips = array(array('همه', '', ''), array('پرفروش', 'orderby', 'popularity'), array('جدید', 'orderby', 'date'), array('ارزان‌ترین', 'orderby', 'price'), array('تخفیف‌دار', 'bz_sale', '1'), array('موجود', 'bz_stock', '1'));
  echo '<nav class="bz-qfilters" aria-label="فیلتر سریع">';
  foreach ($chips as $c) {
    $on = $c[1] ? (isset($_GET[$c[1]]) && $_GET[$c[1]] === $c[2]) : !$any;
    echo '<a class="bz-qf' . ($on ? ' on' : '') . '" href="' . esc_url($c[1] ? add_query_arg($c[1], $c[2], $base) : $base) . '">' . esc_html($c[0]) . '</a>';
  }
  echo '</nav>';
}, 5);

add_action('woocommerce_product_query', function ($q) {
  if (!bazar_on('vis_quick_filters')) return;
  if (!empty($_GET['bz_sale'])) $q->set('post__in', array_merge(array(0), wc_get_product_ids_on_sale()));
  if (!empty($_GET['bz_stock'])) {
    $mq = (array) $q->get('meta_query');
    $mq[] = array('key' => '_stock_status', 'value' => 'instock');
    $q->set('meta_query', $mq);
  }
});

function bazar_bento_html($first_view=false) {
  if (!bazar_on('bento_on') || !taxonomy_exists('product_cat')) return '';
  $terms = get_terms(array('taxonomy' => 'product_cat', 'orderby' => 'count', 'order' => 'DESC', 'number' => 4, 'parent' => 0, 'hide_empty' => true, 'exclude' => (int) get_option('default_product_cat')));
  if (is_wp_error($terms) || count($terms) < 4) return '';
  $html = '';
  foreach (array_values($terms) as $i => $t) {
    $attachment=(int)get_term_meta($t->term_id,'thumbnail_id',true);
    $lead=$first_view && $i===0;
    $mobile=($i===0||$i===3)?'calc(100vw - 32px)':'calc(50vw - 21px)';
    $desktop=$i===3?'(max-width:1352px) 60vw, 786px':($i===0?'(max-width:1352px) 41vw, 522px':'(max-width:1352px) 30vw, 386px');
    $photo=$attachment?wp_get_attachment_image($attachment,'large',false,[
      'alt'=>'','class'=>'bz-cover-fast','decoding'=>'async','sizes'=>'(max-width:860px) '.$mobile.', '.$desktop,
      'loading'=>$lead?'eager':'lazy','fetchpriority'=>$lead?'high':'auto'
    ]):'';
    $html.='<a class="bz-bcard bz-b'.($i+1).'" href="'.esc_url(get_term_link($t)).'">'.$photo.'<b>'.esc_html($t->name).'</b></a>';
  }
  return '<section class="wrap bz-bento-sec"><h2>' . esc_html(bazar_opt('bento_title')) . '</h2><div class="bz-bento">' . $html . '</div></section>';
}

add_action('wp_footer', function () {
  echo '<div id="bz-ui" data-live="' . (bazar_on('vis_live_search') ? 1 : 0) . '" data-rest="' . esc_url(rest_url('bazar/v1/')) . '"><dialog class="bz-wm bz-qv"><form method="dialog"><button class="bz-wx" aria-label="بستن">×</button></form><div></div></dialog></div>';
});
