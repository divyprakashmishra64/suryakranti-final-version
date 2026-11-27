"use client";

import Link from "next/link";
import { AudioLines, Bell, Settings, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { BigButton } from "./BigButton";
import { SuryakrantiLogo } from "./brand/SuryakrantiLogo";

export function TopBar({ rider, staff, splash, onAssistant }: {
  rider: boolean; staff: boolean; splash: boolean; onAssistant: () => void;
}) {
  const { t, notifications } = useI18n();
  return <header className="topbar">
    <div className="topbar-inner">
      <Link href={rider ? "/home" : "/"} className="wordmark" aria-label={t("app.name")}><SuryakrantiLogo variant="lockup" /></Link>
      {!splash && <nav className="topbar-links" aria-label={t("nav.label")}>
        <BigButton variant="quiet" className="topbar-sahayak" aria-haspopup="dialog" aria-controls="surya-dialog"
          onClick={onAssistant} icon={<AudioLines size={18} aria-hidden="true" />}>{t("nav.askSurya")}</BigButton>
        {rider && <BigButton href="/settings" variant="quiet" className="topbar-settings"
          aria-label={t("nav.settings")} icon={<Settings size={20} aria-hidden="true" />} />}
        {rider && notifications && <BigButton href="/notifications" variant="quiet" className="topbar-notifications"
          aria-label={t("nav.notifications")} icon={<Bell aria-hidden="true" />}>
          <span>{t("nav.notifications")}</span>
        </BigButton>}
        {staff && <BigButton href="/home/executor" variant="quiet" icon={<ShieldCheck size={18} aria-hidden="true" />}>
          {t("nav.staff")}
        </BigButton>}
      </nav>}
    </div>
  </header>;
}
