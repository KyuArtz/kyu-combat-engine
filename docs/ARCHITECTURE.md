# Architecture

Short map of the engine and its registered content profiles.

## Layers

- **`core/battle.js`** is the composition root for state, event bus, skills, controllers,
  turn engine and formation. Party selection is in `core/battlePartySetup.js`; encounter/wave
  lifecycle is in `core/battleEncounterFlow.js`; damage handling is in
  `core/battleDamage.js`; content adapters are resolved by `core/battleContent.js`;
  side/stat configuration is normalized by `core/battleConfig.js`.
  `createBattle(options)` returns `{ run, close, state, events, dealDamage }`.
- **`core/turnEngine.js` / `core/turnRunner.js`** run rounds and individual turns. The
  runner asks a *controller* for a decision each turn.
- **Controllers** (`player`, `enemy`, `summon`) are functions or `{ chooseAction(view) }`
  objects. Headless controllers live in `core/controllers.js`; the terminal menu is `ui/battleMenu.js`.
- **`core/turnView.js`** builds the read-only view a controller sees (legal actions and targets).
- **Skills** are declarative data, validated by `core/skillDataValidation.js` and executed by
  `core/skillInterpreter.js`. Effects, passives and summons dispatch through the registries in
  `systems/effects`, `systems/passives` and `systems/summons`.
- **Readiness** is pluggable: `systems/thresholdCombatReadiness.js` (default) or
  `systems/combatReadiness.js` (legacy). `systems/openingInitiative.js` optionally lets the
  player's side act first.
- **Formation** (`systems/formation.js`) manages active slots, the reserve queue, deployment
  on defeat, and win/loss detection.
- **Events**: `core/combatEvents.js` and `core/eventBus.js` emit typed events (optionally
  recorded) alongside the readable log from `core/battleLog.js`.
- **Determinism**: all randomness flows through `core/rng.js`; the same seed and decisions
  replay the same battle.

## UI boundary

`core/` never touches the terminal. `createBattle({ ui })` takes an object with `ask`, `close`,
`showParty`, `showStatus`, `createBattleMenu` and `createDeploymentSelector`
(`core/headlessUI.js` defines the contract and a silent default; `ui/terminal.js` is the
readline implementation). A test guards that `core/` stays free of readline/stdin/`ui/` imports.

## Content boundaries

The engine never branches on character ids. Content enters through registries:

All registries accept `register(id, definition)` at runtime (`core/registry.js`);
factions use `registerFaction()`.

The LOTC and FOD content profiles are registered in `content/profiles/index.js` (LOTC
first, FOD second). Their adapters expose profile-specific rosters, actor factories and
battle factories and isolated enemy-content bundles. `content/shared/runtime.js` contains
effect, passive and summon handlers shared by the profile skill runtimes;
`content/shared/enemyContent.js` validates and builds profile-scoped enemy, skill, AI and
encounter loaders. Profile battles default to their own encounter; shared training opponents
remain an explicit test fixture.

| Registry | File |
|---|---|
| Playable factions | `characters/roster.js` |
| Character skill data | `characters/skillData/index.js` |
| Engine-level enemies | `data/enemies/index.js` |
| Engine-level enemy skills | `data/enemySkills/index.js` |
| Engine-level enemy AI policies | `data/enemyAI/index.js` |
| Engine-level encounters | `data/encounters/index.js` |
| LOTC enemies / skills / policies / encounters | `content/lotc/enemies/index.js` |
| FOD enemies / skills / policies / encounters | `content/fod/enemies/index.js` |
| Faction ids / affinities | `systems/factionAffinities.js`, `data/factionAffinities.js` |

## Passive ability runtime

- LOTC passive definitions are attached by `content/lotc/skillSets.js` and dispatched through the shared handlers in `content/shared/runtime.js`.
- FOD passive definitions are attached by `content/fod/skillSets.js`; profile-specific behavior lives in `content/fod/passives.js`. All 20 FOD roster passives are executable.
- `systems/passives/registry.js` validates and dispatches lifecycle events. In addition to actor-local events, it supports allied damage and allied skill events so support passives can react to other party members.
- `data/placeholderPassive.js` remains the no-effect fallback for content without an authored passive.
- **Roles:** `ROLE_PRIORITY` in `ai/targeting.js` maps profile-authored role labels to support-priority weights; the separate smart-target role keyword scoring remains heuristic.

## Configurable battle composition

`createBattle()` accepts optional `content`, `sides` and `statSet` configuration:

- `content` overrides the default loaders (`encounters`, `validateEncounterData`,
  `createEncounterWaveEnemies`, `createEncounterReinforcements`, `createPlayableRoster`,
  `playableFactions`, `createSkills` and `enemyPolicies`). Omitted entries retain their
  default implementation, so applications can replace only the loaders they own.
- `sides` is an array of `{ id, allegiance, label }` descriptors. Any number of named
  sides can be defined and actors may carry a `sideId` (summons inherit their owner's named
  side); each named side maps to the existing `ally` or `enemy` allegiance. `actor.side` remains `ally`/`enemy` for compatibility, while
  `sideId` preserves the specific named side. The current combat rules still resolve
  hostility and victory across those two allegiances; this is not free-for-all combat.
- `statSet` is an array of stat names required on every actor. It must retain the engine's
  core `HP`, `MP`, `ATK`, `MPow`, `DEF`, `RES` and `SPD` stats, and may add custom numeric
  stats for skills, passives or application-specific systems. The default also validates
  `CritRate` and `Evasion`.

`partyFactory` and `opponentFactory` receive `{ side, sideId, statSet }`. Existing factories
that accept only `{ side }` remain compatible because the added arguments are optional.

## Known limits

- Named sides currently map to two hostility allegiances (`ally` and `enemy`); independent
  three-way/free-for-all targeting and victory rules are not implemented.
- The engine's core combat calculations still require its canonical HP/MP/ATK/MPow/DEF/RES/SPD
  stats; `statSet` extends the required data rather than replacing those semantics.
- `maxActive` remains capped at 1-5.
- Portability: the engine is plain CommonJS for Node 18.17+. Remaining Node-specific pieces are
  `node:crypto` in `core/rng.js` and `structuredClone`; everything terminal-related is in `ui/`.

## Notes for the next pass

- `systems/damage.js` and `core/actionResolver.js` still contain two inherited status
  mechanics (`tacticalMark` crit bonus and `retaliation`). Keep or remove them with your new design.
