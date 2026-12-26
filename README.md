# Kyu Combat Engine 0.1.12

A profile-driven, turn-based combat engine and combat-testing laboratory. The engine provides deterministic battles, declarative skills, status/effect systems, enemy AI, encounter waves, structured events and simulation tools. LOTC and FOD are separate content profiles.

## Quick start

Requirements: Node.js 18.17 or newer.

```bash
npm test
npm start
```

Open `http://127.0.0.1:4173` in your browser. `npm start` opens the browser Combat Lab with the default LOTC profile. Use `npm run fod:web` to start with the FOD profile.

## Documentation

- [User Guide](docs/USER_GUIDE.md) — setup, browser UI, commands and analysis workflows.
- [Architecture](docs/ARCHITECTURE.md) — system boundaries, dependency rules, current structure and staged target architecture.
- [API Reference](docs/API_REFERENCE.md) — supported package-root API, battle factory and profile discovery.
- [Compatibility and Deprecations](docs/COMPATIBILITY.md) — legacy import paths and retirement policy.
- [Integration Contracts](docs/INTEGRATION_CONTRACTS.md) — runtime ports, portability, persistence and extension limits.
- [Content Authoring](docs/CONTENT_AUTHORING.md) — characters, skills, passives, enemies, AI policies and encounters.
- [Development Guide](docs/DEVELOPMENT.md) — repository workflow, tests, validation and migration rules.
- [Changelog](docs/CHANGELOG.md) — version history and breaking changes.
- [Roadmap](docs/ROADMAP.md) — planned work and architecture migration phases.

The npm package is private and is not published to npm. The current project version is **0.1.12**.
