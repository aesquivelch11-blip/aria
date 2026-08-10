# Aria

A calm space for your goals, tasks, and thoughts.

Aria is a desktop app (built with [Tauri](https://tauri.app)) that brings notes, tasks, projects, goals, and a calendar into one local-first SQLite store.

> **Status: alpha.** Built and tested on Windows only — macOS/Linux builds are untested (Tauri targets them, but nobody's verified it yet). Expect rough edges. Not yet recommended for anyone but the curious.

![Aria's current UI](docs/images/screenshot.png)

## Features

- **Databases** — user-created, typed tables (Notion-style, deliberately simpler — see [ADR-0001](docs/adr/0001-databases-tab-simplicity-is-senior.md))
- **Tasks** — dense table view with hover previews
- **Projects, Goals, Notes** — linked via one-way relations
- **Calendar** — local events, with optional Google Calendar sync
- **Home** — a Today/Tomorrow day overview

## Getting started

Requires [Node.js](https://nodejs.org) 22+ and the [Rust toolchain](https://www.rust-lang.org/tools/install) (edition 2021) with Tauri's [platform prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
npm run tauri dev
```

To build a production bundle:

```bash
npm run tauri build
```

### Google Calendar sync (optional)

Calendar sync is off by default and the app runs fine without it. To enable it, create your own OAuth client in the [Google Cloud Console](https://console.cloud.google.com/apis/credentials) (Desktop app type) and set:

```bash
cp .env.example .env
# fill in VITE_GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_SECRET
```

## Development

```bash
npm run check    # build + design/token checks + tests
npm run test     # unit tests (watch mode)
npm run rust:test
```

See [CONTEXT.md](CONTEXT.md) and [docs/adr](docs/adr) for domain language and design decisions, and [docs/superpowers](docs/superpowers) for the specs/plans this app was built from.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
