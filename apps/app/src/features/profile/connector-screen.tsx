import { useTranslation } from "@geodo/i18n";
import { Button, Card } from "@geodo/ui";
import { CaretDown } from "@phosphor-icons/react";
import { useState } from "react";
import { Link } from "react-router";
import { SubpageHeader } from "../../components/settings";
import { getServerUrl } from "../auth/session";
import { useSyncState } from "../sync/sync-store";

const linkClass = "inline-flex min-h-touch items-center font-semibold text-action underline";

export function mcpUrl(serverUrl: string): string {
  return `${serverUrl.replace(/\/+$/, "")}/mcp`;
}

function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-2" aria-labelledby={id}>
      <h2 id={id} className="m-0 text-xl font-bold">
        {title}
      </h2>
      {children}
    </Card>
  );
}

/** Secondary information, closed until asked for. */
function More({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <CaretDown size={20} weight="bold" aria-hidden="true" className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <p className="m-0 px-5 pb-4 text-muted">{children}</p>
    </details>
  );
}

export function ConnectorScreen() {
  const { t } = useTranslation();
  const { signedIn } = useSyncState();
  const [message, setMessage] = useState("");
  const serverUrl = signedIn ? getServerUrl() : "";
  const url = serverUrl ? mcpUrl(serverUrl) : "";
  const steps = ["one", "two", "three", "four", "five"] as const;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(t("connector.url.copied"));
    } catch {
      setMessage(t("connector.url.copyFailed"));
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <SubpageHeader title={t("connector.title")} />

      <p className="m-0 px-1 text-muted">{t("connector.intro")}</p>

      {url ? (
        <>
          <Block id="cn-url" title={t("connector.url.label")}>
            <code className="break-all rounded-2xl bg-sunken p-3">{url}</code>
            <Button variant="soft" className="self-start" onClick={() => void copy()}>
              {t("connector.url.copy")}
            </Button>
            <p role="status" className="m-0 text-sm text-muted">
              {message}
            </p>
          </Block>
          <Block id="cn-steps" title={t("connector.steps.title")}>
            <ol className="m-0 flex list-decimal flex-col marker:font-bold marker:text-action gap-2 pl-6">
              {steps.map((s) => (
                <li key={s}>{t(`connector.steps.${s}`)}</li>
              ))}
            </ol>
          </Block>
          <Block id="cn-say" title={t("connector.say.title")}>
            <p className="m-0 rounded-2xl bg-sunken p-3 font-semibold">“{t("connector.say.phrase")}”</p>
            <p className="m-0 text-muted">{t("connector.say.body")}</p>
          </Block>
        </>
      ) : (
        <Card className="flex flex-col gap-2" role="status">
          <p className="m-0 text-muted">{t("connector.noServer.body")}</p>
          <Link to="/profile/account" className={linkClass}>
            {t("connector.noServer.link")}
          </Link>
        </Card>
      )}

      <Card className="divide-y divide-line p-0">
        <More title={t("connector.what.title")}>{t("connector.what.body")}</More>
        <More title={t("connector.chatgpt.title")}>{t("connector.chatgpt.body")}</More>
        <More title={t("connector.privacy.title")}>{t("connector.privacy.body")}</More>
      </Card>
    </section>
  );
}
