"use client";

import {
  ArrowLeft, ArrowRight, Camera, Check, CircleAlert, CircleCheck, Clock3,
  FileText, House, ListFilter, MapPin, MessageCircle, RotateCcw, Send,
  Ticket as TicketIcon, TrainFront,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Screen, StatusMessage, useReadAloud } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { auth, config, SAMPLE_PHONE, DEMO_OTP, SAMPLE_TICKET_CODES, ServiceError, tickets, trips } from "@/lib/services";

type Trip = NonNullable<Awaited<ReturnType<typeof trips.get>>>;
type Locale = ReturnType<typeof useI18n>["language"];
type Translate = ReturnType<typeof useI18n>["t"];
type ErrorCode = ServiceError["code"];

const rules: Partial<Record<ErrorCode, string>> = {
  invalid_phone: "phoneError",
  invalid_otp: "codeError",
  otp_required: "codeError",
  otp_expired: "codeExpired",
  resend_cooldown: "rule.resend-cooldown",
  invalid_ticket_reference: "rule.invalid-ticket",
  ticket_reference_used: "rule.ticket-used",
  open_trip_exists: "rule.open-trip",
  no_open_trip: "rule.no-open-trip",
  exit_reference_mismatch: "rule.ticket-mismatch",
  invalid_station: "rule.invalid-station",
  same_station: "rule.same-station",
  trip_too_short: "rule.trip-too-short",
  trip_expired: "rule.trip-expired",
  invalid_timestamp: "rule.invalid-time",
  future_trip: "rule.invalid-time",
  manual_limit: "rule.manual-limit",
  manual_cooldown: "rule.manual-cooldown",
  sample_review: "rule.sample-review",
  not_found: "notFound",
};

function reasonText(t: Translate, reason: ErrorCode | null | undefined, fallback = "genericError") {
  return t("trip." + (reason ? rules[reason] ?? fallback : fallback), { phone: SAMPLE_PHONE, code: DEMO_OTP });
}

function errorText(t: Translate, error: unknown) {
  return reasonText(t, error instanceof ServiceError ? error.code : null);
}

function formatTime(value: string, language: Locale, date = true) {
  return new Intl.DateTimeFormat(language === "en" ? "en-IN" : "hi-IN", {
    timeZone: "Asia/Kolkata",
    ...(date ? { dateStyle: "medium" } : {}),
    timeStyle: "short",
  }).format(new Date(value));
}

function localTimeToIso(value: string) {
  if (!value) return null;
  const date = new Date(value + ":00+05:30");
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function stationTitle(stationId: string, language: Locale) {
  const station = config.stations.find(({ id }) => id === stationId);
  if (!station) return "";
  if (language === "hi") return station.nameHi;
  if (language === "awa") return station.nameAw;
  return station.name;
}

function stationLabel(stationId: string, language: Locale, t: Translate) {
  return stationTitle(stationId, language) || t("trip.stationUnknown");
}

function routeLabel(trip: Trip, language: Locale, t: Translate) {
  const entry = stationLabel(trip.entryStationId, language, t);
  return trip.exitStationId
    ? t("trip.route", { entry, exit: stationLabel(trip.exitStationId, language, t) })
    : t("trip.fromStation", { station: entry });
}

function StatusTag({ trip }: { trip: Trip }) {
  const { t } = useI18n();
  const tags = {
    open: "open", verified: "verified", "self-reported": "selfReported",
    held: "heldFilter", "not-awarded": "notAwarded",
  } as const;
  return (
    <div className="button-row">
      {trip.source === "manual" && <span className="tag">{t("trip.selfReported")}</span>}
      {trip.status !== "self-reported" && <span className="tag">{t("trip." + tags[trip.status])}</span>}
    </div>
  );
}

function Go({ href, children, secondary, icon }: {
  href: string; children: ReactNode; secondary?: boolean; icon?: ReactNode;
}) {
  return (
    <Link href={href} className={secondary ? "button button-secondary" : "button"}>
      {icon ?? <ArrowRight aria-hidden="true" />} {children}
    </Link>
  );
}

function Alert({ error }: { error: string }) {
  return error ? <StatusMessage tone="error">{error}</StatusMessage> : null;
}

function TripScreen({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <Screen title={title} intro={intro}>
      <div className="stack content-narrow">{children}</div>
    </Screen>
  );
}

function useRider() {
  const router = useRouter();
  const [riderId, setRiderId] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    auth.getSession("rider").then(async (session) => {
      if (session) {
        if (active) setRiderId(session.id);
        return;
      }
      const status = await auth.getSessionStatus("rider");
      if (active) router.replace(status === "expired" ? "/sign-in?expired=1" : "/sign-in");
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [router]);
  return { riderId, failed };
}

type LoadState<T> = { state: "loading" } | { state: "failed" } | { state: "ready"; data: T };

function useTripResource<T>(riderId: string, id: string, load: (riderId: string, id: string) => Promise<T>) {
  const [result, setResult] = useState<LoadState<T>>({ state: "loading" });
  useEffect(() => {
    if (!riderId) return;
    let active = true;
    load(riderId, id).then((data) => {
      if (active) setResult({ state: "ready", data });
    }, () => {
      if (active) setResult({ state: "failed" });
    });
    return () => { active = false; };
  }, [riderId, id, load]);
  return [result, setResult] as const;
}

const openTrip = (riderId: string) => trips.getOpen(riderId);
type ExitCandidate =
  | { state: "open" | "queued"; entryStationId: string }
  | { state: "expired"; id: string };

const tripForExit = async (riderId: string): Promise<ExitCandidate | null> => {
  const current = await trips.getOpen(riderId);
  if (current) return { state: "open", entryStationId: current.entryStationId };
  const pending = (await trips.getQueue(riderId)).at(-1);
  if (pending?.type === "start") return { state: "queued", entryStationId: pending.stationId };
  const latestTicketTrip = (await trips.list(riderId)).find((trip) => trip.source === "ticket");
  return latestTicketTrip?.reason === "trip_expired" ? { state: "expired", id: latestTicketTrip.id } : null;
};
const tripById = (riderId: string, id: string) => trips.get(id, riderId);
const tripList = (riderId: string) => trips.list(riderId);
const manualAllowance = (riderId: string) => trips.getManualAllowance(riderId);

function LoadStatus({ failed }: { failed: boolean }) {
  const { t } = useI18n();
  return failed
    ? <StatusMessage tone="error">{t("trip.genericError")}</StatusMessage>
    : <StatusMessage>{t("trip.loading")}</StatusMessage>;
}

function StationField({ id, label, value, onChange, error }: {
  id: string; label: string; value: string; onChange: (value: string) => void; error?: string;
}) {
  const { t, language } = useI18n();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={id} autoComplete="off" required value={value}
        aria-invalid={Boolean(error)} aria-describedby={error ? id + "-error" : undefined}
        onChange={(event) => onChange(event.currentTarget.value)}>
        <option value="">{t("trip.stationPlaceholder")}</option>
        {config.stations.map((station) => (
          <option key={station.id} value={station.id}>{stationTitle(station.id, language)}</option>
        ))}
      </select>
      {error && <p id={id + "-error"} role="alert">{error}</p>}
    </div>
  );
}

export function Consent() {
  const router = useRouter();
  const { t } = useI18n();
  const { announce } = useReadAloud();
  const [agreed, setAgreed] = useState(false);
  const [adult, setAdult] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agreed || !adult) return;
    announce(t("trip.consented"));
    router.push("/sign-in");
  }
  return (
    <TripScreen title={t("trip.noticeTitle")} intro={t("trip.noticeIntro")}>
      <div className="panel stack">
        <section><h2>{t("trip.dataTitle")}</h2><p>{t("trip.data")}</p></section>
        <section><h2>{t("trip.seeTitle")}</h2><p>{t("trip.see")}</p></section>
        <section><h2>{t("trip.rightsTitle")}</h2><p>{t("trip.rights")}</p></section>
        <details>
          <summary>{t("trip.fullNotice")}</summary>
          <p>{t("trip.fullNoticeCopy")}</p>
          <p><Link href="/help#grievance">{t("trip.reportProblem")}</Link></p>
        </details>
      </div>
      <form onSubmit={submit} className="panel stack">
        <label className="check-row"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.currentTarget.checked)} /> {t("trip.agree")}</label>
        <label className="check-row"><input type="checkbox" required checked={adult} onChange={(e) => setAdult(e.currentTarget.checked)} /> {t("trip.adult")}</label>
        <button type="submit" className="button" disabled={!agreed || !adult}><ArrowRight aria-hidden="true" /> {t("trip.continue")}</button>
      </form>
    </TripScreen>
  );
}

export function DemoPhoneForm() {
  const router = useRouter();
  const { t } = useI18n();
  const { announce } = useReadAloud();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<{ expiresAt: string; resendAt: string } | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const codeInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const timedOut = Boolean(challenge && now >= Date.parse(challenge.expiresAt));
  const wait = challenge ? Math.max(0, Math.ceil((Date.parse(challenge.resendAt) - now) / 1000)) : 0;

  useEffect(() => {
    if (!challenge) return;
    codeInput.current?.focus();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  async function sendCode() {
    if (busy) return;
    if (!/^(?:91)?0{10}$/.test(phone.replace(/\D/g, ""))) {
      setError(t("trip.phoneError", { phone: SAMPLE_PHONE }));
      phoneInput.current?.focus();
      return;
    }
    setError("");
    setBusy(true);
    try {
      const sent = await auth.requestOtp(phone);
      setNow(Date.now());
      setChallenge(sent);
      setCode("");
      announce(t("trip.sent"));
    } catch (cause) {
      setError(errorText(t, cause));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge) return sendCode();
    if (busy || timedOut) return;
    if (!/^\d{6}$/.test(code)) {
      setError(t("trip.codeError", { code: DEMO_OTP }));
      codeInput.current?.focus();
      return;
    }
    setError("");
    setBusy(true);
    try {
      await auth.verifyOtp(phone, code);
      announce(t("trip.signedIn"));
      router.replace("/home");
    } catch (cause) {
      setError(errorText(t, cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} method="post" noValidate className="stack auth-demo-form">
      <div className="field">
        <label htmlFor="rider-phone">{t("trip.phoneLabel")}</label>
        <input id="rider-phone" ref={phoneInput} name="phone" type="tel" autoComplete="tel" inputMode="tel"
          required value={phone} readOnly={Boolean(challenge)} placeholder={SAMPLE_PHONE}
          aria-invalid={Boolean(!challenge && error)} aria-describedby={error && !challenge ? "phone-hint auth-error" : "phone-hint"}
          onChange={(e) => { setPhone(e.currentTarget.value); setError(""); }} />
        <p id="phone-hint" className="muted">{t("trip.samplePhone", { phone: SAMPLE_PHONE })}</p>
      </div>
      {challenge ? <>
        <div className="field">
          <label htmlFor="rider-code">{t("trip.codeLabel")}</label>
          <input id="rider-code" ref={codeInput} name="code" type="text" autoComplete="one-time-code" inputMode="numeric"
            required maxLength={6} value={code} disabled={timedOut}
            aria-invalid={Boolean(error || timedOut)}
            aria-describedby={error || timedOut ? "code-hint auth-error" : "code-hint"}
            onChange={(e) => { setCode(e.currentTarget.value.replace(/\D/g, "")); setError(""); }} />
          <p id="code-hint" className="muted">{t("trip.sampleCode", { code: DEMO_OTP })}</p>
        </div>
        {!timedOut && <StatusMessage tone="success">{t("trip.sent")}</StatusMessage>}
        <div id="auth-error"><Alert error={timedOut ? t("trip.codeExpired") : error} /></div>
        {timedOut
          ? <button className="button" type="button" disabled={busy} onClick={sendCode}><RotateCcw aria-hidden="true" /> {t("trip.tryAgain")}</button>
          : <button className="button" type="submit" disabled={busy}><Check aria-hidden="true" /> {t(busy ? "trip.working" : "trip.signIn")}</button>}
        <button type="button" className="button button-secondary" onClick={sendCode} disabled={busy || wait > 0}>
          <Clock3 aria-hidden="true" /> {wait ? t("trip.resendIn", { seconds: wait }) : t("trip.resend")}
        </button>
        <button type="button" className="button button-quiet" onClick={() => {
          setChallenge(null); setCode(""); setError("");
          phoneInput.current?.focus();
        }} disabled={busy}><ArrowLeft aria-hidden="true" /> {t("trip.editPhone")}</button>
      </> : <>
        <div id="auth-error"><Alert error={error} /></div>
        <button className="button" type="submit" disabled={busy}><Send aria-hidden="true" /> {t(busy ? "trip.sendingCode" : "trip.sendCode")}</button>
      </>}
    </form>
  );
}

function CameraNotice({ reveal, onReveal }: { reveal: boolean; onReveal: () => void }) {
  const { t } = useI18n();
  return (
    <div className="panel stack">
      <div className="trip-camera"><Camera aria-hidden="true" size={42} /></div>
      <p>{t("trip.cameraNotice")}</p>
      <div className="stack">
        <button type="button" className="button button-secondary" disabled><Camera aria-hidden="true" /> {t("trip.camera")}</button>
        <button className="button" type="button" aria-expanded={reveal} onClick={() => {
          onReveal();
          window.requestAnimationFrame(() => document.getElementById("trip-ticket")?.focus());
        }}><TicketIcon aria-hidden="true" /> {t("trip.enterInstead")}</button>
      </div>
    </div>
  );
}

function TicketField({ value, onChange, error, exit = false }: {
  value: string; onChange: (value: string) => void; error?: string; exit?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="field">
      <label htmlFor="trip-ticket">{t(exit ? "trip.exitTicketCode" : "trip.ticketCode")}</label>
      <input id="trip-ticket" name="ticket-code" type="text" autoComplete="off" autoCapitalize="characters"
        spellCheck={false} required maxLength={32} value={value}
        aria-invalid={Boolean(error)} aria-describedby={error ? "ticket-hint ticket-error" : "ticket-hint"}
        onChange={(e) => onChange(e.currentTarget.value)} />
      <p className="muted" id="ticket-hint">{t("trip.ticketHint", { standard: SAMPLE_TICKET_CODES[0], alternate: SAMPLE_TICKET_CODES[1], review: SAMPLE_TICKET_CODES[2] })}</p>
      {error && <p id="ticket-error" role="alert">{error}</p>}
    </div>
  );
}

export function ScanTicket({ manualCode = false }: { manualCode?: boolean }) {
  const router = useRouter();
  const { t, language } = useI18n();
  const { announce } = useReadAloud();
  const { riderId, failed } = useRider();
  const [revealed, setRevealed] = useState(manualCode);
  const [reference, setReference] = useState("");
  const [station, setStation] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ticketError, setTicketError] = useState("");
  const [stationError, setStationError] = useState("");
  const [error, setError] = useState("");
  const [queued, setQueued] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || queued) return;
    if (!confirmed) {
      const validTicket = /^[a-z0-9-]{4,32}$/i.test(reference.trim());
      setTicketError(validTicket ? "" : t("trip.ticketInvalid"));
      setStationError(station ? "" : t("trip.stationRequired"));
      if (validTicket && station) setConfirmed(true);
      return;
    }
    if (!riderId) return;
    setBusy(true);
    setError("");
    try {
      const cleanReference = reference.trim().toUpperCase();
      if (!navigator.onLine) {
        await trips.queueAction({ type: "start", riderId, stationId: station, reference: cleanReference });
        setQueued(true);
        announce(t("trip.entryQueued"));
        return;
      }
      const ticket = await tickets.verify({ riderId, reference: cleanReference, originId: station });
      await trips.start({ riderId, stationId: station, ticketId: ticket.id });
      router.push("/entry-recorded");
    } catch (cause) {
      setError(errorText(t, cause));
      announce(errorText(t, cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <TripScreen title={t(confirmed ? "trip.confirmTitle" : "trip.scanTitle")} intro={t("trip.scanIntro")}>
      <Alert error={failed ? t("trip.genericError") : ""} />
      {!confirmed && !manualCode && <CameraNotice reveal={revealed} onReveal={() => setRevealed(true)} />}
      {revealed && <form className="panel stack" onSubmit={submit} noValidate>
        {confirmed ? <>
          <dl><dt>{t("trip.ticketCode")}</dt><dd>{reference.trim().toUpperCase()}</dd><dt>{t("trip.entryStation")}</dt><dd>{stationLabel(station, language, t)}</dd></dl>
          {queued ? <StatusMessage tone="success">{t("trip.entryQueued")}</StatusMessage>
            : <button className="button" type="submit" disabled={!riderId || busy}><Check aria-hidden="true" /> {t(busy ? "trip.working" : "trip.confirmEntry")}</button>}
          {queued ? <>
            <Go href="/exit" icon={<TicketIcon aria-hidden="true" />}>{t("trip.recordExit")}</Go>
            <Go href="/home" secondary icon={<House aria-hidden="true" />}>{t("trip.home")}</Go>
          </>
            : <button className="button button-secondary" disabled={busy} type="button" onClick={() => { setConfirmed(false); setError(""); }}><ArrowLeft aria-hidden="true" /> {t("trip.edit")}</button>}
        </> : <>
          <TicketField value={reference} onChange={(next) => { setReference(next); setTicketError(""); }} error={ticketError} />
          <StationField id="entry-station" label={t("trip.entryStation")} value={station} onChange={(next) => { setStation(next); setStationError(""); }} error={stationError} />
          <p className="muted">{t("trip.stationCaption")}</p>
          <button className="button" type="submit"><ArrowRight aria-hidden="true" /> {t("trip.reviewEntry")}</button>
        </>}
        <Alert error={error} />
      </form>}
    </TripScreen>
  );
}

function TripFacts({ trip }: { trip: Trip }) {
  const { t, language } = useI18n();
  return (
    <dl className="stack">
      <div><dt>{t("trip.entryStation")}</dt><dd>{stationLabel(trip.entryStationId, language, t)}</dd></div>
      {trip.exitStationId && <div><dt>{t("trip.exitStation")}</dt><dd>{stationLabel(trip.exitStationId, language, t)}</dd></div>}
      <div><dt>{t("trip.started")}</dt><dd><time dateTime={trip.startedAt}>{formatTime(trip.startedAt, language)}</time></dd></div>
      {trip.endedAt && <div><dt>{t("trip.finished")}</dt><dd><time dateTime={trip.endedAt}>{formatTime(trip.endedAt, language)}</time></dd></div>}
    </dl>
  );
}

export function EntryRecorded() {
  const { t, language } = useI18n();
  const { announce } = useReadAloud();
  const { riderId, failed } = useRider();
  const [result] = useTripResource(riderId, "", openTrip);
  const trip = result.state === "ready" ? result.data : null;
  const announced = useRef(false);
  useEffect(() => {
    if (trip && !announced.current) {
      announced.current = true;
      announce(t("trip.entryIntro"));
    }
  }, [announce, t, trip]);
  return (
    <TripScreen title={t("trip.entryTitle")} intro={trip ? t("trip.entryIntro") : undefined}>
      {result.state !== "ready" ? <LoadStatus failed={failed || result.state === "failed"} />
        : trip ? <>
          <div className="panel stack">
            <CircleCheck className="trip-success-icon" size={58} aria-hidden="true" />
            <h2>{stationLabel(trip.entryStationId, language, t)}</h2>
            <p>{t("trip.timeIST")} <time dateTime={trip.startedAt}>{formatTime(trip.startedAt, language, false)}</time></p>
            <h2>{t("trip.exitInstructions")}</h2>
            <p>{t("trip.exitInstructionsCopy")}</p>
            <Go href="/exit" icon={<TicketIcon aria-hidden="true" />}>{t("trip.recordExit")}</Go>
          </div>
          <Go href="/home" secondary icon={<House aria-hidden="true" />}>{t("trip.home")}</Go>
        </> : <>
          <StatusMessage tone="info">{t("trip.noOpen")}</StatusMessage>
          <Go href="/home" icon={<House aria-hidden="true" />}>{t("trip.home")}</Go>
        </>}
    </TripScreen>
  );
}

export function ExitTicket() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { announce } = useReadAloud();
  const { riderId, failed } = useRider();
  const [result] = useTripResource(riderId, "", tripForExit);
  const [revealed, setRevealed] = useState(false);
  const [reference, setReference] = useState("");
  const [station, setStation] = useState("");
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);
  const [ticketError, setTicketError] = useState("");
  const [stationError, setStationError] = useState("");
  const [error, setError] = useState("");
  const trip = result.state === "ready" ? result.data : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !riderId || queued) return;
    const cleanReference = reference.trim().toUpperCase();
    const codeError = /^[A-Z0-9-]{4,32}$/.test(cleanReference) ? "" : t("trip.ticketInvalid");
    const selectedError = !station ? t("trip.stationRequired")
      : trip?.state !== "expired" && trip?.entryStationId === station ? t("trip.rule.same-station") : "";
    setTicketError(codeError);
    setStationError(selectedError);
    if (codeError || selectedError) return;
    setError("");
    setBusy(true);
    try {
      if (!navigator.onLine) {
        await trips.queueAction({ type: "end", riderId, stationId: station, reference: cleanReference });
        setQueued(true);
        announce(t("trip.exitQueued"));
        return;
      }
      if (trip?.state === "queued") await trips.syncQueue(riderId);
      const finished = await trips.end({ riderId, stationId: station, reference: cleanReference });
      router.push("/trip-result/" + finished.id);
    } catch (cause) {
      setError(errorText(t, cause));
      announce(errorText(t, cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <TripScreen title={t("trip.exitTitle")} intro={t("trip.exitIntro")}>
      {result.state !== "ready" ? <LoadStatus failed={failed || result.state === "failed"} />
        : !trip ? <>
          <StatusMessage tone="info">{t("trip.noOpen")}</StatusMessage>
          <Go href="/home" icon={<House aria-hidden="true" />}>{t("trip.home")}</Go>
        </> : trip.state === "expired" ? <>
          <StatusMessage tone="error">{t("trip.rule.trip-expired")}</StatusMessage>
          <Go href="/help#grievance" icon={<MessageCircle aria-hidden="true" />}>{t("trip.reportProblem")}</Go>
          <Go href={"/trip-result/" + trip.id} secondary icon={<FileText aria-hidden="true" />}>{t("trip.resultTitle")}</Go>
        </> : <>
          <p className="tag"><MapPin aria-hidden="true" /> {t("trip.fromStation", { station: stationLabel(trip.entryStationId, language, t) })}</p>
          <CameraNotice reveal={revealed} onReveal={() => setRevealed(true)} />
          {revealed && <form className="panel stack" onSubmit={submit} noValidate>
            <TicketField exit value={reference} onChange={(next) => { setReference(next); setTicketError(""); }} error={ticketError} />
            <StationField id="exit-station" label={t("trip.exitStation")} value={station} onChange={(next) => { setStation(next); setStationError(""); }} error={stationError} />
            <p className="muted">{t("trip.stationCaption")}</p>
            <Alert error={error} />
            {queued ? <>
              <StatusMessage tone="success">{t("trip.exitQueued")}</StatusMessage>
              <Go href="/home" icon={<House aria-hidden="true" />}>{t("trip.home")}</Go>
            </> : <button className="button" type="submit" disabled={busy}><Check aria-hidden="true" /> {t(busy ? "trip.working" : "trip.recordExit")}</button>}
            {error && <Go href="/help#grievance" secondary icon={<MessageCircle aria-hidden="true" />}>{t("trip.reportProblem")}</Go>}
          </form>}
        </>}
    </TripScreen>
  );
}

export function ManualTrip() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { announce } = useReadAloud();
  const { riderId, failed } = useRider();
  const [allowance] = useTripResource(riderId, "", manualAllowance);
  const [entry, setEntry] = useState("");
  const [exit, setExit] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [timeStep, setTimeStep] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remaining = allowance.state === "ready" ? allowance.data : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !riderId) return;
    setChecked(true);
    setError("");
    if (!timeStep) {
      if (!entry || !exit || entry === exit) return;
      setChecked(false);
      setTimeStep(true);
      return;
    }
    const startedAt = localTimeToIso(startTime);
    const endedAt = localTimeToIso(endTime);
    if (!startedAt || !endedAt) {
      setError(t("trip.dateError"));
      return;
    }
    setBusy(true);
    try {
      const trip = await trips.logManual({ riderId, entryStationId: entry, exitStationId: exit, startedAt, endedAt });
      router.push("/trip-result/" + trip.id);
    } catch (cause) {
      setError(errorText(t, cause));
      announce(errorText(t, cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <TripScreen title={t(timeStep ? "trip.manualTimes" : "trip.manualTitle")} intro={t(timeStep ? "trip.manualTimesIntro" : "trip.manualIntro")}>
      <div className="panel stack">
        <span className="tag"><FileText aria-hidden="true" /> {t("trip.selfReported")}</span>
        <p>{t("trip.manualCap")}</p>
        {remaining && <p>{t("trip.manualLeft", { remaining: remaining.remaining, limit: remaining.limit })}</p>}
        {remaining?.nextAllowedAt && <p>{t("trip.manualNext", { time: formatTime(remaining.nextAllowedAt, language) })}</p>}
      </div>
      <form className="panel stack" onSubmit={submit} noValidate>
        {!timeStep ? <>
          <StationField id="manual-entry" label={t("trip.entryStation")} value={entry} onChange={setEntry}
            error={checked && !entry ? t("trip.stationRequired") : undefined} />
          <StationField id="manual-exit" label={t("trip.exitStation")} value={exit} onChange={setExit}
            error={checked ? (!exit ? t("trip.stationRequired") : entry === exit ? t("trip.rule.same-station") : undefined) : undefined} />
          <p className="muted">{t("trip.stationCaption")}</p>
          <button className="button" type="submit" disabled={!riderId}><ArrowRight aria-hidden="true" /> {t("trip.continue")}</button>
        </> : <>
          <p>{t("trip.route", { entry: stationLabel(entry, language, t), exit: stationLabel(exit, language, t) })}</p>
          <div className="field">
            <label htmlFor="manual-start">{t("trip.startTime")}</label>
            <input id="manual-start" name="start" type="datetime-local" required autoComplete="off"
              aria-invalid={checked && !localTimeToIso(startTime)} aria-describedby={error ? "manual-error" : undefined}
              value={startTime} onChange={(e) => { setStartTime(e.currentTarget.value); setError(""); }} />
          </div>
          <div className="field">
            <label htmlFor="manual-end">{t("trip.endTime")}</label>
            <input id="manual-end" name="end" type="datetime-local" required autoComplete="off"
              aria-invalid={checked && !localTimeToIso(endTime)} aria-describedby={error ? "manual-error" : undefined}
              value={endTime} onChange={(e) => { setEndTime(e.currentTarget.value); setError(""); }} />
          </div>
          <button className="button" type="submit" disabled={busy}><Send aria-hidden="true" /> {t(busy ? "trip.working" : "trip.submitTrip")}</button>
          <button className="button button-secondary" type="button" disabled={busy} onClick={() => {
            setTimeStep(false); setChecked(false); setError("");
          }}><ArrowLeft aria-hidden="true" /> {t("trip.edit")}</button>
        </>}
        <div id="manual-error"><Alert error={failed ? t("trip.genericError") : error} /></div>
      </form>
    </TripScreen>
  );
}

function TripOutcome({ trip, riderId, onUpdate }: { trip: Trip; riderId: string; onUpdate: (trip: Trip) => void }) {
  const { t } = useI18n();
  const { announce } = useReadAloud();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isAwarded = trip.status === "verified" || trip.status === "self-reported";
  const isHeld = trip.status === "held";
  const isOpen = trip.status === "open";
  const outcome = isAwarded ? "awarded" : isHeld ? "held" : isOpen ? "open" : "notAwarded";
  const explanation = trip.status === "not-awarded" && trip.reason === "sample_review"
    ? t("trip.reviewDenied") : reasonText(t, trip.reason, outcome + "Copy");
  const Icon = isAwarded ? CircleCheck : isHeld || isOpen ? Clock3 : CircleAlert;

  async function askForReview() {
    if (busy || trip.reviewRequestedAt) return;
    setBusy(true);
    setError("");
    try {
      onUpdate(await trips.askForReview(trip.id, riderId));
      announce(t("trip.reviewRequested"));
    } catch (cause) {
      setError(errorText(t, cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel stack">
      <Icon className={isAwarded ? "trip-success-icon" : undefined} size={56} aria-hidden="true" />
      <h2 aria-live="polite">{t("trip." + outcome)}</h2>
      <StatusTag trip={trip} />
      {isAwarded && <p className="trip-points">{t("trip.points", { points: trip.points })}</p>}
      {!isOpen && <p>{explanation}</p>}
      {isHeld && (trip.reviewRequestedAt ? <StatusMessage tone="success">{t("trip.reviewRequested")}</StatusMessage>
        : <button className="button" type="button" disabled={busy} onClick={askForReview}><MessageCircle aria-hidden="true" /> {t(busy ? "trip.working" : "trip.askReview")}</button>)}
      {trip.status === "not-awarded" && <Go href="/help#grievance" secondary icon={<MessageCircle aria-hidden="true" />}>{t("trip.reportProblem")}</Go>}
      {isOpen && <Go href="/exit" icon={<TicketIcon aria-hidden="true" />}>{t("trip.recordExit")}</Go>}
      <Alert error={error} />
    </div>
  );
}

function OneTrip({ id, showResult }: { id: string; showResult: boolean }) {
  const { t } = useI18n();
  const { announce } = useReadAloud();
  const { riderId, failed } = useRider();
  const [result, setResult] = useTripResource(riderId, id, tripById);
  const trip = result.state === "ready" ? result.data : null;
  const announced = useRef("");
  useEffect(() => {
    if (!showResult || !trip || announced.current === trip.id) return;
    announced.current = trip.id;
    const message = {
      open: "open", verified: "awarded", "self-reported": "awarded", held: "held", "not-awarded": "notAwarded",
    }[trip.status];
    announce(t("trip." + message));
  }, [announce, showResult, t, trip]);

  return (
    <TripScreen title={t(showResult ? "trip.resultTitle" : "trip.detailTitle")}>
      {result.state !== "ready" ? <LoadStatus failed={failed || result.state === "failed"} />
        : trip ? <>
          <TripOutcome trip={trip} riderId={riderId} onUpdate={(updated) => setResult({ state: "ready", data: updated })} />
          <div className="panel"><TripFacts trip={trip} /></div>
        </> : <StatusMessage tone="error">{t("trip.notFound")}</StatusMessage>}
      <Go href="/trips" secondary icon={<ListFilter aria-hidden="true" />}>{t("trip.viewTrips")}</Go>
    </TripScreen>
  );
}

export function TripResult({ id }: { id: string }) {
  return <OneTrip id={id} showResult />;
}

export function TripDetail({ id }: { id: string }) {
  return <OneTrip id={id} showResult={false} />;
}

type TripFilter = "all" | "verified" | "self-reported" | "held" | "not-awarded";
const filters: Record<TripFilter, string> = {
  all: "all", verified: "verified", "self-reported": "selfReported", held: "heldFilter", "not-awarded": "notAwarded",
};

export function TripHistory() {
  const { t, language } = useI18n();
  const { riderId, failed } = useRider();
  const [result] = useTripResource(riderId, "", tripList);
  const [filter, setFilter] = useState<TripFilter>("all");
  const displayed = result.state === "ready"
    ? result.data.filter((trip) => filter === "all" || (filter === "self-reported" ? trip.source === "manual" : trip.status === filter))
    : [];

  return (
    <TripScreen title={t("trip.historyTitle")} intro={t("trip.historyIntro")}>
      <div className="field panel">
        <label htmlFor="trip-filter">{t("trip.filterLabel")}</label>
        <select id="trip-filter" name="trip-filter" autoComplete="off" value={filter} onChange={(e) => setFilter(e.currentTarget.value as TripFilter)}>
          {Object.entries(filters).map(([value, key]) => <option key={value} value={value}>{t("trip." + key)}</option>)}
        </select>
      </div>
      {result.state !== "ready" ? <LoadStatus failed={failed || result.state === "failed"} />
        : !displayed.length ? <div className="panel stack">
          <TrainFront size={44} aria-hidden="true" />
          <StatusMessage tone="info">{t("trip.empty")}</StatusMessage>
          {filter === "all" ? <Go href="/scan" icon={<TicketIcon aria-hidden="true" />}>{t("trip.startFirst")}</Go>
            : <button className="button" type="button" onClick={() => setFilter("all")}><ListFilter aria-hidden="true" /> {t("trip.resetFilter")}</button>}
        </div>
          : <ul className="trip-list stack">
            {displayed.map((trip) => <li key={trip.id}>
              <Link className="panel stack" href={"/trips/" + trip.id}>
                <h2>{routeLabel(trip, language, t)}</h2>
                <time dateTime={trip.startedAt}>{formatTime(trip.startedAt, language)}</time>
                <StatusTag trip={trip} />
                <p>{trip.status === "open" ? t("trip.noPoints") : t("trip.points", { points: trip.points })}</p>
              </Link>
            </li>)}
          </ul>}
    </TripScreen>
  );
}
