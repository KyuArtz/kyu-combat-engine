# Roadmap

- [x] Add LOTC and FOD content profiles with actor factories and validated skill kits for 34 playable characters
- [x] Add profile-authored enemies, enemy skills, AI policies and encounters; LOTC and FOD have isolated two-wave starter encounters with reinforcements.
- [ ] Expand profile encounter rosters and calibrate difficulty using seeded profile benchmarks.
- [ ] Write real passive handlers as kits need them
- [ ] Decide whether to keep `tacticalMark` and `retaliation` mechanics
- [x] Build seeded headless profile simulation and analysis tools
- [x] Fill in `ROLE_PRIORITY` in `ai/targeting.js` for profile-authored roles
- [x] Split `core/battle.js` orchestration into focused modules and inject the content loaders
- [x] Make named sides and the stat set configurable while preserving ally/enemy compatibility
- [ ] Add independent multi-side hostility, targeting and victory rules (free-for-all), if needed
- [ ] Support replacing the canonical HP/MP/ATK/MPow/DEF/RES/SPD stat semantics, if needed
