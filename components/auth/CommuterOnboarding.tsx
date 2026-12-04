"use client";

import { ArrowRight, BadgeCheck } from "lucide-react";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { StatusMessage } from "@/components/Screen";
import { stationName } from "@/components/map-hub/map-copy";
import { useI18n } from "@/lib/i18n";
import { rememberHostedSession } from "@/lib/services";
import { commuterName } from "@/lib/services/commuter-profile";
import { mappedStations } from "@/lib/services/map-gateway";
import type { Session } from "@/lib/services/types";
import "./auth-screen.css";

const subscribeToHydration = () => () => {};

export function CommuterOnboarding({ canSetPassword }: { canSetPassword: boolean }) {
  const { t, language, authAccessibility } = useI18n();
  const [addPassword, setAddPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !interactive) return;
    const data = new FormData(event.currentTarget);
    const name = commuterName.safeParse(data.get("name"));
    const homeStation = String(data.get("homeStation") ?? "");
    const password = addPassword ? String(data.get("password") ?? "") : "";
    if (!name.success) { setError("auth.profileNameError"); return; }
    if (password && (password !== data.get("confirmPassword") || new TextEncoder().encode(password).length > 72)) {
      setError("auth.passwordRequirements");
      return;
    }

    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch("/api/session/profile", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ name: name.data, ...(homeStation && { homeStation }), ...(password && { password }) }),
      });
      if (response.status === 401) { window.location.replace("/session-expired"); return; }
      if (response.status === 409) { window.location.replace("/home"); return; }
      if (!response.ok) {
        setError(response.status === 429 ? "auth.resetLimited" : password && [403, 422].includes(response.status)
          ? "auth.profilePasswordError" : "auth.profileError");
        return;
      }
      await rememberHostedSession(await response.json() as Session);
      window.location.replace("/home");
    } catch { setError("auth.profileError"); }
    finally { setBusy(false); }
  }

  return <main className="auth-screen auth-onboarding" data-accessible={authAccessibility} id="main-content" tabIndex={-1}>
    <Card as="section" className="auth-card" aria-labelledby="profile-heading">
      <header className="auth-header">
        {canSetPassword && <span className="auth-verified"><BadgeCheck size={18} aria-hidden="true" /> {t("auth.profileVerified")}</span>}
        <h1 id="profile-heading">{t("auth.profileHeading")}</h1>
        <p>{t("auth.profileIntro")}</p>
      </header>
      <form className="auth-form" method="post" onSubmit={submit} aria-busy={busy}>
        <div className="field">
          <label htmlFor="commuter-name">{t("auth.profileName")}</label>
          <input id="commuter-name" name="name" required autoComplete="name" minLength={2} maxLength={64} />
        </div>
        <div className="field">
          <label htmlFor="commuter-station">{t("auth.profileStation")}</label>
          <select id="commuter-station" name="homeStation" defaultValue="">
            <option value="">{t("auth.profileStationPlaceholder")}</option>
            {mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}
          </select>
        </div>
        {canSetPassword && <label className="auth-password-choice">
          <input type="checkbox" checked={addPassword} disabled={busy} onChange={(event) => setAddPassword(event.currentTarget.checked)} />
          {t("auth.profilePassword")}
        </label>}
        {addPassword && <>
          <div className="field">
            <label htmlFor="commuter-password">{t("auth.newPassword")}</label>
            <input id="commuter-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={72} />
          </div>
          <div className="field">
            <label htmlFor="commuter-password-confirm">{t("auth.confirmPassword")}</label>
            <input id="commuter-password-confirm" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={72} />
          </div>
        </>}
        {error && <StatusMessage tone="error">{t(error)}</StatusMessage>}
        <BigButton type="submit" className="auth-submit" disabled={!interactive || busy}>
          {t(busy ? "trip.working" : "auth.profileContinue")} <ArrowRight size={20} aria-hidden="true" />
        </BigButton>
      </form>
    </Card>
  </main>;
}
