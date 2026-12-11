#!/usr/bin/env bash
# Tests the plugin inside a real local WordPress (set up by local-wp.sh):
# publishes pages that use the block, requests them over HTTP and checks the
# markup, then runs the front-end script on the page in jsdom.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8200}"
BASE="http://127.0.0.1:$PORT"
PORT="$PORT" scripts/local-wp.sh >/dev/null
SITE="$PWD/.local-wp/site"
WP=".local-wp/vendor/bin/wp --path=$SITE"
[ "$(id -u)" = "0" ] && WP="$WP --allow-root"
WORK="$(mktemp -d)"
(cd "$SITE" && exec php -S "127.0.0.1:$PORT" >"$WORK/server.log" 2>&1) &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true; rm -rf "$WORK"' EXIT
for _ in $(seq 1 40); do curl -fs "$BASE/" >/dev/null 2>&1 && break; sleep 0.25; done

fail=0
ok() { echo "ok    $1"; }
bad() { echo "FAIL  $1"; fail=1; }
has() { grep -qF -- "$2" "$1" && ok "$3" || bad "$3"; }
hasnt() { grep -qF -- "$2" "$1" && bad "$3" || ok "$3"; }

# A slot that is live right now in Santiago, and others later in the week.
read -r DAY START END <<<"$(php -r '$t=new DateTimeImmutable("now",new DateTimeZone("America/Santiago")); echo $t->modify("-1 hour")->format("N")," ",$t->modify("-1 hour")->format("H:i")," ",$t->modify("+1 hour")->format("H:i");')"
NEXTDAY=$(( DAY % 7 + 1 ))
ATTRS=$(cat <<JSON
{"channelName":"Demo Channel","channelUrl":"https://example.com/demo","timeZone":"America/Santiago","slots":[
 {"day":$DAY,"start":"$START","end":"$END","title":"Integration live","category":"Testing"},
 {"day":$NEXTDAY,"start":"21:00","end":"23:30","title":"<script>alert(1)</script>","category":"Escaping"},
 {"day":9,"start":"21:00","end":"22:00","title":"Bad day"},
 {"day":$NEXTDAY,"start":"9pm","end":"22:00","title":"Bad time"}]}
JSON
)
ID=$($WP post create --post_type=page --post_status=publish --post_title="Schedule" --porcelain \
  --post_content="<!-- wp:stream-schedule/schedule $(echo "$ATTRS" | tr -d '\n') /-->")
EMPTY=$($WP post create --post_type=page --post_status=publish --post_title="Empty schedule" --porcelain \
  --post_content='<!-- wp:stream-schedule/schedule {"channelName":"Quiet Channel"} /-->')

code=$(curl -s -o "$WORK/page.html" -w '%{http_code}' "$BASE/?page_id=$ID")
[ "$code" = 200 ] && ok "page with the block loads (200)" || bad "page with the block loads (got $code)"
has "$WORK/page.html" 'class="wp-block-stream-schedule-schedule' "block wrapper on the page"
has "$WORK/page.html" "Live now: Integration live (until $END)" "live-now line for the current slot"
has "$WORK/page.html" '<a href="https://example.com/demo" rel="noopener">Demo Channel</a>' "channel link"
has "$WORK/page.html" '&lt;script&gt;alert(1)&lt;/script&gt;' "slot title is escaped"
hasnt "$WORK/page.html" '<script>alert(1)</script>' "no raw script from a slot title"
hasnt "$WORK/page.html" 'Bad day' "slot with an invalid day is left out"
hasnt "$WORK/page.html" 'Bad time' "slot with an invalid time is left out"
has "$WORK/page.html" 'Times are in America/Santiago' "time zone line"
has "$WORK/page.html" 'plugins/stream-schedule/build/view.js' "front-end script is loaded"
has "$WORK/page.html" 'stream-schedule-schedule-style' "block stylesheet is loaded"

curl -s -o "$WORK/empty.html" "$BASE/?page_id=$EMPTY"
has "$WORK/empty.html" 'No streams scheduled.' "empty schedule message"
hasnt "$WORK/empty.html" '<ul class="ss-week">' "empty schedule has no day list"

# Editor side: block type and editor script registered, and the preview
# endpoint the editor uses renders the block for a signed-in editor.
$WP eval 'echo WP_Block_Type_Registry::get_instance()->is_registered("stream-schedule/schedule") ? "yes" : "no";' | grep -qx yes \
  && ok "block type registered" || bad "block type registered"
$WP eval '$s = wp_scripts()->query("stream-schedule-schedule-editor-script"); echo $s ? implode(",", $s->deps) : "none";' > "$WORK/deps.txt"
has "$WORK/deps.txt" "wp-server-side-render" "editor script registered with its dependencies"
$WP eval 'wp_set_current_user(1); $q = new WP_REST_Request("POST", "/wp/v2/block-renderer/stream-schedule/schedule"); $q->set_query_params(["context" => "edit"]); $q->set_body_params(["attributes" => ["channelName" => "Preview Channel", "slots" => [["day"=>1,"start"=>"20:00","end"=>"22:00","title"=>"Preview slot"]]]]); $r = rest_do_request($q); echo $r->get_status(), " ", $r->get_data()["rendered"] ?? "";' > "$WORK/preview.txt"
has "$WORK/preview.txt" "200 " "editor preview endpoint answers 200"
has "$WORK/preview.txt" "Preview slot" "editor preview shows the slot"

# Front-end script on the real page, viewer in another time zone.
TZ=Asia/Manila node tests/view-dom.mjs "$WORK/page.html" && ok "front-end script" || bad "front-end script"

$WP post delete "$ID" "$EMPTY" --force --quiet
if [ "$fail" = 0 ]; then echo "INTEGRATION PASSED"; else echo "INTEGRATION FAILED"; exit 1; fi
