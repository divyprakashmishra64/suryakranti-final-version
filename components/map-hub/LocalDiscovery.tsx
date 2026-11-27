"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Landmark, LocateFixed, MapPin, Plug, Store, TrainFront, Trees } from "lucide-react";
import { Card } from "@/components/Card";
import { useI18n } from "@/lib/i18n";
import { distanceMeters, lucknowPlaces, lucknowTourism, nearestStation, visitingNotes, type MapPoint, type PlaceCategory } from "@/lib/services/map-gateway";
import photoCredits from "@/lib/services/lucknow-photo-credits.json";
import { DestinationActions } from "./DestinationActions";
import { distanceLabel, stationName } from "./map-copy";

export type DiscoveryFilter = "trending" | PlaceCategory;
const filters: DiscoveryFilter[] = ["trending", "monuments", "parks", "shops", "hubs", "ev"];
const placeIcons = { monuments: Landmark, parks: Trees, shops: Store, hubs: TrainFront, ev: Plug };
const photos: Record<string, (typeof photoCredits)[keyof typeof photoCredits]> = photoCredits;

export function LocalDiscovery({ point, deviceLocation, filter, onFilter, showHeading = true }: {
  point: MapPoint;
  deviceLocation: boolean;
  filter: DiscoveryFilter;
  onFilter: (filter: DiscoveryFilter) => void;
  showHeading?: boolean;
}) {
  const { t, language } = useI18n();
  const places = lucknowPlaces.filter((place) => filter === "trending" ? place.category !== "ev" : place.category === filter)
    .map((place) => ({ place, meters: distanceMeters(point, place.point) }))
    .sort((a, b) => a.meters - b.meters);
  const localeIndex = language === "en" ? 0 : 1;

  return <section className="map-hub-discovery" aria-label={t("mapHub.discover")}>
    <header className="map-hub-discovery-head">
      <div>
        {showHeading && <h2>{t("mapHub.discover")}</h2>}
        <p>{t(deviceLocation ? "mapHub.deviceOrigin" : "mapHub.distanceOrigin")}</p>
      </div>
      <fieldset className="map-hub-filters">
        <legend className="sr-only">{t("mapHub.filters")}</legend>
        {filters.map((option) => <label key={option}>
          <input className="sr-only" type="radio" name="lucknow-place-category" value={option}
            checked={filter === option} onChange={() => onFilter(option)} />
          <span>{t(`mapHub.${option}`)}</span>
        </label>)}
      </fieldset>
    </header>
    <div className="map-hub-places">
      {places.map(({ place, meters }) => {
        const Icon = placeIcons[place.category];
        const photo = photos[place.id];
        const image = place.image ?? (photo ? `/heritage/${place.id}.webp` : undefined);
        const metro = nearestStation(place.point);
        const minutes = Math.max(1, Math.ceil(metro.meters / (metro.meters < 1200 ? 65 : 190) * 1.25));
        const hours = visitingNotes[place.id] ?? (place.category === "shops" ? "Hours vary by shop"
          : place.category === "hubs" ? "Check Metro and connecting service hours" : "Confirm gate or operator hours before leaving");
        return <Card as="article" variant="glass" className="map-hub-place" key={place.id}>
          <div className="map-hub-place-visual" data-category={place.category}>
            {image ? <Image src={image} alt="" fill sizes="(min-width: 850px) 380px, (min-width: 580px) 50vw, 100vw" />
              : <Icon size={43} strokeWidth={1.2} aria-hidden="true" />}
          </div>
          <div className="map-hub-place-info">
            <h3>{place.name[localeIndex]}</h3>
            <p className="map-hub-place-area"><MapPin size={15} aria-hidden="true" />{place.area[localeIndex]}</p>
            <p className="map-hub-place-route"><LocateFixed size={17} aria-hidden="true" />
              {t("mapHub.direct", { distance: distanceLabel(meters, language, t) })}
            </p>
            <p><span className="red-line-badge">Red Line</span> {stationName(metro.station, language)} · ~{minutes} min {metro.meters < 1200 ? "walk" : "feeder"}</p>
            <p className="map-hub-route-note">{hours}</p>
            <DestinationActions id={place.id} point={place.point} name={place.name[0]} origin={deviceLocation ? point : undefined}
              walking={place.category !== "ev"} />
            {place.source && <a href={place.source} target="_blank" rel="noopener noreferrer">{t("mapHub.chargerDetails")}</a>}
            <Link href={`/dashboard/map-hub?view=transit&place=${place.id}`}
              aria-label={t("mapHub.showPlace", { place: place.name[localeIndex] })}>
              Get directions on map <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            {photo && <small className="map-hub-route-note">Photo by <a href={photo.source} target="_blank" rel="noreferrer">{photo.author}</a>
              {" · "}<a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a></small>}
          </div>
        </Card>;
      })}
    </div>
    <p className="map-hub-route-note">Metro connections are estimates from mapped station pins. <a href={lucknowTourism} target="_blank" rel="noopener noreferrer">UP Tourism visitor guide</a></p>
  </section>;
}
