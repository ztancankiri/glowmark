import * as vscode from "vscode";

import type { Store } from "./types";

let memoryStore: Store = {};

export function load(): Store {
  return memoryStore;
}

export function save(s: Store) {
  memoryStore = s;
}

export function keyOf(uri: vscode.Uri): string {
  return vscode.workspace.asRelativePath(uri, false);
}
