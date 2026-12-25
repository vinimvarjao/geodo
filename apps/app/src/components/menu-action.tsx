import { cn } from "@geodo/ui";
import type { Icon } from "@phosphor-icons/react";

/** One row of a "more options" sheet. */
export function MenuAction({ icon: Glyph, label, danger, onClick }: { icon: Icon; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn("flex min-h-14 w-full items-center gap-3 px-1 text-left font-semibold hover:bg-sunken active:bg-sunken", danger && "text-danger")}
      >
        <Glyph size={24} aria-hidden="true" className={cn("shrink-0", !danger && "text-muted")} />
        {label}
      </button>
    </li>
  );
}
