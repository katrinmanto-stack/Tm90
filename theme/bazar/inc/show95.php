<?php
defined('ABSPATH') || exit;
function bz95_style(){
    $k=bazar_opt('studio_style');
    return in_array($k,['focus95','market95','edit95'],true)?$k:'';
}
add_action('wp_enqueue_scripts',function(){
    $key=bz95_style();
    if(!$key)return;
    wp_enqueue_style('bz95',get_template_directory_uri().'/assets/show95.css',['bazar'],BAZAR_V);
    $color=sanitize_hex_color(bazar_opt($key.'_accent'));
    $font=bazar_opt($key.'_font')==='display'?'Lalezar,Vazirmatn,sans-serif':'Vazirmatn,sans-serif';
    if($color)wp_add_inline_style('bz95','body.sg-style-'.$key.'{--spot:'.$color.';--display95:'.$font.';}');
},35);
function bz95_show($key,$shop){
    if(!$key||!function_exists('wc_get_products'))return false;
    $ids=array_slice(array_values(array_unique(array_filter(array_map('absint',preg_split('/[،,\s]+/u',bazar_en_digits(bazar_opt($key.'_ids'))))))),0,6);
    $args=['status'=>'publish','limit'=>6,'orderby'=>'date','order'=>'DESC'];
    if($ids){$args['include']=$ids;$args['orderby']='include';}
    $list=[];
    foreach(wc_get_products($args) as $p){
        if($p->is_visible()&&$p->get_image_id()&&$p->is_in_stock()&&!post_password_required($p->get_id()))$list[$p->get_id()]=$p;
    }
    if(!$list)return false;
    if($ids)$list=array_filter(array_map(function($id)use($list){return $list[$id]??null;},$ids));
    $list=array_values($list);
    $limit=$key==='focus95'?1:($key==='edit95'?3:6);
    $title=bazar_opt($key.'_title');
    ?>
    <section class="wrap show95" aria-label="ویترین منتخب">
      <div class="s95-heading"><h2><?=esc_html($title)?></h2><a href="<?=esc_url($shop)?>">همه محصولات ←</a></div>
      <div class="s95-grid">
        <?php foreach(array_slice($list,0,$limit) as $i=>$p): ?>
        <a class="s95-item" href="<?=esc_url($p->get_permalink())?>">
          <div class="s95-img"><?=$p->get_image($key==='market95'?'woocommerce_thumbnail':'woocommerce_single',['loading'=>$i?'lazy':'eager','decoding'=>'async'])?></div>
          <div class="s95-caption"><small><?=esc_html($key==='edit95'?sprintf('%02d',$i+1):($p->is_on_sale()?'قیمت ویژه':'منتخب فروشگاه'))?></small>
          <h3><?=esc_html($p->get_name())?></h3>
          <div class="s95-cost"><?=wp_kses_post($p->get_price_html())?></div>
          <b>مشاهده محصول ←</b></div>
        </a>
        <?php endforeach; ?>
      </div>
    </section>
    <?php return true;
}
