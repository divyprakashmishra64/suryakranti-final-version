"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { Screen, StatusMessage } from "@/components/Screen";
import { formatDate, useI18n } from "@/lib/i18n";
import type { DeletionReceipt } from "@/lib/services/account-deletion";

const subscribeToHydration = () => () => {};

export function AccountDeletion({ state, contact, initialReceipt }: {
  state: "showcase" | "signed-out" | "active" | "unavailable";
  contact?: string;
  initialReceipt?: DeletionReceipt | null;
}) {
  const { t, language } = useI18n();
  const [receipt, setReceipt] = useState(initialReceipt);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!interactive || !confirmed || busy || receipt) return;
    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch("/api/account/deletion", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }),
        signal: AbortSignal.timeout(16_000),
      });
      if (response.status === 401) { window.location.replace("/auth?next=account-deletion"); return; }
      if (!response.ok) { setError(response.status === 429 ? "auth.resetLimited" : "privacy.requestError"); return; }
      setReceipt(await response.json() as DeletionReceipt);
    } catch { setError("privacy.requestError"); }
    finally { setBusy(false); }
  }

  return <Screen title={t("privacy.deleteTitle")} intro={t("privacy.deleteIntro")}>
    <section className="panel stack">
      {state === "showcase" && <><p>{t("privacy.deleteDemo")}</p><BigButton href="/settings" variant="secondary">{t("settings.title")}</BigButton></>}
      {state === "signed-out" && <><p>{t("privacy.signInHint")}</p><BigButton href="/auth?next=account-deletion">{t("auth.title")}</BigButton></>}
      {state === "unavailable" && <StatusMessage tone="error">{t("privacy.requestError")}</StatusMessage>}
      {state === "active" && (receipt ? <>
        <StatusMessage tone="success">{t("privacy.requestRecorded")}</StatusMessage>
        <p>{t("privacy.reference")} <code style={{ overflowWrap: "anywhere" }}>{receipt.reference}</code></p>
        <p><time dateTime={receipt.requested_at}>{formatDate(receipt.requested_at, language, true)}</time></p>
      </> : <form method="post" className="stack" onSubmit={submit} aria-busy={busy}>
        <label className="check-row"><input type="checkbox" checked={confirmed} disabled={busy}
          onChange={(event) => setConfirmed(event.currentTarget.checked)} required /> {t("privacy.confirmDeletion")}</label>
        {error && <StatusMessage tone="error">{t(error)}</StatusMessage>}
        <BigButton type="submit" disabled={!interactive || !confirmed || busy}>{t(busy ? "app.loading" : "privacy.submitDeletion")}</BigButton>
      </form>)}
      {contact && <p>{t("privacy.contactHint")} <a href={`mailto:${contact}`}>{contact}</a></p>}
      <Link href="/privacy">{t("privacy.title")}</Link>
    </section>
  </Screen>;
}
