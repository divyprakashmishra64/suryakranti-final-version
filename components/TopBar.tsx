"use client";

import Image from "next/image";
import Link from "next/link";
import { Bell, ShieldCheck, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { BigButton } from "./BigButton";
import { ThemeSelect } from "./ThemeSelect";
import { walletPath } from "@/lib/services/wallet-upi-gateway";

export function TopBar({ rider, staff, authentication }: { rider: boolean; staff: boolean; authentication: boolean }) {
  const { t, notifications } = useI18n();
  return <header className="topbar">
    <div className="topbar-inner">
      <Link href={staff ? "/admin" : rider ? "/home" : "/"} className="wordmark">
        <Image src="/icons/suryakanti-192.png" alt="" width={43} height={43} priority />
        {t("app.name")}
      </Link>
      <nav className="topbar-links" aria-label={t("nav.label")}>
        <ThemeSelect compact />
        {rider && <BigButton href={walletPath} variant="quiet" className="topbar-wallet"
          aria-label={t("wallet.nav")} icon={<Wallet size={20} aria-hidden="true" />}><span>{t("wallet.nav")}</span></BigButton>}
        {rider && notifications && <BigButton href="/notifications" variant="quiet" className="topbar-notifications"
          aria-label={t("nav.notifications")} icon={<Bell aria-hidden="true" />}>
          <span>{t("nav.notifications")}</span>
        </BigButton>}
        {!rider && !staff && !authentication && <BigButton href="/admin/sign-in" variant="quiet" icon={<ShieldCheck aria-hidden="true" />}>
          {t("nav.staff")}
        </BigButton>}
      </nav>
    </div>
  </header>;
}
