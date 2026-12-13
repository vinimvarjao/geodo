import type { Crystal } from "@geodo/core";
import { useTranslation } from "@geodo/i18n";

function List({ title, items, tone }: { title: string; items: readonly string[]; tone?: "warn" }) {
  if (items.length === 0) return null;
  return (
    <section className={tone === "warn" ? "rounded-2xl border border-accent bg-accent/15 p-4" : ""}>
      <h4 className="m-0 mb-1 text-base font-bold">{title}</h4>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

export function CrystalView({ crystal }: { crystal: Crystal }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <section>
        <h4 className="m-0 mb-1 text-base font-bold">{t("crystallize.view.summary")}</h4>
        <p className="m-0 whitespace-pre-wrap">{crystal.summary}</p>
      </section>
      <section>
        <h4 className="m-0 mb-1 text-base font-bold">{t("crystallize.view.feedback")}</h4>
        <p className="m-0 whitespace-pre-wrap">{crystal.feedback}</p>
      </section>
      <List title={t("crystallize.view.misconceptions")} items={crystal.misconceptions} tone="warn" />
      <List title={t("crystallize.view.gaps")} items={crystal.gaps} />
      <List title={t("crystallize.view.connections")} items={crystal.connections} />
      <List title={t("crystallize.view.questions")} items={crystal.questions} />
      <p className="m-0 font-semibold">{t("crystallize.view.flashcards", { count: crystal.flashcards.length })}</p>
      {crystal.model && <p className="m-0 text-sm text-muted">{t("crystallize.view.model", { model: crystal.model })}</p>}
    </div>
  );
}
