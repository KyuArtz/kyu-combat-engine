# User Guide

Practical instructions for running Combat Lab, playing battles and using the analysis tools.

## 1. Setup

- Node.js 18.17 or newer.
- No third-party Node runtime dependencies are required.
- Extract or clone the project, open a terminal in the project root, and run:

```bash
npm test
npm run combatlab:web
```

The browser server binds to `127.0.0.1:4173` by default. Open `http://127.0.0.1:4173`.

To start with FOD content, run `npm run fod:web`. `combatlab:web` defaults to LOTC; `lotc:web` explicitly selects LOTC.

## 2. Browser Combat Lab

The browser application provides four persistent work areas:

1. **Character roster** — inspect profile characters and combat information.
2. **Multi-battle analysis** — run repeatable battle batches and inspect aggregate results.
3. **Formation & team composition** — configure active/reserve deployment and compare candidate teams.
4. **Import & compare previous runs** — import portable experiment files and compare compatible reports.

The battle arena presents active units, HP/MP, combat feedback, status effects, summons, the battle log and a lineup reference. The lineup reference exposes fuller character/enemy information than compact arena cards.

LOTC and FOD have separate rosters, enemy catalogs, skill sets, AI policies and encounter catalogs. Encounter IDs are profile-scoped.

## 3. Terminal battle

```bash
npm run lotc
```

Supported environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `KYU_SEED` | Random | Seed the battle for reproducibility. |
| `KYU_ENCOUNTER` | Profile default | Select an encounter ID. |
| `KYU_SCHEDULER` | `threshold` | Select `threshold` or `legacy` readiness scheduling. |
| `KYU_OPENING` | `player-first` | Select `player-first` or `speed` opening initiative. |

PowerShell example:

```powershell
$env:KYU_SEED = "12345"
$env:KYU_ENCOUNTER = "lotc_ashen_border"
npm run lotc
```

## 4. Deployment and encounters

The browser deployment panel supports 1–5 active slots and 0–4 reserve slots, with a combined maximum of five. The default is 3 active plus 2 reserve. Selected characters fill active slots first, then reserve slots. Unselected characters are not deployed.

Each profile has its own default three-wave combat trial. Veteran encounters remain separately selectable in encounter-aware tooling.

## 5. Analysis workflows

### Batch and stress simulation

```bash
npm run stress -- [battle-count] [start-seed]
```

Run repeatable profile battles using a fixed seed range. The browser also provides a batch-analysis panel.

### Benchmarks

```bash
npm run benchmark -- run [profile] [battles] [seed] [output.json]
npm run benchmark -- compare <baseline.json> <candidate.json>
npm run benchmark:encounters -- [battles] [seed] [output.json]
```

The encounter benchmark compares registered default and veteran scenarios for LOTC and FOD. Treat benchmark flags as investigation prompts, not automatic balance verdicts.

### Team composition

Use the browser Formation & team composition panel to compare candidate teams using shared seeds. Results include win-rate estimates, heuristic role coverage and statistical comparison metadata. Role coverage is heuristic; it does not prove that a team is optimal.

### Replay

```bash
npm run replay -- [seed] [output-file]
```

Replay records preserve configuration, event trace, final state/RNG snapshot and an integrity hash for deterministic reproduction checks.

### Experiment portability

The browser can export batch and composition reports as JSON or CSV. JSON is the full-fidelity exchange format; CSV is a flattened spreadsheet view.

```bash
npm run experiment -- export report.json json experiment.json "Baseline run"
npm run experiment -- export report.json csv experiment.csv "Baseline run"
npm run experiment -- validate experiment.json
npm run experiment -- compare baseline.experiment.json candidate.experiment.json comparison.json
```

Imported experiment files are validated before comparison. Comparisons warn when profile identity or configuration differs.

### Profile validation

```bash
npm run validate:profiles
```

This checks registered profiles, roster consistency, actor factory output, skill-set structure and mutable actor isolation.

## 6. Command reference

| Command | Purpose |
|---|---|
| `npm test` | Run the Node.js regression suite. |
| `npm run verify` | Syntax-check source, run tests and validate profiles. |
| `npm run check:syntax` | Run syntax checks only. |
| `npm run lotc` | Start a LOTC terminal battle. |
| `npm run combatlab:web` | Start the browser lab with default LOTC profile. |
| `npm run lotc:web` | Start the browser lab with LOTC. |
| `npm run fod:web` | Start the browser lab with FOD. |
| `npm run stress -- [count] [seed]` | Run seeded headless stress battles. |
| `npm run compare -- baseline.json candidate.json` | Compare stress-test reports. |
| `npm run replay -- [seed] [output-file]` | Create and verify a replay record. |
| `npm run benchmark -- run ...` | Run a profile benchmark suite. |
| `npm run benchmark -- compare ...` | Compare benchmark reports. |
| `npm run benchmark:encounters -- [count] [seed] [output.json]` | Benchmark default and veteran encounters for both profiles. |
| `npm run validate:profiles` | Validate all registered profiles. |
| `npm run experiment -- ...` | Export, validate or compare experiment envelopes. |
| `npm run portraits -- ...` | Build or verify browser portrait thumbnails. |

## 7. Portrait assets

```bash
npm run portraits
npm run portraits -- --force
npm run portraits -- --check
npm run portraits -- --prune
```

This workflow requires Python 3 and Pillow (`pip install pillow`). `--check` verifies generated thumbnails; `--prune` removes thumbnails whose source portrait no longer exists. Commit generated thumbnails with source portraits when updating portrait content.

## 8. Operational notes

- `PORT` changes the browser server port; default `4173`.
- `COMBATLAB_PROFILE` selects `lotc` or `fod` for `combatlab:web`; default `lotc`.
- The browser API returns `400` for malformed JSON, `422` for valid but rejected input, `413` for oversized request bodies and `500` for unexpected server failures.
- The package is marked `private`; it is not intended for npm publishing.
- No license is currently included. Decide on a license before accepting outside contributions or distributing under an open-source license.

For development and verification expectations, see the [Development Guide](DEVELOPMENT.md).


## Runtime port injection

Advanced integrations can supply `contentPort`, `rngPort` and `eventPort` to a profile's `createBattle` method. A content port provides `encounters`, `validateEncounterData`, `createEncounterWaveEnemies`, `createEncounterReinforcements`, `createPlayableRoster`, `playableFactions`, `createSkills` and `enemyPolicies`; optional `getCharacterPreview(actor)` supplies profile-specific character details to terminal deployment selection. The profile wrapper supplies profile-owned defaults and accepts overrides through `contentPort`. The legacy `content` option remains supported; partial legacy overrides are merged with compatibility defaults. Do not pass two different objects as `contentPort` and `content`. An RNG port implements `createState(seed)` and `nextFloat(state)`. An event port implements synchronous `emit(type, payload)`, `on(type, handler)` and `onAny(handler)`. The default ports are suitable for ordinary battles. Custom RNG state should remain serializable to support snapshots and deterministic replay. The legacy `events` option remains supported as an alias for `eventPort`.

## 6. Integration ports

`createBattle` supports injected RNG, event, content and presentation ports. The preferred presentation option is `presentationPort`, which implements `ask`, `close`, `showParty`, `showStatus`, `createBattleMenu`, `createDeploymentSelector` and `log`. Existing integrations may continue using `ui` and `output`; these are adapted automatically. Browser and batch-simulation workflows route profile battle creation through the application composition root.
