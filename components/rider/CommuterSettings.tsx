"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { useRiderSession } from "@/components/AppShell";
import { formatDate, useI18n } from "@/lib/i18n";
import { trips } from "@/lib/services";
import { mappedStations } from "@/lib/services/map-gateway";
import { editSample, readSample } from "@/lib/services/store";
import { walletUpiGateway } from "@/lib/services/wallet-upi-gateway";
import { stationName } from "@/components/map-hub/map-copy";
import { dmrvService } from "@/lib/services/dmrvService";

const empty = { cardLastFour: "", home: "", work: "" };

export function CommuterSettings() {
  const { id, expiresAt, source } = useRiderSession();
  const { t, language, contrast, voiceSpeed, routingConsent, setPreferences } = useI18n();
  const [profile, setProfile] = useState<typeof empty>();
  const [status, setStatus] = useState("");
  const [build, setBuild] = useState("");
  const [working, setWorking] = useState(false);
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");

  useEffect(() => {
    let active = true;
    void readSample((state) => state.commuterProfiles?.[id] ?? empty)
      .then((record) => { if (active) setProfile(record); });
    const controller = new AbortController();
    void fetch("/ota-build.js", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) return;
      const marker = (await response.text()).match(/^self\.SURYAKRANTI_BUILD_ID = (".*");/);
      if (active && marker) setBuild(JSON.parse(marker[1]));
    }).catch(() => {});
    return () => { active = false; controller.abort(); };
  }, [id]);

  async function act(action: () => Promise<string>) {
    setWorking(true);
    setStatus("");
    try { setStatus(await action()); } catch { setStatus(t("commuterSettings.actionError")); }
    finally { setWorking(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const number = String(data.get("card")).replace(/\s/g, "");
    void act(async () => {
      const next = { cardLastFour: number.slice(-4) || profile?.cardLastFour || "",
        home: String(data.get("home")), work: String(data.get("work")) };
      await editSample((state, now) => {
        const session = state.sessions.rider;
        if (!session || session.id !== id || Date.parse(session.expiresAt) <= now) throw new Error("Session ended");
        (state.commuterProfiles ??= {})[id] = next;
      });
      form.reset();
      setProfile(next);
      return t("commuterSettings.saved");
    });
  }

  function saveDownload(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function download(format: "json" | "csv") {
    if (source === "hosted") {
      if (from && through && from > through) return t("commuterSettings.exportDates");
      const params = new URLSearchParams({ format, ...(from && { from }), ...(through && { through }) });
      const response = await fetch(`/api/account/trips?${params}`, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
      if (response.status === 413) return t("commuterSettings.exportSize");
      if (response.status === 429) return t("commuterSettings.exportLimited");
      if (!response.ok) throw new Error("Could not fetch your verified trips");
      saveDownload(await response.blob(), `suryakranti-verified-trips.${format}`);
      return t("commuterSettings.exportReady");
    }
    const ledger = (await trips.list(id)).filter((trip) => trip.status === "verified")
      .map(({ id, entryStationId, exitStationId, startedAt, endedAt, points }) =>
        ({ id, entryStationId, exitStationId, startedAt, endedAt, points }));
    const receipts = (await dmrvService.list(id)).flatMap(({ receipt, source, capturedAt, input }) =>
      receipt?.status === "verified" ? [{ source, capturedAt, auditId: receipt.auditId,
        distanceKm: input.distanceKm, durationMin: input.durationMin, mode: input.mode,
        netKg: receipt.netKg, greenPoints: receipt.greenPoints }] : []);
    const csv = (value: unknown) => '"' + String(value ?? "").replace(/^[=+@\-]/, "'$&").replaceAll('"', '""') + '"';
    const body = format === "json" ? JSON.stringify({ source: "Suryakranti records on this device", trips: ledger, receipts }, null, 2) :
      ["id,entryStationId,exitStationId,startedAt,endedAt,points,source,mode,distanceKm,durationMin,netKg",
        ...ledger.map((row) => [...Object.values(row), "showcase"].map(csv).join(",")),
        ...receipts.map((row) => [row.auditId, "", "", "", row.capturedAt, row.greenPoints, row.source,
          row.mode, row.distanceKm, row.durationMin, row.netKg].map(csv).join(","))].join("\r\n");
    saveDownload(new Blob([body], { type: format === "json" ? "application/json" : "text/csv" }), `suryakranti-trip-ledger.${format}`);
    return t("commuterSettings.exportCount", { count: ledger.length + receipts.length });
  }

  return <>
    <section className="panel stack commuter-card">
      <h2>{t("commuterSettings.profile")}</h2>
      <p>{t("commuterSettings.profileHint")}</p>
      {profile && <form key={JSON.stringify(profile)} className="stack" onSubmit={save}>
        <label className="field">{t("commuterSettings.card")}
          <input name="card" inputMode="numeric" autoComplete="off" pattern="[0-9 ]{4,24}"
            placeholder={profile.cardLastFour ? t("commuterSettings.cardLastFour", { digits: profile.cardLastFour }) : t("commuterSettings.cardHint")} />
        </label>
        {(["home", "work"] as const).map((field) => <label className="field" key={field}>{t(`commuterSettings.${field}`)}
          <select name={field} defaultValue={profile[field]}><option value="">{t("auth.profileStationPlaceholder")}</option>
            {mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}
          </select>
        </label>)}
        <BigButton type="submit" disabled={working}>{t("commuterSettings.save")}</BigButton>
      </form>}
    </section>
    <section className="panel stack">
      <h2>{t("commuterSettings.accessibility")}</h2>
      <label className="check-row"><input type="checkbox" checked={contrast} onChange={(event) => setPreferences({ contrast: event.currentTarget.checked })} /> {t("commuterSettings.contrast")}</label>
      <label className="field">{t("commuterSettings.readSpeed")}
        <select value={voiceSpeed} onChange={(event) => setPreferences({ voiceSpeed: Number(event.currentTarget.value) })}>
          <option value={0.75}>{t("commuterSettings.slow")}</option><option value={1}>{t("commuterSettings.normal")}</option><option value={1.25}>{t("commuterSettings.fast")}</option>
        </select>
      </label>
    </section>
    <section className="panel stack">
      <h2>{t("commuterSettings.syncHeading")}</h2>
      <p>{t("commuterSettings.cacheStatus", { count: mappedStations.length })}</p>
      <p>{t("commuterSettings.build")} {build ? <code>{build}</code> : t("commuterSettings.noBuild")}</p>
      <div className="button-row">
        <BigButton variant="secondary" disabled={working} onClick={() => void act(async () => {
          if (!navigator.onLine) return t("commuterSettings.offline");
          await trips.syncQueue(id);
          const pending = await dmrvService.sync(id, true);
          if (source !== "hosted") await walletUpiGateway.sync(id);
          return pending ? t(pending === 1 ? "commuterSettings.pendingOne" : "commuterSettings.pendingSeveral", { count: pending })
            : t("commuterSettings.synced");
        })}>{t("commuterSettings.sync")}</BigButton>
        <BigButton variant="secondary" disabled={working} onClick={() => void act(async () => {
          if (!navigator.onLine) return t("commuterSettings.updateOffline");
          const registration = await navigator.serviceWorker?.getRegistration();
          if (!registration) return t("commuterSettings.updateProduction");
          await registration.update();
          return t(registration.waiting ? "commuterSettings.updateReady" : "commuterSettings.updateRequested");
        })}>{t("commuterSettings.updateCheck")}</BigButton>
      </div>
    </section>
    <section className="panel stack">
      <h2>{t("commuterSettings.data")}</h2>
      <p>{t(source === "hosted" ? "commuterSettings.hostedExport" : "commuterSettings.deviceExport")}
        {" "}{t("commuterSettings.sessionExpiry", { date: formatDate(expiresAt, language, true) })}</p>
      <label className="check-row"><input type="checkbox" checked={routingConsent} onChange={(event) => setPreferences({ routingConsent: event.currentTarget.checked })} />
        {t("commuterSettings.gpsConsent")}</label>
      {source === "hosted" && <div className="button-row">
        <label className="field">{t("commuterSettings.from")}<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label className="field">{t("commuterSettings.through")}<input type="date" value={through} onChange={(event) => setThrough(event.target.value)} /></label>
      </div>}
      <div className="button-row">
        <BigButton variant="secondary" disabled={working} onClick={() => void act(() => download("json"))}>{t("commuterSettings.export", { format: "JSON" })}</BigButton>
        <BigButton variant="secondary" disabled={working} onClick={() => void act(() => download("csv"))}>{t("commuterSettings.export", { format: "CSV" })}</BigButton>
      </div>
    </section>
    {status && <p className="status-message status-info" role="status">{status}</p>}
  </>;
}
