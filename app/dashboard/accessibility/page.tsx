import type { Metadata } from "next";
import { RiderFrame } from "@/components/AppShell";
import AccessibilityScreen from "../accessibility";
import { sahayataStations } from "@/lib/services/sahayata-gateway";

export const metadata: Metadata = { title: "Sahayata · Station Assistance | Suryakranti" };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ station?: string | string[]; aid?: string | string[] }>;
}) {
  const { station, aid } = await searchParams;
  const charbaghWheelchair = station === "charbagh" && aid === "wheelchair";
  const initialStation = sahayataStations.find((item) => item.id === station)?.id;
  return <RiderFrame><AccessibilityScreen key={`${initialStation ?? ""}:${charbaghWheelchair}`}
    initialStation={initialStation} charbaghWheelchair={charbaghWheelchair} /></RiderFrame>;
}
