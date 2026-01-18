import * as vscode from "vscode";

import { getDefaultColor } from "./colors";
import {
  applyChangeToHighlight,
  findHighlightAtOffset,
  isLegacyHighlight,
  normalizeHighlights,
  overlapsSelection,
} from "./highlights";
import { keyOf, load, save } from "./store";
import { ServerSync } from "./serverSync";
import { SidebarColorPickerProvider } from "./sidebar";
import type { OffsetHighlight } from "./types";

const STICKY_HIGHLIGHTS = true;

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
      if (!byColor.has(color)) {
        editor.setDecorations(deco, []);
      }
    });
  }

  function applyAll() {
    vscode.window.visibleTextEditors.forEach(apply);
  }

  function updateSidebarNote(editor: vscode.TextEditor) {
    const store = load();
    const key = keyOf(editor.document.uri);
    const hs = store[key] ?? [];
    const normalized = normalizeHighlights(
      editor.document,
      hs,
      getDefaultColor(),
    );
    const offset = editor.document.offsetAt(editor.selection.active);
    const hit = findHighlightAtOffset(normalized, offset);
    sidebarProvider.updateNote(hit?.note ?? "");
  }

  let serverSync: ServerSync;
  const sidebarProvider = new SidebarColorPickerProvider(
    apply,
    (store) => serverSync.push(store),
    async (cfg) => {
      const ok = await serverSync.setConfig(cfg);
      if (ok) {
        sidebarProvider.refresh();
      }
    },
    () => serverSync.getConfig(),
  );
  serverSync = new ServerSync(applyAll, () => {
    sidebarProvider.refresh();
  });

  ctx.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      SidebarColorPickerProvider.viewType,
      sidebarProvider,
    ),
  );

  ctx.subscriptions.push(
    vscode.commands.registerCommand("paperHighlighter.highlight", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed || ed.selection.isEmpty) {
        return;
      }

      const store = load();
      const key = keyOf(ed.document.uri);
      store[key] ??= [];
      store[key].push({
        startOffset: ed.document.offsetAt(ed.selection.start),
        endOffset: ed.document.offsetAt(ed.selection.end),
        color: getDefaultColor(),
      });
      save(store);
      void serverSync.push(store);
      apply(ed);
    }),
    vscode.commands.registerCommand(
      "paperHighlighter.highlightWithColor",
      () => {
        sidebarProvider.reveal();
      },
    ),
    vscode.commands.registerCommand("paperHighlighter.removeHighlight", () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed) {
        return;
      }

      const store = load();
      const key = keyOf(ed.document.uri);
      const list = store[key];
      if (!list || list.length === 0) {
        return;
      }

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
      void serverSync.push(store);
      apply(ed);
    }),

    STICKY_HIGHLIGHTS &&
      vscode.workspace.onDidChangeTextDocument((event) => {
        const key = keyOf(event.document.uri);
        const store = load();
        let list = store[key];
        if (!list || list.length === 0) {
          return;
        }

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
        void serverSync.push(store);
        applyAll();
      }),

    vscode.window.onDidChangeActiveTextEditor((e) => {
      if (e) {
        apply(e);
        updateSidebarNote(e);
      }
    }),
    vscode.window.onDidChangeTextEditorSelection((e) => {
      updateSidebarNote(e.textEditor);
    }),
    vscode.window.onDidChangeVisibleTextEditors(applyAll),
    vscode.workspace.onDidOpenTextDocument((doc) => {
      vscode.window.showTextDocument(doc, { preview: false }).then(apply);
    }),
  );

  void serverSync.init();
  setTimeout(applyAll, 0);
}

export function deactivate() {}
