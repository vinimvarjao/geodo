import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { ComponentType, ReactNode } from "react";
import { Link, useNavigate } from "react-router";

type IconType = ComponentType<{ size?: number; weight?: "regular" | "duotone" | "fill"; "aria-hidden"?: boolean | "true" }>;

/** A single rounded card holding rows separated by hairlines, with an optional heading above it. */
export function SettingsGroup({
  title,
  help,
  children,
  className,
}: {
  title?: string;
  help?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-2", className)}>
      {title && <h2 className="m-0 px-1 text-sm font-bold tracking-wide text-muted uppercase">{title}</h2>}
      <ul className="m-0 flex list-none flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface p-0 shadow-sm">
        {children}
      </ul>
      {help && <p className="m-0 px-1 text-sm text-muted">{help}</p>}
    </section>
  );
}

export function RowIcon({ icon: Icon, tone = "action" }: { icon: IconType; tone?: "action" | "accent" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full",
        tone === "action" ? "bg-action-soft text-on-action-soft" : "bg-accent/25 text-accent-text",
      )}
    >
      <Icon size={22} weight="duotone" aria-hidden="true" />
    </span>
  );
}

function RowBody({ title, value }: { title: string; value?: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="font-semibold">{title}</span>
      {value && <span className="truncate text-sm text-muted">{value}</span>}
    </span>
  );
}

const rowBase = "flex min-h-14 items-center gap-3 px-4 py-2";

/** Navigates to a sub-page. */
export function SettingsLink({ to, icon, title, value }: { to: string; icon: IconType; title: string; value?: string }) {
  return (
    <li>
      <Link to={to} className={cn(rowBase, "text-fg no-underline active:bg-sunken")}>
        <RowIcon icon={icon} />
        <RowBody title={title} value={value} />
        <CaretRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** A row with a label on the left and a control (select, time input, text) on the right. */
export function SettingsRow({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <li className={cn(rowBase, "justify-between")}>
      <span className="flex min-w-0 flex-1 flex-col">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="font-semibold">
            {label}
          </label>
        ) : (
          <span className="font-semibold">{label}</span>
        )}
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </span>
      {children}
    </li>
  );
}

/** A row with a real switch. */
export function SettingsSwitch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <li className={cn(rowBase, "justify-between")}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{label}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors",
          checked ? "border-action bg-action" : "border-muted bg-sunken",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1/2 size-5 -translate-y-1/2 rounded-full transition-all",
            checked ? "left-[calc(100%-1.5rem)] bg-on-action" : "left-1 bg-muted",
          )}
        />
      </button>
    </li>
  );
}

export const controlClass =
  "min-h-touch max-w-[55%] rounded-xl border border-line bg-bg px-3 text-right font-semibold text-fg";

/** Header for a sub-page: back button, then the page heading. */
export function SubpageHeader({ title, backTo = "/profile" }: { title: string; backTo?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <header className="flex items-center gap-1">
      <button
        type="button"
        aria-label={t("profile.back")}
        onClick={() => void navigate(backTo, { replace: true })}
        className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-fg active:bg-sunken"
      >
        <CaretLeft size={24} weight="bold" aria-hidden="true" />
      </button>
      <h1 className="m-0 text-2xl font-bold">{title}</h1>
    </header>
  );
}
