/**
 * Time rules for the schedule, shared by the front-end script and the tests.
 * The PHP class Stream_Schedule\Schedule follows the same rules.
 *
 * A slot is { day: 1..7 (ISO: 1 = Monday), start: "HH:MM", end: "HH:MM" }.
 * An end time earlier than (or equal to) the start means the stream ends the
 * next day, so 22:00 to 01:00 is a three-hour stream.
 */

const MINUTE = 60 * 1000;

/**
 * Minutes after midnight for "HH:MM", or null when the text is not a time.
 * @param {string} text Time text.
 */
export function parseTime( text ) {
	const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec( String( text ) );
	return m ? Number( m[ 1 ] ) * 60 + Number( m[ 2 ] ) : null;
}

/**
 * Length of a slot in minutes (1 to 1440).
 * @param {Object} slot Slot with day, start and end.
 */
export function durationMinutes( slot ) {
	const s = parseTime( slot.start );
	const e = parseTime( slot.end );
	const d = ( ( ( e - s ) % 1440 ) + 1440 ) % 1440;
	return d === 0 ? 1440 : d;
}

/**
 * Wall-clock parts of an instant in a time zone.
 * @param {number} epochMs  Instant in milliseconds.
 * @param {string} timeZone IANA zone name.
 */
export function zonedParts( epochMs, timeZone ) {
	const f = new Intl.DateTimeFormat( 'en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		weekday: 'short',
	} );
	const p = Object.fromEntries(
		f
			.formatToParts( new Date( epochMs ) )
			.map( ( x ) => [ x.type, x.value ] )
	);
	const iso = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[
		p.weekday
	];
	return {
		year: +p.year,
		month: +p.month,
		day: +p.day,
		hour: +p.hour,
		minute: +p.minute,
		second: +p.second,
		isoWeekday: iso,
	};
}

/**
 * Offset of the zone from UTC at an instant, in minutes.
 * @param {number} epochMs  Instant in milliseconds.
 * @param {string} timeZone IANA zone name.
 */
function offsetMinutes( epochMs, timeZone ) {
	const p = zonedParts( epochMs, timeZone );
	const asUtc = Date.UTC(
		p.year,
		p.month - 1,
		p.day,
		p.hour,
		p.minute,
		p.second
	);
	return Math.round(
		( asUtc - Math.floor( epochMs / 1000 ) * 1000 ) / MINUTE
	);
}

/**
 * The instant at which a wall-clock time happens in a zone.
 * If the time happens twice (clocks go back), the earlier instant is used.
 * If it does not happen (clocks jump forward), it is moved forward by the
 * jump. Both match what PHP's DateTime does.
 * @param {number} year     Year.
 * @param {number} month    Month, 1 to 12.
 * @param {number} day      Day of month.
 * @param {number} minutes  Minutes after midnight.
 * @param {string} timeZone IANA zone name.
 */
export function zonedToEpoch( year, month, day, minutes, timeZone ) {
	const naive = Date.UTC( year, month - 1, day, 0, minutes );
	const day1 = 24 * 60 * MINUTE;
	const candidates = [
		...new Set( [
			naive - offsetMinutes( naive - day1, timeZone ) * MINUTE,
			naive - offsetMinutes( naive + day1, timeZone ) * MINUTE,
		] ),
	];
	const want = new Date( naive );
	const valid = candidates.filter( ( c ) => {
		const p = zonedParts( c, timeZone );
		return (
			p.year === want.getUTCFullYear() &&
			p.month === want.getUTCMonth() + 1 &&
			p.day === want.getUTCDate() &&
			p.hour === want.getUTCHours() &&
			p.minute === want.getUTCMinutes()
		);
	} );
	return valid.length ? Math.min( ...valid ) : Math.max( ...candidates );
}

/**
 * Calendar date that is `days` after the given date (no time zone involved).
 * @param {number} y    Year.
 * @param {number} m    Month.
 * @param {number} d    Day.
 * @param {number} days Days to add.
 */
function addDays( y, m, d, days ) {
	const t = new Date( Date.UTC( y, m - 1, d + days ) );
	return [ t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate() ];
}

/**
 * Start and end instants of a slot in the week that is `weekShift` weeks from
 * the week containing `nowMs` (weeks run Monday to Sunday in the zone).
 * @param {Object} slot      Slot with day, start and end.
 * @param {number} nowMs     Now, in milliseconds.
 * @param {string} timeZone  IANA zone name.
 * @param {number} weekShift -1, 0 or 1.
 */
export function occurrence( slot, nowMs, timeZone, weekShift = 0 ) {
	const now = zonedParts( nowMs, timeZone );
	const [ y, m, d ] = addDays(
		now.year,
		now.month,
		now.day,
		slot.day - now.isoWeekday + 7 * weekShift
	);
	const start = zonedToEpoch( y, m, d, parseTime( slot.start ), timeZone );
	return { start, end: start + durationMinutes( slot ) * MINUTE };
}

/**
 * What is happening now: { live: slot | null, liveEnds, next: slot | null, nextStarts }.
 * @param {Object[]} slots    Slots.
 * @param {number}   nowMs    Now, in milliseconds.
 * @param {string}   timeZone IANA zone name.
 */
export function status( slots, nowMs, timeZone ) {
	let live = null;
	let liveStart = null;
	let liveEnds = null;
	let next = null;
	let nextStarts = Infinity;
	for ( const slot of slots ) {
		if (
			parseTime( slot.start ) === null ||
			parseTime( slot.end ) === null
		) {
			continue;
		}
		for ( const shift of [ -1, 0, 1 ] ) {
			const o = occurrence( slot, nowMs, timeZone, shift );
			if (
				o.start <= nowMs &&
				nowMs < o.end &&
				( live === null || o.start > liveStart )
			) {
				live = slot;
				liveStart = o.start;
				liveEnds = o.end;
			}
			if ( o.start > nowMs && o.start < nextStarts ) {
				next = slot;
				nextStarts = o.start;
			}
		}
	}
	return { live, liveEnds, next, nextStarts: next ? nextStarts : null };
}

/**
 * "2 h 15 min", "45 min", "3 days 4 h"
 * @param {number} ms Milliseconds.
 */
export function formatCountdown( ms ) {
	const total = Math.max( 0, Math.round( ms / MINUTE ) );
	const days = Math.floor( total / 1440 );
	const hours = Math.floor( ( total % 1440 ) / 60 );
	const mins = total % 60;
	if ( days > 0 ) {
		return `${ days } ${ days === 1 ? 'day' : 'days' }${ hours ? ` ${ hours } h` : '' }`;
	}
	if ( hours > 0 ) {
		return `${ hours } h${ mins ? ` ${ mins } min` : '' }`;
	}
	return `${ mins } min`;
}
