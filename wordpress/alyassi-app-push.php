<?php
/**
 * Plugin Name: Alyassi App – Instant notifications
 * Description: Sends a push notification to the mobile app the moment a plot's price or status changes on an interactive plan, manages limited-time offers, and serves the live changes / offers list to the app.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const OAY_APP_ID  = '9ea9b0f0-c240-495a-8c63-3a2d4a1a11be';
const OAY_APP_URL = 'https://hamadasf.github.io/alyassi-app/';

/* Let the web/iPhone app read live availability & the changes list. */
function oay_cors() {
	$o = isset( $_SERVER['HTTP_ORIGIN'] ) ? $_SERVER['HTTP_ORIGIN'] : '';
	if ( 'https://hamadasf.github.io' === $o ) {
		header( 'Access-Control-Allow-Origin: ' . $o );
		header( 'Vary: Origin' );
	}
}
add_action( 'admin_init', function () {
	if ( wp_doing_ajax() && isset( $_REQUEST['action'] ) && in_array( $_REQUEST['action'], array( 'dn_state', 'oay_changes' ), true ) ) { oay_cors(); }
}, 1 );

/** a land whose price went up */
function oay_is_up( $c ) { return is_array( $c ) && 'price' === ( $c['kind'] ?? '' ) && (int) ( $c['from'] ?? 0 ) > 0 && (int) ( $c['to'] ?? 0 ) > (int) $c['from']; }
/** the raised prices, for the company's own team */
function oay_acc_changes_up() {
	oay_acc_need_office();
	oay_acc_ok( array( 'items' => array_map( function ( $c ) { unset( $c['by'] ); return $c; }, array_values( array_filter( (array) get_option( 'oay_changes', array() ), 'oay_is_up' ) ) ) ) );
}
add_action( 'wp_ajax_oay_acc_changes_up', 'oay_acc_changes_up' ); add_action( 'wp_ajax_nopriv_oay_acc_changes_up', 'oay_acc_changes_up' );
function oay_ajax_changes() {
	nocache_headers();
	$pub = array_values( array_filter( (array) get_option( 'oay_changes', array() ), function ( $c ) { return ! oay_is_up( $c ); } ) );   // a raised price is for the team only (oay_acc_changes_up)
	wp_send_json( array( 'at' => time() * 1000, 'items' => array_map( function ( $c ) { unset( $c['by'] ); return $c; }, $pub ), 'offers' => array_values( oay_offers() ), 'was' => (object) array_map( function ( $x ) { return array( (int) $x['was'], (int) $x['to'] ); }, (array) get_option( 'oay_price_was', array() ) ) ) );
}
add_action( 'wp_ajax_oay_changes', 'oay_ajax_changes' );
add_action( 'wp_ajax_nopriv_oay_changes', 'oay_ajax_changes' );

/* Watch every project's saved state. */
add_action( 'init', function () {
	if ( ! function_exists( 'dnp_projects' ) ) { return; }
	foreach ( dnp_projects() as $slug => $p ) {
		if ( empty( $p['opt'] ) ) { continue; }
		$name = isset( $p['name'] ) ? $p['name'] : $slug;
		add_action( 'update_option_' . $p['opt'], function ( $old, $new ) use ( $slug, $name ) {
			oay_handle_change( $slug, $name, $old, $new );
		}, 10, 2 );
	}
}, 20 );

function oay_plots( $v ) {
	if ( is_string( $v ) ) { $v = json_decode( $v, true ); }
	return ( is_array( $v ) && isset( $v['plots'] ) && is_array( $v['plots'] ) ) ? $v['plots'] : array();
}

/* «سعر مخفّض»: the price a plot had before it was lowered (kept 60 days; gone once the price is back up) — the ad designer
   can show it struck through. Recorded even for imports and «حفظ بدون إشعار». */
function oay_price_was_note( $id, $from, $to ) {
	$w = get_option( 'oay_price_was', array() ); $w = is_array( $w ) ? $w : array(); $now = time();
	foreach ( $w as $k => $x ) { if ( $now - (int) $x['t'] > 60 * DAY_IN_SECONDS ) { unset( $w[ $k ] ); } }
	if ( $to > 0 && $from > $to ) { $w[ $id ] = array( 'was' => max( $from, (int) ( $w[ $id ]['was'] ?? 0 ) ), 'to' => $to, 't' => $now ); }
	elseif ( isset( $w[ $id ] ) && ( ! $to || $to >= $w[ $id ]['was'] ) ) { unset( $w[ $id ] ); }
	elseif ( isset( $w[ $id ] ) ) { $w[ $id ]['to'] = $to; }
	update_option( 'oay_price_was', $w, false );
}
function oay_handle_change( $slug, $name, $old, $new ) {
	$a = oay_plots( $old ); $b = oay_plots( $new );
	if ( ! empty( $GLOBALS['oay_quiet_import'] ) ) {   // a bulk import from Excel: no notification storm (the lowered prices still noted)
		foreach ( $b as $n => $p ) { $ot = (int) ( $a[ $n ]['total'] ?? 0 ); $t = (int) ( $p['total'] ?? 0 ); if ( $ot && $ot !== $t ) { oay_price_was_note( $slug . ':' . $n, $ot, $t ); } }
		return;
	}
	if ( ! $b ) { return; }
	$now = (int) round( microtime( true ) * 1000 ); $ch = array();
	foreach ( $b as $n => $p ) {
		$s = isset( $p['s'] ) ? $p['s'] : ''; if ( '' === $s ) { continue; }
		$t = isset( $p['total'] ) ? (int) $p['total'] : 0;
		$base = array( 't' => $now, 'id' => $slug . ':' . $n, 'n' => (string) $n, 'project' => $slug, 'projectName' => $name, 'by' => (int) ( $GLOBALS['oay_by'] ?? get_current_user_id() ) );
		if ( ! isset( $a[ $n ] ) || empty( $a[ $n ]['s'] ) ) {
			if ( 'av' === $s ) { $ch[] = $base + array( 'kind' => 'new', 'to' => $t ); }
			continue;
		}
		$os = $a[ $n ]['s']; $ot = isset( $a[ $n ]['total'] ) ? (int) $a[ $n ]['total'] : 0;
		if ( $os !== $s ) { $ch[] = $base + array( 'kind' => 'status', 'from' => $os, 'to' => $s ); }
		if ( $ot !== $t && 'sold' !== $s ) { $ch[] = $base + array( 'kind' => 'price', 'from' => $ot, 'to' => $t ); }
		if ( $ot !== $t ) { oay_price_was_note( $slug . ':' . $n, $ot, $t ); }
	}
	if ( ! $ch ) { return; }
	if ( empty( $GLOBALS['oay_no_push'] ) ) {   // «حفظ بدون إشعار»: no push, no «what's new» entry — the rest (comparables…) still runs
		$log = array_slice( array_merge( $ch, (array) get_option( 'oay_changes', array() ) ), 0, 300 );
		update_option( 'oay_changes', $log, false );
		// ordinary members hear of new lands, availability and lowered prices; a raised price goes to the team alone
		$up = array_values( array_filter( $ch, 'oay_is_up' ) ); $rest = array_values( array_filter( $ch, function ( $c ) { return ! oay_is_up( $c ); } ) );
		if ( $rest ) { oay_send( $rest ); }
		if ( $up && function_exists( 'oay_push_to' ) && function_exists( 'oay_admin_ids' ) ) {
			list( $title, $body ) = oay_change_text( $up );
			oay_push_to( function_exists( 'oay_notif_filter' ) ? oay_notif_filter( oay_admin_ids(), 'team' ) : oay_admin_ids(), $title, $body . ' (ارتفاع سعر — للفريق فقط)', array( 'open' => 'updates', 'id' => $up[0]['id'] ), oay_push_img( $up[0] ) );
		}
	}
	do_action( 'oay_plot_changes', $slug, $name, $ch, $new );   // «أرض تناسبني» alerts (alyassi-app-crm.php)
}

/** the plot's picture (its spot on the plan, made by the app's build: og/<project>/<plot>.jpg) as the notification thumbnail */
function oay_push_img( $c ) {
	$id = isset( $c['id'] ) ? (string) $c['id'] : '';
	$slug = ! empty( $c['project'] ) ? $c['project'] : strstr( $id, ':', true );
	$n = isset( $c['n'] ) ? (string) $c['n'] : substr( strrchr( $id, ':' ), 1 );
	if ( ! $slug || '' === $n || 'test' === $id ) { return array(); }
	$img = 'https://hamadasf.github.io/alyassi-app/og/' . rawurlencode( $slug ) . '/' . rawurlencode( $n ) . '.jpg';
	return array( 'big_picture' => $img, 'large_icon' => $img, 'ios_attachments' => array( 'plot' => $img ), 'chrome_web_image' => $img );
}

/** the title and the text of a price / availability notification */
function oay_change_text( $ch ) {
	$st = array( 'av' => 'متاحة', 'res' => 'محجوزة', 'sold' => 'مباعة' );
	if ( 1 === count( $ch ) ) {
		$c = $ch[0];
		$title = 'قطعة ' . $c['n'] . ' · ' . $c['projectName'];
		if ( 'price' === $c['kind'] ) { $body = 'السعر الجديد: ' . ( $c['to'] ? number_format( $c['to'] ) . ' د.إ' : 'عند الاستفسار' ); }
		elseif ( 'new' === $c['kind'] ) { $body = 'أرض جديدة متاحة' . ( $c['to'] ? ' · ' . number_format( $c['to'] ) . ' د.إ' : '' ); }
		else { $body = 'أصبحت ' . ( isset( $st[ $c['to'] ] ) ? $st[ $c['to'] ] : $c['to'] ); }
	} else {
		$k = array_count_values( wp_list_pluck( $ch, 'kind' ) );
		$parts = array();
		if ( ! empty( $k['price'] ) ) { $parts[] = $k['price'] . ' سعر'; }
		if ( ! empty( $k['status'] ) ) { $parts[] = $k['status'] . ' حالة'; }
		if ( ! empty( $k['new'] ) ) { $parts[] = $k['new'] . ' أرض جديدة'; }
		$title = 'تحديث ' . count( $ch ) . ' أراضٍ · ' . $ch[0]['projectName'];
		$body  = implode( ' · ', $parts );
	}
	return array( $title, $body );
}
function oay_send( $ch ) {
	$key = trim( (string) get_option( 'oay_onesignal_key', '' ) );
	if ( '' === $key ) { return; }
	list( $title, $body ) = oay_change_text( $ch );
	wp_remote_post( 'https://api.onesignal.com/notifications?c=push', array(
		'timeout'  => 8,
		'blocking' => false,
		'headers'  => array( 'Content-Type' => 'application/json', 'Authorization' => 'Key ' . $key ),
		'body'     => wp_json_encode( array(
			'app_id' => OAY_APP_ID, 'target_channel' => 'push', 'filters' => oay_tag_filter( 'prices' ),
			'headings' => array( 'en' => $title, 'ar' => $title ), 'contents' => array( 'en' => $body, 'ar' => $body ),
			'web_url' => OAY_APP_URL . '#updates', 'data' => array( 'open' => 'updates', 'id' => $ch[0]['id'] ), 'ttl' => 86400,
		) + oay_push_img( $ch[0] ) ),
	) );
}

/* Settings → App notifications: key field + test button. */
add_action( 'admin_menu', function () {
	add_options_page( 'إشعارات التطبيق', 'إشعارات التطبيق', 'manage_options', 'oay-push', 'oay_settings_page' );
} );
function oay_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) { return; }
	$msg = '';
	if ( isset( $_POST['oay_nonce'] ) && wp_verify_nonce( $_POST['oay_nonce'], 'oay' ) ) {
		if ( isset( $_POST['oay_key'] ) && '' !== trim( $_POST['oay_key'] ) ) { update_option( 'oay_onesignal_key', sanitize_text_field( wp_unslash( $_POST['oay_key'] ) ), false ); $msg = 'تم حفظ المفتاح.'; }
		if ( isset( $_POST['oay_test'] ) ) { oay_send( array( array( 'kind' => 'new', 'n' => 'تجربة', 'projectName' => 'عمر الياسي للعقارات', 'to' => 0, 'id' => 'test' ) ) ); $msg = 'تم إرسال إشعار تجربة.'; }
	}
	$has = '' !== get_option( 'oay_onesignal_key', '' );
	echo '<div class="wrap" dir="rtl"><h1>إشعارات التطبيق</h1>';
	if ( $msg ) { echo '<div class="notice notice-success"><p>' . esc_html( $msg ) . '</p></div>'; }
	echo '<p>عند تغيير سعر أو حالة أي قطعة في المخططات يُرسل إشعار فوراً للأعضاء المسجّلين الذين فعّلوا الإشعارات في التطبيق (ارتفاع السعر للفريق فقط).</p>';
	echo '<form method="post">'; wp_nonce_field( 'oay', 'oay_nonce' );
	echo '<table class="form-table"><tr><th>مفتاح OneSignal (REST API Key)</th><td><input type="password" name="oay_key" class="regular-text" autocomplete="off" placeholder="' . ( $has ? 'محفوظ ✓ — اتركه فارغاً للإبقاء عليه' : 'الصق المفتاح هنا' ) . '"></td></tr></table>';
	submit_button( 'حفظ' );
	if ( $has ) { echo '<p><button class="button" name="oay_test" value="1">إرسال إشعار تجربة</button></p>'; }
	echo '</form></div>';
}

/* ================= Limited-time offers ================= */
function oay_now_ms() { return (int) round( microtime( true ) * 1000 ); }

/** Active offers (expired ones are dropped). */
function oay_offers() {
	$all = (array) get_option( 'oay_offers', array() ); $now = oay_now_ms(); $out = array();
	foreach ( $all as $id => $o ) { if ( is_array( $o ) && ! empty( $o['until'] ) && (int) $o['until'] > $now ) { $out[ $id ] = $o; } }
	if ( count( $out ) !== count( $all ) ) { update_option( 'oay_offers', $out, false ); }
	return $out;
}

/** Live info for one plot from the plan's saved state. */
function oay_plot_info( $slug, $n ) {
	if ( ! function_exists( 'dnp_projects' ) ) { return null; }
	$ps = dnp_projects(); if ( empty( $ps[ $slug ] ) ) { return null; }
	$p = $ps[ $slug ]; $plots = empty( $p['opt'] ) ? array() : oay_plots( get_option( $p['opt'] ) );
	if ( ! isset( $plots[ $n ] ) || empty( $plots[ $n ]['s'] ) ) { return null; }
	$q = $plots[ $n ];
	$total = ! empty( $q['total'] ) ? (int) $q['total'] : ( ( ! empty( $q['ppf'] ) && ! empty( $q['ft'] ) ) ? (int) round( $q['ppf'] * $q['ft'] ) : 0 );
	return array( 'name' => isset( $p['name'] ) ? $p['name'] : $slug, 's' => $q['s'], 'total' => $total );
}

function oay_fmt_until( $ms ) { return wp_date( 'j/n/Y', (int) floor( $ms / 1000 ) ); }

function oay_send_offer( $o ) {
	$key = trim( (string) get_option( 'oay_onesignal_key', '' ) );
	if ( '' === $key ) { return false; }
	$title = '🔥 عرض لفترة محدودة · مشروع ' . $o['projectName'];
	$price = (int) $o['price'] ? (int) $o['price'] : (int) $o['old'];
	$body  = 'أرض مميزة رقم ' . $o['n'] . ( $price ? ' بسعر ' . number_format( $price ) . ' درهم' : '' );
	if ( (int) $o['price'] && (int) $o['old'] > (int) $o['price'] ) { $body .= ' بدلاً من ' . number_format( $o['old'] ); }
	if ( ! empty( $o['note'] ) ) { $body .= ' · ' . $o['note']; }
	$body .= ' · العرض حتى ' . oay_fmt_until( $o['until'] );
	$r = wp_remote_post( 'https://api.onesignal.com/notifications?c=push', array(
		'timeout' => 10,
		'headers' => array( 'Content-Type' => 'application/json', 'Authorization' => 'Key ' . $key ),
		'body'    => wp_json_encode( array(
			'app_id' => OAY_APP_ID, 'target_channel' => 'push', 'filters' => oay_tag_filter( 'offers' ),
			'headings' => array( 'en' => $title, 'ar' => $title ), 'contents' => array( 'en' => $body, 'ar' => $body ),
			'web_url' => OAY_APP_URL . '#land=' . rawurlencode( $o['id'] ), 'data' => array( 'open' => 'land', 'id' => $o['id'] ),
			'ttl' => 86400, 'priority' => 10,
		) + oay_push_img( $o ) ),
	) );
	do_action( 'oay_offer_sent', $o );   // people who saved this land (alyassi-app-growth.php)
	return ! is_wp_error( $r ) && wp_remote_retrieve_response_code( $r ) < 300;
}

add_action( 'admin_menu', function () {
	add_menu_page( 'عروض التطبيق', 'عروض التطبيق', 'manage_options', 'oay-offers', 'oay_offers_page', 'dashicons-megaphone', 26 );
} );

function oay_offers_page() {
	if ( ! current_user_can( 'manage_options' ) ) { return; }
	$msg = ''; $err = '';
	$projects = function_exists( 'dnp_projects' ) ? dnp_projects() : array();
	if ( isset( $_POST['oay_nonce'] ) && wp_verify_nonce( $_POST['oay_nonce'], 'oay_offers' ) ) {
		$offers = oay_offers();
		if ( isset( $_POST['oay_add'] ) ) {
			$slug  = sanitize_key( wp_unslash( isset( $_POST['project'] ) ? $_POST['project'] : '' ) );
			$n     = preg_replace( '/[^0-9A-Za-z\-]/', '', wp_unslash( isset( $_POST['n'] ) ? $_POST['n'] : '' ) );
			$price = (int) preg_replace( '/[^0-9]/', '', wp_unslash( isset( $_POST['price'] ) ? $_POST['price'] : '' ) );
			$date  = sanitize_text_field( wp_unslash( isset( $_POST['until'] ) ? $_POST['until'] : '' ) );
			$note  = mb_substr( sanitize_text_field( wp_unslash( isset( $_POST['note'] ) ? $_POST['note'] : '' ) ), 0, 80 );
			$info  = oay_plot_info( $slug, $n );
			$end   = $date ? date_create( $date . ' 23:59:59', wp_timezone() ) : false;
			if ( ! $info ) { $err = 'لم يتم العثور على القطعة رقم ' . esc_html( $n ) . ' في هذا المشروع.'; }
			elseif ( 'av' !== $info['s'] ) { $err = 'القطعة رقم ' . esc_html( $n ) . ' غير متاحة حالياً (محجوزة أو مباعة).'; }
			elseif ( ! $end || $end->getTimestamp() * 1000 <= oay_now_ms() ) { $err = 'اختر تاريخ انتهاء في المستقبل.'; }
			else {
				$id = $slug . ':' . $n;
				$o = array( 'id' => $id, 'project' => $slug, 'projectName' => $info['name'], 'n' => (string) $n, 'price' => $price,
					'old' => $info['total'], 'until' => $end->getTimestamp() * 1000, 'note' => $note, 't' => oay_now_ms() );
				$offers[ $id ] = $o;
				update_option( 'oay_offers', $offers, false );
				$log = (array) get_option( 'oay_changes', array() );
				array_unshift( $log, array( 't' => $o['t'], 'id' => $id, 'n' => $o['n'], 'project' => $slug, 'projectName' => $o['projectName'],
					'kind' => 'offer', 'from' => $o['old'], 'to' => $price, 'until' => $o['until'], 'note' => $note ) );
				update_option( 'oay_changes', array_slice( $log, 0, 300 ), false );
				$msg = 'تمت إضافة العرض على القطعة ' . $n . '.';
				if ( ! empty( $_POST['notify'] ) ) { $msg .= oay_send_offer( $o ) ? ' تم إرسال الإشعار ✓' : ' (تعذّر إرسال الإشعار — تأكد من مفتاح OneSignal في الإعدادات ← إشعارات التطبيق)'; }
			}
		}
		if ( ! empty( $_POST['del'] ) ) { $id = sanitize_text_field( wp_unslash( $_POST['del'] ) ); unset( $offers[ $id ] ); update_option( 'oay_offers', $offers, false ); $msg = 'تم إيقاف العرض.'; }
		if ( ! empty( $_POST['resend'] ) ) { $id = sanitize_text_field( wp_unslash( $_POST['resend'] ) ); if ( isset( $offers[ $id ] ) ) { $msg = oay_send_offer( $offers[ $id ] ) ? 'تم إرسال الإشعار مرة أخرى ✓' : 'تعذّر إرسال الإشعار.'; } }
	}
	$offers = oay_offers();
	echo '<div class="wrap" dir="rtl"><h1>🔥 عروض لفترة محدودة</h1>';
	if ( $msg ) { echo '<div class="notice notice-success"><p>' . esc_html( $msg ) . '</p></div>'; }
	if ( $err ) { echo '<div class="notice notice-error"><p>' . $err . '</p></div>'; }
	echo '<p>اختر المشروع ورقم القطعة. تظهر الأرض في التطبيق ضمن «عروض لفترة محدودة» مع عدّاد للوقت المتبقي، ويصل إشعار فوري لكل المشتركين. ينتهي العرض تلقائياً في التاريخ المحدد، أو يختفي إذا حُجزت القطعة أو بيعت.</p>';
	echo '<form method="post" style="background:#fff;padding:16px 20px;border:1px solid #dcdcde;border-radius:8px;max-width:720px">'; wp_nonce_field( 'oay_offers', 'oay_nonce' );
	echo '<table class="form-table"><tr><th>المشروع</th><td><select name="project" required>';
	foreach ( $projects as $slug => $p ) { echo '<option value="' . esc_attr( $slug ) . '">' . esc_html( isset( $p['name'] ) ? $p['name'] : $slug ) . '</option>'; }
	echo '</select></td></tr>';
	echo '<tr><th>رقم القطعة</th><td><input name="n" required class="regular-text" inputmode="numeric" style="max-width:160px"></td></tr>';
	echo '<tr><th>سعر العرض (درهم)</th><td><input name="price" class="regular-text" inputmode="numeric" style="max-width:200px" placeholder="مثال: 350000"><p class="description">اتركه فارغاً لعرض السعر الحالي في المخطط.</p></td></tr>';
	echo '<tr><th>ينتهي العرض في</th><td><input type="date" name="until" required value="' . esc_attr( wp_date( 'Y-m-d', time() + 7 * DAY_IN_SECONDS ) ) . '"></td></tr>';
	echo '<tr><th>ملاحظة قصيرة (اختياري)</th><td><input name="note" class="regular-text" maxlength="80" placeholder="مثال: خصم خاص للدفع النقدي"></td></tr>';
	echo '<tr><th>إشعار</th><td><label><input type="checkbox" name="notify" value="1" checked> إرسال إشعار فوري للمشتركين</label></td></tr></table>';
	submit_button( 'إضافة العرض', 'primary', 'oay_add' );
	echo '</form>';
	echo '<h2 style="margin-top:28px">العروض الحالية (' . count( $offers ) . ')</h2>';
	if ( ! $offers ) { echo '<p>لا توجد عروض حالياً.</p>'; }
	else {
		echo '<form method="post">'; wp_nonce_field( 'oay_offers', 'oay_nonce' );
		echo '<table class="widefat striped" style="max-width:980px"><thead><tr><th>المشروع</th><th>القطعة</th><th>سعر العرض</th><th>السعر الأصلي</th><th>ينتهي</th><th>الحالة</th><th></th></tr></thead><tbody>';
		$st = array( 'av' => 'متاحة', 'res' => 'محجوزة', 'sold' => 'مباعة' );
		foreach ( $offers as $id => $o ) {
			$i = oay_plot_info( $o['project'], $o['n'] ); $s = $i ? $i['s'] : '';
			echo '<tr><td>' . esc_html( $o['projectName'] ) . '</td><td><b>' . esc_html( $o['n'] ) . '</b>' . ( $o['note'] ? '<br><small>' . esc_html( $o['note'] ) . '</small>' : '' ) . '</td>';
			echo '<td>' . ( $o['price'] ? number_format( $o['price'] ) : '—' ) . '</td><td>' . ( $i && $i['total'] ? number_format( $i['total'] ) : '—' ) . '</td>';
			echo '<td>' . esc_html( oay_fmt_until( $o['until'] ) ) . '</td><td>' . esc_html( isset( $st[ $s ] ) ? $st[ $s ] : '—' ) . ( 'av' !== $s ? ' <small>(مخفي في التطبيق)</small>' : '' ) . '</td>';
			echo '<td><button class="button" name="resend" value="' . esc_attr( $id ) . '">إعادة الإشعار</button> <button class="button button-link-delete" name="del" value="' . esc_attr( $id ) . '" onclick="return confirm(\'إيقاف هذا العرض؟\')">إيقاف</button></td></tr>';
		}
		echo '</tbody></table></form>';
	}
	echo '</div>';
}

/* ================= Plot PDF for the app's share card =================
 * The iPhone (web) app cannot read files from another site, so the plot PDF is served here with CORS.
 * Only PDF attachments are served. */
function oay_ajax_doc() {
	$id = isset( $_GET['id'] ) ? absint( $_GET['id'] ) : 0;
	$post = $id ? get_post( $id ) : null;
	if ( ! $post || 'attachment' !== $post->post_type || 'application/pdf' !== get_post_mime_type( $post ) ) { status_header( 404 ); exit; }
	$file = get_attached_file( $id );
	if ( ! $file || ! is_readable( $file ) || filesize( $file ) > 30 * MB_IN_BYTES ) { status_header( 404 ); exit; }
	header( 'Access-Control-Allow-Origin: *' );
	header( 'Content-Type: application/pdf' );
	header( 'Content-Length: ' . filesize( $file ) );
	header( 'Cache-Control: public, max-age=3600' );
	readfile( $file );
	exit;
}
add_action( 'wp_ajax_oay_doc', 'oay_ajax_doc' );
add_action( 'wp_ajax_nopriv_oay_doc', 'oay_ajax_doc' );

/* Project plan files with CORS, so the app can draw the plot's location exactly like the website's plan:
 * kind=bg (aerial photo, small), bgraw (aerial photo, full size), vec (the plan's line drawing). Only these files are served. */
function oay_ajax_img() {
	$slug  = isset( $_GET['project'] ) ? sanitize_key( wp_unslash( $_GET['project'] ) ) : '';
	$kinds = array( 'bg' => array( 'bg.jpg', 'image/jpeg' ), 'bgraw' => array( 'bg.bin', 'application/octet-stream' ), 'vec' => array( 'vec.bin', 'application/octet-stream' ) );
	$kind  = isset( $_GET['kind'], $kinds[ $_GET['kind'] ] ) ? $_GET['kind'] : 'bg';
	$dir   = $slug ? WP_PLUGIN_DIR . '/alyassi-dabdaba-plan/assets/p/' . $slug . '/' : '';
	$file  = $dir ? $dir . $kinds[ $kind ][0] : '';
	if ( 'vec' === $kind && $dir && ! is_readable( $file ) ) { $file = $dir . 'vec.z'; }   // most plans keep the drawing gzip-compressed; the app unpacks it
	if ( ! $file || ! is_readable( $file ) ) { status_header( 404 ); exit; }
	header( 'Access-Control-Allow-Origin: *' );
	header( 'Content-Type: ' . $kinds[ $kind ][1] );
	header( 'Content-Length: ' . filesize( $file ) );
	header( 'Cache-Control: public, max-age=86400' );
	readfile( $file );
	exit;
}
add_action( 'wp_ajax_oay_img', 'oay_ajax_img' );
add_action( 'wp_ajax_nopriv_oay_img', 'oay_ajax_img' );

/* Broadcasts go to signed-in members only. A member's phones are one OneSignal user («oay-<id>»); that user carries the tag mem = 1
   (set here, and by the app itself on signing in). A phone nobody is signed in on is another user («dev-…») without the tag. */
function oay_mem_want( $uid ) { if ( ! get_user_meta( $uid, 'oay_os_mem', true ) ) { update_user_meta( $uid, 'oay_os_want', 1 ); delete_user_meta( $uid, 'oay_os_try' ); } }
add_action( 'init', function () {
	if ( ! wp_next_scheduled( 'oay_mem_tick' ) ) { wp_schedule_event( time() + 20, 'oay_5min', 'oay_mem_tick' ); }
	if ( ! get_option( 'oay_mem_seed' ) ) {   // once: every member there is
		update_option( 'oay_mem_seed', time(), false );
		foreach ( array_unique( array_merge( get_users( array( 'meta_key' => 'oay_app_user', 'fields' => 'ID', 'number' => 20000 ) ), function_exists( 'oay_admin_ids' ) ? oay_admin_ids() : array() ) ) as $id ) { oay_mem_want( (int) $id ); }
	}
}, 30 );
add_action( 'oay_mem_tick', function () {
	$key = trim( (string) get_option( 'oay_onesignal_key', '' ) ); if ( '' === $key ) { return; }
	$ids = get_users( array( 'fields' => 'ID', 'number' => 60, 'meta_query' => array( 'relation' => 'AND', array( 'key' => 'oay_os_want', 'compare' => 'EXISTS' ),
		array( 'relation' => 'OR', array( 'key' => 'oay_os_try', 'compare' => 'NOT EXISTS' ), array( 'key' => 'oay_os_try', 'value' => time() - DAY_IN_SECONDS, 'compare' => '<', 'type' => 'NUMERIC' ) ) ) ) );
	$log = array( 't' => time(), 'n' => count( $ids ), 'ok' => 0, 'none' => 0, 'err' => 0 ); $t0 = time();
	foreach ( $ids as $id ) {
		if ( time() - $t0 > 40 ) { break; }
		$r = wp_remote_request( 'https://api.onesignal.com/apps/' . OAY_APP_ID . '/users/by/external_id/oay-' . (int) $id, array( 'method' => 'PATCH', 'timeout' => 8,
			'headers' => array( 'Content-Type' => 'application/json', 'Authorization' => 'Key ' . $key ), 'body' => wp_json_encode( array( 'properties' => array( 'tags' => array( 'mem' => '1' ) ) ) ) ) );
		$c = is_wp_error( $r ) ? 0 : (int) wp_remote_retrieve_response_code( $r );
		if ( $c >= 200 && $c < 300 ) { update_user_meta( $id, 'oay_os_mem', 1 ); delete_user_meta( $id, 'oay_os_want' ); delete_user_meta( $id, 'oay_os_try' ); $log['ok']++; }
		else { update_user_meta( $id, 'oay_os_try', time() ); $log[ 404 === $c ? 'none' : 'err' ]++; $log['last'] = $c; }   // 404: this member has no phone with notifications yet
	}
	if ( $ids ) { update_option( 'oay_mem_log', $log, false ); }
	if ( $log['ok'] && ! get_option( 'oay_mem_any' ) ) { update_option( 'oay_mem_any', 1, false ); }
	if ( ! get_option( 'oay_mem_ready' ) && get_option( 'oay_mem_any' ) && count( $ids ) < 60 && time() - $t0 <= 40 ) { update_option( 'oay_mem_ready', time(), false ); }   // every member asked once: from now on by the tag
} );
/** Broadcast audience: the signed-in members, except those who turned this kind off in the app (tag = 0). */
function oay_tag_filter( $tag ) {
	$f = function ( $k, $v ) { return array( 'field' => 'tag', 'key' => $k, 'relation' => null === $v ? 'not_exists' : '=' ) + ( null === $v ? array() : array( 'value' => $v ) ); };
	if ( get_option( 'oay_mem_ready' ) ) { return array( $f( 'mem', '1' ), $f( $tag, '1' ), array( 'operator' => 'OR' ), $f( 'mem', '1' ), $f( $tag, null ) ); }
	return array( array( 'field' => 'tag', 'key' => $tag, 'relation' => '=', 'value' => '1' ), array( 'operator' => 'OR' ), array( 'field' => 'tag', 'key' => $tag, 'relation' => 'not_exists' ) );
}
