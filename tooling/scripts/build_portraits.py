#!/usr/bin/env python3
"""Build the lab's portrait thumbnails and report portrait coverage.

Originals live in ui/web/portraits/<id>.webp (the same file names the site's
character data files point to). Thumbnails are written to ui/web/portraits/thumb/
and tracked in thumb/manifest.json by the SHA-256 of each original, so adding or
replacing an original is detected regardless of file timestamps.

    npm run portraits                 build anything new or changed
    npm run portraits -- --force      rebuild everything
    npm run portraits -- --check      verify only (exit 1 if stale); needs no Pillow
    npm run portraits -- --prune      also delete thumbnails whose original is gone
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "ui" / "web" / "portraits"
OUT = SRC / "thumb"
MANIFEST = OUT / "manifest.json"
WIDTH, QUALITY = 400, 82
FALLBACK = "silhouette.webp"


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_manifest():
    try:
        data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    return data.get("settings", {}), data.get("files", {})


def originals():
    return sorted(p for p in SRC.glob("*.webp") if p.is_file())


def plan(force):
    """Return (todo, up_to_date) lists of original paths."""
    settings, files = load_manifest()
    same_settings = settings == {"width": WIDTH, "quality": QUALITY}
    todo, current = [], []
    for src in originals():
        entry = files.get(src.name, {})
        fresh = (not force and same_settings and (OUT / src.name).exists()
                 and entry.get("sha256") == sha256(src))
        (current if fresh else todo).append(src)
    return todo, current


def build(todo):
    try:
        from PIL import Image
    except ImportError:
        print("Pillow is required to build thumbnails: pip install pillow", file=sys.stderr)
        sys.exit(2)
    OUT.mkdir(parents=True, exist_ok=True)
    _, files = load_manifest()
    for src in todo:
        with Image.open(src) as im:
            has_alpha = "A" in im.getbands() or (im.mode == "P" and "transparency" in im.info)
            im = im.convert("RGBA" if has_alpha else "RGB")
            height = max(1, round(im.height * WIDTH / im.width))
            im.resize((WIDTH, height), Image.LANCZOS).save(OUT / src.name, "WEBP", quality=QUALITY, method=6)
        files[src.name] = {"sha256": sha256(src)}
        print(f"  built {src.name}")
    return files


def write_manifest(files):
    present = {name: meta for name, meta in files.items() if (SRC / name).exists()}
    payload = {"settings": {"width": WIDTH, "quality": QUALITY}, "files": dict(sorted(present.items()))}
    OUT.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def coverage():
    """Compare each profile's character data file against the originals on disk."""
    on_disk = {p.name for p in originals()}
    lowered = {name.lower(): name for name in on_disk}
    claimed = {FALLBACK}
    for data_file in sorted((ROOT / "content").glob("*/character*Data.json")):
        profile = data_file.parent.name
        ids = list(json.loads(data_file.read_text(encoding="utf-8")).get("backgrounds", {}))
        missing, casing = [], []
        for cid in ids:
            expected = f"{cid}.webp"
            claimed.add(expected)
            if expected in on_disk:
                continue
            if expected.lower() in lowered:
                casing.append(f"{lowered[expected.lower()]} (data expects {expected})")
                claimed.add(lowered[expected.lower()])
            else:
                missing.append(cid)
        have = len(ids) - len(missing) - len(casing)
        line = f"{profile}: {have}/{len(ids)} portraits"
        if missing:
            shown = ", ".join(missing[:8]) + (f", +{len(missing) - 8} more" if len(missing) > 8 else "")
            line += f" (missing: {shown})"
        print(line)
        for item in casing:
            print(f"  WARNING file name casing differs: {item}")
    extra = sorted(on_disk - claimed)
    if extra:
        print("Originals not referenced by any profile: " + ", ".join(extra))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--force", action="store_true", help="rebuild every thumbnail")
    parser.add_argument("--check", action="store_true", help="only verify; exit 1 if any thumbnail is missing or stale")
    parser.add_argument("--prune", action="store_true", help="delete thumbnails whose original no longer exists")
    args = parser.parse_args()

    todo, current = plan(args.force)
    if args.check:
        coverage()
        if todo:
            print("Stale or missing thumbnails: " + ", ".join(p.name for p in todo))
            print("Run: npm run portraits")
            sys.exit(1)
        print(f"{len(current)} thumbnail(s) up to date.")
        return

    files = build(todo) if todo else load_manifest()[1]
    if args.prune:
        keep = {p.name for p in originals()}
        for thumb in sorted(OUT.glob("*.webp")):
            if thumb.name not in keep:
                thumb.unlink()
                print(f"  pruned {thumb.name}")
    write_manifest(files)
    print(f"Built {len(todo)}, already up to date {len(current)}.")
    coverage()


if __name__ == "__main__":
    main()
