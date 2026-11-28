"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { useRiderSession } from "@/components/AppShell";
import { localeFor, useI18n } from "@/lib/i18n";
import { estimateRide } from "@/lib/services/ride-estimator";
import { metroLeg } from "@/lib/services/journey";
import { editSample, readSample } from "@/lib/services/store";
import type { DmrvRecord } from "@/lib/services/dmrv-contract";
import type { Station } from "@/lib/services";
import { gridFactors, methodologyVersion } from "@/lib/services/carbon-methodology";

const monthKey = new Intl.DateTimeFormat("en-IN", { year: "numeric", month: "numeric", timeZone: "Asia/Kolkata" });
const yearKey = new Intl.DateTimeFormat("en-IN", { year: "numeric", timeZone: "Asia/Kolkata" });

export function MonthlyImpact({ receipts, timestamp, commute }: {
  receipts: DmrvRecord[]; timestamp: number; commute?: { home: Station["id"]; work: Station["id"] };
}) {
  const { id } = useRiderSession();
  const { language } = useI18n();
  const [goal, setGoal] = useState<number>();
  const [message, setMessage] = useState("");
  const now = new Date(timestamp);
  const verified = receipts.filter((entry) => entry.receipt?.status === "verified" && Number.isFinite(Date.parse(entry.capturedAt)));
  const monthly = verified.filter((entry) => monthKey.format(new Date(entry.capturedAt)) === monthKey.format(now));
  const annual = verified.filter((entry) => yearKey.format(new Date(entry.capturedAt)) === yearKey.format(now));
  const total = (entries: DmrvRecord[]) => entries.reduce((sum, entry) => sum + (entry.receipt?.netKg ?? 0), 0);
  const monthKg = total(monthly);
  const yearKg = total(annual);
  const tripSpend = monthly.reduce((sum, entry) => sum + estimateRide(entry.input.distanceKm, "metro").rupees, 0);
  const commuteKm = commute ? metroLeg(commute.home, commute.work).km : 0;
  const fare = new Intl.NumberFormat(localeFor(language), { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const num = new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 1 });

  function downloadStatement() {
    const period = (entries: DmrvRecord[]) => ({
      acceptedReceipts: entries.length, estimatedKgCO2Avoided: Number(total(entries).toFixed(3)),
      sourceCounts: { showcase: entries.filter(({ source }) => source === "showcase").length,
        hosted: entries.filter(({ source }) => source === "hosted").length },
    });
    const report = {
      generatedAt: new Date().toISOString(), timeZone: "Asia/Kolkata", methodologyVersion, gridAssumptionsKgPerKwh: gridFactors,
      month: { period: monthKey.format(now), ...period(monthly), estimatedMetroSpendINR: tripSpend },
      year: { period: yearKey.format(now), ...period(annual) },
      limitations: "This report summarizes accepted receipts on this device. It contains estimates and does not certify carbon credits. Feeder costs and rides without receipts are excluded.",
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "suryakranti-impact-statement.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  useEffect(() => {
    let active = true;
    void readSample((state) => state.sustainabilityGoals?.[id]).then((value) => { if (active) setGoal(value); });
    return () => { active = false; };
  }, [id]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = Number(new FormData(event.currentTarget).get("goal"));
    if (!Number.isInteger(target) || target < 1 || target > 1000) return;
    const saved = await editSample((state, clock) => {
      if (state.sessions.rider?.id !== id || Date.parse(state.sessions.rider.expiresAt) <= clock) return false;
      (state.sustainabilityGoals ??= {})[id] = target;
      return true;
    });
    if (saved) setGoal(target);
    setMessage(saved ? "Your goal is saved on this device." : "Sign in again to save your goal.");
  }

  return <section className="panel stack home-plan" aria-labelledby="monthly-impact-heading">
    <h2 id="monthly-impact-heading">Your month on the Metro</h2>
    <dl className="institution-metrics journey-estimates">
      <div><dt>Estimated CO₂ avoided this month</dt><dd>{num.format(monthKg)} kg</dd></div>
      <div><dt>Estimated CO₂ avoided this year</dt><dd>{num.format(yearKg)} kg</dd></div>
      <div><dt>Estimated Metro spend this month</dt><dd>{fare.format(tripSpend)}</dd></div>
      {commuteKm > 0 && <div><dt>Estimated daily return fare</dt><dd>{fare.format(estimateRide(commuteKm, "metro").rupees * 2)}</dd></div>}
    </dl>
    <p className="muted">Based on accepted receipts on this device and the journey fare model. Feeder costs and rides without a receipt are excluded.</p>
    <BigButton variant="secondary" onClick={downloadStatement}>Download monthly and annual impact statement</BigButton>
    <details><summary>Set a monthly sustainability goal</summary>
      <form className="stack-tight" onSubmit={(event) => void save(event)}>
        <label className="field">Monthly target in kg of estimated CO₂ avoided
          <input key={goal} type="number" name="goal" min={1} max={1000} step={1} defaultValue={goal ?? 5} required />
        </label>
        <BigButton type="submit" variant="secondary">Save goal</BigButton>
      </form>
      {goal && <p>{num.format(monthKg)} kg of your {num.format(goal)} kg goal</p>}
      {message && <p role="status">{message}</p>}
    </details>
  </section>;
}
