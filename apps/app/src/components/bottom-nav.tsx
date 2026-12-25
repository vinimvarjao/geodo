import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { BookOpen, CalendarCheck, Cards, UserCircle } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { DueBadge } from "../features/review/due-badge";
import { Geode } from "./geode";

const slot = "flex min-h-16 flex-col items-center justify-start gap-1 pt-2 pb-1 text-xs font-semibold";

function SideItem({ to, end, label, children }: { to: string; end?: boolean; label: string; children: ReactNode }) {
  return (
    <li className="min-w-0">
      <NavLink to={to} end={end} className={({ isActive }) => cn(slot, isActive ? "text-action" : "text-muted")}>
        {({ isActive }) => (
          <>
            <span
              className={cn(
                "relative flex h-8 w-16 items-center justify-center rounded-full transition-colors",
                isActive && "bg-action-soft",
              )}
            >
              {children}
            </span>
            <span className="max-w-full truncate">{label}</span>
          </>
        )}
      </NavLink>
    </li>
  );
}

export function BottomNav() {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-x-0 bottom-0 z-10 border-t md:hidden border-line bg-surface pr-(--inset-right) pb-[max(var(--inset-bottom),0.25rem)] pl-(--inset-left)"
    >
      <ul className="m-0 mx-auto grid max-w-xl list-none grid-cols-5 p-0">
        <SideItem to="/" end label={t("nav.today")}>
          <CalendarCheck size={24} weight="duotone" aria-hidden="true" />
        </SideItem>
        <SideItem to="/library" label={t("nav.library")}>
          <BookOpen size={24} weight="duotone" aria-hidden="true" />
        </SideItem>
        <li className="min-w-0">
          <NavLink
            to="/crystallize"
            className={({ isActive }) => cn(slot, isActive ? "text-action" : "text-fg")}
          >
            {({ isActive }) => (
              <>
                <span className="relative flex h-8 w-16 items-center justify-center">
                  <span
                    className={cn(
                      "absolute -top-6 flex size-14 items-center justify-center rounded-full bg-action text-on-action shadow-lg ring-4 ring-surface",
                      isActive && "outline-3 outline-offset-0 outline-accent",
                    )}
                  >
                    <Geode simple open regrow={isActive} className="size-10" />
                  </span>
                </span>
                <span className="max-w-full truncate">{t("nav.crystallize")}</span>
              </>
            )}
          </NavLink>
        </li>
        <SideItem to="/review" label={t("nav.review")}>
          <Cards size={24} weight="duotone" aria-hidden="true" />
          <DueBadge />
        </SideItem>
        <SideItem to="/profile" label={t("nav.profile")}>
          <UserCircle size={24} weight="duotone" aria-hidden="true" />
        </SideItem>
      </ul>
    </nav>
  );
}
