"use client";

import Link from "next/link";
import { ArrowUpRight, MapPin, Search, TrainFront, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { searchLucknow, searchName } from "@/lib/services/commuter-search";
import { distanceMeters, journeyPin, nearestStation, type LocalPlace } from "@/lib/services/map-gateway";
import type { DirectoryFilter, searchDirectory } from "@/lib/services/lucknow-directory";
import { distanceLabel, stationName } from "./map-copy";

const filters = ["all", "area", "address", "landmark", "metro"] as const;
const categories = { area: "searchArea", railway: "searchRailway", street: "searchStreet", address: "searchAddress", landmark: "searchLandmark" } as const;

export function DestinationSearch({ from }: { from?: string }) {
  const { t, language } = useI18n();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<typeof filters[number]>("all");
  const [lookup, setLookup] = useState<{ search: typeof searchDirectory } | null>();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const text = query.trim();
  const pin = journeyPin(text);
  const populated = text.length >= 2;
  const coordinateQuery = /^[\d\s.,+-]+$/.test(text) && text.includes(",");
  const searchNames = populated && !coordinateQuery && !pin;
  useEffect(() => {
    if (!searchNames || lookup !== undefined) return;
    let active = true;
    void import("@/lib/services/lucknow-directory").then(
      (directory) => { if (active) setLookup({ search: directory.searchDirectory }); },
      () => { if (active) setLookup(null); },
    );
    return () => { active = false; };
  }, [searchNames, lookup]);
  const curated = searchNames && (filter === "all" || filter === "metro") && !/\p{Nd}/u.test(text)
    ? searchLucknow(text, true).filter((item) => filter !== "metro" || item.station).slice(0, 5) : [];
  const directory = searchNames && filter !== "metro"
    ? lookup?.search(text, filter satisfies DirectoryFilter, 12) ?? [] : [];
  const additional = directory.filter((place) => !curated.some((item) =>
    item.place && distanceMeters(place.point, item.place.point) < 60));
  const count = pin ? 1 : curated.length + additional.length;
  const loading = searchNames && filter !== "metro" && lookup === undefined;
  const focusFirst = () => results.current?.querySelector("a")?.focus();

  function placeLink(place: LocalPlace) {
    const params = new URLSearchParams({ feeder: "walk", ...(from ? { from } : {}) });
    if (place.id === "custom-pin") params.set("pin", `${place.point.lat},${place.point.lng}`);
    else if (place.id.startsWith("osm-")) params.set("osm", place.id.slice(4));
    else params.set("place", place.id);
    return `/map?${params}#journey-route`;
  }

  function renderPlace(place: LocalPlace, name: string) {
    const closest = nearestStation(place.point);
    return <Link href={placeLink(place)}>
      <MapPin size={19} aria-hidden="true" />
      <span>
        <strong>{name}</strong>
        <small>{t(`mapHub.${place.destinationType ? categories[place.destinationType] : "searchPlace"}`)}</small>
        {place.address && place.address !== name && <small>{place.address}</small>}
        <span>{t("mapHub.closestResult", { station: stationName(closest.station, language), distance: distanceLabel(closest.meters, language, t) })}</span>
      </span>
      <ArrowUpRight size={16} aria-hidden="true" />
    </Link>;
  }

  return <section className="panel map-destination-search" aria-labelledby={`${id}-label`}>
    <form role="search" onSubmit={(event) => { event.preventDefault(); focusFirst(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && query) { event.preventDefault(); setQuery(""); input.current?.focus(); }
      }}>
      <label id={`${id}-label`} htmlFor={id}>{t("mapHub.destinationSearch")}</label>
      <div className="commuter-search-field">
        <Search size={20} aria-hidden="true" />
        <input ref={input} id={id} type="search" autoComplete="off" maxLength={140} value={query}
          placeholder={t("mapHub.destinationExample")} aria-describedby={`${id}-hint`}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === "ArrowDown" && count) { event.preventDefault(); focusFirst(); } }} />
        {query && <button type="button" aria-label={t("mapHub.clearDestinationSearch")}
          onClick={() => { setQuery(""); input.current?.focus(); }}><X size={18} aria-hidden="true" /></button>}
      </div>
    </form>
    <p id={`${id}-hint`} className="muted">{t("mapHub.destinationSearchHint")}</p>
    {searchNames && <div className="destination-search-examples" role="group" aria-label={t("mapHub.destinationSearch")}>
      {filters.map((value) => <button key={value} className="button button-quiet" type="button"
        aria-pressed={filter === value} onClick={() => setFilter(value)}>{t(`mapHub.directoryFilter.${value}`)}</button>)}
    </div>}
    {populated && <p role="status" className={count && !loading ? "sr-only" : "muted"}>
      {loading ? t("mapHub.directoryLoading") : count ? t("search.matches", { count })
        : t(coordinateQuery ? "mapHub.invalidDestinationPin" : lookup === null ? "mapHub.directoryUnavailable" : "mapHub.destinationNoMatch")}
    </p>}
    {populated && count > 0 && <ul className="destination-search-results" ref={results}>
      {pin ? <li>{renderPlace(pin, t("mapHub.searchPin"))}</li> : curated.map((item) => <li key={item.id}>
        {item.place ? renderPlace(item.place, searchName(item, language)) : item.station && <Link
          href={`/map?${new URLSearchParams({ station: item.station.id, ...(from && from !== item.station.id ? { from } : {}) })}#journey-route`}>
          <TrainFront size={19} aria-hidden="true" />
          <span><strong>{searchName(item, language)}</strong><small>{t("mapHub.redLine")}</small></span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>}
      </li>)}
      {additional.map((place) => <li key={place.id}>{renderPlace(place, place.name[language === "en" ? 0 : 1])}</li>)}
    </ul>}
    {additional.length > 0 && <a className="destination-data-source" href="https://www.openstreetmap.org/copyright"
      target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>}
    {searchNames && !loading && count === 0 && <a
      href={`https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: `${text} Lucknow` })}`}
      target="_blank" rel="noopener noreferrer">{t("mapHub.destinationExternalSearch")}</a>}
  </section>;
}
