"use client";

import {
  ArrowRight, Bell, CarFront, CircleHelp, ClipboardCheck, Coins, Download, FileQuestion, Gift,
  Hand, House, Landmark, Leaf, LogOut, MapPin, ScanLine, Send, Share2,
  Ticket, TrainFront, Trash2, Trophy, WifiOff,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatDate, localeFor, useI18n, type Language, type TextSize } from "@/lib/i18n";
import { auth, config, rewards, trips, ServiceError, type Notification, type QueueSyncResult, type Reward, type Station } from "@/lib/services";
import { useInstallPrompt, useRiderSession } from "../AppShell";
import { BigButton } from "../BigButton";
import { Card } from "../Card";
import { AuditLedger } from "@/components/wallet/AuditLedger";
import { Screen, StatusMessage, useReadAloud } from "../Screen";
import { StatCard } from "../StatCard";
import { TravelCard } from "../TravelCard";
import { SahayataLink } from "../sahayata/SahayataLink";
import { CommuterSettings } from "./CommuterSettings";
import { CommuterSearch } from "./CommuterSearch";
import { StationDirectory } from "../map/StationDirectory";
import { CivicFeedback, CivicTrust, SafetyContacts } from "./CivicSupport";
import { readSample } from "@/lib/services/store";
import { mappedStations } from "@/lib/services/map-gateway";
import { WeeklySavings } from "../dashboard/WeeklySavings";
import { MonthlyImpact } from "../dashboard/MonthlyImpact";
import { dmrvService } from "@/lib/services/dmrvService";
import { riderFaq } from "@/lib/services/rider-faq";

function useData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    load().then((result) => {
      if (active) {
        setData(result);
        setError(false);
      }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [load, version]);
  const refresh = useCallback(() => setVersion((previous) => previous + 1), []);
  return { data, error, refresh };
}

function Loading({ error, retry }: { error: boolean; retry: () => void }) {
  const { t } = useI18n();
  return error ? <div className="stack">
    <StatusMessage tone="error">{t("app.error")}</StatusMessage>
    <BigButton variant="secondary" onClick={retry}>{t("app.retry")}</BigButton>
  </div> : <p role="status">{t("app.loading")}</p>;
}

function LanguageChoices() {
  const { language, setLanguage, t } = useI18n();
  return <fieldset className="choice-group">
    <legend>{t("language.label")}</legend>
    <div className="language-options">
      {(["en", "hi", "awa"] as const).map((option) => <BigButton key={option} variant="secondary"
        aria-pressed={option === language} lang={option} onClick={() => setLanguage(option)}>
        {t(`language.${option}`)}
      </BigButton>)}
    </div>
  </fieldset>;
}

function stationName(station: Station | undefined, language: Language) {
  if (!station) return "";
  if (language === "hi") return station.nameHi;
  if (language === "awa") return station.nameAw;
  return station.name;
}

function localTime(value: string, language: Language) {
  return new Intl.DateTimeFormat(localeFor(language), { timeStyle: "short", timeZone: "Asia/Kolkata" })
    .format(new Date(value));
}

function InstallActions() {
  const { t } = useI18n();
  const { prompt, installed } = useInstallPrompt();
  const [showInstructions, setShowInstructions] = useState(false);
  const [promptUsed, setPromptUsed] = useState(false);
  const [accepted, setAccepted] = useState(false);

  async function install() {
    if (prompt && !promptUsed) {
      setPromptUsed(true);
      try {
        await prompt.prompt();
        const { outcome } = await prompt.userChoice;
        setAccepted(outcome === "accepted");
        if (outcome === "accepted") return;
      } catch {
        // The browser can expire a deferred installation prompt.
      }
    }
    setShowInstructions(true);
  }

  return <section className="panel stack">
      <h2>{t("welcome.install")}</h2>
      <div className="button-row welcome-actions">
        <BigButton variant="secondary" onClick={() => void install()} disabled={installed || accepted}
          icon={<Download aria-hidden="true" />} aria-expanded={showInstructions} aria-controls="install-help">
          {t(installed || accepted ? "welcome.installed" : "welcome.install")}
        </BigButton>
      </div>
      <section id="install-help" hidden={!showInstructions} className="stack-tight">
        <h2>{t("welcome.iosTitle")}</h2>
        <ol className="native-list">
          <li>{t("welcome.iosShare")}</li>
          <li>{t("welcome.iosAdd")}</li>
        </ol>
        <p className="muted">{t("welcome.otherInstall")}</p>
      </section>
  </section>;
}

async function homeData(riderId: string) {
  const [balance, open, allowance, history, stations, commute, receipts, queue, savedJourneys] = await Promise.all([
    rewards.getBalance(riderId), trips.getOpen(riderId), trips.getManualAllowance(riderId),
    trips.list(riderId), config.listStations(), readSample((state) => state.commuterProfiles?.[riderId]), dmrvService.list(riderId),
    trips.getQueue(riderId), readSample((state) => state.savedJourneys?.[riderId] ?? []),
  ]);
  const pending = queue.length + receipts.filter(({ receipt }) => !receipt).length;
  return { balance, open, allowance, history: history.filter((trip) => trip.status !== "open").slice(0, 3), stations, commute, receipts, pending, savedJourneys, fetchedAt: Date.now() };
}

export function RiderHome() {
  const { id, name: riderName, source } = useRiderSession();
  const { t, language } = useI18n();
  useEffect(() => {
    const hash = window.location.hash;
    if (hash === "#journey-planner" || hash === "#log-trip") {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: "nearest" });
    }
  }, []);
  const load = useCallback(() => homeData(id), [id]);
  const { data, error, refresh } = useData(load);
  useEffect(() => {
    const update = () => refresh();
    window.addEventListener("suryakranti:dmrv-sync", update);
    return () => window.removeEventListener("suryakranti:dmrv-sync", update);
  }, [refresh]);
  const name = (stationId: string | null) => stationName(data?.stations.find((station) => station.id === stationId), language);
  return <Screen className="civic-home" title={t("home.title")} intro={t("home.hello", { name: riderName })} eyebrow={t("app.context")}
    actions={<SahayataLink />} headerArtwork={<div className="home-artwork">
      <Image src="/heritage/lucknow-metro-at-dusk.webp" alt="" fill
        sizes="(max-width: 767px) 100vw, (max-width: 1023px) 48vw, 550px" />
    </div>}>
    <div className="stack">
      <nav className="home-taskbar" aria-label="Commuter shortcuts">
        <BigButton id="journey-planner" href="/map" icon={<MapPin size={19} aria-hidden="true" />}>Plan a journey</BigButton>
        <BigButton id="log-trip" href="/scan" variant="secondary" icon={<ScanLine size={19} aria-hidden="true" />}>Log a Metro Trip / Scan Ticket</BigButton>
        <BigButton href="/dashboard/leaderboard" variant="quiet" icon={<Trophy size={19} aria-hidden="true" />}>{t("dashboard.entry")}</BigButton>
      </nav>
      <CommuterSearch />
      <BigButton href="/dashboard/map-hub?view=air" variant="secondary">{language === "en" ? "CCS Airport · Air to Metro" : "सीसीएस हवाई अड्डा · विमान से मेट्रो"}</BigButton>
      {data ? <div className="civic-bento home-bento">
          <WeeklySavings ledger={{ receipts: data.receipts, timestamp: data.fetchedAt }} />
          <MonthlyImpact receipts={data.receipts} timestamp={data.fetchedAt} commute={data.commute} />
          <div className="panel balance-card">
            <StatCard label="Green Points" value={t("points.withNumber", { points: source === "hosted"
              ? data.receipts.reduce((sum, { receipt }) => sum + (receipt?.greenPoints ?? 0), 0) : data.balance })}
              detail={source === "hosted" ? "From verified receipts synced to this device." : t("home.balanceCopy")} icon={<Coins aria-hidden="true" />} />
            {source !== "hosted" && <BigButton href="/rewards" variant="secondary">{t("nav.rewards")}</BigButton>}
          </div>
          {data.open && <section className="panel stack home-current">
            <h2>{t("home.progress")}</h2>
            <p>{t("home.openTrip", { station: name(data.open.entryStationId), time: localTime(data.open.startedAt, language) })}</p>
            <BigButton href="/exit" icon={<TrainFront aria-hidden="true" />}>{t("home.exit")}</BigButton>
          </section>}
          <section className="panel stack home-recent">
            <h2>Recent rides &amp; audit receipts</h2>
            {data.receipts.slice(0, 3).map((record) => <article className="home-audit-row" key={record.input.ticketCode}>
              <div><strong>{record.input.mode === "metro" ? "Metro" : "Metro + EV feeder"}</strong>
                <p>{formatDate(record.capturedAt, language)} · {record.receipt?.status === "verified" ? "Verified" :
                  record.receipt?.status === "held" ? "Held for Review" : "Pending verification"}</p></div>
              {record.receipt && <div><code className="audit-badge">{record.receipt.auditId}</code>
                <p>+{record.receipt.greenPoints} Green Points</p></div>}
            </article>)}
            {data.history.length ? data.history.map((trip) => <TravelCard key={trip.id} href={`/trips/${trip.id}`}
              route={[name(trip.entryStationId), name(trip.exitStationId)].filter(Boolean).join(" → ")}
              date={formatDate(trip.startedAt, language)}
              status={t(`tripStatus.${trip.source === "manual" ? "self-reported" : trip.status}`)}
              points={t("points.withNumber", { points: trip.points })} />)
              : !data.receipts.length && <div className="empty-state"><TrainFront aria-hidden="true" /><p>{t("home.noTrips")}</p></div>}
            <BigButton href="/trips" variant="secondary" icon={<ArrowRight aria-hidden="true" />}>{t("home.allTrips")}</BigButton>
          </section>
          <section className="panel stack home-log">
            <h2>{t("home.ride")}</h2>
            <BigButton href="/scan" icon={<ScanLine aria-hidden="true" />}>Log a completed ride</BigButton>
            {source !== "hosted" && <>
            <BigButton href={data.open ? "/exit" : "/scan?flow=gate"} variant="secondary" icon={<ScanLine aria-hidden="true" />}>Try separate entry and exit</BigButton>
            <BigButton href={data.open ? "/exit" : "/scan?code=1"} variant="secondary" icon={<Ticket aria-hidden="true" />}>{t("home.enterCode")}</BigButton>
            <BigButton href="/manual" variant="quiet" icon={<Hand aria-hidden="true" />}>{t("home.manual")}</BigButton>
            <p><strong>{t("tripStatus.self-reported")}</strong> · {t("home.allowance", { remaining: data.allowance.remaining, limit: data.allowance.limit })}</p>
            </>}
          </section>
          <section className="panel stack home-plan">
            <h2>{t("home.plan")}</h2>
            {data.pending > 0 && <p role="status"><strong>{t("home.pendingSync", { count: data.pending })}</strong> · <BigButton href="/offline" variant="quiet">{t("offline.title")}</BigButton></p>}
            <div className="button-row">
              <BigButton variant="secondary" href="/map" icon={<MapPin aria-hidden="true" />}>{t("mapHub.entry")}</BigButton>
              <BigButton variant="secondary" href="/dashboard/ride-connect" icon={<CarFront aria-hidden="true" />}>{t("rideConnect.title")}</BigButton>
              {(["home", "work"] as const).map((kind) => {
                const stop = mappedStations.find(({ station }) => station.id === data.commute?.[kind]);
                return stop && <BigButton key={kind} variant="secondary" href={`/dashboard/map-hub?view=transit&station=${stop.station.id}`}>
                  {kind === "home" ? "Home" : "Work"} · {stationName(stop.station, language)}
                </BigButton>;
              })}
            </div>
            <details><summary>{t("home.savedJourneys")}</summary>
              {data.savedJourneys.length ? <ul className="native-list">{data.savedJourneys.slice(0, 4).map(({ path, label }) =>
                <li key={path}><BigButton href={path.startsWith("/map?") ? path : "/map"} variant="quiet">{label}</BigButton></li>)}</ul>
                : <p>{t("home.noSavedJourneys")}</p>}
            </details>
          </section>
          <section className="panel stack home-plan">
            <h2>EV Charging &amp; Battery Swapping</h2>
            <p>Find a fast charger or check the swap network for your two- or three-wheeler.</p>
            <BigButton href="/dashboard/wallet?tab=ev#ev-finder" variant="secondary">Find chargers and swap stations</BigButton>
          </section>
          <div className="home-plan"><AuditLedger riderId={id} hosted={source === "hosted"} compact /></div>
          <div className="home-session">
            <div className="button-row">
              <BigButton href="/help" variant="quiet" icon={<CircleHelp aria-hidden="true" />}>{t("nav.help")}</BigButton>
            </div>
            <BigButton href="/ending" variant="quiet" icon={<ClipboardCheck aria-hidden="true" />}>{t("home.end")}</BigButton>
          </div>
      </div> : <Loading error={error} retry={refresh} />}
    </div>
  </Screen>;
}

const rewardIcons = { heritage: Landmark, transit: Ticket, garden: Leaf };

export function RewardsPage() {
  const router = useRouter();
  const { id } = useRiderSession();
  const { t, language } = useI18n();
  const load = useCallback(async () => {
    const [items, balance] = await Promise.all([rewards.list(), rewards.getBalance(id)]);
    return { items, balance };
  }, [id]);
  const { data, error, refresh } = useData(load);
  const [selected, select] = useState<Reward>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(false);

  async function redeem() {
    if (!selected) return;
    setBusy(true);
    setFailure(false);
    try {
      const receipt = await rewards.redeem(id, selected.id);
      router.push(`/redeem-result?ref=${encodeURIComponent(receipt.reference)}`);
    } catch (error) {
      if (error instanceof ServiceError && error.code === "insufficient_points") {
        router.push("/redeem-result?insufficient=1");
      } else {
        setFailure(true);
        setBusy(false);
      }
    }
  }

  return <Screen title={t("rewards.title")} intro={t("rewards.intro")}>
    {!data ? <Loading error={error} retry={refresh} /> : <div className="stack">
      <div className="panel balance-card">
        <StatCard label={t("home.balance")} value={t("points.withNumber", { points: data.balance })} icon={<Coins aria-hidden="true" />} />
      </div>
      {selected && <section className="panel stack content-narrow" aria-labelledby="reward-confirm-title">
        <h2 id="reward-confirm-title" tabIndex={-1} ref={(element) => element?.focus()}>{t("rewards.confirm")}</h2>
        <p>{t("rewards.confirmCopy", { cost: selected.cost, name: selected.name[language] })}</p>
        {failure && <StatusMessage tone="error">{t("app.error")}</StatusMessage>}
        <div className="button-row">
          <BigButton onClick={() => void redeem()} disabled={busy} icon={<Gift aria-hidden="true" />}>
            {t(busy ? "app.loading" : "rewards.confirm")}
          </BigButton>
          <BigButton variant="secondary" disabled={busy} onClick={() => {
            select(undefined);
            document.getElementById(`redeem-${selected.id}`)?.focus();
          }}>{t("app.cancel")}</BigButton>
        </div>
      </section>}
      <ul className="reward-grid">
        {data.items.map((item) => {
          const Icon = rewardIcons[item.kind];
          const missing = Math.max(0, item.cost - data.balance);
          return <li key={item.id} className="panel reward-card">
            <div className="stat-icon"><Icon aria-hidden="true" /></div>
            <h2>{item.name[language]}</h2>
            <p>{t("points.withNumber", { points: item.cost })}</p>
            <BigButton disabled={missing > 0 || busy} id={`redeem-${item.id}`} onClick={() => select(item)}
              aria-describedby={missing ? `needs-${item.id}` : undefined} icon={<Gift aria-hidden="true" />}>{t("rewards.redeem")}</BigButton>
            {missing > 0 && <p id={`needs-${item.id}`} className="muted">{t("rewards.need", { amount: missing })}</p>}
          </li>;
        })}
      </ul>
    </div>}
  </Screen>;
}

export function RedeemResult({ reference, insufficient }: { reference?: string; insufficient: boolean }) {
  const { id } = useRiderSession();
  const { t, language, voice } = useI18n();
  const { announce } = useReadAloud();
  const load = useCallback(async () => {
    const [receipts, catalogue, balance] = await Promise.all([
      rewards.listRedemptions(id), rewards.list(), rewards.getBalance(id),
    ]);
    const receipt = receipts.find((item) => item.reference === reference);
    return { receipt, reward: catalogue.find((item) => item.id === receipt?.rewardId), balance };
  }, [id, reference]);
  const { data, error, refresh } = useData(load);
  const title = insufficient ? t("rewards.failure") : !data ? t("app.loading")
    : data.receipt ? t("rewards.success") : t("rewards.receiptMissing");

  useEffect(() => {
    if ((insufficient || data?.receipt) && voice) announce(title);
    // Announce once when the receipt or the failure becomes available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.receipt?.reference, insufficient]);

  return <Screen title={title}>
    <div className="panel content-narrow stack">
      {insufficient && <StatusMessage tone="error">{t("rewards.failure")}</StatusMessage>}
      {data ? <dl className="receipt">
        {data.receipt && <>
          <div><dt>{t("rewards.title")}</dt><dd>{data.reward?.name[language]}</dd></div>
          <div><dt>{t("rewards.ref")}</dt><dd>{data.receipt.reference}</dd></div>
          <div><dt>{t("rewards.cost")}</dt><dd>{t("points.withNumber", { points: data.receipt.cost })}</dd></div>
        </>}
        <div><dt>{t("rewards.balance")}</dt><dd>{t("points.withNumber", { points: data.balance })}</dd></div>
      </dl> : <Loading error={error} retry={refresh} />}
      <BigButton href="/rewards" variant="secondary" icon={<Gift aria-hidden="true" />}>{t("rewards.back")}</BigButton>
    </div>
  </Screen>;
}

export function NotificationsPage() {
  const { id } = useRiderSession();
  const { t, language } = useI18n();
  const load = useCallback(() => rewards.listNotifications(id), [id]);
  const { data, error, refresh } = useData(load);
  const [pending, setPending] = useState("");
  const [markError, setMarkError] = useState(false);
  const messageFor = (item: Notification) => item.type === "points-awarded"
    ? t("updates.points", { points: item.points }) : t(`updates.${item.decision ?? "confirmed"}`);

  async function markRead(notificationId: string) {
    setPending(notificationId);
    setMarkError(false);
    try {
      await rewards.markNotificationRead(id, notificationId);
      refresh();
    } catch {
      setMarkError(true);
    } finally {
      setPending("");
    }
  }

  return <Screen title={t("updates.title")}>
    <div className="panel stack content-narrow">
      {markError && <StatusMessage tone="error">{t("app.error")}</StatusMessage>}
      {!data ? <Loading error={error} retry={refresh} /> : data.length ? <ul className="stack">
        {data.map((item) => <li key={item.id} className="list-row stack-tight">
          <span role="status" className="tag">{t(item.read ? "updates.read" : "updates.unread")}</span>
          <p>{messageFor(item)}</p>
          <time dateTime={item.createdAt} className="muted">{formatDate(item.createdAt, language, true)}</time>
          {!item.read && <BigButton variant="secondary" disabled={!!pending} onClick={() => void markRead(item.id)}
            icon={<Bell aria-hidden="true" />}>{t(pending === item.id ? "app.loading" : "updates.mark")}</BigButton>}
        </li>)}
      </ul> : <div className="empty-state">
        <Bell aria-hidden="true" /><p>{t("updates.empty")}</p>
        <BigButton href="/home" icon={<House aria-hidden="true" />}>{t("app.goHome")}</BigButton>
      </div>}
    </div>
  </Screen>;
}

export function SettingsPage() {
  const router = useRouter();
  const { id, source } = useRiderSession();
  const { t, textSize, setPreferences, voice, notifications } = useI18n();
  const [deleteStep, setDeleteStep] = useState(0);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [inputError, setInputError] = useState(false);
  const [failed, setFailed] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [deviceSignOutBusy, setDeviceSignOutBusy] = useState(false);
  const [deviceSignOut, setDeviceSignOut] = useState<"success" | "error">();

  async function signOutOtherDevices() {
    if (deviceSignOutBusy) return;
    setDeviceSignOutBusy(true);
    setDeviceSignOut(undefined);
    try {
      const response = await fetch("/api/session", { method: "PATCH", signal: AbortSignal.timeout(12_000) });
      setDeviceSignOut(response.ok ? "success" : "error");
    } catch { setDeviceSignOut("error"); }
    finally { setDeviceSignOutBusy(false); }
  }

  async function erase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typed.trim() !== "DELETE") {
      setInputError(true);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await auth.deleteAccount(id);
      router.replace("/?deleted=1");
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return <Screen title={t("settings.title")}>
    <div className="civic-settings">
      <Card as="section" className="stack">
        <h2>{t("settings.display")}</h2>
        <LanguageChoices />
        <div className="field">
          <label htmlFor="text-size">{t("settings.textSize")}</label>
          <select id="text-size" value={textSize} autoComplete="off" onChange={(event) => setPreferences({ textSize: event.target.value as TextSize })}>
            {(["normal", "large", "extra"] as const).map((size) => <option value={size} key={size}>{t(`settings.${size}`)}</option>)}
          </select>
        </div>
      </Card>
      <section className="panel stack">
        <h2>{t("settings.preferences")}</h2>
        <label className="check-row"><input type="checkbox" checked={voice} onChange={(event) => setPreferences({ voice: event.target.checked })} />{t("settings.voice")}</label>
        <label className="check-row"><input type="checkbox" checked={notifications}
          onChange={(event) => setPreferences({ notifications: event.target.checked })} />{t("updates.title")}</label>
      </section>
      <CommuterSettings />
      <InstallActions />
      {source !== "hosted" && <section className="panel stack">
        <h2>{t("settings.account")}</h2>
        {deleteStep === 0 ? <BigButton variant="secondary" icon={<Trash2 aria-hidden="true" />}
          onClick={() => setDeleteStep(1)}>{t("settings.delete")}</BigButton> : <div className="stack">
          <p>{t("settings.deleteIntro")}</p>
          {deleteStep === 1 ? <BigButton onClick={() => setDeleteStep(2)} icon={<ArrowRight aria-hidden="true" />}>
            {t("settings.deleteContinue")}
          </BigButton> : <form onSubmit={erase} className="stack">
            <div className="field">
              <label htmlFor="delete-account">{t("settings.deleteType")}</label>
              <input id="delete-account" type="text" autoComplete="off" value={typed}
                aria-invalid={inputError} aria-describedby={inputError ? "delete-error" : undefined}
                onChange={(event) => { setTyped(event.target.value); setInputError(false); }} />
            </div>
            {inputError && <p id="delete-error" role="alert">{t("settings.deleteError")}</p>}
            {failed && <StatusMessage tone="error">{t("app.error")}</StatusMessage>}
            <BigButton type="submit" disabled={busy} icon={<Trash2 aria-hidden="true" />}>
              {t(busy ? "app.loading" : "settings.delete")}
            </BigButton>
          </form>}
          <BigButton disabled={busy} variant="quiet" onClick={() => {
            setDeleteStep(0); setTyped(""); setInputError(false); setFailed(false);
          }}>{t("app.cancel")}</BigButton>
        </div>}
      </section>}
      {source === "hosted" && <section className="panel stack">
        <h2>{t("settings.account")}</h2>
        <p className="muted">Signing out clears this account’s trip history and preferences saved by Suryakranti on this device. Pending trips on this device are cleared too.</p>
        <BigButton variant="secondary" disabled={deviceSignOutBusy} onClick={() => void signOutOtherDevices()}>{t("privacy.signOutOthers")}</BigButton>
        {deviceSignOut && <StatusMessage tone={deviceSignOut}>{t(deviceSignOut === "success" ? "privacy.othersSignedOut" : "privacy.othersSignOutFailed")}</StatusMessage>}
        <BigButton href="/account-deletion" prefetch={false} variant="secondary" icon={<Trash2 aria-hidden="true" />}>{t("privacy.deleteTitle")}</BigButton>
        <BigButton href="/privacy" variant="quiet">{t("privacy.title")}</BigButton>
      </section>}
      <BigButton href="/ending" variant="quiet" icon={<ClipboardCheck aria-hidden="true" />}>{t("home.end")}</BigButton>
      <BigButton variant="secondary" icon={<LogOut aria-hidden="true" />} onClick={() => void auth.logout("rider")
        .then(() => window.location.replace("/"), () => setSignOutError(true))}>{t("app.signOut")}</BigButton>
      {signOutError && <StatusMessage tone="error">{t("session.signOutError")}</StatusMessage>}
    </div>
  </Screen>;
}

const faqIcons = { scan: ScanLine, points: Coins, manual: Hand, hold: FileQuestion };

export function HelpPage({ supportEmail }: { supportEmail?: string }) {
  const { t } = useI18n();
  const [question, setQuestion] = useState("");
  const value = question.trim().toLocaleLowerCase();
  const answers = riderFaq.filter(({ question, answer, terms }) => !value || `${t(question)} ${t(answer)} ${terms.join(" ")}`.toLocaleLowerCase().includes(value));
  useEffect(() => {
    function expandLinkedAnswer() {
      const linked = riderFaq.find(({ id }) => window.location.hash === `#faq-${id}`);
      const details = linked && document.getElementById(`faq-${linked.id}`);
      if (details instanceof HTMLDetailsElement) {
        details.open = true;
        details.scrollIntoView({ block: "start" });
      }
    }
    expandLinkedAnswer();
    window.addEventListener("hashchange", expandLinkedAnswer);
    return () => window.removeEventListener("hashchange", expandLinkedAnswer);
  }, []);
  return <Screen title={t("help.title")}>
    <div className="civic-settings">
      <section className="panel stack">
        <h2>{t("help.faq")}</h2>
        <label className="field">{t("help.search")}<input type="search" maxLength={80} value={question}
          onChange={(event) => setQuestion(event.currentTarget.value)} /></label>
        {value && <p role="status">{t("search.matches", { count: answers.length })}</p>}
        {answers.map(({ id, question, answer }) => {
          const Icon = faqIcons[id];
          return <details id={`faq-${id}`} className="faq station-row" key={id}>
            <summary><Icon size={20} aria-hidden="true" />{t(question)}</summary><p>{t(answer)}</p>
          </details>;
        })}
      </section>
      <SafetyContacts />
      <CivicTrust />
      <CivicFeedback supportEmail={supportEmail} />
      <section className="panel stack">
        <h2>{t("help.guide")}</h2>
        <ol className="native-list">{["help.step1", "help.step2", "help.step3"].map((key) => <li key={key}>{t(key)}</li>)}</ol>
      </section>
    </div>
  </Screen>;
}

export function StationMap({ initialStation }: { initialStation?: string }) {
  const { t } = useI18n();
  return <Screen title={t("stations.title")} intro={t("stations.redLine")}>
    <StationDirectory initialStation={initialStation} />
  </Screen>;
}

export function Ending() {
  const session = useRiderSession();
  const { t } = useI18n();
  const [shareStatus, setShareStatus] = useState<"copied" | "error" | null>(null);
  const [signOutError, setSignOutError] = useState(false);
  const load = useCallback(async () => {
    const [history, balance] = await Promise.all([trips.list(session.id), rewards.getBalance(session.id)]);
    const completed = history.filter((trip) => trip.status !== "open" && Date.parse(trip.loggedAt) >= Date.parse(session.startedAt));
    return { count: completed.length, earned: completed.reduce((total, trip) => total + trip.points, 0), balance };
  }, [session.id, session.startedAt]);
  const { data, error, refresh } = useData(load);

  async function share() {
    setShareStatus(null);
    const url = new URL("/", window.location.href).href;
    try {
      if (navigator.share) await navigator.share({ title: t("app.name"), text: t("ending.shareText"), url });
      else {
        await navigator.clipboard.writeText(url);
        setShareStatus("copied");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShareStatus("error");
    }
  }

  return <Screen title={t("ending.title")} intro={t("ending.intro")}>
    <div className="panel stack content-narrow">
      {data ? <dl className="receipt">
        <div><dt>{t("ending.trips")}</dt><dd>{data.count}</dd></div>
        <div><dt>{t("ending.earned")}</dt><dd>{t("points.withNumber", { points: data.earned })}</dd></div>
        <div><dt>{t("home.balance")}</dt><dd>{t("points.withNumber", { points: data.balance })}</dd></div>
      </dl> : <Loading error={error} retry={refresh} />}
      <BigButton href="/home" icon={<House aria-hidden="true" />}>{t("app.goHome")}</BigButton>
      <BigButton variant="secondary" icon={<Share2 aria-hidden="true" />} onClick={() => void share()}>{t("ending.share")}</BigButton>
      <BigButton variant="quiet" icon={<LogOut aria-hidden="true" />} onClick={() => void auth.logout("rider")
        .then(() => window.location.replace("/"), () => setSignOutError(true))}>{t("app.signOut")}</BigButton>
      {signOutError && <StatusMessage tone="error">{t("session.signOutError")}</StatusMessage>}
      {shareStatus && <StatusMessage tone={shareStatus === "error" ? "error" : "success"}>
        {t(shareStatus === "error" ? "app.error" : "ending.linkCopied")}
      </StatusMessage>}
    </div>
  </Screen>;
}

async function queuedCount() {
  const session = await auth.getSession("rider");
  return session ? (await trips.getQueue(session.id)).length : 0;
}

export function OfflinePage() {
  const { t } = useI18n();
  const { data, error, refresh } = useData(queuedCount);
  const [result, setResult] = useState<QueueSyncResult>();
  const [disconnected, setDisconnected] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function synced(event: Event) {
      setResult((event as CustomEvent<QueueSyncResult>).detail);
      setDisconnected(false);
    }
    window.addEventListener("suryakanti:queue-sync", synced);
    return () => window.removeEventListener("suryakanti:queue-sync", synced);
  }, []);

  async function sync() {
    if (!navigator.onLine) { setDisconnected(true); return; }
    setDisconnected(false);
    setBusy(true);
    try {
      const session = await auth.getSession("rider");
      setResult(session ? await trips.syncQueue(session.id) : { synced: 0, failed: 0, remaining: 0, errors: [] });
    } finally {
      setBusy(false);
    }
  }

  return <Screen title={t("offline.title")} intro={t("offline.intro")}>
    <div className="panel stack content-narrow">
      {data !== undefined || result ? <StatCard label={t("offline.queue")} value={result?.remaining ?? data ?? 0}
        icon={<WifiOff aria-hidden="true" />} /> : <Loading error={error} retry={refresh} />}
      {result && <StatusMessage>{t("offline.synced", { synced: result.synced, failed: result.failed, remaining: result.remaining })}</StatusMessage>}
      {disconnected && <StatusMessage tone="error">{t("offline.connect")}</StatusMessage>}
      <BigButton disabled={busy} onClick={() => void sync()} icon={<Send aria-hidden="true" />}>
        {t(busy ? "app.loading" : "offline.sync")}
      </BigButton>
      <BigButton href="/" variant="secondary" icon={<House aria-hidden="true" />}>{t("app.goHome")}</BigButton>
    </div>
  </Screen>;
}

export function SystemError({ type, reset }: { type: "404" | "500"; reset?: () => void }) {
  const { t } = useI18n();
  return <Screen title={t(`error.${type}`)} intro={t(`error.${type}Copy`)}>
    <div className="panel content-narrow stack empty-state">
      <CircleHelp size={42} aria-hidden="true" />
      <BigButton href="/" icon={<House aria-hidden="true" />}>{t("app.goHome")}</BigButton>
      {reset && <BigButton variant="secondary" onClick={reset}>{t("app.retry")}</BigButton>}
    </div>
  </Screen>;
}
