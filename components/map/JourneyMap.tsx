"use client";

import { ArrowRight, LocateFixed, MapPin, Route } from "lucide-react";
import { useMemo, useState } from "react";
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
import { sahayataStations } from "@/lib/services/sahayata-gateway";

const centre = { lat: 26.8467, lng: 80.9462 };
const feederStops = lucknowPlaces.filter(({ category }) => category === "monuments" || category === "parks");
const noLegs: RouteLeg[] = [];

export function JourneyMap({ initialStation }: { initialStation?: string }) {
  const { language } = useI18n();
  const location = useMapLocation();
  const [from, setFrom] = useState(initialStation === "charbagh" ? "alambagh" : "charbagh");
  const [to, setTo] = useState(initialStation ?? "hazratganj");
  const [targetId, setTarget] = useState("");
  const { stations, source } = useStationReadiness();
  const origin = mappedStations.find(({ station }) => station.id === from) ?? mappedStations[9];
  const destination = mappedStations.find(({ station }) => station.id === to) ?? mappedStations[12];
  const target = feederStops.find(({ id }) => id === targetId);
  const liveGPS = location.status === "device" || location.status === "lastKnown";
  const metro = useMemo(() => metroLeg(origin.station.id, destination.station.id), [origin, destination]);
  const street = useStreetRoute(destination.point, target?.point ?? destination.point, false, !!target);
  const feederKm = target ? (street.route?.meters ?? distanceMeters(destination.point, target.point) * 1.25) / 1000 : 0;
  const metroFare = metro.km > 0 ? estimateRide(metro.km, "metro") : { rupees: 0, minutes: 0 };
  const feederFare = target ? { rupees: Math.round(12 + feederKm * 5),
    minutes: street.route ? Math.ceil(street.route.seconds / 60) : Math.ceil(5 + feederKm * 4) } : { rupees: 0, minutes: 0 };
  const savings = journeyCarbon(metro.km, feederKm);
  const readiness = stations.find(({ station_id }) => station_id === destination.station.id);
  const observedAt = readiness?.observed_at;
  const route = useMemo<StreetLine[]>(() => [
    ...(metro.points.length ? [{ points: metro.points, color: redLineColor, width: 6 }] : []),
    ...(target ? [{ points: street.route?.points ?? [destination.point, target.point], color: "#b08120", width: 5,
      dash: street.route ? undefined : "5 7" }] : []),
  ], [destination, metro, street.route, target]);
  const bounds = useMemo(() => target ? [origin.point, destination.point, target.point] : [origin.point, destination.point],
    [origin, destination, target]);
  const fare = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

  function selectDestination(id: string) {
    if (id === from) {
      setFrom(to);
      setTo(id);
    } else setTo(id);
  }

  return <main id="main-content" className="journey-workspace" tabIndex={-1}>
    <header className="journey-heading">
      <div><span className="red-line-badge">Red Line</span><h1>Journey planner</h1><p>Plan a Lucknow Metro ride and connect to an EV feeder.</p></div>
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
          <label className="field">Connect by EV feeder<select value={targetId} onChange={(event) => setTarget(event.currentTarget.value)}>
            <option value="">Metro only</option>{feederStops.map((place) => <option key={place.id} value={place.id}>{place.name[language === "en" ? 0 : 1]}</option>)}</select></label>
          <dl className="institution-metrics journey-estimates" aria-live="polite">
            <div><dt>Estimated fare</dt><dd>{fare.format(metroFare.rupees + feederFare.rupees)}</dd></div>
            <div><dt>Travel time</dt><dd>{metroFare.minutes + feederFare.minutes} min</dd></div>
            <div><dt>Net CO₂ saved</dt><dd>{savings.netKg.toFixed(2)} kg</dd></div>
          </dl>
          <p className="muted">{metro.km.toFixed(1)} km by Metro{target && ` · ${feederKm.toFixed(1)} km by EV feeder`}. Fares and carbon savings are estimates.</p>
          <BigButton href={`/dashboard/wallet?tab=upi&fare=${metroFare.rupees + feederFare.rupees}`} variant="secondary">
            Preview fare in BHIM UPI <ArrowRight size={16} aria-hidden="true" />
          </BigButton>
          {target && <StreetDirections {...street} />}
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
          <BigButton href={sahayataStations.some(({ id }) => id === destination.station.id)
            ? `/dashboard/accessibility?station=${destination.station.id}` : "/dashboard/accessibility"} variant="quiet">Station assistance</BigButton>
          <BigButton href="/dashboard/map-hub" variant="quiet">More map layers and nearby places</BigButton>
        </section>
      </div>
    </div>
  </main>;
}
