"use client";

import Link from "next/link";
import { AudioLines, Building2, ChevronRight, LogOut, PanelLeftClose, PanelLeftOpen, Settings, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { BigButton } from "@/components/BigButton";
import { ReadAloud } from "@/components/ReadAloud";
import { TopBar } from "@/components/TopBar";
import { SuryakrantiLogo } from "@/components/brand/SuryakrantiLogo";
import { useI18n } from "@/lib/i18n";
import { auth, type Session } from "@/lib/services";
import { riderLinks, useWorkspaceDestination } from "./workspace-links";
import "./workspace-navigation.css";

const executorLink = { id: "executor", href: "/executor", Icon: Building2 } as const;
const pageLabels: Record<string, string> = {
  "/dashboard/ride-connect": "rideConnect.title", "/dashboard/leaderboard": "dashboard.entry",
  "/settings": "nav.settings", "/notifications": "nav.notifications", "/station-map": "directory.title",
  "/trips": "trip.historyTitle", "/rewards": "nav.rewards", "/help": "nav.help",
  "/entry-recorded": "trip.entryTitle", "/exit": "trip.exitTitle", "/manual": "trip.manualTitle",
  "/redeem-result": "rewards.title", "/ending": "ending.title",
};

function Preferences() {
  const { t, language, setLanguage, sahayataAccessible, voice, setPreferences } = useI18n();
  return <div className="workspace-preferences">
    <label className="workspace-language">
      <span>{t("language.label")}</span>
      <select value={language} onChange={({ currentTarget: { value } }) => {
        if (value === "en" || value === "hi" || value === "awa") setLanguage(value);
      }}>
        <option value="en" lang="en">English</option>
        <option value="hi" lang="hi">हिन्दी</option>
        <option value="awa" lang="awa">अवधी</option>
      </select>
    </label>
    <button type="button" className="workspace-toggle" role="switch" aria-checked={sahayataAccessible}
      onClick={() => setPreferences({ sahayataAccessible: !sahayataAccessible })}>
      <span>{t("shell.accessible")}</span><span className="workspace-switch" aria-hidden="true" />
    </button>
    <button type="button" className="workspace-toggle" role="switch" aria-checked={voice}
      onClick={() => setPreferences({ voice: !voice })}>
      <span>{t("shell.preferences")}</span><span className="workspace-switch" aria-hidden="true" />
    </button>
  </div>;
}

function WorkspaceAccount({ session, otherSession, close }: { session: Session; otherSession: Session | null; close: () => void }) {
  const { t } = useI18n();
  const commuter = session.role === "rider";
  const role = t(commuter ? "shell.riderRole" : "shell.staffRole");
  const switchPath = commuter ? (otherSession ? executorLink.href : "/auth?role=executor") : (otherSession ? "/home" : "/auth");
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setFailed(false);
    try {
      await auth.logout(commuter ? "rider" : "staff");
      window.location.replace("/auth");
    } catch {
      setFailed(true);
      setSigningOut(false);
    }
  }

  return <section className="workspace-account" aria-label={t("shell.role")}>
    <div className="workspace-profile">
      <span className="workspace-avatar" aria-hidden="true">{Array.from(session.name.trim())[0]?.toLocaleUpperCase() || "S"}</span>
      <div><strong>{session.name}</strong><small>{commuter ? t("shell.redLine") : role}</small></div>
    </div>
    <div className="workspace-roles" role="group" aria-label={t("shell.role")}>
      <span className="workspace-role" aria-current="true">{role}</span>
      <Link href={switchPath} className="workspace-role-change" onNavigate={close}>
        {t(commuter ? "shell.staffRole" : "shell.riderRole")} <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </div>
    {!commuter && <BigButton href={executorLink.href} variant="secondary" onNavigate={close}>{t("shell.executor")}</BigButton>}
    <BigButton variant="quiet" icon={<LogOut size={18} aria-hidden="true" />} onClick={() => void signOut()} disabled={signingOut}>
      {t(signingOut ? "shell.signingOut" : "shell.signOut")}
    </BigButton>
    {failed && <p role="alert">{t("shell.signOutError")}</p>}
  </section>;
}

function Drawer({ panelRef, id, label, onClose, children }: {
  panelRef: RefObject<HTMLDialogElement | null>; id: string; label: string; onClose?: () => void; children: ReactNode;
}) {
  function backdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.currentTarget === event.target) panelRef.current?.close();
  }
  return <dialog ref={panelRef} id={id} className="workspace-drawer" aria-label={label} onClick={backdropClick} onClose={onClose}>
    <div className="workspace-drawer-surface">{children}</div>
  </dialog>;
}

export function LeftSidebar({ pathname, session, otherSession, onAssistant }: {
  pathname: string; session: Session; otherSession: Session | null; onAssistant: () => void;
}) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobile = useRef<HTMLDialogElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const commuter = session.role === "rider";
  const active = useWorkspaceDestination(pathname);
  const pageKey = pathname.startsWith("/trips/") ? "trip.detailTitle"
    : pathname.startsWith("/trip-result/") ? "trip.resultTitle" : pageLabels[pathname];
  const title = t(active ? `shell.${active}` : pageKey ?? "app.context");

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function closeOnDesktop() {
      if (desktop.matches) mobile.current?.close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function openMenu() {
    mobile.current?.showModal();
    setMobileOpen(true);
  }

  function openSettings() {
    mobile.current?.close();
    settings.current?.showModal();
  }

  function closeSettings() { settings.current?.close(); }

  function sidebar(isMobile: boolean) {
    const compact = !isMobile && collapsed;
    const links = commuter ? riderLinks : [...riderLinks, executorLink];
    return <>
      <div className="workspace-brand">
        <Link className="workspace-brand-link" href={commuter ? "/home" : executorLink.href} aria-label={t("app.name")}
          onClick={isMobile ? () => mobile.current?.close() : undefined}>
          <SuryakrantiLogo variant={compact ? "mark" : "lockup"} />
        </Link>
        <BigButton variant="quiet" className="workspace-icon-button"
          aria-label={t(isMobile ? "shell.close" : compact ? "shell.expand" : "shell.collapse")}
          title={t(isMobile ? "shell.close" : compact ? "shell.expand" : "shell.collapse")}
          onClick={isMobile ? () => mobile.current?.close() : () => setCollapsed(!collapsed)}
          icon={isMobile ? <X size={20} /> : compact ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />} />
      </div>
      <nav className="workspace-links" aria-label={t("shell.navigation")}>
        {links.map(({ id, href, Icon }) => <Link key={id} href={href} aria-label={t(`shell.${id}`)}
          title={compact ? t(`shell.${id}`) : undefined}
          aria-current={active === id ? (href.includes("#") && pathname === "/home" ? "location" : "page") : undefined}
          onClick={isMobile ? () => mobile.current?.close() : undefined}>
          <Icon size={20} aria-hidden="true" /><span>{t(`shell.${id}`)}</span>
        </Link>)}
      </nav>
      <div className="workspace-settings">
        <BigButton variant="quiet" className="workspace-settings-button" aria-haspopup="dialog" aria-controls="workspace-settings"
          aria-label={t("shell.settings")} title={compact ? t("shell.settings") : undefined}
          onClick={openSettings} icon={<Settings size={20} aria-hidden="true" />}>
          <span>{t("shell.settings")}</span><ChevronRight className="workspace-settings-arrow" size={16} aria-hidden="true" />
        </BigButton>
        {!compact && <Preferences />}
      </div>
    </>;
  }

  return <>
    <TopBar workspace={{ title, commuter, menuOpen: mobileOpen, onMenu: openMenu }} onAssistant={onAssistant} />
    <aside className="left-sidebar" data-collapsed={collapsed} aria-label={t("shell.navigation")}>{sidebar(false)}</aside>
    <Drawer panelRef={mobile} id="workspace-navigation" label={t("shell.navigation")} onClose={() => setMobileOpen(false)}>
      {sidebar(true)}
    </Drawer>
    <Drawer panelRef={settings} id="workspace-settings" label={t("shell.settings")}>
      <div className="workspace-settings-heading">
        <h2>{t("shell.settings")}</h2>
        <BigButton variant="quiet" className="workspace-icon-button" aria-label={t("shell.close")}
          onClick={closeSettings} icon={<X size={20} aria-hidden="true" />} />
      </div>
      <Preferences />
      <div className="workspace-voice-actions">
        <ReadAloud />
        <BigButton variant="secondary" onClick={() => { closeSettings(); onAssistant(); }}
          icon={<AudioLines size={18} aria-hidden="true" />}>{t("shell.ask")}</BigButton>
      </div>
      <WorkspaceAccount session={session} otherSession={otherSession} close={closeSettings} />
      {commuter && <BigButton href="/settings" variant="secondary" onClick={closeSettings}>{t("shell.fullSettings")}</BigButton>}
    </Drawer>
  </>;
}
