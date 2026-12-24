<?php
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', function () {
  register_rest_route('bazar/v1', '/history', [
    'methods'=>'GET', 'permission_callback'=>'bazar_rest_can', 'callback'=>'bazar_history_read'
  ]);
  register_rest_route('bazar/v1', '/products/(?P<id>\d+)/price', [
    'methods'=>'POST', 'permission_callback'=>'bazar_prod_can_one', 'callback'=>'bazar_change_price'
  ]);
  register_rest_route('bazar/v1', '/performance', [
    'methods'=>'GET', 'permission_callback'=>'bazar_cus_can', 'callback'=>'bazar_performance'
  ]);
});

function bazar_history_read($request) {
  $rows = get_option('bazar_history_v5', []);
  $id = $request->get_param('id');
  if (!$id) return array_map(function ($row) { unset($row['values']); return $row; }, $rows);
  foreach ($rows as $row) if ($row['id'] === $id) return $row;
  return new WP_Error('missing_revision', 'نسخه موجود نیست.', ['status'=>404]);
}

function bazar_snapshot($count) {
  $rows = get_option('bazar_history_v5', []);
  array_unshift($rows, ['id'=>wp_generate_uuid4(), 'time'=>time(), 'count'=>$count,
    'author'=>wp_get_current_user()->display_name, 'values'=>bazar_rest_values()]);
  return update_option('bazar_history_v5', array_slice($rows, 0, 10), false);
}

function bazar_change_price($req) {
  $p = wc_get_product((int)$req['id']);
  $raw = $req->get_param('price');
  $price = is_string($raw) ? bazar_prod_price($raw) : false;
  if (!$p || !$p->is_type('simple') || !$price || (float)$price <= 0 ||
      ($p->get_sale_price('edit') !== '' && (float)$price <= (float)$p->get_sale_price('edit'))) {
    return new WP_Error('invalid_price', 'قیمت باید مثبت و بالاتر از قیمت ویژه باشد.', ['status'=>400]);
  }
  if ((string)$p->get_regular_price('edit') !== $req->get_param('expected')) {
    return new WP_Error('price_changed', 'قیمت تغییر کرده است. فهرست را تازه کنید.', ['status'=>409]);
  }
  $p->set_regular_price($price);
  if (!$p->save()) return new WP_Error('price_write', 'ذخیره انجام نشد.', ['status'=>500]);
  return ['id'=>$p->get_id(), 'price'=>$p->get_regular_price('edit')];
}

function bazar_performance() {
  $currency = get_woocommerce_currency();
  $orders = wc_get_orders(['limit'=>50, 'type'=>'shop_order', 'status'=>['wc-processing','wc-completed'],
    'orderby'=>'date','order'=>'DESC']);
  $sales = $covered = $cost = $lines = $known = $included = 0;
  foreach ($orders as $order) {
    if ($order->get_currency() !== $currency || $order->get_total_refunded() > 0) continue;
    $included++;
    foreach ($order->get_items() as $line) {
      $lines++;
      $amount = (float)$line->get_total();
      $sales += $amount;
      $value = is_callable([$line,'get_cogs_value']) ? $line->get_cogs_value('edit') : 0;
      $unit = is_callable([$line,'get_meta']) ? $line->get_meta('_sg_purchase') : '';
      if (is_numeric($unit)) $value = (float)$unit * $line->get_quantity();
      if ($value > 0 || is_numeric($unit)) {
        $covered += $amount;
        $cost += $value;
        $known++;
      }
    }
  }
  $stock = [];
  foreach (['instock','outofstock','onbackorder'] as $status) {
    $result = wc_get_products(['status'=>'publish','stock_status'=>$status,'limit'=>1,'paginate'=>true,'return'=>'ids']);
    $stock[$status] = (int)$result->total;
  }
  return ['stock'=>$stock,'currency'=>$currency,'orders'=>$included,'lines'=>$lines,'known'=>$known,
    'sales'=>$sales,'covered'=>$covered,'profit'=>$known ? $covered-$cost : null];
}
