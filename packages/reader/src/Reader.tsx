/// <reference path="./vendor.d.ts" />
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { FoliateLocation, View } from "../vendor/foliate-js/view.js";
import { asBookFile } from "./metadata";
import { applyPdfAssetBase } from "./pdf-assets";
import { createZoomController, type ZoomController } from "./zoom";
import type {
  BookFormat,
  Highlight,
  HighlightColor,
  ReaderHandle,
  ReaderLocation,
  ReaderProps,
  ReaderSettings,
  TocItem,
} from "./types";

const RELOCATE_DEBOUNCE_MS = 500;
const SELECTION_DEBOUNCE_MS = 400;
const SNIPPET_LENGTH = 200;
const TAP_SLOP_PX = 10;
const TAP_MAX_MS = 450;

export const HIGHLIGHT_COLORS: Record<HighlightColor, string> = {
  yellow: "#FFE066",
  teal: "#0FA3A3",
  amber: "#FFB020",
  coral: "#EF5A6F",
};

const THEMES: Record<ReaderSettings["theme"], { bg: string; fg: string; link: string; dark: boolean }> = {
  light: { bg: "#FBF8F3", fg: "#1F1B16", link: "#0B7A7A", dark: false },
  dark: { bg: "#141A1F", fg: "#E6E1D8", link: "#5CC8C8", dark: true },
  sepia: { bg: "#F4ECD8", fg: "#3B2F22", link: "#0B6B6B", dark: false },
};

const FONT_STACKS: Record<ReaderSettings["fontFamily"], string> = {
  serif: '"Literata", Georgia, "Times New Roman", serif',
  sans: '"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
};

const isPaged = (format: BookFormat) => format === "pdf" || format === "cbz";

export function buildReaderCss(s: ReaderSettings): string {
  const t = THEMES[s.theme];
  const font = FONT_STACKS[s.fontFamily];
  return `
html { color-scheme: ${t.dark ? "dark" : "light"}; }
html, body {
  background: ${t.bg} !important;
  color: ${t.fg} !important;
  font-family: ${font} !important;
  font-size: ${s.fontSize}px !important;
  -webkit-text-size-adjust: none;
}
body *:not(pre):not(code):not(kbd):not(samp):not(tt) {
  font-family: inherit !important;
}
body :where(p, li, dd, dt, blockquote, div, span, h1, h2, h3, h4, h5, h6, td, th) {
  color: inherit !important;
  background-color: transparent !important;
}
p, li, dd, dt, blockquote, div { line-height: ${s.lineHeight} !important; }
a:link, a:visited { color: ${t.link} !important; }
::selection { background: ${t.link}55; }
img, svg, video { max-width: 100%; }
body { hyphens: auto; -webkit-hyphens: auto; overflow-wrap: break-word; word-break: normal; }
h1, h2, h3, h4, h5, h6 { overflow-wrap: anywhere; }
h1, h2 { letter-spacing: 0.05em !important; }
`;
}

const toToc = (items: FoliateTocItemLike[] | null | undefined): TocItem[] =>
  (items ?? []).map((item) => {
    const mapped: TocItem = { label: (item.label ?? "").trim() || "—", href: item.href };
    const children = toToc(item.subitems);
    if (children.length) mapped.children = children;
    return mapped;
  });

interface FoliateTocItemLike {
  label?: string;
  href: string;
  subitems?: FoliateTocItemLike[] | null;
}

const parsePage = (target: string): number | undefined => {
  const m = /^page:(\d+)/.exec(target);
  return m ? Number(m[1]) : undefined;
};

type Rect = [number, number, number, number];

const parsePdfRange = (value: string): { page: number; rects: Rect[] } | undefined => {
  const page = parsePage(value);
  if (!page) return undefined;
  const rects = (value.split("|")[1] ?? "")
    .split(";")
    .filter(Boolean)
    .map((r) => r.split(",").map(Number) as Rect)
    .filter((r) => r.length === 4 && r.every(Number.isFinite));
  return { page, rects };
};

const pdfZoom = (doc: Document): number => {
  const style = doc.documentElement.style;
  const factor = parseFloat(style.getPropertyValue("--scale-factor"));
  const ratio = parseFloat(style.getPropertyValue("--geodo-pixel-ratio"));
  return (Number.isFinite(factor) && factor > 0 ? factor : 1) / (Number.isFinite(ratio) && ratio > 0 ? ratio : globalThis.devicePixelRatio || 1);
};

const clearDocSelection = (doc: Document | null | undefined) => {
  try {
    doc?.getSelection()?.removeAllRanges();
    const active = doc?.activeElement;
    if (active instanceof HTMLElement && active !== doc?.body) active.blur();
  } catch {
    // the document may already be detached
  }
};

const fontFaceCss = (): string => {
  let css = "";
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule.constructor.name === "CSSFontFaceRule" || rule.cssText.startsWith("@font-face"))
          css += rule.cssText + "\n";
      }
    } catch {
      // cross-origin stylesheets are not readable
    }
  }
  return css;
};

const asError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)));

export const Reader = forwardRef<ReaderHandle, ReaderProps>(function Reader(props, ref) {
  const { file, format, settings } = props;
  const latest = useRef(props);
  latest.current = props;

  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const [ready, setReady] = useState(0);
  const applied = useRef(new Map<string, Highlight>());
  const idByValue = useRef(new Map<string, string>());
  const pdfDocs = useRef(new Map<number, Document>());

  useImperativeHandle(
    ref,
    () => ({
      async goTo(target) {
        const view = viewRef.current;
        if (!view) return;
        try {
          if (typeof target === "number") {
            await view.goToFraction(Math.min(1, Math.max(0, target)));
            return;
          }
          const page = parsePage(target);
          await view.goTo(page ? page - 1 : target);
        } catch (e) {
          latest.current.onError?.(asError(e));
        }
      },
      async next() {
        await viewRef.current?.goRight();
      },
      async prev() {
        await viewRef.current?.goLeft();
      },
      clearSelection() {
        const view = viewRef.current;
        if (!view) return;
        try {
          for (const c of view.renderer.getContents()) clearDocSelection(c.doc);
        } catch {
          // renderer not ready
        }
        clearDocSelection(document);
      },
    }),
    [],
  );

  const paintPdfHighlights = (doc: Document, index: number) => {
    doc.querySelectorAll(".geodo-hl-layer").forEach((el) => el.remove());
    const layer = doc.createElement("div");
    layer.className = "geodo-hl-layer";
    Object.assign(layer.style, {
      position: "absolute",
      left: "0",
      top: "0",
      width: "0",
      height: "0",
      pointerEvents: "none",
    });
    for (const hl of applied.current.values()) {
      const parsed = parsePdfRange(hl.cfiRange);
      if (!parsed || parsed.page - 1 !== index) continue;
      for (const [x, y, w, h] of parsed.rects) {
        const el = doc.createElement("div");
        Object.assign(el.style, {
          position: "absolute",
          background: HIGHLIGHT_COLORS[hl.color],
          opacity: "0.35",
          left: `calc(var(--scale-factor, 1) * ${x}px)`,
          top: `calc(var(--scale-factor, 1) * ${y}px)`,
          width: `calc(var(--scale-factor, 1) * ${w}px)`,
          height: `calc(var(--scale-factor, 1) * ${h}px)`,
        });
        layer.append(el);
      }
    }
    const canvas = doc.querySelector("#canvas");
    if (canvas) canvas.after(layer);
    else doc.body.prepend(layer);
  };

  // Open the book.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let view: View | null = null;
    let relocateTimer: ReturnType<typeof setTimeout> | undefined;
    let pendingLocation: ReaderLocation | null = null;
    const selectionTimers = new Set<ReturnType<typeof setTimeout>>();
    const paged = isPaged(format);
    const zoom: ZoomController | null = paged ? createZoomController(host, () => view) : null;
    const pageLocked = () => !!zoom && (zoom.isZoomed() || zoom.gestureRecent());

    const flushRelocate = () => {
      if (relocateTimer) clearTimeout(relocateTimer);
      relocateTimer = undefined;
      const loc = pendingLocation;
      pendingLocation = null;
      if (loc) latest.current.onRelocate(loc);
    };

    const fail = (e: unknown) => latest.current.onError?.(asError(e));

    const snippetOf = (d: FoliateLocation): string | undefined => {
      let raw = "";
      try {
        raw = d.range ? d.range.toString() : (view?.renderer.getContents()[0]?.doc.body?.textContent ?? "");
      } catch {
        return undefined;
      }
      const text = raw.replace(/\s+/g, " ").trim().slice(0, SNIPPET_LENGTH);
      return text || undefined;
    };

    const onRelocate = (e: Event) => {
      zoom?.reset();
      const d = (e as CustomEvent<FoliateLocation>).detail;
      let loc: ReaderLocation;
      if (paged) {
        // fixed-layout books have no section progress, so the renderer is the source of the page
        const total = d.section?.total ?? view?.book.sections.length ?? 1;
        const page = (d.section?.current ?? d.index ?? view?.renderer.index ?? 0) + 1;
        loc = {
          cfi: `page:${page}`,
          progress: total > 1 ? (page - 1) / (total - 1) : 1,
          page,
          totalPages: total,
        };
      } else {
        loc = {
          cfi: d.cfi,
          progress: Math.min(1, Math.max(0, d.fraction ?? 0)),
        };
        if (d.location) {
          loc.page = d.location.current + 1;
          loc.totalPages = d.location.total;
        }
      }
      const snippet = snippetOf(d);
      if (snippet) loc.snippet = snippet;
      const chapter = d.tocItem?.label?.trim();
      if (chapter) loc.chapter = chapter;
      pendingLocation = loc;
      if (relocateTimer) clearTimeout(relocateTimer);
      relocateTimer = setTimeout(flushRelocate, RELOCATE_DEBOUNCE_MS);
    };

    const navigateByTap = (doc: Document, e: MouseEvent) => {
      if (!view) return;
      if (!paged && view.renderer.getAttribute("flow") === "scrolled") return;
      const target = e.target as Element | null;
      if (target?.closest?.("a[href]")) return;
      const sel = doc.getSelection();
      if (sel && !sel.isCollapsed) return;
      const contents = view.renderer.getContents().find((c) => c.doc === doc);
      if (contents?.overlayer?.hitTest(e)[0]) return;
      const frame = doc.defaultView?.frameElement;
      const hostRect = host.getBoundingClientRect();
      if (!frame || !hostRect.width) return;
      const left = frame.getBoundingClientRect().left;
      const x = (left + e.clientX - hostRect.left) / hostRect.width;
      if (zoom) {
        if (zoom.gestureRecent()) return;
        const k = frame.clientWidth ? frame.getBoundingClientRect().width / frame.clientWidth : 1;
        const top = frame.getBoundingClientRect().top;
        zoom.tap({ x: left - hostRect.left + e.clientX * k, y: top - hostRect.top + e.clientY * k }, () => turnPage(x));
        return;
      }
      turnPage(x);
    };

    const turnPage = (x: number) => {
      if (!view) return;
      if (x < 1 / 3) void view.goLeft();
      else if (x > 2 / 3) void view.goRight();
    };

    const attachDoc = (doc: Document, index: number) => {
      doc.addEventListener("keydown", (e) => handleKey(e));
      if (zoom) zoom.bindDoc(doc, doc.defaultView?.frameElement as HTMLElement | null);
      const hitHighlight = (e: MouseEvent): boolean => {
        if (!paged) return false;
        const hit = pdfHit(doc, index, e);
        if (hit) latest.current.onHighlightClick?.(hit);
        return !!hit;
      };
      let down: { x: number; y: number; t: number; id: number } | null = null;
      doc.addEventListener("pointercancel", () => (down = null), { passive: true });
      doc.addEventListener(
        "pointerdown",
        (e) => {
          down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null;
        },
        { passive: true },
      );
      doc.addEventListener(
        "pointerup",
        (e) => {
          const start = down;
          down = null;
          if (e.pointerType === "mouse" || !start || start.id !== e.pointerId) return;
          const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
          if (moved > TAP_SLOP_PX || e.timeStamp - start.t > TAP_MAX_MS) return;
          lastTouchTap = e.timeStamp;
          // highlight taps are reported from the click, so the sheet they open
          // is not hit by the click the browser synthesises after the touch
          if (paged && pdfHit(doc, index, e)) return;
          navigateByTap(doc, e);
        },
        { passive: true },
      );
      let lastTouchTap = -Infinity;
      doc.addEventListener("click", (e) => {
        if (hitHighlight(e)) return;
        // touch/pen taps navigate on pointerup
        if ((e as PointerEvent).pointerType && (e as PointerEvent).pointerType !== "mouse") return;
        if (e.timeStamp - lastTouchTap < 700) return;
        navigateByTap(doc, e);
      });
      if (paged) {
        let startX = 0;
        let startY = 0;
        doc.addEventListener(
          "touchstart",
          (e) => {
            startX = e.touches[0]?.clientX ?? 0;
            startY = e.touches[0]?.clientY ?? 0;
          },
          { passive: true },
        );
        doc.addEventListener(
          "touchend",
          (e) => {
            const t = e.changedTouches[0];
            if (!t || !view || pageLocked()) return;
            const dx = t.clientX - startX;
            const dy = t.clientY - startY;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
              if (doc.getSelection()?.isCollapsed === false) return;
              void (dx < 0 ? view.goRight() : view.goLeft());
            }
          },
          { passive: true },
        );
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      doc.addEventListener("selectionchange", () => {
        if (timer) {
          clearTimeout(timer);
          selectionTimers.delete(timer);
        }
        timer = setTimeout(() => {
          if (!view || cancelled) return;
          const sel = doc.getSelection();
          if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
          const text = sel.toString().trim();
          if (!text) return;
          const range = sel.getRangeAt(0);
          try {
            const cfiRange = paged ? pdfRangeOf(doc, index, range) : view.getCFI(index, range);
            if (cfiRange) latest.current.onSelection?.({ cfiRange, text });
          } catch (err) {
            fail(err);
          }
        }, SELECTION_DEBOUNCE_MS);
        selectionTimers.add(timer);
      });
    };

    const pdfRangeOf = (doc: Document, index: number, range: Range): string | undefined => {
      const zoom = pdfZoom(doc);
      const rects = Array.from(range.getClientRects())
        .filter((r) => r.width > 1 && r.height > 1)
        .map((r) => [r.left, r.top, r.width, r.height].map((v) => Math.round((v / zoom) * 100) / 100).join(","));
      if (!rects.length) return undefined;
      return `page:${index + 1}|${rects.join(";")}`;
    };

    const pdfHit = (doc: Document, index: number, e: MouseEvent): string | undefined => {
      if (doc.getSelection()?.isCollapsed === false) return undefined;
      const zoom = pdfZoom(doc);
      const x = e.clientX / zoom;
      const y = e.clientY / zoom;
      for (const hl of Array.from(applied.current.values()).reverse()) {
        const parsed = parsePdfRange(hl.cfiRange);
        if (!parsed || parsed.page - 1 !== index) continue;
        if (parsed.rects.some(([rx, ry, rw, rh]) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh)) return hl.id;
      }
      return undefined;
    };

    const handleKey = (e: KeyboardEvent) => {
      if (!view || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        void view.goLeft();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        void view.goRight();
      }
    };

    const addHighlight = (hl: Highlight) => {
      if (!view || paged) return;
      idByValue.current.set(hl.cfiRange, hl.id);
      view
        .addAnnotation({ value: hl.cfiRange, color: HIGHLIGHT_COLORS[hl.color] })
        .catch((e) => console.warn("Could not draw highlight", hl.id, e));
    };

    const run = async () => {
      try {
        const [, { Overlayer }] = await Promise.all([
          import("../vendor/foliate-js/view.js"),
          import("../vendor/foliate-js/overlayer.js"),
        ]);
        if (cancelled) return;
        view = document.createElement("foliate-view") as View;
        Object.assign(view.style, { display: "block", width: "100%", height: "100%" });
        view.style.setProperty("--overlayer-highlight-opacity", "0.35");
        view.style.setProperty("--overlayer-highlight-blend-mode", "normal");
        view.addEventListener("relocate", onRelocate);
        view.addEventListener("load", (e) => {
          const { doc, index } = (e as CustomEvent<{ doc: Document; index: number }>).detail;
          const css = fontFaceCss();
          if (css && doc.head) {
            const style = doc.createElement("style");
            style.textContent = css;
            doc.head.append(style);
          }
          attachDoc(doc, index);
          if (paged) {
            // pdf.js' selecting-state hack for the end-of-content sentinel only works in Firefox
            const fix = doc.createElement("style");
            fix.textContent = ".textLayer.selecting .endOfContent { top: 100% !important; }";
            doc.head?.append(fix);
            pdfDocs.current.set(index, doc);
            const repaint = () => paintPdfHighlights(doc, index);
            repaint();
            // the page content is rendered after load; re-anchor the layer once it exists
            new MutationObserver((_, obs) => {
              if (doc.querySelector("#canvas canvas")) {
                repaint();
                obs.disconnect();
              }
            }).observe(doc.documentElement, { childList: true, subtree: true });
          }
        });
        view.addEventListener("draw-annotation", (e) => {
          const { draw, annotation } = (
            e as CustomEvent<{ draw: (fn: typeof Overlayer.highlight, opts: object) => void; annotation: { color: string } }>
          ).detail;
          draw(Overlayer.highlight, { color: annotation.color });
        });
        view.addEventListener("create-overlay", (e) => {
          const { index } = (e as CustomEvent<{ index: number }>).detail;
          for (const hl of applied.current.values()) {
            const resolved = view?.resolveNavigation(hl.cfiRange);
            if (resolved?.index === index) addHighlight(hl);
          }
        });
        view.addEventListener("show-annotation", (e) => {
          const { value } = (e as CustomEvent<{ value: string }>).detail;
          const id = idByValue.current.get(value);
          if (id) latest.current.onHighlightClick?.(id);
        });
        view.addEventListener("external-link", (e) => {
          e.preventDefault();
        });
        // taps in the page margins land on the view itself rather than inside the iframe
        let hostDown: { x: number; y: number; t: number; id: number } | null = null;
        const goByX = (clientX: number, clientY: number) => {
          if (!view) return;
          if (!paged && view.renderer.getAttribute("flow") === "scrolled") return;
          const r = host.getBoundingClientRect();
          if (!r.width) return;
          const x = (clientX - r.left) / r.width;
          if (zoom) {
            if (zoom.gestureRecent()) return;
            zoom.tap({ x: clientX - r.left, y: clientY - r.top }, () => turnPage(x));
            return;
          }
          turnPage(x);
        };
        view.addEventListener("pointerdown", (e) => {
          hostDown = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null;
        });
        view.addEventListener("pointerup", (e) => {
          const start = hostDown;
          hostDown = null;
          if (e.pointerType === "mouse" || !start || start.id !== e.pointerId) return;
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX || e.timeStamp - start.t > TAP_MAX_MS) return;
          goByX(e.clientX, e.clientY);
        });
        view.addEventListener("click", (e) => {
          const pt = (e as PointerEvent).pointerType;
          if (pt && pt !== "mouse") return;
          goByX(e.clientX, e.clientY);
        });
        host.append(view);
        zoom?.bindElement(view);
        viewRef.current = view;

        if (format === "pdf") await applyPdfAssetBase();
        if (cancelled) return;
        await view.open(asBookFile(file, format));
        if (cancelled) return;
        applySettings(view, latest.current.settings);

        const initial = latest.current.initialLocation;
        const page = initial ? parsePage(initial) : undefined;
        const lastLocation = paged ? (page && page > 1 ? page - 1 : undefined) : initial && !page ? initial : undefined;
        try {
          await view.init({ lastLocation, showTextStart: true });
        } catch (e) {
          console.warn("Could not restore location", e);
          await view.init({ showTextStart: true });
        }
        if (cancelled) return;
        latest.current.onReady?.(toToc(view.book.toc as FoliateTocItemLike[] | undefined));
        setReady((n) => n + 1);
        host.focus({ preventScroll: true });
      } catch (e) {
        if (!cancelled) fail(e);
      }
    };
    void run();
    window.addEventListener("keydown", handleKey);
    const onResize = () => zoom?.reset();
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", onResize);
      zoom?.dispose();
      cancelled = true;
      flushRelocate();
      selectionTimers.forEach(clearTimeout);
      selectionTimers.clear();
      const v = view;
      viewRef.current = null;
      applied.current.clear();
      idByValue.current.clear();
      pdfDocs.current.clear();
      if (v) {
        const book = v.book;
        try {
          v.close();
        } catch {
          // renderer may not exist if opening failed
        }
        try {
          void book?.destroy?.();
        } catch {
          // ignore
        }
        v.remove();
      }
    };
  }, [file, format]);

  // Apply settings live.
  useEffect(() => {
    const view = viewRef.current;
    if (view && ready) applySettings(view, settings);
    if (hostRef.current) hostRef.current.style.background = THEMES[settings.theme].bg;
  }, [settings, ready]);

  // Sync highlights.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !ready) return;
    const paged = isPaged(format);
    const next = new Map(props.highlights.map((h) => [h.id, h]));
    for (const [id, old] of applied.current) {
      const cur = next.get(id);
      if (cur && cur.cfiRange === old.cfiRange && cur.color === old.color) continue;
      applied.current.delete(id);
      idByValue.current.delete(old.cfiRange);
      if (!paged) view.deleteAnnotation({ value: old.cfiRange }).catch(() => undefined);
    }
    for (const [id, hl] of next) {
      if (applied.current.has(id)) continue;
      applied.current.set(id, hl);
      idByValue.current.set(hl.cfiRange, id);
      if (!paged) {
        view
          .addAnnotation({ value: hl.cfiRange, color: HIGHLIGHT_COLORS[hl.color] })
          .catch((e) => console.warn("Could not draw highlight", id, e));
      }
    }
    if (paged) for (const [index, doc] of pdfDocs.current) paintPdfHighlights(doc, index);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.highlights, ready, format]);

  return (
    <div
      ref={hostRef}
      tabIndex={-1}
      data-geodo-reader=""
      style={{ width: "100%", height: "100%", overflow: "hidden", outline: "none", background: THEMES[settings.theme].bg }}
    />
  );
});

function applySettings(view: View, s: ReaderSettings) {
  const renderer = view.renderer;
  if (!renderer?.setStyles) return;
  renderer.setAttribute("flow", s.flow);
  renderer.setAttribute("gap", `${Math.round(s.margin * 1000) / 10}%`);
  renderer.setStyles(buildReaderCss(s));
}
