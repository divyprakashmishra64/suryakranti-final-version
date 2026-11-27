"use client";

import { Square, Volume2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { localeFor, useI18n } from "@/lib/i18n";

let active: SpeechSynthesisUtterance | null = null;
const listeners = new Set<() => void>();

function setActive(utterance: SpeechSynthesisUtterance | null) {
  active = utterance;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function stop() {
  setActive(null);
  window.speechSynthesis?.cancel();
}

function speak(text: string, language: ReturnType<typeof localeFor>, rate: number, callbacks?: {
  onStart: (utterance: SpeechSynthesisUtterance) => void;
  onError: () => void;
}) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return null;
  stop();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = language;
  utterance.rate = rate;
  const voices = window.speechSynthesis.getVoices();
  utterance.voice = voices.find((voice) => voice.lang === language)
    ?? voices.find((voice) => voice.lang.startsWith(language.slice(0, 2))) ?? null;
  const finish = () => {
    if (active === utterance) setActive(null);
  };
  utterance.onend = finish;
  utterance.onerror = (event) => {
    if (active === utterance && event.error !== "canceled" && event.error !== "interrupted") callbacks?.onError();
    finish();
  };
  callbacks?.onStart(utterance);
  setActive(utterance);
  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function useSpokenText(text: string) {
  const { language, voiceSpeed } = useI18n();
  const owned = useRef<SpeechSynthesisUtterance | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const speaking = useSyncExternalStore(subscribe, () => active !== null && active === owned.current, () => false);

  useEffect(() => () => {
    if (active && active === owned.current) stop();
  }, [text, language]);

  function toggle() {
    if (speaking) {
      stop();
      return;
    }
    try {
      setUnavailable(false);
      if (!speak(text, localeFor(language), voiceSpeed, {
        onStart: (utterance) => { owned.current = utterance; },
        onError: () => setUnavailable(true),
      })) setUnavailable(true);
    } catch {
      stop();
      setUnavailable(true);
    }
  }

  return { speaking, unavailable, toggle };
}

export function ReadAloud() {
  const { t, language, voiceSpeed } = useI18n();
  const speaking = useSyncExternalStore(subscribe, () => !!active, () => false);
  const [unavailable, setUnavailable] = useState(false);
  const pathname = usePathname();

  useEffect(() => stop, [pathname, language]);

  function read() {
    const main = document.getElementById("main-content");
    const lines = main?.innerText.split("\n").map((line) => line.trim())
      .filter((line) => line && line !== t("voice.read") && line !== t("voice.stop")) ?? [];
    setUnavailable(!speak(lines.join(". "), localeFor(language), voiceSpeed));
  }

  return <div className="read-aloud" data-no-read>
    <button type="button" className="button button-quiet" onClick={speaking ? stop : read}>
      {speaking ? <Square aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
      {t(speaking ? "voice.stop" : "voice.read")}
    </button>
    {unavailable && <p role="status">{t("voice.unavailable")}</p>}
  </div>;
}

export function useReadAloud() {
  const { language, voice, voiceSpeed } = useI18n();
  return {
    announce(text: string) {
      if (!voice) return;
      speak(text, localeFor(language), voiceSpeed);
    },
  };
}
