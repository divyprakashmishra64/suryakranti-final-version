"use client";

import { ArrowUpRight, Navigation } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { MapPoint } from "@/lib/services/map-gateway";
import { googleDirections, mapplsDirections, mapplsEloc, mapplsPlace } from "@/lib/services/mappls-gateway";
import "./transit-map.css";

export function DestinationActions({ id, point, name, origin, walking = true }: {
  id: string; point: MapPoint; name: string; origin?: MapPoint; walking?: boolean;
}) {
  const { t } = useI18n();
  const pin = mapplsEloc(id);
  return <div className="map-destination-actions">
    <p className="map-destination-eloc">Mappls eLoc · <a href={mapplsPlace(id, point)} target="_blank" rel="noopener noreferrer">
      {pin ?? t("mapHub.lookUpPin")}
    </a></p>
    <div className="map-directions-links">
      <a href={mapplsDirections(id, point, name, origin, walking)} target="_blank" rel="noopener noreferrer">
        <Navigation size={15} aria-hidden="true" /> {t("mapHub.navigateMappls")}
      </a>
      <a href={googleDirections(point, origin, walking)} target="_blank" rel="noopener noreferrer">
        {t("mapHub.navigateGoogle")} <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </div>
  </div>;
}
