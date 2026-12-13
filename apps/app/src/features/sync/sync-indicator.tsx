import { useTranslation } from "@geodo/i18n";
import { ArrowsClockwise, Cloud, CloudCheck, CloudSlash, CloudWarning } from "@phosphor-icons/react";
import { cn } from "@geodo/ui";
import { useSyncState, type SyncStatus } from "./sync-store";

const KEY = {
  idle: "sync.status.idle",
  syncing: "sync.status.syncing",
  offline: "sync.status.offline",
  error: "sync.status.error",
  "signed-out": "sync.status.signedOut",
} as const satisfies Record<SyncStatus, string>;

export function StatusIcon({ status, size = 22 }: { status: SyncStatus; size?: number }) {
  const props = { size, "aria-hidden": true as const };
  if (status === "syncing") return <ArrowsClockwise {...props} className="motion-safe:animate-spin" />;
  if (status === "idle") return <CloudCheck {...props} />;
  if (status === "offline") return <CloudSlash {...props} />;
  if (status === "error") return <CloudWarning {...props} />;
  return <Cloud {...props} />;
}

export function useStatusLabel(): string {
  const { t } = useTranslation();
  const { status } = useSyncState();
  return t(KEY[status]);
}

export function SyncIndicator({ className }: { className?: string }) {
  const { t, i18n } = useTranslation();
  const { status, lastSyncedAt, signedIn } = useSyncState();
  const last = lastSyncedAt
    ? t("sync.lastSynced", { time: new Date(lastSyncedAt).toLocaleString(i18n.language) })
    : signedIn
      ? t("sync.never")
      : "";
  return (
    <div role="status" className={cn("flex items-center gap-3", className)}>
      <StatusIcon status={status} />
      <div className="flex flex-col">
        <span className="font-semibold">{t(KEY[status])}</span>
        {last && <span className="text-sm text-muted">{last}</span>}
      </div>
    </div>
  );
}
