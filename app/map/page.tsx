import type { Metadata } from "next";
import { RiderFrame } from "@/components/AppShell";
import { JourneyMap } from "@/components/map/JourneyMap";
import { lucknowPlaces, mappedStations } from "@/lib/services/map-gateway";

export const metadata: Metadata = { title: "Journey planner | Suryakranti" };

export default async function Page({ searchParams }: { searchParams: Promise<{ station?: string; from?: string; place?: string; feeder?: string }> }) {
  const { station, from, place, feeder } = await searchParams;
  const initialStation = mappedStations.find((entry) => entry.station.id === station)?.station.id;
  const initialOrigin = mappedStations.find((entry) => entry.station.id === from)?.station.id;
  const initialPlace = lucknowPlaces.find((entry) => entry.id === place && entry.category !== "ev")?.id;
  const initialMode = feeder === "walk" || feeder === "cycle" ? feeder : "rickshaw";
  return <RiderFrame><JourneyMap key={`${initialOrigin}:${initialStation}:${initialPlace}:${initialMode}`}
    initialStation={initialStation} initialOrigin={initialOrigin} initialPlace={initialPlace} initialMode={initialMode} /></RiderFrame>;
}
