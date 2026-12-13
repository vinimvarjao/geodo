import { useTranslation } from "@geodo/i18n";
import { Link } from "react-router";
import { StatusIcon, useStatusLabel } from "./sync-indicator";
import { useSyncState } from "./sync-store";

export function SyncHeaderIcon() {
  const { t } = useTranslation();
  const { status } = useSyncState();
  const label = useStatusLabel();
  return (
    <Link
      to="/profile"
      aria-label={t("sync.indicator", { status: label })}
      title={label}
      className="grid min-h-touch min-w-touch place-items-center rounded-full text-muted hover:bg-sunken"
    >
      <StatusIcon status={status} size={22} />
    </Link>
  );
}
