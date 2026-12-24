<?php
defined('ABSPATH') || exit;

function bazar_studio_clean($list){
    $out=[];
    foreach(array_slice((array)$list,0,20) as $block){
        if(!is_array($block)) continue;
        $row=[];
        foreach(['kind'=>['campaign','products','latest','sale'],'position'=>['top','hero','categories','featured','promo','rows','benefits','bottom'],
            'device'=>['both','mobile','desktop'],'color'=>['night','sand','soft'],'columns'=>['4','3','2'],'small'=>['2','1']] as $key=>$choices){
            $value=(string)($block[$key]??'');
            $row[$key]=in_array($value,$choices,true)?$value:$choices[0];
        }
        foreach(['title'=>90,'text'=>400,'cta'=>40] as $k=>$max) $row[$k]=bazar_clean(['type'=>'text','max'=>$max],$block[$k]??'');
        $row['link']=bazar_clean(['type'=>'link'],$block['link']??'');
        $row['photo']=bazar_clean(['type'=>'image'],$block['photo']??0);
        $ids=preg_split('/[^0-9]+/',bazar_en_digits((string)($block['ids']??'')));
        $row['ids']=implode(',',array_slice(array_unique(array_filter(array_map('absint',$ids))),0,12));
        $row['on']=!empty($block['on']);
        foreach(['from','until'] as $k){
            $dt=(string)($block[$k]??'');
            $row[$k]=preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/D',$dt)?$dt:'';
        }
        $out[]=$row;
    }
    return $out;
}
function bazar_studio_at($position){
    static $blocks=null;
    if($blocks===null) $blocks=bazar_studio_clean(bazar_value('studio_blocks'));
    $now=wp_date('Y-m-d\TH:i');
    foreach ($blocks as $b){
        if(!$b['on'] || $position!==$b['position']) continue;
        if(!bazar_is_preview() && (($b['from'] && $now<$b['from']) || ($b['until'] && $now>=$b['until']))) continue;
        $campaign=$b['kind']==='campaign';
        if(!$campaign && (!function_exists('wc_get_product') || ($b['kind']==='products' && !$b['ids']))) continue;
        $class='wrap sg-block sg-'.$b['device'].' sg-'.$b['color'].' sg-cols-'.$b['columns'].' sg-small-'.$b['small'];
        echo '<section class="'.esc_attr($class.($campaign?' sg-campaign':'')).'"><div class="sg-intro">';
        if($b['title']) echo '<h2>'.esc_html($b['title']).'</h2>';
        if($b['text']) echo '<p>'.esc_html($b['text']).'</p>';
        if($b['cta'] && $b['link']) echo '<a class="btn btn-a" href="'.esc_url($b['link']).'">'.esc_html($b['cta']).'</a>';
        echo '</div>';
        if($campaign){
            if($b['photo']) echo wp_get_attachment_image($b['photo'],'large',false,['class'=>'sg-cover','decoding'=>'async','sizes'=>'(max-width:760px) calc(100vw - 32px), (max-width:1352px) 44vw, 580px']);
        } else {
            $args=$b['kind']==='products'?'ids="'.$b['ids'].'" orderby="post__in"':($b['kind']==='sale'?'on_sale="true"':'orderby="date" order="DESC"');
            echo do_shortcode('[products limit="12" columns="'.$b['columns'].'" '.$args.']');
        }
        echo '</section>';
    }
}
add_filter('body_class',function($classes){
    if (bazar_opt('studio_style') === 'aftab94') $classes[]='sg-style-sunrise';
    $classes[]='sg-style-'.sanitize_html_class(bazar_opt('studio_style'));
    return $classes;
});
