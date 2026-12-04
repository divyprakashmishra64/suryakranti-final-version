"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { BigButton } from "@/components/BigButton";
import { stationName } from "@/components/map-hub/map-copy";
import { useI18n } from "@/lib/i18n";
import { mappedStations, lucknowPlaces, nearestStation, officialCorridor } from "@/lib/services/map-gateway";
import { liftLabels } from "@/lib/services/network-readiness";
import { searchLucknow } from "@/lib/services/commuter-search";
import { useStationReadiness } from "./use-station-readiness";

const facilities = ["gates", "lift", "escalators", "ramps", "toilets", "tactile", "escort", "solar", "evBays", "parking", "ticketing", "hours"] as const;
const destinations = lucknowPlaces.filter(({ category }) => category !== "ev")
  .map((place) => ({ place, station: nearestStation(place.point).station.id }));

export function StationDirectory({ initialStation }: { initialStation?: string }) {
  const { language, t } = useI18n();
  const [query, setQuery] = useState(mappedStations.find(({ station }) => station.id === initialStation)?.station.name ?? "");
  const { stations: readiness, source } = useStationReadiness();
  const matching = new Set(searchLucknow(query).map(({ id }) => id));
  const results = mappedStations.filter(({ station }) => !query.trim() || matching.has(`station-${station.id}`));
  return <section className="panel stack station-directory" aria-labelledby="station-directory-heading">
    <header><h2 id="station-directory-heading">{t("directory.title")}</h2><p>{t("directory.intro")}</p></header>
    <div className="button-row"><BigButton href="/map" variant="secondary" icon={<MapPin aria-hidden="true" size={19} />}>
      {t("directory.map")}</BigButton><a href={officialCorridor} target="_blank" rel="noreferrer">{t("directory.source")}</a></div>
    <label className="field">{t("directory.find")}<input type="search" value={query} maxLength={80}
      onChange={(event) => setQuery(event.currentTarget.value)} /></label>
    <p role="status" className="muted">{t("search.matches", { count: results.length })}</p>
    <ul className="station-directory-list">
      {results.map(({ station }) => {
        const feeds = source === "operator" ? readiness.find(({ station_id }) => station_id === station.id) : undefined;
        const nearby = destinations.filter((item) => item.station === station.id);
        return <li key={station.id}>
          <details className="station-row" open={station.id === initialStation ? true : undefined}>
            <summary><span>{stationName(station, language)}</span> <span className="red-line-badge">{t("directory.stop", { number: station.order })}</span></summary>
            <div className="stack-tight">
              <p>{t("directory.direction")}</p>
              <dl className="institution-metrics station-directory-facilities">
                {facilities.map((name) => <div key={name}><dt>{t(`directory.${name}`)}</dt>
                  <dd>{name === "lift" && feeds?.lift_status && feeds.lift_status !== "unknown" ? liftLabels[feeds.lift_status] : name === "evBays" && feeds?.swap_bays != null ? feeds.swap_bays : t("directory.unknown")}</dd></div>)}
              </dl>
              <p className="muted">{feeds?.observed_at ? t("directory.reported", {
                date: new Date(feeds.observed_at).toLocaleString(language === "en" ? "en-IN" : "hi-IN", { timeZone: "Asia/Kolkata" }),
              }) : t("directory.unavailable")}</p>
              {nearby.length > 0 && <p>{t("directory.nearby")} {nearby.map(({ place }) => place.name[language === "en" ? 0 : 1]).join(" · ")}</p>}
              <div className="button-row">
                <BigButton href={`/map?station=${station.id}`} variant="secondary">{t("directory.route")}</BigButton>
                <BigButton href={`/dashboard/accessibility?station=${station.id}`} variant="quiet">{t("sahayata.name")}</BigButton>
              </div>
            </div>
          </details>
        </li>;
      })}
    </ul>
  </section>;
}
