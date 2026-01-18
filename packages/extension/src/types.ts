export interface Pos {
  line: number;
  character: number;
}

export interface LegacyHighlight {
  start: Pos;
  end: Pos;
}

export interface OffsetHighlight {
  startOffset: number;
  endOffset: number;
  color: string;
  note?: string;
}

export type Highlight = LegacyHighlight | OffsetHighlight;
export type Store = Record<string, Highlight[]>;
