# Compatibility and Deprecations

This document defines the compatibility policy for the v0.1.13 architecture milestone. It distinguishes supported package API from historical in-repository paths.

## 1. Supported entry points

New applications should import the package root:

```js
const engine = require("kyu-combat-engine");
```

The package root resolves to `api/index.js`. It is the supported public surface. `npm start` and direct `node index.js` launch the browser Combat Lab. `require("kyu-combat-engine/legacy")` exposes historical diagnostic and simulation helper exports only; it no longer starts terminal gameplay.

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
| `testkit/*` | `tooling/simulator/*` helper implementations | Test-facing compatibility exports. Production modules must not import these helpers. |

The browser server and its canonical static assets are under `adapters/browser/`. The copied `ui/web/` asset tree remains as a compatibility mirror; it is not the source of truth for new work. The interactive LOTC terminal battle launchers and the `npm run lotc` command were retired in Phase G. `adapters/terminal/` remains a reusable presentation adapter for embedding and compatibility, not a built-in gameplay entry point.

## 3. Deprecation policy

1. A path is deprecated only after its canonical replacement is documented and covered by a compatibility test.
2. Deprecations are documented here and in the changelog. This project does not emit a process warning from every legacy import because the wrappers are also used by existing tests and older CLI scripts.
3. General-purpose legacy import facades and the copied browser asset mirror are not removed during the v0.1.13 compatibility cycle. Product-facing application commands may be retired when their supported workflow is superseded, with the change documented and tested; Phase G applies this rule to the LOTC terminal gameplay launcher.
4. The earliest planned removal window is v0.2.0, after v0.1.13 has served as a complete migration cycle. Removal still requires a fresh repository-wide import audit, successful tests against canonical paths, and confirmation that documented external/local consumers have a migration route.
5. If an audit finds an active consumer or an unclear behavior difference, the compatibility path stays. A deprecation date is not an automatic deletion instruction. The Phase G removal of the LOTC gameplay launcher is a product-entry-point retirement, not a blanket removal of the terminal presentation adapter.
6. Legacy global registries remain available during this cycle. New profiles must use profile-owned rosters, faction declarations and skill content; built-in LOTC/FOD profile composition must remain independent of the legacy registries.

## 4. Removal gates

Before deleting a compatibility path:

- Search production, test, script, workflow and documentation imports.
- Update active tests and examples to canonical paths while retaining a dedicated compatibility test until the removal release.
- Check the wrapper for behavior beyond simple re-export (especially `core/battle.js`, command launchers and `ui/web/server.js`).
- Run `npm run verify`, profile validation and relevant CLI/browser smoke checks.
- Remove the mapping from this document only in the same change that removes the path.

## 5. Current decision

Phases F and G establish the supported package API, migration policy and browser-first application entry point. Generic compatibility wrappers and the `ui/web/` mirror remain during the v0.1.13 cycle. The interactive LOTC terminal launcher is retired; generic terminal presentation modules remain available for integrations. Further compatibility removal remains conditional on the gates above.
