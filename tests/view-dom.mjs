// Loads a page made by the local WordPress into jsdom, runs the built
// front-end script (build/view.js) on it, and checks what it shows.
// Run with a TZ different from the block's zone so the "Your time" lines appear:
//   TZ=Asia/Manila node tests/view-dom.mjs page.html
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { status, formatCountdown } from '../src/schedule-time.mjs';

const html = readFileSync( process.argv[ 2 ], 'utf8' );
const dom = new JSDOM( html, { runScripts: 'outside-only' } );
const { window } = dom;
window.eval( readFileSync( new URL( '../build/view.js', import.meta.url ), 'utf8' ) );
window.document.dispatchEvent( new window.Event( 'DOMContentLoaded' ) );

const fail = ( m ) => {
	console.error( 'FAIL ' + m );
	process.exit( 1 );
};
const root = window.document.querySelector( '.wp-block-stream-schedule-schedule' );
if ( ! root ) fail( 'block not on page' );

const zone = root.dataset.timeZone;
const slots = JSON.parse( root.dataset.slots );
const s = status( slots, Date.now(), zone );
const line = root.querySelector( '.ss-status' ).textContent.trim();
const expected = s.live
	? `Live now: ${ s.live.title } (until ${ s.live.end })`
	: `Next: `;
if ( ! line.startsWith( expected ) ) fail( `status line "${ line }", expected to start with "${ expected }"` );
if ( ! s.live && ! line.includes( formatCountdown( s.nextStarts - Date.now() ).split( ' ' )[ 0 ] ) ) fail( 'countdown' );

const viewer = root.querySelectorAll( '.ss-viewer-time:not([hidden])' );
const all = root.querySelectorAll( '.ss-slot' );
if ( viewer.length !== all.length ) fail( `viewer times shown for ${ viewer.length } of ${ all.length } slots` );
if ( ! viewer[ 0 ].textContent.startsWith( 'Your time: ' ) ) fail( 'viewer time text: ' + viewer[ 0 ].textContent );

console.log( `front-end script: ok (status "${ line }"; ${ viewer.length } slots also shown in ${ Intl.DateTimeFormat().resolvedOptions().timeZone }, e.g. "${ viewer[ 0 ].textContent }")` );
window.close();
