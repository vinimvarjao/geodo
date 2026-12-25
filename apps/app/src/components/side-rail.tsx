import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { BookOpen, CalendarCheck, Cards, UserCircle } from "@phosphor-icons/react";
import { DueBadge } from "../features/review/due-badge";
import { NavLink } from "react-router";
import { Geode } from "./geode";

const item = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-base font-semibold max-lg:flex-col max-lg:gap-0.5 max-lg:text-xs lg:px-4",
    isActive ? "bg-action-soft text-on-action-soft" : "text-muted hover:bg-sunken",
  );

export function SideRail() {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-y-0 left-0 z-10 hidden w-[calc(6rem+var(--inset-left))] flex-col border-e border-line bg-surface pt-[calc(1.5rem+var(--inset-top))] pr-3 pb-[calc(1.5rem+var(--inset-bottom))] pl-[calc(0.75rem+var(--inset-left))] md:flex lg:w-[calc(15rem+var(--inset-left))]"
    >
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        <li className="my-2">
          <NavLink
            to="/crystallize"
            className={({ isActive }) =>
              cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-3xl bg-action px-3 py-3 text-sm font-bold text-on-action shadow-lg lg:flex-row lg:gap-3 lg:text-base",
                isActive && "ring-4 ring-accent",
              )
            }
          >
            {({ isActive }) => (
              <>
                <Geode simple open regrow={isActive} className="size-10" />
                {t("nav.crystallize")}
              </>
            )}
          </NavLink>
        </li>
        <li>
          <NavLink to="/" end className={item}>
            <CalendarCheck size={26} weight="duotone" aria-hidden="true" />
            {t("nav.today")}
          </NavLink>
        </li>
        <li>
          <NavLink to="/library" className={item}>
            <BookOpen size={26} weight="duotone" aria-hidden="true" />
            {t("nav.library")}
          </NavLink>
        </li>
        <li>
          <NavLink to="/review" className={item}>
            <span className="relative">
              <Cards size={26} weight="duotone" aria-hidden="true" />
              <DueBadge />
            </span>
            {t("nav.review")}
          </NavLink>
        </li>
        <li>
          <NavLink to="/profile" className={item}>
            <UserCircle size={26} weight="duotone" aria-hidden="true" />
            {t("nav.profile")}
          </NavLink>
        </li>
      </ul>
    </nav>
  );
}
