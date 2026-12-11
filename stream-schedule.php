<?php
/**
 * Plugin Name:       Stream Schedule
 * Description:       A block that shows a streamer's weekly schedule, with a "live now" badge, a countdown to the next stream, and every time also shown in the viewer's own time zone.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * Author:            LukasCS
 * Author URI:        https://github.com/LukasCS
 * License:           MIT
 * License URI:       https://opensource.org/licenses/MIT
 * Text Domain:       stream-schedule
 *
 * @package Stream_Schedule
 */

namespace Stream_Schedule;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/includes/class-schedule.php';

/**
 * Registers the block from the built block.json.
 */
function register_block() {
	register_block_type( __DIR__ . '/build' );
}
add_action( 'init', __NAMESPACE__ . '\\register_block' );
