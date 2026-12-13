import { useTranslation } from "@geodo/i18n";
import { Button } from "@geodo/ui";
import { useRegisterSW } from "virtual:pwa-register/react";

const UPDATE_CHECK_MS = 60 * 60 * 1000;

export function UpdateToast() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      setInterval(() => {
        if (registration.installing || !navigator.onLine) return;
        void registration.update().catch(() => undefined);
      }, UPDATE_CHECK_MS);
    },
  });

  if (!needRefresh) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(7rem+var(--inset-bottom))] z-20 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-3 ps-4 shadow-lg md:bottom-[calc(1.5rem+var(--inset-bottom))] md:start-auto md:end-6 md:mx-0"
    >
      <span className="flex-1 text-sm font-semibold">{t("pwa.updateAvailable")}</span>
      <Button onClick={() => void updateServiceWorker(true)}>{t("pwa.update")}</Button>
      <Button variant="ghost" onClick={() => setNeedRefresh(false)}>
        {t("pwa.dismiss")}
      </Button>
    </div>
  );
}
