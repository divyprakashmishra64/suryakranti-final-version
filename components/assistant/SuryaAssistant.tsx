"use client";

import Link from "next/link";
import { ArrowUpRight, Mic, Send, Sparkles, Square, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { assistantActions, localSuryaReply, type AssistantLanguage } from "@/lib/services/surya-intents";
import { useSuryaVoice } from "./use-surya-voice";
import "./surya-assistant.css";

const copy = {
  en: { intro: "Ask about your metro trip, station assistance, or wallet.", close: "Close assistant", question: "Your question",
    send: "Send", mic: "Start microphone", stop: "Stop listening", listen: "Listening…", connecting: "Starting microphone…",
    working: "Transcribing…", unavailable: "Voice input is unavailable. You can type your question.", reply: "Read reply aloud",
    replyUnavailable: "Spoken replies are unavailable on this device.", open: "Open", cloud: "Sarvam voice", local: "Browser voice" },
  hi: { intro: "मेट्रो, स्टेशन सहायता या वॉलेट के बारे में पूछें।", close: "सहायक बंद करें", question: "आपका सवाल",
    send: "भेजें", mic: "माइक चालू करें", stop: "सुनना बंद करें", listen: "सुन रहा है…", connecting: "माइक चालू हो रहा है…",
    working: "आवाज़ पढ़ रहा है…", unavailable: "आवाज़ उपलब्ध नहीं है। अपना सवाल लिखें।", reply: "जवाब सुनें",
    replyUnavailable: "इस डिवाइस पर आवाज़ में जवाब उपलब्ध नहीं है।", open: "खोलें", cloud: "Sarvam आवाज़", local: "ब्राउज़र आवाज़" },
} as const;

function AssistantPanel({ language, setLanguage, onClose }: {
  language: AssistantLanguage; setLanguage: (value: AssistantLanguage) => void; onClose: () => void;
}) {
  const labels = copy[language];
  const [entry, setEntry] = useState("");
  const [reply, setReply] = useState<ReturnType<typeof localSuryaReply>>();
  const [asked, setAsked] = useState("");
  const [cloud, setCloud] = useState(false);
  const [busy, setBusy] = useState(false);
  const [speechFailed, setSpeechFailed] = useState(false);
  const request = useRef<AbortController>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const utterance = useRef<SpeechSynthesisUtterance>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/surya", { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((value) => { if (value?.configured && !controller.signal.aborted) setCloud(true); }, () => {});
    return () => {
      controller.abort();
      request.current?.abort();
      audio.current?.pause();
      if (utterance.current) window.speechSynthesis?.cancel();
    };
  }, []);

  async function speak(text: string, signal: AbortSignal) {
    setSpeechFailed(false);
    audio.current?.pause();
    if (utterance.current) window.speechSynthesis?.cancel();
    if (cloud) {
      try {
        const response = await fetch(`/api/surya?action=tts&lang=${language}`, { method: "POST", body: text, signal });
        if (!response.ok) throw new Error("Audio unavailable");
        const { base64, mediaType } = await response.json();
        if (signal.aborted) return;
        if (typeof base64 !== "string" || !/^audio\/[a-z0-9.+-]+$/i.test(mediaType)) throw new Error("Invalid audio");
        const player = new Audio(`data:${mediaType};base64,${base64}`);
        audio.current = player;
        await player.play();
        return;
      } catch {
        if (signal.aborted) return;
      }
    }
    try {
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") throw new Error("Speech unavailable");
      const next = new SpeechSynthesisUtterance(text);
      next.lang = language === "hi" ? "hi-IN" : "en-IN";
      utterance.current = next;
      next.onend = () => { if (utterance.current === next) utterance.current = null; };
      next.onerror = (event) => {
        if (utterance.current !== next || signal.aborted) return;
        utterance.current = null;
        if (event.error !== "canceled" && event.error !== "interrupted") setSpeechFailed(true);
      };
      window.speechSynthesis.speak(next);
    } catch { setSpeechFailed(true); }
  }

  async function answer(question: string, read: boolean) {
    const prompt = question.trim().slice(0, 500);
    if (!prompt || busy) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setAsked(prompt);
    setEntry("");
    setReply(undefined);
    setBusy(true);
    setSpeechFailed(false);
    const local = localSuryaReply(prompt, language);
    let text: string = local.text;
    if (cloud) {
      try {
        const response = await fetch(`/api/surya?action=chat&lang=${language}`, { method: "POST", body: prompt, signal: controller.signal });
        if (response.ok) {
          const data = await response.json();
          if (typeof data.text === "string" && data.text.trim()) text = data.text;
        }
      } catch { /* Use the on-device intent result. */ }
    }
    if (controller.signal.aborted) return;
    setReply({ ...local, text });
    setBusy(false);
    if (read) void speak(text, controller.signal);
  }

  const voice = useSuryaVoice({ language, cloud, onTranscript: (text) => void answer(text, true), onCloudFailure: () => setCloud(false) });
  const listening = voice.status === "listening";
  const pending = voice.status === "starting" || voice.status === "working";
  const message = listening ? labels.listen : voice.status === "starting" ? labels.connecting
    : voice.status === "working" ? labels.working : voice.status === "unavailable" ? labels.unavailable : "";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void answer(entry, false);
  }

  return <div className="surya-panel">
    <header><div><h2 id="surya-heading">Surya Sahayak</h2><p>{labels.intro}</p></div>
      <button type="button" className="surya-close" aria-label={labels.close} onClick={onClose}><X size={22} aria-hidden="true" /></button>
    </header>
    <div className="surya-settings">
      <label className="sr-only" htmlFor="surya-language">Language / भाषा</label>
      <select id="surya-language" value={language} disabled={listening || pending || busy}
        onChange={(event) => setLanguage(event.currentTarget.value === "hi" ? "hi" : "en")}>
        <option value="en">English</option><option value="hi">हिन्दी (Hinglish)</option>
      </select>
      <span>{cloud ? labels.cloud : labels.local}</span>
    </div>
    <div className="surya-actions">
      {assistantActions.map((action) => <Link key={action.id} href={action.href} onClick={onClose}>{action[language]} <ArrowUpRight size={14} aria-hidden="true" /></Link>)}
    </div>
    {asked && <div className="surya-reply" aria-live="polite">
      <p className="surya-question">{asked}</p>
      {reply && <p>{reply.text}</p>}
      {reply?.action && <Link href={reply.action.href} onClick={onClose}>{labels.open} · {reply.action[language]}</Link>}
      {reply && <button type="button" onClick={() => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        void speak(reply.text, controller.signal);
      }}><Volume2 size={17} aria-hidden="true" /> {labels.reply}</button>}
      {speechFailed && <p role="status">{labels.replyUnavailable}</p>}
    </div>}
    <form className="surya-form" onSubmit={submit}>
      <label htmlFor="surya-question">{labels.question}</label>
      <div>
        <input id="surya-question" value={entry} maxLength={500} onChange={(event) => setEntry(event.currentTarget.value)} />
        <button type="button" className="surya-mic" aria-label={listening ? labels.stop : labels.mic}
          disabled={pending || busy} onClick={voice.toggle}>{listening ? <Square size={20} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}</button>
        <button type="submit" aria-label={labels.send} disabled={busy || listening || pending || !entry.trim()}><Send size={20} aria-hidden="true" /></button>
      </div>
    </form>
    {message && <div className="surya-status" role="status">
      {listening && <span className="surya-wave" aria-hidden="true"><i /><i /><i /><i /></span>}{message}
    </div>}
  </div>;
}

export function SuryaAssistant({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<AssistantLanguage>("en");
  const [offset, setOffset] = useState(72);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const footer = document.querySelector(".bottom-nav-frame") ?? document.querySelector(".bottom-nav");
    if (!footer) return;
    const observer = new ResizeObserver(() => setOffset(Math.ceil(footer.getBoundingClientRect().height) + 10));
    observer.observe(footer);
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    const panel = dialog.current;
    if (open && panel && !panel.open) panel.showModal();
  }, [open]);

  return <div className="surya-assistant">
    <button type="button" className="surya-orb" aria-label="Open Surya Sahayak" aria-haspopup="dialog"
      style={{ bottom: offset }} onClick={() => setOpen(true)}><Mic size={23} aria-hidden="true" /><Sparkles size={15} aria-hidden="true" /></button>
    <dialog ref={dialog} className="surya-dialog" aria-labelledby="surya-heading" style={{ bottom: offset, maxHeight: `calc(100dvh - ${offset + 12}px)` }}
      onClose={() => setOpen(false)}>
      {open && <AssistantPanel language={language} setLanguage={setLanguage} onClose={() => dialog.current?.close()} />}
    </dialog>
  </div>;
}
