# Changelog

## 0.1.13 — architecture and Combat Lab UI/UX

- Increased the default turn limit for browser battles and profile batches to 600.
- Made the profile-specific browser launch commands cross-platform.
- Refined roster, formation, analysis and comparison layouts, status feedback, and initiative previews.

### Architecture / Phase G progress
- Retired the interactive LOTC terminal battle interface: removed `npm run lotc`, `application/launchers/lotcTerminal.js` and the legacy `content/lotc/launch.js` process-forwarding entry point.
- Made the browser Combat Lab the default application: `npm start` and direct `node index.js` now launch the browser server with the default LOTC profile.
- Kept the generic terminal presentation adapter and its compatibility facades available for integrations; it is no longer advertised as a built-in gameplay interface.
- Preserved the developer and analysis command-line tools, including stress simulation, replay, benchmark, experiment and profile validation workflows.
- Updated the README, User Guide, Architecture, API Reference, Development Guide and Compatibility policy to describe the browser-first application entry point.
- Configured serial execution with Node’s detailed reporter and added a clean-process verification runner. The syntax checker now parses CommonJS files in-process and checks browser ES modules separately, avoiding hundreds of child-process launches before regression tests.
- Re-ran the complete regression suite (280/280), profile validation (LOTC 14/14 and FOD 20/20, zero warnings), and syntax checks (282 JavaScript files). A seeded Floribeth three-wave battle exercised 30 shield gains, 9 heals and 95 ally-targeted damage events without reproducing a persistent combat-state fault.
- Ran seeded encounter analytics for 10 battles each across LOTC/FOD starter and veteran encounters (40 total, seeds 62000–62009); all completed without simulation failures. In this sample, veteran scenarios were materially easier than their starter counterparts, so veteran difficulty calibration remains a content-balancing follow-up rather than being changed as part of the interface retirement.
- Smoke-tested the browser app HTTP entry page, LOTC profile endpoint, 14-character roster and profile validation. A visual browser review of card/animation timing remains a release sign-off item.

### Breaking changes
- `npm run lotc` and the old LOTC terminal launcher paths have been removed. Use `npm start` or `npm run combatlab:web` for interactive gameplay. The `stress`, `compare`, `replay`, `benchmark`, `benchmark:encounters`, `experiment` and `validate:profiles` commands remain available for development and analysis.
- `npm start` and direct `node index.js` now launch the browser Combat Lab instead of terminal battle gameplay. Programmatic consumers of `require("kyu-combat-engine/legacy")` retain the diagnostic/simulation helper exports, but should use the package root for supported engine APIs.

### Architecture / Phase F progress
- Added the deliberately small CommonJS package API under `api/index.js`; package-root imports now expose profile battle creation, the lower-level battle factory, event-bus creation, the default RNG port and profile discovery.
- Set the package `main`/root export to the public API while keeping `npm start` and the historical CLI/diagnostic module available through `index.js` and the `./legacy` subpath.
- Moved canonical profile registration/discovery from `content/profiles/index.js` into `application/profiles/index.js`; retained the old content path as a tested compatibility facade.
- Added a compatibility/deprecation inventory and explicit removal gates. Legacy core, systems, AI, simulator, scripts, UI, content and testkit paths remain available for the v0.1.13 compatibility cycle; no compatibility wrappers or copied browser assets were deleted in this milestone.
- Documented current runtime portability, persistence/replay and plugin/extension guarantees. The engine does not yet provide a durable save-game schema, general plugin loader, sandbox or non-Node runtime distribution.
- Added public API tests for package self-reference, profile discovery, profile-ID battle creation, compatibility registry identity and structured event recording.
- Updated `npm run verify` to run syntax checks, the standard `npm test` command and profile validation as separate steps; the syntax scanner now includes the `api/` directory.
- Removed the unused demo passive, its legacy alias and test, plus the unconsumed empty faction-affinity schema stub.

### Breaking changes
- Package-root programmatic imports now resolve to the documented public API rather than the former broad CLI/diagnostic export set. Existing callers of those historical exports can temporarily use `require("kyu-combat-engine/legacy")` or the direct `index.js` path. The then-current CLI command was retained at the time of the Phase F change; Phase G subsequently makes the browser Combat Lab the default `npm start` target.
- Deep package subpath imports are not exposed by the package `exports` map; use the documented package-root API. In-repository relative legacy paths remain available during the compatibility cycle.

### Architecture / Phase C progress
- Consolidated canonical battle orchestration, reusable mechanics and enemy AI under `combat-core/core/`, `combat-core/systems/` and `combat-core/ai/`. Historical `core/`, `systems/` and `ai/` module paths remain compatibility facades.
- Removed the default profile-content dependency from canonical Combat Core. New application composition supplies `contentPort`; the legacy `core/battle.js` facade preserves default content behavior for older direct callers.
- Completed the presentation-port and application profile-composition boundaries, and updated architecture checks to enforce the canonical namespace and dependency direction.
- Added canonical `tooling/simulator/` and `tooling/scripts/` implementations while retaining legacy launchers and existing npm command strings.
- Added canonical terminal and browser implementations under `adapters/`; legacy `ui/` paths remain available during migration.
- Centralized baseline stat keys and documented Physical versus mastery damage identities under `domain/stats/`.
- Moved the read-only decision-view and incoming-pressure telemetry contracts into `runtime/`; AI and systems no longer import core compatibility paths.
- Moved LOTC and FOD battle-factory assembly into `application/profiles/`, leaving profile data and actor factories under `content/`.
- Updated browser and terminal entry points to use canonical adapter implementations; legacy UI launchers remain available.
- Added regression coverage for the new domain and architecture boundaries.

### Architecture / Phase E progress
- Moved LOTC terminal startup into `application/launchers/lotcTerminal.js`; retained `content/lotc/launch.js` as a process-forwarding compatibility path.
- Updated npm scripts to call canonical `tooling/simulator/` and `tooling/scripts/` entry points directly; legacy `simulator/` and `scripts/` launchers remain usable.
- Moved reusable headless battle execution and synthetic actor builders into `tooling/simulator/`. The `testkit/` paths remain compatibility exports for tests, and production tooling no longer imports them.
- Removed the terminal deployment selector's dependency on the process-wide legacy character registry. Profile-owned character previews are now supplied through the content port.
- Added regression checks for the launcher, adapter dependency direction, tooling/testkit separation and profile-owned character previews.

### Architecture / Phase D progress
- Added `content/contracts/` to formalize declarative skill/effect definitions, shared-action operations, passive subscriptions, summon handler references and enemy AI policies.
- Declared LOTC and FOD passive/summon handler names in their own content profiles; profile validation now rejects unsupported shared actions and undeclared handler references.
- Added enemy-policy checks for registry IDs, enemy policy references and skill keys available to each enemy.
- Enforced content contracts when profiles register and again at the application composition boundary, while exposing contract issues through the profile validation report.
- Added regression coverage for valid LOTC/FOD contracts and invalid shared actions, summon handlers, passive handlers and enemy policies.
- Moved the generic authored-content registry helper from Combat Core into `content/registries/`; retained the former Combat Core and root paths as compatibility facades.
- Moved shared training actors and the `basicOnly` enemy policy into `content/shared/`, retaining their historical `data/` paths as facades.
- Removed LOTC's import-time writes to global character-skill and faction registries. LOTC and FOD now inject their own skill dictionaries, playable-roster factories and faction lists into application composition.
- Kept global `characters/` and `data/` registries as legacy extension points for direct historical callers; built-in profile composition no longer depends on them. Added regression checks for profile isolation, profile-owned roster injection and compatibility import identity.
- Updated the terminal deployment selector to use faction labels supplied by the active profile, avoiding reliance on process-wide roster registration. No combat execution or balance behavior was intentionally changed.

### Breaking changes
- None. Existing skill definitions, handler execution, profile APIs and legacy import paths remain compatible; profiles that add new custom handlers must declare those handler names in `contractHandlers`.


## 0.1.12 — Combat Core boundary work (continued)
- Added validated RNG, event and content ports to battle composition. Custom adapters can be injected through `rngPort`, `eventPort` and `contentPort`; the legacy `events` and `content` options remain supported. The content contract covers encounters, wave/reinforcement creation, playable rosters, skills and enemy policies. The resolved ports are exposed on the battle instance for inspection.
- Moved LOTC character-specific effect targeting, damage modifiers, healing bonuses, regeneration, elemental attunement and flashpoint behavior into profile-owned effect rules. Shared effect execution now uses optional profile rule hooks.

- Split the mixed shared content runtime into focused effect, passive and summon handler modules. LOTC and FOD composition now imports only the handler families it uses.
- Retained `content/shared/runtime.js` as a backwards-compatible facade for existing integrations and regression tests.
- Added architecture regression coverage for the focused imports and compatibility exports. No combat calculations, skill data, encounter data or battle rules were intentionally changed.
- Moved LOTC character passive event handlers into `content/lotc/passives.js`; FOD passives remain profile-owned in `content/fod/passives.js`. The legacy shared passive module now re-exports the LOTC factory for compatibility.
- Extracted summon activation timing, owner-turn duration, expiry, owner-defeat dismissal and destruction reactions into `systems/summons/lifecycle.js`; passive runtime now delegates these operations.
- Moved LOTC summon activation handlers into `content/lotc/summons.js`; retained `content/shared/summonHandlers.js` as a compatibility alias. Added architecture regression checks for both boundaries. No summon timing or gameplay behavior was intentionally changed.
- Added a validated presentation port for prompts, menus, logs and status screens. `createBattle` accepts `presentationPort`; the historical `ui` and `output` options are adapted for compatibility. Extracted the headless presentation implementation under `adapters/presentation/` while retaining the old core import path.
- Added `application/compositionRoot.js` and routed browser and batch-simulation battle creation through it. Profile-specific assembly remains in profile modules for a later extraction; terminal/browser adapter relocation and tooling relocation are still pending.

### Breaking changes

- None. Existing `ui` / `output` options and imports from `core/headlessUI.js` and `content/shared/runtime.js` remain supported.

## 0.1.12 — architecture foundation (continued)

- Extracted actor construction and faction-affinity validation/resolution into the new `domain/` layer.
- Kept legacy actor-factory and faction-affinity module paths as compatibility facades while production imports move to canonical domain paths.
- Added an automated dependency guard preventing domain modules from importing content, combat orchestration, adapters or tooling.
- Updated the architecture map and migration roadmap to record the completed Phase B work and remaining domain extraction.

## 0.1.12 — Combat UI/UX overhaul and browser refactor (In progress)

- Reorganized the browser workspace into four persistent tabs: Character roster, Multi-battle analysis, Formation & team composition, and Import & compare previous runs. Tab switching preserves panel state and entered results.
- Refined roster and combat cards with denser stat hierarchy and responsive wrapping. Replaced per-card ACTIVE/INCAPACITATED labels with a dedicated status-icon rail below the arena: living units remain colored and incapacitated units are grayed out.
- Incapacitated enemies show greyed out briefly, then leave the field and remain as greyed icons in the arena status bar. Enemy reserve cards stay hidden until targetable.
- Anchored passive/untargetable summon pills to the top-left of their owner card. Targetable summons remain standalone arena cards, capped at two per side; summons are never placed into character reserve slots.
- Centered the combat formations, removed arena-internal scrolling, and made the command dock float/stick at the viewport edge while the document handles scrolling. Fullscreen retains the command dock.
- Replaced state/effect hit-shake feedback with a contained ripple pulse distinct from the attack impact animation.
- Moved battle reports and the event inspector out of `app.mjs` into `modules/reports.mjs` and `modules/eventInspector.mjs`. Removed the unreferenced `core/telemetry/battleTelemetry.js` and dead header styles.
- Adjusted non-attack effect timing and added press feedback and a system font.
- Moved attack animation, roster/deployment and team composition out of `app.mjs` into `modules/attackFx.mjs`, `modules/deployment.mjs` and `modules/composition.mjs`.
- Restored the header with the engine online/offline indicator; HP and MP values now sit inside taller bars.
- Fixed: skills and cards could stay disabled on "Action resolving" when the next turn looked identical; scrolling locked after leaving a fullscreen battle; later-wave enemies were missing from the reserve.
- Downed enemies now stay on the field for about two seconds before the next wave or replacement is drawn, and the arena fills spare viewport height.
- Added an initiative order bar between the round counter and the fullscreen button (a forecast; speed and readiness effects can change it).
- Roles now show as icons on the portrait, replacing the role text and the portrait status badge. Bars are square, and the shield covers the full HP bar height.
- Floating damage, critical, heal, shield and status numbers render in an overlay layer (also in fullscreen) and survive card redraws.
- HP and shield changes are now released in event order when each animation lands; shields show as a white overlay on the HP bar.
- Added role labels to combat cards, unit icons in the battle lineup, and summons in the arena status bar. Removed the top header and eyebrow labels.
- Fixed: summons after the first were flagged as reserve; fractional HP below 1 left a unit fighting with an empty bar; missing unit icons returned 404.
- Extracted workspace behavior and combat-card rendering into focused browser ES modules. Kept `/app.js` as a compatibility loader while the interface uses `/app.mjs`.
- Added targeted GUI regression coverage for tab persistence, summon/reserve/incapacitated presentation, fullscreen layout, combat feedback events and module serving.
- Rebuilt the default LOTC and FOD encounters as role-balanced three-wave combat trials (3v5, 3v4 and 3v3), with per-wave stat/MP tuning and an empowered elite duelist as the final-wave boss. Each enemy retains one active skill, a passive and its profile-specific AI policy.
- Tuned FOD repair behavior and encounter durability to avoid excessive sustain while keeping the healer/support role represented in the opening wave. Raised default batch and benchmark turn limits to 300 actor turns for the longer multi-wave default encounters.
- Restructured project documentation: the README is now a short entry point, with dedicated User Guide, API Reference, Content Authoring and Development guides. Reworked the architecture map and roadmap to define staged Domain, Combat Core, Content, Adapters and Tooling boundaries.
- Added automated dependency-boundary regression checks to prevent combat core and content definitions from acquiring new adapter/tooling dependencies; the legacy LOTC launcher remains an explicitly tracked migration exception.

### Breaking changes

- None. The `DamageApplied` event's `crit` field and the browser snapshot's reserve/incapacitated/summon metadata are additive. Existing combat calculations, encounter rules and public engine APIs remain unchanged.

## 0.1.11 — Character balance, elemental defense and advanced encounter analytics

- Extended encounter analytics with per-wave start/clear rounds, duration, damage, enemy knockouts and reinforcement counts; encounter lifecycle events now include optional round metadata.
- Added per-enemy AI diagnostics for target-selection strategy, chosen candidate rank/chance, target switches, rejected decisions and turns with no event-observed combat effect.
- Added difficulty, round-count and allied-survival distributions with sample-quality labels, plus difficulty/AI diagnostic deltas in stress and benchmark comparisons. Stress comparisons also report per-wave and per-enemy changes; composition rankings expose team difficulty and AI rates.
- Expanded browser batch reports with encounter difficulty, enemy decision and wave breakdowns; heuristic limitations are displayed alongside the metrics.
- Added one optional three-wave veteran encounter per profile: LOTC `lotc_ashen_siege` (Ashen Siege Line) and FOD `fod_relay_breach` (Relay Breach Protocol), each with a five-defeat reinforcement group. Default starter encounters are unchanged.
- Profile batches and benchmark scenarios accept an optional `encounterId`, validated against the active profile and recorded in report configuration. Benchmark comparisons flag encounter changes and remain compatible with older reports that lack the field.
- Added `simulator/encounterBenchmark.js` and `npm run benchmark:encounters -- [battles] [seed] [output.json]`, which benchmarks each profile's starter and veteran encounter and writes one JSON report. In the initial calibration (100 battles each, seeds 62000–62099, `ai-basic`) the veteran encounters scored 27.1 (LOTC) and 29.1 (FOD) difficulty against 5.9 and 7.2 for their starters, with no simulation failures.

### Breaking changes

- None. All analytics, diagnostic and encounter additions are additive and opt-in; reports created without an encounter keep their previous configuration shape.

## 0.1.10 — Passive ability runtime audit and completion

- Set Ren's next-basic Fire bonus to an initial 20% MPow value and documented the coefficient in his passive description.
- Reworked Arzhelune's ultimate into a four-arrow Nature barrage that hits every active enemy for 50% ATK per arrow.
- Increased Meo-9 covering fire to 75% of Elishia's ATK normally and 100% during Nanotech Singularity; Meo-9 now inherits Elishia's current ATK for its damage calculation.
- Replaced Zenyxia's optional enemy elemental-weakness metadata with a 15-point RES reduction on all enemies for 2 turns after Prismatic Cataclysm.
- Connected all 20 FOD character passives to executable battle events, including Catalyst Wing deployment/pulses, timed charges, marks, debuffs, healing bonuses, resistance, and passive damage effects.
- Corrected passive timing and consumption: Elishia's next-skill MP discount, Evalete's turn-2 Catalyst pulse, Zenki's evasion until hit, Galloz/PULSE-7 charge duration and discharge, and Zaine's target-specific calibration.
- Fixed LOTC passive gaps: Evany now consumes three successful-debuff Mischief stacks for the next damaging skill; Molag gains temporary displacement immunity with his threshold shield; Arzhelune only gains Focus after a turn without a damaging skill; and Zenyxia can rotate attunement and use explicit elemental-weakness metadata.
- Added allied damage/skill passive events and action IDs so support passives can respond to allies while multi-hit skills trigger one per-attack effect only once per target.
- Added regression coverage for passive activation, consumption, damage/status interactions, and FOD multi-wave summon persistence. Ren's source passive still omits the Fire bonus coefficient, so its trigger is retained without inventing a damage value.

### Breaking changes

- No public API signatures were removed. Passive lifecycle event support is additive. Custom `ready` and `pay` callbacks receive the effective skill cost when an active passive discount is available.
- Removed `weaknessBonusPercent` processing from shared skill damage resolution. Zenyxia no longer requires enemy `elementalWeaknesses` metadata; her ultimate now applies a general RES debuff instead.

## 0.1.9 — Profile-authored enemies and encounter foundation

- Added isolated LOTC and FOD enemy catalogs with role/faction metadata, capabilities, stats, target-selection preferences and AI policy assignments.
- Added declarative enemy skill sets for both profiles, including physical and mastery-based attacks, defensive buffs and debuffs.
- Added profile-specific AI policies that choose skills based on readiness, actor health and target status.
- Added a two-wave starter encounter for each profile, with defeat-count reinforcements and encounter completion rewards.
- Profile battles now default to their own encounter instead of shared training opponents. Explicit `encounter` and `opponentFactory` options retain precedence; shared training opponents remain available for explicit testing.
- Added profile content validation and regression coverage for catalog isolation, enemy skill execution, wave progression, reinforcements and explicit opponent overrides.
- Populated role priorities used by `supportPriority` targeting so the newly authored role metadata influences target selection.

### Breaking changes

- No API signatures were removed. The default opponents for `lotc` and `fod` profile battles changed from shared training units to their profile-authored starter encounters. Callers that require training opponents should pass `opponentFactory: createTrainingOpponents` explicitly.

## 0.1.8 — Statistical analysis, validation and content profiles

- Enemy AI targeting: the default is now `smart` (set `targetSelection` on an enemy to keep `weakest`, `frontline`, `supportPriority`, `highestThreat` or `highestMasteryPower`). It scores every living target (missing HP, can-this-hit-kill, relative threat, role keywords, recent-pick penalty) and picks with a seeded softmax draw, so equal targets no longer always resolve to formation slot 0. In 80 seeded Terra battles the old default sent 80% of enemy hits to slot 1 and 0% to slots 3 and 4; `smart` spreads them roughly 19/30/32/18. Taunt still overrides. Seeded results and saved replay/benchmark baselines change because the AI now consumes one RNG draw per decision.
- Browser lab: attack animation shows who hits whom. The attacker and target cards get ATTACKER/TARGET badges (ally cyan, enemy red), a beam and impact ring connect them, the attacker lunges, and a caption names both with the damage. Events arrive in polling batches, so they are queued and played in order; reduced-motion users get badges and captions only.
- Added `test/aiTargeting.test.js`; the reserve-deployment smoke test now scans seeds instead of relying on seed 7 producing a death.
- Batch, composition and benchmark policies: added `ai` (random player vs the real enemy AI) and `ai-basic` (basic-attack player vs the real enemy AI). `random` and `basic` keep their original meaning (the enemy side uses the same kind of controller as the player, so enemy AI is bypassed). The browser lab lists the AI options first; API and CLI defaults are unchanged. Unknown policies now return HTTP 422 instead of 500. Note: with spread targeting a random-playing party can occasionally stall into the 180-turn safety limit (1 of 60 Terra battles on seed 100-159); raise `maxTurns` or use `ai-basic` if that matters for an analysis.
- New `EnemyTargetChosen` event (emitted per enemy decision): strategy, chosen target and the top candidates with score, odds and per-factor reasons. It appears in the event inspector as "AI target choice" and in the animation caption (for example "can kill, wounded"). It adds one event per enemy action, so event counts and saved replay traces differ from earlier versions.
- Browser lab animation: HP bars are held back until each hit lands (no more bars dropping before the beam arrives), the target card is redrawn at impact with its floating damage number, and a lethal hit only shows DOWN after impact.
- Browser server: `/api/state` no longer fails on profiles that expose no `source.charactersInfo` (the skill-description lookup crashed on the first player turn).
- Tests: added AI targeting, AI batch policy and target-choice event tests.
- Browser lab animation: shielded hits are animated too. A hit the shield fully absorbs (0 HP lost) used to show nothing and the shield pill vanished at once; it now plays the beam, shows a blue "N blocked" number, and the shield pill (like the HP bar) only drops when the hit lands. Taunt-driven attacks show a "taunted" reason in the caption.
- Elishia's Meo-9 summon now has 1000 HP (was the generic summon default of 1 HP, one-shot by any hit). Other summons keep their defaults.
- Renamed the profiles to LOTC (`lotc`) and FOD (`fod`), the package to `kyu-combat-engine`, and terminal configuration variables to `KYU_SEED`, `KYU_ENCOUNTER`, `KYU_SCHEDULER` and `KYU_OPENING`. The browser still uses `COMBATLAB_PROFILE`, with values `lotc` and `fod`; the product title remains Combat Lab.
- Renamed profile launch scripts to `lotc`, `lotc:web` and `fod:web`. Saved benchmark and experiment files created before the rename retain their former profile IDs.
- Composition analysis now uses a deterministic seeded sample without replacement when the combination count exceeds its limit; exhaustive runs retain their existing ordering.
- Hardened the local web server with an explicit static-file allowlist, malformed-path and request validation, byte-limited request bodies, cached state diagnostics and non-overlapping browser polling.
- Removed unused web glyph styles and consolidated duplicate hero and portrait rules while preserving responsive overrides.
- Formatted `ui/web/app.js` with Prettier 3 and added repository formatting configuration.

- Fixed Eldoria batch, composition and benchmark runs failing every battle with "No encounter given". Eldoria now defaults to the same shared training opponents as Terra (`data/trainingOpponents.js`), which also replaces three duplicated copies in the web server, Terra profile and Eldoria launcher. An explicit `opponentFactory` or `encounter` still takes precedence.
- `npm run benchmark -- run` now prints a warning and exits non-zero when any scenario has failed battles instead of reporting success.
- Added regression tests covering batch, benchmark and composition runs for every registered profile.
- Browser lab portraits: added 400 px thumbnails in `ui/web/portraits/thumb/` (about 60% smaller than the originals), and a silhouette fallback (server-side for missing `/portraits/thumb/*.webp`, plus a client-side `error` handler) so unfinished portraits no longer render as broken images. `npm run portraits` rebuilds thumbnails when originals are added or replaced (tracked by content hash in `thumb/manifest.json`), prints per-profile portrait coverage and warns about file-name casing mismatches; a new test fails if any thumbnail is stale.

- Restored configurable browser deployment: choose 1–5 active and 0–4 reserve slots (five total maximum); selected characters fill active slots first and reserves second, and unselected characters are excluded from battle. Default remains 3 active + 2 reserve.
- Phase 7 multi-battle simulation and batch analysis: configurable seeded profile batches with policy and turn-limit controls, aggregated battle outcomes and performance metrics; browser batch analysis and headless stress CLI support.

- Phase 12 reliability hardening: safer diagnostics for malformed snapshots, battle actors and event entries; expanded edge-case regression coverage.
- Simplified composition analysis by removing speculative character-pair synergy scoring; retained team win-rate statistics and role coverage.

- Added Wilson score 95% confidence intervals for team win-rate estimates.
- Added exploratory two-proportion z-tests versus pooled analysis baseline.
- Added Bonferroni adjustment for multiple composition comparisons.
- Added wins/trials, pooled confidence bounds, adjusted p-values and significance flags to composition analysis.
- Added statistical uncertainty and caveat text to composition analysis UI.
- Consolidated release documentation while preserving the `docs/` directory and historical changelog entries; removed generated logs/report artifacts.
- Updated package, stress-report and browser UI version labels to 0.1.8.
- Phase 13 replay & reproducibility: export portable JSON replay records with configuration, event trace, final actor/RNG snapshot, and SHA-256 integrity hash; replay verification reports match/mismatch. Added `npm run replay -- [seed] [output-file]` for a sample deterministic replay artifact.
- Preserved the regression suite as essential baseline validation.
- Phase 14 regression benchmark suite: profile-based benchmark scenarios with fixed seed ranges and configuration metadata; baseline/candidate comparisons for win rate, ally/enemy damage, average rounds, survival and per-character damage/survival; Wilson 95% win-rate intervals; low-sample notices; configurable thresholds; warning/critical regression flags and CLI run/compare commands.
- Phase 16 experiment portability: export validated batch and composition experiment envelopes as JSON or CSV, including configuration, seed ranges, aggregate metrics, battle summaries, ranked teams, role coverage and statistical findings. Added import validation, profile/config compatibility warnings, batch metric deltas, composition rank/win-rate/damage comparisons, web export/import/compare endpoints and UI controls, plus CLI export/validate/compare workflows.
- Phase 15 profile & data validation: roster ID/name/stat checks, actor-factory preflight, declarative skill-set shape validation, profile isolation probes, validation CLI and browser API preflight. Invalid profiles are blocked on startup, switching, and battle launch.
- Phase 17 release polish: expanded quick-start and command documentation; added consolidated `npm run verify` and syntax-only `npm run check:syntax` commands; audited package scripts/version metadata; extended ignore rules for generated verification, coverage and experiment artifacts. Publishing remains a preparation state: no license was selected or added, and the npm package remains private to prevent accidental registry publishing.
- Added GitHub Actions verification for Node.js 18.17, 20 and 22.
- Hardened profile batch input validation: explicit party selections now require unique profile members and respect the active-party limit, while omitted selections retain full-roster reserve behavior.
- Preserved invalid Terra numeric options for engine validation by replacing silent falsy fallback defaults with nullish defaults.
- Classified web API failures with explicit `400` malformed-JSON, `413` oversized-request, `422` validation, and `500` unexpected-error responses.
- Added API, batch and Terra option regression coverage, plus a prominent observational/statistical warning in composition analysis results.
- Replaced Terra’s generic compatibility actions with explicit gameplay kits for all 20 Terra characters. Kits now declare supported damage, healing, shields, buffs, debuffs, cleansing, damage-over-time, multi-hit, mode-selection and summon behaviors.
- Added Terra-specific Meo-9 summon behavior and adapted Terra skills to the shared declarative Eldoria runtime.
- Added runtime support for adaptive shield resistance and low-health conditional bonus damage.
- Terra skill descriptions are now generated from executable engine steps, so displayed text reflects implemented behavior instead of promising unsupported delayed, passive or field mechanics.
- Added full Terra profile validation and gameplay-kit regression coverage; all registered profiles and 109 tests pass under `npm run verify`.


## 0.1.7: modular battle composition and configurable battle data

- Split party selection and encounter/wave lifecycle out of `core/battle.js`; added focused
  damage handling, configuration and content-adapter modules to keep orchestration separate
  from loaders.
- Added injectable content loaders through `createBattle({ content })`, with defaults retained
  for every omitted loader.
- Added configurable named sides through `createBattle({ sides })`. Named sides map to the
  existing ally/enemy hostility groups, and actors/summons expose `sideId` while retaining `side`.
- Added configurable required stat sets through `createBattle({ statSet })`, including
  application-defined numeric stats while retaining the engine's required core stats.
- Preserved the existing mastery damage identities, deterministic simulator, balance analytics,
  build comparison, controller system, and UI injection interfaces.

### Breaking changes

- None. All new battle configuration is optional; existing factories and the `ally`/`enemy`
  side values remain supported.


## 0.1.6: separate physical baseline from mastery damage identities

- Removed character-level mastery assignments and the default Kinetic mastery.
- Basic attacks remain Physical damage and scale from ATK; mastery damage identities
  are declared by individual skills and use their configured scaling stats.
- Removed mastery assignment from enemy creation, actor previews, deployment filtering
  and controller-facing turn views. Per-identity mastery bonuses and resistances remain.

### Breaking changes

- Any code that reads a character's or enemy's mastery assignment field will need to be updated.
- Skill configurations that previously relied on a character-level mastery identity must now declare their own damage identity explicitly.

## 0.1.5: combat balance analytics and build comparison

- Added per-character event-stream analytics: damage dealt and received split by
  HP vs. shield absorption, healing, skill usage, KOs, survival rate and average
  remaining HP.
- Added per-skill effectiveness metrics: uses, damage per use, healing and shield
  utility, status applications and KOs. Attribution spans from action selection
  through the end of the actor's turn, so effects resolving before the `SkillUsed`
  event are credited to the skill that caused them.
- Added encounter-level metrics: outcome, duration, party survival, average
  remaining HP and a heuristic difficulty score. The difficulty score is a
  diagnostic proxy for tuning encounters, not a calibrated player-experience measure.
- Added enemy AI diagnostics for accepted and rejected decisions, target switching
  and low-HP finish-opportunity conversion; these are heuristics rather than
  ground-truth measures of policy quality.
- Analytics are aggregated while battles stream instead of being retained per
  battle, keeping large batches memory-bounded. Detailed per-battle analytics
  remain opt-in through `includeBattleSummaries`.
- Added `compareStressReports()` and `npm run compare -- [baseline] [candidate]`
  comparing win rate, battle duration, per-character damage and survival, skill
  damage per use, and configuration differences between two reports. Legacy 0.1.4
  reports load for summary-level comparison only; per-skill and per-battle diffs
  require both sides to be 0.1.5 or newer.
- Added regression coverage for event attribution, streaming aggregation,
  difficulty scoring, AI metrics, cross-build comparison and legacy report
  compatibility.

## 0.1.4: deterministic battle stress testing

- Added a headless seeded batch simulator with configurable battle count, seed range,
  per-battle actor-turn limits, controller policy and optional per-battle summaries.
- Added deterministic replay checks at a configurable interval; replay mismatches retain
  the failing seed and are reported separately from battle crashes.
- Added post-battle state validation for actor identity, HP/MP bounds, alive/defeated
  consistency, status/shield storage, shield values, round counters and RNG state.
- Added machine-readable balance metrics for outcomes, win rate, rounds, turns, damage,
  shield absorption, healing, skill usage, basic attacks, deaths, status applications
  and rejected decisions, plus median and 95th-percentile battle duration.
- Added a configurable actor-turn safety limit to stop runaway battle loops and report
  the reproducible seed as a TURN_LIMIT failure.
- Added `npm run stress -- [battleCount] [startSeed]` for local batch runs.
- Added stress-runner regression tests for batch reports, replay determinism, turn-limit
  detection, invalid-state detection and configuration validation.
- Corrected package and internal changelog version metadata to 0.1.4; the preceding
  combat interaction hardening release is 0.1.3.

## 0.1.3: combat interaction hardening

- Fixed cooldown timing: a newly assigned cooldown no longer loses a turn at the
  actor's very next turn-start. A cooldown of N now keeps the skill unavailable
  for N complete subsequent actor turns.
- Implemented explicit stackable-status accumulation with independent durations.
  Stack count now scales stat modifiers, DoT ticks, healing-over-time, damage
  modifiers and resistance modifiers; non-stackable reapplication still refreshes
  duration without increasing potency.
- Added integration coverage for DoT/shield ordering, resistance before shield
  absorption, independent status-stack expiry and potency, cooldown timing,
  conditional enemy AI skill selection, and multi-hit termination on defeat.
- Added an interpreter-level regression test confirming skill use marks cooldowns
  as newly applied.

## 0.1.2: combat reliability pass

- Damage calculations clamp critical chance to 0–100%, prevent negative defense from
  amplifying damage, validate damage power and reject invalid RNG outputs.
- Damage and healing application reject negative and non-finite amounts.
- Status application validates IDs, payloads, durations, stackability and DoT values;
  defeated actors no longer receive new statuses.
- Cooldown helpers validate skill keys and costs, handle malformed cooldown state safely,
  and ignore non-finite MP discounts.
- Skill execution validates living targets and correct target sides before payment.
  If a skill handler throws, in-memory combatant state, RNG state, spawned actors and
  battle timers are restored before the error is rethrown. Already-emitted UI messages
  and external event-listener side effects cannot be rolled back.
- Enemy targeting handles missing/invalid HP and stat values safely; AI policy validation
  rejects malformed HP thresholds, condition keys and action definitions.
- Added isolated regression coverage for damage, status, cooldown, skill transaction and AI
  boundaries.

## 0.1.1: bug fix for probability validation in the skill interpreter

- Probabilities must be numeric, finite, and within 0–100. Invalid inputs throw a
  descriptive `RangeError` without consuming RNG state.
- Deterministic behavior preserved for valid inputs.
- Added four tests covering seed normalization, deterministic sequences, boundaries
  and invalid inputs.

## 0.1.0: clean start

- Created from the B6.4B prototype with all content removed: characters, enemies,
  encounters, skill data, faction/tactical AI, reference data, reports and old docs.
- Engine, systems and UI kept as-is, except:
  - No default roster or encounter. `createBattle` needs `partyFactory`/interactive
    selection and either `encounter` or `opponentFactory`.
  - Content loaders (`characters/skills.js`, `roster.js`, `enemies.js`) read from empty registries.
  - Faction list in `systems/factionAffinities.js` is empty.
  - Passive default status id `verraToxicResistance` renamed to `affinityResistance`.
- Removed CLI simulation and experiment tools (they were built around the old roster).
- Removed the prototype character-specific passive handlers (catalyst, tether, reinforcement,
  fracture, recoil dampeners and resistance-on-heal), the `consumeTetherMarks` effect and its
  validation, and old status labels.
- Terminal I/O moved out of `core/`: `createBattle` takes an injected `ui` (silent headless
  default, `ui/terminal.js` for readline play). `battleLog` moved to `core/`. The `input`
  and `promptOutput` options moved to `createTerminalUI`.
- Content registries now support `register(id, definition)`; factions use `registerFaction()`.
- Party/roster minimums relaxed: `maxActive` is a cap, rosters and encounter waves need only one combatant.
- Node engine requirement raised to 18.17 (recursive `readdir` used by the layering test).
- Fresh tests: engine smoke, determinism, reserve deployment, empty-registry guards,
  registration, injected UI, layering guard and small parties.


### Architecture follow-up — shared runtime contracts
- Moved shared combat-event vocabulary/dispatch validation and skill-message formatting into canonical `runtime/` modules.
- Kept `core/` compatibility facades for existing consumers while removing those core-path dependencies from systems and AI.
