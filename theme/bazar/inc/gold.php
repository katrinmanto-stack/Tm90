<?php
/** ۴٫۲۹: پوسته‌ی طلایی — حالت تاریک، اسپلش، آمار. */
if (!defined('ABSPATH')) exit;

add_filter('body_class', function ($c) { if (bazar_on('gold_style')) $c[] = 'bz-gold'; return $c; });

add_action('wp_head', function () {
  if (bazar_on('gold_dark')) echo "<script>try{if(localStorage.getItem('bz_theme')==='dark')document.documentElement.setAttribute('data-theme','dark')}catch(e){}</script>\n";
}, 1);

function bazar_gold_theme_button() {
  if (bazar_on('gold_dark')) echo '<button type="button" class="ico bz-theme" aria-label="حالت تاریک و روشن">◐</button>';
}

add_action('wp_body_open', function () {
  if (!bazar_on('gold_splash')) return;
  echo '<div class="bz-splash" aria-hidden="true"><b>' . esc_html(get_bloginfo('name')) . '</b><span>' . esc_html(get_bloginfo('description')) . '</span></div>'
    . "<script>(function(s){try{if(sessionStorage.getItem('bz_sp'))s.remove();else sessionStorage.setItem('bz_sp','1')}catch(e){}})(document.currentScript.previousElementSibling)</script>";
});

add_action('get_footer', function () {
  if (!is_front_page()) return;
  $out = '';
  foreach (preg_split('/\R/u', trim(bazar_opt('gold_stats'))) as $line) {
    $c = array_map('trim', explode('|', $line));
    if (count($c) === 2 && $c[0] !== '') $out .= '<div class="bz-stat"><b>' . esc_html($c[0]) . '</b><span>' . esc_html($c[1]) . '</span></div>';
  }
  if ($out) echo '<section class="wrap bz-stats">' . $out . '</section>';
});

add_action('wp_head', function () {
  if (bazar_on('gold_style')) echo "<style>@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>\n";
});
