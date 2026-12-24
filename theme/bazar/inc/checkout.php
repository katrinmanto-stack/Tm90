<?php
/** ۴٫۳۱: تسویه‌حساب سه‌مرحله‌ای و «ثبت درخواست خرید». */
if (!defined('ABSPATH')) exit;

function sg81_compact_checkout(){
  if(!bazar_on('checkout_steps'))return false;
  if(defined('REST_REQUEST') && REST_REQUEST)return false;
  if(function_exists('wc_get_page_id') && function_exists('has_block')){
    $page=wc_get_page_id('checkout');
    if($page>0 && has_block('woocommerce/checkout',$page))return false;
  }
  if(function_exists('is_wc_endpoint_url') && (is_wc_endpoint_url('order-pay')||is_wc_endpoint_url('order-received')))return false;
  return (function_exists('is_checkout')&&is_checkout())||isset($_GET['wc-ajax'])&&in_array($_GET['wc-ajax'],['checkout','update_order_review'],true);
}
function bazar_pay_channels() { return array('bale' => 'بله', 'whatsapp' => 'واتس‌اپ', 'sms' => 'پیامک', 'email' => 'ایمیل'); }
function bazar_pay_channel($o) { $c = bazar_pay_channels(); $k = $o->get_meta('_bazar_pay_channel'); return isset($c[$k]) ? $c[$k] : ''; }
function bazar_pay_link($o) { return (bazar_pay_channel($o) && $o->has_status('pending')) ? $o->get_checkout_payment_url() : ''; }

if (class_exists('WC_Payment_Gateway')) {
  class Bazar_Gateway_Request extends WC_Payment_Gateway {
    public function __construct() {
      $this->id = 'bazar_request';
      $this->title = $this->method_title = 'ثبت درخواست خرید';
      $this->description = $this->method_description = 'موجودی بررسی می‌شود و بعد لینک پرداخت ارسال می‌شود.';
      $this->has_fields = true;
      $this->order_button_text = 'ثبت درخواست خرید';
      $this->enabled = 'yes';
    }
    public function is_available() { return bazar_on('pay_request') && !is_wc_endpoint_url('order-pay'); }
    private function channel() {
      $k = isset($_POST['bz_channel']) ? sanitize_key($_POST['bz_channel']) : '';
      return array_key_exists($k, bazar_pay_channels()) ? $k : 'bale';
    }
    public function payment_fields() {
      $icons = array('bale' => '💬', 'whatsapp' => '📱', 'sms' => '✉️', 'email' => '📧');
      echo '<p>' . esc_html($this->description) . '</p><div class="channels"><h4>لینک پرداخت را کجا دریافت کنید؟</h4><div class="channel-grid">';
      foreach (bazar_pay_channels() as $k => $label) echo '<label class="channel"><input type="radio" name="bz_channel" value="' . esc_attr($k) . '"' . checked($k, 'bale', false) . '><span>' . $icons[$k] . '</span>' . esc_html($label) . '</label>';
      echo '</div></div>';
    }
    public function validate_fields() {
      if ($this->channel() === 'email' && empty($_POST['billing_email'])) { wc_add_notice('برای دریافت لینک با ایمیل، ایمیل خود را وارد کنید.', 'error'); return false; }
      return true;
    }
    public function process_payment($order_id) {
      $order = wc_get_order($order_id);
      $order->update_meta_data('_bazar_pay_channel', $this->channel());
      $order->update_status('on-hold', 'درخواست خرید: در انتظار بررسی موجودی.');
      WC()->cart->empty_cart();
      return array('result' => 'success', 'redirect' => $this->get_return_url($order));
    }
  }
  add_filter('woocommerce_payment_gateways', function ($g) { if (!bazar_req_on() && bazar_on('pay_request')) $g[] = 'Bazar_Gateway_Request'; return $g; });
}

add_action('woocommerce_thankyou_bazar_request', function ($id) {
  $o = wc_get_order($id);
  if (!$o || !bazar_pay_channel($o)) return;
  $n = esc_attr($o->get_order_number());
  echo '<div class="bz-thanks"><div class="success"><div class="check">✓</div><h2>درخواست خرید ثبت شد</h2><p>پس از بررسی موجودی، لینک پرداخت برایتان ارسال می‌شود.</p></div>'
    . '<div class="code"><div><small>کد پیگیری</small><strong>' . $n . '</strong></div><button type="button" class="copy" data-copy="' . $n . '">کپی کد</button></div>'
    . '<div class="code"><div><small>روش دریافت لینک پرداخت</small><strong style="font-size:14px;direction:rtl">' . esc_html(bazar_pay_channel($o)) . '</strong></div></div>'
    . '<div class="next-steps"><h3>مراحل بعدی</h3><ol><li>۱. بررسی موجودی<small>توسط فروشگاه</small></li><li>۲. ارسال لینک پرداخت<small>از طریق کانال انتخاب‌شده</small></li><li>۳. تکمیل خرید<small>پس از پرداخت، سفارش نهایی می‌شود.</small></li></ol></div>'
    . '<div class="actions"><a href="' . esc_url(wc_get_account_endpoint_url('orders')) . '">پیگیری سفارش</a><a class="secondary" href="' . esc_url(home_url('/')) . '">بازگشت به فروشگاه</a></div></div>';
});

add_action('woocommerce_admin_order_data_after_billing_address', function ($o) {
  if (!bazar_pay_channel($o)) return;
  $link = bazar_pay_link($o);
  echo '<p><b>لینک پرداخت از طریق ' . esc_html(bazar_pay_channel($o)) . '</b><br>' . ($link ? '<input readonly style="width:100%" value="' . esc_url($link) . '">' : 'پس از بررسی موجودی، وضعیت را «در انتظار پرداخت» کنید.') . '</p>';
});

add_action('woocommerce_order_status_on-hold_to_pending', function ($id) {
  $o = wc_get_order($id);
  $emails = WC()->mailer()->get_emails();
  if ($o && $o->get_meta('_bazar_pay_channel') === 'email' && isset($emails['WC_Email_Customer_Invoice'])) $emails['WC_Email_Customer_Invoice']->trigger($id);
});

/* ووکامرس درخواستِ تأییدشده را به‌خاطر پرداخت‌نشدن خودکار لغو نکند. */
add_filter('woocommerce_cancel_unpaid_order', function ($cancel, $o) { return $o->get_meta('_bazar_pay_channel') ? false : $cancel; }, 10, 2);

add_filter('woocommerce_billing_fields', function ($f) {
  if (!bazar_req_on() && bazar_on('pay_request') && isset($f['billing_email'])) $f['billing_email']['required'] = false;
  if (sg81_compact_checkout() && isset($f['billing_phone'])) $f['billing_phone']['required'] = true;
  return $f;
});

add_filter('woocommerce_checkout_posted_data', function ($d) {
  foreach (array('billing_phone', 'billing_postcode', 'shipping_postcode') as $k)
    if (!empty($d[$k]) && function_exists('bazar_en_digits')) $d[$k] = bazar_en_digits($d[$k]);
  if (!empty($d['billing_phone'])) $d['billing_phone'] = preg_replace('/^(\+98|0098)/', '0', str_replace(array(' ', '-'), '', $d['billing_phone']));
  return $d;
});

add_action('woocommerce_after_checkout_validation', function ($d, $errors) {
  if (!sg81_compact_checkout() || ($d['billing_country'] ?? '') !== 'IR') return;
  if (!empty($d['billing_phone']) && !preg_match('/^09\d{9}$/', $d['billing_phone'])) $errors->add('validation', 'شماره موبایل باید ۱۱ رقم و با 09 شروع شود.');
  if (!empty($d['billing_postcode']) && !preg_match('/^\d{10}$/', $d['billing_postcode'])) $errors->add('validation', 'کد پستی باید ۱۰ رقم باشد.');
}, 10, 2);

add_filter('body_class', function ($c) { if (sg81_compact_checkout() && function_exists('is_checkout') && is_checkout()) $c[] = 'bz-steps'; return $c; });

add_filter('wc_get_template', function ($file, $name) {
  return ($name === 'checkout/review-order.php' && sg81_compact_checkout()) ? __DIR__ . '/review-order.php' : $file;
}, 10, 2);

add_action('wp_body_open', function () {
  if (!sg81_compact_checkout() || !function_exists('is_checkout') || !is_checkout()) return;
  echo '<header class="bz-cohd" data-cart="' . esc_url(wc_get_cart_url()) . '"><div class="bz-cohd-in"><a class="bz-cologo" href="' . esc_url(home_url('/')) . '">' . esc_html(get_bloginfo('name')) . '</a><span class="secure">🔒 اتصال امن</span></div></header>';
});

add_action('woocommerce_review_order_after_submit', function () {
  if (sg81_compact_checkout()) echo '<p class="under">🔒 اطلاعات شما نزد ما محفوظ است.</p>';
});

add_filter('woocommerce_available_payment_gateways', function ($g) {
  if (sg81_compact_checkout() && isset($g['bazar_request'])) $g = array('bazar_request' => $g['bazar_request']) + $g;
  return $g;
});

/* فیلدها مثل طرح: یک فیلد نام؛ استان، شهر، آدرس، کد پستی. */
add_filter('woocommerce_billing_fields', function ($f) {
  if (!sg81_compact_checkout()) return $f;
  unset($f['billing_last_name'], $f['billing_company'], $f['billing_address_2']);
  if (isset($f['billing_first_name'])) { $f['billing_first_name']['label'] = 'نام و نام خانوادگی'; $f['billing_first_name']['class'] = array('form-row-wide'); }
  if (isset($f['billing_phone'])) $f['billing_phone']['priority'] = 20;
  if (isset($f['billing_email'])) $f['billing_email']['priority'] = 25;
  return $f;
}, 20);

add_filter('woocommerce_default_address_fields', function ($f) {
  if (sg81_compact_checkout()) foreach (array('state' => 41, 'city' => 42, 'address_1' => 43, 'postcode' => 44) as $k => $p) if (isset($f[$k])) $f[$k]['priority'] = $p;
  return $f;
});

add_filter('woocommerce_cart_needs_shipping_address', function ($v) { return sg81_compact_checkout() ? false : $v; });
