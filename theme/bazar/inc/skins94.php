<?php
defined('ABSPATH') || exit;
function bz94_skins(){
    $fields=bazar_fields();
    return array_column($fields['studio_style']['options'],1,0);
}
add_action('admin_menu',function(){
    add_theme_page('طرح‌های بازار','طرح‌های بازار','edit_theme_options','bazar-designs','bz94_picker');
});
add_action('admin_post_bz94_choose',function(){
    if(!current_user_can('edit_theme_options'))wp_die('دسترسی ندارید.');
    check_admin_referer('bz94_choose');
    $style=sanitize_key(wp_unslash($_POST['design']??''));
    if(!isset(bz94_skins()[$style]))wp_die('طرح نامعتبر');
    if(isset($_POST['preview94'])){
        $token=wp_generate_password(20,false);
        set_transient('bazar_prev_'.$token,['studio_style'=>$style],1800);
        wp_safe_redirect(add_query_arg('bazar_preview',$token,home_url('/')));
        exit;
    }
    bazar_save(['studio_style'=>$style]);
    wp_safe_redirect(admin_url('themes.php?page=bazar-designs'));
    exit;
});
function bz94_picker(){
    $active=bazar_opt('studio_style');
    $captions=['focus95'=>'نمای تک‌محصولی','market95'=>'شبکه چندمحصولی','edit95'=>'چیدمان مجله‌ای','aftab94'=>'تخفیف‌های طلایی، پرفروش‌های سرخابی و نوار خرید شناور','gallery94'=>'دسته‌های افقی، قاب قوسی و کارت‌های کرم و سبز','pulse94'=>'زمینه تیره، شبکه دسته‌ها و ویترین بنفش و لیمویی','sunrise'=>'نسخه قبلی آفتاب با چیدمان کشویی'];
    ?>
    <div class="wrap" dir="rtl">
      <h1>طرح‌های بازار</h1>
      <p>پیش‌نمایش صفحه اول در برگه تازه باز می‌شود. برای تغییر ظاهر فروشگاه «فعال‌سازی» را بزنید.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,265px),1fr));gap:16px;max-width:1180px">
      <?php foreach(bz94_skins() as $key=>$name): ?>
        <form action="<?=esc_url(admin_url('admin-post.php'))?>" method="post" style="border:2px solid <?=$key===$active?'#128052':'#ddd'?>;border-radius:16px;padding:15px;background:white">
          <input type="hidden" name="action" value="bz94_choose">
          <input type="hidden" name="design" value="<?=esc_attr($key)?>">
          <input type="hidden" name="_wpnonce" value="<?=esc_attr(wp_create_nonce('bz94_choose'))?>">
          <?php if(in_array($key,['aftab94','gallery94','pulse94','focus95','edit95','market95'],true)): ?>
          <img style="width:100%;border-radius:10px" src="<?=esc_url(get_template_directory_uri().'/assets/'.$key.'.svg')?>" alt="نمای شماتیک">
          <?php endif; ?>
          <h2><?=esc_html($name)?> <?=$key===$active?'✓ فعال':''?></h2>
          <p><?=esc_html($captions[$key]??'')?></p>
          <button class="button" type="submit" name="preview94" value="1" formtarget="_blank">پیش‌نمایش</button>
          <?php if($key!==$active): ?><button class="button button-primary" type="submit">فعال‌سازی</button><?php endif;?>
        </form>
      <?php endforeach; ?>
      </div>
    </div>
    <?php
}
