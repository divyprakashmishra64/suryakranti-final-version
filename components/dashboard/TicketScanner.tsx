"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { BigButton } from "@/components/BigButton";
import { useI18n } from "@/lib/i18n";

type TicketDetector = {
  new (options: { formats: string[] }): { detect(image: HTMLVideoElement): Promise<{ rawValue: string }[]> };
  getSupportedFormats?(): Promise<string[]>;
};
const formats = ["qr_code", "code_128", "aztec", "pdf417"];
const ticketPattern = /^[A-Z0-9][A-Z0-9_-]{3,79}$/i;

export function TicketScanner({ onRead }: { onRead: (value: string) => void }) {
  const { t } = useI18n();
  const preview = useId();
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const element = video.current;

    async function open() {
      const Detector = (window as Window & { BarcodeDetector?: TicketDetector }).BarcodeDetector;
      if (!element || !Detector || !navigator.mediaDevices?.getUserMedia) {
        setMessage("trip.scannerUnsupported");
        setActive(false);
        return;
      }
      try {
        const supported = await Detector.getSupportedFormats?.();
        if (disposed) return;
        const usable = supported ? formats.filter((format) => supported.includes(format)) : formats;
        if (!usable.length) {
          setMessage("trip.scannerUnsupported");
          setActive(false);
          return;
        }
        const detector = new Detector({ formats: usable });
        const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (disposed) { camera.getTracks().forEach((track) => track.stop()); return; }
        stream = camera;
        element.srcObject = camera;
        await element.play();
        async function read() {
          if (disposed || !element) return;
          try {
            const results = await detector.detect(element);
            if (disposed) return;
            const code = results.map(({ rawValue }) => rawValue.trim()).find((value) => ticketPattern.test(value));
            if (code) {
              onRead(code.toUpperCase());
              setMessage("trip.scannerCaptured");
              setActive(false);
              return;
            }
            if (results.length) setMessage("trip.scannerReference");
          } catch { /* Retry while the camera focuses. */ }
          timer = window.setTimeout(read, 220);
        }
        void read();
      } catch {
        if (disposed) return;
        setMessage("trip.scannerUnavailable");
        setActive(false);
      }
    }

    void open();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (element) element.srcObject = null;
    };
  }, [active, onRead]);

  return <div className="ticket-scanner">
    <BigButton type="button" variant="secondary" aria-expanded={active} aria-controls={active ? preview : undefined}
      onClick={() => { setMessage(""); setActive(!active); }}
      icon={active ? <X size={18} aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />}>
      {t(active ? "trip.scannerClose" : "trip.scannerOpen")}
    </BigButton>
    {active && <video id={preview} ref={video} muted playsInline aria-label={t("trip.scannerPreview")} />}
    <p role="status" className={message ? undefined : "sr-only"}>{message && t(message)}</p>
  </div>;
}
