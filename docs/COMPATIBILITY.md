# Compatibility and Deprecations

This document defines the compatibility policy for the v0.1.13 architecture milestone. It distinguishes supported package API from historical in-repository paths.

## 1. Supported entry points

New applications should import the package root:

```js
const engine = require("kyu-combat-engine");
```

The package root resolves to `api/index.js`. It is the supported public surface. `npm start` and direct `node index.js` continue to launch the historical terminal entry point; `require("kyu-combat-engine/legacy")` exposes that old root module only for the compatibility cycle.

The public API is currently `API_VERSION === "0.1"`. The package remains private and is not published to npm. The API documentation is a source-level contract for local integrations and future distribution planning, not a claim that an npm release has occurred.

## 2. Legacy path inventory

| Legacy path | Canonical location | Current status |
|---|---|---|
| `core/*` | `combat-core/core/*` | Compatibility facades. `core/battle.js` additionally preserves historical default-content composition. |
| `systems/*` | `combat-core/systems/*` or focused `systems/` lifecycle modules | Compatibility facades where a canonical replacement exists. |
| `ai/*` | `combat-core/ai/*` | Compatibility facades. |
| `core/registry.js` | `content/registries/createRegistry.js` | Compatibility facade. |
| `content/profiles/index.js` | `application/profiles/index.js` | Compatibility facade; profile discovery is application-owned. |
| `content/shared/runtime.js` and old shared handler paths | Focused `content/shared/` handler modules and profile-owned handlers | Compatibility facades. |
| `characters/roster.js`, `characters/skills.js`, selected `data/*` registries | Profile-owned content under `content/` | Legacy global registration remains for direct historical callers; built-in profiles no longer depend on it. |
| `simulator/*` | `tooling/simulator/*` | Compatibility launchers/re-exports. |
| `scripts/*` | `tooling/scripts/*` | Compatibility launchers. |
| `ui/terminal/*`, `ui/web/*` | `adapters/terminal/*`, `adapters/browser/*` | Compatibility adapters and browser asset mirror. |
| `content/lotc/launch.js` | `application/launchers/lotcTerminal.js` | Process-forwarding launcher. |
| `testkit/*` | `tooling/simulator/*` helper implementations | Test-facing compatibility exports. Production modules must not import these helpers. |

The browser server and its canonical static assets are under `adapters/browser/`. The copied `ui/web/` asset tree remains because old launchers and tests still exercise those paths; it is not the source of truth for new work.

## 3. Deprecation policy

1. A path is deprecated only after its canonical replacement is documented and covered by a compatibility test.
2. Deprecations are documented here and in the changelog. This project does not emit a process warning from every legacy import because the wrappers are also used by existing tests and older CLI scripts.
3. No compatibility path is removed during the v0.1.13 architecture milestone.
4. The earliest planned removal window is v0.2.0, after v0.1.13 has served as a complete migration cycle. Removal still requires a fresh repository-wide import audit, successful tests against canonical paths, and confirmation that documented external/local consumers have a migration route.
5. If an audit finds an active consumer or an unclear behavior difference, the compatibility path stays. A deprecation date is not an automatic deletion instruction.
6. Legacy global registries remain available during this cycle. New profiles must use profile-owned rosters, faction declarations and skill content; built-in LOTC/FOD profile composition must remain independent of the legacy registries.

## 4. Removal gates

Before deleting a compatibility path:

- Search production, test, script, workflow and documentation imports.
- Update active tests and examples to canonical paths while retaining a dedicated compatibility test until the removal release.
- Check the wrapper for behavior beyond simple re-export (especially `core/battle.js`, command launchers and `ui/web/server.js`).
- Run `npm run verify`, profile validation and relevant CLI/browser smoke checks.
- Remove the mapping from this document only in the same change that removes the path.

## 5. Current decision

Phase F establishes the supported package API and migration policy. It deliberately does not delete the existing wrappers or the `ui/web/` mirror in v0.1.13. The compatibility period starts when the v0.1.13 milestone is adopted as the project baseline; removal remains conditional on the gates above.
