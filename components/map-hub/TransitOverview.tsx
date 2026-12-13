"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Footprints, MapPin, TrainFront } from "lucide-react";
import { useId, useState } from "react";
import { Card } from "@/components/Card";
import { useI18n } from "@/lib/i18n";
import { distanceMeters, lucknowPlaces, mappedStations, nearestStation, officialCorridor, previewPlace, previewStation, type LocalPlace, type MapPoint, type RouteLeg } from "@/lib/services/map-gateway";
import { DestinationActions } from "./DestinationActions";
import { StreetDirections } from "./StreetDirections";
import { useStreetRoute } from "./use-street-route";
import { distanceLabel, stationName } from "./map-copy";
import { TransitMap } from "./TransitMap";
import { DestinationSearch } from "./DestinationSearch";

export function TransitOverview({ point, fullMap, place, deviceLocation, initialStation, accuracy }: {
  point: MapPoint;
  fullMap: boolean;
  place?: LocalPlace;
  deviceLocation: boolean;
  initialStation?: string;
  accuracy?: number | null;
}) {
  const { language, t } = useI18n();
  const router = useRouter();
  const [stationId, setStationId] = useState(initialStation ?? "");
  const stationField = useId();
  const nearest = nearestStation(point);
  const picked = stationId && stationId !== nearest.station.id;
  const station = picked ? previewStation(point, stationId) : nearest;
  const destination = place && previewPlace(point, place);
  const legs: RouteLeg[] = destination ? destination.legs : [{ mode: "walk", points: [point, station.point] }];
  const distance = distanceLabel(station.meters, language, t);
  const street = useStreetRoute(point, place?.point ?? station.point, deviceLocation);

  function selectStation(id: string) {
    setStationId(id);
    if (place) router.replace(`/dashboard/map-hub?view=transit${id ? `&station=${encodeURIComponent(id)}` : ""}`, { scroll: false });
  }

  return <section className="map-hub-transit" aria-label={t("mapHub.transit")}>
    <Card variant="glass" className="map-hub-map-card">
      <DestinationSearch />
      <TransitMap origin={point} stationId={station.station.id} legs={legs} selectedPlace={place} landmarks={lucknowPlaces} streetPath={street.route?.points}
        onSelect={selectStation} deviceLocation={deviceLocation} accuracy={accuracy} />
      <div className="map-hub-legend">
        <span><i className="map-hub-rail-key" aria-hidden="true" />{t("mapHub.redLine")}</span>
        <span><i className="map-hub-route-key" aria-hidden="true" />{t("mapHub.walkToStation")}</span>
        {!fullMap && <Link href="/dashboard/map-hub?view=transit">{t("mapHub.transit")} <ArrowUpRight size={17} aria-hidden="true" /></Link>}
      </div>
    </Card>
    <Card as="section" variant="glass" className="map-hub-connection" aria-labelledby="nearest-metro-heading">
      <div className="map-hub-station-head" aria-live="polite">
        <span className="map-hub-station-icon"><TrainFront size={25} aria-hidden="true" /></span>
        <p>{t(picked ? "mapHub.station" : "mapHub.nearest")}</p>
        <h2 id="nearest-metro-heading">{stationName(station.station, language)}</h2>
        <span className="red-line-badge">Red Line · {String(mappedStations.findIndex((entry) => entry.station.id === station.station.id) + 1).padStart(2, "0")}</span>
        <p className="map-hub-station-distance">{t(deviceLocation ? "mapHub.straight" : "mapHub.straightDemo", { distance })}</p>
      </div>
      <a className="map-route-source" href={officialCorridor} target="_blank" rel="noopener noreferrer">{t("mapHub.officialRoute")}</a>
      <Link href={`/station-map?station=${station.station.id}`}>{t("directory.title")}</Link>
      <DestinationActions id={station.station.id} point={station.point} name={station.station.name} origin={deviceLocation ? point : undefined} />
      <div className="map-hub-connection-step">
        <Footprints size={20} aria-hidden="true" />
        <div><strong>{t("mapHub.walkToStation")}</strong><p>{t("mapHub.route", { mode: t("mapHub.walk"), distance })}</p></div>
      </div>
      {fullMap ? <div className="field map-hub-station-select">
        <label htmlFor={stationField}>{t("mapHub.stations")}</label>
        <select id={stationField} value={stationId} onChange={(event) => selectStation(event.currentTarget.value)}>
          <option value="">{t("mapHub.resetStation")}</option>
          {mappedStations.map(({ station }) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}
        </select>
      </div> : picked && <button className="map-hub-text-action" type="button" onClick={() => setStationId("")}>{t("mapHub.resetStation")}</button>}
      {place && destination && <div className="map-hub-destination-detail">
        <MapPin size={20} aria-hidden="true" />
        <div>
          <p>{t("mapHub.destination")}</p>
          <h3>{place.name[language === "en" ? 0 : 1]}</h3>
          <p>{t(deviceLocation ? "mapHub.straight" : "mapHub.straightDemo", { distance: distanceLabel(distanceMeters(point, place.point), language, t) })}</p>
          <DestinationActions id={place.id} point={place.point} name={place.name[0]} origin={deviceLocation ? point : undefined}
            walking={place.category !== "ev"} />
          <Link href="/dashboard/map-hub?view=transit">{t("mapHub.clear")}</Link>
        </div>
      </div>}
      <p className="map-hub-route-note">{t("mapHub.routeNote")}</p>
      <StreetDirections {...street} />
    </Card>
  </section>;
}
