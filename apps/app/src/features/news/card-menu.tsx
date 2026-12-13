import type { FeedEntry } from "@geodo/client";
import { useTranslation } from "@geodo/i18n";
import { BookmarkSimple, EyeSlash, Info, ThumbsDown } from "@phosphor-icons/react";
import type { ComponentType } from "react";
import { Link } from "react-router";
import { Sheet } from "../../components/sheet";
import { SlotChip } from "./news-card";

type Icon = ComponentType<{ size?: number; weight?: "regular" | "fill"; "aria-hidden"?: boolean | "true" }>;

function Action({ icon: Icon, label, onClick }: { icon: Icon; label: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 px-1 text-left font-semibold active:bg-sunken">
        <Icon size={22} aria-hidden="true" />
        {label}
      </button>
    </li>
  );
}

/** Explains why an entry is in the feed. */
export function WhyPanel({ entry }: { entry: FeedEntry }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {entry.slot === "affinity" ? (
          <span className="inline-flex items-center rounded-full bg-action-soft px-2 py-0.5 text-xs font-semibold text-on-action-soft">{t("news.slot.affinity")}</span>
        ) : (
          <SlotChip slot={entry.slot} />
        )}
      </div>
      <p className="m-0">{t(`news.why.${entry.slot}`)}</p>
      {entry.slot === "other_lens" && entry.pairedWith && (
        <p className="m-0 rounded-2xl bg-sunken p-3 text-sm">{t("news.why.paired", { title: entry.pairedWith.title, source: entry.pairedWith.sourceName })}</p>
      )}
      <p className="m-0 text-sm text-muted">{t("news.why.mix")}</p>
      <Link to="/news/sources" className="inline-flex min-h-touch items-center font-semibold text-action">
        {t("news.why.tune")}
      </Link>
    </div>
  );
}

export type MenuState = { entry: FeedEntry; mode: "menu" | "why" } | null;

export function CardMenu({
  state,
  onClose,
  onSave,
  onLess,
  onDismiss,
  onWhy,
}: {
  state: MenuState;
  onClose: () => void;
  onSave: () => void;
  onLess: () => void;
  onDismiss: () => void;
  onWhy: () => void;
}) {
  const { t } = useTranslation();
  const entry = state?.entry;
  return (
    <Sheet open={state !== null} title={state?.mode === "why" ? t("news.why.title") : (entry?.item.sourceName ?? "")} onClose={onClose}>
      {entry && state?.mode === "menu" && (
        <>
          <p className="m-0 line-clamp-2 font-semibold">{entry.item.title}</p>
          <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
            <Action icon={BookmarkSimple} label={entry.item.saved ? t("news.card.unsave") : t("news.card.save")} onClick={onSave} />
            <Action icon={ThumbsDown} label={t("news.card.lessLikeThis")} onClick={onLess} />
            <Action icon={EyeSlash} label={t("news.card.dismiss")} onClick={onDismiss} />
            <Action icon={Info} label={t("news.card.why")} onClick={onWhy} />
          </ul>
        </>
      )}
      {entry && state?.mode === "why" && <WhyPanel entry={entry} />}
    </Sheet>
  );
}
