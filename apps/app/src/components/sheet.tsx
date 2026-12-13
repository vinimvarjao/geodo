import { useTranslation } from "@geodo/i18n";
import { X } from "@phosphor-icons/react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@geodo/ui";

export interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  side?: "bottom" | "left" | "right";
  children: ReactNode;
}

export function Sheet({ open, title, onClose, side = "bottom", children }: SheetProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "m-0 max-h-[85dvh] w-full max-w-none border-0 bg-transparent p-0 text-fg backdrop:bg-black/40",
        side === "bottom" && "fixed inset-x-0 bottom-0 top-auto",
        side === "left" && "fixed inset-y-0 left-0 right-auto h-dvh max-h-dvh max-w-sm",
        side === "right" && "fixed inset-y-0 left-auto right-0 h-dvh max-h-dvh max-w-sm",
      )}
    >
      {open && (
        <div
          className={cn(
            "flex max-h-[inherit] flex-col gap-4 overflow-y-auto border border-line bg-surface p-5 pb-[calc(1.25rem+var(--inset-bottom))]",
            side === "bottom" && "mx-auto max-w-xl rounded-t-card",
            side === "left" && "h-full pt-[calc(1.25rem+var(--inset-top))] pl-[calc(1.25rem+var(--inset-left))]",
            side === "right" && "h-full pt-[calc(1.25rem+var(--inset-top))] pr-[calc(1.25rem+var(--inset-right))]",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-xl font-bold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("common.close")}
              className="grid min-h-touch min-w-touch place-items-center rounded-full hover:bg-sunken"
            >
              <X size={24} aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
