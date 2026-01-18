# GlowMark ✍️🟨

Sticky highlights for VS Code that stay put as your file evolves.

<p align="center">
  <img alt="GlowMark banner" src="https://capsule-render.vercel.app/api?type=waving&color=FFE86E&height=170&section=header&text=GlowMark&fontSize=42&fontColor=111111&animation=fadeIn" />
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=glowmark">
    <img alt="VS Code Marketplace" src="https://img.shields.io/badge/VS%20Code-Extension-007ACC?logo=visualstudiocode&logoColor=white" />
  </a>
  <img alt="Build" src="https://img.shields.io/badge/build-webpack-1f425f" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-00a86b" />
</p>

## Why this? 🧠

You skim, you mark, you move lines around. GlowMark keeps your selections highlighted even after edits, so your notes don't drift.

## Features ⚡

- Highlight any selection with one command.
- Pick a color in the sidebar picker and keep multiple highlight colors in one file.
- Highlights track inserts and deletes in the file.
- Remove highlights from a selection or cursor location.
- Stored per-workspace in `.vscode/glowmark.json`.

## Quick Start 🚀

1. Select some text.
2. Run `Highlight Selection`.
3. Edit freely; highlights stick.

To remove:

- Select the highlighted region (or place the cursor inside it) and run `Remove Highlight`.

## Commands ⌨️

- `glowMark.highlight` - Highlight Selection
- `glowMark.highlightWithColor` - Open Sidebar Color Picker
- `glowMark.removeHighlight` - Remove Highlight

## Install 🧩

From the repo root, run `pnpm install`, then `pnpm -C packages/extension run compile`, and launch the extension in the VS Code extension host.

## Notes 📝

- Highlights are stored as character offsets and updated on text changes.
- If a highlight becomes empty after edits, it is removed automatically.

## Settings 🎨

- `glowMark.defaultColor` - Default highlight color.
- `glowMark.colors` - Color list used by the pick-color command.
- `glowMark.serverUrl` - Server URL for collaborative highlights.

## Sidebar 🧰

Open the GlowMark sidebar (Activity Bar) and use the view to pick a color and highlight the current selection with one click. The context-menu color command opens this sidebar.

## Collaboration Server 🌐

When `glowMark.serverUrl` is set, the extension looks for `.vscode/glowmark.server.json`. If it does not exist, it registers a new project on the server and writes the ID. If it exists, the extension pulls highlights from the server on startup.

## License 📄

MIT
