<?php
/**
 * اعلان لحظه‌ای (Push) به اپ مدیریت از طریق Firebase Cloud Messaging (HTTP v1) — namespace: bazar/v1
 *
 * GET  /push/status        {configured, project_id, devices, types} (کلید هرگز برگردانده نمی‌شود)
 * POST /push/register      {token}  ثبت دستگاه کاربر فعلی
 * POST /push/unregister    {token}
 * POST /push/config        فقط مدیر کل (manage_options): {service_account: <JSON فایل حساب سرویس>, types?:{order,review}} یا {clear:true}
 * POST /push/test          اعلان آزمایشی به دستگاه‌های کاربر فعلی؛ نتیجه‌ی هر دستگاه برگردانده می‌شود
 *
 * رویدادها: سفارش/درخواست خرید تازه (processing، on-hold، bazar-request؛ برای هر سفارش فقط یک‌بار) و دیدگاه تأییدنشده‌ی محصول.
 * ارسال در پایان درخواست (shutdown) انجام می‌شود تا ثبت سفارش مشتری کند نشود؛ شکست ارسال هرگز روی سفارش اثر نمی‌گذارد.
 * بدون کتابخانه‌ی خارجی: توکن OAuth2 با امضای RS256 (openssl) ساخته و ۵۵ دقیقه کش می‌شود. FCM رایگان است.
 * کلید حساب سرویس در گزینه‌ی bazar_fcm_sa (بدون autoload) ذخیره می‌شود؛ دسترسی فقط از همین ماژول.
 */
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', 'bazar_push_routes');
function bazar_push_routes() {
  $ns = 'bazar/v1';
  register_rest_route($ns, '/push/status',     array('methods' => 'GET',  'callback' => 'bazar_push_rest_status',     'permission_callback' => 'bazar_push_can'));
  register_rest_route($ns, '/push/register',   array('methods' => 'POST', 'callback' => 'bazar_push_rest_register',   'permission_callback' => 'bazar_push_can'));
  register_rest_route($ns, '/push/unregister', array('methods' => 'POST', 'callback' => 'bazar_push_rest_unregister', 'permission_callback' => 'bazar_push_can'));
  register_rest_route($ns, '/push/test',       array('methods' => 'POST', 'callback' => 'bazar_push_rest_test',       'permission_callback' => 'bazar_push_can'));
  register_rest_route($ns, '/push/config',     array('methods' => 'POST', 'callback' => 'bazar_push_rest_config',     'permission_callback' => 'bazar_push_can_config'));
}

function bazar_push_can()        { return current_user_can('manage_woocommerce'); }
function bazar_push_can_config() { return current_user_can('manage_options'); }

function bazar_push_err($msg, $status = 400, $code = 'bazar_bad_request') {
  return new WP_Error($code, $msg, array('status' => $status));
}
function bazar_push_body($req) {
  $in = $req->get_json_params();
  if (!is_array($in)) $in = $req->get_params();
  return is_array($in) ? $in : array();
}

/* ------------------------------------------------------------ تنظیمات */

function bazar_push_sa() {
  $raw = get_option('bazar_fcm_sa', '');
  $sa  = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
  if (!is_array($sa) || empty($sa['project_id']) || empty($sa['client_email']) || empty($sa['private_key'])) return null;
  return $sa;
}

function bazar_push_types() {
  $t = get_option('bazar_push_types', array());
  $t = is_array($t) ? $t : array();
  return array_map('boolval',array_intersect_key($t,sg91_defaults())) + sg91_defaults();
}

/* ------------------------------------------------------------ توکن دستگاه‌ها (متای کاربر) */

function bazar_push_valid_token($t) {
  return is_string($t) && strlen($t) >= 50 && strlen($t) <= 4096 && preg_match('/^[A-Za-z0-9_:\\-\\.]+$/', $t);
}
function bazar_push_user_tokens($uid) {
  $m = get_user_meta((int) $uid, 'bazar_fcm_tokens', true);
  return is_array($m) ? $m : array();
}
function bazar_push_save_tokens($uid, $tokens) {
  if (!$tokens) delete_user_meta((int) $uid, 'bazar_fcm_tokens');
  else update_user_meta((int) $uid, 'bazar_fcm_tokens', $tokens);
}
function bazar_push_remove_token($token) {
  $ids = get_users(array('meta_key' => 'bazar_fcm_tokens', 'meta_compare' => 'LIKE', 'meta_value' => $token, 'fields' => 'ID'));
  foreach ((array) $ids as $uid) {
    $t = bazar_push_user_tokens($uid);
    if (isset($t[$token])) { unset($t[$token]); bazar_push_save_tokens($uid, $t); }
  }
}
function bazar_push_mask($token) {
  return substr($token, 0, 6) . '…' . substr($token, -4);
}

function bazar_push_rest_register($req) {
  $in = bazar_push_body($req);
  $token = isset($in['token']) ? trim((string) $in['token']) : '';
  if (!bazar_push_valid_token($token)) return bazar_push_err('توکن دستگاه نامعتبر است.');
  bazar_push_remove_token($token); // یک دستگاه فقط برای یک کاربر
  $uid = get_current_user_id();
  $t = bazar_push_user_tokens($uid);
  $t[$token] = time();
  arsort($t);
  $t = array_slice($t, 0, 10, true); // حداکثر ۱۰ دستگاه برای هر کاربر
  bazar_push_save_tokens($uid, $t);
  return rest_ensure_response(array('registered' => true, 'devices' => count($t)));
}

function bazar_push_rest_unregister($req) {
  $in = bazar_push_body($req);
  $token = isset($in['token']) ? trim((string) $in['token']) : '';
  if (!bazar_push_valid_token($token)) return bazar_push_err('توکن دستگاه نامعتبر است.');
  $uid = get_current_user_id();
  $t = bazar_push_user_tokens($uid);
  unset($t[$token]);
  bazar_push_save_tokens($uid, $t);
  return rest_ensure_response(array('unregistered' => true, 'devices' => count($t)));
}

function bazar_push_rest_status() {
  $sa = bazar_push_sa();
  return rest_ensure_response(array(
    'configured' => (bool) $sa,
    'project_id' => $sa ? (string) $sa['project_id'] : '',
    'devices'    => count(bazar_push_user_tokens(get_current_user_id())),
    'types'      => bazar_push_types(),
    'alerts91' => sg91_config(),
    'zone'=>wp_timezone_string(),'quiet'=>sg91_quiet(sg91_config(),wp_date('H:i')),
    'next_report'=>wp_next_scheduled('sg91_report')?:0,
    'last_push'=>get_option('sg91_last_push',null),
    'can_config' => current_user_can('manage_options'),
  ));
}

function bazar_push_rest_config($req) {
  $in = bazar_push_body($req);
  if(isset($in['alerts91'])){
    if(!sg91_valid($in['alerts91']))return bazar_push_err('ساعت‌ها و حد موجودی را بررسی کنید.');
    update_option('sg91_alerts',array_intersect_key($in['alerts91'],sg91_config()),false);
    wp_clear_scheduled_hook('sg91_report');sg91_schedule();
  }
  if (!empty($in['clear'])) {
    delete_option('bazar_fcm_sa');
    delete_transient('bazar_fcm_tok');
    return rest_ensure_response(array('configured' => false));
  }
  if (isset($in['types']) && is_array($in['types'])) {
    $changes=array_map('boolval',array_intersect_key($in['types'],sg91_defaults()));
    update_option('bazar_push_types',$changes+bazar_push_types(),false);
    if(isset($changes['daily'])){wp_clear_scheduled_hook('sg91_report');sg91_schedule();}
  }
  if (!isset($in['service_account'])) return rest_ensure_response(array('configured' => (bool) bazar_push_sa(), 'types' => bazar_push_types()));

  $sa = $in['service_account'];
  if (is_string($sa)) $sa = json_decode($sa, true);
  if (!is_array($sa) || (isset($sa['type']) && $sa['type'] !== 'service_account')) return bazar_push_err('فایل JSON حساب سرویس (Service Account) معتبر نیست.');
  foreach (array('project_id', 'client_email', 'private_key') as $k) {
    if (empty($sa[$k]) || !is_string($sa[$k])) return bazar_push_err('در فایل JSON فیلد ' . $k . ' پیدا نشد.');
  }
  if (strpos($sa['private_key'], 'BEGIN PRIVATE KEY') === false) return bazar_push_err('کلید خصوصی داخل فایل معتبر نیست.');
  $clean = array('type' => 'service_account', 'project_id' => $sa['project_id'], 'client_email' => $sa['client_email'], 'private_key' => $sa['private_key']);

  delete_transient('bazar_fcm_tok');
  $tok = bazar_push_fetch_token($clean);
  if (is_wp_error($tok)) return bazar_push_err('کلید پذیرفته نشد: ' . $tok->get_error_message(), 400, 'bazar_fcm_auth');
  update_option('bazar_fcm_sa', wp_json_encode($clean), false);
  set_transient('bazar_fcm_tok', $tok, 55 * MINUTE_IN_SECONDS);
  return rest_ensure_response(array('configured' => true, 'project_id' => (string) $clean['project_id'], 'types' => bazar_push_types()));
}

/* ------------------------------------------------------------ OAuth2 و ارسال */

function bazar_push_b64url($s) {
  return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

/** توکن دسترسی گوگل؛ رشته یا WP_Error. */
function bazar_push_fetch_token($sa) {
  if (!function_exists('openssl_sign')) return new WP_Error('no_openssl', 'افزونه‌ی openssl در PHP سرور فعال نیست.');
  $now = time();
  $head  = bazar_push_b64url(wp_json_encode(array('alg' => 'RS256', 'typ' => 'JWT')));
  $claim = bazar_push_b64url(wp_json_encode(array(
    'iss' => $sa['client_email'], 'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
    'aud' => 'https://oauth2.googleapis.com/token', 'iat' => $now, 'exp' => $now + 3600,
  )));
  $sig = '';
  if (!openssl_sign($head . '.' . $claim, $sig, $sa['private_key'], OPENSSL_ALGO_SHA256)) return new WP_Error('sign_failed', 'امضای JWT با کلید خصوصی انجام نشد.');
  $res = wp_remote_post('https://oauth2.googleapis.com/token', array(
    'timeout' => 10,
    'body'    => array('grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => $head . '.' . $claim . '.' . bazar_push_b64url($sig)),
  ));
  if (is_wp_error($res)) return new WP_Error('http', $res->get_error_message());
  $code = (int) wp_remote_retrieve_response_code($res);
  $j = json_decode(wp_remote_retrieve_body($res), true);
  if ($code !== 200 || !is_array($j) || empty($j['access_token'])) {
    $why = is_array($j) && !empty($j['error_description']) ? $j['error_description'] : ('HTTP ' . $code);
    return new WP_Error('oauth', $why);
  }
  return (string) $j['access_token'];
}

function bazar_push_token($sa) {
  $t = get_transient('bazar_fcm_tok');
  if (is_string($t) && $t !== '') return $t;
  $t = bazar_push_fetch_token($sa);
  if (!is_wp_error($t)) set_transient('bazar_fcm_tok', $t, 55 * MINUTE_IN_SECONDS);
  return $t;
}

/** ارسال به یک دستگاه؛ [ok, code, gone, err]. */
function bazar_push_send_one($sa, $bearer, $device, $title, $body, $data) {
  $tone=sg91_config()['sound'];
  $sale=$tone==='sale'&&in_array($data['type']??'',['order','test'],true)&&($data['status']??'processing')==='processing';
  $notice=['channel_id'=>$tone==='silent'?'sg91_quiet':($sale?'sg91_sale':'orders')];
  if($tone!=='silent')$notice['sound']=$sale?'sg91_sale':'default';
  $payload = array('message' => array(
    'token'        => $device,
    'notification' => array('title' => $title, 'body' => $body),
    'data'         => array_map('strval', $data),
    'android'      => array('priority' => 'HIGH', 'notification' => $notice),
  ));
  $res = wp_remote_post('https://fcm.googleapis.com/v1/projects/' . rawurlencode($sa['project_id']) . '/messages:send', array(
    'timeout' => 10,
    'headers' => array('Authorization' => 'Bearer ' . $bearer, 'Content-Type' => 'application/json; charset=utf-8'),
    'body'    => wp_json_encode($payload),
  ));
  if (is_wp_error($res)) return array('ok' => false, 'code' => 0, 'gone' => false, 'err' => $res->get_error_message());
  $code = (int) wp_remote_retrieve_response_code($res);
  if ($code === 200) return array('ok' => true, 'code' => 200, 'gone' => false, 'err' => '');
  $j = json_decode(wp_remote_retrieve_body($res), true);
  $msg = is_array($j) && !empty($j['error']['message']) ? (string) $j['error']['message'] : ('HTTP ' . $code);
  $gone = ($code === 404) || (strpos($msg, 'UNREGISTERED') !== false) || (strpos($msg, 'not a valid FCM registration token') !== false);
  return array('ok' => false, 'code' => $code, 'gone' => $gone, 'err' => $msg);
}

/** ارسال به همه‌ی دستگاه‌های مدیران؛ [sent, failed]. */
function bazar_push_deliver($title, $body, $data) {
  $sa = bazar_push_sa();
  if (!$sa) return array(0, 0);
  $users = get_users(array('role__in' => array('administrator', 'shop_manager'), 'meta_key' => 'bazar_fcm_tokens', 'fields' => 'ID'));
  if (!$users) return array(0, 0);
  $bearer = bazar_push_token($sa);
  if (is_wp_error($bearer)) return array(0, 1);
  $sent = 0; $failed = 0;
  foreach ($users as $uid) {
    if(!user_can($uid,'manage_woocommerce'))continue;
    if(($data['type']??'')==='review'&&!user_can($uid,'moderate_comments'))continue;
    if(in_array($data['type']??'',['stock','trade'],true)&&!user_can($uid,'edit_products'))continue;
    foreach (array_keys(bazar_push_user_tokens($uid)) as $device) {
      $r = bazar_push_send_one($sa, $bearer, $device, $title, $body, $data);
      if ($r['ok']) $sent++;
      else { $failed++; if ($r['gone']) bazar_push_remove_token($device); }
    }
  }
  return array($sent, $failed);
}

/* ------------------------------------------------------------ صف و رویدادها */

global $bazar_push_queue;
$bazar_push_queue = array();

function bazar_push_queue($type, $title, $body, $data) {
  global $bazar_push_queue;
  if (!apply_filters('bazar_push_enabled', true, $type)) return;
  $types = bazar_push_types();
  if (!sg91_allowed($type)) return;
  $bazar_push_queue[] = array($title, $body, array_merge(array('type' => $type), $data));
}

add_action('shutdown', 'bazar_push_flush');
function bazar_push_flush() {
  global $bazar_push_queue;
  if (empty($bazar_push_queue) || !bazar_push_sa()) return;
  if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); // مشتری منتظر ارسال نمی‌ماند
  foreach ($bazar_push_queue as $m) {
    try { $r=bazar_push_deliver($m[0], $m[1], $m[2]);update_option('sg91_last_push',['at'=>time(),'accepted'=>$r[0],'failed'=>$r[1]],false); } catch (Throwable $e) { /* اعلان نباید سفارش را خراب کند */ }
  }
  $bazar_push_queue = array();
}

add_action('woocommerce_order_status_changed', 'bazar_push_on_status', 20, 4);
function bazar_push_on_status($order_id, $from, $to, $order) {
  try {
    if (!in_array($to, array('processing', 'on-hold', 'bazar-request'), true)) return;
    if (!($order instanceof WC_Order)) $order = wc_get_order((int) $order_id);
    if (!($order instanceof WC_Order))return;
    if($order->get_meta('_sg91_sent_'.$to))return;
    $order->update_meta_data('_sg91_sent_'.$to, time());
    $order->save_meta_data();
    $name = trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name());
    $cur  = function_exists('get_woocommerce_currency_symbol') ? html_entity_decode(get_woocommerce_currency_symbol($order->get_currency()), ENT_QUOTES, 'UTF-8') : '';
    $title = $to === 'bazar-request' ? 'درخواست خرید جدید' : ($to === 'on-hold' ? 'سفارش جدید (در انتظار بررسی)' : 'سفارش در حال پردازش');
    $body  = '#' . $order->get_order_number() . ($name !== '' ? ' · ' . $name : '') . ' · ' . number_format_i18n((float) $order->get_total(), 0) . ' ' . $cur;
    bazar_push_queue('order', $title, $body, array('id' => (int) $order->get_id(), 'status' => $to));
  } catch (Throwable $e) { /* بی‌صدا */ }
}

add_action('comment_post', 'bazar_push_on_comment', 20, 2);
function bazar_push_on_comment($comment_id, $approved) {
  try {
    if ((string) $approved !== '0') return; // فقط دیدگاه‌های تأییدنشده
    $c = get_comment((int) $comment_id);
    if (!$c || $c->comment_type !== 'review' || get_post_type((int) $c->comment_post_ID) !== 'product') return;
    $rating = (int) get_comment_meta((int) $comment_id, 'rating', true);
    $prod = html_entity_decode(wp_strip_all_tags(get_the_title((int) $c->comment_post_ID)), ENT_QUOTES, 'UTF-8');
    bazar_push_queue('review', 'دیدگاه جدید منتظر تأیید', '«' . $prod . '» · ' . $c->comment_author . ($rating ? ' · ' . $rating . ' از ۵' : ''), array('id' => (int) $comment_id));
  } catch (Throwable $e) { /* بی‌صدا */ }
}

/* ------------------------------------------------------------ آزمایش */

function bazar_push_rest_test() {
  $sa = bazar_push_sa();
  if (!$sa) return bazar_push_err('ابتدا کلید Firebase را در تنظیمات اعلان ثبت کنید.', 409, 'bazar_not_configured');
  $tokens = array_keys(bazar_push_user_tokens(get_current_user_id()));
  if (!$tokens) return bazar_push_err('هیچ دستگاهی برای شما ثبت نشده است. اپ را روی گوشی باز کنید و اجازه‌ی اعلان بدهید.', 409, 'bazar_no_device');
  $bearer = bazar_push_token($sa);
  if (is_wp_error($bearer)) return bazar_push_err('گرفتن توکن گوگل انجام نشد: ' . $bearer->get_error_message(), 502, 'bazar_fcm_auth');
  $out = array();
  foreach ($tokens as $d) {
    $r = bazar_push_send_one($sa, $bearer, $d, 'اعلان آزمایشی', 'اگر این پیام را می‌بینید، اعلان‌ها درست کار می‌کنند.', array('type' => 'test'));
    if (!$r['ok'] && $r['gone']) bazar_push_remove_token($d);
    $out[] = array('device' => bazar_push_mask($d), 'ok' => $r['ok'], 'code' => $r['code'], 'error' => $r['err']);
  }
  return rest_ensure_response(array('results' => $out));
}
