import * as vscode from "vscode";

type ServerSettings = {
  defaultColor: string;
  colors: string[];
};

let serverSettings: ServerSettings | null = null;

export function setServerSettings(settings: ServerSettings) {
  serverSettings = settings;
}

export function getDefaultColor(): string {
  if (serverSettings?.defaultColor) return serverSettings.defaultColor;
  const cfg = vscode.workspace.getConfiguration("paperHighlighter");
  return cfg.get<string>("defaultColor", "rgba(255,255,0,0.4)");
}

export function getColorOptions(): string[] {
  if (serverSettings?.colors?.length) return serverSettings.colors;
  const cfg = vscode.workspace.getConfiguration("paperHighlighter");
  return cfg.get<string[]>("colors", [
    "rgba(255,255,0,0.4)",
    "rgba(0,200,255,0.35)",
    "rgba(255,140,0,0.35)",
    "rgba(0,220,120,0.35)",
    "rgba(255,105,180,0.35)",
  ]);
}

export function clampAlpha(value: number): number {
  if (Number.isNaN(value)) return 0.4;
  return Math.max(0, Math.min(1, value));
}

export function normalizeHexColor(input: string): string | null {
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

export function rgbaToHex(input: string): string | null {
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

export function alphaFromColor(input: string): number | null {
  const match = input
    .trim()
    .match(
      /^rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(\d*\.?\d+)\s*\)$/i,
    );
  if (!match) return null;
  return clampAlpha(Number(match[1]));
}

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeHexColor(hex) ?? "#ffff00";
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${clampAlpha(alpha)})`;
}
