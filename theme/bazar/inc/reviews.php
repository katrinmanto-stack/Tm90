<?php
/**
 * دیدگاه‌های محصولات از اپ — namespace: bazar/v1
 *
 * GET    /reviews/meta        تعداد دیدگاه به تفکیک وضعیت (hold, approve, spam, trash)
 * GET    /reviews             فهرست (status=hold|approve|spam|trash|all، page)؛ ۲۰ تا در هر صفحه
 * POST   /reviews/{id}        تغییر وضعیت: {status: approve|hold|spam|trash}
 * POST   /reviews/{id}/reply  پاسخ مدیر: {text}
 * DELETE /reviews/{id}        اگر در زباله‌دان نبود به زباله‌دان می‌رود؛ اگر بود برای همیشه حذف می‌شود
 *
 * فقط دیدگاه‌های محصولات (post_type=product). دسترسی: moderate_comments.
 */
if (!defined('ABSPATH')) exit;

add_action('rest_api_init', 'bazar_rev_routes');
function bazar_rev_routes() {
  $ns = 'bazar/v1';
  register_rest_route($ns, '/reviews/meta', array(
    'methods' => 'GET', 'callback' => 'bazar_rev_rest_meta', 'permission_callback' => 'bazar_rev_can',
  ));
  register_rest_route($ns, '/reviews', array(
    'methods' => 'GET', 'callback' => 'bazar_rev_rest_list', 'permission_callback' => 'bazar_rev_can',
  ));
  register_rest_route($ns, '/reviews/(?P<id>\\d+)', array(
    array('methods' => 'POST, PUT, PATCH', 'callback' => 'bazar_rev_rest_status', 'permission_callback' => 'bazar_rev_can'),
    array('methods' => 'DELETE',           'callback' => 'bazar_rev_rest_delete', 'permission_callback' => 'bazar_rev_can'),
  ));
  register_rest_route($ns, '/reviews/(?P<id>\\d+)/reply', array(
    'methods' => 'POST', 'callback' => 'bazar_rev_rest_reply', 'permission_callback' => 'bazar_rev_can',
  ));
}

function bazar_rev_can() {
  return current_user_can('moderate_comments');
}

function bazar_rev_err($msg, $status = 400, $code = 'bazar_bad_request') {
  return new WP_Error($code, $msg, array('status' => $status));
}

function bazar_rev_body($req) {
  $in = $req->get_json_params();
  if (!is_array($in)) $in = $req->get_params();
  return is_array($in) ? $in : array();
}

/** دیدگاه واقعیِ یک محصول یا null. */
function bazar_rev_get($id) {
  $id = (int) $id;
  if ($id <= 0) return null;
  $c = get_comment($id);
  if (!$c || get_post_type((int) $c->comment_post_ID) !== 'product') return null;
  return $c;
}

function bazar_rev_status_of($c) {
  $s = wp_get_comment_status($c);
  $map = array('approved' => 'approve', 'unapproved' => 'hold', 'spam' => 'spam', 'trash' => 'trash');
  return isset($map[$s]) ? $map[$s] : 'hold';
}

function bazar_rev_ts($c) {
  return (int) strtotime($c->comment_date_gmt . ' UTC');
}

function bazar_rev_replies($id) {
  $out = array();
  $kids = get_comments(array('parent' => (int) $id, 'status' => 'approve', 'orderby' => 'comment_date_gmt', 'order' => 'ASC', 'number' => 20));
  foreach ((array) $kids as $k) {
    $out[] = array(
      'id' => (int) $k->comment_ID, 'author' => (string) $k->comment_author,
      'content' => wp_strip_all_tags((string) $k->comment_content), 'ts' => bazar_rev_ts($k),
    );
  }
  return $out;
}

function bazar_rev_present($c) {
  $pid = (int) $c->comment_post_ID;
  return array(
    'id'           => (int) $c->comment_ID,
    'product_id'   => $pid,
    'product_name' => html_entity_decode(wp_strip_all_tags(get_the_title($pid)), ENT_QUOTES, 'UTF-8'),
    'author'       => (string) $c->comment_author,
    'email'        => (string) $c->comment_author_email,
    'rating'       => (int) get_comment_meta((int) $c->comment_ID, 'rating', true),
    'verified'     => (bool) get_comment_meta((int) $c->comment_ID, 'verified', true),
    'content'      => wp_strip_all_tags((string) $c->comment_content),
    'status'       => bazar_rev_status_of($c),
    'ts'           => bazar_rev_ts($c),
    'replies'      => bazar_rev_replies($c->comment_ID),
  );
}

function bazar_rev_count($status) {
  return (int) get_comments(array('post_type' => 'product', 'type' => 'review', 'parent' => 0, 'status' => $status, 'count' => true));
}

function bazar_rev_rest_meta() {
  return rest_ensure_response(array('counts' => array(
    'hold' => bazar_rev_count('hold'), 'approve' => bazar_rev_count('approve'),
    'spam' => bazar_rev_count('spam'), 'trash' => bazar_rev_count('trash'),
  )));
}

function bazar_rev_rest_list($req) {
  $page = max(1, (int) $req->get_param('page'));
  $st   = (string) $req->get_param('status');
  if (!in_array($st, array('hold', 'approve', 'spam', 'trash', 'all'), true)) $st = 'all';
  $args = array('post_type' => 'product', 'type' => 'review', 'parent' => 0, 'status' => $st);
  $total = (int) get_comments(array_merge($args, array('count' => true)));
  $rows  = get_comments(array_merge($args, array(
    'number' => 20, 'offset' => ($page - 1) * 20, 'orderby' => 'comment_date_gmt', 'order' => 'DESC',
  )));
  $items = array();
  foreach ((array) $rows as $c) $items[] = bazar_rev_present($c);
  return rest_ensure_response(array('items' => $items, 'total' => $total, 'pages' => (int) ceil($total / 20), 'page' => $page));
}

function bazar_rev_rest_status($req) {
  $c = bazar_rev_get($req['id']);
  if (!$c) return bazar_rev_err('دیدگاه پیدا نشد.', 404, 'bazar_not_found');
  $in = bazar_rev_body($req);
  $st = isset($in['status']) ? (string) $in['status'] : '';
  if (!in_array($st, array('approve', 'hold', 'spam', 'trash'), true)) return bazar_rev_err('وضعیت باید approve، hold، spam یا trash باشد.');
  if (!current_user_can('edit_comment', (int) $c->comment_ID)) return bazar_rev_err('اجازه‌ی ویرایش این دیدگاه را ندارید.', 403, 'bazar_forbidden');
  if (!wp_set_comment_status((int) $c->comment_ID, $st)) return bazar_rev_err('تغییر وضعیت انجام نشد.', 400, 'bazar_save_failed');
  $fresh = get_comment((int) $c->comment_ID);
  return rest_ensure_response(bazar_rev_present($fresh ? $fresh : $c));
}

function bazar_rev_rest_reply($req) {
  $c = bazar_rev_get($req['id']);
  if (!$c) return bazar_rev_err('دیدگاه پیدا نشد.', 404, 'bazar_not_found');
  if (!current_user_can('edit_comment', (int) $c->comment_ID)) return bazar_rev_err('اجازه‌ی پاسخ به این دیدگاه را ندارید.', 403, 'bazar_forbidden');
  $in   = bazar_rev_body($req);
  $text = isset($in['text']) ? trim(sanitize_textarea_field(mb_substr((string) $in['text'], 0, 2000))) : '';
  if ($text === '') return bazar_rev_err('متن پاسخ خالی است.');
  $u = wp_get_current_user();
  $new = wp_insert_comment(array(
    'comment_post_ID'      => (int) $c->comment_post_ID,
    'comment_parent'       => (int) $c->comment_ID,
    'comment_content'      => $text,
    'comment_type'         => 'comment',
    'user_id'              => (int) $u->ID,
    'comment_author'       => (string) $u->display_name,
    'comment_author_email' => (string) $u->user_email,
    'comment_author_url'   => '',
    'comment_approved'     => 1,
  ));
  if (!$new) return bazar_rev_err('ثبت پاسخ انجام نشد.', 400, 'bazar_save_failed');
  $fresh = get_comment((int) $c->comment_ID);
  return rest_ensure_response(bazar_rev_present($fresh ? $fresh : $c));
}

function bazar_rev_rest_delete($req) {
  $c = bazar_rev_get($req['id']);
  if (!$c) return bazar_rev_err('دیدگاه پیدا نشد.', 404, 'bazar_not_found');
  if (!current_user_can('edit_comment', (int) $c->comment_ID)) return bazar_rev_err('اجازه‌ی حذف این دیدگاه را ندارید.', 403, 'bazar_forbidden');
  $id = (int) $c->comment_ID;
  $was_trash = (bazar_rev_status_of($c) === 'trash');
  $ok = $was_trash ? wp_delete_comment($id, true) : wp_trash_comment($id);
  if (!$ok) return bazar_rev_err('حذف دیدگاه انجام نشد.', 400, 'bazar_save_failed');
  return rest_ensure_response(array('id' => $id, 'deleted' => $was_trash, 'trashed' => !$was_trash));
}
