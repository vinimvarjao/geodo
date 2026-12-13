import { useTranslation } from "@geodo/i18n";
import { Button } from "@geodo/ui";
import { useState, type FormEvent } from "react";
import { connect, detectServer, isBadCredentials, type ServerMode } from "./auth-service";
import { getServerUrl, normalizeServerUrl } from "./session";

const inputClass = "min-h-touch rounded-lg border border-line bg-bg px-3 font-normal text-fg";

type Step = { name: "url" } | { name: "credentials"; baseUrl: string; mode: ServerMode };

export function ConnectForm() {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>({ name: "url" });
  const [url, setUrl] = useState(getServerUrl);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function checkServer(e: FormEvent) {
    e.preventDefault();
    const baseUrl = normalizeServerUrl(url);
    if (!baseUrl) return setError(t("sync.invalidUrl"));
    setBusy(true);
    setError(undefined);
    const res = await detectServer(baseUrl);
    setBusy(false);
    if (!res.ok) return setError(t("sync.unreachable"));
    setUrl(baseUrl);
    setStep({ name: "credentials", baseUrl, mode: res.value });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step.name !== "credentials") return;
    if (step.mode === "setup") {
      if (password.length < 8) return setError(t("sync.passwordShort"));
      if (password !== confirm) return setError(t("sync.passwordMismatch"));
    }
    setBusy(true);
    setError(undefined);
    const res = await connect({ baseUrl: step.baseUrl, mode: step.mode, email: email.trim(), password });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.kind === "network" ? t("sync.unreachable") : isBadCredentials(res.error) ? t("sync.badCredentials") : t("sync.genericError"));
      return;
    }
    setPassword("");
    setConfirm("");
  }

  const errorBox = (
    <p role="alert" className="m-0 min-h-6 text-sm text-danger">
      {error}
    </p>
  );

  if (step.name === "url") {
    return (
      <form onSubmit={(e) => void checkServer(e)} className="flex flex-col gap-3" noValidate>
        <h3 className="m-0 text-lg font-bold">{t("sync.connectTitle")}</h3>
        <p className="m-0 text-muted">{t("sync.localOnly")}</p>
        <label className="flex flex-col gap-1 font-semibold">
          {t("sync.serverUrl")}
          <input type="url" inputMode="url" autoComplete="url" value={url} onChange={(e) => setUrl(e.target.value)} className={inputClass} />
        </label>
        {errorBox}
        <Button type="submit" disabled={busy}>
          {busy ? t("sync.checking") : t("sync.continue")}
        </Button>
      </form>
    );
  }

  const setup = step.mode === "setup";
  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
      <h3 className="m-0 text-lg font-bold">{setup ? t("sync.setupTitle") : t("sync.loginTitle")}</h3>
      <p className="m-0 text-sm text-muted">{setup ? t("sync.setupBody") : t("sync.server", { url: step.baseUrl })}</p>
      <label className="flex flex-col gap-1 font-semibold">
        {t("sync.email")}
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 font-semibold">
        {t("sync.password")}
        <input type="password" autoComplete={setup ? "new-password" : "current-password"} required value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
      </label>
      {setup && (
        <label className="flex flex-col gap-1 font-semibold">
          {t("sync.confirmPassword")}
          <input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
        </label>
      )}
      {errorBox}
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" onClick={() => { setStep({ name: "url" }); setError(undefined); }}>
          {t("sync.changeServer")}
        </Button>
        <Button type="submit" disabled={busy || !email || !password}>
          {setup ? t("sync.createAccount") : t("sync.login")}
        </Button>
      </div>
    </form>
  );
}
