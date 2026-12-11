/* eslint-disable vitest/no-import-node-test -- these tests use Node's built-in test runner */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	parseTime,
	durationMinutes,
	zonedToEpoch,
	occurrence,
	status,
	formatCountdown,
} from '../../src/schedule-time.mjs';

const SCL = 'America/Santiago';
const at = ( iso ) => Date.parse( iso );

test( 'parseTime accepts HH:MM only', () => {
	assert.equal( parseTime( '00:00' ), 0 );
	assert.equal( parseTime( '23:59' ), 1439 );
	assert.equal( parseTime( '24:00' ), null );
	assert.equal( parseTime( '9:00' ), null );
	assert.equal( parseTime( '' ), null );
} );

test( 'durationMinutes wraps past midnight', () => {
	assert.equal( durationMinutes( { start: '20:00', end: '22:30' } ), 150 );
	assert.equal( durationMinutes( { start: '22:00', end: '01:00' } ), 180 );
	assert.equal( durationMinutes( { start: '10:00', end: '10:00' } ), 1440 );
} );

test( 'zonedToEpoch handles daylight saving like PHP', () => {
	// 2026-09-06 00:30 does not exist in Santiago (clocks jump 00:00 to 01:00).
	assert.equal(
		new Date( zonedToEpoch( 2026, 9, 6, 30, SCL ) ).toISOString(),
		'2026-09-06T04:30:00.000Z'
	);
	// 2026-04-04 23:30 happens twice; the earlier one is used.
	assert.equal(
		new Date( zonedToEpoch( 2026, 4, 4, 23 * 60 + 30, SCL ) ).toISOString(),
		'2026-04-05T02:30:00.000Z'
	);
	assert.equal(
		new Date( zonedToEpoch( 2026, 12, 11, 21 * 60, SCL ) ).toISOString(),
		'2026-12-12T00:00:00.000Z'
	);
} );

test( 'occurrence finds the slot in the current Monday-to-Sunday week', () => {
	// Friday 2026-12-11 12:00 in Santiago (UTC-3).
	const now = at( '2026-12-11T15:00:00Z' );
	const o = occurrence( { day: 1, start: '21:00', end: '23:00' }, now, SCL );
	assert.equal(
		new Date( o.start ).toISOString(),
		'2026-12-08T00:00:00.000Z'
	); // Mon 7 Dec 21:00 local
	assert.equal( o.end - o.start, 2 * 3600 * 1000 );
} );

test( 'status: live now, including a stream that crosses midnight into Monday', () => {
	const slots = [
		{ day: 7, start: '23:00', end: '02:00', title: 'Sunday late' },
		{ day: 3, start: '20:00', end: '22:00', title: 'Wednesday' },
	];
	// Monday 2026-12-14 01:00 local = 04:00Z, inside Sunday 23:00 to 02:00 (last week's Sunday).
	const s = status( slots, at( '2026-12-14T04:00:00Z' ), SCL );
	assert.equal( s.live.title, 'Sunday late' );
	assert.equal(
		new Date( s.liveEnds ).toISOString(),
		'2026-12-14T05:00:00.000Z'
	);
	assert.equal( s.next.title, 'Wednesday' );
} );

test( 'status: next stream wraps to next week', () => {
	const slots = [ { day: 1, start: '21:00', end: '23:00', title: 'Monday' } ];
	// Tuesday: next is the following Monday.
	const s = status( slots, at( '2026-12-15T15:00:00Z' ), SCL );
	assert.equal( s.live, null );
	assert.equal(
		new Date( s.nextStarts ).toISOString(),
		'2026-12-22T00:00:00.000Z'
	);
} );

test( 'status: no slots and bad slots', () => {
	assert.deepEqual( status( [], Date.now(), SCL ), {
		live: null,
		liveEnds: null,
		next: null,
		nextStarts: null,
	} );
	assert.equal(
		status( [ { day: 1, start: 'x', end: '22:00' } ], Date.now(), SCL )
			.next,
		null
	);
} );

test( 'formatCountdown', () => {
	assert.equal( formatCountdown( 45 * 60e3 ), '45 min' );
	assert.equal( formatCountdown( 135 * 60e3 ), '2 h 15 min' );
	assert.equal( formatCountdown( 120 * 60e3 ), '2 h' );
	assert.equal(
		formatCountdown( ( 3 * 1440 + 4 * 60 ) * 60e3 ),
		'3 days 4 h'
	);
	assert.equal( formatCountdown( 1440 * 60e3 ), '1 day' );
} );
