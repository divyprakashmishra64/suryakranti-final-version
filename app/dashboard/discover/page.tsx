"use client";

import { useState } from "react";
import { RiderFrame } from "@/components/AppShell";
import { Screen } from "@/components/Screen";
import { LocalDiscovery, type DiscoveryFilter } from "@/components/map-hub/LocalDiscovery";
import { useMapLocation } from "@/components/map-hub/MapLocation";
import { useI18n } from "@/lib/i18n";
import "../map-hub.css";

function Discover() {
  const location = useMapLocation();
  const { t } = useI18n();
  const [filter, setFilter] = useState<DiscoveryFilter>("trending");
  return <Screen title={t("mapHub.discover")} className="map-hub">
    <LocalDiscovery point={location.point} deviceLocation={location.accuracy !== null} filter={filter} onFilter={setFilter} showHeading={false} />
  </Screen>;
}

export default function Page() {
  return <RiderFrame><Discover /></RiderFrame>;
}
