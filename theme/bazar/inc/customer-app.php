<?php
defined('ABSPATH') || exit;

function bazar_customer_shortcuts() {
    return [
        ['name'=>'فروشگاه','url'=>bazar_shop_url() ?: home_url('/'),'icon'=>'grid'],
        ['name'=>'سفارش‌های من','url'=>wc_get_account_endpoint_url('orders'),'icon'=>'truck'],
        ['name'=>'سبد خرید','url'=>wc_get_cart_url(),'icon'=>'bag'],
        ['name'=>'حساب من','url'=>bazar_account_url(),'icon'=>'user']
    ];
}
function bazar_customer_enabled(){
    return function_exists('wc_get_account_endpoint_url') && bazar_on('customer_app_on');
}
add_action('template_redirect',function(){
    if(!isset($_GET['bazar_manifest']) || !bazar_customer_enabled()) return;
    $name=wp_strip_all_tags(get_bloginfo('name'));
    $icons=[];
    foreach([192,512] as $size){
        $icons[]=['src'=>get_site_icon_url($size) ?: get_template_directory_uri().'/assets/icon-'.$size.'.png',
            'sizes'=>$size.'x'.$size];
    }
    $links=bazar_customer_shortcuts();
    foreach($links as $i=>$link) unset($links[$i]['icon']);
    status_header(200);
    header('Content-Type: application/manifest+json; charset=UTF-8');
    echo wp_json_encode(['name'=>$name,'short_name'=>mb_substr($name,0,20),'lang'=>'fa','dir'=>'rtl',
        'start_url'=>home_url('/'),'scope'=>home_url('/'),'display'=>'standalone','background_color'=>'#ffffff',
        'theme_color'=>bazar_palette()['bg'],'icons'=>$icons,'shortcuts'=>$links],JSON_UNESCAPED_UNICODE);
    exit;
},1);
add_action('wp_head',function(){
    if(bazar_customer_enabled()) echo '<link rel="manifest" href="'.esc_url(add_query_arg('bazar_manifest','1',home_url('/'))).'">';
});
function bazar_customer_links(){
    if(!bazar_customer_enabled()) return;
    echo '<nav class="wrap bz-shortcuts" aria-label="خدمات مشتریان">';
    foreach(bazar_customer_shortcuts() as $item){
        echo '<a href="'.esc_url($item['url']).'">'.bazar_icon($item['icon']).esc_html($item['name']).'</a>';
    }
    echo '</nav><details class="wrap bz-install"><summary>افزودن فروشگاه به گوشی</summary>در منوی مرورگر یا بخش اشتراک‌گذاری، «افزودن به صفحهٔ اصلی» را انتخاب کنید. خرید و پیگیری سفارش به اینترنت نیاز دارد.</details>';
}
add_action('woocommerce_single_product_summary',function(){
    echo '<button type="button" class="bz-share" hidden data-bz-share="'.esc_url(get_permalink()).'">اشتراک‌گذاری محصول</button>';
},37);
add_action('wp_enqueue_scripts',function(){
    if(function_exists('is_product') && is_product()) wp_enqueue_script('bazar-share',get_template_directory_uri().'/assets/share.js',[],BAZAR_V,true);
});
