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
type Status = "ready" | "starting" | "listening" | "working" | "unavailable" | "timedOut";

export function useSuryaVoice({ language, cloud, onTranscript, onCloudFailure }: {
  language: AssistantLanguage; cloud: boolean; onTranscript: (text: string) => void; onCloudFailure: () => void;
}) {
  const [status, setStatus] = useState<Status>("ready");
  const stop = useRef<() => void>(null);
  const cancel = useRef<() => void>(null);
  useEffect(() => {
    function release() {
      const dispose = cancel.current;
      cancel.current = stop.current = null;
      dispose?.();
    }
    function onBackground() {
      if (document.visibilityState !== "hidden" || !cancel.current) return;
      release();
      setStatus("ready");
    }
    document.addEventListener("visibilitychange", onBackground);
    return () => {
      document.removeEventListener("visibilitychange", onBackground);
      release();
    };
  }, []);

  function discard() {
    const dispose = cancel.current;
    cancel.current = stop.current = null;
    dispose?.();
    setStatus("ready");
  }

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
        try { recognition.abort(); } catch { /* The browser already ended the recognition. */ }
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
    let sendRecording = false;
    const release = () => {
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    const dispose = () => {
      controller.abort();
      if (recorder) {
        recorder.onstop = recorder.ondataavailable = recorder.onerror = null;
        try { if (recorder.state !== "inactive") recorder.stop(); } catch { /* The device may already have stopped. */ }
      }
      release();
    };
    cancel.current = dispose;
    setStatus("starting");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted) { release(); return; }
      const capture = new MediaRecorder(stream);
      recorder = capture;
      const chunks: Blob[] = [];
      capture.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      capture.onerror = () => {
        if (cancel.current !== dispose) return;
        cancel.current = stop.current = null;
        dispose();
        setStatus("unavailable");
      };
      capture.onstop = async () => {
        release();
        stop.current = null;
        if (controller.signal.aborted) return;
        if (!sendRecording) {
          cancel.current = null;
          setStatus("unavailable");
          return;
        }
        setStatus("working");
        try {
          const audio = new Blob(chunks, { type: capture.mimeType.split(";")[0] });
          const response = await fetch(`/api/surya?action=stt&lang=${language}`, {
            method: "POST", body: audio, signal: controller.signal, headers: { "Content-Type": audio.type },
          });
          if (!response.ok) throw new Error("Transcription unavailable");
          const { text } = await response.json();
          if (!controller.signal.aborted) {
            const transcript = typeof text === "string" ? text.trim() : "";
            if (transcript) onTranscript(transcript);
            setStatus(transcript ? "ready" : "unavailable");
          }
        } catch {
          if (!controller.signal.aborted) {
            onCloudFailure();
            setStatus("unavailable");
          }
        } finally {
          if (cancel.current === dispose) cancel.current = null;
        }
      };
      stop.current = () => {
        if (capture.state !== "recording") return;
        sendRecording = true;
        window.clearTimeout(timer);
        capture.stop();
      };
      capture.start();
      setStatus("listening");
      timer = window.setTimeout(() => {
        if (cancel.current !== dispose) return;
        cancel.current = stop.current = null;
        dispose();
        setStatus("timedOut");
      }, 12_000);
    } catch {
      release();
      if (cancel.current === dispose) {
        cancel.current = stop.current = null;
        if (!controller.signal.aborted) setStatus("unavailable");
      }
    }
  }

  function toggle() {
    if (status === "listening" && stop.current) { stop.current(); return; }
    if (cancel.current || status === "starting" || status === "working") return;
    if (cloud && typeof navigator.mediaDevices?.getUserMedia === "function" && typeof MediaRecorder !== "undefined") void record();
    else browser();
  }

  return { status, toggle, discard };
}
