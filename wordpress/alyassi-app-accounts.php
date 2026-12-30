<?php
/**
 * Plugin Name: Alyassi App – Accounts & land submissions
 * Description: App accounts (email/password or Google), land submissions from the app saved as pending «lands» posts, admin approval, and the approved list for the app.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const OAY_ACC_ORIGINS = array( 'https://hamadasf.github.io', 'https://localhost', 'http://localhost', 'capacitor://localhost' );
const OAY_ACC_SCHEME  = 'com.omaralyassi.realestate';
const OAY_FEATURE_COST = 70;   // points to feature a land
const OAY_VERIFY_BONUS = 500;  // points given when an office's account is verified
/** Featuring packages (points, days). «slider» also features the land and puts it in the home screen's slider. */
const OAY_PACKAGES = array(
	'week'   => array( 'pts' => 70,  'days' => 7,  'name' => 'تمييز أسبوع',   'desc' => 'يظهر أولاً في القوائم مع شارة «مميز» لمدة 7 أيام' ),
	'month'  => array( 'pts' => 220, 'days' => 30, 'name' => 'تمييز شهر',     'desc' => 'يظهر أولاً في القوائم مع شارة «مميز» لمدة 30 يوماً — توفير 20%' ),
	'slider' => array( 'pts' => 150, 'days' => 7,  'name' => 'السلايدر الرئيسي', 'desc' => 'يظهر في سلايدر الصفحة الرئيسية + تمييز لمدة 7 أيام' ),
);
function oay_packages_out() { $o = array(); foreach ( OAY_PACKAGES as $k => $v ) { $o[] = array( 'id' => $k ) + $v; } return $o; }
function oay_feat_until( $pid ) { return (int) get_post_meta( $pid, '_oay_featured_until', true ); }
function oay_is_featured( $pid ) { if ( ! get_post_meta( $pid, '_oay_featured', true ) ) { return false; } $u = oay_feat_until( $pid ); return ! $u || $u > time() * 1000; }
function oay_in_slider( $pid ) { return (int) get_post_meta( $pid, '_oay_slider_until', true ) > time() * 1000; }
/** Adds a package to a land (time is added on top of any featuring it still has). */
function oay_apply_package( $pid, $pkg ) {
	$d = OAY_PACKAGES[ $pkg ]['days'] * DAY_IN_SECONDS * 1000; $now = time() * 1000;
	$cur = oay_is_featured( $pid ) ? oay_feat_until( $pid ) : 0;
	if ( get_post_meta( $pid, '_oay_featured', true ) && ! oay_feat_until( $pid ) ) { $cur = 0; }   // permanent (set by the office): leave it permanent
	if ( ! ( get_post_meta( $pid, '_oay_featured', true ) && ! oay_feat_until( $pid ) ) ) { update_post_meta( $pid, '_oay_featured_until', max( $cur, $now ) + $d ); }
	update_post_meta( $pid, '_oay_featured', 1 );
	if ( 'slider' === $pkg ) { update_post_meta( $pid, '_oay_slider_until', max( (int) get_post_meta( $pid, '_oay_slider_until', true ), $now ) + $d ); }
	$log = (array) get_post_meta( $pid, '_oay_pkg_log', true ); $log[] = array( 'pkg' => $pkg, 't' => $now ); update_post_meta( $pid, '_oay_pkg_log', array_slice( $log, -20 ) );
}

/* ---------------- helpers ---------------- */
function oay_acc_cors() {
	$o = isset( $_SERVER['HTTP_ORIGIN'] ) ? $_SERVER['HTTP_ORIGIN'] : '';
	if ( in_array( $o, OAY_ACC_ORIGINS, true ) ) { header( 'Access-Control-Allow-Origin: ' . $o ); header( 'Vary: Origin' ); }
	if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'OPTIONS' === $_SERVER['REQUEST_METHOD'] ) {
		header( 'Access-Control-Allow-Methods: POST, GET, OPTIONS' ); header( 'Access-Control-Allow-Headers: Content-Type' ); exit;
	}
	nocache_headers();
}
/** Request body: JSON sent as text/plain (a "simple" request, no CORS preflight). */
function oay_acc_in() {
	static $in = null;
	if ( null === $in ) { $raw = file_get_contents( 'php://input' ); $in = json_decode( $raw ? $raw : '{}', true ); if ( ! is_array( $in ) ) { $in = array(); } }
	return $in;
}
function oay_acc_arg( $k, $max = 500 ) { $in = oay_acc_in(); return isset( $in[ $k ] ) && is_scalar( $in[ $k ] ) ? mb_substr( trim( (string) $in[ $k ] ), 0, $max ) : ''; }
function oay_acc_err( $msg, $code = 400 ) { wp_send_json( array( 'ok' => false, 'error' => $msg ), $code ); }
function oay_acc_ok( $data = array() ) { wp_send_json( array( 'ok' => true ) + $data ); }

/** Simple per-IP limit for login / register attempts. */
function oay_acc_limit( $what, $max ) {
	$ip  = isset( $_SERVER['REMOTE_ADDR'] ) ? $_SERVER['REMOTE_ADDR'] : '';
	$key = 'oay_rl_' . $what . '_' . md5( $ip );
	$n   = (int) get_transient( $key );
	if ( $n >= $max ) { oay_acc_err( 'محاولات كثيرة — حاول بعد قليل', 429 ); }
	set_transient( $key, $n + 1, 15 * MINUTE_IN_SECONDS );
}

/* ---------------- app tokens (stored hashed in user meta) ---------------- */
function oay_acc_issue_token( $uid ) {
	do_action( 'oay_signed_in', (int) $uid );   // «آخر دخول» in the team activity (alyassi-app-team.php)
	$tok  = bin2hex( random_bytes( 24 ) );
	$list = (array) get_user_meta( $uid, 'oay_app_tokens', true );
	$list = array_slice( array_filter( $list, 'is_array' ), -9 );
	$list[] = array( 'h' => hash( 'sha256', $tok ), 't' => time() );
	update_user_meta( $uid, 'oay_app_tokens', $list );
	return $uid . '.' . $tok;
}
function oay_acc_user_from_token( $token ) {
	if ( ! preg_match( '/^(\d+)\.([a-f0-9]{48})$/', (string) $token, $m ) ) { return null; }
	$list = (array) get_user_meta( (int) $m[1], 'oay_app_tokens', true );
	$h    = hash( 'sha256', $m[2] );
	if ( get_user_meta( (int) $m[1], 'oay_banned', true ) ) { return null; }
	foreach ( $list as $e ) { if ( is_array( $e ) && isset( $e['h'] ) && hash_equals( $e['h'], $h ) ) { return get_userdata( (int) $m[1] ); } }
	// not found: read the tokens again past the object cache (a sign-in a second ago may not have reached this worker's cache yet)
	wp_cache_delete( (int) $m[1], 'user_meta' );
	global $wpdb;
	$raw = $wpdb->get_var( $wpdb->prepare( "SELECT meta_value FROM {$wpdb->usermeta} WHERE user_id = %d AND meta_key = 'oay_app_tokens' LIMIT 1", (int) $m[1] ) );
	foreach ( (array) maybe_unserialize( $raw ) as $e ) { if ( is_array( $e ) && isset( $e['h'] ) && hash_equals( $e['h'], $h ) ) { return get_userdata( (int) $m[1] ); } }
	return null;
}
function oay_acc_need_user() {
	$u = oay_acc_user_from_token( oay_acc_arg( 'token', 120 ) );
	if ( ! $u ) { oay_acc_err( 'انتهت الجلسة — سجّل الدخول مرة أخرى', 401 ); }
	$now = time(); if ( $now - (int) get_user_meta( $u->ID, 'oay_seen', true ) > 20 ) { update_user_meta( $u->ID, 'oay_seen', $now ); }
	return $u;
}
/* ---------------- presence: «متصل الآن» while the app is open (it checks in every ~40 s) ---------------- */
const OAY_ONLINE_SECS = 75;
function oay_seen_ms( $uid ) { return (int) get_user_meta( $uid, 'oay_seen', true ) * 1000; }
function oay_is_online( $uid ) { return time() - (int) get_user_meta( $uid, 'oay_seen', true ) < OAY_ONLINE_SECS; }
/** The office counts as online when any of its admins is. */
function oay_office_seen() { $m = 0; foreach ( get_users( array( 'capability' => 'manage_options', 'fields' => 'ID' ) ) as $a ) { $m = max( $m, oay_seen_ms( $a ) ); } return $m; }
function oay_online_count() {
	return count( get_users( array( 'fields' => 'ID', 'number' => 500, 'meta_query' => array( array( 'key' => 'oay_seen', 'value' => time() - OAY_ONLINE_SECS, 'compare' => '>', 'type' => 'NUMERIC' ) ) ) ) );
}
/** Phone numbers are not allowed in chats (Arabic digits included) — contact goes through the office. */
function oay_no_phones( $t ) {
	return preg_replace( '/(?:\+|00)?[0-9٠-٩۰-۹](?:[\s\-().\/]*[0-9٠-٩۰-۹]){8,}/u', '📵 [رقم محذوف]', $t );
}
function oay_acc_is_admin( $u ) { return $u && user_can( $u, 'manage_options' ); }
/* ---------------- staff: members the office gives some of its powers ---------------- */
const OAY_STAFF_PERMS = array( 'chats' => 'الرد على المحادثات', 'leads' => 'متابعة العملاء وسجل التواصل', 'viewings' => 'مواعيد المعاينة', 'listings' => 'مراجعة الإعلانات وطلبات الشراء', 'news' => 'الأخبار والدليل', 'push' => 'الإشعارات الموجّهة', 'report' => 'التقرير الأسبوعي', 'payplan' => 'إرسال خطة السداد', 'design' => 'تصميم البوستات', 'owners' => 'رؤية اسم مالك الأرض', 'plots' => 'إضافة / تعديل القطع (الحالة والسعر والدفعات)' );
/** the post designer's templates; a member with «تصميم البوستات» designs in the ones the office chose for them (none chosen: قالب عمر الياسي) */
const OAY_TPLS = array( 'co' => 'قالب الشركة', 'gr' => 'قالب عبادة', 'aya' => 'قالب أمل', 'ayk' => 'قالب آية كامل', 'oy' => 'قالب عمر الياسي', 'ar' => 'قالب عبد الرحمن', 'wr' => 'قالب لين واتس أب', 'wi' => 'قالب لين إنستجرام', 'bh' => 'قالب نهيان الياسي', 'bw' => 'قالب نهيان واتس أب', 'sm' => 'قالب سمر إنستجرام', 'sg' => 'قالب سمر الذهبي' );
function oay_user_tpls( $uid ) { $t = get_user_meta( $uid, 'oay_tpl', true ); if ( is_array( $t ) ) { $t = array_unique( array_map( function ( $k ) { return 'pk' === $k ? 'aya' : $k; }, $t ) ); }   // the old Aya template → her new one
	$t = is_array( $t ) ? array_values( array_intersect( $t, array_keys( OAY_TPLS ) ) ) : array(); return $t ? $t : array( 'oy' ); }
/** the name people see: a verified office from outside the company goes by its office name; the company's own team
 *  (admin, managers, marketing, staff) and ordinary users by their own name, as they set it */
function oay_is_team( $u ) { return $u && ( function_exists( 'oay_role' ) ? '' !== oay_role( $u ) : oay_acc_is_admin( $u ) ); }
function oay_shown_name( $u ) {
	if ( ! $u ) { return ''; }
	$co = (string) get_user_meta( $u->ID, 'oay_company', true );
	return ( $co && ! oay_is_team( $u ) && get_user_meta( $u->ID, 'oay_verified', true ) ) ? $co : ( $u->display_name ?: $co );
}
function oay_staff_perms( $uid ) { $p = get_user_meta( $uid, 'oay_staff', true ); return is_array( $p ) ? array_values( array_intersect( $p, array_keys( OAY_STAFF_PERMS ) ) ) : array(); }
/** the permissions as the app gets them: «الرد على المحادثات» goes with the role (مدير), not with the list */
function oay_perms_out( $u ) { $p = array_values( array_diff( oay_staff_perms( $u->ID ), array( 'chats' ) ) ); if ( ! oay_acc_is_admin( $u ) && oay_acc_can( $u, 'chats' ) ) { array_unshift( $p, 'chats' ); } return $p; }
/** Admins can do everything; staff only what they were given. */
function oay_acc_can( $u, $perm ) {
	if ( ! $u ) { return false; }
	if ( oay_acc_is_admin( $u ) ) { return true; }
	if ( 'chats' === $perm ) { return function_exists( 'oay_role' ) && 'mgr' === oay_role( $u ); }   // private chats: the management and the managers only — the staff have the public group
	$p = oay_staff_perms( $u->ID ); if ( in_array( $perm, $p, true ) ) { return true; }
	return 'plots' === $perm && $p && 'mgr' === get_user_meta( $u->ID, 'oay_role', true );   // a manager (مدير) adds and edits plots on the plan
}
function oay_is_office( $u ) { return $u && ( oay_acc_is_admin( $u ) || oay_staff_perms( $u->ID ) ); }
function oay_acc_need_perm( $perm ) { $u = oay_acc_need_user(); if ( ! oay_acc_can( $u, $perm ) ) { oay_acc_err( 'غير مسموح', 403 ); } return $u; }
function oay_acc_need_office() { $u = oay_acc_need_user(); if ( ! oay_is_office( $u ) ) { oay_acc_err( 'غير مسموح', 403 ); } return $u; }
function oay_acc_adm_staff() {
	$me = oay_acc_need_admin(); $u = oay_acc_adm_target(); $in = oay_acc_in();
	$perms = array_values( array_intersect( (array) ( $in['perms'] ?? array() ), array_keys( OAY_STAFF_PERMS ) ) );
	if ( $perms ) { update_user_meta( $u->ID, 'oay_staff', $perms ); } else { delete_user_meta( $u->ID, 'oay_staff' ); }
	if ( isset( $in['tpl'] ) ) { $tpl = array_values( array_intersect( (array) $in['tpl'], array_keys( OAY_TPLS ) ) ); if ( $tpl ) { update_user_meta( $u->ID, 'oay_tpl', $tpl ); } else { delete_user_meta( $u->ID, 'oay_tpl' ); } }
	if ( isset( $in['role'] ) && function_exists( 'oay_role_set' ) ) { oay_role_set( $u->ID, (string) $in['role'] ); }
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'staff', $u->display_name . ': ' . ( $perms ? implode( '، ', array_map( function ( $k ) { return OAY_STAFF_PERMS[ $k ]; }, $perms ) ) : 'أُزيلت كل الصلاحيات' ), 'user:' . $u->ID ); }
	if ( function_exists( 'oay_push_to' ) && $perms ) { oay_push_to( array( $u->ID ), 'تمت إضافتك لفريق عمر الياسي للعقارات', 'افتح التطبيق ← المزيد لتجد أدوات العمل الخاصة بك', array( 'open' => 'account' ) ); }
	oay_acc_ok( array( 'user' => oay_acc_adm_userrow( get_userdata( $u->ID ) ) ) );
}
function oay_acc_adm_staff_list() {
	oay_acc_need_admin();
	oay_acc_ok( array( 'items' => array_map( 'oay_acc_adm_userrow', get_users( array( 'meta_key' => 'oay_staff', 'number' => 100 ) ) ), 'perms' => OAY_STAFF_PERMS ) );
}
function oay_acc_userdata( $u ) {
	return array( 'id' => $u->ID, 'name' => $u->display_name, 'email' => $u->user_email, 'phone' => (string) get_user_meta( $u->ID, 'oay_phone', true ),
		'google' => (bool) get_user_meta( $u->ID, 'oay_google_sub', true ), 'points' => (int) get_user_meta( $u->ID, 'oay_points', true ),
		'admin' => oay_acc_is_admin( $u ), 'banned' => (bool) get_user_meta( $u->ID, 'oay_banned', true ), 'avatar' => (string) get_user_meta( $u->ID, 'oay_avatar', true ),
		'verified' => (bool) get_user_meta( $u->ID, 'oay_verified', true ), 'company' => (string) get_user_meta( $u->ID, 'oay_company', true ), 'team' => oay_is_team( $u ),
		'verify' => oay_verify_get( $u->ID ), 'newPass' => (bool) get_user_meta( $u->ID, 'oay_new_pass', true ), 'joined' => strtotime( $u->user_registered . ' UTC' ) * 1000, 'staff' => oay_perms_out( $u ), 'role' => function_exists( 'oay_role' ) ? oay_role( $u ) : '', 'tpl' => oay_user_tpls( $u->ID ), 'adv' => function_exists( 'oay_adv_state' ) ? oay_adv_state( $u->ID ) : null );
}
function oay_acc_need_admin() { $u = oay_acc_need_user(); if ( ! oay_acc_is_admin( $u ) ) { oay_acc_err( 'غير مسموح', 403 ); } return $u; }
function oay_acc_new_user( $email, $name, $pass ) {
	$login = sanitize_user( current( explode( '@', $email ) ), true );
	if ( '' === $login || username_exists( $login ) ) { $login = 'u' . wp_generate_password( 8, false, false ); }
	$uid = wp_insert_user( array( 'user_login' => $login, 'user_email' => $email, 'user_pass' => $pass, 'display_name' => $name, 'first_name' => $name, 'role' => get_role( 'oay_customer' ) ? 'oay_customer' : 'subscriber' ) );
	if ( is_wp_error( $uid ) ) { oay_acc_err( 'تعذّر إنشاء الحساب' ); }
	update_user_meta( $uid, 'oay_app_user', 1 );
	return $uid;
}

/* ---------------- account API ---------------- */
$oay_acc_actions = array( 'register', 'reg_code', 'login', 'google', 'apple', 'me', 'profile', 'email_code', 'email_change', 'logout', 'meta', 'upload', 'submit', 'mine', 'public', 'delete', 'plotcheck', 'feature',
	'forgot', 'delete_account', 'avatar', 'verify_request', 'adm_verifs', 'adm_verify', 'chat_get', 'chat_send', 'chat_unread', 'adm_chats', 'adm_chat', 'adm_chat_send', 'notif_get', 'notif_save', 'group_get', 'group_send', 'group_delete', 'chat_file', 'user_get', 'news', 'rate_send', 'rate_delete', 'track', 'adm_report', 'adm_staff', 'adm_staff_list', 'adm_news_add', 'adm_news_delete', 'adm_news_move', 'adm_news_edit', 'adm_news_speed',
	'adm_ads', 'adm_review', 'adm_save', 'adm_delete', 'adm_feature', 'adm_users', 'adm_user', 'adm_ident', 'adm_avatar', 'adm_points', 'adm_ban', 'report', 'block', 'blocked', 'adm_reports', 'adm_report_done', 'refresh' );
foreach ( $oay_acc_actions as $a ) {
	add_action( 'wp_ajax_oay_acc_' . $a, 'oay_acc_' . $a );
	add_action( 'wp_ajax_nopriv_oay_acc_' . $a, 'oay_acc_' . $a );
}
add_action( 'admin_init', function () {
	if ( wp_doing_ajax() && isset( $_REQUEST['action'] ) && 0 === strpos( (string) $_REQUEST['action'], 'oay_acc_' ) ) { oay_acc_cors(); }
}, 0 );

/** The sign-up form's fields, checked (the same for asking the e-mail code and for creating the account). */
function oay_acc_reg_fields() {
	$f = array( 'name' => sanitize_text_field( oay_acc_arg( 'name', 80 ) ), 'email' => strtolower( sanitize_email( oay_acc_arg( 'email', 120 ) ) ),
		'phone' => preg_replace( '/[^\d+]/', '', oay_acc_arg( 'phone', 20 ) ), 'pass' => oay_acc_arg( 'password', 200 ) );
	if ( mb_strlen( $f['name'] ) < 2 ) { oay_acc_err( 'اكتب الاسم' ); }
	if ( ! is_email( $f['email'] ) ) { oay_acc_err( 'البريد الإلكتروني غير صحيح' ); }
	if ( strlen( $f['pass'] ) < 8 ) { oay_acc_err( 'كلمة المرور 8 أحرف على الأقل' ); }
	if ( email_exists( $f['email'] ) ) { oay_acc_err( 'هذا البريد مسجّل من قبل — سجّل الدخول' ); }
	return $f;
}
/** «كود الدعوة» on the sign-up form: a staff invitation or a member's code */
function oay_reg_invite_ok( $inv ) {
	if ( function_exists( 'oay_invite_ok' ) ) { return oay_invite_ok( $inv ); }
	return ! function_exists( 'oay_invite_get' ) || oay_invite_get( $inv );
}
/** Signing up by oneself is only for staff the management invited; everyone else applies (alyassi-app-apply.php) */
function oay_reg_staff_only( $inv ) {
	if ( '' === $inv ) { oay_acc_err( 'إنشاء الحسابات يتم بتقديم طلب — من صفحة تسجيل الدخول اضغط «تقديم طلب حساب» (حدّث التطبيق إذا لم يظهر)' ); }
	if ( ! function_exists( 'oay_invite_get' ) || ! oay_invite_get( $inv ) ) { oay_acc_err( 'كود الدعوة غير صحيح أو مستخدم من قبل' ); }
}
const OAY_NO_ACC = 'لا يوجد حساب بهذا البريد — للشركات والمكاتب والوسطاء: قدّم طلب حساب من صفحة تسجيل الدخول';
/** Step 1 of signing up: a 6-digit code sent to the e-mail (valid 15 minutes, 5 tries), so only real addresses get accounts. */
function oay_acc_reg_code() {
	oay_acc_limit( 'regcode', 6 );
	$inv = oay_acc_arg( 'invite', 20 ); oay_reg_staff_only( $inv );
	$f = oay_acc_reg_fields(); $key = 'oay_regc_' . md5( $f['email'] );
	$old = get_transient( $key );
	if ( is_array( $old ) && time() - (int) $old['t'] < 55 ) { oay_acc_err( 'انتظر دقيقة قبل طلب كود جديد' ); }
	$code = (string) wp_rand( 100000, 999999 );
	set_transient( $key, array( 'h' => wp_hash_password( $code ), 't' => time(), 'n' => 0 ), 15 * MINUTE_IN_SECONDS );
	$sent = wp_mail( $f['email'], 'كود تفعيل حسابك: ' . $code,
		"مرحباً {$f['name']}،\n\nكود تفعيل حسابك في تطبيق عمر الياسي للعقارات:\n\n    $code\n\nاكتب الكود في التطبيق لإكمال التسجيل. الكود صالح لمدة 15 دقيقة.\nإذا لم تطلب إنشاء حساب فتجاهل هذه الرسالة.\n\nعمر الياسي للعقارات" );
	if ( ! $sent ) { delete_transient( $key ); oay_acc_err( 'تعذّر إرسال الكود — تأكد من البريد وحاول مرة أخرى' ); }
	oay_acc_ok( array( 'sent' => true ) );
}
function oay_acc_register() {
	oay_acc_limit( 'reg', 8 ); oay_reg_staff_only( oay_acc_arg( 'invite', 20 ) );
	$f = oay_acc_reg_fields(); $name = $f['name']; $email = $f['email']; $phone = $f['phone']; $pass = $f['pass'];
	// step 2: the e-mail code
	$key = 'oay_regc_' . md5( $email ); $c = get_transient( $key ); $code = preg_replace( '/\D/', '', oay_acc_arg( 'code', 10 ) );
	if ( '' === $code ) { oay_acc_err( 'أدخل كود التفعيل المرسل إلى بريدك (حدّث التطبيق إذا لم تظهر خانة الكود)' ); }
	if ( ! is_array( $c ) ) { oay_acc_err( 'انتهت صلاحية الكود — اطلب كوداً جديداً' ); }
	if ( (int) $c['n'] >= 5 ) { delete_transient( $key ); oay_acc_err( 'محاولات كثيرة — اطلب كوداً جديداً' ); }
	if ( ! wp_check_password( $code, $c['h'] ) ) { $c['n'] = (int) $c['n'] + 1; set_transient( $key, $c, 15 * MINUTE_IN_SECONDS ); oay_acc_err( 'الكود غير صحيح' ); }
	$inv = oay_acc_arg( 'invite', 20 );
	if ( '' !== $inv && ! oay_reg_invite_ok( $inv ) ) { oay_acc_err( 'كود الدعوة غير صحيح أو مستخدم من قبل' ); }
	delete_transient( $key );
	$uid = oay_acc_new_user( $email, $name, $pass );
	update_user_meta( $uid, 'oay_email_verified', 1 );
	if ( '' !== $inv && function_exists( 'oay_invite_apply' ) ) { oay_invite_apply( $uid, $inv ); }   // a staff invitation: joins the office team
	if ( '' !== $inv ) { do_action( 'oay_registered', $uid, $inv ); }   // a member's invitation code (alyassi-app-growth.php)
	if ( $phone ) { update_user_meta( $uid, 'oay_phone', $phone ); }
	oay_acc_ok( array( 'token' => oay_acc_issue_token( $uid ), 'user' => oay_acc_userdata( get_userdata( $uid ) ) ) );
}
function oay_acc_login() {
	oay_acc_limit( 'login', 12 );
	$email = sanitize_email( oay_acc_arg( 'email', 120 ) );
	$u     = $email ? get_user_by( 'email', $email ) : null;
	if ( ! $u || ! wp_check_password( oay_acc_arg( 'password', 200 ), $u->user_pass, $u->ID ) ) { oay_acc_err( 'البريد أو كلمة المرور غير صحيحة', 401 ); }
	if ( get_user_meta( $u->ID, 'oay_banned', true ) ) { oay_acc_err( 'هذا الحساب موقوف — تواصل مع الإدارة', 403 ); }
	if ( function_exists( 'oay_2fa_gate' ) ) { oay_2fa_gate( $u ); }   // the management and the managers: a new phone asks for an e-mailed code
	oay_acc_ok( array( 'token' => oay_acc_issue_token( $u->ID ), 'user' => oay_acc_userdata( $u ) ) );
}
/** Google: the app sends the ID token from Google's sign-in button; it is checked with Google before use. */
function oay_acc_google_user( $credential ) {
	$cid = trim( (string) get_option( 'oay_google_client_id', '' ) );
	if ( '' === $cid ) { return new WP_Error( 'cfg', 'تسجيل الدخول بجوجل غير مفعّل بعد' ); }
	$r = wp_remote_get( 'https://oauth2.googleapis.com/tokeninfo?id_token=' . rawurlencode( $credential ), array( 'timeout' => 10 ) );
	$g = json_decode( wp_remote_retrieve_body( $r ), true );
	if ( ! is_array( $g ) || empty( $g['aud'] ) || $g['aud'] !== $cid || empty( $g['email'] ) || 'true' !== (string) ( isset( $g['email_verified'] ) ? $g['email_verified'] : '' ) || ! in_array( isset( $g['iss'] ) ? $g['iss'] : '', array( 'accounts.google.com', 'https://accounts.google.com' ), true ) || (int) $g['exp'] < time() ) {
		return new WP_Error( 'bad', 'تعذّر التحقق من حساب جوجل' );
	}
	$u = get_users( array( 'meta_key' => 'oay_google_sub', 'meta_value' => $g['sub'], 'number' => 1 ) );
	$u = $u ? $u[0] : get_user_by( 'email', $g['email'] );
	if ( $u && user_can( $u, 'edit_posts' ) && ! user_can( $u, 'manage_options' ) ) { /* staff accounts keep their own login */ }
	if ( ! $u ) { return new WP_Error( 'noacc', OAY_NO_ACC ); }   // accounts are made by application only
	update_user_meta( $u->ID, 'oay_google_sub', sanitize_text_field( $g['sub'] ) );
	if ( ! empty( $g['picture'] ) && ! get_user_meta( $u->ID, 'oay_avatar_own', true ) && preg_match( '#^https://[a-z0-9.-]+\.googleusercontent\.com/#', $g['picture'] ) ) { update_user_meta( $u->ID, 'oay_avatar', esc_url_raw( $g['picture'] ) ); }
	return $u;
}
function oay_acc_google() {
	oay_acc_limit( 'google', 20 );
	$u = oay_acc_google_user( oay_acc_arg( 'credential', 4000 ) );
	if ( is_wp_error( $u ) ) { oay_acc_err( $u->get_error_message() ); }
	if ( get_user_meta( $u->ID, 'oay_banned', true ) ) { oay_acc_err( 'هذا الحساب موقوف — تواصل مع الإدارة', 403 ); }
	if ( function_exists( 'oay_2fa_gate' ) ) { oay_2fa_gate( $u ); }   // the management and the managers: a new phone asks for an e-mailed code
	oay_acc_ok( array( 'token' => oay_acc_issue_token( $u->ID ), 'user' => oay_acc_userdata( $u ) ) );
}
/** Sign in with Apple (iPhone app): Apple's signed identity token, checked against Apple's own public keys. */
const OAY_APPLE_AUDS = array( 'com.omaralyassi.realestate' );
function oay_b64u( $s ) { return base64_decode( strtr( $s, '-_', '+/' ) . str_repeat( '=', ( 4 - strlen( $s ) % 4 ) % 4 ) ); }
function oay_der_len( $n ) { if ( $n < 128 ) { return chr( $n ); } $b = ''; while ( $n > 0 ) { $b = chr( $n & 255 ) . $b; $n >>= 8; } return chr( 128 | strlen( $b ) ) . $b; }
function oay_der_int( $x ) { if ( ord( $x[0] ) > 127 ) { $x = "\0" . $x; } return "\x02" . oay_der_len( strlen( $x ) ) . $x; }
function oay_jwk_pem( $k ) {
	$seq  = "\x30" . oay_der_len( strlen( $i = oay_der_int( oay_b64u( $k['n'] ) ) . oay_der_int( oay_b64u( $k['e'] ) ) ) ) . $i;
	$bit  = "\x03" . oay_der_len( strlen( $seq ) + 1 ) . "\0" . $seq;
	$alg  = "\x30\x0d\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00";
	$spki = "\x30" . oay_der_len( strlen( $alg . $bit ) ) . $alg . $bit;
	return "-----BEGIN PUBLIC KEY-----\n" . chunk_split( base64_encode( $spki ), 64, "\n" ) . "-----END PUBLIC KEY-----\n";
}
function oay_apple_keys( $fresh = false ) {
	$k = $fresh ? false : get_transient( 'oay_apple_jwks' );
	if ( ! is_array( $k ) ) {
		$r = wp_remote_get( 'https://appleid.apple.com/auth/keys', array( 'timeout' => 10 ) );
		$j = json_decode( wp_remote_retrieve_body( $r ), true ); $k = is_array( $j ) && ! empty( $j['keys'] ) ? $j['keys'] : array();
		if ( $k ) { set_transient( 'oay_apple_jwks', $k, 12 * HOUR_IN_SECONDS ); }
	}
	return $k;
}
function oay_acc_apple_user( $token, $name ) {
	$p = explode( '.', (string) $token ); if ( 3 !== count( $p ) ) { return new WP_Error( 'bad', 'تعذّر التحقق من حساب Apple' ); }
	$h = json_decode( oay_b64u( $p[0] ), true ); $c = json_decode( oay_b64u( $p[1] ), true );
	if ( ! is_array( $h ) || ! is_array( $c ) || 'RS256' !== ( $h['alg'] ?? '' ) ) { return new WP_Error( 'bad', 'تعذّر التحقق من حساب Apple' ); }
	$key = null;
	foreach ( array( false, true ) as $fresh ) { foreach ( oay_apple_keys( $fresh ) as $k ) { if ( ( $k['kid'] ?? '' ) === ( $h['kid'] ?? '-' ) ) { $key = $k; break 2; } } }
	if ( ! $key || 1 !== openssl_verify( $p[0] . '.' . $p[1], oay_b64u( $p[2] ), oay_jwk_pem( $key ), OPENSSL_ALGO_SHA256 ) ) { return new WP_Error( 'bad', 'تعذّر التحقق من حساب Apple' ); }
	$aud = is_array( $c['aud'] ?? null ) ? $c['aud'] : array( $c['aud'] ?? '' );
	if ( 'https://appleid.apple.com' !== ( $c['iss'] ?? '' ) || ! array_intersect( $aud, OAY_APPLE_AUDS ) || (int) ( $c['exp'] ?? 0 ) < time() || empty( $c['sub'] ) ) {
		return new WP_Error( 'bad', 'تعذّر التحقق من حساب Apple' );
	}
	$sub = sanitize_text_field( $c['sub'] ); $email = strtolower( sanitize_email( (string) ( $c['email'] ?? '' ) ) );
	$u = get_users( array( 'meta_key' => 'oay_apple_sub', 'meta_value' => $sub, 'number' => 1 ) ); $u = $u ? $u[0] : null;
	if ( ! $u && $email && is_email( $email ) ) { $u = get_user_by( 'email', $email ); }
	if ( ! $u ) { return new WP_Error( 'noacc', OAY_NO_ACC ); }
	update_user_meta( $u->ID, 'oay_apple_sub', $sub );
	if ( $email ) { update_user_meta( $u->ID, 'oay_email_verified', 1 ); }
	return $u;
}
function oay_acc_apple() {
	oay_acc_limit( 'apple', 20 );
	$u = oay_acc_apple_user( oay_acc_arg( 'credential', 4000 ), oay_acc_arg( 'name', 80 ) );
	if ( is_wp_error( $u ) ) { oay_acc_err( $u->get_error_message() ); }
	if ( get_user_meta( $u->ID, 'oay_banned', true ) ) { oay_acc_err( 'هذا الحساب موقوف — تواصل مع الإدارة', 403 ); }
	if ( function_exists( 'oay_2fa_gate' ) ) { oay_2fa_gate( $u ); }
	oay_acc_ok( array( 'token' => oay_acc_issue_token( $u->ID ), 'user' => oay_acc_userdata( $u ) ) );
}
function oay_acc_me() { $u = oay_acc_need_user(); if ( function_exists( 'oay_mem_want' ) ) { oay_mem_want( $u->ID ); } oay_acc_ok( array( 'user' => oay_acc_userdata( $u ) ) ); }
function oay_acc_profile() {
	$u = oay_acc_need_user();
	$name = sanitize_text_field( oay_acc_arg( 'name', 80 ) ); $phone = preg_replace( '/[^\d+]/', '', oay_acc_arg( 'phone', 20 ) );
	if ( $name ) { wp_update_user( array( 'ID' => $u->ID, 'display_name' => $name, 'first_name' => $name ) ); }
	if ( '' !== $phone && ! preg_match( '/^(\+?\d{8,15})$/', $phone ) ) { oay_acc_err( 'رقم الجوال غير صحيح' ); }
	if ( preg_match( '/^5\d{8}$/', $phone ) ) { $phone = '0' . $phone; }
	update_user_meta( $u->ID, 'oay_phone', $phone );
	oay_acc_ok( array( 'user' => oay_acc_userdata( get_userdata( $u->ID ) ) ) );
}
/** Changing the sign-in e-mail, step 1: the current password (not for Google-only accounts), then a 6-digit code to the NEW address. */
function oay_acc_email_code() {
	$u = oay_acc_need_user(); oay_acc_limit( 'emcode', 6 );
	$new = strtolower( sanitize_email( oay_acc_arg( 'email', 120 ) ) );
	if ( ! is_email( $new ) ) { oay_acc_err( 'البريد الإلكتروني غير صحيح' ); }
	if ( strtolower( $u->user_email ) === $new ) { oay_acc_err( 'هذا هو بريدك الحالي' ); }
	if ( email_exists( $new ) ) { oay_acc_err( 'هذا البريد مسجّل لحساب آخر' ); }
	if ( ! get_user_meta( $u->ID, 'oay_google_sub', true ) && ! get_user_meta( $u->ID, 'oay_apple_sub', true ) && ! wp_check_password( oay_acc_arg( 'password', 200 ), $u->user_pass, $u->ID ) ) { oay_acc_err( 'كلمة المرور الحالية غير صحيحة' ); }
	$key = 'oay_emc_' . $u->ID; $old = get_transient( $key );
	if ( is_array( $old ) && time() - (int) $old['t'] < 55 ) { oay_acc_err( 'انتظر دقيقة قبل طلب كود جديد' ); }
	$code = (string) wp_rand( 100000, 999999 );
	set_transient( $key, array( 'h' => wp_hash_password( $code ), 'e' => $new, 't' => time(), 'n' => 0 ), 15 * MINUTE_IN_SECONDS );
	$sent = wp_mail( $new, 'كود تغيير البريد: ' . $code,
		"مرحباً {$u->display_name}،\n\nكود تأكيد بريدك الجديد في تطبيق عمر الياسي للعقارات:\n\n    $code\n\nاكتب الكود في التطبيق لإكمال التغيير. الكود صالح لمدة 15 دقيقة.\nإذا لم تطلب ذلك فتجاهل هذه الرسالة.\n\nعمر الياسي للعقارات" );
	if ( ! $sent ) { delete_transient( $key ); oay_acc_err( 'تعذّر إرسال الكود — تأكد من البريد وحاول مرة أخرى' ); }
	oay_acc_ok( array( 'sent' => true ) );
}
/** Step 2: the code — the e-mail changes and the old address gets a notice. */
function oay_acc_email_change() {
	$u = oay_acc_need_user(); oay_acc_limit( 'emchg', 10 );
	$key = 'oay_emc_' . $u->ID; $c = get_transient( $key ); $code = preg_replace( '/\D/', '', oay_acc_arg( 'code', 10 ) );
	if ( ! is_array( $c ) ) { oay_acc_err( 'انتهت صلاحية الكود — اطلب كوداً جديداً' ); }
	if ( (int) $c['n'] >= 5 ) { delete_transient( $key ); oay_acc_err( 'محاولات كثيرة — اطلب كوداً جديداً' ); }
	if ( ! wp_check_password( $code, $c['h'] ) ) { $c['n'] = (int) $c['n'] + 1; set_transient( $key, $c, 15 * MINUTE_IN_SECONDS ); oay_acc_err( 'الكود غير صحيح' ); }
	delete_transient( $key );
	if ( email_exists( $c['e'] ) ) { oay_acc_err( 'هذا البريد مسجّل لحساب آخر' ); }
	$was = $u->user_email;
	$r = wp_update_user( array( 'ID' => $u->ID, 'user_email' => $c['e'] ) );
	if ( is_wp_error( $r ) ) { oay_acc_err( 'تعذّر تغيير البريد' ); }
	update_user_meta( $u->ID, 'oay_email_verified', 1 );
	wp_mail( $was, 'تم تغيير بريد حسابك', "تم تغيير البريد الإلكتروني لحسابك في تطبيق عمر الياسي للعقارات إلى: {$c['e']}\n\nإذا لم تقم بذلك، تواصل معنا فوراً على 06 744 2027.\n\nعمر الياسي للعقارات" );
	oay_acc_ok( array( 'user' => oay_acc_userdata( get_userdata( $u->ID ) ) ) );
}
function oay_acc_logout() {
	$tok = oay_acc_arg( 'token', 120 ); $u = oay_acc_user_from_token( $tok );
	if ( $u && preg_match( '/\.([a-f0-9]{48})$/', $tok, $m ) ) {
		$h = hash( 'sha256', $m[1] );
		update_user_meta( $u->ID, 'oay_app_tokens', array_values( array_filter( (array) get_user_meta( $u->ID, 'oay_app_tokens', true ), function ( $e ) use ( $h ) { return ! ( is_array( $e ) && $e['h'] === $h ); } ) ) );
	}
	oay_acc_ok();
}

/** «نسيت كلمة المرور»: WordPress emails a reset link. The answer is the same whether or not the email exists. */
function oay_acc_forgot() {
	oay_acc_limit( 'forgot', 5 );
	$email = sanitize_email( oay_acc_arg( 'email', 120 ) );
	if ( ! is_email( $email ) ) { oay_acc_err( 'البريد الإلكتروني غير صحيح' ); }
	if ( get_user_by( 'email', $email ) && function_exists( 'retrieve_password' ) ) { retrieve_password( $email ); }
	oay_acc_ok( array( 'message' => 'إذا كان البريد مسجّلاً ستصلك رسالة لتعيين كلمة مرور جديدة' ) );
}
/** The user deletes their own account (their listings are removed with it). */
function oay_acc_delete_account() {
	$u = oay_acc_need_user();
	if ( oay_acc_is_admin( $u ) || user_can( $u, 'edit_others_posts' ) ) { oay_acc_err( 'لا يمكن حذف حساب إداري من التطبيق' ); }
	foreach ( get_posts( array( 'post_type' => 'lands', 'author' => $u->ID, 'post_status' => array( 'publish', 'pending', 'draft' ), 'numberposts' => -1 ) ) as $p ) { wp_trash_post( $p->ID ); }   // emptied by WordPress within 30 days
	// everything else of this account goes now: wanted-land requests, the private chat, public-group messages, and the pictures sent
	foreach ( get_posts( array( 'post_type' => array( 'oay_wanted', 'oay_chat' ), 'author' => $u->ID, 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $pid ) { wp_delete_post( $pid, true ); }
	foreach ( get_comments( array( 'user_id' => $u->ID, 'status' => 'all', 'fields' => 'ids', 'number' => 5000 ) ) as $cid ) { wp_delete_comment( $cid, true ); }
	$up = wp_get_upload_dir();
	foreach ( array( 'oay_avatar_file', 'oay_adv_photo_file', 'oay_adv_logo_file' ) as $mk ) { $f = (string) get_user_meta( $u->ID, $mk, true ); if ( $f && 0 === strpos( $f, $up['basedir'] ) && file_exists( $f ) ) { @unlink( $f ); } }
	$pend = get_user_meta( $u->ID, 'oay_adv_pending', true ); if ( is_array( $pend ) ) { foreach ( array( 'photo_file', 'logo_file' ) as $mk ) { $f = (string) ( $pend[ $mk ] ?? '' ); if ( $f && 0 === strpos( $f, $up['basedir'] ) && file_exists( $f ) ) { @unlink( $f ); } } }
	require_once ABSPATH . 'wp-admin/includes/user.php';
	wp_delete_user( $u->ID );
	oay_acc_ok();
}
/** Profile photo (sent resized from the phone). */
function oay_acc_avatar() { $u = oay_acc_need_user(); oay_avatar_store( $u ); oay_acc_ok( array( 'user' => oay_acc_userdata( get_userdata( $u->ID ) ) ) ); }
/** who may change a team member's picture: the management for the whole team, a manager (مدير) for the staff and the marketing managers */
function oay_can_avatar( $me, $u ) {
	if ( ! $me || ! $u || ! function_exists( 'oay_role' ) ) { return false; }
	$r = oay_role( $u ); if ( (int) $me->ID === (int) $u->ID ) { return '' !== $r; }
	return 'admin' === oay_role( $me ) ? in_array( $r, array( 'staff', 'mkt', 'mgr' ), true ) : 'mgr' === oay_role( $me ) && in_array( $r, array( 'staff', 'mkt' ), true );
}
function oay_acc_adm_avatar() {
	$me = oay_acc_need_office(); $u = oay_acc_adm_target();
	if ( ! oay_can_avatar( $me, $u ) ) { oay_acc_err( 'لا تملك صلاحية تغيير صورة هذا الحساب', 403 ); }
	oay_avatar_store( $u );
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'user', oay_shown_name( $u ) . ': تغيير صورة الملف الشخصي', 'user:' . $u->ID ); }
	oay_acc_ok( array( 'avatar' => (string) get_user_meta( $u->ID, 'oay_avatar', true ) ) );
}
/** the picture sent in the request, kept as this account's own */
function oay_avatar_store( $u ) {
	$b64 = oay_acc_in(); $b64 = isset( $b64['data'] ) ? (string) $b64['data'] : '';
	if ( ! preg_match( '/^data:image\/(jpeg|png|webp);base64,/', $b64, $m ) ) { oay_acc_err( 'صورة غير صالحة' ); }
	$bin = base64_decode( substr( $b64, strpos( $b64, ',' ) + 1 ), true );
	if ( ! $bin || strlen( $bin ) > 3 * MB_IN_BYTES ) { oay_acc_err( 'حجم الصورة كبير' ); }
	$up = wp_upload_bits( 'avatar-' . $u->ID . '-' . wp_generate_password( 6, false, false ) . '.jpg', null, $bin );
	if ( ! empty( $up['error'] ) || ! @getimagesize( $up['file'] ) ) { if ( ! empty( $up['file'] ) ) { @unlink( $up['file'] ); } oay_acc_err( 'تعذّر رفع الصورة' ); }
	$old = get_user_meta( $u->ID, 'oay_avatar_file', true ); if ( $old && file_exists( $old ) ) { @unlink( $old ); }
	update_user_meta( $u->ID, 'oay_avatar', $up['url'] ); update_user_meta( $u->ID, 'oay_avatar_file', $up['file'] ); update_user_meta( $u->ID, 'oay_avatar_own', 1 );
}

/* ---------------- account verification (real-estate offices) ---------------- */
function oay_verify_get( $uid ) {
	$v = get_user_meta( $uid, 'oay_verify', true );
	return is_array( $v ) ? $v : null;
}
const OAY_CITIES = array( 'الشارقة', 'دبي', 'أبوظبي', 'عجمان', 'رأس الخيمة', 'أم القيوين', 'الفجيرة', 'العين' );
function oay_acc_verify_request() {
	$u = oay_acc_need_user();
	if ( get_user_meta( $u->ID, 'oay_verified', true ) ) { oay_acc_err( 'حسابك موثّق بالفعل' ); }
	$company = sanitize_text_field( oay_acc_arg( 'company', 120 ) ); $city = sanitize_text_field( oay_acc_arg( 'city', 40 ) );
	$name = sanitize_text_field( oay_acc_arg( 'name', 80 ) ); $phone = preg_replace( '/\D/', '', oay_acc_arg( 'phone', 20 ) );
	if ( mb_strlen( $company ) < 2 ) { oay_acc_err( 'اكتب اسم المكتب أو الشركة العقارية' ); }
	if ( ! in_array( $city, OAY_CITIES, true ) ) { oay_acc_err( 'اختر المدينة' ); }
	if ( mb_strlen( $name ) < 2 ) { oay_acc_err( 'اكتب الاسم' ); }
	if ( ! preg_match( '/^5\d{8}$/', $phone ) ) { oay_acc_err( 'رقم الهاتف 9 أرقام ويبدأ بـ 5' ); }
	$v = array( 'status' => 'pending', 'company' => $company, 'city' => $city, 'name' => $name, 'phone' => '+971' . $phone, 't' => time() * 1000, 'note' => '' );
	update_user_meta( $u->ID, 'oay_verify', $v ); update_user_meta( $u->ID, 'oay_verify_status', 'pending' );
	wp_mail( get_option( 'admin_email' ), 'طلب توثيق حساب: ' . $company,
		"وصل طلب توثيق حساب مكتب عقاري من التطبيق.\n\nالمكتب / الشركة: $company\nالمدينة: $city\nالاسم: $name\nالهاتف: +971$phone\nالحساب: {$u->user_email}\n\nراجع الطلب من لوحة الإدارة في التطبيق (تبويب «التوثيق»)." );
	oay_push_to( oay_notif_filter( oay_admin_ids(), 'reqs' ), 'طلب توثيق حساب', $company, array( 'open' => 'admin' ) );
	oay_acc_ok( array( 'user' => oay_acc_userdata( get_userdata( $u->ID ) ) ) );
}
function oay_acc_adm_verifs() {
	oay_acc_need_admin();
	$st = oay_acc_arg( 'status', 20 ); $st = in_array( $st, array( 'pending', 'approved', 'rejected' ), true ) ? $st : 'pending';
	$users = get_users( array( 'meta_key' => 'oay_verify_status', 'meta_value' => $st, 'number' => 200 ) );
	$cnt = count( get_users( array( 'meta_key' => 'oay_verify_status', 'meta_value' => 'pending', 'fields' => 'ID', 'number' => 500 ) ) );
	oay_acc_ok( array( 'items' => array_map( 'oay_acc_adm_userrow', $users ), 'pending' => $cnt ) );
}
function oay_acc_adm_verify() {
	$me = oay_acc_need_admin(); $u = oay_acc_adm_target(); $v = oay_verify_get( $u->ID );
	if ( ! $v ) { oay_acc_err( 'لا يوجد طلب توثيق لهذا الحساب' ); }
	if ( '1' === oay_acc_arg( 'approve', 2 ) ) {
		$first = ! get_user_meta( $u->ID, 'oay_verify_bonus', true );
		$v['status'] = 'approved'; $v['note'] = '';
		update_user_meta( $u->ID, 'oay_verified', 1 ); update_user_meta( $u->ID, 'oay_company', $v['company'] );
		if ( $first ) { update_user_meta( $u->ID, 'oay_points', (int) get_user_meta( $u->ID, 'oay_points', true ) + OAY_VERIFY_BONUS ); update_user_meta( $u->ID, 'oay_verify_bonus', 1 ); }
		wp_mail( $u->user_email, 'تم توثيق حسابك ✓', "مرحباً،\n\nتم توثيق حساب «{$v['company']}» في تطبيق عمر الياسي للعقارات" . ( $first ? ' وأُضيفت ' . OAY_VERIFY_BONUS . ' نقطة إلى رصيدك لتمييز إعلاناتك' : '' ) . ".\n\nعمر الياسي للعقارات" );
	} else {
		$v['status'] = 'rejected'; $v['note'] = sanitize_text_field( oay_acc_arg( 'note', 200 ) );
		delete_user_meta( $u->ID, 'oay_verified' );
	}
	update_user_meta( $u->ID, 'oay_verify', $v ); update_user_meta( $u->ID, 'oay_verify_status', $v['status'] );
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'approved' === $v['status'] ? 'verify' : 'unverify', ( $v['company'] ?? '' ) . ' · ' . $u->display_name . ( ! empty( $v['note'] ) ? ' — ' . $v['note'] : '' ), 'user:' . $u->ID ); }
	oay_push_to( oay_notif_filter( array( $u->ID ), 'reqs' ), 'approved' === $v['status'] ? 'تم توثيق حسابك ✓' : 'بخصوص طلب التوثيق', 'approved' === $v['status'] ? 'أصبح حساب «' . $v['company'] . '» موثّقاً' : 'لم تتم الموافقة على طلب التوثيق', array( 'open' => 'account' ) );
	oay_acc_ok( array( 'user' => oay_acc_adm_userrow( get_userdata( $u->ID ) ) ) );
}

/* ---------------- land submissions ---------------- */
function oay_acc_meta() {
	$terms = function ( $tax ) { $t = get_terms( array( 'taxonomy' => $tax, 'hide_empty' => false ) ); return is_array( $t ) ? array_map( function ( $x ) { return array( 'id' => $x->term_id, 'name' => $x->name ); }, $t ) : array(); };
	$plans = array(); if ( function_exists( 'dnp_projects' ) ) { foreach ( dnp_projects() as $slug => $pp ) { $plans[] = array( 'slug' => $slug, 'name' => $pp['name'] ); } }
	oay_acc_ok( array( 'projects' => $terms( 'projects' ), 'types' => $terms( 'land_type' ), 'plans' => $plans, 'cost' => OAY_FEATURE_COST, 'packages' => oay_packages_out(), 'google' => trim( (string) get_option( 'oay_google_client_id', '' ) ) ) );
}
/** One photo per request (JPEG/PNG/WebP as base64), resized on the phone before sending. */
function oay_acc_upload() {
	$u   = oay_acc_need_user();
	$b64 = oay_acc_in(); $b64 = isset( $b64['data'] ) ? (string) $b64['data'] : '';
	if ( preg_match( '/^data:image\/(jpeg|png|webp);base64,/', $b64, $m ) ) { $b64 = substr( $b64, strpos( $b64, ',' ) + 1 ); } else { oay_acc_err( 'صورة غير صالحة' ); }
	$bin = base64_decode( $b64, true );
	if ( ! $bin || strlen( $bin ) > 8 * MB_IN_BYTES ) { oay_acc_err( 'حجم الصورة كبير' ); }
	$ext = 'jpeg' === $m[1] ? 'jpg' : $m[1];
	$up  = wp_upload_bits( 'land-' . $u->ID . '-' . wp_generate_password( 8, false, false ) . '.' . $ext, null, $bin );
	if ( ! empty( $up['error'] ) ) { oay_acc_err( 'تعذّر رفع الصورة' ); }
	$type = wp_check_filetype( $up['file'] );
	if ( ! in_array( $type['type'], array( 'image/jpeg', 'image/png', 'image/webp' ), true ) || ! @getimagesize( $up['file'] ) ) { @unlink( $up['file'] ); oay_acc_err( 'صورة غير صالحة' ); }
	require_once ABSPATH . 'wp-admin/includes/image.php';
	$aid = wp_insert_attachment( array( 'post_mime_type' => $type['type'], 'post_title' => 'صورة أرض', 'post_status' => 'inherit', 'post_author' => $u->ID ), $up['file'] );
	wp_update_attachment_metadata( $aid, wp_generate_attachment_metadata( $aid, $up['file'] ) );
	update_post_meta( $aid, '_oay_app_upload', $u->ID );
	oay_acc_ok( array( 'id' => $aid, 'url' => wp_get_attachment_image_url( $aid, 'medium_large' ) ) );
}
function oay_acc_num( $k ) { return preg_replace( '/[^\d.]/', '', oay_acc_arg( $k, 30 ) ); }
function oay_acc_submit() {
	$u = oay_acc_need_user();
	oay_acc_limit( 'submit_' . $u->ID, 20 );
	$title = sanitize_text_field( oay_acc_arg( 'title', 120 ) );
	$desc  = sanitize_textarea_field( oay_acc_arg( 'description', 3000 ) );
	$area  = oay_acc_num( 'area' ); $price = oay_acc_num( 'price' );
	if ( mb_strlen( $title ) < 3 ) { oay_acc_err( 'اكتب عنواناً للإعلان' ); }
	if ( ! $area ) { oay_acc_err( 'اكتب مساحة الأرض' ); }
	if ( ! $price ) { oay_acc_err( 'اكتب السعر' ); }
	$in   = oay_acc_in();
	$pics = array();
	foreach ( (array) ( isset( $in['photos'] ) ? $in['photos'] : array() ) as $aid ) {
		$aid = absint( $aid );
		if ( $aid && (int) get_post_meta( $aid, '_oay_app_upload', true ) === $u->ID ) { $pics[] = $aid; }
	}
	$pics = array_slice( array_unique( $pics ), 0, 10 );
	$sl = sanitize_key( oay_acc_arg( 'plan', 60 ) ); $nn = trim( oay_acc_arg( 'land_number', 30 ) );
	if ( $sl && '' !== $nn && ! oay_is_office( $u ) ) {   // a plot of a plan: it must be there, and not offered already
		$i = oay_plan_plot( $sl, $nn );
		if ( ! $i ) { oay_acc_err( 'رقم القطعة غير موجود في مخطط المشروع' ); }
		if ( $i['listed'] ) { oay_acc_err( 'هذه القطعة معروضة على المخطط مسبقاً' ); }
	}
	$pid  = wp_insert_post( array( 'post_type' => 'lands', 'post_status' => 'pending', 'post_title' => $title, 'post_content' => $desc, 'post_author' => $u->ID ), true );
	if ( is_wp_error( $pid ) ) { oay_acc_err( 'تعذّر حفظ الإعلان' ); }
	oay_acc_save_fields( $pid, $pics, true );
	// tell the office
	$link = admin_url( 'admin.php?page=oay-requests' );
	wp_mail( get_option( 'admin_email' ), 'طلب عرض أرض جديد من التطبيق: ' . $title,
		"وصل طلب جديد لعرض أرض من التطبيق وينتظر موافقتك.\n\nالعنوان: $title\nالمساحة: $area قدم²\nالسعر: $price درهم\nصاحب الطلب: {$u->display_name} ({$u->user_email}) " . get_post_meta( $pid, '_oay_owner_phone', true ) . "\n\nللمراجعة والموافقة:\n$link" );
	oay_push_to( oay_notif_filter( oay_admin_ids(), 'reqs' ), 'طلب عرض أرض جديد', $title, array( 'open' => 'admin' ) );
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $u->ID, 'land_add', '«' . $title . '» · ' . number_format( $price ) . ' د.إ', 'land:' . $pid ); }
	oay_acc_ok( array( 'id' => $pid ) );
}
/** Writes the form fields of a land (from the owner's submission or the admin's edit). */
function oay_acc_save_fields( $pid, $pics = null, $new = false ) {
	$in = oay_acc_in();
	$has = function ( $k ) use ( $in ) { return array_key_exists( $k, $in ); };
	$map = array( 'area' => '_oay_area', 'price' => '_oay_price', 'down_payment' => '_oay_down_payment', 'installments' => '_oay_installments', 'pay_every' => '_oay_pay_every' );
	foreach ( $map as $k => $mk ) { if ( $new || $has( $k ) ) { update_post_meta( $pid, $mk, oay_acc_num( $k ) ); } }
	$txt = array( 'land_number' => array( '_oay_land_number', 30 ), 'permit' => array( '_oay_permit', 60 ), 'location' => array( '_oay_location', 160 ) );
	foreach ( $txt as $k => $d ) { if ( $new || $has( $k ) ) { update_post_meta( $pid, $d[0], sanitize_text_field( oay_acc_arg( $k, $d[1] ) ) ); } }
	if ( $new || $has( 'phone' ) ) { update_post_meta( $pid, '_oay_owner_phone', preg_replace( '/[^\d+]/', '', oay_acc_arg( 'phone', 20 ) ) ); }
	if ( $new ) { update_post_meta( $pid, '_oay_status', 'available' ); update_post_meta( $pid, '_oay_from_app', 1 ); }
	if ( $new || $has( 'maps_url' ) ) { $maps = esc_url_raw( oay_acc_arg( 'maps_url', 400 ) ); update_post_meta( $pid, '_oay_maps_url', $maps && preg_match( '#^https://#', $maps ) ? $maps : '' ); }
	if ( $new || $has( 'plan' ) ) {
		$plan = sanitize_key( oay_acc_arg( 'plan', 60 ) ); $proj = $plan && function_exists( 'dnp_projects' ) ? ( dnp_projects()[ $plan ] ?? null ) : null;
		update_post_meta( $pid, '_oay_plan_slug', $proj ? $plan : '' );
		if ( $proj && ! empty( $proj['terms'] ) ) { $t = get_term_by( 'slug', $proj['terms'][0], 'projects' ); if ( $t ) { wp_set_object_terms( $pid, $t->term_id, 'projects', false ); } }
	}
	if ( absint( oay_acc_arg( 'project', 10 ) ) ) { wp_set_object_terms( $pid, absint( oay_acc_arg( 'project', 10 ) ), 'projects', false ); }
	if ( absint( oay_acc_arg( 'land_type', 10 ) ) ) { wp_set_object_terms( $pid, absint( oay_acc_arg( 'land_type', 10 ) ), 'land_type', false ); }
	if ( is_array( $pics ) && $pics ) {
		set_post_thumbnail( $pid, $pics[0] ); update_post_meta( $pid, 'land_gallery_images', $pics );
		foreach ( $pics as $aid ) { wp_update_post( array( 'ID' => $aid, 'post_parent' => $pid ) ); }
	}
}

/* ---------------- the interactive plan: an approved land with a plot number appears on its project's plan ---------------- */
function oay_plan_plot( $slug, $n ) {
	if ( ! $slug || '' === (string) $n || ! function_exists( 'dnp_projects' ) ) { return null; }
	$proj = dnp_projects()[ $slug ] ?? null; if ( ! $proj ) { return null; }
	static $cache = array();
	if ( ! isset( $cache[ $slug ] ) ) { $j = json_decode( (string) @file_get_contents( WP_PLUGIN_DIR . '/alyassi-dabdaba-plan/assets/p/' . $slug . '/plan.json' ), true ); $cache[ $slug ] = array(); foreach ( (array) ( $j['plots'] ?? array() ) as $q ) { if ( empty( $q['am'] ) && isset( $q['n'] ) ) { $cache[ $slug ][ (string) $q['n'] ] = $q; } } }
	$q = $cache[ $slug ][ (string) $n ] ?? null; if ( ! $q ) { return null; }
	$st = get_option( $proj['opt'] ); $cur = is_array( $st ) && isset( $st['plots'][ (string) $n ] ) ? $st['plots'][ (string) $n ] : null;
	return array( 'proj' => $proj, 'plot' => $q, 'listed' => $cur && ! empty( $cur['s'] ), 'cur' => $cur );
}
function oay_plan_write( $proj, $fn ) {
	$st = get_option( $proj['opt'] ); if ( ! is_array( $st ) ) { return false; }
	$st['plots'] = isset( $st['plots'] ) && is_array( $st['plots'] ) ? $st['plots'] : array();
	if ( false === $fn( $st ) ) { return false; }
	$st['updated'] = wp_date( 'Y-m-d' );
	update_option( $proj['opt'], $st, false );   // the app's notification for new plots listens to this
	update_option( $proj['rev'], (int) get_option( $proj['rev'] ) + 1, false );
	if ( function_exists( 'dnp_after_save' ) ) { dnp_after_save( $proj ); }
	return true;
}
function oay_plan_add( $pid ) {
	$slug = get_post_meta( $pid, '_oay_plan_slug', true ); $n = trim( (string) get_post_meta( $pid, '_oay_land_number', true ) );
	if ( ! $slug || '' === $n ) { delete_post_meta( $pid, '_oay_plan_msg' ); return; }
	$i = oay_plan_plot( $slug, $n );
	if ( ! $i ) { update_post_meta( $pid, '_oay_plan_msg', 'رقم القطعة غير موجود في مخطط المشروع' ); return; }
	if ( $i['listed'] && (int) get_post_meta( $pid, '_oay_plan_added', true ) !== 1 ) { update_post_meta( $pid, '_oay_plan_msg', 'القطعة معروضة مسبقاً على المخطط — لم تُغيَّر' ); return; }
	$total = (int) get_post_meta( $pid, '_oay_price', true ); $ft = (float) ( $i['plot']['ft'] ?? 0 );
	oay_plan_write( $i['proj'], function ( &$st ) use ( $n, $total, $ft ) {
		$e = array( 's' => 'av' ); if ( $total ) { $e['total'] = $total; if ( $ft ) { $e['ppf'] = (int) round( $total / $ft ); } }
		$st['plots'][ (string) $n ] = $e;
	} );
	update_post_meta( $pid, '_oay_plan_added', 1 ); update_post_meta( $pid, '_oay_plan_msg', 'أُضيفت على المخطط التفاعلي كمتاحة' );
}
function oay_plan_remove( $pid ) {
	if ( (int) get_post_meta( $pid, '_oay_plan_added', true ) !== 1 ) { return; }
	$slug = get_post_meta( $pid, '_oay_plan_slug', true ); $n = (string) get_post_meta( $pid, '_oay_land_number', true );
	$i = oay_plan_plot( $slug, $n );
	// still as this ad wrote it: if the office has edited the plot since (price, status, plan of payment…), it is the office's and stays
	$c = $i ? (array) $i['cur'] : array(); $same = 'av' === ( $c['s'] ?? '' ) && (int) ( $c['total'] ?? 0 ) === (int) get_post_meta( $pid, '_oay_price', true ) && ! array_diff( array_keys( array_filter( $c ) ), array( 's', 'total', 'ppf' ) );
	if ( $i && $i['listed'] && $same ) { oay_plan_write( $i['proj'], function ( &$st ) use ( $n ) { unset( $st['plots'][ $n ] ); } ); }
	delete_post_meta( $pid, '_oay_plan_added' ); update_post_meta( $pid, '_oay_plan_msg', 'أُزيلت من المخطط التفاعلي' );
}
add_action( 'transition_post_status', function ( $new, $old, $post ) {
	if ( 'lands' !== $post->post_type || ! get_post_meta( $post->ID, '_oay_from_app', true ) || $new === $old ) { return; }
	if ( 'publish' === $new ) { oay_plan_add( $post->ID ); }
	elseif ( 'publish' === $old ) { oay_plan_remove( $post->ID ); }
}, 10, 3 );
function oay_acc_plotcheck() {
	$i = oay_plan_plot( sanitize_key( oay_acc_arg( 'plan', 60 ) ), trim( oay_acc_arg( 'n', 30 ) ) );
	oay_acc_ok( array( 'exists' => (bool) $i, 'listed' => $i ? $i['listed'] : false, 'ft' => $i ? (float) ( $i['plot']['ft'] ?? 0 ) : 0 ) );
}

/* ---------------- approve / reject (from the app or the dashboard) ---------------- */
function oay_acc_review( $pid, $approve, $note = '', $by = 0 ) {
	$p = get_post( $pid ); if ( ! $p || 'lands' !== $p->post_type ) { return 'غير موجود'; }
	if ( $approve ) { oay_land_touch( $pid, true ); }   // the 20-day count starts at the approval
	if ( $by && function_exists( 'oay_audit' ) ) { oay_audit( $by, $approve ? 'land_ok' : 'land_no', '«' . $p->post_title . '»' . ( $note ? ' — ' . $note : '' ), 'land:' . $pid ); }
	$owner = get_userdata( $p->post_author );
	if ( $approve ) {
		wp_update_post( array( 'ID' => $pid, 'post_status' => 'publish' ) ); delete_post_meta( $pid, '_oay_reject_note' );
		if ( $owner ) { wp_mail( $owner->user_email, 'تمت الموافقة على عرض أرضك', "مرحباً {$owner->display_name}،\n\nتمت الموافقة على إعلانك «{$p->post_title}» وأصبح معروضاً في تطبيق عمر الياسي للعقارات.\n\nعمر الياسي للعقارات" ); }
	} else {
		wp_update_post( array( 'ID' => $pid, 'post_status' => 'draft' ) ); update_post_meta( $pid, '_oay_reject_note', $note );
		if ( $owner ) { wp_mail( $owner->user_email, 'بخصوص طلب عرض أرضك', "مرحباً {$owner->display_name}،\n\nلم تتم الموافقة على إعلانك «{$p->post_title}»" . ( $note ? ":\n$note" : '.' ) . "\n\nعمر الياسي للعقارات" ); }
	}
	if ( $owner ) { oay_push_to( oay_notif_filter( array( $owner->ID ), 'reqs' ), $approve ? 'تمت الموافقة على إعلانك ✓' : 'بخصوص إعلانك', '«' . $p->post_title . '»' . ( $approve ? ' أصبح معروضاً في التطبيق' : ' لم تتم الموافقة عليه' ), array( 'open' => 'account' ) ); }
	return (string) get_post_meta( $pid, '_oay_plan_msg', true );
}

/** the company, office or broker (not the company's own team) an ad is from → the name and kind shown on the land */
function oay_pub_of( $uid ) {
	static $c = array(); if ( array_key_exists( $uid, $c ) ) { return $c[ $uid ]; }
	$u = get_userdata( $uid ); $co = $u ? (string) get_user_meta( $uid, 'oay_company', true ) : '';
	return $c[ $uid ] = ( $u && ! oay_is_team( $u ) && get_user_meta( $uid, 'oay_verified', true ) ) ? array( 'id' => (int) $uid, 'name' => $co ?: $u->display_name, 'kind' => function_exists( 'oay_kind_label' ) ? oay_kind_label( $uid ) : 'مكتب عقاري' ) : null;
}
function oay_acc_card( $p, $mine = false ) {
	$pics = array_values( array_filter( array_map( 'absint', (array) get_post_meta( $p->ID, 'land_gallery_images', true ) ) ) );
	$th   = get_post_thumbnail_id( $p->ID ); if ( $th && ! in_array( $th, $pics, true ) ) { array_unshift( $pics, $th ); }
	$tt   = function ( $tax ) use ( $p ) { $t = get_the_terms( $p->ID, $tax ); return $t && ! is_wp_error( $t ) ? $t[0]->name : ''; };
	$c = array(
		'id' => $p->ID, 'title' => $p->post_title, 'description' => $p->post_content,
		'area' => (float) get_post_meta( $p->ID, '_oay_area', true ), 'price' => (float) get_post_meta( $p->ID, '_oay_price', true ),
		'down' => (float) get_post_meta( $p->ID, '_oay_down_payment', true ), 'installments' => (int) get_post_meta( $p->ID, '_oay_installments', true ), 'every' => min( 12, (int) get_post_meta( $p->ID, '_oay_pay_every', true ) ),
		'number' => (string) get_post_meta( $p->ID, '_oay_land_number', true ), 'location' => (string) get_post_meta( $p->ID, '_oay_location', true ),
		'maps' => (string) get_post_meta( $p->ID, '_oay_maps_url', true ), 'project' => $tt( 'projects' ), 'type' => $tt( 'land_type' ),
		'status' => (string) get_post_meta( $p->ID, '_oay_status', true ), 'date' => get_post_time( 'U', true, $p ) * 1000,
		'photos' => array_values( array_filter( array_map( function ( $a ) { return wp_get_attachment_image_url( $a, 'large' ); }, $pics ) ) ),
		'url' => get_permalink( $p ), 'featured' => oay_is_featured( $p->ID ), 'featUntil' => oay_is_featured( $p->ID ) ? oay_feat_until( $p->ID ) : 0, 'slider' => oay_in_slider( $p->ID ), 'sliderUntil' => (int) get_post_meta( $p->ID, '_oay_slider_until', true ),
		'plan' => (string) get_post_meta( $p->ID, '_oay_plan_slug', true ), 'onPlan' => (int) get_post_meta( $p->ID, '_oay_plan_added', true ) === 1,
		'seller' => get_user_meta( $p->post_author, 'oay_verified', true ) ? (string) get_user_meta( $p->post_author, 'oay_company', true ) : '',
		'pub' => oay_pub_of( (int) $p->post_author ), 'byAdmin' => user_can( (int) $p->post_author, 'manage_options' ), 'rating' => oay_rating_summary( (int) $p->post_author ),
		'adv' => function_exists( 'oay_adv_of' ) ? oay_adv_of( (int) $p->post_author ) : null,
		'age' => oay_land_age( $p ), 'goneAt' => oay_land_ages( $p ) ? ( oay_land_fresh( $p->ID ) + 2 * OAY_AGE_DAYS * DAY_IN_SECONDS ) * 1000 : 0,
		'by' => (int) $p->post_author,   // lets the app know the signed-in member's own listings   // the member's approved photo + logo (none: the office's)
	);
	if ( 'admin' === $mine ) {
		$o = get_userdata( $p->post_author );
		$c += array( 'review' => 'publish' === $p->post_status ? 'approved' : ( 'pending' === $p->post_status ? 'pending' : 'rejected' ), 'note' => (string) get_post_meta( $p->ID, '_oay_reject_note', true ),
			'planMsg' => (string) get_post_meta( $p->ID, '_oay_plan_msg', true ), 'ownerPhone' => (string) get_post_meta( $p->ID, '_oay_owner_phone', true ), 'permit' => (string) get_post_meta( $p->ID, '_oay_permit', true ),
			'owner' => $o ? array( 'id' => $o->ID, 'name' => $o->display_name, 'email' => $o->user_email ) : null,
			'projectId' => ( $t = get_the_terms( $p->ID, 'projects' ) ) && ! is_wp_error( $t ) ? $t[0]->term_id : 0, 'typeId' => ( $t = get_the_terms( $p->ID, 'land_type' ) ) && ! is_wp_error( $t ) ? $t[0]->term_id : 0 );
		return $c;
	}
	if ( $mine ) { $c['review'] = 'publish' === $p->post_status ? 'approved' : ( 'pending' === $p->post_status ? 'pending' : 'rejected' ); $c['note'] = (string) get_post_meta( $p->ID, '_oay_reject_note', true ); }
	return $c;
}
/* ---------------- an ad from a member (team, broker, office) ages: 10 days available → 10 days «معلقة» (orange)
 *                  → «محذوف» (purple). Its owner is told two days before; «تحديث الحالة» starts it again. ---------------- */
const OAY_AGE_DAYS = 10;
function oay_land_ages( $p ) { return ! user_can( (int) $p->post_author, 'manage_options' ) && get_post_meta( $p->ID, '_oay_ages', true ); }   // the management's own ads, and the ads approved before the rule (22 Dec 2026), stay
function oay_land_fresh( $pid ) {
	$t = (int) get_post_meta( $pid, '_oay_fresh', true );
	if ( ! $t ) { $t = time(); update_post_meta( $pid, '_oay_fresh', $t ); }   // ads approved before this rule: counted from today
	return $t;
}
function oay_land_touch( $pid, $start = false ) { if ( $start ) { update_post_meta( $pid, '_oay_ages', 1 ); } update_post_meta( $pid, '_oay_fresh', time() ); delete_post_meta( $pid, '_oay_warned' ); delete_post_meta( $pid, '_oay_gone_seen' ); }
function oay_land_age( $p ) {
	if ( 'publish' !== $p->post_status || ! oay_land_ages( $p ) ) { return 'av'; }
	$d = ( time() - oay_land_fresh( $p->ID ) ) / DAY_IN_SECONDS;
	return $d < OAY_AGE_DAYS ? 'av' : ( $d < 2 * OAY_AGE_DAYS ? 'stale' : 'gone' );
}
/** the owner (or the office): «تحديث الحالة» — still available, or sold */
function oay_acc_refresh() {
	$u = oay_acc_need_user(); $p = get_post( absint( oay_acc_arg( 'id', 12 ) ) );
	if ( ! $p || 'lands' !== $p->post_type || ( (int) $p->post_author !== $u->ID && ! oay_acc_can( $u, 'listings' ) ) ) { oay_acc_err( 'غير موجود', 404 ); }
	if ( 'publish' !== $p->post_status ) { oay_acc_err( 'الإعلان غير معروض' ); }
	if ( 'sold' === oay_acc_arg( 'status', 10 ) ) {
		wp_trash_post( $p->ID );
		if ( function_exists( 'oay_audit' ) ) { oay_audit( $u->ID, 'land_del', '«' . $p->post_title . '» — بيعت', 'land:' . $p->ID ); }
		oay_acc_ok( array( 'sold' => true ) );
	}
	oay_land_touch( $p->ID ); if ( (int) get_post_meta( $p->ID, '_oay_plan_added', true ) !== 1 ) { oay_plan_add( $p->ID ); }   // back on the plan, if it was taken off after 20 days
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $u->ID, 'land_refresh', '«' . $p->post_title . '» — ما زالت متاحة', 'land:' . $p->ID ); }
	oay_acc_ok( array( 'item' => oay_acc_card( get_post( $p->ID ), true ) ) );
}
add_action( 'init', function () { if ( ! wp_next_scheduled( 'oay_land_age_tick' ) ) { wp_schedule_event( time() + 300, 'hourly', 'oay_land_age_tick' ); } } );
add_action( 'oay_land_age_tick', function () {
	foreach ( get_posts( array( 'post_type' => 'lands', 'post_status' => 'publish', 'numberposts' => 500, 'meta_key' => '_oay_from_app' ) ) as $p ) {
		if ( ! oay_land_ages( $p ) ) { continue; }
		$f = oay_land_fresh( $p->ID ); $d = ( time() - $f ) / DAY_IN_SECONDS;
		if ( $d >= 2 * OAY_AGE_DAYS - 2 && $d < 2 * OAY_AGE_DAYS && (int) get_post_meta( $p->ID, '_oay_warned', true ) !== $f ) {
			update_post_meta( $p->ID, '_oay_warned', $f );
			oay_push_to( array( (int) $p->post_author ), '⏳ قم بتحديث حالة الأرض', '«' . $p->post_title . '» ستُحذف بعد يومين — اضغط لتحديث حالتها إن كانت ما زالت متاحة', array( 'open' => 'account' ) );
		}
		if ( $d >= 2 * OAY_AGE_DAYS && (int) get_post_meta( $p->ID, '_oay_gone_seen', true ) !== $f ) {
			update_post_meta( $p->ID, '_oay_gone_seen', $f ); oay_plan_remove( $p->ID );   // the plan does not go on offering it
			if ( function_exists( 'oay_audit' ) ) { oay_audit( (int) $p->post_author, 'land_gone', '«' . $p->post_title . '» — حُذفت تلقائياً (لم تُحدَّث 20 يوماً)', 'land:' . $p->ID ); }
		}
	}
} );
function oay_acc_mine() {
	$u = oay_acc_need_user();
	$q = get_posts( array( 'post_type' => 'lands', 'author' => $u->ID, 'post_status' => array( 'publish', 'pending', 'draft' ), 'numberposts' => 50, 'meta_key' => '_oay_from_app' ) );
	oay_acc_ok( array( 'items' => array_map( function ( $p ) { return oay_acc_card( $p, true ); }, $q ) ) );
}
function oay_acc_delete() {
	$u = oay_acc_need_user(); $p = get_post( absint( oay_acc_arg( 'id', 12 ) ) );
	if ( ! $p || 'lands' !== $p->post_type || (int) $p->post_author !== $u->ID ) { oay_acc_err( 'غير موجود', 404 ); }
	wp_trash_post( $p->ID ); if ( function_exists( 'oay_audit' ) ) { oay_audit( $u->ID, 'land_del', '«' . $p->post_title . '»', 'land:' . $p->ID ); } oay_acc_ok();
}
/** Approved lands from owners, for the app. */
function oay_acc_public() {
	$q = get_posts( array( 'post_type' => 'lands', 'post_status' => 'publish', 'numberposts' => 200, 'meta_key' => '_oay_from_app', 'orderby' => 'date', 'order' => 'DESC' ) );
	$q = array_values( array_filter( $q, function ( $p ) { return ! get_user_meta( $p->post_author, 'oay_banned', true ); } ) );
	$me = oay_acc_user_from_token( oay_acc_arg( 'token', 120 ) );
	if ( $me ) {
		$bl = oay_blocked_ids( $me->ID ); $hid = oay_hidden_ids( $me->ID, 'lands' );
		if ( $bl || $hid ) { $q = array_values( array_filter( $q, function ( $p ) use ( $bl, $hid ) { return ! in_array( (int) $p->post_author, $bl, true ) && ! in_array( (int) $p->ID, $hid, true ); } ) ); }
	}
	$items = array_map( 'oay_acc_card', $q );
	if ( ! oay_is_office( $me ) ) { $items = array_values( array_filter( $items, function ( $c ) use ( $me ) { return 'gone' !== $c['age'] || ( $me && (int) $c['by'] === $me->ID ); } ) ); }   // a deleted ad: only the office and its owner still see it (purple)
	usort( $items, function ( $a, $b ) { return ( $b['featured'] <=> $a['featured'] ) ?: ( $b['date'] <=> $a['date'] ); } );   // featured first, then newest
	oay_acc_ok( array( 'items' => $items ) );
}

/* ---------------- points: an owner spends points to feature a land ---------------- */
function oay_acc_feature() {
	$u = oay_acc_need_user(); $p = get_post( absint( oay_acc_arg( 'id', 12 ) ) );
	$pkg = oay_acc_arg( 'pkg', 10 ); if ( ! isset( OAY_PACKAGES[ $pkg ] ) ) { $pkg = 'week'; }
	$admin = oay_acc_is_admin( $u );
	if ( ! $p || 'lands' !== $p->post_type || ( (int) $p->post_author !== $u->ID && ! $admin ) ) { oay_acc_err( 'غير موجود', 404 ); }
	if ( 'publish' !== $p->post_status && 'pending' !== $p->post_status ) { oay_acc_err( 'لا يمكن تمييز إعلان مرفوض' ); }
	if ( $admin ) { oay_apply_package( $p->ID, $pkg ); oay_acc_ok( array( 'points' => -1, 'item' => oay_acc_card( get_post( $p->ID ), true ) ) ); }   // admins: unlimited
	if ( ! get_user_meta( $u->ID, 'oay_verified', true ) ) { oay_acc_err( 'تمييز الإعلانات متاح للحسابات الموثّقة — وثّق حسابك من «المزيد ← توثيق حسابك»' ); }
	$cost = OAY_PACKAGES[ $pkg ]['pts'];
	$pts = (int) get_user_meta( $u->ID, 'oay_points', true );
	if ( $pts < $cost ) { oay_acc_err( 'رصيدك ' . $pts . ' نقطة — باقة «' . OAY_PACKAGES[ $pkg ]['name'] . '» تحتاج ' . $cost . ' نقطة' ); }
	update_user_meta( $u->ID, 'oay_points', $pts - $cost ); oay_apply_package( $p->ID, $pkg );
	oay_acc_ok( array( 'points' => $pts - $cost, 'item' => oay_acc_card( get_post( $p->ID ), true ) ) );
}

/* ---------------- admin (from the app, signed in with an administrator account) ---------------- */
function oay_acc_adm_ads() {
	oay_acc_need_perm( 'listings' );
	$st = oay_acc_arg( 'status', 20 ); $st = in_array( $st, array( 'pending', 'publish', 'draft' ), true ) ? $st : array( 'pending', 'publish', 'draft' );
	$args = array( 'post_type' => 'lands', 'post_status' => $st, 'numberposts' => 200, 'meta_key' => '_oay_from_app' );
	if ( absint( oay_acc_arg( 'user', 12 ) ) ) { $args['author'] = absint( oay_acc_arg( 'user', 12 ) ); }
	$items = array_map( function ( $p ) { return oay_acc_card( $p, 'admin' ); }, get_posts( $args ) );
	$c = function ( $s ) { return (int) ( new WP_Query( array( 'post_type' => 'lands', 'post_status' => $s, 'meta_key' => '_oay_from_app', 'fields' => 'ids', 'posts_per_page' => 1 ) ) )->found_posts; };
	oay_acc_ok( array( 'items' => $items, 'counts' => array( 'pending' => $c( 'pending' ), 'publish' => $c( 'publish' ), 'draft' => $c( 'draft' ) ) ) );
}
function oay_acc_adm_post() { $p = get_post( absint( oay_acc_arg( 'id', 12 ) ) ); if ( ! $p || 'lands' !== $p->post_type ) { oay_acc_err( 'غير موجود', 404 ); } return $p; }
function oay_acc_adm_review() {
	oay_acc_need_perm( 'listings' ); $p = oay_acc_adm_post();
	$msg = oay_acc_review( $p->ID, '1' === oay_acc_arg( 'approve', 2 ), sanitize_text_field( oay_acc_arg( 'note', 200 ) ), oay_acc_need_user()->ID );
	oay_acc_ok( array( 'item' => oay_acc_card( get_post( $p->ID ), 'admin' ), 'planMsg' => $msg ) );
}
function oay_acc_adm_save() {
	oay_acc_need_perm( 'listings' ); $p = oay_acc_adm_post();
	$t = sanitize_text_field( oay_acc_arg( 'title', 120 ) );
	wp_update_post( array( 'ID' => $p->ID, 'post_title' => $t ? $t : $p->post_title, 'post_content' => sanitize_textarea_field( oay_acc_arg( 'description', 3000 ) ) ) );
	$wasOnPlan = (int) get_post_meta( $p->ID, '_oay_plan_added', true ) === 1;
	if ( $wasOnPlan ) { oay_plan_remove( $p->ID ); }
	oay_acc_save_fields( $p->ID );
	if ( 'publish' === get_post_status( $p->ID ) ) { oay_plan_add( $p->ID ); oay_land_touch( $p->ID ); }   // keeps the plan in step with the edited plot / price
	if ( function_exists( 'oay_audit' ) ) { oay_audit( oay_acc_need_user()->ID, 'land_edit', '«' . get_the_title( $p->ID ) . '»', 'land:' . $p->ID ); }
	oay_acc_ok( array( 'item' => oay_acc_card( get_post( $p->ID ), 'admin' ) ) );
}
function oay_acc_adm_delete() { $me = oay_acc_need_perm( 'listings' ); $p = oay_acc_adm_post(); wp_trash_post( $p->ID ); if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'land_del', '«' . $p->post_title . '»', 'land:' . $p->ID ); } oay_acc_ok(); }
function oay_acc_adm_feature() {
	oay_acc_need_perm( 'listings' ); $p = oay_acc_adm_post();
	$pkg = oay_acc_arg( 'pkg', 10 );
	if ( isset( OAY_PACKAGES[ $pkg ] ) ) { oay_apply_package( $p->ID, $pkg ); }
	elseif ( '1' === oay_acc_arg( 'on', 2 ) ) { update_post_meta( $p->ID, '_oay_featured', 1 ); delete_post_meta( $p->ID, '_oay_featured_until' ); }   // permanent
	else { delete_post_meta( $p->ID, '_oay_featured' ); delete_post_meta( $p->ID, '_oay_featured_until' ); delete_post_meta( $p->ID, '_oay_slider_until' ); }
	oay_acc_ok( array( 'item' => oay_acc_card( get_post( $p->ID ), 'admin' ) ) );
}
/** what a team member who is not the admin may see of another account: the name, picture, the office badge and their ads —
 *  never points, permissions, the verification request (office name, phone) or ban state; email and phone only with «متابعة العملاء» */
function oay_acc_staff_view( $row, $me ) {
	if ( ! is_array( $row ) || oay_acc_is_admin( $me ) ) { return $row; }
	$keep = array( 'id', 'name', 'company', 'verified', 'team', 'avatar', 'online', 'last', 'joined', 'ads', 'admin', 'role' );
	if ( oay_acc_can( $me, 'leads' ) ) { $keep[] = 'email'; $keep[] = 'phone'; }
	return array_intersect_key( $row, array_flip( $keep ) ) + array( 'limited' => true );
}
function oay_acc_adm_userrow( $u ) {
	$n = (int) ( new WP_Query( array( 'post_type' => 'lands', 'author' => $u->ID, 'post_status' => array( 'publish', 'pending', 'draft' ), 'meta_key' => '_oay_from_app', 'fields' => 'ids', 'posts_per_page' => 1 ) ) )->found_posts;
	return oay_acc_userdata( $u ) + array( 'joined' => strtotime( $u->user_registered ) * 1000, 'ads' => $n );
}
function oay_acc_adm_users() {
	$me = oay_acc_need_office(); $q = sanitize_text_field( oay_acc_arg( 'q', 80 ) );
	$args = array( 'number' => 200, 'orderby' => 'registered', 'order' => 'DESC', 'meta_key' => 'oay_app_user' );
	if ( $q ) { unset( $args['meta_key'] ); $args['search'] = '*' . $q . '*'; $args['search_columns'] = array( 'user_email', 'display_name', 'user_login' ); }
	$found = get_users( $args ); $ph = ltrim( preg_replace( '/\D/', '', $q ), '0' );
	if ( strlen( $ph ) >= 6 ) {   // by phone too: whoever forgot the e-mail they signed up with
		$has = wp_list_pluck( $found, 'ID' ); $ph = preg_replace( '/^971/', '', $ph );
		foreach ( get_users( array( 'number' => 50, 'meta_key' => 'oay_phone', 'meta_value' => $ph, 'meta_compare' => 'LIKE' ) ) as $x ) { if ( ! in_array( $x->ID, $has, true ) ) { $found[] = $x; } }
	}
	oay_acc_ok( array( 'items' => array_map( function ( $u ) use ( $me ) { return oay_acc_staff_view( oay_acc_adm_userrow( $u ), $me ); }, $found ) ) );
}
function oay_acc_adm_target() { $u = get_userdata( absint( oay_acc_arg( 'id', 12 ) ) ); if ( ! $u ) { oay_acc_err( 'غير موجود', 404 ); } return $u; }
function oay_acc_adm_user() {
	$me = oay_acc_need_office(); $u = oay_acc_adm_target();
	$ads = get_posts( array( 'post_type' => 'lands', 'author' => $u->ID, 'post_status' => array( 'publish', 'pending', 'draft' ), 'numberposts' => 100, 'meta_key' => '_oay_from_app' ) );
	oay_acc_ok( array( 'canPic' => oay_can_avatar( $me, $u ), 'user' => oay_acc_staff_view( oay_acc_adm_userrow( $u ), $me ), 'ads' => array_map( function ( $p ) { return oay_acc_card( $p, 'admin' ); }, $ads ) ) );
}
/** The management only: a member's shown name, and the «موثّق ✓» badge given or taken back without a request */
function oay_acc_adm_ident() {
	$me = oay_acc_need_admin(); $u = oay_acc_adm_target(); $did = array();
	$name = trim( sanitize_text_field( oay_acc_arg( 'name', 80 ) ) );
	if ( '' !== $name && $name !== $u->display_name ) {
		if ( mb_strlen( $name ) < 2 ) { oay_acc_err( 'الاسم قصير جداً' ); }
		wp_update_user( array( 'ID' => $u->ID, 'display_name' => $name, 'first_name' => $name, 'nickname' => $name ) ); $did[] = 'الاسم: ' . $name;
	}
	if ( isset( oay_acc_in()['phone'] ) ) {   // the mobile number (an older app does not send it: nothing changes)
		$ph = preg_replace( '/[^\d+]/', '', oay_acc_arg( 'phone', 20 ) );
		if ( '' !== $ph && ! preg_match( '/^(\+971(5\d{8}|[234679]\d{7})|\+(?!971)\d{8,15}|0?5\d{8})$/', $ph ) ) { oay_acc_err( 'رقم الجوال غير صحيح' ); }
		if ( preg_match( '/^0?(5\d{8})$/', $ph, $m ) ) { $ph = '+971' . $m[1]; }
		if ( $ph !== (string) get_user_meta( $u->ID, 'oay_phone', true ) ) { if ( '' === $ph ) { delete_user_meta( $u->ID, 'oay_phone' ); } else { update_user_meta( $u->ID, 'oay_phone', $ph ); } $did[] = '' === $ph ? 'حذف رقم الجوال' : 'رقم الجوال: ' . $ph; }
	}
	$v = oay_acc_arg( 'verified', 2 );
	if ( '1' === $v && ! get_user_meta( $u->ID, 'oay_verified', true ) ) { update_user_meta( $u->ID, 'oay_verified', 1 ); $did[] = 'توثيق الحساب'; }
	if ( '0' === $v && get_user_meta( $u->ID, 'oay_verified', true ) ) { delete_user_meta( $u->ID, 'oay_verified' ); $did[] = 'إلغاء التوثيق'; }
	if ( $did && function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'user', oay_shown_name( get_userdata( $u->ID ) ) . ': ' . implode( '، ', $did ), 'user:' . $u->ID ); }
	oay_acc_ok( array( 'user' => oay_acc_adm_userrow( get_userdata( $u->ID ) ) ) );
}
function oay_acc_adm_points() {
	$me = oay_acc_need_admin(); $u = oay_acc_adm_target();
	$v = max( 0, (int) get_user_meta( $u->ID, 'oay_points', true ) + (int) oay_acc_arg( 'delta', 8 ) );
	if ( function_exists( 'oay_audit' ) ) { $d = (int) oay_acc_arg( 'delta', 8 ); oay_audit( $me->ID, 'points', oay_shown_name( $u ) . ': ' . ( $d > 0 ? '+' : '' ) . $d . ' نقطة (الرصيد ' . $v . ')', 'user:' . $u->ID ); }
	update_user_meta( $u->ID, 'oay_points', $v ); oay_acc_ok( array( 'user' => oay_acc_adm_userrow( $u ) ) );
}
function oay_acc_adm_ban() {
	$me = oay_acc_need_admin(); $u = oay_acc_adm_target();
	if ( $u->ID === $me->ID || oay_acc_is_admin( $u ) ) { oay_acc_err( 'لا يمكن إيقاف حساب إداري' ); }
	if ( '1' === oay_acc_arg( 'on', 2 ) ) {
		update_user_meta( $u->ID, 'oay_banned', 1 ); delete_user_meta( $u->ID, 'oay_app_tokens' );
		foreach ( get_posts( array( 'post_type' => 'lands', 'author' => $u->ID, 'post_status' => 'publish', 'numberposts' => -1, 'meta_key' => '_oay_from_app' ) ) as $p ) {
			wp_update_post( array( 'ID' => $p->ID, 'post_status' => 'draft' ) ); update_post_meta( $p->ID, '_oay_reject_note', 'الحساب موقوف' );
		}
	} else { delete_user_meta( $u->ID, 'oay_banned' ); }
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, '1' === oay_acc_arg( 'on', 2 ) ? 'ban' : 'unban', oay_shown_name( $u ), 'user:' . $u->ID ); }
	oay_acc_ok( array( 'user' => oay_acc_adm_userrow( get_userdata( $u->ID ) ) ) );
}

/* ---------------- Google sign-in page for the Android app (Google does not allow sign-in inside an app's web view,
   so the app opens this page in the phone's browser; it hands the session back to the app by its link scheme). ---------------- */
add_action( 'init', function () {
	if ( empty( $_GET['oay_app_google'] ) ) { return; }
	$cid = trim( (string) get_option( 'oay_google_client_id', '' ) );
	if ( isset( $_POST['credential'] ) ) {
		$u = oay_acc_google_user( wp_unslash( $_POST['credential'] ) );
		if ( is_wp_error( $u ) ) { wp_die( esc_html( $u->get_error_message() ) ); }
		if ( get_user_meta( $u->ID, 'oay_banned', true ) ) { wp_die( 'هذا الحساب موقوف — تواصل مع الإدارة' ); }
		$dev = preg_replace( '/[^A-Za-z0-9]/', '', (string) ( $_GET['dev'] ?? '' ) );
		$tk = function_exists( 'oay_2fa_ticket' ) ? oay_2fa_ticket( $u, strlen( $dev ) >= 12 ? hash( 'sha256', $dev ) : '' ) : '';   // the management: the code step goes on in the app
		$q = $tk ? '2fa=' . rawurlencode( $tk ) . '&to=' . rawurlencode( oay_2fa_mask( $u->user_email ) ) : 'token=' . rawurlencode( oay_acc_issue_token( $u->ID ) );
		$back = OAY_ACC_SCHEME . '://auth?' . $q;
		$intent = 'intent://auth?' . $q . '#Intent;scheme=' . OAY_ACC_SCHEME . ';package=' . OAY_ACC_SCHEME . ';end';
		nocache_headers();
		echo '<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>تم تسجيل الدخول</title><body style="font-family:Tahoma,sans-serif;text-align:center;padding:60px 20px;background:#0e1c36;color:#fff">'
			. '<h2>تم تسجيل الدخول ✓</h2><p>اضغط للعودة إلى التطبيق</p><p><a id="b" href="' . esc_attr( $intent ) . '" style="display:inline-block;background:#c9a14a;color:#0e1c36;padding:14px 28px;border-radius:12px;font-weight:bold;text-decoration:none">العودة إلى التطبيق</a></p>'
			. '<script>setTimeout(function(){location.href=' . wp_json_encode( $intent ) . '},300)</script></body></html>';
		exit;
	}
	nocache_headers();
	echo '<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>الدخول بحساب جوجل</title>'
		. '<body style="font-family:Tahoma,sans-serif;text-align:center;padding:50px 20px;background:#f6f7fb;color:#0e1c36"><h2>عمر الياسي للعقارات</h2><p>سجّل الدخول بحساب جوجل للمتابعة في التطبيق</p>';
	if ( $cid ) {
		echo '<script src="https://accounts.google.com/gsi/client" async></script>'
			. '<div id="g_id_onload" data-client_id="' . esc_attr( $cid ) . '" data-ux_mode="redirect" data-login_uri="' . esc_url( home_url( '/?oay_app_google=1' . ( ! empty( $_GET['dev'] ) ? '&dev=' . rawurlencode( preg_replace( '/[^A-Za-z0-9]/', '', (string) $_GET['dev'] ) ) : '' ) ) ) . '" data-auto_prompt="false"></div>'
			. '<div style="display:inline-block" class="g_id_signin" data-type="standard" data-size="large" data-text="continue_with" data-locale="ar" data-shape="pill"></div>';
	} else { echo '<p>تسجيل الدخول بجوجل غير مفعّل بعد.</p>'; }
	echo '</body></html>';
	exit;
}, 1 );

/* ---------------- admin: requests page (approve / reject) ---------------- */
add_action( 'admin_menu', function () {
	$n = (int) ( new WP_Query( array( 'post_type' => 'lands', 'post_status' => 'pending', 'meta_key' => '_oay_from_app', 'fields' => 'ids', 'posts_per_page' => 1 ) ) )->found_posts;
	add_menu_page( 'طلبات الأراضي', 'طلبات الأراضي' . ( $n ? ' <span class="awaiting-mod">' . $n . '</span>' : '' ), 'edit_others_posts', 'oay-requests', 'oay_acc_requests_page', 'dashicons-location-alt', 27 );
	add_submenu_page( 'oay-requests', 'إعدادات الحسابات', 'إعدادات الحسابات', 'manage_options', 'oay-accounts', 'oay_acc_settings_page' );
} );
add_action( 'admin_post_oay_review', function () {
	$pid = absint( isset( $_POST['pid'] ) ? $_POST['pid'] : 0 );
	if ( ! current_user_can( 'edit_post', $pid ) || ! check_admin_referer( 'oay_review_' . $pid ) ) { wp_die( 'غير مسموح' ); }
	$p = get_post( $pid ); if ( ! $p || 'lands' !== $p->post_type ) { wp_die( 'غير موجود' ); }
	$approve = isset( $_POST['approve'] );
	oay_acc_review( $pid, $approve, sanitize_text_field( wp_unslash( isset( $_POST['note'] ) ? $_POST['note'] : '' ) ), get_current_user_id() );
	$msg = $approve ? 'approved' : 'rejected';
	wp_safe_redirect( admin_url( 'admin.php?page=oay-requests&done=' . $msg ) ); exit;
} );
function oay_acc_requests_page() {
	$tab = isset( $_GET['tab'] ) ? sanitize_key( $_GET['tab'] ) : 'pending';
	$st  = array( 'pending' => 'بانتظار الموافقة', 'publish' => 'معروضة', 'draft' => 'مرفوضة' );
	if ( ! isset( $st[ $tab ] ) ) { $tab = 'pending'; }
	echo '<div class="wrap" dir="rtl"><h1>طلبات عرض الأراضي من التطبيق</h1>';
	if ( isset( $_GET['done'] ) ) { echo '<div class="notice notice-success"><p>' . ( 'approved' === $_GET['done'] ? 'تمت الموافقة — الأرض معروضة الآن في التطبيق، وأُرسل بريد لصاحبها.' : 'تم الرفض وإبلاغ صاحب الطلب.' ) . '</p></div>'; }
	echo '<p>الأراضي التي يضيفها المستخدمون من التطبيق تظهر هنا، ولا تُعرض إلا بعد موافقتك.</p><ul class="subsubsub">';
	$i = 0; foreach ( $st as $k => $l ) { $c = (int) ( new WP_Query( array( 'post_type' => 'lands', 'post_status' => $k, 'meta_key' => '_oay_from_app', 'fields' => 'ids', 'posts_per_page' => 1 ) ) )->found_posts; echo ( $i++ ? ' | ' : '' ) . '<li><a ' . ( $k === $tab ? 'class="current" ' : '' ) . 'href="' . esc_url( admin_url( 'admin.php?page=oay-requests&tab=' . $k ) ) . '">' . esc_html( $l ) . ' <span class="count">(' . $c . ')</span></a></li>'; }
	echo '</ul><div style="clear:both"></div>';
	$q = get_posts( array( 'post_type' => 'lands', 'post_status' => $tab, 'meta_key' => '_oay_from_app', 'numberposts' => 100 ) );
	if ( ! $q ) { echo '<p style="margin-top:20px">لا توجد طلبات.</p></div>'; return; }
	foreach ( $q as $p ) {
		$c = oay_acc_card( $p ); $o = get_userdata( $p->post_author ); $ph = get_post_meta( $p->ID, '_oay_owner_phone', true );
		echo '<div style="background:#fff;border:1px solid #dcdcde;border-radius:10px;padding:16px;margin:14px 0;max-width:980px;display:flex;gap:16px;flex-wrap:wrap">';
		echo '<div style="display:flex;gap:6px;flex-wrap:wrap;max-width:340px">'; foreach ( array_slice( $c['photos'], 0, 4 ) as $src ) { echo '<a href="' . esc_url( $src ) . '" target="_blank"><img src="' . esc_url( $src ) . '" style="width:160px;height:110px;object-fit:cover;border-radius:6px"></a>'; } if ( ! $c['photos'] ) { echo '<em>بدون صور</em>'; } echo '</div>';
		echo '<div style="flex:1;min-width:280px"><h2 style="margin:0 0 6px">' . esc_html( $c['title'] ) . '</h2>';
		$rows = array( 'المشروع' => $c['project'], 'النوع' => $c['type'], 'رقم الأرض' => $c['number'], 'المساحة' => $c['area'] ? number_format( $c['area'] ) . ' قدم²' : '', 'السعر' => $c['price'] ? number_format( $c['price'] ) . ' درهم' : '', 'الدفعة المقدمة' => $c['down'] ? number_format( $c['down'] ) . ' درهم' : '', 'عدد الأقساط' => $c['installments'] ?: '', 'الموقع' => $c['location'], 'صاحب الطلب' => $o ? $o->display_name . ' · ' . $o->user_email : '', 'هاتفه' => $ph, 'التاريخ' => get_the_date( 'j/n/Y', $p ) );
		echo '<table class="widefat striped" style="max-width:560px">'; foreach ( $rows as $k => $v ) { if ( '' !== (string) $v ) { echo '<tr><th style="width:130px">' . esc_html( $k ) . '</th><td>' . esc_html( $v ) . '</td></tr>'; } } echo '</table>';
		if ( $c['description'] ) { echo '<p style="white-space:pre-wrap">' . esc_html( $c['description'] ) . '</p>'; }
		if ( $c['maps'] ) { echo '<p><a href="' . esc_url( $c['maps'] ) . '" target="_blank">الموقع على الخريطة ↗</a></p>'; }
		$pm = get_post_meta( $p->ID, '_oay_plan_msg', true ); if ( $c['plan'] ) { echo '<p>المخطط التفاعلي: <b>' . esc_html( $c['plan'] ) . '</b> · قطعة ' . esc_html( $c['number'] ) . ( $pm ? ' — ' . esc_html( $pm ) : '' ) . '</p>'; }
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><input type="hidden" name="action" value="oay_review"><input type="hidden" name="pid" value="' . $p->ID . '">' . wp_nonce_field( 'oay_review_' . $p->ID, '_wpnonce', true, false );
		if ( 'publish' !== $tab ) { echo '<button class="button button-primary" name="approve" value="1">✓ موافقة وعرض</button>'; }
		if ( 'draft' !== $tab ) { echo '<input name="note" placeholder="سبب الرفض (اختياري)" style="min-width:220px"><button class="button" name="reject" value="1">✕ رفض' . ( 'publish' === $tab ? ' / إخفاء' : '' ) . '</button>'; }
		echo ' <a class="button-link" href="' . esc_url( get_edit_post_link( $p->ID ) ) . '">تعديل التفاصيل</a></form></div></div>';
	}
	echo '</div>';
}
function oay_acc_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) { return; }
	if ( isset( $_POST['oay_gcid'] ) && check_admin_referer( 'oay_acc_set' ) ) { update_option( 'oay_google_client_id', sanitize_text_field( wp_unslash( $_POST['oay_gcid'] ) ), false ); echo '<div class="notice notice-success"><p>تم الحفظ.</p></div>'; }
	echo '<div class="wrap" dir="rtl"><h1>إعدادات حسابات التطبيق</h1><form method="post">' . wp_nonce_field( 'oay_acc_set', '_wpnonce', true, false );
	echo '<table class="form-table"><tr><th>Google Client ID</th><td><input name="oay_gcid" class="large-text" dir="ltr" value="' . esc_attr( get_option( 'oay_google_client_id', '' ) ) . '" placeholder="xxxxxxxx.apps.googleusercontent.com"><p class="description">يُفعّل زر «الدخول بحساب جوجل» في التطبيق. اتركه فارغاً لإخفائه (يبقى التسجيل بالبريد الإلكتروني).</p></td></tr></table>';
	submit_button( 'حفظ' ); echo '</form></div>';
}

/* ================= chats: every user talks to the office; offices' buyers are put in touch by the office ================= */
add_action( 'init', function () {
	register_post_type( 'oay_chat', array( 'public' => false, 'show_ui' => false, 'supports' => array( 'title', 'author', 'comments' ), 'label' => 'محادثات التطبيق' ) );
} );
function oay_chat_thread( $uid, $create = true ) {
	$q = get_posts( array( 'post_type' => 'oay_chat', 'author' => $uid, 'post_status' => 'private', 'numberposts' => 1, 'fields' => 'ids', 'meta_query' => array( array( 'key' => 'oay_group', 'compare' => 'NOT EXISTS' ) ) ) );
	if ( $q ) { return (int) $q[0]; }
	if ( ! $create ) { return 0; }
	$id = wp_insert_post( array( 'post_type' => 'oay_chat', 'post_status' => 'private', 'post_title' => 'chat-' . $uid, 'post_author' => $uid, 'comment_status' => 'closed' ) );
	return is_wp_error( $id ) ? 0 : (int) $id;
}
function oay_chat_ref( $lid, $admin ) {
	$p = $lid ? get_post( $lid ) : null; if ( ! $p || 'lands' !== $p->post_type ) { return null; }
	$c = oay_acc_card( $p );
	$r = array( 'id' => $p->ID, 'title' => $c['title'], 'price' => $c['price'], 'area' => $c['area'], 'photo' => $c['photos'][0] ?? '', 'seller' => $c['seller'], 'live' => 'publish' === $p->post_status );
	if ( $admin ) { $o = get_userdata( $p->post_author ); $ph = (string) get_post_meta( $p->ID, '_oay_owner_phone', true ); if ( ! $ph && $o ) { $v = oay_verify_get( $o->ID ); $ph = $v ? $v['phone'] : (string) get_user_meta( $o->ID, 'oay_phone', true ); }
		$r['ownerPhone'] = $ph; $r['owner'] = $o ? oay_shown_name( $o ) : ''; }
	return $r;
}
/* ---- «رد» on a message (long-press in the app): the reply keeps a pointer to the message it answers ---- */
function oay_reply_in( $post_id, $type ) {
	$rid = absint( oay_acc_arg( 'reply', 12 ) ); if ( ! $rid ) { return 0; }
	$c = get_comment( $rid );
	return ( $c && (int) $c->comment_post_ID === (int) $post_id && $type === $c->comment_type ) ? $rid : 0;
}
function oay_reply_out( $cid ) {
	$rid = (int) get_comment_meta( $cid, 'reply', true ); if ( ! $rid ) { return null; }
	$c = get_comment( $rid ); if ( ! $c ) { return array( 'id' => $rid, 'text' => 'رسالة محذوفة', 'gone' => true ); }
	$t = $c->comment_content; if ( '' === trim( $t ) && get_comment_meta( $rid, 'files', true ) ) { $t = '📎 مرفق'; }
	$u = $c->user_id ? get_userdata( $c->user_id ) : null;
	return array( 'id' => $rid, 'text' => mb_substr( $t, 0, 160 ), 'from' => get_comment_meta( $rid, 'from', true ) ?: 'user', 'uid' => (int) $c->user_id,
		'name' => $u ? oay_shown_name( $u ) : '' );
}
function oay_chat_msgs( $tid, $admin ) {
	$cs = get_comments( array( 'post_id' => $tid, 'type' => 'oay_msg', 'order' => 'ASC', 'number' => 300, 'status' => 'all' ) );
	return array_map( function ( $c ) use ( $admin ) {
		$lid = (int) get_comment_meta( $c->comment_ID, 'listing', true );
		$from = get_comment_meta( $c->comment_ID, 'from', true ) ?: 'user';
		$m = array( 'id' => (int) $c->comment_ID, 't' => strtotime( $c->comment_date_gmt . ' UTC' ) * 1000, 'from' => $from, 'text' => $c->comment_content, 'ref' => $lid ? oay_chat_ref( $lid, $admin ) : null, 'files' => oay_chat_files_out( $c->comment_ID ), 'reply' => oay_reply_out( $c->comment_ID ) );
		// the office forwarded the advertiser's number: the client is asked to rate how the dealing went
		if ( 'admin' === $from && $lid && false !== strpos( $c->comment_content, 'wa.me/' ) ) {
			$owner = (int) get_post_field( 'post_author', $lid ); $ou = $owner ? get_userdata( $owner ) : null;
			if ( $ou && ! user_can( $ou, 'manage_options' ) ) {
				$mine = oay_rating_by( $owner, (int) get_post_field( 'post_author', $c->comment_post_ID ), $lid );
				$m['rate'] = array( 'listing' => $lid, 'owner' => $owner, 'name' => oay_shown_name( $ou ), 'stars' => $mine ? (int) $mine['stars'] : 0 );
			}
		}
		return $m;
	}, $cs );
}
function oay_chat_add( $tid, $uid, $from, $text, $lid ) {
	$text = trim( mb_substr( sanitize_textarea_field( $text ), 0, 2000 ) );
	if ( 'admin' !== $from ) { $text = oay_no_phones( $text ); }
	$files = oay_chat_files_in( $uid );
	if ( '' === $text && ! $lid && ! $files ) { oay_acc_err( 'اكتب رسالة' ); }
	$cid = wp_insert_comment( array( 'comment_post_ID' => $tid, 'comment_content' => $text, 'user_id' => $uid, 'comment_type' => 'oay_msg', 'comment_approved' => 1 ) );
	update_comment_meta( $cid, 'from', $from ); if ( $lid ) { update_comment_meta( $cid, 'listing', $lid ); }
	$rid = oay_reply_in( $tid, 'oay_msg' ); if ( $rid ) { update_comment_meta( $cid, 'reply', $rid ); }
	if ( $files ) { update_comment_meta( $cid, 'files', $files ); if ( '' === $text ) { $text = oay_files_label( $files ); } }
	$now = (int) round( microtime( true ) * 1000 );
	update_post_meta( $tid, 'oay_last', $now ); update_post_meta( $tid, 'oay_last_from', $from ); update_post_meta( $tid, 'oay_last_text', mb_substr( $text ?: '📎 إعلان', 0, 120 ) );
	update_post_meta( $tid, 'admin' === $from ? 'oay_read_admin' : 'oay_read_user', $now );
	return $cid;
}
function oay_chat_unread_count( $tid, $side ) {   // messages from the other side after this side last read
	if ( ! $tid ) { return 0; }
	$read = (int) get_post_meta( $tid, 'user' === $side ? 'oay_read_user' : 'oay_read_admin', true );
	$n = 0; foreach ( get_comments( array( 'post_id' => $tid, 'type' => 'oay_msg', 'number' => 100, 'orderby' => 'comment_date_gmt', 'order' => 'DESC' ) ) as $c ) {
		if ( strtotime( $c->comment_date_gmt . ' UTC' ) * 1000 <= $read ) { break; }
		if ( ( get_comment_meta( $c->comment_ID, 'from', true ) ?: 'user' ) !== $side ) { $n++; }
	}
	return $n;
}
/** Push to particular people (the app links each signed-in phone to «oay-<user id>»). */
function oay_push_to( $uids, $title, $body, $data = array(), $extra = array() ) {   // $extra: e.g. oay_push_img() for a picture
	$key = trim( (string) get_option( 'oay_onesignal_key', '' ) ); $uids = array_values( array_filter( array_map( 'intval', (array) $uids ) ) );
	if ( '' === $key || ! $uids ) { return; }
	wp_remote_post( 'https://api.onesignal.com/notifications?c=push', array( 'timeout' => 8, 'blocking' => false,
		'headers' => array( 'Content-Type' => 'application/json', 'Authorization' => 'Key ' . $key ),
		'body' => wp_json_encode( array( 'app_id' => OAY_APP_ID, 'target_channel' => 'push', 'include_aliases' => array( 'external_id' => array_map( function ( $u ) { return 'oay-' . $u; }, $uids ) ),
			'headings' => array( 'en' => $title, 'ar' => $title ), 'contents' => array( 'en' => $body, 'ar' => $body ), 'data' => $data + array( 'open' => 'chat' ), 'web_url' => OAY_APP_URL . '#chat', 'ttl' => 86400 ) + (array) $extra ) ) );
}
function oay_admin_ids() { return array_values( array_unique( array_merge( get_users( array( 'capability' => 'manage_options', 'fields' => 'ID' ) ), get_users( array( 'meta_key' => 'oay_staff', 'fields' => 'ID' ) ) ) ) ); }

function oay_acc_chat_get() {
	$u = oay_acc_need_user(); $tid = oay_chat_thread( $u->ID, false );
	if ( $tid ) { update_post_meta( $tid, 'oay_read_user', (int) round( microtime( true ) * 1000 ) ); }
	oay_acc_ok( array( 'items' => $tid ? oay_chat_msgs( $tid, false ) : array() ) + oay_chat_peer_office( $tid ) );
}
function oay_acc_chat_send() {
	$u = oay_acc_need_user(); oay_acc_limit( 'chat_' . $u->ID, 60 );
	$tid = oay_chat_thread( $u->ID ); if ( ! $tid ) { oay_acc_err( 'تعذّر الإرسال' ); }
	$lid = absint( oay_acc_arg( 'listing', 12 ) ); if ( $lid && 'lands' !== get_post_type( $lid ) ) { $lid = 0; }
	$first = 0 === oay_chat_unread_count( $tid, 'admin' );
	oay_chat_add( $tid, $u->ID, 'user', oay_acc_arg( 'text', 2000 ), $lid );
	if ( function_exists( 'oay_lead_add' ) ) { oay_lead_add( $u->ID, 'chat', $lid ? (string) $lid : '', $lid ? get_the_title( $lid ) : 'محادثة مع الإدارة' ); }
	$who = oay_shown_name( $u );
	oay_push_to( oay_notif_filter( oay_chat_notify_ids( $tid ), $first ? 'chat_first' : 'chat_all' ), 'رسالة جديدة · ' . $who, mb_substr( oay_acc_arg( 'text', 2000 ) ?: 'استفسار عن إعلان', 0, 120 ), array( 'user' => $u->ID ) );
	if ( function_exists( 'oay_after_hours' ) ) { oay_after_hours( $tid ); }   // outside working hours: one automatic reply
	oay_acc_ok( array( 'items' => oay_chat_msgs( $tid, false ) ) + oay_chat_peer_office( $tid ) );
}
function oay_chat_peer_office( $tid ) { $s = oay_office_seen(); return array( 'seen' => $tid ? (int) get_post_meta( $tid, 'oay_read_admin', true ) : 0, 'peer' => array( 'online' => time() * 1000 - $s < OAY_ONLINE_SECS * 1000, 'last' => $s ) ); }
function oay_chat_peer_user( $tid, $uid ) { return array( 'seen' => $tid ? (int) get_post_meta( $tid, 'oay_read_user', true ) : 0, 'peer' => array( 'online' => oay_is_online( $uid ), 'last' => oay_seen_ms( $uid ) ) ); }
function oay_acc_chat_unread() { $u = oay_acc_need_user(); $tid = oay_chat_thread( $u->ID, false );
	if ( oay_acc_can( $u, 'chats' ) ) { $n = 0; foreach ( get_posts( array( 'post_type' => 'oay_chat', 'post_status' => 'private', 'numberposts' => 200, 'fields' => 'ids', 'meta_key' => 'oay_last' ) ) as $t ) { if ( oay_chat_sees( $u, $t ) ) { $n += oay_chat_unread_count( $t, 'admin' ); } } oay_acc_ok( array( 'n' => $n, 'group' => oay_group_summary( $u->ID ) ) ); }
	oay_acc_ok( array( 'n' => oay_chat_unread_count( $tid, 'user' ), 'group' => oay_group_summary( $u->ID ), 'private' => array( 'unread' => oay_chat_unread_count( $tid, 'user' ), 'last' => $tid ? (int) get_post_meta( $tid, 'oay_last', true ) : 0, 'lastText' => $tid ? (string) get_post_meta( $tid, 'oay_last_text', true ) : '', 'online' => time() * 1000 - oay_office_seen() < OAY_ONLINE_SECS * 1000 ) ) ); }
/* ---- each client's chat is followed by one team member: the first one who replies (or whom the admin / a manager assigns).
   A team member sees the chats assigned to them and the new ones nobody has taken yet; the admin and the managers see them all. ---- */
function oay_chat_boss( $u ) { return $u && ( oay_acc_is_admin( $u ) || ( function_exists( 'oay_role' ) && 'mgr' === oay_role( $u ) ) ); }
function oay_chat_owner( $tid ) { $o = $tid ? (int) get_post_meta( $tid, 'oay_owner', true ) : 0; return $o && oay_acc_can( get_userdata( $o ), 'chats' ) ? $o : 0; }   // followed by someone who no longer sees private chats: nobody's
function oay_chat_sees( $me, $tid ) { if ( oay_chat_boss( $me ) ) { return true; } $o = oay_chat_owner( $tid ); return ! $o || $o === (int) $me->ID; }
/** the team members who answer chats (the admin included) */
function oay_chat_staff() { return array_values( array_filter( oay_admin_ids(), function ( $id ) { $u = get_userdata( $id ); return $u && oay_acc_can( $u, 'chats' ); } ) ); }
/** who hears about a new message: the one following the chat and the admin — or, for a chat nobody has taken yet, everyone who answers chats */
function oay_chat_notify_ids( $tid ) {
	$o = oay_chat_owner( $tid ); $all = oay_chat_staff();
	if ( ! $o || ! get_userdata( $o ) ) { return $all; }
	return array_values( array_unique( array_merge( array( $o ), array_filter( $all, function ( $id ) { return oay_acc_is_admin( get_userdata( $id ) ); } ) ) ) );
}
function oay_acc_adm_chat_assign() {
	$me = oay_acc_need_perm( 'chats' ); if ( ! oay_chat_boss( $me ) ) { oay_acc_err( 'تحويل المحادثات للإدارة والمدير فقط', 403 ); }
	$u = oay_acc_adm_target(); $tid = oay_chat_thread( $u->ID ); $to = absint( oay_acc_arg( 'to', 12 ) );
	if ( $to ) {
		$t = get_userdata( $to ); if ( ! $t || ! oay_acc_can( $t, 'chats' ) ) { oay_acc_err( 'هذا الحساب ليست لديه صلاحية الرد على المحادثات' ); }
		update_post_meta( $tid, 'oay_owner', $to );
		if ( $to !== (int) $me->ID && function_exists( 'oay_push_to' ) ) { oay_push_to( array( $to ), 'محادثة جديدة مسندة إليك', 'أسند إليك ' . $me->display_name . ' متابعة محادثة ' . oay_shown_name( $u ), array( 'user' => $u->ID ) ); }
	} else { delete_post_meta( $tid, 'oay_owner' ); }
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'chat', 'محادثة ' . oay_shown_name( $u ) . ' ← ' . ( $to ? get_userdata( $to )->display_name : 'غير مسندة' ), 'user:' . $u->ID ); }
	oay_acc_ok( array( 'owner' => $to, 'ownerName' => $to ? get_userdata( $to )->display_name : '' ) );
}
add_action( 'wp_ajax_oay_acc_adm_chat_assign', 'oay_acc_adm_chat_assign' ); add_action( 'wp_ajax_nopriv_oay_acc_adm_chat_assign', 'oay_acc_adm_chat_assign' );
function oay_acc_adm_chats() {
	$me = oay_acc_need_perm( 'chats' );
	$q = get_posts( array( 'post_type' => 'oay_chat', 'post_status' => 'private', 'numberposts' => 200, 'meta_key' => 'oay_last', 'orderby' => 'meta_value_num', 'order' => 'DESC' ) );
	$q = array_values( array_filter( $q, function ( $t ) use ( $me ) { return ! get_post_meta( $t->ID, 'oay_group', true ) && oay_chat_sees( $me, $t->ID ); } ) );
	$staff = oay_chat_boss( $me ) ? array_map( function ( $id ) { $x = get_userdata( $id ); return array( 'id' => (int) $id, 'name' => $x->display_name ); }, oay_chat_staff() ) : array();
	oay_acc_ok( array( 'boss' => oay_chat_boss( $me ), 'staff' => $staff, 'items' => array_values( array_filter( array_map( function ( $t ) {
		$u = get_userdata( $t->post_author ); if ( ! $u ) { return null; }
		return array( 'user' => array( 'id' => $u->ID, 'name' => $u->display_name, 'team' => oay_is_team( $u ), 'company' => (string) get_user_meta( $u->ID, 'oay_company', true ), 'verified' => (bool) get_user_meta( $u->ID, 'oay_verified', true ), 'avatar' => (string) get_user_meta( $u->ID, 'oay_avatar', true ), 'online' => oay_is_online( $u->ID ) ),
			'last' => (int) get_post_meta( $t->ID, 'oay_last', true ), 'lastText' => (string) get_post_meta( $t->ID, 'oay_last_text', true ), 'lastFrom' => (string) get_post_meta( $t->ID, 'oay_last_from', true ), 'unread' => oay_chat_unread_count( $t->ID, 'admin' ),
			'owner' => oay_chat_owner( $t->ID ), 'ownerName' => ( $o = get_userdata( oay_chat_owner( $t->ID ) ) ) ? $o->display_name : '' );
	}, $q ) ) ) ) );
}
function oay_acc_adm_chat() {
	$me = oay_acc_need_perm( 'chats' ); $u = oay_acc_adm_target(); $tid = oay_chat_thread( $u->ID, false );
	if ( ! oay_chat_sees( $me, $tid ) ) { oay_acc_err( 'هذه المحادثة يتابعها موظف آخر', 403 ); }
	if ( $tid ) { update_post_meta( $tid, 'oay_read_admin', (int) round( microtime( true ) * 1000 ) ); }
	oay_acc_ok( array( 'user' => oay_acc_staff_view( oay_acc_adm_userrow( $u ), $me ), 'items' => $tid ? oay_chat_msgs( $tid, true ) : array(),
		'owner' => oay_chat_owner( $tid ), 'ownerName' => ( $o = get_userdata( oay_chat_owner( $tid ) ) ) ? $o->display_name : '', 'boss' => oay_chat_boss( $me ),
		'staff' => oay_chat_boss( $me ) ? array_map( function ( $id ) { $x = get_userdata( $id ); return array( 'id' => (int) $id, 'name' => $x->display_name ); }, oay_chat_staff() ) : array() ) + oay_chat_peer_user( $tid, $u->ID ) );
}
function oay_acc_adm_chat_send() {
	$me = oay_acc_need_perm( 'chats' ); $u = oay_acc_adm_target(); $tid = oay_chat_thread( $u->ID );
	if ( ! oay_chat_sees( $me, $tid ) ) { oay_acc_err( 'هذه المحادثة يتابعها موظف آخر', 403 ); }
	if ( ! oay_chat_owner( $tid ) && ! oay_chat_boss( $me ) ) { update_post_meta( $tid, 'oay_owner', (int) $me->ID ); }   // the first team member who replies follows this client
	$lid = absint( oay_acc_arg( 'listing', 12 ) ); if ( $lid && 'lands' !== get_post_type( $lid ) ) { $lid = 0; }
	$first = 0 === oay_chat_unread_count( $tid, 'user' );
	oay_chat_add( $tid, $me->ID, 'admin', oay_acc_arg( 'text', 2000 ), $lid );
	do_action( 'oay_office_reply', $me, $u );   // team activity
	oay_push_to( oay_notif_filter( array( $u->ID ), $first ? 'chat_first' : 'chat_all' ), 'عمر الياسي للعقارات', mb_substr( oay_acc_arg( 'text', 2000 ) ?: 'رسالة جديدة', 0, 120 ) );
	oay_acc_ok( array( 'items' => oay_chat_msgs( $tid, true ) ) + oay_chat_peer_user( $tid, $u->ID ) );
}
// keep chat messages out of the site's normal comments screens and counts
add_action( 'pre_get_comments', function ( $q ) {
	if ( 'oay_msg' !== ( $q->query_vars['type'] ?? '' ) ) { $q->query_vars['type__not_in'] = array_merge( (array) ( $q->query_vars['type__not_in'] ?? array() ), array( 'oay_msg' ) ); }
} );

/* ================= notification preferences ================= */
function oay_notif_prefs( $uid ) {
	$d = array( 'chat_first' => true, 'chat_all' => true, 'group' => false, 'reqs' => true, 'mail' => true, 'team' => true );
	$p = get_user_meta( $uid, 'oay_notif', true );
	return is_array( $p ) ? array_merge( $d, array_intersect_key( array_map( 'boolval', $p ), $d ) ) : $d;
}
/** Keeps only the people who want this kind of notification. */
function oay_notif_filter( $uids, $kind ) { return array_values( array_filter( (array) $uids, function ( $u ) use ( $kind ) { return ! empty( oay_notif_prefs( (int) $u )[ $kind ] ); } ) ); }
function oay_acc_notif_get() { $u = oay_acc_need_user(); oay_acc_ok( array( 'prefs' => oay_notif_prefs( $u->ID ) ) ); }
function oay_acc_notif_save() {
	$u = oay_acc_need_user(); $in = oay_acc_in(); $p = oay_notif_prefs( $u->ID );
	foreach ( array_keys( $p ) as $k ) { if ( isset( $in[ $k ] ) ) { $p[ $k ] = (bool) $in[ $k ]; } }
	update_user_meta( $u->ID, 'oay_notif', $p );
	update_user_meta( $u->ID, 'oay_notif_group', $p['group'] ? 1 : 0 );
	oay_acc_ok( array( 'prefs' => $p ) );
}

/* ================= public group: signed-in users only ================= */
function oay_group_id() {
	$id = (int) get_option( 'oay_group_thread', 0 );
	if ( $id && get_post( $id ) ) { return $id; }
	$id = wp_insert_post( array( 'post_type' => 'oay_chat', 'post_status' => 'private', 'post_title' => 'group', 'post_author' => 1, 'comment_status' => 'closed' ) );
	update_post_meta( $id, 'oay_group', 1 ); update_option( 'oay_group_thread', $id, false );
	return (int) $id;
}
/** Phone numbers and links in members' posts are hidden — contact goes through the office. */
function oay_group_clean( $t ) {
	$t = oay_no_phones( $t );
	$t = preg_replace( '#(?:https?://|www\.|wa\.me/)\S+#iu', '🔗 [رابط محذوف]', $t );
	return $t;
}
function oay_group_msgs( $after = 0, $me = 0 ) {
	$args = array( 'post_id' => oay_group_id(), 'type' => 'oay_gmsg', 'number' => 100, 'orderby' => 'comment_ID', 'order' => 'DESC', 'status' => 'approve' );
	if ( $after ) { $args['comment__in'] = null; }
	$cs = array_reverse( get_comments( $args ) );
	if ( $after ) { $cs = array_values( array_filter( $cs, function ( $c ) use ( $after ) { return (int) $c->comment_ID > $after; } ) ); }
	if ( $me ) {
		$bl = oay_blocked_ids( $me ); $hid = oay_hidden_ids( $me, 'msgs' );
		if ( $bl || $hid ) { $cs = array_values( array_filter( $cs, function ( $c ) use ( $bl, $hid ) { return ! in_array( (int) $c->user_id, $bl, true ) && ! in_array( (int) $c->comment_ID, $hid, true ); } ) ); }
	}
	return array_map( function ( $c ) use ( $me ) {
		$u = get_userdata( $c->user_id ); $uid = (int) $c->user_id;
		return array( 'id' => (int) $c->comment_ID, 't' => strtotime( $c->comment_date_gmt . ' UTC' ) * 1000, 'text' => $c->comment_content, 'mine' => $uid === $me, 'files' => oay_chat_files_out( $c->comment_ID ), 'reply' => oay_reply_out( $c->comment_ID ),
			'user' => array( 'id' => $uid, 'name' => $u ? oay_shown_name( $u ) : 'عضو',
				'avatar' => (string) get_user_meta( $uid, 'oay_avatar', true ), 'verified' => (bool) get_user_meta( $uid, 'oay_verified', true ), 'team' => oay_is_team( $u ), 'admin' => $u && user_can( $u, 'manage_options' ), 'online' => oay_is_online( $uid ) ) );
	}, $cs );
}
function oay_acc_group_get() {
	$u = oay_acc_need_user();
	$items = oay_group_msgs( absint( oay_acc_arg( 'after', 12 ) ), $u->ID );
	$last = $items ? end( $items )['id'] : 0; if ( $last ) { update_user_meta( $u->ID, 'oay_group_read', max( $last, (int) get_user_meta( $u->ID, 'oay_group_read', true ) ) ); }
	oay_acc_ok( array( 'items' => $items, 'admin' => oay_acc_can( $u, 'chats' ), 'online' => oay_online_count() ) );
}
function oay_acc_group_send() {
	$u = oay_acc_need_user(); oay_acc_limit( 'group_' . $u->ID, 30 );
	$text = trim( mb_substr( sanitize_textarea_field( oay_acc_arg( 'text', 3000 ) ), 0, 3000 ) );
	$files = oay_chat_files_in( $u->ID );
	if ( '' === $text && ! $files ) { oay_acc_err( 'اكتب رسالة' ); }
	if ( ! oay_is_office( $u ) ) { $text = oay_group_clean( $text ); }
	$cid = wp_insert_comment( array( 'comment_post_ID' => oay_group_id(), 'comment_content' => $text, 'user_id' => $u->ID, 'comment_type' => 'oay_gmsg', 'comment_approved' => 1 ) );
	$rid = oay_reply_in( oay_group_id(), 'oay_gmsg' ); if ( $rid ) { update_comment_meta( $cid, 'reply', $rid ); }
	if ( $files ) { update_comment_meta( $cid, 'files', $files ); if ( '' === $text ) { $text = oay_files_label( $files ); } }
	update_user_meta( $u->ID, 'oay_group_read', $cid );
	update_option( 'oay_group_last', array( 't' => (int) round( microtime( true ) * 1000 ), 'text' => mb_substr( $text, 0, 120 ), 'id' => $cid ), false );
	$who = oay_shown_name( $u );
	$fans = get_users( array( 'meta_key' => 'oay_notif_group', 'meta_value' => '1', 'fields' => 'ID', 'number' => 1900, 'exclude' => array( $u->ID ) ) );
	if ( $fans ) { oay_push_to( $fans, 'المجموعة العامة · ' . $who, mb_substr( $text, 0, 120 ), array( 'open' => 'group' ) ); }
	oay_acc_ok( array( 'items' => oay_group_msgs( absint( oay_acc_arg( 'after', 12 ) ), $u->ID ), 'online' => oay_online_count() ) );
}
function oay_acc_group_delete() {
	$u = oay_acc_need_user(); $c = get_comment( absint( oay_acc_arg( 'id', 12 ) ) );
	if ( ! $c || 'oay_gmsg' !== $c->comment_type ) { oay_acc_err( 'غير موجود', 404 ); }
	if ( (int) $c->user_id !== $u->ID && ! oay_acc_can( $u, 'chats' ) ) { oay_acc_err( 'غير مسموح', 403 ); }
	wp_delete_comment( $c->comment_ID, true ); oay_acc_ok();
}
/** For the chats list: the group's last message and how many are unread for this user. */
function oay_group_summary( $uid ) {
	$last = get_option( 'oay_group_last', array() ); $read = get_user_meta( $uid, 'oay_group_read', true ); $n = 0;
	if ( '' === $read ) { $read = (int) ( $last['id'] ?? 0 ); update_user_meta( $uid, 'oay_group_read', $read ); }   // someone new: what was written before they came is not «unread»
	$read = (int) $read;
	if ( $last && ! empty( $last['id'] ) && $last['id'] > $read ) {
		$n = count( array_filter( get_comments( array( 'post_id' => oay_group_id(), 'type' => 'oay_gmsg', 'number' => 100, 'orderby' => 'comment_ID', 'order' => 'DESC', 'fields' => 'ids' ) ), function ( $id ) use ( $read ) { return (int) $id > $read; } ) );
	}
	return array( 'last' => (int) ( $last['t'] ?? 0 ), 'lastText' => (string) ( $last['text'] ?? '' ), 'unread' => $n );
}

/* ================= safety: report content & block members (App Store guideline 1.2) ================= */
function oay_blocked_ids( $uid ) { $b = get_user_meta( $uid, 'oay_blocked', true ); return is_array( $b ) ? array_values( array_map( 'intval', $b ) ) : array(); }
function oay_hidden_ids( $uid, $kind ) { $h = get_user_meta( $uid, 'oay_hidden_' . $kind, true ); return is_array( $h ) ? array_values( array_map( 'intval', $h ) ) : array(); }
/** Block (on=1) or unblock (on=0) a member: their group messages and listings no longer show for this user. */
function oay_acc_block() {
	$u = oay_acc_need_user(); $id = absint( oay_acc_arg( 'id', 12 ) );
	$t = $id ? get_userdata( $id ) : null;
	if ( ! $t || $id === $u->ID ) { oay_acc_err( 'غير متاح' ); }
	if ( user_can( $t, 'manage_options' ) ) { oay_acc_err( 'لا يمكن حظر الإدارة' ); }
	$b = oay_blocked_ids( $u->ID );
	if ( '0' === (string) oay_acc_arg( 'on', 2 ) ) { $b = array_values( array_diff( $b, array( $id ) ) ); }
	elseif ( ! in_array( $id, $b, true ) ) { $b[] = $id; }
	update_user_meta( $u->ID, 'oay_blocked', array_slice( $b, -500 ) );
	oay_acc_ok( array( 'blocked' => $b ) );
}
/** The members this user blocked (for «المحظورون» in settings). */
function oay_acc_blocked() {
	$u = oay_acc_need_user();
	$items = array();
	foreach ( oay_blocked_ids( $u->ID ) as $id ) { $t = get_userdata( $id ); if ( $t ) { $items[] = array( 'id' => $id, 'name' => oay_shown_name( $t ) ); } }
	oay_acc_ok( array( 'items' => $items ) );
}
/** Report a group message, a member's listing or a member. The office is told at once (e-mail + notification);
 *  what was reported is hidden for the reporter straight away. */
function oay_acc_report() {
	$u = oay_acc_need_user(); oay_acc_limit( 'report_' . $u->ID, 20 );
	$kind = (string) oay_acc_arg( 'kind', 10 ); $id = absint( oay_acc_arg( 'id', 12 ) );
	$reason = trim( sanitize_textarea_field( oay_acc_arg( 'reason', 500 ) ) );
	$what = ''; $author = 0;
	if ( 'msg' === $kind ) {
		$c = get_comment( $id ); if ( ! $c || 'oay_gmsg' !== $c->comment_type ) { oay_acc_err( 'غير موجود', 404 ); }
		$what = $c->comment_content; $author = (int) $c->user_id;
	} elseif ( 'land' === $kind ) {
		$p = get_post( $id ); if ( ! $p || 'lands' !== $p->post_type ) { oay_acc_err( 'غير موجود', 404 ); }
		$what = $p->post_title . ' — ' . get_permalink( $p ); $author = (int) $p->post_author;
	} elseif ( 'user' === $kind ) {
		$t = get_userdata( $id ); if ( ! $t ) { oay_acc_err( 'غير موجود', 404 ); }
		$what = $t->display_name; $author = $id;
	} else { oay_acc_err( 'نوع البلاغ غير صالح' ); }
	$list = get_option( 'oay_reports', array() ); if ( ! is_array( $list ) ) { $list = array(); }
	$rid = (int) get_option( 'oay_report_seq', 0 ) + 1; update_option( 'oay_report_seq', $rid, false );
	$list[] = array( 'n' => $rid, 't' => time(), 'by' => $u->ID, 'kind' => $kind, 'id' => $id, 'author' => $author, 'reason' => $reason, 'what' => mb_substr( $what, 0, 400 ), 'done' => 0 );
	update_option( 'oay_reports', array_slice( $list, -300 ), false );
	if ( 'msg' === $kind || 'land' === $kind ) {
		$key = 'msg' === $kind ? 'msgs' : 'lands'; $h = oay_hidden_ids( $u->ID, $key );
		if ( ! in_array( $id, $h, true ) ) { $h[] = $id; update_user_meta( $u->ID, 'oay_hidden_' . $key, array_slice( $h, -1000 ) ); }
	}
	$kinds = array( 'msg' => 'رسالة في المجموعة العامة', 'land' => 'إعلان أرض', 'user' => 'عضو' );
	$au = $author ? get_userdata( $author ) : null;
	$body = "بلاغ جديد رقم #$rid في تطبيق عمر الياسي للعقارات\n\n"
		. 'النوع: ' . $kinds[ $kind ] . "\n"
		. 'المحتوى: ' . mb_substr( $what, 0, 400 ) . "\n"
		. 'صاحب المحتوى: ' . ( $au ? $au->display_name . ' (' . $au->user_email . ', رقم ' . $author . ')' : '-' ) . "\n"
		. 'السبب: ' . ( '' !== $reason ? $reason : '-' ) . "\n"
		. 'المُبلِّغ: ' . $u->display_name . ' (' . $u->user_email . ")\n\n"
		. "راجِع البلاغ خلال 24 ساعة: احذف المحتوى المخالف من التطبيق، وأوقف حساب صاحبه إن لزم.";
	wp_mail( get_option( 'admin_email' ), 'بلاغ جديد #' . $rid . ': ' . $kinds[ $kind ], $body );
	if ( function_exists( 'oay_push_to' ) ) {
		$adm = get_users( array( 'capability' => 'manage_options', 'fields' => 'ID' ) );
		if ( $adm ) { oay_push_to( array_map( 'intval', $adm ), 'بلاغ جديد #' . $rid, $kinds[ $kind ] . ': ' . mb_substr( $what, 0, 90 ), array( 'open' => 'reports' ) ); }
	}
	oay_acc_ok( array( 'message' => 'شكراً — وصل بلاغك للإدارة وسيُراجع خلال 24 ساعة.' ) );
}
/** For the office: the reports, newest first. */
function oay_acc_adm_reports() {
	$u = oay_acc_need_user(); if ( ! oay_acc_is_admin( $u ) ) { oay_acc_err( 'غير مسموح', 403 ); }
	$list = get_option( 'oay_reports', array() ); if ( ! is_array( $list ) ) { $list = array(); }
	$out = array();
	foreach ( array_reverse( $list ) as $r ) {
		$by = get_userdata( (int) $r['by'] ); $au = $r['author'] ? get_userdata( (int) $r['author'] ) : null;
		$r['byName'] = $by ? $by->display_name : '-'; $r['authorName'] = $au ? $au->display_name : '-';
		$r['exists'] = 'msg' === $r['kind'] ? (bool) get_comment( (int) $r['id'] ) : ( 'land' === $r['kind'] ? 'publish' === get_post_status( (int) $r['id'] ) : (bool) $au );
		$out[] = $r;
	}
	oay_acc_ok( array( 'items' => $out ) );
}
function oay_acc_adm_report_done() {
	$u = oay_acc_need_user(); if ( ! oay_acc_is_admin( $u ) ) { oay_acc_err( 'غير مسموح', 403 ); }
	$n = absint( oay_acc_arg( 'n', 12 ) ); $list = get_option( 'oay_reports', array() ); if ( ! is_array( $list ) ) { $list = array(); }
	foreach ( $list as &$r ) { if ( (int) $r['n'] === $n ) { $r['done'] = 1; } } unset( $r );
	update_option( 'oay_reports', $list, false ); oay_acc_ok();
}

/* ================= photos & files in chats ================= */
const OAY_CHAT_TYPES = array( 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'pdf' => 'application/pdf',
	'doc' => 'application/msword', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	'xls' => 'application/vnd.ms-excel', 'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	'ppt' => 'application/vnd.ms-powerpoint', 'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'txt' => 'text/plain' );
function oay_acc_chat_file() {
	$u = oay_acc_need_user(); oay_acc_limit( 'cfile_' . $u->ID, 60 );
	$in = oay_acc_in(); $b64 = isset( $in['data'] ) ? (string) $in['data'] : '';
	$name = sanitize_file_name( oay_acc_arg( 'name', 120 ) ); if ( ! $name ) { $name = 'file'; }
	$c = strpos( $b64, ',' ); if ( false === $c || 0 !== strpos( $b64, 'data:' ) ) { oay_acc_err( 'ملف غير صالح' ); }
	$bin = base64_decode( substr( $b64, $c + 1 ), true );
	if ( ! $bin ) { oay_acc_err( 'ملف غير صالح' ); }
	if ( strlen( $bin ) > 10 * MB_IN_BYTES ) { oay_acc_err( 'الحد الأقصى لحجم الملف 10 ميجابايت' ); }
	$ext = strtolower( pathinfo( $name, PATHINFO_EXTENSION ) );
	if ( ! isset( OAY_CHAT_TYPES[ $ext ] ) ) { oay_acc_err( 'نوع الملف غير مسموح — صور، PDF، Word، Excel، PowerPoint' ); }
	$img = in_array( $ext, array( 'jpg', 'jpeg', 'png', 'webp' ), true );
	if ( $img && ! @getimagesizefromstring( $bin ) ) { oay_acc_err( 'صورة غير صالحة' ); }
	if ( ! $img && 'pdf' === $ext && 0 !== strpos( $bin, '%PDF' ) ) { oay_acc_err( 'ملف PDF غير صالح' ); }
	$up = wp_upload_bits( 'chat-' . wp_generate_password( 16, false, false ) . '.' . $ext, null, $bin );
	if ( ! empty( $up['error'] ) ) { oay_acc_err( 'تعذّر رفع الملف' ); }
	$aid = wp_insert_attachment( array( 'post_mime_type' => OAY_CHAT_TYPES[ $ext ], 'post_title' => mb_substr( $name, 0, 100 ), 'post_status' => 'inherit', 'post_author' => $u->ID ), $up['file'] );
	if ( ! $aid || is_wp_error( $aid ) ) { @unlink( $up['file'] ); oay_acc_err( 'تعذّر رفع الملف' ); }
	update_post_meta( $aid, '_oay_chat_file', $u->ID ); update_post_meta( $aid, '_oay_chat_name', mb_substr( $name, 0, 100 ) );
	if ( $img ) { $sz = @getimagesize( $up['file'] ); if ( $sz ) { update_post_meta( $aid, '_oay_chat_wh', array( (int) $sz[0], (int) $sz[1] ) ); } }
	oay_acc_ok( array( 'id' => $aid ) );
}
/** The attachments the sender uploaded for this message (only their own). */
function oay_chat_files_in( $uid ) {
	$in = oay_acc_in(); $ids = isset( $in['files'] ) && is_array( $in['files'] ) ? array_slice( $in['files'], 0, 10 ) : array();
	return array_values( array_filter( array_map( 'absint', $ids ), function ( $id ) use ( $uid ) { return $id && (int) get_post_meta( $id, '_oay_chat_file', true ) === (int) $uid; } ) );
}
function oay_chat_files_out( $cid ) {
	$ids = get_comment_meta( $cid, 'files', true ); if ( ! is_array( $ids ) || ! $ids ) { return array(); }
	return array_values( array_filter( array_map( function ( $id ) {
		$url = wp_get_attachment_url( $id ); if ( ! $url ) { return null; }
		$mime = get_post_mime_type( $id ); $f = get_attached_file( $id ); $wh = get_post_meta( $id, '_oay_chat_wh', true );
		return array( 'u' => $url, 'n' => (string) get_post_meta( $id, '_oay_chat_name', true ), 'k' => 0 === strpos( (string) $mime, 'image/' ) ? 'img' : 'file',
			's' => $f && file_exists( $f ) ? filesize( $f ) : 0, 'w' => is_array( $wh ) ? $wh[0] : 0, 'h' => is_array( $wh ) ? $wh[1] : 0 );
	}, $ids ) ) );
}
function oay_files_label( $ids ) {
	$imgs = count( array_filter( $ids, function ( $id ) { return 0 === strpos( (string) get_post_mime_type( $id ), 'image/' ); } ) );
	return $imgs === count( $ids ) ? '📷 ' . ( $imgs > 1 ? $imgs . ' صور' : 'صورة' ) : '📎 ' . ( count( $ids ) > 1 ? count( $ids ) . ' ملفات' : 'ملف' );
}

/* ================= profiles seen from the chats ================= */
function oay_acc_user_get() {
	$me = oay_acc_need_user(); $adm = oay_is_office( $me ); $id = absint( oay_acc_arg( 'id', 12 ) );
	$t = $id ? get_userdata( $id ) : null;
	if ( ! $id || ( $t && oay_acc_is_admin( $t ) && ! $adm ) ) {   // the office itself
		$s = oay_office_seen(); $n = (int) wp_count_posts( 'lands' )->publish;
		oay_acc_ok( array( 'office' => true, 'profile' => array( 'id' => 0, 'name' => 'عمر الياسي للعقارات', 'verified' => true, 'online' => time() * 1000 - $s < OAY_ONLINE_SECS * 1000, 'last' => $s, 'ads' => $n ) ) );
	}
	if ( ! $t || get_user_meta( $t->ID, 'oay_banned', true ) && ! $adm ) { oay_acc_err( 'الحساب غير متاح', 404 ); }
	$v = oay_verify_get( $t->ID ); $ver = (bool) get_user_meta( $t->ID, 'oay_verified', true );
	$pub = get_posts( array( 'post_type' => 'lands', 'author' => $t->ID, 'post_status' => 'publish', 'numberposts' => 50, 'meta_key' => '_oay_from_app' ) );
	$p = array( 'id' => $t->ID, 'name' => $t->display_name, 'team' => oay_is_team( $t ), 'company' => (string) get_user_meta( $t->ID, 'oay_company', true ), 'verified' => $ver,
		'avatar' => (string) get_user_meta( $t->ID, 'oay_avatar', true ), 'city' => $ver && $v ? (string) ( $v['city'] ?? '' ) : '', 'joined' => strtotime( $t->user_registered ) * 1000,
		'online' => oay_is_online( $t->ID ), 'last' => oay_seen_ms( $t->ID ), 'ads' => count( $pub ), 'admin' => oay_acc_is_admin( $t ),
		'items' => array_map( 'oay_acc_card', $pub ), 'rating' => oay_rating_summary( $t->ID, true ) );
	if ( $adm ) {   // the office sees everything
		$p['full'] = oay_acc_is_admin( $me ) ? oay_acc_adm_userrow( $t ) + array( 'verifyPhone' => $v ? (string) ( $v['phone'] ?? '' ) : '' ) : oay_acc_staff_view( oay_acc_adm_userrow( $t ), $me );
	}
	oay_acc_ok( array( 'profile' => $p ) );
}

/* ================= news ticker (شريط الأخبار) at the top of the app ================= */
function oay_news_all() {
	$n = get_option( 'oay_news', null );
	if ( null === $n ) {   // first run: the trial item
		$n = array( array( 'id' => 1, 't' => time() * 1000, 'text' => 'افتتاح الفرع الجديد لدائرة التسجيل العقاري بالشارقة "فرع مويلح"، لنكون أقرب إليكم ونقدم خدماتنا بكفاءة وسهولة', 'link' => '' ) );
		update_option( 'oay_news', $n, false );
	}
	return array_values( array_filter( (array) $n, 'is_array' ) );
}
function oay_news_speed() { $v = (int) get_option( 'oay_news_speed', 50 ); return max( 15, min( 150, $v ) ); }
function oay_news_out() { oay_acc_ok( array( 'items' => oay_news_all(), 'speed' => oay_news_speed() ) ); }
function oay_acc_news() { oay_news_out(); }
function oay_acc_adm_news_edit() {
	oay_acc_need_perm( 'news' ); $id = absint( oay_acc_arg( 'id', 12 ) );
	$text = trim( preg_replace( '/\s+/u', ' ', sanitize_text_field( oay_acc_arg( 'text', 400 ) ) ) );
	if ( mb_strlen( $text ) < 3 ) { oay_acc_err( 'اكتب نص الخبر' ); }
	$n = oay_news_all(); $found = false;
	foreach ( $n as &$x ) { if ( (int) $x['id'] === $id ) { $x['text'] = $text; $x['link'] = esc_url_raw( oay_acc_arg( 'link', 400 ) ); $found = true; } }
	unset( $x );
	if ( ! $found ) { oay_acc_err( 'الخبر غير موجود', 404 ); }
	update_option( 'oay_news', $n, false ); oay_news_out();
}
function oay_acc_adm_news_speed() { oay_acc_need_perm( 'news' ); update_option( 'oay_news_speed', max( 15, min( 150, (int) oay_acc_arg( 'speed', 4 ) ) ), false ); oay_news_out(); }
function oay_acc_adm_news_add() {
	oay_acc_need_perm( 'news' );
	$text = trim( preg_replace( '/\s+/u', ' ', sanitize_text_field( oay_acc_arg( 'text', 400 ) ) ) );
	$link = esc_url_raw( oay_acc_arg( 'link', 400 ) );
	if ( mb_strlen( $text ) < 3 ) { oay_acc_err( 'اكتب نص الخبر' ); }
	$n = oay_news_all(); $id = 1; foreach ( $n as $x ) { $id = max( $id, (int) $x['id'] + 1 ); }
	array_unshift( $n, array( 'id' => $id, 't' => time() * 1000, 'text' => $text, 'link' => $link ) );
	update_option( 'oay_news', array_slice( $n, 0, 30 ), false );
	$sent = null;
	if ( '1' === oay_acc_arg( 'notify', 2 ) ) { $sent = oay_news_push( $id, $text ); }
	oay_acc_ok( array( 'items' => oay_news_all(), 'speed' => oay_news_speed(), 'pushed' => $sent ) );
}
function oay_acc_adm_news_delete() {
	oay_acc_need_perm( 'news' ); $id = absint( oay_acc_arg( 'id', 12 ) );
	update_option( 'oay_news', array_values( array_filter( oay_news_all(), function ( $x ) use ( $id ) { return (int) $x['id'] !== $id; } ) ), false );
	oay_news_out();
}
function oay_acc_adm_news_move() {
	oay_acc_need_perm( 'news' ); $id = absint( oay_acc_arg( 'id', 12 ) ); $up = '1' === oay_acc_arg( 'up', 2 );
	$n = oay_news_all(); $i = array_search( $id, array_map( function ( $x ) { return (int) $x['id']; }, $n ), true );
	$j = false === $i ? false : ( $up ? $i - 1 : $i + 1 );
	if ( false !== $j && isset( $n[ $j ] ) ) { $t = $n[ $i ]; $n[ $i ] = $n[ $j ]; $n[ $j ] = $t; update_option( 'oay_news', $n, false ); }
	oay_news_out();
}
/** Sends the news to every phone (except those that turned news alerts off in «خيارات الإشعارات»). */
function oay_news_push( $id, $text ) {
	$key = trim( (string) get_option( 'oay_onesignal_key', '' ) );
	if ( '' === $key || ! function_exists( 'oay_tag_filter' ) ) { return false; }
	$title = '📰 أخبار عقارية · عمر الياسي للعقارات';
	$r = wp_remote_post( 'https://api.onesignal.com/notifications?c=push', array(
		'timeout' => 10,
		'headers' => array( 'Content-Type' => 'application/json', 'Authorization' => 'Key ' . $key ),
		'body'    => wp_json_encode( array(
			'app_id' => OAY_APP_ID, 'target_channel' => 'push', 'filters' => oay_tag_filter( 'news' ),
			'headings' => array( 'en' => $title, 'ar' => $title ), 'contents' => array( 'en' => mb_substr( $text, 0, 240 ), 'ar' => mb_substr( $text, 0, 240 ) ),
			'web_url' => OAY_APP_URL . '#news', 'data' => array( 'open' => 'news', 'id' => $id ), 'ttl' => 86400, 'priority' => 10,
		) ),
	) );
	return ! is_wp_error( $r ) && wp_remote_retrieve_response_code( $r ) < 300;
}

/* ================= rating the dealing with an advertiser (after the office forwarded their number) ================= */
function oay_ratings( $uid ) { $r = get_user_meta( $uid, 'oay_ratings', true ); return is_array( $r ) ? array_values( array_filter( $r, 'is_array' ) ) : array(); }
function oay_rating_by( $owner, $from, $lid ) { foreach ( oay_ratings( $owner ) as $r ) { if ( (int) $r['from'] === (int) $from && (int) $r['lid'] === (int) $lid ) { return $r; } } return null; }
function oay_rating_summary( $uid, $items = false ) {
	$r = oay_ratings( $uid ); $n = count( $r ); $avg = $n ? round( array_sum( array_column( $r, 'stars' ) ) / $n, 1 ) : 0;
	$o = array( 'avg' => $avg, 'n' => $n );
	if ( $items ) {
		usort( $r, function ( $a, $b ) { return $b['t'] <=> $a['t']; } );
		$o['items'] = array_map( function ( $x ) { $u = get_userdata( (int) $x['from'] ); $nm = $u ? $u->display_name : 'عميل';
			return array( 'from' => (int) $x['from'], 'name' => mb_substr( $nm, 0, 1 ) . str_repeat( '•', max( 2, min( 6, mb_strlen( $nm ) - 1 ) ) ), 'stars' => (int) $x['stars'], 'text' => (string) $x['text'], 't' => (int) $x['t'], 'lid' => (int) $x['lid'] ); }, array_slice( $r, 0, 30 ) );
	}
	return $o;
}
function oay_acc_rate_send() {
	$u = oay_acc_need_user(); oay_acc_limit( 'rate_' . $u->ID, 20 );
	$lid = absint( oay_acc_arg( 'listing', 12 ) ); $stars = max( 1, min( 5, (int) oay_acc_arg( 'stars', 2 ) ) );
	$text = trim( mb_substr( oay_no_phones( sanitize_textarea_field( oay_acc_arg( 'text', 500 ) ) ), 0, 500 ) );
	$tid = oay_chat_thread( $u->ID, false ); if ( ! $tid || ! $lid ) { oay_acc_err( 'لا يمكن التقييم' ); }
	$ok = false;   // only after the office forwarded this advertiser's number to this client
	foreach ( get_comments( array( 'post_id' => $tid, 'type' => 'oay_msg', 'number' => 300, 'meta_key' => 'listing', 'meta_value' => $lid ) ) as $c ) {
		if ( 'admin' === get_comment_meta( $c->comment_ID, 'from', true ) && false !== strpos( $c->comment_content, 'wa.me/' ) ) { $ok = true; break; }
	}
	if ( ! $ok ) { oay_acc_err( 'التقييم متاح بعد تواصلك مع المعلن عن طريق الإدارة' ); }
	$owner = (int) get_post_field( 'post_author', $lid ); if ( ! $owner || $owner === $u->ID ) { oay_acc_err( 'لا يمكن التقييم' ); }
	$r = array_values( array_filter( oay_ratings( $owner ), function ( $x ) use ( $u, $lid ) { return ! ( (int) $x['from'] === $u->ID && (int) $x['lid'] === $lid ); } ) );
	$r[] = array( 'from' => $u->ID, 'lid' => $lid, 'stars' => $stars, 'text' => $text, 't' => time() * 1000 );
	update_user_meta( $owner, 'oay_ratings', array_slice( $r, -300 ) );
	oay_push_to( array( $owner ), 'تقييم جديد ' . str_repeat( '⭐', $stars ), $text ? mb_substr( $text, 0, 120 ) : 'قيّم أحد العملاء تعاملك معه', array( 'open' => 'account' ) );
	oay_acc_ok( array( 'rating' => oay_rating_summary( $owner ) ) );
}
function oay_acc_rate_delete() {
	oay_acc_need_admin(); $owner = absint( oay_acc_arg( 'owner', 12 ) ); $from = absint( oay_acc_arg( 'from', 12 ) ); $lid = absint( oay_acc_arg( 'listing', 12 ) );
	update_user_meta( $owner, 'oay_ratings', array_values( array_filter( oay_ratings( $owner ), function ( $x ) use ( $from, $lid ) { return ! ( (int) $x['from'] === $from && (int) $x['lid'] === $lid ); } ) ) );
	oay_acc_ok( array( 'rating' => oay_rating_summary( $owner, true ) ) );
}

/* ================= usage numbers for the weekly report (anonymous: a random id per phone, no personal data) ================= */
const OAY_TRACK_EVENTS = array( 'open', 'view', 'share', 'wa', 'call', 'plan', 'calc', 'form' );
function oay_day_key( $ts = null ) { return 'oay_st_' . wp_date( 'Ymd', $ts ?? time() ); }
function oay_acc_track() {
	oay_acc_limit( 'trk', 900 );
	$in = oay_acc_in(); $dev = substr( preg_replace( '/[^a-z0-9]/i', '', (string) ( $in['dev'] ?? '' ) ), 0, 40 );
	$ev = isset( $in['ev'] ) && is_array( $in['ev'] ) ? array_slice( $in['ev'], 0, 40 ) : array();
	if ( ! $dev || ! $ev ) { oay_acc_ok(); }
	$k = oay_day_key(); $d = get_option( $k, array() ); if ( ! is_array( $d ) ) { $d = array(); }
	$d += array( 'dev' => array(), 'c' => array(), 'view' => array(), 'share' => array(), 'wa' => array(), 'call' => array(), 'form' => array() );
	$h = substr( md5( $dev ), 0, 12 ); if ( count( $d['dev'] ) < 30000 ) { $d['dev'][ $h ] = 1; }
	foreach ( $ev as $e ) {
		if ( ! is_array( $e ) ) { continue; }
		$t = (string) ( $e['e'] ?? '' ); if ( ! in_array( $t, OAY_TRACK_EVENTS, true ) ) { continue; }
		$d['c'][ $t ] = ( $d['c'][ $t ] ?? 0 ) + 1;
		$id = substr( preg_replace( '/[^\w:\-]/u', '', (string) ( $e['id'] ?? '' ) ), 0, 60 );
		if ( $id && isset( $d[ $t ] ) && ( isset( $d[ $t ][ $id ] ) || count( $d[ $t ] ) < 3000 ) ) { $d[ $t ][ $id ] = ( $d[ $t ][ $id ] ?? 0 ) + 1; }
	}
	update_option( $k, $d, false );
	$tu = oay_acc_user_from_token( oay_acc_arg( 'token', 120 ) ); $uid = $tu && ! oay_is_office( $tu ) ? $tu->ID : 0;
	if ( function_exists( 'oay_aud_note' ) ) { oay_aud_note( $dev, $uid, $ev ); }
	if ( $uid && function_exists( 'oay_lead_from_track' ) ) { oay_lead_from_track( $uid, $ev ); }
	if ( function_exists( 'oay_contacts_from_track' ) ) { oay_contacts_from_track( $dev, $tu, $ev ); }
	do_action( 'oay_tracked', $uid, $dev, $ev );   // «عميل مهتم» and the demand numbers (alyassi-app-growth.php)
	oay_acc_ok();
}
function oay_land_name( $id ) {
	if ( ctype_digit( (string) $id ) ) { $p = get_post( (int) $id ); return $p ? $p->post_title : '#' . $id; }
	list( $slug, $n ) = array_pad( explode( ':', $id, 2 ), 2, '' );
	$name = $slug; if ( function_exists( 'dnp_projects' ) ) { $pr = dnp_projects(); if ( isset( $pr[ $slug ] ) ) { $name = $pr[ $slug ]['name']; } }
	return 'قطعة ' . $n . ' · ' . $name;
}
/** Totals for the 7 days ending `$end` (timestamp). */
function oay_report_range( $end ) {
	$devs = array(); $c = array(); $top = array( 'view' => array(), 'share' => array(), 'wa' => array(), 'call' => array() ); $daily = array();
	for ( $i = 6; $i >= 0; $i-- ) {
		$ts = $end - $i * DAY_IN_SECONDS; $d = get_option( oay_day_key( $ts ), array() ); if ( ! is_array( $d ) ) { $d = array(); }
		$daily[] = array( 'd' => wp_date( 'Y-m-d', $ts ), 'dev' => count( $d['dev'] ?? array() ), 'view' => (int) ( $d['c']['view'] ?? 0 ) );
		$devs += $d['dev'] ?? array();
		foreach ( ( $d['c'] ?? array() ) as $k => $v ) { $c[ $k ] = ( $c[ $k ] ?? 0 ) + $v; }
		foreach ( array_keys( $top ) as $t ) { foreach ( ( $d[ $t ] ?? array() ) as $id => $v ) { $top[ $t ][ $id ] = ( $top[ $t ][ $id ] ?? 0 ) + $v; } }
	}
	foreach ( $top as $t => $a ) { arsort( $a ); $top[ $t ] = array(); foreach ( array_slice( $a, 0, 10, true ) as $id => $v ) { $top[ $t ][] = array( 'id' => (string) $id, 'name' => oay_land_name( $id ), 'n' => $v ); } }
	$from = gmdate( 'Y-m-d H:i:s', $end - 7 * DAY_IN_SECONDS ); $to = gmdate( 'Y-m-d H:i:s', $end );
	$users = count( get_users( array( 'fields' => 'ID', 'meta_key' => 'oay_app_user', 'date_query' => array( array( 'after' => $from, 'before' => $to, 'inclusive' => true ) ) ) ) );
	$q = function ( $status ) use ( $from, $to ) { return (int) ( new WP_Query( array( 'post_type' => 'lands', 'post_status' => $status, 'meta_key' => '_oay_from_app', 'fields' => 'ids', 'posts_per_page' => 1, 'date_query' => array( array( 'after' => $from, 'before' => $to, 'inclusive' => true, 'column' => 'post_date_gmt' ) ) ) ) )->found_posts; };
	$cm = function ( $type ) use ( $from, $to ) { return (int) get_comments( array( 'type' => $type, 'count' => true, 'status' => 'all', 'date_query' => array( array( 'after' => $from, 'before' => $to, 'inclusive' => true, 'column' => 'comment_date_gmt' ) ) ) ); };
	return array( 'from' => wp_date( 'Y-m-d', $end - 6 * DAY_IN_SECONDS ), 'to' => wp_date( 'Y-m-d', $end ), 'visitors' => count( $devs ), 'c' => $c, 'top' => $top, 'daily' => $daily,
		'users' => $users, 'listings' => $q( array( 'publish', 'pending', 'draft' ) ), 'published' => $q( 'publish' ), 'msgs' => $cm( 'oay_msg' ), 'group' => $cm( 'oay_gmsg' ) );
}
function oay_acc_adm_report() {
	oay_acc_need_perm( 'report' ); $w = min( 52, absint( oay_acc_arg( 'weeks', 3 ) ) );
	$end = time() - $w * WEEK_IN_SECONDS;
	$biz = function_exists( 'oay_week_biz' ) ? array( 'biz' => oay_week_biz( $end ), 'bizPrev' => oay_week_biz( $end - WEEK_IN_SECONDS ) ) : array();
	oay_acc_ok( array( 'cur' => oay_report_range( $end ), 'prev' => oay_report_range( $end - WEEK_IN_SECONDS ), 'weeks' => $w ) + $biz );
}
// every Sunday morning: a push to the office with the week's headline numbers
add_action( 'init', function () {
	if ( ! wp_next_scheduled( 'oay_weekly_report' ) ) {
		$next = strtotime( 'next sunday 05:00 UTC' ); wp_schedule_event( $next, 'weekly', 'oay_weekly_report' );
	}
} );
add_action( 'oay_weekly_report', function () {
	$r = oay_report_range( time() - DAY_IN_SECONDS );
	$body = $r['visitors'] . ' زائر · ' . (int) ( $r['c']['view'] ?? 0 ) . ' مشاهدة أرض · ' . (int) ( $r['c']['wa'] ?? 0 ) . ' تواصل واتساب · ' . $r['users'] . ' عضو جديد';
	if ( function_exists( 'oay_week_biz' ) ) { $body = oay_week_biz_text( oay_week_biz( time() ) ) . "\n" . $body; }
	// the admin and the managers (and anyone given «التقرير الأسبوعي»), not the whole team
	$to = array_values( array_filter( oay_admin_ids(), function ( $id ) { $u = get_userdata( $id ); return $u && ( user_can( $u, 'manage_options' ) || ( function_exists( 'oay_team_lead' ) && oay_team_lead( $u ) ) || ( function_exists( 'oay_acc_can' ) && oay_acc_can( $u, 'report' ) ) ); } ) );
	oay_push_to( $to, '📊 ملخص الأسبوع', $body, array( 'open' => 'report' ) );
} );
