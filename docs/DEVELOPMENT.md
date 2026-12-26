# Development Guide

Repository workflow and verification expectations for changes to Kyu Combat Engine.

## 1. Runtime and conventions

- JavaScript: CommonJS for Node-side modules; browser code also contains ES modules.
- Node.js 18.17 or newer.
- No third-party Node runtime dependencies are currently required.
- Keep the project in JavaScript; TypeScript migration is not part of the current plan.
- Keep package version/release metadata unchanged unless a version increment is explicitly requested.

## 2. Verification

Run the consolidated verification command before packaging:

```bash
npm run verify
```

It syntax-checks JavaScript, runs the Node test suite and validates registered content profiles. Individual checks:

```bash
npm test
npm run check:syntax
npm run validate:profiles
```

For encounter changes, also run `npm run benchmark:encounters -- [battles] [seed] [output.json]`. For balance/AI changes, use deterministic seeds and compare before/after reports. Do not silently raise turn caps or weaken assertions to hide regressions.

## 3. Testing expectations

- Unit tests cover domain rules and isolated mechanics.
- Integration tests cover skills, effects, passives, statuses, shields, summons, AI and encounter flow.
- Profile tests cover content validation and profile isolation.
- Adapter tests cover browser behavior and the reusable terminal presentation adapter without importing adapters into combat core. Terminal battle gameplay is not a built-in application entry point.
- Simulator tests cover deterministic batches, benchmarks, statistics, replay and report compatibility.

Prefer behavior assertions over implementation-detail assertions. Preserve regression coverage when moving modules.

## 4. Architecture rules

The intended dependency direction is **Domain → Combat Core → Content Composition → Adapters/Tooling**. In more detail:

- Domain rules/value concepts must not depend on orchestration, profile content, UI, filesystem or simulator code.
- Combat core may depend on domain and its own ports/contracts; it must not import browser/terminal adapters or analysis tooling.
- Content may depend on domain and explicit combat extension contracts; it must not depend on UI, CLI or simulator implementation.
- Adapters translate external input/output to application/core contracts.
- Tooling orchestrates the engine through profile/application interfaces; engine code must not import tooling.
- Tests may depend on all layers. Production modules must not import `test/` or `testkit/`.

The repository is mid-transition. See [Architecture](ARCHITECTURE.md) for current pressure points and staged migration. Do not perform a broad folder move without updating imports, compatibility entry points, tests, package scripts and documentation in the same change.

## 5. Public API and compatibility

- `api/index.js` is the supported package-root API. Add exports deliberately and document their contracts before exposing them.
- `npm start` launches `adapters/browser/server.js`, the default browser application. `index.js` remains a historical diagnostic facade; direct execution also opens the browser app. It is not the package `main` entry.
- Do not remove legacy facades based only on an in-repository search. Follow the removal gates in [Compatibility and Deprecations](COMPATIBILITY.md).
- Profile registration is process-local. Do not treat it as a persistent plugin catalog or save-game registry.

## 6. Change workflow

1. Inspect the current baseline and affected boundaries.
2. Define behavior and compatibility constraints before moving files.
3. Make one cohesive change at a time.
4. Add/update tests at the boundary being changed.
5. Run targeted tests, then `npm run verify`.
6. Update relevant guides/reference and changelog when behavior or architecture changes.
7. Package only after tests and archive integrity checks pass.

## 7. Distribution

The package is private and no license is included. Do not publish to npm or imply an open-source license. GitHub distribution and manual ZIP packaging are separate release activities.
