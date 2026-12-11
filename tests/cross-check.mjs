// Compares the JavaScript rules (src/schedule-time.mjs) with the PHP rules
// (includes/class-schedule.php) on random schedules, zones and instants,
// including instants close to daylight-saving changes.
//   node tests/cross-check.mjs [cases]
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { status } from '../src/schedule-time.mjs';

const n = Number( process.argv[ 2 ] || 3000 );
const zones = [ 'America/Santiago', 'America/New_York', 'Europe/London', 'Asia/Manila', 'Australia/Sydney', 'Asia/Kolkata', 'Pacific/Chatham', 'UTC' ];
// Daylight-saving changes in 2026 for some of the zones above (UTC).
const edges = [ '2026-04-05T03:00:00Z', '2026-09-06T04:00:00Z', '2026-03-08T07:00:00Z', '2026-11-01T06:00:00Z',
	'2026-03-29T01:00:00Z', '2026-10-25T01:00:00Z', '2026-04-04T16:00:00Z', '2026-10-03T16:00:00Z' ].map( Date.parse );

let seed = 76;
const rand = () => ( ( seed = ( seed * 1103515245 + 12345 ) % 2147483648 ) / 2147483648 );
const pick = ( a ) => a[ Math.floor( rand() * a.length ) ];
const hhmm = ( m ) => `${ String( Math.floor( m / 60 ) ).padStart( 2, '0' ) }:${ String( m % 60 ).padStart( 2, '0' ) }`;

const cases = [];
for ( let i = 0; i < n; i++ ) {
	const slots = Array.from( { length: 1 + Math.floor( rand() * 5 ) }, ( _, k ) => {
		const start = Math.floor( rand() * 96 ) * 15;
		return { day: 1 + Math.floor( rand() * 7 ), start: hhmm( start ), end: hhmm( ( start + 15 * ( 1 + Math.floor( rand() * 40 ) ) ) % 1440 ), title: `s${ k }` };
	} );
	const now = rand() < 0.4
		? pick( edges ) + Math.floor( ( rand() - 0.5 ) * 6 * 86400 ) * 1000
		: Date.parse( '2026-01-01T00:00:00Z' ) + Math.floor( rand() * 730 * 86400 ) * 1000;
	cases.push( { slots, now, zone: pick( zones ) } );
}

const php = JSON.parse( execFileSync( 'php', [ fileURLToPath( new URL( './cross-check.php', import.meta.url ) ) ], { input: JSON.stringify( cases ) } ) );
let bad = 0;
cases.forEach( ( c, i ) => {
	const s = status( c.slots, c.now, c.zone );
	const js = { live: s.live?.title ?? null, liveEnds: s.liveEnds, next: s.next?.title ?? null, nextStarts: s.nextStarts };
	if ( JSON.stringify( js ) !== JSON.stringify( php[ i ] ) ) {
		if ( bad++ < 5 ) {
			console.log( 'MISMATCH', JSON.stringify( c ), '\n  js ', JSON.stringify( js ), '\n  php', JSON.stringify( php[ i ] ) );
		}
	}
} );
console.log( `${ n } random cases: ${ n - bad } match, ${ bad } differ` );
process.exit( bad ? 1 : 0 );
