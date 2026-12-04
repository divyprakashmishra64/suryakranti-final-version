"use client";

import Link from "next/link";
import { ArrowUpRight, CarFront, LocateFixed, MapPinOff } from "lucide-react";
import { BigButton } from "@/components/BigButton";
import { ReadAloud } from "@/components/ReadAloud";
import { AirCorridor, EastWestCorridor } from "@/components/map-hub/AirCorridor";
import { DashboardTabs, type MapView } from "@/components/dashboard/DashboardTabs";
import { LocalDiscovery } from "@/components/map-hub/LocalDiscovery";
import { useMapHubSession } from "@/components/map-hub/MapHubSession";
import { TransitOverview } from "@/components/map-hub/TransitOverview";
import { EnergyFinder } from "@/components/wallet/EnergyFinder";
import { useI18n } from "@/lib/i18n";
import { lucknowPlaces, mappedStations, type LocalPlace } from "@/lib/services/map-gateway";
import "./map-hub.css";

export default function MapHub({ view, placeId, stationId, startLocation, energyPlace }: {
  view: MapView; placeId?: string; stationId?: string; startLocation: boolean; energyPlace?: LocalPlace;
}) {
  const { t } = useI18n();
  const { location, filter, setFilter } = useMapHubSession();
  const deviceLocation = location.status === "device" || location.status === "lastKnown";
  const place = energyPlace ?? lucknowPlaces.find(({ id }) => id === placeId);
  const initialStation = mappedStations.find(({ station }) => station.id === stationId)?.station.id;

  return <main id="main-content" tabIndex={-1} className="map-hub">
    <div className="map-hub-content">
      <header className="map-hub-heading civic-map-hero civic-jali">
        <div>
          <h1>{t("mapHub.title")}</h1>
          <p>{t("mapHub.intro")}</p>
          <ReadAloud />
        </div>
        <div className="map-hub-location">
          <BigButton variant="secondary" icon={location.tracking ? <MapPinOff size={20} aria-hidden="true" /> : <LocateFixed size={20} aria-hidden="true" />}
            onClick={location.tracking ? location.stop : location.start}>
            {t(location.tracking ? "mapHub.stopLocation" : "mapHub.useLocation")}
          </BigButton>
          <p role="status" data-device={deviceLocation}>{t(`mapHub.location.${location.status}`)}
            {deviceLocation && location.accuracy !== null && ` · ±${Math.ceil(location.accuracy)} m`}</p>
          {startLocation && !location.tracking && <p>{t("mapHub.location.choose")}</p>}
        </div>
      </header>
      <DashboardTabs current={view} />
      {view === "air" ? <AirCorridor /> : <><BigButton href="/dashboard/ride-connect" variant="quiet" className="map-hub-more" icon={<CarFront size={19} aria-hidden="true" />}>
        {t("rideConnect.title")} <ArrowUpRight size={16} aria-hidden="true" />
      </BigButton>
      {view !== "heritage" && <TransitOverview key={`${initialStation ?? ""}:${startLocation}`} point={location.point} fullMap={view === "transit"}
        place={place} deviceLocation={deviceLocation} accuracy={location.accuracy} initialStation={initialStation} />}
      {view !== "transit" ? <LocalDiscovery point={location.point} deviceLocation={deviceLocation} filter={filter} onFilter={setFilter} />
        : <Link className="map-hub-more" href="/dashboard/map-hub?view=heritage">{t("mapHub.browse")} <ArrowUpRight size={17} aria-hidden="true" /></Link>}
      {view !== "transit" && <EnergyFinder />}
      {view !== "heritage" && <EastWestCorridor />}</>}
    </div>
  </main>;
}
