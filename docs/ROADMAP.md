# Roadmap

## Architecture foundation

- [x] Document target boundaries for Domain, Combat Core, Content, Adapters and Tooling.
- [x] Restructure user-facing and contributor documentation around project workflows.
- [x] Add automated dependency-boundary checks before moving modules.
- [x] Extract actor construction and faction-affinity validation/resolution into `domain/`, preserving compatibility paths.
- [ ] Extract and centralize canonical stat definitions and damage-identity metadata into `domain/`.
- [ ] Consolidate combat orchestration and mechanics under a dedicated Combat Core boundary.
- [ ] Split shared content runtime into mechanic-focused shared handlers and profile-specific behavior.
- [ ] Move profile assembly to an application composition root; keep content independent of UI adapters.
- [ ] Move terminal and browser implementations under `adapters/`.
- [ ] Move simulator, replay, benchmark, validation and asset tooling under `tooling/`.
- [ ] Define a small supported public API and deprecation policy for legacy import paths.

## Engine and content

- [x] Add LOTC and FOD profiles with isolated character, skill, enemy, AI and encounter data.
- [x] Add role-aware enemy targeting and profile-authored AI policies.
- [x] Add profile validation and seeded headless simulation tools.
- [x] Add three-wave default combat trials for both profiles (3v5, 3v4, 3v3).
- [x] Add optional three-wave veteran encounters with reinforcement groups.
- [x] Add wave-aware analytics, replay, benchmark comparisons and experiment portability.
- [ ] Continue expanding/balancing content after architecture boundaries are stable.

## Deferred / conditional

- [ ] Independent multi-side hostility, targeting and victory rules, if required.
- [ ] Replacing canonical HP/MP/ATK/MPow/DEF/RES/SPD semantics, if required.
- [ ] Revisit runtime portability and non-Node hosts after domain and adapter boundaries are established.

## Project decisions

- Keep the project in JavaScript; no TypeScript migration is planned.
- Tactical Mark and Retaliation were removed from the old roster only. Do not interpret that as a request to delete their engine mechanics globally.
- Keep version `0.1.12` until a version increment is explicitly requested.
