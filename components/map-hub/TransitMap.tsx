"use client";

import { LocateFixed, Map as MapIcon, Pause, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { demoPoint, mappedStations, redLineColor, redLineSegments, type LocalPlace, type MapPoint, type RouteLeg } from "@/lib/services/map-gateway";
import { mapplsPlace, mapplsToken } from "@/lib/services/mappls-gateway";
import { metroLeg } from "@/lib/services/journey";
import { LeafletStreetMap, voyagerKey } from "./LeafletStreetMap";
import { MapplsStreetMap } from "./MapplsStreetMap";
import { stationName } from "./map-copy";
import "./transit-map.css";

export type VehicleMarker = { id: string; kind: "bus" | "rickshaw" | "bike"; label: string; point: MapPoint };
export type StreetMarker = {
  id: string; label: string; point: MapPoint; kind: "station" | "selected" | "place" | "gps" | VehicleMarker["kind"];
  destination?: "station" | "place";
};
export type StreetLine = { points: MapPoint[]; color: string; width: number; dash?: string };
export type StreetMapProps = {
  markers: StreetMarker[];
  lines: StreetLine[];
  onSelect: (id: string, destination: NonNullable<StreetMarker["destination"]>) => void;
  focus: MapPoint;
  centerRequest: { point: MapPoint } | null;
  initialCenter?: MapPoint;
  viewportBounds?: MapPoint[];
  gps?: MapPoint;
  accuracy?: number | null;
};

const emptyPlaces: readonly LocalPlace[] = [];
const emptyVehicles: readonly VehicleMarker[] = [];
const rail = redLineSegments.map((points) => ({ points, color: redLineColor, width: 4 }));

export function TransitMap({ origin, stationId, selectedPlace, legs, onSelect, deviceLocation, roadPaths, streetPath,
  vehicles = emptyVehicles, landmarks = emptyPlaces, accuracy, initialCenter, viewportBounds, journeyLines, metroFromId }: {
  origin: MapPoint; stationId: string; selectedPlace?: LocalPlace; legs: RouteLeg[]; onSelect: (id: string) => void;
  deviceLocation: boolean; roadPaths?: MapPoint[][]; vehicles?: readonly VehicleMarker[];
  landmarks?: readonly LocalPlace[]; accuracy?: number | null;
  streetPath?: MapPoint[];
  initialCenter?: MapPoint;
  viewportBounds?: MapPoint[];
  journeyLines?: StreetLine[];
  metroFromId?: string;
}) {
  const { t, language } = useI18n();
  const router = useRouter();
  const [provider, setProvider] = useState<"osm" | "voyager" | "mappls">("osm");
  const [providerNotice, setProviderNotice] = useState<"closed" | "key" | "error">("closed");
  const [centerRequest, setCenterRequest] = useState<{ point: MapPoint } | null>(null);
  const [playingRoute, setPlayingRoute] = useState<string | null>(null);
  const previewDescription = useId();
  const showRail = !roadPaths;
  const train = useMemo(() => {
    if (!showRail || metroFromId === stationId) return null;
    const index = mappedStations.findIndex(({ station }) => station.id === stationId);
    if (index < 0) return null;
    const planned = mappedStations.find(({ station }) => station.id === metroFromId && station.id !== stationId);
    const from = planned ?? mappedStations[index];
    const to = planned ? mappedStations[index] : mappedStations[index + 1] ?? mappedStations[index - 1];
    const leg = metroLeg(from.station.id, to.station.id);
    return { id: `${from.station.id}:${to.station.id}`, path: leg.points, from: from.station, to: to.station };
  }, [metroFromId, showRail, stationId]);
  if (playingRoute !== null && playingRoute !== train?.id) setPlayingRoute(null);
  const playing = !!train && playingRoute === train.id && provider !== "mappls";
  const station = mappedStations.find(({ station }) => station.id === stationId);
  const focus = selectedPlace?.point ?? station?.point ?? demoPoint;
  const gps = deviceLocation && provider !== "mappls" ? origin : undefined;
  const markers = useMemo<StreetMarker[]>(() => [
    ...mappedStations.map(({ station, point }): StreetMarker => ({
      id: station.id, destination: "station", label: stationName(station, language), point,
      kind: station.id === stationId ? "selected" : "station",
    })),
    ...landmarks.filter((place) => place.id !== selectedPlace?.id).map((place): StreetMarker => ({
      id: place.id, destination: "place", label: place.name[language === "en" ? 0 : 1], point: place.point, kind: "place",
    })),
    ...(selectedPlace ? [{
      id: selectedPlace.id, destination: "place" as const, label: selectedPlace.name[language === "en" ? 0 : 1], point: selectedPlace.point, kind: "place" as const,
    }] : []),
    ...vehicles,
    ...(gps ? [{ id: "device", label: t("mapHub.you"), point: gps, kind: "gps" as const }] : []),
  ], [gps, language, landmarks, selectedPlace, stationId, t, vehicles]);
  const lines = useMemo(() => [
    ...(roadPaths?.map((points) => ({ points, color: "#526c82", width: 4, dash: "7 6" })) ?? rail),
    ...(journeyLines ?? (streetPath ? [{ points: streetPath, color: "#102539", width: 5 }] :
      legs.map(({ points, mode }) => ({ points, color: mode === "metro" ? redLineColor : "#102539", width: 4, dash: mode === "metro" ? undefined : "7 8" })))),
  ], [journeyLines, legs, roadPaths, streetPath]);
  function select(id: string, destination: NonNullable<StreetMarker["destination"]>) {
    if (destination === "station") onSelect(id);
    else if (!journeyLines) router.push(`/dashboard/map-hub?view=transit&place=${encodeURIComponent(id)}`, { scroll: false });
  }
  const map = { markers, lines, focus, onSelect: select, gps, accuracy, centerRequest, initialCenter, viewportBounds };

  function openMappls() {
    setProviderNotice(mapplsToken ? "closed" : "key");
    if (mapplsToken) { setCenterRequest(null); setPlayingRoute(null); setProvider("mappls"); }
  }

  return <div className="street-map">
    <div className="street-map-toolbar">
      <div className="street-map-layers" role="group" aria-label={t("mapHub.basemap")}>
        <button type="button" aria-pressed={provider === "osm"} onClick={() => { setProvider("osm"); setProviderNotice("closed"); }}>
          <MapIcon size={16} aria-hidden="true" /> OSM Street
        </button>
        {voyagerKey && <button type="button" aria-pressed={provider === "voyager"} onClick={() => { setProvider("voyager"); setProviderNotice("closed"); }}>Voyager</button>}
        <button type="button" aria-pressed={provider === "mappls"} onClick={openMappls}>Mappls India</button>
      </div>
      {gps && <button type="button" className="street-map-recenter"
        onClick={() => setCenterRequest({ point: gps })}><LocateFixed size={17} aria-hidden="true" /> {t("mapHub.centerMe")}</button>}
    </div>
    {providerNotice !== "closed" && <div className="street-map-notice" role="status">
      <span>{t(providerNotice === "key" ? "mapHub.mapplsNeedsKey" : "mapHub.mapplsUnavailable")}</span>
      <a href={mapplsPlace(selectedPlace?.id ?? stationId, focus)} target="_blank" rel="noopener noreferrer">{t("mapHub.openMappls")}</a>
    </div>}
    {train && <div className="metro-preview-control">
      <button type="button" aria-pressed={playing} aria-describedby={previewDescription} onClick={() => {
        if (provider === "mappls") setProvider("osm");
        setPlayingRoute(playing ? null : train.id);
      }}>
        {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
        {t(provider === "mappls" ? "mapHub.metroOnOsm" : playing ? "mapHub.metroPause" : "mapHub.metroPlay")}
      </button>
      <div id={previewDescription}>
        <strong>{stationName(train.from, language)} <span aria-hidden="true">→</span> {stationName(train.to, language)}</strong>
        <span>{t("mapHub.metroPreview")}</span>
      </div>
    </div>}
    {provider !== "mappls" ? <LeafletStreetMap key={provider} {...map} voyager={provider === "voyager"}
      metroPath={train?.path} metroPlaying={playing} onMetroStop={() => setPlayingRoute(null)} /> : <MapplsStreetMap {...map}
      lines={deviceLocation ? journeyLines ?? rail : lines}
      onFailure={() => { setProvider("osm"); setProviderNotice("error"); }} />}
  </div>;
}
