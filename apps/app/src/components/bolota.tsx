import { useTranslation } from "@geodo/i18n";
import { useId } from "react";

export type BolotaState = "curled" | "open" | "shining" | "worried" | "sleeping";

const DEFAULT_SHINE: Record<BolotaState, number> = { shining: 1, open: 0.65, worried: 0.15, curled: 0, sleeping: 0 };

const SHELL = "#A39C90";
const SHELL_BAND = "#B9B2A5";
const SHELL_LINE = "#6F695F";
const SKIN = "#CDBBA3";
const INK = "#2B2622";

type Rgb = readonly [number, number, number];
const DULL: Record<"deep" | "mid" | "warm", Rgb> = { deep: [112, 130, 130], mid: [138, 154, 152], warm: [158, 150, 134] };
const VIVID: Record<"deep" | "mid" | "warm", Rgb> = { deep: [15, 163, 163], mid: [60, 201, 201], warm: [255, 176, 32] };

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

function mix(key: "deep" | "mid" | "warm", shine: number): string {
  const [a, b] = [DULL[key], VIVID[key]];
  const c = a.map((v, i) => Math.round(v + ((b[i] ?? v) - v) * shine));
  return `rgb(${c.join(",")})`;
}

function Crystals({ shine, big }: { shine: number; big: boolean }) {
  const s = big ? 1.1 : 1;
  return (
    <g transform={`translate(76 70) scale(${s}) translate(-76 -70)`}>
      <path d="M48 76l12-34 12 34z" fill={mix("deep", shine)} />
      <path d="M66 78l16-48 16 48z" fill={mix("mid", shine)} />
      <path d="M92 76l11-30 11 30z" fill={mix("warm", shine)} />
      <path d="M82 30l-16 48h16z" fill="#fff" opacity={0.12 + 0.28 * shine} />
    </g>
  );
}

function Sparkle({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <path
      className="bolota-twinkle"
      style={{ animationDelay: `${delay}s`, transformOrigin: `${x}px ${y}px` }}
      d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`}
      fill="#FFB020"
    />
  );
}

/** Three decorative bands drawn as curved lines on a dome or ball. */
function Bands({ id }: { id: string }) {
  return (
    <g clipPath={`url(#${id})`}>
      <path d="M44 40Q38 82 44 130H66Q60 82 66 40Z" fill={SHELL_BAND} />
      <path d="M86 40Q80 82 86 130H108Q102 82 108 40Z" fill={SHELL_BAND} />
      <path d="M44 40Q38 82 44 130M66 40Q60 82 66 130M86 40Q80 82 86 130M108 40Q102 82 108 130" fill="none" stroke={SHELL_LINE} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

function Ball({ id }: { id: string }) {
  return (
    <g>
      <circle cx="80" cy="86" r="52" fill={SHELL} />
      <g clipPath={`url(#${id})`}>
        <path d="M20 54Q80 70 140 54V76Q80 92 20 76Z" fill={SHELL_BAND} />
        <path d="M20 96Q80 112 140 96V118Q80 134 20 118Z" fill={SHELL_BAND} />
        <path d="M20 54Q80 70 140 54M20 76Q80 92 140 76M20 96Q80 112 140 96M20 118Q80 134 140 118" fill="none" stroke={SHELL_LINE} strokeWidth="3" strokeLinecap="round" />
        <path d="M44 48a52 52 0 0 1 40-12" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".35" />
      </g>
      <circle cx="80" cy="86" r="52" fill="none" stroke={SHELL_LINE} strokeWidth="3" />
    </g>
  );
}

function Standing({ clipId }: { clipId: string }) {
  return (
    <g>
      <path d="M22 98l-14 8 16 4z" fill={SKIN} />
      <ellipse cx="46" cy="124" rx="9" ry="6" fill={SKIN} />
      <ellipse cx="98" cy="124" rx="9" ry="6" fill={SKIN} />
      <path d="M26 100H122V110Q74 124 26 110Z" fill={SKIN} />
      <path d="M24 106A52 50 0 0 1 128 106Z" fill={SHELL} />
      <Bands id={clipId} />
      <path d="M24 106A52 50 0 0 1 128 106Z" fill="none" stroke={SHELL_LINE} strokeWidth="3" strokeLinejoin="round" />
      <path d="M114 96Q124 88 134 96L154 110L136 116Q122 122 112 114Z" fill={SKIN} />
      <path d="M118 90l3-14 10 11z" fill={SKIN} />
      <path d="M121 87l1.5-7 5 5.5z" fill="#E7A9A0" />
      <circle cx="154" cy="110" r="3.4" fill={INK} />
    </g>
  );
}

export function Bolota({
  state,
  size = 160,
  className,
  shine,
}: {
  state: BolotaState;
  size?: number;
  className?: string;
  /** Crystal brightness from 0 (dull) to 1 (vivid, glowing). Defaults to a value that matches the mood. */
  shine?: number;
}) {
  const { t } = useTranslation();
  const uid = useId().replace(/:/g, "");
  const domeClip = `${uid}-dome`;
  const ballClip = `${uid}-ball`;
  const glowId = `${uid}-glow`;
  const k = clamp01(shine ?? DEFAULT_SHINE[state]);
  const standing = state === "open" || state === "shining";
  return (
    <svg role="img" aria-label={t(`bolota.${state}`)} width={size} height={size} viewBox="0 0 160 160" className={className}>
      <defs>
        <clipPath id={domeClip}>
          <path d="M24 106A52 50 0 0 1 128 106Z" />
        </clipPath>
        <clipPath id={ballClip}>
          <circle cx="80" cy="86" r="52" />
        </clipPath>
        <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      {standing && (
        <g>
          <g className="bolota-glow">
            <ellipse cx="76" cy="52" rx="46" ry="34" fill={mix("mid", k)} opacity={0.62 * k} filter={`url(#${glowId})`} />
          </g>
          <Crystals shine={k} big={state === "shining"} />
        </g>
      )}
      {state === "worried" && (
        <g transform="translate(0 6)">
          <path d="M60 46l8-22 8 22z" fill={mix("deep", k)} />
          <path d="M80 48l10-30 10 30z" fill={mix("mid", k)} />
        </g>
      )}
      <ellipse cx="76" cy="134" rx="52" ry="6" fill="#000" opacity=".12" />
      {standing && (
        <g className={state === "shining" ? "bolota-breathe" : undefined}>
          <Standing clipId={domeClip} />
          <circle cx="132" cy="103" r="4.2" fill={INK} />
          <circle cx="133.4" cy="101.6" r="1.4" fill="#fff" />
          <path d="M128 118q6 3 11 0" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          {state === "shining" && (
            <g>
              <Sparkle x={24} y={40} delay={0} />
              <Sparkle x={128} y={34} delay={0.6} />
              <Sparkle x={146} y={70} delay={1.2} />
            </g>
          )}
        </g>
      )}
      {!standing && (
        <g>
          <Ball id={ballClip} />
          {state === "curled" && (
            <g>
              <circle cx="62" cy="108" r="4.5" fill={INK} />
              <circle cx="98" cy="108" r="4.5" fill={INK} />
              <circle cx="63.4" cy="106.4" r="1.5" fill="#fff" />
              <circle cx="99.4" cy="106.4" r="1.5" fill="#fff" />
            </g>
          )}
          {state === "sleeping" && (
            <g>
              <path d="M55 108q6 5 12 0M93 108q6 5 12 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
              <text className="bolota-twinkle" x="120" y="48" fontSize="16" fontWeight="700" fill={SHELL_LINE} aria-hidden="true">
                z
              </text>
              <text x="132" y="32" fontSize="12" fontWeight="700" fill={SHELL_LINE} aria-hidden="true">
                z
              </text>
            </g>
          )}
          {state === "worried" && (
            <g>
              <circle cx="62" cy="108" r="5" fill={INK} />
              <circle cx="98" cy="108" r="5" fill={INK} />
              <circle cx="64" cy="106" r="1.6" fill="#fff" />
              <circle cx="100" cy="106" r="1.6" fill="#fff" />
              <path d="M52 96l14-5M108 96l-14-5" stroke={INK} strokeWidth="3" strokeLinecap="round" />
              <path d="M72 124q8-5 16 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}
