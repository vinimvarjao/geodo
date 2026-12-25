import type { NewsCatalogEntry, NewsPreferences, NewsSource, NewsTopic } from "@geodo/client";
import { NEWS_TOPICS } from "@geodo/client";
import { resolveLocale, useTranslation } from "@geodo/i18n";
import { Button, cn } from "@geodo/ui";
import { ArrowClockwise, CaretDown, Plus, Trash, WarningCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { SettingsGroup, SubpageHeader } from "../../components/settings";
import { Segmented } from "../../components/segmented";
import { Sheet } from "../../components/sheet";
import { useNewsApi } from "./client";
import type { NewsApi } from "./fake-client";
import { SignedOutNews } from "./gate";
import { timeAgo } from "./format";
import { LeanIcon, LeanPicker, useLeanLabel } from "./lean";

function Switch({ checked, label, onChange }: { checked: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors",
        checked ? "border-action bg-action" : "border-muted bg-sunken",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute top-1/2 size-5 -translate-y-1/2 rounded-full transition-all", checked ? "left-[calc(100%-1.5rem)] bg-on-action" : "left-1 bg-muted")}
      />
    </button>
  );
}

function SourceRow({
  source,
  onPatch,
  onRemove,
  onRefresh,
  refreshing,
  now,
}: {
  source: NewsSource;
  onPatch: (patch: Partial<Pick<NewsSource, "bias" | "enabled">>) => void;
  onRemove: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  now: number;
}) {
  const { t, i18n } = useTranslation();
  const locale = resolveLocale(i18n.resolvedLanguage);
  const [open, setOpen] = useState(false);
  const details = `source-${source.id}`;
  return (
    <li className="flex flex-col gap-3 px-4 py-2">
      <div className="flex items-center gap-3">
        <button type="button" aria-expanded={open} aria-controls={details} onClick={() => setOpen((v) => !v)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left">
          <CaretDown size={18} weight="bold" aria-hidden="true" className={cn("shrink-0 text-muted transition-transform motion-reduce:transition-none", open && "rotate-180")} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold">{source.name}</span>
            {source.lastError && (
              <span className="flex items-center gap-1 text-sm text-danger">
                <WarningCircle size={16} className="shrink-0" aria-hidden="true" />
                {t("news.sourcesScreen.fetchFailed")}
              </span>
            )}
          </span>
        </button>
        <Switch checked={source.enabled} label={`${t("news.sourcesScreen.enabled")}: ${source.name}`} onChange={(enabled) => onPatch({ enabled })} />
      </div>

      <div id={details} hidden={!open} className="flex flex-col gap-3 pb-2">
        <p className="m-0 text-sm text-muted">
          {[t(`news.sourcesScreen.kind.${source.kind}`), t("news.sourcesScreen.items", { count: source.itemCount }), ...(source.paywall ? [t("news.sourcesScreen.paywall")] : [])].join(" · ")}
        </p>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{t("news.sourcesScreen.lean")}</span>
          <LeanPicker bias={source.bias} onChange={(bias) => onPatch({ bias })} label={`${t("news.sourcesScreen.lean")}: ${source.name}`} />
          {source.biasNote && <span className="text-sm text-muted">{source.biasNote}</span>}
        </div>

        <div className="flex items-center gap-2">
          <p className={cn("m-0 min-w-0 flex-1 text-sm", source.lastError ? "text-danger" : "text-muted")}>
            {source.lastError ? (
              <span className="inline-flex items-start gap-1">
                <WarningCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                {t("news.sourcesScreen.fetchError", { error: source.lastError })}
              </span>
            ) : source.lastFetchedAt ? (
              t("news.sourcesScreen.lastFetch", { time: timeAgo(source.lastFetchedAt, now, locale) })
            ) : (
              t("news.sourcesScreen.neverFetched")
            )}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={`${t("news.sourcesScreen.refresh")}: ${source.name}`}
            className="grid min-h-touch min-w-touch place-items-center rounded-full text-fg hover:bg-sunken disabled:opacity-50"
          >
            <ArrowClockwise size={22} aria-hidden="true" className={cn(refreshing && "motion-safe:animate-spin")} />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`${t("news.sourcesScreen.remove")}: ${source.name}`}
            className="grid min-h-touch min-w-touch place-items-center rounded-full text-danger hover:bg-sunken"
          >
            <Trash size={22} aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}

function CatalogList({ entries, onAdd, adding }: { entries: NewsCatalogEntry[]; onAdd: (e: NewsCatalogEntry) => void; adding: string | null }) {
  const { t } = useTranslation();
  const leanLabel = useLeanLabel();
  const groups = [
    { key: "rss", title: t("news.sourcesScreen.catalogNews") },
    { key: "youtube", title: t("news.sourcesScreen.catalogVideo") },
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-muted">{t("news.lean.estimate")}</p>
      {groups.map((g) => {
        const list = entries.filter((e) => e.kind === g.key).sort((a, b) => (a.bias ?? 9) - (b.bias ?? 9));
        if (list.length === 0) return null;
        return (
          <section key={g.key} className="flex flex-col gap-1">
            <h3 className="m-0 text-sm font-bold tracking-wide text-muted uppercase">{g.title}</h3>
            <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
              {list.map((e) => (
                <li key={e.key} className="flex items-center gap-3 py-2">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-semibold">{e.name}</span>
                    <span className="flex items-center gap-2 text-sm text-muted">
                      <LeanIcon bias={e.bias} />
                      <span>{leanLabel(e.bias)}</span>
                    </span>
                    {e.biasNote && <span className="text-sm text-muted">{e.biasNote}</span>}
                  </div>
                  <Button variant={e.added ? "ghost" : "soft"} disabled={e.added || adding === e.key} onClick={() => onAdd(e)} aria-label={`${e.added ? t("news.sourcesScreen.addedOne") : t("news.sourcesScreen.addOne")}: ${e.name}`}>
                    {e.added ? t("news.sourcesScreen.addedOne") : adding === e.key ? t("news.sourcesScreen.adding") : t("news.sourcesScreen.addOne")}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function AddSheet({ api, open, onClose, onAdded }: { api: NewsApi; open: boolean; onClose: () => void; onAdded: (s: NewsSource) => void }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"catalog" | "url">("catalog");
  const [entries, setEntries] = useState<NewsCatalogEntry[]>([]);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    void api.sources.catalog().then((r) => r.ok && setEntries(r.value.entries));
  }, [open, api]);

  async function add(input: Parameters<NewsApi["sources"]["add"]>[0], key: string) {
    setBusy(key);
    setMessage(null);
    const res = await api.sources.add(input);
    setBusy(null);
    if (!res.ok) return setMessage({ error: true, text: t("news.sourcesScreen.addFailed") });
    onAdded(res.value.source);
    setEntries((prev) => prev.map((e) => (e.key === input.catalogKey ? { ...e, added: true } : e)));
    setMessage({ error: false, text: t("news.sourcesScreen.addedOk", { name: res.value.source.name }) });
    if (input.url) setUrl("");
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (url.trim()) void add({ url: url.trim() }, "url");
  }

  return (
    <Sheet open={open} title={t("news.sourcesScreen.addTitle")} onClose={onClose}>
      <Segmented
        legend={t("news.sourcesScreen.modeLabel")}
        value={mode}
        onChange={setMode}
        options={[
          { value: "catalog", label: t("news.sourcesScreen.catalog") },
          { value: "url", label: t("news.sourcesScreen.byUrl") },
        ]}
      />
      <p role="status" aria-live="polite" className={cn("m-0 min-h-6 text-sm", message?.error ? "text-danger" : "text-accent-text")}>
        {message?.text}
      </p>
      {mode === "catalog" ? (
        <CatalogList entries={entries} adding={busy} onAdd={(e) => void add({ catalogKey: e.key }, e.key)} />
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="src-url" className="font-semibold">
            {t("news.sourcesScreen.urlLabel")}
          </label>
          <input
            id="src-url"
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={t("news.sourcesScreen.urlPlaceholder")}
            className="min-h-touch rounded-2xl border border-line bg-bg px-3"
          />
          <p className="m-0 text-sm text-muted">{t("news.sourcesScreen.urlHelp")}</p>
          <Button type="submit" disabled={busy === "url" || !url.trim()}>
            {busy === "url" ? t("news.sourcesScreen.adding") : t("news.sourcesScreen.submit")}
          </Button>
        </form>
      )}
    </Sheet>
  );
}

function Preferences({ api }: { api: NewsApi }) {
  const { t } = useTranslation();
  const [prefs, setPrefs] = useState<NewsPreferences | null>(null);
  const [status, setStatus] = useState("");
  const timer = useRef<number>(0);

  useEffect(() => {
    void api.preferences.get().then((r) => r.ok && setPrefs(r.value));
  }, [api]);

  const save = useCallback(
    (next: NewsPreferences) => {
      setPrefs(next);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        void api.preferences.put(next).then((r) => setStatus(r.ok ? t("news.prefs.saved") : t("news.prefs.saveFailed")));
      }, 400);
    },
    [api, t],
  );

  if (!prefs) return null;
  const toggle = (topic: NewsTopic) =>
    save({ ...prefs, topics: prefs.topics.includes(topic) ? prefs.topics.filter((x) => x !== topic) : [...prefs.topics, topic] });

  return (
    <section className="flex flex-col gap-3" aria-labelledby="prefs-title">
      <h2 id="prefs-title" className="m-0 px-1 text-sm font-bold tracking-wide text-muted uppercase">
        {t("news.prefs.title")}
      </h2>
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4 shadow-sm">
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 font-semibold">{t("news.prefs.topics")}</legend>
          <div className="flex flex-wrap gap-2">
            {NEWS_TOPICS.map((topic) => {
              const on = prefs.topics.includes(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(topic)}
                  className={cn(
                    "min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors",
                    on ? "border-action bg-action-soft text-on-action-soft" : "border-line bg-bg text-fg",
                  )}
                >
                  {t(`news.topics.${topic}`)}
                </button>
              );
            })}
          </div>
          <p className="m-0 text-sm text-muted">{t("news.prefs.topicsHelp")}</p>
        </fieldset>
        <div className="flex flex-col gap-2">
          <label htmlFor="variety" className="font-semibold">
            {t("news.prefs.variety")}: {Math.round(prefs.variety * 100)}%
          </label>
          <input
            id="variety"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={prefs.variety}
            onChange={(e) => save({ ...prefs, variety: Number(e.target.value) })}
            className="h-11 w-full accent-(--action)"
          />
          <div className="flex justify-between text-xs text-muted">
            <span>{t("news.prefs.varietyLow")}</span>
            <span>{t("news.prefs.varietyHigh")}</span>
          </div>
          <p className="m-0 text-sm text-muted">{t("news.prefs.varietyHelp")}</p>
        </div>
        <p role="status" aria-live="polite" className={cn("m-0 text-sm text-accent-text", !status && "sr-only")}>
          {status}
        </p>
      </div>
    </section>
  );
}

export function SourcesScreen() {
  const { t } = useTranslation();
  const api = useNewsApi();
  const [sources, setSources] = useState<NewsSource[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<NewsSource>();
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const now = Date.now();

  useEffect(() => {
    if (!api) return;
    void api.sources.list().then((r) => (r.ok ? setSources(r.value.sources) : setFailed(true)));
  }, [api]);

  if (!api) {
    return (
      <section className="flex flex-col gap-5">
        <SubpageHeader title={t("news.sourcesScreen.title")} backTo="/library" />
        <SignedOutNews />
      </section>
    );
  }

  const replace = (s: NewsSource) => setSources((prev) => prev?.map((x) => (x.id === s.id ? s : x)) ?? prev);

  async function patch(source: NewsSource, p: Partial<Pick<NewsSource, "bias" | "enabled">>) {
    replace({ ...source, ...p });
    const res = await api!.sources.update(source.id, p);
    if (res.ok) replace(res.value.source);
    else replace(source);
  }

  async function refresh(source: NewsSource) {
    setRefreshing(source.id);
    const res = await api!.sources.refresh(source.id);
    setRefreshing(null);
    if (res.ok) {
      replace(res.value.source);
      setNote(t("news.sourcesScreen.refreshed", { count: res.value.newItems }));
    }
  }

  async function remove() {
    const target = removing;
    setRemoving(undefined);
    if (!target) return;
    const res = await api!.sources.remove(target.id);
    if (res.ok) setSources((prev) => prev?.filter((x) => x.id !== target.id) ?? prev);
  }

  return (
    <section className="flex flex-col gap-5">
      <SubpageHeader title={t("news.sourcesScreen.title")} backTo="/library" />
      <p className="m-0 px-1 text-muted">{t("news.sourcesScreen.intro")}</p>

      <Preferences api={api} />

      <SettingsGroup title={t("news.sourcesScreen.yourSources")}>
        {sources === null && !failed && (
          <li className="px-4 py-4 text-muted" role="status">
            {t("news.loading")}
          </li>
        )}
        {failed && (
          <li className="px-4 py-4 text-danger" role="alert">
            {t("news.sourcesScreen.loadFailed")}
          </li>
        )}
        {sources?.length === 0 && <li className="px-4 py-4 text-muted">{t("news.sourcesScreen.empty")}</li>}
        {sources?.map((s) => (
          <SourceRow
            key={s.id}
            source={s}
            now={now}
            refreshing={refreshing === s.id}
            onPatch={(p) => void patch(s, p)}
            onRemove={() => setRemoving(s)}
            onRefresh={() => void refresh(s)}
          />
        ))}
      </SettingsGroup>
      <p role="status" aria-live="polite" className="m-0 min-h-5 px-1 text-sm text-accent-text">
        {note}
      </p>

      <Button size="lg" onClick={() => setAdding(true)}>
        <Plus size={22} weight="bold" aria-hidden="true" />
        {t("news.sourcesScreen.add")}
      </Button>

      <AddSheet api={api} open={adding} onClose={() => setAdding(false)} onAdded={(s) => setSources((prev) => (prev ? [...prev.filter((x) => x.id !== s.id), s] : [s]))} />

      <Sheet open={removing !== undefined} title={t("news.sourcesScreen.removeTitle", { name: removing?.name ?? "" })} onClose={() => setRemoving(undefined)}>
        <p className="m-0 text-muted">{t("news.sourcesScreen.removeBody")}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRemoving(undefined)}>
            {t("common.cancel")}
          </Button>
          <Button variant="danger" onClick={() => void remove()}>
            {t("news.sourcesScreen.remove")}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
