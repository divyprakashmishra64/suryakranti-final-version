"use client";

import { useCallback, useState, type FormEvent } from "react";
import { ArrowRight, Fingerprint } from "lucide-react";
import { useRiderSession } from "@/components/AppShell";
import { BigButton } from "@/components/BigButton";
import { Screen, StatusMessage } from "@/components/Screen";
import { dmrvService } from "@/lib/services/dmrvService";
import { tripSubmission, type DmrvRecord, type TripSubmission } from "@/lib/services/dmrv-contract";
import { TicketScanner } from "./TicketScanner";
import { CarbonMethodology } from "@/components/wallet/CarbonMethodology";

export function TripLogger() {
  const session = useRiderSession();
  const [code, setCode] = useState("");
  const [km, setKm] = useState("");
  const [minutes, setMinutes] = useState("");
  const [mode, setMode] = useState<TripSubmission["mode"]>("metro");
  const [record, setRecord] = useState<DmrvRecord>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onRead = useCallback((value: string) => setCode(value), []);

  async function verify(input: TripSubmission, retry?: DmrvRecord) {
    setError("");
    setBusy(true);
    try {
      setRecord(retry ? await dmrvService.retry(retry) : await dmrvService.log(session, input));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save this trip. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setRecord(undefined);
    const parsed = tripSubmission.safeParse({ distanceKm: Number(km), durationMin: Number(minutes), mode, ticketCode: code });
    if (!parsed.success) {
      setError("Enter a valid ticket code, a distance from 0.1 to 50 km, and a duration of 3 to 180 minutes.");
      return;
    }
    await verify(parsed.data);
  }

  return <Screen className="trip-log-workspace" title="Log a Metro trip" intro="Capture a completed journey for the dMRV ledger.">
    <div className="trip-log-layout">
      <form className="panel stack" onSubmit={submit} method="post">
        <TicketScanner onRead={onRead} />
        <label className="field">Ticket code<input name="ticketCode" type="text" maxLength={80} required autoComplete="off"
          value={code} onChange={(event) => setCode(event.currentTarget.value)} /></label>
        <label className="field">Travel mode<select value={mode} onChange={(event) => setMode(event.currentTarget.value === "metro+ev-feeder" ? "metro+ev-feeder" : "metro")}>
          <option value="metro">Metro</option><option value="metro+ev-feeder">Metro + EV feeder</option>
        </select></label>
        <div className="trip-log-fields">
          <label className="field">Distance (km)<input name="distanceKm" type="number" inputMode="decimal" min=".1" max="50" step=".1" required
            value={km} onChange={(event) => setKm(event.currentTarget.value)} /></label>
          <label className="field">Duration (min)<input name="durationMin" type="number" inputMode="numeric" min="3" max="180" required
            value={minutes} onChange={(event) => setMinutes(event.currentTarget.value)} /></label>
        </div>
        {session.source && <p className="muted">Submitting sends your ticket reference and journey details to the configured verifier.</p>}
        <BigButton type="submit" disabled={busy}>{busy ? "Checking trip…" : "Submit trip"}</BigButton>
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        {!session.source && <BigButton type="button" variant="quiet" onClick={() => {
          setCode("SK-DEMO-001"); setKm("9.5"); setMinutes("28"); setMode("metro+ev-feeder"); setError("");
        }}>Fill a showcase trip</BigButton>}
      </form>
      <section className="panel stack trip-audit-receipt" aria-live="polite">
        <Fingerprint size={24} aria-hidden="true" /><h2>Audit receipt</h2>
        {record ? <>
          <p className="institution-source">{record.source === "showcase" ? "Showcase ledger" : "Verifier response"}</p>
          <p>{!record.receipt ? (record.retry && record.retry.attempts >= 5 ? "Automatic retries paused. Retry when you have a reliable connection." :
            "Pending verification. The trip is saved on this device for retry.") :
            record.receipt.status === "held" ? "Held for Review" : "Verified"}</p>
          {record.receipt && <>
            <code className="audit-badge">{record.receipt.auditId}</code>
            <dl className="institution-metrics">
              <div><dt>Net CO₂ saved</dt><dd>{record.receipt.netKg.toFixed(2)} kg</dd></div>
              <div><dt>Green Points</dt><dd>+{record.receipt.greenPoints}</dd></div>
            </dl>
          </>}
          {record.source === "hosted" && !record.receipt && <BigButton type="button" variant="secondary" disabled={busy}
            onClick={() => void verify(record.input, record)}>Retry verification</BigButton>}
          <BigButton variant="secondary" href="/home">Back to Home <ArrowRight size={17} aria-hidden="true" /></BigButton>
        </> : <p className="muted">Your audit reference and any awarded Green Points appear here after submission.</p>}
        {!session.source && <p className="muted">This device records an estimate. Only a connected ticket verifier can attest a trip.</p>}
      </section>
    </div>
    {record && <details className="panel stack-tight"><summary>Trip emissions estimate</summary>
      <CarbonMethodology km={record.input.distanceKm} feederKm={record.input.mode === "metro+ev-feeder" ? Math.min(1.5, record.input.distanceKm / 3) : 0} />
    </details>}
  </Screen>;
}
