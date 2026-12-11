=== Stream Schedule ===
Contributors: lukascs
Tags: twitch, youtube, stream, schedule, block
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 8.1
Stable tag: 1.0.0
License: MIT
License URI: https://opensource.org/licenses/MIT

A block that shows a streamer's weekly schedule, with a "live now" badge, a countdown to the next stream, and times in each viewer's own time zone.

== Description ==

Add the Stream Schedule block to any page or post and list the days and times you stream.

* Shows "Live now" while a stream is on, or the next stream and how long until it starts.
* Shows every time in your time zone, and also in the viewer's own time zone.
* Handles streams that run past midnight and daylight-saving changes.
* Works with Twitch, YouTube, Kick or any channel link.
* No account, no external service, no tracking. Nothing is loaded from other sites.

The schedule is drawn on the server, so it shows without JavaScript. A small script (about 3 KB) keeps the "live now" line current and adds the viewer's local times.

== Installation ==

1. Upload the plugin folder to `/wp-content/plugins/`, or install the zip from Plugins > Add New > Upload.
2. Activate it.
3. In the block editor, add the "Stream Schedule" block and add your streams.

== Frequently Asked Questions ==

= Which time zone is used? =

The one you pick in the block settings. If you leave it empty, the site's time zone (Settings > General) is used.

= What if a stream ends after midnight? =

Set an end time earlier than the start time, for example 22:00 to 02:00. It counts as one four-hour stream.

== Changelog ==

= 1.0.0 =
* First version.
