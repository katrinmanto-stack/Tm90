<?php
defined('ABSPATH') || exit;
function sg93_error($s){return new WP_Error('sg93',$s,['status'=>400]);}
function sg93_phone($s){
    $s=preg_replace('/[\s()+-]/','',bazar_en_digits((string)$s));
    $s=preg_replace('/^(?:0098|98)(?=9)/','0',$s);
    return preg_match('/^09[0-9]{9}$/D',$s)?$s:'';
}
function sg93_mask($s){return substr($s,0,4).'••••'.substr($s,-3);}
function sg93_lock($fn,$name='event'){
    global $wpdb;
    $key=md5(DB_NAME.$wpdb->prefix.'sg93'.$name);
    if(!$wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s,5)',$key)))return sg93_error('سامانه مشغول است، دوباره تلاش کنید.');
    try{return $fn();}
    catch(Throwable $ex){return sg93_error('عملیات کامل نشد. گزارش را تازه کنید.');}
    finally{$wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)',$key));}
}
function sg93_provider(){
    return defined('SUNGOLD_KAVENEGAR_KEY') && SUNGOLD_KAVENEGAR_KEY && defined('SUNGOLD_SMS_SENDER') && SUNGOLD_SMS_SENDER;
}
function sg93_sms($phone,$text){
    if(!sg93_provider())return false;
    $r=wp_remote_post('https://api.kavenegar.com/v1/'.rawurlencode(SUNGOLD_KAVENEGAR_KEY).'/sms/send.json',
      ['timeout'=>12,'redirection'=>0,'body'=>['receptor'=>$phone,'sender'=>SUNGOLD_SMS_SENDER,'message'=>$text]]);
    if(is_wp_error($r)||wp_remote_retrieve_response_code($r)!=200)return false;
    $body=json_decode(wp_remote_retrieve_body($r),true);
    return ($body['return']['status']??0)==200;
}
function sg93_entry($o,$e){
    if(!$o||!$o->has_status(['processing','completed'])||!$o->is_paid()||$o->get_total_refunded()>0||$o->get_meta('_sg8_return'))return;
    $t=$o->get_date_paid();
    if(!$t||$t->getTimestamp()<$e['start']||$t->getTimestamp()>$e['end']||$o->get_currency()!==$e['currency'])return;
    $phone=sg93_phone($o->get_billing_phone());
    if(!$phone)return;
    $sum=0;
    foreach($o->get_items() as $item)$sum+=(float)$item->get_total();
    $n=(int)floor($sum/$e['step']);
    if($n>0)return ['order'=>$o->get_id(),'phone'=>$phone,'n'=>$n,'sum'=>$sum];
}
function sg93_entries($e,$uid=0){
    if(time()<$e['start'])return [];
    $args=['type'=>'shop_order','status'=>['wc-processing','wc-completed'],'date_paid'=>$e['start'].'...'.min(time(),$e['end']),
        'limit'=>100,'orderby'=>'ID','order'=>'ASC','page'=>1];
    if($uid)$args['customer_id']=$uid;
    $rows=[];
    do{
        $orders=wc_get_orders($args);
        if(!is_array($orders))throw new RuntimeException();
        foreach($orders as $o){
            $r=sg93_entry($o,$e);
            if($r)$rows[$r['order']]=$r;
        }
        $args['page']++;
    }while(count($orders)===100);
    return array_values($rows);
}
function sg93_pick($rows,$count){
    $picked=[];
    while($rows&&count($picked)<$count){
        $ticket=wp_rand(1,array_sum(array_column($rows,'n')));
        foreach($rows as $r){
            if($ticket<=$r['n']){
                $picked[]=$r+['ticket'=>$r['order'].'-'.$ticket];
                $rows=array_filter($rows,function($a)use($r){return $a['phone']!==$r['phone'];});
                break;
            }
            $ticket-=$r['n'];
        }
    }
    return $picked;
}
function sg93_valid($r,$e){
    $v=sg93_entry(wc_get_order($r['order']),$e);
    return $v&&$v['phone']===$r['phone']&&$v['n']>=(int)explode('-',$r['ticket'])[1];
}
function sg93_when($s){
    $d=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',(string)$s,wp_timezone());
    return $d&&$d->format('Y-m-d\TH:i')===$s?$d->getTimestamp():0;
}
function sg93_event_action($req){
    $e=get_option('sg93_event',[]);
    $action=$req['op'];
    if(($e['id']??'')!==$req['id'])return sg93_error('گزارش را تازه کنید.');
    if($action==='start'){
        if($e&&empty($e['published']))return sg93_error('جشنواره قبلی هنوز بسته نشده است.');
        $e2=['id'=>wp_generate_uuid4(),'title'=>sanitize_text_field($req['title']),'prize'=>sanitize_text_field($req['prize']),
             'currency'=>get_woocommerce_currency(),'step'=>(int)$req['step'],'main'=>(int)$req['main'],'extra'=>(int)$req['extra'],
             'start'=>sg93_when($req['start']),'end'=>sg93_when($req['end']),'picks'=>[],'sms'=>[]];
        if(!$e2['title']||!$e2['prize']||!$e2['start']||$e2['end']<=max(time(),$e2['start'])||$e2['step']<1||
          $e2['main']<1||$e2['main']>50||$e2['extra']<0||$e2['extra']>50)return sg93_error('نام، جایزه، مبلغ، تاریخ و تعدادها را بررسی کنید.');
        if($e){
            update_option('sg93_old_'.$e['id'],$e,false);
            $history=get_option('sg93_history',[]);
            $history[$e['id']]=$e['title'].' · '.wp_date('Y/m/d',$e['end']);
            update_option('sg93_history',$history,false);
        }
        $e=$e2;
    }elseif(!$e)return sg93_error('ابتدا جشنواره بسازید.');
    elseif($action==='cancel'&&time()<$e['start']){
        delete_option('sg93_event');return ['ok'=>true];
    }elseif($action==='draw'&&!isset($e['drawn'])&&time()>$e['end']){
        $rows=sg93_entries($e);
        update_option('sg93_entries_'.$e['id'],$rows,false);
        if(get_option('sg93_entries_'.$e['id'],null)!==$rows)return sg93_error('ثبت فهرست شرکت‌کنندگان انجام نشد.');
        $e['picks']=sg93_pick($rows,$e['main']+$e['extra']);
        $e['drawn']=time();
    }elseif($action==='publish'&&isset($e['drawn'])&&!isset($e['published'])){
        $e['winners']=[];
        foreach($e['picks'] as $r){
            if(sg93_valid($r,$e))$e['winners'][]=$r;
            if(count($e['winners'])===$e['main'])break;
        }
        $e['published']=time();
    }elseif($action==='sms'&&isset($e['published'])&&sg93_provider()){
        foreach($e['winners'] as $r){
            $k=$r['ticket'];
            if(isset($e['sms'][$k]))continue;
            if($req['ticket']!==$k)return sg93_error('گزارش را تازه کنید.');
            $ok=sg93_valid($r,$e);
            $e['sms'][$k]=$ok?'نیازمند بررسی':'فاقد شرایط';
            if(!update_option('sg93_event',$e,false))return sg93_error('ذخیره انجام نشد.');
            if(!$ok)return ['ok'=>true];
            $e['sms'][$k]=sg93_sms($r['phone'],$e['title'].' | شما برنده '.$e['prize'].' شدید. کد '.$k)?'پذیرفته شد':'نیازمند بررسی';
            update_option('sg93_event',$e,false);
            return ['ok'=>true];
        }
        return sg93_error('پیام جدیدی باقی نمانده است.');
    }else return sg93_error('این عملیات در وضعیت فعلی مجاز نیست.');
    if(!update_option('sg93_event',$e,false))return sg93_error('ذخیره انجام نشد.');
    return ['ok'=>true];
}
add_action('rest_api_init',function(){
    register_rest_route('bazar/v1','/festival93',['methods'=>'GET,POST',
      'permission_callback'=>function(){return current_user_can('manage_woocommerce');},
      'callback'=>function($req){
        if(!function_exists('wc_get_orders'))return sg93_error('ووکامرس فعال نیست.');
        if($req->get_method()==='POST')return sg93_lock(function()use($req){return sg93_event_action($req);});
        $history=get_option('sg93_history',[]);
        $archive=(string)$req['archive'];
        $e=isset($history[$archive])?get_option('sg93_old_'.$archive,[]):get_option('sg93_event',[]);
        if($e)$e['rows']=isset($e['drawn'])?get_option('sg93_entries_'.$e['id'],[]):sg93_entries($e);
        $r=new WP_REST_Response(['history'=>$history,'event'=>$e,'now'=>time(),'zone'=>wp_timezone_string(),'currency'=>get_woocommerce_currency(),
            'sms'=>(bool)sg93_provider(),'wheel'=>sg93_report()]);
        $r->header('Cache-Control','private, no-store');return $r;
    }]);
});
function sg93_public($account=false){
    $e=get_option('sg93_event',[]);
    if(!$e||!function_exists('wc_get_orders'))return '';
    $s='<section class="sg93-card" dir="rtl"><strong>'.esc_html($e['title'].' · '.$e['prize']).'</strong>';
    if(isset($e['published'])){
        $s.='<p>'.($e['winners']?'برندگان':'برنده واجد شرایطی نبود').'</p>';
        foreach($e['winners'] as $r)$s.='<bdi dir="ltr">'.esc_html(sg93_mask($r['phone']).' · '.$r['ticket']).'</bdi><br>';
    }else{
        $s.='<p>هر '.wp_kses_post(wc_price($e['step'],['currency'=>$e['currency']])).' از مبلغ کالاها پس از تخفیف در هر سفارش، یک شانس</p>
        <small>پرداخت از '.wp_date('Y/m/d H:i',$e['start']).' تا '.wp_date('Y/m/d H:i',$e['end']).' · '.esc_html(wp_timezone_string()).'</small>
        <details><summary>شرایط شرکت</summary>فقط سفارش در حال انجام یا تکمیل‌شده با شماره همراه معتبر ایران، بدون لغو، بازپرداخت یا درخواست مرجوعی. هزینه ارسال و مالیات محاسبه نمی‌شود. هر شماره حداکثر یک جایزه می‌برد.</details>';
        if(time()>$e['end'])$s.='<p>مهلت تمام شد، منتظر اعلام نتیجه باشید.</p>';
        if($account&&get_current_user_id()){
            $rows=sg93_entries($e,get_current_user_id());
            $s.='<strong>شانس‌های من · '.array_sum(array_column($rows,'n')).'</strong>';
            foreach($rows as $r)$s.='<p>از <bdi dir="ltr">'.$r['order'].'-1</bdi> تا <bdi dir="ltr">'.$r['order'].'-'.$r['n'].'</bdi></p>';
        }else $s.='<a href="'.esc_url(wc_get_page_permalink('myaccount')).'">مشاهده شانس‌های من ←</a>';
    }
    return $s.'</section>';
}
add_action('woocommerce_account_dashboard',function(){echo sg93_public(true);});
add_action('sg8_top',function(){echo sg93_public();});
add_shortcode('sungold_festival',function(){return sg93_public();});
