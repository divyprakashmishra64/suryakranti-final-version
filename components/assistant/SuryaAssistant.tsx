"use client";

import Link from "next/link";
import { ArrowUpRight, AudioLines, Mic, Send, Square, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n";
import { assistantActions, assistantLanguages, isAssistantLanguage, localSuryaReply, type AssistantLanguage, type SuryaExchange } from "@/lib/services/surya-intents";
import { useSuryaVoice } from "./use-surya-voice";
import "./surya-assistant.css";

type Turn = { question: string; text: string; language: AssistantLanguage; action: ReturnType<typeof localSuryaReply>["action"] };
type Mode = "local" | "cloud";
const labels = {
  en: {
    name: "Surya Sahayak", intro: "Plan a Metro trip, find station assistance or look up chargers.", open: "Open Surya Sahayak",
    close: "Close assistant", send: "Send question", mic: "Start microphone", stop: "Finish listening", cancel: "Cancel voice input",
    listening: "Listening…", starting: "Starting microphone…", working: "Transcribing…", timedOut: "Recording ended after 12 seconds. Tap the mic to try again.",
    unavailable: "Voice input is unavailable. Try again or type your question.", speechError: "This device couldn’t play the reply.",
    field: "Your question", placeholder: "Ask about your trip", options: "Reply language", conversation: "Conversation",
    you: "You", listen: "Listen", stopReply: "Stop reading", pending: "Finding your answer…", prompts: "Suggested questions", more: "More topics",
    review: "Review the transcript before sending.", browser: "Your browser may process speech online. You can also type.",
    dialect: "Awadhi replies use the Hindi voice available on this device.",
    cloud: "Use Sarvam for this conversation", consent: "Sarvam receives the questions you send in this cloud session. Press Finish listening to send a recording for transcription.",
    cloudError: "Sarvam didn’t respond. This reply came from the local guide.",
    cloudVoiceError: "Sarvam transcription was unavailable. You can type your question or try browser speech.",
  },
  hi: {
    name: "सूर्य सहायक", intro: "मेट्रो यात्रा की योजना बनाएँ, स्टेशन सहायता या चार्जर खोजें।", open: "सूर्य सहायक खोलें",
    close: "सहायक बंद करें", send: "सवाल भेजें", mic: "माइक्रोफ़ोन चालू करें", stop: "बोलना पूरा करें", cancel: "आवाज़ वाला सवाल रद्द करें",
    listening: "सुन रहा हूँ…", starting: "माइक्रोफ़ोन चालू हो रहा है…", working: "आवाज़ को लिख रहा हूँ…", timedOut: "रिकॉर्डिंग 12 सेकंड बाद बंद हो गई। फिर कोशिश करने के लिए माइक दबाएँ।",
    unavailable: "आवाज़ की सुविधा उपलब्ध नहीं है। फिर कोशिश करें या सवाल लिखें।", speechError: "इस डिवाइस पर जवाब नहीं चल सका।",
    field: "आपका सवाल", placeholder: "अपनी यात्रा के बारे में पूछें", options: "जवाब की भाषा", conversation: "बातचीत",
    you: "आप", listen: "सुनें", stopReply: "पढ़ना रोकें", pending: "जवाब ढूँढ रहा हूँ…", prompts: "सुझाए गए सवाल", more: "और विषय",
    review: "भेजने से पहले लिखे हुए सवाल को जाँच लें।", browser: "आपका ब्राउज़र आवाज़ को ऑनलाइन संसाधित कर सकता है। आप सवाल लिख भी सकते हैं।",
    dialect: "अवधी के जवाब इस डिवाइस पर उपलब्ध हिन्दी आवाज़ में सुनाए जाते हैं।",
    cloud: "इस बातचीत में सर्वम का इस्तेमाल करें", consent: "इस क्लाउड सत्र में भेजे सवाल सर्वम को जाते हैं। रिकॉर्डिंग को लिखने के लिए ‘बोलना पूरा करें’ दबाएँ।",
    cloudError: "सर्वम से जवाब नहीं मिला। यह जवाब ऐप की स्थानीय जानकारी से है।",
    cloudVoiceError: "सर्वम आवाज़ को लिख नहीं सका। सवाल लिखें या अपने ब्राउज़र की आवाज़ सुविधा इस्तेमाल करें।",
  },
  awa: {
    name: "सूर्य सहायक", intro: "मेट्रो सफर क रस्ता बनावा, स्टेशन क मदद या चार्जर खोजा।", open: "सूर्य सहायक खोला",
    close: "सहायक बंद करा", send: "सवाल भेजा", mic: "माइक चालू करा", stop: "बोलना पूरा करा", cancel: "बोला गवा सवाल रद्द करा",
    listening: "सुनत हई…", starting: "माइक चालू होत अहै…", working: "आवाज लिखा जात अहै…", timedOut: "12 सेकंड बाद रिकॉर्डिंग बंद होइ गइ। फेर माइक दबावा।",
    unavailable: "आवाज क सुविधा नाहीं चलत। फेर कोशिश करा या सवाल लिखा।", speechError: "एहि डिवाइस पर जवाब बजि नाहीं सका।",
    field: "आपन सवाल", placeholder: "आपन सफर क बारे मा पूछा", options: "जवाब क भाषा", conversation: "बातचीत",
    you: "आप", listen: "सुना", stopReply: "पढ़ब रोका", pending: "जवाब खोजित हई…", prompts: "सुझाए सवाल", more: "अउर विषय",
    review: "भेजै से पहिले लिखा सवाल देख ल्या।", browser: "आपन ब्राउज़र आवाज ऑनलाइन समझि सकत अहै। सवाल लिखौ सका जात अहै।",
    dialect: "अवधी क जवाब डिवाइस पर मिली हिन्दी आवाज मा सुनाई।",
    cloud: "एहि बातचीत मा सर्वम लगावा", consent: "एहि क्लाउड सत्र मा भेजा सवाल सर्वम का जइहैं। रिकॉर्डिंग लिखावै खातिर ‘बोलना पूरा करा’ दबावा।",
    cloudError: "सर्वम से जवाब नाहीं आवा। ई जवाब ऐप क अपनी जानकारी से अहै।",
    cloudVoiceError: "सर्वम आवाज लिखि नाहीं सका। सवाल लिखा या ब्राउज़र क आवाज सुविधा लगावा।",
  },
};
const languageTag = (language: AssistantLanguage) => language === "hinglish" ? "hi-Latn" : language;
const copy = (language: AssistantLanguage) => labels[language === "hinglish" ? "en" : language];
const featured = new Set(["metro", "charbagh", "journey", "ev"]);

function AssistantPanel({ language, setLanguage, history, onReply, onClose }: {
  language: AssistantLanguage; setLanguage: (value: AssistantLanguage) => void;
  history: Turn[]; onReply: (turn: Turn) => void; onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>("local");
  const [entry, setEntry] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [configured, setConfigured] = useState(false);
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState<number>();
  const request = useRef<AbortController>(null);
  const playback = useRef<AbortController>(null);
  const cloudHistory = useRef<SuryaExchange[]>([]);
  const audio = useRef<HTMLAudioElement>(null);
  const utterance = useRef<SpeechSynthesisUtterance>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const busy = Boolean(pendingQuestion);
  const cloud = configured && mode === "cloud";
  const label = copy(language);
  const contentLanguage = languageTag(language);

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

  function stopReading() {
    playback.current?.abort();
    audio.current?.pause();
    audio.current = null;
    if (utterance.current) window.speechSynthesis?.cancel();
    utterance.current = null;
    setReading(undefined);
  }

  async function speak({ text, language: replyLanguage }: Turn, index: number) {
    stopReading();
    if (reading === index) return;
    const controller = new AbortController();
    playback.current = controller;
    const { signal } = controller;
    setNotice("");
    setReading(index);
    const finish = () => { if (!signal.aborted) setReading(undefined); };
    if (cloud) {
      try {
        const response = await fetch(`/api/surya?action=tts&lang=${replyLanguage}`, {
          method: "POST", body: text, signal, headers: { "Content-Type": "text/plain" },
        });
        if (!response.ok) throw new Error("Audio unavailable");
        const { base64, mediaType } = await response.json();
        if (signal.aborted) return;
        if (typeof base64 !== "string" || base64.length > 2_000_000 || !/^audio\/[a-z0-9.+-]+$/i.test(mediaType)) throw new Error("Invalid audio");
        const player = new Audio(`data:${mediaType};base64,${base64}`);
        audio.current = player;
        player.onended = finish;
        player.onerror = () => { if (!signal.aborted) setNotice(label.speechError); finish(); };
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
      next.onend = () => { if (utterance.current === next) { utterance.current = null; finish(); } };
      next.onerror = (event) => {
        if (utterance.current !== next || signal.aborted) return;
        utterance.current = null;
        finish();
        if (event.error !== "canceled" && event.error !== "interrupted") setNotice(label.speechError);
      };
      window.speechSynthesis.speak(next);
    } catch { finish(); setNotice(label.speechError); }
  }

  async function answer(question: string) {
    const prompt = question.trim().slice(0, 500);
    if (!prompt || busy || request.current) return;
    stopReading();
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
          body: JSON.stringify({ prompt, history: cloudHistory.current }),
        });
        if (!response.ok) throw new Error("Cloud unavailable");
        const data = await response.json();
        if (typeof data.text === "string" && data.text.trim()) {
          text = data.text.trim().slice(0, 800);
          cloudHistory.current = [...cloudHistory.current, { question: prompt, reply: text }].slice(-3);
        }
      } catch {
        if (!controller.signal.aborted) setNotice(label.cloudError);
      }
    }
    if (controller.signal.aborted) return;
    request.current = null;
    onReply({ question: prompt, text, action: local.action, language });
    setPendingQuestion("");
  }

  const voice = useSuryaVoice({ language, cloud, onTranscript: (text) => {
    setEntry(text.slice(0, 500));
    setNotice(label.review);
    input.current?.focus();
  }, onCloudFailure: () => { setMode("local"); setNotice(label.cloudVoiceError); } });
  const listening = voice.status === "listening";
  const waiting = voice.status === "starting" || voice.status === "working";
  const locked = listening || waiting || busy;
  const voiceMessage = voice.status === "ready" ? "" : label[voice.status];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locked) void answer(entry);
  }

  const promptButton = ({ id, prompt }: (typeof assistantActions)[number]) => <button type="button" key={id} disabled={locked}
    onClick={() => void answer(prompt[language])}>{prompt[language]}</button>;

  return <div className="surya-panel" lang={contentLanguage}>
    <header className="surya-header">
      <div className="surya-insignia"><AudioLines size={23} aria-hidden="true" /></div>
      <div><h2 id="surya-heading">{label.name}</h2>
        <p>{label.intro}</p>
      </div>
      <button type="button" className="surya-close" aria-label={label.close} onClick={onClose}><X size={21} aria-hidden="true" /></button>
    </header>
    <div className="surya-settings">
      {configured && <label className="surya-cloud-option"><input type="checkbox" disabled={locked} checked={cloud}
        onChange={(event) => {
          cloudHistory.current = [];
          stopReading();
          setMode(event.currentTarget.checked ? "cloud" : "local");
        }} />
        <span>{label.cloud}<small className="surya-dialect">{label.consent}</small></span>
      </label>}
      <fieldset disabled={locked} className="surya-options surya-languages">
        <legend>{label.options}</legend>
        {Object.entries(assistantLanguages).filter(([id]) => id !== "hinglish").map(([id, option]) => <label key={id}>
          <input type="radio" className="sr-only" name="surya-language" value={id} checked={id === language}
            onChange={(event) => { if (isAssistantLanguage(event.currentTarget.value)) setLanguage(event.currentTarget.value); }} />
          <span lang={id}>{option.label}</span>
        </label>)}
      </fieldset>
      {language === "awa" && <p className="surya-dialect">{label.dialect}</p>}
    </div>
    <div className="surya-transcript" ref={transcript} role="log" aria-label={label.conversation} aria-relevant="additions">
      <p className="surya-bubble" lang={contentLanguage}>
        {localSuryaReply("", language).text}
      </p>
      {history.map((turn, index) => <div className="surya-turn" key={index} lang={languageTag(turn.language)}>
        <p className="surya-user"><span className="sr-only">{copy(turn.language).you}: </span>{turn.question}</p>
        <div className="surya-bubble">
          <p><span className="sr-only">{copy(turn.language).name}: </span>{turn.text}</p>
          <div className="surya-reply-actions">
            <button type="button" disabled={locked} onClick={() => void speak(turn, index)}>
              {reading === index ? <Square size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}
              {reading === index ? copy(turn.language).stopReply : copy(turn.language).listen}
            </button>
            {turn.action && <Link className="surya-card" href={turn.action.href} onClick={onClose}>
              {turn.action.action[turn.language]} <ArrowUpRight size={17} aria-hidden="true" /></Link>}
          </div>
        </div>
      </div>)}
      {pendingQuestion && <div className="surya-turn">
        <p className="surya-user">{pendingQuestion}</p><p className="surya-bubble" role="status">{label.pending}</p>
      </div>}
    </div>
    <div className="surya-prompts" role="group" aria-label={label.prompts}>
      {assistantActions.filter(({ id }) => featured.has(id)).map(promptButton)}
    </div>
    <details className="surya-more">
      <summary>{label.more}</summary>
      <div className="surya-prompts">{assistantActions.filter(({ id }) => !featured.has(id)).map(promptButton)}</div>
    </details>
    <form className="surya-form" onSubmit={submit}>
      <label htmlFor="surya-question" className="sr-only">{label.field}</label>
      <input id="surya-question" ref={input} placeholder={label.placeholder} value={entry} maxLength={500}
        onChange={(event) => setEntry(event.currentTarget.value)} />
      <button type="button" className="surya-mic" aria-label={listening ? label.stop : label.mic} aria-pressed={listening}
        aria-describedby={cloud ? undefined : "surya-voice-privacy"}
        disabled={waiting || busy} onClick={() => { setNotice(""); stopReading(); voice.toggle(); }}>
        {listening ? <Square size={19} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
      </button>
      <button type="submit" aria-label={label.send} disabled={locked || !entry.trim()}><Send size={20} aria-hidden="true" /></button>
    </form>
    {!cloud && <p className="surya-dialect" id="surya-voice-privacy">{label.browser}</p>}
    <div className="surya-status-row">
      <div className="surya-status" role="status">
        {listening && <span className="surya-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
        <span>{voiceMessage && voice.status !== "unavailable" ? voiceMessage : notice || voiceMessage}</span>
      </div>
      {(listening || waiting) && <button className="surya-cancel" type="button" onClick={() => { voice.discard(); setNotice(""); }}>
        {label.cancel}
      </button>}
    </div>
  </div>;
}

export function SuryaAssistant({ pathname, floating, open, setOpen }: {
  pathname: string; floating: boolean; open: boolean; setOpen: (open: boolean) => void;
}) {
  const { language: appLanguage } = useI18n();
  const [replyLanguage, setLanguage] = useState<AssistantLanguage>();
  const language = replyLanguage ?? appLanguage;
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
    {floating && <button type="button" className="surya-orb" aria-label={copy(appLanguage).open} aria-haspopup="dialog" aria-controls="surya-dialog"
      style={{ bottom }} onClick={() => setOpen(true)}><Mic size={24} aria-hidden="true" /></button>}
    <dialog id="surya-dialog" ref={dialog} className="surya-dialog" aria-labelledby="surya-heading" style={{ bottom, maxHeight: `calc(100dvh - ${bottom + 12}px)` }}
      onCancel={(event) => { event.preventDefault(); setOpen(false); }}>
      {open && <AssistantPanel language={language} setLanguage={setLanguage} history={history}
        onReply={(turn) => setHistory((current) => [...current, turn])} onClose={() => setOpen(false)} />}
    </dialog>
  </div>;
}
