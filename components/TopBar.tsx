"use client";

import Link from "next/link";
import { AudioLines, Bell, Menu } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { brand } from "@/lib/branding";
import { BigButton } from "./BigButton";
import { SuryakrantiLogo } from "./brand/SuryakrantiLogo";

export function TopBar({ splash = false, workspace, onAssistant }: {
  splash?: boolean;
  workspace?: { title: string; commuter: boolean; menuOpen: boolean; onMenu: () => void };
  onAssistant: () => void;
}) {
  const { t, notifications } = useI18n();
  return <header className={`topbar${workspace ? " workspace-header" : ""}${splash ? " splash-header" : ""}`}>
    <div className="topbar-inner">
      {workspace ? <div className="workspace-heading">
        <BigButton variant="quiet" className="workspace-menu" aria-label={t("shell.menu")} aria-haspopup="dialog"
          aria-controls="workspace-navigation" aria-expanded={workspace.menuOpen} onClick={workspace.onMenu}
          icon={<Menu size={23} aria-hidden="true" />} />
        <p className="workspace-page-title" title={workspace.title}>{workspace.title}</p>
      </div> : splash ? <span className="splash-city"><span lang="ur" dir="rtl">{brand.caption}</span><small>{t("app.city")}</small></span>
        : <Link href="/" className="wordmark" aria-label={t("app.name")}><SuryakrantiLogo variant="lockup" /></Link>}
      {!splash && <div className="topbar-links">
        <BigButton variant="quiet" className="topbar-sahayak" aria-haspopup="dialog" aria-controls="surya-dialog"
          onClick={onAssistant} icon={<AudioLines size={18} aria-hidden="true" />}>{t(workspace ? "shell.ask" : "nav.askSurya")}</BigButton>
        {workspace?.commuter && notifications && <BigButton href="/notifications" variant="quiet" className="topbar-notifications"
          aria-label={t("nav.notifications")} title={t("nav.notifications")} icon={<Bell size={20} aria-hidden="true" />}>
          <span>{t("nav.notifications")}</span>
        </BigButton>}
      </div>}
    </div>
  </header>;
}
