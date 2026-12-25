import { useTranslation } from "@geodo/i18n";
import { useLayoutEffect, useMemo, useRef, type MouseEvent } from "react";
import { BolotaActor, type BolotaLoop, type BolotaScene } from "./bolota-actor";
import { SHINE, drawBolota, isBust, type BolotaPose, type BolotaState } from "./bolota-rig";
import "./bolota.css";

export type { BolotaScene, BolotaState };

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

interface BolotaProps {
  /** The five moods, or one of the poses that react to what the user is doing (decorative, no label). */
  state: BolotaState | "listen" | "write";
  size?: number;
  className?: string;
  /** Crystal shine (0-1); each state has its own default. */
  shine?: number | undefined;
  /** Played once when it appears or changes; the mascot then settles in `state`. */
  scene?: BolotaScene | undefined;
  /** Loop that runs while the mascot rests in `state`. */
  loop?: BolotaLoop | undefined;
  /** Reacts to taps (a small extra, not a control). */
  playful?: boolean;
  /** Hides it from screen readers when nearby text already says the same. */
  decorative?: boolean;
}

/** Geodo's mascot, a three-banded armadillo carrying crystals. */
export function Bolota({ state, size = 160, className, shine, scene, loop, playful = false, decorative = false }: BolotaProps) {
  const { t } = useTranslation();
  const host = useRef<HTMLSpanElement>(null);
  const actor = useRef<BolotaActor | null>(null);
  const pose: BolotaPose = isBust(size) && state === "shining" ? "open" : state;
  const k = clamp01(shine ?? SHINE[state]);
  const latest = { pose, shine: k, loop };
  const wanted = useRef(latest);
  wanted.current = latest;
  // The markup is drawn once and then posed by the actor. Busts frame the ball differently, so they redraw.
  const redraw = isBust(size) ? pose : "";
  const html = useMemo(() => ({ __html: drawBolota(wanted.current.pose, size, wanted.current.shine) }), [size, redraw]);

  useLayoutEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg) return;
    const a = new BolotaActor(svg, wanted.current);
    actor.current = a;
    return () => {
      a.stop();
      actor.current = null;
    };
  }, [html]);

  useLayoutEffect(() => {
    actor.current?.go({ pose, shine: k, loop });
  }, [html, pose, k, loop]);

  useLayoutEffect(() => {
    if (scene) actor.current?.play(scene);
  }, [html, scene]);

  const label = decorative || state === "listen" || state === "write" ? undefined : t(`bolota.${state}`);
  const onClick = (e: MouseEvent) => actor.current?.touch((e.target as Element).closest(".head") ? "head" : "shell");
  return (
    <span
      ref={host}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`block shrink-0 ${className ?? ""}`}
      style={{ width: size, height: size }}
      onClick={playful ? onClick : undefined}
      dangerouslySetInnerHTML={html}
    />
  );
}
