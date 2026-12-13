import { resolveLocale, useTranslation, type Locale } from "@geodo/i18n";
import { Button, Card, CardTitle } from "@geodo/ui";
import { useState } from "react";
import { Link } from "react-router";
import { deleteReflection, countWords, listReflections, type Reflection } from "../../data/reflections";
import { useLive } from "../../data/live";
import { CrystalView } from "./crystal-view";
import { openInAssistant } from "./open-ai";
import { importCrystal } from "./paste-import";
import type { AiProvider } from "./prompt";

function PendingItem({ reflection }: { reflection: Reflection }) {
  const { t, i18n } = useTranslation();
  const [pasting, setPasting] = useState(false);
  const [reply, setReply] = useState("");
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const lang: Locale = reflection.lang ?? resolveLocale(i18n.resolvedLanguage);
  const fieldId = `paste-${reflection.id}`;

  async function launch(provider: AiProvider) {
    const outcome = await openInAssistant(provider, {
      lang,
      sourceTitle: reflection.sourceTitle,
      prompt: reflection.prompt,
      text: reflection.text,
    });
    if (outcome === "copyFailed") setMessage({ kind: "error", text: t("crystallize.pending.copyFailed") });
    else setMessage({ kind: "info", text: t(outcome === "opened" ? "crystallize.pending.copied" : "crystallize.pending.copiedOnly") });
  }

  async function submit() {
    const result = await importCrystal(reflection.id, reply);
    if (result.ok) return;
    const text =
      result.reason === "empty"
        ? t("crystallize.paste.empty")
        : result.reason === "invalid"
          ? t("crystallize.paste.invalid", { error: result.error ?? "" })
          : t("crystallize.paste.saveError");
    setMessage({ kind: "error", text });
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <CardTitle>{reflection.sourceTitle}</CardTitle>
        <p className="m-0 text-sm text-muted">
          {t(`crystallize.prompt.short.${reflection.prompt}`)} · {t("crystallize.pending.words", { count: countWords(reflection.text) })}
        </p>
      </div>
      <p className="m-0 line-clamp-3 whitespace-pre-wrap text-muted">{reflection.text}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void launch("claude")}>{t("crystallize.pending.withClaude")}</Button>
        <Button variant="soft" onClick={() => void launch("chatgpt")}>
          {t("crystallize.pending.withChatGpt")}
        </Button>
        <Button variant="ghost" aria-expanded={pasting} aria-controls={fieldId} onClick={() => setPasting((v) => !v)}>
          {t("crystallize.pending.paste")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            if (window.confirm(t("crystallize.pending.removeConfirm"))) void deleteReflection(reflection.id);
          }}
        >
          {t("crystallize.pending.remove")}
        </Button>
      </div>
      {pasting && (
        <div className="flex flex-col gap-2">
          <label htmlFor={fieldId} className="font-semibold">
            {t("crystallize.paste.label")}
          </label>
          <textarea
            id={fieldId}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder={t("crystallize.paste.placeholder")}
            rows={6}
            spellCheck={false}
            className="w-full rounded-2xl border border-line bg-surface p-3 font-mono text-sm"
          />
          <div className="flex gap-2">
            <Button onClick={() => void submit()}>{t("crystallize.paste.import")}</Button>
            <Button variant="ghost" onClick={() => setPasting(false)}>
              {t("crystallize.paste.cancel")}
            </Button>
          </div>
        </div>
      )}
      <p role={message?.kind === "error" ? "alert" : "status"} className={`m-0 ${message?.kind === "error" ? "text-danger" : "text-muted"}`}>
        {message?.text}
      </p>
    </Card>
  );
}

function DoneItem({ reflection }: { reflection: Reflection }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = `crystal-${reflection.id}`;
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{reflection.sourceTitle}</CardTitle>
      {reflection.crystal ? (
        <>
          <Button variant="soft" className="self-start" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
            {t(open ? "crystallize.view.hide" : "crystallize.view.open")}
          </Button>
          <div id={id} hidden={!open} className="flex flex-col gap-4">
            {open && <CrystalView crystal={reflection.crystal} />}
            {open && (
              <section>
                <h4 className="m-0 mb-1 text-base font-bold">{t("crystallize.view.yourText")}</h4>
                <p className="m-0 whitespace-pre-wrap text-muted">{reflection.text}</p>
              </section>
            )}
          </div>
        </>
      ) : (
        <p className="m-0 text-muted">{reflection.text}</p>
      )}
    </Card>
  );
}

export function ReflectionLists() {
  const { t } = useTranslation();
  const pending = useLive(() => listReflections("pending"));
  const done = useLive(() => listReflections("crystallized"));
  return (
    <>
      <section className="flex flex-col gap-3" aria-labelledby="pending-title">
        <h2 id="pending-title" className="m-0 text-xl font-bold">
          {t("crystallize.pending.title")}
        </h2>
        {pending?.length === 0 && <p className="m-0 text-muted">{t("crystallize.pending.empty")}</p>}
        {pending?.map((r) => <PendingItem key={r.id} reflection={r} />)}
        <Card className="flex flex-col gap-1">
          <CardTitle>{t("crystallize.connector.title")}</CardTitle>
          <p className="m-0 text-muted">{t("crystallize.connector.body")}</p>
          <Link to="/profile/connector" className="inline-flex min-h-touch items-center font-semibold text-action underline">
            {t("crystallize.connector.link")}
          </Link>
        </Card>
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="done-title">
        <h2 id="done-title" className="m-0 text-xl font-bold">
          {t("crystallize.done.title")}
        </h2>
        {done?.length === 0 && <p className="m-0 text-muted">{t("crystallize.done.empty")}</p>}
        {done?.map((r) => <DoneItem key={r.id} reflection={r} />)}
      </section>
    </>
  );
}
