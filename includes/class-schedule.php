<?php
/**
 * Time rules for the schedule. The front-end script (src/schedule-time.mjs)
 * follows the same rules; tests/cross-check.php compares the two.
 *
 * A slot is [ 'day' => 1..7 (ISO, 1 = Monday), 'start' => 'HH:MM',
 * 'end' => 'HH:MM', 'title' => string, 'category' => string ].
 * An end time earlier than or equal to the start means the stream ends the
 * next day.
 *
 * @package Stream_Schedule
 */

namespace Stream_Schedule;

/**
 * Pure functions, no WordPress calls, so they can be tested on their own.
 */
class Schedule {

	const DAYS = array(
		1 => 'Monday',
		2 => 'Tuesday',
		3 => 'Wednesday',
		4 => 'Thursday',
		5 => 'Friday',
		6 => 'Saturday',
		7 => 'Sunday',
	);

	/**
	 * Minutes after midnight for "HH:MM", or null.
	 *
	 * @param mixed $text Time text.
	 */
	public static function parse_time( $text ): ?int {
		if ( ! is_string( $text ) || ! preg_match( '/^([01]\d|2[0-3]):([0-5]\d)$/', $text, $m ) ) {
			return null;
		}
		return (int) $m[1] * 60 + (int) $m[2];
	}

	/**
	 * Length of a slot in minutes (1 to 1440).
	 *
	 * @param array $slot Slot.
	 */
	public static function duration( array $slot ): int {
		$d = ( ( self::parse_time( $slot['end'] ) - self::parse_time( $slot['start'] ) ) % 1440 + 1440 ) % 1440;
		return 0 === $d ? 1440 : $d;
	}

	/**
	 * Keeps only well-formed slots, trims text, sorts by day and start time.
	 * At most 50 slots.
	 *
	 * @param mixed $slots Raw block attribute.
	 * @return array<int, array>
	 */
	public static function clean_slots( $slots ): array {
		$out = array();
		foreach ( is_array( $slots ) ? $slots : array() as $slot ) {
			if ( ! is_array( $slot ) ) {
				continue;
			}
			$day   = isset( $slot['day'] ) ? (int) $slot['day'] : 0;
			$start = $slot['start'] ?? null;
			$end   = $slot['end'] ?? null;
			if ( $day < 1 || $day > 7 || null === self::parse_time( $start ) || null === self::parse_time( $end ) ) {
				continue;
			}
			$out[] = array(
				'day'      => $day,
				'start'    => $start,
				'end'      => $end,
				'title'    => self::clip( $slot['title'] ?? '', 80 ),
				'category' => self::clip( $slot['category'] ?? '', 60 ),
			);
		}
		usort(
			$out,
			fn( $a, $b ) => array( $a['day'], self::parse_time( $a['start'] ) ) <=> array( $b['day'], self::parse_time( $b['start'] ) )
		);
		return array_slice( $out, 0, 50 );
	}

	/**
	 * Start and end of a slot in the week `$week_shift` weeks from the week
	 * containing `$now` (weeks run Monday to Sunday in the zone).
	 *
	 * @param array         $slot       Slot.
	 * @param int           $now        Unix time.
	 * @param \DateTimeZone $tz         Streamer's zone.
	 * @param int           $week_shift -1, 0 or 1.
	 * @return array{0:int,1:int} Unix start and end.
	 */
	public static function occurrence( array $slot, int $now, \DateTimeZone $tz, int $week_shift = 0 ): array {
		$here        = ( new \DateTimeImmutable( '@' . $now ) )->setTimezone( $tz );
		$offset_days = $slot['day'] - (int) $here->format( 'N' ) + 7 * $week_shift;
		$date        = $here->setTime( 0, 0 )->modify( sprintf( '%+d days', $offset_days ) )->format( 'Y-m-d' );
		$start       = ( new \DateTimeImmutable( $date . ' ' . $slot['start'], $tz ) )->getTimestamp();
		return array( $start, $start + self::duration( $slot ) * 60 );
	}

	/**
	 * What is on now and what is next.
	 *
	 * @param array         $slots Clean slots.
	 * @param int           $now   Unix time.
	 * @param \DateTimeZone $tz    Streamer's zone.
	 * @return array{live:?array,live_ends:?int,next:?array,next_starts:?int}
	 */
	public static function status( array $slots, int $now, \DateTimeZone $tz ): array {
		$live        = null;
		$live_start  = null;
		$live_ends   = null;
		$next        = null;
		$next_starts = PHP_INT_MAX;
		foreach ( $slots as $slot ) {
			foreach ( array( -1, 0, 1 ) as $shift ) {
				list( $start, $end ) = self::occurrence( $slot, $now, $tz, $shift );
				if ( $start <= $now && $now < $end && ( null === $live || $start > $live_start ) ) {
					$live       = $slot;
					$live_start = $start;
					$live_ends  = $end;
				}
				if ( $start > $now && $start < $next_starts ) {
					$next        = $slot;
					$next_starts = $start;
				}
			}
		}
		return array(
			'live'        => $live,
			'live_ends'   => $live_ends,
			'next'        => $next,
			'next_starts' => $next ? $next_starts : null,
		);
	}

	/**
	 * "2 h 15 min", "45 min", "3 days 4 h".
	 *
	 * @param int $seconds Seconds.
	 */
	public static function countdown( int $seconds ): string {
		$total = max( 0, (int) round( $seconds / 60 ) );
		$days  = intdiv( $total, 1440 );
		$hours = intdiv( $total % 1440, 60 );
		$mins  = $total % 60;
		if ( $days > 0 ) {
			return $days . ( 1 === $days ? ' day' : ' days' ) . ( $hours ? " {$hours} h" : '' );
		}
		if ( $hours > 0 ) {
			return $hours . ' h' . ( $mins ? " {$mins} min" : '' );
		}
		return $mins . ' min';
	}

	/**
	 * A time zone by name, or null if PHP does not know it.
	 *
	 * @param mixed $name Zone name.
	 */
	public static function zone( $name ): ?\DateTimeZone {
		if ( ! is_string( $name ) || ! in_array( $name, \DateTimeZone::listIdentifiers(), true ) ) {
			return null;
		}
		return new \DateTimeZone( $name );
	}

	/**
	 * Trims text to a length.
	 *
	 * @param mixed $text Text.
	 * @param int   $max  Characters.
	 */
	private static function clip( $text, int $max ): string {
		return mb_substr( trim( is_scalar( $text ) ? (string) $text : '' ), 0, $max );
	}
}
