import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RiderFrame } from "@/components/AppShell";
import { JourneyMap } from "@/components/map/JourneyMap";
import { journeyPin, journeyPlaces, mappedStations } from "@/lib/services/map-gateway";
import { directoryPlace } from "@/lib/services/lucknow-directory";

export const metadata: Metadata = { title: "Journey planner | Suryakranti" };

export default async function Page({ searchParams }: { searchParams: Promise<{ station?: string; from?: string; place?: string; pin?: string; osm?: string; feeder?: string; mode?: string }> }) {
  const { station, from, place, pin, osm, feeder, mode } = await searchParams;
  if (mode === "air") redirect("/dashboard/map-hub?view=air");
  const initialStation = mappedStations.find((entry) => entry.station.id === station)?.station.id;
  const initialOrigin = mappedStations.find((entry) => entry.station.id === from)?.station.id;
  const initialPin = place ? undefined : typeof osm === "string" ? directoryPlace(osm)
    : typeof pin === "string" ? journeyPin(pin) : undefined;
  const initialPlace = initialPin?.id ?? journeyPlaces.find((entry) => entry.id === place)?.id;
  const initialMode = feeder === "walk" || feeder === "cycle" ? feeder : "rickshaw";
  return <RiderFrame><JourneyMap key={`${initialOrigin}:${initialStation}:${initialPlace}:${initialPin?.point.lat}:${initialPin?.point.lng}:${initialMode}`}
    initialStation={initialStation} initialOrigin={initialOrigin} initialPlace={initialPlace} initialPin={initialPin} initialMode={initialMode} /></RiderFrame>;
}
