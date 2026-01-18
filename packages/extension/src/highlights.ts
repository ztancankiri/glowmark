import * as vscode from "vscode";

import type { Highlight, LegacyHighlight, OffsetHighlight } from "./types";

export function applyChangeToHighlight(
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
      note: h.note,
    };
  }

  const newStart = Math.min(hStart, changeStart);
  const newEnd = Math.max(hStart, hEnd + delta);

  if (newEnd <= newStart) return null;

  return {
    startOffset: newStart,
    endOffset: newEnd,
    color: h.color,
    note: h.note,
  };
}

export function isLegacyHighlight(h: Highlight): h is LegacyHighlight {
  return (h as LegacyHighlight).start !== undefined;
}

export function normalizeHighlights(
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
        note: (h as OffsetHighlight).note,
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

export function overlapsSelection(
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

export function findHighlightAtOffset(
  list: OffsetHighlight[],
  offset: number,
): OffsetHighlight | undefined {
  return list.find((h) => h.startOffset <= offset && offset < h.endOffset);
}
