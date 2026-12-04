import type { Metadata } from "next";
import MapHub from "../map-hub";
import { getEnergyStations } from "@/lib/services/energy-provider";

export const metadata: Metadata = { title: "Live Map & Heritage Discovery | Suryakranti" };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ view?: string | string[]; place?: string | string[]; station?: string | string[]; locate?: string | string[] }>;
}) {
  const { view, place, station, locate } = await searchParams;
  const section = view === "transit" || view === "heritage" || view === "air" ? view : "overview";
  const selectedPlace = section === "transit" && typeof place === "string" ? place : undefined;
  const energy = selectedPlace?.startsWith("energy-")
    ? (await getEnergyStations()).find(({ id }) => `energy-${id}` === selectedPlace) : undefined;
  return <MapHub view={section} startLocation={section === "transit" && locate === "1"}
    placeId={selectedPlace}
    energyPlace={energy && { id: `energy-${energy.id}`, category: "ev", name: [energy.name, energy.nameHi ?? energy.name],
      area: [energy.area, energy.area], point: energy.point, source: energy.source, connectors: energy.connector }}
    stationId={section === "transit" && typeof station === "string" ? station : undefined} />;
}
