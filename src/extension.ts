import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";

const STICKY_HIGHLIGHTS = true;

interface Pos {
  line: number;
  character: number;
}

interface LegacyHighlight {
  start: Pos;
  end: Pos;
}

interface OffsetHighlight {
  startOffset: number;
  endOffset: number;
  color: string;
}

type Highlight = LegacyHighlight | OffsetHighlight;
type Store = Record<string, Highlight[]>;

const FILE_NAME = "paper-highlighter.json";

function storagePath(): string | null {
  const ws = vscode.workspace.workspaceFolders;
  if (!ws?.length) return null;
  return path.join(ws[0].uri.fsPath, ".vscode", FILE_NAME);
}

function load(): Store {
  const p = storagePath();
  if (!p || !fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function save(s: Store) {
  const ws = vscode.workspace.workspaceFolders;
  if (!ws?.length) return;
  const dir = path.join(ws[0].uri.fsPath, ".vscode");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(storagePath()!, JSON.stringify(s, null, 2));
}

function keyOf(uri: vscode.Uri): string {
  return vscode.workspace.asRelativePath(uri, false);
}

/* =======================
   STICKY CORE (FIXED)
   ======================= */

function applyChangeToHighlight(
  h: OffsetHighlight,
  change: vscode.TextDocumentContentChangeEvent,
): OffsetHighlight | null {
  const hStart = h.startOffset;
  const hEnd = h.endOffset;
  const changeStart = change.rangeOffset;
  const changeEnd = changeStart + change.rangeLength;
  const delta = change.text.length - change.rangeLength;

  if (changeStart >= hEnd) return h;

  if (changeEnd <= hStart) {
    return {
      startOffset: hStart + delta,
      endOffset: hEnd + delta,
      color: h.color,
    };
  }

  const newStart = Math.min(hStart, changeStart);
  const newEnd = Math.max(hStart, hEnd + delta);

  if (newEnd <= newStart) return null;

  return {
    startOffset: newStart,
    endOffset: newEnd,
    color: h.color,
  };
}

function isLegacyHighlight(h: Highlight): h is LegacyHighlight {
  return (h as LegacyHighlight).start !== undefined;
}

function normalizeHighlights(
  doc: vscode.TextDocument,
  list: Highlight[],
  defaultColor: string,
): OffsetHighlight[] {
  return list.map((h) => {
    if (!isLegacyHighlight(h)) {
      const color = (h as OffsetHighlight).color ?? defaultColor;
      return {
        startOffset: (h as OffsetHighlight).startOffset,
        endOffset: (h as OffsetHighlight).endOffset,
        color,
      };
    }
    const startOffset = doc.offsetAt(
      new vscode.Position(h.start.line, h.start.character),
    );
    const endOffset = doc.offsetAt(
      new vscode.Position(h.end.line, h.end.character),
    );
    return {
      startOffset: Math.min(startOffset, endOffset),
      endOffset: Math.max(startOffset, endOffset),
      color: defaultColor,
    };
  });
}

function overlapsSelection(
  h: OffsetHighlight,
  selStart: number,
  selEnd: number,
): boolean {
  const start = Math.min(selStart, selEnd);
  const end = Math.max(selStart, selEnd);
  if (start === end) {
    return h.startOffset <= start && start < h.endOffset;
  }
  return h.startOffset < end && start < h.endOffset;
}

function getDefaultColor(): string {
  const cfg = vscode.workspace.getConfiguration("paperHighlighter");
  return cfg.get<string>("defaultColor", "rgba(255,255,0,0.4)");
}

function getColorOptions(): string[] {
  const cfg = vscode.workspace.getConfiguration("paperHighlighter");
  return cfg.get<string[]>("colors", [
    "rgba(255,255,0,0.4)",
    "rgba(0,200,255,0.35)",
    "rgba(255,140,0,0.35)",
    "rgba(0,220,120,0.35)",
    "rgba(255,105,180,0.35)",
  ]);
}

function clampAlpha(value: number): number {
  if (Number.isNaN(value)) return 0.4;
  return Math.max(0, Math.min(1, value));
}

function normalizeHexColor(input: string): string | null {
  const value = input.trim();
  const hex = value.startsWith("#") ? value.slice(1) : value;
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(hex)) return null;
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  return `#${full.toLowerCase()}`;
}

function rgbaToHex(input: string): string | null {
  const hex = normalizeHexColor(input);
  if (hex) return hex;

  const match = input
    .trim()
    .match(
      /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(\d*\.?\d+))?\s*\)$/i,
    );
  if (!match) return null;

  const r = Math.max(0, Math.min(255, Number(match[1])));
  const g = Math.max(0, Math.min(255, Number(match[2])));
  const b = Math.max(0, Math.min(255, Number(match[3])));
  const toHex = (v: number) => v.toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function alphaFromColor(input: string): number | null {
  const match = input
    .trim()
    .match(
      /^rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(\d*\.?\d+)\s*\)$/i,
    );
  if (!match) return null;
  return clampAlpha(Number(match[1]));
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeHexColor(hex) ?? "#ffff00";
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${clampAlpha(alpha)})`;
}

function buildSidebarHtml(
  defaultHex: string,
  palette: string[],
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

class SidebarColorPickerProvider implements vscode.WebviewViewProvider {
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

/* =======================
   Extension
   ======================= */

export function activate(ctx: vscode.ExtensionContext) {
  const decoByColor = new Map<string, vscode.TextEditorDecorationType>();

  function getDeco(color: string) {
    let deco = decoByColor.get(color);
    if (!deco) {
      deco = vscode.window.createTextEditorDecorationType({
        backgroundColor: color,
      });
      decoByColor.set(color, deco);
      ctx.subscriptions.push(deco);
    }
    return deco;
  }

  function apply(editor: vscode.TextEditor) {
    const store = load();
    const key = keyOf(editor.document.uri);
    const hs = store[key] ?? [];
    const normalized = normalizeHighlights(
      editor.document,
      hs,
      getDefaultColor(),
    );
    if (normalized.length !== hs.length || hs.some(isLegacyHighlight)) {
      store[key] = normalized;
      save(store);
    }
    const byColor = new Map<string, vscode.Range[]>();
    normalized.forEach((h) => {
      const list = byColor.get(h.color) ?? [];
      list.push(
        new vscode.Range(
          editor.document.positionAt(h.startOffset),
          editor.document.positionAt(h.endOffset),
        ),
      );
      byColor.set(h.color, list);
    });
    byColor.forEach((ranges, color) => {
      editor.setDecorations(getDeco(color), ranges);
    });
    decoByColor.forEach((deco, color) => {
      if (!byColor.has(color)) editor.setDecorations(deco, []);
    });
  }

  function applyAll() {
    vscode.window.visibleTextEditors.forEach(apply);
  }
 
  const sidebarProvider = new SidebarColorPickerProvider(apply);
  ctx.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      SidebarColorPickerProvider.viewType,
      sidebarProvider,
    ),
  );

  ctx.subscriptions.push(
    vscode.commands.registerCommand("paperHighlighter.highlight", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed || ed.selection.isEmpty) return;

      const store = load();
      const key = keyOf(ed.document.uri);
      store[key] ??= [];
      store[key].push({
        startOffset: ed.document.offsetAt(ed.selection.start),
        endOffset: ed.document.offsetAt(ed.selection.end),
        color: getDefaultColor(),
      });
      save(store);
      apply(ed);
    }),
    vscode.commands.registerCommand(
      "paperHighlighter.highlightWithColor",
      async () => {
        sidebarProvider.reveal();
      },
    ),
    vscode.commands.registerCommand("paperHighlighter.removeHighlight", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return;

      const store = load();
      const key = keyOf(ed.document.uri);
      const list = store[key];
      if (!list || list.length === 0) return;

      const normalized = normalizeHighlights(
        ed.document,
        list,
        getDefaultColor(),
      );
      const selStart = ed.document.offsetAt(ed.selection.start);
      const selEnd = ed.document.offsetAt(ed.selection.end);
      const filtered = normalized.filter(
        (h) => !overlapsSelection(h, selStart, selEnd),
      );

      store[key] = filtered;
      save(store);
      apply(ed);
    }),

    STICKY_HIGHLIGHTS &&
      vscode.workspace.onDidChangeTextDocument((event) => {
        const key = keyOf(event.document.uri);
        const store = load();
        let list = store[key];
        if (!list || list.length === 0) return;

        let normalized: OffsetHighlight[] = normalizeHighlights(
          event.document,
          list,
          getDefaultColor(),
        );
        event.contentChanges.forEach((change) => {
          normalized = normalized
            .map((h) => applyChangeToHighlight(h, change))
            .filter((h): h is OffsetHighlight => h !== null);
        });

        store[key] = normalized;
        save(store);
        applyAll();
      }),

    vscode.window.onDidChangeActiveTextEditor((e) => e && apply(e)),
    vscode.window.onDidChangeVisibleTextEditors(applyAll),
    vscode.workspace.onDidOpenTextDocument((doc) => {
      vscode.window.showTextDocument(doc, { preview: false }).then(apply);
    }),
  );

  setTimeout(applyAll, 0);
}

export function deactivate() {}
