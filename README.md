# Combat Lab 0.1.12


A profile-driven turn-based combat engine and browser testing laboratory. The npm package is named `kyu-combat-engine`; the user-facing product remains Combat Lab. The engine is content-neutral; LOTC and FOD are separate content profiles with isolated enemy archetypes, enemy skill sets, AI policies and encounter catalogs. Combat Lab provides battle playback, event inspection, state diagnostics, battle reports, multi-battle batch analysis (Phase 7), wave-aware encounter analytics, enemy AI diagnostics, difficulty consistency distributions, encounter scenarios, team composition comparisons, heuristic role coverage, statistical analysis, replay tools, regression benchmarks, profile validation and experiment portability. Pair-correlation scoring is intentionally excluded to keep conclusions conservative.

## Requirements

- Node.js 18.17+
- No third-party runtime dependencies

## Quick start

Clone or extract the project, then from the project root run:

```bash
npm test
npm run combatlab:web
```

There are no third-party runtime dependencies, so `npm install` is not required for the current version. The first command runs the tests; the second starts the local browser UI.

The web interface binds to `127.0.0.1:4173` by default. Open that address in a browser. For another profile:


```bash
npm run fod:web
# or set COMBATLAB_PROFILE=lotc and start combatlab:web
```

### Environment configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4173` | Browser server port |
| `COMBATLAB_PROFILE` | `lotc` | Select the browser content profile (`lotc` or `fod`) |
| `KYU_SEED` | random | Seed a terminal battle for reproducibility |
| `KYU_ENCOUNTER` | profile default | Select a terminal encounter ID |
| `KYU_SCHEDULER` | `threshold` | Terminal battle readiness scheduler (`threshold` or `legacy`) |
| `KYU_OPENING` | `player-first` | Terminal opening initiative (`player-first` or `speed`) |

## Commands

| Command | Purpose |
|---|---|
| `npm test` | Run the regression suite |
| `npm run lotc` | Launch a LOTC terminal battle |
| `npm run stress -- [count] [seed]` | Run seeded headless battle stress tests |
| `npm run compare -- baseline.json candidate.json` | Compare stress-test reports |
| `npm run replay -- [seed] [output-file]` | Create and verify a reproducible sample replay record |
| `npm run benchmark -- run [profile] [battles] [seed] [output.json]` | Run and save a baseline benchmark suite |
| `npm run benchmark -- compare <baseline.json> <candidate.json>` | Compare benchmark reports and flag regression shifts |
| `npm run benchmark:encounters -- [battles] [seed] [output.json]` | Benchmark the starter and veteran encounter of LOTC and FOD (defaults: 100 battles, seed 62000, `benchmark-encounters.json`) |
| `npm run combatlab:web` | Launch the neutral browser lab |
| `npm run fod:web` | Launch the browser lab with FOD content |
| `npm run lotc:web` | Launch the browser lab with LOTC content |
| `npm run verify` | Syntax-check JavaScript, run tests and validate registered profiles |
| `npm run check:syntax` | Syntax-check JavaScript files only |

The repository verification workflow runs `npm run verify` on Node 18.17, 20 and 22 for pushes and pull requests.

The local web API returns `400` for malformed JSON, `422` for valid-but-rejected input, `413` for oversized request bodies and `500` for unexpected server failures.

## Analysis tools

- **Phase 7 multi-battle simulation:** repeatable batches with configurable battle count, seed range, turn limit and controller policy; aggregates outcomes, win rate, battle length, character/skill analytics, and failures. The browser UI includes a headless multi-battle panel; CLI stress runs are available separately.
- **Battle reports:** outcome, duration, team/faction totals, character performance and skill usage.
- **Event Inspector:** filter and inspect the structured combat timeline.
- **Integrity diagnostics:** inspect battle-state consistency without mutating state.
- **Batch simulation:** run seeded multi-battle tests and aggregate performance.
- **Scenario Builder:** choose encounter profiles and enemy-count/strength parameters.
- **Composition analysis:** compare candidate teams with shared seed ranges.
- **Role coverage:** summarizes heuristic role breadth for tested teams. Pair-correlation scoring was removed to keep the lab focused and avoid overstating observational results.
- **Statistical analysis (0.1.8):** Wilson 95% confidence intervals, exploratory two-proportion tests and Bonferroni-adjusted p-values. Comparisons are observational, share samples and should not be interpreted as causal proof.
- **Advanced encounter analytics (0.1.11):** wave timing, damage and enemy knockout breakdowns, reinforcement counts, per-enemy targeting diagnostics, rejected decisions and turns with no event-observed effect. Seeded batches report difficulty/round/survival distributions and sample-quality labels; build comparisons include difficulty and AI diagnostic deltas. Composition analysis also includes each team’s difficulty score and enemy-AI diagnostics. Distribution sample labels are low below 30 battles, moderate from 30–99, and strong from 100 onward. These are heuristics, not proof of optimal AI or calibrated player-perceived difficulty.
- **Regression benchmarks (Phase 14):** scenario-based baseline runs and comparisons for win rate, damage, battle length, survival, difficulty and enemy AI diagnostics; low-sample warnings; candidate failure alerts; character-level damage/survival deltas. Benchmark flags are diagnostic and require review, not automatic balance verdicts.
- **Combat UI/UX overhaul (0.1.12):** separated the browser workspace into persistent Character roster, Multi-battle analysis, Formation & composition, and Import & compare tabs; compacted roster and combat cards; added active/reserve/incapacitated status presentation, passive summon pills and targetable summon cards; added an arena fullscreen stage that keeps the command dock visible; and added floating critical, healing, shield and status feedback. Browser rendering and workspace state are split into focused ES modules. Combat rules and encounter balance are unchanged.
- **Encounter benchmarks (0.1.11):** `npm run benchmark:encounters` runs the starter and veteran encounter of each profile with the first three playable characters, the `ai-basic` policy, a 500-turn limit and one shared seed range, then saves a single JSON report with every scenario's configuration and metrics. Seeded batches and benchmark scenarios accept an optional `encounterId`; it is validated against the active profile and recorded in the report configuration. Benchmark comparisons flag encounter changes and still accept older reports that have no `encounterId`. The default output name matches the `benchmark-*.json` ignore rule, so generated reports are not committed by accident.

## Project structure

- `core/` — battle orchestration, state, turns, event stream, reports, validation, skill interpretation and the shared battle log.
- `systems/` — damage, shields, statuses, cooldowns, formation, passives and supporting mechanics.
- `characters/`, `data/` — engine registries, actor factories and shared training opponents for explicit test use.
- `content/profiles/` — profile registry and LOTC/FOD adapters; profile IDs are `lotc` and `fod`.
- `content/lotc/`, `content/fod/` — profile-specific characters, rosters, skills, enemies, AI policies and encounters.
- `content/shared/` — shared content runtime handlers and profile-scoped enemy/encounter loader factory.
- `simulator/` — stress, batch, build comparison, composition, role coverage, statistics and replay tools.
- `docs/` — project documentation and changelog history.
- `ai/` — generic targeting and enemy decision logic.
- `ui/` — terminal interface and browser Combat Lab; browser workspace state and combat presentation are separated into ES modules.
- `test/` — regression tests; kept as part of the baseline to protect engine behavior.

## Profile-authored encounters (0.1.9)

LOTC and FOD now ship separate enemy and encounter catalogs. LOTC defaults to `lotc_ashen_border`; FOD defaults to `fod_salvage_intercept`. Each catalog includes enemy archetypes, declarative enemy skills, profile-specific AI policies, multi-wave encounters and defeat-count reinforcements. Enemy definitions and encounter IDs remain isolated from the engine-level registries in `data/`.

An explicit `encounter` selects another encounter from the active profile. An explicit `opponentFactory` continues to take precedence and is useful for faction matches, tests and custom simulations. Shared training opponents remain available through `data/trainingOpponents.js` but are no longer the default profile battle.

### Veteran encounters (0.1.11)

Each profile also ships one optional three-wave veteran encounter next to its default. Defaults are unchanged.

| Profile | Encounter | Waves | Reinforcement |
|---|---|---|---|
| LOTC | `lotc_ashen_siege` — Ashen Siege Line | `siege-vanguard`, `siege-casters`, `siege-commander` | `siege-last-hound` adds one Ember Hound after five enemy defeats |
| FOD | `fod_relay_breach` — Relay Breach Protocol | `breach-screen`, `breach-disruptors`, `breach-overseer` | `breach-last-hunter` adds one Scrap Hunter after five enemy defeats |

Select them with the `encounter` battle option, or with `encounterId` in batch and benchmark runs. The browser lab does not offer an encounter picker yet. Stat overrides are initial calibration values rather than fixed balance decisions. Calibration run (100 battles per scenario, seeds 62000–62099, `ai-basic`, 500-turn limit, first three playable characters, zero simulation failures):

| Scenario | Win rate | Avg rounds | Difficulty | Ally survival | Remaining HP |
|---|---:|---:|---:|---:|---:|
| LOTC starter | 100% | 4.87 | 5.9 | 100% | 0.933 |
| LOTC veteran | 100% | 11.25 | 27.1 | 84.3% | 0.668 |
| FOD starter | 100% | 10.84 | 7.2 | 100% | 1.000 |
| FOD veteran | 100% | 27.15 | 29.1 | 100% | 0.725 |

The veteran encounters are meaningfully harder and longer, but this party never lost to them under this policy. The five-defeat reinforcement always fires in these encounters because the first two waves contain exactly five enemies.

## Passive abilities (0.1.11)

LOTC and FOD passives are dispatched through the shared passive lifecycle. All 20 FOD roster characters now have executable passive behavior, including battle-start deployment, turn-start/turn-end timing, direct-damage triggers, status stacking and expiration, ally-heal/damage reactions, charge consumption, and multi-target passive damage. The LOTC audit also corrected Evany's Mischief consumption, Molag's temporary displacement immunity, and Arzhelune's Focus trigger. Follow-up balance tuning gives Ren's unspecified next-basic Fire bonus an initial value of 20% MPow, changes Arzhelune's ultimate to four Nature arrows against every active enemy (50% ATK each), and replaces Zenyxia's enemy-specific elemental-weakness check with a reliable 15 RES reduction on all enemies for 2 turns. Meo-9 now scales from Elishia's ATK, dealing 75% normally and 100% during Nanotech Singularity. Passive regression tests are included in `npm run verify`.

## Portraits

Character art lives in `ui/web/portraits/<id>.webp` (the same file names the site's `character*Data.json` files point to). The browser lab loads 400 px thumbnails from `ui/web/portraits/thumb/`; any character without art shows `silhouette.webp`, so partially finished rosters never render broken images.

```bash
npm run portraits               # build thumbnails for new or replaced originals, then print per-profile coverage
npm run portraits -- --force    # rebuild everything
npm run portraits -- --check    # verify only; exits 1 if a thumbnail is missing or stale
npm run portraits -- --prune    # also delete thumbnails whose original was removed
```

Requires Python 3 with Pillow (`pip install pillow`). Replaced originals are detected by content hash, and `npm test` fails if a thumbnail is stale. Commit the `thumb/` folder with the originals.

## Release preparation

- `npm run verify` is the consolidated local verification command.
- `npm run check:syntax` runs syntax checks only.
- The package is marked `private` to prevent accidental npm publishing. GitHub distribution is separate from npm publishing.
- No license is included yet; choose a license before publishing or accepting outside contributions.

## Versioning

The current baseline is **0.1.12**. Release notes are maintained in `docs/CHANGELOG.md`; historical entries are preserved and the latest release entry is kept at the top.

## Profile validation (Phase 15)

Run preflight checks against all registered content profiles before launching the web UI or battles:

```bash
npm run validate:profiles
```

Validation checks profile roster consistency, character identity and core stats, actor factory outputs, skill-set structure, and mutable actor isolation. The browser server validates its active profile at startup and again before profile switching and battle start; the active profile validation report is available at `GET /api/profile/validation`.

## Experiment export and import (Phase 16)

Batch and team-composition results can be exported from the web results panels as JSON or CSV. JSON preserves the experiment envelope, configuration, profile identity, metrics, battle summaries, rankings, role coverage and statistical findings. CSV provides spreadsheet-friendly batch summary/battle/character/skill rows or composition ranking rows.

Import a previous experiment JSON through the **Import & compare previous runs** panel. Imported files are schema-validated and can be compared with the latest same-kind report produced in the current browser session. Comparisons warn when profile identity or configuration differs; composition comparisons match teams by canonical character ID sets.

CLI support is also available:

```bash
# Export a saved batch/composition report JSON to a portable experiment envelope
npm run experiment -- export report.json json experiment.json "Baseline run"

# Export to CSV
npm run experiment -- export report.json csv experiment.csv "Baseline run"

# Validate an imported experiment envelope
npm run experiment -- validate experiment.json

# Compare two saved experiment envelopes (print output or write to a file)
npm run experiment -- compare baseline.experiment.json candidate.experiment.json comparison.json
```

The CSV is a flattened analysis view; JSON is the full-fidelity exchange format. Imported experiment files are treated as untrusted input and validated before comparison.

## Configurable deployment (web UI)

The deployment panel lets you set active slots (1–5) and reserve slots (0–4), with a maximum combined squad size of five. The default remains **3 active + 2 reserve**. Select characters in the desired order: the first selected characters fill active slots, followed by the reserve queue. Only selected characters enter that battle; unselected profile characters are not added as reserves. When the active/reserve settings change, selection is trimmed if it exceeds the new total capacity. Battles cannot start until the selected roster contains at least the active slot count.
