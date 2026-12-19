# API Reference

This describes the supported programmatic entry points visible in the 0.1.12 codebase. Internal modules are implementation details unless explicitly documented otherwise.

## 1. Package entry point

`index.js` is the CommonJS package/CLI entry point. When executed directly it starts the terminal application. It also re-exports selected stress, balance analytics, composition, role-coverage and statistical-analysis helpers from `simulator/`. The package is private and has no formal semver stability guarantee.

## 2. Content profiles

```js
const { loadProfile, listProfiles } = require("./content/profiles");
const profile = loadProfile("lotc"); // or "fod"
console.log(listProfiles());
```

A profile exposes:

| Member | Purpose |
|---|---|
| `id`, `name`, `description` | Profile identity and display metadata. |
| `characterIds` | IDs of playable characters in the profile. |
| `listCharacters()` | User-facing character summaries. |
| `createActor(id, side?)` | Create a fresh actor instance. |
| `createBattle(options?)` | Create a battle with profile content installed. |
| `skillSets` | Profile-authored skill-set definitions. |
| `enemyContent` | Profile-scoped enemy, skill, AI and encounter content. |

Profile registration is process-global; duplicate IDs are rejected.

## 3. Creating a battle

```js
const { createBattle } = require("./core/battle");
const battle = createBattle({ ui, seed: 12345, maxActive: 3, maxTurns: 180 });
```

The returned object exposes `run()`, `close()`, mutable `state`, `events`, and the battle-scoped `dealDamage(...)` operation. `createBattle()` is the lower-level engine factory. For LOTC/FOD applications, prefer `profile.createBattle()` so profile skills, passives, enemy catalogs and default encounters are configured together.

Common options:

| Option | Purpose |
|---|---|
| `ui` | UI adapter implementing the UI contract. |
| `seed` | Seed for deterministic RNG. |
| `maxTurns` | Safety cap on actor turns. |
| `maxActive`, `enemyMaxActive` | Active formation capacity. |
| `partyFactory`, `opponentFactory` | Supply actor instances. |
| `encounter` | Encounter ID from the active content catalog. |
| `content` | Override selected content loaders. |
| `controllers` | Supply player/enemy/summon decision controllers. |
| `events` | Inject an event bus. |
| `sides`, `statSet` | Configure named sides and required stat keys while retaining current ally/enemy allegiance semantics. |
| `readinessScheduler` | Select turn-readiness implementation. |
| `openingInitiative` | Select opening initiative rule. |

The full option normalization is in `core/battleConfig.js`; battle assembly is in `core/battle.js`. Check these implementations before relying on less common options.

## 4. Actors

Use `profile.createActor(id, side)` to create profile characters. Actor instances are mutable; create a fresh actor for every battle. The lower-level factory is currently `characters/actorFactory.js` and is not a separately versioned domain API.

## 5. Controllers and UI

Controllers can be functions or objects with `chooseAction(view)`. They receive a read-only decision view built by `core/turnView.js`; they should choose legal actions/targets and must not mutate battle state.

The UI contract is defined by `core/headlessUI.js`. The terminal implementation is `ui/terminal.js`; browser interaction is handled by `ui/web/server.js` and browser client modules. The combat core must not import terminal or browser implementations.

## 6. Events and determinism

Structured events are defined/emitted through `core/combatEvents.js` and `core/eventBus.js`. Analytics, reports, replay and the browser consume these events. Treat event names and payloads as an integration contract; additive fields are safer than renaming or removing fields.

Battle randomness is intended to flow through `core/rng.js`. A fixed seed plus identical content and decisions should reproduce a battle. Changes to random draw order can change replay and benchmark results even if visible rules appear unchanged.

## 7. Extension points

Current extension mechanisms include runtime registries in `core/registry.js`; declarative skills interpreted by `core/skillInterpreter.js`; effect, passive and summon registries under `systems/`; profile-scoped content loaders from `content/shared/enemyContent.js`; injected content loaders/handlers; and controller/UI injection.

See [Content Authoring](CONTENT_AUTHORING.md) and [Architecture](ARCHITECTURE.md) for content conventions and intended dependency boundaries.
