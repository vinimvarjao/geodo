/**
 * Public contract of @geodo/reader. Changing these types requires sign-off
 * from the maintainer, because apps/app and the sync layer depend on them.
 */

export type BookFormat = "epub" | "mobi" | "azw3" | "fb2" | "cbz" | "pdf";

export interface BookMeta {
  title: string;
  author?: string;
  language?: string;
  format: BookFormat;
  /** Cover image extracted from the file, if any. */
  cover?: Blob;
}

export interface TocItem {
  label: string;
  /** Opaque target accepted by ReaderHandle.goTo. */
  href: string;
  children?: TocItem[];
}

export interface ReaderLocation {
  /** EPUB CFI for reflowable formats; `page:<n>` for PDF/CBZ. */
  cfi: string;
  /** Fraction of the book read, 0..1. */
  progress: number;
  /** ~200 chars of text at the location, used to re-anchor if the CFI breaks. */
  snippet?: string;
  /** Current section/chapter label, if known. */
  chapter?: string;
  page?: number;
  totalPages?: number;
}

export type HighlightColor = "yellow" | "teal" | "amber" | "coral";

export interface Highlight {
  id: string;
  /** CFI range for reflowable formats; `page:<n>|<x>,<y>,<w>,<h>;...` for PDF. */
  cfiRange: string;
  color: HighlightColor;
  text: string;
  note?: string;
}

export interface TextSelection {
  cfiRange: string;
  text: string;
}

export interface ReaderSettings {
  theme: "light" | "dark" | "sepia";
  fontFamily: "serif" | "sans";
  /** Font size in CSS px. */
  fontSize: number;
  lineHeight: number;
  /** Horizontal margin, 0..1 fraction of the viewport (ignored for PDF). */
  margin: number;
  flow: "paginated" | "scrolled";
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: "light",
  fontFamily: "serif",
  fontSize: 19,
  lineHeight: 1.6,
  margin: 0.08,
  flow: "paginated",
};

export interface ReaderHandle {
  /** Accepts a CFI, a TocItem href, or a fraction 0..1. */
  goTo(target: string | number): Promise<void>;
  next(): Promise<void>;
  prev(): Promise<void>;
  /** Drops the text selection in every rendered page and closes the native selection menu. */
  clearSelection(): void;
}

export interface ReaderProps {
  file: Blob;
  format: BookFormat;
  initialLocation?: string;
  highlights: Highlight[];
  settings: ReaderSettings;
  onRelocate(location: ReaderLocation): void;
  onSelection?(selection: TextSelection): void;
  onHighlightClick?(id: string): void;
  onReady?(toc: TocItem[]): void;
  onError?(error: Error): void;
}
