import { localDay } from "@geodo/core";
import { resolveLocale, useTranslation } from "@geodo/i18n";
import { Button, Card, cn } from "@geodo/ui";
import { MicrophoneIcon, StopIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Bolota } from "../../components/bolota";
import { db } from "../../data/db";
import { appendEvent, loadGeodoEvents } from "../../data/events";
import { loadGeodoState } from "../../data/geodo-state";
import { useLive } from "../../data/live";
import { countWords, createReflection, type ReflectionPrompt } from "../../data/reflections";
import { recentCached } from "../news/cache";
import { sendSignal } from "../news/hub";
import { ReflectionLists } from "./pending-list";
import { useSpeech } from "./use-speech";

const FULL_WORDS = 40;
const OTHER = "__other__";
const NEWS_PREFIX = "news:";
const MIN_RECENT = 15;

interface NewsSource {
  id: string;
  kind: "article" | "video";
  title: string;
}

async function loadRecentNews(): Promise<NewsSource[]> {
  return (await recentCached(MIN_RECENT)).map((r) => ({ id: r.id, kind: r.item.kind, title: r.item.title }));
}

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
  return loadGeodoState(now).then((s) => s.state.totalXp);
}

/** Bolota keeps company while a crystal takes shape: it listens, writes along and lights up as words arrive. */
function Companion({ words, listening }: { words: number; listening: boolean }) {
  const [typing, setTyping] = useState<"busy" | "pausing" | null>(null);
  const seen = useRef(words);
  useEffect(() => {
    if (seen.current === words) return;
    seen.current = words;
    setTyping("busy");
    const pause = setTimeout(() => setTyping("pausing"), 500);
    const end = setTimeout(() => setTyping(null), 3000);
    return () => {
      clearTimeout(pause);
      clearTimeout(end);
    };
  }, [words]);
  return (
    <Bolota
      state={listening ? "listen" : typing ? "write" : "open"}
      loop={!listening && typing === "busy" ? "scribble" : undefined}
      shine={0.2 + 0.8 * Math.min(1, words / FULL_WORDS)}
      scene={words >= FULL_WORDS ? "cheer" : undefined}
      size={88}
      className="-mb-2 mr-2 shrink-0"
      playful
      decorative
    />
  );
}

export function CrystallizeScreen() {
  const { t, i18n } = useTranslation();
  const lang = resolveLocale(i18n.resolvedLanguage);
  const sources = useLive(loadSources);
  const recentNews = useLive(loadRecentNews);
  const [params] = useSearchParams();
  const presetId = params.get("sourceId");
  const preset: NewsSource | null =
    presetId && (params.get("sourceType") === "article" || params.get("sourceType") === "video")
      ? { id: presetId, kind: params.get("sourceType") as "article" | "video", title: params.get("sourceTitle") ?? "" }
      : null;
  const newsSources = [...(preset ? [preset] : []), ...(recentNews ?? []).filter((n) => n.id !== preset?.id)];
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

  const bookId = chosen || (preset ? `${NEWS_PREFIX}${preset.id}` : "") || sources?.today[0]?.id || "";
  const effective = bookId || (sources && sources.today.length === 0 && sources.others.length === 0 ? OTHER : bookId);
  const isOther = effective === OTHER;
  const words = countWords(text);

  async function save() {
    const newsItem = effective.startsWith(NEWS_PREFIX) ? newsSources.find((n) => `${NEWS_PREFIX}${n.id}` === effective) : undefined;
    const book = isOther || newsItem ? undefined : [...(sources?.today ?? []), ...(sources?.others ?? [])].find((b) => b.id === effective);
    const sourceTitle = isOther ? otherTitle.trim() : (newsItem?.title ?? book?.title ?? "");
    if (!sourceTitle) return setError(t("crystallize.needSource"));
    if (words === 0) return setError(t("crystallize.needText"));
    setError(null);
    setSaving(true);
    try {
      const at = Date.now();
      const before = await xpTotal(at);
      const audioSeconds = speech.seconds;
      const reflection = await createReflection({
        sourceType: newsItem ? newsItem.kind : book ? "book" : "other",
        sourceId: newsItem?.id ?? book?.id ?? null,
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
        sourceId: newsItem?.id ?? book?.id ?? reflection.id,
      });
      if (newsItem) sendSignal("crystallized", newsItem.id);
      const after = await xpTotal(at + 1);
      setGainedXp(Math.max(0, after - before));
      window.scrollTo(0, 0);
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
          <Bolota state="shining" scene="cheer" playful />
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
              {newsSources.length > 0 && (
                <optgroup label={t("crystallize.source.news")}>
                  {newsSources.map((n) => (
                    <option key={n.id} value={`${NEWS_PREFIX}${n.id}`}>
                      {n.title}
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
            <div className="flex gap-1 rounded-2xl border border-line bg-sunken p-1">
              {PROMPTS.map((p) => (
                <label
                  key={p}
                  className="grid min-h-11 flex-1 cursor-pointer place-items-center rounded-xl px-2 text-sm font-semibold transition-colors has-[:checked]:bg-surface has-[:checked]:text-action has-[:checked]:shadow-sm has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus"
                >
                  <input type="radio" name="cr-prompt" value={p} checked={prompt === p} onChange={() => setPrompt(p)} aria-describedby="cr-prompt-hint" className="sr-only" />
                  {t(`crystallize.prompt.${p}`)}
                </label>
              ))}
            </div>
            <p id="cr-prompt-hint" className="m-0 text-sm text-muted">
              {t(`crystallize.prompt.${prompt}Hint`)}
            </p>
          </fieldset>

          <div className="flex flex-col gap-2">
            <div className="flex items-end justify-between gap-3">
              <label htmlFor="cr-text" className="font-semibold">
                {t("crystallize.editor.label")}
              </label>
              <Companion words={words} listening={speech.listening} />
            </div>
            <textarea
              id="cr-text"
              ref={editorRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("crystallize.editor.placeholder")}
              rows={6}
              className="min-h-44 w-full rounded-2xl border border-line bg-surface p-4 text-lg leading-relaxed"
            />
            {speech.interim && (
              <p className="m-0 rounded-2xl bg-sunken p-3 italic text-muted" aria-hidden="true">
                {speech.interim}
              </p>
            )}
            <progress max={FULL_WORDS} value={Math.min(words, FULL_WORDS)} aria-label={t("crystallize.editor.goal", { goal: FULL_WORDS })} className="w-full" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 text-sm">
                <p className="m-0 font-semibold">{t("crystallize.editor.count", { count: words, goal: FULL_WORDS })}</p>
                <p className={cn("m-0", words >= FULL_WORDS ? "font-semibold text-accent-text" : "text-muted")}>
                  {words >= FULL_WORDS ? t("crystallize.editor.goalReached") : words === 0 ? t("crystallize.editor.goalMin") : null}
                </p>
              </div>
              {speech.supported && (
                <Button
                  variant={speech.listening ? "danger" : "soft"}
                  aria-pressed={speech.listening}
                  title={t("crystallize.mic.hold")}
                  onClick={speech.toggle}
                  className="shrink-0"
                >
                  {speech.listening ? <StopIcon size={22} weight="fill" aria-hidden="true" /> : <MicrophoneIcon size={22} weight="fill" aria-hidden="true" />}
                  {micLabel}
                </Button>
              )}
            </div>
            {speech.supported ? (
              <p role="status" aria-live="polite" className={cn("m-0 text-sm text-muted", !statusText && "sr-only")}>
                {statusText}
              </p>
            ) : (
              <p className="m-0 text-sm text-muted">{t("crystallize.mic.unsupported")}</p>
            )}
          </div>

          <p role="alert" className={cn("m-0 text-danger", !error && "sr-only")}>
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
