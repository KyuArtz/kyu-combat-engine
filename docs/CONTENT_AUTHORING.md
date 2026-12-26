# Content Authoring Guide

How to add or modify game content without coupling profile data to combat orchestration.

## 1. Profiles

LOTC and FOD are independent profiles:

- `content/lotc/` contains LOTC character data, skill sets, passive wiring and enemy content.
- `content/fod/` contains FOD character data, skill sets, passive wiring and enemy content.
- `content/profiles/` contains the historical profile registry facade and profile definitions; canonical discovery/registration is owned by `application/profiles/`.
- `content/shared/` contains reusable content runtime handlers, shared training/example content, the default enemy policy and the profile-scoped enemy-content factory.
- `content/registries/` contains the generic registry helper used by legacy catalog APIs; runtime effect/passive/summon handler registries remain with Combat Core.

Keep profile-specific IDs and definitions inside their profile. Combat rules should not branch on LOTC/FOD character IDs. Do not populate `characters/roster.js` or `characters/skillData` as a profile-import side effect; supply profile-owned roster, faction and skill bundles through the battle content port. The global `characters/` and `data/` registries remain compatibility extension points for direct historical callers only.

## 2. Characters and actor factories

Character source data is stored in profile JSON files. Profile skill-set modules combine character data with declarative skills and passive definitions. Profile actor factories normalize source stats into the current canonical fields: `HP`, `MP`, `ATK`, `MPow`, `DEF`, `RES`, `SPD`, with optional `CritRate` and `Evasion`.

Use `profile.createActor(id, side)` to create a fresh mutable actor instance per battle.

## 3. Skills

Skills are declarative definitions built by `combat-core/core/skillInterpreter.js` and validated by `combat-core/core/skillDataValidation.js`.

When adding a skill:

1. Add or update the owning profile's skill-set definition.
2. Use supported effect/action shapes instead of embedding battle-loop logic in content.
3. Specify resource cost, cooldown, targeting and damage identity deliberately.
4. Add validation/regression tests for new effect combinations and edge cases.
5. Run profile validation and the full test suite.

Profile skill sets are checked against the content contracts in `content/contracts/`. The built-in LOTC/FOD battle factories inject their own skill dictionaries; the legacy `characters/skills.js` API continues to read the process-wide skill registry for older direct callers. The skill validator checks supported effect definitions, passive event subscriptions and summon templates. Profile-authored `sharedAction` steps are also checked against the supported action vocabulary; inline summon steps, passive handlers and profile-specific `special` rule IDs must be declared by that profile. Keep those declarations in `content/profiles/<profile>.js` alongside the profile's skill sets.

Damage identity matters: Physical is the baseline ATK-based damage identity; Mastery-based damage is separate and uses its own scaling/resistance semantics. Do not reintroduce Kinetic as a mastery category.

## 4. Passives

Passive definitions are attached to actors through profile skill sets. Runtime handlers are dispatched by `combat-core/systems/passives/registry.js`; LOTC-specific behavior lives in `content/lotc/passives.js`, and FOD-specific behavior lives in `content/fod/passives.js`. Each profile declares its available passive handler names through `contractHandlers.passive`; skill validation rejects subscriptions to undeclared handlers.

Prefer declarative subscriptions and shared handlers when behavior is genuinely shared. Keep profile-specific mechanics in the owning profile. Test activation conditions, duration, consumption, target scope and interactions with statuses, shields, summons or multi-hit skills where relevant.

## 5. Enemies and AI

Each profile's enemy catalog is under `content/<profile>/enemies/`. Enemy definitions reference a skill set, passive, roles, stats, target-selection preference and AI policy. The shared factory/validator is `content/shared/enemyContent.js`; `content/contracts/` additionally checks policy IDs, enemy policy references and policy skill references against each enemy's skill set.

Keep role metadata and AI policy consistent with intended combat function. Add tests that prove the policy selects valid actions and targets in a real battle, not merely that its definition loads.

## 6. Encounters

An encounter may define one enemy list or multiple ordered waves. A wave entry may be an enemy ID or an object with `enemy`, optional `instanceId` and stat overrides. Reinforcement groups are processed by the encounter flow.

```js
const encounter = {
  id: "example_encounter",
  name: "Example Encounter",
  description: "A short content validation encounter.",
  waves: [{
    id: "opening",
    name: "Opening Wave",
    enemies: [
      { enemy: "example_guard", instanceId: "opening" },
      { enemy: "example_support", instanceId: "opening" },
    ],
  }],
};
```

Use unique instance IDs when an encounter contains multiple instances of one enemy definition. Keep stat overrides within the supported stat set and non-negative. Test wave progression, reinforcements, completion and profile isolation.

## 7. Validation checklist

- [ ] Profile validation passes.
- [ ] Every shared-action step uses a supported operation, and every profile-specific summon/passive handler is declared.
- [ ] Every referenced character, enemy, skill and policy exists.
- [ ] Actor instances are fresh; mutable state is not shared between battles.
- [ ] Skill costs, cooldowns, targeting and damage identity are valid.
- [ ] Passive handlers are registered and trigger under intended conditions.
- [ ] AI decisions use valid skills and targets.
- [ ] Encounter waves and reinforcements progress to completion.
- [ ] Deterministic tests cover relevant edge cases.
- [ ] `npm test` and `npm run verify` pass.

See [API Reference](API_REFERENCE.md) for profile and battle factory contracts.
