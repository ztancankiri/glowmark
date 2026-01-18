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
    };
  }

  const newStart = Math.min(hStart, changeStart);
  const newEnd = Math.max(hStart, hEnd + delta);

  if (newEnd <= newStart) return null;

  return {
    startOffset: newStart,
    endOffset: newEnd,
  };
}

function isLegacyHighlight(h: Highlight): h is LegacyHighlight {
  return (h as LegacyHighlight).start !== undefined;
}

function normalizeHighlights(
  doc: vscode.TextDocument,
  list: Highlight[],
): OffsetHighlight[] {
  return list.map((h) => {
    if (!isLegacyHighlight(h)) return h;
    const startOffset = doc.offsetAt(
      new vscode.Position(h.start.line, h.start.character),
    );
    const endOffset = doc.offsetAt(
      new vscode.Position(h.end.line, h.end.character),
    );
    return {
      startOffset: Math.min(startOffset, endOffset),
      endOffset: Math.max(startOffset, endOffset),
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

/* =======================
   Extension
   ======================= */

export function activate(ctx: vscode.ExtensionContext) {
  const deco = vscode.window.createTextEditorDecorationType({
    backgroundColor: "rgba(255,255,0,0.4)",
  });

  function apply(editor: vscode.TextEditor) {
    const store = load();
    const key = keyOf(editor.document.uri);
    const hs = store[key] ?? [];
    const normalized = normalizeHighlights(editor.document, hs);
    if (normalized.length !== hs.length || hs.some(isLegacyHighlight)) {
      store[key] = normalized;
      save(store);
    }
    editor.setDecorations(
      deco,
      normalized.map(
        (h) =>
          new vscode.Range(
            editor.document.positionAt(h.startOffset),
            editor.document.positionAt(h.endOffset),
          ),
      ),
    );
  }

  function applyAll() {
    vscode.window.visibleTextEditors.forEach(apply);
  }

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
      });
      save(store);
      apply(ed);
    }),
    vscode.commands.registerCommand("paperHighlighter.removeHighlight", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed) return;

      const store = load();
      const key = keyOf(ed.document.uri);
      const list = store[key];
      if (!list || list.length === 0) return;

      const normalized = normalizeHighlights(ed.document, list);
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
    deco,
  );

  setTimeout(applyAll, 0);
}

export function deactivate() {}
