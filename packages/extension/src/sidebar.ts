import * as vscode from "vscode";

import {
  alphaFromColor,
  getColorOptions,
  getDefaultColor,
  hexToRgba,
  rgbaToHex,
} from "./colors";
import { keyOf, load, save } from "./store";

function buildSidebarHtml(defaultHex: string, palette: string[]): string {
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
      #value {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
        padding: 2px 6px;
        border-radius: 6px;
        border: 1px solid #ddd;
        background: #fff;
        color: #111;
      }
    </style>
  </head>
  <body>
    <div class="row">
      <input id="color" type="color" value="${defaultHex}" />
      <span id="value">${defaultHex}</span>
    </div>
    <div class="swatches">${swatches}</div>
    <button id="apply">Highlight Selection</button>
    <script>
      const vscode = acquireVsCodeApi();
      const colorInput = document.getElementById("color");
      const value = document.getElementById("value");
      const apply = document.getElementById("apply");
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
        vscode.postMessage({ type: "apply", color: colorInput.value });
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
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView) {
    this.view = webviewView;
    webviewView.webview.options = { enableScripts: true };

    const defaultColor = getDefaultColor();
    const defaultHex = rgbaToHex(defaultColor) ?? "#ffff00";
    const palette = getColorOptions()
      .map((c) => rgbaToHex(c))
      .filter((c): c is string => Boolean(c));
    webviewView.webview.html = buildSidebarHtml(defaultHex, palette);

    webviewView.webview.onDidReceiveMessage((msg) => {
      if (msg?.type !== "apply" || typeof msg.color !== "string") return;
      this.applyHighlight(msg.color);
    });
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

  private applyHighlight(hex: string) {
    const ed = vscode.window.activeTextEditor;
    if (!ed || ed.selection.isEmpty) return;

    const defaultAlpha = alphaFromColor(getDefaultColor()) ?? 0.4;
    const color = hexToRgba(hex, defaultAlpha);

    const store = load();
    const key = keyOf(ed.document.uri);
    store[key] ??= [];
    store[key].push({
      startOffset: ed.document.offsetAt(ed.selection.start),
      endOffset: ed.document.offsetAt(ed.selection.end),
      color,
    });
    save(store);
    this.applyEditor(ed);
  }
}
