import { useLayoutEffect, useRef, useState } from "react";
import { crackPath, drawGeode } from "./geode-art";
import "./geode.css";

interface GeodeProps {
  /** How cracked the closed stone is, 0-1. */
  cracked?: number;
  open?: boolean;
  /** Size of the crystals once open, 0-1. */
  growth?: number;
  /** Brightest state, with stars. */
  full?: boolean;
  /** Fewer crystals, for icon sizes. */
  simple?: boolean;
  /** Regrows the crystals each time it turns true. */
  regrow?: boolean;
  /** Remembers what was last shown under this name, so a change made on another screen still plays here. */
  memory?: string;
  className?: string;
}

const seen = new Map<string, { cracked: number; open: boolean }>();
const isCalm = () => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A geode: reading cracks the stone, writing opens it. Decorative; the text around it carries the meaning. */
export function Geode({ cracked = 0, open = false, growth = 1, full = false, simple = false, regrow = false, memory, className }: GeodeProps) {
  const host = useRef<HTMLSpanElement>(null);
  const [html] = useState(() => ({ __html: drawGeode(simple) }));
  const shown = useRef(memory ? seen.get(memory) : undefined);

  useLayoutEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg) return;
    const before = shown.current ?? { cracked, open };
    const now = { cracked, open };
    const paint = (value: number) => {
      shown.current = { cracked: value, open };
      const d = crackPath(value);
      svg.querySelectorAll(".crack").forEach((e) => e.setAttribute("d", d));
    };
    if (memory) seen.set(memory, now);
    svg.classList.toggle("open", open);
    svg.classList.toggle("pop", open && !before.open);
    if (before.cracked === cracked || isCalm()) return paint(cracked);
    paint(before.cracked);
    let frame = 0;
    let start: number | undefined;
    const step = (time: number) => {
      start ??= time;
      const x = Math.min(1, (time - start) / 700);
      paint(before.cracked + (cracked - before.cracked) * (1 - (1 - x) ** 3));
      if (x < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [cracked, open, memory]);

  useLayoutEffect(() => {
    const svg = host.current?.querySelector("svg");
    svg?.style.setProperty("--k", String(growth));
    svg?.classList.toggle("full", full);
    svg?.classList.toggle("regrow", regrow);
  }, [growth, full, regrow]);

  return <span ref={host} aria-hidden="true" className={`block shrink-0 ${className ?? ""}`} dangerouslySetInnerHTML={html} />;
}
