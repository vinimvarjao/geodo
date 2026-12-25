import { useTranslation } from "@geodo/i18n";
import { Button, cn } from "@geodo/ui";
import {
  HIGHLIGHT_COLORS,
  Reader,
  type Highlight,
  type HighlightColor,
  type ReaderHandle,
  type ReaderLocation,
  type ReaderSettings,
  type TextSelection,
  type TocItem,
} from "@geodo/reader";
import { ArrowLeft, Highlighter, List, NotePencil, SlidersHorizontal, Trash } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { Bolota } from "../../components/bolota";
import { Sheet } from "../../components/sheet";
import { addAnnotation, deleteAnnotation, updateAnnotation } from "../../data/annotations";
import { getBookFile, savePosition, touchBookOpened } from "../../data/books";
import { db } from "../../data/db";
import { useLive } from "../../data/live";
import { getDeviceId } from "../../data/device";
import { findAheadPosition, pickInitialPosition } from "../../data/position-conflict";
import { deviceNames } from "../../data/settings";
import { downloadBook } from "../sync/sync-service";
import { loadReaderSettings, saveReaderSettings } from "../../data/reader-settings";
import type { Annotation, Book } from "../../data/types";
import { SettingsSheet } from "./settings-sheet";
import { useTheme } from "../../lib/theme";
import { applySystemBars } from "../../lib/system-bars";
import { useReadingTime } from "./use-reading-time";

const COLORS: HighlightColor[] = ["yellow", "teal", "amber", "coral"];
const SAVE_DEBOUNCE_MS = 800;
const THEME_CLASS: Record<ReaderSettings["theme"], string> = {
  light: "bg-[#fbf7f0] text-[#2b2622]",
  dark: "bg-[#161b26] text-[#e8edf4]",
  sepia: "bg-[#f1e4c8] text-[#3b2f20]",
};

interface Loaded {
  book: Book;
  file: Blob;
  initialLocation?: string;
}

function ColorDots({ onPick, current, labelKey }: { onPick: (c: HighlightColor) => void; current?: HighlightColor; labelKey: "highlightColor" | "colorLabel" }) {
  const { t } = useTranslation();
  return (
    <>
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={labelKey === "highlightColor" ? t("reader.highlightColor", { color: t(`reader.colors.${c}`) }) : t(`reader.colors.${c}`)}
          aria-pressed={current === undefined ? undefined : current === c}
          onClick={() => onPick(c)}
          className="grid min-h-touch min-w-touch place-items-center rounded-full"
        >
          <span
            style={{ backgroundColor: HIGHLIGHT_COLORS[c] }}
            className={cn("size-8 rounded-full border-2 border-fg/70 shadow", current === c && "ring-2 ring-fg ring-offset-2 ring-offset-surface")}
          />
        </button>
      ))}
    </>
  );
}

export function ReaderScreen() {
  const { bookId } = useParams();
  const { t } = useTranslation();
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; key: string } | { status: "downloading"; percent: number } | { status: "ready"; data: Loaded }>({ status: "loading" });
  const [settings, setSettings] = useState<ReaderSettings>(loadReaderSettings);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [location, setLocation] = useState<ReaderLocation>();
  const [panel, setPanel] = useState<"toc" | "settings" | "highlights" | null>(null);
  const [selection, setSelection] = useState<TextSelection>();
  const [noteDraft, setNoteDraft] = useState<{ selection: TextSelection; note: string }>();
  const [editingId, setEditingId] = useState<string>();
  const [editNote, setEditNote] = useState("");
  const [readerError, setReaderError] = useState(false);
  const readerRef = useRef<ReaderHandle>(null);
  const saveTimer = useRef<number>(undefined);
  const pending = useRef<ReaderLocation>(undefined);
  /** The first relocate after opening only restores the saved spot; it is not reading. */
  const restored = useRef(false);
  const markActivity = useReadingTime(bookId);
  const { resolved: appTheme } = useTheme();
  const readerTheme = settings.theme;
  useEffect(() => {
    applySystemBars(readerTheme);
    return () => applySystemBars(appTheme);
  }, [readerTheme, appTheme]);

  useEffect(() => {
    if (!bookId) return;
    let cancelled = false;
    restored.current = false;
    void (async () => {
      const book = await db.books.get(bookId);
      if (!book || book.deletedAt) return !cancelled && setState({ status: "error", key: "reader.notFound" });
      let file = await getBookFile(book);
      if (!file) {
        setState({ status: "downloading", percent: 0 });
        const res = await downloadBook(book.id, (got, total) => {
          if (!cancelled) setState({ status: "downloading", percent: Math.round((got / Math.max(1, total)) * 100) });
        });
        if (cancelled) return;
        file = res.ok ? await getBookFile(book) : undefined;
        if (!file) return setState({ status: "error", key: "sync.downloadFailed" });
      }
      const position = pickInitialPosition(await db.positions.where("bookId").equals(book.id).toArray(), getDeviceId());
      if (cancelled) return;
      void touchBookOpened(book.id);
      setState({ status: "ready", data: { book, file, initialLocation: position?.cfi } });
    })();
    return () => {
      cancelled = true;
    };
  }, [bookId]);

  const flushPosition = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    const p = pending.current;
    pending.current = undefined;
    if (p && bookId) void savePosition(bookId, p);
  }, [bookId]);
  useEffect(() => flushPosition, [flushPosition]);

  const onRelocate = useCallback(
    (loc: ReaderLocation) => {
      setLocation(loc);
      if (!restored.current) {
        restored.current = true;
        return;
      }
      markActivity();
      pending.current = loc;
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(flushPosition, SAVE_DEBOUNCE_MS);
    },
    [flushPosition, markActivity],
  );

  const annotations = useLive(
    async () => (bookId ? (await db.annotations.where("bookId").equals(bookId).toArray()).filter((a) => !a.deletedAt) : []),
    [bookId],
  );
  const highlights = useMemo<Highlight[]>(
    () => (annotations ?? []).map((a) => ({ id: a.id, cfiRange: a.cfiRange, color: a.color, text: a.text, note: a.note })),
    [annotations],
  );
  const positions = useLive(() => (bookId ? db.positions.where("bookId").equals(bookId).toArray() : []), [bookId]);
  const names = useLive(() => deviceNames(), []);
  const [stayedHlc, setStayedHlc] = useState("");
  const ahead = state.status === "ready" ? findAheadPosition(positions ?? [], getDeviceId()) : undefined;
  const showAhead = ahead !== undefined && ahead.hlc > stayedHlc;
  const editing: Annotation | undefined = annotations?.find((a) => a.id === editingId);

  function updateSettings(next: ReaderSettings) {
    setSettings(next);
    saveReaderSettings(next);
  }

  async function highlight(color: HighlightColor, note?: string, sel = selection) {
    if (!sel || !bookId) return;
    await addAnnotation({ bookId, cfiRange: sel.cfiRange, text: sel.text, color, note });
    setSelection(undefined);
    setNoteDraft(undefined);
    readerRef.current?.clearSelection();
  }

  if (state.status !== "ready") {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg p-6 text-center">
        {state.status === "loading" ? (
          <p role="status">{t("common.loading")}</p>
        ) : state.status === "downloading" ? (
          <div className="flex w-64 flex-col items-center gap-3">
            <Bolota state="sleeping" loop="bubbly" decorative />
            <p role="status">{t("sync.downloading", { percent: state.percent })}</p>
            <progress className="w-full" max={100} value={state.percent} aria-label={t("sync.downloading", { percent: state.percent })} />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <p role="alert">{t(state.key as "reader.notFound")}</p>
            <Link to="/library" className="inline-flex min-h-touch items-center rounded-full bg-action px-5 font-semibold text-on-action">
              {t("reader.back")}
            </Link>
          </div>
        )}
      </div>
    );
  }

  const { book, file, initialLocation } = state.data;
  const percent = Math.round((location?.progress ?? 0) * 100);
  const iconBtn = "grid min-h-touch min-w-touch place-items-center rounded-full hover:bg-black/10";

  const renderToc = (items: TocItem[], depth = 0) => (
    <ul className="m-0 flex list-none flex-col p-0" style={{ paddingInlineStart: depth ? "1rem" : 0 }}>
      {items.map((item) => (
        <li key={`${item.href}-${item.label}`}>
          <button
            type="button"
            className="min-h-touch w-full rounded-lg px-2 text-start hover:bg-sunken"
            onClick={() => {
              setPanel(null);
              void readerRef.current?.goTo(item.href);
            }}
          >
            {item.label}
          </button>
          {item.children && item.children.length > 0 && renderToc(item.children, depth + 1)}
        </li>
      ))}
    </ul>
  );

  return (
    <div className={cn("fixed inset-0 flex flex-col", THEME_CLASS[settings.theme])}>
      <header className="flex items-center gap-1 border-b border-black/10 pt-(--inset-top) pr-[calc(0.5rem+var(--inset-right))] pl-[calc(0.5rem+var(--inset-left))]">
        <Link to="/library" aria-label={t("reader.back")} className={iconBtn}>
          <ArrowLeft size={24} aria-hidden="true" />
        </Link>
        <h1 className="m-0 min-w-0 flex-1 truncate text-center text-base font-semibold">{book.title}</h1>
        <button type="button" aria-label={t("reader.toc")} onClick={() => setPanel("toc")} className={iconBtn}>
          <List size={24} aria-hidden="true" />
        </button>
        <button type="button" aria-label={t("reader.highlights")} onClick={() => setPanel("highlights")} className={iconBtn}>
          <Highlighter size={24} aria-hidden="true" />
        </button>
        <button type="button" aria-label={t("reader.settings")} onClick={() => setPanel("settings")} className={iconBtn}>
          <SlidersHorizontal size={24} aria-hidden="true" />
        </button>
      </header>

      <main className="relative min-h-0 flex-1">
        {readerError ? (
          <p role="alert" className="p-6 text-center">
            {t("reader.loadError")}
          </p>
        ) : (
          <Reader
            ref={readerRef}
            file={file}
            format={book.format}
            initialLocation={initialLocation}
            highlights={highlights}
            settings={settings}
            onRelocate={onRelocate}
            onSelection={setSelection}
            onHighlightClick={(id) => {
              const a = annotations?.find((x) => x.id === id);
              setEditNote(a?.note ?? "");
              setEditingId(id);
            }}
            onReady={setToc}
            onError={() => setReaderError(true)}
          />
        )}
        {showAhead && ahead && (
          <div
            role="status"
            className="absolute inset-x-0 top-3 z-10 mx-auto flex w-fit max-w-[95%] flex-wrap items-center gap-2 rounded-full border border-line bg-surface px-4 py-1 text-fg shadow-lg"
          >
            <span>
              {t("sync.positionAhead", {
                percent: Math.round(ahead.progress * 100),
                device: names?.get(ahead.deviceId) || t("sync.otherDevice"),
              })}
            </span>
            <Button
              
              onClick={() => {
                setStayedHlc(ahead.hlc);
                void readerRef.current?.goTo(ahead.cfi);
              }}
            >
              {t("sync.go")}
            </Button>
            <Button  variant="ghost" onClick={() => setStayedHlc(ahead.hlc)}>
              {t("sync.stay")}
            </Button>
          </div>
        )}
        {selection && (
          <div
            role="toolbar"
            aria-label={t("reader.selectionActions")}
            className="absolute inset-x-0 bottom-3 z-10 mx-auto flex w-fit max-w-[95%] items-center gap-1 rounded-full border border-line bg-surface px-2 text-fg shadow-lg"
          >
            <ColorDots labelKey="highlightColor" onPick={(c) => void highlight(c)} />
            <button
              type="button"
              aria-label={t("reader.addNote")}
              className="grid min-h-touch min-w-touch place-items-center rounded-full hover:bg-sunken"
              onClick={() => setNoteDraft({ selection, note: "" })}
            >
              <NotePencil size={24} aria-hidden="true" />
            </button>
          </div>
        )}
      </main>

      <footer className="flex items-center justify-between gap-3 border-t border-black/10 pt-2 pr-[calc(1rem+var(--inset-right))] pb-[calc(0.5rem+var(--inset-bottom))] pl-[calc(1rem+var(--inset-left))] text-sm">
        <span className="min-w-0 flex-1 truncate">{location?.chapter ?? ""}</span>
        <div
          role="progressbar"
          aria-label={t("reader.progress", { percent })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 w-24 overflow-hidden rounded-full bg-black/15"
        >
          <div className="h-full bg-[#0b7b7b]" style={{ width: `${percent}%` }} />
        </div>
        <span className="w-10 text-end font-semibold">{t("reader.progress", { percent })}</span>
      </footer>

      <Sheet open={panel === "toc"} title={t("reader.toc")} side="left" onClose={() => setPanel(null)}>
        {toc.length ? renderToc(toc) : <p className="m-0 text-muted">{t("reader.tocEmpty")}</p>}
      </Sheet>
      <SettingsSheet open={panel === "settings"} settings={settings} onChange={updateSettings} onClose={() => setPanel(null)} />
      <Sheet open={panel === "highlights"} title={t("reader.highlights")} side="right" onClose={() => setPanel(null)}>
        {annotations && annotations.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {[...annotations]
              .sort((a, b) => a.createdAt - b.createdAt)
              .map((a) => (
                <li key={a.id} className="flex items-stretch gap-2">
                  <button
                    type="button"
                    aria-label={`${t("reader.jumpTo")}: ${a.text}`}
                    onClick={() => {
                      setPanel(null);
                      void readerRef.current?.goTo(a.cfiRange);
                    }}
                    className="flex min-h-touch flex-1 flex-col gap-1 rounded-lg border border-line p-3 text-start hover:bg-sunken"
                  >
                    <span className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: HIGHLIGHT_COLORS[a.color] }}
                        className="mt-1 size-3 shrink-0 rounded-full border border-fg/70"
                      />
                      <span className="line-clamp-3">{a.text}</span>
                    </span>
                    {a.note && <span className="text-sm text-muted">{a.note}</span>}
                  </button>
                  <button
                    type="button"
                    aria-label={t("reader.editHighlight")}
                    onClick={() => {
                      setPanel(null);
                      setEditNote(a.note ?? "");
                      setEditingId(a.id);
                    }}
                    className="grid min-h-touch min-w-touch place-items-center rounded-lg hover:bg-sunken"
                  >
                    <NotePencil size={22} aria-hidden="true" />
                  </button>
                </li>
              ))}
          </ul>
        ) : (
          <p className="m-0 text-muted">{t("reader.highlightsEmpty")}</p>
        )}
      </Sheet>

      <Sheet open={noteDraft !== undefined} title={t("reader.addNote")} onClose={() => setNoteDraft(undefined)}>
        {noteDraft && (
          <>
            <blockquote className="m-0 line-clamp-3 border-s-4 border-action ps-3 text-muted">{noteDraft.selection.text}</blockquote>
            <label className="flex flex-col gap-1 font-semibold">
              {t("reader.note")}
              <textarea
                value={noteDraft.note}
                onChange={(e) => setNoteDraft({ ...noteDraft, note: e.target.value })}
                placeholder={t("reader.notePlaceholder")}
                rows={4}
                className="rounded-lg border border-line bg-bg p-3 font-normal text-fg"
              />
            </label>
            <div className="flex items-center gap-1">
              <span className="font-semibold">{t("reader.colorLabel")}</span>
              <ColorDots labelKey="highlightColor" onPick={(c) => void highlight(c, noteDraft.note, noteDraft.selection)} />
            </div>
          </>
        )}
      </Sheet>

      <Sheet open={editing !== undefined} title={t("reader.editHighlight")} onClose={() => setEditingId(undefined)}>
        {editing && (
          <>
            <blockquote className="m-0 line-clamp-4 border-s-4 border-action ps-3 text-muted">{editing.text}</blockquote>
            <div className="flex items-center gap-1">
              <span className="font-semibold">{t("reader.colorLabel")}</span>
              <ColorDots labelKey="colorLabel" current={editing.color} onPick={(c) => void updateAnnotation(editing.id, { color: c })} />
            </div>
            <label className="flex flex-col gap-1 font-semibold">
              {t("reader.note")}
              <textarea
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder={t("reader.notePlaceholder")}
                rows={4}
                className="rounded-lg border border-line bg-bg p-3 font-normal text-fg"
              />
            </label>
            <div className="flex justify-between gap-2">
              <Button
                variant="danger"
                onClick={() => {
                  void deleteAnnotation(editing.id);
                  setEditingId(undefined);
                }}
              >
                <Trash size={20} aria-hidden="true" />
                {t("common.delete")}
              </Button>
              <Button
                onClick={() => {
                  void updateAnnotation(editing.id, { note: editNote });
                  setEditingId(undefined);
                }}
              >
                {t("common.save")}
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
