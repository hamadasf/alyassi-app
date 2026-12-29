<?php
/**
 * Plugin Name: Alyassi App – Account guard
 * Description: Protects the management's accounts: application passwords are refused, administrators' sign-ins and new
 *              administrators are logged and announced, and a security report for the management. Deletes nothing.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

/* 1) no program signs in with an application password. The keys stay listed in the profile (when they were last used, and from where) */
add_action( 'wp_authenticate_application_password_errors', function ( $error ) {
	if ( is_wp_error( $error ) ) { $error->add( 'oay_app_passwords_off', 'Application passwords are turned off on this site.', array( 'status' => 403 ) ); }
}, 1 );
add_action( 'wp_create_application_password', function ( $uid, $item ) {
	oay_guard_note( 'key', (int) $uid, 'مفتاح تطبيق جديد: ' . sanitize_text_field( (string) ( $item['name'] ?? '' ) ), true );
}, 10, 2 );

/* 2) the old remote interface takes no sign-ins, and the dashboard does not edit code files */
add_filter( 'xmlrpc_enabled', '__return_false' );
if ( ! defined( 'DISALLOW_FILE_EDIT' ) ) { define( 'DISALLOW_FILE_EDIT', true ); }

/* 3) what happens to the administrators' accounts is written down, and announced on their phones */
function oay_guard_ip() { return sanitize_text_field( (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) ); }
function oay_guard_note( $kind, $uid, $text, $tell = false ) {
	$log = get_option( 'oay_guard_log', array() ); $log = is_array( $log ) ? $log : array();
	array_unshift( $log, array( 't' => time(), 'k' => $kind, 'u' => (int) $uid, 'x' => mb_substr( (string) $text, 0, 200 ), 'ip' => oay_guard_ip(), 'ua' => mb_substr( sanitize_text_field( (string) ( $_SERVER['HTTP_USER_AGENT'] ?? '' ) ), 0, 160 ) ) );
	update_option( 'oay_guard_log', array_slice( $log, 0, 400 ), false );
	if ( $tell && function_exists( 'oay_push_to' ) ) { oay_push_to( get_users( array( 'capability' => 'manage_options', 'fields' => 'ID' ) ), '🔐 تنبيه أمني', $text . ' — إذا لم تكن أنت، غيّر كلمة المرور فوراً' ); }
}
add_action( 'wp_login', function ( $login, $user = null ) {
	if ( $user instanceof WP_User && user_can( $user, 'manage_options' ) ) { oay_guard_note( 'login', $user->ID, 'دخول إلى لوحة تحكم الموقع بحساب ' . $user->display_name, true ); }
}, 10, 2 );
add_action( 'wp_login_failed', function ( $name ) {
	$u = get_user_by( 'login', (string) $name ); if ( ! $u ) { $u = get_user_by( 'email', (string) $name ); }
	if ( $u && user_can( $u, 'manage_options' ) ) { oay_guard_note( 'fail', $u->ID, 'محاولة دخول فاشلة' ); }
} );
function oay_guard_role( $uid, $role ) { if ( 'administrator' === $role ) { $u = get_userdata( $uid ); oay_guard_note( 'admin', get_current_user_id(), 'مدير جديد للموقع: ' . ( $u ? $u->user_email : $uid ), true ); } }
add_action( 'set_user_role', 'oay_guard_role', 10, 2 );
add_action( 'add_user_role', 'oay_guard_role', 10, 2 );
add_action( 'activated_plugin', function ( $p ) { oay_guard_note( 'plugin', get_current_user_id(), 'تفعيل إضافة: ' . $p, true ); } );
add_action( 'after_password_reset', function ( $u ) { if ( user_can( $u, 'manage_options' ) ) { oay_guard_note( 'pass', $u->ID, 'تغيير كلمة المرور بالبريد', true ); } } );

/* 4) once: who was signed in and which keys existed is kept for the report, then every administrator is signed out everywhere */
add_action( 'init', function () {
	if ( get_option( 'oay_guard_once' ) || ! add_option( 'oay_guard_once', time(), '', false ) ) { return; }
	$snap = array();
	foreach ( get_users( array( 'capability' => 'manage_options' ) ) as $u ) {
		$s = array(); foreach ( WP_Session_Tokens::get_instance( $u->ID )->get_all() as $x ) { $s[] = array( 'login' => (int) ( $x['login'] ?? 0 ), 'ip' => (string) ( $x['ip'] ?? '' ), 'ua' => mb_substr( (string) ( $x['ua'] ?? '' ), 0, 200 ) ); }
		$snap[] = array( 'id' => $u->ID, 'email' => $u->user_email, 'sessions' => $s, 'keys' => oay_guard_keys( $u->ID ), 'phones' => count( array_filter( (array) get_user_meta( $u->ID, 'oay_app_tokens', true ) ) ) );
	}
	if ( ! update_option( 'oay_guard_snap', array( 't' => time(), 'a' => $snap ), false ) ) { return; }   // the evidence first
	foreach ( $snap as $a ) { WP_Session_Tokens::get_instance( $a['id'] )->destroy_all(); delete_user_meta( $a['id'], 'oay_app_tokens' ); }
}, 1 );
function oay_guard_keys( $uid ) {
	$o = array();
	if ( class_exists( 'WP_Application_Passwords' ) ) { foreach ( WP_Application_Passwords::get_user_application_passwords( $uid ) as $k ) { $o[] = array( 'name' => (string) $k['name'], 'created' => (int) $k['created'], 'used' => (int) $k['last_used'], 'ip' => (string) $k['last_ip'] ); } }
	return $o;
}

/* 5) Settings → «تقرير الأمان»: administrators, keys, sign-ins, plugins, and code files changed lately. Only reads */
add_action( 'admin_menu', function () { add_options_page( 'تقرير الأمان', 'تقرير الأمان', 'manage_options', 'oay-guard', 'oay_guard_page' ); } );
function oay_guard_files( $days ) {
	$o = array(); $end = microtime( true ) + 10; $since = time() - $days * DAY_IN_SECONDS; $up = wp_get_upload_dir()['basedir']; $full = true;
	try {
		$skip = new RecursiveCallbackFilterIterator( new RecursiveDirectoryIterator( WP_CONTENT_DIR, FilesystemIterator::SKIP_DOTS ), function ( $f ) { return ! ( $f->isDir() && in_array( $f->getFilename(), array( 'cache', 'litespeed', 'node_modules' ), true ) ); } );
		foreach ( new RecursiveIteratorIterator( $skip, RecursiveIteratorIterator::LEAVES_ONLY, RecursiveIteratorIterator::CATCH_GET_CHILD ) as $f ) {
			if ( microtime( true ) > $end ) { $full = false; break; }
			if ( ! preg_match( '/\.(php\d?|phtml|phar)$/i', $f->getFilename() ) ) { continue; }
			$in = 0 === strpos( $f->getPathname(), $up ); if ( $f->getMTime() < $since && ! $in ) { continue; }
			$o[] = array( $f->getMTime(), str_replace( WP_CONTENT_DIR, '', $f->getPathname() ), $f->getSize(), $in );
		}
	} catch ( \Throwable $e ) { $full = false; }
	usort( $o, function ( $a, $b ) { return $b[3] <=> $a[3] ?: $b[0] <=> $a[0]; } ); return array( array_slice( $o, 0, 200 ), $full );
}
function oay_guard_page() {
	if ( ! current_user_can( 'manage_options' ) ) { return; }
	$d = function ( $t ) { return $t ? wp_date( 'Y-m-d H:i', $t ) : '—'; };
	$tb = function ( $h, $rows ) { echo '<table class="widefat striped" style="margin:8px 0 24px"><thead><tr><th>' . implode( '</th><th>', array_map( 'esc_html', $h ) ) . '</th></tr></thead><tbody>'; foreach ( $rows as $r ) { echo '<tr><td>' . implode( '</td><td>', array_map( 'esc_html', $r ) ) . '</td></tr>'; } echo $rows ? '' : '<tr><td>—</td></tr>'; echo '</tbody></table>'; };
	echo '<div class="wrap" dir="rtl"><h1>تقرير الأمان</h1><p>مفاتيح التطبيقات مرفوضة على هذا الموقع. هذا التقرير للقراءة فقط.</p>';
	$ad = array(); $ks = array(); foreach ( get_users( array( 'capability' => 'manage_options' ) ) as $u ) { $ad[] = array( $u->ID, $u->user_login, $u->user_email, get_date_from_gmt( $u->user_registered, 'Y-m-d H:i' ) ); foreach ( oay_guard_keys( $u->ID ) as $k ) { $ks[] = array( $u->user_email, $k['name'], $d( $k['created'] ), $d( $k['used'] ), $k['ip'] ?: '—' ); } }
	echo '<h2>المديرون</h2>'; $tb( array( 'رقم', 'اسم الدخول', 'البريد', 'تاريخ الإنشاء' ), $ad );
	echo '<h2>مفاتيح التطبيقات</h2>'; $tb( array( 'الحساب', 'الاسم', 'أُنشئ', 'آخر استخدام', 'IP' ), $ks );
	$sn = get_option( 'oay_guard_snap', array() ); $ss = array(); foreach ( (array) ( $sn['a'] ?? array() ) as $a ) { foreach ( $a['sessions'] as $x ) { $ss[] = array( $a['email'], $d( $x['login'] ), $x['ip'], $x['ua'] ); } }
	usort( $ss, function ( $a, $b ) { return strcmp( $b[1], $a[1] ); } ); echo '<h2>من كان داخلاً قبل إخراج الجميع (' . esc_html( $d( $sn['t'] ?? 0 ) ) . ')</h2>'; $tb( array( 'الحساب', 'وقت الدخول', 'IP', 'الجهاز' ), $ss );
	$lg = array(); foreach ( (array) get_option( 'oay_guard_log', array() ) as $e ) { $lg[] = array( $d( $e['t'] ), $e['x'], $e['ip'], $e['ua'] ); } echo '<h2>السجل</h2>'; $tb( array( 'الوقت', 'الحدث', 'IP', 'الجهاز' ), array_slice( $lg, 0, 100 ) );
	if ( ! function_exists( 'get_plugins' ) ) { require_once ABSPATH . 'wp-admin/includes/plugin.php'; }
	$pl = array(); foreach ( get_plugins() as $f => $p ) { $pl[] = array( $p['Name'], $p['Version'], is_plugin_active( $f ) ? 'مفعّلة' : 'متوقفة', $d( (int) @filemtime( WP_PLUGIN_DIR . '/' . $f ) ), $f ); } usort( $pl, function ( $a, $b ) { return strcmp( $b[3], $a[3] ); } );
	echo '<h2>الإضافات (الأحدث تغييراً أولاً)</h2>'; $tb( array( 'الاسم', 'النسخة', 'الحالة', 'آخر تغيير', 'الملف' ), $pl );
	list( $fs, $full ) = oay_guard_files( 7 ); echo '<h2>ملفات برمجية تغيّرت خلال 7 أيام، وأي ملف PHP داخل مجلد الرفع' . ( $full ? '' : ' (الفحص لم يكتمل)' ) . '</h2>'; $tb( array( 'التاريخ', 'الملف', 'الحجم', 'داخل الرفع' ), array_map( function ( $f ) use ( $d ) { return array( $d( $f[0] ), $f[1], size_format( $f[2] ), $f[3] ? 'نعم' : '' ); }, $fs ) );
	echo '</div>';
}
