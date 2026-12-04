"use client";

import Image from "next/image";
import { Accessibility, ArrowRight, AtSign, ChevronDown, KeyRound, Play, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { useI18n } from "@/lib/i18n";
import { AuthMethodForm, type AuthMethod } from "./auth/AuthMethodForm";
import { Card } from "./Card";
import { ReadAloud } from "./ReadAloud";
import { DemoPhoneForm } from "./rider/TripFlow";
import { StatusMessage } from "./Screen";
import { AuthPreview } from "./auth/AuthPreview";
import { BigButton } from "./BigButton";
import { auth } from "@/lib/services";
import type { AuthRole } from "@/lib/services/auth-gateway";
import { brand } from "@/lib/branding";
import "./auth/auth-screen.css";

const methods = [
  { id: "phone", Icon: Smartphone },
  { id: "email", Icon: AtSign },
  { id: "demo", Icon: Play },
] as const;
const legacyMethods = [...methods, { id: "apple", Icon: KeyRound }] as const;
const subscribeToHydration = () => () => {};

export function AuthScreen({ expired = false, legacy = false, initialRole = "rider", showcase, codeMethods, demoHref, openDemo = false, afterSignIn }: {
  expired?: boolean; legacy?: boolean; initialRole?: AuthRole; showcase: boolean; codeMethods: { phone: boolean; email: boolean };
  demoHref?: string; openDemo?: boolean;
  afterSignIn?: "/account-deletion";
}) {
  const { t, authAccessibility, setPreferences } = useI18n();
  const [method, setMethod] = useState<AuthMethod | "demo">(showcase && openDemo ? "demo" : "phone");
  const [role, setRole] = useState<AuthRole>(initialRole);
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState(false);
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const tabList = useRef<HTMLDivElement>(null);
  const choices = (legacy ? legacyMethods : methods).filter(({ id }) => showcase || id !== "demo");

  async function launchDemo() {
    if (launching || !interactive) return;
    setLaunching(true);
    setLaunchError(false);
    try {
      await auth.demoLogin(role);
      window.location.replace(role === "reviewer" ? "/home/executor" : "/home");
    } catch {
      setLaunchError(true);
      setLaunching(false);
    }
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = choices.length;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = (index - 1 + count) % count; break;
      case "ArrowRight": next = (index + 1) % count; break;
      case "Home": next = 0; break;
      case "End": next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    setMethod(choices[next].id);
    tabList.current?.querySelectorAll("button")[next]?.focus();
  }

  return <main id="main-content" tabIndex={-1} className="auth-screen" data-accessible={authAccessibility}>
    <div className="auth-layout">
      <Card as="section" className="auth-card" aria-labelledby="auth-heading">
        <header className="auth-header">
          <h1 id="auth-heading">{t("auth.title")}</h1>
          <p>{t(role === "rider" && !showcase ? "auth.commuterIntro" : "auth.workspaceIntro")}</p>
        </header>
        {expired && <StatusMessage>{t("trip.sessionExpired")}</StatusMessage>}
        <fieldset className="auth-role">
          <legend>Workspace</legend>
          {([["rider", "Public Commuter"], ["reviewer", "Station / ESG Executor"]] as const).map(([value, label]) => <label key={value}>
            <input className="sr-only" type="radio" name="auth-role" value={value} disabled={launching} checked={role === value}
              onChange={() => { setRole(value); setLaunchError(false); }} />
            <span>{label}</span>
          </label>)}
        </fieldset>
        {role === "reviewer" && <p className="auth-role-note">For UPMRCL supervisors and ACVA carbon auditors</p>}
        {showcase && legacy && role === "rider" && <details className="auth-demo">
          <summary>{t("auth.demo")} <ChevronDown size={18} aria-hidden="true" /></summary>
          <p className="muted">{t("trip.signInIntro")}</p>
          <DemoPhoneForm />
        </details>}
        <div className="auth-tabs" ref={tabList} role="tablist" aria-label={t("auth.methods")}>
          {choices.map(({ id, Icon }, index) => <button key={id} type="button"
            role="tab" id={`auth-tab-${id}`} aria-selected={method === id} aria-controls={`auth-panel-${id}`}
            tabIndex={method === id ? 0 : -1}
            onClick={() => setMethod(id)} onKeyDown={(event) => moveTab(event, index)}>
            <Icon size={17} aria-hidden="true" />
            <span>{id === "demo" ? "One-Click Demo" : t(`auth.${id}`)}</span>
          </button>)}
        </div>
        {choices.map(({ id }) => <div key={id}
          role="tabpanel" id={`auth-panel-${id}`} aria-labelledby={`auth-tab-${id}`} hidden={method !== id}>
          {method === id && (id === "demo" ? <div className="auth-form">
            <p className="muted">{role === "reviewer" ? "Review an example carbon batch, held trips, and station assistance requests." :
              "Plan a journey, log a showcase ticket, and try Sahayata without an account."}</p>
            <BigButton className="auth-submit" type="button" disabled={launching || !interactive} onClick={() => void launchDemo()}>
              {t(launching ? "trip.working" : "auth.continue")} <ArrowRight size={18} aria-hidden="true" />
            </BigButton>
            {launchError && <StatusMessage tone="error">{t("auth.error")}</StatusMessage>}
          </div> : <AuthMethodForm key={role} method={id} role={role} showcase={showcase}
            codeEnabled={id !== "apple" && codeMethods[id]} afterSignIn={afterSignIn} />)}
        </div>)}
        {!showcase && demoHref && <div className="auth-demo-entry">
          <a className="button button-secondary" href={demoHref} referrerPolicy="no-referrer">
            <Play size={18} aria-hidden="true" /> {t("auth.tryShowcase")}
          </a>
          <p>{t("auth.showcaseHint")}</p>
        </div>}
        <label className="auth-accessibility">
          <Accessibility size={22} aria-hidden="true" />
          <span>
            Sahayata Accessibility Mode
            <small id="auth-accessibility-hint">{t("auth.accessibilityHint")}</small>
          </span>
          <input type="checkbox" role="switch" aria-label={t("auth.accessibility")}
            aria-describedby="auth-accessibility-hint" checked={authAccessibility}
            onChange={(event) => setPreferences({ authAccessibility: event.currentTarget.checked })} />
        </label>
        {authAccessibility && <ReadAloud />}
        <Link className="auth-privacy" href="/privacy">Privacy &amp; data use</Link>
      </Card>
      <div className="auth-context">
        <figure className="auth-heritage">
          <Image src={brand.authPhoto} alt="Rumi Darwaza’s full sandstone gateway, dome and flanking minarets"
            width={1536} height={1024} sizes="(min-width: 900px) min(52vw, 680px), 100vw" />
          <figcaption>
            <strong>{t("auth.landmark")}</strong>
            <span aria-hidden="true">•</span>
            <span>Heart of Lucknow’s Heritage &amp; Future Transit</span>
          </figcaption>
        </figure>
        <AuthPreview />
      </div>
    </div>
  </main>;
}
