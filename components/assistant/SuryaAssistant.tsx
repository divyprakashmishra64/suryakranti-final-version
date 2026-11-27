"use client";

import Link from "next/link";
import { ArrowUpRight, AudioLines, Mic, Send, Square, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { assistantActions, assistantLanguages, isAssistantLanguage, localSuryaReply, type AssistantLanguage } from "@/lib/services/surya-intents";
import { useSuryaVoice } from "./use-surya-voice";
import "./surya-assistant.css";

type Turn = { question: string; text: string; language: AssistantLanguage; action: ReturnType<typeof localSuryaReply>["action"] };
type Mode = "local" | "cloud";
const labels = {
  close: "Close assistant", send: "Send", mic: "Start microphone", stop: "Stop listening",
  listening: "Listening…", starting: "Starting microphone…", working: "Transcribing…",
  unavailable: "I couldn’t hear that. Try again or type your question.",
  speechError: "This device couldn’t play the reply.",
};
const placeholders = {
  en: "Ask about your trip",
  hi: "अपनी यात्रा के बारे में पूछें",
  awa: "आपन सफर क बारे मा पूछा",
  hinglish: "Apne safar ke baare mein poochhein",
};

function AssistantPanel({ language, setLanguage, history, onReply, onClose }: {
  language: AssistantLanguage; setLanguage: (value: AssistantLanguage) => void;
  history: Turn[]; onReply: (turn: Turn) => void; onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>("local");
  const [entry, setEntry] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [configured, setConfigured] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController>(null);
  const playback = useRef<AbortController>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const utterance = useRef<SpeechSynthesisUtterance>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const busy = Boolean(pendingQuestion);
  const cloud = configured && mode === "cloud";

  useEffect(() => {
    const controller = new AbortController();
    const player = audio;
    const browserVoice = utterance;
    void fetch("/api/surya", { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((value) => { if (!controller.signal.aborted) setConfigured(value?.configured === true); }, () => {});
    return () => {
      controller.abort();
      request.current?.abort();
      playback.current?.abort();
      player.current?.pause();
      if (browserVoice.current) window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [history, pendingQuestion]);

  async function speak(text: string, replyLanguage: AssistantLanguage) {
    playback.current?.abort();
    const controller = new AbortController();
    playback.current = controller;
    const { signal } = controller;
    setNotice("");
    audio.current?.pause();
    if (utterance.current) window.speechSynthesis?.cancel();
    if (cloud) {
      try {
        const response = await fetch(`/api/surya?action=tts&lang=${replyLanguage}`, {
          method: "POST", body: text, signal, headers: { "Content-Type": "text/plain" },
        });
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
      next.lang = assistantLanguages[replyLanguage].locale;
      utterance.current = next;
      next.onend = () => { if (utterance.current === next) utterance.current = null; };
      next.onerror = (event) => {
        if (utterance.current !== next || signal.aborted) return;
        utterance.current = null;
        if (event.error !== "canceled" && event.error !== "interrupted") setNotice(labels.speechError);
      };
      window.speechSynthesis.speak(next);
    } catch { setNotice(labels.speechError); }
  }

  async function answer(question: string, read = false) {
    const prompt = question.trim().slice(0, 500);
    if (!prompt || busy || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPendingQuestion(prompt);
    setEntry("");
    setNotice("");
    const local = localSuryaReply(prompt, language, history.at(-1)?.question);
    let text = local.text;
    if (cloud) {
      try {
        const response = await fetch(`/api/surya?action=chat&lang=${language}`, {
          method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, history: history.slice(-3).map(({ question, text }) => ({ question, reply: text })) }),
        });
        if (!response.ok) throw new Error("Cloud unavailable");
        const data = await response.json();
        if (typeof data.text === "string" && data.text.trim()) text = data.text;
      } catch {
        if (!controller.signal.aborted) setNotice("Sarvam didn’t respond. This reply came from the local guide.");
      }
    }
    if (controller.signal.aborted) return;
    request.current = null;
    onReply({ question: prompt, text, action: local.action, language });
    setPendingQuestion("");
    if (read) void speak(text, language);
  }

  const voice = useSuryaVoice({ language, cloud, onTranscript: (text) => void answer(text, true),
    onCloudFailure: () => { setMode("local"); setNotice("Sarvam transcription was unavailable. Your next recording will use browser speech."); } });
  const listening = voice.status === "listening";
  const waiting = voice.status === "starting" || voice.status === "working";
  const locked = listening || waiting || busy;
  const voiceMessage = voice.status === "ready" ? "" : labels[voice.status];
  const contentLanguage = language === "hinglish" ? "hi-Latn" : language;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locked) void answer(entry);
  }

  return <div className="surya-panel">
    <header className="surya-header">
      <div className="surya-insignia"><AudioLines size={23} aria-hidden="true" /></div>
      <div><h2 id="surya-heading">Surya Sahayak</h2>
        <p>Ask about your Metro trip, station assistance or GoSmart top-ups.</p>
      </div>
      <button type="button" className="surya-close" aria-label={labels.close} onClick={onClose}><X size={21} aria-hidden="true" /></button>
    </header>
    <div className="surya-settings">
      {configured && <label className="check-row"><input type="checkbox" disabled={locked} checked={cloud}
        onChange={(event) => setMode(event.currentTarget.checked ? "cloud" : "local")} />
        <span>Use Sarvam for this conversation<small className="surya-dialect">Questions, recent replies and voice recordings you submit will be sent to Sarvam.</small></span>
      </label>}
      <fieldset disabled={locked} className="surya-options surya-languages">
        <legend>Reply language / भाषा</legend>
        {Object.entries(assistantLanguages).filter(([id]) => id !== "hinglish").map(([id, option]) => <label key={id}>
          <input type="radio" className="sr-only" name="surya-language" value={id} checked={id === language}
            onChange={(event) => { if (isAssistantLanguage(event.currentTarget.value)) setLanguage(event.currentTarget.value); }} />
          <span lang={id === "hinglish" ? "hi-Latn" : id}>{option.label}</span>
        </label>)}
      </fieldset>
      {language === "awa" && <p className="surya-dialect">Replies use your selected dialect. Speech uses the available Hindi voice.</p>}
    </div>
    <div className="surya-transcript" ref={transcript} role="log" aria-label="Conversation" aria-relevant="additions">
      <p className="surya-bubble" lang={contentLanguage}>
        {localSuryaReply("", language).text}
      </p>
      {history.map((turn, index) => <div className="surya-turn" key={index} lang={turn.language === "hinglish" ? "hi-Latn" : turn.language}>
        <p className="surya-user"><span className="sr-only" lang="en">You: </span>{turn.question}</p>
        <div className="surya-bubble">
          <p><span className="sr-only" lang="en">Surya Sahayak: </span>{turn.text}</p>
          <div className="surya-reply-actions">
            <button type="button" lang="en" onClick={() => void speak(turn.text, turn.language)}><Volume2 size={17} aria-hidden="true" /> Listen</button>
            {turn.action && <Link className="surya-card" href={turn.action.href} onClick={onClose}>
              {turn.action.action[turn.language]} <ArrowUpRight size={17} aria-hidden="true" /></Link>}
          </div>
        </div>
      </div>)}
      {pendingQuestion && <div className="surya-turn">
        <p className="surya-user">{pendingQuestion}</p><p className="surya-bubble" role="status">Finding your answer…</p>
      </div>}
    </div>
    <div className="surya-prompts" aria-label="Suggested questions">
      {assistantActions.map(({ id, prompt }) => <button type="button" key={id} disabled={locked}
        lang={contentLanguage} onClick={() => void answer(prompt[language])}>{prompt[language]}</button>)}
    </div>
    <form className="surya-form" onSubmit={submit}>
      <label htmlFor="surya-question" className="sr-only">Your question</label>
      <input id="surya-question" lang={contentLanguage} placeholder={placeholders[language]} value={entry} maxLength={500} onChange={(event) => setEntry(event.currentTarget.value)} />
      <button type="button" className="surya-mic" aria-label={listening ? labels.stop : labels.mic} aria-pressed={listening}
        disabled={waiting || busy} onClick={voice.toggle}>{listening ? <Square size={19} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}</button>
      <button type="submit" aria-label={labels.send} disabled={locked || !entry.trim()}><Send size={20} aria-hidden="true" /></button>
    </form>
    {(voiceMessage || notice) && <div className="surya-status" role="status">
      {listening && <span className="surya-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
      <span>{notice || voiceMessage}</span>
    </div>}
  </div>;
}

export function SuryaAssistant({ pathname, floating, open, setOpen }: {
  pathname: string; floating: boolean; open: boolean; setOpen: (open: boolean) => void;
}) {
  const [language, setLanguage] = useState<AssistantLanguage>("en");
  const [history, setHistory] = useState<Turn[]>([]);
  const [offset, setOffset] = useState(72);
  const bottom = floating ? offset : 12;
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const footer = document.querySelector(".bottom-nav-frame") ?? document.querySelector(".bottom-nav");
    if (!footer) return;
    const observer = new ResizeObserver(() => setOffset(Math.ceil(footer.getBoundingClientRect().height) + 12));
    observer.observe(footer);
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    const panel = dialog.current;
    if (open && panel && !panel.open) panel.showModal();
    if (!open && panel?.open) panel.close();
  }, [open]);

  return <div className="surya-assistant">
    {floating && <button type="button" className="surya-orb" aria-label="Open Surya Sahayak" aria-haspopup="dialog" aria-controls="surya-dialog"
      style={{ bottom }} onClick={() => setOpen(true)}><Mic size={24} aria-hidden="true" /></button>}
    <dialog id="surya-dialog" ref={dialog} className="surya-dialog" aria-labelledby="surya-heading" style={{ bottom, maxHeight: `calc(100dvh - ${bottom + 12}px)` }}
      onCancel={(event) => { event.preventDefault(); setOpen(false); }}>
      {open && <AssistantPanel language={language} setLanguage={setLanguage} history={history}
        onReply={(turn) => setHistory((current) => [...current, turn])} onClose={() => setOpen(false)} />}
    </dialog>
  </div>;
}
