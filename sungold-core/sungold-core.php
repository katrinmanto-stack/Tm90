<?php
/**
 * Plugin Name: Sungold Core | مدیریت سان‌گلد
 * Description: انبار، گزارش مالی، باشگاه مشتریان و ابزارهای مدیریت فروشگاه
 * Version: 3.1.0-beta.1
 * Requires PHP: 7.4
 * Requires Plugins: woocommerce
 */
namespace Sungold;
defined('ABSPATH') || exit;
require_once __DIR__.'/operations.php';
require_once __DIR__.'/services.php';
require_once __DIR__.'/office8.php';

add_action('before_woocommerce_init', function(){
    if (class_exists('Automattic\WooCommerce\Utilities\FeaturesUtil')) {
        \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
    }
});
function fail($text,$status=400){
    return new \WP_Error('sungold_error',$text,['status'=>$status]);
}
function allowed(){
    return function_exists('wc_get_orders') && current_user_can('manage_woocommerce');
}
add_action('rest_api_init',function(){
    foreach ([
        'stock/(?P<id>\d+)'=>['GET,POST','stock'],
        'finance'=>['GET','finance'],
        'expenses'=>['POST','expense'],
        'club/(?P<id>\d+)'=>['GET,POST','club'],
        'assistant'=>['POST','assistant'],
        'shipment/(?P<id>\d+)'=>['GET,POST','shipment'],
        'services'=>['GET','services']
    ] as $route=>$def) {
        register_rest_route('bazar/v1','/office/'.$route,[
            'methods'=>$def[0],'callback'=>__NAMESPACE__.'\\'.$def[1],
            'permission_callback'=>__NAMESPACE__.'\\allowed'
        ]);
    }
});
add_action('init',function(){
    register_post_type('sg_expense',['public'=>false,'show_ui'=>false,'rewrite'=>false,'supports'=>['title','author']]);
});
