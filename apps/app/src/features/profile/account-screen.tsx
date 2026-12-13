import { useTranslation } from "@geodo/i18n";
import { Card } from "@geodo/ui";
import { SubpageHeader } from "../../components/settings";
import { SyncSection } from "../sync/sync-section";

export function AccountScreen() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-5">
      <SubpageHeader title={t("profile.account")} />
      <Card>
        <SyncSection />
      </Card>
    </section>
  );
}
