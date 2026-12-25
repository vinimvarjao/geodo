import { resolveLocale, useTranslation, type Locale } from "@geodo/i18n";
import { Button, Card, CardTitle, cn } from "@geodo/ui";
import { CaretDown, ClipboardText, DotsThree, Sparkle, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { Link } from "react-router";
import { Geode } from "../../components/geode";
import { MenuAction } from "../../components/menu-action";
import { Sheet } from "../../components/sheet";
import { deleteReflection, countWords, listReflections, type Reflection } from "../../data/reflections";
import { useLive } from "../../data/live";
import { getSetting, setSetting } from "../../data/settings";
import { CrystalView } from "./crystal-view";
import { openInAssistant } from "./open-ai";
import { importCrystal } from "./paste-import";
import type { AiProvider } from "./prompt";

/** The assistant used last; the card's button opens that one. */
const ASSISTANT_KEY = "crystallize.assistant";
const LABEL = { claude: "crystallize.pending.withClaude", chatgpt: "crystallize.pending.withChatGpt" } as const;

function PendingItem({ reflection, assistant }: { reflection: Reflection; assistant: AiProvider }) {
  const { t, i18n } = useTranslation();
  const [menu, setMenu] = useState(false);
  const [sent, setSent] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [reply, setReply] = useState("");
  const [message, setMessage] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const lang: Locale = reflection.lang ?? resolveLocale(i18n.resolvedLanguage);
  const fieldId = `paste-${reflection.id}`;
  const other: AiProvider = assistant === "claude" ? "chatgpt" : "claude";

  async function launch(provider: AiProvider) {
    const outcome = await openInAssistant(provider, {
      lang,
      sourceTitle: reflection.sourceTitle,
      prompt: reflection.prompt,
      text: reflection.text,
    });
    if (outcome === "copyFailed") {
      setMessage({ kind: "error", text: t("crystallize.pending.copyFailed") });
      return;
    }
    setSent(true);
    setMessage({ kind: "info", text: t(outcome === "opened" ? "crystallize.pending.copied" : "crystallize.pending.copiedOnly") });
    if (provider !== assistant) await setSetting(ASSISTANT_KEY, provider);
  }

  function startPaste() {
    setMenu(false);
    setMessage(null);
    setPasting(true);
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
      <div className="flex items-center gap-3">
        <Geode simple cracked={1} memory={reflection.id} className="size-14" />
        <div className="min-w-0 flex-1">
          <CardTitle className="line-clamp-2 leading-snug">{reflection.sourceTitle}</CardTitle>
          <p className="m-0 text-sm text-muted">
            {t(`crystallize.prompt.short.${reflection.prompt}`)} · {t("crystallize.pending.words", { count: countWords(reflection.text) })}
          </p>
        </div>
        <button
          type="button"
          aria-label={t("crystallize.pending.more", { title: reflection.sourceTitle })}
          onClick={() => setMenu(true)}
          className="-mr-2 grid min-h-touch min-w-touch shrink-0 place-items-center self-start rounded-full text-muted hover:bg-sunken active:bg-sunken"
        >
          <DotsThree size={26} weight="bold" aria-hidden="true" />
        </button>
      </div>
      <p className="m-0 line-clamp-2 text-muted">{reflection.text}</p>
      {!pasting && (
        // Once the assistant is open, the next step is bringing the reply back.
        <Button variant={sent ? "primary" : "soft"} className="w-full" onClick={sent ? startPaste : () => void launch(assistant)}>
          {t(sent ? "crystallize.pending.paste" : LABEL[assistant])}
        </Button>
      )}
      {pasting && (
        <div className="flex flex-col gap-2">
          <label htmlFor={fieldId} className="font-semibold">
            {t("crystallize.paste.label")}
          </label>
          <textarea
            id={fieldId}
            autoFocus
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder={t("crystallize.paste.placeholder")}
            rows={6}
            spellCheck={false}
            className="w-full rounded-2xl border border-line bg-surface p-3 font-mono text-sm"
          />
          <div className="flex gap-2">
            <Button onClick={() => void submit()}>{t("crystallize.paste.import")}</Button>
            <Button
              variant="ghost"
              onClick={() => {
                setPasting(false);
                setMessage(null);
              }}
            >
              {t("crystallize.paste.cancel")}
            </Button>
          </div>
        </div>
      )}
      {/* Always present so screen readers announce it; takes no room while empty. */}
      <p
        role={message?.kind === "error" ? "alert" : "status"}
        className={cn("m-0 text-sm", message ? (message.kind === "error" ? "text-danger" : "text-muted") : "sr-only")}
      >
        {message?.text}
      </p>
      <Sheet open={menu} title={reflection.sourceTitle} onClose={() => setMenu(false)}>
        <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
          {(sent ? [assistant, other] : [other]).map((provider) => (
            <MenuAction
              key={provider}
              icon={Sparkle}
              label={t(LABEL[provider])}
              onClick={() => {
                setMenu(false);
                void launch(provider);
              }}
            />
          ))}
          <MenuAction icon={ClipboardText} label={t("crystallize.pending.paste")} onClick={startPaste} />
          <MenuAction
            icon={Trash}
            danger
            label={t("crystallize.pending.remove")}
            onClick={() => {
              setMenu(false);
              if (window.confirm(t("crystallize.pending.removeConfirm"))) void deleteReflection(reflection.id);
            }}
          />
        </ul>
      </Sheet>
    </Card>
  );
}

function DoneItem({ reflection }: { reflection: Reflection }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = `crystal-${reflection.id}`;
  const heading = (
    <>
      <Geode simple cracked={1} open memory={reflection.id} className="size-14" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-lg leading-snug font-bold">{reflection.sourceTitle}</span>
        <span className="block text-sm font-normal text-muted">{t(`crystallize.prompt.short.${reflection.prompt}`)}</span>
      </span>
    </>
  );
  if (!reflection.crystal) {
    return (
      <Card className="flex flex-col gap-3">
        <h3 className="m-0 flex items-center gap-3">{heading}</h3>
        <p className="m-0 text-muted">{reflection.text}</p>
      </Card>
    );
  }
  return (
    <Card className="p-0">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-3 rounded-card p-5 text-left"
        >
          {heading}
          <CaretDown size={22} weight="bold" aria-hidden="true" className={cn("shrink-0 text-muted transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        </button>
      </h3>
      <div id={id} hidden={!open} className="px-5 pb-5">
        {open && (
          <div className="flex flex-col gap-4">
            <CrystalView crystal={reflection.crystal} />
            <section>
              <h4 className="m-0 mb-1 text-base font-bold">{t("crystallize.view.yourText")}</h4>
              <p className="m-0 whitespace-pre-wrap text-muted">{reflection.text}</p>
            </section>
          </div>
        )}
      </div>
    </Card>
  );
}

export function ReflectionLists() {
  const { t } = useTranslation();
  const pending = useLive(() => listReflections("pending"));
  const done = useLive(() => listReflections("crystallized"));
  const assistant: AiProvider = useLive(() => getSetting<AiProvider>(ASSISTANT_KEY)) === "chatgpt" ? "chatgpt" : "claude";
  return (
    <>
      <section className="flex flex-col gap-3" aria-labelledby="pending-title">
        <h2 id="pending-title" className="m-0 text-xl font-bold">
          {t("crystallize.pending.title")}
        </h2>
        <p className="m-0 text-muted">{t("crystallize.pending.hint")}</p>
        {pending?.length === 0 && <p className="m-0 text-muted">{t("crystallize.pending.empty")}</p>}
        {pending?.map((r) => <PendingItem key={r.id} reflection={r} assistant={assistant} />)}
        {pending && pending.length > 0 && (
          <Link to="/profile/connector" className="inline-flex min-h-touch items-center self-start text-sm font-semibold text-action underline underline-offset-4">
            {t("crystallize.connectorTip")}
          </Link>
        )}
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
