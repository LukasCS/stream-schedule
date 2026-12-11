#!/usr/bin/env bash
# Measures (1) how long WordPress takes to render the block in PHP, for
# schedules of 5, 20 and 50 slots, and (2) full page requests over HTTP for a
# page with the block and a page without it, on the local WordPress.
#   scripts/bench.sh [requests]
set -euo pipefail
cd "$(dirname "$0")/.."
N="${1:-300}"
PORT="${PORT:-8201}"
BASE="http://127.0.0.1:$PORT"
PORT="$PORT" scripts/local-wp.sh >/dev/null
SITE="$PWD/.local-wp/site"
WP=".local-wp/vendor/bin/wp --path=$SITE"
[ "$(id -u)" = "0" ] && WP="$WP --allow-root"

echo "== render_block() in PHP, 2000 renders each"
$WP eval '
foreach ( [5, 20, 50] as $n ) {
	$slots = [];
	for ( $i = 0; $i < $n; $i++ ) {
		$slots[] = [ "day" => $i % 7 + 1, "start" => sprintf( "%02d:%02d", 8 + intdiv( $i, 7 ) % 14, 0 ), "end" => "23:00", "title" => "Stream $i", "category" => "Games" ];
	}
	$block = [ "blockName" => "stream-schedule/schedule", "attrs" => [ "channelName" => "Bench", "timeZone" => "America/Santiago", "slots" => $slots ], "innerBlocks" => [], "innerHTML" => "", "innerContent" => [] ];
	render_block( $block );
	$t = [];
	for ( $i = 0; $i < 2000; $i++ ) { $s = hrtime( true ); render_block( $block ); $t[] = ( hrtime( true ) - $s ) / 1e6; }
	sort( $t );
	printf( "%2d slots: p50 %.3f ms  p99 %.3f ms\n", $n, $t[1000], $t[1980] );
}'

ATTRS='{"channelName":"Bench","timeZone":"America/Santiago","slots":['
for i in $(seq 0 19); do ATTRS+="{\"day\":$(( i % 7 + 1 )),\"start\":\"$(printf '%02d' $(( 8 + i / 7 ))):00\",\"end\":\"23:00\",\"title\":\"Stream $i\"},"; done
ATTRS="${ATTRS%,}]}"
WITH=$($WP post create --post_type=page --post_status=publish --post_title="Bench with block" --porcelain --post_content="<!-- wp:stream-schedule/schedule $ATTRS /-->")
WITHOUT=$($WP post create --post_type=page --post_status=publish --post_title="Bench without block" --porcelain --post_content="<!-- wp:paragraph --><p>Plain page.</p><!-- /wp:paragraph -->")

(cd "$SITE" && exec php -d opcache.enable_cli=1 -S "127.0.0.1:$PORT" >/dev/null 2>&1) &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true; $WP post delete "$WITH" "$WITHOUT" --force --quiet || true' EXIT
for _ in $(seq 1 40); do curl -fs "$BASE/" >/dev/null 2>&1 && break; sleep 0.25; done

echo "== full page over HTTP, $N requests each, one at a time"
for label in "with the block (20 slots):$WITH" "without the block:$WITHOUT"; do
  id="${label##*:}"
  for _ in 1 2 3 4 5; do curl -s -o /dev/null "$BASE/?page_id=$id"; done
  for _ in $(seq 1 "$N"); do curl -s -o /dev/null -w '%{time_total}\n' "$BASE/?page_id=$id"; done | sort -n | awk -v l="${label%:*}" '{a[NR]=$1} END {printf "page %-26s p50 %.1f ms  p95 %.1f ms  p99 %.1f ms\n", l, a[int(NR*0.5)]*1000, a[int(NR*0.95)]*1000, a[int(NR*0.99)]*1000}'
done
