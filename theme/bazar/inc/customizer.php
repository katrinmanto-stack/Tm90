<?php
/**
 * Customizer: کنترل‌ها از روی schema.json ساخته می‌شوند و در همان گزینه‌ی bazar_settings
 * ذخیره می‌شوند؛ پس اپ و پیشخوان وردپرس همیشه هماهنگ‌اند.
 * فیلدهای تصویری و دارای "store" (نام سایت، لوگو، آیکن) را خود وردپرس مدیریت می‌کند.
 */
if (!defined('ABSPATH')) exit;

add_action('customize_register', 'bazar_customize_register');

function bazar_customize_register($wp_customize) {
  $schema = bazar_schema();
  $labels = array();
  foreach ($schema['groups'] as $g) $labels[$g['id']] = $g['label'];

  $made = array();
  foreach ($schema['fields'] as $f) {
    $type = isset($f['type']) ? $f['type'] : 'text';
    $skip = array('studio', 'image', 'sections', 'benefits', 'banners', 'menu');
    if (!empty($f['store']) || in_array($type, $skip, true)) continue;

    $gid = $f['group'];
    $sec = 'bazar_' . $gid;
    if (!isset($made[$sec])) {
      $wp_customize->add_section($sec, array(
        'title'    => 'بازار: ' . (isset($labels[$gid]) ? $labels[$gid] : $gid),
        'priority' => 30,
      ));
      $made[$sec] = true;
    }

    $id = 'bazar_settings[' . $f['key'] . ']';
    $wp_customize->add_setting($id, array(
      'type'              => 'option',
      'default'           => bazar_default_of($f),
      'sanitize_callback' => function ($v) use ($f) { return bazar_clean($f, $v); },
    ));

    $args = array('label' => $f['label'], 'section' => $sec, 'settings' => $id);
    if (!empty($f['help'])) $args['description'] = $f['help'];

    if ($type === 'color') {
      $wp_customize->add_control(new WP_Customize_Color_Control($wp_customize, $id, $args));
      continue;
    }
    if ($type === 'toggle')   $args['type'] = 'checkbox';
    elseif ($type === 'textarea') $args['type'] = 'textarea';
    elseif ($type === 'number') {
      $args['type'] = 'number';
      $args['input_attrs'] = array('min' => isset($f['min']) ? $f['min'] : 0, 'max' => isset($f['max']) ? $f['max'] : 100, 'step' => isset($f['step']) ? $f['step'] : 1);
    } elseif ($type === 'select') {
      $args['type'] = 'select';
      $choices = array();
      foreach ($f['options'] as $o) $choices[(string) $o[0]] = $o[1];
      $args['choices'] = $choices;
    } else {
      $args['type'] = 'text';
    }
    $wp_customize->add_control($id, $args);
  }
}

add_action('customize_controls_enqueue_scripts',function(){
    $base=get_template_directory_uri().'/assets/';
    wp_enqueue_style('sg-prizes96',$base.'prizes96.css',[],BAZAR_V);
    wp_enqueue_script('sg-prizes96',$base.'prizes96.js',['customize-controls'],BAZAR_V,true);
    wp_enqueue_script('sg-prizes96-control',$base.'prizes-wp96.js',['sg-prizes96'],BAZAR_V,true);
    wp_localize_script('sg-prizes96-control','SG96WP',['url'=>rest_url('bazar/v1/products'),'nonce'=>wp_create_nonce('wp_rest')]);
});
