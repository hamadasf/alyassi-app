<?php
/**
 * Plugin Name: Alyassi App – A message to the members (e-mail + app)
 * Description: The admin writes a title and a text, picks a picture, tries it on their own e-mail and phone, then sends it to
 *              every member: a notification at once, and the e-mails a few every 5 minutes. Whoever unsubscribed gets no e-mail.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }
foreach ( array( 'adm_msg_get', 'adm_msg_send', 'adm_msg_stop' ) as $a ) {
	add_action( 'wp_ajax_oay_acc_' . $a, 'oay_acc_' . $a );
	add_action( 'wp_ajax_nopriv_oay_acc_' . $a, 'oay_acc_' . $a );
}
const OAY_MSG_ASSETS = 'https://hamadasf.github.io/alyassi-app/assets/';

function oay_msg_html( $uid, $m ) {
	$navy = '#24305E'; $f = 'font-family:Tahoma,Arial,sans-serif';
	return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . esc_html( $m['title'] ) . '</title></head>'
		. '<body style="margin:0;padding:0;background:#F3EEE6"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3EEE6"><tr><td align="center" style="padding:20px 10px">'
		. '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">'
		. ( $m['img'] ? '<tr><td><a href="' . esc_url( home_url( '/' ) ) . '"><img src="' . esc_url( $m['img'] ) . '" width="560" alt="' . esc_attr( $m['title'] ) . '" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:14px"></a></td></tr><tr><td style="height:14px"></td></tr>' : '' )
		. '<tr><td style="background:#fff;border-radius:14px;padding:22px 20px;text-align:center;' . $f . '"><h1 style="margin:0 0 10px;font-size:21px;line-height:1.6;color:' . $navy . '">' . esc_html( $m['title'] ) . '</h1>'
		. '<div style="font-size:16px;line-height:1.9;color:#334155">' . implode( '', array_map( function ( $l ) { $l = trim( $l ); return '' === $l ? '<div style="height:12px"></div>' : '<div dir="' . ( preg_match( '/\p{Arabic}/u', $l ) ? 'rtl' : 'ltr' ) . '">' . esc_html( $l ) . '</div>'; }, explode( "\n", $m['body'] ) ) ) . '</div></td></tr><tr><td style="height:14px"></td></tr>'
		. '<tr><td style="background:' . $navy . ';border-radius:14px;padding:16px;text-align:center;' . $f . ';color:#fff"><div style="font-size:15px;font-weight:bold">عمر الياسي للعقارات</div>'
		. '<div style="font-size:13px;color:#CBD5E1;margin-top:6px"><a href="tel:+97167442027" style="color:#F3D9A4;text-decoration:none" dir="ltr">06 744 2027</a> · الشارقة، شارع مليحة · Instagram: omaralyassi.uae3</div></td></tr>'
		. '<tr><td style="padding:14px;text-align:center;' . $f . ';font-size:12px;color:#8a8f99">وصلتك هذه الرسالة لأنك مسجّل في تطبيق عمر الياسي للعقارات. <a href="' . esc_url( oay_mail_unsub_url( $uid ) ) . '" style="color:#64748b">إلغاء الاشتراك في الرسائل</a></td></tr>'
		. '</table></td></tr></table></body></html>';
}
function oay_msg_mail( $uid, $m ) {
	$u = get_userdata( $uid ); if ( ! $u || ! is_email( $u->user_email ) ) { return false; }
	return (bool) wp_mail( $u->user_email, $m['title'], oay_msg_html( $uid, $m ), array( 'Content-Type: text/html; charset=UTF-8', 'List-Unsubscribe: <' . oay_mail_unsub_url( $uid ) . '>' ) );
}
/** the notification, with its picture; returns how many members it was addressed to */
function oay_msg_push( $aliases, $m ) {
	$key = trim( (string) get_option( 'oay_onesignal_key', '' ) ); if ( '' === $key || ! $aliases ) { return 0; }
	$pic = $m['wide'] ?: $m['img']; $n = 0;
	$msg = array( 'app_id' => OAY_APP_ID, 'target_channel' => 'push', 'headings' => array( 'en' => $m['title'], 'ar' => $m['title'] ), 'contents' => array( 'en' => $m['body'], 'ar' => $m['body'] ),
		'data' => array( 'open' => $m['img'] ? 'greet' : 'home', 'img' => $m['img'], 'title' => $m['title'] ), 'web_url' => OAY_APP_URL, 'ttl' => 259200, 'priority' => 10 );
	if ( $pic ) { $msg += array( 'big_picture' => $pic, 'ios_attachments' => array( 'pic' => $pic ), 'chrome_web_image' => $pic ); }
	foreach ( array_chunk( $aliases, 2000 ) as $ch ) {
		$r = wp_remote_post( 'https://api.onesignal.com/notifications?c=push', array( 'timeout' => 15, 'headers' => array( 'Content-Type' => 'application/json', 'Authorization' => 'Key ' . $key ), 'body' => wp_json_encode( $msg + array( 'include_aliases' => array( 'external_id' => $ch ) ) ) ) );
		$b = is_wp_error( $r ) ? array() : (array) json_decode( wp_remote_retrieve_body( $r ), true );
		if ( ! empty( $b['id'] ) ) { $n += count( $ch ); }
	}
	return $n;
}
function oay_msg_state() {
	$q = get_option( 'oay_msg_q', array() ); $l = get_option( 'oay_msg_last', array() );
	return array( 'mail' => count( oay_mail_audience() ), 'push' => count( oay_aud_aliases( 'members' ) ), 'queue' => is_array( $q ) ? count( $q ) : 0, 'batch' => OAY_MAIL_BATCH, 'last' => is_array( $l ) && $l ? $l : null );
}
function oay_acc_adm_msg_get() { oay_acc_need_admin(); oay_acc_ok( array( 'state' => oay_msg_state() ) ); }
function oay_acc_adm_msg_stop() { oay_acc_need_admin(); update_option( 'oay_msg_q', array(), false ); oay_acc_ok( array( 'state' => oay_msg_state() ) ); }
function oay_acc_adm_msg_send() {
	$me = oay_acc_need_admin(); $in = oay_acc_in(); $test = ! empty( $in['test'] ); oay_acc_limit( $test ? 'msgtest' : 'msgsend', $test ? 10 : 3 );
	$m = array( 'title' => sanitize_text_field( oay_acc_arg( 'title', 160 ) ), 'body' => sanitize_textarea_field( oay_acc_arg( 'body', 1200 ) ), 'img' => '', 'wide' => '' );
	$mail = ! empty( $in['mail'] ); $push = ! empty( $in['push'] );
	if ( mb_strlen( $m['title'] ) < 2 || mb_strlen( $m['body'] ) < 2 ) { oay_acc_err( 'اكتب العنوان والنص' ); }
	if ( ! $mail && ! $push ) { oay_acc_err( 'اختر الإيميل أو التطبيق' ); }
	$img = (string) ( $in['img'] ?? '' );
	if ( 'greet-2027' === $img ) { $m['img'] = OAY_MSG_ASSETS . 'greet-2027-city.jpg'; $m['wide'] = OAY_MSG_ASSETS . 'greet-2027-city-wide.jpg'; }
	elseif ( '' !== $img ) { $m['img'] = oay_sell_photo( $img ); if ( ! $m['img'] ) { oay_acc_err( 'تعذّر حفظ الصورة — جرّب صورة أصغر' ); } }
	if ( $test ) {
		$a = $mail ? oay_msg_mail( $me->ID, $m ) : null; $b = $push ? oay_msg_push( array( 'oay-' . $me->ID ), $m ) > 0 : null;
		oay_acc_ok( array( 'mail' => $a, 'push' => $b, 'to' => $me->user_email ) );
	}
	$q = get_option( 'oay_msg_q', array() ); if ( is_array( $q ) && $q ) { oay_acc_err( 'توجد رسالة قيد الإرسال — انتظر حتى تنتهي' ); }
	$sig = md5( $m['title'] . '|' . $m['body'] ); $l = (array) get_option( 'oay_msg_last', array() );
	if ( ( $l['sig'] ?? '' ) === $sig && time() - (int) ( $l['t'] ?? 0 ) / 1000 < DAY_IN_SECONDS ) { oay_acc_err( 'هذه الرسالة أُرسلت من قبل اليوم' ); }   // a second tap never sends it twice
	$l = array( 't' => time() * 1000, 'title' => $m['title'], 'sig' => $sig, 'sent' => 0, 'fail' => 0, 'push' => 0 ); update_option( 'oay_msg_last', $l, false );
	if ( $push ) { $l['push'] = oay_msg_push( oay_aud_aliases( 'members' ), $m ); update_option( 'oay_msg_last', $l, false ); }
	if ( $mail ) { update_option( 'oay_msg_cur', $m, false ); update_option( 'oay_msg_q', oay_mail_audience(), false ); }
	if ( function_exists( 'oay_audit' ) ) { oay_audit( $me->ID, 'push', 'رسالة للمشتركين: ' . $m['title'], '' ); }
	oay_acc_ok( array( 'state' => oay_msg_state() ) );
}
/** a few e-mails every 5 minutes, before the weekly round's own (which waits for the next tick) */
add_action( 'oay_mail_tick', function () {
	$q = get_option( 'oay_msg_q', array() ); if ( ! is_array( $q ) || ! $q ) { return; }
	if ( get_transient( 'oay_mail_lock' ) ) { return; } set_transient( 'oay_mail_lock', 1, 240 );
	$m = (array) get_option( 'oay_msg_cur', array() ); $l = (array) get_option( 'oay_msg_last', array() );
	$batch = array_splice( $q, 0, OAY_MAIL_BATCH ); update_option( 'oay_msg_q', $q, false );
	foreach ( $batch as $uid ) { if ( ! empty( $m['title'] ) && oay_msg_mail( (int) $uid, $m ) ) { $l['sent'] = (int) ( $l['sent'] ?? 0 ) + 1; } else { $l['fail'] = (int) ( $l['fail'] ?? 0 ) + 1; } }
	update_option( 'oay_msg_last', $l, false );
	// the lock stays until it expires, so the weekly e-mails do not go out in the same minute
}, 5 );
