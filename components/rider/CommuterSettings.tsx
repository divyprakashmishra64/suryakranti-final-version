"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { useRiderSession } from "@/components/AppShell";
import { useI18n } from "@/lib/i18n";
import { trips } from "@/lib/services";
import { mappedStations } from "@/lib/services/map-gateway";
import { editSample, readSample } from "@/lib/services/store";
import { walletUpiGateway } from "@/lib/services/wallet-upi-gateway";
import { stationName } from "@/components/map-hub/map-copy";
import { dmrvService } from "@/lib/services/dmrvService";

const empty = { cardLastFour: "", home: "", work: "" };

export function CommuterSettings() {
  const { id, expiresAt, source } = useRiderSession();
  const { language, contrast, voiceSpeed, routingConsent, setPreferences } = useI18n();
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
    try { setStatus(await action()); } catch { setStatus("Couldn’t complete that action. Try again when you are online."); }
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
      return "Commuter preferences saved on this device.";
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
      if (from && through && from > through) return "The start date must come before the end date.";
      const params = new URLSearchParams({ format, ...(from && { from }), ...(through && { through }) });
      const response = await fetch(`/api/account/trips?${params}`, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
      if (response.status === 413) return "This export has more than 2,000 trips. Choose a shorter date range.";
      if (response.status === 429) return "Wait a minute before exporting again.";
      if (!response.ok) throw new Error("Could not fetch your verified trips");
      saveDownload(await response.blob(), `suryakranti-verified-trips.${format}`);
      return "Your verified trip export is ready.";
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
    return `Exported ${ledger.length + receipts.length} verified records from this device.`;
  }

  return <>
    <section className="panel stack commuter-card">
      <h2>GoSmart &amp; commuter profile</h2>
      <p>Save your home and work stations and a card reference. GoSmart account linking requires a Metro operator connection.</p>
      {profile && <form key={JSON.stringify(profile)} className="stack" onSubmit={save}>
        <label className="field">GoSmart card number
          <input name="card" inputMode="numeric" autoComplete="off" pattern="[0-9 ]{4,24}"
            placeholder={profile.cardLastFour ? `Card ending in ${profile.cardLastFour}` : "Only the last four digits are kept"} />
        </label>
        {(["home", "work"] as const).map((field) => <label className="field" key={field}>{field === "home" ? "Home Metro station" : "Work Metro station"}
          <select name={field} defaultValue={profile[field]}><option value="">Choose a station</option>
            {mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}
          </select>
        </label>)}
        <BigButton type="submit" disabled={working}>Save commuter profile</BigButton>
      </form>}
    </section>
    <section className="panel stack">
      <h2>Accessibility</h2>
      <label className="check-row"><input type="checkbox" checked={contrast} onChange={(event) => setPreferences({ contrast: event.currentTarget.checked })} /> High contrast</label>
      <label className="field">Read-aloud speed
        <select value={voiceSpeed} onChange={(event) => setPreferences({ voiceSpeed: Number(event.currentTarget.value) })}>
          <option value={0.75}>Slow · 0.75×</option><option value={1}>Standard · 1×</option><option value={1.25}>Fast · 1.25×</option>
        </select>
      </label>
    </section>
    <section className="panel stack">
      <h2>Offline Metro sync &amp; app updates</h2>
      <p>{mappedStations.length} Red Line stops ship with the app. Street tiles require a connection.</p>
      <p>App build <code>{build || "Version unavailable offline or in development"}</code></p>
      <div className="button-row">
        <BigButton variant="secondary" disabled={working} onClick={() => void act(async () => {
          if (!navigator.onLine) return "You’re offline. Queued records are kept on this device.";
          await trips.syncQueue(id);
          const pending = await dmrvService.sync(id, true);
          if (source !== "hosted") await walletUpiGateway.sync(id);
          return pending ? `${pending} ${pending === 1 ? "trip is" : "trips are"} still pending verification.` : "Metro and wallet queues checked.";
        })}>Sync now</BigButton>
        <BigButton variant="secondary" disabled={working} onClick={() => void act(async () => {
          if (!navigator.onLine) return "Connect to the internet to check for updates.";
          const registration = await navigator.serviceWorker?.getRegistration();
          if (!registration) return "Update checks are available in the installed production app.";
          await registration.update();
          return registration.waiting ? "An update is ready. Use the refresh banner when convenient." : "Update check requested.";
        })}>Check for updates</BigButton>
      </div>
    </section>
    <section className="panel stack">
      <h2>Data, consent &amp; session</h2>
      <p>{source === "hosted" ? "Download the verified trips saved to your account." : "Download verified showcase records from this device."}
        {" "}Session expires {new Date(expiresAt).toLocaleString("en-IN")}.</p>
      <label className="check-row"><input type="checkbox" checked={routingConsent} onChange={(event) => setPreferences({ routingConsent: event.currentTarget.checked })} />
        Share rounded GPS location with the street-directions provider</label>
      {source === "hosted" && <div className="button-row">
        <label className="field">From (optional, India time)<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label className="field">Through (optional, India time)<input type="date" value={through} onChange={(event) => setThrough(event.target.value)} /></label>
      </div>}
      <div className="button-row">
        <BigButton variant="secondary" disabled={working} onClick={() => void act(() => download("json"))}>Export trip ledger JSON</BigButton>
        <BigButton variant="secondary" disabled={working} onClick={() => void act(() => download("csv"))}>Export trip ledger CSV</BigButton>
      </div>
    </section>
    {status && <p className="status-message status-info" role="status">{status}</p>}
  </>;
}
