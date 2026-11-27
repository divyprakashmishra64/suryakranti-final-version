"use client";

import { useEffect, useEffectEvent, useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { demoPoint, distanceMeters } from "@/lib/services/map-gateway";
import { loadMappls, type MapplsMap, type MapplsSdk } from "@/lib/services/mappls-gateway";
import type { StreetMapProps } from "./TransitMap";

export function MapplsStreetMap({ markers, lines, focus, gps, centerRequest, onSelect, onFailure }:
  StreetMapProps & { onFailure: () => void }) {
  const { t } = useI18n();
  const id = useId();
  const [handle, setHandle] = useState<{ sdk: MapplsSdk; map: MapplsMap }>();
  const getFocus = useEffectEvent(() => gps && distanceMeters(gps, demoPoint) < 40_000 ? gps : focus);
  const select = useEffectEvent(onSelect);
  const fail = useEffectEvent(onFailure);

  useEffect(() => {
    let cancelled = false;
    let map: MapplsMap | undefined;
    const timeout = window.setTimeout(() => { if (!cancelled) fail(); }, 15_000);
    void loadMappls().then((sdk) => {
      if (cancelled) return;
      const instance = new sdk.Map(id, { center: getFocus(), zoom: 13 });
      map = instance;
      instance.addListener("load", () => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        setHandle({ sdk, map: instance });
      });
    }).catch(() => { if (!cancelled) fail(); });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      map?.remove?.();
    };
  }, [id]);

  useEffect(() => {
    if (!handle) return;
    const { sdk, map } = handle;
    const plotted = markers.map(({ id, point, kind, destination }) => {
      const marker = new sdk.Marker({ map, position: point, html: `<span aria-hidden="true" class="street-map-pin street-map-pin-${kind} mappls-pin"></span>` });
      if (destination) marker.addListener("click", () => select(id, destination));
      return marker;
    });
    return () => plotted.forEach((layer) => { new sdk.remove({ map, layer }); });
  }, [handle, markers]);

  useEffect(() => {
    if (!handle || !lines.length) return;
    const { sdk, map } = handle;
    const layer = new sdk.addGeoJson({
      map, fitbounds: false, cType: 0,
      data: { type: "FeatureCollection", features: lines.map(({ points, color, width }) => ({
        type: "Feature", geometry: { type: "LineString", coordinates: points.map(({ lng, lat }) => [lng, lat]) },
        properties: { stroke: color, "stroke-width": width, "stroke-opacity": .95 },
      })) },
    });
    return () => { new sdk.remove({ map, layer }); };
  }, [handle, lines]);

  useEffect(() => { handle?.map.setCenter(focus); }, [focus, handle]);
  useEffect(() => {
    if (handle && centerRequest) {
      handle.map.setCenter(centerRequest.point);
      handle.map.setZoom(15);
    }
  }, [centerRequest, handle]);

  return <div className="street-map-viewport">
    <div id={id} className="street-map-canvas" role="region" aria-label={t("mapHub.mapplsMap")} />
    <a className="map-overlay-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
      Routes © OpenStreetMap contributors
    </a>
    {!handle && <p className="street-map-status" role="status">{t("mapHub.loadingStreet")}</p>}
  </div>;
}
