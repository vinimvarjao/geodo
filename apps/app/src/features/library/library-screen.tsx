import { useTranslation } from "@geodo/i18n";
import { Button, cn } from "@geodo/ui";
import { Cloud, DotsThree, Plus, Trash } from "@phosphor-icons/react";
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { Bolota } from "../../components/bolota";
import { MenuAction } from "../../components/menu-action";
import { Sheet } from "../../components/sheet";
import { ACCEPT_ATTR, bookProgressMap, importBook, softDeleteBook } from "../../data/books";
import { db } from "../../data/db";
import { useLive } from "../../data/live";
import type { Book } from "../../data/types";
import { SyncHeaderIcon } from "../sync/sync-header-icon";
import { NewsFeed } from "../news/news-feed";
import { BookCover } from "./book-cover";
import { LibraryTabs, useLibraryTab } from "./library-tabs";

async function loadLibrary() {
  const [books, progress, stored] = await Promise.all([db.books.toArray(), bookProgressMap(), db.files.toCollection().primaryKeys()]);
  const local = new Set<string>(stored);
  const visible = books
    .filter((b) => !b.deletedAt)
    .sort((a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt));
  return { books: visible, progress, local };
}

export function LibraryScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useLibraryTab();
  const tabs = <LibraryTabs value={tab} onChange={setTab} />;
  if (tab === "books") return <BooksView tabs={tabs} />;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t("library.title")}</h1>
        <SyncHeaderIcon />
      </div>
      {tabs}
      <div role="tabpanel" id={`library-panel-${tab}`} aria-labelledby={`library-tab-${tab}`}>
        <NewsFeed key={tab} kind={tab === "news" ? "article" : "video"} />
      </div>
    </section>
  );
}

function BooksView({ tabs }: { tabs: ReactNode }) {
  const { t } = useTranslation();
  const data = useLive(loadLibrary);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<string>();
  const [menu, setMenu] = useState<Book>();
  const [pendingDelete, setPendingDelete] = useState<Book>();

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    let added = 0;
    let duplicates = 0;
    const failed: string[] = [];
    for (const file of files) {
      try {
        const result = await importBook(file);
        if (result.status === "added" || result.status === "restored") added++;
        else if (result.status === "duplicate") duplicates++;
        else failed.push(file.name);
      } catch {
        failed.push(file.name);
      }
    }
    setBusy(false);
    const parts: string[] = [];
    if (added) parts.push(t("lib.resultAdded", { count: added }));
    if (duplicates) parts.push(t("lib.resultDuplicate", { count: duplicates }));
    if (failed.length) parts.push(t("lib.resultFailed", { names: failed.join(", ") }));
    setMessage(parts.join(" · "));
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void handleFiles(Array.from(e.dataTransfer.files));
  }

  const books = data?.books ?? [];
  return (
    <section
      className="relative flex min-h-[60dvh] flex-col gap-5"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t("library.title")}</h1>
        <div className="flex items-center gap-2">
          <SyncHeaderIcon />
          <Button size="icon" onClick={() => inputRef.current?.click()} disabled={busy} aria-label={t("lib.import")} title={t("lib.import")}>
            <Plus size={22} weight="bold" aria-hidden="true" />
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          className="hidden"
          aria-label={t("lib.import")}
          tabIndex={-1}
          onChange={(e) => {
            void handleFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>
      {tabs}
      <div role="tabpanel" id="library-panel-books" aria-labelledby="library-tab-books" className="contents">
      <p role="status" className={cn("m-0 text-muted", !busy && !message && "sr-only")}>
        {busy ? t("lib.importing") : message}
      </p>

      {data && books.length === 0 && (
        <div className="flex flex-col items-center gap-4 rounded-card border-2 border-dashed border-line p-8 text-center">
          <Bolota state="curled" />
          <h2 className="m-0 text-xl font-bold">{t("lib.emptyTitle")}</h2>
          <p className="m-0 max-w-sm text-muted">{t("lib.emptyBody")}</p>
          <Button size="lg" onClick={() => inputRef.current?.click()}>
            <Plus size={22} weight="bold" aria-hidden="true" />
            {t("lib.import")}
          </Button>
        </div>
      )}

      {books.length > 0 && (
        <ul
          aria-label={t("lib.list")}
          className="m-0 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-3 md:grid-cols-4"
        >
          {books.map((book) => {
            const percent = Math.round((data?.progress.get(book.id) ?? 0) * 100);
            return (
              <li key={book.id} className="relative flex flex-col gap-2">
                <Link
                  to={`/read/${book.id}`}
                  aria-label={t("lib.open", { title: book.title })}
                  className="flex flex-col gap-2 rounded-card focus-visible:outline-offset-4"
                >
                  <div className="aspect-[2/3] overflow-hidden rounded-xl border border-line bg-sunken shadow-sm">
                    <BookCover book={book} />
                  </div>
                  <span className="line-clamp-2 min-h-[2lh] pr-9 text-sm leading-snug font-semibold">{book.title}</span>
                </Link>
                <div className="flex h-4 items-center gap-2 text-muted">
                  <div
                    role="progressbar"
                    aria-label={t("lib.progress", { percent })}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
                  >
                    <div className="h-full bg-action" style={{ width: `${percent}%` }} />
                  </div>
                  {!data?.local.has(book.sha256) && <Cloud size={16} role="img" aria-label={t("sync.cloudBadge")} className="shrink-0" />}
                </div>
                <button
                  type="button"
                  aria-label={t("lib.more", { title: book.title })}
                  onClick={() => setMenu(book)}
                  className="absolute -right-2 bottom-7 grid min-h-touch min-w-touch place-items-center rounded-full text-muted hover:bg-sunken active:bg-sunken"
                >
                  <DotsThree size={24} weight="bold" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      </div>

      {dragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid place-items-center rounded-card border-4 border-dashed border-action bg-action-soft/90 p-6 text-center text-lg font-bold text-on-action-soft"
        >
          {t("lib.dropHint")}
        </div>
      )}

      <Sheet open={menu !== undefined} title={menu?.title ?? ""} onClose={() => setMenu(undefined)}>
        <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
          <MenuAction
            icon={Trash}
            danger
            label={t("lib.remove")}
            onClick={() => {
              setPendingDelete(menu);
              setMenu(undefined);
            }}
          />
        </ul>
      </Sheet>

      <Sheet
        open={pendingDelete !== undefined}
        title={t("lib.removeConfirm", { title: pendingDelete?.title ?? "" })}
        onClose={() => setPendingDelete(undefined)}
      >
        <p className="m-0 text-muted">{t("lib.removeBody")}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingDelete(undefined)}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (pendingDelete) void softDeleteBook(pendingDelete.id);
              setPendingDelete(undefined);
            }}
          >
            {t("common.delete")}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
