"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useId, useRef, useState, useSyncExternalStore, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { BigButton } from "@/components/BigButton";
import { StatusMessage } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { authGateway, type AuthIdentifier, type AuthRole } from "@/lib/services/auth-gateway";

export type AuthMethod = AuthIdentifier["method"] | "apple";

function FloatingField({ label, prefix, action, ...props }: ComponentProps<"input"> & {
  label: string;
  prefix?: string;
  action?: ReactNode;
}) {
  const id = useId();
  return <div className="auth-field" data-invalid={props["aria-invalid"] || undefined}>
    {prefix && <span className="auth-field-prefix" aria-hidden="true">{prefix}</span>}
    <div className="auth-field-control">
      <input {...props} id={id} placeholder=" " />
      <label htmlFor={id}>{label}</label>
    </div>
    {action}
  </div>;
}

function indianPhone(value: string) {
  const compact = value.replace(/[\s()-]/g, "");
  const national = compact.replace(/^(?:\+91|91(?=\d{10}$))/, "");
  return /^\d{10}$/.test(national) ? `+91${national}` : null;
}

type Feedback = { key: string; tone: "info" | "success" | "error" };
const subscribeToHydration = () => () => {};

export function AuthMethodForm({ method, role = "rider" }: { method: AuthMethod; role?: AuthRole }) {
  const { t } = useI18n();
  const [recovery, setRecovery] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState<string>();
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [invalidPhone, setInvalidPhone] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  // Wait until React can intercept the credential submission.
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const identifierRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  function changeView(recover: boolean) {
    setRecovery(recover);
    setRecoveryEmail(undefined);
    setVisiblePassword(false);
    setInvalidPhone(false);
    setFeedback(null);
    identifierRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !interactive) return;

    const data = new FormData(event.currentTarget);
    const value = String(data.get("identifier") ?? "").trim();
    const phone = method === "phone" ? indianPhone(value) : null;
    if (method === "phone" && !phone) {
      setInvalidPhone(true);
      setFeedback(null);
      identifierRef.current?.focus();
      return;
    }

    setBusy(true);
    setVisiblePassword(false);
    setFeedback(null);
    try {
      if (method === "apple") {
        const result = await authGateway.signInWithApple();
        if (result === "signed-in") window.location.replace("/home");
        if (result === "unavailable") setFeedback({ key: "auth.unavailable", tone: "info" });
        return;
      }

      const identifier: AuthIdentifier = phone ? { method: "phone", phone } : { method: "email", email: value };
      if (recovery) {
        if (recoveryEmail) {
          const code = String(data.get("recoveryCode") ?? "").trim();
          const password = String(data.get("newPassword") ?? "");
          if (password !== data.get("confirmPassword") || new TextEncoder().encode(password).length > 72) {
            setFeedback({ key: "auth.passwordRequirements", tone: "error" });
            return;
          }
          const result = await authGateway.resetPassword(recoveryEmail, code, password);
          if (result === "changed" || result === "retry") setRecoveryEmail(undefined);
          if (result === "changed") setRecovery(false);
          setFeedback({ key: { changed: "auth.resetComplete", invalid: "auth.resetCodeInvalid", retry: "auth.tryNewCode",
            limited: "auth.resetLimited", unavailable: "auth.resetUnavailable" }[result], tone: result === "changed" ? "success" : "error" });
          return;
        }
        const result = await authGateway.requestPasswordReset(identifier);
        if (result === "requested") setRecoveryEmail(value);
        setFeedback(result === "requested"
          ? { key: "auth.resetRequested", tone: "success" }
          : { key: method === "phone" ? "auth.resetUseEmail" : "auth.resetUnavailable", tone: "info" });
        return;
      }

      const result = await authGateway.signIn(identifier, String(data.get("password") ?? ""), role);
      if (result === "signed-in") window.location.replace(role === "reviewer" ? "/home/executor" : "/home");
      else setFeedback({ key: { invalid: "auth.invalidAccount", "wrong-role": "auth.wrongRole", unavailable: "auth.unavailable" }[result],
        tone: result === "unavailable" ? "info" : "error" });
    } catch {
      setFeedback({ key: "auth.error", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const actionLabel = method === "apple" ? "auth.appleContinue" : recoveryEmail ? "auth.savePassword" : recovery ? "auth.reset" : "auth.continue";

  return <form className="auth-form" method="post" onSubmit={handleSubmit} aria-busy={busy}>
    {method === "apple" ? <p className="muted">{t("auth.appleHint")}</p> : <>
      {recovery && <h2>{t("auth.recovery")}</h2>}
      {recoveryEmail ? <>
        <p className="muted">{t("auth.recoveryEmail", { email: recoveryEmail })}</p>
        <FloatingField name="recoveryCode" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}"
          maxLength={10} label={t("auth.resetCode")} />
        <FloatingField name="newPassword" required type="password" autoComplete="new-password"
          minLength={12} maxLength={72} label={t("auth.newPassword")} />
        <FloatingField name="confirmPassword" required type="password" autoComplete="new-password"
          minLength={12} maxLength={72} label={t("auth.confirmPassword")} />
        <button type="button" className="auth-text-action" disabled={busy} onClick={() => changeView(true)}>{t("auth.tryAnotherCode")}</button>
      </> : <FloatingField ref={identifierRef} name="identifier" required
        type={method === "phone" ? "tel" : "email"}
        inputMode={method === "phone" ? "tel" : "email"}
        autoComplete={method === "phone" ? "tel-national" : "username"}
        autoCapitalize="none" spellCheck={false}
        prefix={method === "phone" ? "+91" : undefined}
        label={t(method === "phone" ? "trip.phoneLabel" : "auth.emailLabel")}
        aria-invalid={invalidPhone || undefined} aria-describedby={invalidPhone ? errorId : undefined}
        onChange={() => { setInvalidPhone(false); setFeedback(null); }} />}
      {invalidPhone && <p className="auth-field-error" id={errorId} role="alert">{t("auth.phoneError")}</p>}
      {!recovery && <FloatingField name="password" required autoComplete="current-password"
        type={visiblePassword ? "text" : "password"} label={t("auth.password")}
        autoCapitalize="none" spellCheck={false}
        action={<button className="auth-eye" type="button"
          aria-label={t(visiblePassword ? "auth.hidePassword" : "auth.showPassword")}
          onClick={() => setVisiblePassword(!visiblePassword)}>
          {visiblePassword ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
        </button>} />}
      <button type="button" className="auth-text-action" disabled={busy} onClick={() => changeView(!recovery)}>
        {t(recovery ? "auth.back" : "auth.forgot")}
      </button>
    </>}
    <BigButton type="submit" className="auth-submit" disabled={busy || !interactive}>
      {t(busy ? "trip.working" : actionLabel)} <ArrowRight size={20} aria-hidden="true" />
    </BigButton>
    {feedback && <StatusMessage tone={feedback.tone}>{t(feedback.key)}</StatusMessage>}
  </form>;
}
