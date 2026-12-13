"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { stationName } from "@/components/map-hub/map-copy";
import { useMapLocation } from "@/components/map-hub/MapLocation";
import { FareEstimator } from "@/components/ride-connect/FareEstimator";
import { RideMap, type RideLayer } from "@/components/ride-connect/RideMap";
import { RideOptions } from "@/components/ride-connect/RideOptions";
import { TransitFeeds } from "@/components/ride-connect/TransitFeeds";
import { useRideFeed } from "@/components/ride-connect/use-ride-feed";
import { useI18n } from "@/lib/i18n";
import { nearestStation } from "@/lib/services/map-gateway";
import type { CityBus } from "@/lib/services/ride-connect-gateway";
import type { GreenMode } from "@/lib/services/ride-estimator";
import "@/components/dashboard/dashboard-tabs.css";
import "./ride-connect.css";

const emptyBuses: CityBus[] = [];

export default function RideConnect() {
  const { t, language } = useI18n();
  const location = useMapLocation();
  const { feed, now, failed } = useRideFeed();
  const [layer, setLayer] = useState<RideLayer>("metro");
  const [stationId, setStationId] = useState("");
  const [trackedBus, setTrackedBus] = useState<string>();
  const [mode, setMode] = useState<GreenMode>("metro");
  const nearest = useMemo(() => nearestStation(location.point), [location.point]);
  const station = stationId || nearest.station.id;

  function switchLayer(next: RideLayer) {
    setLayer(next);
    setTrackedBus(undefined);
  }

  function trackBus(id: string) {
    setTrackedBus(id);
    setLayer("road");
    document.getElementById("ride-map-heading")?.focus();
  }

  return <main className="ride-connect" id="main-content" tabIndex={-1}>
    <div className="ride-content">
      <header className="ride-hero">
        <Link href="/dashboard/map-hub"><ChevronLeft size={19} aria-hidden="true" />{t("rideConnect.back")}</Link>
        <h1>{t("rideConnect.title")}</h1>
        <p>{t("rideConnect.intro")}</p>
      </header>
      <RideMap location={location} layer={layer} setLayer={switchLayer} stationId={station} setStation={setStationId}
        buses={feed?.buses ?? emptyBuses} now={now} trackedBus={trackedBus} showcase={feed?.source === "demo"} />
      <TransitFeeds feed={feed} now={now} failed={failed} stationId={station} setStation={setStationId} onTrack={trackBus} />
      <RideOptions station={stationName(nearest.station, language)} setMode={setMode} />
      <FareEstimator mode={mode} setMode={setMode} />
    </div>
  </main>;
}
