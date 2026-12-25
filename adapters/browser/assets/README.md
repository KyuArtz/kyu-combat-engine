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
      skills/         # Skill artwork and icons
      factions/       # Faction emblems and icons
      roles/          # Role icons
      masteries/      # Mastery icons
    fod/
      ...same structure...
  shared/
    characters/portraits/silhouette.webp
    units/icons/
    brand/combat-lab.svg
```

Use lowercase content keys as filenames, for example `characters/covers/ren.webp`,
`characters/portraits/ren.webp`, `skills/ashen-eclipse.webp`,
`factions/dracona.webp`, `roles/striker.webp`, or `masteries/precision.webp`.

Keep splash covers and card portraits as separate image files. The roster and
combat cards resolve the portrait within the selected profile. Ultimate cut-ins
resolve the profile splash cover for either side, then fall back to that profile's
card portrait and shared artwork. Small initiative, lineup, and status icons use
the shared `units/icons` folder. Missing profile art uses the shared silhouette.

Supported formats are WebP, PNG, JPEG, AVIF, and SVG. Keep filenames lowercase
and aligned with IDs used by the relevant content profile.
