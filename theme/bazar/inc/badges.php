<?php
/**
 * نمادهای اعتماد پایین سایت (اینماد، ساماندهی، و …) — قالب ۴٫۲۰.
 * فروشنده کد HTML نماد را از سایت اینماد/ساماندهی کپی و در اپ (هدر و فوتر ← کد نمادهای اعتماد) پیست می‌کند.
 * قالب فقط «لینک + تصویر» هر نماد را بیرون می‌کشد، خودش دوباره می‌سازد و بقیه‌ی کد (اسکریپت، onclick، استایل) دور ریخته می‌شود.
 *  - فقط آدرس https و فقط تگ‌های <a> و <img>
 *  - referrerpolicy="origin" روی هر دو (اینماد از روی همین، دامنه‌ی ثبت‌شده را تأیید می‌کند)
 * کدهایی که فقط <script> هستند پشتیبانی نمی‌شوند (اپ هشدار می‌دهد).
 */
if (!defined('ABSPATH')) exit;

/** هنگام ذخیره: فقط <a> و <img> با آدرس https می‌ماند؛ اسکریپت، onclick و بقیه حذف می‌شود */
function bazar_kses_badges($html) {
  $html = preg_replace('#<script\b[^>]*>.*?</script>#is', '', (string) $html);
  return trim(wp_kses($html, array(
    'a'   => array('href' => true, 'target' => true, 'rel' => true, 'referrerpolicy' => true, 'id' => true),
    'img' => array('src' => true, 'alt' => true, 'id' => true, 'referrerpolicy' => true, 'width' => true, 'height' => true),
  ), array('https')));
}

/** اگر افزونه‌ی DOM نبود: همان کار با عبارت منظم (لینک + اولین تصویر داخلش) */
function bazar_badges_parse_regex($html) {
  $out = array(); $seen = array();
  $dec = function ($x) { return html_entity_decode((string) $x, ENT_QUOTES, 'UTF-8'); };
  if (preg_match_all('#<a\b[^>]*\bhref\s*=\s*([\'"])(.*?)\1[^>]*>\s*<img\b([^>]*)>#is', $html, $m, PREG_SET_ORDER)) {
    foreach ($m as $x) {
      $src = preg_match('#\bsrc\s*=\s*([\'"])(.*?)\1#is', $x[3], $s) ? trim($dec($s[2])) : '';
      $alt = preg_match('#\balt\s*=\s*([\'"])(.*?)\1#is', $x[3], $a) ? sanitize_text_field($dec($a[2])) : '';
      $href = trim($dec($x[2]));
      if (!preg_match('#^https://#i', $src) || isset($seen[$src])) continue;
      $seen[$src] = true;
      $out[] = array('href' => preg_match('#^https://#i', $href) ? esc_url_raw($href) : '', 'src' => esc_url_raw($src), 'alt' => mb_substr($alt, 0, 80));
    }
  }
  return array_slice($out, 0, 6);
}

/** [ ['href' => ..., 'src' => ..., 'alt' => ...], … ] از متن پیست‌شده (حداکثر ۶) */
function bazar_badges_parse($html) {
  $html = (string) $html;
  if (trim($html) === '') return array();
  $html = preg_replace('#<script\b[^>]*>.*?</script>#is', '', $html);
  if (!class_exists('DOMDocument')) return bazar_badges_parse_regex($html);
  $prev = libxml_use_internal_errors(true);
  $doc = new DOMDocument();
  $doc->loadHTML('<?xml encoding="utf-8" ?><div>' . $html . '</div>');
  libxml_clear_errors();
  libxml_use_internal_errors($prev);
  $out = array();
  $seen = array();
  $take = function ($img, $href) use (&$out, &$seen) {
    $src = trim((string) $img->getAttribute('src'));
    $src = preg_match('#^https://#i', $src) ? esc_url_raw($src) : '';
    if ($src === '' || isset($seen[$src])) return;
    $h = trim((string) $href);
    $h = preg_match('#^https://#i', $h) ? esc_url_raw($h) : '';
    $alt = trim(sanitize_text_field((string) $img->getAttribute('alt')));
    $seen[$src] = true;
    $out[] = array('href' => $h, 'src' => $src, 'alt' => mb_substr($alt, 0, 80));
  };
  foreach ($doc->getElementsByTagName('a') as $a) {
    foreach ($a->getElementsByTagName('img') as $img) { $take($img, $a->getAttribute('href')); break; }
  }
  foreach ($doc->getElementsByTagName('img') as $img) { // تصویر بدون لینک
    $p = $img->parentNode;
    if ($p && strtolower($p->nodeName) === 'a') continue;
    $take($img, '');
  }
  return array_slice($out, 0, 6);
}

function bazar_badges_html() {
  $list = bazar_badges_parse(function_exists('bazar_opt') ? bazar_opt('trust_code') : '');
  if (!$list) return '';
  $out = '';
  foreach ($list as $b) {
    $alt = $b['alt'] !== '' ? $b['alt'] : 'نماد اعتماد';
    $img = '<img src="' . esc_url($b['src']) . '" alt="' . esc_attr($alt) . '" loading="lazy" decoding="async" referrerpolicy="origin">';
    $out .= '<li>' . ($b['href'] !== '' ? '<a href="' . esc_url($b['href']) . '" target="_blank" rel="noopener" referrerpolicy="origin" aria-label="' . esc_attr($alt) . '">' . $img . '</a>' : $img) . '</li>';
  }
  $title = function_exists('bazar_or') ? bazar_or('foot_trust_title', '') : '';
  return '<div class="wrap ft-trust">' . ($title !== '' ? '<h3>' . esc_html($title) . '</h3>' : '') . '<ul>' . $out . '</ul></div>';
}
