<?php
/** گردونه‌ی شانس (۹٫۳): قرعه‌کشی سمت سرور، کوپن یک‌بارمصرف، سقف روزانه. */
if (!defined('ABSPATH')) exit;

function bazar_wheel_num($v) {
  if (function_exists('bazar_en_digits')) $v = bazar_en_digits($v);
  return preg_replace('/\D+/', '', (string) $v);
}

function bazar_wheel_prizes($text=null){
    $types=['درصد'=>'percent','مبلغ'=>'fixed','اعتبار'=>'fixed','ارسال'=>'free_ship','کالا'=>'product','پوچ'=>'none'];
    $out=[];$seen=[];
    foreach(preg_split('/\R/u',$text??bazar_opt('wheel_prizes')) as $line){
        if(!trim($line))continue;
        $a=array_map('trim',explode('|',$line));
        if(count($a)<4||count($a)>5||!$a[0]||!isset($types[$a[1]]))return [];
        $type=$types[$a[1]];$label=$a[0];
        foreach(array_slice($a,2) as $v)if(!preg_match('/^[0-9]{1,12}$/D',bazar_en_digits($v)))return [];
        $amount=(int)bazar_wheel_num($a[2]);$weight=(int)bazar_wheel_num($a[3]);$cap=(int)bazar_wheel_num($a[4]??0);
        if(!$weight||$weight>10000||($type==='percent'&&$amount>90)||(!$amount&&!in_array($type,['none','free_ship'])))return [];
        $pid=md5($type.'|'.$amount.'|'.$label);
        if(isset($seen[$pid]))return [];
        $seen[$pid]=true;
        $out[]=compact('type','label','amount','weight','cap','pid');
    }
    return count($out)<=8?$out:[];
}
function bazar_wheel_active(){
    return bazar_on('wheel_on')&&class_exists('WC_Coupon')&&wc_coupons_enabled()&&count(bazar_wheel_prizes())>=2;
}
function sg93_table(){
    global $wpdb;
    $t=$wpdb->prefix.'sg93_spins';
    if(!get_option('sg93_db')){
        require_once ABSPATH.'wp-admin/includes/upgrade.php';
        dbDelta("CREATE TABLE $t (
id bigint unsigned NOT NULL AUTO_INCREMENT,
uid bigint unsigned NOT NULL,
phone varchar(15) NOT NULL,
stamp bigint NOT NULL,
pid char(32) NOT NULL,
label varchar(255) NOT NULL,
coupon bigint unsigned NOT NULL,
PRIMARY KEY  (id),
KEY byuser (uid,stamp),
KEY byphone (phone,stamp),
KEY bydate (stamp),
KEY byprize (pid)
) ".$wpdb->get_charset_collate().";");
        if($wpdb->get_var("SHOW TABLES LIKE '".$wpdb->esc_like($t)."'")!==$t)throw new RuntimeException();
        update_option('sg93_db',1);
    }
    return $t;
}
function sg93_stock($ps){
    global $wpdb;
    $t=sg93_table();
    $counts=$wpdb->get_results("SELECT pid,COUNT(*) AS n FROM $t GROUP BY pid",OBJECT_K);
    if($wpdb->last_error)throw new RuntimeException();
    foreach($ps as &$p){
        $p['used']=(int)($counts[$p['pid']]->n??0);
        if($p['cap']&&$p['used']>=$p['cap'])$p['weight']=0;
        if($p['type']==='product'){
            $product=wc_get_product($p['amount']);
            if(!$product||!$product->is_type('simple')||!$product->is_purchasable()||!$product->is_in_stock()||$product->get_status()!=='publish')$p['weight']=0;
        }
    }
    return $ps;
}
function sg93_report(){
    global $wpdb;
    $ps=bazar_wheel_prizes();
    $active=bazar_wheel_active();
    if(!$active&&!get_option('sg93_db'))return compact('active','ps');
    $ps=sg93_stock($ps);$t=sg93_table();
    $recent=$wpdb->get_results("SELECT phone,label,stamp,coupon FROM $t ORDER BY id DESC LIMIT 100",ARRAY_A);
    foreach($recent as &$r)$r['phone']=sg93_mask($r['phone']);
    return compact('active','ps','recent')+['otp'=>bazar_on('wheel_otp'),'total'=>(int)$wpdb->get_var("SELECT COUNT(*) FROM $t")];
}
function sg93_throttle($key,$max,$ttl){
    $key='sg93_l_'.md5($key);
    $n=(int)get_transient($key);
    if($n>=$max)return false;
    set_transient($key,$n+1,$ttl);
    return true;
}
function sg93_play($req){
    global $wpdb;
    if(!bazar_wheel_active())return sg93_error('گردونه فعال نیست.');
    $uid=get_current_user_id();$phone=sg93_phone($req['mobile']);
    if(!$uid||!$phone)return sg93_error('شماره موبایل را بررسی کنید.');
    $key='sg93_v_'.md5($uid.'-'.$phone);
    $ip=WC_Geolocation::get_ip_address();
    if($req['op']==='otp'){
        if(!bazar_on('wheel_otp')||!sg93_provider())return sg93_error('سامانه پیامک تنظیم نشده است.');
        if(!sg93_throttle('ip'.$ip,12,3600)||!sg93_throttle('u'.$uid,4,3600)||!sg93_throttle('p'.$phone,4,3600)||!sg93_throttle('wait'.$phone,1,60))return sg93_error('کمی بعد برای ارسال دوباره اقدام کنید.');
        $pin=(string)wp_rand(100000,999999);
        if(!sg93_sms($phone,'کد تأیید گردونه '.get_bloginfo('name').' '.$pin))return sg93_error('ارسال کد تأیید نشد.');
        set_transient($key,[wp_hash_password($pin),time()+300,0],300);
        return ['sent'=>true];
    }
    if(!sg93_throttle('spin'.$ip,40,3600)||!sg93_throttle('user'.$uid,15,3600))return sg93_error('تعداد تلاش بیش از حد مجاز است.');
    $secret=trim(bazar_opt('wheel_secret'));
    $lower=function_exists('mb_strtolower')?'mb_strtolower':'strtolower';
    if($secret!==''&&$lower(trim((string)$req['secret']))!==$lower($secret))return sg93_error('کد مخفی درست نیست.');
    if(bazar_on('wheel_otp')){
        $v=get_transient($key);
        if(!$v||$v[1]<=time()||$v[2]>=5)return sg93_error('کد تأیید جدید بگیرید.');
        if(!wp_check_password(bazar_wheel_num($req['pin']),$v[0])){
            $v[2]++;set_transient($key,$v,max(1,$v[1]-time()));return sg93_error('کد تأیید اشتباه است.');
        }
    }elseif($phone!==sg93_phone(get_user_meta($uid,'billing_phone',true)))return sg93_error('شماره صورتحساب حساب خود را وارد کنید.');
    $attempt=(string)$req['attempt'];
    if(!preg_match('/^[a-z0-9-]{12,70}$/iD',$attempt))return sg93_error('صفحه را تازه کنید.');
    $token='sg93_once_'.md5($uid.'-'.$attempt);
    if(get_transient($token))return sg93_error('نتیجه قبلاً ثبت شده، حساب خود را بررسی کنید.');
    $t=sg93_table();
    $since=time()-30*DAY_IN_SECONDS;
    $n=$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE stamp>=%d AND (uid=%d OR phone=%s)",$since,$uid,$phone));
    if($n===null)throw new RuntimeException();
    $bonus=0;
    if($n&&bazar_on('wheel_bonus')){
        foreach(sg93_entries(['currency'=>get_woocommerce_currency(),'step'=>1,'start'=>$since,'end'=>time()],$uid) as $r)if($r['phone']===$phone)$bonus++;
    }
    if($n>=$bonus+1||get_transient('bzw_m_'.md5($phone)))return sg93_error('شانس فعلی تمام شده است. کدهای قبلی در حساب شما هستند.');
    $today=current_datetime()->setTime(0,0)->getTimestamp();
    $daily=$wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $t WHERE stamp>=%d AND coupon>0",$today));
    if($daily===null)throw new RuntimeException();
    if($daily+(int)get_transient('bzw_day_'.wp_date('Ymd'))>=max(1,(int)bazar_value('wheel_cap')))return sg93_error('ظرفیت امروز تکمیل شده است.');
    $ps=sg93_stock(bazar_wheel_prizes());
    if($req['layout']!==md5(wp_json_encode(bazar_wheel_prizes())))return sg93_error('جایزه‌ها تغییر کرده‌اند، صفحه را تازه کنید.');
    $sum=array_sum(array_column($ps,'weight'));
    if(!$sum||!array_filter($ps,function($p){return $p['weight']&&$p['type']!=='none';}))return sg93_error('جایزه‌ای باقی نمانده است.');
    $r=wp_rand(1,$sum);
    foreach($ps as $i=>$win){$r-=$win['weight'];if($r<=0)break;}
    $res=['index'=>$i,'step'=>360/count($ps),'label'=>$win['label'],'code'=>'','expires'=>0];
    $coupon=0;
    if($win['type']!=='none'){
        $product=$win['type']==='product';
        $exp=time()+max(1,(int)bazar_value('wheel_hours'))*3600;
        $c=new WC_Coupon();
        $c->set_code('BZ-'.wp_generate_password(14,false));
        $c->set_discount_type($product||$win['type']==='percent'?'percent':'fixed_cart');
        $c->set_amount($product?100:($win['type']==='free_ship'?0:$win['amount']));
        if($product){
            $c->set_product_ids([$win['amount']]);$c->set_limit_usage_to_x_items(1);
            $res['url']=get_permalink($win['amount']);
        }
        if($win['type']==='free_ship')$c->update_meta_data('_bazar_wheel_free_ship','1');
        $c->update_meta_data('_sg93_uid',$uid);
        $c->set_usage_limit(1);$c->set_individual_use(true);$c->set_date_expires($exp);
        $c->set_minimum_amount((int)bazar_wheel_num(bazar_opt('wheel_min_cart')));
        $c->set_description('گردونه · '.$win['label']);
        $coupon=$c->save();
        if(!$coupon)return sg93_error('صدور کوپن انجام نشد.');
        $res['code']=$c->get_code();$res['expires']=$exp;
    }
    $row=compact('uid','phone','coupon')+['stamp'=>time(),'pid'=>$win['pid'],'label'=>$win['label']];
    if(!$wpdb->insert($t,$row)){
        if($coupon)$c->delete(true);
        return sg93_error('ثبت نتیجه انجام نشد.');
    }
    set_transient($token,true,DAY_IN_SECONDS);
    delete_transient($key);
    return $res;
}
add_filter('woocommerce_coupon_is_valid',function($valid,$coupon){
    $owner=(int)$coupon->get_meta('_sg93_uid');
    return $valid&&(!$owner||$owner===get_current_user_id());
},10,2);
add_action('rest_api_init',function(){
    register_rest_route('bazar/v1','/wheel/spin',['methods'=>'POST','permission_callback'=>function(){return is_user_logged_in();},
        'callback'=>function($req){return sg93_lock(function()use($req){return sg93_play($req);},$req['op']==='otp'?'send':'wheel');}]);
});
add_action('woocommerce_account_dashboard',function(){
    global $wpdb;
    if(!get_option('sg93_db')||!get_current_user_id())return;
    $t=sg93_table();
    foreach($wpdb->get_results($wpdb->prepare("SELECT label,coupon FROM $t WHERE uid=%d AND coupon>0 ORDER BY id DESC LIMIT 30",get_current_user_id())) as $r){
        try{$c=new WC_Coupon((int)$r->coupon);}catch(Throwable $x){continue;}
        if(!$c->get_id()||$c->get_usage_count()||!$c->get_date_expires()||$c->get_date_expires()->getTimestamp()<time())continue;
        echo '<p>🎁 '.esc_html($r->label).' · <bdi>'.esc_html($c->get_code()).'</bdi> · تا '.esc_html(wp_date('Y/m/d H:i',$c->get_date_expires()->getTimestamp())).'</p>';
    }
});
function bazar_wheel_has_free_ship() {
  foreach (WC()->cart->get_applied_coupons() as $code) {
    $c = new WC_Coupon($code);
    if ($c->get_meta('_bazar_wheel_free_ship') === '1' && (!$c->get_meta('_sg93_uid')||(int)$c->get_meta('_sg93_uid')===get_current_user_id())) return true;
  }
  return false;
}

add_action('template_redirect', function () {
  if (empty($_GET['bz_coupon']) || !function_exists('WC') || !WC()->cart) return;
  $code = wc_format_coupon_code(sanitize_text_field(wp_unslash($_GET['bz_coupon'])));
  if (WC()->cart->is_empty()) wc_add_notice('سبد خالی است؛ کد ' . esc_html($code) . ' را هنگام خرید وارد کنید.', 'notice');
  elseif (!WC()->cart->has_discount($code)) WC()->cart->apply_coupon($code);
  wp_safe_redirect(wc_get_cart_url());
  exit;
});


add_action('wp_enqueue_scripts',function(){
    if(bazar_wheel_active()&&!is_checkout())wp_enqueue_script('sg93',get_template_directory_uri().'/assets/lucky93.js',[],BAZAR_V,true);
});
add_action('wp_footer',function(){
    global $wpdb;
    if(!bazar_wheel_active()||is_checkout())return;
    $ps=bazar_wheel_prizes();
    $layout=md5(wp_json_encode($ps));
    $step=360/count($ps);$stops=[];$labels='';
    foreach($ps as $i=>$p){
        $stops[]=($i%2?'#ffcd57':'#252045').' '.($i*$step).'deg '.(($i+1)*$step).'deg';
        $labels.='<span style="transform:rotate('.($i*$step).'deg);color:'.($i%2?'#282036':'#fff1c6').'">'.($i+1).'</span>';
    }
    $link=bazar_opt('wheel_social_url');
    ?>
    <button class="bz-wfab" style="<?=bazar_opt('float_pos')==='right'?'left':'right'?>:18px">🎁 شانس</button>
    <dialog class="bz-wm" dir="rtl" aria-label="گردونه شانس" data-cart="<?=esc_url(wc_get_cart_url())?>" data-spin="<?=esc_url(rest_url('bazar/v1/wheel/spin'))?>" data-nonce="<?=esc_attr(wp_create_nonce('wp_rest'))?>">
      <form method="dialog"><button class="bz-wx" aria-label="بستن">×</button></form>
      <h3><?=esc_html(bazar_opt('wheel_title'))?></h3>
      <div class="bz-wstage"><div class="bz-wrot" style="background:conic-gradient(from <?=(-$step/2)?>deg,<?=implode(',',$stops)?>)"><?=$labels?></div></div>
      <details><summary>جایزه‌ها و وزن شانس</summary>
      <ol><?php foreach($ps as $p)echo '<li>'.esc_html($p['label']).' · وزن '.$p['weight'].($p['cap']?' · ظرفیت '.$p['cap']:'').'</li>'; ?></ol>
      <small>سهم هر جایزه برابر وزن آن تقسیم بر مجموع وزن جایزه‌های موجود است. اندازه خانه‌ها نمایشی است. هر ۳۰ روز یک فرصت<?=bazar_on('wheel_bonus')?' و برای هر سفارش پرداخت‌شده معتبر با همان شماره در ۳۰ روز اخیر یک فرصت اضافه':''?>. حداقل سبد <?=wp_kses_post(wc_price((int)bazar_wheel_num(bazar_opt('wheel_min_cart'))))?>.</small></details>
      <?php if(!is_user_logged_in()): ?>
      <a class="btn" href="<?=esc_url(wc_get_page_permalink('myaccount'))?>">ورود برای شرکت</a>
      <?php elseif(bazar_on('wheel_otp')&&!sg93_provider()): ?>
      <p>تأیید پیامکی فعلاً در دسترس نیست.</p>
      <?php else: ?>
      <form class="bz-wform">
       <input type="hidden" name="layout" value="<?=esc_attr($layout)?>">
       <input required name="mobile" inputmode="tel" autocomplete="tel" aria-label="شماره موبایل" placeholder="<?=bazar_on('wheel_otp')?'شماره موبایل':'موبایل صورتحساب'?>">
       <?php if(bazar_on('wheel_otp')): ?><button type="button" class="sg93-pin">ارسال کد تأیید</button><input required name="pin" inputmode="numeric" autocomplete="one-time-code" placeholder="کد شش رقمی" aria-label="کد پیامکی"><?php endif;?>
       <?php if(trim(bazar_opt('wheel_secret'))!==''): ?><input required name="secret" placeholder="کد مخفی پیج"><?php endif;?>
       <label><input type="checkbox" name="music" checked> صدای گردونه</label>
       <button class="btn">بچرخان</button>
      </form><div class="bz-wmsg" role="status"></div>
      <?php endif;
      if($link)echo '<a href="'.esc_url($link).'" target="_blank" rel="noopener">صفحه ما</a>';
      if(get_option('sg93_db')){
        $t=sg93_table();
        $last=$wpdb->get_results("SELECT phone,label FROM $t WHERE coupon>0 ORDER BY id DESC LIMIT 5");
        if($last){
            echo '<details><summary>آخرین برندگان</summary>';
            foreach($last as $r)echo '<p><bdi dir="ltr">'.esc_html(sg93_mask($r->phone)).'</bdi> · '.esc_html($r->label).'</p>';
            echo '</details>';
        }
      } ?>
    </dialog>
    <?php
},10);
