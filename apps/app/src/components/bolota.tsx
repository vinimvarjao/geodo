import { useTranslation } from "@geodo/i18n";

export type BolotaState = "curled" | "open" | "shining" | "worried" | "sleeping";

function Crystals({ big }: { big?: boolean }) {
  const s = big ? 1.12 : 1;
  return (
    <g transform={`translate(80 80) scale(${s}) translate(-80 -80)`}>
      <path d="M52 78l14-40 14 40z" fill="#0FA3A3" />
      <path d="M72 80l18-54 18 54z" fill="#3CC9C9" />
      <path d="M98 78l12-34 12 34z" fill="#FFB020" />
      <path d="M90 26l-18 54h18z" fill="#fff" opacity=".35" />
    </g>
  );
}

function Sparkle({ x, y }: { x: number; y: number }) {
  return <path d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`} fill="#FFB020" />;
}

function Rock() {
  return (
    <g>
      <circle cx="80" cy="88" r="52" fill="#8B8478" />
      <path d="M28 88a52 52 0 0 1 104 0z" fill="#9C9589" />
      <path d="M34 70a52 52 0 0 1 92 0" fill="none" stroke="#6F695F" strokeWidth="4" strokeLinecap="round" />
      <path d="M29 92a52 52 0 0 0 102 0" fill="none" stroke="#6F695F" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

function OpenBody() {
  return (
    <g>
      <path d="M24 92a56 50 0 0 1 112 0z" fill="#9C9589" />
      <path d="M40 92a40 34 0 0 1 80 0" fill="none" stroke="#6F695F" strokeWidth="4" strokeLinecap="round" />
      <path d="M30 92h100a40 34 0 0 1-100 0z" fill="#C9B8A0" />
    </g>
  );
}

function Eyes({ y = 106 }: { y?: number }) {
  return (
    <g>
      <circle cx="62" cy={y} r="5" fill="#2B2622" />
      <circle cx="98" cy={y} r="5" fill="#2B2622" />
      <circle cx="64" cy={y - 2} r="1.6" fill="#fff" />
      <circle cx="100" cy={y - 2} r="1.6" fill="#fff" />
    </g>
  );
}

export function Bolota({ state, size = 160, className }: { state: BolotaState; size?: number; className?: string }) {
  const { t } = useTranslation();
  return (
    <svg
      role="img"
      aria-label={t(`bolota.${state}`)}
      width={size}
      height={size}
      viewBox="0 0 160 160"
      className={className}
    >
      {(state === "open" || state === "shining") && <Crystals big={state === "shining"} />}
      {state === "worried" && (
        <g opacity=".7">
          <path d="M60 84l8-22 8 22z" fill="#0FA3A3" />
          <path d="M82 86l10-30 10 30z" fill="#3CC9C9" />
        </g>
      )}
      <ellipse cx="80" cy="140" rx="46" ry="7" fill="#000" opacity=".12" />
      {state === "curled" && (
        <g>
          <Rock />
          <circle cx="60" cy="108" r="4" fill="#2B2622" />
          <circle cx="100" cy="108" r="4" fill="#2B2622" />
        </g>
      )}
      {state === "sleeping" && (
        <g>
          <Rock />
          <path d="M54 108q6 5 12 0M94 108q6 5 12 0" fill="none" stroke="#2B2622" strokeWidth="3" strokeLinecap="round" />
          <text x="116" y="52" fontSize="16" fontWeight="700" fill="#6F695F" aria-hidden="true">
            z
          </text>
          <text x="128" y="36" fontSize="12" fontWeight="700" fill="#6F695F" aria-hidden="true">
            z
          </text>
        </g>
      )}
      {state === "worried" && (
        <g>
          <Rock />
          <circle cx="60" cy="106" r="5" fill="#2B2622" />
          <circle cx="100" cy="106" r="5" fill="#2B2622" />
          <circle cx="62" cy="104" r="1.6" fill="#fff" />
          <circle cx="102" cy="104" r="1.6" fill="#fff" />
          <path d="M50 94l14 -5M110 94l-14 -5" stroke="#2B2622" strokeWidth="3" strokeLinecap="round" />
          <path d="M72 124q8 -5 16 0" fill="none" stroke="#2B2622" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {(state === "open" || state === "shining") && (
        <g>
          <OpenBody />
          <Eyes />
          <path d="M72 118q8 6 16 0" fill="none" stroke="#2B2622" strokeWidth="3" strokeLinecap="round" />
          {state === "shining" && (
            <g>
              <Sparkle x={34} y={40} />
              <Sparkle x={130} y={30} />
              <Sparkle x={140} y={72} />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}
