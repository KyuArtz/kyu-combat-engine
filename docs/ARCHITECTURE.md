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
| **Adapters** | Browser/headless I/O, reusable terminal presentation, HTTP routes, input translation, presentation and external runtime integration. | Ownership of combat rules or duplicated damage/turn logic. |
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
| `combat-core/` | Canonical battle orchestration, state, turns, skill interpretation, events, AI policies and reusable combat mechanics. | Combat Core; implementation is grouped under `core/`, `systems/` and `ai/` subdirectories. |
| `core/`, `systems/`, `ai/` | Legacy per-module compatibility facades forwarding to `combat-core/`. The `core/battle.js` facade additionally supplies the historical default content adapter for direct callers. | Retain through the compatibility period; new production imports use `combat-core/`. |
| `domain/` | Canonical actor construction and faction-affinity validation/resolution. | Domain; expand with stat/value definitions. |
| `characters/` | Legacy roster, skill and enemy APIs for direct historical callers; actor factory path is a compatibility facade. Built-in profile composition no longer reads or mutates the global skill/faction registries. | Keep as a compatibility layer; canonical authored profile content lives under `content/`. |
| `data/` | Legacy global enemy/skill/encounter registries plus a compatibility path for shared training fixtures. | Keep registry APIs for legacy callers; canonical reusable content lives under `content/shared/`. |
| `content/` | LOTC/FOD profile definitions, shared content bundles, authored-content registry helper, contracts and enemy-content factories. | Canonical owner for authored profile/shared content; registration and composition live in `application/`. |
| `application/` | Profile battle composition and registry, composition root and compatibility adapter. | Application boundary; discovers/registers content profiles and wires Content, Combat Core and Adapters. |
| `content/registries/` | Generic keyed registry helper used by legacy content catalog APIs. | Content; Combat Core retains only runtime handler registries. |
| `content/contracts/` | Profile-level validation for declarative skills, shared-action operations, handler declarations and enemy policies. | Content boundary; invoked by profile registration and application composition. |
| `ui/` | Legacy terminal/browser compatibility paths and source-inspection fixtures. | `adapters/` (canonical implementations). |
| `simulator/` | Legacy import/CLI compatibility launchers. | `tooling/simulator/`. |
| `scripts/` | Legacy CLI compatibility launchers. | `tooling/scripts/`. |
| `test/`, `testkit/` | Regression suite and test-facing compatibility helpers. | Tooling; canonical reusable headless/synthetic helpers live in `tooling/simulator/`. |
| `api/index.js` | Deliberate CommonJS package-root API. | Supported programmatic entry point. |
| `index.js` | Historical diagnostic/simulation helper re-exports; direct execution opens the browser Combat Lab. | Compatibility module available through `./legacy`; not the supported programmatic API. |

## 4. Current composition

- `combat-core/core/battle.js` is the canonical battle composition root. It assembles state, RNG/event/content/presentation ports, controllers, turn runner and encounter flow without importing profile content. `application/compositionRoot.js` and `application/profiles/` own profile-specific assembly. The legacy `core/battle.js` facade injects the historical default content adapter for direct callers that omit a content port.
- `combat-core/core/turnEngine.js` and `combat-core/core/turnRunner.js` execute rounds and actor turns. `runtime/decisionView.js` provides the read-only decision-view contract; `runtime/incomingPressureTelemetry.js` provides its shared telemetry primitive. `core/turnView.js` and `core/incomingPressureTelemetry.js` remain compatibility facades.
- `combat-core/systems/` contains reusable mechanics. Effects, passives and summons dispatch through registries. `combat-core/systems/summons/lifecycle.js` owns summon activation timing, owner-turn duration, expiry, owner-defeat dismissal and destruction reactions; passive runtime delegates those operations while retaining passive event orchestration. `combat-core/ai/` owns enemy action selection and targeting policy execution.
- `content/profiles/` and `content/lotc/` contain profile definitions. `application/profiles/index.js` owns process-local discovery/registration; `content/profiles/index.js` is a compatibility facade. Each profile supplies actor creation, its own playable-roster/faction factories, declarative skill sets and enemy-content bundle, plus its application-owned battle factory. Browser and batch simulation invoke these through `application/compositionRoot.js`. Built-in profile imports do not mutate legacy character/skill registries.
- `content/shared/runtime.js` is now a compatibility facade over focused effect, passive and summon handler modules. Effect execution is profile-neutral and receives optional `profileEffectRules`; LOTC character-specific targeting, damage, healing, regeneration, elemental-cycle and flashpoint behavior lives in `content/lotc/effectRules.js`. LOTC passive event handlers live in `content/lotc/passives.js`; FOD passives remain in `content/fod/passives.js`. The shared passive path is a compatibility facade, not a shared implementation. LOTC summon activations live in `content/lotc/summons.js`; `content/shared/summonHandlers.js` retains only the legacy factory alias. Shared training actors and the `basicOnly` fallback policy are canonical under `content/shared/`; the former training-actor `data/` path remains a compatibility re-export.
- `combat-core/core/ports/presentationPort.js` validates prompts, menus, logging and status-display capabilities. The historical `ui` / `output` options are adapted to this port; callers may inject `presentationPort` directly. `adapters/presentation/headless.js` provides a headless implementation, while `core/headlessUI.js` remains a compatibility facade. `adapters/terminal/` contains a reusable terminal presentation adapter (not a built-in game launcher) and `adapters/browser/` owns the browser server/client and assets. Historical `ui/` paths remain compatibility copies/facades for callers and source-based legacy tests.
- `tooling/simulator/` consumes profiles and battle factories for deterministic analysis and replay. Historical `simulator/` paths forward to canonical tooling modules. `tooling/scripts/` owns verification and portrait asset workflows; historical `scripts/` commands remain launchers.

## 5. Dependency rules

1. Domain imports only domain code and language/runtime primitives. This is now enforced for `domain/` by the architecture test.
2. Combat Core imports domain and combat-core modules; never adapters or tooling.
3. Content imports domain and explicit combat extension contracts; never adapters or simulator code.
4. Adapters call application/profile factories and translate I/O. They do not implement damage, turn order or status rules.
5. Tooling calls the same public factories as applications. Production modules never import tests or test fixtures.
6. Cross-profile sharing is explicit. LOTC and FOD definitions remain isolated; shared mechanics do not contain profile-ID conditionals.
7. Registries are composition-time extension points, not a reason for arbitrary modules to import one another. Authored-content registries belong under `content/`; effect/passive/summon handler registries belong with their runtime mechanics under `combat-core/systems/`.
8. Compatibility wrappers may preserve old paths during moves, but new code uses canonical paths. Built-in profile imports must not write to process-wide legacy registries.

## 6. Boundary pressure points found in the current baseline

- `content/shared/runtime.js` remains as a compatibility facade. Its implementation has been separated into `content/shared/effectHandlers.js`, `passiveHandlers.js` and `summonHandlers.js`; LOTC and FOD passive implementations are profile-owned; actor-specific effect rules and LOTC summon activations are provided through profile-owned registrations. Generic summon lifecycle timing is isolated in `systems/summons/lifecycle.js`.
- `api/index.js` is the small supported package API. `npm start` launches the browser Combat Lab; `index.js` remains a historical diagnostic facade and also opens the browser app when run directly. The dedicated LOTC terminal gameplay launchers were retired in Phase G; the generic terminal presentation adapter remains available for integrations.
- `characters/` and `data/` retain legacy global extension registries and entry points for direct historical callers. Built-in LOTC/FOD application composition supplies profile-owned skills, rosters, factions, enemies, policies and encounters; it does not consume those globals. Their retirement is governed by `docs/COMPATIBILITY.md`.
- Shared synthetic actors and the deterministic headless runner are canonical under `tooling/simulator/`; `testkit/` retains test-facing compatibility exports, and production tooling no longer imports test fixtures.
- Profile-specific battle factories are now implemented under `application/profiles/`; content profile modules expose compatibility aliases. The canonical Combat Core requires explicit content-port injection. A legacy `core/battle.js` facade supplies the default content adapter for direct historical callers.
- The supported package API is `api/index.js`; the package remains private. Public entry points, versioning limits and migration rules are documented in `docs/API_REFERENCE.md` and `docs/COMPATIBILITY.md`.
- Runtime requirements remain Node.js 18.17+ on the server side. Durable save/restore, a plugin loader/sandbox and a standalone non-Node engine build are not currently provided; see `docs/INTEGRATION_CONTRACTS.md`.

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
- [x] Extract canonical stat definitions and damage-identity metadata; then assess status/effect value concepts for domain ownership.
- [ ] Separate remaining profile-authored data from engine-owned domain rules.
  - Developer decision pending. Revisit the remaining ownership questions before changing the boundaries.

### Phase C — Combat Core consolidation

- [x] Split the mixed shared runtime by effect, passive and summon handler family.
- [x] Move LOTC character passive event implementations into `content/lotc/passives.js`; retain the old shared path as a compatibility facade.
- [x] Extract actor-specific effect targeting, damage, healing and effect-triggered special rules into profile-owned registrations.
- [x] Keep `content/shared/runtime.js` as a compatibility facade and move profile composition to focused imports.
- [x] Add regression coverage proving the compatibility facade preserves the handler exports.
- [x] Move LOTC actor-ID-specific effect branches into `content/lotc/effectRules.js`; shared effect execution now calls profile rule hooks and contains no character-ID branches.
- [x] Move LOTC summon activation handlers into `content/lotc/summons.js`, retaining the old shared factory name as a compatibility alias.
- [x] Extract summon activation timing, owner-turn duration, expiry, owner-defeat dismissal and destruction reactions into `systems/summons/lifecycle.js`; passive runtime now delegates summon lifecycle operations.
- [x] Introduce validated RNG and event ports through battle composition.
- [x] Define and inject a validated content port for encounter, roster, skill and enemy-policy capabilities; preserve the legacy `content` option.
- [x] Define and inject a presentation port for prompts, logs and status display.
- [x] Move profile assembly into an application composition root so Combat Core no longer owns default profile loading.
- [x] Audit and invert `systems/` and AI imports so mechanics and policies no longer depend on core orchestration utilities.
- [x] Consolidate canonical battle orchestration, mechanics and AI implementations under `combat-core/`; retain legacy `core/`, `systems/` and `ai/` module facades.
- [x] Remove the default profile-content adapter dependency from canonical Combat Core; keep the historical direct-call behavior in an application-level compatibility facade.

### Phase D — Content composition

- [x] Keep LOTC/FOD profile skill sets, passive data, summon handler declarations, enemies and policies under `content/`.
- [x] Move profile assembly into an application composition root wiring content to Combat Core and runtime adapters.
- [x] Formalize skill/effect, passive subscription, summon handler and enemy-policy contracts in `content/contracts/` while reusing the existing declarative skill and enemy-policy validators.
- [x] Validate profile contracts during profile registration and again at application composition; surface contract failures through profile validation.
- [x] Keep LOTC and FOD skill content and handler declarations independent; custom handlers are declared by the owning profile.
- [x] Move the generic authored-content registry helper out of Combat Core; retain its historical import paths as facades.
- [x] Move shared training actors and the reusable `basicOnly` enemy policy under `content/shared/`; retain the former training-actor and enemy-policy `data/` paths as facades.
- [x] Remove built-in LOTC skill/faction registration side effects. LOTC and FOD inject their own skill sets, playable roster factories and faction lists through their battle content ports.
- [x] Audit remaining global enemy, skill, encounter and faction registries. They remain supported as legacy extension points for direct `core/battle.js` callers, but built-in profile composition no longer depends on them; any removal requires the Phase F deprecation policy.
- [x] Audit the remaining legacy shared-content paths and retain only compatibility entry points where old imports are still supported.

### Phase E — Adapters and Tooling

- [x] Keep terminal and browser adapter implementations under `adapters/`; retain the historical `ui/` paths as compatibility assets/facades.
- [x] Move LOTC terminal startup into an application-owned launcher and route the former `npm run lotc` command through it (the gameplay interface was subsequently retired in Phase G).
- [x] Route simulator, replay, benchmark, profile-validation, experiment and portrait npm commands directly to canonical `tooling/` implementations.
- [x] Keep legacy `simulator/` and `scripts/` import/CLI paths as compatibility launchers; no production module imports them.
- [x] Move the reusable headless battle runner and synthetic actor builders into `tooling/simulator/`; keep `testkit/` as test-facing compatibility exports.
- [x] Remove the terminal adapter's dependency on the legacy global character registry; inject profile-owned preview data through the content port.
- [x] Retain the historical `ui/web/` static-file mirror during the compatibility window; its legacy server launcher forwards to `adapters/browser/`.

### Phase F — Public API and cleanup

- Replace broad root exports with a deliberate API surface.
- [x] Define the package-root public API and move profile discovery/registration into the application layer.
- [x] Document the legacy path inventory, compatibility tests and deprecation/removal gates.
- [x] Review runtime portability, persistence and plugin limits; record unsupported capabilities explicitly.
- [ ] Remove compatibility wrappers and the copied `ui/web/` static mirror only after the v0.1.13 compatibility cycle and a fresh repository-wide consumer audit (earliest planned window: v0.2.0).
  - Developer decision pending. Removal and its timing remain undecided.

### Phase G — Browser-first application and engine stabilization

- [x] Retire the interactive LOTC terminal battle command and its dedicated launchers.
- [x] Make `npm start` and direct `node index.js` launch the browser Combat Lab.
- [x] Preserve stress, replay, benchmark, experiment, comparison and profile-validation CLI workflows.
- [x] Update package scripts, tests and user/contributor documentation for the browser-first entry point.
- [x] Use in-process CommonJS syntax parsing, explicit browser-module checks and serialized regression tests to keep verification reliable.
- [x] Re-run combat health/shield and healing regressions, plus incapacitation, summon lifecycle and status-effect tests. A seeded Floribeth encounter exercised shield, healing and incoming-damage paths without reproducing a persistent engine-state fault.
- [x] Validate LOTC/FOD starter and veteran three-wave encounters with 10 seeded simulations per scenario (40 battles total, seeds 62000–62009; no failed simulations).
- [x] Smoke-check the browser entry page, active profile, character roster and profile-validation API.
- [ ] Complete visual browser review of combat cards/animations and final v0.1.13 release sign-off before changing the package version.

## 8. Compatibility and non-goals

- Preserve JavaScript and CommonJS on the Node side; TypeScript migration is not part of this plan.
- Preserve combat rules, profile isolation, event behavior, replay determinism and UI behavior during structural moves.
- `HP`, `MP`, `ATK`, `MPow`, `DEF`, `RES` and `SPD` remain the current canonical stat semantics. Configurable stat sets extend validation; they do not replace these meanings.
- Tactical Mark and Retaliation are not part of the old roster content, but their engine mechanics are not removed globally by that roster decision.

## 9. Verification gates

```bash
npm run check:syntax
npm test
npm run validate:profiles
npm run verify
```

For changes affecting seeded behavior, compare deterministic replay/benchmark output and report expected RNG/event-trace changes explicitly.


## Runtime ports (Phase C progress)

The battle composition root accepts injected runtime ports:

- `contentPort`: a validated object containing `encounters`, `validateEncounterData`, `createEncounterWaveEnemies`, `createEncounterReinforcements`, `createPlayableRoster`, `playableFactions`, `createSkills` and `enemyPolicies`; optional `getCharacterPreview(actor)` supplies profile-owned character details to presentation adapters that render roster previews. Profile wrappers compose their own content into this contract. The legacy `content` option remains supported; partial legacy overrides are merged over the compatibility defaults. Passing distinct `contentPort` and `content` objects is rejected.
- `rngPort`: `createState(seed)` and `nextFloat(state)`. The default implementation delegates to `core/rng.js` and stores only serializable RNG state on the battle. Custom implementations must preserve snapshot/replay requirements if they expect those workflows to remain deterministic.
- `eventPort`: synchronous `emit(type, payload)`, `on(type, handler)` and `onAny(handler)`. The default implementation is the existing in-process event bus. Event payload validation and the combat event vocabulary remain engine-owned.

`createBattle({ rngPort, eventPort })` is the canonical injection form. The former `events` option remains a compatibility alias for `eventPort`; passing two different objects is rejected. The returned battle exposes `events` for compatibility and `ports` for inspection, including the resolved content port. The RNG port is also used when constructing battle state and by the battle's random callback, so mechanics do not select a global generator.


### Shared runtime contracts

The serializable combat event vocabulary/dispatcher helper and skill-message template formatter live under `runtime/`. They are shared runtime primitives used by the combat core, systems and AI. The former `core/combatEvents.js` and `core/skillMessages.js` paths remain compatibility facades; systems and AI must import the canonical `runtime/` modules rather than depend on core implementation paths.


## Canonical domain and tooling boundaries

- `domain/stats/statDefinitions.js` owns the baseline HP/MP/ATK/MPow/DEF/RES/SPD vocabulary and optional enemy combat stat keys. Profile extensions remain allowed; the catalog does not make the stat set closed.
- `domain/stats/damageIdentities.js` distinguishes Physical damage from known mastery damage identities. Physical remains the baseline ATK identity; mastery identities are separate. The catalog is descriptive and does not reject profile-defined custom identities.
- `runtime/decisionView.js` owns the plain-data decision view consumed by controllers and AI. `runtime/incomingPressureTelemetry.js` owns the shared telemetry primitive. The former `core/` paths are compatibility facades; runtime contracts no longer import core.
- `tooling/simulator/` and `tooling/scripts/` are the canonical implementation locations. Existing npm command strings and legacy `simulator/` / `scripts/` import paths continue to work through launchers.
- `adapters/terminal/` remains a reusable presentation adapter for integrations; `adapters/browser/` owns the built-in gameplay UI. Legacy `ui/` paths are retained during the compatibility period.


## Canonical Combat Core namespace

`combat-core/` is the canonical physical namespace for battle orchestration, reusable combat mechanics and enemy decision policies:

- `combat-core/core/` — battle lifecycle, state, turn execution, action resolution, ports and orchestration.
- `combat-core/systems/` — reusable damage, status, shield, cooldown, formation, effect, passive, summon and readiness mechanics.
- `combat-core/ai/` — enemy action selection and targeting policies.

The canonical Combat Core imports Domain and Runtime contracts, plus its own internal modules. It does not import Content, Adapters or Tooling. Profile content is supplied through the validated `contentPort`. The legacy `core/battle.js` entry point preserves historical direct-call behavior by injecting the default compatibility content port; new application code should use `application/profiles/` and explicit content-port composition. Legacy `core/`, `systems/` and `ai/` files are thin compatibility facades and must not be used by new production imports.
