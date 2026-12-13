import { computeState, localDay } from "@geodo/core";
import { resolveLocale, useTranslation } from "@geodo/i18n";
import { Button, Card } from "@geodo/ui";
import { MicrophoneIcon, StopIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { Bolota } from "../../components/bolota";
import { db } from "../../data/db";
import { appendEvent, loadGeodoEvents } from "../../data/events";
import { useLive } from "../../data/live";
import { countWords, createReflection, type ReflectionPrompt } from "../../data/reflections";
import { ReflectionLists } from "./pending-list";
import { useSpeech } from "./use-speech";

const FULL_WORDS = 40;
const OTHER = "__other__";
const PROMPTS: readonly ReflectionPrompt[] = ["recall", "feynman", "free"];

async function loadSources() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const today = localDay(Date.now(), tz);
  const events = await loadGeodoEvents();
  const todayIds = new Set<string>();
  for (const e of events) if (e.type === "reading_session" && localDay(e.at, tz) === today) todayIds.add(e.sourceId);
  const books = (await db.books.toArray()).filter((b) => b.deletedAt === undefined);
  return {
    today: books.filter((b) => todayIds.has(b.id)),
    others: books.filter((b) => !todayIds.has(b.id)).sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0)),
  };
}

function xpTotal(now: number): Promise<number> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return loadGeodoEvents().then((events) => computeState(events, now, { timezone: tz }).totalXp);
}

export function CrystallizeScreen() {
  const { t, i18n } = useTranslation();
  const lang = resolveLocale(i18n.resolvedLanguage);
  const sources = useLive(loadSources);
  const [chosen, setChosen] = useState<string>("");
  const [otherTitle, setOtherTitle] = useState("");
  const [prompt, setPrompt] = useState<ReflectionPrompt>("recall");
  const [text, setText] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [gainedXp, setGainedXp] = useState<number | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  const speech = useSpeech(lang, (spoken) => {
    setUsedVoice(true);
    setText((prev) => (prev && !/\s$/.test(prev) ? `${prev} ${spoken}` : `${prev}${spoken}`));
  });

  const bookId = chosen || sources?.today[0]?.id || "";
  const effective = bookId || (sources && sources.today.length === 0 && sources.others.length === 0 ? OTHER : bookId);
  const isOther = effective === OTHER;
  const words = countWords(text);

  async function save() {
    const book = isOther ? undefined : [...(sources?.today ?? []), ...(sources?.others ?? [])].find((b) => b.id === effective);
    const sourceTitle = isOther ? otherTitle.trim() : (book?.title ?? "");
    if (!sourceTitle) return setError(t("crystallize.needSource"));
    if (words === 0) return setError(t("crystallize.needText"));
    setError(null);
    setSaving(true);
    try {
      const at = Date.now();
      const before = await xpTotal(at);
      const audioSeconds = speech.seconds;
      const reflection = await createReflection({
        sourceType: book ? "book" : "other",
        sourceId: book?.id ?? null,
        sourceTitle,
        prompt,
        text: text.trim(),
        inputMode: usedVoice ? "voice" : "text",
        audioSeconds: audioSeconds > 0 ? audioSeconds : null,
        lang,
      });
      await appendEvent({
        type: "crystallization",
        at,
        wordCount: words,
        ...(audioSeconds > 0 ? { audioSeconds } : {}),
        ...(prompt === "feynman" ? { feynman: true } : {}),
        sourceId: book?.id ?? reflection.id,
      });
      const after = await xpTotal(at + 1);
      setGainedXp(Math.max(0, after - before));
      setText("");
      setUsedVoice(false);
      speech.reset();
    } catch {
      setError(t("crystallize.saveError"));
    } finally {
      setSaving(false);
    }
  }

  const micLabel = speech.listening ? t("crystallize.mic.stop") : t("crystallize.mic.start");
  const statusText =
    speech.status === "listening"
      ? t("crystallize.mic.listening")
      : speech.status === "stopped"
        ? t("crystallize.mic.stopped")
        : speech.status === "denied"
          ? t("crystallize.mic.denied")
          : speech.status === "error"
            ? t("crystallize.mic.error")
            : "";

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{t("crystallize.title")}</h1>

      {gainedXp !== null ? (
        <Card className="relative flex flex-col items-center gap-3 overflow-hidden pt-12 text-center" role="status">
          <div className="motion-safe:animate-bounce">
            <Bolota state="shining" />
          </div>
          <span aria-hidden="true" className="absolute left-8 top-12 size-3 rounded-full bg-accent motion-safe:animate-ping" />
          <span aria-hidden="true" className="absolute right-10 top-16 size-2 rounded-full bg-accent motion-safe:animate-ping" />
          <span aria-hidden="true" className="absolute bottom-16 right-8 size-3 rounded-full bg-accent motion-safe:animate-ping" />
          <h2 className="m-0 text-2xl font-bold">{t("crystallize.celebrate.title")}</h2>
          <p className="m-0 text-3xl font-bold text-accent-text">{t("crystallize.celebrate.xp", { xp: gainedXp })}</p>
          <p className="m-0 text-muted">{t("crystallize.celebrate.body")}</p>
          <Button variant="soft" onClick={() => setGainedXp(null)}>
            {t("crystallize.celebrate.another")}
          </Button>
        </Card>
      ) : (
        <Card className="flex flex-col gap-4">
          <p className="m-0 text-muted">{t("crystallize.subtitle")}</p>

          <div className="flex flex-col gap-2">
            <label htmlFor="cr-source" className="font-semibold">
              {t("crystallize.source.label")}
            </label>
            <select
              id="cr-source"
              value={effective}
              onChange={(e) => setChosen(e.target.value)}
              className="min-h-touch rounded-2xl border border-line bg-surface px-3"
            >
              {sources && sources.today.length > 0 && (
                <optgroup label={t("crystallize.source.todayHint")}>
                  {sources.today.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {sources && sources.others.length > 0 && (
                <optgroup label={t("crystallize.source.allBooks")}>
                  {sources.others.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </optgroup>
              )}
              <option value={OTHER}>{t("crystallize.source.other")}</option>
            </select>
            {sources?.today.length === 0 && <p className="m-0 text-sm text-muted">{t("crystallize.source.noBooks")}</p>}
            {isOther && (
              <>
                <label htmlFor="cr-other" className="font-semibold">
                  {t("crystallize.source.otherLabel")}
                </label>
                <input
                  id="cr-other"
                  value={otherTitle}
                  onChange={(e) => setOtherTitle(e.target.value)}
                  placeholder={t("crystallize.source.otherPlaceholder")}
                  maxLength={200}
                  className="min-h-touch rounded-2xl border border-line bg-surface px-3"
                />
              </>
            )}
          </div>

          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1 font-semibold">{t("crystallize.prompt.label")}</legend>
            {PROMPTS.map((p) => (
              <label key={p} className="flex min-h-touch cursor-pointer items-start gap-3 rounded-2xl border border-line p-3 has-[:checked]:border-action has-[:checked]:bg-action-soft">
                <input type="radio" name="cr-prompt" value={p} checked={prompt === p} onChange={() => setPrompt(p)} className="mt-1 size-5" />
                <span className="flex flex-col">
                  <span className="font-semibold">{t(`crystallize.prompt.${p}`)}</span>
                  <span className="text-sm text-muted">{t(`crystallize.prompt.${p}Hint`)}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className="flex flex-col gap-2">
            <label htmlFor="cr-text" className="font-semibold">
              {t("crystallize.editor.label")}
            </label>
            <textarea
              id="cr-text"
              ref={editorRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("crystallize.editor.placeholder")}
              rows={10}
              className="min-h-56 w-full rounded-2xl border border-line bg-surface p-4 text-lg leading-relaxed"
            />
            {speech.interim && (
              <p className="m-0 rounded-2xl bg-sunken p-3 italic text-muted" aria-hidden="true">
                {speech.interim}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 font-semibold">{t("crystallize.editor.words", { count: words })}</p>
              <p className={`m-0 text-sm ${words >= FULL_WORDS ? "font-semibold text-accent-text" : "text-muted"}`}>
                {words >= FULL_WORDS
                  ? t("crystallize.editor.goalReached")
                  : words > 0
                    ? t("crystallize.editor.goal", { goal: FULL_WORDS })
                    : t("crystallize.editor.goalMin")}
              </p>
            </div>
            <progress max={FULL_WORDS} value={Math.min(words, FULL_WORDS)} aria-label={t("crystallize.editor.goal", { goal: FULL_WORDS })} className="h-2 w-full" />
            {speech.supported ? (
              <div className="flex flex-col gap-2">
                <Button
                  variant={speech.listening ? "danger" : "soft"}
                  size="lg"
                  aria-pressed={speech.listening}
                  aria-label={micLabel}
                  title={t("crystallize.mic.hold")}
                  onClick={speech.toggle}
                  className="self-start"
                >
                  {speech.listening ? <StopIcon size={24} weight="fill" aria-hidden="true" /> : <MicrophoneIcon size={24} weight="fill" aria-hidden="true" />}
                  {micLabel}
                </Button>
                <p role="status" aria-live="polite" className="m-0 min-h-6 text-sm text-muted">
                  {statusText}
                </p>
              </div>
            ) : (
              <p className="m-0 text-sm text-muted">{t("crystallize.mic.unsupported")}</p>
            )}
          </div>

          <p role="alert" className="m-0 text-danger">
            {error}
          </p>
          <Button size="lg" disabled={saving} onClick={() => void save()}>
            {saving ? t("crystallize.saving") : t("crystallize.save")}
          </Button>
        </Card>
      )}

      <ReflectionLists />
    </section>
  );
}
