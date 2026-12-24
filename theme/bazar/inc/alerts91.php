<?php
defined('ABSPATH') || exit;

function sg91_defaults(){
    return ['order'=>true,'review'=>true,'failed'=>true,'cancelled'=>true,'refund'=>true,
        'return'=>true,'stock'=>true,'daily'=>false,'late'=>false,'cart'=>false,'trade'=>false];
}
function sg91_config(){
    return (array)get_option('sg91_alerts',[]) + ['start'=>'','end'=>'','daily'=>'20:00','hours'=>24,
        'threshold'=>max(0,(int)get_option('woocommerce_notify_low_stock_amount',2)),'sound'=>'default'];
}
function sg91_quiet($c,$now){
    $a=$c['start'];$b=$c['end'];
    if(!$a||!$b||$a===$b)return false;
    return $a<$b?($now>=$a&&$now<$b):($now>=$a||$now<$b);
}
function sg91_valid($a){
    if(!is_array($a))return false;
    foreach(['start','end','daily'] as $k){
        if(!isset($a[$k])||!is_string($a[$k]))return false;
        if($k!=='daily'&&$a[$k]==='')continue;
        if(!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$a[$k]))return false;
    }
    if(($a['start']==='')!==($a['end']===''))return false;
    foreach(['hours'=>[1,720],'threshold'=>[0,9999]] as $k=>$bounds){
        if(!isset($a[$k])||!is_int($a[$k])||$a[$k]<$bounds[0]||$a[$k]>$bounds[1])return false;
    }
    return in_array($a['sound']??null,['default','sale','silent'],true);
}
function sg91_allowed($type){
    $types=bazar_push_types();
    return !empty($types[$type])&&!sg91_quiet(sg91_config(),wp_date('H:i'));
}
add_action('init',function(){
    register_post_type('sg91_event',['public'=>false,'show_ui'=>false,'show_in_rest'=>false,'rewrite'=>false,
      'query_var'=>false,'supports'=>['title'],'exclude_from_search'=>true]);
    if(!wp_next_scheduled('sg91_tick'))wp_schedule_event(time()+120,'hourly','sg91_tick');
    sg91_schedule();
});
function sg91_schedule(){
    $on=!empty(bazar_push_types()['daily']);
    if(!$on||wp_next_scheduled('sg91_report'))return;
    $now=current_datetime();
    $next=$now->modify('today '.sg91_config()['daily']);
    if($next<=$now)$next=$next->modify('+1 day');
    wp_schedule_single_event($next->getTimestamp(),'sg91_report');
}
add_action('switch_theme',function(){foreach(['sg91_tick','sg91_report'] as $h)wp_clear_scheduled_hook($h);});
function sg91_event($type,$title,$sub,$tab='home',$id=0,$key=''){
    try{
        $now=time();
        $row=['id'=>$key?:wp_generate_uuid4(),'ts'=>$now,'type'=>$type,'title'=>wp_strip_all_tags($title),
        'sub'=>wp_strip_all_tags($sub),'level'=>'action','ref'=>['tab'=>$tab,'id'=>(int)$id]];
        $post=wp_insert_post(['post_type'=>'sg91_event','post_status'=>'private','post_author'=>0,'post_title'=>$type,'meta_input'=>['_sg91_row'=>$row]],true);
        if(is_wp_error($post)||!$post)return false;
        bazar_push_queue($type,$title,$sub,['id'=>$id,'tab'=>$tab,'event'=>$row['id']]);
        return true;
    }catch(Throwable $e){return false;}
}
function sg91_feed(&$items){
    $posts=get_posts(['post_type'=>'sg91_event','post_status'=>'private','numberposts'=>50,
        'date_query'=>[['after'=>'7 days ago']],'orderby'=>'ID','order'=>'DESC']);
    $rows=[];
    foreach($posts as $p){
        $r=get_post_meta($p->ID,'_sg91_row',true);
        if(!is_array($r)||isset($rows[$r['id']]))continue;
        if(in_array($r['type'],['stock','trade'],true)&&!current_user_can('edit_products'))continue;
        $rows[$r['id']]=$r;
    }
    foreach($items as $r)if(!isset($rows[$r['id']]))$rows[$r['id']]=$r;
    $items=array_values($rows);
}
add_action('woocommerce_order_status_changed',function($id,$old,$new,$o){
    if(!in_array($new,['failed','cancelled','refunded'],true)||!$o)return;
    if($new==='refunded'&&$o->get_total_refunded()>0)return;
    $titles=['failed'=>'پرداخت ناموفق','cancelled'=>'سفارش لغو شد','refunded'=>'سفارش بازپرداخت شد'];
    sg91_event($new==='refunded'?'refund':$new,$titles[$new].' #'.$o->get_order_number(),
      number_format_i18n($o->get_total(),wc_get_price_decimals()).' '.$o->get_currency(),'orders',$id);
},30,4);
add_action('woocommerce_order_refunded',function($id,$rid){
    $o=wc_get_order($id);$refund=wc_get_order($rid);
    if(!$o||!$refund||!is_callable([$refund,'get_amount']))return;
    sg91_event('refund','بازپرداخت سفارش #'.$o->get_order_number(),
      number_format_i18n($refund->get_amount(),wc_get_price_decimals()).' '.$o->get_currency(),'orders',$id,'refund-'.$rid);
},20,2);
function sg91_stock($p){
    if(!($p instanceof WC_Product)||!$p->get_id()||$p->get_status()!=='publish')return;
    $id=$p->get_id();$qty=$p->get_stock_quantity();
    $state=$p->get_stock_status()==='outofstock'||($p->managing_stock()&&$qty!==null&&$qty<=0)?'out':
      ($p->managing_stock()&&$qty!==null&&$qty<=sg91_config()['threshold']?'low':'ok');
    $old=get_post_meta($id,'_sg91_stock',true);
    if($old===$state||(!$old&&$state==='ok'))return;
    if($state==='ok'){delete_post_meta($id,'_sg91_event');delete_post_meta($id,'_sg91_stock');return;}
    if(!update_post_meta($id,'_sg91_stock',$state))return;
    $key='s-'.$id.'-'.($state==='out'?'o':'l').'-'.wp_generate_uuid4();
    update_post_meta($id,'_sg91_event',$key);
    sg91_event('stock',$state==='out'?'اتمام موجودی':'موجودی کم',$p->get_name().($qty===null?'':' · '.$qty.' عدد'),'products',$p->get_parent_id()?:$id,$key);
}
foreach(['woocommerce_product_set_stock','woocommerce_variation_set_stock','woocommerce_after_product_object_save'] as $hook)
 add_action($hook,'sg91_stock',40);
foreach(['woocommerce_product_set_stock_status','woocommerce_variation_set_stock_status'] as $hook)
 add_action($hook,function($id,$status,$product){sg91_stock($product);},40,3);
add_action('sg91_report',function(){
    sg91_schedule();
    if(empty(bazar_push_types()['daily'])||!function_exists('wc_get_orders')||!function_exists('bazar_stats_orders'))return;
    $day=current_datetime()->modify('-1 day')->format('Y-m-d');
    if(get_option('sg91_day')===$day)return;
    $row=bazar_stats_orders($day,$day)[$day]??['paid'=>0,'revenue'=>0];
    if(sg91_event('daily','گزارش فروش روز قبل · '.$day,$row['paid'].' سفارش · '.number_format_i18n($row['revenue'],wc_get_price_decimals()).' '.get_woocommerce_currency(),'home',0,'day-'.$day))
      update_option('sg91_day',$day,false);
});
add_action('sg91_tick',function(){
    $ids=get_posts(['post_type'=>'sg91_event','post_status'=>'private','fields'=>'ids','numberposts'=>200,'date_query'=>[['before'=>'7 days ago']]]);
    foreach($ids as $id)wp_delete_post($id,true);
    if(empty(bazar_push_types()['late'])||!function_exists('wc_get_orders'))return;
    $hours=sg91_config()['hours'];
    $page=max(1,(int)get_option('sg91_late_page',1));
    $orders=wc_get_orders(['type'=>'shop_order','status'=>['wc-processing'],'limit'=>50,'page'=>$page,'orderby'=>'ID','order'=>'ASC',
      'date_created'=>'<'.(time()-$hours*HOUR_IN_SECONDS)]);
    foreach($orders as $o){
        if($o->get_meta('_bazar_tracking')||$o->get_meta('_sg91_late'))continue;
        $paid=$o->get_date_paid();
        if($paid&&$paid->getTimestamp()>time()-$hours*HOUR_IN_SECONDS)continue;
        if(sg91_event('late','سفارش بدون کد رهگیری #'.$o->get_order_number(),'بیش از '.$hours.' ساعت در انتظار بررسی','orders',$o->get_id(),'late-'.$o->get_id())){
          $o->update_meta_data('_sg91_late',time());$o->save_meta_data();
        }
    }
    update_option('sg91_late_page',count($orders)===50?$page+1:1,false);
});
add_action('woocommerce_single_product_summary',function(){
    global $product;
    if(!$product||!is_user_logged_in()||empty(bazar_push_types()['trade'])||!function_exists('sg8_form'))return;
    sg8_form('trade',$product->get_id(),'درخواست همکاری یا خرید عمده','<label>تعداد درخواستی <input name="quantity91" type="number" min="2" max="99999" required></label>');
},49);
add_action('template_redirect',function(){
    if(($_POST['sg8_type']??'')!=='trade'||!is_user_logged_in()||empty(bazar_push_types()['trade'])||!function_exists('wc_get_product'))return;
    $id=absint($_POST['sg8_id']??0);$qty=absint($_POST['quantity91']??0);
    if(!$id||$qty<2||$qty>99999||!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['sg8_nonce']??'')),'sg8_trade_'.$id))return;
    $p=wc_get_product($id);if(!function_exists('sg8_ok')||!sg8_ok($p))return;
    $uid=get_current_user_id();$key='sg91_trade_'.$uid.'_'.$id;
    if(get_transient($key))wc_add_notice('درخواست قبلی شما ثبت شده است.','notice');
    elseif(sg91_event('trade','درخواست عمده · عضو #'.$uid,$p->get_name().' · '.$qty.' عدد','products',$id)){
        set_transient($key,1,HOUR_IN_SECONDS);wc_add_notice('درخواست برای مدیر فروشگاه ثبت شد.','success');
    }else wc_add_notice('ثبت نشد. دوباره تلاش کنید.','error');
    wp_safe_redirect($p->get_permalink());exit;
});


add_action('sg91_return',function($o){
    sg91_event('return','درخواست مرجوعی #'.$o->get_order_number(),'جزئیات در یادداشت سفارش','orders',$o->get_id());
});
add_action('sg91_cart',function($record){
    if(!empty(bazar_push_types()['cart']))sg91_event('cart','سبد با یادآوری فعال و بدون سفارش',$record['count'].' کالا · '.number_format_i18n($record['sum']).' '.$record['currency']);
});
