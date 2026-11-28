"use client";

import Link from "next/link";
import { Coins, QrCode, Zap } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRiderSession } from "@/components/AppShell";
import { BigButton } from "@/components/BigButton";
import { StatusMessage } from "@/components/Screen";
import { CarbonWallet } from "@/components/wallet/CarbonWallet";
import { CarbonMethodology } from "@/components/wallet/CarbonMethodology";
import { EvDiscovery } from "@/components/wallet/EvDiscovery";
import { UpiCheckout } from "@/components/wallet/UpiCheckout";
import { useWallet } from "@/components/wallet/use-wallet";
import { useI18n } from "@/lib/i18n";
import { parsePaymentAmount, walletPath, walletTabs, walletTotals } from "@/lib/services/wallet-upi-gateway";
import "@/components/dashboard/dashboard-tabs.css";
import "./wallet.css";

const icons = { carbon: Coins, ev: Zap, upi: QrCode };

export default function Wallet() {
  const { t } = useI18n();
  const { id, source } = useRiderSession();
  const hosted = source === "hosted";
  const { wallet, setWallet, failed, retry } = useWallet(id, !hosted);
  const search = useSearchParams();
  const selected = search.get("tab");
  const metroPreset = search.get("preset") === "metro-150";
  const fare = parsePaymentAmount(search.get("fare") ?? "");
  const tab = selected === "ev" || selected === "upi" ? selected : "carbon";
  return <main id="main-content" tabIndex={-1} className="wallet-screen">
    <div className="wallet-content">
      <header className="wallet-hero civic-jali"><h1>{t("wallet.title")}</h1><p>{t("wallet.intro")}</p></header>
      <nav className="dashboard-tabs wallet-tabs" aria-label={t("wallet.tabs")}>
        {walletTabs.map((view) => {
          const Icon = icons[view];
          const href = view === "carbon" ? walletPath : `${walletPath}?tab=${view}`;
          return <Link href={href} prefetch={false} onNavigate={(event) => {
            event.preventDefault();
            if (view !== tab) window.history.pushState(null, "", href);
          }}
            key={view} aria-current={view === tab ? "page" : undefined}>
            <Icon size={20} aria-hidden="true" /><span>{t(`wallet.${view}`)}</span>
          </Link>;
        })}
      </nav>
      {tab === "ev" ? <EvDiscovery /> : tab === "upi" && (hosted || wallet) ? (
        <UpiCheckout key={`${id}:${metroPreset}:${fare ?? ""}`} metroPreset={metroPreset} fare={fare} canUseCredits={!hosted}
          balance={!hosted && wallet ? walletTotals(wallet).balance : 0} riderId={id} onUpdate={setWallet} />
      ) : hosted ? <section className="panel stack-tight">
        <h2>{t("wallet.hostedUnavailable")}</h2><p>{t("wallet.hostedUnavailableHint")}</p>
        <BigButton href={`${walletPath}?tab=upi`} variant="secondary">{t("wallet.qrPreview")}</BigButton>
      </section> : wallet ? (
          <><CarbonWallet wallet={wallet} riderId={id} onUpdate={setWallet} /><CarbonMethodology /></>
      ) : failed ? <div className="wallet-stack">
        <StatusMessage tone="error">{t("app.error")}</StatusMessage>
        <BigButton variant="secondary" onClick={retry}>{t("app.retry")}</BigButton>
      </div> : <p role="status">{t("app.loading")}</p>}
    </div>
  </main>;
}
