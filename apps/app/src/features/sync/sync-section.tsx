import { useTranslation } from "@geodo/i18n";
import { Button } from "@geodo/ui";
import { ArrowsClockwise, DownloadSimple, SignOut } from "@phosphor-icons/react";
import { disconnect } from "../auth/auth-service";
import { ConnectForm } from "../auth/connect-form";
import { getAccount } from "../auth/session";
import { SyncIndicator } from "./sync-indicator";
import { downloadAllBooks, syncNow } from "./sync-service";
import { useSyncState } from "./sync-store";

export function SyncSection() {
  const { t } = useTranslation();
  const { signedIn, status, transfer, bulk } = useSyncState();
  const account = getAccount();

  return (
    <section aria-labelledby="sync-heading" className="flex flex-col gap-4">
      <h2 id="sync-heading" className="m-0 text-xl font-bold">
        {t("sync.title")}
      </h2>
      {!signedIn ? (
        <ConnectForm />
      ) : (
        <>
          <SyncIndicator />
          {account && (
            <div className="flex flex-col text-sm text-muted">
              <span>{t("sync.connectedAs", { email: account.email })}</span>
              <span className="break-all">{t("sync.server", { url: account.serverUrl })}</span>
            </div>
          )}
          {transfer && (
            <div className="flex flex-col gap-1">
              <span className="text-sm" role="status">
                {t(transfer.kind === "upload" ? "sync.uploading" : "sync.downloading", {
                  percent: Math.round((transfer.sent / Math.max(1, transfer.total)) * 100),
                })}{" "}
                — {transfer.title}
              </span>
              <progress className="w-full" max={transfer.total} value={transfer.sent} aria-label={transfer.title} />
            </div>
          )}
          {bulk && (
            <p role="status" className="m-0 text-sm">
              {bulk.done === bulk.total ? t("sync.downloadAllDone") : t("sync.downloadingAll", bulk)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => void syncNow()} disabled={status === "syncing"}>
              <ArrowsClockwise size={20} aria-hidden="true" />
              {t("sync.syncNow")}
            </Button>
            <Button variant="ghost" onClick={() => void downloadAllBooks()} disabled={bulk !== null && bulk.done < bulk.total}>
              <DownloadSimple size={20} aria-hidden="true" />
              {t("sync.downloadAll")}
            </Button>
            <Button variant="ghost" onClick={() => void disconnect()}>
              <SignOut size={20} aria-hidden="true" />
              {t("sync.logout")}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
