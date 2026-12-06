# Roadmap

- [x] Add LOTC and FOD content profiles with actor factories and validated skill kits for 34 playable characters
- [ ] Add profile-authored enemies, enemy skills, AI policies and encounters. Current profile battles use shared training opponents by default.
- [ ] Write real passive handlers as kits need them
- [ ] Decide whether to keep `tacticalMark` and `retaliation` mechanics
- [x] Build seeded headless profile simulation and analysis tools
- [ ] Fill in `ROLE_PRIORITY` in `ai/targeting.js` once roles exist
- [x] Split `core/battle.js` orchestration into focused modules and inject the content loaders
- [x] Make named sides and the stat set configurable while preserving ally/enemy compatibility
- [ ] Add independent multi-side hostility, targeting and victory rules (free-for-all), if needed
- [ ] Support replacing the canonical HP/MP/ATK/MPow/DEF/RES/SPD stat semantics, if needed
