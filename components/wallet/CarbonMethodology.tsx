"use client";

import { useState } from "react";
import { carbonSources, energyAssumptions, gridFactors, journeyCarbonScenario, methodologyVersion } from "@/lib/services/carbon-methodology";

export function CarbonMethodology({ km = 8, mode = "metro", feederKm = 0 }: { km?: number; mode?: string; feederKm?: number }) {
  const [scenario, setScenario] = useState<keyof typeof gridFactors>("projectDefault");
  const factor = gridFactors[scenario];
  const result = journeyCarbonScenario((km || 8) - feederKm, feederKm, factor);
  const kg = (value: number) => `${value.toFixed(3)} kg CO₂`;
  return <section className="panel stack methodology-card" aria-label="UNFCCC and India BEE CCTS methodology">
    <div><h2>UNFCCC &amp; India BEE CCTS Methodology</h2>
      <p>{feederKm ? `${km.toFixed(1)} km Metro + EV feeder` : mode === "metro" ? `${km || 8} km Metro scenario` : `Metro comparison for the same ${km || 8} km distance`} · estimate</p></div>
    <label className="field">Grid emission factor
      <select value={scenario} onChange={(event) => setScenario(event.currentTarget.value === "baselineScenario" ? "baselineScenario" : "projectDefault")}>
        <option value="projectDefault">Project grid assumption · 0.675 tCO₂/MWh</option>
        <option value="baselineScenario">Baseline sensitivity scenario · 0.727 tCO₂/MWh</option>
      </select>
    </label>
    <dl><div><dt>Baseline after modal-shift adjustments</dt><dd>{kg(result.baselineKg)}</dd></div>
      <div><dt>Grid electricity deduction</dt><dd>{kg(result.electricityKg)}</dd></div>
      <div><dt>Leakage deduction</dt><dd>{kg(result.leakageKg)}</dd></div>
      <div><dt>Net estimated savings</dt><dd>{kg(result.netKg)}</dd></div></dl>
    <details><summary>Inputs and MRV audit status</summary>
      <p>Model <code>{methodologyVersion}</code> uses an illustrative mix of 55% car, 30% bus, and 15% walking or cycling, with relative distances of 1.15, 1.05, and 1.00. Electricity is {energyAssumptions.metroKwhPerPassengerKm} kWh per Metro passenger-km and {energyAssumptions.evFeederKwhPerPassengerKm} kWh per feeder passenger-km. Leakage is {energyAssumptions.leakageKgPerPassengerKm} kg per passenger-km.</p>
      <p>Verification pending. An audit needs measured electricity and fuel, passenger surveys and distances, leakage evidence, and independent verification. This estimate issues no carbon credits.</p>
      <p className="button-row">{Object.entries(carbonSources).map(([id, href]) =>
        <a key={id} href={href} target="_blank" rel="noreferrer">{({ unfccc: "ACM0016 v6.1", modalShift: "TOOL18 v01.0", cea: "CEA grid data", bee: "BEE procedure" })[id as keyof typeof carbonSources]}</a>)}</p>
    </details>
  </section>;
}
