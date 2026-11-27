import type { Metadata } from "next";
import { RiderFrame } from "@/components/AppShell";
import { JourneyMap } from "@/components/map/JourneyMap";
import { mappedStations } from "@/lib/services/map-gateway";

export const metadata: Metadata = { title: "Journey planner | Suryakranti" };

export default async function Page({ searchParams }: { searchParams: Promise<{ station?: string }> }) {
  const { station } = await searchParams;
  const initialStation = mappedStations.find((entry) => entry.station.id === station)?.station.id;
  return <RiderFrame><JourneyMap initialStation={initialStation} /></RiderFrame>;
}
