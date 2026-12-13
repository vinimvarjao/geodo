import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import type { ReaderSettings } from "@geodo/reader";
import { Sheet } from "../../components/sheet";

interface Props {
  open: boolean;
  settings: ReaderSettings;
  onChange: (next: ReaderSettings) => void;
  onClose: () => void;
}

function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-touch rounded-full border border-line px-4 font-semibold",
              value === o.value ? "border-action bg-action text-on-action" : "bg-surface text-fg",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1 font-semibold">
      <span className="flex justify-between">
        {label}
        <span className="font-normal text-muted">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-touch w-full accent-action"
      />
    </label>
  );
}

export function SettingsSheet({ open, settings, onChange, onClose }: Props) {
  const { t } = useTranslation();
  const set = <K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]) => onChange({ ...settings, [key]: value });
  return (
    <Sheet open={open} title={t("reader.settings")} onClose={onClose}>
      <Segmented
        legend={t("reader.theme")}
        value={settings.theme}
        onChange={(v) => set("theme", v)}
        options={[
          { value: "light", label: t("settings.themeLight") },
          { value: "dark", label: t("settings.themeDark") },
          { value: "sepia", label: t("settings.themeSepia") },
        ]}
      />
      <Segmented
        legend={t("reader.font")}
        value={settings.fontFamily}
        onChange={(v) => set("fontFamily", v)}
        options={[
          { value: "serif", label: t("reader.fontSerif") },
          { value: "sans", label: t("reader.fontSans") },
        ]}
      />
      <Slider label={t("reader.fontSize")} value={settings.fontSize} min={12} max={32} step={1} onChange={(v) => set("fontSize", v)} />
      <Slider label={t("reader.lineHeight")} value={settings.lineHeight} min={1.2} max={2.2} step={0.1} onChange={(v) => set("lineHeight", Math.round(v * 10) / 10)} />
      <Slider label={t("reader.margins")} value={settings.margin} min={0} max={0.2} step={0.01} onChange={(v) => set("margin", Math.round(v * 100) / 100)} />
      <Segmented
        legend={t("reader.flow")}
        value={settings.flow}
        onChange={(v) => set("flow", v)}
        options={[
          { value: "paginated", label: t("reader.flowPaginated") },
          { value: "scrolled", label: t("reader.flowScrolled") },
        ]}
      />
    </Sheet>
  );
}
