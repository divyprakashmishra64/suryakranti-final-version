"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { DiscoveryFilter } from "./LocalDiscovery";
import { useMapLocation } from "./use-map-location";

type MapHubState = {
  location: ReturnType<typeof useMapLocation>;
  filter: DiscoveryFilter;
  setFilter: (filter: DiscoveryFilter) => void;
};

const MapHubContext = createContext<MapHubState | null>(null);

export function MapHubSession({ children }: { children: ReactNode }) {
  const location = useMapLocation();
  const [filter, setFilter] = useState<DiscoveryFilter>("trending");

  return <MapHubContext.Provider value={{ location, filter, setFilter }}>{children}</MapHubContext.Provider>;
}

export function useMapHubSession() {
  const value = useContext(MapHubContext);
  if (!value) throw new Error("MapHubSession is required");
  return value;
}
