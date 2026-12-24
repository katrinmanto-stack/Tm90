<?php
defined('ABSPATH') || exit;
function sg8_on($key){return bazar_on('sg8_'.$key);}
function sg8_val($key){return bazar_opt('sg8_'.$key);}
function sg8_ok($p){
    return $p && $p->get_status()==='publish' && !$p->get_parent_id() && !get_post_field('post_password',$p->get_id()) && $p->is_visible();
}
add_filter('body_class',function($c){
    foreach(['season','header','footer','card'] as $k)$c[]='sg8-'.$k.'-'.absint(sg8_val($k));
    if(sg8_on('motion'))$c[]='sg8-move';
    return $c;
});
add_action('wp_enqueue_scripts',function(){
    if(!function_exists('wc_get_product'))return;
    $uri=get_template_directory_uri().'/assets/v8.';
    wp_enqueue_style('sg8',$uri.'css',['bazar'],BAZAR_V);
    wp_enqueue_script('sg8',$uri.'js',[],BAZAR_V,true);
    wp_localize_script('sg8','sg8cfg',[
        'advisor'=>rest_url('bazar/v1/advisor'),'nonce'=>is_user_logged_in()&&sg8_on('advisor')?wp_create_nonce('wp_rest'):'',
        'voice'=>sg8_on('voice'),'suggest'=>sg8_on('search'),'popular'=>sg8_val('popular'),
        'recent'=>sg8_on('recent'),'id'=>is_product()?get_queried_object_id():0,
        'url'=>rest_url('bazar/v1/collection'),'media'=>sg8_on('media'),
        'shop'=>get_current_blog_id().'|'.home_url('/'),'currency'=>get_woocommerce_currency()
    ]);
},30);
function sg8_terms(){
    $tags=array_filter(array_map('trim',explode("\n",sg8_val('tags'))));
    if(!$tags)return [];
    $terms=get_terms(['taxonomy'=>'product_tag','name'=>array_slice($tags,0,15),'hide_empty'=>true]);
    return is_wp_error($terms)?[]:$terms;
}
add_action('sg8_top',function(){
    if(!function_exists('wc_get_products'))return;
    if(sg8_on('stories')){
        $ids=array_slice(array_filter(wp_parse_id_list(str_replace('،',',',bazar_en_digits(sg8_val('ids'))))),0,12);
        $ps=wc_get_products(['limit'=>12,'status'=>'publish','stock_status'=>'instock']+($ids?['include'=>$ids,'orderby'=>'include']:[]));
        $out='';
        foreach($ps as $p){
            if(!sg8_ok($p))continue;
            $out.='<a href="'.esc_url($p->get_permalink()).'" data-story="'.esc_attr(wp_get_attachment_image_url($p->get_image_id(),'large')?:wc_placeholder_img_src()).'" data-video="'.esc_url(sg8_video($p)).'" data-price="'.esc_attr(wp_strip_all_tags($p->get_price_html())).'">'.$p->get_image('thumbnail',['sizes'=>'74px','decoding'=>'async','fetchpriority'=>'low']).'<b>'.esc_html($p->get_name()).'</b></a>';
        }
        if($out)echo '<section class="wrap sg8-stories" aria-label="استوری محصولات">'.$out.'</section>';
    }
    if(!sg8_on('needs')&&!sg8_on('guide'))return;
    $tags=sg8_terms();
    echo '<div class="wrap sg8-top">';
    if(sg8_on('needs')){
        foreach($tags as $tag){
            $url=get_term_link($tag);
            if(!is_wp_error($url))echo '<a href="'.esc_url($url).'">'.esc_html($tag->name).'</a>';
        }
        echo '<a href="'.esc_url(add_query_arg('orderby','date',bazar_shop_url())).'">تازه‌رسیده‌ها</a>';
    }
    if(sg8_on('guide')){
        echo '<details><summary>راهنمای انتخاب هدیه و خرید</summary><form id="sg8-guide"><select name="tag" aria-label="کاربرد"><option value="">همه کاربردها</option>';
        foreach($tags as $t)echo '<option value="'.esc_attr($t->slug).'">'.esc_html($t->name).'</option>';
        echo '</select><input name="budget" inputmode="numeric" placeholder="حداکثر بودجه به '.esc_attr(get_woocommerce_currency_symbol()).'" required>';
        if(is_user_logged_in()&&sg8_on('advisor')&&function_exists('Sungold\\services')&&\Sungold\services()['ai'])echo '<label>اختیاری، کاربرد کالا را بنویسید. با ثبت متن، درخواست و گزینه‌های پیشنهادی برای OpenAI ارسال می‌شوند. اطلاعات شخصی ننویسید.<input name="question" maxlength="240" placeholder="مثلاً هدیه برای سفر"></label>';
        echo '<button class="btn">نمایش پیشنهادها</button></form><div aria-live="polite"></div></details>';
    }
    echo '</div>';
});
add_action('sg8_bottom',function(){
    if(sg8_on('recent'))echo '<section hidden class="wrap sg8-recent"><h2>اخیراً دیدید</h2><button type="button">پاک کردن</button><div></div></section>';
});
add_action('rest_api_init',function(){
    register_rest_route('bazar/v1','/collection',['methods'=>'GET','permission_callback'=>'__return_true','callback'=>'sg8_collection']);
});
function sg8_collection($req){
    if(!function_exists('wc_get_products'))return [];
    $args=['limit'=>12,'status'=>'publish','stock_status'=>'instock'];
    $budget=0;
    if($req->get_param('ids') && sg8_on('recent')){
        $ids=array_slice(wp_parse_id_list((string)$req->get_param('ids')),0,10);
        if(!$ids)return [];
        $args['include']=$ids;
    }elseif(sg8_on('guide')){
        $budget=(float)$req->get_param('budget');
        if($budget<=0)return [];
        $slug=sanitize_title((string)$req->get_param('tag'));
        if($slug)$args['tag']=[$slug];
        $tax=[['taxonomy'=>'product_type','field'=>'slug','terms'=>['simple']],
          ['taxonomy'=>'product_visibility','field'=>'slug','terms'=>['exclude-from-catalog'],'operator'=>'NOT IN']];
        if($slug)$tax[]=['taxonomy'=>'product_tag','field'=>'slug','terms'=>[$slug]];
        $meta=[['key'=>'_stock_status','value'=>'instock']];
        if(!wc_tax_enabled())$meta[]=['key'=>'_price','value'=>$budget,'compare'=>'<=','type'=>'DECIMAL(24,6)'];
        $query=['post_type'=>'product','post_status'=>'publish','has_password'=>false,'posts_per_page'=>32,
          'tax_query'=>$tax,'meta_query'=>$meta,'meta_key'=>'_price','orderby'=>['meta_value_num'=>'DESC','ID'=>'ASC']];
    }else return [];
    $rows=[];
    $page=0;
    do{
      if(isset($ids))$products=wc_get_products($args);
      else{
        $q=new WP_Query($query+['paged'=>++$page]);
        $products=array_map('wc_get_product',$q->posts);
      }
      foreach($products as $p){
        if(!sg8_ok($p)||!$p->is_purchasable())continue;
        if($budget && (!$p->is_type('simple')||wc_get_price_to_display($p)>$budget))continue;
        $rows[]=['amount'=>wc_get_price_to_display($p),'id'=>$p->get_id(),'title'=>$p->get_name(),'url'=>$p->get_permalink(),'image'=>wp_get_attachment_image_url($p->get_image_id(),'woocommerce_thumbnail')?:wc_placeholder_img_src(),'price'=>html_entity_decode(wp_strip_all_tags($p->get_price_html()),ENT_QUOTES,'UTF-8')];
      }
    }while(!isset($ids)&&$page<$q->max_num_pages&&count($rows)<10);
    if(isset($ids))usort($rows,function($a,$b)use($ids){return array_search($a['id'],$ids)<=>array_search($b['id'],$ids);});
    else usort($rows,function($a,$b){return $b['amount']<=>$a['amount'];});
    return array_slice($rows,0,10);
}
add_filter('sg8_matches',function($ids,$term){
    if(!sg8_on('search'))return $ids;
    $sku=wc_get_product_id_by_sku(bazar_en_digits($term));
    if($sku){
        $p=wc_get_product($sku);
        if($p&&$p->get_parent_id())$p=wc_get_product($p->get_parent_id());
        if(sg8_ok($p)&&in_array($p->get_catalog_visibility(),['visible','search'],true))array_unshift($ids,$p->get_id());
    }
    if(!$ids && mb_strlen($term)>=3 && mb_strlen($term)<=50){
        $word=strtr($term,['ي'=>'ی','ك'=>'ک','‌'=>' ']);
        foreach(array_diff(array_unique([$word,mb_substr($word,0,-1)]),[$term]) as $q){
            $ids=get_posts(['post_type'=>'product','post_status'=>'publish','has_password'=>false,'s'=>$q,'fields'=>'ids','posts_per_page'=>6,'tax_query'=>[['taxonomy'=>'product_visibility','field'=>'name','terms'=>'exclude-from-search','operator'=>'NOT IN']]]);
            if($ids)break;
        }
    }
    return array_slice(array_unique($ids),0,6);
},10,2);
function sg8_video($p){
    if(!sg8_on('media'))return '';
    $url=$p->get_meta('_sg8_video');
    return is_string($url)&&preg_match('~^https://.+\.mp4(?:\?.*)?$~i',$url)?$url:'';
}
add_action('woocommerce_product_options_general_product_data',function(){
    woocommerce_wp_text_input(['id'=>'_sg8_video','label'=>'نشانی HTTPS ویدئوی MP4','type'=>'url']);
    woocommerce_wp_textarea_input(['id'=>'_sg8_qa','label'=>'پرسش و پاسخ','description'=>'هر خط یک پرسش و پاسخ با جداکننده |']);
});
add_action('woocommerce_admin_process_product_object',function($p){
    if(isset($_POST['_sg8_video']))$p->update_meta_data('_sg8_video',esc_url_raw(wp_unslash($_POST['_sg8_video']),['https']));
    if(isset($_POST['_sg8_qa']))$p->update_meta_data('_sg8_qa',sanitize_textarea_field(wp_unslash($_POST['_sg8_qa'])));
});
add_action('woocommerce_after_product_object_save',function($p){
    if(!function_exists('get_woocommerce_currency')||!$p->is_type('simple')||$p->get_status()!=='publish'||$p->get_price()==='')return;
    $key='_sg8_history_'.get_woocommerce_currency();
    $h=get_post_meta($p->get_id(),$key,true)?:[];
    if(!is_array($h))$h=[];
    $v=(float)$p->get_price();
    if($h && (float)end($h)[1]===$v)return;
    $first=!$h;
    $h[]=[time(),$v];
    update_post_meta($p->get_id(),$key,array_slice($h,-30));
    if(sg8_on('alerts')&&(($first&&get_users(['meta_key'=>'sg8_watch_'.$p->get_id(),'fields'=>'ID','number'=>1]))||(!$first&&$v<$h[count($h)-2][1]))&&!wp_next_scheduled('sg8_drop',[$p->get_id()]))wp_schedule_single_event(time()+60,'sg8_drop',[$p->get_id()]);
});
add_action('woocommerce_single_product_summary',function(){
    global $product;
    if(!sg8_on('media'))return;
    $p=$product;
    if($url=sg8_video($p))echo '<details class="sg8-box"><summary>ویدئوی محصول</summary><video controls playsinline preload="none" src="'.esc_url($url).'"></video></details>';
    echo '<div class="sg8-spec">';
    foreach(array_slice(array_filter($p->get_attributes(),function($a){return $a->get_visible();}),0,3) as $a){
        echo '<span>✓ '.esc_html(wc_attribute_label($a->get_name()).' · '.$p->get_attribute($a->get_name())).'</span>';
    }
    echo '</div>';
    $days=absint(sg8_val('days'));
    if($days && $p->needs_shipping() && $p->is_in_stock())echo '<p>زمان تقریبی تحویل از '.esc_html(number_format_i18n($days)).' روز پس از خرید</p>';
    $h=get_post_meta($p->get_id(),'_sg8_history_'.get_woocommerce_currency(),true);
    if(is_array($h)&&count($h)>1&&$p->is_type('simple')){
        $max=max(1,max(array_column($h,1)));
        echo '<details class="sg8-box"><summary>روند قیمت پایه کالا</summary>';
        foreach(array_reverse($h) as $r)echo '<div>'.esc_html(wp_date('Y/m/d H:i',$r[0])).' · '.wp_kses_post(wc_price($r[1])).'<meter min="0" max="'.esc_attr($max).'" value="'.esc_attr($r[1]).'"></meter></div>';
        echo '</details>';
    }
},23);
add_action('woocommerce_after_single_product_summary',function(){
    global $product;
    if(!sg8_on('qa'))return;
    foreach(explode("\n",(string)$product->get_meta('_sg8_qa')) as $row){
        $pair=explode('|',$row,2);
        if(count($pair)===2)echo '<details class="sg8-box"><summary>'.esc_html($pair[0]).'</summary><p>'.esc_html($pair[1]).'</p></details>';
    }
},8);
add_action('woocommerce_after_add_to_cart_button',function(){
    global $product;
    if(sg8_on('fast')&&$product->is_type(['simple','variable']))echo '<button type="submit" class="btn sg8-fast" name="sg8_buy" value="'.absint($product->get_id()).'">خرید سریع</button>';
});
add_filter('woocommerce_add_to_cart_redirect',function($url,$p){
    return sg8_on('fast')&&is_object($p)&&isset($_POST['sg8_buy'])&&absint($_POST['sg8_buy'])===$p->get_id()?wc_get_checkout_url():$url;
},20,2);
add_action('wp_loaded',function(){
    if(!isset($_POST['sg8_buy'])||!sg8_on('fast')||!function_exists('wc_get_product'))return;
    $p=wc_get_product(absint($_POST['sg8_buy']));
    if($p&&$p->is_type('simple')&&sg8_ok($p)&&!isset($_REQUEST['add-to-cart']))$_REQUEST['add-to-cart']=$p->get_id();
},15);
function sg81_tier_unit($p,$qty){
    if(!sg8_on('tier')||bazar_is_preview()||!$p->is_type('simple')||$p->get_regular_price()===''||$p->get_sale_price()!=='')return null;
    $amount=(float)$p->get_regular_price();
    $new=wc_format_decimal($amount*(100-(int)sg8_val('rate'))/100,wc_get_price_decimals());
    $current=(float)$p->get_price();
    if($current!==$amount&&$current!==(float)$new)return null;
    return $qty>=(int)sg8_val('qty')?$new:$amount;
}
add_action('woocommerce_before_calculate_totals',function($cart){
    if(bazar_is_preview()||!sg8_on('tier')||(is_admin()&&!wp_doing_ajax()))return;
    foreach($cart->get_cart() as $item){
        $p=$item['data'];
        $unit=sg81_tier_unit($p,$item['quantity']);
        if($unit!==null)$p->set_price($unit);
    }
},35);
add_action('woocommerce_single_product_summary',function(){
    global $product;
    if(sg8_on('tier')&&$product->is_type('simple')&&$product->get_sale_price()==='')echo '<p class="sg8-box">'.esc_html(sg8_val('rate').'٪ تخفیف برای خرید حداقل '.sg8_val('qty').' عدد از این کالا').'</p>';
},24);
function sg8_form($type,$id,$label,$fields=''){
    echo '<form method="post" class="sg8-form"><input type="hidden" name="sg8_type" value="'.esc_attr($type).'"><input type="hidden" name="sg8_id" value="'.absint($id).'">';
    wp_nonce_field('sg8_'.$type.'_'.$id,'sg8_nonce');
    echo $fields.'<button class="btn" type="submit">'.esc_html($label).'</button></form>';
}
add_action('woocommerce_single_product_summary',function(){
    global $product;
    if(sg8_on('alerts')&&is_user_logged_in()&&$product->is_type('simple')){
        $id=$product->get_id();
        $sub=get_user_meta(get_current_user_id(),'sg8_watch_'.$id,true);
        sg8_form($sub?'stop':'watch',$id,$sub?'لغو خبر کاهش قیمت':'یک بار کاهش قیمت را با ایمیل خبر بده');
    }
},42);
add_action('template_redirect',function(){
    if(!is_user_logged_in()||!function_exists('wc_get_order')||empty($_POST['sg8_type']))return;
    $type=sanitize_key($_POST['sg8_type']);
    $id=absint($_POST['sg8_id']??0);
    $uid=get_current_user_id();
    if(!$id||!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['sg8_nonce']??'')),'sg8_'.$type.'_'.$id))return;
    if($type==='return'&&sg8_on('return')){
        $o=wc_get_order($id);
        $reason=sanitize_textarea_field(wp_unslash($_POST['reason']??''));
        if(!$o||!$o->has_status('completed')||(int)$o->get_customer_id()!==$uid||$o->get_meta('_sg8_return')||!$reason)return;
        $o->update_meta_data('_sg8_return',time());$o->save();
        do_action('sg91_return',$o);
        $o->add_order_note('درخواست مرجوعی مشتری — '.mb_substr($reason,0,500));
        wc_add_notice('درخواست شما برای بررسی ثبت شد.','success');
        wp_safe_redirect($o->get_view_order_url());exit;
    }
    if(!in_array($type,['stop','watch'],true))return;
    $key='sg8_watch_'.$id;
    if($type==='stop')delete_user_meta($uid,$key);
    else{
        $p=wc_get_product($id);
        if(!sg8_on('alerts')||!sg8_ok($p)||!$p->is_type('simple')||!$p->get_price())return;
        update_user_meta($uid,$key,[$p->get_price(),get_woocommerce_currency()]);
    }
    wc_add_notice('تنظیم خبر قیمت ذخیره شد.','success');
    wp_safe_redirect($type==='stop'?wc_get_page_permalink('myaccount'):get_permalink($id));exit;
});
add_action('sg8_drop',function($id,$offset=0){
    if(!function_exists('wc_get_product')||!sg8_on('alerts'))return;
    $key='sg8_watch_'.$id;
    $p=wc_get_product($id);
    if(!sg8_ok($p)||!$p->is_type('simple')||$p->get_price()==='')return;
    $users=get_users(['meta_key'=>$key,'number'=>50,'offset'=>$offset,'orderby'=>'ID','order'=>'ASC']);
    $removed=0;
    foreach($users as $u){
        $old=get_user_meta($u->ID,$key,true);
        if(!$old||$old[1]!==get_woocommerce_currency()||(float)$p->get_price()>=(float)$old[0])continue;
        if(!delete_user_meta($u->ID,$key,$old))continue;
        if(!wp_mail($u->user_email,'قیمت کالای موردنظر شما کاهش یافت',$p->get_name()."\n".$p->get_permalink())){
            add_user_meta($u->ID,$key,$old,true);
        }else $removed++;
    }
    if(count($users)===50)wp_schedule_single_event(time()+60,'sg8_drop',[$id,$offset+50-$removed,time()]);
},10,2);
add_action('woocommerce_account_dashboard',function(){
    foreach(get_user_meta(get_current_user_id()) as $key=>$v){
        if(!preg_match('/^sg8_watch_(\d+)$/',$key,$m))continue;
        $p=wc_get_product($m[1]);
        sg8_form('stop',$m[1],'لغو اعلان · '.(sg8_ok($p)?$p->get_name():'محصول حذف‌شده'));
    }
});
add_action('woocommerce_order_details_after_order_table',function($o){
    if(!is_user_logged_in()||!is_account_page()||(int)$o->get_customer_id()!==get_current_user_id())return;
    if(sg8_on('account')){
        $states=['pending','processing','completed'];
        $step=array_search($o->get_status(),$states,true);
        if($step!==false){
            echo '<div class="sg8-steps">';
            foreach(['در انتظار پرداخت','در حال انجام','تکمیل‌شده'] as $i=>$text)echo '<span class="'.($i<=$step?'done':'').'">'.esc_html($text).'</span>';
            echo '</div>';
        }else echo '<p>'.esc_html(wc_get_order_status_name($o->get_status())).'</p>';
        echo '<button type="button" class="btn" id="sg8-print">چاپ رسید یا ذخیره PDF</button>';
    }
    if(sg8_on('return')&&$o->has_status('completed')){
        if($o->get_meta('_sg8_return'))echo '<p>درخواست مرجوعی ثبت شده است.</p>';
        else sg8_form('return',$o->get_id(),'ثبت درخواست مرجوعی','<textarea name="reason" placeholder="نام کالا و دلیل مرجوعی" maxlength="500" required></textarea>');
    }
});

// Member preferences and opt-in reminders.
function sg8_coupon_ok($key,$uid){
    if(!$uid)return false;
    if($key==='first')return !wc_get_orders(['customer_id'=>$uid,'status'=>wc_get_is_paid_statuses(),'limit'=>1,'return'=>'ids']);
    return get_user_meta($uid,'sg8_bday',true)===wp_date('m-d');
}
add_filter('woocommerce_coupon_is_valid',function($valid,$coupon){
    if(!$valid)return false;
    foreach(['first','birthday'] as $k){
        $code=sg8_val($k);
        if($code!==''&&wc_format_coupon_code($code)===$coupon->get_code()){
            if((int)$coupon->get_usage_limit_per_user()!==1||!sg8_coupon_ok($k,get_current_user_id()))return false;
        }
    }
    return true;
},20,2);
add_action('woocommerce_account_dashboard',function(){
    $uid=get_current_user_id();
    $bday=get_user_meta($uid,'sg8_bday',true);
    if(sg8_val('birthday')&&!$bday)sg8_form('birth',$uid,'ثبت روز تولد','<label>ماه و روز میلادی، یک بار قابل ثبت <input name="birthday" placeholder="03-21" pattern="[0-9]{2}-[0-9]{2}" required></label>');
    foreach(['first'=>'هدیه اولین خرید','birthday'=>'هدیه تولد'] as $k=>$label){
        if(!sg8_val($k)||!sg8_coupon_ok($k,$uid))continue;
        $id=wc_get_coupon_id_by_code(sg8_val($k));
        if(!$id||get_post_status($id)!=='publish')continue;
        $coupon=new WC_Coupon($id);
        if((int)$coupon->get_usage_limit_per_user()===1)echo '<p class="sg8-box">'.esc_html($label.' · '.sg8_val($k)).'</p>';
    }
    if(sg8_on('addresses')){
        echo '<h3>دفتر نشانی</h3>';
        $book=get_user_meta($uid,'sg8_book',true)?:[];
        foreach($book as $id=>$a)sg8_form('forget',$id,'حذف نشانی',esc_html($a['city'].'، '.$a['address_1']));
        if(count($book)<5)sg8_form('address',$uid,'ذخیره نشانی فعلی صورتحساب');
    }
    if(get_user_meta($uid,'sg8_reminder',true))sg8_form('cancel',$uid,'لغو یادآوری سبد');
});
function sg8_cart_prompt(){
    if(!sg8_on('remind')||!is_user_logged_in()||!WC()->cart||WC()->cart->is_empty())return;
    $uid=get_current_user_id();
    if(get_user_meta($uid,'sg8_reminder',true))sg8_form('cancel',$uid,'لغو یادآوری سبد');
    else sg8_form('remind',$uid,'اگر خرید نکردم ۳ ساعت دیگر یک ایمیل یادآوری بفرست');
}
add_action('woocommerce_after_cart','sg8_cart_prompt');
function sg8_cancel_reminder($uid){
    if(!$uid)return;
    delete_user_meta($uid,'sg8_reminder');
    wp_clear_scheduled_hook('sg8_notify',[(int)$uid]);
}
add_action('woocommerce_cart_emptied',function(){sg8_cancel_reminder(get_current_user_id());});
add_action('woocommerce_order_status_processing',function($id){$o=wc_get_order($id);if($o)sg8_cancel_reminder($o->get_customer_id());});
add_action('sg8_notify',function($uid){
    $record=get_user_meta($uid,'sg8_reminder',true);
    if(!$record||!delete_user_meta($uid,'sg8_reminder',$record)||!sg8_on('remind')||!function_exists('wc_get_orders'))return;
    if(wc_get_orders(['customer_id'=>$uid,'date_created'=>'>='.$record['time'],'limit'=>1,'return'=>'ids']))return;
    do_action('sg91_cart',$record);
    $user=get_userdata($uid);
    if($user)wp_mail($user->user_email,'یادآوری سبد خرید','طبق درخواست شما، سبد خریدتان را بررسی کنید.'."\n".wc_get_cart_url());
});
add_action('template_redirect',function(){
    $uid=get_current_user_id();$type=sanitize_key($_POST['sg8_type']??'');
    if(!$uid||!function_exists('WC')||!in_array($type,['birth','address','forget','remind','cancel'],true))return;
    $id=absint($_POST['sg8_id']??0);
    if(!$id||!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['sg8_nonce']??'')),'sg8_'.$type.'_'.$id))return;
    if($type==='birth'&&sg8_val('birthday')){
        $value=sanitize_text_field($_POST['birthday']??'');
        if(!preg_match('/^(\d\d)-(\d\d)$/D',$value,$m)||!checkdate($m[1],$m[2],2000))wc_add_notice('ماه و روز را بررسی کنید.','error');
        else add_user_meta($uid,'sg8_bday',$value,true);
    }
    if(sg8_on('addresses')&&in_array($type,['forget','address'],true)){
        $book=get_user_meta($uid,'sg8_book',true)?:[];
        if($type==='forget')unset($book[$id]);
        elseif(count($book)<5){
            $a=[]; foreach(['country','city','state','address_1','address_2','postcode'] as $k)$a[$k]=WC()->customer->{'get_billing_'.$k}();
            if(empty($a['address_1'])||empty($a['city']))wc_add_notice('ابتدا نشانی صورتحساب را تکمیل کنید.','error');
            elseif(!in_array($a,$book,true))$book[time()]=$a;
        }
        update_user_meta($uid,'sg8_book',$book);
    }
    if($type==='cancel')sg8_cancel_reminder($uid);
    if($type==='remind'&&sg8_on('remind')&&WC()->cart&&!WC()->cart->is_empty()){
        sg8_cancel_reminder($uid);
        if(wp_schedule_single_event(time()+3*HOUR_IN_SECONDS,'sg8_notify',[$uid])){
            update_user_meta($uid,'sg8_reminder',['time'=>time(),'count'=>WC()->cart->get_cart_contents_count(),'sum'=>WC()->cart->get_cart_contents_total(),'currency'=>get_woocommerce_currency()]);
            wc_add_notice('یادآوری یک‌باره ثبت شد. از حساب خود می‌توانید لغوش کنید.','success');
        }
    }
    wp_safe_redirect($type==='remind'?wc_get_cart_url():wc_get_page_permalink('myaccount'));exit;
},8);
add_action('woocommerce_before_checkout_billing_form',function(){
    if(!is_user_logged_in()||!sg8_on('addresses'))return;
    $book=get_user_meta(get_current_user_id(),'sg8_book',true);
    if(!$book)return;
    echo '<label>نشانی‌های ذخیره‌شده <select id="sg8-address"><option value="">انتخاب نشانی</option>';
    foreach($book as $a)echo '<option value="'.esc_attr(wp_json_encode($a)).'">'.esc_html($a['city'].'، '.$a['address_1']).'</option>';
    echo '</select></label>';
});
add_action('woocommerce_after_single_product_summary',function(){
    global $product;
    if(!sg8_on('packs')||!$product->is_type('simple'))return;
    $ids=array_slice($product->get_cross_sell_ids(),0,4);
    if(!$ids)return;
    echo '<section class="sg8-box"><h2>با این محصول بخرید</h2>';
    echo do_shortcode('[products ids="'.implode(',',array_map('absint',$ids)).'" columns="4"]');
    echo '</section>';
},12);

// Attribute links use WooCommerce archive filters.
add_action('woocommerce_before_shop_loop',function(){
    if(!is_product_category()||!sg8_on('filters'))return;
    global $wp_query;
    if(!$wp_query||empty($wp_query->posts))return;
    $ids=wp_list_pluck($wp_query->posts,'ID');
    $attrs=array_slice(wc_get_attribute_taxonomies(),0,8);
    $links='';
    foreach($attrs as $a){
        $taxonomy=wc_attribute_taxonomy_name($a->attribute_name);
        $terms=wp_get_object_terms($ids,$taxonomy,['number'=>8]);
        if(!$terms||is_wp_error($terms))continue;
        $key='filter_'.$a->attribute_name;
        $base=remove_query_arg($key,get_pagenum_link(1,false));
        $links.='<details><summary>'.esc_html($a->attribute_label).'</summary><div class="sg8-top"><a href="'.esc_url($base).'">همه</a>';
        foreach($terms as $term)$links.='<a href="'.esc_url(add_query_arg($key,$term->slug,$base)).'">'.esc_html($term->name).'</a>';
        $links.='</div></details>';
    }
    if($links)echo '<div class="sg8-box">'.$links.'</div>';
},7);
function sg8_can_photo($id){
    return sg8_on('photo')&&is_user_logged_in()&&get_post_type($id)==='product'&&wc_customer_bought_product('',get_current_user_id(),$id);
}
add_filter('woocommerce_product_review_comment_form_args',function($args){
    $id=get_the_ID();
    if(sg8_can_photo($id)&&isset($args['comment_field'])){
        $args['comment_field'].='<label>عکس اختیاری محصول، حداکثر ۲ مگابایت. تصویر برای انتشار عمومی است. <input id="sg8-photo" type="file" name="sg8_photo" accept="image/jpeg,image/png,image/webp"></label>'.wp_nonce_field('sg8_photo_'.$id,'sg8_photo_nonce',false,false);
    }
    return $args;
});
add_filter('pre_comment_approved',function($approved,$data){
    if(!empty($_FILES['sg8_photo']['name'])&&$approved==1&&sg8_can_photo($data['comment_post_ID']))return 0;
    return $approved;
},20,2);
function sg81_store_review_photo($cid,$file){
    if(!empty($file['error'])||!is_string($file['tmp_name'])||!is_uploaded_file($file['tmp_name'])||$file['size']>2*MB_IN_BYTES)return false;
    $size=function_exists('wp_getimagesize')?wp_getimagesize($file['tmp_name']):@getimagesize($file['tmp_name']);
    if(!$size||$size[0]*$size[1]>12000000||!in_array($size['mime'],['image/jpeg','image/webp','image/png'],true))return false;
    $editor=wp_get_image_editor($file['tmp_name'],['mime_type'=>$size['mime']]);
    if(is_wp_error($editor))return false;
    if(max($size[0],$size[1])>1200&&is_wp_error($editor->resize(1200,1200,false)))return false;
    $dir=wp_upload_dir();
    if($dir['error'])return false;
    $output=$editor->save($dir['path'].'/review-'.wp_generate_uuid4().'.jpg','image/jpeg');
    if(is_wp_error($output))return false;
    $aid=wp_insert_attachment(['post_title'=>'عکس نظر '.absint($cid),'post_mime_type'=>$output['mime-type'],'post_status'=>'inherit'],$output['path'],0,true);
    if(!$aid||is_wp_error($aid)){wp_delete_file($output['path']);return false;}
    if(!update_post_meta($aid,'_sg8_review',$cid)||!update_comment_meta($cid,'_sg8_attachment',$aid)){
        wp_delete_attachment($aid,true);return false;
    }
    return true;
}
add_action('comment_post',function($cid,$approved,$data){
    $id=(int)$data['comment_post_ID'];
    if(empty($_FILES['sg8_photo']['name'])||!sg8_can_photo($id))return;
    $ok=($approved===0||$approved==='0')&&wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['sg8_photo_nonce']??'')),'sg8_photo_'.$id)
        &&sg81_store_review_photo($cid,$_FILES['sg8_photo']);
    set_transient('sg81_photo_'.get_current_user_id().'_'.$id,[$cid,(bool)$ok],600);
    if(!$ok)add_comment_meta($cid,'_sg81_photo_failed',1,true);
},15,3);
add_action('woocommerce_before_single_product',function(){
    if(!is_user_logged_in())return;
    $key='sg81_photo_'.get_current_user_id().'_'.get_queried_object_id();
    $state=get_transient($key);
    if(!$state)return;
    delete_transient($key);
    wc_print_notice($state[1]?'عکس نظر برای بررسی ثبت شد.':'متن نظر ثبت شد اما تصویر ذخیره نشد. برای پیگیری شماره نظر '.absint($state[0]).' را به پشتیبانی بدهید.',$state[1]?'success':'error');
},12);
add_filter('comment_text',function($text,$comment){
    if(!$comment||!sg8_on('photo'))return $text;
    if($comment->comment_approved!=='1'&&!current_user_can('moderate_comments'))return $text;
    if(current_user_can('moderate_comments')&&get_comment_meta($comment->comment_ID,'_sg81_photo_failed',true))$text.='<p>بارگذاری عکس ناموفق بود.</p>';
    $id=absint(get_comment_meta($comment->comment_ID,'_sg8_attachment',true));
    if($id&&(int)get_post_meta($id,'_sg8_review',true)===(int)$comment->comment_ID)$text.='<div class="sg8-review">'.wp_get_attachment_image($id,'full',false,['loading'=>'lazy','style'=>'max-width:180px;height:auto']).'</div>';
    return $text;
},20,2);
add_action('delete_comment',function($cid){
    $id=absint(get_comment_meta($cid,'_sg8_attachment',true));
    if($id&&(int)get_post_meta($id,'_sg8_review',true)===(int)$cid)wp_delete_attachment($id,true);
});

function sg81_tab(){
    $tab=$_GET['tab']??'';
    if(!in_array($tab,['best','sale'],true)||!function_exists('WC'))wp_send_json_error([],400);
    $n=max(4,min(16,(int)bazar_or('featured_count','8')));
    $name=$tab==='best'?'best_selling_products':'sale_products';
    $html=do_shortcode('['.$name.' limit="'.$n.'" columns="4"]');
    if(!trim($html))$html='<p>'.esc_html($tab==='sale'?bazar_or('sale_empty','فعلاً محصول تخفیف‌داری نداریم.'):'محصولی یافت نشد.').'</p>';
    wp_send_json_success(['html'=>$html]);
}
add_action('wp_ajax_sg81_tab','sg81_tab');
add_action('wp_ajax_nopriv_sg81_tab','sg81_tab');
