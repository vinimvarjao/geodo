import type { NewsPreferences } from "@geodo/client";
import { useTranslation } from "@geodo/i18n";
import { Button } from "@geodo/ui";
import { useState } from "react";
import { useNavigate } from "react-router";
import { SubpageHeader } from "../../components/settings";
import { BubbleGauge } from "./bubble-gauge";
import { useNewsApi } from "./client";
import { SignedOutNews } from "./gate";
import { entropyLevel, leanPosition } from "./format";
import { LeanIcon, useLeanLabel } from "./lean";
import { useBubble } from "./use-bubble";

const pct = (share: number) => `${Math.round(share * 100)}%`;

function Bar({ label, share, extra }: { label: string; share: number; extra?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold">{label}</span>
          {extra}
        </span>
        <span className="shrink-0 text-muted">{t("news.bubble.share", { percent: Math.round(share * 100) })}</span>
      </div>
      <div role="presentation" className="h-2.5 overflow-hidden rounded-full bg-sunken">
        <div className="h-full rounded-full bg-action" style={{ width: pct(Math.min(1, share)) }} />
      </div>
    </li>
  );
}

function Panel({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-sm">
      <h2 id={id} className="m-0 text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function LeanScale({ consumed, available, std }: { consumed: number | null; available: number | null; std: number | null }) {
  const { t } = useTranslation();
  const leanLabel = useLeanLabel();
  if (consumed === null && available === null) return <p className="m-0 text-sm text-muted">{t("news.bubble.leanUnknown")}</p>;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative h-14" role="img" aria-label={`${t("news.bubble.leanConsumed")}: ${leanLabel(consumed)}. ${t("news.bubble.leanAvailable")}: ${leanLabel(available)}.`}>
        <div className="absolute inset-x-0 top-6 h-1.5 rounded-full bg-sunken" />
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <span key={p} aria-hidden="true" className="absolute top-5 h-3.5 w-px bg-line" style={{ left: pct(p) }} />
        ))}
        {consumed !== null && std !== null && (
          <span
            aria-hidden="true"
            className="absolute top-5.5 h-2.5 rounded-full bg-action/25"
            style={{ left: pct(leanPosition(consumed - std)), width: pct(leanPosition(consumed + std) - leanPosition(consumed - std)) }}
          />
        )}
        {available !== null && (
          <span aria-hidden="true" className="absolute top-[1.15rem] size-4.5 -translate-x-1/2 rounded-full border-2 border-muted bg-surface" style={{ left: pct(leanPosition(available)) }} />
        )}
        {consumed !== null && (
          <span aria-hidden="true" className="absolute top-[1.15rem] size-4.5 -translate-x-1/2 rounded-full border-2 border-surface bg-action shadow" style={{ left: pct(leanPosition(consumed)) }} />
        )}
        <div className="absolute inset-x-0 bottom-0 flex justify-between text-xs text-muted" aria-hidden="true">
          <span>{t("news.lean.steps.0")}</span>
          <span>{t("news.lean.steps.2")}</span>
          <span>{t("news.lean.steps.4")}</span>
        </div>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-full bg-action" />
          <span className="font-semibold">{t("news.bubble.leanConsumed")}</span>
          <span className="text-muted">{leanLabel(consumed)}</span>
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-full border-2 border-muted" />
          <span className="font-semibold">{t("news.bubble.leanAvailable")}</span>
          <span className="text-muted">{leanLabel(available)}</span>
        </li>
      </ul>
      <p className="m-0 text-sm text-muted">{t("news.bubble.leanHelp")}</p>
    </div>
  );
}

export function BubbleScreen() {
  const { t } = useTranslation();
  const api = useNewsApi();
  const navigate = useNavigate();
  const { report, loading } = useBubble();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function escape() {
    if (!api) return;
    setBusy(true);
    setError(false);
    const current = await api.preferences.get();
    const prefs: NewsPreferences = { topics: current.ok ? current.value.topics : [], variety: 1 };
    const res = await api.preferences.put(prefs);
    setBusy(false);
    if (!res.ok) return setError(true);
    localStorage.setItem("geodo.libraryTab", "news");
    void navigate("/library");
  }

  const header = <SubpageHeader title={t("news.bubble.title")} />;
  if (!api) {
    return (
      <section className="flex flex-col gap-5">
        {header}
        <SignedOutNews />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      {header}
      <div aria-live="polite" role="status" className="sr-only">
        {loading ? t("news.loading") : ""}
      </div>
      {!report || report.itemsConsumed === 0 ? (
        <p className="m-0 text-muted">{loading ? t("news.loading") : t("news.bubble.noData")}</p>
      ) : (
        <>
          <p className="m-0 px-1 text-muted">{t("news.bubble.intro", { days: report.windowDays, count: report.itemsConsumed })}</p>
          <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-sm">
            <BubbleGauge index={report.bubbleIndex} />
            <p className="m-0 text-sm">{report.alert ? t("news.bubble.alert") : t("news.bubble.ok")}</p>
          </div>

          <Panel title={t("news.bubble.topics")} id="bubble-topics">
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {report.topics.slice(0, 8).map((x) => (
                <Bar key={x.topic} label={t(`news.topics.${x.topic}`)} share={x.share} />
              ))}
            </ul>
          </Panel>

          <Panel title={t("news.bubble.sources")} id="bubble-sources">
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {report.sources.slice(0, 8).map((s) => (
                <Bar key={s.sourceId} label={s.name} share={s.share} extra={<LeanIcon bias={s.bias} />} />
              ))}
            </ul>
          </Panel>

          <Panel title={t("news.bubble.lean")} id="bubble-lean">
            <LeanScale consumed={report.biasMean} available={report.availableBiasMean} std={report.biasStd} />
          </Panel>

          <Panel title={t("news.bubble.entropy")} id="bubble-entropy">
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              <li>{t("news.bubble.topicEntropy", { level: t(`news.bubble.level${cap(entropyLevel(report.topicEntropy, 12))}`) })}</li>
              <li>{t("news.bubble.sourceEntropy", { level: t(`news.bubble.level${cap(entropyLevel(report.sourceEntropy, Math.max(2, report.sources.length)))}`) })}</li>
            </ul>
            <p className="m-0 text-sm text-muted">{t("news.bubble.entropyHelp")}</p>
          </Panel>
        </>
      )}

      <div className="flex flex-col gap-2">
        <Button size="lg" disabled={busy} onClick={() => void escape()}>
          {t("news.bubble.cta")}
        </Button>
        <p className="m-0 text-center text-sm text-muted">{t("news.bubble.ctaHelp")}</p>
        {error && (
          <p role="alert" className="m-0 text-center text-sm text-danger">
            {t("news.bubble.ctaFailed")}
          </p>
        )}
      </div>
    </section>
  );
}

function cap(level: "high" | "mid" | "low"): "High" | "Mid" | "Low" {
  return level === "high" ? "High" : level === "mid" ? "Mid" : "Low";
}
