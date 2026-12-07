<?php
/**
 * Plugin Name: Alyassi App – Motion studio from the app
 * Description: «استوديو الفيديو» (the map-video studio of the alyassi-dabdaba-plan plugin) for the management, inside the app.
 *              1) oay_acc_studio: the app loads the studio's own code from the website and runs it in its own screen; every
 *                 call the studio makes (plots, AI, voice) comes here with the app's sign-in and is answered by the plugin's
 *                 own handlers, as the management. 2) oay_acc_studio_link: a one-time link (two minutes) that opens the
 *                 studio on the website in the phone's browser instead. Uses the helpers of alyassi-app-accounts.php.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

add_action( 'wp_ajax_oay_acc_studio_link', 'oay_acc_studio_link' );
add_action( 'wp_ajax_nopriv_oay_acc_studio_link', 'oay_acc_studio_link' );
add_action( 'wp_ajax_oay_studio_enter', 'oay_studio_enter' );
add_action( 'wp_ajax_oay_acc_studio', 'oay_acc_studio' );
add_action( 'wp_ajax_nopriv_oay_acc_studio', 'oay_acc_studio' );

class Oay_Studio_Done extends Exception {}

/** the studio inside the app: what it needs to start, and its calls answered by the plugin's own handlers */
function oay_acc_studio() {
	if ( ! function_exists( 'oay_acc_need_admin' ) ) { wp_send_json( array( 'ok' => false, 'error' => 'غير متاح' ), 500 ); }
	oay_acc_cors();
	$u = oay_acc_need_admin();
	if ( ! function_exists( 'dnp_map_data' ) || ! function_exists( 'dnp_ai_public' ) || ! function_exists( 'dnp_media_public' ) ) {
		oay_acc_err( 'حدّث إضافة المخططات على الموقع (نسخة 2.67.0 أو أحدث)' );
	}
	wp_set_current_user( $u->ID );
	$a = oay_acc_arg( 'a', 40 );
	if ( 'boot' === $a ) {
		$logo = DNP_DIR . '/assets/logo.png';
		oay_acc_ok( array( 'boot' => array(
			'map'   => dnp_map_data(),
			'logo'  => is_readable( $logo ) && filesize( $logo ) < 1500000 ? 'data:image/png;base64,' . base64_encode( (string) file_get_contents( $logo ) ) : dnp_logo_url(), // phpcs:ignore
			'ai'    => dnp_ai_public(),
			'media' => dnp_media_public(),
			'notes' => function_exists( 'dnp_notes_all' ) ? (object) dnp_notes_all() : (object) array(),
			'css'   => array( dnp_asset( 'studio/maplibre-gl.css' ), dnp_asset( 'studio/studio.css' ) ),
			'js'    => array( dnp_asset( 'studio/maplibre-gl.js' ), dnp_asset( 'studio/mp4-muxer.js' ), oay_studio_js_url() ),
			'fonts' => array( dnp_asset( 'fonts/tajawal-400.woff2' ), dnp_asset( 'fonts/tajawal-800.woff2' ) ),
			'ver'   => defined( 'DNP_VERSION' ) ? DNP_VERSION : '',
		) ) );
	}
	$map = array( 'dn_mapplots' => array( 'dnp_ajax_mapplots', '' ), 'dn_ai' => array( 'dnp_ajax_ai', 'dnp_ai' ), 'dn_ai_save' => array( 'dnp_ajax_ai_save', 'dnp_ai' ), 'dn_ai_models' => array( 'dnp_ajax_ai_models', 'dnp_ai' ), 'dn_notes_save' => array( 'dnp_ajax_notes_save', 'dnp_ai' ),
		'dn_media_save' => array( 'dnp_ajax_media_save', 'dnp_media' ), 'dn_tts' => array( 'dnp_ajax_tts', 'dnp_media' ), 'dn_voices' => array( 'dnp_ajax_voices', 'dnp_media' ), 'dn_voice_use' => array( 'dnp_ajax_voice_use', 'dnp_media' ), 'dn_stt' => array( 'dnp_ajax_stt', 'dnp_media' ), 'dn_nearby' => array( 'dnp_ajax_nearby', 'dnp_ai' ), 'dn_pvoice' => array( 'dnp_ajax_pvoice', 'dnp_media' ),
		'dn_st_up' => array( 'dnp_ajax_st_up', 'dnp_ai' ), 'dn_st_save' => array( 'dnp_ajax_st_save', 'dnp_ai' ), 'dn_st_list' => array( 'dnp_ajax_st_list', 'dnp_ai' ), 'dn_st_get' => array( 'dnp_ajax_st_get', 'dnp_ai' ), 'dn_st_del' => array( 'dnp_ajax_st_del', 'dnp_ai' ),
		'dn_ig_save' => array( 'dnp_ajax_ig_save', 'dnp_ai' ), 'dn_ig_post' => array( 'dnp_ajax_ig_post', 'dnp_ai' ), 'dn_ig_jobs' => array( 'dnp_ajax_ig_jobs', 'dnp_ai' ), 'dn_rv_create' => array( 'dnp_ajax_rv_create', 'dnp_ai' ), 'dn_rv_list' => array( 'dnp_ajax_rv_list', 'dnp_ai' ) );
	if ( ! isset( $map[ $a ] ) || ! function_exists( $map[ $a ][0] ) ) { oay_acc_err( 'غير مسموح', 403 ); }
	$in = oay_acc_in(); $d = isset( $in['d'] ) && is_array( $in['d'] ) ? $in['d'] : array();
	$req = array();
	foreach ( $d as $k => $v ) { if ( is_scalar( $v ) && preg_match( '/^[a-z_]{1,20}$/', (string) $k ) ) { $req[ $k ] = wp_slash( (string) $v ); } }
	if ( $map[ $a ][1] ) { $req['nonce'] = wp_create_nonce( $map[ $a ][1] ); }
	$_POST = $req; $_GET = $req; $_REQUEST = $req; // phpcs:ignore WordPress.Security.NonceVerification
	// the handler answers with wp_send_json(): keep its answer and hand it back inside ours
	$stop = function () { throw new Oay_Studio_Done(); };
	$hand = function () use ( $stop ) { return $stop; };
	add_filter( 'wp_die_ajax_handler', $hand, 99 );
	ob_start();
	try { call_user_func( $map[ $a ][0] ); } catch ( Oay_Studio_Done $e ) { /* answered */ }
	$out = (string) ob_get_clean();
	remove_filter( 'wp_die_ajax_handler', $hand, 99 );
	status_header( 200 );
	$j = json_decode( $out, true );
	if ( ! is_array( $j ) ) { oay_acc_err( 'رد غير متوقع من الإضافة' ); }
	oay_acc_ok( array( 'j' => $j ) );
}
add_action( 'wp_ajax_nopriv_oay_studio_enter', 'oay_studio_enter' );

/** the app (management only) → a one-time sign-in link to the studio */
function oay_acc_studio_link() {
	if ( ! function_exists( 'oay_acc_need_admin' ) ) { wp_send_json( array( 'ok' => false, 'error' => 'غير متاح' ), 500 ); }
	oay_acc_cors();
	$u = oay_acc_need_admin();
	if ( ! function_exists( 'dnp_studio_page' ) ) { oay_acc_err( 'حدّث إضافة المخططات على الموقع (نسخة 2.66.0 أو أحدث)' ); }
	$k = bin2hex( random_bytes( 24 ) );
	set_transient( 'oay_st_' . hash( 'sha256', $k ), (int) $u->ID, 2 * MINUTE_IN_SECONDS );
	oay_acc_ok( array( 'url' => admin_url( 'admin-ajax.php?action=oay_studio_enter&k=' . $k ) ) );
}

/** the link itself: used once, then the website session opens the studio */
function oay_studio_enter() {
	nocache_headers();
	$k   = isset( $_GET['k'] ) ? preg_replace( '/[^a-f0-9]/', '', (string) wp_unslash( $_GET['k'] ) ) : '';
	$key = 'oay_st_' . hash( 'sha256', $k );
	$uid = 48 === strlen( $k ) ? (int) get_transient( $key ) : 0;
	delete_transient( $key );
	$u = $uid ? get_userdata( $uid ) : null;
	if ( ! $u || ! user_can( $u, 'manage_options' ) || get_user_meta( $uid, 'oay_banned', true ) ) {
		wp_die( 'انتهت صلاحية الرابط — افتح الاستوديو من التطبيق مرة أخرى.', 'استوديو الحركة', array( 'response' => 403 ) );
	}
	if ( get_current_user_id() !== $uid ) {
		wp_set_current_user( $uid );
		wp_set_auth_cookie( $uid, true, is_ssl() );
	}
	wp_safe_redirect( home_url( '/projects-map/?studio=1&app=1' ) );
	exit;
}

/* ---- the studio's own code, with the app's fixes on top (the plugin's file stays as it is) ----
   On phones the timeline's «scroll» event comes a frame after the studio moved the timeline itself while playing, so the
   studio took it for the finger and stopped the video at once (▶ turned to ⏸ for a moment, then back). While playing,
   only a real touch on the timeline stops it now. */
add_action( 'wp_ajax_oay_studio_js', 'oay_studio_js' );
add_action( 'wp_ajax_nopriv_oay_studio_js', 'oay_studio_js' );
const OAY_STUDIO_FIX = array(
	"tl.addEventListener('scroll', function () { if (ezProg) return; if (playing) play();" => "tl.addEventListener('scroll', function () { if (ezProg || (playing && !ezTouch)) return; if (playing) play();",
);
function oay_studio_js_file() { return defined( 'DNP_DIR' ) ? DNP_DIR . '/assets/studio/studio.js' : ''; }
function oay_studio_js_url() {
	$f = oay_studio_js_file();
	if ( ! $f || ! is_readable( $f ) ) { return dnp_asset( 'studio/studio.js' ); }
	$code = (string) file_get_contents( $f ); // phpcs:ignore
	foreach ( OAY_STUDIO_FIX as $from => $to ) { if ( false === strpos( $code, $from ) ) { return dnp_asset( 'studio/studio.js' ); } }   // the plugin changed: its own file
	return admin_url( 'admin-ajax.php?action=oay_studio_js&v=' . filemtime( $f ) . '-' . substr( md5( wp_json_encode( OAY_STUDIO_FIX ) ), 0, 6 ) );
}
function oay_studio_js() {
	$f = oay_studio_js_file();
	if ( ! $f || ! is_readable( $f ) ) { status_header( 404 ); exit; }
	$code = str_replace( array_keys( OAY_STUDIO_FIX ), array_values( OAY_STUDIO_FIX ), (string) file_get_contents( $f ) ); // phpcs:ignore
	header( 'Content-Type: application/javascript; charset=utf-8' );
	header( 'Cache-Control: public, max-age=86400' );
	echo $code; // phpcs:ignore WordPress.Security.EscapeOutput
	exit;
}
