# Integration Contracts

This document records the current integration boundaries and the capabilities that are not yet implemented. It is intentionally explicit about save-state and plugin limitations.

## 1. Runtime portability

- The Node-side engine and tooling use CommonJS and require Node.js 18.17 or newer.
- Browser presentation code uses browser ES modules, but it is currently served by the Node HTTP adapter under `adapters/browser/`.
- The package-root API is a Node/CommonJS entry point. A standalone browser bundle, worker runtime, Deno/Bun guarantee, or non-Node host distribution is not currently provided.
- New hosts should integrate through application composition and the explicit ports below instead of importing terminal/browser implementations into the engine.

## 2. Content profile contract

A profile is an application-registered definition with `id`, `name`, `description`, `characterIds`, `listCharacters()`, `createActor(id, side)` and `createBattle(options)`. Skill/effect/passive/summon declarations and enemy policy references are validated through `content/contracts/` when the profile is registered and when a profile battle is composed.

Profile registration is process-local. The application profile registry is not a persistent plugin catalog and does not discover packages or files automatically.

## 3. Runtime ports

### Content port

The low-level `createBattle` factory expects a complete `contentPort`:

- `encounters`, `playableFactions` and `enemyPolicies` objects.
- `validateEncounterData`, `createEncounterWaveEnemies`, `createEncounterReinforcements`, `createPlayableRoster` and `createSkills` functions.
- Optional `getCharacterPreview(actor)` function.

The profile factories build this object from profile-owned content. New integrations should pass `contentPort`, not the historical `content` alias.

### Presentation port

A `presentationPort` provides `ask`, `close`, `showParty`, `showStatus`, `createBattleMenu`, `createDeploymentSelector` and `log`. The terminal and headless implementations are adapters; new UI hosts should implement this contract rather than importing presentation internals into Combat Core.

### Event port

An `eventPort` provides synchronous `emit(type, payload)`, `on(type, handler)` and `onAny(handler)`. Event payloads should remain plain structured-clone-compatible data. Handler exceptions currently propagate to the emitter.

### RNG port

An `rngPort` provides `createState(seed)` and `nextFloat(state)`. Reproducible integrations must keep state serializable and avoid hidden/global random sources.

## 4. Persistence and replay

There is no supported durable save-game or restore API yet. The exposed `battle.state` is mutable runtime state and is not a versioned persistence schema. Do not serialize it as a long-lived save file or assume that loading it in a later engine version is supported.

The engine does support seeded randomness and structured event recording when a recording event bus is injected. This can support diagnostics and replay-oriented workflows, but an event history is not, by itself, a complete authoritative save file: it does not promise to contain every input needed to reconstruct all external decisions or adapter state.

Until a versioned snapshot contract exists:

- Persist application-owned scenario/configuration inputs separately.
- Record the engine version, profile ID, seed and relevant content version/hash alongside experiment/event data.
- Treat event names and payloads as an integration contract; expect additive evolution and validate imported recordings.
- Do not rely on the object shape of `battle.state` as a stable on-disk format.

## 5. Plugin and extension model

There is no general plugin loader, package discovery mechanism, sandbox, permission model, hot-reload lifecycle or plugin manager in the engine. The current extension model consists of:

- Registering a validated profile in the current process.
- Supplying profile-owned content and declared handler names.
- Injecting content, presentation, event and RNG ports.
- Supplying controllers and additional supported handler factories through profile/application composition.

Extensions execute as trusted JavaScript in the host process. Registration does not isolate code or prevent a profile from mutating its own objects. Applications that load third-party profiles must manage provenance, trust and lifecycle outside the engine.

## 6. Future work, not current guarantees

A future persistence milestone would need a versioned snapshot schema, migrations, restore validation and deterministic replay rules for external decisions. A future plugin milestone would need manifests, dependency/version constraints, handler namespaces, lifecycle cleanup, trust boundaries and failure isolation. A future portability milestone would need a runtime-neutral core build and host-specific adapters. None of those capabilities should be inferred from the current ports alone.
