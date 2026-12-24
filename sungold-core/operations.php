<?php
namespace Sungold;
defined('ABSPATH') || exit;
function amount($n){
    return is_scalar($n) && preg_match('/^\d{1,13}(?:\.\d{1,4})?$/D',(string)$n);
}
function stock($req){
    $id=(int)$req->get_url_params()['id'];
    $p=wc_get_product($id);
    if (!$p || !$p->is_type(['simple','variation']) || !current_user_can('edit_post',$id)) return fail('کالای ساده یا تنوع قابل ویرایش پیدا نشد.',403);
    $history=(array)($p->get_meta('_sg_log') ?: []);
    $version=(int)$p->get_meta('_sg_revision');
    $qty=$p->get_stock_quantity();
    $cost=(string)$p->get_meta('_sg_unit');
    if ($req->get_method()==='POST') {
        $b=$req->get_json_params();
        if (($b['revision']??-1)!==$version || !array_key_exists('qty',$b) || $b['qty']!==$qty) return fail('موجودی یا بها تغییر کرده است. دوباره باز کنید.',409);
        $delta=$b['delta']??0;
        $new=$b['cost']??'';
        $supplier=sanitize_text_field($b['supplier']??'');
        if(!is_int($delta) || abs($delta)>1000000 || ($new!=='' && !amount($new))) return fail('مبلغ یا تعداد معتبر نیست.');
        if($delta && (!$p->managing_stock() || $p->get_stock_managed_by_id()!==$id || $qty===null)) return fail('ابتدا مدیریت موجودی همین محصول را فعال کنید.');
        if($delta && $qty+$delta<0) return fail('موجودی برای این خروج کافی نیست.');
        if($new==='') $new=$cost;
        if(!$delta && $cost===(string)$new && $supplier===$p->get_meta('_sg_supplier')) return fail('تغییری ثبت نشده است.');
        if($delta){
            $qty=wc_update_product_stock($p,abs($delta),$delta>0?'increase':'decrease');
            if(!is_numeric($qty)) return fail('تغییر موجودی انجام نشد.',500);
        }
        array_unshift($history,['time'=>time(),'author'=>wp_get_current_user()->display_name,'delta'=>$delta,
            'qty'=>$qty,'was'=>$cost,'cost'=>$new,'reason'=>sanitize_text_field($b['reason']??'')]);
        $history=array_slice($history,0,500);
        $p->update_meta_data('_sg_log',$history);
        $p->update_meta_data('_sg_unit',(string)$new);
        $p->update_meta_data('_sg_supplier',$supplier);
        $p->update_meta_data('_sg_revision',++$version);
        $p->save_meta_data();
        $cost=(string)$new;
    }
    return ['id'=>$id,'revision'=>$version,'title'=>$p->get_name(),'cost'=>$cost,'qty'=>$qty,
        'currency'=>get_woocommerce_currency(),'price'=>$p->get_price(),'supplier'=>$p->get_meta('_sg_supplier'),
        'history'=>$history,'managed'=>$p->managing_stock() && $p->get_stock_managed_by_id()===$id];
}

// Capture the original unit cost when WooCommerce adds a new line, including block checkout.
add_action('woocommerce_new_order_item',function($id,$item,$order_id){
    if (!($item instanceof \WC_Order_Item_Product) || $item->meta_exists('_sg_purchase')) return;
    $order=wc_get_order($order_id);
    $p=$item->get_product();
    if(!$p || !$order || $order->get_type()!=='shop_order' || $order->get_currency()!==get_woocommerce_currency()) return;
    $cost=$p->get_meta('_sg_unit');
    if(amount($cost)){
        $item->update_meta_data('_sg_purchase',(string)$cost);
        $item->save_meta_data();
    }
},20,3);
function expense($req){
    $b=$req->get_json_params();
    $value=$b['amount']??'';
    $label=sanitize_text_field($b['label']??'');
    if(!$label || !amount($value) || (float)$value<=0) return fail('عنوان و هزینهٔ مثبت وارد کنید.');
    $id=wp_insert_post(['post_type'=>'sg_expense','post_status'=>'private','post_title'=>wp_slash($label),
        'meta_input'=>['_sg_amount'=>(string)$value,'_sg_cur'=>get_woocommerce_currency()]],true);
    if(is_wp_error($id)) return $id;
    return ['id'=>$id];
}
function finance($req){
    $days=(int)$req->get_param('days');
    if(!in_array($days,[1,7,30,90],true)) $days=30;
    // New clients fetch bounded batches. Preserve the v1 response for older clients.
    $batch=max(0,(int)$req->get_param('batch'));
    $size=$batch&&$req->get_param('large')?150:50;
    $receipts=0;
    $end=(int)$req->get_param('until');
    if($end<=0 || $end>time()) $end=time();
    $start=current_datetime()->setTimestamp($end)->setTime(0,0)->modify('-'.($days-1).' days');
    $cur=get_woocommerce_currency();
    $sales=$cost=$covered=$lines=$known=$skipped=$refunds=$count=0;
    $daily=[];
    $returns=[];
    $first=$batch?:1;
    for($page=$first;$page<=($batch?:10);$page++){
        $orders=wc_get_orders(['type'=>'shop_order','status'=>['wc-processing','wc-completed','wc-refunded'],
            'date_created'=>$start->getTimestamp().'...'.$end,'limit'=>$size,'page'=>$page,'paginate'=>true,'orderby'=>'ID','order'=>'DESC']);
        foreach($orders->orders as $o){
            if($o->get_currency()!==$cur){$skipped++;continue;}
            $receipts+=function_exists('sg81_order_net')?(float)sg81_order_net($o):($o->has_status('refunded')?0:max(0,(float)$o->get_total()-(float)$o->get_total_refunded()));
            if($o->get_total_refunded()>0 || $o->has_status('refunded')){
                $returns[]=['order'=>(string)$o->get_order_number(),'amount'=>(float)$o->get_total_refunded(),
                    'full'=>$o->has_status('refunded')];
                $refunds+=(float)$o->get_total_refunded(); $skipped++;continue;
            }
            $count++;
            $day=wp_date('Y-m-d',$o->get_date_created()->getTimestamp());
            foreach($o->get_items() as $line){
                $lines++;
                $sum=(float)$line->get_total();
                $daily[$day]=($daily[$day]??0)+$sum;
                $sales+=$sum;
                $unit=$line->get_meta('_sg_purchase');
                if(amount($unit)) $lineCost=(float)$unit*$line->get_quantity();
                else {
                    $lineCost=is_callable([$line,'get_cogs_value']) ? $line->get_cogs_value('edit') : 0;
                    if($lineCost<=0) continue;
                }
                $covered+=$sum;
                $cost+=$lineCost;
                $known++;
            }
        }
        if($page>=$orders->max_num_pages) break;
    }
    $pages=max(1,(int)$orders->max_num_pages);
    $total=(int)$orders->total;
    $truncated=$pages>($batch?:10);
    $expenses=[]; $spent=0;
    if($batch<=1) for($expensePage=1;;$expensePage++){
        $expenseRows=get_posts(['post_type'=>'sg_expense','post_status'=>'private','numberposts'=>100,'paged'=>$expensePage,'orderby'=>'ID','order'=>'DESC',
        'date_query'=>[['before'=>wp_date('Y-m-d H:i:s',$end),'after'=>$start->format('Y-m-d H:i:s'),'inclusive'=>true]],
        'meta_key'=>'_sg_cur','meta_value'=>$cur]);
        foreach($expenseRows as $e){
        $value=(float)get_post_meta($e->ID,'_sg_amount',true);
        $spent+=$value;
        $expenses[]=['label'=>$e->post_title,'value'=>$value,'date'=>$e->post_date];
    }
    if(count($expenseRows)<100)break;
    }
    ksort($daily);
    $gross=$known ? $covered-$cost : null;
    $net=($batch<=1 && !$truncated && !$skipped && $lines===$known) ? $sales-$cost-$spent : null;
    return compact('receipts','size','batch','pages','total','end','returns','cur','days','sales','cost','covered','gross','net','spent','expenses','daily','known','lines','count','skipped','refunds','truncated');
}
