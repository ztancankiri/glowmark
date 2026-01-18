import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";

import type { Store } from "./types";
import { setServerSettings } from "./colors";
import { save } from "./store";

type ServerConfig = {
  projectId: string;
  serverUrl: string;
  pollIntervalMs: number;
};

const CONFIG_FILE = "paper-highlighter.server.json";

function workspaceRoot(): string | null {
  const ws = vscode.workspace.workspaceFolders;
  if (!ws?.length) {
    return null;
  }
  return ws[0].uri.fsPath;
}

function configPath(): string | null {
  const root = workspaceRoot();
  if (!root) {
    return null;
  }
  return path.join(root, ".vscode", CONFIG_FILE);
}

function readConfig(): ServerConfig | null {
  const p = configPath();
  if (!p || !fs.existsSync(p)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as ServerConfig;
  } catch {
    return null;
  }
}

function defaultConfig(serverUrl: string): ServerConfig {
  return { projectId: "", serverUrl, pollIntervalMs: 5000 };
}

function isNonEmptyString(value: string | null): value is string {
  return typeof value === "string" && value.length > 0;
}

function writeConfig(cfg: ServerConfig) {
  const root = workspaceRoot();
  if (!root) {
    return;
  }
  const dir = path.join(root, ".vscode");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(path.join(dir, CONFIG_FILE), JSON.stringify(cfg, null, 2));
}

function getServerUrlSetting(): string {
  const cfg = vscode.workspace.getConfiguration("paperHighlighter");
  return cfg.get<string>("serverUrl", "http://localhost:4000");
}

async function registerProject(serverUrl: string): Promise<string | null> {
  try {
    const res = await fetch(`${serverUrl}/projects`, { method: "POST" });
    if (!res.ok) {
      return null;
    }
    const body = (await res.json()) as { id?: string };
    return body.id ?? null;
  } catch {
    return null;
  }
}

async function fetchHighlights(config: ServerConfig): Promise<Store | null> {
  try {
    const res = await fetch(
      `${config.serverUrl}/projects/${config.projectId}/highlights`,
    );
    if (!res.ok) {
      return null;
    }
    const body = (await res.json()) as { highlights?: Store };
    return body.highlights ?? null;
  } catch {
    return null;
  }
}

async function fetchSettings(config: ServerConfig) {
  try {
    const res = await fetch(
      `${config.serverUrl}/projects/${config.projectId}/settings`,
    );
    if (!res.ok) {
      return null;
    }
    const body = (await res.json()) as {
      settings?: { defaultColor: string; colors: string[] };
    };
    return body.settings ?? null;
  } catch {
    return null;
  }
}

async function pushHighlights(
  config: ServerConfig,
  store: Store,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${config.serverUrl}/projects/${config.projectId}/highlights`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ highlights: store }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export class ServerSync {
  private config: ServerConfig | null = null;
  private ready = false;
  private pollHandle: NodeJS.Timeout | null = null;

  constructor(
    private readonly applyAll: () => void,
    private readonly onSettingsUpdated?: () => void,
  ) {}

  async init() {
    const existing = readConfig();
    const serverUrl = existing?.serverUrl ?? getServerUrlSetting();
    if (!serverUrl) {
      return;
    }

    let projectId = existing?.projectId ?? "";
    let pollIntervalMs = existing?.pollIntervalMs ?? 5000;
    if (!projectId) {
      const newId = await registerProject(serverUrl);
      if (!isNonEmptyString(newId)) {
        return;
      }
      projectId = newId;
      writeConfig({ projectId, serverUrl, pollIntervalMs });
    } else {
      writeConfig({ projectId, serverUrl, pollIntervalMs });
    }

    this.config = { projectId, serverUrl, pollIntervalMs };
    const settings = await fetchSettings(this.config);
    if (settings) {
      setServerSettings(settings);
      if (this.onSettingsUpdated) {
        this.onSettingsUpdated();
      }
    }
    const highlights = await fetchHighlights(this.config);
    if (highlights) {
      save(highlights);
      this.applyAll();
    }
    this.ready = true;
    this.startPolling();
  }

  async push(store: Store) {
    if (!this.config || !this.ready) {
      return;
    }
    await pushHighlights(this.config, store);
  }

  getConfig(): ServerConfig {
    return this.config ?? defaultConfig(getServerUrlSetting());
  }

  async setConfig(nextConfig: {
    serverUrl: string;
    projectId: string;
    pollIntervalMs: number;
  }): Promise<boolean> {
    if (!nextConfig.serverUrl) {
      return false;
    }
    const pollIntervalMs = Math.max(1000, Math.floor(nextConfig.pollIntervalMs));
    let projectId = nextConfig.projectId;
    if (!projectId) {
      const newId = await registerProject(nextConfig.serverUrl);
      if (!isNonEmptyString(newId)) {
        return false;
      }
      projectId = newId;
    }
    this.config = {
      serverUrl: nextConfig.serverUrl,
      projectId,
      pollIntervalMs,
    };
    writeConfig(this.config);
    this.startPolling();
    return true;
  }

  private startPolling() {
    if (!this.config) {
      return;
    }
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
    }
    this.pollHandle = setInterval(async () => {
      if (!this.config) {
        return;
      }
      const highlights = await fetchHighlights(this.config);
      if (highlights) {
        save(highlights);
        this.applyAll();
      }
    }, this.config.pollIntervalMs);
  }
}
