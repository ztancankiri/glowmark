import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";

import type { Store } from "./types";

const FILE_NAME = "paper-highlighter.json";

function storagePath(): string | null {
  const ws = vscode.workspace.workspaceFolders;
  if (!ws?.length) return null;
  return path.join(ws[0].uri.fsPath, ".vscode", FILE_NAME);
}

export function load(): Store {
  const p = storagePath();
  if (!p || !fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export function save(s: Store) {
  const ws = vscode.workspace.workspaceFolders;
  if (!ws?.length) return;
  const dir = path.join(ws[0].uri.fsPath, ".vscode");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(storagePath()!, JSON.stringify(s, null, 2));
}

export function keyOf(uri: vscode.Uri): string {
  return vscode.workspace.asRelativePath(uri, false);
}
