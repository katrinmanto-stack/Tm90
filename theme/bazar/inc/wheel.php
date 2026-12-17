<?php
/** گردونه‌ی شانس (۴٫۲۷): قرعه‌کشی سمت سرور، کوپن یک‌بارمصرف، سقف روزانه. */
if (!defined('ABSPATH')) exit;

function bazar_wheel_num($v) {
  if (function_exists('bazar_en_digits')) $v = bazar_en_digits($v);
  return preg_replace('/\D+/', '', (string) $v);
}

function bazar_wheel_prizes() {
  $types = array('درصد' => 'percent', 'مبلغ' => 'fixed', 'ارسال' => 'free_ship', 'پوچ' => 'none');
  $out = array();
  foreach (preg_split('/\R/u', bazar_opt('wheel_prizes')) as $line) {
    $c = array_map('trim', explode('|', $line));
    if (count($c) !== 4 || !isset($types[$c[1]])) continue;
    $out[] = array('label' => $c[0], 'type' => $types[$c[1]], 'amount' => (int) bazar_wheel_num($c[2]), 'weight' => (int) bazar_wheel_num($c[3]));
  }
  return array_slice($out, 0, 8);
}

function bazar_wheel_active() {
  return bazar_on('wheel_on') && class_exists('WC_Coupon') && wc_coupons_enabled() && count(bazar_wheel_prizes()) > 1;
}

function bazar_wheel_err($msg, $status = 429) { return new WP_Error('bazar_wheel', $msg, array('status' => $status)); }

add_action('rest_api_init', function () {
  register_rest_route('bazar/v1', '/wheel/spin', array('methods' => 'POST', 'permission_callback' => '__return_true', 'callback' => 'bazar_wheel_spin'));
});

/* قفل دیتابیس: درخواست‌های هم‌زمان نمی‌توانند از سقف‌ها رد شوند. */
function bazar_wheel_spin($req) {
  global $wpdb;
  if (!bazar_wheel_active()) return bazar_wheel_err('گردونه فعال نیست.', 403);
  $lock = $wpdb->prefix . 'bazar_wheel';
  if (!$wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock))) return bazar_wheel_err('کمی بعد دوباره امتحان کنید.');
  try { return bazar_wheel_draw($req); }
  finally { $wpdb->query($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock)); }
}

function bazar_wheel_draw($req) {
  $mobile = bazar_wheel_num($req->get_param('mobile'));
  if (!preg_match('/^09\d{9}$/', $mobile)) return bazar_wheel_err('شماره موبایل را درست وارد کنید.', 400);

  $ip = 'bzw_ip_' . md5(WC_Geolocation::get_ip_address());
  $tries = (int) get_transient($ip);
  if ($tries >= 10) return bazar_wheel_err('تعداد تلاش امروز تمام شده است.');
  set_transient($ip, $tries + 1, DAY_IN_SECONDS);

  $secret = trim(bazar_opt('wheel_secret'));
  if ($secret !== '' && mb_strtolower(trim((string) $req->get_param('secret'))) !== mb_strtolower($secret)) return bazar_wheel_err('کد مخفی درست نیست.', 400);

  $user = 'bzw_m_' . md5($mobile);
  if (get_transient($user)) return bazar_wheel_err('این شماره قبلاً گردونه را چرخانده است.');
  $day = 'bzw_day_' . wp_date('Ymd');
  $count = (int) get_transient($day);
  if ($count >= max(1, (int) bazar_value('wheel_cap'))) return bazar_wheel_err('جایزه‌های امروز تمام شد؛ فردا سر بزنید.');

  $prizes = bazar_wheel_prizes();
  $r = wp_rand(1, max(1, array_sum(array_column($prizes, 'weight'))));
  $pick = 0;
  foreach ($prizes as $i => $p) { $r -= $p['weight']; if ($r <= 0) { $pick = $i; break; } }
  $win = $prizes[$pick];
  set_transient($user, 1, 30 * DAY_IN_SECONDS);
  $res = array('index' => $pick, 'step' => 360 / count($prizes), 'label' => $win['label'], 'code' => '', 'expires' => 0);
  if ($win['type'] === 'none') return $res;

  set_transient($day, $count + 1, DAY_IN_SECONDS);
  $exp = time() + max(1, (int) bazar_value('wheel_hours')) * HOUR_IN_SECONDS;
  $c = new WC_Coupon();
  $c->set_code('BZ-' . strtoupper(wp_generate_password(8, false)));
  $c->set_discount_type($win['type'] === 'percent' ? 'percent' : 'fixed_cart');
  $c->set_amount($win['type'] === 'percent' ? min(90, $win['amount']) : ($win['type'] === 'fixed' ? $win['amount'] : 0));
  $c->set_usage_limit(1);
  $c->set_individual_use(true);
  $c->set_date_expires($exp);
  $min = (int) bazar_wheel_num(bazar_opt('wheel_min_cart'));
  if ($min > 0) $c->set_minimum_amount($min);
  $c->set_description('گردونه: ' . $win['label'] . ' | ' . $mobile);
  if ($win['type'] === 'free_ship') $c->update_meta_data('_bazar_wheel_free_ship', '1');
  $c->save();
  $res['code'] = $c->get_code();
  $res['expires'] = $exp;
  return $res;
}

function bazar_wheel_has_free_ship() {
  foreach (WC()->cart->get_applied_coupons() as $code) {
    $c = new WC_Coupon($code);
    if ($c->get_meta('_bazar_wheel_free_ship') === '1') return true;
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

add_action('wp_footer', function () {
  if (!bazar_wheel_active() || is_checkout()) return;
  $prizes = bazar_wheel_prizes();
  $step = 360 / count($prizes);
  $cols = array('var(--brand)', 'var(--accent)', 'var(--brand-d)', 'var(--brand-l)');
  $stops = array();
  $labels = '';
  foreach ($prizes as $i => $p) {
    $stops[] = $cols[$i % 4] . ' ' . ($i * $step) . 'deg ' . (($i + 1) * $step) . 'deg';
    $labels .= '<span style="transform:rotate(' . ($i * $step) . 'deg);color:' . ($i % 2 ? 'var(--ink)' : '#fff') . '">' . esc_html($p['label']) . '</span>';
  }
  $link = bazar_opt('wheel_social_url');
  echo '<button type="button" class="bz-wfab" style="' . (bazar_opt('float_pos') === 'right' ? 'left' : 'right') . ':18px">🎁 شانس</button>'
    . '<dialog class="bz-wm" data-cart="' . esc_url(wc_get_cart_url()) . '" data-spin="' . esc_url(rest_url('bazar/v1/wheel/spin')) . '">'
    . '<form method="dialog"><button class="bz-wx" aria-label="بستن">×</button></form><h3>' . esc_html(bazar_opt('wheel_title')) . '</h3>'
    . '<div class="bz-wstage"><div class="bz-wrot" style="background:conic-gradient(from ' . (-$step / 2) . 'deg,' . implode(',', $stops) . ')">' . $labels . '</div></div>'
    . '<form class="bz-wform"><input name="mobile" inputmode="tel" placeholder="شماره موبایل" required>'
    . (trim(bazar_opt('wheel_secret')) !== '' ? '<input name="secret" placeholder="کد مخفی پیج" required>' : '')
    . '<button class="btn">بچرخان</button></form><p class="bz-wmsg" role="status"></p>'
    . ($link ? '<a href="' . esc_url($link) . '" target="_blank" rel="noopener">صفحه‌ی ما را دنبال کنید</a>' : '')
    . '</dialog>';
});
