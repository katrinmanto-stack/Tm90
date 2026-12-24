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
?>
<div id="bz-sg-entry" class="bz-splash" aria-hidden="true" hidden>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="130 310 990 650" width="172" height="113" focusable="false">
<defs>
<linearGradient id="sgFold" x1="0%" y1="0%" x2="95%" y2="65%">
<stop stop-color="var(--sg-hi)"/><stop offset=".23" stop-color="var(--sg-accent)"/><stop offset=".48" stop-color="var(--sg-hi)"/><stop offset=".75" stop-color="var(--sg-accent)"/><stop offset="1" stop-color="var(--sg-low)"/>
</linearGradient>
<linearGradient id="sgFace" x1="0%" y1="85%" x2="100%" y2="13%">
<stop stop-color="var(--sg-accent)"/><stop offset=".18" stop-color="var(--sg-hi)"/><stop offset=".42" stop-color="var(--sg-accent)"/><stop offset=".57" stop-color="var(--sg-hi)"/><stop offset=".86" stop-color="var(--sg-accent)"/><stop offset="1" stop-color="var(--sg-hi)"/>
</linearGradient>
<linearGradient id="sgDepth" x1="30%" y1="100%" x2="80%" y2="0%">
<stop stop-color="var(--sg-accent)"/><stop offset=".42" stop-color="var(--sg-low)"/><stop offset=".67" stop-color="var(--sg-accent)"/><stop offset="1" stop-color="var(--sg-hi)"/>
</linearGradient>
<linearGradient id="sgBeam" x1="0%" y1="0%" x2="100%" y2="33%">
<stop stop-color="white" stop-opacity="0"/><stop offset=".52" stop-color="white" stop-opacity=".88"/><stop offset="1" stop-color="white" stop-opacity="0"/>
</linearGradient>
<clipPath id="sgCut"><path d="M578 695C602 498 675 370 845 371Q983 368 1045 474Q1050 485 1041 494L990 557Q981 567 975 551C937 458 744 451 708 592C671 725 772 840 894 757L968 805C883 935 611 937 578 695Z"/><path d="M548 601C634 494 698 367 848 371C943 371 1016 417 1045 475C976 406 839 444 762 547C704 624 641 732 586 805L527 742Z"/><path d="M689 637C709 821 904 847 934 675L1047 651C1044 805 971 894 836 894C692 894 604 803 594 712Z"/><path d="M787 674L825 599Q831 588 844 588H1012Q1066 585 1050 637L1039 728C1037 701 1004 691 974 691H795Q779 691 787 674Z"/><path d="M193 590C174 450 284 369 431 371Q575 369 629 484L585 541Q578 551 567 539C499 450 303 464 312 515L322 628Z"/><path d="M193 586C199 533 293 460 389 476C286 473 276 540 421 566L527 590L487 680Z"/><path d="M481 680C518 795 306 829 244 706L189 776Q180 789 191 800C255 883 419 925 528 866L593 738Z"/><path d="M193 558C212 627 441 554 574 640C691 757 578 891 402 894C313 894 223 858 186 796Q181 788 189 778L242 710Q248 700 256 715C310 812 506 804 481 707C447 644 195 727 193 558Z"/></clipPath></defs>
<g stroke="var(--sg-hi)" stroke-opacity=".6" stroke-width="2" stroke-linejoin="round">
<g class="sg-east"><path fill="url(#sgDepth)" d="M578 695C602 498 675 370 845 371Q983 368 1045 474Q1050 485 1041 494L990 557Q981 567 975 551C937 458 744 451 708 592C671 725 772 840 894 757L968 805C883 935 611 937 578 695Z"/>
<path fill="url(#sgFace)" d="M548 601C634 494 698 367 848 371C943 371 1016 417 1045 475C976 406 839 444 762 547C704 624 641 732 586 805L527 742Z"/>
<path fill="url(#sgFold)" d="M689 637C709 821 904 847 934 675L1047 651C1044 805 971 894 836 894C692 894 604 803 594 712Z"/>
<path fill="url(#sgFace)" d="M787 674L825 599Q831 588 844 588H1012Q1066 585 1050 637L1039 728C1037 701 1004 691 974 691H795Q779 691 787 674Z"/>
</g><g class="sg-west"><path fill="url(#sgFold)" d="M193 590C174 450 284 369 431 371Q575 369 629 484L585 541Q578 551 567 539C499 450 303 464 312 515L322 628Z"/>
<path fill="url(#sgDepth)" d="M193 586C199 533 293 460 389 476C286 473 276 540 421 566L527 590L487 680Z"/>
<path fill="url(#sgDepth)" d="M481 680C518 795 306 829 244 706L189 776Q180 789 191 800C255 883 419 925 528 866L593 738Z"/>
<path fill="url(#sgFace)" d="M193 558C212 627 441 554 574 640C691 757 578 891 402 894C313 894 223 858 186 796Q181 788 189 778L242 710Q248 700 256 715C310 812 506 804 481 707C447 644 195 727 193 558Z"/>
</g></g>
<g clip-path="url(#sgCut)"><path class="sg-shine" fill="url(#sgBeam)" d="M-200 300H155L-65 960H-420Z"/></g>
<path class="sg-star" fill="var(--sg-hi)" d="M966 308Q968 392 1043 396Q969 399 966 482Q961 400 888 396Q961 393 966 308Z"/>
</svg><span class="bz-sg-motto" dir="rtl" lang="fa">طلوع یک اعتماد طلایی</span><i></i></div>
<script>
(function(el){
 if(!el)return;
 try{
  if(document.visibilityState==='hidden'||window.matchMedia('(prefers-reduced-motion: reduce)').matches||sessionStorage.getItem('bz_sg10')){el.remove();return}
  sessionStorage.setItem('bz_sg10','1');
 }catch(e){el.remove();return}
 function end(){el.remove();['pointerdown','keydown','wheel','touchstart','pagehide'].forEach(function(ev){window.removeEventListener(ev,end,true)})}
 setTimeout(end,1500);
 ['pointerdown','keydown','wheel','touchstart','pagehide'].forEach(function(ev){window.addEventListener(ev,end,{capture:true,passive:true})});
 el.hidden=false;
})(document.getElementById('bz-sg-entry'));
</script>
<?php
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
