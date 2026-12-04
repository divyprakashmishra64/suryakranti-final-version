"use client";

import { ArrowRight, Bookmark, LocateFixed, MapPin, Route, Share2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRiderSession } from "@/components/AppShell";
import { BigButton } from "@/components/BigButton";
import { useMapLocation } from "@/components/map-hub/MapLocation";
import { TransitMap, type StreetLine } from "@/components/map-hub/TransitMap";
import { useStreetRoute } from "@/components/map-hub/use-street-route";
import { StreetDirections } from "@/components/map-hub/StreetDirections";
import { stationName } from "@/components/map-hub/map-copy";
import { useI18n } from "@/lib/i18n";
import { journeyCarbon } from "@/lib/services/dmrvService";
import { metroLeg } from "@/lib/services/journey";
import { distanceMeters, lucknowPlaces, mappedStations, nearestStation, officialCorridor, redLineColor, type RouteLeg } from "@/lib/services/map-gateway";
import { liftLabels } from "@/lib/services/network-readiness";
import { estimateRide } from "@/lib/services/ride-estimator";
import { useStationReadiness } from "./use-station-readiness";
import { FamilyJourneyShare } from "./FamilyJourneyShare";
import { sahayataStations } from "@/lib/services/sahayata-gateway";
import { editSample, readSample } from "@/lib/services/store";
import { energyAssumptions, gridFactors } from "@/lib/services/carbon-methodology";

const centre = { lat: 26.8467, lng: 80.9462 };
const feederStops = lucknowPlaces.filter(({ category }) => category !== "ev");
const noLegs: RouteLeg[] = [];
const feederLabels = { walk: "Walk", cycle: "Bicycle", rickshaw: "Electric rickshaw" } as const;
type FeederMode = keyof typeof feederLabels;
type Preference = "fast" | "cheap" | "clean" | "short";
type SavedJourney = { path: string; label: string };

export function JourneyMap({ initialStation, initialOrigin, initialPlace, initialMode }: {
  initialStation?: string; initialOrigin?: string; initialPlace?: string; initialMode: FeederMode;
}) {
  const { id, homeStation } = useRiderSession();
  const { language, t } = useI18n();
  const location = useMapLocation();
  const preferredOrigin = initialOrigin ?? homeStation;
  const destinationId = initialStation ?? (preferredOrigin === "hazratganj" ? "charbagh" : "hazratganj");
  const [from, setFrom] = useState(preferredOrigin && preferredOrigin !== destinationId ? preferredOrigin
    : destinationId === "charbagh" ? "alambagh" : "charbagh");
  const [to, setTo] = useState(destinationId);
  const [targetId, setTarget] = useState(initialPlace ?? "");
  const [mode, setMode] = useState<FeederMode>(initialMode);
  const [preference, setPreference] = useState<Preference>("fast");
  const [stepFree, setStepFree] = useState(false);
  const [saved, setSaved] = useState<SavedJourney[]>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    void readSample((state) => state.savedJourneys?.[id] ?? []).then((value) => { if (active) setSaved(value); });
    return () => { active = false; };
  }, [id]);
  const { stations, source } = useStationReadiness();
  const origin = mappedStations.find(({ station }) => station.id === from) ?? mappedStations[9];
  const destination = mappedStations.find(({ station }) => station.id === to) ?? mappedStations[12];
  const target = feederStops.find(({ id }) => id === targetId);
  const liveGPS = location.status === "device" || location.status === "lastKnown";
  const metro = useMemo(() => metroLeg(origin.station.id, destination.station.id), [origin, destination]);
  const street = useStreetRoute(destination.point, target?.point ?? destination.point, false, !!target);
  const footKm = target ? distanceMeters(destination.point, target.point) * 1.25 / 1000 : 0;
  const roadKm = (street.route?.meters ?? footKm * 1000) / 1000;
  const firstKm = liveGPS && location.tracking ? distanceMeters(location.point, origin.point) * 1.25 / 1000 : 0;
  const firstMinutes = Math.ceil(firstKm * 15);
  const options = [
    { mode: "walk" as const, km: footKm, rupees: 0, minutes: Math.ceil(footKm * 15), walking: footKm, energy: 0 },
    { mode: "cycle" as const, km: footKm, rupees: 20, minutes: Math.ceil(3 + footKm * 5), walking: 0, energy: 0 },
    { mode: "rickshaw" as const, km: roadKm, rupees: Math.round(12 + roadKm * 5),
      minutes: street.route ? Math.ceil(street.route.seconds / 60) : Math.ceil(5 + roadKm * 4), walking: 0, energy: roadKm },
  ];
  const order = { fast: "minutes", cheap: "rupees", clean: "energy", short: "walking" } as const;
  const choices = [...options].sort((a, b) => a[order[preference]] - b[order[preference]] || a.rupees - b.rupees);
  const feeder = target ? options.find((option) => option.mode === mode) ?? options[2]
    : { km: 0, rupees: 0, minutes: 0, walking: 0, energy: 0 };
  const metroFare = metro.km > 0 ? estimateRide(metro.km, "metro") : { rupees: 0, minutes: 0 };
  const savings = journeyCarbon(metro.km, feeder.energy);
  const readiness = stations.find(({ station_id }) => station_id === destination.station.id);
  const observedAt = readiness?.observed_at;
  const route = useMemo<StreetLine[]>(() => [
    ...(metro.points.length ? [{ points: metro.points, color: redLineColor, width: 6 }] : []),
    ...(target ? [{ points: (mode === "rickshaw" ? street.route?.points : undefined) ?? [destination.point, target.point], color: "#b08120", width: 5,
      dash: mode === "rickshaw" && street.route ? undefined : "5 7" }] : []),
  ], [destination, metro, mode, street.route, target]);
  const bounds = useMemo(() => target ? [origin.point, destination.point, target.point] : [origin.point, destination.point],
    [origin, destination, target]);
  const fare = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const total = metroFare.rupees + feeder.rupees;
  const fromOrder = origin.station.order;
  const toOrder = destination.station.order;
  const stops = mappedStations.filter(({ station }) => station.order >= Math.min(fromOrder, toOrder) && station.order <= Math.max(fromOrder, toOrder));
  if (fromOrder > toOrder) stops.reverse();
  const heading = fromOrder < toOrder ? mappedStations.at(-1) : mappedStations[0];
  const path = `/map?${new URLSearchParams({ from, station: to, ...(target ? { place: target.id, feeder: mode } : {}) })}`;
  const label = `${stationName(origin.station, language)} → ${stationName(destination.station, language)}${target ? ` · ${target.name[language === "en" ? 0 : 1]}` : ""}`;

  async function bookmark() {
    const result = await editSample((state, now) => {
      if (state.sessions.rider?.id !== id || Date.parse(state.sessions.rider.expiresAt) <= now) return null;
      const byRider = state.savedJourneys ??= {};
      const previous = byRider[id] ?? [];
      const already = previous.some((entry) => entry.path === path);
      const other = previous.filter((entry) => entry.path !== path);
      return { list: byRider[id] = already ? other : [{ path, label }, ...other].slice(0, 8), already };
    });
    if (!result) { setNotice("Sign in again to save this journey."); return; }
    setSaved(result.list);
    setNotice(result.already ? "Journey removed." : "Journey saved on this device.");
  }

  async function share() {
    const url = new URL(path, window.location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: label, url });
      else { await navigator.clipboard.writeText(url); setNotice("Journey link copied."); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setNotice("Couldn’t share the journey.");
    }
  }

  function downloadReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = new Date(`${String(new FormData(event.currentTarget).get("departure"))}+05:30`);
    if (!Number.isFinite(start.getTime()) || start.getTime() < Date.now()) {
      setNotice("Choose a future departure time in IST.");
      return;
    }
    const end = new Date(start.getTime() + Math.max(5, firstMinutes + metroFare.minutes + feeder.minutes) * 60_000);
    const utc = (value: Date) => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const text = label.replace(/\\/g, "\\\\").replace(/[;,]/g, "\\$&").replace(/[\r\n]/g, " ");
    const eventFile = new Blob([[
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Suryakranti//Journey planner//EN", "BEGIN:VEVENT",
      `UID:${crypto.randomUUID()}@suryakranti`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`,
      `SUMMARY:Metro journey – ${text}`, "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", "DESCRIPTION:Metro journey reminder",
      "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
    ].join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(eventFile);
    const link = document.createElement("a");
    link.href = url;
    link.download = "suryakranti-journey.ics";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setNotice("Calendar file ready. Open it in your calendar to add a 15-minute reminder.");
  }

  function selectDestination(id: string) {
    if (id === from) {
      setFrom(to);
      setTo(id);
    } else setTo(id);
  }

  return <main id="main-content" className="journey-workspace" tabIndex={-1}>
    <header className="journey-heading">
      <div><span className="red-line-badge">Red Line</span><h1>Journey planner</h1><p>Plan a Metro ride and choose how to reach your destination.</p></div>
      <BigButton variant="secondary" onClick={location.tracking ? location.stop : location.start}
        icon={<LocateFixed size={17} aria-hidden="true" />}>{location.tracking ? "Stop GPS" : "Use my location"}</BigButton>
    </header>
    <div className="journey-layout">
      <div className="journey-map panel">
        <TransitMap origin={location.point} stationId={destination.station.id} legs={noLegs} onSelect={selectDestination}
          selectedPlace={target} deviceLocation={liveGPS} accuracy={location.accuracy} initialCenter={centre}
          journeyLines={route} viewportBounds={bounds} />
        <div className="journey-map-footer"><a href={officialCorridor} target="_blank" rel="noreferrer">UPMRC corridor reference</a>
          {liveGPS && <button type="button" className="button button-quiet" onClick={() => {
            const nearest = nearestStation(location.point).station.id;
            if (nearest !== to) setFrom(nearest);
          }}><MapPin size={16} aria-hidden="true" /> {stationName(nearestStation(location.point).station, language)} is nearest</button>}
          {!liveGPS && ["denied", "unavailable"].includes(location.status) && <span role="status">Location unavailable. Choose your boarding station.</span>}
        </div>
      </div>
      <div className="stack journey-controls">
        <section className="panel stack" aria-label="Plan your trip">
          <h2>Route &amp; fare</h2>
          <label className="field">Board at<select value={from} onChange={(event) => {
            if (event.currentTarget.value === to) setTo(from);
            setFrom(event.currentTarget.value);
          }}>{mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}</select></label>
          <label className="field">Get off at<select value={to} onChange={(event) => selectDestination(event.currentTarget.value)}>
            {mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}</select></label>
          <label className="field">Continue to a place<select value={targetId} onChange={(event) => setTarget(event.currentTarget.value)}>
            <option value="">Metro only</option>{feederStops.map((place) => <option key={place.id} value={place.id}>{place.name[language === "en" ? 0 : 1]}</option>)}</select></label>
          <dl className="institution-metrics journey-estimates" aria-live="polite">
            <div><dt>Estimated fare</dt><dd>{fare.format(total)}</dd></div>
            <div><dt>Estimated travel time</dt><dd>{firstMinutes + metroFare.minutes + feeder.minutes} min</dd></div>
            <div><dt>Estimated CO₂ saved</dt><dd>{savings.netKg.toFixed(2)} kg</dd></div>
          </dl>
          <p>{heading && `Toward ${stationName(heading.station, language)} · `}{metro.km.toFixed(1)} km by Metro{target && ` · ${feeder.km.toFixed(1)} km onward`}</p>
          {firstKm > 0 && <p>About {firstMinutes} min walking to {stationName(origin.station, language)} from your current location.</p>}
          <details><summary>{stops.length} stations · single Red Line ride</summary><ol className="native-list">
            {stops.map(({ station }) => <li key={station.id}>{stationName(station, language)}</li>)}</ol></details>
          <BigButton href={`/dashboard/wallet?tab=upi&fare=${total}`} variant="secondary">
            Preview fare in BHIM UPI <ArrowRight size={16} aria-hidden="true" />
          </BigButton>
          <div className="button-row">
            <BigButton variant="quiet" onClick={() => void bookmark()} icon={<Bookmark size={18} aria-hidden="true" />}>
              {saved.some((entry) => entry.path === path) ? "Remove saved journey" : "Save journey"}</BigButton>
            <BigButton variant="quiet" onClick={() => void share()} icon={<Share2 size={18} aria-hidden="true" />}>Share journey</BigButton>
          </div>
          {notice && <p role="status">{notice}</p>}
          <FamilyJourneyShare key={path} path={path} journey={label} location={location.status === "device" && location.tracking ? location.point : undefined} />
          {saved.length > 0 && <details><summary>Saved journeys</summary><ul className="native-list">{saved.map((entry) =>
            <li key={entry.path}><BigButton href={entry.path.startsWith("/map?") ? entry.path : "/map"} variant="quiet">{entry.label}</BigButton></li>)}</ul></details>}
          <details><summary>Set a departure reminder</summary><form className="stack-tight" onSubmit={downloadReminder}>
            <label className="field">Departure date and time (IST)<input type="datetime-local" name="departure" required /></label>
            <BigButton type="submit" variant="secondary">Download calendar reminder</BigButton>
          </form></details>
          {target && <fieldset className="stack-tight journey-feeder">
            <legend>Compare ways to finish the trip</legend>
            <label className="field">Sort by<select value={preference} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "fast" || value === "cheap" || value === "clean" || value === "short") setPreference(value);
            }}><option value="fast">Fastest</option><option value="cheap">Lowest cost</option>
              <option value="clean">Lowest estimated emissions</option><option value="short">Least walking</option></select></label>
            {choices.map((option) => <label className="check-row" key={option.mode}>
              <input type="radio" name="feeder-mode" checked={mode === option.mode} onChange={() => setMode(option.mode)} />
              <span>{feederLabels[option.mode]} · {option.minutes} min · {fare.format(option.rupees)} · {option.km.toFixed(1)} km · {(option.energy * energyAssumptions.evFeederKwhPerPassengerKm * gridFactors.projectDefault).toFixed(2)} kg CO₂</span>
            </label>)}
            <p className="muted">Prices and times are estimates. Walking and cycling distances use a straight-line adjustment, and route surfaces are unverified.</p>
          </fieldset>}
          {target && mode === "rickshaw" && <StreetDirections {...street} />}
        </section>
        <section className="panel stack-tight" aria-label="Destination station readiness">
          <div className="institution-status-row"><Route size={17} aria-hidden="true" />
            <span className="institution-source">{source === "operator" ? "Operator station feed" : "Showcase readiness"}</span></div>
          <h2>{stationName(destination.station, language)}</h2>
          <dl className="institution-metrics">
            <div><dt>EV rickshaws</dt><dd>{readiness?.feeder_count ?? "—"}</dd></div>
            <div><dt>Swap bays</dt><dd>{readiness?.swap_bays ?? "—"}</dd></div>
            <div><dt>Lift</dt><dd>{liftLabels[readiness?.lift_status ?? "unknown"]}</dd></div>
          </dl>
          {observedAt && <small>Reported {new Date(observedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</small>}
          <label className="check-row"><input type="checkbox" checked={stepFree} onChange={(event) => setStepFree(event.currentTarget.checked)} /> Check step-free travel</label>
          {stepFree && <p role="status">Step-free access hasn’t been confirmed for the full journey. Check boarding and exit gate access with station staff before travelling.</p>}
          <BigButton href={sahayataStations.some(({ id }) => id === destination.station.id)
            ? `/dashboard/accessibility?station=${destination.station.id}` : "/dashboard/accessibility"} variant="quiet">Station assistance</BigButton>
          <div className="button-row">
            <BigButton href="/dashboard/map-hub?view=transit" variant="quiet">{t("mapHub.transit")}</BigButton>
            <BigButton href="/map?mode=air" variant="quiet">{t("shell.air")}</BigButton>
          </div>
          <BigButton href="/station-map" variant="quiet">Station directory</BigButton>
        </section>
      </div>
    </div>
  </main>;
}
