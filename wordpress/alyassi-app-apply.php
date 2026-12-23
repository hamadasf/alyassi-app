<?php
/**
 * Plugin Name: Alyassi App – Account applications
 * Description: Companies, real-estate offices and brokers apply for an account (name, phone, e-mail, trade licence, terms).
 *              The team contacts them; the management or a manager approves, which makes the account with a generated
 *              password sent to them on WhatsApp by whoever approved. Accounts are not made any other way (staff: by invitation).
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

foreach ( array( 'apply', 'apps', 'app_file', 'app_note', 'app_decide', 'app_resend', 'pass_change', 'offices' ) as $a ) {
	add_action( 'wp_ajax_oay_acc_' . $a, 'oay_acc_' . $a );
	add_action( 'wp_ajax_nopriv_oay_acc_' . $a, 'oay_acc_' . $a );
}
add_action( 'init', function () { register_post_type( 'oay_apply', array( 'public' => false, 'show_ui' => false, 'exclude_from_search' => true, 'publicly_queryable' => false, 'show_in_rest' => false, 'supports' => array( 'title' ) ) ); } );
const OAY_APPLY_KINDS = array( 'company' => 'شركة عقارية', 'office' => 'مكتب عقاري', 'broker' => 'وسيط عقاري' );

/** may look at the applications and contact the applicants: the management, the managers, and staff who follow the clients */
function oay_apply_sees( $u ) { return $u && ( oay_boss( $u ) || oay_acc_can( $u, 'leads' ) ); }
function oay_apply_need( $boss = false ) {
	$u = oay_acc_need_user(); if ( ! ( $boss ? oay_boss( $u ) : oay_apply_sees( $u ) ) ) { oay_acc_err( 'غير مسموح', 403 ); } return $u;
}
/** the licences' folder: closed to the web, the files go out only through app_file */
function oay_apply_dir() {
	$d = wp_get_upload_dir()['basedir'] . '/oay-licences';
	if ( ! is_dir( $d ) ) { wp_mkdir_p( $d ); }
	if ( ! file_exists( $d . '/.htaccess' ) ) { @file_put_contents( $d . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n" ); }
	if ( ! file_exists( $d . '/index.php' ) ) { @file_put_contents( $d . '/index.php', '<?php // closed' ); }
	return $d;
}
function oay_apply_path( $d ) { $f = basename( (string) ( $d['file'] ?? '' ) ); $p = oay_apply_dir() . '/' . $f; return '' !== $f && file_exists( $p ) ? $p : ''; }
function oay_apply_get( $id ) { $p = get_post( absint( $id ) ); $d = $p && 'oay_apply' === $p->post_type ? get_post_meta( $p->ID, 'd', true ) : null; return is_array( $d ) ? $d + array( 'id' => $p->ID ) : null; }
function oay_apply_put( $id, $d ) { unset( $d['id'] ); update_post_meta( $id, 'd', $d ); update_post_meta( $id, 'st', $d['st'] ); }
function oay_apply_out( $d ) {
	return array( 'id' => (int) $d['id'], 't' => (int) $d['t'], 'st' => $d['st'], 'kind' => OAY_APPLY_KINDS[ $d['kind'] ] ?? '', 'company' => $d['company'], 'phone' => $d['phone'], 'email' => $d['email'],
		'ext' => oay_apply_path( $d ) ? (string) pathinfo( $d['file'], PATHINFO_EXTENSION ) : '', 'note' => (string) ( $d['note'] ?? '' ), 'by' => (string) ( $d['by'] ?? '' ), 'byT' => (int) ( $d['byT'] ?? 0 ), 'uid' => (int) ( $d['uid'] ?? 0 ) );
}

/** public: the application */
function oay_acc_apply() {
	$kind = oay_acc_arg( 'kind', 10 ); $company = sanitize_text_field( oay_acc_arg( 'company', 120 ) ); $email = strtolower( sanitize_email( oay_acc_arg( 'email', 120 ) ) );
	$phone = preg_replace( '/[^\d+]/', '', oay_acc_arg( 'phone', 20 ) );
	if ( ! isset( OAY_APPLY_KINDS[ $kind ] ) ) { oay_acc_err( 'اختر نوع النشاط' ); }
	if ( mb_strlen( $company ) < 2 ) { oay_acc_err( 'اكتب اسم الشركة' ); }
	if ( ! preg_match( '/^\+?\d{9,15}$/', $phone ) ) { oay_acc_err( 'رقم الهاتف غير صحيح' ); }
	if ( ! is_email( $email ) ) { oay_acc_err( 'البريد الإلكتروني غير صحيح' ); }
	if ( '1' !== oay_acc_arg( 'terms', 2 ) ) { oay_acc_err( 'يجب الموافقة على الشروط والأحكام' ); }
	$b64 = oay_acc_in()['licence'] ?? ''; $b64 = is_string( $b64 ) ? $b64 : '';
	if ( ! preg_match( '#^data:(image/jpeg|image/png|image/webp|application/pdf);base64,#', $b64, $m ) ) { oay_acc_err( 'أرفق الرخصة التجارية (صورة أو PDF)' ); }
	oay_acc_limit( 'apply', 6 );
	if ( email_exists( $email ) ) { oay_acc_err( 'هذا البريد مسجّل من قبل — سجّل الدخول' ); }
	foreach ( get_posts( array( 'post_type' => 'oay_apply', 'post_status' => 'any', 'numberposts' => 1, 'meta_query' => array( array( 'key' => 'em', 'value' => $email ), array( 'key' => 'st', 'value' => array( 'new', 'called' ), 'compare' => 'IN' ) ) ) ) as $x ) { oay_acc_err( 'لديك طلب قيد المراجعة بهذا البريد — سيتواصل معك فريقنا قريباً' ); }
	$bin = base64_decode( substr( $b64, strpos( $b64, ',' ) + 1 ), true );
	if ( ! $bin || strlen( $bin ) > 8 * MB_IN_BYTES ) { oay_acc_err( 'حجم الملف كبير — الحد الأقصى 8 ميجابايت' ); }
	$ext = array( 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf' )[ $m[1] ];
	if ( 'pdf' === $ext ? 0 !== strpos( $bin, '%PDF-' ) : ! @getimagesizefromstring( $bin ) ) { oay_acc_err( 'الملف المرفق غير صالح' ); }
	$file = 'lic-' . wp_generate_password( 32, false, false ) . '.' . $ext;
	if ( false === @file_put_contents( oay_apply_dir() . '/' . $file, $bin ) ) { oay_acc_err( 'تعذّر حفظ الملف — حاول مرة أخرى' ); }
	$id = wp_insert_post( array( 'post_type' => 'oay_apply', 'post_status' => 'private', 'post_title' => $company ), true );
	if ( is_wp_error( $id ) ) { @unlink( oay_apply_dir() . '/' . $file ); oay_acc_err( 'تعذّر حفظ الطلب — حاول مرة أخرى' ); }
	update_post_meta( $id, 'em', $email );
	oay_apply_put( $id, array( 't' => time() * 1000, 'st' => 'new', 'kind' => $kind, 'company' => $company, 'phone' => $phone, 'email' => $email, 'file' => $file, 'terms' => time(), 'ref' => preg_replace( '/[^A-Z0-9]/', '', strtoupper( oay_acc_arg( 'ref', 12 ) ) ) ) );
	$to = array_values( array_filter( array_map( 'intval', oay_admin_ids() ), function ( $i ) { return oay_apply_sees( get_userdata( $i ) ); } ) );
	oay_push_to( oay_notif_filter( $to, 'reqs' ), '🏢 طلب حساب جديد · ' . $company, OAY_APPLY_KINDS[ $kind ] . ' · ' . $phone . ' — تواصل معهم وراجع البيانات', array( 'open' => 'apps' ) );
	oay_acc_ok( array( 'id' => $id ) );
}
/** the list (or, with count, only the number still open) */
function oay_acc_apps() {
	$me = oay_apply_need();
	$q = array( 'post_type' => 'oay_apply', 'post_status' => 'any', 'numberposts' => 300, 'orderby' => 'date', 'order' => 'DESC' );
	$open = count( get_posts( array( 'fields' => 'ids', 'meta_key' => 'st', 'meta_value' => array( 'new', 'called' ), 'meta_compare' => 'IN' ) + $q ) );
	if ( '1' === oay_acc_arg( 'count', 2 ) ) { oay_acc_ok( array( 'open' => $open ) ); }
	$it = array(); foreach ( get_posts( $q ) as $p ) { $d = oay_apply_get( $p->ID ); if ( $d ) { $it[] = oay_apply_out( $d ); } }
	oay_acc_ok( array( 'items' => $it, 'open' => $open, 'boss' => oay_boss( $me ) ) );
}
function oay_apply_target() { $d = oay_apply_get( oay_acc_arg( 'id', 12 ) ); if ( ! $d ) { oay_acc_err( 'غير موجود', 404 ); } return $d; }
/** the licence itself */
function oay_acc_app_file() {
	oay_apply_need(); $p = oay_apply_path( oay_apply_target() ); if ( ! $p ) { oay_acc_err( 'الملف غير موجود', 404 ); }
	$ext = strtolower( pathinfo( $p, PATHINFO_EXTENSION ) ); $mime = array( 'jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'pdf' => 'application/pdf' )[ $ext ] ?? 'application/octet-stream';
	oay_acc_ok( array( 'mime' => $mime, 'ext' => $ext, 'data' => base64_encode( file_get_contents( $p ) ) ) );
}
/** the representative: «تم التواصل» with a note, and the company's details put right after the call */
function oay_acc_app_note() {
	$me = oay_apply_need(); $d = oay_apply_target(); if ( ! in_array( $d['st'], array( 'new', 'called' ), true ) ) { oay_acc_err( 'هذا الطلب مُغلق' ); }
	$d['st'] = 'called'; $d['note'] = sanitize_textarea_field( oay_acc_arg( 'note', 600 ) ); $d['by'] = $me->display_name; $d['byT'] = time() * 1000;
	$c = sanitize_text_field( oay_acc_arg( 'company', 120 ) ); if ( mb_strlen( $c ) >= 2 ) { $d['company'] = $c; }
	$ph = preg_replace( '/[^\d+]/', '', oay_acc_arg( 'phone', 20 ) ); if ( preg_match( '/^\+?\d{9,15}$/', $ph ) ) { $d['phone'] = $ph; }
	$em = strtolower( sanitize_email( oay_acc_arg( 'email', 120 ) ) );
	if ( $em && $em !== $d['email'] ) { if ( ! is_email( $em ) ) { oay_acc_err( 'البريد الإلكتروني غير صحيح' ); } if ( email_exists( $em ) ) { oay_acc_err( 'هذا البريد مسجّل لحساب آخر' ); } $d['email'] = $em; update_post_meta( $d['id'], 'em', $em ); }
	oay_apply_put( $d['id'], $d );
	oay_acc_ok( array( 'item' => oay_apply_out( $d ) ) );
}
function oay_kind_label( $uid ) {
	$k = (string) get_user_meta( $uid, 'oay_kind', true ); if ( ! $k ) { $d = oay_apply_get( get_user_meta( $uid, 'oay_applied', true ) ); $k = $d ? $d['kind'] : ''; }
	return OAY_APPLY_KINDS[ $k ] ?? 'مكتب عقاري';
}
/** every company, office and broker with an account (approved applications, and the offices verified before them) */
function oay_acc_offices() {
	oay_apply_need(); $it = array();
	$us = get_users( array( 'number' => 500, 'orderby' => 'registered', 'order' => 'DESC', 'meta_query' => array( 'relation' => 'OR', array( 'key' => 'oay_applied', 'compare' => 'EXISTS' ), array( 'key' => 'oay_verified', 'value' => '1' ), array( 'key' => 'oay_company', 'value' => '', 'compare' => '!=' ) ) ) );
	foreach ( $us as $u ) {
		if ( oay_is_team( $u ) || user_can( $u, 'edit_posts' ) ) { continue; }
		$n = array( 'publish' => 0, 'pending' => 0 );
		foreach ( get_posts( array( 'post_type' => 'lands', 'author' => $u->ID, 'post_status' => array( 'publish', 'pending' ), 'numberposts' => 300, 'meta_key' => '_oay_from_app' ) ) as $p ) { if ( 'gone' !== oay_land_age( $p ) ) { $n[ $p->post_status ]++; } }
		$co = (string) get_user_meta( $u->ID, 'oay_company', true );
		$it[] = array( 'id' => (int) $u->ID, 'name' => $co ?: $u->display_name, 'person' => $co && $co !== $u->display_name ? $u->display_name : '', 'kind' => oay_kind_label( $u->ID ), 'email' => $u->user_email, 'phone' => (string) get_user_meta( $u->ID, 'oay_phone', true ),
			'avatar' => (string) get_user_meta( $u->ID, 'oay_avatar', true ), 'verified' => (bool) get_user_meta( $u->ID, 'oay_verified', true ), 'banned' => (bool) get_user_meta( $u->ID, 'oay_banned', true ),
			'joined' => strtotime( $u->user_registered . ' UTC' ) * 1000, 'seen' => oay_seen_ms( $u->ID ), 'ads' => $n['publish'], 'pending' => $n['pending'] );
	}
	oay_acc_ok( array( 'items' => $it ) );
}
/** a password easy to read and type: no look-alike characters */
function oay_apply_pass() { $abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; $s = ''; for ( $i = 0; $i < 12; $i++ ) { $s .= $abc[ random_int( 0, strlen( $abc ) - 1 ) ]; } return $s; }
/** the management or a manager: yes → the account; no → closed, and the licence is deleted */
function oay_acc_app_decide() {
	$me = oay_apply_need( true ); $d = oay_apply_target();
	if ( ! in_array( $d['st'], array( 'new', 'called' ), true ) ) { oay_acc_err( 'تم البتّ في هذا الطلب من قبل' ); }
	$d['by'] = $me->display_name; $d['byT'] = time() * 1000;
	if ( '1' !== oay_acc_arg( 'approve', 2 ) ) {
		$d['st'] = 'no'; $n = sanitize_text_field( oay_acc_arg( 'note', 300 ) ); if ( $n ) { $d['note'] = $n; }
		$p = oay_apply_path( $d ); if ( $p ) { @unlink( $p ); }
		oay_apply_put( $d['id'], $d );
		if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'unverify', 'رفض طلب حساب: ' . $d['company'] . ( $n ? ' — ' . $n : '' ) ); }
		oay_acc_ok( array( 'item' => oay_apply_out( $d ) ) );
	}
	if ( email_exists( $d['email'] ) ) { oay_acc_err( 'هذا البريد مسجّل لحساب آخر' ); }
	$pass = oay_apply_pass(); $uid = oay_acc_new_user( $d['email'], $d['company'], $pass );
	update_user_meta( $uid, 'oay_phone', $d['phone'] ); update_user_meta( $uid, 'oay_company', $d['company'] ); update_user_meta( $uid, 'oay_applied', $d['id'] ); update_user_meta( $uid, 'oay_new_pass', 1 ); update_user_meta( $uid, 'oay_kind', $d['kind'] );
	update_user_meta( $uid, 'oay_verified', 1 ); update_user_meta( $uid, 'oay_verify_status', 'approved' );   // the licence was reviewed: a verified office from the start
	update_user_meta( $uid, 'oay_verify', array( 'status' => 'approved', 'company' => $d['company'], 'city' => OAY_APPLY_KINDS[ $d['kind'] ], 'name' => $d['company'], 'phone' => $d['phone'], 't' => time() * 1000, 'note' => '' ) );
	update_user_meta( $uid, 'oay_points', OAY_VERIFY_BONUS ); update_user_meta( $uid, 'oay_verify_bonus', 1 );
	$d['st'] = 'ok'; $d['uid'] = $uid; oay_apply_put( $d['id'], $d );
	if ( ! empty( $d['ref'] ) ) { do_action( 'oay_registered', $uid, $d['ref'] ); }
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'verify', 'قبول طلب حساب: ' . $d['company'] . ' · ' . $d['email'], 'user:' . $uid ); }
	oay_acc_ok( array( 'item' => oay_apply_out( $d ), 'pass' => $pass ) );   // shown once: only its hash is kept
}
/** the message was lost: a new password for the same account */
function oay_acc_app_resend() {
	$me = oay_apply_need( true ); $d = oay_apply_target(); $u = 'ok' === $d['st'] ? get_userdata( (int) ( $d['uid'] ?? 0 ) ) : null;
	if ( ! $u || (int) get_user_meta( $u->ID, 'oay_applied', true ) !== (int) $d['id'] ) { oay_acc_err( 'الحساب غير موجود', 404 ); }
	if ( oay_is_team( $u ) || user_can( $u, 'edit_posts' ) ) { oay_acc_err( 'غير مسموح', 403 ); }
	$pass = oay_apply_pass(); wp_set_password( $pass, $u->ID ); delete_user_meta( $u->ID, 'oay_app_tokens' ); update_user_meta( $u->ID, 'oay_new_pass', 1 );
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'user', oay_shown_name( $u ) . ': كلمة مرور جديدة', 'user:' . $u->ID ); }
	$o = oay_apply_out( $d ); $o['email'] = $u->user_email;
	oay_acc_ok( array( 'item' => $o, 'pass' => $pass ) );
}
/** signed in: a password of one's own; the account's other phones are signed out */
function oay_acc_pass_change() {
	$u = oay_acc_need_user(); oay_acc_limit( 'passchg', 10 ); $new = oay_acc_arg( 'new', 200 );
	if ( ! wp_check_password( oay_acc_arg( 'current', 200 ), $u->user_pass, $u->ID ) ) { oay_acc_err( 'كلمة المرور الحالية غير صحيحة' ); }
	if ( strlen( $new ) < 8 ) { oay_acc_err( 'كلمة المرور 8 أحرف على الأقل' ); }
	wp_set_password( $new, $u->ID ); delete_user_meta( $u->ID, 'oay_new_pass' );
	if ( preg_match( '/\.([a-f0-9]{48})$/', oay_acc_arg( 'token', 120 ), $m ) ) {
		$h = hash( 'sha256', $m[1] );
		update_user_meta( $u->ID, 'oay_app_tokens', array_values( array_filter( (array) get_user_meta( $u->ID, 'oay_app_tokens', true ), function ( $e ) use ( $h ) { return is_array( $e ) && $e['h'] === $h; } ) ) );
	}
	oay_acc_ok( array( 'user' => oay_acc_userdata( get_userdata( $u->ID ) ) ) );
}
/** an account deleted: its application and licence go with it */
add_action( 'delete_user', function ( $uid ) {
	$d = oay_apply_get( get_user_meta( $uid, 'oay_applied', true ) ); if ( ! $d ) { return; }
	$p = oay_apply_path( $d ); if ( $p ) { @unlink( $p ); } wp_delete_post( $d['id'], true );
} );
add_action( 'after_password_reset', function ( $u ) { delete_user_meta( $u->ID, 'oay_new_pass' ); } );   // «نسيت كلمة المرور»: already a password of their own
