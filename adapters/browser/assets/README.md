# Browser UI assets

The browser adapter serves every UI asset from this directory under the `/assets/` URL.

## Profile assets

Each content profile has its own namespace:

```text
assets/
  profiles/
    lotc/
      characters/
        covers/       # Full-size splash art used by ultimate cut-ins
        portraits/    # Compact character art for roster and combat cards
      skills/
        <character>/
          passive.webp
          skill1.webp
          skill2.webp
          skill3.webp
          ultimate.webp
      factions/       # Faction emblems, named by faction ID
      roles/          # Role icons, named by role ID
      masteries/      # Mastery icons, named by mastery ID
    fod/
      ...same structure...
  shared/
    characters/portraits/silhouette.webp
    units/icons/
    brand/combat-lab.svg
```

Use the explicit paths `characters/covers/<id>.webp` and
`characters/portraits/<id>.webp` for the two character art types.

Keep splash covers and card portraits as separate image files. The roster and
combat cards resolve the portrait within the selected profile. Ultimate cut-ins
resolve the profile splash cover for either side, then fall back to that profile's
card portrait and shared artwork. Small initiative, lineup, and status icons use
the shared `units/icons` folder. Missing profile art uses the shared silhouette.

For skill artwork, use a character subfolder and the slot key as the filename,
for example `skills/ren/passive.webp`, `skills/ren/skill1.webp`, and
`skills/ren/ultimate.webp`. Faction, role, and mastery images belong directly
inside their matching category folders, for example `factions/dracona.webp`,
`roles/striker.webp`, and `masteries/precision.webp`.

Asset sets may be partial. Add only images that exist; do not create blank
placeholder images for unfinished characters or abilities. Character splash
covers not yet available should remain absent so the UI can use its configured
fallbacks.

Supported formats are WebP, PNG, JPEG, AVIF, and SVG. Keep filenames lowercase
and aligned with IDs used by the relevant content profile.
