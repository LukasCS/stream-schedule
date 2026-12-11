#!/usr/bin/env bash
# Full check: install, lint, build, unit tests, the PHP/JavaScript cross-check,
# the test inside a local WordPress, and the wordpress.org plugin zip.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== install"
composer install --no-interaction --quiet
vendor/bin/phpcs --config-set installed_paths vendor/wp-coding-standards/wpcs,vendor/phpcsstandards/phpcsutils,vendor/phpcsstandards/phpcsextra >/dev/null
npm ci --no-audit --no-fund --loglevel=error

echo "== lint (WordPress coding standards for PHP, JS and CSS)"
vendor/bin/phpcs -q
npm run -s lint:js 2>/dev/null
npm run -s lint:css

echo "== build"
npm run -s build >/dev/null
git diff --quiet -- build 2>/dev/null || echo "note: build/ differs from the committed copy"

echo "== PHP unit tests"
vendor/bin/phpunit

echo "== JavaScript unit tests"
# Node 22 prints "# pass 8" when the output is not a terminal, Node 23 and newer print "ℹ pass 8".
npm run -s test:js | grep -E '^(# |ℹ )(pass|fail) '

echo "== PHP and JavaScript give the same answers"
node tests/cross-check.mjs 3000

echo "== inside WordPress"
scripts/integration.sh

echo "== plugin zip for wordpress.org"
npm run -s plugin-zip >/dev/null
unzip -l stream-schedule.zip | tail -1
rm -f stream-schedule.zip

echo "CHECK PASSED"
