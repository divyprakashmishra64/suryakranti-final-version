"use client";

import { QrCode } from "lucide-react";
import { useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { StatusMessage } from "@/components/Screen";
import { localeFor, useI18n } from "@/lib/i18n";
import { creditDiscount, purposes, walletUpiGateway, type PaymentPreview, type PaymentPurpose, type WalletState } from "@/lib/services/wallet-upi-gateway";
import { paymentMatrix, PaymentQr } from "./PaymentQr";

export function UpiCheckout({ balance, riderId, onUpdate, metroPreset, fare }: {
  balance: number; riderId: string; onUpdate: (wallet: WalletState) => void; metroPreset: boolean; fare?: number;
}) {
  const { t, language } = useI18n();
  const [upi, setUpi] = useState(metroPreset ? "rider@upi" : "");
  const [purpose, setPurpose] = useState<PaymentPurpose>("metro");
  const [amount, setAmount] = useState(String(metroPreset ? 150 : fare ?? 150));
  const [discount, setDiscount] = useState(false);
  const [order, setOrder] = useState<{ preview: PaymentPreview; qr: ReturnType<typeof paymentMatrix> } | undefined>(() => {
    if (!metroPreset) return undefined;
    const preview = walletUpiGateway.preview("rider@upi", "metro", 150, 0, false);
    return { preview, qr: paymentMatrix(preview.qrText) };
  });
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const price = new Intl.NumberFormat(localeFor(language), { style: "currency", currency: "INR" });
  const applied = creditDiscount(Number(amount), balance, discount);

  function resetPreview() {
    setOrder(undefined);
    setConfirmed(false);
    setError(undefined);
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    resetPreview();
    try {
      const preview = walletUpiGateway.preview(upi, purpose, Number(amount), balance, discount);
      setOrder({ preview, qr: paymentMatrix(preview.qrText) });
    } catch {
      setError("wallet.invalid");
    }
  }

  async function confirm() {
    if (!order || busy || confirmed) return;
    setBusy(true);
    try {
      onUpdate(await walletUpiGateway.confirm(riderId, order.preview));
      setConfirmed(true);
    } catch {
      setError("wallet.discountChanged");
    } finally {
      setBusy(false);
    }
  }

  return <Card as="section" variant="glass" className="wallet-checkout" aria-labelledby="wallet-pay-heading">
    <header className="wallet-section-head">
      <div><h2 id="wallet-pay-heading">{t("wallet.checkout")}</h2><p>{t("wallet.checkoutHint")}</p></div>
    </header>
    <div className="wallet-checkout-grid">
      <form className="wallet-checkout-form" onSubmit={generate}>
        <div className="field">
          <label htmlFor="wallet-upi-id">{t("wallet.upiId")}</label>
          <input id="wallet-upi-id" autoComplete="off" autoCapitalize="off" spellCheck={false}
            placeholder="rider@upi" maxLength={100} required disabled={busy} value={upi}
            onChange={(event) => { resetPreview(); setUpi(event.currentTarget.value); }} />
        </div>
        <div className="field">
          <label htmlFor="wallet-purpose">{t("wallet.purpose")}</label>
          <select id="wallet-purpose" value={purpose} disabled={busy} onChange={(event) => {
            const selected = purposes.find(({ id }) => id === event.currentTarget.value);
            if (!selected) return;
            resetPreview();
            setPurpose(selected.id);
            setAmount(String(selected.amount));
          }}>
            {purposes.map(({ id }) => <option value={id} key={id}>{t(`wallet.purpose.${id}`)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="wallet-amount">{t("wallet.amount")}</label>
          <input id="wallet-amount" type="number" min="1" max="5000" step="1" required disabled={busy}
            value={amount} onChange={(event) => { resetPreview(); setAmount(event.currentTarget.value); }} />
        </div>
        <label className="check-row">
          <input type="checkbox" checked={discount} disabled={busy} onChange={(event) => {
            resetPreview();
            setDiscount(event.currentTarget.checked);
          }} />
          {t("wallet.discount")}{discount && <> · {applied} SCC</>}
        </label>
        <p className="wallet-upi-total">{t("wallet.total")} <strong>{price.format(order?.preview.total ?? Math.max(0, Number(amount) - applied / 2))}</strong></p>
        <BigButton type="submit" disabled={busy} icon={<QrCode size={20} aria-hidden="true" />}>{t("wallet.generate")}</BigButton>
        {error && <StatusMessage tone="error">{t(error)}</StatusMessage>}
      </form>
      {order && <div className="wallet-qr">
        <h3>{t("wallet.qr")}</h3>
        <PaymentQr matrix={order.qr} label={t("wallet.qr")} />
        <p>{order.preview.id} · {price.format(order.preview.total)}</p>
        {confirmed ? <StatusMessage tone="success">{t("wallet.confirmed")}</StatusMessage> :
          <BigButton variant="secondary" disabled={busy} onClick={confirm}>{t("wallet.confirm")}</BigButton>}
      </div>}
      {!order && <div className="wallet-qr-idle">
        <span className="wallet-icon"><QrCode size={29} aria-hidden="true" /></span>
        <h3>{t("wallet.qrPreview")}</h3>
        <p>{t("wallet.qrIdle")}</p>
      </div>}
    </div>
  </Card>;
}
