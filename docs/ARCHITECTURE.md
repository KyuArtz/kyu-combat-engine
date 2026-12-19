# Architecture

This document records the current 0.1.12 implementation and the intended long-term architecture. The codebase is transitional: several boundaries already exist, but folder names and dependency directions are not yet consistently enforced.

## 1. Goals

The engine should remain content-neutral, deterministic, adapter-driven, extensible, testable and portable. Combat rules must not branch on LOTC/FOD IDs. Terminal, browser, headless and future integrations should use the same battle/application contracts. Seeded battles should reproduce for fixed rules, content and decisions.

## 2. Target logical boundaries

| Boundary | Owns | Must not depend on |
|---|---|---|
| **Domain** | Actor/side concepts, stat definitions, damage identities, statuses, effect/passive concepts, combat value rules and domain events. | Battle orchestration, profile content, UI, filesystem, CLI, simulator. |
| **Combat Core** | Battle lifecycle, turn scheduling, action resolution, formation, targeting coordination, RNG port, skill interpretation, event publication and battle state. | Browser/terminal UI, CLI/benchmark tooling, concrete LOTC/FOD data. |
| **Content** | Profile data, characters, skills, passives, enemies, AI policies, encounters and profile composition. | UI implementations, CLI handlers, simulator internals and browser server. |
| **Adapters** | Terminal/browser/headless I/O, HTTP routes, input translation, presentation and external runtime integration. | Ownership of combat rules or duplicated damage/turn logic. |
| **Tooling** | Test harnesses, stress runners, benchmarks, replay CLI, experiment import/export, validation and asset scripts. | Being imported by domain/combat/content production modules. |

Intended composition:

```text
Domain
  ↑
Combat Core
  ↑
Content Composition
  ↑
Application Ports
  ├── Adapters (terminal, browser, headless)
  └── Tooling (tests, simulator, validation, assets)
```

The arrows describe dependency direction: higher-level composition depends on lower-level contracts. Content and combat core meet through explicit contracts and injected loaders/handlers; generic combat rules do not depend on concrete profile data.

## 3. Current physical layout and destination

| Current path | Current responsibility | Long-term owner |
|---|---|---|
| `core/` | Battle composition, state, turns, skill interpretation, events, reports and validation. | Combat Core, with domain concepts extracted where appropriate. |
| `systems/` | Damage, statuses, shields, cooldowns, readiness, formation, effects, passives and summons. | Split between Domain and Combat Core by rule ownership. |
| `ai/` | Enemy action selection and target scoring. | Combat Core policy mechanism; profile-authored policy data stays in Content. |
| `domain/` | Canonical actor construction and faction-affinity validation/resolution. | Domain; expand with stat/value definitions. |
| `characters/` | Shared roster/skill registries and legacy shared character data; actor factory path is a compatibility facade. | Content registries/data. |
| `data/` | Shared training fixtures and legacy/global enemy/encounter registries. | Content for shared catalogs; Tooling for test-only fixtures. |
| `content/` | LOTC/FOD profiles, profile registry, shared content runtime and enemy-content factory. | Content, with composition moved to an application composition root. |
| `ui/` | Terminal UI, browser server/client and presentation. | Adapters. |
| `simulator/` | Batch, stress, benchmark, replay, analytics and experiment workflows. | Tooling. |
| `scripts/` | Verification and portrait asset scripts. | Tooling. |
| `test/`, `testkit/` | Regression suite and test factories. | Tooling. |
| `index.js` | Terminal startup plus broad simulator re-exports. | Thin executable entry point and deliberate public API module. |

## 4. Current composition

- `core/battle.js` is the battle composition root. It assembles state, events, content loaders, controllers, turn runner and encounter flow. Supporting modules include `battleConfig.js`, `battleContent.js`, `battlePartySetup.js`, `battleEncounterFlow.js` and `battleDamage.js`.
- `core/turnEngine.js` and `core/turnRunner.js` execute rounds and actor turns. `core/turnView.js` provides the read-only decision view.
- `systems/` contains reusable mechanics. Effects, passives and summons dispatch through registries.
- `content/profiles/` registers LOTC and FOD profile objects. Each profile supplies actor and battle factories plus its own enemy-content bundle.
- `content/shared/runtime.js` currently contains a large mixed effect/passive/summon runtime. Split it by mechanic family and capability, not arbitrary line count.
- `ui/terminal.js` implements the UI contract; `ui/web/server.js` hosts the browser app and HTTP API.
- `simulator/` consumes profiles and battle factories for deterministic analysis and replay.

## 5. Dependency rules

1. Domain imports only domain code and language/runtime primitives. This is now enforced for `domain/` by the architecture test.
2. Combat Core imports domain and combat-core modules; never adapters or tooling.
3. Content imports domain and explicit combat extension contracts; never adapters or simulator code.
4. Adapters call application/profile factories and translate I/O. They do not implement damage, turn order or status rules.
5. Tooling calls the same public factories as applications. Production modules never import tests or test fixtures.
6. Cross-profile sharing is explicit. LOTC and FOD definitions remain isolated; shared mechanics do not contain profile-ID conditionals.
7. Registries are composition-time extension points, not a reason for arbitrary modules to import one another.
8. Compatibility wrappers may preserve old paths during moves, but new code uses canonical paths.

## 6. Boundary pressure points found in the current baseline

- `content/shared/runtime.js` is a large mixed effect/passive/summon module and contains actor-ID-specific content behavior. Separate genuinely shared mechanics from profile-specific handlers.
- `content/lotc/launch.js` imports the terminal adapter; an application entry point currently lives inside the content tree.
- `index.js` combines terminal startup and simulator re-exports instead of exposing a small intentional public API.
- `characters/`, `data/`, `core/`, `systems/` and `ai/` still divide many concepts by historical folder rather than domain ownership. Actor construction and faction-affinity validation/resolution have now moved to `domain/`; legacy import paths re-export the canonical modules.
- `simulator/` imports `testkit/` for headless setup; decide whether these helpers are reusable tooling or testing support.
- `content/profiles/fod.js` selects a headless UI default directly. Profile composition should eventually receive adapters from an application composition root.
- There is no dedicated public API stability policy. The package is private.

## 7. Migration sequence

Do not move the entire repository in one change. Each phase preserves behavior and keeps compatibility entry points until callers migrate.

### Phase A — Document and enforce boundaries

- Establish the architecture map and User Guide, API Reference, Content Authoring and Development Guide.
- Add automated dependency-boundary checks before moving modules.
- Identify public entry points and mark internal modules as implementation details.

### Phase B — Domain extraction

- [x] Move actor construction to `domain/actors/actorFactory.js`.
- [x] Move faction-affinity validation and resolution to `domain/affinities/factionAffinities.js`.
- [x] Keep `characters/actorFactory.js` and `systems/factionAffinities.js` as compatibility facades; migrate production imports to canonical domain paths.
- [x] Enforce that domain modules do not import higher-level application, content, adapter or tooling layers.
- [ ] Extract canonical stat definitions and damage-identity metadata; then assess status/effect value concepts for domain ownership.
- [ ] Separate remaining profile-authored data from engine-owned domain rules.

### Phase C — Combat Core consolidation

- Consolidate battle orchestration, turn/action lifecycle, AI coordination and combat systems under a dedicated Combat Core boundary.
- Split the shared content runtime into mechanic-focused shared handlers and profile-specific behavior.
- Introduce explicit ports for RNG, event publishing, content loading and presentation.

### Phase D — Content composition

- Keep LOTC/FOD and future profiles under `content/`.
- Move profile assembly into a composition root wiring content to combat core and adapters.
- Remove profile-specific behavior from shared engine mechanics.

### Phase E — Adapters and Tooling

- Move terminal and browser implementations under `adapters/`.
- Move simulator, replay, benchmark, validation and asset workflows under `tooling/`.
- Keep existing npm commands and import paths working through thin compatibility launchers where required.

### Phase F — Public API and cleanup

- Replace broad root exports with a deliberate API surface.
- Remove compatibility wrappers only after a documented deprecation period and repository-wide import audit.
- Revisit portability, persistence and plugin contracts after boundaries are stable.

## 8. Compatibility and non-goals

- Preserve JavaScript and CommonJS on the Node side; TypeScript migration is not part of this plan.
- Preserve combat rules, profile isolation, event behavior, replay determinism and UI behavior during structural moves.
- `HP`, `MP`, `ATK`, `MPow`, `DEF`, `RES` and `SPD` remain the current canonical stat semantics. Configurable stat sets extend validation; they do not replace these meanings.
- Named sides currently map to ally/enemy allegiances; independent free-for-all hostility is not implemented.
- Tactical Mark and Retaliation are not part of the old roster content, but their engine mechanics are not removed globally by that roster decision.

## 9. Verification gates

```bash
npm run check:syntax
npm test
npm run validate:profiles
npm run verify
```

For changes affecting seeded behavior, compare deterministic replay/benchmark output and report expected RNG/event-trace changes explicitly.
