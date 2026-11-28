"use client";

import { useEffect, useState } from "react";
import { BatteryCharging, Bookmark, Plug, Route } from "lucide-react";
import { BigButton } from "@/components/BigButton";
import { useRiderSession } from "@/components/AppShell";
import { useMapLocation } from "@/components/map-hub/MapLocation";
import { distanceMeters, lucknowChargers, mappedStations } from "@/lib/services/map-gateway";
import { useI18n } from "@/lib/i18n";
import { distanceLabel, stationName } from "@/components/map-hub/map-copy";
import { currentAvailability, energyAreas, energyFeed, type EnergyStation } from "@/lib/services/energy-gateway";
import { changeTravelShortcuts, loadTravelShortcuts, toggleSaved } from "@/lib/services/travel-shortcuts";

const listedChargers: EnergyStation[] = lucknowChargers.flatMap((item) => item.source && item.connectors ? [{
  id: item.id, kind: "charger", name: item.name[0], nameHi: item.name[1],
  area: item.area[0] === "Vibhuti Khand" ? "Gomti Nagar" : item.area[0] as EnergyStation["area"],
  operator: item.id === "shalimar-charging" ? "Tata Power" : "Statiq",
  connector: item.connectors, point: item.point, source: item.source,
}] : []);

function useEnergyInventory() {
  const [inventory, setInventory] = useState<{ stations: EnergyStation[]; checkedAt: number }>({ stations: [], checkedAt: 0 });
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden || controller.signal.aborted) return;
      try {
        const response = await fetch("/api/energy", { signal: controller.signal });
        if (!response.ok) throw new Error("Availability unavailable");
        const parsed = energyFeed.parse(await response.json());
        setInventory({ stations: parsed.stations, checkedAt: Date.now() });
      } catch {
        if (!controller.signal.aborted) setInventory((previous) => ({ ...previous, checkedAt: Date.now() }));
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return inventory;
}

export function EnergyFinder() {
  const { t, language } = useI18n();
  const { id: riderId } = useRiderSession();
  const location = useMapLocation();
  const [swap, setSwap] = useState(false);
  const [area, setArea] = useState("");
  const [stationId, setStationId] = useState("");
  const [connector, setConnector] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const station = mappedStations.find(({ station }) => station.id === stationId);
  useEffect(() => {
    let active = true;
    void loadTravelShortcuts(riderId).then((value) => { if (active) setSaved(value.saved); });
    return () => { active = false; };
  }, [riderId]);
  const { stations, checkedAt } = useEnergyInventory();
  const operatorIds = new Set(stations.map(({ id }) => id));
  const entries = [...stations, ...listedChargers.filter(({ id }) => !operatorIds.has(id))]
    .filter((item) => item.kind === (swap ? "swap" : "charger") && (!area || item.area === area)
      && (!savedOnly || saved.includes(`place-${item.id}`))
      && (swap || !connector || item.connector.toLowerCase().replace(/[\s-]/g, "").includes(connector)))
    .map((item) => ({ item, meters: distanceMeters(station?.point ?? location.point, item.point) }))
    .sort((a, b) => a.meters - b.meters);
  const search = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${swap ? "EV battery swapping" : "fast EV charging"} near ${area || "Lucknow"}, Lucknow`)}`;

  return <section id="ev-finder" className="panel stack energy-finder">
    <header><h2>EV Charging &amp; Battery Swapping</h2><p>Find a connector or swap partner before you set out.</p></header>
    <div className="button-row" role="group" aria-label="Energy service">
      <button className="button button-secondary" type="button" aria-pressed={!swap} onClick={() => setSwap(false)}><Plug size={18} aria-hidden="true" /> Fast EV Chargers (CCS2 / Type 2)</button>
      <button className="button button-secondary" type="button" aria-pressed={swap} onClick={() => setSwap(true)}><BatteryCharging size={18} aria-hidden="true" /> 2W/3W Battery Swapping</button>
    </div>
    <label className="field">Neighbourhood
      <select value={area} onChange={(event) => setArea(event.currentTarget.value)}>
        <option value="">All areas</option>{energyAreas.map((name) => <option key={name}>{name}</option>)}
      </select>
    </label>
    <div className="energy-stations">
      <label className="field">Measure from a Metro station<select value={stationId} onChange={(event) => setStationId(event.currentTarget.value)}>
        <option value="">Use current map origin</option>{mappedStations.map(({ station }) =>
          <option value={station.id} key={station.id}>{stationName(station, language)}</option>)}
      </select></label>
      {!swap && <label className="field">Connector<select value={connector} onChange={(event) => setConnector(event.currentTarget.value)}>
        <option value="">All connectors</option><option value="ccs2">CCS2</option><option value="type2">Type 2</option>
      </select></label>}
    </div>
    <label className="check-row"><input type="checkbox" checked={savedOnly} onChange={(event) => setSavedOnly(event.currentTarget.checked)} /> Show saved energy stops only</label>
    {entries.length ? <>
      <p>{station ? `Straight-line distances from ${stationName(station.station, language)}.`
        : t(location.accuracy !== null ? "mapHub.deviceOrigin" : "mapHub.distanceOrigin")}</p>
      <div className="energy-stations">
        {entries.map(({ item, meters }) => {
          const available = currentAvailability(item, checkedAt);
          const destination = operatorIds.has(item.id) ? `energy-${item.id}` : item.id;
          const savedId = `place-${item.id}`;
          const bookmarked = saved.includes(savedId);
          return <article className="wallet-charger stack" key={item.id}>
            <h3>{language === "en" ? item.name : item.nameHi ?? item.name}</h3>
            <p>{item.operator} · {item.area} · {distanceLabel(meters, language, t)}</p>
            <p>{item.connector} · {available === undefined ? "Check availability with the operator" :
              `${available} ${swap ? (available === 1 ? "battery" : "batteries") : (available === 1 ? "bay" : "bays")} available`}</p>
            {available !== undefined && <small>Operator update at {new Date(item.observedAt!).toLocaleTimeString("en-IN", {
              timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit",
            })} IST</small>}
            {available === undefined && item.observedAt && <small>Last operator report {new Date(item.observedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST.</small>}
            <small>Confirm step-free access and connector compatibility with the operator before leaving.</small>
            <a href={item.source} target="_blank" rel="noreferrer">Open operator listing</a>
            <BigButton href={`/dashboard/map-hub?view=transit&place=${destination}`} icon={<Route size={18} aria-hidden="true" />}>Get Directions on Map</BigButton>
            <BigButton type="button" variant="quiet" aria-pressed={bookmarked} onClick={() => void changeTravelShortcuts(riderId,
              (previous) => ({ ...previous, saved: toggleSaved(savedId, previous.saved) })).then((value) => setSaved(value.saved))}
              icon={<Bookmark size={16} aria-hidden="true" fill={bookmarked ? "currentColor" : "none"} />}>
              {bookmarked ? "Saved energy stop" : "Save energy stop"}</BigButton>
          </article>;
        })}
      </div>
    </> : <p>No {swap ? "swap stations" : "fast chargers"} with confirmed map pins in {area || "this view"}.</p>}
    {swap && !savedOnly && (!area || area === "Rajajipuram" || area === "Alambagh") && <article className="wallet-charger stack">
      <h3>Shivanchal Charging Station</h3>
      <p>Battery Smart partner · Sanjay Market, Rajajipuram · 9 am–11 pm daily</p>
      <a href="https://shivanchal.com/" target="_blank" rel="noreferrer">Check battery compatibility and availability</a>
      <BigButton href="https://www.google.com/maps/dir/?api=1&destination=Sanjay+Market+Rajajipuram+Near+LIC+Office+Lucknow"
        icon={<Route size={18} aria-hidden="true" />}>Directions to Sanjay Market</BigButton>
    </article>}
    <div className="button-row">
      {swap && <a href="https://www.batterysmart.in/drivers" target="_blank" rel="noreferrer">Battery Smart station finder</a>}
      <a href={search} target="_blank" rel="noreferrer">Search nearby on Google Maps</a>
    </div>
  </section>;
}
