/**
 * Front end: keeps the "live now" / "next" line current and, when the
 * viewer's time zone differs from the streamer's, shows each slot in the
 * viewer's own time.
 */
import { status, occurrence, formatCountdown } from './schedule-time.mjs';

const DAY_NAMES = [
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday',
	'Sunday',
];

function viewerZone() {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone;
	} catch {
		return null;
	}
}

function localLabel( epochMs ) {
	return new Intl.DateTimeFormat( undefined, {
		weekday: 'short',
		hour: '2-digit',
		minute: '2-digit',
	} ).format( new Date( epochMs ) );
}

function localTime( epochMs ) {
	return new Intl.DateTimeFormat( undefined, {
		hour: '2-digit',
		minute: '2-digit',
	} ).format( new Date( epochMs ) );
}

export function refresh( root, nowMs = Date.now() ) {
	const zone = root.dataset.timeZone;
	let slots;
	try {
		slots = JSON.parse( root.dataset.slots || '[]' );
	} catch {
		return;
	}
	const s = status( slots, nowMs, zone );
	const line = root.querySelector( '.ss-status' );
	if ( line ) {
		if ( s.live ) {
			line.textContent = `Live now: ${ s.live.title || 'stream' } (until ${ s.live.end })`;
			line.classList.add( 'is-live' );
		} else if ( s.next ) {
			line.textContent = `Next: ${ DAY_NAMES[ s.next.day - 1 ] } ${ s.next.start }, ${ s.next.title || 'stream' }, in ${ formatCountdown(
				s.nextStarts - nowMs
			) }`;
			line.classList.remove( 'is-live' );
		} else {
			line.textContent = 'No streams scheduled.';
			line.classList.remove( 'is-live' );
		}
	}

	const mine = viewerZone();
	if ( root.dataset.showViewerTime !== '1' || ! mine || mine === zone ) {
		return;
	}
	root.querySelectorAll( '.ss-slot' ).forEach( ( li ) => {
		const slot = {
			day: Number( li.dataset.day ),
			start: li.dataset.start,
			end: li.dataset.end,
		};
		const o = occurrence( slot, nowMs, zone, 0 );
		const out = li.querySelector( '.ss-viewer-time' );
		if ( out ) {
			out.textContent = `Your time: ${ localLabel( o.start ) } to ${ localTime( o.end ) }`;
			out.hidden = false;
		}
	} );
}

function start() {
	const blocks = document.querySelectorAll(
		'.wp-block-stream-schedule-schedule'
	);
	blocks.forEach( ( b ) => refresh( b ) );
	if ( blocks.length ) {
		setInterval( () => blocks.forEach( ( b ) => refresh( b ) ), 30000 );
	}
}

if ( typeof document !== 'undefined' ) {
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', start );
	} else {
		start();
	}
}
