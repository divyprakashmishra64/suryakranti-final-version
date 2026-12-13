"use client";

import Link from "next/link";
import { ArrowUpRight, CarFront, Landmark, LocateFixed, MapPinOff, TrainFront } from "lucide-react";
import { useMemo } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { DestinationActions } from "@/components/map-hub/DestinationActions";
import { StreetDirections } from "@/components/map-hub/StreetDirections";
import { useStreetRoute } from "@/components/map-hub/use-street-route";
import { distanceLabel, stationName } from "@/components/map-hub/map-copy";
import { TransitMap, type VehicleMarker } from "@/components/map-hub/TransitMap";
import type { useMapLocation } from "@/components/map-hub/MapLocation";
import { useI18n } from "@/lib/i18n";
import { distanceMeters, lucknowPlaces, nearestStation, officialCorridor, previewStation, type RouteLeg } from "@/lib/services/map-gateway";
import { busPosition, type CityBus } from "@/lib/services/ride-connect-gateway";

export type RideLayer = "metro" | "road";
const monuments = lucknowPlaces.filter(({ category }) => category === "monuments");
const layers = [{ id: "metro", Icon: TrainFront }, { id: "road", Icon: CarFront }] as const;

export function RideMap({ location, layer, setLayer, stationId, setStation, buses, now, trackedBus, showcase }: {
  location: ReturnType<typeof useMapLocation>;
  layer: RideLayer;
  setLayer: (layer: RideLayer) => void;
  stationId: string;
  setStation: (id: string) => void;
  buses: CityBus[];
  now: number;
  trackedBus?: string;
  showcase: boolean;
}) {
  const { t, language } = useI18n();
  const nearest = useMemo(() => nearestStation(location.point), [location.point]);
  const selected = useMemo(() => previewStation(location.point, stationId), [location.point, stationId]);
  const legs = useMemo<RouteLeg[]>(() => [{ mode: "walk", points: [location.point, selected.point] }], [location.point, selected.point]);
  const roadPaths = useMemo(() => layer === "road"
    ? buses.filter(({ id }) => !trackedBus || id === trackedBus).map(({ path }) => path) : undefined,
  [layer, buses, trackedBus]);
  const deviceLocation = location.status === "device" || location.status === "lastKnown";
  const street = useStreetRoute(location.point, selected.point, deviceLocation, true, "walk");
  const vehicles: VehicleMarker[] = layer === "road" ? [
    ...(showcase ? ([
    { id: "rickshaw", kind: "rickshaw", label: t("rideConnect.mitra"),
      point: { lat: nearest.point.lat - .003, lng: nearest.point.lng + .0035 } },
    { id: "bike", kind: "bike", label: t("rideConnect.rental"),
      point: { lat: nearest.point.lat + .002, lng: nearest.point.lng - .004 } }] satisfies VehicleMarker[]) : []),
    ...buses.flatMap((bus): VehicleMarker[] => {
      if (trackedBus && bus.id !== trackedBus) return [];
      const point = showcase ? busPosition(bus, now) : bus.position;
      return point ? [{ id: bus.id, kind: "bus", point, label: `${t("rideConnect.bus")} ${bus.id}` }] : [];
    }),
  ] : [];

  return <section className="ride-map-section" aria-labelledby="ride-map-heading">
    <div className="ride-section-head">
      <h2 id="ride-map-heading" tabIndex={-1}>{t("rideConnect.map")}</h2>
      <fieldset className="ride-layer-picker">
        <legend className="sr-only">{t("rideConnect.layers")}</legend>
        {layers.map(({ id, Icon }) => <label key={id}>
          <input className="sr-only" type="radio" name="ride-map-layer" value={id} checked={layer === id} onChange={() => setLayer(id)} />
          <span><Icon size={19} aria-hidden="true" /> {t(id === "metro" ? "rideConnect.layerMetro" : "rideConnect.layerRoad")}</span>
        </label>)}
      </fieldset>
    </div>
    <div className="ride-map-grid">
      <Card variant="glass" className="ride-viewport-card">
        <TransitMap origin={location.point} stationId={stationId} legs={legs} streetPath={street.route?.points} onSelect={setStation}
          deviceLocation={deviceLocation} accuracy={location.accuracy} landmarks={monuments} roadPaths={roadPaths} vehicles={vehicles} />
        <div className="ride-map-legend">
          <span className={layer === "road" ? "ride-map-bus-key" : "ride-map-rail-key"}>{t(layer === "road" ? "rideConnect.busRoutes" : "mapHub.redLine")}</span>
          <span className="ride-map-walk-key">{t("rideConnect.walkTo", { station: stationName(selected.station, language) })}</span>
          <span><Landmark size={16} aria-hidden="true" /> {t("rideConnect.heritage")}</span>
          {layer === "road" && trackedBus && <>
            <strong>{trackedBus}</strong>
            <button type="button" className="ride-text-button" onClick={() => setLayer("road")}>{t("rideConnect.allBuses")}</button>
          </>}
        </div>
      </Card>
      <Card as="section" variant="glass" className="ride-proximity" aria-labelledby="ride-nearest-station">
        <div className="ride-proximity-hero">
          <span className="ride-gold-icon"><TrainFront size={23} aria-hidden="true" /></span>
          <p>{t(selected.station.id === nearest.station.id ? "mapHub.nearest" : "mapHub.station")}</p>
          <h3 id="ride-nearest-station">{stationName(selected.station, language)}</h3>
          <p className="ride-distance" aria-live="polite">{t(deviceLocation ? "mapHub.straight" : "mapHub.straightDemo", {
            distance: distanceLabel(selected.meters, language, t),
          })}</p>
        </div>
        <div className="ride-proximity-content">
          <a className="map-route-source" href={officialCorridor} target="_blank" rel="noopener noreferrer">{t("mapHub.officialRoute")}</a>
          <DestinationActions id={selected.station.id} point={selected.point} name={selected.station.name}
            origin={deviceLocation ? location.point : undefined} />
          <StreetDirections {...street} />
          <BigButton variant="secondary" className="ride-location-button"
            icon={location.tracking ? <MapPinOff size={18} aria-hidden="true" /> : <LocateFixed size={18} aria-hidden="true" />}
            onClick={location.tracking ? location.stop : location.start}>
            {t(location.tracking ? "mapHub.stopLocation" : "mapHub.useLocation")}
          </BigButton>
          <p role="status">{t(`mapHub.location.${location.status}`)}</p>
          <div className="ride-heritage-list">
            <h4>{t("rideConnect.heritage")}</h4>
            {monuments.map((place) => <Link key={place.id} href={`/dashboard/map-hub?view=transit&place=${place.id}`}>
              {place.name[language === "en" ? 0 : 1]} · {distanceLabel(distanceMeters(location.point, place.point), language, t)} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>)}
          </div>
        </div>
      </Card>
    </div>
  </section>;
}
