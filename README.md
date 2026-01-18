# GlowMark ✨

GlowMark is a VS Code extension for collaborative, color-rich highlights with optional notes. Pick a color, drop a note, and keep everything synced through a lightweight server.

## Why GlowMark? 💡

- Color-first highlights with a quick palette and picker
- Notes that follow your cursor inside a highlight
- Sidebar workflow: highlight + edit + config in one place
- Team-ready sync via a simple REST server (no auth yet)

## Monorepo Layout 📦

- `packages/extension` - VS Code extension
- `packages/server` - Collaboration server (Express)

## Quick Start 🚀

### 1) Install deps

```bash
pnpm install
```

### 2) Run the server

```bash
pnpm run server:build
pnpm run server:start
```

### 3) Run the extension

```bash
pnpm run watch:extension
```

Then open `packages/extension` in VS Code and press `F5` to launch the Extension Development Host.

## Usage ✅

- Right-click a selection:
  - `Highlight Selection`
  - `Highlight Selection (Pick Color)`
  - `Remove Highlight`
- Use the GlowMark sidebar to:
  - Pick colors and highlight your selection
  - Add or edit notes for the current highlight
  - Adjust server settings and polling

## Notes & Editing 📝

- Add a note under the color selection before clicking **Highlight Selection**.
- Move your cursor inside an existing highlight to load and edit its note.
- Tabs in the note editor insert 4 spaces.

## Config & Sync ⚙️

GlowMark reads and writes workspace config here:

```
.vscode/glowmark.server.json
```

Example:

```json
{
  "projectId": "85f029fe-262d-45b2-ac53-72ddb6a7e786",
  "serverUrl": "http://localhost:4000",
  "pollIntervalMs": 5000
}
```

- If `projectId` is missing, the extension creates one on the server.
- Polling keeps highlights up-to-date (min 1000ms).

## Server API 🔌

Base URL: `http://localhost:4000`

- `GET /health`
- `POST /projects` -> `{ id }`
- `GET /projects/:id`
- `GET /projects/:id/highlights`
- `PUT /projects/:id/highlights`
- `GET /projects/:id/settings`
- `PUT /projects/:id/settings`

Data is stored locally at `packages/server/data.json`.

## Scripts 🛠️

```bash
pnpm run build:extension
pnpm run watch:extension
pnpm run lint:extension
pnpm run server:build
pnpm run server:start
pnpm run server:dev
```

## Roadmap ✨

- Real-time sync (WebSocket)
- Authentication and multi-team workspaces
- Searchable highlight index

---

Made to keep your code reading bright and organized. 💛
