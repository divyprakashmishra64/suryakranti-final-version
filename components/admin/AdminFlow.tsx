"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, BarChart3, ClipboardList, Download, History, Settings, ShieldCheck } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Screen, StatusMessage, useReadAloud } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { ruleMessages } from "@/lib/rules";
import {
  audit, auth, config, DEMO_STAFF_EMAIL, DEMO_STAFF_PASSWORD, flags, trips,
} from "@/lib/services";

type Session = Awaited<ReturnType<typeof auth.staffSignIn>>;
type Flag = NonNullable<Awaited<ReturnType<typeof flags.get>>>;
type Trip = Awaited<ReturnType<typeof trips.list>>[number];
type Language = ReturnType<typeof useI18n>["language"];
type Translate = ReturnType<typeof useI18n>["t"];
type StaffRole = "reviewer" | "admin";

const stations = config.stations;
const dateOptions = { timeZone: "Asia/Kolkata" } as const;
const tableWrapStyle = { overflowX: "auto" } as const;
const tableStyle = { width: "100%", minWidth: "760px", textAlign: "start" } as const;
const dateKey = (value: string | Date) => new Date(value).toLocaleDateString("en-CA", dateOptions);
const today = () => dateKey(new Date());
const roleKey = (role: StaffRole) => role === "admin" ? "admin.administrator" : "admin.reviewer";

const adminLinks = [
  { href: "/admin", label: "admin.overview", Icon: BarChart3 },
  { href: "/admin/review", label: "admin.queue", Icon: ClipboardList },
  { href: "/admin/audit", label: "admin.audit", Icon: History },
  { href: "/admin/export", label: "admin.export", Icon: Download },
  { href: "/admin/settings", label: "admin.settings", Icon: Settings },
];

function dayOffset(date: string, days: number) {
  const result = new Date(`${date}T12:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function stationName(id: string, language: Language) {
  const station = stations.find((item) => item.id === id);
  if (!station) return id;
  if (language === "hi") return station.nameHi;
  if (language === "awa") return station.nameAw;
  return station.name;
}

function formatTime(value: string, language: Language) {
  return new Intl.DateTimeFormat(language === "en" ? "en-IN" : "hi-IN", {
    ...dateOptions,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDate(value: string, language: Language) {
  return new Intl.DateTimeFormat(language === "en" ? "en-IN" : "hi-IN", {
    ...dateOptions,
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function flagRule(rule: Flag["rule"], t: Translate) {
  const key = `admin.${rule}`;
  const label = t(key);
  return label === key ? ruleMessages[rule] : label;
}

function useAdminData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: boolean }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    load().then((data) => {
      if (active) setState({ data });
    }).catch(() => {
      if (active) setState({ error: true });
    });
    return () => { active = false; };
  }, [load, attempt]);

  return {
    ...state,
    retry: () => {
      setState({});
      setAttempt((value) => value + 1);
    },
  };
}

function AdminLoad({ error, retry }: { error?: boolean; retry: () => void }) {
  const { t } = useI18n();
  if (!error) return <StatusMessage>{t("admin.loading")}</StatusMessage>;
  return (
    <div className="stack">
      <StatusMessage tone="error">{t("admin.error")}</StatusMessage>
      <button className="button-secondary" type="button" onClick={retry}>{t("admin.retry")}</button>
    </div>
  );
}

export function AdminFrame({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { announce } = useReadAloud();
  const path = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const isSignIn = path === "/admin/sign-in";

  useEffect(() => {
    if (isSignIn) return;
    let active = true;
    auth.getSession("staff").then((current) => {
      if (!active) return;
      if (current && current.role !== "rider") setSession(current);
      else router.replace("/admin/sign-in");
    }).catch(() => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [isSignIn, path, router]);

  async function changeSession(role?: StaffRole) {
    setBusy(true);
    setError(false);
    try {
      if (role) {
        setSession(await auth.demoLogin(role));
        announce(t(roleKey(role)));
      } else {
        await auth.logout("staff");
        setSession(null);
        announce(t("admin.signOutDone"));
        router.replace("/admin/sign-in");
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (isSignIn) return children;
  if (!session || session.role === "rider") {
    return (
      <Screen title={t("admin.portal")}>
        {error ? <StatusMessage tone="error">{t("admin.error")}</StatusMessage> : <StatusMessage>{t("admin.loading")}</StatusMessage>}
      </Screen>
    );
  }

  const alternateRole = session.role === "admin" ? "reviewer" : "admin";
  return (
    <div className="admin-frame">
      <nav className="admin-nav panel stack" aria-label={t("admin.portal")}>
        <div className="button-row">
          <strong><ShieldCheck aria-hidden="true" size={20} /> {t("admin.portal")}</strong>
          <span className="tag">{t(roleKey(session.role))}</span>
        </div>
        <div className="admin-nav-links button-row">
          {adminLinks.map(({ href, label, Icon }) => {
            const current = href === "/admin" ? path === href : path.startsWith(href);
            return (
              <Link className={current ? "button-secondary" : "button-quiet"} href={href} key={href} aria-current={current ? "page" : undefined}>
                <Icon size={19} aria-hidden="true" /> {t(label)}
              </Link>
            );
          })}
        </div>
        <div className="button-row">
          <button type="button" className="button-quiet" disabled={busy} onClick={() => void changeSession(alternateRole)}>
            {t("admin.switchRole")} · {t(roleKey(alternateRole))}
          </button>
          <button type="button" className="button-quiet" disabled={busy} onClick={() => void changeSession()}>{t("admin.signOut")}</button>
        </div>
        {error && <StatusMessage tone="error">{t("admin.error")}</StatusMessage>}
      </nav>
      {children}
    </div>
  );
}

export function AdminSignIn() {
  const { t } = useI18n();
  const { announce } = useReadAloud();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("reviewer");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event?: FormEvent<HTMLFormElement>, demoRole?: StaffRole) {
    event?.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (demoRole) await auth.demoLogin(demoRole);
      else await auth.staffSignIn(email, password, role);
      announce(t(roleKey(demoRole ?? role)));
      router.replace("/admin");
    } catch {
      setError(demoRole ? "admin.error" : "admin.signInError");
      setBusy(false);
    }
  }

  return (
    <Screen title={t("admin.signIn")} intro={t("admin.signInIntro")}>
      <form className="panel stack" onSubmit={(event) => void signIn(event)}>
        <p id="admin-demo-credentials" className="muted">
          {t("admin.passwordHelp")} <code>{DEMO_STAFF_EMAIL}</code> · <code>{DEMO_STAFF_PASSWORD}</code>
        </p>
        <label className="field">
          {t("admin.email")}
          <input type="email" autoComplete="username" value={email} required onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="field">
          {t("admin.password")}
          <input type="password" autoComplete="current-password" value={password} required aria-describedby="admin-demo-credentials" onChange={(event) => setPassword(event.target.value)} />
        </label>
        <label className="field">
          {t("admin.role")}
          <select value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>
            <option value="reviewer">{t("admin.reviewer")}</option>
            <option value="admin">{t("admin.administrator")}</option>
          </select>
        </label>
        {error && <StatusMessage tone="error">{t(error)}</StatusMessage>}
        <button className="button" type="submit" disabled={busy}>{t("admin.continue")}</button>
      </form>
      <section className="panel stack">
        <h2>{t("admin.demo")}</h2>
        <div className="button-row">
          <button className="button-secondary" type="button" disabled={busy} onClick={() => void signIn(undefined, "reviewer")}>{t("admin.reviewer")}</button>
          <button className="button-secondary" type="button" disabled={busy} onClick={() => void signIn(undefined, "admin")}>{t("admin.administrator")}</button>
        </div>
      </section>
    </Screen>
  );
}

const loadOverview = () => Promise.all([trips.list(), flags.list()]);

export function AdminOverview() {
  const { t, language } = useI18n();
  const { data, error, retry } = useAdminData(loadOverview);
  const endDate = today();
  const keys = Array.from({ length: 7 }, (_, index) => dayOffset(endDate, index - 6));
  const tripRows = data?.[0] ?? [];
  const recentTrips = tripRows.filter((trip) => {
    const date = dateKey(trip.endedAt ?? trip.startedAt);
    return date >= keys[0] && date <= endDate;
  });
  const verified = recentTrips.filter((trip) => trip.status === "verified");
  const counts = keys.map((date) => verified.filter((trip) => dateKey(trip.endedAt ?? trip.startedAt) === date).length);
  const chartMaximum = Math.max(1, ...counts);
  const metrics = [
    ["admin.verified", verified.length],
    ["admin.held", recentTrips.filter((trip) => trip.status === "held").length],
    ["admin.selfReported", recentTrips.filter((trip) => trip.status === "self-reported").length],
    ["admin.points", recentTrips.reduce((sum, trip) => sum + trip.points, 0)],
    ["admin.openFlags", data?.[1].filter((flag) => flag.status === "open").length ?? 0],
  ] as const;

  return (
    <Screen title={t("admin.overview")} intro={t("admin.overviewIntro")}>
      <p><span className="tag">{t("admin.sample")}</span></p>
      {!data ? <AdminLoad error={error} retry={retry} /> : <>
        <dl className="admin-cards">
          {metrics.map(([key, value]) => (
            <div className="panel" key={key}>
              <dt>{t(key)}</dt>
              <dd>{value.toLocaleString(language === "en" ? "en-IN" : "hi-IN")}</dd>
            </div>
          ))}
        </dl>
        <section className="panel stack" aria-labelledby="admin-chart-title">
          <h2 id="admin-chart-title">{t("admin.chart")}</h2>
          <ul className="admin-chart">
            {keys.map((date, index) => (
              <li key={date} className="admin-chart-row" style={{ display: "grid", gridTemplateColumns: "6rem minmax(0, 1fr) 2ch", alignItems: "center", gap: "0.5rem" }}>
                <time dateTime={date}>{formatDate(date, language)}</time>
                <span className="admin-chart-track" style={{ display: "block", height: "0.7rem" }} aria-hidden="true">
                  <span className="admin-chart-bar" style={{ display: "block", height: "100%", width: `${(counts[index] / chartMaximum) * 100}%` }} />
                </span>
                <strong>{counts[index]}</strong>
              </li>
            ))}
          </ul>
        </section>
      </>}
    </Screen>
  );
}

export function AdminQueue() {
  const { t, language } = useI18n();
  const { data, error, retry } = useAdminData(flags.list);
  const [station, setStation] = useState("");
  const [date, setDate] = useState("");
  const [rule, setRule] = useState("");
  const dates = [...new Set(data?.map((flag) => dateKey(flag.createdAt)))].sort().reverse();
  const rules = [...new Set(data?.map((flag) => flag.rule))];
  const results = data?.filter((flag) => (
    (!station || flag.stationId === station)
    && (!date || dateKey(flag.createdAt) === date)
    && (!rule || flag.rule === rule)
  ));

  function reset() {
    setStation("");
    setDate("");
    setRule("");
  }

  return (
    <Screen title={t("admin.queue")} intro={t("admin.queueIntro")}>
      {!results ? <AdminLoad error={error} retry={retry} /> : <>
        <div className="panel admin-filters">
          <label className="field">
            {t("admin.station")}
            <select value={station} onChange={(event) => setStation(event.target.value)}>
              <option value="">{t("admin.allStations")}</option>
              {stations.map((item) => <option key={item.id} value={item.id}>{stationName(item.id, language)}</option>)}
            </select>
          </label>
          <label className="field">
            {t("admin.date")}
            <select value={date} onChange={(event) => setDate(event.target.value)}>
              <option value="">{t("admin.allDates")}</option>
              {dates.map((value) => <option key={value} value={value}>{formatDate(value, language)}</option>)}
            </select>
          </label>
          <label className="field">
            {t("admin.rule")}
            <select value={rule} onChange={(event) => setRule(event.target.value)}>
              <option value="">{t("admin.allRules")}</option>
              {rules.map((value) => <option key={value} value={value}>{flagRule(value, t)}</option>)}
            </select>
          </label>
          {(station || date || rule) && <button type="button" className="button-quiet" onClick={reset}>{t("admin.reset")}</button>}
        </div>
        {results.length === 0 ? <StatusMessage>{t("admin.noFlags")}</StatusMessage> : (
          <div className="stack">
            {results.map((flag) => (
              <article key={flag.id} className="panel stack">
                <div className="button-row">
                  <h2>{flag.riderId}</h2>
                  <span className="tag">{t(`admin.${flag.status}`)}</span>
                </div>
                <p>{flagRule(flag.rule, t)}</p>
                <p className="muted">
                  {stationName(flag.stationId, language)} · <time dateTime={flag.createdAt}>{formatTime(flag.createdAt, language)}</time>
                </p>
                <Link className="button-secondary" href={`/admin/review/${encodeURIComponent(flag.id)}`}>
                  {t("admin.reviewFlag")} <span className="sr-only">{flag.id}</span>
                </Link>
              </article>
            ))}
          </div>
        )}
      </>}
    </Screen>
  );
}

export function AdminDecision({ id }: { id: string }) {
  const { t, language } = useI18n();
  const { announce } = useReadAloud();
  const [flag, setFlag] = useState<Flag | null>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "error" | "success"; key: string }>();
  const [busy, setBusy] = useState(false);
  const reasonField = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    flags.get(id).then((value) => {
      if (active) setFlag(value ?? null);
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => { active = false; };
  }, [id, retry]);

  function retryLoad() {
    setLoadError(false);
    setRetry((attempt) => attempt + 1);
  }

  async function decide(status: "confirmed" | "dismissed") {
    const message = reason.trim().length < 10 ? "admin.reasonError" : null;
    if (message) {
      setFeedback({ tone: "error", key: message });
      reasonField.current?.focus();
      return;
    }
    setBusy(true);
    setFeedback(undefined);
    try {
      const actor = await auth.getSession("staff");
      if (!actor) throw new Error("Staff session expired");
      setFlag(await flags.setStatus(id, status, reason.trim(), actor.id));
      setFeedback({ tone: "success", key: "admin.savedDecision" });
      announce(t("admin.savedDecision"));
    } catch {
      setFeedback({ tone: "error", key: "admin.error" });
      const updated = await flags.get(id).catch(() => undefined);
      if (updated) setFlag(updated);
    } finally {
      setBusy(false);
    }
  }

  const details = flag ? [
    ["admin.rider", flag.riderId],
    ["admin.trip", flag.tripId],
    ["admin.station", stationName(flag.stationId, language)],
    ["admin.time", formatTime(flag.createdAt, language)],
    ["admin.rule", flagRule(flag.rule, t)],
    ["admin.status", t(`admin.${flag.status}`)],
  ] : [];

  return (
    <Screen title={t("admin.flag", { id })} intro={t("admin.flagDetails")}>
      <Link className="button-quiet" href="/admin/review"><ArrowLeft size={20} aria-hidden="true" /> {t("admin.backToQueue")}</Link>
      {flag === undefined && <AdminLoad error={loadError} retry={retryLoad} />}
      {flag === null && <StatusMessage tone="error">{t("admin.flagMissing")}</StatusMessage>}
      {flag && (
        <div className="panel stack">
          <dl className="admin-details">
            {details.map(([label, value]) => (
              <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>
            ))}
            {flag.reason && <div><dt>{t("admin.reason")}</dt><dd>{flag.reason}</dd></div>}
          </dl>
          {flag.status === "open" && <>
            <label className="field">
              {t("admin.reason")}
              <textarea
                ref={reasonField}
                rows={4}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setFeedback(undefined);
                }}
                aria-describedby="admin-reason-hint"
                aria-invalid={feedback?.key === "admin.reasonError" || undefined}
              />
            </label>
            <p className="muted" id="admin-reason-hint">{t("admin.reasonHelp")}</p>
            <div className="button-row">
              <button className="button" type="button" disabled={busy} onClick={() => void decide("confirmed")}>{t("admin.confirm")}</button>
              <button className="button-secondary" type="button" disabled={busy} onClick={() => void decide("dismissed")}>{t("admin.dismiss")}</button>
            </div>
          </>}
        </div>
      )}
      {feedback && <StatusMessage tone={feedback.tone}>{t(feedback.key)}</StatusMessage>}
    </Screen>
  );
}

function auditAction(action: string, t: Translate) {
  const actionLabels: Record<string, string> = {
    "flag.confirmed": "admin.confirmedAction",
    "flag.dismissed": "admin.dismissedAction",
    "report.exported": "admin.exportAction",
  };
  const label = actionLabels[action];
  return label ? t(label) : action;
}

function auditValue(value: string | null, t: Translate) {
  if (!value) return t("admin.empty");
  return ["open", "confirmed", "dismissed"].includes(value) ? t(`admin.${value}`) : value;
}

export function AdminAudit() {
  const { t, language } = useI18n();
  const { data, error, retry } = useAdminData(audit.list);
  const headings = ["time", "actor", "action", "entity", "before", "after", "reason"];

  return (
    <Screen title={t("admin.audit")} intro={t("admin.auditIntro")}>
      {!data && <AdminLoad error={error} retry={retry} />}
      {data?.length === 0 && <StatusMessage>{t("admin.noAudit")}</StatusMessage>}
      {data && data.length > 0 && (
        <div className="panel admin-table-wrap" style={tableWrapStyle} role="region" aria-label={t("admin.audit")} tabIndex={0}>
          <table className="admin-table" style={tableStyle}>
            <thead>
              <tr>{headings.map((heading) => <th key={heading} scope="col">{t(`admin.${heading}`)}</th>)}</tr>
            </thead>
            <tbody>
              {data.map((entry) => (
                <tr key={entry.id}>
                  <td><time dateTime={entry.at}>{formatTime(entry.at, language)}</time></td>
                  <td>{entry.actorId}</td>
                  <td>{auditAction(entry.action, t)}</td>
                  <td>{entry.targetId}</td>
                  <td>{auditValue(entry.before, t)}</td>
                  <td>{auditValue(entry.after, t)}</td>
                  <td>{entry.reason ?? t("admin.empty")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Screen>
  );
}

type ReportGroup = "station" | "date";
type ReportFormat = "csv" | "pdf";
type ReportTotals = { verified: number; held: number; selfReported: number; points: number };

function groupTrips(tripRows: Trip[], start: string, end: string, group: ReportGroup) {
  const groups = new Map<string, ReportTotals>();
  for (const trip of tripRows) {
    if (!trip.endedAt) continue;
    const date = dateKey(trip.endedAt);
    if (date < start || date > end) continue;
    const key = group === "station" ? trip.entryStationId : date;
    const line = groups.get(key) ?? { verified: 0, held: 0, selfReported: 0, points: 0 };
    if (trip.status === "verified") line.verified += 1;
    if (trip.status === "held") line.held += 1;
    if (trip.status === "self-reported") line.selfReported += 1;
    line.points += trip.points;
    groups.set(key, line);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function createCsv(rows: (number | string)[][]) {
  const contents = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  return new Blob(["\uFEFF", contents], { type: "text/csv;charset=utf-8" });
}

function escapePdf(value: string) {
  return value.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\$&");
}

function createPdf(rows: string[][], start: string, end: string) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
  ];
  const pageRefs = [];
  const [headers, ...records] = rows;
  const formatLine = (row: string[]) => row[0].slice(0, 30).padEnd(31) + row.slice(1).map((item) => item.padStart(14)).join("");

  for (let offset = 0; offset < records.length; offset += 40) {
    const pageObject = objects.length + 1;
    const streamObject = pageObject + 1;
    const lines = [
      "Suryakranti Metro Rewards | Sample report",
      `${start} - ${end}`,
      "",
      formatLine(headers),
      ...records.slice(offset, offset + 40).map(formatLine),
    ];
    const contents = `BT /F1 10 Tf 14 TL 42 792 Td ${lines.map((text) => `(${escapePdf(text)}) Tj T*`).join("\n")} ET`;
    pageRefs.push(`${pageObject} 0 R`);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamObject} 0 R >>`,
      `<< /Length ${contents.length} >>\nstream\n${contents}\nendstream`,
    );
  }
  objects[1] = `<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pageRefs.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([pdf], { type: "application/pdf" });
}

function downloadFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminExport() {
  const { t, language } = useI18n();
  const { announce } = useReadAloud();
  const [start, setStart] = useState(() => dayOffset(today(), -6));
  const [end, setEnd] = useState(today);
  const [group, setGroup] = useState<ReportGroup>("station");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "error" | "success"; message: string }>();

  async function exportReport(format: ReportFormat) {
    if (!start || !end || start > end) {
      setFeedback({ tone: "error", message: t("admin.invalidRange") });
      return;
    }
    setBusy(true);
    setFeedback(undefined);
    try {
      const actor = await auth.getSession("staff");
      if (!actor) throw new Error("Staff session expired");
      const groups = groupTrips(await trips.list(), start, end, group);
      if (!groups.length) {
        setFeedback({ tone: "error", message: t("admin.emptyExport") });
        return;
      }

      const headers = [`admin.${group}`, "admin.verified", "admin.held", "admin.selfReported", "admin.points"];
      const rows = groups.map(([name, item]) => [
        group === "station" ? stationName(name, format === "csv" ? language : "en") : name,
        item.verified, item.held, item.selfReported, item.points,
      ]);
      const file = format === "csv"
        ? createCsv([headers.map((header) => t(header)), ...rows])
        : createPdf([[group === "station" ? "Entry station" : "Date", "Verified", "Held", "Self-reported", "Points"], ...rows.map((row) => row.map(String))], start, end);
      const fileName = `suryakanti-sample-${group}-${start}-${end}.${format}`;
      await audit.record({ actorId: actor.id, action: "report.exported", targetId: fileName, after: format.toUpperCase() });
      downloadFile(file, fileName);

      const message = t("admin.downloaded", { format: format.toUpperCase() });
      setFeedback({ tone: "success", message });
      announce(message);
    } catch {
      setFeedback({ tone: "error", message: t("admin.error") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t("admin.export")} intro={t("admin.exportIntro")}>
      <div className="panel stack">
        <p><span className="tag">{t("admin.sample")}</span></p>
        <div className="admin-filters">
          <label className="field">{t("admin.startDate")}<input type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label>
          <label className="field">{t("admin.endDate")}<input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          <label className="field">
            {t("admin.groupBy")}
            <select value={group} onChange={(event) => setGroup(event.target.value as ReportGroup)}>
              <option value="station">{t("admin.station")}</option>
              <option value="date">{t("admin.date")}</option>
            </select>
          </label>
        </div>
        <div className="button-row">
          <button className="button" type="button" disabled={busy} onClick={() => void exportReport("csv")}>
            <Download size={20} aria-hidden="true" /> {t("admin.exportCsv")}
          </button>
          <button className="button-secondary" type="button" disabled={busy} onClick={() => void exportReport("pdf")}>
            <Download size={20} aria-hidden="true" /> {t("admin.exportPdf")}
          </button>
        </div>
      </div>
      {feedback && <StatusMessage tone={feedback.tone}>{feedback.message}</StatusMessage>}
    </Screen>
  );
}

export function AdminSettings() {
  const { t } = useI18n();
  const { data, error, retry } = useAdminData(config.get);
  const settings = data ? [
    ["admin.tripMinimum", t("admin.minutes", { count: data.minDurationMinutes })],
    ["admin.tripMaximum", t("admin.hours", { count: data.maxDurationHours })],
    ["admin.manualTripLimit", t("admin.tripWindow", { count: data.manualTripLimit, hours: data.manualWindowHours })],
    ["admin.cooldown", t("admin.minutes", { count: data.manualCooldownMinutes })],
    ["admin.pointsPerTrip", data.verifiedPoints],
    ["admin.manualPoints", data.manualPoints],
  ] : [];

  return (
    <Screen title={t("admin.settings")} intro={t("admin.settingsIntro")}>
      <StatusMessage>{t("admin.editableLater")}</StatusMessage>
      {!data ? <AdminLoad error={error} retry={retry} /> : (
        <dl className="panel admin-details">
          {settings.map(([key, value]) => <div key={key}><dt>{t(String(key))}</dt><dd>{value}</dd></div>)}
        </dl>
      )}
    </Screen>
  );
}
