"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Circle, LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { useI18n } from "@/lib/i18n";
import { demoPoint, distanceMeters, type MapPoint } from "@/lib/services/map-gateway";
import type { StreetMapProps, StreetMarker } from "./TransitMap";
import { mountMetroTrain } from "./metro-train";
import "leaflet/dist/leaflet.css";

const latLng = ({ lat, lng }: MapPoint): [number, number] => [lat, lng];
const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';
const tiles = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const voyagerKey = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim();
const tileOptions = { attribution, maxZoom: 19, keepBuffer: 1 };
type Leaflet = typeof import("leaflet");
type Plotted = { marker: Marker; kind: StreetMarker["kind"]; label: string };
type MapState = { map: LeafletMap; L: Leaflet; paths: LayerGroup; pins: Map<string, Plotted>; accuracy: Circle };

export function LeafletStreetMap({ markers, lines, focus, onSelect, gps, accuracy, centerRequest,
  initialCenter, viewportBounds, voyager, metroPath, metroPlaying, onMetroStop }: StreetMapProps & {
    voyager: boolean; metroPath?: readonly MapPoint[]; metroPlaying: boolean; onMetroStop: () => void;
  }) {
  const { t } = useI18n();
  const container = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<MapState>();
  const [tileState, setTileState] = useState<"loading" | "loaded" | "unavailable">("loading");
  const getInitialCenter = useEffectEvent(() => initialCenter ?? focus);
  const select = useEffectEvent(onSelect);
  const stopMetro = useEffectEvent(onMetroStop);
  const metro = useRef<ReturnType<typeof mountMetroTrain>>(null);
  const hadGps = useRef(false);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let disposed = false;
    let map: LeafletMap | undefined;
    let resize: ResizeObserver | undefined;
    void import("leaflet").then((L) => {
      if (disposed) return;
      const layer = voyager && voyagerKey
        ? L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${encodeURIComponent(voyagerKey)}`, {
          ...tileOptions, attribution: attribution + ' · <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">© CARTO</a>',
        })
        : L.tileLayer(tiles, tileOptions);
      layer.on("tileload", () => setTileState("loaded"));
      layer.on("tileerror", () => setTileState((state) => state === "loaded" && navigator.onLine ? state : "unavailable"));
      map = L.map(element, { worldCopyJump: true, maxZoom: 19, minZoom: 5 })
        .setView(latLng(getInitialCenter()), 13);
      layer.addTo(map);
      L.control.scale({ imperial: false }).addTo(map);
      const paths = L.layerGroup().addTo(map);
      const accuracy = L.circle([0, 0], { radius: 0, color: "#1c73cf", fillOpacity: .10, weight: 1, interactive: false });
      setView({ map, L, paths, pins: new Map(), accuracy });
      resize = new ResizeObserver(() => map?.invalidateSize({ pan: false }));
      resize.observe(element);
    }, () => { if (!disposed) setTileState("unavailable"); });
    return () => { disposed = true; resize?.disconnect(); map?.remove(); };
  }, [voyager]);

  useEffect(() => {
    if (!view) return;
    const { L, map, pins } = view;
    const ids = new Set(markers.map(({ id }) => id));
    pins.forEach(({ marker }, id) => {
      if (!ids.has(id)) { marker.remove(); pins.delete(id); }
    });
    markers.forEach(({ id, label, point, kind, destination }) => {
      const current = pins.get(id);
      if (current && current.kind === kind && current.label === label) {
        current.marker.setLatLng(latLng(point));
        return;
      }
      current?.marker.remove();
      const icon = L.divIcon({
        className: `street-map-pin street-map-pin-${kind}`,
        iconSize: kind === "gps" || kind === "selected" ? [24, 24] : [16, 16],
      });
      const marker = L.marker(latLng(point), {
        icon, title: label, alt: label, keyboard: !!destination, zIndexOffset: kind === "gps" ? 700 : kind === "selected" ? 300 : 0,
      });
      const tooltip = document.createElement("span");
      tooltip.textContent = label;
      marker.bindTooltip(tooltip, { direction: "top", offset: [0, -12] }).addTo(map);
      if (destination) marker.on("click", () => select(id, destination));
      pins.set(id, { marker, kind, label });
    });
  }, [markers, view]);

  useEffect(() => {
    if (!view) return;
    const { L, paths } = view;
    paths.clearLayers();
    lines.forEach(({ points, color, width, dash }) => {
      L.polyline(points.map(latLng), { color: "#fff", weight: width + 2, opacity: .8, interactive: false, dashArray: dash }).addTo(paths);
      L.polyline(points.map(latLng), { color, weight: width, opacity: .95, interactive: false, dashArray: dash }).addTo(paths);
    });
  }, [lines, view]);

  useEffect(() => {
    if (!view) return;
    if (viewportBounds && viewportBounds.length > 1) {
      view.map.fitBounds(viewportBounds.map(latLng), { padding: [32, 32], maxZoom: 15, animate: false });
    } else view.map.panTo(latLng(focus), { animate: false });
  }, [focus, view, viewportBounds]);
  useEffect(() => {
    if (!view) return;
    if (gps && !hadGps.current && distanceMeters(gps, demoPoint) < 40_000) {
      view.map.setView(latLng(gps), Math.max(14, view.map.getZoom()));
    }
    hadGps.current = !!gps;
    if (gps && accuracy && accuracy > 0) view.accuracy.setLatLng(latLng(gps)).setRadius(accuracy).addTo(view.map);
    else view.accuracy.remove();
  }, [gps, accuracy, view]);
  useEffect(() => {
    if (view && centerRequest) view.map.setView(latLng(centerRequest.point), Math.max(15, view.map.getZoom()));
  }, [centerRequest, view]);

  useEffect(() => {
    if (!view || !metroPath || metroPath.length < 2) return;
    const train = mountMetroTrain(view.L, view.map, metroPath, () => stopMetro());
    metro.current = train;
    return () => { train.remove(); metro.current = null; };
  }, [metroPath, view]);

  useEffect(() => { metro.current?.setPlaying(metroPlaying); }, [metroPath, metroPlaying, view]);

  return <div className="street-map-viewport">
    <div ref={container} className="street-map-canvas" role="region" aria-label={t("mapHub.streetMap")} />
    {tileState !== "loaded" && <p className="street-map-status" role="status">
      {t(tileState === "loading" ? "mapHub.loadingStreet" : "mapHub.tilesUnavailable")}
    </p>}
  </div>;
}
