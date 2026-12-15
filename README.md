# Stream Schedule

**See it: https://lukascs.github.io/stream-schedule/** (a whole WordPress runs in your browser tab with WordPress
Playground, installs this plugin from the page's zip and shows a page with the block: no server. `tools/check_pages.py` opens it
as viewers in Manila and New York and in the block editor.)

| The block on the page, live | The block editor, in the same tab |
|---|---|
| ![page](docs/playground-page.png) | ![editor](docs/playground-editor.png) |

A WordPress block plugin that shows a streamer's weekly schedule:

- a "Live now" line while a stream is on, or the next stream and a countdown
- every time in the streamer's time zone, and also in the viewer's own zone
- streams that run past midnight (22:00 to 02:00) and daylight-saving changes
- any channel link (Twitch, YouTube, Kick)

It is a dynamic block, so `render.php` draws the schedule on the server and
the page works without JavaScript. A 3 KB front-end script keeps the "live
now" line current and adds the viewer's local times. The plugin uses no
external services.

Built with the block API version 3, `@wordpress/scripts`, PHP 8.1 or newer.
Tested on WordPress 7.2.

## How the times work

The rules are written twice: in PHP (`includes/class-schedule.php`) for the
server, and in JavaScript (`src/schedule-time.mjs`) for the browser.
`tests/cross-check.mjs` runs both on 3,000 random schedules, zones and
instants, 40% of them within 3 days of a daylight-saving change. The two give
the same answer in all 3,000.

- A week runs Monday to Sunday in the streamer's zone.
- An end time earlier than or equal to the start means the stream ends the
  next day.
- A wall-clock time that happens twice (clocks go back) uses the earlier
  instant. A time that does not exist (clocks jump forward) moves forward
  by the jump. Both match PHP's `DateTime`.

## Use it

Download the plugin zip and install it from Plugins > Add New > Upload, or
build it:

```bash
composer install
npm ci
npm run build
npm run plugin-zip      # makes stream-schedule.zip for upload
```

Then add the "Stream Schedule" block in the editor. The block's sidebar has
the channel name, link and time zone. The block itself has a row per stream
and an Edit / Preview switch in its toolbar.

## Local WordPress for testing

```bash
scripts/local-wp.sh serve
```

This makes a throwaway WordPress 7.2 in `.local-wp/` with the plugin active,
at http://127.0.0.1:8200 (user `admin`, password `admin-pass-123`).
WordPress, WP-CLI and an SQLite database driver come from Composer, so no
MySQL server is needed.

## Checks

```bash
scripts/check.sh
```

Last run: `CHECK PASSED`.

| Check | Result |
| --- | --- |
| WordPress coding standards (PHP_CodeSniffer, WordPress ruleset) | no errors or warnings |
| `wp-scripts lint-js` and `lint-style` | no errors |
| PHP unit tests (PHPUnit) | 9 tests, 31 assertions, all pass |
| JavaScript unit tests (`node --test`) | 8 tests, all pass |
| PHP and JavaScript cross-check | 3,000 random cases, 3,000 match |
| Inside a real WordPress 7.2 (`scripts/integration.sh`) | 18 checks pass, listed below |
| `npm run plugin-zip` | zip made |

The WordPress test publishes pages that use the block, requests them over
HTTP and checks that:

- the page shows the "Live now" line for a stream that is on now
- the channel link appears
- a slot title holding a `<script>` tag is escaped
- slots with a bad day or time are left out
- the script and stylesheet are loaded
- an empty schedule says "No streams scheduled."

It also checks that the editor script is registered and that the editor's
preview endpoint renders the block. Last, it runs the built front-end script
on the real page in jsdom, with the viewer in Asia/Manila, and checks the
status line and the "Your time" lines.

`python scripts/see_it_run.py` (Docker, Playwright, Chrome) runs `scripts/check.sh` in `scripts/Dockerfile.check`
(PHP 8.3, Composer, Node 24), then uses the block in the real editor in Chrome: sign in to the local WordPress,
make a page, find "Stream Schedule" in the block inserter, type the channel name, link and two streams (one on now
in Santiago, one tomorrow), switch the block toolbar to Preview (it says "Live now"), and publish. A visitor whose
browser is in Asia/Manila then sees "Live now" and each stream in Manila time. 10 of 10 on 2026-12-11.
`--bench` adds `scripts/bench.sh`.

![The block in the editor with two streams and the Preview](docs/editor.png)

Running it here with Node 24 found that `scripts/check.sh` failed at the JavaScript tests although all 8 passed:
it looked for Node 22's `# pass 8` line, and Node 23 and newer print `ℹ pass 8`. The check now accepts both.

## Measured speed

`scripts/bench.sh` on the local WordPress 7.2 (SQLite, PHP 8.3 built-in
server) on a 4-vCPU Xeon 2.10 GHz machine with 16 GB RAM:

| What | p50 | p99 |
| --- | --- | --- |
| `render_block()`, 5 slots (2,000 renders) | 0.245 ms | 0.323 ms |
| `render_block()`, 20 slots | 0.496 ms | 0.607 ms |
| `render_block()`, 50 slots | 0.952 ms | 1.132 ms |
| Full page with the block, 20 slots (300 requests) | 37.0 ms | 43.2 ms |
| Full page without the block (300 requests) | 36.1 ms | 44.0 ms |

The block adds under 1 ms to a page.

Run again twice on a Windows laptop (Intel Core Ultra 9 275HX) on 2026-12-11, in Docker limited to 4 CPUs
(`bench-results/2026-12-11-laptop.txt`): `render_block()` p50 0.18 to 0.19 ms for 5 slots, 0.44 to 0.45 ms for
20 and 0.83 to 0.86 ms for 50; full page p50 24.7 and 29.8 ms with the block, 24.2 and 30.2 ms without it. The
difference between the two pages is smaller than the difference between the two runs.

## Publishing on wordpress.org

`readme.txt` is in the wordpress.org format. Submitting the plugin for review
on wordpress.org needs the owner's wordpress.org account.

## License

MIT
