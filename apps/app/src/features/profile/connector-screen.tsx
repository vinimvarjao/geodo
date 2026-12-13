import { useTranslation } from "@geodo/i18n";
import { Button, Card } from "@geodo/ui";
import { useState } from "react";
import { Link } from "react-router";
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
      <Link to="/profile" className={`${linkClass} self-start`}>
        {t("connector.back")}
      </Link>
      <h1 className="text-3xl font-bold">{t("connector.title")}</h1>

      <Block id="cn-what" title={t("connector.what.title")}>
        <p className="m-0 text-muted">{t("connector.what.body")}</p>
      </Block>

      {url ? (
        <Block id="cn-url" title={t("connector.url.label")}>
          <code className="break-all rounded-2xl bg-sunken p-3">{url}</code>
          <Button variant="soft" className="self-start" onClick={() => void copy()}>
            {t("connector.url.copy")}
          </Button>
          <p role="status" className="m-0 min-h-6 text-sm text-muted">
            {message}
          </p>
        </Block>
      ) : (
        <Card className="flex flex-col gap-2" role="status">
          <p className="m-0 text-muted">{t("connector.noServer.body")}</p>
          <Link to="/profile#profile-account" className={linkClass}>
            {t("connector.noServer.link")}
          </Link>
        </Card>
      )}

      <Block id="cn-steps" title={t("connector.steps.title")}>
        <ol className="m-0 flex flex-col gap-2 pl-6">
          {steps.map((s) => (
            <li key={s}>{t(`connector.steps.${s}`)}</li>
          ))}
        </ol>
      </Block>

      <Block id="cn-say" title={t("connector.say.title")}>
        <p className="m-0 rounded-2xl bg-sunken p-3 font-semibold">“{t("connector.say.phrase")}”</p>
        <p className="m-0 text-muted">{t("connector.say.body")}</p>
      </Block>

      <Block id="cn-chatgpt" title={t("connector.chatgpt.title")}>
        <p className="m-0 text-muted">{t("connector.chatgpt.body")}</p>
      </Block>

      <Block id="cn-privacy" title={t("connector.privacy.title")}>
        <p className="m-0 text-muted">{t("connector.privacy.body")}</p>
      </Block>
    </section>
  );
}
