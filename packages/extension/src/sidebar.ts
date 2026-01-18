import * as vscode from "vscode";

import {
  alphaFromColor,
  getColorOptions,
  getDefaultColor,
  hexToRgba,
  rgbaToHex,
} from "./colors";
import {
  findHighlightAtOffset,
  normalizeHighlights,
  overlapsSelection,
} from "./highlights";
import { keyOf, load, save } from "./store";
import type { Store } from "./types";

function buildSidebarHtml(
  defaultHex: string,
  palette: string[],
  pollIntervalMs: number,
  serverUrl: string,
  projectId: string,
): string {
  const swatches = palette
    .map(
      (hex) =>
        `<button class="swatch" data-color="${hex}" style="background:${hex}"></button>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Paper Highlighter</title>
    <style>
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        padding: 12px;
        color: #111;
        margin: 0;
        min-height: 100vh;
        box-sizing: border-box;
        overflow: hidden;
      }
      .container {
        height: calc(100vh - 24px);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .content {
        overflow: auto;
        padding-bottom: 6px;
      }
      .note {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .note label {
        font-size: 12px;
        color: #111;
        background: #fff;
        border: 1px solid #ddd;
        border-radius: 6px;
        padding: 4px 6px;
        width: fit-content;
      }
      .note textarea {
        width: 100%;
        box-sizing: border-box;
        min-height: 60px;
        resize: vertical;
        padding: 6px 8px;
        border-radius: 6px;
        border: 1px solid #ddd;
        font-size: 12px;
        background: #fff;
        color: #111;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 10px;
      }
      .swatches {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(22px, 1fr));
        gap: 6px;
        margin: 8px 0 12px;
      }
      .swatch {
        width: 22px;
        height: 22px;
        border-radius: 5px;
        border: 1px solid #ddd;
        cursor: pointer;
      }
      button {
        width: 100%;
        border: none;
        background: #2d7cf8;
        color: white;
        padding: 8px 10px;
        border-radius: 6px;
        cursor: pointer;
        font-weight: 600;
      }
      #toggleConfig {
        margin-bottom: 8px;
      }
      #value {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
        padding: 2px 6px;
        border-radius: 6px;
        border: 1px solid #ddd;
        background: #fff;
        color: #111;
      }
      .config {
        margin-top: auto;
        padding-top: 10px;
        padding-bottom: 8px;
        border-top: 1px solid #e6e6e6;
        background: inherit;
      }
      .config-row {
        display: grid;
        grid-template-columns: 90px 1fr;
        gap: 8px;
        align-items: center;
        margin-bottom: 8px;
      }
      .config label {
        font-size: 12px;
        color: #111;
        background: #fff;
        border: 1px solid #ddd;
        border-radius: 6px;
        padding: 4px 6px;
        text-align: left;
      }
      .config input {
        width: 100%;
        box-sizing: border-box;
        padding: 6px 8px;
        border-radius: 6px;
        border: 1px solid #ddd;
        font-size: 12px;
        background: #fff;
        color: #111;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="content">
        <div class="row">
          <input id="color" type="color" value="${defaultHex}" />
          <span id="value">${defaultHex}</span>
        </div>
        <div class="swatches">${swatches}</div>
        <div class="note">
          <label for="note">Note</label>
          <textarea id="note" placeholder="Optional note..."></textarea>
        </div>
        <button id="apply">Highlight Selection</button>
      </div>
      <div class="config">
        <button id="toggleConfig" type="button">Hide Config</button>
        <div id="configFields">
          <div class="config-row">
            <label for="serverUrl">Server URL</label>
            <input id="serverUrl" type="text" value="${serverUrl}" />
          </div>
          <div class="config-row">
            <label for="projectId">Project ID</label>
            <input id="projectId" type="text" value="${projectId}" />
          </div>
          <div class="config-row">
            <label for="poll">Poll (ms)</label>
            <input id="poll" type="number" min="1000" step="500" value="${pollIntervalMs}" />
          </div>
          <button id="saveConfig">Save Config</button>
        </div>
      </div>
    </div>
    <script>
      const vscode = acquireVsCodeApi();
      const colorInput = document.getElementById("color");
      const value = document.getElementById("value");
      const apply = document.getElementById("apply");
      const note = document.getElementById("note");
      const serverUrl = document.getElementById("serverUrl");
      const projectId = document.getElementById("projectId");
      const poll = document.getElementById("poll");
      const saveConfig = document.getElementById("saveConfig");
      const toggleConfig = document.getElementById("toggleConfig");
      const configFields = document.getElementById("configFields");
      let configOpen = true;
      const swatches = document.querySelectorAll(".swatch");

      function updateValue() {
        value.textContent = colorInput.value;
      }

      colorInput.addEventListener("input", updateValue);
      updateValue();

      swatches.forEach((btn) => {
        btn.addEventListener("click", () => {
          const color = btn.getAttribute("data-color");
          if (color) {
            colorInput.value = color;
            updateValue();
          }
        });
      });

      apply.addEventListener("click", () => {
        vscode.postMessage({
          type: "apply",
          color: colorInput.value,
          note: note.value
        });
      });

      saveConfig.addEventListener("click", () => {
        const pollValue = Number(poll.value);
        vscode.postMessage({
          type: "config",
          serverUrl: serverUrl.value,
          projectId: projectId.value,
          pollIntervalMs: pollValue
        });
      });

      toggleConfig.addEventListener("click", () => {
        configOpen = !configOpen;
        configFields.style.display = configOpen ? "block" : "none";
        toggleConfig.textContent = configOpen ? "Hide Config" : "Show Config";
      });

      window.addEventListener("message", (event) => {
        const msg = event.data;
        if (msg?.type === "note") {
          note.value = msg.note || "";
        }
      });
    </script>
  </body>
</html>`;
}

export class SidebarColorPickerProvider implements vscode.WebviewViewProvider {
  static readonly viewType = "paperHighlighter.sidebar";
  private view?: vscode.WebviewView;

  constructor(
    private readonly applyEditor: (editor: vscode.TextEditor) => void,
    private readonly onStoreUpdated?: (store: Store) => void,
    private readonly onConfigChanged?: (cfg: {
      serverUrl: string;
      projectId: string;
      pollIntervalMs: number;
    }) => void,
    private readonly getConfig?: () => {
      serverUrl: string;
      projectId: string;
      pollIntervalMs: number;
    },
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView) {
    this.view = webviewView;
    webviewView.webview.options = { enableScripts: true };
    this.render();

    webviewView.webview.onDidReceiveMessage((msg) => {
      if (msg?.type === "apply" && typeof msg.color === "string") {
        const note =
          typeof msg.note === "string" ? msg.note : "";
        this.applyHighlight(msg.color, note);
        return;
      }
      if (
        msg?.type === "config" &&
        typeof msg.serverUrl === "string" &&
        typeof msg.projectId === "string" &&
        typeof msg.pollIntervalMs === "number"
      ) {
        if (this.onConfigChanged) {
          this.onConfigChanged({
            serverUrl: msg.serverUrl,
            projectId: msg.projectId,
            pollIntervalMs: msg.pollIntervalMs,
          });
        }
      }
    });
  }

  refresh() {
    if (!this.view) return;
    this.render();
  }

  updateNote(note: string) {
    if (!this.view) return;
    this.view.webview.postMessage({ type: "note", note });
  }

  private render() {
    if (!this.view) return;
    const defaultColor = getDefaultColor();
    const defaultHex = rgbaToHex(defaultColor) ?? "#ffff00";
    const palette = getColorOptions()
      .map((c) => rgbaToHex(c))
      .filter((c): c is string => Boolean(c));
    const config = this.getConfig
      ? this.getConfig()
      : { serverUrl: "", projectId: "", pollIntervalMs: 5000 };
    this.view.webview.html = buildSidebarHtml(
      defaultHex,
      palette,
      config.pollIntervalMs,
      config.serverUrl,
      config.projectId,
    );
  }

  reveal() {
    if (this.view) {
      this.view.show(true);
      return;
    }
    void vscode.commands.executeCommand(
      "workbench.view.extension.paperHighlighter",
    );
  }

  private applyHighlight(hex: string, note: string) {
    const ed = vscode.window.activeTextEditor;
    if (!ed) {
      return;
    }

    const defaultAlpha = alphaFromColor(getDefaultColor()) ?? 0.4;
    const color = hexToRgba(hex, defaultAlpha);

    const store = load();
    const key = keyOf(ed.document.uri);
    const trimmedNote = note.trim();
    const list = store[key] ?? [];
    const normalized = normalizeHighlights(
      ed.document,
      list,
      getDefaultColor(),
    );
    const setNote = (h: { note?: string }) => {
      if (trimmedNote) {
        h.note = trimmedNote;
      } else {
        delete h.note;
      }
    };

    if (ed.selection.isEmpty) {
      const offset = ed.document.offsetAt(ed.selection.active);
      const hit = findHighlightAtOffset(normalized, offset);
      if (!hit) {
        return;
      }
      hit.color = color;
      setNote(hit);
      store[key] = normalized;
      save(store);
      if (this.onStoreUpdated) this.onStoreUpdated(store);
      this.applyEditor(ed);
      return;
    }

    const startOffset = ed.document.offsetAt(ed.selection.start);
    const endOffset = ed.document.offsetAt(ed.selection.end);
    const hit = normalized.find((h) =>
      overlapsSelection(h, startOffset, endOffset),
    );
    if (hit) {
      hit.color = color;
      setNote(hit);
    } else {
      normalized.push({
        startOffset,
        endOffset,
        color,
        note: trimmedNote || undefined,
      });
    }
    store[key] = normalized;
    save(store);
    if (this.onStoreUpdated) this.onStoreUpdated(store);
    this.applyEditor(ed);
  }
}
