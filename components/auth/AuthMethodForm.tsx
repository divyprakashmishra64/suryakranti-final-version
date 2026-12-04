"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { BigButton } from "@/components/BigButton";
import { StatusMessage } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { authGateway, commuterCode, type AuthIdentifier, type AuthRole } from "@/lib/services/auth-gateway";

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

type SignInDestination = "/account-deletion";

export function AuthMethodForm({ method, role = "rider", showcase, codeEnabled, afterSignIn }: {
  method: AuthMethod; role?: AuthRole; showcase: boolean; codeEnabled: boolean; afterSignIn?: SignInDestination;
}) {
  const { t } = useI18n();
  const [useCode, setUseCode] = useState(true);
  const [codeInProgress, setCodeInProgress] = useState(false);
  if (showcase || method === "apple" || role !== "rider") return <PasswordForm method={method} role={role} afterSignIn={afterSignIn} />;
  return <>
    {useCode ? <CommuterCodeForm method={method} enabled={codeEnabled} onBusy={setCodeInProgress} afterSignIn={afterSignIn} />
      : <PasswordForm method={method} role={role} afterSignIn={afterSignIn} onPhoneCode={codeEnabled ? () => setUseCode(true) : undefined} />}
    <div className="auth-alternate">
      <span>{t(useCode ? "auth.returning" : "auth.newHere")}</span>
      <button type="button" className="auth-text-action" disabled={codeInProgress} onClick={() => setUseCode(!useCode)}>
        {t(useCode ? "auth.usePassword" : "auth.useCode")}
      </button>
    </div>
  </>;
}

function CommuterCodeForm({ method, enabled, onBusy, afterSignIn }: {
  method: AuthIdentifier["method"]; enabled: boolean; onBusy: (busy: boolean) => void; afterSignIn?: SignInDestination;
}) {
  const { t } = useI18n();
  const [contact, setContact] = useState<AuthIdentifier>();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const interactive = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const target = contact?.method === "phone" ? contact.phone : contact?.email;

  useEffect(() => { if (contact) codeRef.current?.focus(); }, [contact]);
  useEffect(() => {
    if (!resendAt) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  async function sendOrVerify(identifier: AuthIdentifier, code?: string) {
    setBusy(true);
    onBusy(true);
    setFeedback(null);
    try {
      const result = await commuterCode(identifier, code);
      if (result === "signed-in" || result === "profile") {
        window.location.replace(afterSignIn ?? (result === "profile" ? "/onboarding" : "/home"));
        return;
      }
      if (result === "sent" || result === "limited") {
        setResendAt(Date.now() + 60_000);
        setSeconds(60);
      }
      if (result === "sent") {
        setContact(identifier);
        if (contact) setFeedback({ key: "auth.codeResent", tone: "success" });
        codeRef.current?.focus();
      } else {
        setFeedback({ key: { invalid: "auth.resetCodeInvalid", "wrong-role": "auth.wrongRole", limited: "auth.resetLimited" }[result], tone: "error" });
      }
    } catch {
      setFeedback({ key: "auth.codeUnavailable", tone: "error" });
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !interactive || !enabled) return;
    const form = new FormData(event.currentTarget);
    const phone = method === "phone" ? indianPhone(value.trim()) : null;
    if (!contact && method === "phone" && !phone) {
      setFeedback({ key: "auth.phoneError", tone: "error" });
      return;
    }
    const identifier = contact ?? (phone ? { method: "phone", phone } : { method: "email", email: value.trim() });
    await sendOrVerify(identifier, contact ? String(form.get("code") ?? "") : undefined);
  }

  return <form className="auth-form" method="post" onSubmit={submit} aria-busy={busy}>
    {contact ? <>
      <p className="muted" role="status">{t("auth.codeSent", { contact: target ?? "" })}</p>
      <FloatingField key="code" ref={codeRef} name="code" required inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{6,10}" maxLength={10} label={t("auth.signInCode")} />
    </> : <FloatingField key="identifier" name="identifier" required type={method === "phone" ? "tel" : "email"}
      value={value} onChange={(event) => { setValue(event.currentTarget.value); setFeedback(null); }}
      autoComplete={method === "phone" ? "tel-national" : "email"} prefix={method === "phone" ? "+91" : undefined}
      label={t(method === "phone" ? "trip.phoneLabel" : "auth.emailLabel")} />}
    {!enabled && <StatusMessage tone="info">{t(method === "phone" ? "auth.smsUnavailable" : "auth.emailUnavailable")}</StatusMessage>}
    <BigButton className="auth-submit" type="submit" disabled={busy || !interactive || !enabled}>
      {t(busy ? "trip.working" : contact ? "auth.verifyCode" : "auth.sendCode")} <ArrowRight size={20} aria-hidden="true" />
    </BigButton>
    {contact && <div className="auth-code-actions">
      <button type="button" className="auth-text-action" disabled={busy} onClick={() => { setContact(undefined); setFeedback(null); }}>
        {t(method === "phone" ? "auth.changeNumber" : "auth.changeEmail")}
      </button>
      <button type="button" className="auth-text-action" disabled={busy || seconds > 0} onClick={() => void sendOrVerify(contact)}>
        {t(seconds ? "auth.resendWait" : "auth.resendCode", { seconds })}
      </button>
    </div>}
    {feedback && <StatusMessage tone={feedback.tone}>{t(feedback.key)}</StatusMessage>}
  </form>;
}

function PasswordForm({ method, role, onPhoneCode, afterSignIn }: {
  method: AuthMethod; role: AuthRole; onPhoneCode?: () => void; afterSignIn?: SignInDestination;
}) {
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
      if (result === "signed-in") window.location.replace(afterSignIn ?? (role === "reviewer" ? "/home/executor" : "/home"));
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
      <button type="button" className="auth-text-action" disabled={busy} onClick={() => {
        if (method === "phone") {
          if (onPhoneCode) onPhoneCode();
          else setFeedback({ key: "auth.resetUseEmail", tone: "info" });
        } else changeView(!recovery);
      }}>
        {t(recovery ? "auth.back" : "auth.forgot")}
      </button>
    </>}
    <BigButton type="submit" className="auth-submit" disabled={busy || !interactive}>
      {t(busy ? "trip.working" : actionLabel)} <ArrowRight size={20} aria-hidden="true" />
    </BigButton>
    {feedback && <StatusMessage tone={feedback.tone}>{t(feedback.key)}</StatusMessage>}
  </form>;
}
