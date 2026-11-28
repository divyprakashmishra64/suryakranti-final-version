"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Bookmark, Landmark, LocateFixed, MapPin, Plug, Share2, Store, TrainFront, Trees } from "lucide-react";
import { useEffect, useState } from "react";
import { useRiderSession } from "@/components/AppShell";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { useI18n } from "@/lib/i18n";
import { distanceMeters, lucknowPlaces, lucknowTourism, nearestStation, visitingNotes, type MapPoint, type PlaceCategory } from "@/lib/services/map-gateway";
import photoCredits from "@/lib/services/lucknow-photo-credits.json";
import { DestinationActions } from "./DestinationActions";
import { distanceLabel, stationName } from "./map-copy";
import { searchLucknow } from "@/lib/services/commuter-search";
import { changeTravelShortcuts, loadTravelShortcuts, toggleSaved } from "@/lib/services/travel-shortcuts";

export type DiscoveryFilter = "trending" | PlaceCategory;
const filters: DiscoveryFilter[] = ["trending", "monuments", "parks", "shops", "hubs", "ev"];
const placeIcons = { monuments: Landmark, parks: Trees, shops: Store, hubs: TrainFront, ev: Plug };
const photos: Record<string, (typeof photoCredits)[keyof typeof photoCredits]> = photoCredits;
const tours = [
  { key: "heritageWalk", stops: ["rumi-darwaza", "bara-imambara", "clock-tower"] },
  { key: "parksVisit", stops: ["janeshwar-park", "ambedkar-park", "gomti-riverfront"] },
];

export function LocalDiscovery({ point, deviceLocation, filter, onFilter, showHeading = true }: {
  point: MapPoint;
  deviceLocation: boolean;
  filter: DiscoveryFilter;
  onFilter: (filter: DiscoveryFilter) => void;
  showHeading?: boolean;
}) {
  const { t, language } = useI18n();
  const { id } = useRiderSession();
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const matches = new Set(searchLucknow(search).map(({ id }) => id));
  useEffect(() => {
    let active = true;
    void loadTravelShortcuts(id).then((value) => { if (active) setSaved(value.saved); });
    return () => { active = false; };
  }, [id]);

  const places = lucknowPlaces.filter((place) => (search.trim() ? matches.has(`place-${place.id}`)
    : filter === "trending" ? place.category !== "ev" : place.category === filter) && (!savedOnly || saved.includes(`place-${place.id}`)))
    .map((place) => ({ place, meters: distanceMeters(point, place.point) }))
    .sort((a, b) => a.meters - b.meters);
  const localeIndex = language === "en" ? 0 : 1;

  async function share(path: string, name: string) {
    setShareStatus("");
    const url = new URL(path, window.location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else { await navigator.clipboard.writeText(url); setShareStatus(t("discover.copied")); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShareStatus(t("app.error"));
    }
  }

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
    <div className="panel stack-tight">
      <label className="field">{t("discover.search")}<input type="search" value={search} maxLength={80}
        onChange={(event) => setSearch(event.currentTarget.value)} /></label>
      <label className="check-row"><input type="checkbox" checked={savedOnly} onChange={(event) => setSavedOnly(event.currentTarget.checked)} />
        {t("discover.savedOnly")}</label>
      {(search.trim() || savedOnly) && <p role="status">{t("search.matches", { count: places.length })}</p>}
      <details><summary>{t("discover.tourist")}</summary>
        <p>{t("discover.touristHint")}</p>
        {tours.map(({ key, stops }) => <section key={key}>
          <h3>{t(`discover.${key}`)}</h3><ul className="commuter-search-suggestions">{stops.flatMap((stop) => {
            const place = lucknowPlaces.find(({ id }) => id === stop);
            return place ? [<li key={stop}><Link className="button button-quiet"
              href={`/map?station=${nearestStation(place.point).station.id}&place=${place.id}`}>{place.name[localeIndex]}</Link></li>] : [];
          })}</ul>
        </section>)}
      </details>
      <p role="status" className={shareStatus ? undefined : "sr-only"}>{shareStatus}</p>
    </div>
    <div className="map-hub-places">
      {places.map(({ place, meters }) => {
        const Icon = placeIcons[place.category];
        const photo = photos[place.id];
        const image = place.image ?? (photo ? `/heritage/${place.id}.webp` : undefined);
        const metro = nearestStation(place.point);
        const item = `place-${place.id}`;
        const route = `/dashboard/map-hub?view=transit&place=${place.id}`;
        const isSaved = saved.includes(item);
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
            <Link href={route}
              aria-label={t("mapHub.showPlace", { place: place.name[localeIndex] })}>
              Get directions on map <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <div className="button-row">
              <BigButton type="button" variant="quiet" aria-pressed={isSaved} aria-label={t(isSaved ? "search.unsave" : "search.save", { name: place.name[localeIndex] })}
                onClick={() => void changeTravelShortcuts(id, (previous) => ({ ...previous, saved: toggleSaved(item, previous.saved) }))
                  .then((value) => setSaved(value.saved))} icon={<Bookmark size={16} aria-hidden="true" fill={isSaved ? "currentColor" : "none"} />}>
                {t(isSaved ? "discover.saved" : "discover.save")}</BigButton>
              <BigButton type="button" variant="quiet" onClick={() => void share(route, place.name[localeIndex])}
                icon={<Share2 size={16} aria-hidden="true" />}>{t("discover.share")}</BigButton>
            </div>
            {photo && <small className="map-hub-route-note">Photo by <a href={photo.source} target="_blank" rel="noreferrer">{photo.author}</a>
              {" · "}<a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a></small>}
          </div>
        </Card>;
      })}
    </div>
    <p className="map-hub-route-note">Metro connections are estimates from mapped station pins. <a href={lucknowTourism} target="_blank" rel="noopener noreferrer">UP Tourism visitor guide</a></p>
  </section>;
}
