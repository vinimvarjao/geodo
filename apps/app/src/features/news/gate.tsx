import { useTranslation } from "@geodo/i18n";
import { buttonVariants } from "@geodo/ui";
import { Link } from "react-router";
import { Bolota } from "../../components/bolota";

/** Friendly empty state shown when there is no signed-in server account. */
export function SignedOutNews() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-4 rounded-card border-2 border-dashed border-line p-8 text-center">
      <Bolota state="curled" />
      <h2 className="m-0 text-xl font-bold">{t("news.signedOut.title")}</h2>
      <p className="m-0 max-w-sm text-muted">{t("news.signedOut.body")}</p>
      <Link to="/profile/account" className={buttonVariants({ size: "lg" })}>
        {t("news.signedOut.cta")}
      </Link>
    </div>
  );
}
