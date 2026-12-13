import { useTranslation } from "@geodo/i18n";

export type BolotaState = "curled" | "open";

export function Bolota({ state, size = 160, className }: { state: BolotaState; size?: number; className?: string }) {
  const { t } = useTranslation();
  const label = state === "curled" ? t("bolota.curled") : t("bolota.open");
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox="0 0 160 160"
      className={className}
    >
      {state === "open" && (
        <g>
          <path d="M52 78l14-40 14 40z" fill="#0FA3A3" />
          <path d="M72 80l18-54 18 54z" fill="#3CC9C9" />
          <path d="M98 78l12-34 12 34z" fill="#FFB020" />
          <path d="M90 26l-18 54h18z" fill="#fff" opacity=".35" />
        </g>
      )}
      <ellipse cx="80" cy="140" rx="46" ry="7" fill="#000" opacity=".12" />
      {state === "curled" ? (
        <g>
          <circle cx="80" cy="88" r="52" fill="#8B8478" />
          <path d="M28 88a52 52 0 0 1 104 0z" fill="#9C9589" />
          <path d="M34 70a52 52 0 0 1 92 0" fill="none" stroke="#6F695F" strokeWidth="4" strokeLinecap="round" />
          <path d="M29 92a52 52 0 0 0 102 0" fill="none" stroke="#6F695F" strokeWidth="4" strokeLinecap="round" />
          <circle cx="60" cy="108" r="4" fill="#2B2622" />
          <circle cx="100" cy="108" r="4" fill="#2B2622" />
        </g>
      ) : (
        <g>
          <path d="M24 92a56 50 0 0 1 112 0z" fill="#9C9589" />
          <path d="M40 92a40 34 0 0 1 80 0" fill="none" stroke="#6F695F" strokeWidth="4" strokeLinecap="round" />
          <path d="M30 92h100a40 34 0 0 1-100 0z" fill="#C9B8A0" />
          <circle cx="62" cy="106" r="5" fill="#2B2622" />
          <circle cx="98" cy="106" r="5" fill="#2B2622" />
          <circle cx="64" cy="104" r="1.6" fill="#fff" />
          <circle cx="100" cy="104" r="1.6" fill="#fff" />
          <path d="M72 118q8 6 16 0" fill="none" stroke="#2B2622" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
