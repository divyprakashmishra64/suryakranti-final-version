import type { Metadata } from "next";
import { RiderFrame } from "@/components/AppShell";
import RideConnect from "../ride-connect";

export const metadata: Metadata = { title: "First & Last-Mile Ride Connect | Suryakranti" };

export default function Page() {
  return <RiderFrame><RideConnect /></RiderFrame>;
}
