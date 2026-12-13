import { useTranslation } from "@geodo/i18n";
import { Link } from "react-router";
import { BubbleGauge } from "./bubble-gauge";
import { useBubble } from "./use-bubble";

/** Profile card: reading-diet gauge with the alert and a link to the details. */
export function BubbleCard() {
  const { t } = useTranslation();
  const { report, signedIn, loading } = useBubble();
  if (!signedIn) return null;
  return (
    <section aria-labelledby="bubble-card-title" className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-sm">
      <h2 id="bubble-card-title" className="m-0 text-lg font-bold">
        {t("news.bubble.card")}
      </h2>
      {report && report.itemsConsumed > 0 ? (
        <>
          <BubbleGauge index={report.bubbleIndex} />
          <p className="m-0 text-sm text-muted">{report.alert ? t("news.bubble.alert") : t("news.bubble.ok")}</p>
        </>
      ) : (
        <p className="m-0 text-sm text-muted" role="status">
          {loading ? t("news.loading") : t("news.bubble.noData")}
        </p>
      )}
      <Link to="/news/bubble" className="inline-flex min-h-touch items-center self-start font-semibold text-action">
        {t("news.bubble.details")}
      </Link>
    </section>
  );
}
