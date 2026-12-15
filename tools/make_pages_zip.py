"""Writes docs/stream-schedule.zip, the plugin as WordPress installs it, from the files listed in package.json.

The GitHub Pages page starts WordPress Playground (WordPress in WebAssembly, in the visitor's tab), and its
blueprint (docs/blueprint.json) installs the plugin from this zip.
"""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
files = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["files"]
out = ROOT / "docs" / "stream-schedule.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for name in files:
        path = ROOT / name
        for f in sorted([path] if path.is_file() else path.rglob("*")):
            if f.is_file():
                z.write(f, "stream-schedule/" + f.relative_to(ROOT).as_posix())
print(out, out.stat().st_size, "bytes,", len(zipfile.ZipFile(out).namelist()), "files")
