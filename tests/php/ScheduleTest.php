<?php

use PHPUnit\Framework\TestCase;
use Stream_Schedule\Schedule;

class ScheduleTest extends TestCase {

	private \DateTimeZone $scl;

	protected function setUp(): void {
		$this->scl = new \DateTimeZone( 'America/Santiago' );
	}

	private static function at( string $iso ): int {
		return ( new \DateTimeImmutable( $iso ) )->getTimestamp();
	}

	public function test_parse_time(): void {
		$this->assertSame( 0, Schedule::parse_time( '00:00' ) );
		$this->assertSame( 1439, Schedule::parse_time( '23:59' ) );
		$this->assertNull( Schedule::parse_time( '24:00' ) );
		$this->assertNull( Schedule::parse_time( '9:00' ) );
		$this->assertNull( Schedule::parse_time( array() ) );
	}

	public function test_duration_wraps_past_midnight(): void {
		$this->assertSame( 150, Schedule::duration( array( 'start' => '20:00', 'end' => '22:30' ) ) );
		$this->assertSame( 180, Schedule::duration( array( 'start' => '22:00', 'end' => '01:00' ) ) );
		$this->assertSame( 1440, Schedule::duration( array( 'start' => '10:00', 'end' => '10:00' ) ) );
	}

	public function test_clean_slots_drops_bad_rows_sorts_and_trims(): void {
		$clean = Schedule::clean_slots(
			array(
				array( 'day' => 3, 'start' => '20:00', 'end' => '22:00', 'title' => '  Wed  ' ),
				array( 'day' => 1, 'start' => '21:00', 'end' => '23:00', 'title' => str_repeat( 'x', 200 ) ),
				array( 'day' => 1, 'start' => '09:00', 'end' => '10:00' ),
				array( 'day' => 8, 'start' => '20:00', 'end' => '22:00' ),
				array( 'day' => 2, 'start' => '25:00', 'end' => '22:00' ),
				'not a slot',
			)
		);
		$this->assertCount( 3, $clean );
		$this->assertSame( array( '09:00', '21:00', '20:00' ), array_column( $clean, 'start' ) );
		$this->assertSame( 'Wed', $clean[2]['title'] );
		$this->assertSame( 80, mb_strlen( $clean[1]['title'] ) );
		$this->assertSame( '', $clean[0]['category'] );
		$this->assertSame( array(), Schedule::clean_slots( 'nope' ) );
	}

	public function test_occurrence_in_current_week(): void {
		$now = self::at( '2026-12-11T15:00:00Z' ); // Friday noon in Santiago.
		list( $start, $end ) = Schedule::occurrence( array( 'day' => 1, 'start' => '21:00', 'end' => '23:00' ), $now, $this->scl );
		$this->assertSame( self::at( '2026-12-08T00:00:00Z' ), $start );
		$this->assertSame( 7200, $end - $start );
	}

	public function test_live_across_midnight_and_next(): void {
		$slots = Schedule::clean_slots(
			array(
				array( 'day' => 7, 'start' => '23:00', 'end' => '02:00', 'title' => 'Sunday late' ),
				array( 'day' => 3, 'start' => '20:00', 'end' => '22:00', 'title' => 'Wednesday' ),
			)
		);
		$s = Schedule::status( $slots, self::at( '2026-12-14T04:00:00Z' ), $this->scl );
		$this->assertSame( 'Sunday late', $s['live']['title'] );
		$this->assertSame( self::at( '2026-12-14T05:00:00Z' ), $s['live_ends'] );
		$this->assertSame( 'Wednesday', $s['next']['title'] );
	}

	public function test_next_wraps_to_next_week(): void {
		$slots = Schedule::clean_slots( array( array( 'day' => 1, 'start' => '21:00', 'end' => '23:00' ) ) );
		$s = Schedule::status( $slots, self::at( '2026-12-15T15:00:00Z' ), $this->scl );
		$this->assertNull( $s['live'] );
		$this->assertSame( self::at( '2026-12-22T00:00:00Z' ), $s['next_starts'] );
	}

	public function test_empty_schedule(): void {
		$this->assertSame(
			array( 'live' => null, 'live_ends' => null, 'next' => null, 'next_starts' => null ),
			Schedule::status( array(), time(), $this->scl )
		);
	}

	public function test_countdown(): void {
		$this->assertSame( '45 min', Schedule::countdown( 45 * 60 ) );
		$this->assertSame( '2 h 15 min', Schedule::countdown( 135 * 60 ) );
		$this->assertSame( '2 h', Schedule::countdown( 120 * 60 ) );
		$this->assertSame( '3 days 4 h', Schedule::countdown( ( 3 * 1440 + 240 ) * 60 ) );
		$this->assertSame( '1 day', Schedule::countdown( 1440 * 60 ) );
	}

	public function test_zone_accepts_only_known_names(): void {
		$this->assertSame( 'Asia/Manila', Schedule::zone( 'Asia/Manila' )->getName() );
		$this->assertNull( Schedule::zone( 'Mars/Olympus' ) );
		$this->assertNull( Schedule::zone( '' ) );
		$this->assertNull( Schedule::zone( null ) );
	}
}
