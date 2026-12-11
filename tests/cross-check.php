<?php
// Reads cases as JSON on stdin and prints Schedule::status for each.
// Used by tests/cross-check.mjs to compare the PHP and JavaScript rules.
require __DIR__ . '/../includes/class-schedule.php';

use Stream_Schedule\Schedule;

$out = array();
foreach ( json_decode( stream_get_contents( STDIN ), true ) as $case ) {
	$s = Schedule::status( Schedule::clean_slots( $case['slots'] ), intdiv( $case['now'], 1000 ), new DateTimeZone( $case['zone'] ) );
	$out[] = array(
		'live'       => $s['live']['title'] ?? null,
		'liveEnds'   => $s['live_ends'] === null ? null : $s['live_ends'] * 1000,
		'next'       => $s['next']['title'] ?? null,
		'nextStarts' => $s['next_starts'] === null ? null : $s['next_starts'] * 1000,
	);
}
echo json_encode( $out );
