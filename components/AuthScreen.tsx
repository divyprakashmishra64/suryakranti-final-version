"use client";

import Image from "next/image";
import { Accessibility, AtSign, ChevronDown, KeyRound, MapPin, Smartphone } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "@/lib/i18n";
import { AuthMethodForm, type AuthMethod } from "./auth/AuthMethodForm";
import { Card } from "./Card";
import { ReadAloud } from "./ReadAloud";
import { DemoPhoneForm } from "./rider/TripFlow";
import { StatusMessage } from "./Screen";
import "./auth/auth-screen.css";

const methods = [
  { id: "phone", Icon: Smartphone },
  { id: "email", Icon: AtSign },
  { id: "apple", Icon: KeyRound },
] as const;

export function AuthScreen({ expired = false }: { expired?: boolean }) {
  const { t, authAccessibility, setPreferences } = useI18n();
  const [method, setMethod] = useState<AuthMethod>("phone");
  const tabList = useRef<HTMLDivElement>(null);

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = methods.length;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = (index - 1 + count) % count; break;
      case "ArrowRight": next = (index + 1) % count; break;
      case "Home": next = 0; break;
      case "End": next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    setMethod(methods[next].id);
    tabList.current?.querySelectorAll("button")[next]?.focus();
  }

  return <main id="main-content" tabIndex={-1} className="auth-screen" data-accessible={authAccessibility}>
    <div className="auth-layout">
      <figure className="auth-heritage">
        <Image src="/heritage/rumi-darwaza.webp" alt="" fill
          sizes="(min-width: 900px) 500px, 100vw" preload />
        <figcaption>
          <span className="auth-landmark">{t("auth.landmark")}</span>
          <span className="auth-location"><MapPin size={15} aria-hidden="true" /> {t("auth.location")}</span>
        </figcaption>
      </figure>
      <Card as="section" variant="glass" className="auth-card" aria-labelledby="auth-heading">
        <header className="auth-header">
          <h1 id="auth-heading">{t("auth.title")}</h1>
          <p>{t("auth.intro")}</p>
        </header>
        {expired && <StatusMessage>{t("trip.sessionExpired")}</StatusMessage>}
        <div className="auth-tabs" ref={tabList} role="tablist" aria-label={t("auth.methods")}>
          {methods.map(({ id, Icon }, index) => <button key={id} type="button"
            role="tab" id={`auth-tab-${id}`} aria-selected={method === id} aria-controls={`auth-panel-${id}`}
            tabIndex={method === id ? 0 : -1}
            onClick={() => setMethod(id)} onKeyDown={(event) => moveTab(event, index)}>
            <Icon size={17} aria-hidden="true" />
            <span>{t(`auth.${id}`)}</span>
          </button>)}
        </div>
        {methods.map(({ id }) => <div key={id}
          role="tabpanel" id={`auth-panel-${id}`} aria-labelledby={`auth-tab-${id}`} hidden={method !== id}>
          {method === id && <AuthMethodForm method={id} />}
        </div>)}
        <label className="auth-accessibility">
          <Accessibility size={22} aria-hidden="true" />
          <span>
            {t("auth.accessibility")}
            <small id="auth-accessibility-hint">{t("auth.accessibilityHint")}</small>
          </span>
          <input type="checkbox" role="switch" aria-label={t("auth.accessibility")}
            aria-describedby="auth-accessibility-hint" checked={authAccessibility}
            onChange={(event) => setPreferences({ authAccessibility: event.currentTarget.checked })} />
        </label>
        <details className="auth-demo">
          <summary>{t("auth.demo")} <ChevronDown size={18} aria-hidden="true" /></summary>
          <p className="muted">{t("trip.signInIntro")}</p>
          <DemoPhoneForm />
        </details>
        {authAccessibility && <ReadAloud />}
      </Card>
    </div>
  </main>;
}
