"use client";

import { ArrowRight, Bookmark, LocateFixed, MapPin, Route, Share2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRiderSession } from "@/components/AppShell";
import { BigButton } from "@/components/BigButton";
import { useMapLocation } from "@/components/map-hub/MapLocation";
import { TransitMap, type StreetLine } from "@/components/map-hub/TransitMap";
import { DestinationSearch } from "@/components/map-hub/DestinationSearch";
import { useStreetRoute } from "@/components/map-hub/use-street-route";
import { StreetDirections } from "@/components/map-hub/StreetDirections";
import { distanceLabel, stationName } from "@/components/map-hub/map-copy";
import { formatDate, localeFor, useI18n } from "@/lib/i18n";
import { journeyCarbon } from "@/lib/services/dmrvService";
import { metroLeg } from "@/lib/services/journey";
import { distanceMeters, journeyPlaces, mappedStations, nearestStation, officialCorridor, redLineColor, type LocalPlace, type RouteLeg } from "@/lib/services/map-gateway";
import { googleDirections } from "@/lib/services/mappls-gateway";
import { estimateRide } from "@/lib/services/ride-estimator";
import { useStationReadiness } from "./use-station-readiness";
import { FamilyJourneyShare } from "./FamilyJourneyShare";
import { sahayataStations } from "@/lib/services/sahayata-gateway";
import { editSample, readSample } from "@/lib/services/store";
import { energyAssumptions, gridFactors } from "@/lib/services/carbon-methodology";

const centre = { lat: 26.8467, lng: 80.9462 };
const noLegs: RouteLeg[] = [];
type FeederMode = "walk" | "cycle" | "rickshaw";
type Preference = "fast" | "cheap" | "clean" | "short";
type SavedJourney = { path: string; label: string };

export function JourneyMap({ initialStation, initialOrigin, initialPlace, initialPin, initialMode }: {
  initialStation?: string; initialOrigin?: string; initialPlace?: string; initialPin?: LocalPlace; initialMode: FeederMode;
}) {
  const { id, homeStation } = useRiderSession();
  const { language, t } = useI18n();
  const location = useMapLocation();
  const preferredOrigin = initialOrigin ?? homeStation;
  const initialTarget = initialPin ?? journeyPlaces.find(({ id: placeId }) => placeId === initialPlace);
  const destinationId = initialStation ?? (initialTarget ? nearestStation(initialTarget.point).station.id
    : preferredOrigin === "hazratganj" ? "charbagh" : "hazratganj");
  const [from, setFrom] = useState(preferredOrigin && (initialTarget || preferredOrigin !== destinationId) ? preferredOrigin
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
  const feederStops = initialPin ? [initialPin, ...journeyPlaces] : journeyPlaces;
  const target = useMemo(() => initialPin?.id === targetId ? initialPin : journeyPlaces.find(({ id }) => id === targetId), [initialPin, targetId]);
  const closest = target && nearestStation(target.point);
  const privatePin = target?.id === "custom-pin" || target?.destinationType === "address";
  const liveGPS = location.status === "device" || location.status === "lastKnown";
  const metro = useMemo(() => metroLeg(origin.station.id, destination.station.id), [origin, destination]);
  const street = useStreetRoute(destination.point, target?.point ?? destination.point, false, !!target && !privatePin,
    mode === "rickshaw" ? "drive" : mode);
  const estimatedKm = target ? distanceMeters(destination.point, target.point) * 1.25 / 1000 : 0;
  const modeDistance = (option: FeederMode) =>
    street.route && mode === option ? street.route.meters / 1000 : estimatedKm;
  const modeMinutes = (option: FeederMode, estimate: number) =>
    Math.ceil(street.route && mode === option ? street.route.seconds / 60 : estimate);
  const footKm = modeDistance("walk");
  const cycleKm = modeDistance("cycle");
  const roadKm = modeDistance("rickshaw");
  const firstKm = liveGPS && location.tracking ? distanceMeters(location.point, origin.point) * 1.25 / 1000 : 0;
  const firstMinutes = Math.ceil(firstKm * 15);
  const options = [
    { mode: "walk" as const, km: footKm, rupees: 0, minutes: modeMinutes("walk", footKm * 15), walking: footKm, energy: 0 },
    { mode: "cycle" as const, km: cycleKm, rupees: 20, minutes: modeMinutes("cycle", 3 + cycleKm * 5), walking: 0, energy: 0 },
    { mode: "rickshaw" as const, km: roadKm, rupees: Math.round(12 + roadKm * 5),
      minutes: modeMinutes("rickshaw", 5 + roadKm * 4), walking: 0, energy: roadKm },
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
    ...(target ? [{ points: street.route?.points ?? [destination.point, target.point], color: "#b08120", width: 5,
      dash: street.route ? undefined : "5 7" }] : []),
  ], [destination, metro, street.route, target]);
  const bounds = useMemo(() => target ? [origin.point, destination.point, target.point] : [origin.point, destination.point],
    [origin, destination, target]);
  const fare = new Intl.NumberFormat(localeFor(language), { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const total = metroFare.rupees + feeder.rupees;
  const fromOrder = origin.station.order;
  const toOrder = destination.station.order;
  const stops = mappedStations.filter(({ station }) => station.order >= Math.min(fromOrder, toOrder) && station.order <= Math.max(fromOrder, toOrder));
  if (fromOrder > toOrder) stops.reverse();
  const heading = fromOrder < toOrder ? mappedStations.at(-1) : mappedStations[0];
  const path = `/map?${new URLSearchParams({ from, station: to, ...(target
    ? { ...(target.id === "custom-pin" ? { pin: `${target.point.lat},${target.point.lng}` }
      : target.id.startsWith("osm-") ? { osm: target.id.slice(4) } : { place: target.id }), feeder: mode } : {}) })}`;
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
    if (!result) { setNotice("journey.signInAgain"); return; }
    setSaved(result.list);
    setNotice(result.already ? "journey.removed" : "journey.saved");
  }

  async function share() {
    const url = new URL(path, window.location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: label, url });
      else { await navigator.clipboard.writeText(url); setNotice("journey.copied"); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setNotice("journey.shareFailed");
    }
  }

  function downloadReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = new Date(`${String(new FormData(event.currentTarget).get("departure"))}+05:30`);
    if (!Number.isFinite(start.getTime()) || start.getTime() < Date.now()) {
      setNotice("journey.timeInvalid");
      return;
    }
    const end = new Date(start.getTime() + Math.max(5, firstMinutes + metroFare.minutes + feeder.minutes) * 60_000);
    const utc = (value: Date) => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const text = label.replace(/\\/g, "\\\\").replace(/[;,]/g, "\\$&").replace(/[\r\n]/g, " ");
    const eventFile = new Blob([[
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Suryakranti//Journey planner//EN", "BEGIN:VEVENT",
      `UID:${crypto.randomUUID()}@suryakranti`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`,
      `SUMMARY:${t("journey.calendarSummary")} – ${text}`, "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M",
      `DESCRIPTION:${t("journey.calendarAlarm")}`,
      "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
    ].join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(eventFile);
    const link = document.createElement("a");
    link.href = url;
    link.download = "suryakranti-journey.ics";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setNotice("journey.calendarReady");
  }

  function selectDestination(id: string) {
    if (id === from && !target) {
      setFrom(to);
      setTo(id);
    } else setTo(id);
  }

  return <main id="main-content" className="journey-workspace" tabIndex={-1}>
    <header className="journey-heading">
      <div><span className="red-line-badge">{t("shell.redLine")}</span><h1>{t("journey.title")}</h1><p>{t("journey.intro")}</p></div>
      <BigButton variant="secondary" onClick={location.tracking ? location.stop : location.start}
        icon={<LocateFixed size={17} aria-hidden="true" />}>{t(location.tracking ? "journey.stopLocation" : "journey.useLocation")}</BigButton>
    </header>
    <DestinationSearch from={from} />
    {target && closest && <aside className="panel journey-arrival-note" id="journey-route">
      <h2>{target.name[language === "en" ? 0 : 1]}</h2>
      {target.address && target.address !== target.name[0] && <p>{target.address}</p>}
      <p>{t("mapHub.closestResult", { station: stationName(closest.station, language), distance: distanceLabel(closest.meters, language, t) })}</p>
      {(target.destinationType === "area" || target.destinationType === "street" || target.destinationType === "railway") &&
        <p className="muted">{t(target.destinationType === "area" ? "mapHub.areaEstimate"
          : target.destinationType === "street" ? "mapHub.streetEstimate" : "mapHub.entranceEstimate")}</p>}
      {target.id.startsWith("osm-") && <a href={target.source} target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>}
      <a href={googleDirections(target.point, destination.point, true)} target="_blank" rel="noopener noreferrer">
        {t("mapHub.walkingFromMetro", { station: stationName(destination.station, language) })}
      </a>
    </aside>}
    <div className="journey-layout" id={target ? undefined : "journey-route"}>
      <div className="journey-map panel">
        <TransitMap origin={location.point} stationId={destination.station.id} legs={noLegs} onSelect={selectDestination}
          selectedPlace={target} deviceLocation={liveGPS} accuracy={location.accuracy} initialCenter={centre}
          journeyLines={route} viewportBounds={bounds} metroFromId={origin.station.id} />
        <div className="journey-map-footer"><a href={officialCorridor} target="_blank" rel="noreferrer">{t("journey.corridorSource")}</a>
          {liveGPS && <button type="button" className="button button-quiet" onClick={() => {
            const nearest = nearestStation(location.point).station.id;
            if (nearest !== to) setFrom(nearest);
          }}><MapPin size={16} aria-hidden="true" /> {t("journey.nearestBoarding", { station: stationName(nearestStation(location.point).station, language) })}</button>}
          {!liveGPS && ["denied", "unavailable"].includes(location.status) && <span role="status">{t("journey.noLocation")}</span>}
        </div>
      </div>
      <div className="stack journey-controls">
        <section className="panel stack" aria-label={t("journey.plan")}>
          <h2>{t("journey.routeFare")}</h2>
          <label className="field">{t("journey.board")}<select value={from} onChange={(event) => {
            if (event.currentTarget.value === to && !target) setTo(from);
            setFrom(event.currentTarget.value);
          }}>{mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}</select></label>
          <label className="field">{t("journey.exit")}<select value={to} onChange={(event) => selectDestination(event.currentTarget.value)}>
            {mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}</select></label>
          <label className="field">{t("journey.continueTo")}<select value={targetId} onChange={(event) => {
            const nextTarget = event.currentTarget.value;
            const place = initialPin?.id === nextTarget ? initialPin : journeyPlaces.find(({ id }) => id === nextTarget);
            setTarget(nextTarget);
            if (place) setTo(nearestStation(place.point).station.id);
            else if (from === to) setTo(from === "hazratganj" ? "charbagh" : "hazratganj");
          }}>
            <option value="">{t("journey.metroOnly")}</option>{feederStops.map((place) => <option key={place.id} value={place.id}>{place.name[language === "en" ? 0 : 1]}</option>)}</select></label>
          <dl className="institution-metrics journey-estimates" aria-live="polite">
            <div><dt>{t("journey.fare")}</dt><dd>{fare.format(total)}</dd></div>
            <div><dt>{t("journey.time")}</dt><dd>{t("journey.minutes", { value: firstMinutes + metroFare.minutes + feeder.minutes })}</dd></div>
            <div><dt>{t("journey.carbon")}</dt><dd>{t("journey.kilograms", { value: savings.netKg.toFixed(2) })}</dd></div>
          </dl>
          <p>{metro.km > 0 ? <>{heading && <>{t("journey.toward", { station: stationName(heading.station, language) })} · </>}
            {t("journey.metroDistance", { value: metro.km.toFixed(1) })}</>
            : t("mapHub.feederFromStation", { station: stationName(destination.station, language) })}
            {target && <> · {t("journey.onward", { value: feeder.km.toFixed(1) })}</>}</p>
          {firstKm > 0 && <p>{t("journey.walkToBoarding", { minutes: firstMinutes, station: stationName(origin.station, language) })}</p>}
          {metro.km > 0 && <details><summary>{t("journey.stations", { count: stops.length })}</summary><ol className="native-list">
            {stops.map(({ station }) => <li key={station.id}>{stationName(station, language)}</li>)}</ol></details>}
          <BigButton href={`/dashboard/wallet?tab=upi&fare=${total}`} variant="secondary">
            {t("journey.previewUpi")} <ArrowRight size={16} aria-hidden="true" />
          </BigButton>
          <div className="button-row">
            <BigButton variant="quiet" onClick={() => void bookmark()} icon={<Bookmark size={18} aria-hidden="true" />}>
              {t(saved.some((entry) => entry.path === path) ? "journey.remove" : "journey.save")}</BigButton>
            <BigButton variant="quiet" onClick={() => void share()} icon={<Share2 size={18} aria-hidden="true" />}>{t("journey.share")}</BigButton>
          </div>
          {notice && <p role="status">{t(notice)}</p>}
          <FamilyJourneyShare key={path} path={path} journey={label} location={location.status === "device" && location.tracking ? location.point : undefined} />
          {saved.length > 0 && <details><summary>{t("journey.savedList")}</summary><ul className="native-list">{saved.map((entry) =>
            <li key={entry.path}><BigButton href={entry.path.startsWith("/map?") ? entry.path : "/map"} variant="quiet">{entry.label}</BigButton></li>)}</ul></details>}
          <details><summary>{t("journey.reminder")}</summary><form className="stack-tight" onSubmit={downloadReminder}>
            <label className="field">{t("journey.departureTime")}<input type="datetime-local" name="departure" required /></label>
            <BigButton type="submit" variant="secondary">{t("journey.reminderDownload")}</BigButton>
          </form></details>
          {target && <fieldset className="stack-tight journey-feeder">
            <legend>{t("journey.compare")}</legend>
            <label className="field">{t("journey.sort")}<select value={preference} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "fast" || value === "cheap" || value === "clean" || value === "short") setPreference(value);
            }}>{(["fast", "cheap", "clean", "short"] as const).map((value) =>
              <option key={value} value={value}>{t(`journey.preference.${value}`)}</option>)}</select></label>
            {choices.map((option) => <label className="check-row" key={option.mode}>
              <input type="radio" name="feeder-mode" checked={mode === option.mode} onChange={() => setMode(option.mode)} />
              <span>{t(`journey.feeder.${option.mode}`)} · {t("journey.minutes", { value: option.minutes })} · {fare.format(option.rupees)} · {t("mapHub.km", { value: option.km.toFixed(1) })} · {t("journey.kilograms", { value: (option.energy * energyAssumptions.evFeederKwhPerPassengerKm * gridFactors.projectDefault).toFixed(2) })} CO₂</span>
            </label>)}
            <p className="muted">{t("journey.feederNote")}</p>
          </fieldset>}
          {target && !privatePin && <StreetDirections {...street} />}
        </section>
        <section className="panel stack-tight" aria-label={t("journey.readiness")}>
          <div className="institution-status-row"><Route size={17} aria-hidden="true" />
            <span className="institution-source">{t(source === "operator" ? "journey.operatorFeed"
              : source === "showcase" ? "journey.showcaseFeed" : "journey.feedUnavailable")}</span></div>
          <h2>{stationName(destination.station, language)}</h2>
          <dl className="institution-metrics">
            <div><dt>{t("journey.evRickshaws")}</dt><dd>{readiness?.feeder_count ?? "—"}</dd></div>
            <div><dt>{t("journey.swapBays")}</dt><dd>{readiness?.swap_bays ?? "—"}</dd></div>
            <div><dt>{t("journey.lift")}</dt><dd>{t(`journey.lift.${readiness?.lift_status ?? "unknown"}`)}</dd></div>
          </dl>
          {observedAt && <small>{t("journey.reported", { date: formatDate(observedAt, language, true) })}</small>}
          <label className="check-row"><input type="checkbox" checked={stepFree} onChange={(event) => setStepFree(event.currentTarget.checked)} /> {t("journey.stepFree")}</label>
          {stepFree && <p role="status">{t("journey.stepFreeNote")}</p>}
          <BigButton href={sahayataStations.some(({ id }) => id === destination.station.id)
            ? `/dashboard/accessibility?station=${destination.station.id}` : "/dashboard/accessibility"} variant="quiet">{t("journey.assistance")}</BigButton>
          <div className="button-row">
            <BigButton href="/dashboard/map-hub?view=transit" variant="quiet">{t("mapHub.transit")}</BigButton>
            <BigButton href="/map?mode=air" variant="quiet">{t("shell.air")}</BigButton>
          </div>
          <BigButton href="/station-map" variant="quiet">{t("journey.directory")}</BigButton>
        </section>
      </div>
    </div>
  </main>;
}
