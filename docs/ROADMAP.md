# Roadmap

- [x] Overhaul Combat Lab browser UI with persistent analysis tabs, responsive combat cards, summon tiers, reserve/incapacitated presentation, fullscreen command dock and modular rendering (0.1.12).
- [x] Add LOTC and FOD content profiles with actor factories and validated skill kits for 34 playable characters
- [x] Add profile-authored enemies, enemy skills, AI policies and encounters; LOTC and FOD have isolated three-wave default combat trials (3v5, 3v4, 3v3) with role-balanced enemy rosters.
- [x] Expand profile encounter rosters and calibrate difficulty using seeded profile benchmarks (0.1.11: optional three-wave veteran encounters `lotc_ashen_siege` and `fod_relay_breach`, calibrated with `npm run benchmark:encounters`).
- [x] Add wave-aware encounter analytics, per-enemy AI diagnostics, difficulty consistency distributions and advanced benchmark comparisons (0.1.11 working increment).
- [x] Implement and audit executable LOTC/FOD passive handlers with regression coverage
- [x] Set an initial Ren passive Fire bonus coefficient (20% MPow) pending future balance tuning
- [ ] Decide whether to keep `tacticalMark` and `retaliation` mechanics
- [x] Build seeded headless profile simulation and analysis tools
- [x] Fill in `ROLE_PRIORITY` in `ai/targeting.js` for profile-authored roles
- [x] Split `core/battle.js` orchestration into focused modules and inject the content loaders
- [x] Make named sides and the stat set configurable while preserving ally/enemy compatibility
- [ ] Add independent multi-side hostility, targeting and victory rules (free-for-all), if needed
- [ ] Support replacing the canonical HP/MP/ATK/MPow/DEF/RES/SPD stat semantics, if needed
