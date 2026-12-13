export interface Point {
  x: number;
  y: number;
}

export interface ZoomController {
  /** True while the page is magnified; page turns must be suppressed. */
  isZoomed(): boolean;
  /** True while a multi-finger gesture is running or has just ended. */
  gestureRecent(): boolean;
  /** Wires pinch and pan on a page document, mapping its coordinates through `frame`. */
  bindDoc(doc: Document, frame: HTMLElement | null): void;
  /** Wires pinch and pan on elements whose coordinates are already host-relative. */
  bindElement(el: HTMLElement): void;
  /** Reports a tap in host coordinates; `single` runs unless the tap is half of a double tap. */
  tap(point: Point, single: () => void): void;
  reset(animate?: boolean): void;
  dispose(): void;
}

export const MIN_SCALE = 1;
export const MAX_SCALE = 5;
export const DOUBLE_TAP_SCALE = 2;
const DOUBLE_TAP_MS = 280;
const DOUBLE_TAP_SLOP = 36;
const SNAP_BACK_SCALE = 1.06;
const GESTURE_GUARD_MS = 350;
const TRANSITION = "transform 180ms ease-out";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keeps the scaled content covering the viewport. */
export function clampTranslate(t: number, size: number, scale: number): number {
  return clamp(t, size * (1 - scale), 0);
}

/** Translation that keeps the content point `anchor` under the screen point `at`. */
export function anchorTranslate(at: number, anchor: number, scale: number): number {
  return at - anchor * scale;
}

export function createZoomController(host: HTMLElement, getTarget: () => HTMLElement | null): ZoomController {
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let lastTap: { x: number; y: number; t: number } | null = null;
  let pendingSingle: ReturnType<typeof setTimeout> | undefined;
  let guardUntil = 0;
  let multi = false;
  let gesture:
    | { kind: "pinch"; dist: number; scale: number; ax: number; ay: number }
    | { kind: "pan"; x: number; y: number; tx: number; ty: number }
    | null = null;
  const cleanups: (() => void)[] = [];
  let transitionTimer: ReturnType<typeof setTimeout> | undefined;

  const size = () => ({ w: host.clientWidth, h: host.clientHeight });

  const apply = (animate: boolean) => {
    const el = getTarget();
    if (!el) return;
    clearTimeout(transitionTimer);
    el.style.transformOrigin = "0 0";
    el.style.transition = animate ? TRANSITION : "none";
    el.style.willChange = "transform";
    el.style.transform = scale === 1 && tx === 0 && ty === 0 ? "none" : `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
    if (animate) transitionTimer = setTimeout(() => (el.style.transition = "none"), 220);
  };

  const setView = (s: number, x: number, y: number, animate: boolean) => {
    const { w, h } = size();
    scale = clamp(s, MIN_SCALE, MAX_SCALE);
    tx = scale === 1 ? 0 : clampTranslate(x, w, scale);
    ty = scale === 1 ? 0 : clampTranslate(y, h, scale);
    apply(animate);
  };

  const zoomAt = (p: Point, target: number) => {
    const ax = (p.x - tx) / scale;
    const ay = (p.y - ty) / scale;
    setView(target, anchorTranslate(p.x, ax, target), anchorTranslate(p.y, ay, target), true);
  };

  const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  const onTouches = (e: TouchEvent, toHost: (t: Touch) => Point, selecting: () => boolean) => {
    const pts = Array.from(e.touches, toHost);
    if (e.type === "touchstart") {
      if (pts.length >= 2) {
        multi = true;
        clearTimeout(pendingSingle);
        pendingSingle = undefined;
        lastTap = null;
        const a = pts[0] as Point;
        const b = pts[1] as Point;
        const m = mid(a, b);
        gesture = { kind: "pinch", dist: Math.max(1, dist(a, b)), scale, ax: (m.x - tx) / scale, ay: (m.y - ty) / scale };
        apply(false);
      } else if (pts.length === 1) {
        multi = false;
        const p = pts[0] as Point;
        gesture = scale > 1 ? { kind: "pan", x: p.x, y: p.y, tx, ty } : null;
      }
      return;
    }
    if (e.type === "touchmove") {
      if (gesture?.kind === "pinch" && pts.length >= 2) {
        const a = pts[0] as Point;
        const b = pts[1] as Point;
        const m = mid(a, b);
        const next = clamp((gesture.scale * dist(a, b)) / gesture.dist, MIN_SCALE * 0.85, MAX_SCALE);
        const { w, h } = size();
        const s = Math.max(next, 1);
        scale = s;
        tx = s === 1 ? 0 : clampTranslate(anchorTranslate(m.x, gesture.ax, s), w, s);
        ty = s === 1 ? 0 : clampTranslate(anchorTranslate(m.y, gesture.ay, s), h, s);
        apply(false);
        if (e.cancelable) e.preventDefault();
      } else if (gesture?.kind === "pan" && pts.length === 1 && !selecting()) {
        const p = pts[0] as Point;
        const { w, h } = size();
        tx = clampTranslate(gesture.tx + p.x - gesture.x, w, scale);
        ty = clampTranslate(gesture.ty + p.y - gesture.y, h, scale);
        apply(false);
        if (e.cancelable) e.preventDefault();
      }
      return;
    }
    // touchend / touchcancel
    if (multi) guardUntil = performance.now() + GESTURE_GUARD_MS;
    if (pts.length === 1 && scale > 1) {
      const p = pts[0] as Point;
      gesture = { kind: "pan", x: p.x, y: p.y, tx, ty };
    } else if (pts.length === 0) {
      gesture = null;
      if (scale < SNAP_BACK_SCALE) setView(1, 0, 0, true);
    }
  };

  const listen = (target: EventTarget, toHost: (t: Touch) => Point, selecting: () => boolean) => {
    const handler = (e: Event) => onTouches(e as TouchEvent, toHost, selecting);
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
      target.addEventListener(type, handler, { passive: false });
    }
    cleanups.push(() => {
      for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) target.removeEventListener(type, handler);
    });
  };

  return {
    isZoomed: () => scale > 1,
    gestureRecent: () => multi && (gesture?.kind === "pinch" || performance.now() < guardUntil),
    bindDoc(doc, frame) {
      doc.documentElement.style.touchAction = "none";
      const toHost = (t: Touch): Point => {
        const hostRect = host.getBoundingClientRect();
        if (!frame) return { x: t.clientX - hostRect.left, y: t.clientY - hostRect.top };
        const r = frame.getBoundingClientRect();
        const k = frame.clientWidth ? r.width / frame.clientWidth : 1;
        return { x: r.left - hostRect.left + t.clientX * k, y: r.top - hostRect.top + t.clientY * k };
      };
      listen(doc, toHost, () => doc.getSelection()?.isCollapsed === false);
    },
    bindElement(el) {
      el.style.touchAction = "none";
      listen(
        el,
        (t) => {
          const r = host.getBoundingClientRect();
          return { x: t.clientX - r.left, y: t.clientY - r.top };
        },
        () => false,
      );
    },
    tap(point, single) {
      const now = performance.now();
      const prev = lastTap;
      const isDouble = !!prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(point.x - prev.x, point.y - prev.y) < DOUBLE_TAP_SLOP;
      if (isDouble) {
        clearTimeout(pendingSingle);
        pendingSingle = undefined;
        lastTap = null;
        if (scale > 1) setView(1, 0, 0, true);
        else zoomAt(point, DOUBLE_TAP_SCALE);
        return;
      }
      lastTap = { ...point, t: now };
      if (scale > 1) return;
      clearTimeout(pendingSingle);
      pendingSingle = setTimeout(() => {
        pendingSingle = undefined;
        lastTap = null;
        single();
      }, DOUBLE_TAP_MS);
    },
    reset(animate = false) {
      clearTimeout(pendingSingle);
      pendingSingle = undefined;
      lastTap = null;
      gesture = null;
      if (scale !== 1 || tx !== 0 || ty !== 0) setView(1, 0, 0, animate);
    },
    dispose() {
      clearTimeout(pendingSingle);
      clearTimeout(transitionTimer);
      for (const fn of cleanups.splice(0)) fn();
    },
  };
}
