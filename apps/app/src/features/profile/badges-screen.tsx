import { useTranslation } from "@geodo/i18n";
import { SubpageHeader } from "../../components/settings";
import { BadgesGrid } from "../quests/badges-grid";

export function BadgesScreen() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-5">
      <SubpageHeader title={t("profile.badges")} />
      <BadgesGrid />
    </section>
  );
}
