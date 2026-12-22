# Content Authoring Guide

How to add or modify game content without coupling profile data to combat orchestration.

## 1. Profiles

LOTC and FOD are independent profiles:

- `content/lotc/` contains LOTC character data, skill sets, passive wiring and enemy content.
- `content/fod/` contains FOD character data, skill sets, passive wiring and enemy content.
- `content/profiles/` registers profile adapters.
- `content/shared/` contains reusable content runtime handlers and the profile-scoped enemy-content factory.

Keep profile-specific IDs and definitions inside their profile. Combat rules should not branch on LOTC/FOD character IDs.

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

Damage identity matters: Physical is the baseline ATK-based damage identity; Mastery-based damage is separate and uses its own scaling/resistance semantics. Do not reintroduce Kinetic as a mastery category.

## 4. Passives

Passive definitions are attached to actors through profile skill sets. Runtime handlers are dispatched by `combat-core/systems/passives/registry.js`; shared handlers currently live in `content/shared/runtime.js`, while FOD-specific behavior lives in `content/fod/passives.js`.

Prefer declarative subscriptions and shared handlers when behavior is genuinely shared. Keep profile-specific mechanics in the owning profile. Test activation conditions, duration, consumption, target scope and interactions with statuses, shields, summons or multi-hit skills where relevant.

## 5. Enemies and AI

Each profile's enemy catalog is under `content/<profile>/enemies/`. Enemy definitions reference a skill set, passive, roles, stats, target-selection preference and AI policy. The shared factory/validator is `content/shared/enemyContent.js`.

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
- [ ] Every referenced character, enemy, skill and policy exists.
- [ ] Actor instances are fresh; mutable state is not shared between battles.
- [ ] Skill costs, cooldowns, targeting and damage identity are valid.
- [ ] Passive handlers are registered and trigger under intended conditions.
- [ ] AI decisions use valid skills and targets.
- [ ] Encounter waves and reinforcements progress to completion.
- [ ] Deterministic tests cover relevant edge cases.
- [ ] `npm test` and `npm run verify` pass.

See [API Reference](API_REFERENCE.md) for profile and battle factory contracts.
