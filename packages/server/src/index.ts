import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

type Highlight = {
  startOffset: number;
  endOffset: number;
  color: string;
  note?: string;
};

type Store = Record<string, Highlight[]>;

type ProjectData = {
  id: string;
  highlights: Store;
  settings: {
    defaultColor: string;
    colors: string[];
  };
};

type DataFile = {
  projects: Record<string, ProjectData>;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_PATH = path.join(__dirname, "..", "data.json");

function loadData(): DataFile {
  if (!fs.existsSync(DATA_PATH)) {
    return { projects: {} };
  }
  const raw = fs.readFileSync(DATA_PATH, "utf8");
  return JSON.parse(raw) as DataFile;
}

function saveData(data: DataFile) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
}

function defaultSettings() {
  return {
    defaultColor: "rgba(255,255,0,0.4)",
    colors: [
      "rgba(255,255,0,0.4)",
      "rgba(0,200,255,0.35)",
      "rgba(255,140,0,0.35)",
      "rgba(0,220,120,0.35)",
      "rgba(255,105,180,0.35)",
    ],
  };
}

function ensureProject(
  data: DataFile,
  id: string,
): ProjectData | null {
  const project = data.projects[id];
  return project ?? null;
}

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/projects", (_req, res) => {
  const data = loadData();
  const id = crypto.randomUUID();
  const project: ProjectData = {
    id,
    highlights: {},
    settings: defaultSettings(),
  };
  data.projects[id] = project;
  saveData(data);
  res.status(201).json({ id });
});

app.get("/projects/:id", (req, res) => {
  const data = loadData();
  const project = ensureProject(data, req.params.id);
  if (!project) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ id: project.id, settings: project.settings });
});

app.get("/projects/:id/highlights", (req, res) => {
  const data = loadData();
  const project = ensureProject(data, req.params.id);
  if (!project) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ highlights: project.highlights });
});

app.put("/projects/:id/highlights", (req, res) => {
  const data = loadData();
  const project = ensureProject(data, req.params.id);
  if (!project) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const highlights = req.body?.highlights;
  if (!highlights || typeof highlights !== "object") {
    res.status(400).json({ error: "invalid_highlights" });
    return;
  }
  project.highlights = highlights;
  data.projects[project.id] = project;
  saveData(data);
  res.json({ ok: true });
});

app.get("/projects/:id/settings", (req, res) => {
  const data = loadData();
  const project = ensureProject(data, req.params.id);
  if (!project) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json({ settings: project.settings });
});

app.put("/projects/:id/settings", (req, res) => {
  const data = loadData();
  const project = ensureProject(data, req.params.id);
  if (!project) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const settings = req.body?.settings;
  if (
    !settings ||
    typeof settings.defaultColor !== "string" ||
    !Array.isArray(settings.colors)
  ) {
    res.status(400).json({ error: "invalid_settings" });
    return;
  }
  project.settings = settings;
  data.projects[project.id] = project;
  saveData(data);
  res.json({ ok: true });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`[paper-highlighter] server listening on ${port}`);
});
