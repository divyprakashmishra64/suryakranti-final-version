"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { BigButton } from "@/components/BigButton";

type TicketDetector = new (options: { formats: string[] }) => {
  detect(image: HTMLVideoElement): Promise<{ rawValue: string }[]>;
};
const ticketPattern = /^[A-Z0-9][A-Z0-9_-]{3,79}$/i;

export function TicketScanner({ onRead }: { onRead: (value: string) => void }) {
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
        setMessage("Camera scanning isn't supported here. Enter the ticket code below.");
        setActive(false);
        return;
      }
      try {
        const detector = new Detector({ formats: ["qr_code", "code_128", "aztec", "pdf417"] });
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
            const code = results[0]?.rawValue.trim();
            if (code && ticketPattern.test(code)) {
              onRead(code.toUpperCase());
              setMessage("Ticket code captured.");
              setActive(false);
              return;
            }
            if (code) setMessage("Enter the ticket reference printed beneath the code.");
          } catch { /* Retry while the camera focuses. */ }
          timer = window.setTimeout(read, 220);
        }
        void read();
      } catch {
        if (disposed) return;
        setMessage("Camera access is unavailable. Enter the ticket code below.");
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
    <BigButton type="button" variant="secondary" onClick={() => { setMessage(""); setActive(!active); }}
      icon={active ? <X size={18} aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />}>
      {active ? "Close camera" : "Scan ticket with camera"}
    </BigButton>
    {active && <video ref={video} muted playsInline aria-label="Ticket scanner camera preview" />}
    {message && <p role="status">{message}</p>}
  </div>;
}
