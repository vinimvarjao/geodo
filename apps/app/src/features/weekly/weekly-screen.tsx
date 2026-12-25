import { computeState, crystalShine } from "@geodo/core";
import { resolveLocale, useTranslation } from "@geodo/i18n";
import { Button, Card } from "@geodo/ui";
import { useState } from "react";
import { Link } from "react-router";
import { Bolota } from "../../components/bolota";
import { cardState, listCards, rateCard, type Rating } from "../../data/cards";
import { loadGeodoEvents } from "../../data/events";
import { useLive } from "../../data/live";
import { listReflections, type Reflection } from "../../data/reflections";
import { hardestCards, hasWeeklyReview, weekCrystals, weekMetrics } from "./week";
import { finishWeeklyReview } from "./weekly-data";

const STEPS = 5;
const MAX_PICKS = 3;
const linkClass = "inline-flex min-h-touch items-center font-semibold text-action underline";
const field = "min-h-touch rounded-2xl border border-line bg-surface px-3";

function timezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

async function load() {
  const now = Date.now();
  const tz = timezone();
  const events = await loadGeodoEvents();
  const all = [...(await listReflections("crystallized")), ...(await listReflections("pending"))];
  const cards = await listCards();
  return {
    done: hasWeeklyReview(events, now, tz),
    crystals: weekCrystals(all, now, tz),
    hard: hardestCards(cards, MAX_PICKS, now),
    metrics: weekMetrics(events, now, tz),
    shine: crystalShine(cards.map((c) => cardState(c, now)), now),
  };
}

function Hard({ id, front, back }: { id: string; front: string; back: string }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const [rated, setRated] = useState(false);
  const rate = async (r: Rating) => {
    await rateCard(id, r);
    setRated(true);
  };
  const options: [Rating, string][] = [
    [1, t("weekly.s3.again")],
    [2, t("weekly.s3.hard")],
    [3, t("weekly.s3.good")],
    [4, t("weekly.s3.easy")],
  ];
  return (
    <Card className="flex flex-col gap-3">
      <p className="m-0 font-semibold">{front}</p>
      {!shown && (
        <Button variant="soft" className="self-start" onClick={() => setShown(true)}>
          {t("weekly.s3.show")}
        </Button>
      )}
      {shown && <p className="m-0 text-muted">{back}</p>}
      {shown && !rated && (
        <div role="group" aria-label={t("weekly.s3.rate")} className="flex flex-wrap gap-2">
          {options.map(([r, label]) => (
            <Button key={r} variant="soft" onClick={() => void rate(r)}>
              {label}
            </Button>
          ))}
        </div>
      )}
      {rated && (
        <p role="status" className="m-0 text-accent-text">
          {t("weekly.s3.reviewed")}
        </p>
      )}
    </Card>
  );
}

export function WeeklyScreen() {
  const { t, i18n } = useTranslation();
  const lang = resolveLocale(i18n.resolvedLanguage);
  const data = useLive(load);
  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<Reflection[]>([]);
  const [sentences, setSentences] = useState<Record<string, string>>({});
  const [goalDays, setGoalDays] = useState(4);
  const [time, setTime] = useState("20:00");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [gained, setGained] = useState<number | null>(null);

  if (gained !== null) {
    return (
      <section className="flex flex-col gap-5">
        <Card className="flex flex-col items-center gap-3 overflow-hidden pt-12 text-center" role="status">
          <div className="motion-safe:animate-bounce">
            <Bolota state="shining" />
          </div>
          <h1 className="m-0 text-2xl font-bold">{t("weekly.celebrate.title")}</h1>
          <p className="m-0 text-3xl font-bold text-accent-text">{t("weekly.celebrate.xp", { xp: gained })}</p>
          <p className="m-0 text-muted">{t("weekly.celebrate.body")}</p>
          <Link to="/profile" className={linkClass}>
            {t("weekly.celebrate.back")}
          </Link>
        </Card>
      </section>
    );
  }

  if (data?.done) {
    return (
      <section className="flex flex-col gap-5">
        <h1 className="text-3xl font-bold">{t("weekly.title")}</h1>
        <Card className="flex flex-col items-center gap-3 text-center">
          <Bolota state="sleeping" />
          <p className="m-0 text-muted">{t("weekly.alreadyDone")}</p>
          <Link to="/profile" className={linkClass}>
            {t("weekly.back")}
          </Link>
        </Card>
      </section>
    );
  }

  const toggle = (r: Reflection) =>
    setPicked((p) => (p.some((x) => x.id === r.id) ? p.filter((x) => x.id !== r.id) : p.length < MAX_PICKS ? [...p, r] : p));

  async function finish() {
    setSaving(true);
    setError(false);
    try {
      const at = Date.now();
      const tz = timezone();
      const xp = (e: Awaited<ReturnType<typeof loadGeodoEvents>>, when: number) => computeState(e, when, { timezone: tz }).totalXp;
      const before = xp(await loadGeodoEvents(), at);
      const result = await finishWeeklyReview(
        { goalDays, time, sentences: picked.map((r) => sentences[r.id] ?? ""), lang, titlePrefix: t("weekly.sourceTitle") },
        tz,
        at,
      );
      if (!result.ok) return setError(true);
      setGained(Math.max(0, xp(await loadGeodoEvents(), at + 1) - before));
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  const stepTitles = [t("weekly.s1.title"), t("weekly.s2.title"), t("weekly.s3.title"), t("weekly.s4.title"), t("weekly.s5.title")];
  const crystals = data?.crystals ?? [];
  const metrics = data?.metrics;
  return (
    <section className="flex flex-col gap-5">
      <Link to="/profile" className={`${linkClass} self-start`}>
        {t("weekly.back")}
      </Link>
      <h1 className="text-3xl font-bold">{t("weekly.title")}</h1>
      <div className="flex flex-col gap-1">
        <p className="m-0 text-sm text-muted">{t("weekly.progress", { current: step, total: STEPS })}</p>
        <progress max={STEPS} value={step} aria-label={t("weekly.progress", { current: step, total: STEPS })} className="w-full" />
      </div>

      <Card className="flex flex-col gap-4" aria-labelledby="wk-step">
        <h2 id="wk-step" className="m-0 text-xl font-bold">
          {stepTitles[step - 1]}
        </h2>

        {step === 1 &&
          (crystals.length === 0 ? (
            <p className="m-0 text-muted">{t("weekly.s1.empty")}</p>
          ) : (
            <>
              <p className="m-0 text-muted">{t("weekly.s1.count", { count: crystals.length })}</p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-5">
                {crystals.map((r) => (
                  <li key={r.id}>{r.sourceTitle}</li>
                ))}
              </ul>
            </>
          ))}

        {step === 2 && (
          <>
            <p className="m-0 text-muted">{crystals.length === 0 ? t("weekly.s1.empty") : t("weekly.s2.hint")}</p>
            {crystals.map((r) => {
              const on = picked.some((x) => x.id === r.id);
              const id = `wk-s-${r.id}`;
              return (
                <div key={r.id} className="flex flex-col gap-2">
                  <label className="flex min-h-touch cursor-pointer items-center gap-3 rounded-2xl border border-line p-3 has-[:checked]:border-action has-[:checked]:bg-action-soft">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!on && picked.length >= MAX_PICKS}
                      onChange={() => toggle(r)}
                      className="size-5"
                      aria-label={t("weekly.s2.pick", { title: r.sourceTitle })}
                    />
                    <span className="font-semibold">{r.sourceTitle}</span>
                  </label>
                  {on && (
                    <>
                      <label htmlFor={id} className="text-sm font-semibold">
                        {t("weekly.s2.sentence", { title: r.sourceTitle })}
                      </label>
                      <textarea
                        id={id}
                        rows={2}
                        value={sentences[r.id] ?? ""}
                        onChange={(e) => setSentences((s) => ({ ...s, [r.id]: e.target.value }))}
                        className="w-full rounded-2xl border border-line bg-surface p-3"
                      />
                    </>
                  )}
                </div>
              );
            })}
            {picked.length >= MAX_PICKS && <p className="m-0 text-sm text-muted">{t("weekly.s2.limit")}</p>}
          </>
        )}

        {step === 3 &&
          (data && data.hard.length === 0 ? (
            <p className="m-0 text-muted">{t("weekly.s3.empty")}</p>
          ) : (
            data?.hard.map((c) => <Hard key={c.id} id={c.id} front={c.front} back={c.back} />)
          ))}

        {step === 4 && (
          <>
            <label htmlFor="wk-days" className="font-semibold">
              {t("weekly.s4.days")}
            </label>
            <div className="flex items-center gap-3">
              <input id="wk-days" type="range" min={0} max={7} value={goalDays} onChange={(e) => setGoalDays(Number(e.target.value))} className="min-h-touch flex-1" />
              <output htmlFor="wk-days" className="font-bold">
                {t("weekly.s4.daysValue", { count: goalDays })}
              </output>
            </div>
            <label htmlFor="wk-time" className="font-semibold">
              {t("weekly.s4.time")}
            </label>
            <input id="wk-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${field} self-start`} />
          </>
        )}

        {step === 5 && (
          <>
            <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [t("weekly.s5.days"), metrics?.daysActive ?? 0],
                [t("weekly.s5.words"), metrics?.wordsWritten ?? 0],
                [t("weekly.s5.cards"), metrics?.cardsReviewed ?? 0],
                [t("weekly.s5.shine"), `${Math.round((data?.shine ?? 0) * 100)}%`],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex flex-col rounded-2xl bg-sunken p-3">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="m-0 text-2xl font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="m-0 text-sm text-muted">{t("weekly.s5.gentle")}</p>
            <p role="alert" className="m-0 text-danger">
              {error ? t("weekly.s5.error") : ""}
            </p>
          </>
        )}
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" disabled={step === 1} onClick={() => setStep((s) => s - 1)}>
          {t("weekly.previous")}
        </Button>
        {step < STEPS ? (
          <Button onClick={() => setStep((s) => s + 1)}>{t("weekly.next")}</Button>
        ) : (
          <Button disabled={saving} onClick={() => void finish()}>
            {saving ? t("weekly.s5.saving") : t("weekly.s5.finish")}
          </Button>
        )}
      </div>
    </section>
  );
}
