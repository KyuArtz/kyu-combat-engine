#!/usr/bin/env python3
"""Build profile-specific card portraits from full-size splash covers.

Source artwork:
  adapters/browser/assets/profiles/<profile>/characters/covers/<id>.webp

Generated card artwork:
  adapters/browser/assets/profiles/<profile>/characters/portraits/<id>.webp

Each profile has its own manifest, so the same character key can safely exist
in multiple profiles without sharing or overwriting artwork.

    npm run portraits                 build anything new or changed
    npm run portraits -- --force      rebuild everything
    npm run portraits -- --check      verify only (exit 1 if any portrait is missing/stale)
    npm run portraits -- --prune      remove generated portraits without matching covers
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSET_ROOT = ROOT / "adapters" / "browser" / "assets" / "profiles"
PROFILE_DATA = {
    "lotc": ROOT / "content" / "lotc" / "characterLotcData.json",
    "fod": ROOT / "content" / "fod" / "characterFodData.json",
}
WIDTH, QUALITY = 400, 82


def paths(profile):
    base = ASSET_ROOT / profile / "characters"
    return base / "covers", base / "portraits", base / "portraits" / "manifest.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def manifest(profile):
    _, _, manifest_path = paths(profile)
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    return data.get("settings", {}), data.get("files", {})


def plan(force):
    todo, current = [], []
    target_settings = {"width": WIDTH, "quality": QUALITY}
    for profile in PROFILE_DATA:
        source, output, _ = paths(profile)
        settings, entries = manifest(profile)
        for cover in sorted(source.glob("*.webp")):
            if not cover.is_file():
                continue
            existing = entries.get(cover.name, {})
            ready = (
                not force
                and settings == target_settings
                and (output / cover.name).exists()
                and existing.get("sha256") == digest(cover)
            )
            (current if ready else todo).append((profile, cover))
    return todo, current


def build(todo):
    try:
        from PIL import Image
    except ImportError:
        print("Pillow is required to build portraits: pip install pillow", file=sys.stderr)
        raise SystemExit(2)

    entries = {profile: manifest(profile)[1] for profile in PROFILE_DATA}
    for profile, cover in todo:
        _, output, _ = paths(profile)
        output.mkdir(parents=True, exist_ok=True)
        with Image.open(cover) as image:
            has_alpha = "A" in image.getbands() or (
                image.mode == "P" and "transparency" in image.info
            )
            image = image.convert("RGBA" if has_alpha else "RGB")
            height = max(1, round(image.height * WIDTH / image.width))
            image.resize((WIDTH, height), Image.LANCZOS).save(
                output / cover.name, "WEBP", quality=QUALITY, method=6
            )
        entries[profile][cover.name] = {"sha256": digest(cover)}
        print(f"  built {profile}/{cover.name}")
    return entries


def coverage():
    for profile, data_path in PROFILE_DATA.items():
        ids = list(json.loads(data_path.read_text(encoding="utf-8")).get("backgrounds", {}))
        covers, portraits, _ = paths(profile)
        have_covers = {p.name for p in covers.glob("*.webp") if p.is_file()}
        have_portraits = {p.name for p in portraits.glob("*.webp") if p.is_file()}
        missing_covers = [cid for cid in ids if f"{cid}.webp" not in have_covers]
        missing_portraits = [cid for cid in ids if f"{cid}.webp" not in have_portraits]
        print(
            f"{profile}: {len(ids) - len(missing_covers)}/{len(ids)} splash covers; "
            f"{len(ids) - len(missing_portraits)}/{len(ids)} card portraits"
        )
        if missing_covers:
            print("  missing covers: " + ", ".join(missing_covers))
        if missing_portraits:
            print("  missing card portraits: " + ", ".join(missing_portraits))


def write_manifests(entries):
    for profile in PROFILE_DATA:
        _, output, manifest_path = paths(profile)
        existing = {p.name for p in (paths(profile)[0]).glob("*.webp")}
        valid = {name: info for name, info in entries[profile].items() if name in existing}
        output.mkdir(parents=True, exist_ok=True)
        payload = {
            "settings": {"width": WIDTH, "quality": QUALITY},
            "files": dict(sorted(valid.items())),
        }
        manifest_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--force", action="store_true", help="rebuild every card portrait")
    parser.add_argument("--check", action="store_true", help="verify only; exit 1 if any portrait is missing/stale")
    parser.add_argument("--prune", action="store_true", help="remove portraits whose splash cover is missing")
    args = parser.parse_args()

    todo, current = plan(args.force)
    coverage()
    if args.check:
        if todo:
            print("Stale or missing card portraits: " + ", ".join(f"{profile}/{cover.name}" for profile, cover in todo))
            print("Run: npm run portraits")
            raise SystemExit(1)
        print(f"{len(current)} card portraits are current.")
        return

    entries = build(todo) if todo else {profile: manifest(profile)[1] for profile in PROFILE_DATA}
    if args.prune:
        for profile in PROFILE_DATA:
            covers, output, _ = paths(profile)
            keep = {p.name for p in covers.glob("*.webp")}
            for target in sorted(output.glob("*.webp")):
                if target.name not in keep:
                    target.unlink()
                    print(f"  pruned {profile}/{target.name}")
    write_manifests(entries)
    print(f"Built {len(todo)}, already current {len(current)}.")


if __name__ == "__main__":
    main()
