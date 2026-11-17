"use client";

import { RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import "./update-toast.css";

export function UpdateToast() {
  const { language } = useI18n();
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState<ServiceWorker | null>(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const workers = navigator.serviceWorker;
    let active = true;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;
    let checkedAt = 0;

    function checkWaiting() {
      if (active) setWaiting(workers.controller ? registration?.waiting ?? null : null);
    }
    function onInstalling() {
      installing?.removeEventListener("statechange", checkWaiting);
      installing = registration?.installing ?? null;
      installing?.addEventListener("statechange", checkWaiting);
      checkWaiting();
    }
    function check() {
      if (!registration || !navigator.onLine || document.visibilityState !== "visible" || Date.now() - checkedAt < 300_000) return;
      checkedAt = Date.now();
      void registration.update().catch(() => {});
    }

    void workers.register("/sw.js", { updateViaCache: "none" }).then((result) => {
      if (!active) return;
      registration = result;
      registration.addEventListener("updatefound", onInstalling);
      onInstalling();
      check();
    }, () => {});
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    workers.addEventListener("controllerchange", checkWaiting);
    const timer = window.setInterval(check, 300_000);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      workers.removeEventListener("controllerchange", checkWaiting);
      registration?.removeEventListener("updatefound", onInstalling);
      installing?.removeEventListener("statechange", checkWaiting);
      window.clearInterval(timer);
    };
  }, []);

  function apply() {
    if (!waiting || applying) return;
    const workers = navigator.serviceWorker;
    const reload = () => {
      window.clearTimeout(timeout);
      window.location.reload();
    };
    const timeout = window.setTimeout(() => {
      workers.removeEventListener("controllerchange", reload);
      setApplying(false);
    }, 10_000);
    workers.addEventListener("controllerchange", reload, { once: true });
    setApplying(true);
    waiting.postMessage({ type: "APPLY_UPDATE" });
  }

  if (!waiting || dismissed === waiting) return null;
  const label = language === "en" ? "Update available · Tap to refresh" : "अपडेट उपलब्ध · रीफ़्रेश करें";
  return <aside className="ota-toast" aria-label={label}>
    <span role="status" className="sr-only">{label}</span>
    <button type="button" onClick={apply} disabled={applying}><RefreshCw size={17} aria-hidden="true" />
      {applying ? (language === "en" ? "Refreshing…" : "रीफ़्रेश हो रहा है…") : label}
    </button>
    <button type="button" aria-label={language === "en" ? "Dismiss update" : "अपडेट बंद करें"} disabled={applying}
      onClick={() => setDismissed(waiting)}><X size={18} aria-hidden="true" /></button>
  </aside>;
}
