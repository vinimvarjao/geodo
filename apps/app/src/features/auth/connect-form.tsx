import { useTranslation } from "@geodo/i18n";
import { Button } from "@geodo/ui";
import { useId, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { connect, detectServer, isBadCredentials, type ServerMode } from "./auth-service";
import { getServerUrl, normalizeServerUrl } from "./session";

const inputClass = "min-h-touch rounded-lg border border-line bg-bg px-3 font-normal text-fg";

function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <input id={id} {...props} className={inputClass} />
    </div>
  );
}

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
        <Field label={t("sync.serverUrl")} type="url" inputMode="url" autoComplete="url" value={url} onChange={(e) => setUrl(e.target.value)} />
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
      <Field label={t("sync.email")} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field
        label={t("sync.password")}
        type="password"
        autoComplete={setup ? "new-password" : "current-password"}
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {setup && <Field label={t("sync.confirmPassword")} type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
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
