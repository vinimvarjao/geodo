declare module "*/vendor/foliate-js/view.js" {
  export class View extends HTMLElement {
    book: FoliateBook;
    renderer: FoliateRenderer;
    isFixedLayout: boolean;
    lastLocation: FoliateLocation | null;
    open(book: Blob | FoliateBook): Promise<void>;
    close(): void;
    init(opts: { lastLocation?: string | number | null; showTextStart?: boolean }): Promise<void>;
    goTo(target: string | number): Promise<unknown>;
    goToFraction(fraction: number): Promise<void>;
    prev(distance?: number): Promise<void>;
    next(distance?: number): Promise<void>;
    goLeft(): Promise<void>;
    goRight(): Promise<void>;
    getCFI(index: number, range?: Range | null): string;
    addAnnotation(annotation: { value: string; [key: string]: unknown }, remove?: boolean): Promise<unknown>;
    deleteAnnotation(annotation: { value: string }): Promise<unknown>;
    resolveNavigation(target: string | number | { fraction: number }): { index: number } | undefined;
  }
  export function makeBook(file: Blob | string): Promise<FoliateBook>;

  export interface FoliateTocItem {
    label: string;
    href: string;
    subitems?: FoliateTocItem[] | null;
  }
  export interface FoliateBook {
    metadata?: Record<string, unknown>;
    toc?: FoliateTocItem[];
    sections: { id?: unknown; linear?: string }[];
    rendition?: { layout?: string };
    getCover?(width?: number): Promise<Blob | null | undefined> | Blob | null | undefined;
    destroy?(): unknown;
  }
  export interface FoliateRenderer extends HTMLElement {
    index?: number;
    setStyles?(css: string | [string, string]): void;
    getContents(): { index: number; doc: Document; overlayer?: FoliateOverlayer }[];
  }
  export interface FoliateOverlayer {
    hitTest(point: { x: number; y: number }): [string?, Range?];
  }
  export interface FoliateLocation {
    fraction: number;
    cfi: string;
    range: Range | null;
    index?: number;
    section?: { current: number; total: number };
    location?: { current: number; next: number; total: number };
    tocItem?: { label?: string } | null;
  }
}

declare module "*/vendor/foliate-js/overlayer.js" {
  export class Overlayer {
    static highlight(rects: Iterable<DOMRect>, options?: { color?: string }): SVGElement;
  }
}

declare module "*/vendor/foliate-js/pdf.js" {
  export function setPdfAssetBase(base: { cMapUrl?: string; standardFontDataUrl?: string }): void;
}
