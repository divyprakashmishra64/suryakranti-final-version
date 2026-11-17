"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Bike, Footprints, Landmark, MapPin, Store, TrainFront, Trees } from "lucide-react";
import { Card } from "@/components/Card";
import { useI18n } from "@/lib/i18n";
import { lucknowPlaces, previewPlace, type MapPoint, type PlaceCategory } from "@/lib/services/map-gateway";
import { distanceLabel } from "./map-copy";

export type DiscoveryFilter = "trending" | PlaceCategory;
const filters: DiscoveryFilter[] = ["trending", "monuments", "parks", "shops"];
const placeIcons = { monuments: Landmark, parks: Trees, shops: Store };
const travelIcons = { walk: Footprints, cycle: Bike, metro: TrainFront };

export function LocalDiscovery({ point, deviceLocation, filter, onFilter }: {
  point: MapPoint;
  deviceLocation: boolean;
  filter: DiscoveryFilter;
  onFilter: (filter: DiscoveryFilter) => void;
}) {
  const { t, language } = useI18n();
  const places = lucknowPlaces.filter((place) => filter === "trending" ? place.featured : place.category === filter);
  const localeIndex = language === "en" ? 0 : 1;

  return <section className="map-hub-discovery" aria-labelledby="discovery-heading">
    <header className="map-hub-discovery-head">
      <div>
        <h2 id="discovery-heading">{t("mapHub.discover")}</h2>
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
      {places.map((place) => {
        const { meters, mode } = previewPlace(point, place);
        const Icon = placeIcons[place.category];
        const TravelIcon = travelIcons[mode];
        return <Card as="article" variant="glass" className="map-hub-place" key={place.id}>
          <div className="map-hub-place-visual" data-category={place.category}>
            {place.image ? <Image src={place.image} alt="" fill sizes="(min-width: 850px) 380px, (min-width: 580px) 50vw, 100vw" />
              : <Icon size={43} strokeWidth={1.2} aria-hidden="true" />}
          </div>
          <div className="map-hub-place-info">
            <h3>{place.name[localeIndex]}</h3>
            <p className="map-hub-place-area"><MapPin size={15} aria-hidden="true" />{place.area[localeIndex]}</p>
            <p className="map-hub-place-route"><TravelIcon size={17} aria-hidden="true" />
              {t("mapHub.route", { mode: t(`mapHub.${mode}`), distance: distanceLabel(meters, language, t) })}
            </p>
            <Link href={`/dashboard/map-hub?view=transit&place=${place.id}`}
              aria-label={t("mapHub.showPlace", { place: place.name[localeIndex] })}>
              {t("mapHub.onMap")} <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </Card>;
      })}
    </div>
    <p className="map-hub-route-note">{t("mapHub.routeNote")}</p>
  </section>;
}
