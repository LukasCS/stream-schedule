#!/usr/bin/env bash
# Sets up a throwaway local WordPress in .local-wp/ with this plugin active.
# WordPress core, WP-CLI and an SQLite database driver come from Composer
# (tools/local-wp/composer.json), so no MySQL server is needed.
#   scripts/local-wp.sh            set up (or reuse) and print the admin login
#   scripts/local-wp.sh serve      also start a web server on PORT (default 8200)
set -euo pipefail
cd "$(dirname "$0")/.."
PLUGIN_DIR="$PWD"
PORT="${PORT:-8200}"
ROOT="$PLUGIN_DIR/.local-wp"
mkdir -p "$ROOT"
cp tools/local-wp/composer.json tools/local-wp/composer.lock "$ROOT/"
(cd "$ROOT" && composer install --no-interaction --quiet)

SITE="$ROOT/site"
WP="$ROOT/vendor/bin/wp --path=$SITE"
[ "$(id -u)" = "0" ] && WP="$WP --allow-root"

if [ ! -f "$SITE/wp-config.php" ]; then
  rm -rf "$SITE"
  cp -r "$ROOT/vendor/johnpbloch/wordpress-core" "$SITE"
  cp "$ROOT/vendor/aaemnnosttv/wp-sqlite-db/src/db.php" "$SITE/wp-content/db.php"
  $WP config create --dbname=wp --dbuser=wp --dbpass=wp --skip-check --quiet --extra-php <<'PHP'
define( 'DB_DIR', __DIR__ . '/wp-content/database/' );
define( 'DB_FILE', 'wp.sqlite' );
define( 'WP_ENVIRONMENT_TYPE', 'local' );
PHP
  $WP core install --url="http://127.0.0.1:$PORT" --title="Stream Schedule test site" \
    --admin_user=admin --admin_password=admin-pass-123 --admin_email=admin@example.com --skip-email --quiet
  $WP option update timezone_string America/Santiago --quiet
fi
$WP option update siteurl "http://127.0.0.1:$PORT" --quiet
$WP option update home "http://127.0.0.1:$PORT" --quiet

ln -sfn "$PLUGIN_DIR" "$SITE/wp-content/plugins/stream-schedule"
$WP plugin activate stream-schedule --quiet
echo "Local WordPress $($WP core version) at http://127.0.0.1:$PORT  (admin / admin-pass-123)"

if [ "${1:-}" = "serve" ]; then
  cd "$SITE" && exec php -S "127.0.0.1:$PORT"
fi
