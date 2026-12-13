import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { SpeechRecognition as NativeSpeech } from "@capacitor-community/speech-recognition";
import { useCallback, useEffect, useRef, useState } from "react";

export type SpeechStatus = "idle" | "listening" | "stopped" | "denied" | "error";

interface WebRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type WebRecognitionCtor = new () => WebRecognition;

function webCtor(): WebRecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: WebRecognitionCtor; webkitSpeechRecognition?: WebRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const isNative = (): boolean => Capacitor.isNativePlatform();
export const isSpeechSupported = (): boolean => isNative() || webCtor() !== undefined;

export interface UseSpeech {
  supported: boolean;
  status: SpeechStatus;
  listening: boolean;
  /** Text recognized so far in the current session, not yet committed. */
  interim: string;
  /** Total seconds spent listening (across sessions of this hook). */
  seconds: number;
  toggle(): void;
  reset(): void;
}

/** Speech-to-text. `onCommit` receives the final transcript of each listening session. */
export function useSpeech(language: string, onCommit: (text: string) => void): UseSpeech {
  const [status, setStatus] = useState<SpeechStatus>("idle");
  const [interim, setInterim] = useState("");
  const [seconds, setSeconds] = useState(0);
  const latest = useRef("");
  const startedAt = useRef(0);
  const active = useRef(false);
  const web = useRef<WebRecognition | null>(null);
  const handles = useRef<PluginListenerHandle[]>([]);
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  const finish = useCallback((next: SpeechStatus) => {
    if (!active.current) return;
    active.current = false;
    setSeconds((s) => s + Math.round((Date.now() - startedAt.current) / 1000));
    const text = latest.current.trim();
    latest.current = "";
    setInterim("");
    if (text) commitRef.current(text);
    setStatus(next);
    for (const h of handles.current) void h.remove();
    handles.current = [];
  }, []);

  const startNative = useCallback(async () => {
    try {
      const perm = await NativeSpeech.requestPermissions();
      if (perm.speechRecognition !== "granted") return setStatus("denied");
      if (!(await NativeSpeech.available()).available) return setStatus("error");
      active.current = true;
      startedAt.current = Date.now();
      latest.current = "";
      setStatus("listening");
      handles.current.push(
        await NativeSpeech.addListener("partialResults", ({ matches }) => {
          latest.current = matches[0] ?? "";
          setInterim(latest.current);
        }),
        await NativeSpeech.addListener("listeningState", ({ status: s }) => {
          if (s === "stopped") finish("stopped");
        }),
      );
      await NativeSpeech.start({ language, partialResults: true, popup: false });
    } catch {
      if (active.current) finish("error");
      else setStatus("error");
    }
  }, [finish, language]);

  const startWeb = useCallback(() => {
    const Ctor = webCtor();
    if (!Ctor) return setStatus("error");
    const rec = new Ctor();
    rec.lang = language;
    rec.continuous = true;
    rec.interimResults = true;
    let finals = "";
    rec.onresult = (e) => {
      let partial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (!r) continue;
        const piece = r[0]?.transcript ?? "";
        if (r.isFinal) finals += `${piece} `;
        else partial += piece;
      }
      latest.current = finals + partial;
      setInterim(latest.current);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        active.current = false;
        setInterim("");
        setStatus("denied");
      } else if (e.error !== "no-speech" && e.error !== "aborted") finish("error");
    };
    rec.onend = () => finish("stopped");
    web.current = rec;
    active.current = true;
    startedAt.current = Date.now();
    latest.current = "";
    setStatus("listening");
    try {
      rec.start();
    } catch {
      finish("error");
    }
  }, [finish, language]);

  const toggle = useCallback(() => {
    if (active.current) {
      if (isNative()) void NativeSpeech.stop().finally(() => finish("stopped"));
      else web.current?.stop();
      return;
    }
    if (isNative()) void startNative();
    else startWeb();
  }, [finish, startNative, startWeb]);

  useEffect(
    () => () => {
      if (!active.current) return;
      active.current = false;
      if (isNative()) void NativeSpeech.stop();
      else web.current?.stop();
      for (const h of handles.current) void h.remove();
    },
    [],
  );

  return {
    supported: isSpeechSupported(),
    status,
    listening: status === "listening",
    interim,
    seconds,
    toggle,
    reset: () => setSeconds(0),
  };
}
