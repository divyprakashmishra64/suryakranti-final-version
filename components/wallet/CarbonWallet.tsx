"use client";

import { BusFront, CircleCheck, Coins, Sprout, TrainFront, WifiOff, Zap } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { StatusMessage } from "@/components/Screen";
import { formatDate, localeFor, useI18n } from "@/lib/i18n";
import { rewards, walletRedemptionHistory, walletTotals, walletUpiGateway, type WalletState } from "@/lib/services/wallet-upi-gateway";

const entryIcons = { metro: TrainFront, bus: BusFront, trees: Sprout };
const entryLabels = { metro: "metroEntry", bus: "busEntry", trees: "treesEntry" };
const rewardIcons = { metro: TrainFront, charging: Zap, trees: Sprout };
function subscribeConnectivity(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function CarbonWallet({ wallet, riderId, onUpdate }: {
  wallet: WalletState; riderId: string; onUpdate: (wallet: WalletState) => void;
}) {
  const { t, language } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const online = useSyncExternalStore(subscribeConnectivity, () => navigator.onLine, () => true);
  const totals = walletTotals(wallet);
  const pendingCredits = wallet.ledger.reduce((total, entry) => entry.sync === "offline" ? total + entry.credits : total, 0);
  const queued = pendingCredits > 0;
  const redemptionHistory = walletRedemptionHistory(wallet);
  const checkoutHistory = Object.entries(wallet.payments).reverse();
  const number = new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 1 });
  const inr = new Intl.NumberFormat(localeFor(language), { style: "currency", currency: "INR" });

  async function write(update: () => Promise<WalletState>) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try { onUpdate(await update()); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <div className="civic-bento wallet-bento">
    <section className="wallet-balance civic-jali" aria-labelledby="wallet-balance-heading">
      <Coins size={27} aria-hidden="true" />
      <h2 id="wallet-balance-heading">{t("wallet.balance")}</h2>
      <p className="wallet-balance-value"><strong>{number.format(totals.balance)}</strong> SCC</p>
      <dl>
        <div><dt>{t("wallet.offset")}</dt><dd>{number.format(totals.offsetKg)} {t("dashboard.kg")}</dd></div>
        <div><dt>{t("wallet.value")}</dt><dd>{inr.format(totals.valueInr)}</dd></div>
      </dl>
      <p>{t("wallet.demo")}</p>
    </section>
    {failed && <div className="wallet-bento-status"><StatusMessage tone="error">{t("app.error")}</StatusMessage></div>}
    <Card as="section" variant="glass" className="wallet-ledger" aria-labelledby="wallet-ledger-heading">
      <header className="wallet-section-head">
        <div><h2 id="wallet-ledger-heading">{t("wallet.ledger")}</h2><p>{t("wallet.ledgerHint")}</p></div>
        {queued && <BigButton variant="secondary" disabled={!online || busy} onClick={() => write(() => walletUpiGateway.sync(riderId))}>
          {t("wallet.sync")}
        </BigButton>}
      </header>
      {!online && <p className="wallet-offline"><WifiOff size={18} aria-hidden="true" />{t("wallet.offlineHint")}</p>}
      {queued && <p className="wallet-offline">{t("wallet.pendingTotal", { credits: number.format(pendingCredits) })}</p>}
      {!queued && <p className="wallet-offline"><CircleCheck size={18} aria-hidden="true" />{t("wallet.syncedHint")}</p>}
      <ul className="wallet-ledger-rows" role="list">
        {wallet.ledger.map((entry) => {
          const Icon = entryIcons[entry.kind];
          return <li key={entry.id}>
            <span className="wallet-icon"><Icon size={21} aria-hidden="true" /></span>
            <div><strong>{t(`wallet.${entryLabels[entry.kind]}`)}</strong>
              <p>{formatDate(entry.date, language)} · <code>{entry.audit}</code></p>
            </div>
            <div className="wallet-ledger-meta"><strong>+{number.format(entry.credits)} SCC</strong>
              <span className="wallet-status" data-status={entry.sync}>{t(`wallet.${entry.sync}`)}</span>
            </div>
          </li>;
        })}
      </ul>
    </Card>
    <section className="wallet-rewards" aria-labelledby="wallet-rewards-heading">
      <h2 id="wallet-rewards-heading">{t("wallet.redeem")}</h2>
      <div className="wallet-triple">
        {rewards.map(({ id, credits }) => {
          const Icon = rewardIcons[id];
          const redeemed = wallet.redemptions[id];
          const label = t(`wallet.reward.${id}`);
          const action = t(id === "metro" ? "wallet.applyMetro" : "wallet.apply");
          return <Card as="article" variant="glass" className="wallet-reward" key={id}>
            <span className="wallet-icon"><Icon size={22} aria-hidden="true" /></span>
            <h3>{label}</h3>
            <p>{number.format(credits)} SCC</p>
            {redeemed ? <>
              <p className="wallet-redemption">{t("wallet.redeemed")} · {redeemed}</p>
              <BigButton variant="secondary" disabled={busy} aria-label={`${t("wallet.undoRedemption")} · ${label}`}
                onClick={() => void write(() => walletUpiGateway.reverseRedemption(riderId, id, redeemed))}>
                {t("wallet.undoRedemption")}
              </BigButton>
            </> : <>
              <BigButton variant="secondary" aria-label={id === "metro" ? undefined : `${action} · ${label}`}
                disabled={busy || totals.balance < credits} onClick={() => write(() => walletUpiGateway.redeem(riderId, id))}>
                {action}
              </BigButton>
              {totals.balance < credits && <p>{t("wallet.needCredits", { credits: number.format(credits - totals.balance) })}</p>}
            </>}
          </Card>;
        })}
      </div>
    </section>
    <Card as="section" variant="glass" className="wallet-activity" aria-labelledby="wallet-activity-heading">
      <div className="wallet-section-head"><div>
        <h2 id="wallet-activity-heading">{t("wallet.activity")}</h2><p>{t("wallet.activityHint")}</p>
      </div></div>
      {redemptionHistory.length === 0 && checkoutHistory.length === 0 ? <p>{t("wallet.activityEmpty")}</p> :
        <ul className="wallet-activity-rows" role="list">
          {redemptionHistory.map(({ id, rewardId, redeemedAt, reversedAt }) => {
            const date = reversedAt ?? redeemedAt;
            return <li key={id}>
              <div><strong>{t(`wallet.reward.${rewardId}`)}</strong>
                <p><code>{id}</code>{date && <> · {formatDate(date, language)}</>}</p></div>
              <span className="wallet-status" data-status={reversedAt ? "offline" : "synced"}>{t(reversedAt ? "wallet.reversed" : "wallet.redeemed")}</span>
            </li>;
          })}
          {checkoutHistory.map(([id, entry]) => <li key={id}>
            <div><strong>{entry.purpose ? t(`wallet.purpose.${entry.purpose}`) : t("wallet.checkout")}</strong>
              <p><code>{id}</code>{entry.confirmedAt && <> · {formatDate(entry.confirmedAt, language)}</>}</p></div>
            <div className="wallet-ledger-meta"><strong>{inr.format(entry.total)}</strong>
              <span className="wallet-status" data-status="synced">{t("wallet.confirmed")}</span></div>
          </li>)}
        </ul>}
      <Link href="/help#grievance" className="wallet-text-link">{t("wallet.dispute")}</Link>
    </Card>
  </div>;
}
