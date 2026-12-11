"""Checks everything a visitor is told, against the real thing.

    python scripts/see_it_run.py           checks and the block in a real WordPress in Chrome
    python scripts/see_it_run.py --bench   the same, plus scripts/bench.sh as in the README

1. In Docker (scripts/Dockerfile.check: PHP 8.3, Composer, Node 24; limited to 4 CPUs) on a copy of the project:
   scripts/check.sh (coding standards, lint, build, PHP and JavaScript tests, the 3,000-case cross-check, the test
   inside WordPress, the plugin zip).
2. With --bench: scripts/bench.sh in the same container.
3. The local WordPress of scripts/local-wp.sh in Docker, used in Chrome the way a streamer would: sign in, make a
   page, add the Stream Schedule block from the inserter, type the channel name and two streams in the block (one
   on now in Santiago, one tomorrow), switch the block's toolbar to Preview, publish. Then the published page is
   opened by a visitor whose browser is in Asia/Manila: the "Live now" line and the "Your time" lines in Manila time.

The plugin needs WordPress to run, so there is no published page to check. Needs Docker, Playwright and Chrome.
Exit code 1 when a check fails.
"""
import pathlib
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
IMAGE = "stream-schedule-check"
LIVE = "stream-schedule-see-it-run"
CACHES = ["-v", "stream-schedule-composer:/composer", "-v", "stream-schedule-npm:/npm"]
PORT = 13076
COPY = ("mkdir /w && cd /src && tar --exclude=./vendor --exclude=./node_modules --exclude=./.local-wp -cf - . | tar --no-same-owner -xf - -C /w"
        # scripts/check.sh compares build/ with git, so the copy is a repository; --allow-empty because a clean
        # checkout (as on CI) has nothing new to commit.
        " && cd /w && git init -q && git add -A >/dev/null 2>&1 && git -c user.name=c -c user.email=c@c commit -q --allow-empty -m copy >/dev/null 2>&1")
PASSWORD = "admin-pass-123"  # the throwaway local WordPress login written in README.md and scripts/local-wp.sh
results = []


def check(name, good, detail=""):
    results.append(bool(good))
    print(("ok   " if good else "FAIL ") + name, detail, flush=True)


def build_image():
    built = subprocess.run(["docker", "build", "-q", "-t", IMAGE, "-f", str(ROOT / "scripts" / "Dockerfile.check"), str(ROOT / "scripts")],
                           capture_output=True, timeout=1800)
    check("the check image builds (PHP 8.3, Composer, Node 24)", built.returncode == 0, built.stderr.decode(errors="replace")[-500:])
    return built.returncode == 0


def docker_checks(bench):
    script = COPY + " && php --version | head -1 && scripts/check.sh > /tmp/check.txt 2>&1; echo \"check exit $?\"; cat /tmp/check.txt"
    if bench:
        script += "; echo '== bench'; scripts/bench.sh 300"
    ran = subprocess.run(["docker", "run", "--rm", "--cpus=4", "-v", f"{ROOT}:/src:ro", *CACHES, IMAGE, "bash", "-c", script],
                         capture_output=True, timeout=3000)
    said = re.sub(r"\x1b\[[0-9;]*m", "", ran.stdout.decode("utf-8", "replace"))
    if not said.strip():
        print(f"     docker exit {ran.returncode}: {ran.stderr.decode('utf-8', 'replace')[-1500:]}")
    for pattern in (r"OK \(\d+ tests?, \d+ assertions?\)", r"(?:#|ℹ) pass \d+", r"\d[\d,]* .*match.*"):
        found = re.search(pattern, said)
        print("     " + (found.group(0) if found else f"(no line like {pattern})"))
    wp_checks = len(re.findall(r"^ok    ", said, re.M))
    print(f"     {wp_checks} 'ok' lines from scripts/integration.sh")
    check("scripts/check.sh passes: standards, lint, build, tests, cross-check, inside WordPress, zip",
          "check exit 0" in said and "CHECK PASSED" in said, "" if "CHECK PASSED" in said else said[-2500:])
    if bench:
        print(said[said.find("== bench"):][:2500])


def wait_up(base):
    for _ in range(900):
        try:
            return urllib.request.urlopen(base + "/wp-login.php", timeout=3).status == 200
        except OSError:
            running = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", LIVE], capture_output=True, timeout=30)
            if running.stdout.strip() != b"true":
                return False
            time.sleep(1)
    return False


def in_wordpress(p):
    subprocess.run(["docker", "rm", "-f", LIVE], capture_output=True, timeout=60)
    script = (COPY + " && composer install -q --no-interaction && npm ci --no-audit --no-fund --loglevel=error && npm run -s build >/dev/null"
              f" && PORT={PORT} scripts/local-wp.sh && cd .local-wp/site && PHP_CLI_SERVER_WORKERS=4 exec php -S 0.0.0.0:{PORT}")
    started = subprocess.run(["docker", "run", "-d", "--name", LIVE, "-p", f"127.0.0.1:{PORT}:{PORT}", "-v", f"{ROOT}:/src:ro", *CACHES, IMAGE, "bash", "-c", script],
                             capture_output=True, timeout=300)
    if started.returncode:
        check("WordPress starts in Docker", False, started.stderr.decode(errors="replace")[-300:])
        return
    base = f"http://127.0.0.1:{PORT}"
    browser = None
    try:
        up = wait_up(base)
        check("the local WordPress with the plugin starts in Docker", up)
        if not up:
            print(subprocess.run(["docker", "logs", LIVE], capture_output=True, timeout=60).stdout.decode(errors="replace")[-1500:])
            return
        # One stream on now in Santiago (started an hour ago) and one tomorrow, and the same instants on a Manila clock.
        times = subprocess.run(["docker", "exec", LIVE, "php", "-r",
                                '$z=new DateTimeZone("America/Santiago"); $t=new DateTimeImmutable("now",$z); $s=$t->modify("-1 hour"); $e=$t->modify("+1 hour");'
                                ' $m=new DateTimeZone("Asia/Manila"); echo $s->format("N H:i "), $e->format("H:i "), $s->setTimezone($m)->format("H:i");'],
                               capture_output=True, timeout=60).stdout.decode().split()
        day, start, end, manila_start = int(times[0]), times[1], times[2], times[3]
        next_day = day % 7 + 1

        browser = p.chromium.launch(channel="chrome", headless=True)
        problems = []
        editor = browser.new_page(viewport={"width": 1400, "height": 1000})
        editor.on("pageerror", lambda e: problems.append(str(e)))
        editor.set_default_timeout(90000)  # a fresh WordPress on PHP's built-in server is slow on its first pages
        # Signing in goes straight to a new page: the dashboard fetches news and update checks from wordpress.org
        # and once took more than 90 s.
        new_page = base + "/wp-admin/post-new.php?post_type=page"
        editor.goto(base + "/wp-login.php?redirect_to=" + urllib.parse.quote(new_page, safe=""))
        editor.fill("#user_login", "admin")
        editor.fill("#user_pass", PASSWORD)
        with editor.expect_navigation(url=re.compile(r"post-new\.php"), wait_until="domcontentloaded", timeout=120000):
            editor.click("#wp-submit")
        canvas = editor.frame_locator("iframe[name='editor-canvas']")
        canvas.get_by_role("textbox", name=re.compile("Add title", re.I)).wait_for(timeout=60000)
        # A new page opens with the welcome guide and the "Choose a pattern" window; both are closed.
        editor.wait_for_timeout(1500)
        for _ in range(3):
            close = editor.locator(".components-modal__frame").get_by_role("button", name="Close")
            if not close.count():
                break
            close.first.click()
            editor.wait_for_timeout(500)
        canvas.get_by_role("textbox", name=re.compile("Add title", re.I)).fill("Schedule seen in Chrome")

        editor.get_by_role("button", name=re.compile("block inserter", re.I)).first.click()
        editor.get_by_role("searchbox").first.fill("Stream Schedule")
        editor.get_by_role("option", name=re.compile("Stream Schedule")).first.click()
        add = canvas.get_by_role("button", name="Add stream")
        add.wait_for(timeout=20000)
        check("the block is found in the inserter and added to the page", add.count() == 1)

        editor.get_by_label("Channel name").fill("See It Run Channel")
        editor.get_by_label(re.compile("Channel link")).fill("https://example.com/see-it-run")
        for row, (d, s, e, title) in enumerate([(day, start, end, "On right now"), (next_day, "20:00", "22:00", "Tomorrow night")]):
            add.click()
            rows = canvas.locator(".ss-editor-row")
            rows.nth(row).get_by_label("Day").select_option(str(d))
            rows.nth(row).get_by_label("Start").fill(s)
            rows.nth(row).get_by_label("End").fill(e)
            rows.nth(row).get_by_label("Title").fill(title)
            rows.nth(row).get_by_label("Game or category").fill("Testing")
        typed = canvas.locator(".ss-editor-row").count()
        check("two streams typed into the block, the channel name in its sidebar", typed == 2 and "See It Run Channel" in canvas.locator(".ss-editor-title").inner_text(),
              f"{typed} rows, title {canvas.locator('.ss-editor-title').inner_text()!r}")

        canvas.locator(".ss-editor-title").click()  # selects the block, so its toolbar shows
        editor.get_by_role("toolbar").get_by_role("button", name="Preview", exact=True).click()
        preview = canvas.locator(".ss-status")
        try:
            preview.wait_for(timeout=90000)
        except Exception:
            editor.screenshot(path=ROOT / "docs" / "preview-failed.png")
            raise
        check("the block toolbar's Preview draws it on the server: Live now", preview.inner_text().strip().startswith("Live now: On right now"), preview.inner_text().strip())
        editor.screenshot(path=ROOT / "docs" / "editor.png")

        editor.get_by_role("button", name="Publish", exact=True).first.click()
        editor.get_by_role("region", name=re.compile("publish", re.I)).get_by_role("button", name="Publish", exact=True).click()
        editor.wait_for_function("wp.data.select('core/editor').getCurrentPostAttribute('status') === 'publish'", timeout=30000)
        url = editor.evaluate("wp.data.select('core/editor').getPermalink()")
        check("the page publishes", bool(url) and url.startswith(base), url)

        visitor = browser.new_context(timezone_id="Asia/Manila", viewport={"width": 900, "height": 900})
        page = visitor.new_page()
        page.on("pageerror", lambda e: problems.append(str(e)))
        page.goto(url)
        status = page.locator(".ss-status").inner_text().strip()
        check("the published page says Live now with the channel link", status.startswith("Live now: On right now")
              and page.get_by_role("link", name="See It Run Channel").count() == 1, status)
        page.wait_for_selector(".ss-viewer-time:not([hidden])", timeout=10000)
        mine = [t.strip() for t in page.locator(".ss-viewer-time:not([hidden])").all_inner_texts()]
        live_slot = page.locator(f".ss-slot[data-day='{day}'] .ss-viewer-time").inner_text()
        # The browser writes the time its own way (Chrome in English: "10:53 PM"), so both forms count.
        hour, minute = map(int, manila_start.split(":"))
        twelve = f"{(hour % 12) or 12:02d}:{minute:02d} {'PM' if hour >= 12 else 'AM'}"
        check("a visitor in Manila sees each stream in Manila time", len(mine) == 2 and (manila_start in live_slot or twelve in live_slot),
              f"Santiago {start}, expected Manila {manila_start}: {mine}")
        page.screenshot(path=ROOT / "docs" / "published-manila.png", full_page=True)
        check("no script errors in the editor or on the page", not problems, "; ".join(problems)[:600])
    finally:
        if browser:
            browser.close()
        subprocess.run(["docker", "rm", "-f", LIVE], capture_output=True, timeout=60)


def main():
    if build_image():
        docker_checks("--bench" in sys.argv)
        (ROOT / "docs").mkdir(exist_ok=True)
        with sync_playwright() as p:
            in_wordpress(p)
    print(sum(results), "of", len(results))
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
