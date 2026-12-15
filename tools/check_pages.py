"""Checks the published GitHub Pages page: WordPress Playground starts in the tab, installs the plugin from
docs/stream-schedule.zip and shows the demo page with the block.

    python tools/check_pages.py [--url https://lukascs.github.io/stream-schedule/] [--shots DIR] [--channel chrome]

The page is opened twice, as a viewer in Asia/Manila and as one in America/New_York: the block's front-end script
must say "Live now" in both and show the viewer's own times, which must differ between the two.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = "https://lukascs.github.io/stream-schedule/"


def find_wp_frame(page, timeout_s: int = 180):
    for _ in range(timeout_s):
        for frame in page.frames:
            try:
                if frame.url.startswith("https://playground.wordpress.net/scope:") or "pagename=stream-schedule-demo" in frame.url:
                    if frame.locator(".wp-block-stream-schedule-schedule").count() > 0:
                        return frame
            except Exception:
                pass
        page.wait_for_timeout(1000)
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default=URL)
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--channel", default=None)
    args = parser.parse_args()
    failures = []

    def check(ok: bool, what: str) -> None:
        print(("ok   " if ok else "FAIL ") + what)
        if not ok:
            failures.append(what)

    seen = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=args.channel) if args.channel else p.chromium.launch()
        for zone in ("Asia/Manila", "America/New_York"):
            context = browser.new_context(viewport={"width": 1280, "height": 1000}, timezone_id=zone)
            page = context.new_page()
            errors = []
            page.on("console", lambda m, e=errors: e.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda x, e=errors: e.append(str(x)))
            response = page.goto(args.url)
            check(response is not None and response.status == 200, f"[{zone}] page answers 200")
            frame = find_wp_frame(page)
            check(frame is not None, f"[{zone}] WordPress started in the tab and shows the block")
            if frame is None:
                context.close()
                continue
            frame.wait_for_timeout(1500)
            text = frame.locator(".wp-block-stream-schedule-schedule").inner_text()
            check("Live now" in text, f"[{zone}] the block says Live now")
            check("Late night co-op" in text and "Ranked climb" in text, f"[{zone}] the four demo streams are listed")
            seen[zone] = re.findall(r"\d{1,2}:\d{2}", text)
            print(f"     [{zone}] times on the block: {seen[zone][:10]}")
            version = frame.evaluate("() => document.querySelector('meta[name=generator]')?.content || ''")
            print(f"     [{zone}] {version}")
            if args.shots:
                args.shots.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(args.shots / f"page-{zone.split('/')[1].lower()}.png"))
            own = [e for e in errors if "playground.wordpress.net" not in e]
            print(f"     [{zone}] console errors: {len(errors)} ({len(own)} not from the Playground frame)")
            for e in errors[:5]:
                print("       ", e[:200])
            check(not own, f"[{zone}] no console errors from the page itself")
            context.close()
        # The block editor: the editor link of the page opens the list of pages; open the demo page in the editor.
        context = browser.new_context(viewport={"width": 1400, "height": 950}, timezone_id="America/Santiago")
        page = context.new_page()
        page.goto(args.url)
        editor_url = page.get_attribute("#editor", "href")
        page.goto(editor_url)
        frame = None
        for _ in range(180):
            frame = next((f for f in page.frames if "edit.php" in f.url and f.locator("a.row-title").count() > 0), None)
            if frame:
                break
            page.wait_for_timeout(1000)
        check(frame is not None, "the editor link opens the list of pages in the Playground WordPress")
        if frame is not None:
            frame.locator("a.row-title", has_text="Stream Schedule demo").click()
            found = False
            for _ in range(90):
                for f in page.frames:
                    try:
                        if f.locator(".wp-block-stream-schedule-schedule").count() > 0 and "post.php" not in f.url:
                            found = True
                    except Exception:
                        pass
                if found:
                    break
                page.wait_for_timeout(1000)
            page.wait_for_timeout(4000)
            for f in page.frames:   # close the editor's welcome guide
                try:
                    if f.locator(".components-guide").count() > 0:
                        f.locator(".components-guide button[aria-label='Close']").click()
                        page.wait_for_timeout(800)
                except Exception:
                    pass
            check(found, "the demo page opens in the block editor with the Stream Schedule block")
            if args.shots:
                page.screenshot(path=str(args.shots / "editor.png"))
        context.close()
        browser.close()
    if len(seen) == 2:
        check(seen["Asia/Manila"] != seen["America/New_York"], "the viewer's own times change with the viewer's time zone")
    print(f"{len(failures)} failed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
