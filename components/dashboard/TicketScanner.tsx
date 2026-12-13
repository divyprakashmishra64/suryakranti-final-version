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

type ReadTicket = (video: HTMLVideoElement) => Promise<string[]>;

async function ticketReader(): Promise<ReadTicket> {
  const Detector = (window as Window & { BarcodeDetector?: TicketDetector }).BarcodeDetector;
  let native: ReadTicket | undefined;
  if (Detector) {
    try {
      const supported = await Detector.getSupportedFormats?.();
      const usable = supported ? formats.filter((format) => supported.includes(format)) : formats;
      // Keep native support for the additional barcode formats when available.
      if (usable.length) {
        const detector = new Detector({ formats: usable });
        native = async (video) => (await detector.detect(video)).map(({ rawValue }) => rawValue);
        if (usable.includes("qr_code")) return native;
      }
    } catch { /* This browser exposes the API but cannot create a QR reader. */ }
  }

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Camera frames cannot be read");
  const { default: decode } = await import("jsqr");
  return async (video) => {
    if (!video.videoWidth || !video.videoHeight) return [];
    const barcodes = await native?.(video).catch(() => []) ?? [];
    if (barcodes.some((code) => ticketPattern.test(code.trim()))) return barcodes;
    const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    context.drawImage(video, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    const result = decode(image.data, width, height);
    return result ? [...barcodes, result.data] : barcodes;
  };
}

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
      if (!element || !navigator.mediaDevices?.getUserMedia) {
        setMessage("trip.scannerUnsupported");
        setActive(false);
        return;
      }
      try {
        const detect = await ticketReader();
        if (disposed) return;
        const camera = await navigator.mediaDevices.getUserMedia({ video: {
          facingMode: { ideal: "environment" }, width: { ideal: 720 }, height: { ideal: 720 },
        }, audio: false });
        if (disposed) { camera.getTracks().forEach((track) => track.stop()); return; }
        stream = camera;
        element.srcObject = camera;
        await element.play();
        async function read() {
          if (disposed || !element) return;
          try {
            const results = await detect(element);
            if (disposed) return;
            const code = results.map((value) => value.trim()).find((value) => ticketPattern.test(value));
            if (code) {
              onRead(code.toUpperCase());
              setMessage("trip.scannerCaptured");
              setActive(false);
              return;
            }
            if (results.length) setMessage("trip.scannerReference");
          } catch { /* Retry while the camera focuses. */ }
          timer = window.setTimeout(read, 300);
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
