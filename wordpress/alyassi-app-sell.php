<?php
/**
 * Plugin Name: Alyassi App – «لدي أرض للبيع»
 * Description: A short form anyone may send from the app, signed in or not: name, phone, area, city, kind, use, size,
 *              asking price, details and up to 4 photos. It reaches the office's contact log («سجل التواصل») with a push.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }
add_action( 'wp_ajax_oay_acc_sell_req', 'oay_acc_sell_req' );
add_action( 'wp_ajax_nopriv_oay_acc_sell_req', 'oay_acc_sell_req' );
add_action( 'wp_ajax_oay_acc_offers', 'oay_acc_offers' );
add_action( 'wp_ajax_nopriv_oay_acc_offers', 'oay_acc_offers' );

/** the management and the managers (مدير) — who hear of a visitor's land offer and see the list */
function oay_boss( $u ) { return $u && ( oay_acc_is_admin( $u ) || ( function_exists( 'oay_team_lead' ) && oay_team_lead( $u ) ) ); }
function oay_boss_ids() { return array_values( array_filter( array_map( 'intval', oay_admin_ids() ), function ( $id ) { return oay_boss( get_userdata( $id ) ); } ) ); }
/** «عروض الأراضي من الزوار»: the list (newest first), marked handled, and the time the member last looked */
function oay_acc_offers() {
	$me = oay_acc_need_user(); if ( ! oay_boss( $me ) ) { oay_acc_err( 'غير مسموح', 403 ); }
	$log = get_option( 'oay_contacts', array() ); if ( ! is_array( $log ) ) { $log = array(); }
	$done = oay_acc_arg( 'done', 30 );
	if ( '' !== $done ) { foreach ( $log as &$x ) { if ( 'sell' === ( $x['kind'] ?? '' ) && (string) $x['t'] === $done ) { $x['done'] = true; $x['doneBy'] = $me->display_name; if ( function_exists( 'oay_lead_answered' ) ) { oay_lead_answered( $x ); } } } unset( $x ); update_option( 'oay_contacts', $log, false ); }
	// «تم التواصل» takes an offer off the list; it is kept apart («done») for whoever wants to look back
	$all = array_values( array_filter( $log, function ( $x ) { return 'sell' === ( $x['kind'] ?? '' ); } ) );
	$items = array_slice( array_values( array_filter( $all, function ( $x ) { return empty( $x['done'] ); } ) ), 0, 100 );
	$old = array_slice( array_values( array_filter( $all, function ( $x ) { return ! empty( $x['done'] ); } ) ), 0, 50 );
	// each member reads them on his own: one opened, or all at once
	$rd = get_user_meta( $me->ID, 'oay_offers_read', true ); $rd = is_array( $rd ) ? $rd : array();
	$one = preg_replace( '/\D/', '', oay_acc_arg( 'read', 20 ) );
	if ( '' !== $one ) { $rd[] = $one; }
	if ( '1' === oay_acc_arg( 'readall', 2 ) ) { foreach ( $items as $x ) { $rd[] = (string) $x['t']; } }
	if ( '' !== $one || '1' === oay_acc_arg( 'readall', 2 ) ) { $rd = array_slice( array_values( array_unique( $rd ) ), -300 ); update_user_meta( $me->ID, 'oay_offers_read', $rd ); }
	$set = array_flip( $rd );
	foreach ( $items as &$x ) { $x['read'] = isset( $set[ (string) $x['t'] ] ); } unset( $x );
	foreach ( $old as &$x ) { $x['read'] = true; } unset( $x );
	oay_acc_ok( array( 'items' => $items, 'done' => $old ) );
}

function oay_sell_photo( $b64 ) {   // one resized photo from the phone → a file in uploads (not a media library item)
	if ( ! preg_match( '/^data:image\/(jpeg|png|webp);base64,/', (string) $b64, $m ) ) { return ''; }
	$bin = base64_decode( substr( $b64, strpos( $b64, ',' ) + 1 ), true );
	if ( ! $bin || strlen( $bin ) > 3 * MB_IN_BYTES || ! @getimagesizefromstring( $bin ) ) { return ''; }
	$up = wp_upload_bits( 'sell-' . wp_generate_password( 12, false, false ) . '.' . ( 'jpeg' === $m[1] ? 'jpg' : $m[1] ), null, $bin );
	return empty( $up['error'] ) ? $up['url'] : '';
}
function oay_acc_sell_req() {
	oay_acc_limit( 'sellreq', 6 );
	$t = function ( $k, $n ) { return mb_substr( sanitize_text_field( oay_acc_arg( $k, $n * 2 ) ), 0, $n ); };
	$name = $t( 'name', 60 ); $phone = preg_replace( '/[^\d+]/', '', oay_acc_arg( 'phone', 20 ) ); $region = $t( 'region', 60 );
	$price = (int) preg_replace( '/\D/', '', oay_acc_arg( 'price', 20 ) );
	if ( '' === $name ) { oay_acc_err( 'اكتب الاسم' ); }
	if ( strlen( preg_replace( '/\D/', '', $phone ) ) < 9 ) { oay_acc_err( 'اكتب رقم هاتف صحيح' ); }
	$in = oay_acc_in(); $photos = array();
	foreach ( array_slice( (array) ( $in['photos'] ?? array() ), 0, 4 ) as $p ) { $u = oay_sell_photo( $p ); if ( $u ) { $photos[] = $u; } }
	$u = oay_acc_user_from_token( oay_acc_arg( 'token', 120 ) );
	$e = array( 'kind' => 'sell', 'id' => '', 'name' => trim( implode( ' · ', array_filter( array( $t( 'ptype', 30 ), $t( 'use', 30 ), $region, $t( 'city', 30 ) ) ) ) ), 'ref' => '',
		'uid' => $u ? $u->ID : 0, 'who' => $name, 'phone' => $phone, 'region' => $region, 'city' => $t( 'city', 30 ), 'ptype' => $t( 'ptype', 30 ), 'use' => $t( 'use', 30 ),
		'ft' => (int) preg_replace( '/\D/', '', oay_acc_arg( 'ft', 20 ) ), 'price' => $price, 'msg' => mb_substr( sanitize_textarea_field( oay_acc_arg( 'msg', 1000 ) ), 0, 1000 ), 'photos' => $photos, 'done' => false );
	oay_contact_log( $e );
	if ( $u && ! get_user_meta( $u->ID, 'oay_phone', true ) ) { update_user_meta( $u->ID, 'oay_phone', $phone ); }
	if ( function_exists( 'oay_push_to' ) ) { oay_push_to( oay_boss_ids(), '🏷️ أرض معروضة من زائر · ' . $name, $phone . ' · ' . trim( $e['name'] . ( $price ? ' · ' . number_format( $price ) . ' د.إ' : '' ) ) . ' — اضغط للاتصال أو واتساب', array( 'open' => 'voffers' ) ); }
	oay_acc_ok();
}
