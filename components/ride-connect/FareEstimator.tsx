"use client";

import { Leaf, SlidersHorizontal } from "lucide-react";
import { useId, useState } from "react";
import { Card } from "@/components/Card";
import { CarbonMethodology } from "@/components/wallet/CarbonMethodology";
import { localeFor, useI18n } from "@/lib/i18n";
import { assumptions, estimateRide, greenModes, type GreenMode } from "@/lib/services/ride-estimator";

export function FareEstimator({ mode, setMode }: { mode: GreenMode; setMode: (mode: GreenMode) => void }) {
  const { t, language } = useI18n();
  const [distance, setDistance] = useState(8);
  const distanceId = useId();
  const modeId = useId();
  const locale = localeFor(language);
  const price = new Intl.NumberFormat(locale, { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const distanceText = t("mapHub.km", { value: number.format(distance) });
  const green = estimateRide(distance, mode);
  const car = estimateRide(distance, "car");
  const saved = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(car.carbon - green.carbon);
  const rows = [
    { id: "time", green: t("rideConnect.minutes", { value: green.minutes }), car: t("rideConnect.minutes", { value: car.minutes }) },
    { id: "cost", green: price.format(green.rupees), car: price.format(car.rupees) },
    { id: "carbon", green: `${number.format(green.carbon)} ${t("dashboard.kg")}`, car: `${number.format(car.carbon)} ${t("dashboard.kg")}` },
  ];

  return <div className="stack"><Card as="section" id="ride-estimator" tabIndex={-1} variant="glass" className="ride-estimator" aria-labelledby="ride-estimator-heading">
    <div className="ride-estimator-heading">
      <span className="ride-icon"><SlidersHorizontal size={22} aria-hidden="true" /></span>
      <div>
        <h2 id="ride-estimator-heading">{t("rideConnect.estimator")}</h2>
        <p>{t("rideConnect.estimateNote")}</p>
      </div>
    </div>
    <div className="ride-estimator-grid">
      <div className="ride-estimator-controls">
        <div className="ride-slider-head">
          <label htmlFor={distanceId}>{t("rideConnect.distance")}</label>
          <output htmlFor={distanceId}>{distanceText}</output>
        </div>
        <input id={distanceId} type="range" min="1" max="40" step="1" value={distance} aria-valuetext={distanceText}
          onChange={(event) => setDistance(event.currentTarget.valueAsNumber)} />
        <div className="ride-slider-limits"><span>{t("mapHub.km", { value: 1 })}</span><span>{t("mapHub.km", { value: 40 })}</span></div>
        <div className="field">
          <label htmlFor={modeId}>{t("rideConnect.mode")}</label>
          <select id={modeId} value={mode} onChange={(event) => {
            const selected = greenModes.find((candidate) => candidate === event.currentTarget.value);
            if (selected) setMode(selected);
          }}>
            {greenModes.map((option) => <option key={option} value={option}>{t(`rideConnect.${option}`)}</option>)}
          </select>
        </div>
      </div>
      <div className="ride-estimator-results">
        <p className="ride-carbon-savings"><Leaf size={20} aria-hidden="true" /> {t("rideConnect.savings", { carbon: saved })}</p>
        <table>
          <caption className="sr-only">{t("rideConnect.estimator")}</caption>
          <thead><tr><td /><th scope="col">{t(`rideConnect.${mode}`)}</th><th scope="col">{t("rideConnect.car")}</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <th scope="row">{t(`rideConnect.${row.id}`)}</th><td>{row.green}</td><td>{row.car}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </div>
    <details className="ride-assumptions">
      <summary>{t("rideConnect.assumptions")}</summary>
      {([mode, "car"] as const).map((option) => {
        const input = assumptions[option];
        return <p key={option}><strong>{t(`rideConnect.${option}`)}</strong> {t("rideConnect.rate", {
          base: price.format(input.baseRupees), perKm: price.format(input.rupeesPerKm),
          speed: input.kmPerHour, wait: input.waitMinutes, carbon: number.format(input.kgPerKm),
        })}</p>;
      })}
    </details>
  </Card><CarbonMethodology km={distance} mode={mode} /></div>;
}
