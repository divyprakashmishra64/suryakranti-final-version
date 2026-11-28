"use client";

import { QrCode } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { StatusMessage } from "@/components/Screen";
import { localeFor, useI18n } from "@/lib/i18n";
import { checkoutRecipient, creditDiscount, parsePaymentAmount, purposes, validPaymentPreview, validUpiId, walletUpiGateway,
  type PaymentPreview, type PaymentPurpose, type WalletState } from "@/lib/services/wallet-upi-gateway";
import { paymentMatrix, PaymentQr } from "./PaymentQr";

export function UpiCheckout({ balance, riderId, onUpdate, metroPreset, fare, canUseCredits }: {
  balance: number; riderId: string; onUpdate: (wallet: WalletState) => void; metroPreset: boolean; fare?: number; canUseCredits: boolean;
}) {
  const { t, language } = useI18n();
  const [upi, setUpi] = useState(metroPreset ? "rider@upi" : "");
  const [purpose, setPurpose] = useState<PaymentPurpose>("metro");
  const [amount, setAmount] = useState(String(metroPreset ? 150 : fare ?? 150));
  const [discount, setDiscount] = useState(false);
  const [order, setOrder] = useState<{ preview: PaymentPreview; qr: ReturnType<typeof paymentMatrix> } | undefined>(() => {
    if (!metroPreset) return undefined;
    const preview = walletUpiGateway.preview("rider@upi", "metro", 150, 0, false);
    return { preview, qr: paymentMatrix(preview) };
  });
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const [invalidField, setInvalidField] = useState<"upi" | "amount">();
  const [cancelled, setCancelled] = useState(false);
  const upiInput = useRef<HTMLInputElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const price = new Intl.NumberFormat(localeFor(language), { style: "currency", currency: "INR" });
  const parsedAmount = parsePaymentAmount(amount);
  const applied = creditDiscount(parsedAmount ?? 0, balance, canUseCredits && discount);

  function resetPreview() {
    setOrder(undefined);
    setConfirmed(false);
    setError(undefined);
    setInvalidField(undefined);
    setCancelled(false);
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    resetPreview();
    if (!validUpiId(upi)) {
      setInvalidField("upi");
      setError("wallet.invalidUpiId");
      upiInput.current?.focus();
      return;
    }
    if (parsedAmount === undefined) {
      setInvalidField("amount");
      setError("wallet.invalidWholeAmount");
      amountInput.current?.focus();
      return;
    }
    try {
      const preview = walletUpiGateway.preview(upi, purpose, parsedAmount, balance, canUseCredits && discount);
      setOrder({ preview, qr: paymentMatrix(preview) });
    } catch {
      setError("wallet.invalid");
    }
  }

  async function confirm() {
    if (!order || busy || confirmed) return;
    setBusy(true);
    try {
      if (!validPaymentPreview(order.preview)) throw new Error("Practice checkout is invalid");
      if (canUseCredits) onUpdate(await walletUpiGateway.confirm(riderId, order.preview));
      setError(undefined);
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
      <form className="wallet-checkout-form" noValidate onSubmit={generate}>
        <div className="field">
          <label htmlFor="wallet-upi-id">{t("wallet.upiId")}</label>
          <input id="wallet-upi-id" ref={upiInput} autoComplete="off" autoCapitalize="off" spellCheck={false}
            aria-invalid={invalidField === "upi" || undefined} aria-describedby={invalidField === "upi" ? errorId : undefined}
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
          <input id="wallet-amount" ref={amountInput} type="number" min="1" max="5000" step="1" inputMode="numeric" required disabled={busy}
            aria-invalid={invalidField === "amount" || undefined} aria-describedby={invalidField === "amount" ? errorId : undefined}
            value={amount} onChange={(event) => { resetPreview(); setAmount(event.currentTarget.value); }} />
        </div>
        {canUseCredits && <label className="check-row">
          <input type="checkbox" checked={discount} disabled={busy} onChange={(event) => {
            resetPreview();
            setDiscount(event.currentTarget.checked);
          }} />
          {t("wallet.discount")}{discount && <> · {applied} SCC</>}
        </label>}
        <p className="wallet-upi-total">{t("wallet.total")} <strong>{parsedAmount === undefined ? "—" : price.format(order?.preview.total ?? parsedAmount - applied / 2)}</strong></p>
        <BigButton type="submit" disabled={busy} icon={<QrCode size={20} aria-hidden="true" />}>{t("wallet.generate")}</BigButton>
        {error && <div id={errorId}><StatusMessage tone="error">{t(error)}</StatusMessage></div>}
        {cancelled && <StatusMessage>{t("wallet.previewCancelled")}</StatusMessage>}
      </form>
      {order && <div className="wallet-qr">
        <h3>{t("wallet.qr")}</h3>
        <dl className="wallet-payment-review">
          <div><dt>{t("wallet.recipient")}</dt><dd>{checkoutRecipient}</dd></div>
          <div><dt>{t("wallet.purpose")}</dt><dd>{t(`wallet.purpose.${order.preview.purpose}`)}</dd></div>
          <div><dt>{t("wallet.amount")}</dt><dd>{price.format(order.preview.total)}</dd></div>
        </dl>
        <PaymentQr matrix={order.qr} label={t("wallet.qr")} />
        <p>{order.preview.id} · {price.format(order.preview.total)}</p>
        {confirmed ? <StatusMessage tone="success">{t("wallet.confirmed")}</StatusMessage> : <div className="wallet-payment-actions">
          <BigButton variant="secondary" disabled={busy} onClick={confirm}>{t("wallet.confirm")}</BigButton>
          <BigButton variant="secondary" disabled={busy} onClick={() => {
            resetPreview();
            setCancelled(true);
            upiInput.current?.focus();
          }}>{t("wallet.cancelPreview")}</BigButton>
        </div>}
      </div>}
      {!order && <div className="wallet-qr-idle">
        <span className="wallet-icon"><QrCode size={29} aria-hidden="true" /></span>
        <h3>{t("wallet.qrPreview")}</h3>
        <p>{t("wallet.qrIdle")}</p>
      </div>}
    </div>
  </Card>;
}
