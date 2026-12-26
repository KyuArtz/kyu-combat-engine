# API Reference

This is the supported programmatic interface for the v0.1 public API. New integrations should import the package root (`require("kyu-combat-engine")`) rather than reaching into implementation folders.

## 1. Supported package API

```js
const {
  createProfileBattle,
  createBattle,
  createEventBus,
  profiles,
  defaultRngPort,
} = require("kyu-combat-engine");

console.log(profiles.list());
const battle = createProfileBattle("lotc", { seed: 12345 });
try {
  await battle.run();
} finally {
  battle.close();
}
```

The package root exports only these supported members:

| Export | Purpose |
|---|---|
| `API_VERSION` | Public API line (`"0.1"`), separate from the package version. |
| `version` | Current package version from `package.json`. |
| `createProfileBattle(profileOrId, options?)` | Create a battle using a registered profile ID or a validated profile object. |
| `createBattle(options?)` | Lower-level Combat Core factory. A complete `contentPort` is required. |
| `createEventBus(options?)` | Create a synchronous event port. Pass `{ record: true }` to retain event history. |
| `defaultRngPort` | Default seedable RNG adapter for custom battle composition. |
| `profiles` | Frozen namespace for profile registration and discovery. |

The export object and its `profiles` namespace are frozen. Objects returned by the profile registry and battle factory are not deeply immutable.

## 2. Profile discovery and registration

```js
const { profiles, createProfileBattle } = require("kyu-combat-engine");

const available = profiles.list();
const lotc = profiles.load("lotc");
const fod = profiles.get("fod"); // null when not registered
const battle = createProfileBattle(lotc, { seed: 42 });
```

`profiles` provides:

| Method | Behavior |
|---|---|
| `list()` | Returns profile metadata (`id`, `name`, `description`). |
| `get(id)` | Returns a registered profile or `null`. |
| `load(id)` | Returns a registered profile or throws with available IDs. |
| `register(profile)` | Validates and registers a profile in the current process. Duplicate IDs are rejected. |

A registered profile must provide `id`, `listCharacters()`, `characterIds`, `createActor(id, side?)`, and `createBattle(options?)`. Declarative skill/enemy content is checked against the content-contract declarations at registration and again at battle composition.

Registration is process-local and is not persisted. Built-in profiles are loaded by the application registry. A custom profile should own its actor/content factories and compose its handlers through the documented content and runtime contracts; it should not mutate the old global character/faction registries.

## 3. Creating battles

Prefer `createProfileBattle("lotc", options)` or `createProfileBattle("fod", options)` for built-in content. The profile factory supplies its own characters, skill definitions, enemy content, passive/summon handlers and defaults.

`createBattle(options)` is the lower-level engine entry point. It requires a complete `contentPort` implementing:

- Objects: `encounters`, `playableFactions`, `enemyPolicies`.
- Functions: `validateEncounterData`, `createEncounterWaveEnemies`, `createEncounterReinforcements`, `createPlayableRoster`, `createSkills`.
- Optional function: `getCharacterPreview(actor)`.

The canonical option is `contentPort`. The former `content` option and older UI/event aliases remain compatibility behavior on the implementation-level factory; new integrations should use `contentPort`, `presentationPort` and `eventPort`.

Common battle options include `seed`, `maxTurns`, `maxActive`, `enemyMaxActive`, `partyFactory`, `opponentFactory`, `encounter`, `controllers`, `rngPort`, `eventPort`, `presentationPort`, `sides` and `statSet`. See the implementation contract tests and [Integration Contracts](INTEGRATION_CONTRACTS.md) for adapter shapes. Options not listed in this guide should be treated as internal until added here.

The battle object currently exposes `run()`, `close()`, `state`, `events`, `ports` and `dealDamage(...)`. `state` is live mutable runtime state, not a versioned save-game format.

## 4. Actors and profile content

For built-in profiles, use `profile.createActor(id, side)` to create a fresh actor instance. Do not share mutable actors between battles. Profile content definitions, enemy policies and encounter declarations live under `content/`; application assembly lives under `application/`.

The lower-level actor factory under `domain/actors/` is an implementation-oriented domain helper, not an independently versioned package-level API.

## 5. Controllers, events and deterministic execution

Controllers may be functions or objects with `chooseAction(view)`. They should choose legal actions/targets and must not mutate battle state. Decision views are read-only snapshots produced by runtime code.

`createEventBus({ record: true })` provides synchronous `emit`, `on` and `onAny` methods and an event `history`. Event payloads are intended to be structured-clone friendly; consumers should persist event IDs/names and payloads rather than actor object references. Treat the documented event vocabulary as an integration contract. Additive payload fields are safer than renaming or removing existing fields.

The default RNG adapter uses a seedable state. A fixed seed, identical content and identical decisions are expected to reproduce the same battle as long as random draw order remains unchanged. Custom RNG adapters must preserve serializable state if they need deterministic replay.

## 6. Compatibility and internal modules

The package root is the only supported public module entry. `require("kyu-combat-engine/legacy")` remains available for historical diagnostic and simulation helper imports during the v0.1.13 compatibility cycle. `index.js` is not the public package API; running it directly opens the browser Combat Lab.

Deep paths such as `core/`, `systems/`, `ai/`, `characters/`, `data/`, `content/profiles/`, `simulator/`, `scripts/`, `ui/` and `testkit/` are legacy or internal paths. Canonical implementations and the deprecation schedule are listed in [Compatibility and Deprecations](COMPATIBILITY.md). Do not build new integrations on these paths.

## 7. Related documentation

- [Content Authoring](CONTENT_AUTHORING.md) — profile content, skills, passives, enemies, AI policies and encounters.
- [Architecture](ARCHITECTURE.md) — layer boundaries and canonical ownership.
- [Integration Contracts](INTEGRATION_CONTRACTS.md) — host portability, persistence limits and extension contracts.
- [Compatibility and Deprecations](COMPATIBILITY.md) — legacy path migration and retirement rules.
