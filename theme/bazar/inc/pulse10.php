<?php
defined('ABSPATH') || exit;
function bazar_p10_error($msg,$status=400){
 return new WP_Error('pulse10',$msg,array('status'=>$status));
}
function bazar_p10_terms($p){
 $cost=(string)$p->get_meta('_sg_unit');
 $goal=(string)$p->get_meta('_sg_goal10');
 $rate=(string)$p->get_meta('_sg_rate10');
 return array('cost'=>$cost,'wanted'=>$goal,'rate'=>$rate,'revision10'=>(int)$p->get_meta('_sg_revision'),'auto'=>$rate!=='');
}
function bazar_p10_apply($p,$in){
 if(!isset($in['terms10']))return true;
 $t=$in['terms10'];
 if(!is_array($t)||!$p->is_type(array('simple','external')))return bazar_p10_error('نوع محصول مجاز نیست.');
 $old=bazar_p10_terms($p);
 if((int)($t['revision10']??0)!==$old['revision10'])return bazar_p10_error('بهای انبار تغییر کرده است. کالا را دوباره باز کنید.',409);
 foreach(array('cost','wanted','rate') as $k){
  if(!isset($t[$k])||!is_scalar($t[$k])||($t[$k]!==''&&!preg_match('/^\d{1,11}(?:\.\d{1,2})?$/D',(string)$t[$k])))return bazar_p10_error('مبلغ نامعتبر است.');
 }
 $dp=min(2,wc_get_price_decimals());
 $base=(float)$p->get_regular_price('edit');$sale=$p->get_sale_price('edit');
 $final=$sale===''?$base:(float)$sale;
 if((float)$t['rate']>=100)return bazar_p10_error('درصد تخفیف نامعتبر است.');
 if($t['rate']!==''&&abs(round($base*(1-(float)$t['rate']/100),$dp)-$final)>0.0001)return bazar_p10_error('قیمت ویژه با تخفیف تطابق ندارد.');
 if($t['wanted']!==''&&($t['cost']===''||abs($final-(float)$t['cost']-(float)$t['wanted'])>0.0001))return bazar_p10_error('قیمت با سود هدف تطابق ندارد.');
 if($old['cost']!==$t['cost']){
  $hist=(array)($p->get_meta('_sg_log')?:array());
  array_unshift($hist,array('time'=>time(),'author'=>wp_get_current_user()->display_name,'qty'=>$p->get_stock_quantity(),'delta'=>0,'was'=>$old['cost'],'cost'=>$t['cost'],'reason'=>'ویرایش قیمت محصول'));
  $p->update_meta_data('_sg_log',array_slice($hist,0,500));
 }
 $p->update_meta_data('_sg_revision',$old['revision10']+1);
 $p->update_meta_data('_sg_unit',$t['cost']);
 $p->update_meta_data('_sg_goal10',$t['wanted']);
 $p->update_meta_data('_sg_rate10',$t['rate']);
 return true;
}
add_action('rest_api_init',function(){
 register_rest_route('bazar/v1','/instagram',array('methods'=>'GET, POST','callback'=>'bazar_p10_orders','permission_callback'=>function(){
 return bazar_ord_can()&&bazar_prod_can()&&current_user_can('manage_woocommerce');
 }));
});
function bazar_p10_orders($req){
 if($req->get_method()==='GET'){
  $result=wc_get_orders(array('created_via'=>'sungold_ig','limit'=>20,'page'=>max(1,(int)$req->get_param('page')),'paginate'=>true,'orderby'=>'ID','order'=>'DESC'));
  $items=array();
  foreach($result->orders as $o)if($o->get_created_via()==='sungold_ig')$items[]=array('id'=>$o->get_id(),'name'=>$o->get_formatted_billing_full_name(),'handle'=>$o->get_meta('_sg_handle'),'total'=>$o->get_total(),'status'=>wc_get_order_status_name($o->get_status()));
  return array('items'=>$items,'pages'=>$result->max_num_pages,'currency'=>get_woocommerce_currency(),'dp'=>min(2,wc_get_price_decimals()),'tax'=>wc_tax_enabled());
 }
 $b=$req->get_json_params();
 if(!is_array($b)||!isset($b['lines'])||!is_array($b['lines'])||!count($b['lines'])||count($b['lines'])>50)return bazar_p10_error('سبد نامعتبر است.');
 $name=sanitize_text_field($b['name']??'');$handle=sanitize_text_field($b['handle']??'');$phone=sanitize_text_field($b['phone']??'');
 if(!$name||(!$handle&&!$phone)||($phone&&!preg_match('/^\+?\d{8,15}$/D',$phone)))return bazar_p10_error('نام و راه تماس را بررسی کنید.');
 $token=(string)($b['token']??'');
 if(!preg_match('/^[a-z0-9-]{15,80}$/iD',$token))return bazar_p10_error('شناسه درخواست معتبر نیست.');
 $key='sg10_'.get_current_user_id().'_'.$token;
 $previous=get_option($key);
 if($previous)return is_numeric($previous)?array('id'=>(int)$previous):bazar_p10_error('در حال ثبت یا نیازمند بررسی فهرست سفارش‌ها',409);
 if(wc_tax_enabled())return bazar_p10_error('برای فروشگاه دارای مالیات، این نسخه ثبت دستی را پشتیبانی نمی‌کند.');
 $dp=min(2,wc_get_price_decimals());
 $shipping=$b['shipping']??'0';
 if(!is_numeric($shipping)||$shipping<0||$shipping>99999999999||round((float)$shipping,$dp)!=(float)$shipping||($b['currency']??'')!==get_woocommerce_currency())return bazar_p10_error('هزینه ارسال یا واحد پول تغییر کرده است.');
 $items=array();
 foreach($b['lines'] as $l){
  if(!is_array($l))return bazar_p10_error('ردیف کالا معتبر نیست.');
  $id=(int)($l['id']??0);$p=wc_get_product($id);$q=$l['qty']??0;$unit=$l['unit']??null;
  if(isset($items[$id])||!$p||!$p->is_type('simple')||$p->get_status()!=='publish'||!current_user_can('edit_post',$id)||!$p->is_purchasable()||!$p->is_in_stock()||!is_int($q)||$q<1||$q>99999||($q>1&&$p->is_sold_individually())||!$p->has_enough_stock($q))return bazar_p10_error('نوع، موجودی یا تعداد کالا را بررسی کنید.');
  $base=(float)$p->get_regular_price();
  if(!is_numeric($unit)||$unit<=0||$unit>$base||$unit*$q>999999999999||round((float)$unit,$dp)!=(float)$unit||$base!=(float)($l['base']??-1)||(float)$p->get_price()!=(float)($l['active']??-1))return bazar_p10_error('قیمت تغییر کرده یا معتبر نیست. کالا را دوباره انتخاب کنید.',409);
  $terms=bazar_p10_terms($p);
  if($terms['wanted']!==''&&round((float)$unit,2)<round((float)$terms['cost']+(float)$terms['wanted'],2))return bazar_p10_error('سود فروش از سود هدف کمتر است.');
  $items[$id]=array($p,$q,$base,$unit);
 }
 if(!add_option($key,'busy','','no'))return bazar_p10_error('درخواست تکراری است. فهرست را بررسی کنید.',409);
 $o=null;
 try{
  $o=new WC_Order();
  $o->set_created_via('sungold_ig');
  $o->set_currency(get_woocommerce_currency());
  $o->set_status('pending');
  $o->set_billing_first_name($name);$o->set_shipping_first_name($name);
  if($phone)$o->set_billing_phone($phone);
  $address=sanitize_text_field($b['address']??'');
  $o->set_billing_address_1($address);$o->set_shipping_address_1($address);
  $o->update_meta_data('_sg_handle',$handle);
  foreach($items as $row){
   list($p,$q,$base,$unit)=$row;
   $line=new WC_Order_Item_Product();
   $line->set_product($p);$line->set_quantity($q);
   $line->set_subtotal(wc_format_decimal($base*$q,$dp));$line->set_total(wc_format_decimal($unit*$q,$dp));
   $o->add_item($line);
  }
  if($shipping>0){$line=new WC_Order_Item_Shipping();$line->set_method_title('ارسال دستی');$line->set_total($shipping);$o->add_item($line);}
  $o->calculate_totals(false);$o->save();
  if(!$o->get_id())throw new Exception('save');
  update_option($key,$o->get_id(),false);
  wp_schedule_single_event(time()+7*DAY_IN_SECONDS,'bazar_p10_cleanup',array($key));
  $o->add_order_note('ثبت دستی اینستاگرام '.$handle.' • کاربر '.get_current_user_id());
  if(($b['paid']??false)===true)$o->payment_complete();else $o->update_status('on-hold');
  return array('id'=>$o->get_id(),'status'=>$o->get_status());
 }catch(Throwable $e){
  if(!$o||!$o->get_id())delete_option($key);
  return bazar_p10_error('ثبت کامل تأیید نشد. ابتدا فهرست سفارش‌ها را بررسی کنید.',500);
 }
}
add_action('bazar_p10_cleanup',function($key){if(strpos($key,'sg10_')===0)delete_option($key);});

