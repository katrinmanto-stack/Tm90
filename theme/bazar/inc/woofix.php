<?php
/**
 * اصلاحات ظاهر و رفتار ووکامرس فارسی (قالب ۴٫۹):
 *  - ارقام فارسی و جداکننده‌ی هزارگان برای قیمت‌ها و شمارنده‌ی سبد (تنظیم «fa_digits»؛ فقط نمایش، نه ذخیره)
 *  - ترتیب فیلدهای آدرس: کشور ← استان ← شهر ← نشانی (پیش‌فرض ووکامرس شهر را قبل از استان می‌گذارد)
 *  - اسکریپت کوچک در پرداخت و حساب من: اگر استان قبلاً پر شده ولی فهرست شهر خالی مانده، رویداد change را دوباره می‌فرستد
 *  - فیلد اختیاری «شماره‌ی واتس‌اپ» در پرداخت (تنظیم «co_whatsapp») و ایمیل اختیاری («co_email_optional»)
 *  - ترجمه‌ی چند متن انگلیسی رایج در پرداخت (مثلاً تیک اشتراک ایمیل MailPoet)
 *  - پرداخت مرحله‌ای (تنظیم «co_steps»): مشخصات ← آدرس ← پرداخت؛ فقط چک‌اوت کلاسیک
 * هیچ‌یک از این‌ها روی ذخیره‌ی سفارش و مبلغ اثر ندارد.
 */
if (!defined('ABSPATH')) exit;

/* ---------------------------------------------------------------- ارقام */

function bazar_fa_digits($s) {
  return strtr((string) $s, array('0' => '۰', '1' => '۱', '2' => '۲', '3' => '۳', '4' => '۴', '5' => '۵', '6' => '۶', '7' => '۷', '8' => '۸', '9' => '۹'));
}

function bazar_fa_digits_on() {
  return function_exists('bazar_value') && (bool) bazar_value('fa_digits');
}

/** فقط نمایشِ قیمت: ارقام فارسی و جداکننده‌ی هزارگان «٬». رقم اعشار و مقدار ذخیره‌شده دست‌نخورده می‌ماند. */
add_filter('formatted_woocommerce_price', 'bazar_fa_price', 20, 5);
function bazar_fa_price($formatted, $price = 0, $decimals = 0, $dec_sep = '.', $th_sep = ',') {
  if (!bazar_fa_digits_on()) return $formatted;
  if (is_admin() && !wp_doing_ajax()) return $formatted; // پیشخوان وردپرس
  $s = (string) $formatted;
  if (is_string($th_sep) && $th_sep !== '' && $th_sep !== $dec_sep) $s = str_replace($th_sep, '٬', $s);
  return bazar_fa_digits($s);
}

/* ------------------------------------------------------- ترتیب فیلدها */

add_filter('woocommerce_default_address_fields', 'bazar_address_order', 99);
function bazar_address_order($f) {
  if (!is_array($f)) return $f;
  if (isset($f['state']) && is_array($f['state']))     $f['state']['priority'] = 42;
  if (isset($f['city']) && is_array($f['city']))       $f['city']['priority']  = 44;
  return $f;
}

/* ------------------------------------------------ ایمیل اختیاری */

/** همه‌ی مشتری‌ها ایمیل ندارند: «ایمیل» در پرداخت و حساب من اختیاری می‌شود (ووکامرس خودش «(اختیاری)» کنار برچسب می‌گذارد).
 *  اگر مشتری «ساخت حساب» را بزند ووکامرس برای ساخت حساب ایمیل می‌خواهد و خطا می‌دهد؛ این طبیعی است. */
add_filter('woocommerce_billing_fields', 'bazar_email_optional', 99);
function bazar_email_optional($f) {
  if (!is_array($f) || !function_exists('bazar_value') || !(bool) bazar_value('co_email_optional')) return $f;
  if (isset($f['billing_email']) && is_array($f['billing_email'])) $f['billing_email']['required'] = false;
  return $f;
}

/* ----------------------------------------------- شماره‌ی واتس‌اپ */

/** فیلد اختیاری «شماره‌ی واتس‌اپ» (بین تلفن و ایمیل). ذخیره: متای سفارش «_billing_whatsapp» و متای کاربر «billing_whatsapp» (ووکامرس خودش فیلدهای billing_* را ذخیره می‌کند). */
function bazar_wa_on() { return function_exists('bazar_value') && (bool) bazar_value('co_whatsapp'); }

add_filter('woocommerce_billing_fields', 'bazar_wa_field', 98);
function bazar_wa_field($f) {
  if (!is_array($f) || !bazar_wa_on()) return $f;
  $f['billing_whatsapp'] = array(
    'type'         => 'tel',
    'label'        => 'شماره‌ی واتس‌اپ',
    'description'  => 'اگر واتس‌اپ دارید، وضعیت سفارش را از آنجا هم خبر می‌دهیم. اگر همان شماره‌ی تماس است، خالی بگذارید.',
    'required'     => false,
    'class'        => array('form-row-wide'),
    'autocomplete' => 'tel',
    'priority'     => 105,
  );
  return $f;
}

/** رقم‌های فارسی/عربی ← لاتین، حذف فاصله و نویسه‌های اضافه (فقط ارقام و «+» اول) */
function bazar_wa_clean($v) {
  $v = strtr((string) $v, array('۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
                                '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9'));
  $plus = (strpos(trim($v), '+') === 0) ? '+' : '';
  return $plus . preg_replace('/\D+/', '', $v);
}

add_filter('woocommerce_process_checkout_field_billing_whatsapp', 'bazar_wa_clean');
add_action('woocommerce_after_checkout_validation', 'bazar_wa_validate', 10, 2);
function bazar_wa_validate($data, $errors) {
  if (!bazar_wa_on() || !is_array($data) || empty($data['billing_whatsapp'])) return;
  $n = strlen(preg_replace('/\D+/', '', (string) $data['billing_whatsapp']));
  if ($n < 10 || $n > 15) {
    $errors->add('billing_whatsapp_validation', 'شماره‌ی واتس‌اپ را درست وارد کنید (مثلاً ۰۹۱۲۳۴۵۶۷۸۹) یا خالی بگذارید.', array('id' => 'billing_whatsapp'));
  }
}

/* نمایش در صفحه‌ی سفارش پیشخوان وردپرس */
add_filter('woocommerce_admin_billing_fields', 'bazar_wa_admin_field');
function bazar_wa_admin_field($f) {
  if (is_array($f) && bazar_wa_on()) $f['whatsapp'] = array('label' => 'واتس‌اپ', 'show' => true);
  return $f;
}

/* ---------------------------------------------- متن‌های انگلیسی رایج */

function bazar_fa_strings_map() {
  return array(
    'I would like to receive exclusive emails with discounts and product information' => 'می‌خواهم ایمیل‌های ویژه‌ی تخفیف و معرفی محصولات را دریافت کنم',
  );
}

add_filter('gettext', 'bazar_fa_gettext', 20, 2);
function bazar_fa_gettext($t, $orig) {
  $m = bazar_fa_strings_map();
  return isset($m[$orig]) ? $m[$orig] : $t;
}

/* ------------------------------------------------------ اسکریپت پرداخت */

add_action('wp_enqueue_scripts', 'bazar_woofix_assets', 30);
function bazar_woofix_assets() {
  $ok = (function_exists('is_checkout') && is_checkout()) || (function_exists('is_account_page') && is_account_page());
  if (!$ok) return;
  wp_enqueue_script('bazar-woofix', get_template_directory_uri() . '/assets/woofix.js', array('jquery'), BAZAR_V, true);
  wp_localize_script('bazar-woofix', 'BAZAR_FIX', array('strings' => bazar_fa_strings_map()));

  // پرداخت مرحله‌ای: فقط روی خود صفحه‌ی پرداخت (نه «پرداخت سفارش» و «سفارش دریافت شد»)
  $own = function_exists('is_checkout') && is_checkout()
    && !(function_exists('is_wc_endpoint_url') && (is_wc_endpoint_url('order-pay') || is_wc_endpoint_url('order-received')));
  if ($own && function_exists('bazar_value') && (bool) bazar_value('co_steps') && !sg81_compact_checkout()) {
    wp_enqueue_script('bazar-checkout-steps', get_template_directory_uri() . '/assets/checkout-steps.js', array('jquery'), BAZAR_V, true);
  }
}
