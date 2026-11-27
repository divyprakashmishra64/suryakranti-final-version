"use client";

import { useState } from "react";
import { carbonSources, gridFactors, metroCarbonScenario } from "@/lib/services/carbon-methodology";

export function CarbonMethodology({ km = 8, mode = "metro" }: { km?: number; mode?: string }) {
  const [scenario, setScenario] = useState<keyof typeof gridFactors>("ceaV22");
  const factor = gridFactors[scenario];
  const result = metroCarbonScenario(km || 8, factor);
  const kg = (value: number) => `${value.toFixed(3)} kg CO₂`;
  return <section className="panel stack methodology-card" aria-label="UNFCCC and India BEE CCTS methodology">
    <div><h2>UNFCCC &amp; India BEE CCTS Methodology</h2>
      <p>{mode === "metro" ? `${km || 8} km Metro scenario` : `Metro comparison for the same ${km || 8} km distance`} · estimate</p></div>
    <label className="field">Grid emission factor
      <select value={scenario} onChange={(event) => setScenario(event.currentTarget.value === "baselineScenario" ? "baselineScenario" : "ceaV22")}>
        <option value="ceaV22">CEA v22.0 weighted average · 0.675 tCO₂/MWh</option>
        <option value="baselineScenario">Baseline sensitivity scenario · 0.727 tCO₂/MWh</option>
      </select>
    </label>
    <dl><div><dt>Baseline after modal-shift adjustments</dt><dd>{kg(result.baselineKg)}</dd></div>
      <div><dt>Grid electricity deduction</dt><dd>{kg(result.electricityKg)}</dd></div>
      <div><dt>Leakage deduction</dt><dd>{kg(result.leakageKg)}</dd></div>
      <div><dt>Net estimated savings</dt><dd>{kg(result.netKg)}</dd></div></dl>
    <details><summary>Inputs and MRV audit status</summary>
      <p>Illustrative inputs use 55% car, 30% bus, and 15% walking or cycling, with relative distances of 1.15, 1.05, and 1.00. Metro electricity is 0.06 kWh per passenger-km. Leakage is 0.005 kg per passenger-km.</p>
      <p>Verification pending. An audit needs measured electricity and fuel, passenger surveys and distances, leakage evidence, and independent verification. This estimate issues no carbon credits.</p>
      <p className="button-row">{Object.entries(carbonSources).map(([id, href]) =>
        <a key={id} href={href} target="_blank" rel="noreferrer">{({ unfccc: "ACM0016", modalShift: "TOOL18", cea: "CEA grid data", bee: "BEE procedure" })[id as keyof typeof carbonSources]}</a>)}</p>
    </details>
  </section>;
}
