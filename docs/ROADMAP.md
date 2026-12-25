# Roadmap

## Architecture foundation

- [x] Document target boundaries for Domain, Combat Core, Content, Adapters and Tooling.
- [x] Restructure user-facing and contributor documentation around project workflows.
- [x] Add automated dependency-boundary checks before moving modules.
- [x] Extract actor construction and faction-affinity validation/resolution into `domain/`, preserving compatibility paths.
- [x] Extract and centralize canonical stat definitions and damage-identity metadata into `domain/`.
- [x] Consolidate canonical battle orchestration, reusable mechanics and AI under `combat-core/`; preserve `core/`, `systems/` and `ai/` compatibility facades.
- [x] Split the mixed shared runtime into effect, passive and summon handler modules, retaining a compatibility facade.
- [x] Move LOTC passive implementations into the LOTC profile; keep the previous shared import path as a compatibility facade.
- [x] Extract actor-ID-specific targeting, damage, healing, regeneration and elemental-cycle rules from shared handlers into LOTC-owned effect-rule registrations.
- [x] Move LOTC actor-specific effect behavior into profile-owned registrations and isolate generic shared execution.
- [x] Move LOTC summon activation handlers into profile-owned registrations and isolate generic summon lifecycle timing under `systems/summons/`.
- [x] Introduce injected RNG and event ports at the battle composition root, retaining the legacy `events` option.
- [x] Define and validate the battle content port; preserve the legacy `content` option.
- [x] Define the presentation port for prompts, logs and status display; preserve the legacy `ui` option while accepting `presentationPort`.
- [x] Add an application composition root used by browser and simulation entry points to invoke profile battle factories. Profile-specific factory assembly now lives under `application/profiles/`; content modules retain compatibility aliases.
- [x] Isolate built-in LOTC/FOD profiles from global legacy skill/faction registries; move reusable content registries and shared examples under `content/`, retaining compatibility imports.
- [x] Move terminal and browser implementations under `adapters/` (legacy `ui/` paths retained for compatibility).
- [x] Move simulator, replay, benchmark, validation and asset tooling under `tooling/` (legacy launchers and npm command strings retained).
- [x] Move shared event vocabulary and message formatting into runtime primitives so systems and AI no longer depend on core compatibility paths.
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
- The Phase B–F architecture milestone is tracked for v0.1.13; keep the package at 0.1.12 during development until the milestone is ready for release.
