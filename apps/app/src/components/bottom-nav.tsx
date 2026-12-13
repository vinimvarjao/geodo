import { useTranslation } from "@geodo/i18n";
import { cn } from "@geodo/ui";
import { BookOpen, CalendarCheck, Diamond, UserCircle } from "@phosphor-icons/react";
import { DueBadge } from "../features/review/due-badge";
import { NavLink } from "react-router";

export function BottomNav() {
  const { t } = useTranslation();
  const side = ({ isActive }: { isActive: boolean }) =>
    cn(
      "flex min-h-14 min-w-touch flex-1 flex-col items-center justify-center gap-0.5 text-sm font-semibold",
      isActive ? "text-action" : "text-muted",
    );
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-x-0 bottom-0 z-10 border-t md:hidden border-line bg-surface pr-(--inset-right) pb-[max(var(--inset-bottom),0.5rem)] pl-(--inset-left)"
    >
      <ul className="m-0 mx-auto flex max-w-xl list-none items-end p-0">
        <li className="flex flex-1">
          <NavLink to="/" end className={side}>
            <span className="relative">
              <CalendarCheck size={26} weight="duotone" aria-hidden="true" />
              <DueBadge />
            </span>
            {t("nav.today")}
          </NavLink>
        </li>
        <li className="flex flex-1">
          <NavLink to="/library" className={side}>
            <BookOpen size={26} weight="duotone" aria-hidden="true" />
            {t("nav.library")}
          </NavLink>
        </li>
        <li className="flex flex-1 justify-center">
          <NavLink
            to="/crystallize"
            className={({ isActive }) =>
              cn(
                "-mt-6 flex min-h-16 min-w-20 flex-col items-center justify-center gap-0.5 rounded-3xl bg-action px-4 py-2 text-sm font-bold text-on-action shadow-lg",
                isActive && "ring-4 ring-accent",
              )
            }
          >
            <Diamond size={28} weight="fill" aria-hidden="true" />
            {t("nav.crystallize")}
          </NavLink>
        </li>
        <li className="flex flex-1">
          <NavLink to="/profile" className={side}>
            <UserCircle size={26} weight="duotone" aria-hidden="true" />
            {t("nav.profile")}
          </NavLink>
        </li>
      </ul>
    </nav>
  );
}
