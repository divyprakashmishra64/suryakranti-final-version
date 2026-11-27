"use client";

import { useEffect, useRef, useState } from "react";
import { assistantLanguages, type AssistantLanguage } from "@/lib/services/surya-intents";

type Recognition = {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type Status = "ready" | "starting" | "listening" | "working" | "unavailable";

export function useSuryaVoice({ language, cloud, onTranscript, onCloudFailure }: {
  language: AssistantLanguage; cloud: boolean; onTranscript: (text: string) => void; onCloudFailure: () => void;
}) {
  const [status, setStatus] = useState<Status>("ready");
  const stop = useRef<() => void>(null);
  const cancel = useRef<() => void>(null);
  useEffect(() => () => cancel.current?.(), []);

  function browser() {
    const api = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Constructor = api.SpeechRecognition ?? api.webkitSpeechRecognition;
    if (!Constructor) { setStatus("unavailable"); return; }
    try {
      const recognition = new Constructor();
      recognition.lang = assistantLanguages[language].locale;
      recognition.onresult = ({ results }) => {
        const text = results[0]?.[0]?.transcript?.trim();
        if (text) onTranscript(text);
      };
      recognition.onerror = () => { setStatus("unavailable"); };
      recognition.onend = () => {
        cancel.current = stop.current = null;
        setStatus((current) => current === "unavailable" ? current : "ready");
      };
      cancel.current = () => {
        recognition.onresult = recognition.onerror = recognition.onend = null;
        recognition.abort();
      };
      stop.current = () => recognition.stop();
      recognition.start();
      setStatus("listening");
    } catch {
      cancel.current = stop.current = null;
      setStatus("unavailable");
    }
  }

  async function record() {
    const controller = new AbortController();
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let timer: number | undefined;
    const release = () => {
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    cancel.current = () => {
      controller.abort();
      if (recorder?.state === "recording") recorder.stop();
      release();
    };
    setStatus("starting");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted) { release(); return; }
      const capture = new MediaRecorder(stream);
      recorder = capture;
      const chunks: Blob[] = [];
      capture.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      capture.onstop = async () => {
        release();
        stop.current = null;
        if (controller.signal.aborted) return;
        setStatus("working");
        try {
          const audio = new Blob(chunks, { type: capture.mimeType.split(";")[0] });
          const response = await fetch(`/api/surya?action=stt&lang=${language}`, {
            method: "POST", body: audio, signal: controller.signal, headers: { "Content-Type": audio.type },
          });
          if (!response.ok) throw new Error("Transcription unavailable");
          const { text } = await response.json();
          if (!controller.signal.aborted && typeof text === "string" && text.trim()) onTranscript(text);
          if (!controller.signal.aborted) setStatus(text ? "ready" : "unavailable");
        } catch {
          if (!controller.signal.aborted) {
            onCloudFailure();
            setStatus("unavailable");
          }
        } finally {
          cancel.current = null;
        }
      };
      stop.current = () => { if (capture.state === "recording") capture.stop(); };
      capture.start();
      setStatus("listening");
      timer = window.setTimeout(() => stop.current?.(), 12_000);
    } catch {
      release();
      cancel.current = stop.current = null;
      if (!controller.signal.aborted) setStatus("unavailable");
    }
  }

  function toggle() {
    if (status === "listening") { stop.current?.(); return; }
    if (status === "starting" || status === "working") return;
    if (cloud && typeof navigator.mediaDevices?.getUserMedia === "function" && typeof MediaRecorder !== "undefined") void record();
    else browser();
  }

  return { status, toggle };
}
