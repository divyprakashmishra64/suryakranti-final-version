"use client";

import { useId, useState } from "react";
import { Accessibility, Calculator, TrainFront } from "lucide-react";
import { useStationReadiness } from "@/components/map/use-station-readiness";
import { journeyCarbon } from "@/lib/services/dmrvService";
import { carbonSources, gridFactors } from "@/lib/services/carbon-methodology";
import { mappedStations, officialCorridor } from "@/lib/services/map-gateway";
import { liftLabels } from "@/lib/services/network-readiness";

const tabs = [
  { id: "network", label: "UPMRCL Network", Icon: TrainFront },
  { id: "carbon", label: "dMRV Carbon Math", Icon: Calculator },
  { id: "access", label: "Sahayata Access", Icon: Accessibility },
] as const;
const previewStations = ["hazratganj", "charbagh", "alambagh"] as const;
const eastWestApproval = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2155474&lang=2&reg=48";

export function AuthPreview() {
  const tabsId = useId();
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("network");
  const [km, setKm] = useState(8);
  const data = useStationReadiness();
  const carbon = journeyCarbon(km, 1.5);

  return <section className="auth-preview panel" aria-label="Explore Suryakranti">
    <div className="auth-preview-tabs" role="tablist" aria-label="Explore the platform">
      {tabs.map(({ id, label, Icon }, index) => <button type="button" key={id}
        id={tabsId + id} role="tab" aria-selected={tab === id} aria-controls={tabsId + "panel-" + id}
        tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
        onKeyDown={(event) => {
          const next = event.key === "ArrowRight" ? (index + 1) % tabs.length
            : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
            : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
          if (next === null) return;
          event.preventDefault();
          setTab(tabs[next].id);
          document.getElementById(tabsId + tabs[next].id)?.focus();
        }}>
        <Icon size={16} aria-hidden="true" />{label}
      </button>)}
    </div>
    {tabs.map(({ id }) => <div key={id} className="auth-preview-body stack-tight" role="tabpanel" hidden={id !== tab}
      tabIndex={0} id={tabsId + "panel-" + id} aria-labelledby={tabsId + id}>
      {id === "network" ? <>
        <div className="institution-status-row">
          <span className="red-line-badge">Red Line</span><span className="auth-verified">Operational corridor</span>
        </div>
        <h2>CCS Airport ↔ Munshipulia</h2>
        <p>North–South · 21 stations · 22.87 km</p>
        <p className="auth-network-next"><strong>Future East–West</strong> · Charbagh ↔ Vasant Kunj</p>
        <p className="institution-source">{data.source === "operator" ? "EV feeders · operator updates"
          : data.source === "showcase" ? "EV feeders · showcase example" : "Live feeder updates unavailable"}</p>
        <ul className="auth-network-list">
          {previewStations.map((id) => {
            const count = data.stations.find((row) => row.station_id === id)?.feeder_count;
            return <li key={id}>
              <strong>{mappedStations.find(({ station }) => station.id === id)?.station.name}</strong>
              <span>{count == null ? "Check at station" : `${count} EV feeders`}</span>
            </li>;
          })}
        </ul>
        <div className="auth-reference-links">
          <a href={officialCorridor} target="_blank" rel="noreferrer">UPMRC corridor reference</a>
          <a href={eastWestApproval} target="_blank" rel="noreferrer">East–West approval</a>
        </div>
      </> : id === "carbon" ? <>
        <label className="field">Metro leg · {km} km <input type="range" min="2" max="21" value={km}
          onChange={(event) => setKm(event.currentTarget.valueAsNumber)} /></label>
        <p>Includes a 1.5 km EV feeder ride. Net CO₂ abated is baseline emissions minus trip emissions and leakage.</p>
        <p className="institution-source">ACM0016-style estimate · project grid assumption {gridFactors.projectDefault} kg CO₂/kWh</p>
        <dl className="institution-metrics">
          <div><dt>Baseline</dt><dd>{carbon.baselineKg.toFixed(2)} kg</dd></div>
          <div><dt>Trip + leakage</dt><dd>{(carbon.projectKg + carbon.leakageKg).toFixed(2)} kg</dd></div>
          <div><dt>Net CO₂ abated</dt><dd>{carbon.netKg.toFixed(2)} kg</dd></div>
          <div><dt>Green Points</dt><dd>{carbon.greenPoints}</dd></div>
        </dl>
        <small>Preview estimate for one rider</small>
        <div className="auth-reference-links">
          <a href={carbonSources.unfccc} target="_blank" rel="noreferrer">UNFCCC ACM0016</a>
          <a href={carbonSources.bee} target="_blank" rel="noreferrer">India BEE CCTS procedure</a>
          <a href={carbonSources.cea} target="_blank" rel="noreferrer">CEA grid factors</a>
        </div>
      </> : <>
        <h2>Station assistance</h2>
        <p>Request a wheelchair escort after sign-in. Station staff can confirm the accessible entrance and tactile route.</p>
        <ul className="auth-network-list">
          {previewStations.map((id) => {
            const row = data.stations.find((station) => station.station_id === id);
            return <li key={id}><strong>{mappedStations.find(({ station }) => station.id === id)?.station.name}</strong>
              <span>Concourse lift · {liftLabels[row?.lift_status ?? "unknown"]}</span></li>;
          })}
        </ul>
        <small>{data.source === "operator" ? "Lift status · operator station feed"
          : data.source === "showcase" ? "Lift status · showcase example" : "Check lift status with the station"}<br />
          Station-level tactile coverage is confirmed by station staff</small>
      </>}
    </div>)}
  </section>;
}
